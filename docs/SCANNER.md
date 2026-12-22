# Scanner handoff and recovery

Day 4 is local only. This checklist records the scanner boundary, **not permission to upload**. See [worker provisioning](WORKERS.md) for the required service isolation, executable and runtime pins, credential scopes and operator commands. Do not run the live steps during frontend acceptance.

## Local checklist

- [x] `scripts/operator.ts scan` reconstructs a locally checked Tirion candidate and checks the upload authorization against `UUID:REGION:PROJECT:CANDIDATE_SHA256` before launch. The hash is over the exact file bytes, not a Git revision or a parsed JSON object.
- [x] `scripts/scanner.ts` stages only `package.json`, uses a disposable home, writes the intent before invoking the pinned launcher without a shell and suppresses scanner output. It checks the staged bytes again before accepting a unique task ID for the configured project. Artifact URLs are not used.
- [x] The mission ledger binds the task to the candidate, project, organization and region. `cloud` uses a separate read credential and checks that binding before accepting proof. Neither a scanner exit code nor a submission receipt is a passing gate.
- [x] Offline contracts exist in `scripts/scanner.test.mjs`. To rerun only when needed, stop other ledger workers and run `node --import tsx --test scripts/scanner.test.mjs` from the repository root. The tests use a fake launcher and write synthetic ledger records; no scanner, credentials or Cloud connection are required.

## Recovery by durable mission evidence

| Evidence | Operator action |
| --- | --- |
| No upload intent and no submission | Check authorization, exact candidate and worker prerequisites. Absence of a local record does not authorize an external scan. |
| `cloud.upload-intent` only | Treat the outcome as unknown, including on timeout or malformed receipt. Do not resubmit, substitute a task ID, clear the ledger or use the latest analysis. Escalate for manual reconciliation. |
| `cloud.submission` | Preserve the receipt. Only the matching task can proceed to authorized readback. Never rerun the scanner to recover a lost console message. |
| Verified proof | Submit for independent signed review. This is not authorization to merge. |

## Deferred external evidence

- [ ] Confirm the dedicated private CI project, region, exclusive branch use, immutable scanner installation and restricted service egress. The launcher digest alone does not authenticate its runtime or plugins.
- [ ] Obtain separate authorization for a new sealed repair and its upload. Confirm that the manifest receives meaningful analysis under the unchanged gate.
- [ ] Record the task, exact analysis revision and evaluated conditions, independent regression evidence and signed review. Stop on unsupported targeting, ignored conditions or any ambiguous outcome. Keep credentials out of all records.
