# Dots

Dots is a touch-first browser puzzle game built with `Vite + React + TypeScript`. The player connects matching colored dots on an `N x N` grid, cannot cross paths except on bridges, must avoid walls, and only wins when every pair is connected and every non-wall cell is covered.

## Local Commands

| Goal | Command |
| --- | --- |
| Start the local dev server | `npm run dev` |
| Regenerate the shipped campaign artifact | `npm run build:levels` |
| Run the test suite | `npm test` |
| Build the production bundle | `npm run build` |
| Preview the production bundle locally | `npm run preview` |
| Regenerate solution review artifacts | `npm run export:solutions` |

## Current Scope

| Area | Current behavior |
| --- | --- |
| Screens | `Title`, `How To Play`, `Level Select`, `Level` |
| Content | `100` deterministic shipped levels |
| Review artifacts | `levels-solutions/` PNGs + markdown index + CSV review sheet |
| Progress | Browser-local unlock/completion state via `localStorage` (`dots-progress-v2`) |
| Mechanics | Matching paths, walls, bridges, newest-path-wins invalidation, full-coverage win rule |
| Audio | Lightweight drag/connect SFX scaffolding |
| Deployment | GitHub Pages via GitHub Actions |

## Campaign Structure

| Range | Role |
| --- | --- |
| `1-10` | Tutorial: easier onboarding boards with labels only on levels `1`, `5`, and `8` |
| `11-50` | Main climb: strictly increasing difficulty that reaches the campaign peak at `50` |
| `51-100` | Plateau: additional hard boards in a `90%-100%` peak-difficulty band, ordered for variety rather than further climb |

Within the main climb, the early post-tutorial ramp is intentionally staged as `5x5` on levels `11-18`, `6x6` on `19-27`, and `7x7` on `28-35`, before the `8x8` late climb starts at `36`.

## Documentation Map

| Doc | Purpose |
| --- | --- |
| [docs/architecture.md](./docs/architecture.md) | App structure, data flow, and core modules |
| [docs/gameplay.md](./docs/gameplay.md) | Implemented rules and screen behavior |
| [docs/level-generation.md](./docs/level-generation.md) | Solution-first generator, validation, and difficulty ordering |
| [docs/testing.md](./docs/testing.md) | Test coverage and regression priorities |
| [docs/deployment.md](./docs/deployment.md) | GitHub Pages workflow and one-time repo setup |
| [docs/contributing.md](./docs/contributing.md) | Guidance for content/rule/UI changes |

## Deployment

Production builds use the `/dots/` base path so the app can be served from `https://daviswang.github.io/dots/`. The workflow file at [.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml) runs tests, builds `dist/`, and deploys to GitHub Pages from `main`.

One-time repo setup:
1. Push this workspace into `https://github.com/DavisWang/dots`
2. Push to `main` or run the workflow manually
3. Ensure Pages is enabled for the repo with build type `workflow`

## Notes

- The shipped level set is deterministic. `generateLevels()` always returns the same `100` validated levels.
- The browser app now loads a precomputed shipped campaign artifact instead of running the full generator on first paint.
- The previous `20`-level campaign is preserved inside `11-100` as frozen legacy content. Those boards keep their geometry and solved routing, but they are renumbered into the new campaign.
- Bridges are only allowed when both axes are actually used. The analyzer rejects partial bridge usage.
- Walls may create pressure and corridors, but they may not disconnect the playable grid into separate islands.
- Pair density now follows a wider grid-size band instead of `|N - M| <= 1`, so higher `N` boards can support meaningfully denser pair counts.
- The solution review loop is file-based: regenerate `levels-solutions/`, mark `interesting` / `notes` in [levels-solutions/review.csv](./levels-solutions/review.csv), and use that feedback to tune the generator.
- If generator logic changes, run `npm run build:levels` so [src/game/shipped-levels.ts](./src/game/shipped-levels.ts) stays in sync with [src/game/level-generator.ts](./src/game/level-generator.ts).
- `npm run export:solutions` now rasterizes the real solved SVG board directly into PNGs, which avoids the blank browser-capture failure mode that can happen with file-based screenshots.
- The level select screen is intentionally minimal and scrollable so it scales to the full shipped set without adding extra UI text.
- Progress migrated to `dots-progress-v2`. Legacy progress preserves audio/music settings but intentionally resets unlock/completion state for the new campaign order.
