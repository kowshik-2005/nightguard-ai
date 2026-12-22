# M0 / M1 verification record

Local Windows checkout only. This supersedes the initial dependency and network observations in ARCHITECTURE.md. No release or agent implementation.

## Baseline

- Host Node 26.15.0, npm 11.21.3. Use Node >=22.18.0 and `npm.cmd ci` with the lockfile. PowerShell blocked the npm script shim here; the Windows command shim worked. `npm.cmd ci --offline --no-audit --no-fund` installed 10 packages from cache. npm warned about esbuild 0.28.2 postinstall approval; no policy override. No registry vulnerability assessment performed.
- Root Core upgraded from 1.4.0 to the SDK's required 1.4.2. SDK and Memory pinned to 1.4.2. `npm.cmd ls` showed deduplication. `npm.cmd test` passed 4/4: package imports and lockfile, checkpoint serialization and resume with a fresh runner, private Git exclusions, and rejection of unsafe policy changes. The initial checkpoint fixture lacked a workflow name and failed validation; fixed the fixture, not the validator. This tests a minimal workflow, not crash recovery of external effects.
- `npm.cmd run typecheck`, `npm.cmd run validate`, `omega.cmd workflow validate omega.workflow.json --json` and `npm.cmd start` passed. Echo returned `Echo: hello from nightguard-ai`. The local npm dependency tree does not install an Omega CLI binary; validation used separately installed `omega.cmd` 1.4.0 on PATH. Reproduce with that CLI version; do not infer CLI parity from library versions.
- Agent and blueprint eval/simulation references now point at root suites. The generated example optimization plan is not provided; optimization, eval, simulation and release were not run. Framework check initially found two fingerprints stale after policy edits. Updated the agent and workflow references to the computed fingerprints; `omega.cmd framework check .omega/framework/nightguard-ai/omega.framework.json --json` then exited 0.
- `.agents/` and `.tirion/` were empty at inspection. Both are now excluded. No tracked ignored files reported. Keep first-run and framework exceptions reference-only and review before publishing. Git ignore is not filesystem access control.

## Sandbox policy

All five sandbox copies require Docker, network none, no inherited environment, a dedicated `.omega/workspace` root and only Node on the executable list. `npm start` checks the exact policy before Echo. This does not make arbitrary Node input safe. No untrusted commands should be enabled; the generated tools remain stubs. Direct Omega CLI runs do not invoke the npm policy check.

Docker image inspection required separate permission for the Docker Desktop pipe. The local `omega-agent-sandbox:latest` resolved to `sha256:dba9e3fa8d514fdf0a1613121153c664921c1afc95027e234d1f89f7b266a3ec`, configured user `node`. The policy pins this local image ID, not a registry manifest. A rebuild from the floating base tag may differ: review the new image, update the approved ID and all copies, refresh framework fingerprints and repeat checks. Never substitute `latest` on lookup failure.

### Runtime evidence and limits

`node --test scripts/docker.test.mjs` (also exposed as `npm.cmd run test:docker`) passed 1/1 with approved local Docker Desktop access. Omega Core 1.4.2 `DockerSandbox.run` rejected the initial inline JavaScript via its command guard. The revised test stages fixed script files in a fresh repository-local scratch directory; no allowlist exception. Final live test took 9.9 seconds excluding runner startup.

- Container Node v22.24.0, UID 1000, no effective capabilities, no new privileges, read-only root; write rejected in `/home/node`, successful in scratch. The only bind destination was `/workspace`. No Docker socket, common host mounts, repository metadata or synthetic host canary visible. Environment checks inspect key names only, not real credential values.
- Live inspection confirmed the pinned image, network `none`, not privileged and read-only root. Only loopback was present. Loopback TCP succeeded; direct documentation IP, Docker host gateway and DNS probes failed. These are local negative checks with a loopback control, not proof of a reachable external endpoint or protection against a compromised daemon.
- Verified 512 MiB, one CPU and 256 PIDs via cgroup v2. Omega timed out the second container and Docker confirmed its ID was gone. Memory and CPU limits are explicit constructor options on the tested path, not guarantees for arbitrary CLI invocations. Require the same fresh mount and options in future tool implementations. No real source tree or credentials mounted. Serial testing only; no full overnight load benchmark.
- `npm.cmd run check:scaffold` exited 1 on the existing `tools.ts` and `omega.capabilities.json` markers. Release remains blocked until M2. No bypass, tool replacement, specialized agents or release records.
