# Flagship 2.0 — design plan and acceptance log

## D1 · Baseline and strategy

At normal zoom the old shell uses a 1520px ceiling, repeated equal-width panels, tiny secondary labels, a static mission ID, and a wide five-cell rail. The same stacked key/value rhythm makes review, investigation and executive reporting look interchangeable. The graph lacks identity and the live timeline has no filtering. Empty, waiting and disconnected surfaces need different instructions. Preserve the original shield, Geist pairing and orbital landing hero.

Design direction: a graphite instrument desk. Keep the selected mission in a persistent switcher, group navigation by workflow, make access and connection separate, and turn the five steps into a connected route map. Use full-width page-specific layouts: selected mission and receipt feed, canvas with role inspector, trace explorer with relative timestamps, IDE-style comparison, signed evidence document, read-only recovery history, measured analytics, editorial briefing. Prioritize one decision per screen. Use emerald for navigation, not a proxy for verification. Show unavailability rather than invented counters. On mobile stack inspectors after their source and preserve keyboard and touch access.

Constraints: existing validated API, bounded replay, browser pairing, fresh approvals, same-origin bridge and live gates are unchanged. Use only synthetic fixture captures for public previews. Compare Playwright default 100% zoom captures before/after, five widths, reduced motion, axe, real read-only bridge and offline states. Time-box implementation to one feature pass and evidence-driven QA corrections.

- [x] D1 Inspect baseline, API, tests, prior audit and design language
- [x] D2 Shell and tokens — `App.tsx`, `desk.css`, `Trust.tsx`, `contracts.ts`; mission switcher, permission inspector and connected step rail. #669 resolved the mobile menu link but timed out waiting for actionability; same original build passed isolated 390px rerun in 7.1s without timeout changes. No evidence establishing a deeper cause. Removed menu entrance transform to avoid moving click targets.
- [x] D3 Operations and agents — Mission, Agents, mission/agents styles; responsive canvas and role receipts.
- [x] D4 Trace and repair — Live, Timeline, Repair, Diff, workbench styles; filters and relative timestamps.
- [x] D5 Passport and recovery — fingerprint, review state, Trust & Security in both surfaces, operation history and read-only replay.
- [x] D6 Analytics and briefing — daily metrics, historical benchmark, executive and shift layouts. Initial integrated typecheck and build passed. Both npm audits reported zero.
- [x] D7 Landing and polish — preserved orbit; lazy screenshot gallery generated from synthetic 1440 and 390 browser states only. Backend regression subset: 24/24 plus root typecheck passed.
- [x] D8 Responsive and accessibility pass — all five widths; visual review prompted an illustrated empty state, loading bars, mission budget strip, distinct verdict borders and deferred public image loads.
- [x] D9 Regression and handoff — see [test evidence](FRONTEND_TESTING.md), [architecture](FRONTEND_ARCHITECTURE.md), [design tokens](DESIGN_SYSTEM.md), [launch](../README.md) and [external gates](ACCEPTANCE_MATRIX.md).

## D6 publication

[Morning Intelligence Report](MORNING_INTELLIGENCE.md) — interactive edition, journal and passport integrity, executive PDF, machine-readable exports, verification and genuine-shift runbook. Local acceptance only.

## Visual engineering follow-up

D2–D7 continued in place: `Sigil.tsx`, `instruments.css`, `features/Split.tsx`, App, ui, Landing, Trust, Agents, Timeline, Repair, Recovery, Quality, Contract, Analytics and Briefing. Mission Control consumes the shared navigation, status and rail. No dependency or backend changes. Motion 12.43.0 was already installed. Retain the Radix/React Router/Query/Zod stack and explicit CSS tokens. No second animation engine, 3D runtime, additional icon font or duplicate chart stack: SVG and Motion cover the required geometry and state changes. Use React Flow for orchestration, lazy Monaco for comparison, Recharts for benchmarks. The trace uses bounded rows with browser off-screen rendering deferral, not unbounded DOM growth or a new virtualization dependency.

D8–D9: `frontend/tests/workspace.spec.ts` preserves a second pre-change capture set under `screenshots/before-symbols/`. Review the same filenames without that prefix for the revised views. Verify grip focus, arrow reset, keyboard agent selection and command palette dismissal. `npm.cmd --prefix frontend run e2e` refreshes current captures. The public gallery contains synthetic screenshots from the preceding flagship pass, not streaming evidence.

## Handoff

The three interrupted feature assignments resumed with exclusive file scopes. D1 and the baseline capture harness survived. No backend, auth transport, provider or deployment changes. Settings and Quality share the same governance view. Forecasts, competitive live repairs and executable memory remain unavailable. A recorded observation cannot authorize a repair. Scope and credentials remain operator-controlled.

Local evidence: `frontend/screenshots/before/` versus `frontend/screenshots/`, same normal zoom, viewport height 940 for workspace fixtures. Compare `fixture-1440-0.png` through `fixture-1440-7.png` in route order. Live and replay interaction captures may be scrolled; use `trace-1440.png` for the top of the workstation. See `settings-390.png`, `settings-1440.png`, `showcase-390.png`, `fixture-diff-1440.png` and `fixture-chart-1440.png`. Captures are ignored local files, except the six explicitly generated synthetic preview assets under frontend/src. Never use a real ledger or pairing screen as a public preview.

Remaining review: manual assistive technology and multi-browser validation, large editor bundle, field performance and authorized live acceptance. The original release-plan and hardlink limitations remain. No live run started.
