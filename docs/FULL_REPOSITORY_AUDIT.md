# NightGuard AI — V1 through Day 4 audit

## Coverage checkpoint

Review was of the current composite working tree, not just the tiny tracked Git delta or every historical revision. Six independent read-only source batches completed: BASE (48 original files), UI (34), TEST (26), STATE (16), ENGINE (15), WORKER (13). The parent additionally inspected `docs/SCANNER.md`, `frontend/tests/refresh.test.tsx` and authored `scripts/state-directory.ts`. The two npm lockfiles were dependency-audited, not manually read. Generated output, dependencies, private runtime state and temporary test copies are not product source. See [coverage ledger](audit-inventory.tsv), [security](SECURITY_AUDIT.md), [acceptance](ACCEPTANCE_MATRIX.md).

**157 inventory paths; 155 source-reviewed (98.73%); two dependency-only.** Git tracked plus nonignored untracked paths reconciled exactly against the TSV before writing the remaining reports. Blank exception means reviewed; the two generated lockfiles are flagged. This denominator excludes the audit ledger, audit reports and new frontend testing report, `node_modules`, build output, browser captures, caches, private tool state, SQLite data and transient copies. It includes portable `.omega` configuration. Coverage counts file reads by the combined reviewers, not independent line-by-line reverification after every change or execution of every branch.

## Findings register

Severity is the maintainer assessment, grouped by underlying defect rather than counting every symptom or advisory twice. **0 critical, 5 high, 15 medium, 2 low** across the audit and resumed acceptance work. All five high, twelve medium and both low groups corrected locally. Three medium groups remain. This is not a warranty that no other issue exists.

| ID | Severity | Evidence and disposition |
|---|---|---|
| H1 | High | Monaco sanitizer dependency: corrected by scoped override, npm audit and browser diff check. |
| H2 | High | `night.ts` / `shift.ts` retained approval across automatic pause: revoked and tested. |
| H3 | High | `mission.ts` allowed recovery without current binding: blocked before runner dispatch. |
| H4 | High | `mission-store.ts` separate completion and handoff commits: made atomic, forced rollback tested. |
| H5 | High | `proof.ts` trusted inconsistent model metadata: worker settings, response bounds and null usage now enforced for optimized receipts. |
| M1–M3 | Medium | Late shift results overwrote cancellation; shared test ledgers polluted operations; scaffold scan ignored missing files. Corrected with terminal preservation, private test roots and blocking errors. |
| M4–M6 | Medium | Premature Cloud poll exhaustion, mutable cache input and premature evidence omission corrected with bounded intervals, cloning and serialized-choice tests. |
| M7–M9 | Medium | Approval target ambiguity, delayed pairing after lock and stale signed-decision confirmation corrected in Contract, API and Quality. |
| M10–M12 | Medium | Passport key order, stale/partial replay and moving timeline selection corrected by validation without transformation, snapshot invalidation/error state and sequence selection. |
| M13 | Medium, open | `intelligence.ts` traces imports but not literal subprocess edges such as `mission-interrupt.mjs`. Run full mission, delegation and Docker suites rather than trusting selected tests alone. |
| M14 | Medium, open | Generated readiness and release plans drift from SDK policy. First-run describes full networking and a mutable image; actual policy is offline and pinned. The optimizer command points to an absent example, standalone CLI lacks SDK tools, and framework release commands alone do not require simulation. Regenerate and reconcile before promotion, not by editing proof receipts. |
| M15 | Medium, open | Some negative tests allow unrelated rejection paths: operations fingerprint, gateway decoder, scanner approval, verified-live refinement, stale write and generic intent rollback. Add branch-specific controls before relying on those assertions alone. The new handoff rollback probe covers completion, not every failure during begin. |
| L1–L2 | Low | Narrow landing header overlap and assisted-mode runbook omission corrected with responsive CSS, browser assertion and operator guidance. |

Earlier Day 4 remediation (graph rendering/hit targets/fit and recall ordering) is recorded separately in DAY4.md, not double-counted. Other review notes: SDK guardrail checks are attached in `quickstart.ts` and `gates.ts`; declarative consumers alone do not enforce them. No claim of complete static call coverage or independent live service verification.

## Corrective batches

- Authorization and lifecycle: revoke approvals at pause and resume, preserve terminal shift status on late receipts. Bind approval confirmation to version, cursor and next gate. Refresh non-live flight data on invalidation.
- Recovery: compare the recovery projection before dispatch. Missing checkpoints, stale revisions and legacy completions missing handoffs require review. Persist operation result, completion and sealed handoff in one SQLite transaction. Crash probes simulate clean Git revisions; they do not certify the dirty checkout.
- Evidence: bind the text-only model receipt to worker settings, null usage and response limits. Spread five task reads over the bounded deadline. No extra dispatches or changes to the quality gate.
- Intelligence: clone input-backed cache entries and accept compact evidence within the actual serialized byte and token limits.
- Verification: isolate Node test mission and shift databases, propagate the private test directory to crash probes, and fail the scaffold guard on unreadable inputs. The initial run preceded isolation and may have added synthetic ledger records. Do not delete or treat existing history as live proof.
- Dependency: scoped Monaco override for DOMPurify 3.5.1; confirmed one package changed, both npm audits clean after correction.

Backend checkpoint: TypeScript and scaffold passed, 93 serial checks passed with the host-blocked hardlink case excluded. The matrix records the final frontend and evidence checks. No commit, release or deployment.
