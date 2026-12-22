import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { applyProposal, delegateVersion, reconstruct } from './delegation.ts';
import { mission } from './mission.ts';
import { stateDirectory } from './state-directory.ts';
import { manifestFile } from './workspace.ts';

const base = manifestFile('package.json');
test('untrusted output cannot extend scope or repeat a version', () => {
  for (const proposal of [null, {}, { version: 'invalid' }, { version: '1.2.3', script: 'bad' }, { version: '1.2.3; echo' }]) {
    assert.throws(() => applyProposal(base, proposal));
  }
  assert.throws(() => applyProposal('{"version":"1.2.3"}', { version: '1.2.3' }));
});

test('contract child, durable sealed patch and restart without redispatch', async () => {
  stateDirectory(); // Share the parent-owned test ledger with the crash probe.
  const proc = spawnSync(process.execPath, ['--import','tsx','scripts/mission-interrupt.mjs','receipt:repair','contract'], { encoding: 'utf8', timeout: 95000 });
  assert.equal(proc.status, 73, proc.stderr);
  const report = await mission({ resume: proc.stdout });
  const task = report.tasks[1].result;
  assert.equal(task.origin, 'contract-child');
  assert.equal(task.patch.attempt, 1);
  assert.equal(reconstruct(base, task.patch), manifestFile('candidate.json'));
  assert.throws(() => reconstruct(base, { ...task.patch, candidateHash: 'wrong' }));
  assert.equal(report.state, 'pending_approval');
  assert.equal(report.events.filter(e => e.kind === 'intent' && e.role === 'repair').length, 1);
  assert.equal(report.mergeAllowed, false);
  console.log('Offline contract:', report.id, task.patch.patchHash);
});
for (const scenario of ['refuse','hang','malformed','empty','oversized','extra','delete','edit']) {
  test(`isolated child rejects ${scenario}`, async () => {
    await assert.rejects(delegateVersion(base, scenario), /Delegation refused/);
    assert.equal(manifestFile('package.json'), base);
  });
}
