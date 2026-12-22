# NightGuard AI — V1–V3 architecture

[Day 3 implementation and limitations](V3_PROGRESS.md) supersede historical status notes below. The schedule controller owns time, policy versions and step intents; the Omega mission ledger remains the sole authority for agent operations and repair receipts. Only an operator-launched worker acts on an armed schedule. No browser or API action can manufacture a live provider receipt, weaken the event gate or authorize merge.

**Acceptance boundary.** Repository inspection and model input have different scope. The live path reads the private `nightguard-ai` root manifest. After a failing offline baseline, the isolated Tirion worker receives only the private flag and a missing/invalid version marker, not repository text. The trusted adapter adds or replaces `/version` and the Guardian independently verifies the reconstructed bytes. Contract missions remain fixture-only. The scanner reconstructs only the candidate `package.json`; a passing analysis of that file cannot establish the application’s `main` gate. Link each proof to its own revision and analysis. A schedule UUID links missions but does not itself certify six hours of work. See [evidence requirements](FINAL_ACCEPTANCE.md).

**Decision for review:** one local TypeScript worker, one Omega workflow per maintenance mission, one isolated candidate at a time. A successful night produces a reviewable patch and evidence, never a merge. No application changes or execution results are implied by this design.

## Review the execution path

These diagrams describe implemented boundaries, not claims of live acceptance. [System context and three roles](../README.md#architecture) · [current evidence](FINAL_ACCEPTANCE.md). The portable Echo workflow is distinct from the three-role SDK graph.

### Handoffs and proof

```mermaid
sequenceDiagram
    participant I as Investigator
    participant R as Repair Agent
    participant V as Offline verifier
    participant T as Tirion CLI
    participant G as Guardian
    participant O as Operator
    I->>R: Finding and root manifest digest
    R->>V: Reproduce specific version failure
    V-->>R: Baseline receipt
    R->>T: Fixed private/version diagnosis
    T-->>R: Version proposal only
    R->>G: Sealed patch and execution receipt
    G->>V: Reconstruct, check scope and rerun
    G-->>O: Stop for exact Cloud evidence
    O->>O: Separate upload grant and analysis readback
    O->>V: Independent before and after checks
    O->>O: Verify proof and external review signature
```

Any failed prerequisite stops progression. Live submission and review use the operator entrypoint, not a browser-controlled model. The Guardian’s initial rejection remains recorded alongside the subsequent verdict. A signed decision does not grant merge permission.

### Checkpoint and recovery

```mermaid
flowchart TD
  A[Persist role intent] --> B[Perform bounded operation]
  B --> C[Commit receipt and handoff]
  C --> D[Omega checkpoint and next role]
  E[Restart same UUID] --> F{Current SHA, chain, trace, budget and checkpoint?}
  F -->|No| M[Manual reconciliation]
  F -->|Yes| H{Unconfirmed effect or missing handoff?}
  H -->|Yes| M
  H -->|No| J[Reuse completed receipts]
  J --> D
```

A live repair must already have a completed repair operation to resume. A crash before sealing does not justify a second request. The flight chain detects changes relative to a trusted head; preserve that head independently.

### Isolation and reporting

```mermaid
flowchart LR
  subgraph Trusted_host
    C[Coordinator] --> L[(SQLite missions and flight seals)]
    S[Schedule controller] --> C
    S --> D[(Shift history)]
  end
  C -->|Fixed verifier and data| V[Offline Docker]
  C -->|One controlled request| W[Ephemeral Tirion home]
  W -->|Authorized egress only| P[Provider]
  L -->|Approved manifest only| A[Scanner]
  A --> Q[Cloud]
  Q --> R[Separate reader]
  R --> L
  L --> B[Read-only bridge]
  D --> B
  B --> U[Morning Briefing]
  U --> X[Same-edition JSON, Markdown and print]
```

Logical boundaries need deployment enforcement. `spawnSync` inherits the caller's Windows identity; the isolated environment is not an OS account switch. Neither a separate account nor a successful Docker probe verifies provider egress or denial of verifier access to the child. A host unable to enforce these boundaries is not eligible for live use.

## Mandatory V2/V3 backend acceptance

The [four intelligence engines](INTELLIGENCE_ENGINES.md) are required in both versions. Neither a shorter prompt nor a lower price can override delegation scope, provider authorization, security policy, independent evidence or quality gates. The premium Intelligence Analytics frontend consumes the authenticated typed projection, never secrets or raw prompts.

## V2 intelligence implementation

The [Day 2 runbook](DAY2.md) documents the scope of repository indexing, Omega memory, repair analysis, scheduling, gateway routing and Flight Recorder. Local engineering briefs are advisory. Only reviewed adapters may perform external work, and the existing approval and proof boundaries still apply. The original architecture below remains the target, including future authenticated reviewer actions and premium Mission Control.

## V1 integration update

The [progress record](V1_PROGRESS.md) supersedes older status notes. Tool-denied Tirion is a separate data-only broker, not a host command executor. Cloud reads, isolated scanner submission and signed review are operator-only. [Worker boundaries](WORKERS.md) describe the dedicated provider profile, separate credentials, pinned launchers and disposable staging. The ledger binds each mission to one submitted task and preserves the original Guardian rejection beside any later verified verdict. Stored decisions never change `mergeAllowed`. A local UTC projection renders morning reports without resuming workflows. These paths have not passed live acceptance.

## Implemented through M3

The original baseline and V1 target below are historical/design context. [M0/M1](BASELINE.md) aligned Core, SDK and Memory to 1.4.2 and disabled Docker networking; [M2](TOOLS.md) replaced the stubs. [M3](MISSIONS.md) implements the manifest-only slice with real Omega agent nodes and deterministic local providers. Typed artifacts pass through SQLite and the graph branches on bounded outcome strings. A separate SQLite write lock serializes workers instead of expiring leases. The role ledger journals these provider operations; there are no Omega tool nodes requiring a separate tool journal. The Guardian uses the same fixed Docker verifier as M2. A successful local check is not proof of repair. Approval is a durable stop, not a merge action. Tirion, SonarQube and dashboard integration remain future work.

## M4/M5 offline boundary

[Delegation and proof](DELEGATION_AND_PROOF.md) supersedes the M3 status for the new mission targets. The Repair provider seals an allowlisted JSON Patch; the Guardian reconstructs bytes from the immutable base. No direct child edits are accepted. The `proof` target runs trusted regressions in fresh containers and exercises the Sonar polling policy with synthetic responses. The live scanner transport is not configured. The `tirion` target fails closed rather than falling back to a synthetic child, host command or fixture gate.

## Baseline and contracts

- `quickstart.ts` registers Echo, tools and skills with `OmegaRuntime.run`. `omega.workflow.json` embeds one agent between input and output. Neither demonstrates a durable three-role run. Keep `omega.agent.json` as portable policy authority; derive role specs by narrowing it, regenerate embedded configuration and reject drift during validation.
- [Official Omega overview](https://docs.futureagi.com/docs/omega/) describes the multi-agent lifecycle. Version-specific contracts below come from installed `@future-agi/omega-core` 1.4.0 `dist/{workflow,sqlite,types,index}.d.ts`, not assumptions about the latest docs.
- Root Core uses nested Memory 1.4.0; root Memory and SDK are 1.4.2 and SDK resolves nested Core 1.4.2. Use only root Core for runtime objects. Avoid crossing class identities or mixing persisted formats. Pin and test a unified set separately before upgrading. All three require Node >=22.18.0; verify host and image, not just the Node major.
- `tools.ts` accepts arbitrary keys and returns placeholder evidence; `omega.capabilities.json` marks four stubs. The two `defineSkill` manifests are guidance, not enforcement. Only the secrets guard has a builtin; add executable preservation and verification checks. Keep learning supervised; disable raw message retention for operational runs. Memory is never a checkpoint or approval source.

## Execution and ownership

```text
Local scheduler / CLI -> lock, preflight, freeze base and policy
  -> Omega: Investigator -> reproduce -> eligible? -> Repair Agent -> Tirion
  -> freeze candidate -> Quality Guardian -> test -> Sonar -> verify proof
  -> pending human approval -> record decision -> review bundle (manual merge only)
  -> report projection at cutoff and on every terminal or waiting state
```

Use `AgentWorkflowRunner` with `runtime`, `agents`, `journal`, `onEvent` and `onCheckpoint`; register three `AgentSpec` values referenced via `config.agentId`. Call `run(workflow, input)` with validated input. Omega owns scheduling, conditional paths, tool steps and approval waits. Typed TypeScript tools enforce all state transitions with effects; agent prose cannot authorize a tool or decide a gate. Echo is a wiring fixture only. Deterministic checks must run independently of model cooperation.

| Role | Inputs and authority | Output and routing |
|---|---|---|
| Investigator | Read sanitized tracked snapshot and available local diagnostics; request allowlisted baseline checks. Treat source and issue text as data. | Deduplicate by rule, location and reproduction fingerprint. Rank by severity, reproducibility, smaller scope, then stable ID. Select one reproducible issue; report deferred issues. No eligible issue means no repair. |
| Repair Agent | Accept frozen issue, failing assertion, path budget and base digest. Invoke only the Tirion adapter. | Return independently computed diff and candidate manifest. Reject empty, oversized or out-of-scope changes, including policy, CI, test harness, dependency and scanner settings. |
| Quality Guardian | Read sealed candidate and trusted verification plan. No source writes or approval rights. | Compare baseline and candidate checks, require exact-analysis gate, seal proof or block with reason. Only verified proof enters approval. |

### Proposed NightGuard interfaces (not Omega APIs)

| Boundary | Required fields |
|---|---|
| `Mission` | schemaVersion, missionId, repositoryId, baseRevision, treeHash, policyHash, workflowHash, deadlineUtc |
| `Finding` | id, severity, rule, relativePaths, reproductionCheckId, baselineReceipt, rationale |
| `RepairRequest -> Candidate` | missionId, findingId, baseHash, allowedPaths, attempt, deadline -> patchHash, treeHash, changedPaths, delegationReceipt |
| `CheckReceipt` | operationId, treeHash, checkId, toolVersion, imageDigest, startedUtc, finishedUtc, exitCode or termination, counts, redactedOutputHash |
| `Proof` | missionId, baseHash, candidateHash, patchHash, policyHash, receiptRefs, sonarTaskId, analysisId, gate, verdict, reasons |
| `Decision` | authenticated reviewer, proofHash, baseRevision, candidateHash, decision, reason, timestampUtc, expiry, requestId |

Validate versioned records at ingress; reject unknown fields, missing evidence and conflicting IDs. Store only opaque references in model context. Hash canonical manifests and actual file bytes with SHA-256, including relative names and modes; materialize the same normalized snapshot on Windows and Linux. Never include Git metadata or credentials in the snapshot.

## Durability and recovery

Use a single-writer local SQLite ledger under ignored `.nightguard/`, with durable commits, unique operation keys, append-only events and content-addressed artifacts. Separate `missions`, `snapshots`, `operations`, `events`, `decisions` and `artifacts`. Keep private files ACL-restricted and outside worker mounts. Omega also exposes `SqliteWorkflowRunStore.open(path)` for run records; that is not automatic per-step persistence. V1 uses the runner's synchronous checkpoint callback and a NightGuard ledger, not two competing recovery authorities.

1. Acquire an exclusive per-repository lease with fencing generation. Persist original sanitized input, workflow version, deadline and base before dispatch. Reject stale writers. Persist full `AgentWorkflowCheckpoint` with workflowRunId and traceId at each superstep, awaiting commit before continuing. Fail closed on write failure. Keep snapshots private, not in logs.
2. Before each effect, claim a unique key derived from mission, logical step, input hashes, policy and authorized attempt. Persist intent before launching. Write bounded sanitized artifacts to temporary files, flush and rename, then commit receipt, hashes and completion event together. Reuse a completed matching receipt even if the checkpoint lagged. Enable durable Omega tool journaling as well; never mark mutations idempotent to force replay.
3. After restart validate lease, schema, graph, base, policy and artifact hashes. Call `resume(workflow, input, { checkpoint, runId })` using the saved originating run ID. Link the fresh Omega run ID to the stable mission. Resume only unfinished work. If interrupted before the first checkpoint, re-enter through the same operation ledger. No automatic migration of incompatible snapshots.
4. A started operation without a receipt is **unknown**, not failed. Reconcile worker status, sealed files or recorded Sonar task before proceeding; if ambiguous, require operator review. Never blindly repeat generation, submission or approval. This is not a claim of exactly-once external execution.
5. Proposed bounds: 30 minutes per mission, 120 seconds per local check, five minutes each for delegation and analysis polling. Retry transient safe reads twice after 2 and 8 seconds with jitter, within the original deadline. At most two distinct repair candidates, second only after actionable test failure on the first. Persist counters across restarts; one retry owner, no nested retry multiplication. Policy, permission, isolation or gate failure stops the mission. Approval waits do not hold a worker.
6. Rollback means quarantine the failed attempt, terminate its process tree, and construct any next attempt from the immutable base. Clean only proven run-owned scratch after retention checks. Never reset, stash or clean the user's checkout. Block on base drift; regenerate proof for any changed candidate.

## Trust boundaries

**Offline worker.** Both hardened JSON specs say Docker with `network: none`, `inheritEnv: false`, `.omega/workspace` and a 120-second timeout. The non-root `node:22-bookworm-slim` Dockerfile does not enforce isolation. Require `network: none` in both effective specs, verify the launched container's network mode and negative connectivity tests, and refuse Windows host fallback. Pin image digest, drop capabilities, deny privilege escalation, use read-only root and bounded scratch, no daemon socket, home, host Git config or unrestricted bind mount. Stage dependencies offline from a reviewed lockfile; production image defaults may omit dev tools. Do not assume `pnpm` or `rg` exists because allowed.

**Tirion boundary.** Bundled Tirion external docs `automate/headless.md` (chunk `5857ba25fd15c7f9`), `headless-details.md` (`3b935b74d5ee538b`) and `headless-internals.md` (`bea9e3b32f0688e1`) document headless prompts. Spawn the approved executable without a shell in a disposable candidate workspace, piping a bounded, trusted instruction envelope on stdin and closing stdin. Never interpolate issue text as CLI flags or commands. Require independently enforced write scope and restricted tool access; deny repository-supplied configuration, hooks and arbitrary host execution. Validate installed CLI behavior in fixtures before enabling. If provider access is necessary, require separate authorization and a restricted broker; never give offline tests model credentials or relax their network. If isolation cannot be enforced, block delegation. Timeout, permission prompts, nonzero exit or uncertain completion are not success. Inspect the actual resulting tree, not the assistant's answer.

**Sonar boundary.** Only a separately authorized scanner service may contact the configured SonarQube origin over verified TLS. No repository scripts there; use trusted scanner configuration, pinned tooling and the sealed source plus validated coverage input. Inject least-privilege credentials only into this boundary, never argv, traces, artifacts or model input. Before activation confirm the deployed edition's analysis targeting and Web API contracts. Capture submission task identity immediately, poll that task to successful processing, resolve its analysis ID and query that analysis's quality gate. Bind to the expected project, candidate and submission receipt; never use latest project status. Accept only explicit `OK`. Missing gate, unsupported candidate isolation, stale result, timeout, auth error or unavailable service blocks verification. No skipped conditions, altered thresholds or fallback pass.

## Proof, reporting and Mission Control

Run the same trusted regression test against base and candidate in fresh containers. Require the expected base assertion failure (not setup failure), candidate pass, nonzero executed test count, no newly skipped required tests, full required suite, typecheck and all configured checks green. Compare candidate hashes before and after checks. A trusted verifier rehashes artifacts and checks all bindings before emitting `verified`; missing or contradictory records yield `incomplete` or `failed`. Store a detached digest with the reviewer; local hashes alone cannot prove authenticity against a compromised host.

`onEvent` feeds a sanitized UTC ISO-8601 event stream with monotonic sequence, mission/run/trace IDs, node, attempt, duration, outcome, reason code and evidence refs. Export bounded JSONL; never persist raw prompts, environment dumps or unfiltered stdout. Produce morning JSON and Markdown from one consistent ledger snapshot even on a quiet, blocked or interrupted night. Include cutoff/time zone, totals by state, ranked findings, deferred work, base/candidate and patch digests, before/after checks, analysis ID and gate, proof verification status, retry/rollback history, pending decisions and next actions. Recheck evidence on report generation. A missing run is not a clean bill of health.

V1 CLI and future Mission Control share a query service. Proposed loopback-only authenticated `/v1` API: `GET /missions?cursor=…`, `GET /missions/{id}`, `/missions/{id}/events?after=…`, `/missions/{id}/proof` and `/reports/{date}`. Return bounded redacted projections, never filesystem paths. Later `POST /missions/{id}/decisions` requires reviewer role, repository scope, anti-CSRF protection, idempotency key and matching proof version. Reject stale, duplicate-conflicting or expired decisions. Revalidate evidence and base at handoff. Human approval permits manual review/merge only; no merge endpoint or remote write credential. Premium UI cannot change safety policy.

**8 GB target:** no resident dashboard, local model, queue server or local SonarQube server. One heavy child at a time; start with 1 CPU, 1.5 GiB and 128 processes per test container, 384 MiB Node heap for the coordinator. Stream output, cap previews, paginate history and pause under memory pressure. Measure Docker VM plus host usage before raising limits. Retain proofs for pending reviews; prune only expired unreferenced artifacts.
