import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { workerSettings } from './worker.ts';
import { checkOptimizedRepair } from './proof.ts';
import { source } from './roles.ts';
import { digest, excerpt, manifestFile, sensitive } from './workspace.ts';
import { allocate, countInput, optimize, repairInput } from './optimization.ts';
import { contextEngine } from './context-engine.ts';
import { resources, resourceSchema, planningLimits, spendingPolicy } from './resources.ts';
import { RateLimited, routeModel } from './routing.ts';
import { benchmark } from './benchmark.ts';
import { openStore } from './mission-store.ts';
import { query } from './control.ts';

const window = { contextTokens: 1024, remainingTokens: 768, outputReserve: 64, byteLimit: 1800 };
const record = { mission: 'fixture', rule: 'invalid-version', kind: 'history', outcome: 'rejected' };
const locations = Array.from({ length: 8 }, (_, i) => ({ path: `scripts/module${i}.ts`, line: i + 1, score: 10 - i }));
const usage = { inputTokens: 5, outputTokens: 3, costMicros: 4 };
const policy = { task: 'repair', minimumFitness: 80, classification: 'internal', outputReserve: 16,
  authorized: ['primary:m','secondary:m'], limits: { maxPromptBytes: 256, maxResponseBytes: 128, timeoutMs: 5000, maxTokens: 32, maxCostMicros: 10 } };
const model = { provider: 'primary', model: 'm', data: ['internal'], roles: ['repair','verify'], fitness: { repair: 85, verify: 95 },
  windowTokens: 1000, enforcesUsageLimits: true, available: () => true, credential: () => 'test-only',
  dispatch: () => ({ text: 'valid', usage }) };
const alternate = { ...model, provider: 'secondary', fitness: { repair: 90, verify: 82 } };
function ledger(t, caps = {}, now = Date.now) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(resourceSchema);
  return { db, account: resources(db, caps, now) };
}
const decode = text => { assert.equal(text, 'valid'); return true; };

test('reviewed tokenizer declaration is safe only in the package manifest; secret screening precedes slicing', () => {
  const { base } = source('repository');
  assert.equal(excerpt(base, 0, 1, 'package.json'), '{');
  assert(sensitive(base));
  assert.equal(excerpt(base, 0, 1, 'scratch/a.json'), '[redacted]');
  for (const value of [base + '\napi_key=private', base + '\ntoken=value', base.replace('4.1.2', 'unreviewed')]) {
    assert.equal(excerpt(value, 0, 1, 'package.json'), '[redacted]');
  }
});

test('local BPE counts and task allocation protect output reserve and mandatory instructions', () => {
  assert.equal(countInput('hello'), 1);
  assert(allocate(window, 'repair').tokenLimit < allocate(window, 'investigate').tokenLimit);
  const render = items => JSON.stringify({ instruction: 'No tools. Require exact proof.', items });
  const selected = optimize('repair', { ...window, byteLimit: 90 }, ['first', 'long'.repeat(100)], render);
  assert.equal(selected.text, render(['first']));
  assert.equal(selected.metrics.omitted, 1);
  const compact = optimize('repair', { ...window, byteLimit: 32 }, ['first'], (items, short) =>
    JSON.stringify(items.map(value => short ? value : { unnecessarilyLongPropertyName: value })));
  assert.deepEqual(compact.kept, ['first']);
  assert.throws(() => optimize('repair', { ...window, byteLimit: 8 }, [], render));
  for (const remainingTokens of [NaN, 0, 64]) assert.throws(() => allocate({ ...window, remainingTokens }, 'verify'));
});

test('hybrid context cache invalidates for evidence, query, ranking and budget; returned mutations cannot poison it', () => {
  const select = contextEngine();
  const original = structuredClone({ episodes: [record], locations });
  const snapshot = select('initial', original, window);
  original.locations[0].line = 999;
  original.episodes[0].rule = 'changed';
  const cached = select('initial', { episodes: [record], locations }, window);
  assert(cached.cacheHit);
  assert.deepEqual(cached.context, snapshot.context);
  const input = { episodes: [record], locations };
  const a = select('repair', input, window);
  assert.equal(a.cacheHit, false);
  assert.deepEqual(a.context.episodes, [record]);
  assert(a.metrics.inputTokens < a.metrics.baselineTokens);
  a.context.locations.pop();
  const b = select('repair', input, window);
  assert(b.cacheHit && b.context.locations.length === 8);
  assert(!select('repair', { ...input, episodes: [] }, window).cacheHit);
  assert(!select('verify', input, window).cacheHit);
  assert(!select('repair', { ...input, locations: locations.slice().reverse() }, window).cacheHit);
  assert(!select('repair', input, { ...window, byteLimit: 550 }).cacheHit);
  assert.throws(() => select('api_key', input, window));
});

test('task-aware fitness and data authorization precede any provider callbacks', t => {
  const { account } = ledger(t);
  const unsafe = { ...model, provider: 'other', available: () => assert.fail('unauthorized lookup') };
  for (const [task, expected] of [['repair','secondary'], ['verify','primary']]) {
    const result = routeModel(task, 'check code', { ...policy, task }, [unsafe, model, alternate], account, decode);
    assert.equal(result.receipt.provider, expected);
    assert.deepEqual(result.receipt.usage, usage);
  }
  for (const delta of [{ data: ['controlled'] }, { roles: ['verify'] }, { windowTokens: 1 }, { fitness: { repair: 20 } }]) {
    assert.throws(() => routeModel('bad', 'check code', policy, [{ ...model, ...delta }], account, decode));
  }
  assert.throws(() => routeModel('sensitive', 'authorization: private', policy, [model], account, decode));
});

test('rate limiting blocks replay, retains reservation and only permits fallback on a new authorized intent', t => {
  let now = 10000, calls = 0;
  const { db, account } = ledger(t, {}, () => now);
  const limited = { ...alternate, dispatch() { calls++; throw new RateLimited(500); } };
  assert.throws(() => routeModel('one', 'check code', policy, [limited,model], account, decode), /do not retry/);
  assert.equal(calls, 1);
  assert.equal(db.prepare('SELECT status FROM model_spend').get().status, 'uncertain');
  assert.throws(() => routeModel('one', 'check code', policy, [limited,model], account, decode));
  const next = routeModel('two', 'check code', policy, [limited,model], account, decode);
  assert.equal(next.receipt.provider, 'primary');
  assert(next.receipt.fallback);
  now += 500;
  assert(account.ready('secondary:m'));
});

test('UTC ceilings reserve worst case before dispatch, reclaim measured costs and reject unknown usage', t => {
  let now = 0, calls = 0;
  const { db, account } = ledger(t, { dailyMicros: 14, dailyTokens: 40, dailyRequests: 3 }, () => now);
  const run = id => routeModel(id, 'check code', policy, [{ ...model, dispatch() { calls++; return model.dispatch(); } }], account, decode);
  run('a'); run('b');
  assert.throws(() => run('c'));
  assert.equal(calls, 2);
  assert.equal(db.prepare('SELECT SUM(micros) AS n FROM model_spend').get().n, 8);
  now = 86400000;
  run('d');
  assert.throws(() => account.reserve('unknown','primary:m'));
  assert.throws(() => account.reserve('d','primary:m',1,1));
  assert.throws(() => spendingPolicy({ NIGHTGUARD_DAILY_COST_MICROS: '-2' }));
  assert.throws(() => resources(db,{ dailyRequests: 0 }).reserve('none','primary:m',1,1));
  assert.equal(planningLimits(5, 0).schedule.parallelism, 1);
});

test('repair envelope is unchanged and independent verification rejects instruction loss or rerouting', () => {
  const base = manifestFile('package.json');
  const { text, metrics } = repairInput(JSON.parse(base));
  const expected = JSON.stringify({ instruction: 'Correct only the invalid npm version to a stable major.minor.patch string. Reply with exactly one JSON object containing only the version key, no Markdown. No tools.', manifest: JSON.parse(base) });
  assert.equal(text, expected);
  assert.equal(metrics.omitted, 0);
  assert.equal(metrics.inputTokens, metrics.baselineTokens);
  const modelReceipt = { model: 'fixture', usage: null, responseBytes: 42, role: 'repair', provider: 'tirion-openai', requests: 1, fallback: false, promptBytes: Buffer.byteLength(text), latencyMs: 1 };
  const evidence = { settingsHash: digest(workerSettings('fixture')), requestHash: digest(text), optimization: metrics, modelReceipt };
  for (const delta of [{ model: 'other' }, { usage }, { responseBytes: 0 }, { responseBytes: 32769 }, { responseBytes: 1.5 }]) {
    assert.throws(() => checkOptimizedRepair(base, { ...evidence, modelReceipt: { ...modelReceipt, ...delta } }));
  }
  checkOptimizedRepair(base, evidence);
  for (const delta of [{ requestHash: digest('shortened') }, { optimization: { ...metrics, omitted: 1 } }, { modelReceipt: { ...modelReceipt, fallback: true } }]) {
    assert.throws(() => checkOptimizedRepair(base, { ...evidence, ...delta }));
  }
});

test('unmetered CLI cannot launch under a cost ceiling or bypass a pending reservation', t => {
  const { db, account } = ledger(t, { dailyMicros: 100 });
  let calls = 0;
  const route = { ...model, enforcesUsageLimits: false, dispatch() { calls++; return { text: 'valid', usage: null }; } };
  const p = { ...policy, limits: { maxPromptBytes: 256, maxResponseBytes: 128, timeoutMs: 1000 } };
  assert.throws(() => routeModel('unmetered', 'check code', p, [route], account, decode));
  assert.equal(calls, 0);
  account.reserve('pending', 'primary:m', 32, 100);
  const restarted = resources(db, { dailyMicros: 100 });
  assert.throws(() => restarted.reserve('next','primary:m',32,1));
});

test('dashboard does not report invented costs or success on a quiet day', () => {
  openStore().close();
  const view = query('/v1/analytics/1970-01-01');
  assert.equal(view.repairs.verifiedFraction, null);
  assert.equal(view.localEncoding.savedTokens, null);
  assert.equal(view.gateway.meanLatencyMs, null);
  assert.equal(view.spending?.costMicros ?? null, null);
  assert.throws(() => query('/v1/analytics/2025-02-30'));
});

test('benchmark gates all paired samples on equivalent decoded evidence and test impact', () => {
  const report = benchmark(2);
  assert.equal(report.equivalentPairs, 6);
  assert(report.savedInputTokens > 0 && report.samples.some(s => s.cacheHit));
  assert(report.baselineMs > 0 && report.optimizedMs > 0);
  assert.equal(report.modelCostMicros, null);
  assert.equal(report.verifiedRepairSuccess, null);
});
