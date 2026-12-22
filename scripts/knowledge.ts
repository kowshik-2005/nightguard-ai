import { InMemoryMemoryStore } from '@future-agi/omega-memory/stores';
import spec from '../omega.agent.json' with { type: 'json' };
import { openStore } from './mission-store.js';
import { summarize } from './morning.js';
import { authenticate } from './review.js';
import { targets, type Target } from './roles.js';
import { digest, requireSafe, sensitive } from './workspace.js';

const workspaceId = 'nightguard-local';
type Store = ReturnType<typeof openStore>;
export type Episode = { mission: string; target?: string; base?: string; kind: 'failure' | 'history' | 'knowledge'; rule: string;
  outcome: string; proof?: string; candidate?: string; patch?: string };

// Store only a projection of checked receipts. Never learn from free-form model output.
export function project(db: Store, id: string): Episode {
  const mission = db.load(id);
  requireSafe(targets.includes(mission.target as Target));
  requireSafe(mission.terminal && /^[0-9a-f-]{36}$/.test(id));
  const report = db.report(mission);
  const row = summarize(report);
  const rule = row.findings[0]?.rule ?? 'no-finding';
  requireSafe(['invalid-version','invalid-json','missing-name','no-finding'].includes(rule));
  const failed = ['failed','review_required','rejected'].includes(row.state) || row.decision === 'deny';
  const episode: Episode = { mission: id, target: mission.target, base: row.base, kind: failed ? 'failure' : 'history', rule,
    outcome: row.state, proof: row.proof, candidate: row.candidate, patch: row.patch };
  if (row.integrity === 'verified' && report.decision?.action === 'approve') {
    const pin = process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
    const review = report.events.find(e => e.kind === 'review.approve');
    requireSafe(pin && row.base && row.candidate && row.proof && review && mission.target === 'tirion');
    authenticate(report.decision, { missionId: id, base: row.base, candidate: row.candidate, proof: row.proof }, pin, Date.parse(review.utc));
    episode.kind = 'knowledge';
  }
  return episode;
}

export function capture(id: string, expected?: { head: string; episodeHash: string }) {
  const db = openStore();
  try {
    const episode = project(db, id);
    const episodeHash = digest(JSON.stringify(episode));
    const flight = db.flight(id);
    const current = digest(JSON.stringify(db.memory(id) ?? null)) === episodeHash;
    const prior = db.report(db.load(id)).events.at(-1);
    const already = current && prior?.kind === 'memory.captured' && prior.artifactHash === episodeHash;
    if (expected) {
      requireSafe(flight.integrity === 'chained' && episodeHash === expected.episodeHash);
      requireSafe(flight.head === expected.head || (already && prior.previousHead === expected.head));
    }
    if (!already) db.transaction(() => {
      db.remember(id, episode);
      db.event(id, 'memory.captured', { outcome: episode.kind, artifactHash: episodeHash, previousHead: flight.head });
    });
    return { episode, episodeHash, head: db.flight(id).head, changed: !already, mergeAllowed: false as const };
  } finally { db.close(); }
}
export function remember(id: string) { return capture(id).episode; }

export function checkedEpisodes(db: Store) {
  return db.memories().flatMap(({ id, record }) => {
    const current = project(db, id);
    // Pre-loop observations lacked scope fields; retain retrieval but never infer a match from unchecked data.
    const { target, base, ...legacy } = current;
    const comparable = record.target === undefined ? legacy : current;
    return JSON.stringify(comparable) === JSON.stringify(record) ? [current] : [];
  });
}

export async function recall(text: string, budget = spec.memory.contextBudget) {
  requireSafe(spec.memory.enabled && spec.memory.scopes.includes('workspace') && text.trim() && text.length <= 256 && !sensitive(text));
  requireSafe(Number.isSafeInteger(budget) && budget > 0 && budget <= spec.memory.contextBudget);
  const records: Episode[] = [];
  const db = openStore(true);
  try {
    records.push(...checkedEpisodes(db));
  } finally { db.close(); }
  // The durable ledger, not in-memory insert timestamps, defines observation order.
  const recency = new Map(records.map((record, index) => [record.mission, index]));
  const index = new InMemoryMemoryStore();
  const patterns = new Map<string, number>();
  for (const e of records) {
    const tags = [e.kind, e.rule, e.outcome];
    if (e.kind === 'failure') {
      const key = `${e.rule}:${e.outcome}`;
      patterns.set(key, (patterns.get(key) ?? 0) + 1);
    }
    await index.put({ scope: 'workspace', workspaceId, kind: e.kind === 'knowledge' ? 'semantic' : 'episodic',
      content: JSON.stringify(e), tags, importance: e.kind === 'knowledge' ? 1 : 0.4 });
  }
  const hits = await index.search({ text, workspaceId, scopes: ['workspace'], limit: Math.max(1, records.length) });
  // Resolve exact rule matches before truncation; repeated captures can share the same millisecond.
  const matches = hits.map(hit => JSON.parse(hit.record.content) as Episode);
  const exact = (e: Episode) => e.rule === text.trim().toLowerCase();
  const ordered = [...matches.filter(exact).sort((a,b) => Number(b.kind === 'knowledge') - Number(a.kind === 'knowledge') ||
    recency.get(a.mission)! - recency.get(b.mission)!), ...matches.filter(e => !exact(e))];
  const selected: Episode[] = [];
  for (const e of ordered.slice(0, spec.memory.topK)) {
    if (Buffer.byteLength(JSON.stringify([...selected, e])) <= budget) selected.push(e);
  }
  // Conservative byte bound, never billed/provider token usage.
  return { selected, budget, contextBytes: selected.length ? Buffer.byteLength(JSON.stringify(selected)) : 0,
    patterns: Object.fromEntries(patterns), considered: records.length };
}
