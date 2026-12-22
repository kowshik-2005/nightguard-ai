import { resources, resourceSchema, spendingPolicy } from './resources.js';
import { eventHash, verifyFlight, type FlightRow } from './flight.js';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { stateDirectory } from './state-directory.js';
import type { AgentWorkflowCheckpoint } from '@future-agi/omega-core';
import { digest, requireSafe } from './workspace.js';

export type State = 'ready' | 'investigating' | 'preparing' | 'checking' | 'clean' | 'awaiting_artifact' | 'pending_approval' | 'rejected' | 'review_required' | 'failed';
export type Role = 'investigator' | 'repair' | 'guardian';
export type Snapshot = { checkpoint: AgentWorkflowCheckpoint; workflowRunId: string; traceId: string };
export type Mission = {
  id: string; target: string; fingerprint: string; deadline: number; state: State;
  snapshot?: Snapshot; terminal?: boolean;
};
export type EventData = { previousHead?: string | null; revision?: string; outcome?: string; artifactHash?: string; submission?: import('./proof.js').Submission; role?: Role; taskId?: string; workflowRunId?: string; traceId?: string; nodeId?: string; attempt?: number };
export function checked<T>(row: Record<string, unknown> | undefined): T {
  requireSafe(row && typeof row.body === 'string' && digest(row.body) === row.hash);
  return JSON.parse(row.body) as T;
}

// An independent SQLite writer lock survives async work and is released by the OS on process death.
// Journal commits use a separate connection/file so each intent is durable before dispatch.
export function openStore(readOnly = false) {
  requireSafe(realpathSync('.') === realpathSync(fileURLToPath(new URL('../', import.meta.url))));
  const dir = stateDirectory();
  if (!readOnly && !lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
  requireSafe(lstatSync(dir).isDirectory() && realpathSync.native(dir) === dir);
  function open(name: string) {
    const path = join(dir, name);
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      const stat = lstatSync(path + suffix, { throwIfNoEntry: false });
      requireSafe(!stat || (stat.isFile() && stat.nlink === 1));
    }
    return new DatabaseSync(path, { readOnly });
  }
  const lease = readOnly ? undefined : open('worker.sqlite');
  let ledger: DatabaseSync | undefined;
  try {
    lease?.exec('BEGIN IMMEDIATE');
    const db = ledger = open('missions.sqlite');
    if (readOnly) db.exec('PRAGMA query_only=ON; BEGIN');
    else db.exec(`PRAGMA synchronous=FULL;
      ${resourceSchema}
      CREATE TABLE IF NOT EXISTS missions(id TEXT PRIMARY KEY, body TEXT, hash TEXT);
      CREATE TABLE IF NOT EXISTS operations(mission TEXT, role TEXT, id TEXT UNIQUE, status TEXT, body TEXT, hash TEXT, PRIMARY KEY(mission,role));
      CREATE TABLE IF NOT EXISTS cloud_verdicts(mission TEXT PRIMARY KEY, body TEXT, hash TEXT);
      CREATE TABLE IF NOT EXISTS reviews(mission TEXT PRIMARY KEY, request TEXT UNIQUE, body TEXT, hash TEXT);
      CREATE TABLE IF NOT EXISTS scans(mission TEXT PRIMARY KEY, task TEXT UNIQUE, body TEXT, hash TEXT);
      CREATE TABLE IF NOT EXISTS knowledge(mission TEXT PRIMARY KEY, body TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, mission TEXT, utc TEXT, kind TEXT, details TEXT);
      CREATE INDEX IF NOT EXISTS event_mission ON events(mission,seq);
      CREATE TABLE IF NOT EXISTS flight_seals(seq INTEGER PRIMARY KEY, seal TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS flight_heads(mission TEXT PRIMARY KEY, head TEXT NOT NULL);`);
    const recorded = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='flight_heads'").get();
    function transaction(action: () => void) {
      db.exec('BEGIN IMMEDIATE');
      try { action(); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    function event(id: string, kind: string, data: EventData = {}) {
      function append() {
        const utc = new Date().toISOString(), details = JSON.stringify(data);
        const { lastInsertRowid } = db.prepare('INSERT INTO events(mission,utc,kind,details) VALUES(?,?,?,?)').run(id, utc, kind, details);
        const seq = Number(lastInsertRowid);
        const seal = eventHash(head(id), { seq, mission: id, utc, kind, details });
        db.prepare('INSERT INTO flight_seals VALUES(?,?)').run(seq, seal);
        db.prepare('INSERT OR REPLACE INTO flight_heads VALUES(?,?)').run(id, seal);
      }
      if (db.isTransaction) append(); else transaction(append);
    }
    function head(id: string) {
      const value = recorded && db.prepare('SELECT head FROM flight_heads WHERE mission=?').get(id)?.head;
      return typeof value === 'string' ? value : null;
    }
    function flight(id: string, after = 0) {
      const table = recorded ? 'events LEFT JOIN flight_seals USING(seq)' : '(SELECT *, NULL AS seal FROM events)';
      const rows = db.prepare(`SELECT * FROM ${table} WHERE mission=? ORDER BY seq`).all(id) as FlightRow[];
      return verifyFlight(id, rows, head(id), after);
    }
    function save(m: Mission) {
      const body = JSON.stringify(m);
      db.prepare('INSERT OR REPLACE INTO missions VALUES(?,?,?)').run(m.id, body, digest(body));
    }
    function load(id: string) {
      const m = checked<Mission>(db.prepare('SELECT * FROM missions WHERE id=?').get(id));
      requireSafe(m.id === id);
      return m;
    }
    function operation(id: string, role: Role) {
      return db.prepare('SELECT * FROM operations WHERE mission=? AND role=?').get(id, role);
    }
    function begin(m: Mission, role: Role, state: State) {
      const taskId = randomUUID();
      transaction(() => {
        m.state = state;
        save(m);
        db.prepare("INSERT INTO operations VALUES(?,?,?,'started',NULL,NULL)").run(m.id, role, taskId);
        event(m.id, 'intent', { role, taskId });
      });
      return taskId;
    }
    function complete(m: Mission, role: Role, taskId: string, result: object, outcome: string) {
      const body = JSON.stringify(result), artifactHash = digest(body);
      transaction(() => {
        const update = db.prepare("UPDATE operations SET status='done',body=?,hash=? WHERE id=? AND mission=? AND role=? AND status='started'");
        requireSafe(update.run(body, artifactHash, taskId, m.id, role).changes === 1);
        event(m.id, 'completed', { role, taskId });
        event(m.id, 'agent.handoff', { role, taskId, outcome, artifactHash });
      });
    }
    function decision(id: string) {
      const row = db.prepare('SELECT * FROM reviews WHERE mission=?').get(id);
      return row ? checked<import('./review.js').Decision>(row) : undefined;
    }
    function review(d: import('./review.js').Decision) {
      const body = JSON.stringify(d);
      transaction(() => {
        db.prepare('INSERT INTO reviews VALUES(?,?,?,?)').run(d.missionId, d.requestId, body, digest(body));
        event(d.missionId, `review.${d.action}`);
      });
    }
    function bindScan(id: string, submission: import('./proof.js').Submission) {
      const body = JSON.stringify(submission);
      const prior = db.prepare('SELECT * FROM scans WHERE mission=?').get(id);
      if (prior) { requireSafe(JSON.stringify(checked(prior)) === body); return; }
      transaction(() => {
        db.prepare('INSERT INTO scans VALUES(?,?,?,?)').run(id, submission.taskId, body, digest(body));
        event(id, 'cloud.submission', { submission });
      });
    }
    function sealGuardian(m: Mission, verdict: import('./roles.js').Verdict) {
      requireSafe(verdict.proof?.status === 'verified' && verdict.proof.evidence.missionId === m.id);
      const body = JSON.stringify(verdict);
      transaction(() => {
        const row = operation(m.id, 'guardian');
        requireSafe(row && row.status === 'done' && checked<import('./roles.js').Verdict>(row).reason === 'live-sonar-not-configured');
        db.prepare('INSERT INTO cloud_verdicts VALUES(?,?,?)').run(m.id, body, digest(body));
        m.state = 'pending_approval';
        save(m);
        event(m.id, 'cloud.verified');
      });
    }
    function report(m: Mission) {
      flight(m.id);
      const tasks = db.prepare('SELECT * FROM operations WHERE mission=? ORDER BY rowid').all(m.id).map(row => ({
        role: row.role, id: row.id, status: row.status, result: row.status === 'done' ? checked(row) : null
      }));
      const events = db.prepare('SELECT * FROM events WHERE mission=? ORDER BY seq').all(m.id).map(row => ({
        ...JSON.parse(String(row.details)), seq: row.seq, utc: row.utc, kind: row.kind
      }));
      for (const task of tasks) {
        const handoff = events.filter(e => e.kind === 'agent.handoff' && e.role === task.role);
        if (handoff.length) requireSafe(handoff.length === 1 && handoff[0].taskId === task.id && task.result &&
          digest(JSON.stringify(task.result)) === handoff[0].artifactHash);
      }
      const cloud = db.prepare('SELECT * FROM cloud_verdicts WHERE mission=?').get(m.id);
      const cloudVerdict = cloud ? checked<import('./roles.js').Verdict>(cloud) : undefined;
      return { id: m.id, target: m.target, state: m.state, tasks, events, cloudVerdict, decision: decision(m.id), mergeAllowed: false };
    }
    function recent(day: string) {
      const rows = db.prepare(`SELECT mission FROM events WHERE utc >= ? AND utc < ?
        GROUP BY mission ORDER BY MAX(seq) DESC LIMIT 101`).all(day + 'T00:00:00.000Z', day + 'T24:00:00.000Z');
      return { truncated: rows.length > 100, missions: rows.slice(0, 100).map(row => report(load(String(row.mission)))) };
    }
    function page(cursor: number) {
      const rows = db.prepare(`SELECT mission, MIN(seq) AS first FROM events GROUP BY mission
        HAVING MIN(seq) < ? ORDER BY first DESC LIMIT 26`).all(cursor);
      return { missions: rows.slice(0, 25).map(row => load(String(row.mission))),
        next: rows.length > 25 ? Number(rows[24].first) : null };
    }
    function timeline(id: string, after: number) {
      flight(id, after);
      const rows = db.prepare('SELECT seq, utc, kind FROM events WHERE mission=? AND seq>? ORDER BY seq LIMIT 51').all(id, after);
      return { events: rows.slice(0, 50), next: rows.length > 50 ? Number(rows[49].seq) : null };
    }
    function memory(id: string) {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge'").get()) return undefined;
      const row = db.prepare('SELECT * FROM knowledge WHERE mission=?').get(id);
      return row ? checked<import('./knowledge.js').Episode>(row) : undefined;
    }
    function remember(id: string, record: object) {
      const body = JSON.stringify(record);
      requireSafe(Buffer.byteLength(body) <= 2048);
      db.prepare('INSERT OR REPLACE INTO knowledge VALUES(?,?,?)')
        .run(id, body, digest(body));
    }
    function memories() {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge'").get()) return [];
      return db.prepare('SELECT * FROM knowledge ORDER BY rowid DESC LIMIT 256').all().map(row => ({
        id: String(row.mission), record: checked<import('./knowledge.js').Episode>(row) }));
    }
    function spending(day: string) {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='model_spend'").get()) return null;
      const row = db.prepare(`SELECT COUNT(*) AS n, SUM(status='settled') AS settled,
        SUM(CASE WHEN status='settled' THEN micros END) AS billed,
        SUM(CASE WHEN status='settled' THEN tokens END) AS tokens,
        COUNT(CASE WHEN status='settled' THEN micros END) AS metered,
        COUNT(CASE WHEN status='settled' THEN tokens END) AS counted
        FROM model_spend WHERE day=?`).get(day)!;
      return { reservations: Number(row.n), unresolved: Number(row.n) - Number(row.settled),
        costMicros: row.n && row.n === row.metered ? Number(row.billed) : null,
        providerTokens: row.n && row.n === row.counted ? Number(row.tokens) : null };
    }
    return { spending, account: () => resources(db, spendingPolicy()), flight, memory, remember, memories, page, timeline, transaction, save, load, operation, begin, complete, event, report, recent, decision, review, bindScan, sealGuardian,
      close() { try { db.close(); } finally { lease?.close(); } } };
  } catch (error) { ledger?.close(); lease?.close(); throw error; }
}
