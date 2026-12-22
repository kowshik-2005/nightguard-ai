import { collectProof, repositoryBaseline, repositoryRegression, type Receipt, type Reader, type Submission } from './proof.js';
import { recovery } from './evidence.js';
import { currentRevision } from './revision.js';
import { hostProposal } from './tirion-host.js';
import { delegateVersion, reconstruct } from './delegation.js';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, type AgentSpec, type AgentWorkflow } from '@future-agi/omega-core';
import spec from '../omega.agent.json' with { type: 'json' };
import { loadPolicy } from './sandbox-policy.mjs';
import { digest, requireSafe } from './workspace.js';
import { checked, openStore, type Mission, type Role, type State } from './mission-store.js';
import { source, investigate, prepare, inspectCandidate, type Investigation, type RepairTask, type Target, type Verdict } from './roles.js';

const roles: Role[] = ['investigator', 'repair', 'guardian'];
const graph: AgentWorkflow = {
  id: 'nightguard-m3', name: 'Manifest maintenance', entryNodeIds: ['input'],
  nodes: [
    { id: 'input', kind: 'input' },
    ...roles.map(id => ({ id, kind: 'agent' as const, config: { agentId: id } })),
    { id: 'review', kind: 'approval', config: { approvalId: 'human-review', required: true } }
  ],
  edges: [
    { id: 'start', source: 'input', target: 'investigator', kind: 'next' },
    { id: 'issue', source: 'investigator', target: 'repair', kind: 'branch', condition: { path: 'output.content', equals: 'issue' } },
    { id: 'artifact', source: 'repair', target: 'guardian', kind: 'branch', condition: { path: 'output.content', equals: 'artifact' } },
    { id: 'human', source: 'guardian', target: 'review', kind: 'branch', condition: { path: 'output.content', equals: 'accepted_for_review' } }
  ]
};
const agents: AgentSpec[] = roles.map(id => ({ id, name: id, model: id, instructions: `Perform only ${id} manifest policy v1.`,
  tools: [], sandbox: spec.sandbox as AgentSpec['sandbox'], guardrails: [{ id: 'no-secrets', builtin: 'secrets', severity: 'block', description: 'Reject secrets' }] }));
const transitions: Record<Role, [State, State]> = {
  investigator: ['ready', 'investigating'], repair: ['investigating', 'preparing'], guardian: ['preparing', 'checking']
};
export async function retryRead<T>(read: () => T, record: (attempt: number) => void) {
  for (let attempt = 1; ; attempt++) {
    record(attempt);
    try { return read(); }
    catch (error) {
      if (!['EBUSY', 'EAGAIN'].includes((error as NodeJS.ErrnoException).code ?? '') || attempt >= 3) throw error;
      await delay(250 * 2 ** (attempt - 1));
    }
  }
}

type Results = { investigator: Investigation; repair: RepairTask; guardian: Verdict };
function route(result: Results[Role]) {
  if ('findings' in result) return result.findings.length ? 'issue' : 'clean';
  if ('dispatch' in result) return result.candidateHash ? 'artifact' : 'awaiting_artifact';
  return result.status;
}
export type Request = { start: Target } | { resume: string } | { report: string };
type Observer = (point: string, id: string) => void;

export async function mission(request: Request, observe: Observer = () => {}, workerCredential?: string) {
  // Consume once before the SDK or any verifier can spawn a child.
  const workerKey = 'start' in request && request.start === 'tirion' ? workerCredential ?? process.env.NIGHTGUARD_WORKER_KEY : undefined;
  delete process.env.NIGHTGUARD_WORKER_KEY;
  delete process.env.NIGHTGUARD_SCAN_TOKEN;
  delete process.env.SONAR_TOKEN;
  const policy = loadPolicy();
  const store = openStore();
  try {
    if ('report' in request) return store.report(store.load(request.report));
    const previous = 'resume' in request ? store.load(request.resume) : undefined;
    if (previous?.terminal) return store.report(previous);
    // Use the same verified binding and receipt checks as the read-only recovery view.
    // Never invent a missing handoff for a historical completion.
    if (previous && (recovery(previous.id).next !== 'resume_checkpoint' ||
      roles.some(role => store.operation(previous.id, role)?.status === 'done' &&
        !store.report(previous).events.some(e => e.kind === 'agent.handoff' && e.role === role)))) {
      previous.state = 'review_required';
      previous.terminal = true;
      store.transaction(() => { store.save(previous); store.event(previous.id, 'review_required'); });
      return store.report(previous);
    }
    const target = 'start' in request ? request.start : previous!.target as Target;
    const input = source(target);
    const fingerprint = digest(JSON.stringify({ graph, agents, policy, target, input, version: 1 }));
    const m: Mission = previous ?? { id: randomUUID(), state: 'ready', target, fingerprint, deadline: Date.now() + 1800000 };
    function log(kind: string, data = {}) { store.event(m.id, kind, data); }
    function stop(state: State) {
      store.transaction(() => { m.state = state; m.terminal = true; store.save(m); log(state); });
      return store.report(m);
    }
    if (!previous) {
      const revision = currentRevision();
      store.transaction(() => { store.save(m); log('created'); log('revision.bound', { revision }); });
    }
    if (m.fingerprint !== fingerprint || Date.now() >= m.deadline) return stop('review_required');
    if (roles.some(role => store.operation(m.id, role)?.status === 'started')) return stop('review_required');
    observe('ready', m.id);
    function result<R extends Role>(role: R): Results[R] {
      const row = store.operation(m.id, role);
      requireSafe(row?.status === 'done');
      return checked<Results[R]>(row);
    }
    async function perform(role: Role): Promise<Results[Role]> {
      if (role === 'investigator') {
        // Retry only safe reads; an interrupted intent is never dispatched again.
        const current = await retryRead(() => source(target), attempt => log('read', { role, attempt }));
        requireSafe(current.base === input.base && current.candidate === input.candidate);
        return investigate(current.base);
      }
      if (role === 'repair') {
        const task = prepare(result('investigator'), input);
        if (!['contract', 'tirion', 'proof'].includes(target)) return task;
        requireSafe(task.finding.rule === 'invalid-version');
        let baseline: Receipt | undefined;
        const bound = target === 'tirion' ? store.report(m).events.find(e => e.kind === 'revision.bound')?.revision : undefined;
        if (target === 'tirion') {
          requireSafe(workerKey && bound && bound !== 'unavailable' && currentRevision() === bound);
          baseline = await repositoryBaseline(input.base);
          requireSafe(baseline.hash === task.baseHash && currentRevision() === bound);
          log('repository.baseline', { baseline });
        }
        observe('dispatch:repair', m.id);
        const patch = target === 'tirion' ? hostProposal(input.base, workerKey, m.id, store.account()) : await delegateVersion(input.base, 'repair');
        if (target === 'tirion') {
          requireSafe(patch.execution && baseline && currentRevision() === bound);
          patch.execution.baseline = baseline;
          patch.execution.repositoryRevision = bound;
        }
        return { ...task, dispatch: 'sealed', origin: patch.origin, patch, candidateHash: patch.candidateHash };
      }
      const task = result('repair');
      const candidate = task.patch ? reconstruct(input.base, task.patch) : input.candidate;
      const verdict = await inspectCandidate(task, { ...input, candidate });
      if (verdict.status === 'rejected' || !task.patch) return verdict;
      // A real delegation must never inherit a green fixture gate.
      if (target === 'tirion') {
        const regression = await repositoryRegression(input.base, task.patch);
        return { ...verdict, regression, status: 'rejected', reason: 'live-sonar-not-configured' };
      }
      if (target !== 'proof') return verdict;
      requireSafe(task.patch.origin === 'contract-child');
      const submission: Submission = { taskId: `fixture-${m.id}`, project: 'controlled-fixture', source: 'fixture', candidateHash: verdict.candidateHash };
      const analysisId = `analysis-${m.id}`;
      const fixture: Reader = {
        async task() { return { task: { id: submission.taskId, componentKey: submission.project, status: 'SUCCESS', analysisId } }; },
        async gate() { return { analysisId, projectStatus: { status: 'OK' } }; }
      };
      try {
        const proof = await collectProof(m.id, input.base, task.patch, submission, fixture, receipt => log('fixture.submission', { submission: receipt }));
        return { ...verdict, reason: 'fixture-proof-only', proof };
      } catch { return { ...verdict, status: 'rejected', reason: 'proof-incomplete' }; }
    }
    const providers = new ProviderRegistry();
    for (const role of roles) providers.register({ id: role, supports: ['text'], async generate() {
      const existing = store.operation(m.id, role);
      if (existing) {
        log('reuse', { role });
        return { content: route(result(role)) };
      }
      const [before, during] = transitions[role];
      requireSafe(m.state === before && Date.now() < m.deadline);
      const taskId = store.begin(m, role, during);
      observe(`intent:${role}`, m.id);
      let artifact: Results[Role];
      try { artifact = await perform(role); }
      catch (error) {
        if (role === 'repair' && target === 'tirion') {
          const reason = error instanceof Error && /^Headless refusal or interruption: (unknown|\d+) \([a-z-]+\)$/.test(error.message) ? error.message : 'No validated receipt';
          log('dispatch.unconfirmed', { role, taskId, reason });
        }
        throw error;
      }
      observe(`effect:${role}`, m.id);
      const outcome = route(artifact);
      store.complete(m, role, taskId, artifact, outcome);
      observe(`receipt:${role}`, m.id);
      return { content: outcome };
    } });
    const runner = new AgentWorkflowRunner({ agents, runtime: new OmegaRuntime({ providers }),
      onEvent({ kind, nodeId, workflowRunId, traceId, attempt }) { log(kind, { nodeId, workflowRunId, traceId, attempt }); },
      onCheckpoint(checkpoint, { workflowRunId, traceId }) {
        m.snapshot = { checkpoint, workflowRunId, traceId };
        store.save(m);
        observe(`phase:${checkpoint.phase}`, m.id);
        observe(`checkpoint:${m.state}`, m.id);
      }
    });
    const args = { input: m.id, workspaceId: 'nightguard-local' };
    // A crash between Omega's final snapshot and the local projection needs no redispatch.
    const phase = m.snapshot?.checkpoint.phase;
    if (phase === 'failed') return stop('failed');
    const run = phase === 'finished' || phase === 'waiting' ? undefined : m.snapshot
      ? await runner.resume(graph, args, { checkpoint: m.snapshot.checkpoint, runId: m.snapshot.workflowRunId })
      : await runner.run(graph, args);
    if (run?.status === 'failed' || run?.status === 'refused') {
      return stop(store.operation(m.id, 'repair')?.status === 'started' ? 'review_required' : 'failed');
    }
    if (Date.now() >= m.deadline || JSON.stringify(source(target)) !== JSON.stringify(input)) return stop('review_required');
    if (m.state === 'investigating' && !result('investigator').findings.length) return stop('clean');
    if (m.state === 'preparing' && !result('repair').candidateHash) return stop('awaiting_artifact');
    if (m.state === 'checking') {
      if (result('guardian').status === 'rejected') return stop('rejected');
      const waiting = run ? run.status === 'waiting' && run.steps.some(s => s.nodeId === 'review' && s.status === 'waiting')
        : phase === 'waiting' && m.snapshot?.checkpoint.nextNodeIds.includes('review');
      if (waiting) return stop('pending_approval');
    }
    return stop('failed');
  } finally { store.close(); }
}
