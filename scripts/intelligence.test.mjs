import assert from 'node:assert/strict';
import test from 'node:test';
import { repository } from './intelligence.ts';

test('AST graph resolves local imports and discovers transitive test impact', () => {
  const result = repository('freshRoot', ['scripts/workspace.ts']);
  const dependencies = path => result.graph.find(node => node.path === path).dependencies;
  assert.ok(dependencies('scripts/intelligence.ts').includes('scripts/workspace.ts'));
  assert.deepEqual(dependencies('scripts/intelligence.test.mjs'), ['scripts/intelligence.ts']);
  assert.ok(result.impact.tests.includes('scripts/intelligence.test.mjs'));
  assert.ok(result.impact.tests.includes('scripts/mission.test.mjs'));
  const subprocess = repository('', ['scripts/mission-interrupt.mjs']);
  for (const caller of ['scripts/mission.test.mjs', 'scripts/delegation.test.mjs']) {
    assert.ok(dependencies(caller).includes('scripts/mission-interrupt.mjs'));
    assert.ok(subprocess.impact.tests.includes(caller));
  }
  assert.equal(result.context[0].path, 'scripts/workspace.ts');
  assert.ok(result.context[0].line > 1);
  assert.equal(result.context.length, 8);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  dependencies('scripts/intelligence.ts').length = 0;
  const warm = repository('freshRoot', ['scripts/workspace.ts']);
  assert.equal(warm.index.parsed, 0);
  assert.equal(warm.index.reused, warm.index.files);
  assert.deepEqual(warm.impact, result.impact);
  assert.deepEqual(warm.context, result.context);
});

test('literal text is not searchable; no source, query or arbitrary path passes through', () => {
  const result = repository('opaqueprobe997112', []);
  assert.deepEqual(result.context, []);
  assert.deepEqual(result.impact.tests, []);
  assert.doesNotMatch(JSON.stringify(result), /opaqueprobe997112|freshRoot|import |export /);
  assert.throws(() => repository('', ['../outside.ts']), /Policy denied/);
  assert.throws(() => repository('x'.repeat(513), []), /Policy denied/);
});
