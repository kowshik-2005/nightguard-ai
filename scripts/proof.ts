import { workerSettings } from './worker.js';
import { repairInput } from './optimization.js';
import { isDeepStrictEqual } from 'node:util';
import { DockerSandbox } from '@future-agi/omega-core';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { loadPolicy } from './sandbox-policy.mjs';
import { repairProjection } from './roles.js';
import { digest, freshRoot, requireSafe, sensitiveFile } from './workspace.js';
import { reconstruct, type Patch } from './delegation.js';

// The reviewed suite is identical on both sides. No npm scripts or repository code run.
function suiteFor(live: boolean) {
  return `const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const data = JSON.parse(fs.readFileSync('manifest.json','utf8'));
test('isolated and private', () => {
  assert(process.getuid() > 0);
  assert.deepEqual(fs.readdirSync('/sys/class/net'), ['lo']);
  assert.equal(data.private, true);
  assert.equal(data.name, '${live ? 'nightguard-ai' : 'nightguard-controlled-fixture'}');
});
test('stable version', () => assert.match(${live ? "data.version ?? ''" : 'data.version'}, /^\\d+\\.\\d+\\.\\d+$/));`;
}
const driver = `const fs = require('node:fs');
const assert = require('node:assert/strict');
assert(process.getuid() > 0);
assert.deepEqual(fs.readdirSync('/sys/class/net'), ['lo']);
const run = require('node:child_process').spawnSync(process.execPath, ['--test','--test-reporter=tap','suite.cjs'], {encoding:'utf8',timeout:10000,maxBuffer:32768,killSignal:'SIGKILL'});
if (run.error || run.signal || run.stderr) process.exit(2);
process.stdout.write(run.stdout);
process.exitCode = run.status;`;
export type Receipt = { hash: string; suite: string; image: string; exit: number; tests: number; failed: number; skipped: number; outputHash: string; utc: string };
export async function repositoryBaseline(base: string) {
  repairProjection(base);
  return runSuite(base, true, true);
}
export async function repositoryRegression(base: string, patch: Patch) {
  requireSafe(patch.origin === 'tirion');
  const candidate = reconstruct(base, patch);
  return runSuite(candidate, false, true);
}
async function runSuite(text: string, baseline: boolean, live: boolean): Promise<Receipt> {
  const suite = suiteFor(live);
  requireSafe(!sensitiveFile(text, 'package.json') && Buffer.byteLength(text) <= 16384);
  const policy = loadPolicy();
  const root = freshRoot();
  try {
    for (const [file, bytes] of Object.entries({ 'manifest.json': text, 'suite.cjs': suite, 'driver.cjs': driver })) {
      writeFileSync(join(root, file), bytes, { flag: 'wx' });
    }
    const box = new DockerSandbox({ ...policy, root, memory: '512m', cpus: 1 });
    const result = await box.run({ command: 'node', args: ['driver.cjs'], timeoutMs: 20000 });
    const tap = result.stdout;
    requireSafe(!result.timedOut && !result.stderr && result.exitCode === Number(baseline));
    requireSafe(/^ok 1 - isolated and private$/m.test(tap) && /^# tests 2$/m.test(tap) && /^# skipped 0$/m.test(tap));
    requireSafe(/^# cancelled 0$/m.test(tap) && /^# todo 0$/m.test(tap));
    requireSafe(baseline ? /^not ok 2 - stable version$/m.test(tap) && /ERR_ASSERTION/.test(tap) && /^# fail 1$/m.test(tap)
      : /^ok 2 - stable version$/m.test(tap) && /^# fail 0$/m.test(tap));
    return { hash: digest(text), suite: digest(suite), image: policy.image, exit: result.exitCode, tests: 2,
      failed: Number(baseline), skipped: 0, outputHash: digest(tap), utc: new Date().toISOString() };
  } finally { rmSync(root, { recursive: true }); }
}

// NightGuard transport contract. The trusted scanner service must bind the response to the exact request.
export type Submission = { project: string; taskId: string; candidateHash: string; source: 'fixture' | 'live'; organization?: string; region?: string; revision?: string };
export type Reader = {
  revision?(analysisId: string, signal: AbortSignal): Promise<{ project: string; organization: string; analysisId: string; revision: string }>;
  task(id: string, signal: AbortSignal): Promise<{ task: { id: string; componentKey: string; status: string; analysisId?: string } }>;
  gate(analysisId: string, signal: AbortSignal): Promise<{ analysisId: string; projectStatus: { status: string; ignoredConditions?: boolean } }>;
};
export async function pollGate(submission: Submission, reader: Reader, timeoutMs = 30000) {
  const { taskId, project } = submission;
  requireSafe(/^[\w-]{1,128}$/.test(taskId) && project.length && timeoutMs > 0 && timeoutMs <= 30000);
  const controller = new AbortController();
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('Gate deadline')); }, timeoutMs);
  });
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { task } = await Promise.race([reader.task(taskId, controller.signal), deadline]);
      requireSafe(task.id === taskId && task.componentKey === project);
      if (['PENDING', 'IN_PROGRESS'].includes(task.status)) {
        if (attempt === 4) break;
        // Spread the same five reads over the deadline, reserving time for gate verification.
        await Promise.race([delay(Math.floor(timeoutMs / 5), undefined, { signal: controller.signal }), deadline]);
        continue;
      }
      requireSafe(task.status === 'SUCCESS' && task.analysisId && /^[\w-]{1,128}$/.test(task.analysisId));
      if (submission.source === 'live') {
        requireSafe(reader.revision && submission.organization && submission.revision === submission.candidateHash);
        const exact = await Promise.race([reader.revision(task.analysisId, controller.signal), deadline]);
        requireSafe(exact.analysisId === task.analysisId && exact.revision === submission.candidateHash &&
          exact.organization === submission.organization && exact.project === project);
      }
      const gate = await Promise.race([reader.gate(task.analysisId, controller.signal), deadline]);
      requireSafe(gate.analysisId === task.analysisId && gate.projectStatus.status === 'OK' && !gate.projectStatus.ignoredConditions);
      return { ...submission, analysisId: task.analysisId, gate: 'OK' as const };
    }
    throw new Error('Polling budget exhausted');
  } finally { clearTimeout(timer!); controller.abort(); }
}

export type Evidence = { issue: { path: 'package.json'; rule: 'invalid-version'; baseHash: string }; approval: 'pending'; missionId: string; patch: Patch; before: Receipt; after: Receipt; sonar: Awaited<ReturnType<typeof pollGate>> };
export function checkOptimizedRepair(base: string, execution: NonNullable<Patch['execution']>) {
  const data = JSON.parse(base);
  const expected = repairInput(data.name === 'nightguard-ai' ? repairProjection(base) : data);
  const model = execution.modelReceipt;
  requireSafe(execution.requestHash === digest(expected.text) && isDeepStrictEqual(execution.optimization, expected.metrics));
  requireSafe(model?.role === 'repair' && model.provider === 'tirion-openai' && model.fallback === false && model.requests === 1);
  requireSafe(execution.settingsHash === digest(workerSettings(model.model)) && model.usage === null);
  requireSafe(Number.isSafeInteger(model.responseBytes) && model.responseBytes > 0 && model.responseBytes <= 32768);
  requireSafe(model.promptBytes === expected.metrics.inputBytes && Number.isFinite(model.latencyMs) && model.latencyMs >= 0);
}
export function validateProof(proof: Evidence, base: string, expected: Submission, missionId: string) {
  const { patch, before, after, sonar } = proof;
  requireSafe(proof.approval === 'pending' && proof.issue?.rule === 'invalid-version' && proof.issue.path === 'package.json' && proof.issue.baseHash === digest(base));
  requireSafe(!/^\d+\.\d+\.\d+$/.test(JSON.parse(base).version));
  requireSafe(patch.attempt === 1 && /^[\w-]{1,128}$/.test(sonar.analysisId) && /^[\w-]{1,128}$/.test(sonar.taskId));
  if (sonar.source === 'live') {
    const execution = patch.execution;
    requireSafe(execution?.transport === 'tool-denied-cli' && execution.exit === 0 && Date.parse(execution.started) <= Date.parse(execution.finished));
    repairProjection(base);
    requireSafe(execution.repositoryRevision && /^[a-f0-9]{40,64}$/.test(execution.repositoryRevision));
    const first = execution.baseline;
    requireSafe(first && first.hash === digest(base) && first.suite === before.suite && first.image === patch.image);
    requireSafe(first.tests === 2 && first.failed === 1 && first.skipped === 0 && first.exit === 1);
    requireSafe(/^[a-f0-9]{64}$/.test(first.outputHash) && Date.parse(first.utc) <= Date.parse(execution.started));
    checkOptimizedRepair(base, execution);
    requireSafe([execution.requestHash, execution.responseHash, execution.cliHash, execution.settingsHash].every(h => /^[a-f0-9]{64}$/.test(h)));
    requireSafe(expected.region && expected.region === sonar.region);
    requireSafe(expected.organization && expected.organization === sonar.organization && expected.revision === after.hash && sonar.revision === expected.revision);
  }
  const candidate = reconstruct(base, patch);
  requireSafe(proof.missionId === missionId && before.hash === digest(base) && after.hash === digest(candidate));
  for (const receipt of [before, after]) {
    requireSafe(receipt.tests === 2 && receipt.skipped === 0 && receipt.suite === digest(suiteFor(sonar.source === 'live')) && receipt.image === patch.image);
    requireSafe(/^[a-f0-9]{64}$/.test(receipt.outputHash) && Number.isFinite(Date.parse(receipt.utc)));
  }
  requireSafe(before.failed === 1 && before.exit === 1 && after.failed === 0 && after.exit === 0);
  requireSafe(sonar.taskId === expected.taskId && sonar.project === expected.project && sonar.source === expected.source);
  requireSafe(sonar.candidateHash === expected.candidateHash && expected.candidateHash === after.hash && sonar.analysisId && sonar.gate === 'OK');
  requireSafe(sonar.source === 'fixture' ? patch.origin === 'contract-child' : sonar.source === 'live' && patch.origin === 'tirion');
  return { evidence: proof, sha256: digest(JSON.stringify(proof)), status: sonar.source === 'fixture' ? 'fixture_only' : 'verified' };
}

export function recheckProof(proof: Evidence, trustedDigest: string, base: string, submission: Submission, missionId: string) {
  const sealed = validateProof(proof, base, submission, missionId);
  requireSafe(sealed.sha256 === trustedDigest);
  return sealed.status;
}

export async function collectProof(missionId: string, base: string, patch: Patch, submission: Submission, reader: Reader, persist: (s: Submission) => void) {
  const candidate = reconstruct(base, patch);
  requireSafe(submission.candidateHash === digest(candidate));
  persist(submission);
  const live = submission.source === 'live';
  const before = await runSuite(base, true, live);
  const after = await runSuite(candidate, false, live);
  const sonar = await pollGate(submission, reader);
  return validateProof({ missionId, patch, before, after, sonar, approval: 'pending',
    issue: { path: 'package.json', rule: 'invalid-version', baseHash: digest(base) } }, base, submission, missionId);
}
