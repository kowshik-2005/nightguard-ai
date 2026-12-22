import { spawnSync } from 'node:child_process';

// A commit alone cannot represent local edits. Refuse a dirty tree for live attribution.
export function currentRevision(): string {
  const git = (...args: string[]) => {
    const result = spawnSync('git', ['--no-optional-locks', ...args], { shell: false, timeout: 5000, maxBuffer: 65536,
      encoding: 'utf8', windowsHide: true, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' } });
    return result.status === 0 && !result.error ? result.stdout.trim() : undefined;
  };
  const head = git('rev-parse', '--verify', 'HEAD');
  return head && /^[a-f0-9]{40,64}$/.test(head) && git('status', '--porcelain', '--untracked-files=normal') === '' ? head : 'unavailable';
}
