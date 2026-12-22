import test from 'node:test';
import assert from 'node:assert/strict';
import { evidence, recovery } from './evidence.ts';
import { mission } from './mission.ts';
import { openStore } from './mission-store.ts';
import { digest } from './workspace.ts';
import { currentRevision } from './revision.ts';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { isAbsolute } from 'node:path';

test('revision attribution uses trusted Git and refuses dirty, missing or malformed results', t => {
  const head = 'a'.repeat(40);
  const results = [head, '', head, '?? file', 'invalid', undefined];
  const spawn = t.mock.method(childProcess, 'spawnSync', (file, args, options) => {
    assert.ok(isAbsolute(file));
    assert.notEqual(options.env.PATH, process.env.PATH);
    assert.equal(options.shell, false);
    assert.equal(args[0], '--no-optional-locks');
    const stdout = results.shift();
    return stdout === undefined ? { status: null, error: Error('missing') } : { status: 0, stdout };
  });
  syncBuiltinESMExports();
  try {
    assert.equal(currentRevision(), head);
    for (let i = 0; i < 3; i++) assert.equal(currentRevision(), 'unavailable');
    assert.equal(spawn.mock.callCount(), 6);
  } finally {
    spawn.mock.restore();
    syncBuiltinESMExports();
  }
});

test('fixture export is bounded, reproducible, read-only and never live', async () => {
  const m = await mission({ start: 'fixture' });
  const { sha256, ...packet } = evidence(m.id);
  assert.equal(sha256, digest(JSON.stringify(packet)));
  assert.equal(packet.classification, 'incomplete');
  assert.equal(packet.mergeAllowed, false);
  assert.equal(packet.flight.integrity, 'chained');
  assert.equal(packet.flight.count, m.events.length);
  const plan = recovery(m.id);
  assert.equal(plan.terminal, true);
  assert.equal(plan.redispatchAllowed, false);
  assert.deepEqual(plan.operations.map(t => t.status), ['done', 'done', 'not_started']);
  assert.doesNotMatch(JSON.stringify([packet, plan]), /package\.json|allowedPaths|workflowRunId|traceId|taskId|signature"/);
  assert.deepEqual(evidence(m.id), { ...packet, sha256 });
});

test('unconfirmed intent is routed to manual review without replay or mutation', () => {
  const id = crypto.randomUUID();
  const store = openStore();
  try {
    const m = { id, target: 'fixture', state: 'ready', fingerprint: digest('test'), deadline: Date.now() + 60000 };
    store.save(m);
    store.event(id, 'created');
    store.begin(m, 'investigator', 'investigating');
    store.event(id, 'read', { traceId: 'private-test-value', attempt: 2 });
  } finally { store.close(); }
  const plan = recovery(id);
  assert.equal(plan.next, 'manual_review');
  assert.equal(plan.operations[0].status, 'unconfirmed');
  assert.equal(plan.retries, 1);
  assert.equal(plan.revision, null);
  assert.equal(plan.freshness, 'unknown');
  assert.equal(plan.redispatchAllowed, false);
  assert.equal(evidence(id).flight.count, 3);
  assert.doesNotMatch(JSON.stringify([plan, evidence(id)]), /private-test-value/);
});

test('rejects non-mission identifiers', () => {
  for (const read of [evidence, recovery]) assert.throws(() => read('../not-a-mission'));
});
