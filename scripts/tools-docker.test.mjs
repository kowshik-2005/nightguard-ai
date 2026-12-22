import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { createTools } from '../tools.ts';

for (const [check, path, text, expected] of [
  ['json', 'package.json', null, true],
  ['syntax', 'scratch/probe.mjs', 'throw new Error("must not execute")', true],
  ['text', 'artifacts/report.md', 'local fixture', true],
  ['json', 'scratch/bad.json', '{invalid_fixture', false],
  ['syntax', 'scratch/bad.mjs', 'const invalid_fixture = ;', false]
]) {
  test(`registered Docker ${check}: ${path}`, async t => {
    process.env.NIGHTGUARD_CANARY = 'synthetic';
    const { tools, view, guardrailChecks } = createTools(async () => true);
    t.after(() => {
      delete process.env.NIGHTGUARD_CANARY;
      if (view.root) rmSync(view.root, { recursive: true });
    });
    const finish = () => guardrailChecks.find(c => c.id === 'test-before-finish').check({ stage: 'output' });
    const ctx = { runId: 'docker-fixture' };
    if (text) {
      const write = await tools.execute('terminal_write', { path, text, prior: 'absent' }, ctx);
      assert.equal(write.ok, true);
      assert.equal((await finish()).action, 'block');
    }
    const result = await tools.execute('terminal_exec', { check, path }, ctx);
    assert.equal(result.ok, expected);
    assert.equal((await finish()).action, expected ? 'pass' : 'block');
    assert(!JSON.stringify(result).includes('invalid_fixture'));
    if (expected) {
      assert.equal(result.content.exitCode, 0);
      assert.equal(result.content.check, check);
      assert.match(result.content.sha256, /^[0-9a-f]{64}$/);
      assert.match(result.content.image, /^sha256:/);
    }
  });
}
