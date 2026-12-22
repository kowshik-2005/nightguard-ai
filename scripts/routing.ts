import { createGateway, type ModelBudget, type ModelRoute } from './gateway.js';
import { countInput, type Task } from './optimization.js';
import type { ResourceAccount } from './resources.js';
import { requireSafe, sensitive } from './workspace.js';

export type Classification = 'controlled' | 'internal';
export type AuthorizedRoute = ModelRoute & {
  data: readonly Classification[];
  // Operator-reviewed fitness, not measured success rates.
  fitness: Partial<Record<Task, number>>;
  windowTokens: number;
};
export type RoutingPolicy = { task: Task; classification: Classification; authorized: readonly string[];
  minimumFitness: number; outputReserve: number; limits: ModelBudget };
export class RateLimited extends Error {
  constructor(readonly retryMs = 60000) { super('Provider rate limited'); }
}
export const routeId = (r: ModelRoute) => `${r.provider}:${r.model}`;

// Only explicit local preflight unavailability permits fallback, never a failed dispatch.
export function routeModel<T>(intent: string, text: string, policy: RoutingPolicy, candidates: AuthorizedRoute[],
  account: ResourceAccount, decode: (text: string) => T) {
  const { task, classification, authorized, minimumFitness, limits, outputReserve } = policy;
  requireSafe(['investigate','repair','verify'].includes(task) && ['controlled','internal'].includes(classification));
  requireSafe(!sensitive(text) && Buffer.byteLength(text) <= limits.maxPromptBytes);
  requireSafe(Array.isArray(authorized) && Number.isSafeInteger(outputReserve) && outputReserve > 0);
  requireSafe(Number.isInteger(minimumFitness) && minimumFitness >= 1 && minimumFitness <= 100);
  const required = countInput(text) + outputReserve;
  if (limits.maxTokens !== undefined) requireSafe(required <= limits.maxTokens);
  const eligible = candidates.filter(r => {
    const score = r.fitness[task];
    return authorized.includes(routeId(r)) && r.roles.includes(task) && Array.isArray(r.data) && r.data.includes(classification) &&
      Number.isSafeInteger(r.windowTokens) && r.windowTokens >= required && score !== undefined &&
      Number.isInteger(score) && score >= minimumFitness && score <= 100 &&
      ((limits.maxTokens === undefined && limits.maxCostMicros === undefined) || r.enforcesUsageLimits === true);
  }).sort((a,b) => b.fitness[task]! - a.fitness[task]! || authorized.indexOf(routeId(a)) - authorized.indexOf(routeId(b)));
  requireSafe(eligible.length);
  let reserved = false;
  let cooldown = 0;
  const routes = eligible.map(r => ({ ...r,
    available: () => account.ready(routeId(r)) && r.available(),
    dispatch(request: Parameters<ModelRoute['dispatch']>[0]) {
      account.reserve(intent, routeId(r), limits.maxTokens, limits.maxCostMicros);
      reserved = true;
      try { return r.dispatch(request); }
      catch (error) {
        if (error instanceof RateLimited) cooldown = Number.isSafeInteger(error.retryMs) && error.retryMs > 0 ? Math.min(error.retryMs, 86400000) : 60000;
        throw error;
      }
    }
  }));
  try {
    const result = createGateway(task, routes, limits, decode)(text);
    account.settle(intent, result.receipt.usage);
    return result;
  } catch {
    if (reserved) account.uncertain(intent, cooldown);
    throw new Error(reserved ? 'Model dispatch unconfirmed; do not retry' : 'Model preflight refused');
  }
}
