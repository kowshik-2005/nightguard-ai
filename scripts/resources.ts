import { freemem } from 'node:os';
import type { DatabaseSync } from 'node:sqlite';
import spec from '../omega.agent.json' with { type: 'json' };
import { requireSafe } from './workspace.js';
import type { ModelUsage } from './gateway.js';

export type Ceilings = { dailyMicros?: number; dailyTokens?: number; dailyRequests?: number };
const units = (n: number) => Number.isSafeInteger(n) && n >= 0;
function limit(value: string | undefined) {
  if (value === undefined) return undefined;
  requireSafe(/^(0|[1-9]\d{0,14})$/.test(value));
  return Number(value);
}
export function spendingPolicy(env: NodeJS.ProcessEnv = process.env): Ceilings {
  return { dailyMicros: limit(env.NIGHTGUARD_DAILY_COST_MICROS), dailyTokens: limit(env.NIGHTGUARD_DAILY_TOKENS),
    dailyRequests: limit(env.NIGHTGUARD_DAILY_REQUESTS) };
}
export function planningLimits(changed: number, available = freemem()) {
  requireSafe(units(changed) && changed <= 256 && units(available));
  const capacity = spec.memory.contextBudget;
  const reserve = Math.min(600, 160 + 24 * changed);
  const parallelism = limit(process.env.NIGHTGUARD_PLAN_PARALLELISM) ?? 2;
  requireSafe(parallelism === 1 || parallelism === 2);
  return { schedule: { parallelism: available < 1024 ** 3 ? 1 : parallelism, riskLimit: 20,
    budget: limit(process.env.NIGHTGUARD_PLAN_UNITS) ?? 4, timeoutMs: 60000 },
    memoryBytes: Math.min(1200, Math.floor(capacity * (changed > 3 ? 0.5 : 2/3))),
    window: { contextTokens: capacity, outputReserve: reserve, remainingTokens: capacity, byteLimit: capacity } };
}

export const resourceSchema = `CREATE TABLE IF NOT EXISTS model_spend(
  intent TEXT PRIMARY KEY, day TEXT NOT NULL, route TEXT NOT NULL, tokens INTEGER, micros INTEGER,
  status TEXT NOT NULL, retryAt INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS spend_day ON model_spend(day);`;

// Caller holds the workspace writer lease. Each reservation commits before dispatch.
// Unconfirmed charges retain their entire reservation; NULL is unknown, not zero.
export function resources(db: DatabaseSync, policy: Ceilings, now = Date.now) {
  for (const cap of Object.values(policy)) requireSafe(cap === undefined || units(cap));
  function ready(route: string) {
    if (db.prepare('SELECT 1 FROM model_spend WHERE route=? AND retryAt>? LIMIT 1').get(route, now())) return false;
    // Three unresolved outcomes open the circuit until trusted operator reconciliation.
    const recent = db.prepare('SELECT status FROM model_spend WHERE route=? ORDER BY rowid DESC LIMIT 3').all(route);
    return recent.length < 3 || recent.some(row => row.status === 'settled');
  }
  function reserve(intent: string, route: string, tokens?: number, micros?: number) {
    requireSafe(!db.isTransaction && /^[\w.-]{1,128}$/.test(intent) && /^[\w.:-]{1,200}$/.test(route));
    requireSafe((tokens === undefined || units(tokens)) && (micros === undefined || units(micros)));
    const day = new Date(now()).toISOString().slice(0,10);
    db.exec('BEGIN IMMEDIATE');
    try {
      requireSafe(ready(route));
      const row = db.prepare(`SELECT COUNT(*) AS n, COUNT(tokens) AS nt, COUNT(micros) AS nc,
        COALESCE(SUM(tokens),0) AS t, COALESCE(SUM(micros),0) AS c FROM model_spend WHERE day=?`).get(day)!;
      if (policy.dailyRequests !== undefined) requireSafe(Number(row.n) < policy.dailyRequests);
      if (policy.dailyTokens !== undefined) requireSafe(row.nt === row.n && tokens !== undefined && tokens <= policy.dailyTokens - Number(row.t));
      if (policy.dailyMicros !== undefined) requireSafe(row.nc === row.n && micros !== undefined && micros <= policy.dailyMicros - Number(row.c));
      db.prepare("INSERT INTO model_spend(intent,day,route,tokens,micros,status) VALUES(?,?,?,?,?,'reserved')")
        .run(intent, day, route, tokens ?? null, micros ?? null);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  function settle(intent: string, usage: ModelUsage | null) {
    const row = db.prepare("SELECT tokens,micros FROM model_spend WHERE intent=? AND status='reserved'").get(intent);
    requireSafe(row);
    const tokens = usage ? usage.inputTokens + usage.outputTokens : null;
    if (usage) requireSafe([usage.inputTokens, usage.outputTokens, usage.costMicros, tokens!].every(units));
    requireSafe(row.tokens === null || (tokens !== null && tokens <= Number(row.tokens)));
    requireSafe(row.micros === null || (usage && usage.costMicros <= Number(row.micros)));
    db.prepare("UPDATE model_spend SET tokens=?,micros=?,status='settled' WHERE intent=?").run(tokens, usage?.costMicros ?? null, intent);
  }
  function uncertain(intent: string, retryMs = 0) {
    requireSafe(units(retryMs) && retryMs <= 86400000);
    requireSafe(db.prepare("UPDATE model_spend SET status='uncertain',retryAt=? WHERE intent=? AND status='reserved'")
      .run(retryMs ? now() + retryMs : 0, intent).changes === 1);
  }
  return { ready, reserve, settle, uncertain };
}
export type ResourceAccount = ReturnType<typeof resources>;
