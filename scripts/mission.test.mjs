import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess, { spawnSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { stateDirectory } from './state-directory.ts';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { recovery } from './evidence.ts';
import { mission, retryRead } from './mission.ts';
import { openStore, checked } from './mission-store.ts';
import { investigate, source } from './roles.ts';

test('safe read retries are bounded; policy and storage errors are not retried', async () => {
  for (const code of ['EBUSY', 'EPERM', 'ENOSPC']) {
    const attempts = [];
    await assert.rejects(retryRead(() => { throw Object.assign(new Error(code), { code }); }, n => attempts.push(n)), { code });
    assert.deepEqual(attempts, code === 'EBUSY' ? [1, 2, 3] : [1]);
  }
});

test('storage failure rolls back intent and event atomically', async () => {
  const store = openStore();
  const id = crypto.randomUUID();
  try {
    assert.throws(() => store.transaction(() => {
      store.event(id, 'intent');
      throw new Error('simulated ENOSPC');
    }), /ENOSPC/);
    assert.deepEqual(store.report({ id }).events, []);
  } finally { store.close(); }
});

// Simulate a clean, fixed HEAD in both processes even in a dirty development checkout.
function fixedGit(cp, sync, revision) {
  const spawn = cp.spawnSync;
  const git = process.platform === 'win32' ? 'C:\\Program Files\\Git\\cmd\\git.exe' : '/usr/bin/git';
  cp.spawnSync = (command, args, options) => command === git
    ? { status: 0, stdout: args.includes('rev-parse') ? revision : '' }
    : spawn(command, args, options);
  sync();
  return () => { cp.spawnSync = spawn; sync(); };
}
const head = 'a'.repeat(40);
test.after(fixedGit(childProcess, syncBuiltinESMExports, head));
function interrupt(point, revision = head) {
  stateDirectory(); // Parent must own the ledger even when this probe runs alone.
  const setup = `import cp from 'node:child_process'; import {syncBuiltinESMExports as sync} from 'node:module'; (${fixedGit})(cp, sync, ${JSON.stringify(revision)});`;
  const child = spawnSync(process.execPath, ['--import', 'tsx', '--import', 'data:text/javascript,' + encodeURIComponent(setup), 'scripts/mission-interrupt.mjs', point], { encoding: 'utf8', timeout: 30000 });
  assert.equal(child.status, 73, child.stderr);
  assert.match(child.stdout, /^[a-f0-9-]{36}$/);
  return child.stdout;
}

test('prioritization, authorized targets, clean branch and report-only replay', async () => {
  assert.throws(() => source('../'));
  assert.deepEqual(investigate('{}').findings.map(f => f.priority), [1, 2]);
  assert.equal(investigate('{').findings[0].rule, 'invalid-json');
  const clean = await mission({ start: 'clean' });
  assert.equal(clean.state, 'clean');
  assert.deepEqual(clean.tasks.map(t => t.role), ['investigator']);
  assert.deepEqual(await mission({ report: clean.id }), clean);
  assert.deepEqual(await mission({ resume: clean.id }), clean);
});

test('exclusive writer, checksum rejection and no dispatch after interruption with ambiguous intent', async () => {
  const store = openStore();
  try { assert.throws(() => openStore(), /locked/); } finally { store.close(); }
  assert.throws(() => checked({ body: '{}', hash: 'bad' }));
  for (const point of ['intent:investigator', 'effect:repair']) {
    const id = interrupt(point);
    const report = await mission({ resume: id });
    assert.equal(report.state, 'review_required');
    assert.equal(report.tasks.at(-1).status, 'started');
    assert.deepEqual(await mission({ resume: id }), report);
  }
});

for (const point of ['checkpoint:investigating', 'receipt:repair']) {
  test(`fresh process recovery: ${point}`, async () => {
    const id = interrupt(point);
    const before = await mission({ report: id });
    const report = await mission({ resume: id });
    assert.equal(report.state, 'awaiting_artifact');
    assert.equal(report.tasks[1].result.dispatch, 'disabled');
    assert.deepEqual(report.events.filter(e => e.kind === 'completed').map(e => e.role), ['investigator','repair']);
    assert.equal(report.events.filter(e => e.kind === 'intent').length, 2);
    assert.equal(report.events.filter(e => e.kind === 'reuse').length, point === 'receipt:repair' ? 1 : 0);
    assert.equal(report.tasks[0].id, before.tasks[0].id);
    assert.equal(new Set(report.events.map(e => e.workflowRunId).filter(Boolean)).size, 2);
    assert.deepEqual(report.events.filter(e => e.kind === 'agent.handoff').map(e => e.taskId), report.tasks.map(t => t.id));
    assert.equal(report.mergeAllowed, false);
    console.log('Recovery', id, point, report.state, 'intents=2');
  });
}

test('missing checkpoint, stale and unknown revisions stop before any new work', async () => {
  for (const [point, revision, freshness] of [['ready', head, 'current'], ['checkpoint:investigating', 'b'.repeat(40), 'stale'], ['checkpoint:investigating', 'unavailable', 'unknown']]) {
    const id = interrupt(point, revision);
    const before = await mission({ report: id });
    assert.equal(before.events[1].revision, revision);
    const plan = recovery(id);
    assert.equal(plan.currentRevision, head);
    assert.equal(plan.freshness, freshness);
    assert.equal(plan.next, 'manual_review');
    const report = await mission({ resume: id });
    assert.equal(report.state, 'review_required');
    assert.deepEqual(report.tasks, before.tasks);
    assert.deepEqual(report.events.slice(0, -1), before.events);
    assert.deepEqual(await mission({ resume: id }), report);
  }
});

test('a failed sealed handoff rolls back completion, operation and flight head', () => {
  const store = openStore();
  const id = crypto.randomUUID(), m = { id, state: 'ready' };
  assert.notEqual(stateDirectory(), resolve('.nightguard'));
  const db = new DatabaseSync(join(stateDirectory(), 'missions.sqlite'));
  try {
    store.save(m);
    db.exec(`CREATE TRIGGER "intent-${id}" BEFORE INSERT ON flight_seals
      WHEN EXISTS (SELECT 1 FROM events WHERE seq=NEW.seq AND mission='${id}' AND kind='intent')
      BEGIN SELECT RAISE(ABORT, 'intent failure'); END`);
    assert.throws(() => store.begin({ ...m }, 'investigator', 'investigating'), /intent failure/);
    assert.deepEqual(store.load(id), m);
    assert.equal(store.operation(id, 'investigator'), undefined);
    assert.deepEqual(store.report(m).events, []);
    db.exec(`DROP TRIGGER "intent-${id}"`);
    const taskId = store.begin(m, 'investigator', 'investigating');
    const before = store.flight(id);
    db.exec(`CREATE TRIGGER "fail-${id}" BEFORE INSERT ON flight_seals
      WHEN EXISTS (SELECT 1 FROM events WHERE seq=NEW.seq AND mission='${id}' AND kind='agent.handoff')
      BEGIN SELECT RAISE(ABORT, 'handoff failure'); END`);
    assert.throws(() => store.complete(m, 'investigator', taskId, { findings: [] }, 'clean'), /handoff failure/);
    assert.equal(store.operation(id, 'investigator').status, 'started');
    assert.deepEqual(store.flight(id), before);
  } finally {
    db.exec(`DROP TRIGGER IF EXISTS "intent-${id}"; DROP TRIGGER IF EXISTS "fail-${id}"`);
    db.close();
    store.close();
  }
});

test('fingerprint drift and expired budget stop before dispatch', async () => {
  for (const change of [{ fingerprint: 'stale' }, { deadline: 0 }]) {
    const id = interrupt('checkpoint:investigating');
    const store = openStore();
    try { store.save({ ...store.load(id), ...change }); } finally { store.close(); }
    const guard = recovery(id);
    assert.equal(guard.expired, change.deadline === 0);
    assert.equal(guard.next, guard.expired ? 'manual_review' : 'resume_checkpoint');
    const report = await mission({ resume: id });
    assert.equal(report.state, 'review_required');
    assert.equal(report.tasks.length, 1);
  }
});
