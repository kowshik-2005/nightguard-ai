import { intelligenceLoop } from './loop.js';
import { handle } from './control-actions.js';
import { evidence, recovery } from './evidence.js';
import { briefing, renderBrief } from './briefing.js';
import { viewShift, deadline } from './shift.js';
import { analytics } from './analytics.js';
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { openStore } from './mission-store.js';
import { morning, summarize } from './morning.js';
import { digest, requireSafe } from './workspace.js';

const responseLimit = 262144;
type Report = ReturnType<typeof morning> | ReturnType<typeof briefing>;
const jsonSize = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

// Stateless continuations pin the full projection (including shift head, all
// evidence and current revision). Only the daily request timestamp is volatile.
function reportResponse(report: Report, cursor?: string, expected?: string) {
  const daily = 'day' in report;
  const body = JSON.stringify(daily ? { ...report, cutoff: undefined } : report);
  requireSafe(Buffer.byteLength(body) <= 11 * 1024 * 1024);
  const reportDigest = digest(body);
  if (cursor === undefined) {
    const complete = { ...report, reportDigest, nextPage: null };
    if (jsonSize(complete) <= responseLimit) return complete;
    // Preserve pre-existing overview fields for clients that don't follow pages.
    const compact = (row: ReturnType<typeof morning>['rows'][number]) => ({ ...row, passport: null, flight: [] });
    const overview = daily ? { ...report, rows: report.rows.map(compact) }
      : { ...report, timeline: [], allMissions: [] };
    const first = { ...overview, reportDigest, nextPage: 0 };
    requireSafe(jsonSize(first) <= responseLimit);
    return first;
  }
  requireSafe(expected === reportDigest);
  const start = offset(cursor, 0);
  const timeline = daily ? [] : report.timeline;
  const missions = daily ? report.rows : report.allMissions;
  const total = timeline.length + missions.length;
  requireSafe(start < total);
  let end = start, remaining = responseLimit - 1024;
  while (end < total) {
    const item = end < timeline.length ? timeline[end] : missions[end - timeline.length];
    remaining -= jsonSize(item) + 1;
    if (remaining < 0) break;
    end++;
  }
  requireSafe(end > start);
  const next = end === total ? null : end;
  const rows = missions.slice(Math.max(0, start - timeline.length), Math.max(0, end - timeline.length));
  return daily ? { reportDigest, next, rows }
    : { reportDigest, next, head: report.head, timeline: timeline.slice(start, end), allMissions: rows };
}

function offset(text: string | undefined, fallback: number) {
  if (text === undefined) return fallback;
  requireSafe(/^(0|[1-9]\d{0,15})$/.test(text) && Number.isSafeInteger(Number(text)));
  return Number(text);
}

export function query(path: string) {
  const report = /^\/v1\/(?:reports\/(\d{4}-\d{2}-\d{2})|schedules\/([a-f0-9-]{36})\/briefing)(?:\?after=(\d{1,4})&digest=([a-f0-9]{64}))?$/.exec(path);
  if (report) return reportResponse(report[1] ? morning(report[1], true) : briefing(report[2]), report[3], report[4]);
  const schedule = /^\/v1\/schedules\/([a-f0-9-]{36})(?:\/(events|markdown))?(?:\?after=(\d+))?$/.exec(path);
  if (schedule) {
    const [, id, operation, cursor] = schedule;
    requireSafe(!cursor || operation === 'events');
    if (operation === 'markdown') return { markdown: renderBrief(briefing(id)) };
    const { state, events, head } = viewShift(id);
    if (operation === 'events') {
      const from = offset(cursor, 0);
      const page = events.slice(from, from + 5);
      return { events: page, head, next: from + page.length < events.length ? from + page.length : null };
    }
    return { ...state, head, deadline: deadline(state), stalled: state.state === 'active' && !!state.heartbeat && Date.now() - state.heartbeat > 180000,
      tasks: state.policy.tasks.map((task,i) => ({ task, after: state.policy.tasks[i-1] ?? null })), mergeAllowed: false };
  }
  const detail = /^\/v1\/missions\/([a-f0-9-]{36})\/(evidence|recovery|agents|loop)$/.exec(path);
  if (detail) {
    if (detail[2] === 'loop') return intelligenceLoop(detail[1]);
    if (detail[2] === 'evidence') return evidence(detail[1]);
    const projection = recovery(detail[1]);
    if (detail[2] === 'recovery') return projection;
    return { agents: projection.operations.map((op,i) => ({ ...op, dependsOn: projection.operations[i-1]?.role ?? null })), mergeAllowed: false };
  }
  const metrics = /^\/v1\/analytics\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (metrics) return analytics(metrics[1]);
  const list = /^\/v1\/missions(?:\?cursor=(\d+))?$/.exec(path);
  const item = /^\/v1\/missions\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?:\/(proof|events|flight)(?:\?after=(\d+))?)?$/.exec(path);
  requireSafe(list || item);
  const db = openStore(true);
  try {
    if (list) {
      const { missions, next } = db.page(offset(list[1], Number.MAX_SAFE_INTEGER));
      return { missions: missions.map(({ id, target, state }) => ({ id, target, state })), next, mergeAllowed: false };
    }
    requireSafe(item && (!item[3] || item[2] === 'events' || item[2] === 'flight'));
    const m = db.load(item[1]);
    if (item[2] === 'flight') return db.flight(m.id, offset(item[3], 0));
    if (item[2] === 'events') return { ...db.timeline(m.id, offset(item[3], 0)), mergeAllowed: false };
    const row = summarize(db.report(m));
    if (!item[2]) return { ...row, mergeAllowed: false };
    const { id, integrity, base, candidate, patch, proof, analysis, beforeFailures, afterFailures } = row;
    return { id, integrity, base, candidate, patch, proof, analysis, beforeFailures, afterFailures, mergeAllowed: false };
  } finally { db.close(); }
}

export function control(token: string, admin?: string) {
  if (admin !== undefined) requireSafe(/^[a-f0-9]{64}$/.test(admin) && token !== admin);
  requireSafe(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token));
  const expected = Buffer.from(`Bearer ${token}`);
  const server = createServer({ maxHeaderSize: 4096, headersTimeout: 5000, requestTimeout: 10000 }, (req, res) => {
    function send(status: number, body: string) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", Connection: 'close' });
      res.end(body);
    }
    const auth = Buffer.from(req.headers.authorization ?? '');
    if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== `127.0.0.1:${req.socket.localPort}` ||
        req.headers.origin !== undefined || req.headersDistinct.cookie || req.headersDistinct.host?.length !== 1 ||
        req.headersDistinct.authorization?.length !== 1) return send(403, '{}');
    if (req.method === 'POST' && admin) {
      void handle(req, res, admin).catch(() => res.destroy());
      return;
    }
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) return send(403, '{}');
    if (req.method !== 'GET' || req.headers['transfer-encoding'] || req.headers['content-length']) return send(405, '{}');
    try {
      const stream = /^\/v1\/missions\/([a-f0-9-]{36})\/stream(?:\?after=(\d+))?$/.exec(req.url ?? '');
      if (stream) {
        let cursor = offset(stream[2], 0);
        let polls = 0;
        const poll = () => {
          try {
            const db = openStore(true);
            let data: import('./flight.js').Flight;
            try { data = db.flight(db.load(stream[1]).id, cursor); } finally { db.close(); }
            if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'close' });
            for (const event of data.events) {
              if (!res.write(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`)) return res.end();
              cursor = Number(event.seq);
            }
            if (++polls >= 30 || !res.write(': heartbeat\n\n')) res.end();
          } catch { if (!res.headersSent) send(404, '{}'); else res.end(); }
        };
        const timer = setInterval(poll, 2000);
        res.once('close', () => clearInterval(timer));
        poll();
        return;
      }
      const body = JSON.stringify(query(req.url ?? ''));
      requireSafe(Buffer.byteLength(body) <= responseLimit);
      send(200, body);
    } catch { send(404, '{}'); }
  });
  server.maxConnections = 16;
  return server.listen(0, '127.0.0.1');
}
