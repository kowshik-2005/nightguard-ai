# Acceptance matrix — local only

| Boundary | Evidence | Result |
|---|---|---|
| Backend | `npm.cmd run typecheck`, `npm.cmd run check:scaffold` | Pass |
| Serial backend regression | Initial `npm.cmd test`: 89/91 during shift edits; one pressure-dependent shift assertion and one hardlink EPERM. Shift fixture made deterministic, lifecycle corrected. Final command: use the 20 files in `package.json` test with `node --import tsx --test --test-concurrency=1` and `--test-skip-pattern="reject hardlinks, oversized replacements and junction swap during approval"` before file names. | 93 passed, 0 failed in 126.77 s; one host-blocked case outside count. Not an unfiltered pass. Includes API, authorization, recovery, simulated interruptions, accounting, offline scanner and engine tests. |
| SDK | `npm.cmd run gates` | Echo eval and simulation passed, score 1 each, not hosted execution. |
| Omega | `npm.cmd run validate`, `omega.cmd workflow validate omega.workflow.json --json`, `omega.cmd framework check .omega/framework/nightguard-ai/omega.framework.json --json` | Valid spec with four unresolved CLI tools; workflow valid; framework passed six files, zero warnings/errors. Standalone agent run not accepted. |
| UI | [Testing evidence](FRONTEND_TESTING.md) | Typecheck, production build, 38 unit/contract checks, 8 browser cases passed. Automated accessibility sampled; no Lighthouse or field certification. |
| Dependencies | [Security review](SECURITY_AUDIT.md) | Both npm advisory scans 0 after mitigation. |
| Git | `git diff --check` | Tracked changes only; untracked paths separately inventoried. |

## Reachability

1. The public landing does not fetch privileged APIs. Mission Control pairs via the loopback bridge. `control.ts` exposes reads/flight and `control-actions.ts` gates versioned writes. The contract arms a shift; the operator must separately run `shift-cli.ts run UUID`. `night.ts` enforces `shift.ts` permissions and records intents. The independent `scheduler.ts` planning utility is not a browser-launched daemon.
2. `mission.ts` invokes Omega with Investigator, Repair and Guardian logic in `roles.ts`. Repository inspection is not a general repair service. Authorized controlled-manifest work can enter `tirion-host.ts` through routing and gateway checks. Fixture delegation is separate. A worker receipt alone is not a verdict.
3. Independent local checks and the operator scanner/readback path are separate. `operator.ts` → `scanner.ts` → `sonar-cloud.ts`/`proof.ts` → `review.ts` → `evidence.ts`. Match task, project, analysis, revision, test evidence and signed decision. [Scanner recovery](SCANNER.md) is not a launch authorization. Quality exports a passport; Recovery replays receipts without dispatch.
4. `loop.ts` and the mission loop endpoint bind Predict, Compete, Prove, Immunize and Evolve to recorded evidence. Discovery is bounded, candidate hypotheses are not competing hosted runs, proof is classified, explicit admin memory capture checks head and evidence, and recommendations do not execute. `knowledge.ts` and mission events feed `morning.ts` and `briefing.ts`; idle time is not work.
5. Four engines: `optimization.ts` budgets local tokens; `context-engine.ts`/`engineering.ts` combine ranked locations and recall; `routing.ts`/`gateway.ts` authorize model dispatch; `resources.ts` reserves and settles or retains uncertain charges. Planning and recorded benchmark comparisons are not production telemetry or proof the full context planner feeds the controlled worker. Unmetered transport cannot satisfy a mandatory cost ceiling.

## Day 5 gate: blocked

Require a clean authorized revision and dedicated host, current Docker and hardlink checks, genuine authenticated Tirion repair, live Omega interruption and recovery, meaningful candidate and main SonarQube analysis with unchanged event gate, signed live proof, six genuine unattended hours and independent evidence review. Resolve release-plan drift and unmet competition publication/submission requirements separately. No release, publication or eligibility claim.
