# NightGuard AI — implementation plan for approval

This is a proposed sequence, not an execution record. Start only after architecture approval. Keep Apache 2.0 and the existing safety checks. Each milestone must produce inspectable evidence before the next depends on it. Live provider use, scanner submissions, additional privileges and remote changes need separate authorization.

## Proposed layout

```text
omega.agent.json                 portable policy and capability ceiling
omega.workflow.json              Omega graph and role bindings
omega.capabilities.json          reviewed capability contracts
omega.eval.json / omega.simulation.json   behavioral and failure scenarios
tools.ts / skills.ts             existing registry entry points
src/
  cli.ts                         preflight, run, resume, report, review
  domain/{contracts,policy}.ts   versioned schemas and gate predicates
  omega/{roles,graph,runner}.ts   derived specs, runner and callback wiring
  agents/{investigator,repair,guardian}.ts
  tools/{paths,list,read,write,exec}.ts
  adapters/{docker,tirion,sonar}.ts
  state/{ledger,lease,recovery,artifacts}.ts
  evidence/{events,proof,report}.ts
  api/{queries,decisions}.ts     transport-independent services
  api/http.ts                    future dashboard transport, not required for V1
tests/{unit,contract,recovery,integration,fixtures}/
sandbox/Dockerfile               pinned verification environment
.nightguard/                     ignored ledger, private receipts and reports
```

Keep strict NodeNext ESM. Extend `tsconfig.json` to cover `src` and tests; current includes focus on scaffold files. Prefer Node's test runner with the existing TypeScript tooling. There is no `test` script today. Define a real test command before counting any suite result. Use in-repository synthetic fixtures only, with no credentials or unrelated checkouts.

## M0 — freeze the baseline

- Read `.omega/first-run.json` and review `.omega/first-run-evidence.json` for reference-only storage. Inventory local CLI resolution, lockfile, Node versions, installed Core/Memory duplication and Docker image digest. Verify root Core exports and round-trip a minimal checkpoint against that exact version before adopting any SDK integration.
- Compare agent, workflow, blueprint and framework gate commands with actual paths. Embedded agent metadata references `examples/omega.eval.json`; the project suite is at root. Resolve drift through the source spec and derived artifacts, not by weakening a gate.
- Review tracked files and package contents before publication. `.gitignore` already excludes `.env` variants except `.env.example`, key formats, `.npmrc`, coverage, `.scannerwork/`, `.nightguard/` and most `.omega/`. First-run files and framework are exceptions. Check for tracked secrets, logs, dumps, SQLite sidecars, scanner caches, patch files and real evidence in exceptions. Ignore rules do not untrack files. Keep examples synthetic and npm private.

**Accept:** clean lockfile install in an approved environment, Node >=22.18.0 on host and image, documented dependency tree, successful typecheck and spec validation, reproducible Echo smoke test. Record the expected scaffold blocker as a blocker, never a pass. No dependency upgrade bundled into this step.

## M1 — isolation before execution

- Derive offline Docker policy in both specs. Validate actual container settings for the same launch path Omega uses. Check non-root identity, mount scope, network mode, resource ceilings, timeout cleanup and absence of inherited environment with synthetic sentinels.
- Use controlled local fixtures for negative DNS, direct IP and host gateway tests; verify the target is reachable from a permitted control first. Confirm ordinary local operations still work. Test Docker unavailable, wrong image, full networking and forbidden mounts. Block rather than fall back to Windows execution.

**Accept:** retain sanitized inspection and probe receipts bound to policy and image digest. Every unsafe configuration stops before untrusted code runs. A successful image build or standalone smoke test alone is insufficient.

## M2 — replace all four stubs and review skills

Keep Core `tool` registrations and use per-tool closed input schemas. Enforce policy inside handlers, independently of annotations. Make approvals, risk, read-only and replay metadata reflect real effects.

| Tool | Implementation contract | Required tests |
|---|---|---|
| `terminal_list` | bounded relative directory listing with cursor and stable ordering | pagination, hidden exclusions, traversal, junctions |
| `terminal_read` | limited text range from approved regular files, redacted excerpts and digest | oversized/binary input, secrets, links, case aliases |
| `terminal_write` | approved run-owned scratch artifacts only, expected prior hash and atomic replacement; never a second source editor | stale hash, interrupted write, path swap, denied approval, protected target |
| `terminal_exec` | map check IDs to fixed executable and argv inside verified Docker; no shell or arbitrary interpreter input | injection, unapproved ID, exit failure, timeout, output limits, process cleanup |

Reject absolute, UNC, drive-relative and alternate-stream paths; enforce canonical containment at open time and deny reparse points. Test on Windows and inside Linux containers. Return structured failure receipts; never learn success on failure. Review `repo-inspection` and `test-driven-debugging` instructions and replace preview metadata. Update capability declarations only alongside working handlers.

**Accept:** exercise each real registered handler through Omega including denied requests. `npm run check:scaffold` passes unmodified without overrides; retain `prepack`. Add behavioral tests because the current check scans markers, not actual execution. Attach and test preservation and test-before-finish enforcement.

## M3 — durable Omega orchestration

- Register narrow role specs, explicit graph branches and approval wait. Wire synchronous checkpoint persistence, event redaction, durable tool journal, lease fencing and operation ledger as described in [the architecture](ARCHITECTURE.md). Start with controlled adapter fixtures and a deterministic failing regression.
- Inject termination before dispatch, after intent, after effect, after receipt but before checkpoint, during approval and during report rendering. Restart in a new process. Test a competing worker, corrupted artifact, disk-full failure, graph/base drift and exhausted budget.

**Accept:** Omega trace demonstrates the three roles in order on the eligible path. No finding means no Tirion call. Completed operation counts remain one after resume, ambiguous effects wait for review, stale writers fail, counters never reset, and report regeneration does not execute the graph.

**Implementation result:** [M3 evidence](MISSIONS.md) covers the manifest-only SDK workflow, interrupted processes and real Docker rejection paths. A single SQLite writer lock replaces lease renewal; operations are journaled at the role boundary. Storage failure testing uses an injected transaction failure, not physical disk exhaustion. A report is a read-only projection; a full morning-report renderer is not implemented. See the offline M4/M5 implementation notes below.

## M4 — bounded Tirion delegation

Confirm the installed headless stdin contract against the bundled documentation, executable version, noninteractive permission handling and exit semantics. First test with a fake child process; use real Tirion only with approved isolation and provider access. Compare clean snapshot to final files independently, including added/deleted paths and file modes. Exercise refusal, hang, malformed output, empty patch, unauthorized changes, oversized edits and interrupted completion.

**Accept:** one scoped synthetic repair yields a sealed patch and traceable receipt; no direct edits by Repair Agent. Denied edits cannot escape the disposable workspace. Failed attempts preserve the original checkout byte-for-byte. A second candidate requires a recorded test failure and fresh base; no third attempt.

## M5 — independent verification and Proof of Repair

Implement trusted base/candidate checks and a Sonar adapter against fixture responses. Confirm server edition, version, API fields, project isolation, scanner compatibility and approved data exposure before a live contract test. Persist submission identity before polling. Test delayed processing, failed task, wrong analysis, another run finishing first, authentication failure, missing gate, timeout and non-OK verdicts.

**Accept:** only a matching successful analysis and green required checks produce a verified manifest. Tampering with one artifact, replacing the candidate, skipping a required test or returning zero tests invalidates proof. A scanner process exiting successfully is insufficient. Fixture results remain clearly labeled; no live verification claim without authorized real evidence.

**M4/M5 implementation result:** [Offline integration evidence](DELEGATION_AND_PROOF.md). A fixed, tool-denied child proposes a version change; the adapter rejects direct filesystem edits and seals a version-only patch. One attempt per mission, no automatic second attempt. Contract tests and the Docker regression pair passed. No live provider, scanner submission, authenticated API transport or release-quality gate has been exercised. Live acceptance remains open.

## M6 — human review, reporting and release readiness

Implementation update: see [V1_PROGRESS.md](V1_PROGRESS.md). SDK gates, read-only reports, signed local decision verification and an operator-only Cloud reader exist. M4 live execution, M5 live scan and M6 release acceptance are still blocked. Older milestone notes describe the original implementation passes.

- Build CLI review and shared query projections before HTTP. Test approval, denial, expiry, duplicate decisions, stale proofs, cross-repository access and unauthorized roles. No automatic merge. Generate JSON and Markdown for no run, clean scan, blocked, interrupted, failed and verified nights. Compare totals and proof links against the ledger.
- Profile a serial Windows run on 8 GB including Docker VM, scanner and Tirion. Record peak working set, available RAM, duration and disk usage. Target at least 1 GiB available host RAM during the representative run; pause admission on pressure rather than increasing concurrency. Test retention without deleting pending proof.
- Run `npm run typecheck`, the new test suite, `npm run validate`, `npm run check:scaffold`, `omega workflow validate omega.workflow.json --json` and `omega framework check .omega/framework/nightguard-ai/omega.framework.json --json`. Confirm installed CLI syntax for eval and simulation, execute both root suites and exercise the actual workflow with streaming. Require passing results, not merely valid JSON. Review guardrail enforcement and rollback evidence.

**Accept:** a reviewer can reconstruct the exact repair and decision from sanitized evidence after restart. Record actual trace, eval and simulation references in `.omega/first-run-evidence.json` through the first-run process; add a release reference only after separately authorized release creation. No credentials, raw logs or invented IDs. Missing evidence blocks promotion. Dashboard hosting, multi-repository scheduling, publishing and automatic merging are outside V1.
