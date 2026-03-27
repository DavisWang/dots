# Lessons

- When a screen is specified in `Dots.md`, implement only the controls and text explicitly called for there. Do not add explanatory copy, status labels, metadata, or extra actions unless the spec requires them.
- On user correction, re-check the live UI against the source spec before polishing visuals. Missing required controls is a spec regression, not a styling issue.
- If the spec calls for a lock, render an actual lock icon in the UI rather than substituting text labels.
- Put generator-specific gameplay requirements in the analyzer/tests as hard validation rules so bridge behavior cannot regress through content changes.
- In path rendering, endpoint halo layers must not sit on top of the path. If they do, completed paths look visually disconnected even when the game state is correct.
- Test the visual case where two matching dots are directly adjacent. Short completed paths can disappear if endpoint layering or geometry hides the segment.
- Do not cache browser-local progress at module import time. Tests and real sessions both need `loadProgress()` to reflect current `localStorage` when the app initializes.
- When expanding deterministic content sets, test for count, naming, determinism, and strictly increasing difficulty together. It is easy to satisfy three of those and still ship a tie in the ordering.
- If a UI behavior depends on CSS layout rather than runtime state, add a stable test hook for the container and keep the assertion focused on presence/structure instead of brittle computed-style expectations.
- If a panel is supposed to scroll internally, constrain it with an explicit height, not just `min-height`. Otherwise desktop layouts can expand with content and never present a real scroll area.
- If a visual overlay like a bridge redraws the path above the main board layer, redraw the glow there too. A single full-path shimmer underlay gets occluded by the bridge artwork.
- If controls sit under a square board, reserve that space explicitly in the game-screen layout. Do not rely on the board shrinking "naturally" from max-height; that can let the board crowd or overlap the action row.
- Completion-only effects need completion-only render paths. If the glow is meant to appear only after a path connects, never reuse the active-path rendering stack for it.
- Very short completed paths need endpoint-aware completion glow. For adjacent dots, a center-to-center shimmer underlay can disappear unless the completed endpoints participate in the glow treatment.
- A blur underlay alone is not enough to make straight completed paths read as glowing. Use a separate completion aura layer so long straight paths and short straight paths both show the effect, not just corners.
- If path width is configurable, bridge crossing strokes must derive from that same base width. Hardcoded bridge widths drift visually as soon as the main path width changes.
