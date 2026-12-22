<p align="center"><img src="frontend/public/mark.svg" width="72" alt="NightGuard AI emblem"></p>

# NightGuard AI

**You sleep. We engineer.**<br>

NightGuard AI coordinates three agents to investigate a maintenance issue, propose a bounded repair and check it independently. A reviewer can trace the proposal back to the original failure, inspect what changed and see where execution stopped.

> **Local evaluation · RC1** — Hosted repair, restart recovery, independent SonarQube results, a signed decision and a continuous six-hour run remain unverified. [Validation record](docs/FINAL_ACCEPTANCE.md)

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-08745a)](LICENSE) [![V3: local evaluation](https://img.shields.io/badge/V3-local%20evaluation-28343d)](docs/FINAL_ACCEPTANCE.md)

[Quickstart](#quickstart) · [Dashboard tour](#product-gallery) · [Review workflow](#review-workflow) · [Architecture](#architecture) · [Evidence](#evidence) · [Demo script](docs/SUBMISSION.md) · [Security](SECURITY.md)

A maintenance patch arrives overnight. Did the original check actually fail? Did exactly one thing change? If the process stopped, did it pay for a second attempt? NightGuard records the answers with the proposed change, so a reviewer can reject it without trusting the model that wrote it.

The current target is deliberately small: **the `/version` field of this repository’s private root `package.json`**. NightGuard requires a stable version for release tracking. The missing field violates that policy; it is not an npm error for every private package. No general code editing, automatic merge or production-readiness claim.

![Illustrative NightGuard Repair Passport showing the evidence review interface](frontend/src/preview-1440-4.png)

*Illustrative product preview from the landing page, not a signed decision or a live mission.*

## Review workflow

```mermaid
sequenceDiagram
    participant I as Investigator
    participant R as Repair Agent
    participant L as Private ledger
    participant G as Quality Guardian
    I->>R: Finding and manifest hash
    R->>L: Record intent before dispatch
    alt Sealed receipt available
        L-->>G: Reuse candidate for verification
        G->>L: Record scope and before/after checks
    else Uncertain dispatch after interruption
        L-->>R: Stop for human review
    end
```

The ledger separates an intended action from its recorded result. A checkpoint alone does not prove a worker finished. The diagram shows the intended recovery contract; one restart case remains unresolved.

1. **Inspect the change.** Start in Repair Center. Compare the finding, proposed operation and candidate digest. In Quality Center check the Repair Passport’s source revision, before/after results, analysis and human decision. A fixture, stale revision or absent receipt cannot stand in for verification.
2. **Trace the handoff.** Agent Studio shows the roles. Live Execution shows the ordered flight record. In Recovery Center compare the checkpoint, intent and receipt. A resumed repair should reuse the original receipt, not dispatch twice. [Recovery demonstration and recording sequence](docs/SUBMISSION.md).
3. **Check independence.** A scan of reconstructed `package.json` is not an analysis of the application. Compare the event project’s `main` SHA separately. Both live results are outstanding.
4. **Check the night.** Compare the [run index](runs/README.md) with Morning Briefing. A schedule, heartbeat or six hours of idle time is insufficient. No qualifying log, signed live Passport or public video is available yet.

## Quickstart

Use a trusted, clean **evaluation checkout** separate from the live ledger. The documented host is Windows PowerShell 5.1, Node 26.15.0 and npm 11.21.3. The package requires Node ≥22.18.0. Other hosts are not certified for the Windows worker. Stop on any command failure. No API key, browser login or `.env` file is needed for this local inspection.

```powershell
git clone https://github.com/kowshik-2005/nightguard-ai.git
cd nightguard-ai
git status --porcelain
git rev-parse HEAD
npm.cmd ci --ignore-scripts
npm.cmd --prefix frontend ci --ignore-scripts
npm.cmd --prefix frontend run build
npm.cmd run mission -- start repository
npm.cmd --prefix frontend run local
```

The local `repository` command writes an inspection mission to a private SQLite ledger. It does not invoke Tirion or upload source. With the current finding and no candidate, expect `awaiting_artifact`, not a successful repair. If you already have a reviewed ledger, omit that command. Never seed a live ledger with demo work.

Open the printed loopback address, choose **Launch Mission Control**, pair privately using the terminal code and inspect the mission. The bridge defaults to read-only. Stop with Ctrl+C. If no data appears, check the checkout, ledger and UTC day; don’t expose the bridge or disable authentication.

**Optional offline proof.** Use only an approved Docker verifier with Linux containers, the [exact local image](docs/BASELINE.md) and sustained memory headroom. Run `npm.cmd run mission -- start proof` in a disposable evaluation checkout. The synthetic child and synthetic gate exercise real isolated before/after checks. Expect `fixture_only`, never live acceptance. Do not replace the image with a floating tag. See [worker provisioning](docs/WORKERS.md) before any hosted operation.

## Architecture

```mermaid
flowchart LR
  Repo[Root manifest] --> I[Investigator]
  subgraph Omega
    I -->|Finding and base hash| R[Repair Agent]
    R -->|Sealed proposal| G[Quality Guardian]
  end
  R -->|Fixed diagnosis only| T[Tirion broker]
  T -->|Version only| R
  G --> D[Offline Docker verifier]
  G --> L[(Private ledger)]
  L --> UI[Read-only Mission Control]
  L -->|Authorized candidate| S[Scanner service]
  S --> Q[SonarQube Cloud]
  Q -->|Exact analysis via reader| L
  L --> H[Human review]
```

- **Investigator** reads the permitted manifest and ranks findings. Context and impact briefs are separate local evidence, not extra source sent to a model.
- **Repair Agent** requires the baseline assertion to fail before a paid proposal. A tool-denied worker can return only a stable version. The adapter reconstructs the candidate and binds its hash. It never runs a generated shell command.
- **Quality Guardian** independently checks scope and regression. A local pass still stops for Cloud verification. The reader must match task, project, revision and analysis. A reviewer signs a specific decision externally. Nothing merges automatically.

[Detailed flows and trust boundaries](docs/ARCHITECTURE.md) · [Omega graph](scripts/mission.ts) · [Tirion adapter](scripts/tirion-host.ts) · [Proof validation](scripts/proof.ts) · [Cloud reader](scripts/sonar-cloud.ts)

## Predict. Compete. Prove. Immunize. Evolve.

These names describe the interface. The distinction between an observation and a verified outcome matters.

| Capability | What can be inspected locally | Boundary |
|---|---|---|
| NightGuard Intelligence Loop · Tomorrow Engine | Manifest findings, causes, priorities and current-base status | Recorded rules, not forecasts |
| Parallel Universe Engineering | Repair hypotheses and comparisons when evidence exists | Not proof that multiple agents generated competing patches |
| Proof of Repair · Repair Passport | Input, change, tests, gate and review bindings | Live signed chain pending |
| Engineering Immunity | Recurrence and reviewable knowledge | Observations do not become trusted repairs automatically |
| Engineering Contracts | Schedule, task, risk and approval limits | No live contract authorized |
| Immortal Mission · Engineering Black Box | Durable checkpoints, intent, handoff and chained events | Ambiguous effects stop for review; one contract restart remains unresolved |
| Morning Time Machine · Continuous Intelligence | Chronology, replay and telemetry from recorded work | Replay cannot rerun a task; unavailable costs remain unknown |
| Morning Intelligence Report | Shift and daily views, Markdown, JSON and print layout | Qualifying live edition pending |

### Four engines

Token Optimization budgets input and reserves output. Context Engineering ranks AST, graph and reviewed memory evidence. Model Routing filters by authorization, capability and limits. Resource and Cost Optimization reserves requests and defers work under pressure. A text-only response does not measure provider usage or spend.

The [local paired benchmark](docs/INTELLIGENCE_ENGINES.md) compared three repository queries over three rounds: 9/9 equivalent pairs, 1,467 vs 1,197 counted input tokens and 1,280.50 vs 349.97 ms aggregate processing. These are historical local indexing and prompt-preparation measurements, **not** hosted latency, savings or repair success. [Raw measurements](docs/engine-benchmark.json).

## Evidence

| Question | Inspect | Status |
|---|---|---|
| What passed locally? | [Release record](docs/FINAL_ACCEPTANCE.md) · [Website checks](docs/FRONTEND_TESTING.md) | Local only; overlapping runs are not additive |
| What happened after a crash? | [Recovery notes](docs/RELEASE_HANDOFF.md) · [Evidence rules](scripts/evidence.ts) | Local results mixed; hosted replay pending |
| Is the patch independently verified? | [Proof lifecycle](docs/DELEGATION_AND_PROOF.md) · [Passport API](docs/MISSION_CONTROL.md) | Live receipt, candidate gate and signature pending |
| Does the whole submission pass? | [Main gate requirements](docs/FINAL_ACCEPTANCE.md) | No verified public analysis yet |
| Where are the log, report and video? | [Run index](runs/README.md) · [Morning report](docs/MORNING_INTELLIGENCE.md) · [Demo plan](docs/SUBMISSION.md) | Not published |

### Product gallery

Eight 1440-pixel views from the [illustrative fixture workspace](frontend/tests/workspace.spec.ts), not a live run. Select a screenshot for full resolution. [Mobile views](docs/FINAL_ACCEPTANCE.md#evidence-reconciliation)

| Mission Control · inspect a mission | Agent Studio · follow the handoff |
|---|---|
| ![Mission Control](frontend/screenshots/fixture-1440-0.png) | ![Agent Studio](frontend/src/preview-1440-1.png) |
| **Live Execution · trace events** | **Repair Center · compare proposals** |
| ![Live Execution](frontend/screenshots/fixture-1440-2.png) | ![Repair Center](frontend/screenshots/fixture-1440-3.png) |
| **Quality Center · inspect the Passport** | **Recovery Center · review checkpoints** |
| ![Quality Center](frontend/src/preview-1440-4.png) | ![Recovery Center](frontend/src/preview-1440-5.png) |
| **Intelligence Analytics · compare measurements** | **Morning Briefing · read the shift report** |
| ![Intelligence Analytics](frontend/screenshots/fixture-1440-6.png) | ![Morning Briefing](frontend/screenshots/fixture-1440-7.png) |

### Verification and operations

Use `npm.cmd run typecheck`, `npm.cmd test` and `npm.cmd run test:docker` serially on a provisioned verifier. `npm.cmd run gates` and `npm.cmd run workflow` use registered SDK handlers with Echo. Standalone CLI validation does not bind the four TypeScript tools. Do not run generated promotion commands. [Operator checks and troubleshooting](docs/RELEASE_HANDOFF.md).

The verifier enforces a pinned non-root sandbox with no network, restricted mounts and resource limits. Keep 1,024 MiB free after overhead. Keep broker secrets, pairing codes and ledgers private. The current Windows launcher does not itself switch OS identity. Confirm isolation before dispatch. [Security policy](SECURITY.md) · [Defensive review](docs/SECURITY_AUDIT.md).

## Documentation and community

[Architecture](docs/ARCHITECTURE.md) · [Missions](docs/MISSIONS.md) · [Intelligence](docs/INTELLIGENCE_ENGINES.md) · [Workers](docs/WORKERS.md) · [UI and API](docs/FRONTEND_ARCHITECTURE.md) · [Acceptance matrix](docs/ACCEPTANCE_MATRIX.md) · [Release notes](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Apache-2.0](LICENSE)

Prepared for [Night Shift](https://www.wemakedevs.org/hackathons/nightshift) by WeMakeDevs, sponsored by Sonar and Future AGI. Development used Tirion with OpenAI and ChatGPT for architecture, engineering guidance, planning and review. Omega supplies the orchestration runtime; SonarQube Cloud is the required independent gate. No sponsor endorsement is implied.

NightGuard’s original work is licensed under Apache-2.0. Dependencies are installed separately and retain their own licenses. Before redistributing a build, preserve package notices, including the Geist and Geist Mono font licenses (OFL-1.1), DOMPurify (Apache-2.0 or MPL-2.0) and attribution for any bundled caniuse-lite data (CC-BY-4.0). See the [root](package-lock.json) and [frontend](frontend/package-lock.json) lockfiles.
