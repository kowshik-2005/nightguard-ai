import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { runSchedule } from './scheduler.ts';

function setup(t) {
  const stateDir = mkdtempSync(join(tmpdir(), 'scheduler-'));
  t.after(() => rmSync(stateDir, { recursive: true, force: true }));
  return { stateDir, runId: 'demo', fingerprint: 'base-policy-v1', parallelism: 2, budget: 10, riskLimit: 70, timeoutMs: 5000 };
}
const task = (id, run, dependsOn = []) => ({ id, cost: 4, risk: 30, run, dependsOn });

test('bounded overlap, independent disposable scratch, dependency joins and reclaimed budget', async t => {
  const opts = setup(t);
  const dirs = new Set();
  let active = 0, peak = 0, finished = 0;
  async function work({ scratch }) {
    dirs.add(scratch);
    assert.deepEqual(readdirSync(scratch), []);
    writeFileSync(join(scratch, 'output'), 'local');
    peak = Math.max(peak, ++active);
    await delay(15);
    active--;
    finished++;
    return 1;
  }
  const tasks = [task('join', async ctx => { assert.equal(finished, 3); return work(ctx); }, ['a', 'b', 'c']),
    ...['a', 'b', 'c'].map(id => task(id, work))];
  const result = await runSchedule({ ...opts, tasks });
  assert.equal(result.status, 'completed');
  assert.equal(peak, 2);
  assert.equal(result.spent, 4);
  assert.equal(dirs.size, 4);
  for (const path of dirs) assert.equal(existsSync(path), false);
  assert.deepEqual(await runSchedule({ ...opts, tasks }), result);
  assert.equal(finished, 4);
  await assert.rejects(runSchedule({ ...opts, tasks, fingerprint: 'changed' }));
});

test('risk capacity serializes eligible work and defers unsafe work and descendants', async t => {
  let active = 0;
  async function work() { assert.equal(active++, 0); await delay(10); active--; return 0; }
  const result = await runSchedule({ ...setup(t), riskLimit: 40, tasks: [task('a', work), task('b', work),
    { ...task('high', work), risk: 41 }, task('child', work, ['high']), { ...task('expensive', work), cost: 11 }] });
  assert.equal(result.status, 'deferred');
  assert.deepEqual(result.tasks, { a: 'completed', b: 'completed', high: 'deferred', child: 'deferred', expensive: 'deferred' });
});

test('lower risk work has priority for scarce budget even when listed last', async t => {
  const calls = [];
  const result = await runSchedule({ ...setup(t), budget: 4, tasks: [task('high', async () => { calls.push('high'); }),
    { ...task('low', async () => { calls.push('low'); }), risk: 5 }] });
  assert.equal(result.status, 'deferred');
  assert.deepEqual(calls, ['low']);
});

test('invalid graphs never dispatch', async t => {
  const opts = setup(t);
  let calls = 0;
  const work = async () => { calls++; };
  for (const tasks of [[task('a', work, ['missing'])], [task('a', work), task('a', work)],
    [task('a', work, ['b']), task('b', work, ['a'])]]) await assert.rejects(runSchedule({ ...opts, tasks }));
  assert.equal(calls, 0);
});

for (const reason of ['cancelled', 'timeout', 'failed']) test(`${reason}: drain callbacks, discard scratch and block children`, async t => {
  const opts = setup(t);
  const controller = new AbortController();
  let drained = false, child = false;
  const tasks = [task('a', async ({ signal }) => {
    await delay(5000, undefined, { signal }).catch(() => { drained = true; });
  }), task('b', async () => {
    if (reason === 'failed') throw new Error('private');
    if (reason === 'cancelled') controller.abort();
  }), task('c', async () => { child = true; }, ['a'])];
  const result = await runSchedule({ ...opts, tasks, signal: controller.signal, timeoutMs: reason === 'timeout' ? 500 : 5000 });
  assert.equal(result.status, reason);
  assert.ok(drained && !child);
  assert.ok(!readdirSync(opts.stateDir).some(name => name.startsWith('scratch-')));
});

test('competing owner cannot recover an active run', async t => {
  const opts = setup(t);
  const tasks = [task('a', async () => { await delay(50); })];
  const first = runSchedule({ ...opts, tasks });
  await assert.rejects(runSchedule({ ...opts, tasks }), /locked/);
  assert.equal((await first).status, 'completed');
});

test('process death after intent requires review without repeating any callback', async t => {
  const opts = setup(t);
  const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import { runSchedule } from './scripts/scheduler.ts';
    const task = ${task.toString()};
    await runSchedule({ ...${JSON.stringify(opts)}, tasks: [task('a', async () => {}), task('b', async () => process.exit(73), ['a'])] });
  `], { encoding: 'utf8', timeout: 10000 });
  assert.equal(child.status, 73, child.stderr);
  let calls = 0;
  const work = async () => { calls++; };
  const result = await runSchedule({ ...opts, tasks: [task('a', work), task('b', work, ['a'])] });
  assert.equal(result.status, 'review_required');
  assert.deepEqual(result.tasks, { a: 'completed', b: 'running' });
  assert.equal(calls, 0);
});
