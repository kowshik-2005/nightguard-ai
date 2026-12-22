# Contributing to NightGuard AI

The V3 competition candidate is frozen. Report reproducible release blockers; defer features and UI changes. Use [private reporting](SECURITY.md) for security concerns. Do not contribute employer material, third-party assets without rights, credentials or real mission data.

1. Start from a clean branch in an isolated development checkout. Follow the [quickstart](README.md#quickstart). Keep `omega.agent.json` authoritative; never edit execution receipts to make a check pass.
2. Describe the failing invariant and add a minimal regression using the nearest test’s conventions. Distinguish local fixtures from hosted evidence. Keep the change narrow and document effects on stored evidence.
3. Run `npm.cmd run typecheck` and relevant tests, then `npm.cmd test` serially. For frontend changes run `npm.cmd --prefix frontend run typecheck`, `npm.cmd --prefix frontend test` and `npm.cmd --prefix frontend run build`. For isolation changes use an approved verifier and [runtime gates](docs/WORKERS.md). Stop on pressure or missing prerequisites; report unrun checks.
4. Review the diff for sensitive material and unrelated files. Include revision, reproduction, before/after evidence, attribution and limitations. Contributions must be yours to submit under [Apache-2.0](LICENSE). No PR authorizes paid requests, scanner uploads, deployment or merge.
