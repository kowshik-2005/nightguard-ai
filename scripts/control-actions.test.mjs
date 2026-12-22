import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { mutationHandler } from './control-actions.ts';

const admin = randomBytes(32).toString('hex');
const config = { mode: 'manual', repository: 'nightguard-local', objective: 'inspect', tasks: ['repository'],
  start: new Date().toISOString(), hours: 6, risk: 10, requests: 0, costMicros: 0 };

async function fixture(t) {
  const calls = [];
  const handler = mutationHandler({
    configure: data => calls.push(data),
    transition: (...args) => calls.push(args),
    recordDecision: (...args) => calls.push(args),
  });
  let configured = admin;
  const server = createServer((req, res) => handler(req, res, configured)).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  async function post(body, headers = {}, path = '/v1/schedules') {
    const content = typeof body === 'string' ? body : JSON.stringify(body);
    const req = request({ host: '127.0.0.1', port: server.address().port, path, method: 'POST', headers: {
      authorization: `Bearer ${admin}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(content), ...headers,
    } });
    req.end(content);
    const [res] = await once(req, 'response');
    res.resume();
    assert.equal(res.headers['access-control-allow-origin'], undefined);
    assert.equal(res.headers['cache-control'], 'no-store');
    return res.statusCode;
  }
  return { calls, post, setAdmin: value => { configured = value; } };
}

test('mutations require a single independent admin credential and no cookies', async t => {
  const { calls, post, setAdmin } = await fixture(t);
  for (const authorization of ['', `Bearer ${randomBytes(32).toString('hex')}`, [`Bearer ${admin}`, `Bearer ${admin}`]]) {
    assert.equal(await post(config, { authorization }), 403);
  }
  assert.equal(await post(config, { cookie: '' }), 403);
  setAdmin(undefined);
  assert.equal(await post(config), 403);
  setAdmin('A'.repeat(64));
  assert.equal(await post(config, { authorization: `Bearer ${'A'.repeat(64)}` }), 403);
  assert.deepEqual(calls, []);
});

test('only exact bounded JSON schedule commands reach the typed operations', async t => {
  const { calls, post } = await fixture(t);
  for (const body of ['{', '[]', ' '.repeat(4097), `{"mode":"auto",${JSON.stringify(config).slice(1)}`,
    { ...config, extra: true }, { ...config, requests: 1 }, { ...config, start: 'tomorrow' }]) {
    assert.equal(await post(body), 400);
  }
  assert.equal(await post(config, { 'content-type': 'text/plain' }), 400);
  const id = randomUUID();
  const path = `/v1/schedules/${id}/actions`;
  for (const body of [{ action: 'run', expected: 1 }, { action: 'approve', expected: '1' }]) {
    assert.equal(await post(body, {}, path), 400);
  }
  assert.equal(await post(config, {}, '/v1/schedules?x'), 404);
  assert.deepEqual(calls, []);
  assert.equal(await post(config), 200);
  assert.equal(await post({ action: 'mode:night', expected: 2 }, {}, path), 200);
  assert.deepEqual(calls, [config, [id, 'mode:night', 2]]);
});

test('review forwards the signed envelope only for the matching mission and server-pinned key', async t => {
  const { calls, post } = await fixture(t);
  const previous = process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
    else process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY = previous;
  });
  const body = { missionId: randomUUID(), requestId: 'one', action: 'approve', reviewer: 'test',
    base: 'test', candidate: 'test', proof: 'test', expires: Date.now() + 10000, signature: 'mock' };
  const path = `/v1/missions/${body.missionId}/decisions`;
  delete process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
  assert.equal(await post(body, {}, path), 400);
  process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY = 'mock-pinned';
  assert.equal(await post({ ...body, missionId: randomUUID() }, {}, path), 400);
  assert.equal(await post(body, {}, path), 200);
  assert.deepEqual(calls, [[body, 'mock-pinned']]);
});
