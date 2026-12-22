import { openSync, closeSync, fstatSync, writeFileSync, unlinkSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { investigate, prepare } from './roles.ts';

const floor = 1024 ** 3;
const diskLimit = 8 * 1024 ** 2;

export async function soak(rounds = 3, intervalMs = 100, available = freemem) {
  if (!Number.isSafeInteger(rounds) || rounds < 1 || rounds > 10000 ||
      !Number.isSafeInteger(intervalMs) || intervalMs < 100 || intervalMs > 60000 ||
      (rounds - 1) * intervalMs > 12 * 3600000) throw new RangeError('invalid soak budget');

  const start = performance.now();
  const report = { mode: 'offline-fixture', rounds, intervalMs, completed: 0, status: 'complete',
    minAvailableBytes: Infinity, initialRssBytes: process.memoryUsage.rss(), journalBytes: 0 };
  function sample() {
    const bytes = available();
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('invalid memory sample');
    report.minAvailableBytes = Math.min(report.minAvailableBytes, bytes);
    if (bytes < floor) report.status = 'paused-memory';
  }

  const file = join(tmpdir(), `nightguard-soak-${randomUUID()}.jsonl`);
  let fd;
  try {
    for (let i = 0; i < rounds; i++) {
      if (i) await sleep(intervalMs);
      sample();
      if (report.status !== 'complete') break;
      const base = '{"name":"offline","version":"invalid"}';
      const task = prepare(investigate(base), { base });
      const line = JSON.stringify({ i, task }) + '\n';
      if (report.journalBytes + Buffer.byteLength(line) > diskLimit) {
        report.status = 'paused-disk';
        break;
      }
      fd ??= openSync(file, 'wx', 0o600);
      writeFileSync(fd, line);
      report.journalBytes = fstatSync(fd).size;
      report.completed++;
      sample();
      if (report.status !== 'complete') break;
    }
    return { ...report, durationMs: Math.round(performance.now() - start),
      finalRssBytes: process.memoryUsage.rss(), peakWorkingSetBytes: process.resourceUsage().maxRSS * 1024 };
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
      unlinkSync(file);
    }
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 2 || args.some(arg => !/^\d+$/.test(arg))) throw new Error('usage: soak.mjs [rounds [intervalMs]]');
  const result = await soak(...args.map(Number));
  console.log(JSON.stringify(result));
  if (result.status !== 'complete') process.exitCode = 2;
}
