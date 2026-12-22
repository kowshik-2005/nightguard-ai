import test from 'node:test';
import assert from 'node:assert/strict';
import { eventHash, verifyFlight } from './flight.ts';
import { query } from './control.ts';
import { mission } from './mission.ts';
import { morning, markdown } from './morning.ts';
import { brief } from './engineering.ts';

test('flight chain rejects edits, truncation against pinned head and reordering; projects trace without payloads', () => {
  const rows = [];
  const id = crypto.randomUUID();
  for (let seq = 1; seq <= 51; seq++) {
    const row = { seq, mission: id, utc: new Date().toISOString(), kind: 'read', details: seq === 1 ? '{"traceId":"trace_x","hidden":"private"}' : '{}' };
    rows.push({ ...row, seal: eventHash(rows.at(-1)?.seal ?? null, row) });
  }
  const head = rows.at(-1).seal;
  const page = verifyFlight(id, rows, head);
  assert.equal(page.next, 50);
  assert(!JSON.stringify(page).includes('private'));
  assert.equal(verifyFlight(id, rows, head, 50).events[0].traceId, 'trace_x');
  for (const changed of [rows.slice(0,-1), [...rows].reverse(), [{ ...rows[0], details: '{}' }, ...rows.slice(1)]]) assert.throws(() => verifyFlight(id, changed, head));
  assert.equal(verifyFlight(id, [{ ...rows[0], seal: null }], null).integrity, 'legacy');
});

test('Omega events correlate through Mission Control and morning reports identify blocked work', async () => {
  const m = await mission({ start: 'fixture' });
  const flight = query(`/v1/missions/${m.id}/flight`);
  assert.equal(flight.integrity, 'chained');
  assert(flight.events.some(e => e.traceId && e.workflowRunId));
  assert.equal(flight.mergeAllowed, false);
  const report = morning(m.events[0].utc.slice(0,10));
  const row = report.rows.find(r => r.id === m.id);
  assert.deepEqual(row.passport, query(`/v1/missions/${m.id}/evidence`));
  assert.equal(row.revision, row.passport.revision);
  assert.equal(row.flight.length, row.passport.flight.count);
  assert.deepEqual(row.flight, m.events.map(({ seq, utc, kind, role, artifactHash }) => ({ seq, utc, kind,
    ...(role ? { role } : {}), ...(artifactHash ? { artifactHash } : {}) })));
  assert(row.flight.some(e => e.kind === 'agent.handoff' && e.artifactHash && e.role));
  assert(!JSON.stringify(row).includes(flight.events.find(e => e.traceId).traceId));
  assert(report.engineering.blocked.includes(m.id));
  assert.match(markdown(report), /invalid-version:/);
});

test('scheduled brief combines impact and Omega context without executing suggested tests', async () => {
  const result = await brief('invalid-version', ['scripts/roles.ts']);
  assert.equal(result.schedule.status, 'completed');
  assert(result.recommendations.some(r => r.test === 'scripts/mission.test.mjs' && r.isolation === 'general'));
  assert(result.recommendations.some(r => r.isolation === 'docker'));
  assert(result.memory.contextBytes <= 1200);
  assert(Buffer.byteLength(JSON.stringify(result.context)) <= 1800);
  assert.equal(result.mergeAllowed, false);
});
