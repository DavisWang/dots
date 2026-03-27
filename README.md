# Dots

Dots is a touch-first browser puzzle game built with `Vite + React + TypeScript`. The player connects matching colored dots on an `N x N` grid, cannot cross paths except on bridges, must avoid walls, and only wins when every pair is connected and every non-wall cell is covered.

## Local Commands

| Goal | Command |
| --- | --- |
| Start the local dev server | `npm run dev` |
| Run the test suite | `npm test` |
| Build the production bundle | `npm run build` |
| Preview the production bundle locally | `npm run preview` |

## Current Scope

| Area | Current behavior |
| --- | --- |
| Screens | `Title`, `Level Select`, `Level` |
| Content | `100` deterministic shipped levels |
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

- The shipped level set is deterministic. `generateLevels()` always returns the same `100` validated levels.
- Bridges are only allowed when both axes are actually used. The analyzer rejects partial bridge usage.
- The level select screen is intentionally minimal and scrollable so it scales to `100` rows without adding extra UI text.
