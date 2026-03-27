# Level Generation

## Summary

The shipped content pipeline is deterministic and solution-first. Every level is built as a solved board first, then converted into the player-facing level definition and revalidated by the analyzer before it can ship.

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
7. Select the shipped `20` levels by deterministic family slots and strictly increasing shipped difficulty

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
| Difficulty scores strictly increase in shipped order | Final level assembly |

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

The raw analyzer score is then forced into a strictly increasing shipped sequence so `level 1` through `level 20` are always sorted ascending.

## Review Artifacts

`npm run export:solutions` regenerates:

- `levels-solutions/level-01.png` through `levels-solutions/level-20.png`
- `levels-solutions/index.md`
- `levels-solutions/review.csv`

The PNGs are rendered from the real SVG board component with a solved session state. The CSV is the review surface for marking levels as interesting or not interesting before the next tuning pass.

The export pipeline rasterizes the SVG directly instead of taking browser screenshots. That keeps the artifacts deterministic and avoids blank white image failures caused by flaky page-capture timing.
