# NightGuard consolidated operator setup checklist

Day 3 live acceptance remains blocked until independently confirmed. This checklist supersedes any older launch examples. Do not use previously failed mission IDs.

- [ ] **Provenance:** confirm event period, original non-employer content, license and authorized repository. Review all untracked files and secrets before any separately approved commit or publication. Use a clean committed checkout for live attribution. Confirm the event project's actual `main` analysis and unchanged gate independently of the private candidate scanner project.
- [ ] **Current checks:** on an approved Windows CMD host with the required permissions, run `npm ci --ignore-scripts`, `npm run typecheck`, `npm test`, `npm run test:docker`, `npm run gates`, `npm run check:scaffold` serially. Preserve exact revision and outputs. Do not weaken the hardlink or Docker checks.
- [ ] **Overnight environment:** dedicated idle host, power/sleep management reviewed, ≥1 GiB available RAM throughout and adequate storage. Keep policy enforcement, use a protected supervisor environment, synchronize UTC and pin a verified runtime. Configure the shift below only after these checks. Capture real activity and preserve the evidence head independently.
- [ ] **Submission:** verify public accessibility, signed live proof, uninterrupted evidence covering the required six hours, genuine process interruption demonstration, ≤3-minute video and feedback form. Publication, upload and any live requests require their own authorization.

The current sandbox has no worker, project, launcher or review-key bindings. Configure these on the approved workers, not in the checkout. Check each item only after verifying it there.

- [ ] **Host:** restricted worker identities, ACL-protected ledger and staging parents, verified TLS egress policies, sandbox enabled, hardlink and Docker access on the verifier, memory headroom for profiling. Record the tested revision and results separately from the prior 29/29 and 22/22 Windows CMD baseline.
- [ ] **Provider:** `NIGHTGUARD_WORKER_ROOT`, `NIGHTGUARD_TIRION_SHA256`, `NIGHTGUARD_MODEL`; provision `NIGHTGUARD_WORKER_KEY` via the secret broker. Verify OpenAI model entitlement. Do not send credentials to chat.
- [ ] **New mission only:** obtain separate authorization, capture the new UUID and sealed candidate hash, confirm independent local verification. Never replay prior attempts.
- [ ] **Cloud:** confirm the dedicated private project in `kowshik-2005`, `NIGHTGUARD_PROJECT`, `NIGHTGUARD_REGION`, CI analysis, unchanged gate, meaningful manifest coverage and exact revision support.
- [ ] **Scanner:** `NIGHTGUARD_SCAN_ROOT`, `NIGHTGUARD_SCANNER`, `NIGHTGUARD_SCANNER_SHA256`, scoped `NIGHTGUARD_SCAN_TOKEN` and separately authorized `NIGHTGUARD_UPLOAD` binding. Capture the exact task ID.
- [ ] **Reader:** same project and region, separate read-only `SONAR_TOKEN`, offline Docker verification and exact analysis gate. Retain the proof hash.
- [ ] **Review:** pin `NIGHTGUARD_REVIEW_PUBLIC_KEY` (base64 Ed25519 DER SPKI), sign the exact `scripts/review.ts` payload externally and pipe the decision JSON to `node --import tsx scripts/operator.ts review`. Recheck the UTC report and source. No automatic merge.
- [ ] **Acceptance:** retain current-revision regression, overnight resource and live proof records before sign-off. No secrets in evidence.

No current permission for a live turn, scan, approval, release or merge. Never resume an interrupted operation to obtain another response. These commands describe future **separate** authorizations. Run from the reviewed checkout with the trusted SQLite ledger under operator control. Never share the ledger, install tree or worker parent with an untrusted user. The code creates disposable directories, not OS accounts or egress rules. Provision dedicated low-privilege worker accounts and sandbox policies first; keep required OS isolation, provider-only or regional Cloud-only verified TLS egress, no ambient credentials, no untrusted hooks, no repository scripts and no access to unrelated data. Do not put credentials in files, arguments, logs or chat.

## Private Windows worker setup

Operator only, elevated 64-bit Windows PowerShell 5.1. Use a fresh standard local identity. Stop on an existing account; do not change its rights. Enter the password only at the secure Windows prompt.

```powershell
$ErrorActionPreference = 'Stop'
$name = 'NightGuardWorker'
if (Get-LocalUser -Name $name -ErrorAction SilentlyContinue) { throw 'Account already exists; review separately' }
$user = New-LocalUser -Name $name -Password (Read-Host 'New local password' -AsSecureString)
$users = Get-LocalGroup -SID 'S-1-5-32-545'
if (-not (Get-LocalGroupMember -Group $users | Where-Object { $_.SID.Value -eq $user.SID.Value })) {
  Add-LocalGroupMember -Group $users -Member $user
}
runas.exe /profile /user:"$env:COMPUTERNAME\NightGuardWorker" "powershell.exe -NoProfile"
```

In the new non-admin worker shell, create only a fresh private directory. Do not grant Docker, administrator, checkout or ledger access to the model process.

```powershell
$ErrorActionPreference = 'Stop'
if ((whoami.exe) -ne "$env:COMPUTERNAME\NightGuardWorker") { throw 'Wrong identity' }
$root = Join-Path $env:LOCALAPPDATA 'NightGuardWorkerRoot'
if (Test-Path -LiteralPath $root) { throw 'Review existing directory before use' }
New-Item -ItemType Directory -Path $root | Out-Null
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $root /inheritance:r /grant:r "*${sid}:(OI)(CI)M" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F'
if ($LASTEXITCODE) { throw 'ACL setup failed; do not use root' }
icacls.exe $root
$env:NIGHTGUARD_WORKER_ROOT = $root
```

The local operator confirmed the account and protected directory. Do not repeat account creation or change existing ACLs. Use the following only for a missing worker installation, as the standard worker, with approved provisioning egress. Do not copy another profile or install just the launcher. The documented Windows installer includes the matching sandbox helper. The script URL is mutable; the expected digest must come from independent review of the installer, not its own download. Review the tagged root installer trust boundary too. Stop if the pinned release is unavailable, the installer is not approved or policy blocks execution. Do not use an execution-policy override.

```powershell
& {
  $ErrorActionPreference = 'Stop'
  if ((whoami.exe) -ne "$env:COMPUTERNAME\NightGuardWorker") { throw 'Wrong identity' }
  $dir = Join-Path $env:LOCALAPPDATA 'Programs\tirion'
  $cli = Join-Path $dir 'tirion.exe'
  if (Test-Path -LiteralPath $cli) { throw 'Existing installation: verify only' }
  $pin = (Read-Host 'Independently approved installer SHA256').Trim()
  if ($pin -notmatch '^[a-f0-9]{64}$') { throw 'Missing installer approval' }
  $file = Join-Path $env:TEMP ('tirion-' + [guid]::NewGuid() + '.ps1')
  Invoke-WebRequest -UseBasicParsing -MaximumRedirection 0 -Uri 'https://raw.githubusercontent.com/tirioncode/tirion/main/install.ps1' -OutFile $file
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $pin) { throw 'Installer mismatch' }
  & $file -Version '0.4.0.980' -NoApp -NoEnvironmentUpdate
}
```

Verify separately after installation. The local reference pair below was observed signed and timestamped by SonarSource US, Inc.; compare with the independently approved release before trusting it. Do not substitute the installer hash for the CLI pin.

```powershell
& {
  $ErrorActionPreference = 'Stop'
  if ((whoami.exe) -ne "$env:COMPUTERNAME\NightGuardWorker") { throw 'Wrong identity' }
  $dir = Join-Path $env:LOCALAPPDATA 'Programs\tirion'
  $cli = Join-Path $dir 'tirion.exe'
  $pair = $dir
  $active = Join-Path $dir '.tirion.exe.active.json'
  $expected = 'c965a46d9fdde356f42b2c534e0c287bf0489afbaf56726d82c152205dacd4d8'
  if (Test-Path -LiteralPath $active) {
    $metadata = [IO.File]::ReadAllText($active) | ConvertFrom-Json
    if ($metadata.schema -ne 1 -or $metadata.generation -cnotmatch '^[a-f0-9]{64}$' -or $metadata.bootstrap_sha256 -ne $expected) { throw 'Invalid release metadata' }
    $pair = Join-Path $dir ('.tirion.exe.releases\' + $metadata.generation)
  }
  $files = @{}
  $files[$cli] = $expected
  $files[(Join-Path $pair 'tirion.exe')] = $expected
  $files[(Join-Path $pair 'tirion-sandbox-spawner.exe')] = 'b8ab6e70d16a99351cf1048f6dd2ecd8a791177d04b93c56627745f0f152e892'
  foreach ($path in $files.Keys) {
    for ($item = Get-Item -LiteralPath $path -Force; $item; $item = $item.Parent) {
      if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked binary path' }
      if (!$item.PSIsContainer) { $item = $item.Directory; if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked directory' } }
    }
    $sig = Get-AuthenticodeSignature -LiteralPath $path
    if ($sig.Status -ne 'Valid' -or !$sig.TimeStamperCertificate -or $sig.SignerCertificate.GetNameInfo('SimpleName',$false) -ne 'SonarSource US, Inc.') { throw 'Publisher check failed' }
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $files[$path]) { throw 'Release digest mismatch' }
    Write-Output ('Verified ' + (Split-Path $path -Leaf))
  }
  $version = & $cli --version
  if ($LASTEXITCODE -or $version -ne 'tirion 0.4.0.980+ed94bc524628') { throw 'Version mismatch' }
  $version
  & $cli doctor --json --only sandbox
  if ($LASTEXITCODE) { throw 'Sandbox diagnostics failed' }
}
```

Require effective isolation, not cleanup-only mode. Installation guidance: bundled Tirion help `getting-started/install.md` (12715457fa1dc3f5, 803962e30687f851, b74bb62d86170689) and `install-internals.md` (c05c8ce337775e1f). In that same worker shell, compare to an independently trusted release digest, not a hash derived from the installed file. The following are session-only non-secret settings, not authentication:

```powershell
$cli = Join-Path $env:LOCALAPPDATA 'Programs\tirion\tirion.exe'
$pin = (Read-Host 'Trusted release SHA-256').Trim().ToLowerInvariant()
if ($pin -notmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $cli -Algorithm SHA256).Hash -ne $pin) { throw 'Untrusted CLI' }
$env:NIGHTGUARD_TIRION_SHA256 = $pin
$env:NIGHTGUARD_MODEL = Read-Host 'Approved OpenAI API model ID'
```

Do not run a mission in this shell. `hostProposal` launches the CLI with `spawnSync`, not a Windows account switch. A separate account alone does not establish service isolation. Before live activation verify the approved execution boundary isolates the child from verifier privileges and restricts outbound traffic to the provider. Never resolve this by adding the worker to docker-users. Keep the API credential in the broker only.

## Repair broker (Windows)

1. On the dedicated worker, install a reviewed Tirion release at `%LOCALAPPDATA%\Programs\tirion\tirion.exe`. Set `NIGHTGUARD_TIRION_SHA256` to the independently verified lower-case SHA-256. Set `NIGHTGUARD_WORKER_ROOT` to an existing private canonical absolute directory outside all checkouts (no `.git`, `.tirion` or `tirion-settings.toml` ancestors). The worker must be allowed to create and remove children there. Set `NIGHTGUARD_MODEL` to the approved OpenAI API model ID available to this identity. No automatic fallback to interactive login, subscription accounts, inherited profiles or custom endpoints.
2. The broker creates a new `TIRION_HOME` and `TIRION_SETTINGS_PATH` per attempt. `scripts/worker.ts` defines the User-tier `nightguard` provider, named environment credential source, `repair` Model profile and Build assignment. Hooks are disabled. It does not edit operator settings. Evidence: bundled Tirion `models/credentials.md` (53866f437ba3fd10), `getting-started/install.md` (819cba01c4daee54), `configuration/environment-overrides.md` (048e19b1278d2a7f). Confirm the installed release supports these fields and the headless flags before activation.
3. Only after fresh approval inject a short-lived `NIGHTGUARD_WORKER_KEY` into the single trusted broker process, not a shared shell or npm. Use `node --import tsx scripts/mission-cli.ts start tirion` once for a **new** UUID. The coordinator consumes the variable before orchestration; only the explicit CLI environment receives it. No tools, subagents, automatic memory saves or shell fallback. A rejected live-sonar-not-configured verdict after a genuine sealed patch and successful local check is the only candidate export path. Any other refusal, noisy output, timeout or missing receipt requires review. Never infer a credential failure from access-denied alone.

## Scanner and readback

1. Confirm a dedicated private CI-analysis project in `kowshik-2005`, exclusive main-branch use, automatic analysis off, existing gate unchanged and meaningful evaluated conditions for this manifest. Stop if JSON is unsupported, conditions are ignored or the service cannot return the exact revision. Pin `NIGHTGUARD_PROJECT` and `NIGHTGUARD_REGION` (`eu`, `us`, `au`) in both scanner and reader environments. Check [regional support](https://docs.sonarsource.com/sonarqube-cloud/getting-started/choosing-your-region.md) and [analysis parameters](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/analysis-parameters/parameters-not-settable-in-ui.md). EU uses the default; US/AU use `sonar.region`.
2. Use a separately administered scanner service with trusted access to the ledger, not the offline Docker verifier. Set `NIGHTGUARD_SCAN_ROOT` under the same directory constraints as the broker. Install an immutable reviewed SonarScanner CLI distribution with bundled runtime and pristine configuration. Pin its executable launcher via canonical absolute `NIGHTGUARD_SCANNER` and lower-case `NIGHTGUARD_SCANNER_SHA256`. Use a direct executable (POSIX launcher with its interpreter, or approved native executable; no Windows `.bat`/`.cmd` shell expansion). The hash covers the launcher only: pin the whole installation and runtime at provisioning. Enforce resource limits and process-tree termination at the service boundary.
3. Inspect the mission report and confirm the exact `candidateHash`. With explicit upload permission for those bytes set `NIGHTGUARD_UPLOAD` to `UUID:REGION:PROJECT:CANDIDATE_SHA256` and inject `NIGHTGUARD_SCAN_TOKEN` with Execute Analysis only into the single scanner broker. Run `node --import tsx scripts/operator.ts scan UUID`. The only staged source is reconstructed `package.json`. A durable intent precedes launch. The scanner gets `SONAR_TOKEN` only in its private environment; logs are suppressed. Exit zero alone is insufficient. The returned task is bound to project, region and candidate. Never follow artifact URLs or resubmit after an uncertain outcome. If interrupted, inspect the ledger; an intent without a receipt blocks readback and requires manual reconciliation.
4. In a separate reader process with no upload credential, inject read-only `SONAR_TOKEN` and run `node --import tsx scripts/operator.ts cloud UUID CE_TASK_ID`. Existing externally submitted scans still require independent trusted task capture. Docker regression checks stay offline. Only exact REPORT task, successful processing, matching revision and an analysis-specific OK gate with evaluated conditions may proceed to signed human review. See [review and reporting](V1_PROGRESS.md). No action grants merge permission.

## Six-hour Night Shift runbook

The controller schedules **only** `nightguard-local`. Input via stdin is a single trusted JSON policy. Use a real future UTC start in canonical ISO format, not a historical time. Example PowerShell for an explicitly local inspection shift:

```powershell
$start = [DateTime]::UtcNow.AddMinutes(2).ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$p = @{mode='night';repository='nightguard-local';objective='inspect';tasks=@('repository','impact','adapters');start=$start;hours=6;risk=20;requests=0;costMicros=0}
$p | ConvertTo-Json -Compress | node --import tsx scripts/shift-cli.ts configure
```

Record the returned schedule UUID and version. `node --import tsx scripts/shift-cli.ts action UUID start 1` arms it. `node --import tsx scripts/shift-cli.ts run UUID` is the foreground runner. `status UUID` returns version and state. Use `action UUID pause VERSION`, `resume`, `cancel` or `approve` with the latest version. Control changes do not terminate already launched external effects. Stop gracefully with Ctrl+C. Select 6, 8 or 12 hours; deadlines never extend on restart. Manual mode consumes one authorization per selected step. Assisted mode requires separate approvals for adapter and repair steps. Every pause revokes approval; after resume, approve the next gated step anew. Auto runs an authorized pass. Night rotates checks, logs waiting and pressure, and does not repeat a provider request. If a runner exits paused, re-arm then relaunch the **same** UUID. For an already approved supervisor configure the same foreground command, repository working directory and user, restart on abnormal process death only with backoff. Exit 2 is review required, not a retry request. Never start a second runner to overcome the lease. No supervisor is installed by this project.

The local example performs repository analysis and controlled fixture checks only; it cannot demonstrate a genuine paid repair. For live scope separately authorize `objective=maintain`, include `repository` and `repair`, set `risk=70`, `requests=1`, and set the single-run `NIGHTGUARD_AUTHORIZED_SHIFT` to the exact UUID on the runner. Approve the repair explicitly. The text-only provider cannot enforce a monetary ceiling: a numeric `costMicros` blocks its use; only an operator-authorized uncapped policy (`null`) with no mandatory monetary/token ceilings can use that transport. Never relax required limits. Use a reviewed metered adapter if such ceilings are required. The live target is the private root `nightguard-ai` package only. Reproduce the existing version-policy failure in offline Docker before dispatch. The broker stages only a fixed private flag and a null/invalid version marker; scripts, dependency text and source paths do not go to the model. The scanner, by contrast, would receive the full reconstructed root manifest. Review all its contents and the exact digest before considering a separate upload grant. Independent scanner, gate and signed-review steps above remain separate.

Capture `node --import tsx scripts/shift-cli.ts report UUID` and `node --import tsx scripts/shift-cli.ts report UUID markdown`, timestamps, chain head, linked mission reports and host resource observations. Verify meaningful work throughout, distinguish idle time, outages and duplicated observations, and reject insufficient runs. Do not count repeated fixture results or a process merely staying alive as live competition acceptance.

## Resource sampling

`node --import tsx scripts/soak.mjs` runs a short offline investigation/preparation sample. `node --max-old-space-size=384 --import tsx scripts/soak.mjs 481 60000` schedules about eight hours. Run serially on an idle host. The temporary journal is capped at 8 MiB and removed; retain the JSON result separately. Exit 2 indicates a pressure stop (below 1 GiB available memory or journal cap), not acceptance. This measures the fixture process only; record host, Docker VM, ledger growth and real workload pressure separately before overnight sign-off.
