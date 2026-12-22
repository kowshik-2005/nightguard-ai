import { deadline, isId, risks, viewShift, type Entry, type Work } from './shift.js';
import { openStore } from './mission-store.js';
import { reportRows } from './morning.js';
import { digest, requireSafe } from './workspace.js';

const kinds = new Set(['configured','pause','start','resume','cancel','approve','mode:manual','mode:assisted','mode:auto','mode:night',
  'intent','linked','receipt','restart','waiting','pressure','blocked','approval-needed','budget-exhausted','interrupted','failure','dead-letter','deadline']);
type Point = { version: number; utc: string; kind: string; task?: Work; missionId?: string; receipt?: string };
function point({ version, utc, kind, details }: Entry) {
  requireSafe(kinds.has(kind) && new Date(utc).toISOString() === utc);
  const data = details as { task?: Work; affected?: Work; missionId?: string; receipt?: string | { mission?: string } };
  const item: Point = { version, utc, kind };
  const task = data.task ?? data.affected;
  if (typeof task === 'string' && Object.hasOwn(risks, task)) item.task = task;
  const receipt = data.receipt;
  const mission = data.missionId ?? (typeof receipt === 'object' && receipt?.mission);
  if (mission && isId(mission)) item.missionId = mission;
  if (kind === 'linked') requireSafe(item.missionId);
  // Match night.ts's checkpoint, not the journal entry hash or a raw receipt.
  if (typeof receipt === 'string' && /^[a-f0-9]{64}$/.test(receipt)) item.receipt = receipt;
  else if (receipt && typeof receipt === 'object') item.receipt = digest(JSON.stringify(receipt));
  return item;
}

// Keep actionable blocker facts, but never return arbitrary journal details or a
// dead-letter's embedded worker payload in a downloadable report.
function blocker(entry: Entry, item: Point) {
  const data = entry.details as Record<string, unknown>;
  const details: Record<string, unknown> = {};
  if (item.task) details[data.affected ? 'affected' : 'task'] = item.task;
  if (item.missionId) details.missionId = item.missionId;
  if (item.receipt) details.receipt = item.receipt;
  if (data.decision === 'reconcile') details.decision = data.decision;
  if (typeof data.cause === 'string' && ['transient-read','unknown-effect','resource-pressure','policy-or-execution',
    'interrupted-intent','authorization-or-capability'].includes(data.cause)) details.cause = data.cause;
  for (const key of ['free','elapsedMs']) if (Number.isSafeInteger(data[key])) details[key] = data[key];
  return { version: entry.version, utc: entry.utc, kind: entry.kind, hash: entry.hash, details };
}

export function briefing(id: string) {
  const { state, events, head } = viewShift(id);
  requireSafe(events.length <= 8192);
  const timeline = events.map(point);
  type Receipt = { task: Work; elapsedMs: number; receipt: import('./night.js').WorkResult };
  const completed = events.filter(e => e.kind === 'receipt').map(e => ({ version: e.version, ...e.details as Receipt }));
  const ids = [...new Set(timeline.filter(e => e.kind === 'linked').map(e => e.missionId!))];
  let missions: ReturnType<typeof reportRows> = [];
  if (ids.length) {
    const db = openStore(true);
    try {
      missions = reportRows(db, ids);
      // Different SQLite files: do not join a newer ledger to a superseded shift.
      requireSafe(viewShift(id).head === head);
    } finally { db.close(); }
  }
  const elapsedMs = state.started ? (state.finished ?? state.heartbeat ?? state.started) - state.started : 0;
  requireSafe(elapsedMs >= 0);
  const count = (kind: string) => events.filter(e => e.kind === kind).length;
  const repairs = missions.filter(m => m.target === 'tirion');
  const latest = repairs.at(-1);
  const affected = completed.filter(e => e.receipt.optimization);
  const measured = latest?.model;
  const unresolved = events.filter(e => ['failure','dead-letter','blocked','approval-needed','pressure'].includes(e.kind));
  const agentTime: Record<string, number | null> = { investigator: null, guardian: null, repair: null };
  for (const item of completed) {
    if (item.task === 'impact') agentTime.investigator = (agentTime.investigator ?? 0) + item.elapsedMs;
    if (item.task === 'adapters') agentTime.guardian = (agentTime.guardian ?? 0) + item.elapsedMs;
    if (item.task === 'repair' && measured) agentTime.repair = measured.latencyMs;
  }
  return { id, head, policy: state.policy, state: state.state, elapsedMs, started: state.started, finished: state.finished,
    deadline: deadline(state), lastHeartbeat: state.heartbeat, activeTaskMs: completed.reduce((n,e) => n + e.elapsedMs,0),
    tasks: completed.length, lastCheckpoint: state.lastReceipt, waitingSamples: count('waiting'), blocked: unresolved.length,
    recentBlockers: unresolved.slice(-10).map(e => blocker(e, timeline[e.version - 1])), restarts: count('restart'), agentMeasuredMs: agentTime,
    remainingRequests: state.policy.requests - state.reserved, linkedMissions: ids.length,
    timeline, allMissions: missions, recentMissions: missions.slice(-5), findings: missions.reduce((n,m) => n + m.findings.length,0),
    rejected: repairs.filter(m => m.state === 'rejected').length, verified: repairs.filter(m => m.integrity === 'verified').length,
    pending: repairs.filter(m => m.state === 'pending_approval' && m.decision === 'none').map(m => m.id),
    gate: latest?.integrity === 'verified' ? 'OK' : null, analysis: latest?.analysis ?? null,
    recentFixtureChecks: completed.filter(e => e.task === 'adapters').at(-1)?.receipt.checks ?? null,
    actualUsage: measured?.usage ?? null, estimatedTokens: null, estimatedCostMicros: null, route: measured ?? null,
    context: { latestProvenance: affected.at(-1)?.receipt.provenance ?? null, samples: affected.length, savedLocalTokens: affected.length ? affected.reduce((n,e) => {
      const m = e.receipt.optimization!; return n + m.baselineTokens - m.inputTokens;
    },0) : null }, next: unresolved.length ? 'Inspect blockers and checkpoints; never redispatch an uncertain effect.' :
      latest?.next ?? 'Review findings and scope before authorizing a repair.', mergeAllowed: false };
}
export type MorningBrief = ReturnType<typeof briefing>;
export function renderBrief(b: MorningBrief) {
  return [`# NightGuard AI · ${b.id}`, `${b.policy.repository} · ${b.policy.objective} · ${b.policy.mode} · ${b.state}`,
    `Recorded span: ${b.elapsedMs} ms; completed work: ${b.activeTaskMs} ms; waiting samples: ${b.waitingSamples}.`,
    `Tasks: ${b.tasks}; findings: ${b.findings}; blocked events: ${b.blocked}; restarts: ${b.restarts}.`,
    `Verified: ${b.verified}; rejected: ${b.rejected}; gate: ${b.gate ?? 'unknown'}; pending approvals: ${b.pending.length}.`,
    `Provider tokens: ${b.actualUsage ? b.actualUsage.inputTokens + b.actualUsage.outputTokens : 'unknown'}; cost micros: ${b.actualUsage?.costMicros ?? 'unknown'}; estimates: unknown.`,
    `Local context tokens saved: ${b.context.savedLocalTokens ?? 'unknown'}; agent timings (ms): ${JSON.stringify(b.agentMeasuredMs)}.`,
    ...b.recentMissions.map(m => `- ${m.id}: ${m.state}, ${m.integrity}, failures ${m.beforeFailures ?? '?'} → ${m.afterFailures ?? '?'}`),
    `Fixture checks: ${JSON.stringify(b.recentFixtureChecks ?? 'unknown')}`, `Evidence head: ${b.head}`, b.next].join('\n\n');
}
