import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { control, query } from './control.ts';
import { openStore } from './mission-store.ts';
import { mission } from './mission.ts';
import { morning } from './morning.ts';
import { briefing } from './briefing.ts';
import { configure, update, transition } from './shift.ts';
import { digest } from './workspace.ts';

test('read snapshots preserve the writer lease, paginate and project only public fields', async () => {
  const m = await mission({ start: 'clean' });
  const route = `/v1/missions/${m.id}`;
  const writer = openStore();
  try {
    const reader = openStore(true);
    try { assert.throws(() => reader.event(m.id, 'forbidden'), /readonly/); } finally { reader.close(); }
    const page = query('/v1/missions');
    assert(page.missions.length <= 25 && page.missions.some(row => row.id === m.id));
    if (page.next) assert(!query(`/v1/missions?cursor=${page.next}`).missions.some(row => row.id === m.id));
    assert.equal(query(route).state, 'clean');
    assert.equal(query(`${route}/proof`).integrity, 'incomplete');
    const timeline = query(`${route}/events`);
    assert.deepEqual(Object.keys(timeline.events[0]), ['seq','utc','kind']);
    assert(query(`${route}/events?after=${timeline.events[0].seq}`).events.every(e => e.seq > timeline.events[0].seq));
    assert.deepEqual(query('/v1/reports/1970-01-01').rows, []);
    assert.deepEqual(writer.report(writer.load(m.id)), m);
  } finally { writer.close(); }
  for (const url of ['/v1/missions?cursor=-1','/v1/missions?cursor=9007199254740992',`${route}/proof?after=0`,`${route}/events?after=1&after=2`, '/v1/reports/2025-02-30', `${route}/decisions`]) assert.throws(() => query(url));
});

test('oversized daily and shift reports page the same sealed projection or fail closed', () => {
  const start = new Date().toISOString();
  const shift = configure({ mode: 'manual', repository: 'nightguard-local', objective: 'inspect', tasks: ['repository'],
    start, hours: 6, risk: 10, requests: 0, costMicros: 0 });
  const ids = Array.from({ length: 10 }, () => crypto.randomUUID());
  const db = openStore();
  try {
    db.transaction(() => {
      for (const id of ids) {
        db.save({ id, target: 'fixture', state: 'clean', terminal: true, deadline: 0, fingerprint: 'offline-test' });
        db.event(id, 'created');
        db.event(id, 'revision.bound', { revision: 'a'.repeat(40) });
        db.event(id, 'read', { role: 'private-value', artifactHash: 'private-value', traceId: 'private-value' });
        for (let i = 0; i < 180; i++) db.event(id, 'read', { role: 'investigator', artifactHash: digest(id) });
      }
    });
    ids.forEach((missionId, i) => update(shift.id, i + 1, 'linked', () => {}, { missionId }));
    const day = db.report(db.load(ids[0])).events[0].utc.slice(0,10);
    const daily = `/v1/reports/${day}`, schedule = `/v1/schedules/${shift.id}/briefing`;
    const api = path => {
      const root = query(path);
      assert.equal(root.nextPage, 0);
      assert(Buffer.byteLength(JSON.stringify(root)) <= 262144);
      const url = `${path}?after=0&digest=${root.reportDigest}`;
      const result = { rows: [], timeline: [], allMissions: [] };
      let cursor = root.nextPage, pages = 0;
      while (cursor !== null) {
        const page = query(`${path}?after=${cursor}&digest=${root.reportDigest}`);
        assert(++pages <= 128 && (page.next === null || page.next > cursor));
        assert(Buffer.byteLength(JSON.stringify(page)) <= 262144);
        assert.equal(page.reportDigest, root.reportDigest);
        assert.equal(page.head, root.head);
        for (const field of Object.keys(result)) result[field].push(...(page[field] ?? []));
        cursor = page.next;
      }
      assert(pages >= 2);
      return { root, result, url };
    };
    const d = api(daily), s = api(schedule);
    const { cutoff, ...record } = morning(day, true);
    assert.equal(d.root.reportDigest, digest(JSON.stringify(record)));
    assert.deepEqual(d.result.rows, record.rows);
    assert.equal(s.root.recentMissions.length, 5);
    assert.equal(s.root.linkedMissions, ids.length);
    assert.deepEqual(s.root.recentMissions, s.result.allMissions.slice(-5));
    assert.equal(s.root.reportDigest, digest(JSON.stringify(briefing(shift.id))));
    assert.deepEqual(s.result.allMissions.map(m => m.id), ids);
    assert.deepEqual(s.result.timeline.map(e => e.version), Array.from({ length: ids.length + 1 }, (_,i) => i + 1));
    assert(s.result.allMissions.every(m => m.revision === 'a'.repeat(40) && m.flight.length === 183));
    assert(!JSON.stringify(s.result).includes('private-value'));
    transition(shift.id, 'cancel', ids.length + 1);
    assert.throws(() => query(s.url));
    db.event(ids[0], 'read');
    assert.throws(() => query(d.url));
    for (const suffix of ['?after=0', '?after=-1&digest=' + d.root.reportDigest, '?after=0&digest=bad'])
      assert.throws(() => query(daily + suffix));
  } finally { db.close(); }
});

test('loopback API rejects anonymous, cross-origin and mutating requests', async t => {
  assert.throws(() => control('weak'));
  const token = randomBytes(32).toString('hex');
  const server = control(token);
  t.after(() => server.close());
  await once(server, 'listening');
  assert.equal(server.address().address, '127.0.0.1');
  const url = `http://127.0.0.1:${server.address().port}/v1/missions`;
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await fetch(url)).status, 403);
  assert.equal((await fetch(url, { headers: { ...headers, origin: 'null' } })).status, 403);
  assert.equal((await fetch(url, { method: 'POST', headers })).status, 405);
  const response = await fetch(url, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.mergeAllowed, false);
  assert(!JSON.stringify(body).includes(token));
});
