# Dots Build Todo

- [x] Replace the blank-prone browser screenshot step in `export:solutions` with deterministic SVG-to-PNG rasterization
- [x] Add a regression test that proves exported solution PNGs are not blank white images
- [x] Refresh docs and lessons so the solution review pipeline reflects the new rasterization path
- [x] Replace the single-template quadrant generator with family-based deterministic generation
- [x] Reduce the shipped content set from `100` levels to `20` levels
- [x] Add clean, wall-led, single-bridge, and multi-bridge families with mixed early pacing
- [x] Keep the bridge rule hard: every emitted bridge is fully crossed by two orthogonal paths
- [x] Retune wall generation so walls shape routes without disconnecting the playable grid
- [x] Relax the old tight `N/M` coupling into a wider proportional band
- [x] Bias difficulty toward longer paths and necessary turns instead of raw bend count
- [x] Add a solution review export pipeline with `20` PNGs plus markdown/CSV index artifacts
- [x] Update automated tests for the new pair-density bands, connected-wall rule, necessary-turn scoring, and solution export helpers
- [x] Refresh docs so the generator rules and review workflow match the current repo
- [x] Verify with `npm test`, `npm run build`, and `npm run export:solutions`

## Review

- Swapped the solution export pipeline away from browser screenshots and into direct SVG rasterization so the generated PNGs are deterministic and no longer come out as blank white captures.
- Added a smoke test that renders a solved level PNG into a temp directory and inspects the image pixels to prove the export is not an all-white artifact.
- Updated the export docs and lessons so future changes verify image content, not just file existence.
- Retuned the `20`-level deterministic generator so walls no longer partition the board, pair density follows a wider grid-size band, and higher-interest routed candidates beat repetitive straight-strip layouts.
- Added analyzer-backed necessary-turn metrics and used them in selection, especially for later bridge-heavy content.
- Added `npm run export:solutions`, which renders the real SVG board into `levels-solutions/` PNGs and generates the markdown/CSV review artifacts used for screenshot-first level review.
- Refreshed tests, docs, and lessons so the repo now describes the connected-wall rule, the wider pair bands, and the solution-review workflow.
