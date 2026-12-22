import { DatabaseSync } from 'node:sqlite';
import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { stateDirectory } from './state-directory.js';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { currentRevision } from './revision.js';
import { digest, requireSafe } from './workspace.js';

export const modes = ['manual','assisted','auto','night'] as const;
export const risks = { repository: 10, impact: 15, adapters: 20, repair: 70 } as const;
export type Work = keyof typeof risks;
export type Mode = typeof modes[number];
export type Policy = { mode: Mode; repository: 'nightguard-local'; objective: 'inspect' | 'maintain'; tasks: Work[];
  start: string; hours: 6 | 8 | 12; risk: number; requests: number; costMicros: number | null };
export type ShiftState = 'draft' | 'scheduled' | 'active' | 'paused' | 'cancelled' | 'completed' | 'review_required';
export type Shift = { id: string; policy: Policy; version: number; state: ShiftState; approved: boolean;
  revision?: string; started?: number; heartbeat?: number; finished?: number; next: number; cursor: number; reserved: number;
  intent?: Work; missionId?: string; failures: number; lastReceipt?: string; needsReview?: boolean };

// A clock reaching the deadline does not prove continuous engineering activity.
export function completion(s: Shift, events: Entry[]): 'completed' | 'review_required' {
  if (!s.started || !s.lastReceipt || s.intent || s.needsReview || s.failures) return 'review_required';
  const receipts = events.filter(e => e.kind === 'receipt');
  const tasks = new Set(receipts.map(e => (e.details as { task: Work }).task));
  if (!s.policy.tasks.every(task => tasks.has(task))) return 'review_required';
  if (s.policy.mode !== 'night') return 'completed';
  let last = Date.parse(s.policy.start);
  for (const receipt of receipts) {
    const at = Date.parse(receipt.utc);
    if (!Number.isFinite(at) || at < last || at - last > 180000) return 'review_required';
    last = at;
  }
  return deadline(s) - last > 180000 ? 'review_required' : 'completed';
}
export const isId = (value: string) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
export function validate(input: unknown): Policy {
  const p = input as Policy;
  requireSafe(p && Object.keys(p).sort((a, b) => a.localeCompare(b, 'en')).join() === 'costMicros,hours,mode,objective,repository,requests,risk,start,tasks');
  requireSafe(modes.includes(p.mode) && p.repository === 'nightguard-local' && ['inspect','maintain'].includes(p.objective));
  requireSafe(typeof p.start === 'string' && new Date(p.start).toISOString() === p.start && [6,8,12].includes(p.hours));
  requireSafe(Number.isInteger(p.risk) && p.risk >= 0 && p.risk <= 100 && Array.isArray(p.tasks) && p.tasks.length && p.tasks.length <= 4);
  requireSafe(new Set(p.tasks).size === p.tasks.length && p.tasks.every(k => typeof k === 'string' && Object.hasOwn(risks,k) && risks[k] <= p.risk));
  requireSafe(Number.isSafeInteger(p.requests) && p.requests >= 0 && p.requests <= 1);
  requireSafe(p.costMicros === null || (Number.isSafeInteger(p.costMicros) && p.costMicros >= 0));
  if (p.tasks.includes('repair')) requireSafe(p.objective === 'maintain' && p.requests === 1 && p.tasks.includes('repository'));
  else requireSafe(p.requests === 0);
  return { ...p, tasks: [...p.tasks].sort((a,b) => risks[a] - risks[b]) };
}
export const deadline = (s: Shift) => Date.parse(s.policy.start) + s.policy.hours * 3600000;
export function permitted(s: Shift, work: Work, now: number) {
  if (!['scheduled','active'].includes(s.state) || now < Date.parse(s.policy.start) || now >= deadline(s) || s.intent) return false;
  if (!s.policy.tasks.includes(work) || risks[work] > s.policy.risk) return false;
  if ((s.policy.mode === 'manual' || (s.policy.mode === 'assisted' && work === 'adapters')) && !s.approved) return false;
  if (work !== 'repair') return true;
  return s.approved && s.reserved < s.policy.requests && s.policy.costMicros === null;
}

export function shiftDb(name: 'shifts' | 'runner', readOnly = false) {
  requireSafe(realpathSync('.') === realpathSync(fileURLToPath(new URL('../',import.meta.url))));
  const dir = stateDirectory();
  if (!readOnly) mkdirSync(dir, { recursive: true, mode: 0o700 });
  requireSafe(lstatSync(dir).isDirectory() && realpathSync.native(dir) === dir);
  const file = join(dir, name + '.sqlite');
  for (const suffix of ['', '-journal','-shm','-wal']) {
    const stat = lstatSync(file + suffix, { throwIfNoEntry: false });
    requireSafe(!stat || (stat.isFile() && stat.nlink === 1));
  }
  return new DatabaseSync(file, { readOnly });
}
export type Entry = { version: number; utc: string; kind: string; details: object; hash: string };
function history(db: DatabaseSync, id: string) {
  let previous = '';
  let state: Shift | undefined;
  const events: Entry[] = [];
  for (const row of db.prepare('SELECT * FROM shifts WHERE id=? ORDER BY version').iterate(id)) {
    requireSafe(typeof row.body === 'string' && digest(previous + row.body) === row.hash);
    const { shift, utc, kind, details } = JSON.parse(row.body);
    requireSafe(shift.id === id && shift.version === events.length + 1 && shift.version === row.version);
    previous = String(row.hash);
    events.push({ version: shift.version, utc, kind, details, hash: previous });
    state = shift;
  }
  if (state) validate(state.policy);
  return { state, events, previous };
}
export function viewShift(id: string) {
  requireSafe(isId(id));
  const db = shiftDb('shifts', true);
  try {
    const { state, events, previous } = history(db, id);
    requireSafe(state);
    return { state, events, head: previous };
  } finally { db.close(); }
}
export function update(id: string, expected: number, kind: string, mutate: (s: Shift) => void, details: object = {}, initial?: Policy) {
  requireSafe(isId(id) && Number.isSafeInteger(expected));
  const db = shiftDb('shifts');
  try {
    db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS shifts(id TEXT,version INTEGER,body TEXT,hash TEXT,PRIMARY KEY(id,version)); BEGIN IMMEDIATE');
    const { state, previous } = history(db, id);
    requireSafe(initial ? !state && expected === 0 : state && state.version === expected);
    const shift: Shift = state ?? { id, version: 0, policy: validate(initial), state: 'draft', approved: false, next: 0, cursor: 0, reserved: 0, failures: 0 };
    // Late worker evidence may settle an intent, but cannot reopen or re-date a terminal shift.
    const terminal = ['completed','cancelled','review_required'].includes(shift.state)
      ? { state: shift.state, finished: shift.finished } : undefined;
    mutate(shift);
    if (terminal) Object.assign(shift, terminal);
    if (shift.state === 'paused') shift.approved = false;
    shift.version++;
    validate(shift.policy);
    const body = JSON.stringify({ shift, kind, utc: new Date().toISOString(), details });
    requireSafe(Buffer.byteLength(body) <= 32768);
    db.prepare('INSERT INTO shifts VALUES(?,?,?,?)').run(id, shift.version, body, digest(previous + body));
    db.exec('COMMIT');
    return shift;
  } finally { db.close(); }
}
export const configure = (input: unknown) => update(randomUUID(), 0, 'configured', () => {}, {}, validate(input));
export function transition(id: string, action: string, expected: number) {
  return update(id, expected, action, s => {
    requireSafe(!['completed','cancelled','review_required'].includes(s.state));
    if (action === 'cancel') { s.state = 'cancelled'; s.finished = Date.now(); s.approved = false; return; }
    requireSafe(deadline(s) > Date.now());
    if (action === 'pause') {
      requireSafe(['scheduled','active'].includes(s.state)); s.state = 'paused';
    } else if (action === 'start' || action === 'resume') {
      requireSafe(s.state === (action === 'start' ? 'draft' : 'paused') && !s.intent); s.state = 'scheduled'; s.approved = false;
    } else if (action === 'approve') {
      requireSafe(!s.intent && !s.approved && ['scheduled','active'].includes(s.state));
      if (s.policy.tasks.includes('repair')) {
        s.revision = currentRevision();
        requireSafe(s.revision !== 'unavailable');
      }
      s.approved = true;
    } else {
      requireSafe(!s.intent && ['draft','paused'].includes(s.state) && action.startsWith('mode:'));
      s.policy.mode = action.slice(5) as Mode; s.approved = false;
    }
  });
}
