# M2 — SDK tools and verification record

This supersedes the placeholder-tool and unenforced-guardrail status in the original architecture and M0/M1 baseline for the SDK path. The host creates a fresh `createTools()` per run and passes its `tools` and `guardrailChecks` to `OmegaRuntime`. Do not reuse a registry across missions. `npm start` runs Echo, not an autonomous maintenance job.

## Contracts

| Tool | Accepted request and limits |
|---|---|
| `terminal_list` | `path` is `.`, `scratch` or `artifacts`; optional integer `cursor` and `limit` (1–32). Stable sorted logical entries, not a recursive OS listing. |
| `terminal_read` | Exact logical `path`, optional character `offset` and `limit` (1–4096). Reads at most 64 KiB plus one overflow byte, strict UTF-8, whole-file screening before slicing, SHA-256. |
| `terminal_write` | `path`, `text` up to 16 KiB, `prior` equal to `absent` or current SHA-256. Only a single lowercase filename under `scratch/` or `artifacts/` with txt, md, json or mjs extension. Up to 64 run files. Requires a trusted host callback authorizing path, prior, digest and byte count. Default denies. Same-volume temporary file, flush, recheck and rename. |
| `terminal_exec` | `path` plus `check`: `json` parses JSON, `syntax` uses Node syntax-only checking on mjs, `text` checks nonempty txt/md. No user argv, shell, environment, cwd or timeout. Only a fixed success marker is accepted. Returns digest, check, image and exit status, not child logs. |

Read access is limited to package.json, omega.eval.json, omega.simulation.json, quickstart.ts, README.md and current run files. Hidden files, unregistered artifacts and arbitrary source directories are not browsable. A fresh `.omega/workspace/m2-*` directory is created on approved write; retain it privately. The host owns retention. No source editing or cross-run recovery. Identity checks reject links, hardlinked files, unexpected replacements and directory swaps across approval. This assumes trusted host ownership of the workspace: Node path checks are not a kernel-level guarantee against simultaneous hostile mutation. Pattern screening is not a universal secret detector; do not stage secrets.

Both effectful tools request Omega approval. The write callback is an additional independent gate, not an agent argument. Direct `ToolRegistry.execute` is a trusted host interface, not a user endpoint. The SDK guardrails block changed workspace identities and unfinished verification for writes; failed effects require a fresh scope. A read-only Echo run needs no check. These gates are not proof of repair, a test suite or merge authorization.

Each check creates a separate disposable mount containing only a fixed verifier and one screened input. Omega DockerSandbox uses the M1 pin, network none, 512 MiB, 1 CPU and 20 s command timeout. No host fallback. Use serial execution. No new dependencies.

## Actual local verification

- `npm.cmd test`: 11/11 passed (8.4 s). The first restricted run hit EPERM creating the synthetic hardlink. Rechecked with one-time permission, including the junction-swap case. Mocked unavailable Docker, timeout and oversized output; no live daemon shutdown.
- `npm.cmd run test:docker`: 6/6 passed (22.6 s), including M1 live isolation, timeout and cleanup plus five registered checks. Node 22.24.0, UID 1000. Invalid JSON and JavaScript were rejected; a syntactically valid throwing module was checked without execution. The host permission covered fixture creation and local Docker access, not unrestricted agent commands.
- `npm.cmd run typecheck`, `npm.cmd run check:scaffold`, `npm.cmd start`, `npm.cmd run validate`, `omega.cmd workflow validate omega.workflow.json --json` and framework check exited 0. Framework initially reported two stale fingerprints after guardrail changes; synchronized both files and verified zero errors.
- CLI caveat: `omega validate` reports valid schema but four unresolved tools. Core's `project-capabilities.d.ts` documents that JSON tool declarations register preview stubs only. The manifest therefore contains reviewed skills and an empty tool list. Use the SDK registry; standalone `omega run` and Studio cannot run these handlers from JSON alone. The SDK registration test checks the actual spec names. No release, eval, simulation, specialized agents or remote integration tested here.
