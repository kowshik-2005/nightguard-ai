import { RateLimited, routeModel } from './routing.js';
import { repairInput } from './optimization.js';
import type { ResourceAccount } from './resources.js';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { lstatSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { applyProposal, type Patch } from './delegation.js';
import { isolated, pinned, workerEnv, workerSettings } from './worker.js';
import { digest, load, requireSafe } from './workspace.js';
import { repairProjection } from './roles.js';
import { loadPolicy } from './sandbox-policy.mjs';

export const headless = ['--in-process', '--ephemeral', '--no-subagents', '--no-memory-auto-save',
  '--shell-sandbox', 'required', '--deny-tool', '*', '--prompt-permission-mode', 'fail-on-ask',
  '--max-model-requests', '1', '--timeout', '60', '--format', 'text', '--prompt', '-'] as const;

export function failureCategory(stderr: string) {
  if (/permission denied|access is denied|EACCES|EPERM|os error 5/i.test(stderr)) return 'access-denied';
  if (/401|403|credential|sign in|authentication|api.key/i.test(stderr)) return 'authentication';
  if (/429|quota|rate.limit/i.test(stderr)) return 'provider-limit';
  if (/timed out|deadline/i.test(stderr)) return 'timeout';
  if (/connection|dns|network/i.test(stderr)) return 'connection';
  if (/configuration|settings|profile/i.test(stderr)) return 'configuration';
  return 'unknown';
}

export function proposalFromAnswer(answer: string) {
  requireSafe(/^\s*\{\s*"version"\s*:\s*"\d{1,6}\.\d{1,6}\.\d{1,6}"\s*\}\s*$/.test(answer));
  return JSON.parse(answer) as { version: string };
}

// This invocation can request a proposal, never edit files or execute generated commands.
export function hostProposal(base: string, key: string | undefined, intent: string, account: ResourceAccount): Patch {
  const image = loadPolicy().image;
  requireSafe(process.platform === 'win32' && process.env.LOCALAPPDATA);
  const manifest = repairProjection(base);
  const staged = JSON.stringify(manifest);
  const { NIGHTGUARD_WORKER_ROOT, NIGHTGUARD_MODEL, NIGHTGUARD_TIRION_SHA256, SystemRoot } = process.env;
  requireSafe(key && NIGHTGUARD_WORKER_ROOT && NIGHTGUARD_MODEL && NIGHTGUARD_TIRION_SHA256 && SystemRoot);
  const cli = pinned(join(process.env.LOCALAPPDATA, 'Programs', 'tirion', 'tirion.exe'), NIGHTGUARD_TIRION_SHA256);
  return isolated(NIGHTGUARD_WORKER_ROOT, (root, home): Patch => {
    const file = join(root, 'package.json');
    writeFileSync(file, staged, { flag: 'wx' });
    const original = lstatSync(file, { bigint: true });
    // No optional evidence: never shrink the instruction or add repository context.
    const optimized = repairInput(manifest);
    const request = optimized.text;
    const started = new Date().toISOString();
    let failure: Error | undefined;
    const invoke = () => routeModel(intent, request, { task: 'repair', classification: 'controlled',
      authorized: [`tirion-openai:${NIGHTGUARD_MODEL}`], minimumFitness: 100, outputReserve: optimized.metrics.outputReserve,
      limits: { maxPromptBytes: 16384, maxResponseBytes: 32768, timeoutMs: 70000 } },
      [{ provider: 'tirion-openai', model: NIGHTGUARD_MODEL, roles: ['repair'], data: ['controlled'],
      fitness: { repair: 100 }, windowTokens: 4096,
      available: () => true, credential: () => key,
      dispatch({ model, credential, prompt, timeoutMs, maxResponseBytes }) {
        const env = workerEnv(home, model, credential, SystemRoot);
        const result = spawnSync(cli, headless, { cwd: root, shell: false, windowsHide: true, env,
          input: prompt, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: maxResponseBytes });
        if (result.error || result.status !== 0 || result.signal || result.stderr) {
          failure = new Error(`Headless refusal or interruption: ${result.status ?? 'unknown'} (${failureCategory(result.stderr ?? '')})`);
          if (failureCategory(result.stderr ?? '') === 'provider-limit') throw new RateLimited();
          throw failure;
        }
        return { text: result.stdout, usage: null };
      } }], account,
      text => ({ answer: proposalFromAnswer(text), responseHash: digest(text) }));
    let result: ReturnType<typeof invoke>;
    try { result = invoke(); } catch (error) { throw failure ?? error; }
    const current = lstatSync(file, { bigint: true });
    requireSafe(readdirSync(root).length === 1 && current.ino === original.ino && current.mode === original.mode && realpathSync.native(root) === root && load(file) === staged);
    const { answer, responseHash } = result.value;
    const candidate = applyProposal(base, answer);
    const change: Patch['change'] = { op: manifest.version === null ? 'add' : 'replace', path: '/version' as const, value: answer.version };
    return { origin: 'tirion', image, attempt: 1, baseHash: digest(base), candidateHash: digest(candidate),
      change, patchHash: digest(JSON.stringify(change)), execution: { cliHash: NIGHTGUARD_TIRION_SHA256, settingsHash: digest(workerSettings(NIGHTGUARD_MODEL)), started, finished: new Date().toISOString(),
        requestHash: digest(request), responseHash, optimization: optimized.metrics, modelReceipt: result.receipt, exit: 0, transport: 'tool-denied-cli' } };
  });
}
