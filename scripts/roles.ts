import type { Patch } from './delegation.js';
import { isDeepStrictEqual } from 'node:util';
import { digest, manifestFile, requireSafe, sensitiveFile, workspace } from './workspace.js';
import { verifyFile } from './verification.js';

export const targets = ['repository', 'fixture', 'candidate', 'rejected', 'malformed', 'clean', 'contract', 'tirion', 'proof'] as const;
export type Target = typeof targets[number];
export type Source = { base: string; candidate?: string };
export type Finding = { rule: 'invalid-json' | 'missing-name' | 'invalid-version'; priority: number; path: 'package.json' };
export type Investigation = { baseHash: string; findings: Finding[] };
export type RepairTask = { baseHash: string; finding: Finding; allowedPaths: ['package.json']; candidateHash?: string; origin: 'operator-fixture' | 'not-supplied' | Patch['origin']; dispatch: 'disabled' | 'sealed'; patch?: Patch };
export type Verdict = { regression?: import('./proof.js').Receipt; proof?: Awaited<ReturnType<typeof import('./proof.js').collectProof>>; status: 'accepted_for_review' | 'rejected'; candidateHash: string; reason: string; check?: Awaited<ReturnType<typeof verifyFile>> };

export function source(target: Target): Source {
  requireSafe(targets.includes(target));
  if (target === 'repository' || target === 'tirion') {
    const base = workspace().read('package.json');
    requireSafe(!sensitiveFile(base, 'package.json'));
    return { base };
  }
  const base = manifestFile(target === 'clean' ? 'candidate.json' : 'package.json');
  return target === 'fixture' || target === 'clean' || target === 'contract' || target === 'proof' ? { base } : { base, candidate: manifestFile(`${target}.json`) };
}

// Only a fixed, data-only diagnosis leaves the verifier. Never forward repository strings.
export function repairProjection(base: string) {
  requireSafe(base === source('repository').base && Buffer.byteLength(base) <= 16384);
  const data = JSON.parse(base);
  requireSafe(data.name === 'nightguard-ai' && data.private === true);
  // Reject ambiguous (including duplicate-key) JSON before any paid dispatch.
  const compact = base.replace(/"(?:\\.|[^"\\])*"|\s+/g, part => part.startsWith('"') ? part : '');
  requireSafe(compact === JSON.stringify(data));
  requireSafe(!Object.hasOwn(data, 'version') || typeof data.version === 'string');
  const findings = investigate(base).findings;
  requireSafe(findings.length === 1 && findings[0].rule === 'invalid-version');
  return { private: true, version: Object.hasOwn(data, 'version') ? 'invalid' : null };
}

export function investigate(text: string): Investigation {
  const findings: Finding[] = [];
  const add = (rule: Finding['rule'], priority: number) => findings.push({ rule, priority, path: 'package.json' });
  try {
    const data = JSON.parse(text);
    if (typeof data?.name !== 'string' || !data.name.trim()) add('missing-name', 2);
    if (typeof data?.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(data.version)) add('invalid-version', 1);
  } catch { add('invalid-json', 0); }
  return { baseHash: digest(text), findings: findings.sort((a, b) => a.priority - b.priority) };
}

export function prepare(report: Investigation, input: Source): RepairTask {
  requireSafe(report.baseHash === digest(input.base) && report.findings.length);
  return { baseHash: report.baseHash, finding: report.findings[0], allowedPaths: ['package.json'], dispatch: 'disabled',
    ...(input.candidate === undefined ? { origin: 'not-supplied' } : { origin: 'operator-fixture', candidateHash: digest(input.candidate) }) };
}

export async function inspectCandidate(task: RepairTask, input: Source): Promise<Verdict> {
  const { base, candidate } = input;
  requireSafe(candidate !== undefined && task.baseHash === digest(base) && task.candidateHash === digest(candidate));
  const candidateHash = task.candidateHash;
  let check: Awaited<ReturnType<typeof verifyFile>>;
  try { check = await verifyFile('json', 'package.json', candidate); }
  catch { return { status: 'rejected', candidateHash, reason: 'docker-check-failed' }; }
  requireSafe(check.sha256 === candidateHash);
  const original = JSON.parse(base);
  const edited = JSON.parse(candidate);
  const scoped = task.finding.rule === 'invalid-version' && !investigate(candidate).findings.length &&
    isDeepStrictEqual({ ...original, version: edited.version }, edited);
  return { candidateHash, check, status: scoped ? 'accepted_for_review' : 'rejected',
    reason: scoped ? 'manifest-checks-only' : 'unresolved-or-out-of-scope' };
}
