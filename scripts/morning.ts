import { openStore } from './mission-store.js';
import { requireSafe } from './workspace.js';
import { source, type Target, type Verdict, type Investigation, type RepairTask } from './roles.js';
import { evidence, reportPassports } from './evidence.js';
import { recheckProof } from './proof.js';

export function morning(day: string, readOnly = false) {
  requireSafe(/^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(day).toISOString().startsWith(day));
  const db = openStore(readOnly);
  try {
    const cutoff = new Date().toISOString();
    const { missions, truncated } = db.recent(day);
    const counts: Record<string, number> = {};
    const rows = reportRows(db, missions.map(m => m.id));
    for (const row of rows) counts[row.state] = (counts[row.state] ?? 0) + 1;
    const patterns = new Map<string, number>();
    for (const row of rows) for (const finding of row.findings) patterns.set(finding.rule, (patterns.get(finding.rule) ?? 0) + 1);
    const engineering = {
      findings: [...patterns].map(([rule, count]) => ({ rule, count })).sort((a,b) => b.count - a.count || a.rule.localeCompare(b.rule)),
      blocked: rows.filter(r => ['review_required','rejected','failed','awaiting_artifact'].includes(r.state)).map(r => r.id),
      awaitingReview: rows.filter(r => r.state === 'pending_approval' && r.decision === 'none').map(r => r.id),
      verified: rows.filter(r => r.integrity === 'verified').length,
      measuredRequests: rows.filter(r => r.model !== undefined).length,
      learning: {
        captured: rows.filter(r => r.memoryCapture !== null).length,
        reviewedKnowledge: rows.filter(r => r.memoryCapture?.kind === 'knowledge' && r.integrity === 'verified').length,
        failures: rows.filter(r => r.memoryCapture?.kind === 'failure').length
      }
    };
    return { day, cutoff, timezone: 'UTC', truncated, counts, rows, engineering, spending: db.spending(day), mergeAllowed: false };
  } finally { db.close(); }
}

// Proof validation alone is not current, signed acceptance. Cross-check the exact
// digest in case the operator recorded a decision between read snapshots.
function liveStatus(id: string, proof: string, packet = evidence(id)) {
  if (packet.proof?.proof !== proof) return 'invalid';
  return packet.classification === 'verified_live' ? 'verified' : packet.classification;
}

type Store = ReturnType<typeof openStore>;
type Report = ReturnType<Store['report']>;
type FlightRecord = { utc: string; kind: string; seq: number; role?: string; artifactHash?: string };

// Only enrich read-only reports, never the worker's persisted task receipts. The
// store verifies the entire chain before we select these fields (not just page 1).
export function reportRows(db: Store, ids: string[]) {
  if (!ids.length) return [];
  requireSafe(ids.length <= 1024);
  const batch = reportPassports(db);
  let bytes = 0;
  const rows = ids.map(id => {
    const { report, passport } = batch.read(id);
    requireSafe(report.events.length <= 1024);
    const flight: FlightRecord[] = report.events.map(({ utc, kind, seq, role, artifactHash }) => {
      requireSafe(Number.isSafeInteger(seq) && seq > 0);
      const record: FlightRecord = { utc, kind, seq };
      if (role === 'investigator' || role === 'repair' || role === 'guardian') record.role = role;
      if (typeof artifactHash === 'string' && /^[a-f0-9]{64}$/.test(artifactHash)) record.artifactHash = artifactHash;
      return record;
    });
    const row = { ...summary(report, passport), revision: passport.revision, passport, flight };
    const size = Buffer.byteLength(JSON.stringify(row));
    bytes += size;
    // The five complete recent summaries must still fit the shift overview.
    requireSafe(size <= 40 * 1024 && bytes <= 8 * 1024 * 1024);
    return row;
  });
  batch.finish();
  return rows;
}

export function summarize(m: Report) { return summary(m); }

function summary(m: Report, packet?: ReturnType<typeof evidence>) {
      const investigation = m.tasks.find(t => t.role === 'investigator')?.result as Investigation | undefined;
      const task = m.tasks.find(t => t.role === 'repair')?.result as RepairTask | undefined;
      const verdict = m.cloudVerdict ?? m.tasks.find(t => t.role === 'guardian')?.result as Verdict | undefined;
      const submission = m.events.find(e => e.submission)?.submission;
      let integrity = 'incomplete';
      try {
        if (verdict?.proof && !verdict.proof.evidence.issue && verdict.proof.status === 'fixture_only') {
          integrity = 'legacy_fixture_unverified';
        } else if (verdict?.proof && submission) {
          const { evidence, sha256 } = verdict.proof;
          requireSafe(task?.patch?.patchHash === evidence.patch.patchHash && verdict.candidateHash === task.candidateHash);
          requireSafe(investigation?.baseHash === evidence.before.hash && verdict.status === 'accepted_for_review');
          integrity = recheckProof(evidence, sha256, source(m.target as Target).base, submission, m.id);
          if (integrity === 'verified') integrity = liveStatus(m.id, sha256, packet);
        }
      } catch { integrity = 'invalid'; }
      const state = ['invalid','stale','unbound'].includes(integrity) ? 'review_required' : m.state;
      const receipt = task?.patch?.execution?.modelReceipt;
      const model = receipt && { provider: receipt.provider, model: receipt.model, latencyMs: receipt.latencyMs, requests: receipt.requests, usage: receipt.usage,
        fallback: receipt.fallback, optimization: task?.patch?.execution?.optimization };
      const repairIntent = m.events.find(e => e.kind === 'intent' && e.role === 'repair')?.utc;
      const captured = m.events.filter(e => e.kind === 'memory.captured').at(-1);
      const memoryCapture = captured ? { kind: captured.outcome as import('./knowledge.js').Episode['kind'],
        seq: Number(captured.seq), utc: String(captured.utc), episodeHash: String(captured.artifactHash) } : null;
      return { id: m.id, memoryCapture, model, repairIntent, target: m.target, state, integrity, decision: m.decision?.action ?? 'none', findings: investigation?.findings ?? [],
        base: investigation?.baseHash, candidate: task?.candidateHash, patch: task?.patch?.patchHash,
        reason: verdict?.reason, proof: verdict?.proof?.sha256, analysis: verdict?.proof?.evidence.sonar.analysisId,
        beforeFailures: verdict?.proof?.evidence.before.failed, afterFailures: verdict?.proof?.evidence.after.failed,
        retries: m.events.filter(e => e.kind === 'read' && e.attempt > 1).length,
        reused: m.events.filter(e => e.kind === 'reuse').length,
        next: m.decision ? 'Decision recorded; no automatic merge' : state === 'pending_approval' ? 'Inspect evidence; no automatic merge' : state === 'clean' ? 'No manifest finding' : 'Inspect mission and blockers' };
}

export function markdown(report: ReturnType<typeof morning>) {
  const lines = [`# NightGuard — ${report.day} UTC`, `Current states at ${report.cutoff}. Automatic merge disabled.`,
    report.truncated ? 'Partial report: latest 100 active missions only.' : `${report.rows.length} missions with activity.`];
  const { engineering } = report;
  lines.push(`Blocked: ${engineering.blocked.length}; pending decisions: ${engineering.awaitingReview.length}; verified proofs: ${engineering.verified}.`,
    `Findings: ${engineering.findings.map(f => `${f.rule}: ${f.count}`).join(', ') || 'none reported'}.`);
  lines.push(`Captured observations: ${engineering.learning.captured}; currently verified knowledge: ${engineering.learning.reviewedKnowledge}; failure observations: ${engineering.learning.failures}.`);
  if (!report.rows.length) lines.push('No runs recorded; no verification claim.');
  for (const row of report.rows) lines.push(`## ${row.id} · ${row.target}`, `${row.state} / ${row.integrity} / decision: ${row.decision}: ${row.next}`,
    `Issues: ${row.findings.map(f => f.rule).join(', ') || 'none reported'}. Failures: ${row.beforeFailures ?? 'unknown'} → ${row.afterFailures ?? 'unknown'}.`,
    `Base: ${row.base ?? 'missing'}; patch: ${row.patch ?? 'missing'}; candidate: ${row.candidate ?? 'missing'}.`,
    `Proof: ${row.proof ?? 'missing'}; analysis: ${row.analysis ?? 'missing'}; retries: ${row.retries}; reused: ${row.reused}.`);
  return lines.join('\n\n');
}
