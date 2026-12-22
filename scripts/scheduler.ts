import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Trusted, cooperative callbacks only. Scratch is disposable storage, NOT a sandbox.
export interface ScheduleTask {
  id: string;
  dependsOn?: readonly string[];
  cost: number; // maximum units reserved before dispatch
  risk: number; // 0..100, charged concurrently
  run(context: { scratch: string; signal: AbortSignal }): Promise<void | number>; // actual units, defaults to cost
}
export interface ScheduleOptions {
  runId: string;
  fingerprint: string; // caller binds base, policy, inputs and implementation version
  stateDir?: string;
  tasks: readonly ScheduleTask[];
  parallelism: number;
  budget: number;
  riskLimit: number;
  timeoutMs: number;
  signal?: AbortSignal;
}
type Status = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'deferred';
export interface ScheduleResult {
  runId: string;
  status: 'active' | 'completed' | 'failed' | 'cancelled' | 'deferred' | 'review_required' | 'timeout';
  deadline: number;
  spent: number;
  tasks: Record<string, Status>;
}
function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid schedule, incompatible recovery or unsafe storage');
}
const integer = (n: number, min: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const identifier = (s: string) => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(s);
const hash = (s: string) => createHash('sha256').update(s).digest('hex');

export async function runSchedule(options: ScheduleOptions): Promise<ScheduleResult> {
  const { runId, fingerprint, parallelism, budget, riskLimit, timeoutMs, signal } = options;
  requireValid(identifier(runId) && typeof fingerprint === 'string' && fingerprint.trim().length > 0);
  requireValid(integer(parallelism, 1, 32) && integer(budget, 0) && integer(riskLimit, 0, 100) && integer(timeoutMs, 1, 1_800_000));
  requireValid(Array.isArray(options.tasks) && integer(options.tasks.length, 1, 256));
  const tasks = options.tasks.map(({ id, cost, risk, dependsOn = [], run }) => {
    requireValid(identifier(id) && integer(cost, 1) && integer(risk, 0, 100) && typeof run === 'function');
    requireValid(Array.isArray(dependsOn) && dependsOn.length <= options.tasks.length && new Set(dependsOn).size === dependsOn.length);
    return { id, cost, risk, dependsOn: [...dependsOn], run };
  });
  // Lower-risk ready tasks dispatch first; equal-risk tasks keep caller order.
  tasks.sort((a, b) => a.risk - b.risk);
  const seen = new Set<string>();
  while (seen.size < tasks.length) {
    const next = tasks.find(t => !seen.has(t.id) && t.dependsOn.every(id => seen.has(id)));
    requireValid(next); // duplicate, unknown dependency or cycle
    seen.add(next.id);
  }
  const plan = hash(JSON.stringify([1, runId, fingerprint, parallelism, budget, riskLimit, timeoutMs, tasks]));
  const dir = resolve(options.stateDir ?? '.nightguard');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  requireValid(realpathSync.native(dir) === dir && lstatSync(dir).isDirectory());
  function open(name: string) {
    const path = join(dir, name);
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      const stat = lstatSync(path + suffix, { throwIfNoEntry: false });
      requireValid(!stat || (stat.isFile() && stat.nlink === 1));
    }
    return new DatabaseSync(path);
  }
  const lease = open('scheduler-lock.sqlite');
  let ledger: DatabaseSync | undefined;
  const controller = new AbortController();
  type Outcome = { id: string; used: number; status: Status; unsafe: boolean };
  const running = new Map<string, Promise<Outcome>>();
  let timer: NodeJS.Timeout | undefined;
  const cancel = () => controller.abort();
  try {
    lease.exec('BEGIN IMMEDIATE');
    const db = ledger = open('scheduler.sqlite');
    db.exec(`PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS schedule_events(seq INTEGER PRIMARY KEY, run TEXT NOT NULL, utc TEXT NOT NULL,
        plan TEXT NOT NULL, body TEXT NOT NULL, digest TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS schedule_history ON schedule_events(run,seq)`);
    const prior = db.prepare('SELECT * FROM schedule_events WHERE run=? ORDER BY seq DESC LIMIT 1').get(runId);
    let state: ScheduleResult = { runId, status: 'active', deadline: Date.now() + timeoutMs, spent: 0,
      tasks: Object.fromEntries(tasks.map(t => [t.id, 'pending'])) };
    // Each append is a single durable transaction: event and complete recovery snapshot.
    function save() {
      const body = JSON.stringify(state);
      db.prepare('INSERT INTO schedule_events(run,utc,plan,body,digest) VALUES(?,?,?,?,?)')
        .run(runId, new Date().toISOString(), plan, body, hash(plan + body));
    }
    if (prior) {
      requireValid(prior.plan === plan && typeof prior.body === 'string' && prior.digest === hash(plan + prior.body));
      state = JSON.parse(prior.body);
      if (state.status !== 'active') return state;
      if (Object.values(state.tasks).includes('running')) {
        state.status = 'review_required';
        save();
        return state;
      }
    } else save();

    async function execute(task: typeof tasks[number]): Promise<Outcome> {
      const result: Outcome = { id: task.id, used: task.cost, status: 'failed', unsafe: false };
      let scratch: string | undefined;
      try {
        scratch = mkdtempSync(join(dir, 'scratch-'));
        const original = lstatSync(scratch, { bigint: true });
        try {
          const used = await task.run({ scratch, signal: controller.signal });
          if (used !== undefined) {
            requireValid(integer(used, 0, task.cost));
            result.used = used;
          }
          result.status = 'completed';
        } finally {
          result.unsafe = true;
          const current = lstatSync(scratch, { bigint: true });
          requireValid(current.isDirectory() && current.dev === original.dev && current.ino === original.ino);
          rmSync(scratch, { recursive: true });
          result.unsafe = false;
        }
      } catch {
        result.status = controller.signal.aborted ? 'cancelled' : 'failed';
      }
      return result;
    }
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(cancel, Math.max(0, state.deadline - Date.now()));
    let stop: ScheduleResult['status'] | undefined;
    function checkStop() {
      if (Date.now() >= state.deadline) stop ??= 'timeout';
      if (signal?.aborted || controller.signal.aborted) stop ??= 'cancelled';
      if (stop) cancel();
    }
    for (;;) {
      checkStop();
      let capacity = riskLimit;
      for (const task of tasks) if (running.has(task.id)) capacity -= task.risk;
      // Reserve worst-case costs; a smaller receipt releases units to newly affordable tasks.
      for (const task of tasks) {
        checkStop();
        if (stop || running.size >= parallelism) break;
        if (state.tasks[task.id] !== 'pending' || task.cost > budget - state.spent || task.risk > capacity) continue;
        if (!task.dependsOn.every(id => state.tasks[id] === 'completed')) continue;
        state.tasks[task.id] = 'running';
        state.spent += task.cost;
        capacity -= task.risk;
        save();
        checkStop();
        if (stop) {
          state.tasks[task.id] = 'cancelled';
          state.spent -= task.cost;
          break;
        }
        running.set(task.id, execute(task));
      }
      if (!running.size) break;
      const result = await Promise.race(running.values());
      running.delete(result.id);
      checkStop();
      if (result.unsafe) stop = 'review_required';
      if (result.status === 'failed') stop ??= 'failed';
      if (stop) cancel();
      state.tasks[result.id] = stop && result.status === 'completed' ? 'cancelled' : result.status;
      state.spent -= tasks.find(t => t.id === result.id)!.cost - result.used;
      // Never checkpoint an interrupted batch as resumable.
      if (!stop) save();
    }
    for (const task of tasks) {
      if (state.tasks[task.id] === 'pending') state.tasks[task.id] = stop ? 'cancelled' : 'deferred';
    }
    state.status = stop ?? (Object.values(state.tasks).includes('deferred') ? 'deferred' : 'completed');
    save();
    return state;
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    if (running.size) {
      cancel();
      await Promise.allSettled(running.values());
    }
    try { ledger?.close(); } finally { lease.close(); }
  }
}
