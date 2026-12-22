import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { inspectAdapters, validateAdapterPatch } from './adapters.ts';

const fixture = file => readFile(new URL(`../fixtures/adapters/${file}`, import.meta.url), 'utf8');

test('isolated TS and JS repairs reproduce, fix and preserve existing checks', async () => {
  const files = ['quota.ts', 'balance.js'];
  const before = await Promise.all(files.map(fixture));
  const [results, repeat] = await Promise.all([inspectAdapters(), inspectAdapters()]);
  assert.deepEqual(results, repeat);
  assert.deepEqual(results.map(r => r.file), files);
  assert.deepEqual(await Promise.all(files.map(fixture)), before);
  assert.deepEqual(JSON.parse(JSON.stringify(results)), results);
  for (const result of results) {
    assert.deepEqual(result.baseline, { regression: false, existing: true });
    assert.deepEqual(result.candidate, { regression: true, existing: true });
    assert.notEqual(result.baseHash, result.candidateHash);
    assert.equal(result.passed, true);
  }
});

test('only exact single-operator changes on classified fixtures are accepted', async () => {
  const file = 'quota.ts';
  const base = (await fixture(file)).replaceAll('\r\n', '\n');
  const fixed = base.replace('<', '<=');
  for (const candidate of [base, fixed + 'throw Error();', fixed.replace('used', 'other'),
    fixed.replace('<=', '>='), fixed + ' '.repeat(512)]) {
    assert.throws(() => validateAdapterPatch(file, base, candidate), /Unsupported/);
  }
  for (const invalid of [fixed, base + 'process.exit();', base.replace('used <', 'limit <'),
    base.replace('limit;', 'limit + 1;'), '('.repeat(1024)]) {
    assert.throws(() => validateAdapterPatch(file, invalid, invalid.replace('<', '<=')), /Unsupported/);
  }
  assert.throws(() => validateAdapterPatch('../quota.ts', base, fixed), /Unsupported/);
});
