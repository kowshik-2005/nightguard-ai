# NightGuard engineering — M7–M12

Status: independent V2 engineering path. V1 is **not live-accepted**. [Operator checklist](WORKERS.md) and [V1 evidence](V1_PROGRESS.md) still apply. V3 advanced backend, reviewer and premium frontend requirements are unchanged. Nothing here can merge, publish, manufacture a receipt, or authorize a new provider call.

## Verification and resume record

- Offline verification: 22 Day 2 tests, 31 existing baseline/mission/gate/operations/control/worker/scanner/soak tests and six selected tool tests passed (59 distinct tests). Final affected-suite rerun 22/22, overlapping that count. TypeScript passed. The CLI smoke brief for `scripts/roles.ts` parsed 52 files and discovered 10 affected tests; it did not execute those suggestions.
- Not a complete `npm test` or Docker run. The known hardlink EPERM test and denied Docker pipe were not retried. Windows CMD 29/29 and 22/22 remain operator evidence for the earlier revision only. No real provider latency, token consumption, Cloud result, signed live review or overnight evidence is claimed.
- Resume with a fresh local brief for changed paths. Save the flight head outside the mutable database when auditing a mission. Keep the combined `context` payload within the spec budget; full graph, recommendations and failure statistics are for local inspection only. Reconfirm authorized host configuration before live acceptance.

## Operator entry points

Run from the reviewed checkout, after the local ledger has been initialized. Use plain search terms, never secrets or raw logs. `UUID` denotes an existing mission in this checkout. None of these commands dispatches a mission, executes suggested tests, or contacts Cloud.

```powershell
npm.cmd run engineering -- brief "invalid version" scripts/roles.ts
npm.cmd run engineering -- remember UUID
npm.cmd run engineering -- recall "invalid version"
npm.cmd run engineering -- compare UUID OTHER_UUID
npm.cmd run engineering -- flight UUID
npm.cmd run engineering -- flight UUID AFTER_SEQUENCE
npm.cmd run mission -- morning YYYY-MM-DD markdown
```

### M7 — Repository intelligence

`repository(query, changed)` uses TypeScript ASTs for this checkout's three root entry points and direct JS/TS-family files under `scripts/`. It hashes checked regular files, indexes identifier fingerprints and locations, resolves local imports/re-exports, literal dynamic imports and require calls, and walks reverse edges transitively. A repeated call in one process reuses unchanged analyses; inventory changes invalidate resolutions. The cache is deliberately not a source archive. Context ranks declarations, filename terms and affected files; no literal bodies or repository code is executed. Limit: 256 files, 64 KiB each, eight context hits. Unknown paths fail closed. Computed imports, package side effects and external dependencies are not inferred; suggested tests never replace required verification.

### M8 — Memory and recall

`remember` explicitly projects one terminal mission into the SQLite knowledge table. Upserts are keyed by mission. No raw conversations, credentials or free-form model output. Failure evidence remains distinct from reviewed knowledge. Recall checks digests and recomputes projections from the ledger, excluding stale entries. Approved knowledge requires an exact rechecked live proof and a valid Ed25519 approval at recording time against the trusted public pin. No pin means no such promotion. Decisions are historical evidence, not authorization to act now. A workspace-scoped Omega index ranks the latest 256 stored observations using the spec's top-K and bounded context. Byte ceilings are conservative selection budgets, not measured provider tokens. Patterns count the inspected window, not all historical missions. Explicitly refresh changed episodes with `remember`.

### M9 — Repair analysis

`compare` accepts one or two distinct terminal missions sharing the same checked base. It generates declarative regression cases from manifest findings, independently reproduces the defect, checks the candidate field and unchanged surrounding data, and ranks eligible attempts. A reviewed historical version may compete as a restoration hypothesis; a different hash requires a fresh independent proof. Syntax damage has no safe single-field patch. Diagnosis is limited to observed manifest predicates, not speculation about who caused them. A passing local assertion is not Proof of Repair. The existing Tirion broker, Docker regression pair, exact Cloud task/revision/analysis gate and signed review remain mandatory. No retry of ambiguous work.

### M10 — Intelligent execution

`brief` joins dependency impact and memory recall in a scheduled plan and classifies affected tests against the npm suites. The scheduler validates DAGs and caps concurrency, aggregate concurrent risk, reserved units and wall time. Low-risk ready tasks start first. Verified lower cost releases reservations. Each trusted callback gets disposable scratch and a cooperative abort signal, not a security sandbox. Never run untrusted code there. The SQLite scheduler ledger and writer lock are separate from mission recovery. Reuse the same run ID and fingerprint only for the identical plan and inputs; a completed schedule returns status, not recomputed transient results. Interrupted running work requires review. Quarantine leftover directories; don't replay external operations. Failure drains callbacks and removes only identity-checked owned scratch, never checkout files. External side effects cannot be rolled back by this library.

### M11 — Gateway

Trusted host code registers ordered role-authorized adapters with their own availability checks and credential callbacks. A definite local unavailable result before dispatch can advance to the next authorized route. Malformed, refused, timed-out or ambiguous responses cannot. One gateway instance consumes one intent. Adapter code must enforce supplied limits and disable internal retries; token/cost ceilings require capable routes. The genuine repair path has **only** the pinned Tirion OpenAI route, no implicit alternative. Its text protocol provides no token or price counters, so usage remains null. Receipts contain measured adapter latency and byte sizes. Offline test usage is not production telemetry.

### M12 — Flight Recorder

New mission events and SHA-256 seals append atomically under the existing writer lock. Each link covers mission, sequence, UTC, kind, details and previous seal. `flight` emits bounded JSONL pages plus head and cursor; the read API exposes `GET /v1/missions/{uuid}/flight?after=SEQ`. Preserve the head outside the ledger for independent comparison. A local hash chain detects inconsistent edits, not an attacker able to rewrite all records and heads. Legacy events are not retroactively attested. `legacy`, `partial` and `chained` describe event coverage, never repair success. The recorder projects trace/run correlation, roles and attempts without raw details. Morning reports add ranked findings, blocked missions, pending decisions, verified counts and measured model receipts. The 100-mission UTC report remains a current-state projection, not a historical reconstruction.
