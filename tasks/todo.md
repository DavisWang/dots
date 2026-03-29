# Dots Build Todo

## Current Task

- [x] Regenerate main-campaign levels `11-35` so they no longer reuse preserved legacy boards
- [x] Interpolate pre-36 difficulty with larger `5x5` -> `6x6` -> `7x7` boards before the `8x8` jump at level `36`
- [x] Rebuild shipped levels and solution-review artifacts, then verify with tests

- [x] Expand the campaign from `20` to `100` levels with `1-10` tutorial, `11-50` climb, and `51-100` plateau structure
- [x] Freeze the current `20` boards as legacy content and re-rank them into the new `11-100` campaign
- [x] Add tutorial/main/plateau metadata plus tutorial labels on levels `1`, `5`, and `8`
- [x] Update selection logic so level `50` is the peak and levels `51-100` stay in a `90%-100%` plateau band
- [x] Reset campaign progression via a new storage key while preserving settings
- [x] Expand solution export and tests/docs from `20` to `100` levels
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

- Expanded the shipped campaign to `100` levels with a `10`-level tutorial front section, a real climb through level `50`, and a post-peak plateau through level `100`.
- Preserved the existing `20` boards as frozen legacy content and reinserted them into the new main campaign without changing their board geometry or solved routing.
- Added tutorial labels only on levels `1`, `5`, and `8`, plus progress migration that preserves settings but restarts campaign unlock state under the new ordering.
- Expanded the solution export pipeline, tests, and docs to cover the full `100`-level campaign and the new tutorial/main/plateau metadata.
- Split the heavy generator out of the browser path and now ship a checked-in static campaign artifact so the title screen no longer waits on full campaign generation.
- Regenerated the PNG-review problem ranges `11-24` and `36-49`, reserving those slots for generated content and restoring a stronger late-climb ramp before the level `50` peak.
- Extended that pacing fix through `11-35`, replacing the flat `4x4` stretch with an explicit `5x5` -> `6x6` -> `7x7` bridge into the `8x8` late climb at level `36`.
- Swapped the solution export pipeline away from browser screenshots and into direct SVG rasterization so the generated PNGs are deterministic and no longer come out as blank white captures.
- Added a smoke test that renders a solved level PNG into a temp directory and inspects the image pixels to prove the export is not an all-white artifact.
- Updated the export docs and lessons so future changes verify image content, not just file existence.
- Retuned the `20`-level deterministic generator so walls no longer partition the board, pair density follows a wider grid-size band, and higher-interest routed candidates beat repetitive straight-strip layouts.
- Added analyzer-backed necessary-turn metrics and used them in selection, especially for later bridge-heavy content.
- Added `npm run export:solutions`, which renders the real SVG board into `levels-solutions/` PNGs and generates the markdown/CSV review artifacts used for screenshot-first level review.
- Refreshed tests, docs, and lessons so the repo now describes the connected-wall rule, the wider pair bands, and the solution-review workflow.
