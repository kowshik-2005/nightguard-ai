import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { DockerSandbox } from '@future-agi/omega-core';
import { loadPolicy } from './sandbox-policy.mjs';

// Only this fixed probe runs, in a new empty directory. No user-supplied commands.
const probe = String.raw`
const fs = require('node:fs');
const net = require('node:net');
const assert = require('node:assert/strict');
const read = path => fs.readFileSync(path, 'utf8').trim();
const [major, minor] = process.versions.node.split('.').map(Number);
assert(major > 22 || (major === 22 && minor >= 18));
assert(process.getuid() > 0);
assert.equal(process.cwd(), '/workspace');
assert(!Object.keys(process.env).some(k => /NIGHTGUARD_CANARY|TOKEN|SECRET|PASSWORD|API_KEY|AWS_|SSH_|PROXY/i.test(k)));
assert.match(read('/proc/self/status'), /^CapEff:\s+0+$/m);
assert.match(read('/proc/self/status'), /^NoNewPrivs:\s+1$/m);
assert.equal(read('/sys/fs/cgroup/memory.max'), '536870912');
assert.equal(read('/sys/fs/cgroup/pids.max'), '256');
const [quota, period] = read('/sys/fs/cgroup/cpu.max').split(' ');
assert.equal(Number(quota) / Number(period), 1);
assert(read('/proc/mounts').split('\n').some(line => line.includes(' / ') && line.split(' ')[3].startsWith('ro,')));
for (const path of ['/var/run/docker.sock','/run/secrets','/workspace/.git','/workspace/.env','/workspace/.omega','/mnt/c','/host_mnt']) assert(!fs.existsSync(path));
assert.throws(() => fs.writeFileSync('/home/node/forbidden', 'fixture'), { code: 'EROFS' });
fs.writeFileSync('local', 'ok');
assert.equal(read('local'), 'ok');
assert.deepEqual(fs.readdirSync('/sys/class/net'), ['lo']);
async function connect(host, port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, host);
    socket.setTimeout(2000, () => socket.destroy(new Error('probe timed out')));
    socket.once('connect', () => { socket.destroy(); resolve(); });
    socket.once('error', reject);
  });
}
(async () => {
  const server = net.createServer(s => s.end());
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const port = server.address().port;
  try {
    await connect('127.0.0.1', port);
    await assert.rejects(connect('192.0.2.1', port), { code: 'ENETUNREACH' });
    await assert.rejects(connect('host.docker.internal', port), e => ['ENETUNREACH','ENOTFOUND','EAI_AGAIN'].includes(e.code));
    await assert.rejects(require('node:dns').promises.resolve4('fixture.invalid'), e => ['ECONNREFUSED','ETIMEOUT','ESERVFAIL'].includes(e.code));
    console.log(JSON.stringify({ node: process.version, uid: process.getuid(), isolated: true }));
  } finally { server.close(); }
})();`;

test('Omega DockerSandbox: offline, non-root, limited and isolated', async () => {
  const policy = loadPolicy();
  const inspect = execFileSync('docker', ['image', 'inspect', policy.image, '--format', '{{.Id}} {{.Config.User}}'], { encoding: 'utf8', timeout: 15000 });
  assert.equal(inspect.trim(), `${policy.image} node`);
  for (const dir of ['.omega', policy.root]) {
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir);
    assert(lstatSync(dir).isDirectory() && realpathSync(dir) === resolve(dir));
  }
  const root = mkdtempSync(join(resolve(policy.root), 'probe-'));
  process.env.NIGHTGUARD_CANARY = 'synthetic';
  try {
    const box = new DockerSandbox({ ...policy, root, memory: '512m', cpus: 1 });
    writeFileSync(join(root, 'probe.cjs'), probe, { flag: 'wx' });
    writeFileSync(join(root, 'timeout.cjs'), `
      require('node:fs').writeFileSync('container-id', require('node:os').hostname());
      setInterval(() => {}, 1000);
    `, { flag: 'wx' });
    const result = await box.run({ command: 'node', args: ['probe.cjs'] });
    assert.equal(result.timedOut, false);
    assert.equal(result.exitCode, 0, result.stderr.slice(0, 850));
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.isolated, true);
    console.log('Verified', policy.image, receipt.node, 'uid', receipt.uid);
    const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 5000 }).trim();
    const running = box.run({ command: 'node', args: ['timeout.cjs'], timeoutMs: 8000 });
    const idFile = join(root, 'container-id');
    try {
      for (let i = 0; i < 60 && !lstatSync(idFile, { throwIfNoEntry: false }); i++) {
        await Promise.race([delay(100), running.then(() => { throw new Error('Probe stopped before inspection'); })]);
      }
      const id = readFileSync(idFile, 'utf8');
      assert.match(id, /^[a-f0-9]{12}$/);
      const format = '{{.Image}} {{.HostConfig.NetworkMode}} {{.HostConfig.Privileged}} {{.HostConfig.ReadonlyRootfs}} {{range .Mounts}}{{.Type}}:{{.Destination}} {{end}}';
      const settings = docker('container', 'inspect', '--format', format, id);
      const fields = settings.split(' ');
      assert.deepEqual(fields.slice(0, 4), [policy.image, 'none', 'false', 'true']);
      assert.deepEqual(fields.slice(4).filter(m => m !== 'tmpfs:/tmp'), ['bind:/workspace']);
      assert.equal((await running).timedOut, true);
      assert.equal(docker('ps', '-aq', '--filter', `id=${id}`), '');
    } finally {
      await running;
    }
  } finally {
    delete process.env.NIGHTGUARD_CANARY;
    rmSync(root, { recursive: true });
  }
});
