import spec from '../omega.agent.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import { selectContext } from './context-engine.js';
import { planningLimits } from './resources.js';
import { randomUUID } from 'node:crypto';
import { repository } from './intelligence.js';
import { recall } from './knowledge.js';
import { runSchedule } from './scheduler.js';
import { digest, requireSafe, sensitive } from './workspace.js';

// Read-only planning: no model dispatch, code execution, or automatic memory promotion.
export async function brief(query: string, paths: string[], signal?: AbortSignal) {
  requireSafe(query.trim() && query.length <= 256 && !sensitive(query));
  let repo: ReturnType<typeof repository> | undefined;
  let memory: Awaited<ReturnType<typeof recall>> | undefined;
  let recommendations: { test: string; isolation: string }[] = [];
  const limits = planningLimits(paths.length);
  let selection: ReturnType<typeof selectContext> | undefined;
  const schedule = await runSchedule({ runId: randomUUID(), fingerprint: digest(JSON.stringify(['brief-v1', query, paths])),
    ...limits.schedule, signal, tasks: [
      { id: 'recall', risk: 5, cost: 1, async run() { memory = await recall(query, limits.memoryBytes); } },
      { id: 'impact', risk: 10, cost: 2, async run() { repo = repository(query, paths); } },
      { id: 'plan', risk: 0, cost: 1, dependsOn: ['impact', 'recall'], async run() {
        requireSafe(repo && memory);
        selection = selectContext(query, { episodes: memory.selected, locations: repo.context }, limits.window);
        const docker = new Set(pkg.scripts['test:docker'].split(' '));
        const general = new Set(pkg.scripts.test.split(' '));
        recommendations = repo.impact.tests.map(test => ({ test, isolation: docker.has(test) ? 'docker' :
          general.has(test) ? 'general' : 'review-required' }));
      } }
    ] });
  if (schedule.status !== 'completed') return { schedule, mergeAllowed: false };
  requireSafe(repo && memory && selection);
  const { context, metrics, cacheHit } = selection;
  requireSafe(Buffer.byteLength(JSON.stringify(context)) <= spec.memory.contextBudget);
  return { schedule, repo, memory, context, optimization: { ...metrics, cacheHit }, recommendations, mergeAllowed: false };
}
