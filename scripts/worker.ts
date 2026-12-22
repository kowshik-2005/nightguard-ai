import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { digest, requireSafe } from './workspace.js';

// The parent is an operator-owned private directory outside any checkout.
export function isolated<T>(parent: string, run: (work: string, home: string) => T): T {
  requireSafe(isAbsolute(parent) && realpathSync.native(parent) === parent && lstatSync(parent).isDirectory());
  const rel = relative(realpathSync('.'), parent);
  requireSafe(isAbsolute(rel) || rel.startsWith(`..${sep}`));
  for (let p = parent; ; p = dirname(p)) {
    for (const name of ['.git', '.tirion', 'tirion-settings.toml']) requireSafe(!existsSync(join(p, name)));
    if (dirname(p) === p) break;
  }
  return disposable(parent, run);
}

export function disposable<T>(parent: string, run: (work: string, home: string) => T): T {
  const root = mkdtempSync(join(parent, 'nightguard-'));
  try {
    const work = join(root, 'work'), home = join(root, 'home');
    mkdirSync(work, { mode: 0o700 });
    mkdirSync(home, { mode: 0o700 });
    return run(work, home);
  } finally { rmSync(root, { recursive: true }); }
}

export function pinned(file: string, hash: string) {
  requireSafe(isAbsolute(file) && realpathSync.native(file) === file && lstatSync(file).isFile());
  requireSafe(/^[a-f0-9]{64}$/.test(hash) && digest(readFileSync(file)) === hash);
  return file;
}

export function workerSettings(model: string) {
  requireSafe(typeof model === 'string' && /^[a-zA-Z0-9][\w.-]{0,95}$/.test(model));
  return `[provider_profiles.nightguard]
service = "openai"
authentication = { primary = { source = "environment", name = "NIGHTGUARD_WORKER_KEY" } }

[model_profiles.repair]
provider_profile = "nightguard"
base_model = "${model}"

[roles]
build = "repair"

[hooks]
enabled = false
`;
}

export function workerEnv(home: string, model: string, key: string, systemRoot: string) {
  const settings = workerSettings(model);
  requireSafe(typeof key === 'string' && /^[!-~]{8,1024}$/.test(key) && isAbsolute(systemRoot));
  const config = join(home, 'config');
  mkdirSync(config);
  const file = join(config, 'user-settings.toml');
  writeFileSync(file, settings, { flag: 'wx', mode: 0o600 });
  return { SystemRoot: systemRoot, PATH: join(systemRoot, 'System32'), TEMP: home, TMP: home, USERPROFILE: home, LOCALAPPDATA: home, APPDATA: home,
    TIRION_HOME: home, TIRION_SETTINGS_PATH: file, NIGHTGUARD_WORKER_KEY: key };
}
