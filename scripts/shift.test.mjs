import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { completion, configure, deadline, permitted, transition, update, validate, viewShift } from './shift.ts';
import { runShift, failure } from './night.ts';
import { control, query } from './control.ts';
import { mission } from './mission.ts';
import { briefing, renderBrief } from './briefing.ts';
import { digest } from './workspace.ts';
import { resources, resourceSchema } from './resources.ts';

const policy = { mode: 'manual', repository: 'nightguard-local', objective: 'inspect', tasks: ['repository'],
  start: new Date().toISOString(), hours: 6, risk: 10, requests: 0, costMicros: 0 };
const live = { ...policy, objective: 'maintain', tasks: ['repair','repository'], risk: 70, requests: 1, costMicros: null };

test('explicit scope, budgets, risk and exact schema; all modes deny unapproved external work', () => {
  for (const mode of ['manual','assisted','auto','night']) for (const hours of [6,8,12]) {
    const s = { policy: validate({ ...live, mode, hours }), state: 'scheduled', approved: false, reserved: 0 };
    assert.equal(s.policy.tasks[0], 'repository');
    assert.equal(permitted(s,'repository',Date.now()), mode !== 'manual');
    assert(!permitted(s,'repair',Date.now()));
    s.approved = true;
    assert(permitted(s,'repair',Date.now()));
    assert(!permitted(s,'repair',deadline(s)));
    assert(!permitted(s,'impact',Date.now()));
    assert(!permitted({ ...s, reserved: 1 },'repair',Date.now()));
    assert(!permitted({ ...s, policy: { ...s.policy, costMicros: 100 } },'repair',Date.now()));
  }
  for (const delta of [{ repository: '..' }, { risk: 8 }, { hours: 1 }, { tasks: ['shell'] }, { extra: true }, { mode: 'unlimited' },
    { requests: 1 }, { costMicros: -1 }, { start: 'today' }, { tasks: ['repository','repository'] }]) assert.throws(() => configure({ ...policy, ...delta }));
});

test('durable transitions fence stale requests, revoke approvals and prohibit reopening terminal shifts', () => {
  const { id } = configure(policy);
  transition(id, 'start', 1);
  assert.throws(() => transition(id, 'cancel', 1));
  transition(id, 'approve', 2);
  assert.throws(() => transition(id, 'mode:night', 3));
  assert(!transition(id, 'pause', 3).approved);
  transition(id, 'mode:night', 4);
  transition(id, 'resume', 5);
  transition(id, 'cancel', 6);
  assert.throws(() => transition(id, 'resume', 7));
  assert.equal(viewShift(id).events.length, 7);
  assert.equal(briefing(id).actualUsage, null);
  assert.match(renderBrief(briefing(id)), /unknown/);
});

test('briefing joins the original journal to linked evidence without exposing receipt payloads', async () => {
  const m = await mission({ start: 'fixture' });
  const { id } = configure(policy);
  transition(id, 'start', 1);
  update(id, 2, 'intent', s => { s.intent = 'repository'; }, { task: 'repository', free: 12000 });
  update(id, 3, 'linked', s => { s.missionId = m.id; }, { missionId: m.id });
  const receipt = { mission: m.id, hidden: 'private-value' };
  const hash = digest(JSON.stringify(receipt));
  update(id, 4, 'receipt', s => { delete s.intent; s.lastReceipt = hash; }, { task: 'repository', elapsedMs: 17, receipt });
  update(id, 5, 'dead-letter', () => {}, { task: 'repository', receipt, hidden: 'private-value' });
  const result = query(`/v1/schedules/${id}/briefing`);
  assert(!JSON.stringify(result).includes('private-value'));
  assert.equal(result.recentBlockers[0].details.receipt, hash);
  const { timeline, allMissions, recentMissions, head, next, nextPage } = result;
  const journal = viewShift(id);
  assert.equal(head, journal.head);
  assert.equal(nextPage, null);
  assert.equal(typeof next, 'string');
  assert.deepEqual(timeline.map(({ version, utc, kind }) => ({ version, utc, kind })),
    journal.events.map(({ version, utc, kind }) => ({ version, utc, kind })));
  assert.equal(timeline[2].task, 'repository');
  assert.equal(timeline[3].missionId, m.id);
  assert.equal(timeline[4].receipt, hash);
  assert.equal(timeline[4].missionId, m.id);
  assert(!JSON.stringify(timeline).match(/private-value|free|details/));
  assert.deepEqual(allMissions, recentMissions);
  assert.deepEqual(allMissions[0].passport, query(`/v1/missions/${m.id}/evidence`));
  assert.equal(allMissions[0].revision, allMissions[0].passport.revision);
  assert.deepEqual(allMissions[0].flight.map(e => e.seq), m.events.map(e => e.seq));
});

test('runner pauses revoke approval and resume requires fresh authorization', async t => {
  const free = t.mock.method(os, 'freemem', () => 2 * 1024 ** 3);
  syncBuiltinESMExports();
  t.after(() => { free.mock.restore(); syncBuiltinESMExports(); });
  for (const mode of ['manual','auto']) {
    // A finite cost cap always blocks repair, even if worker credentials exist.
    const { id } = configure({ ...live, mode, costMicros: 0 });
    transition(id, 'start', 1);
    update(id, 2, 'fixture', s => { s.cursor = 1; s.approved = true; });
    const paused = await runShift(id, new AbortController().signal, true);
    assert.equal(paused.state, 'paused');
    assert.equal(paused.approved, false);
    assert.equal(transition(id, 'resume', paused.version).approved, false);
    assert.equal(viewShift(id).events.some(e => e.kind === 'intent'), false);
  }
});

test('cancelled shifts retain terminal time and late worker evidence without replay', async () => {
  for (const kind of ['failure','dead-letter']) {
    const { id } = configure(policy);
    transition(id, 'start', 1);
    update(id, 2, 'intent', s => { s.intent = 'repository'; s.state = 'active'; });
    const cancelled = transition(id, 'cancel', 3);
    assert.deepEqual(await runShift(id, new AbortController().signal, true), cancelled);
    const details = kind === 'failure' ? { cause: 'policy-or-execution' } : { receipt: { summary: { state: 'failed' } } };
    update(id, cancelled.version, kind, s => {
      delete s.intent;
      s.state = 'review_required'; s.finished = cancelled.finished + 1000;
      if (kind === 'failure') s.failures++; else s.lastReceipt = 'fixture';
    }, details);
    const { state, events } = viewShift(id);
    assert.equal(state.state, 'cancelled');
    assert.equal(state.finished, cancelled.finished);
    assert.equal(state.intent, undefined);
    assert.equal(kind === 'failure' ? state.failures : state.lastReceipt, kind === 'failure' ? 1 : 'fixture');
    assert.equal(events.at(-1).kind, kind);
    assert.deepEqual(events.at(-1).details, details);
  }
});

test('process termination with outstanding intent quarantines work without replay', async () => {
  const { id } = configure({ ...policy, mode: 'auto' });
  transition(id, 'start', 1);
  const proc = spawn(process.execPath, ['--import','tsx','--input-type=module','-e', `
    import { update, shiftDb } from './scripts/shift.ts';
    const lease = shiftDb('runner');
    lease.exec('BEGIN IMMEDIATE');
    update('${id}', 2, 'intent', s => { s.intent = 'repository'; s.state = 'active'; });
    process.send('committed');
    setInterval(() => {}, 1000);
  `], { timeout: 30000, stdio: ['ignore','ignore','ignore','ipc'] });
  const exit = once(proc, 'exit');
  try {
    const [message] = await once(proc, 'message', { signal: AbortSignal.timeout(20000) });
    assert.equal(message, 'committed');
    await assert.rejects(runShift(id, new AbortController().signal, true), /locked/);
  } finally {
    assert(proc.kill('SIGKILL'));
    await exit;
  }
  const result = await runShift(id, new AbortController().signal, true);
  assert.equal(result.state, 'review_required');
  assert.equal(viewShift(id).events.filter(e => e.kind === 'intent').length, 1);
  assert.equal(briefing(id).tasks, 0);
  assert.equal((await runShift(id, new AbortController().signal, true)).version, result.version);
});

test('only transient reads are retryable; consecutive unresolved charges open a route circuit', () => {
  const error = Object.assign(new Error(), { code: 'EAGAIN' });
  assert.equal(failure(error, false), 'transient-read');
  assert.equal(failure(error, true), 'unknown-effect');
  assert.equal(failure({ code: 'ENOSPC' }, false), 'resource-pressure');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(resourceSchema);
    const account = resources(db, {});
    for (const intent of ['one','two','three']) { account.reserve(intent, 'route'); account.uncertain(intent); }
    assert(!account.ready('route'));
    assert.throws(() => account.reserve('four', 'route'));
    assert(account.ready('different'));
  } finally { db.close(); }
});

test('a receipt, idle time or an unresolved repair cannot establish night completion', () => {
  const base = { policy: { ...policy, mode: 'night' }, started: Date.now(), lastReceipt: 'fixture', failures: 0 };
  const receipts = [{ kind: 'receipt', utc: policy.start, details: { task: 'repository' } }];
  assert.equal(completion(base, []),'review_required');
  assert.equal(completion(base, receipts),'review_required');
  assert.equal(completion({ ...base, policy, needsReview: true }, receipts),'review_required');
  assert.equal(completion({ ...base, policy }, receipts),'completed');
});

test('future shifts persist waiting without launching work; cancellation is terminal', async () => {
  const draft = configure({ ...policy, mode: 'night', start: new Date(Date.now() + 600000).toISOString() });
  transition(draft.id, 'start', 1);
  const s = await runShift(draft.id, new AbortController().signal, true);
  assert.equal(s.state, 'scheduled');
  assert.equal(s.cursor, 0);
  assert(s.heartbeat && !s.started);
  transition(s.id, 'cancel', s.version);
  const report = briefing(s.id);
  assert.equal(report.state,'cancelled');
  assert.equal(report.elapsedMs,0);
  assert.equal(report.verified,0);
});

test('real loopback roles, mutation conflicts, event stream and replay cannot dispatch a mission', async t => {
  const read = randomBytes(32).toString('hex'), admin = randomBytes(32).toString('hex');
  assert.throws(() => control(read, read));
  const server = control(read, admin);
  t.after(() => server.close());
  await once(server,'listening');
  const base = `http://127.0.0.1:${server.address().port}/v1`;
  const post = (path, data, key = admin) => fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  assert.equal((await post('/schedules',policy,read)).status,403);
  const { id } = await (await post('/schedules',{ ...policy, mode: 'night' })).json();
  const path = `/schedules/${id}/actions`;
  assert.equal((await post(path,{ action: 'start', expected: 1 })).status,200);
  assert.equal((await post(path,{ action: 'start', expected: 1 })).status,409);
  assert.equal((await post(path,{ action: 'cancel', expected: 2 })).status,200);
  assert.equal(query(`/v1/schedules/${id}/briefing`).state, 'cancelled');
  const m = await mission({ start: 'fixture' });
  const url = `/missions/${m.id}`;
  const res = await fetch(base + url + '/stream', { headers: { authorization: `Bearer ${read}` }, signal: AbortSignal.timeout(10000) });
  assert.equal(res.headers.get('content-type'),'text/event-stream');
  const reader = res.body.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value), /data: /);
  await reader.cancel();
  assert.equal(query('/v1' + url + '/evidence').classification,'incomplete');
  assert.equal(query('/v1' + url + '/agents').agents.length,3);
  assert.equal(query('/v1' + url + '/recovery').redispatchAllowed,false);
  assert.deepEqual(await mission({report:m.id}),m);
});
