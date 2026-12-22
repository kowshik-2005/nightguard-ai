import { isDeepStrictEqual } from 'node:util';
import { openStore, type Mission } from './mission-store.js';
import { recheckProof } from './proof.js';
import { authenticate } from './review.js';
import { currentRevision } from './revision.js';
import { source, targets, type Target, type Investigation, type RepairTask, type Verdict } from './roles.js';
import { digest, requireSafe } from './workspace.js';

const roles = ['investigator', 'repair', 'guardian'] as const;
const states = ['ready', 'investigating', 'preparing', 'checking', 'clean', 'awaiting_artifact', 'pending_approval', 'rejected', 'review_required', 'failed'];
const revision = (value: unknown) => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value) ? value : null;
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;

type Store = ReturnType<typeof openStore>;
function snapshot(id: string, batch?: { store: Store; revision: string | null }) {
  requireSafe(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id));
  const store = batch?.store ?? openStore(true);
  try {
    const mission = store.load(id);
    requireSafe(states.includes(mission.state) && targets.includes(mission.target as Target));
    const report = store.report(mission);
    const flight = store.flight(id);
    const bindings = report.events.filter(e => e.kind === 'revision.bound');
    const bound = bindings.length === 1 && report.events[0]?.kind === 'created' && report.events[1] === bindings[0]
      ? revision(bindings[0].revision) : null;
    const head = batch ? batch.revision : revision(currentRevision());
    const freshness = !bound || !head ? 'unknown' : bound === head ? 'current' : 'stale';
    const trace = mission.snapshot;
    const correlated = trace && typeof trace.traceId === 'string' && trace.traceId && typeof trace.workflowRunId === 'string' &&
      trace.workflowRunId && report.events.some(e => e.traceId === trace.traceId && e.workflowRunId === trace.workflowRunId);
    const summary = { missionId: id, state: mission.state, terminal: mission.terminal === true,
      trace: correlated ? { traceHash: digest(trace.traceId), workflowRunHash: digest(trace.workflowRunId) } : null,
      revision: bound, currentRevision: head, freshness, flight: { integrity: flight.integrity, head: flight.head, count: report.events.length },
      mergeAllowed: false as const };
    return { mission, report, summary };
  } finally { if (!batch) store.close(); }
}

type Report = ReturnType<typeof snapshot>['report'];
function receipts(report: Report) {
  return roles.map(role => {
    const task = report.tasks.find(t => t.role === role);
    const intents = report.events.filter(e => e.kind === 'intent' && e.role === role);
    const completed = report.events.filter(e => e.kind === 'completed' && e.role === role);
    const started = task && intents.length === 1 && intents[0].taskId === task.id;
    const done = started && task.status === 'done' && task.result && completed.length === 1 &&
      completed[0].taskId === task.id && completed[0].seq > intents[0].seq;
    const status: 'done' | 'unconfirmed' | 'not_started' | 'inconsistent' = done ? 'done' : started && task.status === 'started' && !completed.length ? 'unconfirmed'
      : !task && !intents.length && !completed.length ? 'not_started' : 'inconsistent';
    return { role, status };
  });
}

function verify(m: Mission, report: Report) {
  const live = m.target === 'tirion';
  const investigation = report.tasks.find(t => t.role === 'investigator')?.result as Investigation;
  const repair = report.tasks.find(t => t.role === 'repair')?.result as RepairTask;
  const guardian = report.tasks.find(t => t.role === 'guardian')?.result as Verdict;
  const verdict = report.cloudVerdict ?? guardian;
  const proof = verdict?.proof;
  const submissions = report.events.filter(e => e.kind === 'cloud.submission' || e.kind === 'fixture.submission');
  requireSafe(proof && (live || m.target === 'proof') && m.terminal === true && m.state === 'pending_approval');
  requireSafe(report.tasks.length === roles.length && receipts(report).every(t => t.status === 'done'));
  requireSafe(submissions.length === 1 && submissions[0].kind === (live ? 'cloud.submission' : 'fixture.submission'));
  requireSafe(live === !!report.cloudVerdict && verdict.status === 'accepted_for_review');
  const { before, after, sonar, patch } = proof.evidence;
  requireSafe(investigation.baseHash === before.hash && repair.baseHash === before.hash && repair.finding.rule === 'invalid-version');
  requireSafe(repair.dispatch === 'sealed' && repair.origin === patch.origin && isDeepStrictEqual(repair.patch, patch));
  requireSafe([repair.candidateHash, guardian.candidateHash, guardian.check?.sha256, verdict.candidateHash].every(h => h === after.hash));
  requireSafe(guardian.check?.exitCode === 0 && sonar.source === (live ? 'live' : 'fixture'));
  const status = recheckProof(proof.evidence, proof.sha256, source(live ? 'tirion' : 'proof').base, submissions[0].submission, m.id);
  requireSafe(status === proof.status && status === (live ? 'verified' : 'fixture_only'));
  const reviews = report.events.filter(e => ['review.approve', 'review.deny'].includes(e.kind));
  const decision = report.decision;
  requireSafe(reviews.length === Number(!!decision));
  if (live) {
    requireSafe(patch.execution && revision(patch.execution.repositoryRevision) && patch.execution.repositoryRevision === report.events[1]?.revision);
    requireSafe(patch.execution.modelReceipt && patch.execution.optimization);
    const verified = report.events.filter(e => e.kind === 'cloud.verified');
    requireSafe(guardian.status === 'rejected' && guardian.reason === 'live-sonar-not-configured' && verdict.reason === 'exact-analysis-and-regression');
    requireSafe(verified.length === 1 && verified[0].seq > submissions[0].seq);
    if (decision) {
      const pin = process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
      requireSafe(pin && reviews[0].kind === `review.${decision.action}` && reviews[0].seq > verified[0].seq);
      authenticate(decision, { missionId: m.id, base: before.hash, candidate: after.hash, proof: proof.sha256 }, pin, Date.parse(reviews[0].utc));
      requireSafe(decision.expires > Date.now());
    }
  } else requireSafe(!decision);
  return { proof: proof.sha256, base: before.hash, candidate: after.hash, patch: patch.patchHash,
    issue: 'invalid-version', cause: 'release-version-invalid', replacement: patch.change.value,
    delegation: patch.execution ? { request: patch.execution.requestHash, response: patch.execution.responseHash,
      model: patch.execution.modelReceipt, optimization: patch.execution.optimization } : null,
    scope: 'version-only', regression: { beforeFailures: before.failed, afterFailures: after.failed, tests: after.tests, skipped: after.skipped,
      suite: before.suite, beforeOutput: hash(before.outputHash), afterOutput: hash(after.outputHash) },
    sonar: { source: sonar.source, gate: sonar.gate, analysisHash: digest(sonar.analysisId), taskHash: digest(sonar.taskId) },
    decision: decision?.action ?? 'none', signatureVerified: !!decision };
}

function passport({ mission, report, summary }: ReturnType<typeof snapshot>) {
  const guardian = report.tasks.find(t => t.role === 'guardian')?.result as Verdict | undefined;
  let proof: ReturnType<typeof verify> | null = null;
  let classification: import('./loop.js').ProofClass = 'incomplete';
  if (report.cloudVerdict || guardian?.proof || report.decision) {
    try {
      proof = verify(mission, report);
      classification = proof.sonar.source === 'fixture' ? 'fixture_only' : summary.flight.integrity !== 'chained' || !summary.trace ||
        mission.snapshot?.checkpoint?.phase !== 'finished' ? 'incomplete'
        : summary.freshness !== 'current' ? summary.freshness === 'stale' ? 'stale' : 'unbound'
        : proof.decision === 'approve' ? 'verified_live' : proof.decision === 'deny' ? 'denied' : 'pending_review';
    } catch { classification = 'invalid'; }
  }
  const packet = { ...summary, classification, proof };
  return { ...packet, sha256: digest(JSON.stringify(packet)) };
}

export function evidence(id: string) {
  return passport(snapshot(id));
}

// Reporting only: use one ledger snapshot and one observed Git revision across all
// rows. Do not accept a caller-provided revision or re-open SQLite per mission.
export function reportPassports(store: Store) {
  const batch = { store, revision: revision(currentRevision()) };
  return {
    read(id: string) {
      const data = snapshot(id, batch);
      return { report: data.report, passport: passport(data) };
    },
    finish() { requireSafe(revision(currentRevision()) === batch.revision); }
  };
}

export function recovery(id: string) {
  const { mission, report, summary } = snapshot(id);
  const operations = receipts(report);
  const unresolved = operations.some(t => ['unconfirmed', 'inconsistent'].includes(t.status));
  const expired = !Number.isSafeInteger(mission.deadline) || mission.deadline <= Date.now();
  const blocked = unresolved || summary.flight.integrity !== 'chained' || summary.freshness !== 'current' ||
    (!summary.terminal && (!mission.snapshot?.checkpoint || !summary.trace)) ||
    (!summary.terminal && (expired || (mission.target === 'tirion' && operations[1].status !== 'done')));
  const next = blocked || ['failed', 'review_required'].includes(summary.state) ? 'manual_review'
    : summary.terminal ? 'inspect_report' : 'resume_checkpoint';
  const affected = operations.find(t => t.status === 'unconfirmed' || t.status === 'inconsistent');
  return { ...summary, operations, expired, affected: affected?.role ?? null,
    remainingMs: Math.max(0, mission.deadline - Date.now()), intervention: next === 'manual_review',
    cause: affected ? 'unconfirmed-receipt' : blocked ? 'checkpoint-or-revision' : summary.state,
    lastCheckpoint: mission.snapshot?.checkpoint.phase ?? null, checkpoint: !!mission.snapshot?.checkpoint,
    retries: report.events.filter(e => e.kind === 'read' && e.attempt > 1).length,
    reused: report.events.filter(e => e.kind === 'reuse').length, next, redispatchAllowed: false };
}
