# M3 — durable local missions

For the later `contract`, `proof` and `tirion` targets see [M4/M5 boundaries](DELEGATION_AND_PROOF.md). The results below describe M3 only.

## Scope and operation

Use `npm.cmd run mission -- start repository` from this checkout to inspect its approved package.json. No directory arguments, external providers or repository writes. The policy flags invalid JSON, missing names and versions outside the simple three-number project convention; it is not a complete semver validator. `clean` means only that these rules passed. The controlled fixture repository is `fixtures/maintenance/`; its deliberately malformed candidate is negative test data. `start fixture` prepares a task without a candidate. `start candidate`, `start malformed` and `start rejected` select fixed operator-supplied examples, not generated repairs.

The command prints the mission UUID to stderr, then a JSON report to stdout. Use `node --import tsx scripts/mission-cli.ts report UUID` for machine-readable output without npm headers. `resume UUID` continues an interrupted mission, not a request for a fresh attempt. A final or waiting mission returns its stored report. Rejected, failed, review-required or blocked executions return nonzero. `pending_approval` is **not** approval. No CLI operation accepts a decision or merges anything.

## Runtime contract

The implementation uses Core 1.4.2 `AgentWorkflowRunner`, `OmegaRuntime`, `ProviderRegistry`, `AgentSpec` and `ModelProvider.generate` per the installed `dist/workflow.d.ts`, `types.d.ts` and `workflow.js` (`runOutputToJson`). The provider implementations are deterministic local policy functions, not language models or Echo. The three agents have no general-purpose tool access. The SDK graph, not a shell script, dispatches them and selects branches using `output.content`. The typed payloads are persisted by mission and role rather than passed as raw model prompts.

| State | Work and next outcome |
|---|---|
| ready → investigating | Rank manifest findings; stop clean or route an issue to Repair. |
| preparing | Bind one repair task to the base hash and allowed path. Dispatch disabled. Without a supplied artifact, stop awaiting_artifact. |
| checking | Guardian validates the candidate hash, runs the fixed M2 JSON verifier in Docker, checks the selected version defect and prohibits unrelated semantic changes. Failure rejects; success routes to the Omega approval node. |
| pending_approval | A persisted human-review wait. Local manifest evidence only. No SonarQube gate, test-suite verdict or release authorization. |
| review_required / failed / rejected | No automatic redispatch. Investigate uncertain effects before authorizing a separate mission. |

`.nightguard/worker.sqlite` holds a local exclusive writer transaction for the life of one invocation. A second worker cannot take ownership; OS process death releases the lock. `.nightguard/missions.sqlite` contains mission snapshots, unique role operations and ordered UTC events. Both are Git-ignored. Use a trusted local filesystem, not a shared drive. Treat the ledger as private; hashes detect accidental corruption, not malicious host edits. Reports read the ledger without executing the graph. No retention automation yet.

Each intent is committed before work; result and completion event commit together. `onCheckpoint` persists the full Omega snapshot synchronously. Resume checks identity, graph/policy/input fingerprint and original 30-minute budget, then uses the originating Omega run ID and checkpoint. A prior receipt is reused even when the callback had not yet persisted that superstep. A started task without a receipt requires review. Safe investigation rereads retry EBUSY/EAGAIN twice; no retries for ambiguous operations, Docker denial or failed checks. No user work is reverted: all submissions are read-only fixtures and the Docker mount is disposable.

## Recorded local evidence

M2 before M3: 11 baseline/tool and six Docker tests passed. Final `npm.cmd test` passed 19/19 in 47.0 s; `npm.cmd run test:docker` passed 11/11 in 39.5 s. No skips. Test files run serially. Typecheck, original scaffold check, Echo, agent and workflow validation exited 0. The standalone CLI still reports four SDK-only tool names unresolved; its JSON workflow validation is not evidence of M3 execution. Actual SDK tests assert the three agent step events and approval wait.

| Local mission | Observed result |
|---|---|
| `e154d174-1a09-4bc6-912e-41a126b8acd4` | Valid candidate, pending approval; trace `trace_bcb40fa8-fad5-4779-a71c-cec1b52d1c52` |
| `0f9299b6-4d05-4e66-8940-1fc382cff470` | Malformed candidate rejected by Docker check |
| `8e4037a1-e2ad-4763-b13c-b68922f4ef85` | Parseable candidate rejected by scope/defect checks |
| `4f65c542-8657-4df1-b78b-a608238d7ada` | Child exited 73 after Guardian receipt. A separate invocation recovered to pending approval. |

Recovery report: first Omega run `workflow_run_2fc2f8c7-af36-4943-8eda-25c93f3b34d9` completed Investigator, Repair and Guardian at ledger sequences 634, 643 and 652. Run `workflow_run_799e9576-908d-4418-be96-c1a572368444` started at 653, reused Guardian at 656 and waited for review at 664. Three unique tasks, three intents, no second Guardian dispatch. The tests also interrupt before dispatch, after an intent, after an effect, at a checkpoint, after Repair's receipt and at the approval checkpoint. Storage failure was injected inside a transaction; no physical disk-full or power-loss test. This demonstrates recovery for the local adapter, not exactly-once execution of future remote operations.

The test host used Node 26.15.0 with built-in SQLite; container Node 22.24.0 UID 1000. Performance on other runtimes and overnight memory use remain unmeasured. No M4 integration, live credentials, SonarQube, dashboard, release or remote writes.
