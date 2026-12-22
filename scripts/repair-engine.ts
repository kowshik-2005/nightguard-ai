import { isDeepStrictEqual } from 'node:util';
import { openStore } from './mission-store.js';
import { authenticate } from './review.js';
import { summarize } from './morning.js';
import { investigate, source, type Finding, type RepairTask, type Target } from './roles.js';
import { applyProposal, reconstruct } from './delegation.js';
import { digest, requireSafe } from './workspace.js';

const causes = {
  'invalid-json': { cause: 'manifest-syntax', strategies: ['restore-reviewed-manifest', 'repair-json-syntax'] },
  'missing-name': { cause: 'identity-missing', strategies: ['restore-package-identity', 'request-owner-input'] },
  'invalid-version': { cause: 'release-version-invalid', strategies: ['restore-reviewed-version', 'tirion-version-replacement'] }
};

export type Regression = { baseHash: string; rule: Finding['rule']; field: 'name' | 'version' | null };
export function diagnose(base: string) {
  const { findings, baseHash } = investigate(base);
  return findings.map(finding => {
    const field = finding.rule === 'invalid-json' ? null : finding.rule === 'missing-name' ? 'name' : 'version';
    const regression: Regression = { baseHash, rule: finding.rule, field };
    return { finding, ...causes[finding.rule], regression };
  });
}

// Generate data-only assertions. No text from a manifest becomes executable code.
function passes(text: string, rule: Finding['rule']) {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    if (rule === 'missing-name') return typeof value.name === 'string' && value.name.trim().length > 0;
    if (rule === 'invalid-version') return typeof value.version === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value.version);
    return true;
  } catch { return false; }
}
export function regression(test: Regression, base: string, candidate: string) {
  requireSafe(diagnose(base).some(c => isDeepStrictEqual(c.regression, test)));
  const reproduced = !passes(base, test.rule);
  const fixed = passes(candidate, test.rule);
  let scoped = false;
  if (test.field && fixed) {
    const before = JSON.parse(base), after = JSON.parse(candidate);
    scoped = isDeepStrictEqual({ ...before, [test.field]: after[test.field] }, after);
  }
  return { reproduced, fixed, scoped, candidateHash: digest(candidate),
    passed: reproduced && fixed && scoped && !investigate(candidate).findings.length };
}

// A historical version is a competing hypothesis, never a replacement for delegation.
export function strategies(base: string, proposed: string, reviewed?: string) {
  const [cause] = diagnose(base);
  requireSafe(cause?.finding.rule === 'invalid-version');
  const options = [{ strategy: 'tirion-version-replacement', text: proposed }];
  if (reviewed) {
    const restored = applyProposal(base, { version: JSON.parse(reviewed).version });
    if (digest(restored) !== digest(proposed)) options.push({ strategy: 'restore-reviewed-version', text: restored });
  }
  return options.map(({ strategy, text }) => ({ strategy, ...regression(cause.regression, base, text) }))
    .sort((a, b) => Number(b.passed) - Number(a.passed));
}

// Compare already executed attempts. This service has no provider or scanner dispatch capability.
export function compareRepairs(ids: string[]) {
  requireSafe(ids.length > 0 && ids.length <= 2 && new Set(ids).size === ids.length);
  const db = openStore(true);
  try {
    const attempts = ids.map(id => {
      const m = db.load(id);
      requireSafe(m.terminal);
      const report = db.report(m);
      const row = summarize(report);
      const base = source(m.target as Target).base;
      requireSafe(row.base === digest(base));
      const diagnosis = diagnose(base);
      const repair = report.tasks.find(t => t.role === 'repair')?.result as RepairTask | undefined;
      const patch = repair?.patch;
      const checks = patch ? diagnosis.map(d => regression(d.regression, base, reconstruct(base, patch))) : [];
      if (row.decision === 'approve') {
        const pin = process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY;
        const approved = report.events.find(e => e.kind === 'review.approve');
        requireSafe(pin && approved && report.decision && row.candidate && row.proof);
        authenticate(report.decision, { missionId: id, base: row.base, candidate: row.candidate, proof: row.proof }, pin, Date.parse(approved.utc));
      }
      const eligible = m.target === 'tirion' && row.integrity === 'verified' && row.state === 'pending_approval' &&
        row.decision !== 'deny' && patch?.origin === 'tirion' && checks.length > 0 && checks.every(c => c.passed && c.candidateHash === row.candidate);
      return { id, base: row.base, diagnosis, checks, integrity: row.integrity, decision: row.decision,
        patch: row.patch, eligible, strategy: patch?.origin === 'tirion' ? 'tirion-version-replacement' : 'observation-only' };
    });
    requireSafe(attempts.every(a => a.base === attempts[0].base));
    const ranked = attempts.filter(a => a.eligible).sort((a, b) => Number(b.decision === 'approve') - Number(a.decision === 'approve') || a.id.localeCompare(b.id));
    const current = attempts.find(a => a.strategy === 'tirion-version-replacement');
    let alternatives: ReturnType<typeof strategies> = [];
    if (current) {
      const base = source('tirion').base;
      function candidate(id: string) {
        const repair = db.report(db.load(id)).tasks.find(t => t.role === 'repair')?.result as RepairTask;
        requireSafe(repair.patch);
        return reconstruct(base, repair.patch);
      }
      const prior = ranked.find(a => a.id !== current.id && a.decision === 'approve');
      alternatives = strategies(base, candidate(current.id), prior && candidate(prior.id));
    }
    return { attempts, alternatives, recommendedForReview: ranked[0]?.id ?? null, mergeAllowed: false };
  } finally { db.close(); }
}
