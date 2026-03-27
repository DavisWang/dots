# Level Generation

## Summary

The shipped content pipeline is deterministic and solution-first. Every level is built as a solved board first, then converted into the player-facing level definition and revalidated by the analyzer before it can ship.

## Pipeline

1. Enumerate candidate blueprints across:
   - `gridSize` from `3` to `8`
   - internal bridge positions
   - bridge orientation
   - pair targets within `|N - M| <= 1`
   - region traversal/layout seeds
   - wall budgets
2. Build the solved board:
   - one horizontal trunk path
   - one vertical trunk path
   - four surrounding regions tiled with non-overlapping paths
3. Trim some region endpoints into walls without breaking path continuity
4. Split each region path into final pair segments
5. Convert solved paths into endpoints and `LevelDefinition`
6. Run `analyzeLevel()` and reject invalid content
7. Deduplicate by solved-board signature
8. Sort by difficulty, sample across the full curve, and freeze the final `100` levels

## Hard Invariants

| Invariant | Enforcement |
| --- | --- |
| `gridSize >= 3` | Candidate enumeration |
| `pairCount >= 2` | Candidate enumeration |
| `|gridSize - pairCount| <= 1` | Candidate enumeration |
| Every playable cell is covered | Analyzer |
| Walls are never traversed | Analyzer |
| Bridges are used by exactly two orthogonal paths | Analyzer |
| Difficulty scores strictly increase in shipped order | Final level assembly |

## Why The Bridge Rule Is Hard Validation

The generator now treats bridge usage as a binary rule:

- valid: two paths cross the bridge on orthogonal axes
- invalid: unused bridge, partially used bridge, or same-axis overlap

That rule lives in the analyzer and tests so future content changes cannot silently ship cosmetic bridges that do not matter to gameplay.

## Difficulty Ordering

Difficulty scoring combines:

- grid size
- pair count
- wall count
- bridge usage
- occupied area
- total path turns
- endpoint Manhattan distance
- path length spread
- short-path count

The raw analyzer score is then forced into a strictly increasing shipped sequence so `level 1` through `level 100` are always sorted ascending.
