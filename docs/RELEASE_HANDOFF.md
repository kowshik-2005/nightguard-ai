# NightGuard AI — development closure

**Feature freeze in effect.** D1–D9 and the D6 Morning Intelligence Report checklist are locally complete. Preserve the uncommitted working tree, including untracked source. No production or competition acceptance yet. No commit, push, publication, deployment or live execution without explicit founder authorization.

## Closure checkpoint — NO-GO

### Current operator handoff — 21 December 2026 IST

[FINAL_ACCEPTANCE.md](FINAL_ACCEPTANCE.md) is the single M01–M10 status record. [Submission desk](SUBMISSION.md) holds the nine responses, timed script, social drafts and publication procedure. Earlier counts and run instructions below are historical where superseded. Never execute a command just because it appears in a runbook.

**Host hold.** Ten one-second samples: 567–782 MiB free. No new Docker execution. Task 106 previously used up to 1,069 MiB of observed headroom (2,146 to 1,077), including concurrent host fluctuations. Reserve at least 1,024 + 1,069 = 2,093 MiB before the remaining verifier batch; aim for ≥2,560 MiB idle free after Docker starts. The 512 MiB container is part of the observed load, not extra capacity. This is a planning estimate, not a guarantee for hosted work. Monitor continuously; stop before the 1,024 MiB floor, preserve intents and logs and verify cleanup. Do not run two verifiers.

**Alternative host procedure, subject to founder approval.** Use an idle, personally controlled Windows 11 machine (16 GiB RAM recommended, not a substitute for measurements). Connect AC, disable idle sleep for the approved window, verify `w32tm /query /status`, available disk, temperature and stable approved TLS destinations under each identity. Install Node 26.15.0, npm 11.21.3, approved Omega CLI 1.4.0 and Linux Docker Desktop. On the trusted verifier export the pinned image with `docker image save -o nightguard-image.tar sha256:dba9e3fa8d514fdf0a1613121153c664921c1afc95027e234d1f89f7b266a3ec` outside the checkout. Compare `Get-FileHash .\nightguard-image.tar -Algorithm SHA256` on both sides of an approved private transfer. Load with `docker image load -i nightguard-image.tar` and recheck ID and user. Never substitute a tag. Use `git bundle create nightguard-rc1.bundle main` outside the worktree via `git -C` pointing at the approved clean repo, only after private transfer approval; verify bundle, clone and match SHA. Do not migrate user profiles, credentials, logs or a running ledger. Reprovision identities, pins, approved egress and a new private ledger. Revalidate host-specific containment and hardlink/junction checks on the new host. Never splice schedules between machines.

**Live contract proposal, not authorization.** Use PowerShell on the authorized runner with approved limits only. The text-only transport has no enforceable token or monetary accounting. If numeric ceilings are required, stop; do not unset them. The proposed policy requires explicit acceptance of that limitation. Keep a separate standalone request for recovery. No model retry, no browser mutation, no shell fallback. Scope is repository inspection, local impact evidence and at most one version proposal. Do not use fixture rotation for qualification. Verify that real outstanding work can sustain the interval before arming; the current scheduler cannot guarantee it.

```powershell
# Only after written approval of this exact scope and budget.
$start = [DateTime]::UtcNow.AddMinutes(10).ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$policy = @{mode='night';repository='nightguard-local';objective='maintain';tasks=@('repository','impact','repair');start=$start;hours=6;risk=70;requests=1;costMicros=$null}
$policy | ConvertTo-Json -Compress | node --import tsx scripts/shift-cli.ts configure
```

Record the actual schedule ID, version, independent start/end and chain head outside the checkout. Approve before the unattended interval. The scheduler uses a fixed deadline; a late start can leave less than six hours. Require ≥21,600 seconds of continuous independently observed operation, not just the requested duration. Preserve resource deferrals, transient safe-read retries (at most two), checkpoint and receipt reuse. Uncertain effects or intervention invalidate unattended claims until independently assessed. Never answer prompts during qualification. Archive raw records privately; sanitize only copies per [run index](../runs/README.md).

### Execution hold — log-only restart investigation

Preserve the ten individual passes and 1,077 MiB monitored stop below. No new containers or retries. Task 106 reported the contract restart failure before the resource stop, without the assertion details. None of the three retained test ledgers contains that contract mission. The adjacent candidate, malformed and rejected missions recorded unavailable revisions; a stored rejected state alone is not a passing test. The test ledger owner removes its directory on normal exit (`scripts/state-directory.ts`).

Leading explanation, not confirmed: `currentRevision()` refuses dirty trees. An unavailable revision gives `unknown` freshness in `scripts/evidence.ts`, which blocks `resume_checkpoint`; `scripts/mission.ts` then routes to `review_required` instead of the test's expected `pending_approval`. Do not bypass freshness or infer a duplicate request. Only after lifting the hold, diagnose on a clean authorized SHA with the isolated TAP command below. Windows identity and protected private root confirmed by the operator. Worker-local executable, effective isolation and broker-only authentication remain unverified; see [Windows setup](WORKERS.md#private-windows-worker-setup).

### Current runtime checkpoint — targeted Docker verification passed

Supersedes earlier host measurements and pending targeted-test notes. Windows time synchronized after operator action (leap indicator 0, stratum 5, last successful sync 21 December 2026 00:37:45 host time). AC and DC idle sleep disabled. Linux Docker Server 28.4.0; no running containers before the test. Host free memory after intervention: 2,045 MiB.

**3/3 passed, no skips**, serial `scripts/docker.test.mjs` and `scripts/proof-docker.test.mjs` (task 98, 26.6 s). Pinned Node v22.24.0, UID 1000. Verified offline network, non-root, read-only root, no effective capabilities, no new privileges, bounded CPU/memory/PIDs, mount restrictions and timeout cleanup. The real root manifest failed the existing stable-version assertion; a local test-vector candidate passed the same suite in a separate sandbox. The separate synthetic gate stayed fixture-only. No Tirion output or real Sonar analysis. Minimum free memory observed at 200 ms intervals: **1,101 MiB**, not a six-hour capacity guarantee. Zero pinned containers remained.

Follow-up task 106: Linux 28.4.0 and pinned image/user confirmed. Started at 2,146 MiB free. Eight child refusal cases and Omega candidate/malformed reported passes before safety stop at 1,077 MiB sampled minimum. No pinned containers remained. Contract-child restart failed without final diagnostic; local reconstructed fixture bytes matched exactly, not a restart pass. Rejected case printed a ledger line without a test verdict. Retry preflight found 762 MiB and launched nothing. Restore headroom (aim for 2.5 GiB free), monitor continuously, and run only these failed or unfinished cases serially, stopping if capacity falls:

```powershell
node --import tsx --test --test-concurrency=1 --test-reporter=tap --test-name-pattern="^contract child, durable sealed patch and restart without redispatch$" scripts/delegation.test.mjs
node --import tsx --test --test-concurrency=1 --test-reporter=tap --test-skip-pattern="^real Omega agents and Docker: (candidate|malformed)$" scripts/mission-docker.test.mjs
node --import tsx --test --test-concurrency=1 --test-reporter=tap scripts/tools-docker.test.mjs
```

The excluded scope case passed offline. Full clean-revision gates remain separate. Installed Tirion digest unchanged; zero visible NightGuard/Sonar bindings in process, user and machine scopes, no matching worker service names, no scanner on PATH. This does not establish availability under other identities. No clean revision or live authorization. Do not rerun proof to manufacture activity.

### Consolidated operator sequence — no live authorization

1. Use the same Windows verifier. Plug in, keep the lid open and prevent maintenance restarts. AC/DC idle sleep is already set to never; verify UTC with `w32tm /query /status` (recent sync, trusted source, not leap indicator 3). Keep ≥1,024 MiB available continuously **after** Docker and worker overhead. Allow for 512 MiB sandbox plus test runner; 2 GiB idle free is a planning target, not a replacement threshold. Do not stop security services. Run the Docker checks below only under the verifier identity.
2. Founder: review provenance and notices, then separately authorize staging and commit using the allowlist below. The index is empty and `currentRevision()` returns `unavailable`. On a clean approved SHA run [WORKERS](WORKERS.md) release checks serially. Preserve the live checkout unchanged and store private evidence separately.
3. Provision isolated services per WORKERS. Broker: independently verify the installed Tirion digest, set `NIGHTGUARD_TIRION_SHA256`, `NIGHTGUARD_WORKER_ROOT` and `NIGHTGUARD_MODEL` for the dedicated identity; confirm OpenAI API entitlement and restricted egress. Inject `NIGHTGUARD_WORKER_KEY` only into the approved process. Scanner: confirm private CI project under `kowshik-2005`, automatic analysis off and meaningful unchanged JSON gate. Pin `NIGHTGUARD_PROJECT`, `NIGHTGUARD_REGION` (`eu`, `us`, `au`), `NIGHTGUARD_SCAN_ROOT`, canonical native `NIGHTGUARD_SCANNER` and `NIGHTGUARD_SCANNER_SHA256`. Reader: same project/region, separate read-only `SONAR_TOKEN`. Reviewer: pin independently verified base64 Ed25519 SPKI DER as `NIGHTGUARD_REVIEW_PUBLIC_KEY`; keep signing key external. Never persist secret values in the checkout or shared shell.
4. **Only after standalone repair and controlled interruption approval**, choose the supervised interruption entrypoint **instead of** a second normal start: `node --import tsx scripts/mission-interrupt.mjs receipt:repair tirion`. Expected deliberate exit 73 and one UUID. Confirm sealed repair and `resume_checkpoint` in Recovery Center and `node --import tsx scripts/mission-cli.ts report UUID`. Resume once without a worker key using `node --import tsx scripts/mission-cli.ts resume UUID` on the same ledger/SHA. Confirm one repair intent, reused receipt and independent Guardian result. If uncertain, reconcile, never launch another attempt.
5. Inspect exact bytes privately. Only after founder upload approval inject `NIGHTGUARD_UPLOAD=UUID:REGION:PROJECT:CANDIDATE_SHA256` and Execute Analysis `NIGHTGUARD_SCAN_TOKEN` in the scanner process. Run `node --import tsx scripts/operator.ts scan UUID` once. From reader run `node --import tsx scripts/operator.ts cloud UUID CE_TASK_ID`. Require exact task, revision, analysis and evaluated OK gate. Review the Passport and externally sign the pending decision as described below. Independent event-project `main` results remain mandatory.
6. Separately authorize shift scope, costs, one request and six consecutive hours. Use WORKERS live policy, not its local example. After `configure` returns the schedule UUID, use `node --import tsx scripts/shift-cli.ts action UUID start VERSION`, then `action UUID approve NEW_VERSION` with the returned version, before the runner starts. Set `NIGHTGUARD_AUTHORIZED_SHIFT` to that schedule UUID only in the supervised runner. Run `node --import tsx scripts/shift-cli.ts run UUID` once. Preserve independent timing, real work and gaps; exit 2 requires review. Follow [final acceptance](FINAL_ACCEPTANCE.md) before any separate publication request.

### Previous measurements and V3 correction

Latest Windows recheck: Linux Server 28.4.0 responded despite the stopped Docker helper service. Free RAM briefly reached 1,219.4 MiB but fell to **747.7 MiB** after applications were closed and offline tests completed (276.3 MiB below the floor). No sustained headroom for a 512 MiB container plus runner. No matching NightGuard, Tirion, Omega or Sonar service names found; no visible NightGuard/Sonar bindings across inspected scopes. Separate broker identities remain unverified. Keep Docker running, save and close unused applications, and verify sustained headroom before testing. Do not stop security services.

**V3 scope correction implemented; runtime verification blocked.** The existing Investigator reproduced `invalid-version` on the actual private root `package.json` (missing version; local SHA-256 `bc4fae953fcde8ae050dc9e0a2ca29ecb5d1db355a899ef3e6abdc225115c850`). This violates NightGuard’s existing stable-version rule, not a universal npm requirement. No root manifest edit was made. `tirion` now uses that repository input, not `fixtures/maintenance`. Only the private flag and missing/invalid version marker reach the CLI. Only `/version` can change. Pre-dispatch Docker failure, a sealed proposal, independent candidate regression, separate Cloud readback with repeated regression and signed review are required. Upload scope is now the **actual reconstructed root manifest**, including scripts and dependencies. Review those exact bytes privately before any upload authorization.

Typecheck and Docker-test syntax passed. Focused offline selection 7/7; overlapping final mission, operations, evidence and scanner run 24/24 (not additive), including fresh-process recovery and ambiguous-intent refusal. Test proposals are not live repairs. Next: with monitored headroom run `npm.cmd run test:docker` under the verifier, including `scripts/proof-docker.test.mjs` repository and fixture cases. Confirm new evidence against approved SHA before use. **Founder holds staging pending provenance review**; commands below are instructions only.

1. Earlier host sample: Docker 28.4.0 Linux, 12 logical CPUs, 3,948,101,632 bytes engine memory. Host 818.8 MiB available / 7,891.4 MiB total; workspace disk 230.6 GiB free. Engine allocation is not free host RAM. No service bindings visible. Stop before containment or live work.
2. RC1: the candidate allowlist includes 188 retained original paths, eight release materials and two CI files (198 total). The staging recipe below is for review, not authorization. Apache-2.0 project; dependency declarations reviewed, redistribution notices and original work attestation still pending. No clean application SHA.
3. Repair and recovery blocked. 4. Shift not armed. 5. Live UI and exports pending. 6. Demo, social copy and submission checklist drafted in the acceptance record; publication blocked. Update both records at each transition; never modify the running checkout to record evidence.

## RC1 operator instructions and prior measurements

Deadline: 23 December 2026, 23:59 IST. Website 32/32, infrastructure 13/13, Omega first-run 1/1 and hardlink/junction pass retained, not repeated. No application or policy change.

- **Host:** `desktop-linux` Server 28.4.0 answered within 15 s outside the agent sandbox; pinned image below matched exactly, user `node`. Sandbox pipe denial is separate from the earlier host timeout, now not reproducible; no evidence establishes its cause. No permission changes. After Server response only **761.2 MiB** available, 262.8 MiB short before additional load. Containment not run. Save work, close nonessential applications or move to an idle dedicated Windows host with Linux Docker Desktop, Node 26, pinned image and isolated verifier/broker identities. Size for peak Docker + workers **plus ≥1,024 MiB free throughout**. Follow WORKERS storage, clock and sleep controls. Under verifier identity run individually, stopping on any mismatch or low memory:

```powershell
docker version
docker image inspect --format '{{.Id}} {{.Config.User}}' sha256:dba9e3fa8d514fdf0a1613121153c664921c1afc95027e234d1f89f7b266a3ec
node -p "require('os').freemem()/1048576"
# Only with sustained headroom and monitoring:
npm.cmd run test:docker
```

Require offline network, read-only root, dropped capabilities, limits and cleanup. If Server stalls again, stop and capture Docker Desktop diagnostics and WSL status privately before restarting. Never give workers engine access.

- **Integrations:** Tirion `0.4.0.980+ed94bc524628` unchanged; digest matches observation below and help lists all 11 broker flags. This does not authenticate the isolated OpenAI `nightguard` provider / `repair` profile. No worker, scanner or reviewer bindings visible; scanner not on PATH. Follow [WORKERS](WORKERS.md) broker and scanner steps 1–2: independently trust/pin binary, private roots and entitled API model; verify account access privately, inject broker-only key only after authorization. SDK Echo refs present, release false; use SDK, not standalone execution. Scanner already supplies organization, project, sources and revision dynamically; bind confirmed private CI project and region on both services, pin distribution/runtime and launcher, require evaluated JSON conditions, separate Execute Analysis and read-only identities. No upload grant now. Follow reviewer prerequisites below; verify signature against current pending proof, not historical data.

- **Inventory:** original `.omega/rc1-paths.txt` exactly matched all 191 paths, including SDK runner **and three unintended Playwright outputs** (lines 93–95). Keep original private; `frontend/.gitignore` now excludes these locally without deletion. Reviewed path set: 188 including three tracked paths. Both packages private. Git cannot attest ownership of 185 untracked files. Founder must verify provenance, licenses, six preview images, fixtures, nine Omega files, docs and template before staging. Review contents privately; path equality does not pin bytes.

### Founder-only PowerShell 5.1 commands — not executed

On the original operator machine, from the repository root, after explicit approval of the exact 198 paths and content. Review all ten additional files including the founder packet for public suitability. If the private manifest is missing or a path needs withholding, stop for a revised allowlist. Never stage the manifest or use a blanket add:

```powershell
$paths = @([IO.File]::ReadAllLines((Resolve-Path .omega/rc1-paths.txt)) | Where-Object { $_ -notlike 'frontend/test-results-*/*' })
$paths += @('.github/ISSUE_TEMPLATE.md','.github/PULL_REQUEST_TEMPLATE.md','CHANGELOG.md','CONTRIBUTING.md','SECURITY.md','docs/FINAL_ACCEPTANCE.md','docs/SUBMISSION.md','runs/README.md')
$paths += @('.github/workflows/sonarqube.yml','sonar-project.properties')
$current = @(git ls-files -co --exclude-standard)
if ($LASTEXITCODE -or $paths.Count -ne 198 -or (Compare-Object $paths $current -CaseSensitive)) { throw 'Inventory drift' }
if ((git rev-parse HEAD) -ne 'b1a24ba5854face3f45897aa97ba8847cb5e7b9f') { throw 'Base drift' }
git diff --cached --quiet
if ($LASTEXITCODE) { throw 'Index not empty' }
git --literal-pathspecs add -- $paths
if ($LASTEXITCODE) { throw 'Staging failed' }
git diff --cached --check
if ($LASTEXITCODE) { throw 'Review whitespace errors' }
git diff --cached --stat
git diff --cached
```

Stop for private staged secret scan, binary and attribution review. Only with separate founder approval of the unchanged index:

```powershell
git commit -m "Prepare NightGuard AI RC1"
if ($LASTEXITCODE) { throw 'Commit failed' }
git rev-parse HEAD
git status --porcelain
```

Require clean checkout and approved-SHA gates before separately authorizing proof, upload, review or six-hour execution. No push or submission authorized.

## Earlier RC1 infrastructure recheck — historical

This recheck supersedes older host observations, not acceptance history. **32/32 preserved, not rerun.** No website change. The App bundle contains a dynamic Function compiler; the Zod dependency used by contracts probes eval and gates its fast parser on probe success (`v4/core/util.js`, `schemas.js`). Consistent with a blocked probe and working fallback, not definitive attribution without a stack. The prior timeout was waiting for button stability, not an authentication rejection. `Pair` sets busy only on submit and clears it in `finally`; the unchanged retry passed. No confirmed blocker. If repeated, capture the CSP directive and source column, button bounding boxes and request times privately, without codes or headers. Do not allow eval, force clicks or widen timeouts.

1. **Host stop.** Two free-memory samples: 645.5 and 639.6 MiB, below 1,024 MiB. Move to a dedicated idle host with headroom; monitor `node -p "require('os').freemem()/1048576"` throughout, including after Docker and workers start. Docker Desktop client 28.4.0, `desktop-linux`: pipe denied inside sandbox; host server probe timed out at 15 s. Restore the Linux engine under the approved verifier identity; require `docker version` to show Server, then `docker image inspect --format '{{.Id}} {{.Config.User}}' sha256:dba9e3fa8d514fdf0a1613121153c664921c1afc95027e234d1f89f7b266a3ec` (same ID, user `node`). No tag substitution. Containment suite **not run**. Require `npm.cmd run test:docker` including no network, read-only root, dropped capabilities, resource limits and cleanup. Hardlink test failed at `linkSync` with EPERM inside sandbox but **passed 1/1** including junction swap under host identity. Repeat `node --import tsx --test --test-name-pattern="reject hardlinks" scripts/tools.test.mjs` as the actual verifier. Do not grant workers Docker access or relax isolation.
2. **RC1 inventory only.** Same base as Day 5; no staging. `git ls-files -co --exclude-standard` identified 190 paths before the SDK runner addition. Representative env, key, ledger, scanner, agent, screenshot, test-output and private Omega exclusions passed. Only six intended preview PNGs surfaced. Common private-key and token patterns found no hits; not exhaustive. Review the private `.omega/rc1-paths.txt` inventory, especially the nine Omega files, fixtures, example environment and binary assets. Follow Day 5 security review below; staging and commit need separate authorization. From a fresh checkout of the approved SHA require empty `git status --porcelain`, record `git rev-parse HEAD`, and run [WORKERS](WORKERS.md) current checks serially. No clean application SHA yet.
3. **Omega local path verified.** `npm.cmd run workflow` now uses the SDK with policy validation, registered tools, skills and guardrail checks; first-run uses that command. Echo workflow succeeded (trace in first-run evidence); eval and simulation each scored 1. Spec, graph, framework, scaffold, typecheck and 13/13 baseline, synthetic worker and scanner checks passed. Standalone CLI still cannot resolve four tools; do not use it for execution or generated promotion. On the approved revision repeat validations and SDK gates/workflow, retain new refs, independently verify contract, optimization evidence and manual approvals. Echo is not live proof.
4. **Worker not authenticated.** Fixed-path Tirion present; observed SHA-256 `c965a46d9fdde356f42b2c534e0c287bf0489afbaf56726d82c152205dacd4d8` (observation only). No `NIGHTGUARD_*` or `SONAR_*` bindings visible; scanner absent from PATH. Follow WORKERS **Repair broker** steps 1–2 under a dedicated identity: independently verify the binary and flags, pin the trusted digest, private root and entitled API model. Confirm provider-only egress and broker secret access without printing or persisting keys. Step 3 requires new authorization.
5. **Cloud and human review not provisioned here.** Follow WORKERS **Scanner and readback** steps 1–2: verify private `kowshik-2005` CI project, region, exact revision and meaningful manifest conditions with unchanged gate; provision the pinned native scanner and separate reader. Do not inject upload permission or submit yet. Independently pin `NIGHTGUARD_REVIEW_PUBLIC_KEY` (base64 Ed25519 SPKI DER); keep the private key external. Only after exact Cloud proof and pending approval, verify the current SHA, use a unique request ID, reviewer SHA-256 of DER and expiry in epoch ms within 24 hours. Sign `scripts/review.ts` `payload()` bytes externally; add base64 signature to the decision and pipe JSON to the review command below only with authorization.

## Final website acceptance — local checks passed; release NO-GO

**32 distinct automated cases passed, zero outstanding assertion failures:** 9 retained browser cases + 23 newly confirmed (1 browser, 14 app/publication, 8 backend). Frontend typecheck also passed. Counts exclude retries, screenshot checks and earlier baselines. The prior focused job had no confirmed terminal result in recovered evidence. New isolated checks cover admin-only mutations, command bounds, anonymous/cross-origin rejection, sealed report pagination, pinned review identity, signature binding, stale transitions and approval revocation on pause. No human decision was issued.

Covered interactions include navigation, menus, command palette, contract tab, previews, mission switcher, audit history, role selection, zoom/fit, event and agent filters/reset, timeline scrub, chronology and exports. No exhaustive control-by-control or privileged browser sign-off. Open: blocked eval console diagnostic, intermittent pairing timing, manual assistive technology, Lighthouse/field INP, alternate print engines and worst-case volume. Live streaming of new work, signed human approval and genuine shift exports require the authorized host and integrations in Open gates below. Use Local launch only below for inspection.

Recovered turn 24: task 1104 passed 10/10 after report cursor corrections. Retain nine cases: keyboard/motion, landing and pairing, five fixture widths (390/768/1280/1440/1920), fixture publication and injected loading/empty/offline states. Task 1108 repeated two cases, not additive. Task 1112 ended failed (0 missions instead of a populated day); ledger scenario superseded by the focused verification below.

**New: 1/1 real bridge case passed (task 30).** Task 25 timed out waiting for pairing button stability; unchanged timeout passed on retry. The test now scopes UTC date to Briefing rather than risking Analytics' identically labelled control during navigation, and checks the exported date. 2026-12-18 returned 43 historical local missions, unsigned, pairing key absent. Verified pairing and reads across all eight routes, four graph nodes, replayed SSE frame ID matching sequence, disabled review capture, Repair Passport JSON hash recomputation and Markdown match, daily/shift switching and refresh, unauthenticated 403, sealed continuation 200, duplicate cursor and POST 404. No new worker events or signed approvals. Three cancelled requests (recovery and two streams); no other failed requests reported in this pass. CSP blocked eval in App-CPi5wk-J.js:2; console not clean. No CSP relaxation. No outstanding job found.

Landing FCP/LCP 412 ms, accumulated shift 0.00064, transfer 488,362 bytes; previous 2,856 ms miss remains historical. Agent selection mean 16.66 ms over 30 intervals. Sampled axe scans including Trust, eight screens and expanded report returned no violations. Lab samples only. Fixture JSON/Markdown and nine-sheet PDF (331,872 bytes) do not establish live proof. Deliberate offline fetch failure expected; console diagnostics separate from assertion passes.

**Private screenshots:** 68 PNGs checked for header, positive dimensions and trailer under `frontend/screenshots/`: `landing-{desktop,390,768,1280,1920}.png`, `pairing.png`, `read-only-contract.png`, `loading.png`, `empty.png`, `offline.png`, `report-chronology.png`, `report-page-{1..9}.png`, `ledger-{0..7}.png` (real bridge, historical) and `fixture-{width}-{0..7}.png` (illustrative, five widths above). Indices: Mission Control, Agent Studio, Live Execution, Repair Center, Quality Center, Recovery Center, Intelligence Analytics, Morning Briefing. Fixture PDF: `frontend/screenshots/report-preview.pdf`. No missing route captures. Structural check, not renewed visual inspection.

## Day 5 release assessment — NO-GO

**Checklist item 3 complete:** candidate, release gates and operator sequence recorded using the verified results below. Task #660 was the obsolete local preview server, not a pending test. Its last recorded API response was HTTP 200; no stall was established. Cancellation confirmed. Relaunch only when needed using the local commands below. Live acceptance remains pending.

Base `b1a24ba5854face3f45897aa97ba8847cb5e7b9f` (2026-12-17 initial commit), not an application revision. Proposed RC1: reviewed working tree on that base; **no commit or staging**. Only LICENSE (Apache-2.0), README.md and .gitignore tracked; latter two modified, 177 untracked after exclusions. Local history cannot establish development dates/authorship of untracked work; Git signature verification encountered a GPG process error. Retain original development records, attribution and third-party notices; founder must verify competition eligibility before publication.

- M13: indexed direct literal Node subprocess arguments against the approved inventory, including mission and delegation crash probes. Dynamic launch paths still require full suites.
- M14: aligned first-run Docker image/network with pinned offline SDK policy, routed first-run eval/simulation through SDK gates, replaced direct development release with framework check, corrected both optimizer paths and required manual approvals plus agent simulation in framework policies. No proof receipts edited. **Still gated:** standalone CLI lacks four SDK tools; framework check does not prove execution or supply simulation/approval evidence. Do not run generated promotion commands as a shortcut.
- M15: tested stale digest, decoder entry, exact upload authorization, structurally valid false live claim, intent rollback and checkpoint eligibility before fingerprint/expiry refusal. Fixed parent ledger initialization for isolated crash tests. Docker-dependent paths remain unverified.
- Day 5 working-tree checks across focused runs: 28/28 backend cases together after correcting expiry expectations and isolated ledger setup (one stalled rerun cancelled; subsequent foreground run exited 0). The overlapping six-case baseline/recovery command and chained typecheck also passed. Additional coverage: 4 tool cases, 5 baseline checks and 1 offline delegation case; 8 frontend app tests. Both typechecks, Docker mission test syntax, six-file framework check and tracked whitespace passed. Not a clean-revision suite. Earlier results below, including zero advisories in both npm audits, are historical; no dependency change in these corrections.
- Security: .env.example contains empty secret fields and placeholder configuration only. Common key/token pattern check found no matches in 136 selected files, not a complete secret audit. Added plain DB/journal and six preview exclusions. Keep actual env files, keys, pairing data, .nightguard, SQLite sidecars, worker homes, .tirion, .agents, scanner caches, logs, dependency/build/test output and exports private. Review .omega templates and first-run evidence for references only, docs inventory/benchmarks and fixtures individually. Do not bulk-add or force-add ignored material. After explicit approval stage reviewed source/config, tests, lockfiles, docs and sanitized templates only; inspect `git diff --cached --check`, staged diff and secret scan, then authorize commit separately and verify a clean checkout and exact SHA.

### Operator sequence — future approvals only

1. Provision the dedicated host per [WORKERS](WORKERS.md). Observed Node 26.15.0, Omega CLI 1.4.0 / SDK 1.4.2, local checkpoint recovery working; ~767 MiB free of 7.7 GiB RAM, ~219 GiB disk free. Require ≥1 GiB free throughout **after** Docker and worker overhead, storage monitoring, UTC sync, sleep disabled, private fresh live ledger, supervisor and independent timing. No Docker backend seen; Docker, Tirion and scanner not resolved on PATH; worker, Cloud, scanner and review bindings absent from this environment. No authenticated or remote availability inferred. Verify pinned Docker offline containment, hardlink/junction rejection and isolated low-privilege accounts with restricted egress. Do not bypass prior EPERM.
2. On the approved clean host run WORKERS current checks serially, both npm audits, frontend checks/build, `npm.cmd run validate`, `omega.cmd workflow validate omega.workflow.json --json` and `omega.cmd framework check .omega/framework/nightguard-ai/omega.framework.json --json`. Resolve CLI bindings, require successful SDK eval/simulation and workflow execution and preserve real refs separately before promotion.
3. Pin Tirion executable and model, confirm entitlement and broker-only key. With separate approval run `node --import tsx scripts/mission-cli.ts start tirion` once (root version diagnosis only, at most one model request). Capture UUID, exact revision, sealed repair and offline regression. For recovery arrange a supervised interruption **after durable repair receipt**; inspect `node --import tsx scripts/mission-cli.ts report UUID` and recovery view. Only if eligible run `node --import tsx scripts/mission-cli.ts resume UUID` on the same SHA and ledger. Verify receipt reuse, zero redispatch. Ambiguous intent means stop and reconcile, never retry for proof.
4. Confirm private CI project, regional scanner pin, meaningful JSON conditions and unchanged gate. Separately authorize exact `UUID:REGION:PROJECT:CANDIDATE_SHA256`, then `node --import tsx scripts/operator.ts scan UUID` once and `node --import tsx scripts/operator.ts cloud UUID CE_TASK_ID` with separate read identity. Verify exact task, revision, analysis and OK conditions; independently obtain main-branch evidence. Pin reviewer public key and pipe external Ed25519 decision to `node --import tsx scripts/operator.ts review`. No automatic merge.
5. Separately authorize six hours per WORKERS live variant (`maintain`, repository + repair, risk 70, requests 1, exact authorized UUID and explicit repair approval). No numeric cost/token guarantees from text-only transport: stop if mandatory caps cannot be enforced. Allow up to **two model requests total** for standalone repair plus shift, none for recovery; scanner submissions and read polling are separate. Configure via `node --import tsx scripts/shift-cli.ts configure` on stdin, then `action UUID start 1`, `run UUID`, `report UUID` using that CLI. Independently verify meaningful unattended work, gaps and receipts before export. Idle time or repeated fixtures do not qualify.

## Local launch only

From the trusted repository root in PowerShell with Node 26 and npm. For a fresh installation only:

```powershell
npm.cmd ci
npm.cmd --prefix frontend ci
```

Build and launch the production UI with its read-only local backend:

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run local
```

Open the printed loopback URL, select **Launch Mission Control** and enter the pairing code privately. Ctrl+C stops the launcher and revokes the code. This does not start a worker. An empty checkout may lack a ledger; do not start a mission to populate it during the freeze.

## Last verified results — not rerun at closure

Both TypeScript checks and production build passed. Frontend 43/43, selected backend 35/35, Playwright 10/10 across five widths. No reported axe violations in sampled states. Both npm audits reported zero; tracked `git diff --check` passed. A read-only daily export covered 43 local records. JSON, Markdown and a nine-page fixture PDF were checked; all nine pages were rendered and inspected. Neither local records nor fixture exports prove an unattended run.

## Open gates before release

1. Obtain founder approval, a dedicated host, clean authorized revision, isolated live ledger, scoped credentials and approved execution limits. Verify Docker isolation and the host-blocked hardlink case (previously EPERM). Reconcile Omega release-plan drift and four unresolved standalone CLI tools; check eval, simulation, workflow and framework on the candidate.
2. Capture genuine authenticated Tirion repair, Omega interruption and recovery, candidate and main-branch SonarQube results under the unchanged gate, and a signed human review bound to the current Repair Passport.
3. Record a qualifying six-hour unattended Night Shift with independent timing and meaningful work evidence. Preserve gaps, failures and unresolved operations. Elapsed time alone does not qualify.
4. Load the actual schedule UUID in Mission Control → Engineering contract → Load schedule. In Morning Briefing → Shift briefing, refresh once and export JSON, Markdown and A4 PDF from the same edition. Verify references and archive privately. The publication itself is unsigned. Require independent evidence review and separate submission approval.

Earlier QA: landing LCP 2.856 s exceeded the 2.5 s target. Field INP, Lighthouse, assistive technology, cross-browser printing and worst-case shift volume remain unverified. See [report runbook](MORNING_INTELLIGENCE.md), [acceptance matrix](ACCEPTANCE_MATRIX.md) and [original audit findings M13–M15](FULL_REPOSITORY_AUDIT.md).
