# Architecture

## Overview

Dots is a single-page React app with three UI states and a small game-core layer. The code is intentionally split so content generation, runtime move validation, rendering, persistence, and tests can evolve independently.

## Module Map

| Module | Responsibility |
| --- | --- |
| [src/App.tsx](../src/App.tsx) | Screen flow, progress state, level opening, reset/menu actions, auto-advance |
| [src/components/Board.tsx](../src/components/Board.tsx) | SVG board rendering, bridge layering, endpoint/path visuals, pointer hit targets |
| [src/game/session.ts](../src/game/session.ts) | Runtime move validation, conflict resolution, win checks |
| [src/game/levels.ts](../src/game/levels.ts) | App-facing access to the shipped static campaign artifact |
| [src/game/shipped-levels.ts](../src/game/shipped-levels.ts) | Generated checked-in campaign data used by the browser build |
| [src/game/level-generator.ts](../src/game/level-generator.ts) | Deterministic solution-first generator used by tooling and sync tests |
| [src/game/solver.ts](../src/game/solver.ts) | Content validation, bridge rule enforcement, difficulty scoring |
| [src/game/storage.ts](../src/game/storage.ts) | Browser-local progress persistence |
| [src/game/audio.ts](../src/game/audio.ts) | Lightweight Web Audio SFX hooks |

## Data Flow

1. `generateLevels()` returns the precomputed shipped level set from `shipped-levels.ts`.
2. `App` loads local progress and chooses the next screen/level.
3. `Board` emits pointer events as cell coordinates.
4. `session.ts` accepts those coordinates and returns the next legal game state.
5. `checkWin()` determines whether the current level is complete.
6. `App` persists progress and auto-advances when a level is beaten.

Generator flow for tooling:

1. `level-generator.ts` builds the deterministic campaign offline.
2. `npm run build:levels` rewrites `shipped-levels.ts`.
3. The sync test compares the generated result against the shipped artifact.

## Design Choices

| Decision | Why |
| --- | --- |
| Solution-first content generation | Guarantees shipped levels are solvable before they reach the UI |
| SVG board | Precise geometry for cells, bridges, paths, and touch hit regions |
| Internal screen state instead of routing | The app is a contained game flow, not a URL-driven site |
| Browser-local persistence | Matches v1 scope and keeps deploy complexity low |
| Analyzer-backed content shipping | Generator rules become hard validation rules, not soft conventions |
