import { createRequire } from 'node:module';
import { requireSafe } from './workspace.js';

// Lazy loading keeps the BPE vocabulary out of non-model mission/report processes.
const local = createRequire(import.meta.url);
export function countInput(text: string) {
  requireSafe(typeof text === 'string' && Buffer.byteLength(text) <= 262144);
  const { encode } = local('gpt-tokenizer') as typeof import('gpt-tokenizer');
  return encode(text).length;
}

export function repairInput(manifest: unknown) {
  const envelope = { instruction: 'Correct only the invalid npm version to a stable major.minor.patch string. Reply with exactly one JSON object containing only the version key, no Markdown. No tools.', manifest };
  return optimize('repair', { contextTokens: 4096, outputReserve: 128, remainingTokens: 4096,
    byteLimit: 16384 }, [], () => JSON.stringify(envelope));
}

export type Task = 'investigate' | 'repair' | 'verify';
export type Window = { contextTokens: number; outputReserve: number; remainingTokens: number; byteLimit: number };
export type InputMetrics = { encoding: 'o200k_base'; baselineTokens: number; inputTokens: number;
  inputBytes: number; tokenLimit: number; outputReserve: number; omitted: number };
export function allocate(window: Window, task: Task) {
  const { contextTokens, outputReserve, remainingTokens, byteLimit } = window;
  requireSafe([contextTokens, outputReserve, remainingTokens, byteLimit].every(n => Number.isSafeInteger(n) && n > 0));
  requireSafe(byteLimit <= 262144 && ['investigate', 'repair', 'verify'].includes(task));
  const capacity = Math.min(contextTokens, remainingTokens);
  const reserve = Math.max(outputReserve, Math.ceil(capacity * (task === 'repair' ? 0.25 : 0.125)));
  requireSafe(capacity > reserve);
  return { tokenLimit: capacity - reserve, outputReserve: reserve, byteLimit };
}

// Required instructions and evidence must already be present in each representation.
// The caller supplies only whole, independently removable optional items.
export function optimize<T>(task: Task, policy: Window, items: T[], render: (items: T[], compact: boolean) => string) {
  requireSafe(items.length <= 64);
  const { tokenLimit, outputReserve, byteLimit } = allocate(policy, task);
  const baseline = render(items, false);
  const baselineTokens = countInput(baseline);
  const kept = items.slice();
  for (;;) {
    const plain = kept.length === items.length ? baseline : render(kept, false);
    const compact = render(kept, true);
    const choices = [...new Set([plain, compact])].map(text => ({ text, tokens: countInput(text), bytes: Buffer.byteLength(text) }));
    const best = choices.filter(c => c.tokens <= tokenLimit && c.bytes <= byteLimit).sort((a,b) => a.tokens - b.tokens)[0];
    if (best) {
      const metrics: InputMetrics = { encoding: 'o200k_base', baselineTokens, inputTokens: best.tokens,
        inputBytes: best.bytes, tokenLimit, outputReserve, omitted: items.length - kept.length };
      return { text: best.text, metrics, kept };
    }
    requireSafe(kept.length > 0);
    kept.pop();
  }
}
