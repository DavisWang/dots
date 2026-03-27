# Dots

Dots is a touch-first browser puzzle game built with `Vite + React + TypeScript`. The player connects matching colored dots on an `N x N` grid, cannot cross paths except on bridges, must avoid walls, and only wins when every pair is connected and every non-wall cell is covered.

## Local Commands

| Goal | Command |
| --- | --- |
| Start the local dev server | `npm run dev` |
| Run the test suite | `npm test` |
| Build the production bundle | `npm run build` |
| Preview the production bundle locally | `npm run preview` |
| Regenerate solution review artifacts | `npm run export:solutions` |

## Current Scope

| Area | Current behavior |
| --- | --- |
| Screens | `Title`, `How To Play`, `Level Select`, `Level` |
| Content | `20` deterministic shipped levels |
| Review artifacts | `levels-solutions/` PNGs + markdown index + CSV review sheet |
| Progress | Browser-local unlock/completion state via `localStorage` |
| Mechanics | Matching paths, walls, bridges, newest-path-wins invalidation, full-coverage win rule |
| Audio | Lightweight drag/connect SFX scaffolding |
| Deployment | GitHub Pages via GitHub Actions |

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

- The shipped level set is deterministic. `generateLevels()` always returns the same `20` validated levels.
- Bridges are only allowed when both axes are actually used. The analyzer rejects partial bridge usage.
- Walls may create pressure and corridors, but they may not disconnect the playable grid into separate islands.
- Pair density now follows a wider grid-size band instead of `|N - M| <= 1`, so higher `N` boards can support meaningfully denser pair counts.
- The solution review loop is file-based: regenerate `levels-solutions/`, mark `interesting` / `notes` in [levels-solutions/review.csv](./levels-solutions/review.csv), and use that feedback to tune the generator.
- `npm run export:solutions` now rasterizes the real solved SVG board directly into PNGs, which avoids the blank browser-capture failure mode that can happen with file-based screenshots.
- The level select screen is intentionally minimal and scrollable so it scales to the full shipped set without adding extra UI text.
