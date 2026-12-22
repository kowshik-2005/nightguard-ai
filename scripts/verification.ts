import { DockerSandbox } from '@future-agi/omega-core';
import { join } from 'node:path';
import { rmSync, writeFileSync } from 'node:fs';
import { loadPolicy } from './sandbox-policy.mjs';
import { digest, freshRoot, requireSafe } from './workspace.js';

// This program is fixed. Only the data file varies. Never evaluate candidate code.
const verifier = `
const fs = require('node:fs');
const assert = require('node:assert/strict');
assert(process.getuid() > 0);
assert.deepEqual(fs.readdirSync('/sys/class/net'), ['lo']);
assert(!Object.keys(process.env).some(k => /NIGHTGUARD_CANARY|TOKEN|SECRET|PASSWORD|API_KEY|AWS_|SSH_|PROXY/i.test(k)));
assert.equal(fs.readFileSync('/sys/fs/cgroup/memory.max','utf8').trim(), '536870912');
assert.match(fs.readFileSync('/proc/self/status','utf8'), /^NoNewPrivs:\\s+1$/m);
if (process.argv[2] === 'text') {
  assert(fs.statSync('input.mjs').size > 0);
} else if (process.argv[2] === 'json') {
  JSON.parse(fs.readFileSync('input.mjs', 'utf8'));
} else {
  const result = require('node:child_process').spawnSync(process.execPath, ['--check','input.mjs'], {stdio:'ignore', timeout:8000});
  assert.equal(result.status, 0);
}
console.log('verified');`;

let busy = false;
export async function verifyFile(check: string, path: string, text: string) {
  requireSafe(!busy && ((check === 'text' && /\.(txt|md)$/.test(path)) || (check === 'json' && path.endsWith('.json')) || (check === 'syntax' && path.endsWith('.mjs'))));
  const policy = loadPolicy();
  const root = freshRoot();
  busy = true;
  try {
    writeFileSync(join(root, 'verify.cjs'), verifier, { flag: 'wx' });
    writeFileSync(join(root, 'input.mjs'), text, { flag: 'wx' });
    const box = new DockerSandbox({ ...policy, root, memory: '512m', cpus: 1 });
    const result = await box.run({ command: 'node', args: ['verify.cjs', check], timeoutMs: 20000 });
    if (result.timedOut) throw new Error('Verification timeout');
    requireSafe(result.exitCode === 0 && result.stdout === 'verified\n');
    return { check, path, sha256: digest(text), image: policy.image, exitCode: 0 };
  } finally {
    busy = false;
    rmSync(root, { recursive: true });
  }
}
