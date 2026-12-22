import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mission } from './mission.ts';
import { openStore } from './mission-store.ts';
import { query, control } from './control.ts';
import { intelligenceLoop } from './loop.ts';
import { capture, recall } from './knowledge.ts';

const token = () => randomBytes(32).toString('hex');
const expectation = loop => ({ head: loop.head, episodeHash: loop.memory.episodeHash });

test('real Omega handoffs, typed loop inspection, scoped recall and read-only replay', async () => {
  const m = await mission({ start: 'fixture' });
  const loop = intelligenceLoop(m.id);
  assert.equal(loop.memory.status, 'proposed');
  assert.equal(loop.classification, 'incomplete');
  assert.equal(loop.findings[0].cause, 'release-version-invalid');
  assert.equal(loop.stages.length, 5);
  assert(loop.stages.slice(0,2).every(s => s.receipt && s.status === 'done'));
  assert.equal(loop.checks.gate, null);
  assert.equal(loop.model, null);
  assert.equal(loop.mergeAllowed,false);
  assert.deepEqual(m, await mission({ report: m.id }));
  const saved = capture(m.id, expectation(loop));
  assert(saved.changed && saved.episode.kind === 'history');
  assert.equal(capture(m.id, expectation(loop)).changed,false);
  assert.equal(intelligenceLoop(m.id).memory.status,'captured');
  const events = query(`/v1/missions/${m.id}/flight`).events.filter(e => e.kind === 'memory.captured');
  assert.equal(events.length,1);
  assert.equal(events[0].artifactHash, saved.episodeHash);
  assert.equal(events[0].seal, saved.head);
  const daily = query(`/v1/reports/${events[0].utc.slice(0,10)}`);
  assert.equal(daily.rows.find(r => r.id === m.id).memoryCapture.episodeHash, saved.episodeHash);
  assert(daily.engineering.learning.captured >= 1);
  const second = await mission({ start: 'fixture' });
  const projection = query(`/v1/missions/${second.id}/loop`);
  assert(projection.memory.references.includes(m.id));
  assert.equal(projection.memory.verified,0);
  assert.equal(projection.recommendation,'request-candidate');
  const clean = await mission({ start: 'clean' });
  assert(!intelligenceLoop(clean.id).memory.references.includes(m.id));
  assert((await recall('invalid-version')).selected.some(e => e.mission === m.id));
});

test('unconfirmed operations recommend reconciliation and never dispatch or promote', () => {
  const db = openStore(), id = randomUUID();
  try {
    const m = { id, target: 'fixture', state: 'ready', fingerprint: 'test', deadline: Date.now()+30000 };
    db.save(m); db.event(id,'created'); db.begin(m,'investigator','investigating');
  } finally { db.close(); }
  const loop = intelligenceLoop(id);
  assert.equal(loop.recommendation, 'reconcile');
  assert.equal(loop.memory.status,'unavailable');
  assert.throws(() => capture(id,{head:loop.head,episodeHash:token()}));
  assert.deepEqual(intelligenceLoop(id), loop);
});

test('cross-mission hashes cannot authorize learning and stale records are excluded from scoped recall', async () => {
  const a = await mission({start:'fixture'}), b = await mission({start:'fixture'});
  const pa = intelligenceLoop(a.id), pb = intelligenceLoop(b.id);
  assert.throws(() => capture(a.id, expectation(pb)));
  const store = openStore();
  try { store.remember(a.id, { ...pa.memory.episode, kind:'knowledge' }); }
  finally { store.close(); }
  assert.equal(intelligenceLoop(a.id).memory.status,'stale');
  assert(!intelligenceLoop(b.id).memory.references.includes(a.id));
  assert.equal(capture(a.id, expectation(pa)).episode.kind, 'history');
});

test('admin-only capture rejects duplicate fields, injected labels, stale hashes and conflicting snapshots', async t => {
  const read = token(), admin = token();
  const server = control(read,admin);
  t.after(() => server.close());
  await once(server,'listening');
  const m = await mission({ start: 'clean' });
  const url = `http://127.0.0.1:${server.address().port}/v1/missions/${m.id}`;
  const headers = key => ({authorization:`Bearer ${key}`, 'content-type':'application/json'});
  const post = (body, key = admin) => fetch(url+'/memory',{ method:'POST', headers:headers(key), body:typeof body === 'string' ? body : JSON.stringify(body) });
  const get = async () => (await fetch(url+'/loop',{headers:headers(read)})).json();
  const loop = await get();
  assert.equal(loop.recommendation,'capture');
  const body = expectation(loop);
  assert.equal((await post(body,read)).status,403);
  assert.equal((await post({...body,kind:'knowledge'})).status,400);
  assert.equal((await post(`{"head":"${token()}",${JSON.stringify(body).slice(1)}`)).status,400);
  assert.equal((await post({...body,episodeHash:token()})).status,409);
  const db = openStore();
  try { db.event(m.id,'read',{attempt:1}); } finally { db.close(); }
  assert.equal((await post(body)).status,409);
  const current = await get();
  assert.equal(current.memory.status,'proposed');
  const fresh = expectation(current);
  const responses = await Promise.all([post(fresh),post(fresh)]);
  const results = await Promise.all(responses.map(r => r.json()));
  assert.deepEqual(results.map(r => r.changed).sort(),[false,true]);
  assert.equal(results[0].head,results[1].head);
  assert.equal((await get()).recommendation,'monitor');
  assert.equal((await fetch(url+'/loop?raw=1',{headers:headers(read)})).status,404);
});
