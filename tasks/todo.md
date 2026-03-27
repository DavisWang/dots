# Dots Build Todo

- [x] Expand the shipped content pipeline from `5` levels to `100` deterministic validated levels
- [x] Keep progression behavior intact while scaling level select to `100` rows
- [x] Make the level select screen a contained scrollable panel
- [x] Prepare Vite/GitHub Actions config for GitHub Pages deployment at `/dots/`
- [x] Add repo documentation: `README.md`, architecture, gameplay, generator, testing, deployment, contributing
- [x] Add code comments/TSDoc to the non-obvious gameplay, generation, solver, storage, audio, and board rendering modules
- [x] Update automated tests for level count, determinism, locking, scrolling, and auto-advance
- [x] Verify with `npm test` and `npm run build`

## Review

- Replaced the static 5-level blueprint list with a deterministic solution-first candidate pipeline that emits `100` validated levels and keeps difficulty strictly increasing.
- Kept the app-level interfaces stable while updating the level select UI to scale to `100` entries through an internal scroll region.
- Added GitHub Pages deployment prep through a production Vite base path and a GitHub Actions Pages workflow.
- Added repo-facing documentation and module comments so future changes to rules, visuals, content, or deployment have a clear starting point.
