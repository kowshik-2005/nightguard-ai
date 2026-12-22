# M4/M5 — local integration record

## Current operator boundary

V3 correction: `tirion` binds the actual private root `package.json` and clean revision. A failing version assertion in the offline sandbox precedes the model call. The model receives only a fixed diagnosis and may propose a stable version; the host adds a missing `/version` or replaces an invalid one. The Guardian reruns the same suite on reconstructed bytes before scanner eligibility. Cloud verification repeats both runs. The fixture harness below remains separate. See [acceptance status](FINAL_ACCEPTANCE.md); no live result is claimed.

See [V1 progress](V1_PROGRESS.md) for current restrictions and [worker setup](WORKERS.md) for the new broker and one-shot scanner. The historical sections below do not describe the current live transport. The historical Docker launcher below remains the offline contract harness. The separate `tirion` target now uses a bounded, ephemeral Windows CLI with tools denied. Its real attempts failed; **do not retry**. No approved scan or release exists. `scripts/sonar-cloud.ts` implements read-only HTTPS lookups, refuses redirects and oversized responses, checks the REPORT task, selects the exact analysis and requires a matching candidate revision plus an OK gate with evaluated conditions. A missing revision or a response outside the first 100 entries fails closed. No uploads or live API requests were tested. The signed review interface requires a live proof, not fixture output.

## Trust boundary

`npm.cmd run mission -- start contract` uses a controlled manifest with an invalid version and a synthetic child, **not Tirion**. The child reads a structured prompt on stdin. `scripts/delegation.ts` verifies a zero exit, bounded plain output containing only a version proposal, no stderr, and an unchanged staging tree (names, modes, bytes, regular-file identity and link checks). The child cannot supply command arguments or source paths. A trusted adapter constructs a single JSON Patch replacement of `/version`; the Guardian reconstructs and checks the candidate and base hashes. The ledger stores the patch, image identity, origin and task ID rather than a raw prompt or terminal transcript.

The local CLI identified itself as `tirion 0.4.0.980+ed94bc524628`. Its `--help` and bundled external `reference/cli.md` (chunk `6688ea565c7f8c9f`) and `automate/headless-details.md` (`974fbfc517e9c367`) informed the contract. The separate `tirion` target requests `/usr/local/bin/tirion --prompt - --format text --prompt-permission-mode fail-on-ask --deny-tool '*' --timeout 60` inside a disposable, network-disabled Omega Docker sandbox, without shell expansion. The pinned Dockerfile does not install that binary. The Windows installation is not mounted. There is no fallback or provider access. Live use needs a separately reviewed image and isolated provider design. Do not loosen the offline policy or mount credentials. A live proposal cannot use the test gate.

Each mission permits one attempt, not automatic rework. The existing SQLite operation intent precedes delegation. A committed receipt is reused on resume. An interrupted operation without a receipt requires review rather than blind replay. No edits are applied to the working checkout.

## Verification

`npm.cmd run mission -- start proof` uses the same contract child. It runs identical trusted Node tests on base and candidate in separate 512 MiB, one-CPU offline containers. The baseline must fail the version assertion specifically, with the isolation/private check passing. The candidate must pass both tests with zero skips, cancellations or TODOs. No project scripts execute. The receipt binds test counts, output digest, image, suite, time and input digest. Raw TAP is not retained; hashes are not signatures.

The Sonar integration is a **reader contract**, not a live scanner or HTTP implementation. The submission reference is recorded before polling. The reader must bind its normalized gate result to the requested analysis ID. The poller checks the exact task and component, requires successful processing, rejects ignored conditions and accepts only OK for that analysis. Five polls and a 30-second maximum deadline bound the operation. Authentication errors, stalled reads, missing data and mismatches fail closed. The proof target supplies explicitly synthetic task and gate responses. Its result is `fixture_only`, never a verified live repair. `pending_approval` is a stop, not permission to merge.

Live activation still requires confirming the deployed server edition and APIs, an isolated project, permission to submit source, scanner and trusted authenticated reader, and an independently captured submission-to-candidate binding. Never infer a passing analysis from scanner exit or latest project status. The stored digest must be compared to an independently trusted reference for tamper verification. No authenticated decision or publication path exists.

## Local evidence

- Original scaffold check, TypeScript, workflow validation, agent schema validation and Echo exited 0. The existing standalone CLI warning about four SDK-only tools remains.
- M4 targeted suite: 10/10 passed. Full serial rerun: `npm.cmd test` 22/22 (44.6 s); `npm.cmd run test:docker` 22/22 (68.8 s). No failures or skips. One-time host permission was used for fixture hardlinks and the Docker Desktop pipe, not agent commands.
- Contract mission `4762a43f-147f-4d18-a28f-b62ba049baa5` resumed after the repair receipt with one repair intent. Patch SHA-256 `035c42eea079c55023b9008da8040398014ed9d2aa23a159901f561eb378da2d`. Tests rejected timeout, refusal, malformed/empty/oversized replies, additions, deletion and content modification.
- Proof fixture mission `ac9326f9-f3da-4aef-8c93-f14dd110ecd3`, manifest SHA-256 `eb4ce8fead38e8437b5f75347ac6579335e1219b7a65edf27486239b2e04d07a`. Baseline one failure in two tests; candidate two passes. Changing a digest, skipping tests, returning zero tests or relabeling fixture evidence invalidated verification.
- Use `npm.cmd run mission -- report UUID` to retrieve a local record. These IDs are not live SonarQube analysis or release references.
