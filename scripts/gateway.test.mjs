import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from './gateway.ts';

const limits = { maxPromptBytes: 64, maxResponseBytes: 48, timeoutMs: 2000, maxTokens: 12, maxCostMicros: 7 };
const usage = { inputTokens: 9, outputTokens: 3, costMicros: 7 };
const prompt = 'private prompt';
const secret = 'fixture-key';
const reply = { text: 'ok', usage };
const route = { provider: 'first', model: 'fixture', roles: ['repair'], available: () => true,
  credential: () => secret, enforcesUsageLimits: true, dispatch: () => reply };
const decode = text => {
  if (text !== 'ok') throw new Error(`${prompt} ${secret} ${text}`);
  return true;
};
const gateway = (routes, budget = limits) => createGateway('repair', routes, budget, decode);

test('explicit local unavailability selects only the authorized alternative, with isolated credentials and measured usage', () => {
  const calls = [];
  const run = gateway([{ ...route, available: (...args) => { calls.push(args); return false; },
    credential: () => calls.push('unexpected') }, { ...route, provider: 'second', model: 'other',
    credential: () => 'other-key', dispatch: request => {
      calls.push(request);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      return { ...reply, debug: prompt, usage: { ...usage, hidden: secret } };
    } }]);
  const { value, receipt } = run(prompt);
  assert.equal(value, true);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], []);
  assert.equal(Object.isFrozen(calls[1]), true);
  assert.deepEqual(calls[1], { ...limits, timeoutMs: calls[1].timeoutMs, model: 'other', prompt, credential: 'other-key' });
  assert.ok(calls[1].timeoutMs > 0 && calls[1].timeoutMs <= limits.timeoutMs);
  assert.ok(receipt.latencyMs >= 5);
  assert.deepEqual(receipt, { role: 'repair', provider: 'second', model: 'other', fallback: true, requests: 1,
    latencyMs: receipt.latencyMs, promptBytes: Buffer.byteLength(prompt), responseBytes: 2, usage });
  assert.throws(() => run(prompt), /consumed/);
});

test('authorization and route capabilities are checked before any availability or credential lookup', () => {
  let checks = 0;
  const first = { ...route, available: () => ++checks > 0 };
  for (const bad of [{ roles: ['review'] }, { roles: 'repair' }, { model: '../bad' }, { enforcesUsageLimits: false }]) {
    assert.throws(() => gateway([first, { ...route, provider: 'second', ...bad }]));
  }
  assert.throws(() => gateway([first, first]));
  for (const invalid of [{ timeoutMs: 0 }, { maxTokens: Infinity }, { maxCostMicros: -1 }, { maxResponseBytes: 1.5 }]) {
    assert.throws(() => gateway([first], { ...limits, ...invalid }));
  }
  assert.throws(() => gateway([first])('é'.repeat(33)), /input/);
  assert.equal(checks, 0);
});

test('preflight errors, missing credential and prompt contamination never authorize fallback', () => {
  let accesses = 0;
  const fail = () => { throw new Error(`${secret} ${prompt}`); };
  for (const override of [{ available: fail }, { available: () => undefined }, { credential: fail },
    { credential: () => undefined }, { credential: () => 'private' }]) {
    const run = gateway([{ ...route, ...override, dispatch: () => ++accesses },
      { ...route, provider: 'second', available: () => ++accesses }]);
    assert.throws(() => run(prompt), { message: 'Model preflight refused' });
  }
  assert.equal(accesses, 0);
  assert.throws(() => gateway([{ ...route, available: () => false }])(prompt), /No available/);
});

test('ambiguous dispatch, invalid output and accounting failures are terminal and sanitized', () => {
  for (const result of [null, { text: prompt, usage }, { text: secret, usage }, { text: 'bad', usage },
    { text: 'é'.repeat(25), usage }, { text: 'ok', usage: null },
    ...[{ inputTokens: 10 }, { outputTokens: -1 }, { costMicros: 8 }, { costMicros: NaN }]
      .map(fields => ({ text: 'ok', usage: { ...usage, ...fields } }))]) {
    let calls = 0;
    const run = gateway([{ ...route, dispatch: () => {
      calls++;
      if (!result) throw new Error(`unavailable after dispatch ${prompt} ${secret}`);
      return result;
    } }, { ...route, provider: 'second', available: () => ++calls }]);
    assert.throws(() => run(prompt), { message: 'Model dispatch unconfirmed; do not retry' });
    assert.throws(() => run(prompt), /consumed/);
    assert.equal(calls, 1);
  }
});

test('decoder receives an accounted response and its exception stays private', () => {
  const seen = [];
  const run = createGateway('repair', [route], limits, text => {
    seen.push(text);
    throw new Error(secret);
  });
  assert.throws(() => run(prompt), { message: 'Model dispatch unconfirmed; do not retry' });
  assert.deepEqual(seen, ['ok']);
  assert.throws(() => run(prompt), /consumed/);
});

test('text-only transport reports unknown usage instead of invented tokens or cost', () => {
  const run = gateway([{ ...route, enforcesUsageLimits: false, dispatch: () => ({ text: 'ok', usage: null }) }],
    { maxPromptBytes: 64, maxResponseBytes: 32, timeoutMs: 2000 });
  assert.equal(run(prompt).receipt.usage, null);
});
