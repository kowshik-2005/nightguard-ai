import test from 'node:test';
import assert from 'node:assert/strict';
import { realpathSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { disposable, isolated, pinned, workerEnv, workerSettings } from './worker.ts';
import { headless } from './tirion-host.ts';
import { digest } from './workspace.ts';

const parent = realpathSync.native(tmpdir());
test('one-use home selects named provider and sends only its credential to a synthetic child', () => {
  let path;
  disposable(parent, (work, home) => {
    path = home;
    const env = workerEnv(home, 'fixture-model', 'synthetic-key', process.env.SystemRoot ?? '/');
    const text = readFileSync(env.TIRION_SETTINGS_PATH, 'utf8');
    assert.equal(text, workerSettings('fixture-model'));
    assert.match(text, /source = "environment", name = "NIGHTGUARD_WORKER_KEY"/);
    assert.match(text, /provider_profile = "nightguard"/);
    assert(!text.includes('synthetic-key'));
    assert.equal(pinned(env.TIRION_SETTINGS_PATH, digest(text)), env.TIRION_SETTINGS_PATH);
    assert.throws(() => pinned(env.TIRION_SETTINGS_PATH, '0'.repeat(64)));
    assert.deepEqual(Object.keys(env).sort(), ['APPDATA','LOCALAPPDATA','NIGHTGUARD_WORKER_KEY','PATH','SystemRoot','TEMP','TIRION_HOME','TIRION_SETTINGS_PATH','TMP','USERPROFILE']);
    const result = spawnSync(process.execPath, ['-e', `
      const e = process.env;
      if (e.NIGHTGUARD_WORKER_KEY !== 'synthetic-key') process.exit(3);
      if (e.SONAR_TOKEN || e.TIRION_HOME === process.cwd()) process.exit(4);
      if (!process.argv.includes('--ephemeral') || !process.argv.includes('--no-subagents')) process.exit(2);
    `, '--', ...headless], { cwd: work, env, shell: false, timeout: 10000 });
    assert.equal(result.status, 0, result.stderr?.toString().slice(0, 300));
  });
  assert(!existsSync(path));
});
test('refuses checkout, config injection and missing auth; cleans up after failure', () => {
  assert.throws(() => isolated(process.cwd(), () => {}));
  for (const value of ['', undefined, 'model\n[hooks]', '../model']) assert.throws(() => workerSettings(value));
  let path;
  assert.throws(() => disposable(parent, (_, home) => {
    path = home;
    workerEnv(home, 'model', '', parent);
  }));
  assert(path && !existsSync(path));
});
