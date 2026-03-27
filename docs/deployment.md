# Deployment

## Target

GitHub Pages for `https://github.com/DavisWang/dots`, deployed from `main` through GitHub Actions.

## Files

| File | Purpose |
| --- | --- |
| [vite.config.ts](../vite.config.ts) | Uses `/dots/` as the production base path |
| [.github/workflows/deploy-pages.yml](../.github/workflows/deploy-pages.yml) | Tests, builds, uploads, and deploys the Pages artifact |

## One-Time Repo Setup

1. Push this project to the `main` branch of `DavisWang/dots`
2. Ensure the workflow has permission to deploy Pages
3. The first successful run will enable GitHub Pages automatically through `actions/configure-pages`

## Deploy Flow

| Step | Action |
| --- | --- |
| 1 | Push to `main` |
| 2 | Workflow runs `npm ci` |
| 3 | Workflow runs `npm test` |
| 4 | Workflow runs `npm run build` |
| 5 | Workflow uploads `dist/` and deploys to Pages |

## Local Validation Before Push

- `npm test`
- `npm run build`

If those pass locally, the workflow should be exercising the same core path in CI.
