import { performance } from 'node:perf_hooks';

export type ModelUsage = { inputTokens: number; outputTokens: number; costMicros: number };
export type ModelBudget = {
  maxPromptBytes: number; maxResponseBytes: number; timeoutMs: number;
  maxTokens?: number; maxCostMicros?: number;
};

// Only host code constructs bindings. Availability is a local check, never a probe
// with the prompt. Dispatch must enforce the supplied limits and disable retries.
export type ModelRoute = {
  provider: string;
  model: string;
  roles: readonly string[];
  enforcesUsageLimits?: boolean;
  available: () => boolean;
  credential: () => string | undefined;
  dispatch: (request: Readonly<ModelBudget & { model: string; prompt: string; credential: string }>) => {
    text: string; usage: ModelUsage | null;
  };
};

export type ModelReceipt = {
  provider: string; model: string; role: string; fallback: boolean;
  requests: 1; latencyMs: number; promptBytes: number; responseBytes: number;
  usage: ModelUsage | null;
};

const id = (value: string) => typeof value === 'string' && /^[a-zA-Z0-9][\w.-]{0,95}$/.test(value);
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;

function accounting(raw: ModelUsage | null, budget: ModelBudget) {
  if (raw === null) {
    // Text-only CLIs cannot attest token counts or cost. Never report zero.
    if (budget.maxTokens !== undefined || budget.maxCostMicros !== undefined) throw new Error();
    return null;
  }
  const { inputTokens, outputTokens, costMicros } = raw;
  if (![inputTokens, outputTokens, costMicros].every(count) ||
      inputTokens + outputTokens > (budget.maxTokens ?? Number.MAX_SAFE_INTEGER) ||
      costMicros > (budget.maxCostMicros ?? Number.MAX_SAFE_INTEGER)) throw new Error();
  return { inputTokens, outputTokens, costMicros };
}

// One operation, one dispatch at most. Recreate only for a new authorized intent;
// the host owns durable intent/receipt tracking across processes. The decoder is
// trusted host validation, not an adapter: only its validated value may escape.
export function createGateway<T>(role: string, routes: readonly ModelRoute[], limits: ModelBudget,
  decode: (text: string) => T) {
  const { maxPromptBytes, maxResponseBytes, timeoutMs, maxTokens, maxCostMicros } = limits;
  const budget = { maxPromptBytes, maxResponseBytes, timeoutMs, maxTokens, maxCostMicros };
  const seen = new Set<string>();
  if (!id(role) || !routes.length || typeof decode !== 'function' ||
      ![maxPromptBytes, maxResponseBytes, timeoutMs].every(n => count(n) && n > 0) ||
      (maxTokens !== undefined && (!count(maxTokens) || !maxTokens)) ||
      (maxCostMicros !== undefined && !count(maxCostMicros))) throw new Error('Invalid model policy');
  const bindings = routes.map(({ provider, model, roles, enforcesUsageLimits, available, credential, dispatch }) => {
    if ((maxTokens !== undefined || maxCostMicros !== undefined) && enforcesUsageLimits !== true) {
      throw new Error('Model route cannot enforce usage limits');
    }
    const key = `${provider}:${model}`;
    if (!id(provider) || !id(model) || seen.has(key) || !Array.isArray(roles) || !roles.includes(role) ||
        [available, credential, dispatch].some(fn => typeof fn !== 'function')) throw new Error('Unauthorized model route');
    seen.add(key);
    return { provider, model, available, credential, dispatch };
  });
  let used = false;
  return (prompt: string): { value: T; receipt: ModelReceipt } => {
    if (used) throw new Error('Model intent already consumed');
    used = true;
    if (typeof prompt !== 'string' || !prompt || Buffer.byteLength(prompt) > maxPromptBytes) {
      throw new Error('Invalid model input');
    }
    const start = performance.now();
    let dispatched = false;
    try {
      for (const [index, route] of bindings.entries()) {
        const { provider, model, available, credential, dispatch } = route;
        const ready = available();
        if (ready === false) continue;
        if (ready !== true) throw new Error();
        const secret = credential();
        if (typeof secret !== 'string' || !secret.trim() || prompt.includes(secret)) throw new Error();
        const remaining = Math.floor(timeoutMs - (performance.now() - start));
        if (remaining <= 0) throw new Error();
        const request = Object.freeze({ ...budget, timeoutMs: remaining, model, prompt, credential: secret });
        dispatched = true;
        const sent = performance.now();
        const result = dispatch(request);
        const end = performance.now();
        const { text, usage } = result;
        if (end - start > timeoutMs || typeof text !== 'string' || !text.trim() ||
            Buffer.byteLength(text) > maxResponseBytes || text.includes(secret) || text.includes(prompt)) throw new Error();
        const receipt: ModelReceipt = { provider, model, role, fallback: index > 0, requests: 1,
          latencyMs: end - sent, promptBytes: Buffer.byteLength(prompt), responseBytes: Buffer.byteLength(text),
          usage: accounting(usage, budget) };
        return { value: decode(text), receipt };
      }
    } catch {
      // Neither provider diagnostics nor parser errors are safe to persist.
      throw new Error(dispatched ? 'Model dispatch unconfirmed; do not retry' : 'Model preflight refused');
    }
    throw new Error('No available model route');
  };
}
