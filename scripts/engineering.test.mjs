import test from 'node:test';
import assert from 'node:assert/strict';
import { mission } from './mission.ts';
import { openStore } from './mission-store.ts';
import { remember, recall } from './knowledge.ts';
import { compareRepairs, diagnose, regression, strategies } from './repair-engine.ts';

test('durable Omega recall cites receipts without promoting fixtures, bounded even at a tiny budget', async () => {
  const report = await mission({ start: 'fixture' });
  const record = remember(report.id);
  assert.equal(record.kind, 'history');
  assert.deepEqual(remember(report.id), record);
  const result = await recall('invalid-version');
  assert(result.selected.some(e => e.mission === report.id && e.kind === 'history'));
  assert(result.contextBytes <= result.budget);
  assert.deepEqual((await recall('invalid-version', 5)).selected, []);
  await assert.rejects(recall('secret'));
  await assert.rejects(recall('version', 1801));
  const review = compareRepairs([report.id]);
  assert.equal(review.recommendedForReview, null);
  assert.equal(review.mergeAllowed, false);
  assert.throws(() => compareRepairs([report.id, report.id]));
});

test('incomplete operations cannot be promoted; failed observations aggregate by rule', async () => {
  const id = crypto.randomUUID();
  const db = openStore();
  try { db.save({ id, target: 'fixture', state: 'review_required', terminal: true, deadline: 0, fingerprint: 'offline-test' }); }
  finally { db.close(); }
  assert.equal(remember(id).kind, 'failure');
  assert((await recall('failure')).patterns['no-finding:review_required'] >= 1);
  assert.throws(() => compareRepairs([id]));
});

test('generated regression reproduces the defect, independently checks scope, and rejects base drift', () => {
  const base = '{"name":"example","version":"x"}';
  const [cause] = diagnose(base);
  assert.equal(cause.strategies.length, 2);
  const options = strategies(base, base, '{"version":"2.0.1"}');
  assert.equal(options[0].strategy, 'restore-reviewed-version');
  assert.deepEqual(options.map(o => o.passed), [true, false]);
  const check = candidate => regression(cause.regression, base, candidate);
  assert(check(base.replace('"x"','"1.2.3"')).passed);
  assert(!check(base.replace('"x"','"01.2.3"')).passed);
  assert(!check('{"name":"other","version":"1.2.3"}').passed);
  assert(!check('{').passed);
  assert.throws(() => regression(cause.regression, base + ' ', base));
  const missing = '{"version":"1.0.0"}';
  assert(regression(diagnose(missing)[0].regression, missing, '{"name":"n","version":"1.0.0"}').passed);
  assert(!regression(diagnose('{')[0].regression, '{', '{}').passed);
});
