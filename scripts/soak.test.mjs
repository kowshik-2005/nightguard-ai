import test from 'node:test';
import assert from 'node:assert/strict';
import { soak } from './soak.mjs';

test('offline sampler respects pressure and budgets', async () => {
  const paused = await soak(1, 100, () => 0);
  assert.equal(paused.status, 'paused-memory');
  assert.equal(paused.journalBytes, 0);
  const sample = await soak(1, 100, () => 2 ** 31);
  assert.equal(sample.completed, 1);
  assert(sample.journalBytes > 0);
  await assert.rejects(soak(10000, 60000));
  await assert.rejects(soak(0));
});
