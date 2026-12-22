import { freemem } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { inspectAdapters } from './adapters.js';
import { brief } from './engineering.js';
import { mission } from './mission.js';
import { summarize } from './morning.js';
import { currentRevision } from './revision.js';
import { diagnose } from './repair-engine.js';
import { source } from './roles.js';
import { digest, requireSafe } from './workspace.js';
import { completion, deadline, permitted, shiftDb, update, viewShift, type Shift, type Work } from './shift.js';

export function failure(error: unknown, external: boolean) {
  if (external) return 'unknown-effect';
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'EBUSY' || code === 'EAGAIN' || code === 'SQLITE_BUSY') return 'transient-read';
  if (code === 'ENOMEM' || code === 'ENOSPC') return 'resource-pressure';
  return 'policy-or-execution';
}
const paths = ['scripts/mission.ts','scripts/proof.ts','scripts/roles.ts','scripts/review.ts','scripts/verification.ts','scripts/routing.ts'];
function record(id: string, kind: string, mutate: (state: Shift) => void, details: object = {}) {
  const { state } = viewShift(id);
  return update(id, state.version, kind, s => { mutate(s); s.heartbeat = Date.now(); }, details);
}
function guard(id: string, signal: AbortSignal) {
  const { state } = viewShift(id);
  requireSafe(!signal.aborted && state.state === 'active' && Date.now() < deadline(state));
  return state;
}
export type WorkResult = Awaited<ReturnType<typeof work>>;
async function work(id: string, task: Work, signal: AbortSignal, key?: string) {
  const state = guard(id, signal);
  requireSafe(state.intent === task);
  if (task === 'impact') {
    const index = Math.floor(state.cursor / state.policy.tasks.length) % paths.length;
    const result = await brief('repair verification', [paths[index]], signal);
    requireSafe(result.schedule.status === 'completed' && result.repo && result.optimization);
    return { role: 'investigator', scope: paths[index], graph: digest(JSON.stringify(result.repo.graph)),
      affected: result.repo.impact.files.length, tests: result.repo.impact.tests, context: result.repo.context,
      optimization: result.optimization, schedule: result.schedule,
      provenance: { episodes: result.context.episodes.map(e => ({ mission: e.mission, kind: e.kind, rule: e.rule })),
        locations: result.context.locations, contextHash: digest(JSON.stringify(result.context)) } };
  }
  if (task === 'adapters') {
    const checks = await inspectAdapters();
    requireSafe(checks.every(c => c.passed));
    return { role: 'guardian', checks, scope: 'fixture-only' };
  }
  const target = task === 'repair' ? 'tirion' : 'repository';
  const revision = currentRevision();
  if (task === 'repair') requireSafe(key && revision === state.revision && revision !== 'unavailable' && process.env.NIGHTGUARD_AUTHORIZED_SHIFT === id);
  const report = await mission({ start: target }, (point, missionId) => {
    if (point === 'ready') record(id, 'linked', s => { s.missionId = missionId; }, { missionId });
    if (point === 'dispatch:repair') {
      const current = guard(id, signal);
      requireSafe(current.intent === 'repair' && current.reserved === 1 && current.policy.costMicros === null &&
        currentRevision() === revision && Date.now() + 120000 < deadline(current));
    }
  }, key);
  const summary = summarize(report);
  const diagnosis = diagnose(source(target).base);
  return { role: 'investigator', mission: report.id, summary, diagnosis, revision };
}

export async function runShift(id: string, signal: AbortSignal, once = false) {
  const key = process.env.NIGHTGUARD_AUTHORIZED_SHIFT === id ? process.env.NIGHTGUARD_WORKER_KEY : undefined;
  for (const name of ['NIGHTGUARD_WORKER_KEY','SONAR_TOKEN','NIGHTGUARD_SCAN_TOKEN','NIGHTGUARD_CONTROL_TOKEN','NIGHTGUARD_ADMIN_TOKEN']) delete process.env[name];
  const lease = shiftDb('runner');
  try {
    lease.exec('BEGIN IMMEDIATE');
    let s = viewShift(id).state;
    if (['completed','cancelled','review_required'].includes(s.state)) return s;
    if (s.intent) {
      // Even a safe-looking step could have issued a paid request. Never re-enter it.
      return record(id, 'dead-letter', state => { state.state = 'review_required'; state.finished = Date.now(); },
        { cause: 'interrupted-intent', affected: s.intent, decision: 'reconcile', missionId: s.missionId });
    }
    if (s.state === 'active') s = record(id, 'restart', () => {}, { receipt: s.lastReceipt });
    while (!signal.aborted) {
      const snapshot = viewShift(id);
      s = snapshot.state;
      if (!['scheduled','active'].includes(s.state)) return s;
      const now = Date.now();
      if (now >= deadline(s)) return update(id, s.version, 'deadline', x => {
        x.finished = now; x.state = completion(x, snapshot.events);
      });
      const free = freemem();
      const due = Math.max(Date.parse(s.policy.start), s.next);
      if (now < due || free < 1024 ** 3) {
        if (!s.heartbeat || now - s.heartbeat >= 55000) update(id, s.version, free < 1024 ** 3 ? 'pressure' : 'waiting', x => { x.heartbeat = now; }, { free });
        if (once) return viewShift(id).state;
        await wait(Math.min(30000, deadline(s) - now, now < due ? due - now : 30000), undefined, { signal }).catch(() => {});
        continue;
      }
      const worklist = s.policy.tasks;
      const task = worklist[s.cursor % worklist.length];
      if (task === 'repair' && s.reserved) {
        update(id, s.version, 'budget-exhausted', x => { x.cursor++; x.next = now + 60000; if (x.policy.mode !== 'night') { x.state = 'review_required'; x.finished = now; } });
        if (once) return viewShift(id).state;
        continue;
      }
      if (!permitted(s, task, now) || (task === 'repair' && (!key || process.env.NIGHTGUARD_AUTHORIZED_SHIFT !== id || !s.revision || s.revision === 'unavailable' || currentRevision() !== s.revision))) {
        if (s.policy.mode === 'night' || s.policy.mode === 'auto') {
          update(id, s.version, 'blocked', x => {
            x.cursor++; x.next = now + 60000;
            if (x.policy.mode === 'auto' && x.cursor >= worklist.length) { x.state = 'paused'; x.cursor--; }
          }, { task, cause: 'authorization-or-capability' });
          if (!once) continue;
        } else update(id, s.version, 'approval-needed', x => { x.state = 'paused'; }, { task });
        return viewShift(id).state;
      }
      update(id, s.version, 'intent', x => {
        x.started ??= now; x.heartbeat = now; x.state = 'active'; x.intent = task; delete x.missionId;
        if (task === 'repair') x.reserved++;
        if (task === 'repair' || x.policy.mode === 'manual' || (task === 'adapters' && x.policy.mode === 'assisted')) x.approved = false;
      }, { task, free });
      try {
        const receipt = await work(id, task, signal, key);
        const unresolved = receipt.summary && ['failed','review_required'].includes(receipt.summary.state);
        const rejected = task === 'repair' && !unresolved && receipt.summary?.state === 'rejected';
        record(id, unresolved ? 'dead-letter' : 'receipt', x => {
          x.lastReceipt = digest(JSON.stringify(receipt)); x.cursor++; x.failures = 0; delete x.intent;
          x.next = Date.now() + (x.cursor % worklist.length ? 0 : 60000);
          if (rejected) x.needsReview = true;
          if (unresolved) { x.state = 'review_required'; x.finished = Date.now(); }
          else if (rejected && x.policy.mode !== 'night') { x.state = 'review_required'; x.finished = Date.now(); }
          else if (x.state === 'active' && x.policy.mode !== 'night' && x.cursor >= worklist.length) {
            x.state = 'completed'; x.finished = Date.now();
          }
        }, { task, receipt, elapsedMs: Date.now() - now });
      } catch (error) {
        const cause = failure(error, task === 'repair');
        record(id, 'failure', x => {
          delete x.intent; x.failures++;
          if (cause === 'transient-read' && x.failures <= 2 && !x.missionId) x.next = Date.now() + 2000 * 2 ** (x.failures - 1);
          else { x.state = 'review_required'; x.finished = Date.now(); }
        }, { cause, task });
      }
      if (once) return viewShift(id).state;
    }
    return record(id, 'interrupted', x => { if (x.state === 'active') x.state = 'scheduled'; });
  } finally { lease.close(); }
}
