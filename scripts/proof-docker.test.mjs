import test from 'node:test';
import assert from 'node:assert/strict';
import { mission } from './mission.ts';
import { manifestFile } from './workspace.ts';
import { applyProposal } from './delegation.ts';
import { recheckProof, validateProof, repositoryBaseline, repositoryRegression } from './proof.ts';
import { source, investigate } from './roles.ts';
import { digest } from './workspace.ts';

test('repository baseline requires a real policy failure in the offline sandbox', async () => {
  const { base } = source('tirion');
  if (!investigate(base).findings.length) return assert.rejects(repositoryBaseline(base));
  const receipt = await repositoryBaseline(base);
  assert.equal(receipt.hash, digest(base));
  assert.equal(receipt.failed, 1);
  assert.equal(receipt.exit, 1);
  assert.equal(receipt.skipped, 0);
  // Local test vector only; no execution receipt, ledger entry or Cloud claim.
  const change = { op: Object.hasOwn(JSON.parse(base), 'version') ? 'replace' : 'add', path: '/version', value: '0.1.0' };
  const candidate = applyProposal(base, { version: change.value });
  const after = await repositoryRegression(base, { origin: 'tirion', baseHash: digest(base), image: receipt.image,
    candidateHash: digest(candidate), change, patchHash: digest(JSON.stringify(change)) });
  assert.equal(after.suite, receipt.suite);
  assert.equal(after.hash, digest(candidate));
  assert.equal(after.failed, 0);
  assert.equal(after.exit, 0);
});

test('real base failure and candidate pass; synthetic Sonar gate cannot produce live proof', async () => {
  const report = await mission({ start: 'proof' });
  const verdict = report.tasks.at(-1).result;
  assert.equal(report.state, 'pending_approval', verdict.reason);
  const { status, sha256, evidence } = verdict.proof;
  const submission = report.events.find(e => e.kind === 'fixture.submission').submission;
  const base = manifestFile('package.json');
  assert.equal(status, 'fixture_only');
  assert.equal(evidence.before.failed, 1);
  assert.equal(evidence.issue.baseHash, evidence.before.hash);
  assert.equal(evidence.approval, 'pending');
  assert.throws(() => validateProof({ ...evidence, approval: 'approved' }, base, submission, report.id));
  assert.throws(() => validateProof({ ...evidence, issue: undefined }, base, submission, report.id));
  assert.equal(evidence.after.failed, 0);
  assert.equal(recheckProof(evidence, sha256, base, submission, report.id), 'fixture_only');
  assert.equal(report.mergeAllowed, false);
  for (const change of [{ tests: 0 }, { skipped: 1 }, { exit: 1 }, { hash: 'bad' }]) {
    const changed = { ...evidence, after: { ...evidence.after, ...change } };
    assert.throws(() => validateProof(changed, base, submission, report.id));
  }
  assert.throws(() => validateProof(evidence, base + ' ', submission, report.id));
  assert.throws(() => validateProof(evidence, base, { ...submission, source: 'live' }, report.id));
  evidence.after.outputHash = '0'.repeat(64);
  assert.throws(() => recheckProof(evidence, sha256, base, submission, report.id));
  const replay = await mission({ resume: report.id });
  assert.equal(replay.tasks.at(-1).result.proof.sha256, sha256);
  console.log('Fixture proof', report.id, sha256);
});
