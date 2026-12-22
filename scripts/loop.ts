import { digest, requireSafe } from './workspace.js';
import { openStore, type Role, type State } from './mission-store.js';
import { checkedEpisodes, project, type Episode } from './knowledge.js';
import { evidence, recovery } from './evidence.js';
import { diagnose } from './repair-engine.js';
import { source, type Target } from './roles.js';
import { summarize } from './morning.js';

export type Recommendation = 'reconcile' | 'review-proof' | 'inspect-recurrence' | 'request-candidate' | 'inspect-checks' | 'capture' | 'monitor';
export type LoopStage = 'investigate' | 'repair' | 'verify' | 'review' | 'learn';
export type ProofClass = 'incomplete' | 'invalid' | 'fixture_only' | 'stale' | 'unbound' | 'pending_review' | 'denied' | 'verified_live';
export type StageStatus = 'done' | 'unconfirmed' | 'not_started' | 'inconsistent' | 'approve' | 'deny' | 'none' | 'unavailable' | 'proposed' | 'captured' | 'stale';
export type LoopContract = {
  version: 1; missionId: string; target: Target; state: State; terminal: boolean; mergeAllowed: false;
  head: string | null; evidenceHash: string; classification: ProofClass; currentBase: boolean;
  stages: { stage: LoopStage; status: StageStatus; role: Role | null; receipt: string | null }[];
  findings: { rule: string; priority: number; cause: string | null; strategies: string[] }[];
  memory: { status: 'unavailable' | 'proposed' | 'captured' | 'stale'; episode: Episode | null;
    episodeHash: string | null; comparable: number; failures: number; verified: number; references: string[] };
  recommendation: Recommendation; reasons: (ProofClass | 'unsafe-to-repeat' | 'same-base-failure')[];
  checks: { before: number | null; after: number | null; gate: string | null; analysisHash: string | null };
  model: ReturnType<typeof summarize>['model'] | null;
};
export type CaptureRequest = { head: string; episodeHash: string };
export type CaptureResponse = ReturnType<typeof import('./knowledge.js').capture>;
export type LoopEvent = { kind: 'memory.captured'; seq: number; utc: string; outcome: Episode['kind']; artifactHash: string; seal: string };
export type LoopError = { status: 400 | 403 | 404 | 405 | 409; body: Record<string, never> };

// Join independent projections only when they describe the same sealed event stream.
export function intelligenceLoop(id: string): LoopContract {
  const packet = evidence(id), plan = recovery(id);
  const db = openStore(true);
  try {
    const m = db.load(id), report = db.report(m), row = summarize(report);
    const head = db.flight(id).head;
    requireSafe(packet.flight.head === head && plan.flight.head === head && m.state === packet.state);
    const target = m.target as Target;
    const base = source(target).base;
    const currentBase = !!row.base && digest(base) === row.base;
    const causes = currentBase ? diagnose(base) : [];
    const findings = row.findings.map(({ rule, priority }) => {
      const matched = causes.find(c => c.finding.rule === rule);
      return { rule, priority, cause: matched?.cause ?? null, strategies: matched?.strategies ?? [] };
    });
    const episode = m.terminal && packet.flight.integrity === 'chained' ? project(db,id) : null;
    requireSafe(episode?.kind !== 'knowledge' || packet.classification === 'verified_live');
    const episodeHash = episode ? digest(JSON.stringify(episode)) : null;
    const existing = db.memory(id);
    const status = !episode ? 'unavailable' : !existing ? 'proposed' :
      digest(JSON.stringify(existing)) === episodeHash ? 'captured' : 'stale';
    const matches = episode && currentBase && findings.length ? checkedEpisodes(db).filter(e =>
      e.mission !== id && e.target === target && e.base === row.base && e.rule === episode.rule) : [];
    const failures = matches.filter(e => e.kind === 'failure').length;
    const verified = matches.filter(e => e.kind === 'knowledge').length;
    const stages: LoopContract['stages'] = plan.operations.map(op => {
      const handoff = report.events.find(e => e.kind === 'agent.handoff' && e.role === op.role);
      return { stage: op.role === 'investigator' ? 'investigate' : op.role === 'guardian' ? 'verify' : 'repair',
        role: op.role, status: op.status, receipt: handoff?.artifactHash ?? null };
    });
    stages.push({ stage: 'review', status: report.decision?.action ?? 'none', role: null, receipt: packet.proof?.proof ?? null },
      { stage: 'learn', status, role: null, receipt: status === 'captured' ? episodeHash : null });
    const reasons: LoopContract['reasons'] = [packet.classification];
    let recommendation: Recommendation;
    if (plan.operations.some(o => o.status === 'unconfirmed' || o.status === 'inconsistent') ||
        ['failed','review_required'].includes(row.state) || (row.base && !currentBase) ||
        ['invalid','unbound','stale','denied'].includes(packet.classification)) {
      recommendation = 'reconcile'; reasons.push('unsafe-to-repeat');
    } else if (packet.classification === 'pending_review') recommendation = 'review-proof';
    else if (failures && !verified) { recommendation = 'inspect-recurrence'; reasons.push('same-base-failure'); }
    else if (row.state === 'awaiting_artifact') recommendation = 'request-candidate';
    else if (row.state === 'rejected' || row.state === 'pending_approval' && packet.classification !== 'verified_live') recommendation = 'inspect-checks';
    else if (status === 'proposed' || status === 'stale') recommendation = 'capture';
    else recommendation = 'monitor';
    return { version: 1, missionId: id, target, state: row.state as State, terminal: !!m.terminal, mergeAllowed: false,
      head, evidenceHash: packet.sha256, classification: packet.classification, currentBase, stages, findings,
      memory: { status, episode, episodeHash, comparable: matches.length, failures, verified, references: matches.slice(0,5).map(e => e.mission) },
      recommendation, reasons, model: row.model ?? null,
      checks: { before: packet.proof?.regression.beforeFailures ?? null, after: packet.proof?.regression.afterFailures ?? null,
        gate: packet.proof?.sonar.gate ?? null, analysisHash: packet.proof?.sonar.analysisHash ?? null } };
  } finally { db.close(); }
}
