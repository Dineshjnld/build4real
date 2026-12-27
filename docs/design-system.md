# Design system

Updated 2026-12-27. This records the current visual language and its limits. The system is implemented in CSS and native HTML; there is no shared component package or framework migration.

## Product direction

Build4Real uses a field-guide/workbench pattern. People should see a useful next task, its source and constraints, then act from the same context. Navigation stays compact, the current selection stays near its evidence, and the map has an equivalent list/search path. Agent activity is presented as steps and outcomes, not as a decorative chat transcript. The rationale and route guide are in [`prototype/Design-guide.md`](../prototype/Design-guide.md).

## Existing token layers

The current app has overlapping style layers that should be consolidated gradually, preserving each route's behavior:

| Layer | Current use | Main values |
| --- | --- | --- |
| `prototype/assets/commons.css` | Main product shell and shared workspace views, light and dark themes | Green/neutral brand. Light ink `#1b2722`, muted `#58645e`, line `#dce1da`, accent `#08634c`, soft `#e5f2eb`, surface `#fff`, background `#f6f7f2`. Dark ink `#f2f5ee`, muted `#b3c1b9`, line `#3e4b44`, accent `#95e1c2`, dark surface `#202b27`, background `#131c18`. |
| `prototype/assets/design.css` | Workbench primitives and selected interior route styles | 4px spacing scale (`--s1`…`--s6`), 6px base radius, Inter controls, blue accent `#154eeb`, named surface/ink/line/muted/success/warning/danger roles. |
| `prototype/assets/interface.css` | Older map/agent interface surfaces still used by some routes | Inter, blue accent `#2758ea`, 218px desktop rail, 9px control radius and 44px search control. |
| `prototype/assets/explore.css` | Discover landing and public exploration | Manrope and italic Instrument Serif, scoped green/neutral tokens, responsive city and listing controls. |
| `prototype/workspace.css` and legacy `prototype/style.css` | Standalone/older demo surfaces | Separate palettes and layouts. Do not add new product UI here without confirming the route still uses it. |

Light/dark selection is represented on the body with `data-theme`; the main theme is a local display preference and is not sent as user data. New components should prefer scoped semantic tokens instead of hard-coded colors. The duplicate blue/green token vocabularies are a known cleanup target; a global token rename would risk contrast and route regressions.

## Typography, shape and interaction

- Main workbench controls use the bundled Inter variable font with system fallbacks. Explore uses bundled Manrope for UI and Instrument Serif for selected editorial emphasis. Headings use compact tracking; serif display type is reserved for a small number of introductions.
- The base spacing rhythm is 4px. Cards generally use 10–20px radii; routine fields and controls use smaller radii. Avoid nesting many bordered cards. Use a divider and aligned rows for dense lists.
- Body text and supporting text use separate ink/muted tokens. Status uses success, warning and danger roles; color is paired with a label or icon.
- Primary actions are filled and limited to the next consequential step. Secondary, destructive and navigation actions remain visually distinct. Confirm irreversible actions with operation-specific consequences.
- Interactive targets are commonly at least 40–44px high. Compact navigation and map controls can be smaller, so review touch usage in context rather than assuming every target meets the preferred size.
- Use native links for navigation, buttons for actions, labeled inputs, semantic headings, list structures and native dialogs where practical. Show visible `:focus-visible` outlines and keep a skip-to-content path.

## Responsive behavior and motion

Layouts use content-specific breakpoints around 960px, 768px, 700px and 430px. At narrow widths, controls wrap or move into disclosures, the city list remains usable without WebGL, and route content stacks. The checked route sweep covers 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440 and 1920px in earlier audit runs; latest regression runs cover 390px and 1366px across light/dark routes.

Decorative transitions and entry animations are gated by `prefers-reduced-motion: no-preference`; the globe and route travel also have reduced-motion behavior. Respect the user's OS setting, avoid blocking animation and retain functional state changes without motion.

## Accessibility and visual quality

- Automated axe/layout checks passed the recorded route/viewport sweeps with zero reported automated violations after targeted ARIA repairs.
- Contrast on map tiles, gradients and image backgrounds remains a manual-review candidate. Automated contrast results do not prove WCAG 2.2 AA across dynamic imagery or user-selected settings.
- Screen-reader review, high zoom, keyboard-only journeys, touch exploration and cross-browser Chromium/Firefox/WebKit verification remain incomplete.
- The design checks currently verify layout, overflow, control size, browser errors and automated accessibility across sampled states. They do not measure task success, clarity or user trust.

## Change guidance

1. Build on the current native HTML and ES modules; no blanket React/Tailwind migration is justified by current evidence.
2. Consolidate duplicate palettes and spacing values by route group, then verify light/dark screenshots and contrast before removing old rules.
3. Keep reduced motion and keyboard paths first-class. Pair every map/globe interaction with a list or text alternative.
4. Add motion only to show state, sequence or spatial relationship. Keep durations short, honor cancellation and do not animate controls needed during loading.
5. Verify at phone and desktop widths, in both themes, using the existing route checker plus manual review of map contrast and dialogs.

Use [`docs/implementation-progress.md`](implementation-progress.md) for the latest checks and known accessibility gaps.
