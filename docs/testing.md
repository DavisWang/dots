# Testing

## Commands

| Goal | Command |
| --- | --- |
| Full automated suite | `npm test` |
| Production build validation | `npm run build` |
| Regenerate review screenshots | `npm run export:solutions` |

## Test Coverage

| File | Coverage |
| --- | --- |
| [src/test/game.test.ts](../src/test/game.test.ts) | Runtime movement rules, bridge legality, wall behavior, generator validity, difficulty ordering |
| [src/test/app.test.tsx](../src/test/app.test.tsx) | Title/start flow, level locking, scrollable level select presence, reset/menu flow, auto-advance |
| [src/test/board.test.tsx](../src/test/board.test.tsx) | Path rendering regressions, adjacent-dot visibility, glow layering, bridge visuals |
| [src/test/solution-export.test.tsx](../src/test/solution-export.test.tsx) | Solved-session export helpers, review artifact generation, solution render mode |
| [src/test/export-solutions-script.test.ts](../src/test/export-solutions-script.test.ts) | PNG export smoke test, index/review file emission, non-blank image validation |

## Regression Priorities

- Short adjacent paths must remain visible
- Paths must look visually connected to endpoints
- Bridges must render correctly with zero, one, or two crossing layers
- Generator output must stay deterministic
- Every bridge present in content must be fully used
- Walls may not split the playable board into disconnected regions
- Full wall-divider lines must not come back
- Later levels should bias toward higher necessary-turn counts, not just raw bends
- Level select must scale to the shipped level set without losing the `main menu` action
- The screenshot review pipeline must keep producing `20` PNGs plus the review index files
- Export verification must inspect PNG content, not just file existence, so blank white artifacts are caught

## Manual Checks

| Scenario | What to verify |
| --- | --- |
| Mobile-width board | Touch targets remain usable on higher `N` levels |
| Level completion | Winning advances to the next level automatically |
| Progress reload | Refresh preserves unlock state and last played level |
| GitHub Pages build | Asset paths resolve under `/dots/` |
| Solution review export | `levels-solutions/` contains `20` non-blank PNGs, `index.md`, and `review.csv` |
