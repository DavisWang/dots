# Architecture

## Overview

Dots is a single-page React app with three UI states and a small game-core layer. The code is intentionally split so content generation, runtime move validation, rendering, persistence, and tests can evolve independently.

## Module Map

| Module | Responsibility |
| --- | --- |
| [src/App.tsx](../src/App.tsx) | Screen flow, progress state, level opening, reset/menu actions, auto-advance |
| [src/components/Board.tsx](../src/components/Board.tsx) | SVG board rendering, bridge layering, endpoint/path visuals, pointer hit targets |
| [src/game/session.ts](../src/game/session.ts) | Runtime move validation, conflict resolution, win checks |
| [src/game/levels.ts](../src/game/levels.ts) | Deterministic solution-first level generation and ordering |
| [src/game/solver.ts](../src/game/solver.ts) | Content validation, bridge rule enforcement, difficulty scoring |
| [src/game/storage.ts](../src/game/storage.ts) | Browser-local progress persistence |
| [src/game/audio.ts](../src/game/audio.ts) | Lightweight Web Audio SFX hooks |

## Data Flow

1. `generateLevels()` builds the deterministic shipped level set.
2. `App` loads local progress and chooses the next screen/level.
3. `Board` emits pointer events as cell coordinates.
4. `session.ts` accepts those coordinates and returns the next legal game state.
5. `checkWin()` determines whether the current level is complete.
6. `App` persists progress and auto-advances when a level is beaten.

## Design Choices

| Decision | Why |
| --- | --- |
| Solution-first content generation | Guarantees shipped levels are solvable before they reach the UI |
| SVG board | Precise geometry for cells, bridges, paths, and touch hit regions |
| Internal screen state instead of routing | The app is a contained game flow, not a URL-driven site |
| Browser-local persistence | Matches v1 scope and keeps deploy complexity low |
| Analyzer-backed content shipping | Generator rules become hard validation rules, not soft conventions |
