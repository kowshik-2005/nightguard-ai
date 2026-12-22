import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { contextEngine, renderContext } from './context-engine.js';
import { repository } from './intelligence.js';
import { countInput } from './optimization.js';
import { planningLimits } from './resources.js';
import { requireSafe } from './workspace.js';

const tasks = [
  { query: 'repair version', path: 'scripts/roles.ts', test: 'scripts/mission.test.mjs' },
  { query: 'independent proof verification', path: 'scripts/proof.ts', test: 'scripts/gate.test.mjs' },
  { query: 'model routing', path: 'scripts/gateway.ts', test: 'scripts/gateway.test.mjs' }
];

export function benchmark(rounds = 3) {
  requireSafe(Number.isInteger(rounds) && rounds >= 1 && rounds <= 10);
  const select = contextEngine();
  countInput('warm tokenizer');
  function execute(task: typeof tasks[number], optimized: boolean) {
    const start = performance.now();
    const repo = repository(task.query, [task.path], optimized);
    const evidence = { episodes: [], locations: repo.context };
    const result = optimized ? select(task.query, evidence, planningLimits(1).window) : undefined;
    const text = result?.text ?? renderContext(task.query, evidence);
    const tokens = result?.metrics.inputTokens ?? countInput(text);
    const elapsedMs = performance.now() - start;
    // Independent decoding checks exact semantic equivalence, not just shorter prompts.
    const decoded = JSON.parse(text);
    if (!Array.isArray(decoded.locations)) {
      const { columns, rows } = decoded.locations;
      decoded.locations = rows.map((row: unknown[]) => Object.fromEntries(columns.map((k: string, i: number) => [k, row[i]])));
    }
    requireSafe(isDeepStrictEqual(decoded, JSON.parse(renderContext(task.query, evidence))));
    requireSafe(repo.impact.tests.includes(task.test) && tokens === countInput(text));
    return { decoded, impact: repo.impact, tokens, elapsedMs, cacheHit: result?.cacheHit ?? false, parsed: repo.index.parsed };
  }
  const samples = [];
  for (let i = 0; i < rounds; i++) for (const task of tasks) {
    const a = execute(task, i % 2 === 1), b = execute(task, i % 2 === 0);
    const [baseline, optimized] = i % 2 === 0 ? [a,b] : [b,a];
    requireSafe(isDeepStrictEqual(baseline.impact, optimized.impact) && isDeepStrictEqual(baseline.decoded, optimized.decoded));
    samples.push({ task: task.path, round: i + 1, baselineTokens: baseline.tokens, optimizedTokens: optimized.tokens,
      baselineMs: baseline.elapsedMs, optimizedMs: optimized.elapsedMs, cacheHit: optimized.cacheHit, reparsed: optimized.parsed });
  }
  const totals = samples.reduce((s,r) => ({ baselineTokens: s.baselineTokens + r.baselineTokens,
    optimizedTokens: s.optimizedTokens + r.optimizedTokens, baselineMs: s.baselineMs + r.baselineMs,
    optimizedMs: s.optimizedMs + r.optimizedMs }), { baselineTokens: 0, optimizedTokens: 0, baselineMs: 0, optimizedMs: 0 });
  return { scope: 'local-index-and-context', encoding: 'o200k_base', samples, ...totals,
    savedInputTokens: totals.baselineTokens - totals.optimizedTokens, equivalentPairs: samples.length,
    providerUsage: null, modelCostMicros: null, modelLatencyMs: null, verifiedRepairSuccess: null };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(benchmark()));
