# Testing

## Commands

| Goal | Command |
| --- | --- |
| Full automated suite | `npm test` |
| Production build validation | `npm run build` |

## Test Coverage

| File | Coverage |
| --- | --- |
| [src/test/game.test.ts](../src/test/game.test.ts) | Runtime movement rules, bridge legality, wall behavior, generator validity, difficulty ordering |
| [src/test/app.test.tsx](../src/test/app.test.tsx) | Title/start flow, level locking, scrollable level select presence, reset/menu flow, auto-advance |
| [src/test/board.test.tsx](../src/test/board.test.tsx) | Path rendering regressions, adjacent-dot visibility, glow layering, bridge visuals |

## Regression Priorities

- Short adjacent paths must remain visible
- Paths must look visually connected to endpoints
- Bridges must render correctly with zero, one, or two crossing layers
- Generator output must stay deterministic
- Every bridge present in content must be fully used
- Level select must scale to `100` entries without losing the `main menu` action

## Manual Checks

| Scenario | What to verify |
| --- | --- |
| Mobile-width board | Touch targets remain usable on higher `N` levels |
| Level completion | Winning advances to the next level automatically |
| Progress reload | Refresh preserves unlock state and last played level |
| GitHub Pages build | Asset paths resolve under `/dots/` |
