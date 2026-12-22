import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

test('scaffold guard cannot certify a directory missing required inputs', () => {
  const result = spawnSync(process.execPath, [resolve('scripts/check-scaffold.ts')], { cwd: 'fixtures', encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ENOENT.*tools\.ts/);
  assert.doesNotMatch(result.stdout, /No blocking/);
});
import { AgentWorkflowRunner } from '@future-agi/omega-core';

import { checkPolicy, loadPolicy } from './sandbox-policy.mjs';

test('all sandbox copies match the reviewed policy and unsafe overrides fail closed', () => {
  const policy = loadPolicy();
  for (const change of [{ mode: 'local' }, { network: 'full' }, { root: '..' },
    { inheritEnv: true }, { secretEnv: ['FIXTURE'] }, { env: { FIXTURE: 'fixture' } },
    { image: 'latest' }, { mounts: ['/'] }, { commandAllowlist: ['sh'] }]) {
    assert.throws(() => checkPolicy({ ...policy, ...change }), /Unapproved/);
  }
});

const json = path => JSON.parse(readFileSync(path, 'utf8'));

test('first-run matches the sandbox and cannot directly promote a release', () => {
  const policy = loadPolicy();
  const plan = json('.omega/first-run.json');
  const sandbox = plan.items.find(item => item?.id === 'sandbox-posture');
  assert.equal(sandbox.evidence, policy.image);
  assert.equal(sandbox.detail, `docker workspace; network ${policy.network}; ${policy.timeoutMs}ms cap`);
  assert.ok(plan.commands.includes('npm run gates'));
  assert.doesNotMatch(JSON.stringify(plan), /omega release create/);
  const framework = json('.omega/framework/nightguard-ai/omega.framework.json');
  const policies = framework.metadata.omega.framework.releaseCommandPlan.commands
    .flatMap(command => command.args).filter(arg => arg.startsWith('{"id":"framework-')).map(arg => JSON.parse(arg));
  assert.equal(policies.length, 2);
  assert.ok(policies.every(p => p.requireManualApproval));
  assert.ok(policies.find(p => p.id === 'framework-agent-release').requireSimulationPass);
});

test('one pinned Omega family in manifest, lockfile and installation', async () => {
  const lock = json('package-lock.json').packages;
  for (const [name, version] of Object.entries(json('package.json').dependencies)) {
    if (!name.startsWith('@future-agi/omega-')) continue;
    const dir = `node_modules/${name}`;
    assert.equal(version, '1.4.2');
    assert.deepEqual(Object.keys(lock).filter(key => key.endsWith(dir)), [dir]);
    assert.equal(lock[dir].version, version);
    assert.equal(json(`${dir}/package.json`).version, version);
    await import(name);
  }
});

test('Omega resumes a serialized checkpoint with a new runner', async () => {
  const graph = { id: 'baseline', name: 'Baseline', entryNodeIds: ['input'], outputNodeId: 'final',
    nodes: [{ id: 'input', kind: 'input' }, { id: 'final', kind: 'output' }],
    edges: [{ id: 'next', source: 'input', target: 'final', kind: 'next' }] };
  const input = { input: 'checkpoint fixture' };
  const snapshots = [];
  const run = await new AgentWorkflowRunner({ onCheckpoint: cp => snapshots.push(JSON.stringify(cp)) }).run(graph, input);
  assert.ok(snapshots.length >= 2);
  const resumed = await new AgentWorkflowRunner().resume(graph, input, {
    checkpoint: JSON.parse(snapshots[0]), runId: run.runId
  });
  assert.equal(resumed.status, run.status);
  assert.equal(resumed.output, input.input);
});

test('private runtime paths ignored and not tracked', () => {
  const paths = ['.agents', '.tirion', '.nightguard', '.omega/workspace', '.scannerwork'];
  const probes = [...paths.map(dir => `${dir}/fixture`), '.env', '.npmrc', 'fixture.key'];
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  assert.deepEqual(git('check-ignore', '--', ...probes).split(/\r?\n/), probes);
  assert.equal(git('ls-files', '--', ...paths, '.env', '.npmrc'), '');
});
