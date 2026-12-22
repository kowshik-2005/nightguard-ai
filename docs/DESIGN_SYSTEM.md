# NightGuard design system

The shield in `frontend/public/mark.svg` combines an angular N and a four-point night star. It is the original scalable favicon, workspace mark and application icon. The cutout stays dark on both light and dark backgrounds. Use the full NightGuard AI wordmark for first contact; never recolor verification states for decoration. Voice: concrete verb, scope, result, next safe action. “You sleep. We engineer.” is the promise; “Discover tomorrow’s bugs tonight.” introduces the product, not a guarantee of prediction.

## Instrument marks and motion

`Sigil.tsx` draws fourteen original 32-unit, 1.85-stroke symbols. Use Lucide for actions; use these marks for product concepts. The Loop is a joined hexagon. Horizon, split path, folded document, double helix and frequency trace identify Predict, Compete, Prove, Immunize and Evolve. Return arrows, recorder, contract, replay clock and trust seal identify their respective evidence surfaces. Investigator, Repair and Guardian use the same glyph on the public architecture and in the graph. The existing shield remains the favicon and primary wordmark. Marks are decorative alongside visible labels, not stand-alone status announcements.

Motion handles navigation, inspector and selection feedback. Only recorded running state may pulse a role mark; handoffs use the existing bounded event pulse. Avoid animating sidebar or chart layout on a loop. MotionConfig follows the user preference; CSS transitions are gated by reduced motion. The public orbit is illustrative. The split control appears above 1040px, supports drag, arrows, Home/End, Enter and double-click reset. Smaller widths stack panes. Keep the focus outline on the grip so it does not look like an evidentiary border.

## Graph interaction

The flagship shell uses `desk.css`: full-width operational surfaces, 232px desktop navigation, 27–39px page titles, 14px navigation, 10px workspace radii, 160ms control feedback and a responsive inset. The linked emerald rail means navigation, not successful verification. Passport borders reinforce text labels; Trust distinguishes policy configuration from observations. The mobile menu avoids animated geometry.

Below 435 px of canvas width the three roles and human review stack vertically. Otherwise Agent Studio folds the route around the inspector; compact Live uses a row from 790 px. Select a role to inspect it without starting work. Fit view restores all four stations after zoom or pan. Direction and handoff labels remain visible without animation; only recorded activity may animate an edge.

## Tokens and components

- Obsidian `#090B10` canvas, graphite `#12171E` panels, `#29313C` separators, platinum `#F1F5F9` text and `#A4AFBD` secondary text. Emerald `#34D399` anchors controls. Light green indicates a recorded positive state, amber a review boundary, red a refusal and slate-blue an observation. Always pair color with text. A green operation receipt does not attest a verified mission.
- Locally bundled Geist Variable for headings, body and controls; Geist Mono Variable for IDs, timestamps and metrics. Workspace heading 25–34 px; panel 18; body 14; compact labels 11–13. Keep hashes wrappable and preserve full digests in evidence views.
- Base rhythm 4 px; common gaps 8, 12, 16, 24 and 32. Panels 12 px radius, buttons 7 px, indicators 5 px. Elevation is reserved for dialogs and pairing. Icons usually 16–20 px. Keyboard focus uses a 2 px high-contrast mint outline. Controls use accessible names and visible state labels.
- Shell changes at 1100, 860 and 570 px. Navigation collapses to icons then moves into a Radix dialog. Single-column secondary panels, compact history rows, vertical React Flow layout and inline code comparison keep phone widths usable.
- `src/ui.tsx` holds project-owned shadcn-style Slot/CVA buttons, Radix dialogs and tooltips, evidence fields, status, skeleton, notice, JSON disclosure and downloads. Native form controls and Radix tabs preserve keyboard behavior. Announce outcomes inline rather than transient-only success. No shared toast queue or general-purpose drawer library is required for current actions.
- Typical transitions 160–180 ms with transform/opacity. Route motion follows reduced-motion preferences; CSS disables animated content when requested. Orbit motion is product storytelling. Flow pulses require newly observed handoffs. Benchmark bars compare local workloads, not money. Never animate a missing receipt into existence.

Check future changes with keyboard-only navigation, 200% zoom, forced colors, reduced motion, a screen reader and the responsive suite in [testing](FRONTEND_TESTING.md). Automated checks alone do not establish WCAG conformance.
