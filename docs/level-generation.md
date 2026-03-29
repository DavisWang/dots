# Level Generation

## Summary

The shipped content pipeline is deterministic and solution-first. Every level is built as a solved board first, then converted into the player-facing level definition and revalidated by the analyzer before it can ship.

For runtime performance, the browser no longer executes that generator on first load. The generator now runs offline, and the shipped app reads the checked-in artifact in [src/game/shipped-levels.ts](../src/game/shipped-levels.ts).

## Campaign Assembly

The shipped campaign is assembled from three content sources:

| Source | Range | Notes |
| --- | --- | --- |
| `tutorial` | `1-10` | Fixed onboarding boards; only levels `1`, `5`, and `8` carry tutorial labels |
| `legacy` | selective slots inside `50-100` | Preserved boards from the old `20`-level campaign; they no longer occupy the regenerated pacing-fix ranges `11-35` or `36-49` |
| `generated` | fills the rest of `11-100` | New deterministic boards selected for climb or plateau placement |

Post-tutorial ordering uses two policies:

| Range | Ordering |
| --- | --- |
| `11-50` | Strictly increasing `difficultyScore` |
| `51-100` | Plateau band near the level-50 peak, ordered for variety and interesting routing |

Within the climb, levels `11-35` and `36-49` are generated-only ranges. The pre-bridge climb is staged as `5x5` for `11-18`, `6x6` for `19-27`, and `7x7` for `28-35`, so the campaign interpolates from the level-10 tutorial into the heavier `8x8` jump at level `36`.

## Pipeline

1. Enumerate family-specific candidate blueprints across:
   - `clean`
   - `wall-led`
   - `single-bridge`
   - `multi-bridge`
2. For each family, build solved path coverage first:
   - optional fixed bridge-crossing trunk paths
   - optional contiguous wall chains that preserve one connected playable region
   - remaining regions/components filled with deterministic traversals
3. Split the solved traversals into final pair segments while preserving full coverage
4. Convert solved paths into endpoints and `LevelDefinition`
5. Run `analyzeLevel()` and reject invalid content
6. Deduplicate by exact solved-board signature and family/topology signature
7. Select the shipped `100`-level campaign:
   - authored tutorial boards for `1-10`
   - generated-only pacing-fix ranges at `11-35` and `36-49`
   - preserved legacy boards plus new generated boards for the remaining `50-100` slots
   - strict climb through `50`
   - plateau-band filler through `100`

## Hard Invariants

| Invariant | Enforcement |
| --- | --- |
| `gridSize >= 3` | Candidate enumeration |
| `pairCount >= 2` | Candidate enumeration |
| Pair count stays inside the configured `N -> M` band | Candidate enumeration |
| Every playable cell is covered | Analyzer |
| Walls are never traversed | Analyzer |
| Bridges are used by exactly two orthogonal paths | Analyzer |
| Walls do not disconnect the playable area | Analyzer |
| Full-width / full-height wall divider lines are rejected | Analyzer |
| Tutorial levels stay below main-campaign difficulty | Final level assembly |
| Levels `11-50` strictly increase in shipped difficulty | Final level assembly |
| Level `50` is the campaign peak | Final level assembly |
| Levels `51-100` stay inside the `90%-100%` plateau band | Final level assembly |

## Pair Density Bands

| Grid size `N` | Allowed pair counts `M` |
| --- | --- |
| `3` | `2-3` |
| `4` | `2-5` |
| `5` | `3-6` |
| `6` | `4-8` |
| `7` | `5-9` |
| `8` | `6-10` |

## Why The Bridge Rule Is Hard Validation

The generator now treats bridge usage as a binary rule:

- valid: two paths cross the bridge on orthogonal axes
- invalid: unused bridge, partially used bridge, or same-axis overlap

That rule lives in the analyzer and tests so future content changes cannot silently ship cosmetic bridges that do not matter to gameplay.

## Difficulty Ordering

Difficulty scoring combines:

- grid size
- pair count
- meaningful wall-chain size
- bridge usage
- multi-bridge bonus
- occupied area
- total path turns
- `necessaryTurns`
- `necessaryTurnRatio`
- bridge paths with `2+` necessary turns outside the bridge crossing
- average path length
- longest path length
- non-straight path count
- endpoint Manhattan distance
- path length spread
- short-path count
- space-filling turn penalty

The raw analyzer score is then used in two ways:

- tutorial levels are forced into a low introductory band
- `11-50` are forced into a strictly increasing climb
- `51-100` are clamped into a high plateau band near the level-50 peak

That keeps the first `50` levels as the real difficulty climb while letting `51-100` act as additional hard content rather than a second hidden ramp.

## Review Artifacts

`npm run export:solutions` regenerates:

- `levels-solutions/level-001.png` through `levels-solutions/level-100.png`
- `levels-solutions/index.md`
- `levels-solutions/review.csv`

The PNGs are rendered from the real SVG board component with a solved session state. The CSV is the review surface for marking levels as interesting or not interesting before the next tuning pass.

The index and CSV also include:

- `section` (`tutorial`, `main`, `plateau`)
- `source` (`tutorial`, `legacy`, `generated`)

The export pipeline rasterizes the SVG directly instead of taking browser screenshots. That keeps the artifacts deterministic and avoids blank white image failures caused by flaky page-capture timing.

## Artifact Workflow

If generator logic changes:

1. run `npm run build:levels`
2. review the diff in [src/game/shipped-levels.ts](../src/game/shipped-levels.ts)
3. run `npm run export:solutions` if the shipped campaign changed
4. run `npm test`
