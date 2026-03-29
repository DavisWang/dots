# Contributing Notes

## Where To Change Things

| If you are changing... | Start here |
| --- | --- |
| Gameplay rules | [src/game/session.ts](../src/game/session.ts) |
| Generator behavior | [src/game/level-generator.ts](../src/game/level-generator.ts) |
| Shipped campaign artifact | [src/game/shipped-levels.ts](../src/game/shipped-levels.ts) |
| Validation rules | [src/game/solver.ts](../src/game/solver.ts) |
| Board visuals | [src/components/Board.tsx](../src/components/Board.tsx) and [src/styles.css](../src/styles.css) |
| Persistence | [src/game/storage.ts](../src/game/storage.ts) |
| App flow | [src/App.tsx](../src/App.tsx) |

## Change Rules

- Keep public game types stable unless the change truly needs a new runtime contract
- Put new generator constraints into the analyzer and tests, not just the generator
- If a visual bug was previously corrected by the user, add or preserve a regression test
- Keep the UI aligned to [Dots.md](../Dots.md); avoid adding copy or controls that are not specified there
- If generator logic changes, regenerate the shipped artifact with `npm run build:levels` before you finish

## Before You Finish

1. Run `npm test`
2. Run `npm run build`
3. Run `npm run build:levels` if the campaign generator changed
4. Update [tasks/lessons.md](../tasks/lessons.md) if the user corrected a mistake
5. Update [tasks/todo.md](../tasks/todo.md) with what changed and what was verified
