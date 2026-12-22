import { capture } from './knowledge.js';
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { recordDecision, type Decision } from './review.js';
import { configure, transition, isId, validate } from './shift.js';
import { requireSafe } from './workspace.js';

type Operations = {
  capture: typeof capture;
  configure(input: unknown): unknown;
  transition(id: string, action: string, expected: number): unknown;
  recordDecision(decision: Decision, key: string): unknown;
};
const actions = new Set(['start', 'pause', 'resume', 'cancel', 'approve',
  'mode:manual', 'mode:assisted', 'mode:auto', 'mode:night']);
const schedule = /^\/v1\/schedules\/([a-z0-9_-]{1,64})\/actions$/;
const decision = /^\/v1\/missions\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\/decisions$/;

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const h = req.headersDistinct;
  requireSafe(!h['transfer-encoding'] && !h['content-encoding'] && !h.expect &&
    h['content-type']?.length === 1 && /^application\/json(?:;\s*charset=utf-8)?$/i.test(h['content-type'][0]) &&
    h['content-length']?.length === 1 && /^[1-9]\d{0,3}$/.test(h['content-length'][0]));
  const length = Number(h['content-length'][0]);
  requireSafe(length <= 4096);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireSafe(size <= length);
    chunks.push(chunk);
  }
  requireSafe(size === length);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
  const data = JSON.parse(text);
  requireSafe(data && typeof data === 'object' && !Array.isArray(data));
  // All schemas are flat. Count member names before JSON.parse's last-key-wins behavior can hide duplicates.
  const strings = text.match(/"(?:[^"\\]|\\.)*"\s*:?/g) ?? [];
  requireSafe(strings.filter(s => s.endsWith(':')).length === Object.keys(data).length);
  return data;
}

function exact(data: Record<string, unknown>, keys: string[]) {
  requireSafe(Object.keys(data).length === keys.length && keys.every(k => Object.hasOwn(data, k)));
}

export function mutationHandler(ops: Operations) {
  return async function handle(req: IncomingMessage, res: ServerResponse, admin: string | undefined): Promise<void> {
    function send(status: number, body = '{}') {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", Connection: 'close' });
      res.end(body);
    }
    if (req.method !== 'POST') return send(405);
    const auth = Buffer.from(req.headers.authorization ?? '');
    if (!admin || !/^[a-f0-9]{64}$/.test(admin) || req.headersDistinct.cookie ||
        req.headersDistinct.authorization?.length !== 1 || auth.length !== 71 ||
        !timingSafeEqual(auth, Buffer.from(`Bearer ${admin}`))) return send(403);
    const path = req.url ?? '';
    const change = schedule.exec(path);
    const review = decision.exec(path);
    const memory = /^\/v1\/missions\/([a-f0-9-]{36})\/memory$/.exec(path);
    if ((change && !isId(change[1])) || (memory && !isId(memory[1])) || (!change && !review && !memory && path !== '/v1/schedules')) return send(404);
    const timer = setTimeout(() => req.destroy(), 5000);
    let data: Record<string, unknown>;
    try { data = await readJson(req); }
    catch { if (!res.destroyed) send(400); return; }
    finally { clearTimeout(timer); }
    let run: () => unknown;
    try {
      if (memory) {
        exact(data, ['head','episodeHash']);
        const { head, episodeHash } = data;
        requireSafe(typeof head === 'string' && typeof episodeHash === 'string' &&
          /^[a-f0-9]{64}$/.test(head) && /^[a-f0-9]{64}$/.test(episodeHash));
        run = () => ops.capture(memory[1], { head, episodeHash });
      } else if (change) {
        exact(data, ['action', 'expected']);
        const { action, expected } = data;
        requireSafe(typeof action === 'string' && actions.has(action) && typeof expected === 'number' &&
          Number.isSafeInteger(expected) && expected >= 0);
        run = () => ops.transition(change[1], action, expected);
      } else if (review) {
        exact(data, ['missionId', 'requestId', 'reviewer', 'action', 'base', 'candidate', 'proof', 'expires', 'signature']);
        const key = process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
        requireSafe(key && data.missionId === review[1] && ['approve', 'deny'].some(a => a === data.action) &&
          Number.isSafeInteger(data.expires) && Object.entries(data).every(([k,v]) => k === 'expires' || typeof v === 'string'));
        run = () => ops.recordDecision(data as Decision, key);
      } else {
        exact(data, ['mode', 'repository', 'objective', 'tasks', 'start', 'hours', 'risk', 'requests', 'costMicros']);
        validate(data);
        run = () => ops.configure(data);
      }
    } catch { return send(400); }
    try { send(200, JSON.stringify(await run())); }
    catch { send(409); }
  };
}

export const handle = mutationHandler({ configure, transition, recordDecision, capture });
