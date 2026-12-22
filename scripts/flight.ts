import { digest, requireSafe } from './workspace.js';

export type FlightRow = { seq: number; mission: string; utc: string; kind: string; details: string; seal: string | null };
export type FlightEvent = { seq: number; utc: string; kind: string; traceId?: string; workflowRunId?: string;
  outcome?: string; artifactHash?: string; revision?: string; taskId?: string;
  role?: string; nodeId?: string; attempt?: number; seal: string | null };
export type Flight = { missionId: string; integrity: 'legacy' | 'partial' | 'chained'; head: string | null;
  events: FlightEvent[]; next: number | null; mergeAllowed: false };

export function eventHash(previous: string | null, row: Omit<FlightRow, 'seal'>) {
  return digest(JSON.stringify(['nightguard-flight-v1', previous, row.mission, row.seq, row.utc, row.kind, row.details]));
}

export function verifyFlight(missionId: string, rows: FlightRow[], expectedHead: string | null, after = 0): Flight {
  requireSafe(Number.isSafeInteger(after) && after >= 0);
  let head: string | null = null, last = 0, legacy = false;
  let traceId: string | undefined, workflowRunId: string | undefined;
  const events: FlightEvent[] = [];
  const label = (x: unknown) => typeof x === 'string' && /^[a-zA-Z0-9_.-]{1,96}$/.test(x) ? x : undefined;
  for (const row of rows) {
    requireSafe(row.mission === missionId && row.seq > last && label(row.kind) && new Date(row.utc).toISOString() === row.utc);
    last = row.seq;
    if (row.seal === null) { requireSafe(head === null); legacy = true; }
    else {
      requireSafe(eventHash(head, row) === row.seal);
      head = row.seal;
    }
    const data = JSON.parse(row.details);
    traceId = label(data.traceId) ?? traceId;
    workflowRunId = label(data.workflowRunId) ?? workflowRunId;
    if (row.seq > after && events.length < 50) events.push({ seq: row.seq, utc: row.utc, kind: row.kind,
      outcome: label(data.outcome), artifactHash: label(data.artifactHash), revision: label(data.revision), taskId: label(data.taskId),
      traceId, workflowRunId, nodeId: label(data.nodeId), role: label(data.role), seal: row.seal,
      attempt: Number.isSafeInteger(data.attempt) ? data.attempt : undefined });
  }
  requireSafe(head === expectedHead);
  const end = events.at(-1)?.seq;
  return { missionId, integrity: !head ? 'legacy' : legacy ? 'partial' : 'chained', head, events,
    next: end && end < last ? end : null, mergeAllowed: false };
}
