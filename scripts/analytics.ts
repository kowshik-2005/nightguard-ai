import { morning } from './morning.js';

export type IntelligenceAnalytics = {
  version: 1; day: string; cutoff: string; truncated: boolean; mergeAllowed: false;
  spending: ReturnType<typeof morning>['spending'];
  repairs: { intents: number; verified: number; verifiedFraction: number | null; withoutReceipt: number };
  gateway: { receipts: number; meanLatencyMs: number | null; fallbacks: number };
  localEncoding: { encoding: 'o200k_base'; samples: number; inputTokens: number | null; savedTokens: number | null };
};

export function analytics(day: string): IntelligenceAnalytics {
  const { cutoff, truncated, rows, spending } = morning(day, true);
  const intents = rows.filter(r => r.target === 'tirion' && r.repairIntent?.startsWith(day + 'T'));
  const verified = intents.filter(r => r.integrity === 'verified').length;
  const receipts = intents.flatMap(r => r.model ? [r.model] : []);
  const counts = receipts.flatMap(r => r.optimization ? [r.optimization] : []);
  return { version: 1, day, cutoff, truncated, spending, mergeAllowed: false,
    repairs: { intents: intents.length, verified, withoutReceipt: intents.length - receipts.length,
      verifiedFraction: !truncated && intents.length ? verified / intents.length : null },
    gateway: { receipts: receipts.length, fallbacks: receipts.filter(r => r.fallback).length,
      meanLatencyMs: receipts.length ? receipts.reduce((n,r) => n + r.latencyMs, 0) / receipts.length : null },
    localEncoding: { encoding: 'o200k_base', samples: counts.length,
      inputTokens: counts.length ? counts.reduce((n,c) => n + c.inputTokens, 0) : null,
      savedTokens: counts.length ? counts.reduce((n,c) => n + c.baselineTokens - c.inputTokens, 0) : null } };
}
