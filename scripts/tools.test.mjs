import test from 'node:test';
import assert from 'node:assert/strict';
import { linkSync, renameSync, rmSync, symlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTools } from '../tools.ts';
import { DockerSandbox } from '@future-agi/omega-core';
import { excerpt } from './workspace.ts';
import { reviewedSkills } from '../skills.ts';

function scope(t, approve = async () => true) {
  const { tools, view, guardrailChecks } = createTools(approve);
  t.after(() => { if (view.root) rmSync(view.root, { recursive: true }); });
  const call = (name, args) => tools.execute(`terminal_${name}`, args, { runId: 'fixture' });
  return { call, view, tools, guard: id => guardrailChecks.find(c => c.id === id).check({ stage: 'output' }) };
}
const file = { path: 'scratch/a.json', text: '{}', prior: 'absent' };

test('SDK registers every specified tool and skill; closed schemas reject extra and missing keys', async t => {
  const { tools, call } = scope(t);
  const spec = JSON.parse(readFileSync('omega.agent.json', 'utf8'));
  assert.deepEqual(tools.list().map(tool => tool.name).sort(), [...spec.tools].sort());
  assert.deepEqual(reviewedSkills.map(s => s.name).sort(), [...spec.skills].sort());
  for (const tool of tools.list()) {
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.equal((await call(tool.name.slice(9), {})).ok, false);
  }
  for (const [name, input] of [['list', { path: '.' }], ['write', file], ['read', { path: 'package.json' }], ['exec', { path: 'package.json', check: 'json' }]]) {
    assert.equal((await call(name, { ...input, command: 'node' })).ok, false);
  }
});

test('ordered pagination, bounded read and redaction', async t => {
  const { call } = scope(t);
  assert.equal(excerpt('password=synthetic', 9, 10), '[redacted]');
  const first = await call('list', { path: '.', limit: 2 });
  assert.equal(first.ok, true);
  assert.equal(first.content.next, 2);
  const rest = await call('list', { path: '.', cursor: first.content.next });
  const names = [...first.content.entries, ...rest.content.entries];
  assert.deepEqual(names, [...new Set(names)].sort());
  assert(!names.some(name => name.startsWith('.')));
  const read = await call('read', { path: 'package.json', offset: 1, limit: 8 });
  assert.equal(read.content.content, readFileSync('package.json', 'utf8').slice(1, 9));
  assert.match(read.content.sha256, /^[a-f0-9]{64}$/);
  for (const limit of [-1, 0, 4097, 1.5, '3']) assert.equal((await call('read', { path: 'package.json', limit })).ok, false);
});

test('deny traversal, alternate streams, aliases, private paths and arbitrary checks', async t => {
  const { call } = scope(t);
  for (const path of ['../package.json', 'C:foo', 'C:/repo', '\\\\server\\share', '/etc', 'scratch/../a.json', 'scratch/a.json:x', 'scratch/con.txt', 'scratch/A.txt', 'scratch/a.txt.', '.env', '.git', '.tirion', 'package.JSON', 'scratch/a\u0000.txt']) {
    for (const kind of ['read', 'write', 'list']) assert.equal((await call(kind, kind === 'write' ? { ...file, path } : { path })).ok, false);
  }
  for (const check of ['node', 'json; echo', 'syntax', 'constructor', '--eval', null]) assert.equal((await call('exec', { path: 'package.json', check })).ok, false);
});

test('write requires out-of-band approval and rejects binary, excessive and sensitive data', async t => {
  const denied = scope(t, async () => false);
  assert.equal((await denied.call('write', file)).ok, false);
  assert.equal(denied.view.root, '');
  const { call } = scope(t);
  for (const text of ['x\0', 'x'.repeat(16385), '🌙'.repeat(5000), 'api_key=synthetic', 'Bearer synthetic']) {
    assert.equal((await call('write', { ...file, text })).ok, false);
  }
  assert.equal((await call('write', { ...file, path: 'package.json' })).ok, false);
});

test('atomic create, stale digest rejection, replacement, interrupted approval and finish gate', async t => {
  let interrupt = false;
  const { call, guard } = scope(t, async () => { if (interrupt) throw new Error('cancelled'); return true; });
  const created = await call('write', file);
  assert.equal(created.ok, true);
  assert.equal((await call('write', file)).ok, false);
  const updated = await call('write', { ...file, text: '[]', prior: created.content.sha256 });
  assert.equal(updated.ok, true);
  assert.equal((await call('write', { ...file, prior: created.content.sha256 })).ok, false);
  assert.equal((await call('read', { path: file.path })).content.content, '[]');
  interrupt = true;
  assert.equal((await call('write', { ...file, prior: updated.content.sha256 })).ok, false);
  assert.equal((await call('read', { path: file.path })).content.content, '[]');
  assert.deepEqual((await call('list', { path: 'scratch' })).content.entries, ['a.json']);
  assert.equal((await guard('test-before-finish')).action, 'block');
});

test('timeouts, unavailable Docker and oversized output fail closed without raw output', async t => {
  const { call, guard } = scope(t);
  const mock = t.mock.method(DockerSandbox.prototype, 'run', async () => { throw new Error('fixture unavailable'); });
  const execute = () => call('exec', { path: 'package.json', check: 'json' });
  assert.equal((await execute()).ok, false);
  mock.mock.mockImplementation(async command => {
    assert.equal(command.timeoutMs, 20000);
    return { timedOut: true, exitCode: 0, stdout: 'verified' };
  });
  const timeout = await execute();
  assert.equal(timeout.ok, false);
  assert.match(JSON.stringify(timeout), /Verification timeout/);
  mock.mock.mockImplementation(async () => ({ timedOut: false, exitCode: 0, stdout: 'fixture'.repeat(20000) }));
  const tooLong = await execute();
  assert.equal(tooLong.ok, false);
  assert(JSON.stringify(tooLong).length < 2048);
  assert.equal(mock.mock.callCount(), 3);
  assert.equal((await guard('test-before-finish')).action, 'block');
});

test('reject hardlinks, oversized replacements and junction swap during approval', async t => {
  let swap = false;
  const { view, call, guard } = scope(t, async () => {
    if (swap) {
      renameSync(join(view.root, 'scratch'), join(view.root, 'old'));
      symlinkSync(join(view.root, 'artifacts'), join(view.root, 'scratch'), 'junction');
    }
    return true;
  });
  const result = await call('write', file);
  const path = join(view.root, file.path);
  const alias = join(view.root, 'alias');
  linkSync(path, alias);
  assert.equal((await call('read', { path: file.path })).ok, false);
  rmSync(alias);
  writeFileSync(path, Buffer.alloc(65537));
  assert.equal((await call('read', { path: file.path })).ok, false);
  writeFileSync(path, file.text);
  swap = true;
  assert.equal((await call('write', { ...file, prior: result.content.sha256 })).ok, false);
  assert.equal((await guard('preserve-user-work')).action, 'block');
});
