import { currentRevision } from './revision.js';
import { createPublicKey, verify } from 'node:crypto';
import { openStore } from './mission-store.js';
import { recheckProof } from './proof.js';
import { reconstruct } from './delegation.js';
import { verifySubmission, type CloudConfig } from './sonar-cloud.js';
import { source, type RepairTask, type Verdict } from './roles.js';
import { digest, requireSafe } from './workspace.js';

export type Decision = { missionId: string; requestId: string; reviewer: string; action: 'approve' | 'deny';
  base: string; candidate: string; proof: string; expires: number; signature: string };
export type Binding = Pick<Decision, 'missionId' | 'base' | 'candidate' | 'proof'>;
export function payload(d: Binding & Pick<Decision, 'requestId' | 'reviewer' | 'action' | 'expires'>) {
  return Buffer.from(JSON.stringify(['nightguard-review-v1', d.missionId, d.requestId, d.reviewer, d.action, d.base, d.candidate, d.proof, d.expires]));
}
export function authenticate(d: Decision, binding: Binding, pinnedKey: string, now = Date.now()) {
  requireSafe(Object.keys(d).sort((a, b) => a.localeCompare(b, 'en')).join() === 'action,base,candidate,expires,missionId,proof,requestId,reviewer,signature');
  requireSafe(typeof d.requestId === 'string' && /^[\w-]{1,64}$/.test(d.requestId) && ['approve','deny'].includes(d.action));
  requireSafe(Number.isSafeInteger(d.expires) && d.expires > now && d.expires <= now + 86400000);
  requireSafe(d.missionId === binding.missionId && d.base === binding.base && d.candidate === binding.candidate && d.proof === binding.proof);
  const key = createPublicKey({ key: Buffer.from(pinnedKey, 'base64'), type: 'spki', format: 'der' });
  requireSafe(key.asymmetricKeyType === 'ed25519' && d.reviewer === digest(key.export({ format: 'der', type: 'spki' })));
  requireSafe(typeof d.signature === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(d.signature));
  requireSafe(verify(null, payload(d), key, Buffer.from(d.signature, 'base64')));
}

export function recordDecision(d: Decision, pinnedKey: string) {
  const store = openStore();
  try {
    const m = store.load(d.missionId);
    const report = store.report(m);
    const proof = report.cloudVerdict?.proof;
    const submission = report.events.find(e => e.kind === 'cloud.submission')?.submission;
    requireSafe(m.target === 'tirion' && m.state === 'pending_approval' && proof && submission);
    const base = source('tirion').base;
    requireSafe(recheckProof(proof.evidence, proof.sha256, base, submission, m.id) === 'verified');
    const revision = proof.evidence.patch.execution?.repositoryRevision;
    requireSafe(revision && revision !== 'unavailable' && currentRevision() === revision && report.events[1]?.revision === revision);
    authenticate(d, { missionId: m.id, base: digest(base), candidate: proof.evidence.after.hash, proof: proof.sha256 }, pinnedKey);
    if (report.decision) requireSafe(report.decision.signature === d.signature);
    else store.review(d);
    return { action: d.action, missionId: m.id, mergeAllowed: false };
  } finally { store.close(); }
}

// Operator-only export: emit exactly the bytes the scanner must analyze, never a path supplied by the model.
export function scannerCandidate(id: string) {
  const store = openStore();
  try {
    const report = store.report(store.load(id));
    const repair = report.tasks.find(t => t.role === 'repair')?.result as RepairTask;
    const guardian = report.tasks.find(t => t.role === 'guardian')?.result as Verdict;
    requireSafe(report.target === 'tirion' && report.state === 'rejected' && repair?.patch?.origin === 'tirion');
    requireSafe(repair.patch.execution?.exit === 0 && guardian?.reason === 'live-sonar-not-configured');
    const revision = repair.patch.execution.repositoryRevision;
    requireSafe(revision && revision !== 'unavailable' && currentRevision() === revision && report.events[1]?.revision === revision);
    const text = reconstruct(source('tirion').base, repair.patch);
    requireSafe(guardian.check?.sha256 === digest(text) && guardian.check.exitCode === 0);
    requireSafe(guardian.regression?.hash === digest(text) && guardian.regression.exit === 0 && guardian.regression.failed === 0);
    return text;
  } finally { store.close(); }
}

export async function cloudReview(id: string, config: CloudConfig, taskId: string, token: string) {
  const store = openStore();
  try {
    const m = store.load(id);
    const report = store.report(m);
    requireSafe(m.target === 'tirion' && m.terminal && m.state === 'rejected');
    if (report.events.some(e => e.kind === 'cloud.upload-intent')) {
      requireSafe(report.events.some(e => e.kind === 'cloud.submission' && e.submission?.taskId === taskId));
    }
    const repair = report.tasks.find(t => t.role === 'repair')?.result as RepairTask;
    const guardian = report.tasks.find(t => t.role === 'guardian')?.result as Verdict;
    requireSafe(repair.patch && repair.origin === 'tirion' && repair.finding.rule === 'invalid-version');
    requireSafe(guardian.reason === 'live-sonar-not-configured' && guardian.check?.exitCode === 0 && guardian.check.sha256 === repair.patch.candidateHash);
    const base = source('tirion').base;
    requireSafe(digest(reconstruct(base, repair.patch)) === repair.candidateHash);
    const revision = repair.patch.execution?.repositoryRevision;
    requireSafe(revision && revision !== 'unavailable' && currentRevision() === revision && report.events[1]?.revision === revision);
    const proof = await verifySubmission(id, base, repair.patch, config, taskId, token, s => store.bindScan(id, s));
    store.sealGuardian(m, { ...guardian, reason: 'exact-analysis-and-regression', status: 'accepted_for_review', proof });
    return { missionId: id, proof: proof.sha256, state: m.state, mergeAllowed: false };
  } finally { store.close(); }
}
