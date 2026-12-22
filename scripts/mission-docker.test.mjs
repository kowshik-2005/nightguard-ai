import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mission } from './mission.ts';
import { stateDirectory } from './state-directory.ts';

for (const target of ['candidate', 'malformed', 'rejected']) {
  test(`real Omega agents and Docker: ${target}`, async () => {
    const report = await mission({ start: target });
    const roles = ['investigator', 'repair', 'guardian'];
    assert.deepEqual(report.tasks.map(t => t.role), roles);
    assert.deepEqual(report.events.filter(e => e.kind === 'workflow.step.finished' && roles.includes(e.nodeId)).map(e => e.nodeId), roles);
    assert(report.events.every(e => Number.isFinite(Date.parse(e.utc))));
    const verdict = report.tasks[2].result;
    assert.equal(verdict.candidateHash, report.tasks[1].result.candidateHash);
    assert.equal(report.mergeAllowed, false);
    assert.equal(report.state, target === 'candidate' ? 'pending_approval' : 'rejected');
    if (target === 'malformed') assert.equal(verdict.reason, 'docker-check-failed');
    else assert.equal(verdict.check.exitCode, 0);
    if (target === 'candidate') assert(report.events.some(e => e.kind === 'workflow.step.waiting' && e.nodeId === 'review'));
    assert.deepEqual(await mission({ resume: report.id }), report);
    console.log(report.id, report.state, verdict.reason, report.events[1].traceId);
  });
}

test('crash at Omega waiting checkpoint retains the review gate', async () => {
  stateDirectory(); // Share the parent-owned test ledger with the crash probe.
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/mission-interrupt.mjs', 'phase:waiting', 'candidate'], { encoding: 'utf8', timeout: 45000 });
  assert.equal(child.status, 73, child.stderr);
  const after = await mission({ resume: child.stdout });
  assert.equal(after.state, 'pending_approval');
  assert.equal(after.mergeAllowed, false);
  assert.equal(after.events.filter(e => e.kind === 'intent').length, 3);
});

test('crash after durable Guardian receipt reuses real Docker result before approval', async () => {
  stateDirectory(); // Share the parent-owned test ledger with the crash probe.
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/mission-interrupt.mjs', 'receipt:guardian', 'candidate'], { encoding: 'utf8', timeout: 45000 });
  assert.equal(child.status, 73, child.stderr);
  const before = await mission({ report: child.stdout });
  const after = await mission({ resume: child.stdout });
  assert.equal(after.state, 'pending_approval');
  assert.deepEqual(after.tasks, before.tasks);
  assert.equal(after.events.filter(e => e.kind === 'intent').length, 3);
  assert.equal(after.events.filter(e => e.kind === 'completed').length, 3);
  assert.deepEqual(after.events.filter(e => e.kind === 'reuse').map(e => e.role), ['guardian']);
  console.log('Recovered', after.id, after.tasks[2].id, after.state, 'three intents, one guardian reuse');
});
