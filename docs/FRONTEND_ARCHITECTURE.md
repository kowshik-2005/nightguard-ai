# Frontend architecture and trust boundaries

The isolated `frontend/` package owns React 19, strict TypeScript, Vite, Tailwind, local Geist assets, Radix primitives, React Router and tests. Install both lockfiles; do not replace root dependencies. `src/main.tsx` renders `/` without opening an API session. `App.tsx` lazy-loads the workspace and its routes. `workspace.tsx` keeps mission, pagination, schedule, stream and connection state in React context and TanStack Query; no separate persistent state library is needed. Refreshing or leaving the application requires re-pairing. `api.ts` validates paths and responses with `contracts.ts` and feature Zod schemas. A mismatched head or evidence digest withholds the combined projection.

| Route | Feature and source of truth |
| --- | --- |
| `/` | Public storytelling, selectable orbital sequence, labeled illustrative preview. No privileged fetch. |
| `/app` | Mission history and engineering contracts. `?contract=1` opens configuration. Explicit draft, versioned transitions and confirmation. Arming a schedule does not launch the operator worker. |
| `/app/agents` | React Flow role graph and review endpoint, stage status, role inspection, policy and handoff digest. |
| `/app/live` | Authenticated fetch SSE, paged flight catch-up, UTC timeline and selected schedule context. Cursor de-duplication, seal checks and a 300-event buffer. |
| `/app/repairs` | Manifest findings, hypotheses and evidence. Monaco loads only for a supplied version field or an explicitly requested illustrative example; never infer a full patch. |
| `/app/quality` | Repair Passport, JSON and Markdown, pending externally signed decisions and exact-head observation capture. |
| `/app/recovery` | Read-only replay, intervention, retries and receipt reuse. Circuit state is not exposed. |
| `/app/analytics` | Daily metrics, reviewed knowledge and recorded local benchmark JSON. Unknown provider billing remains unknown. |
| `/app/briefing` | UTC report and selected-shift report, health, provenance and exports. No inference of overnight acceptance from elapsed time. |

All screens share the five-step [Signature Intelligence Loop](MISSION_CONTROL.md). The surface is advisory: Predict shows observed findings, Compete never invents a second candidate, Prove shows the server classification, Immunize records a reviewed observation, Evolve shows the recommendation. There is no generalized repair, automatic merge or training operation.

The shared `Agents.tsx` canvas uses explicit station dimensions and handles. Role buttons receive pointer input independently of the pan surface. Fit view uses current node bounds directly; the test checks every station against the canvas after zoom in both graph routes.

## Flagship workspace

`App.tsx` keeps navigation, the mission switcher, command palette, access controls and current route in one shell. `Trust.tsx` reads the paired privilege, selected schedule, consistent passport and bounded events. It never requests credentials or dispatches actions. Open Workspace settings or the access badge; Quality also embeds the view. Runtime containment cannot be proven by a configuration label. Budget fields are optional and an absent limit is not a measured zero. The timeline filters the existing buffer; waterfall positions indicate observation times, not operation durations.

`Landing.tsx` uses deferred, bundled fixture screenshots for Agent Studio, Quality and Recovery. The public surface does not read the operational ledger. To regenerate only after reviewing the synthetic fixture routes, build, run `$env:NG_CAPTURE_PUBLIC='1'; npm.cmd run e2e -- -g 'fixture workspace (1440|390)'` inside frontend, remove the process override, review all six PNGs and rebuild. No change to the bridge asset allowlist is required.

## Bridge

`npm run local` from `frontend` serves the production build and creates the existing backend on separate ephemeral IPv4 loopback ports. `local.ts` changes to the repository root for ledger access. No public listen address, CORS exception or forwarded browser Authorization header. A random local pairing capability expires after eight hours or process exit; it stays in tab memory only. Treat it as sensitive. The server holds distinct random backend bearers, rejects cookies, cross-origin requests, unexpected Host and malformed paths, and forwards only the expected method, body metadata and server-side bearer. State changes require an explicit administrator launch, same-origin JSON, the server's existing authorization and exact evidence or schedule versions. Never paste a private signing key or service credential into the page. No proxy to arbitrary providers.

Read-only is the default. An administrator launch (`npm run local -- --admin`) makes **every holder of that process's pairing code** an administrator. Only use on a dedicated trusted workstation with private console access. Locking clears the current tab, not other holders; stop the process to revoke its code. Do not proxy, share or expose these listeners. `npm run dev` is a visual development server only. Never supply privileged values through `VITE_` variables or deploy the local bridge. A public deployment would need a separate static surface and an independently reviewed identity boundary.
