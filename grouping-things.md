Options for multi-unit tiles later:

- Keep individual chips. Simplest to build and easiest for direct clicking, but crowded stacks get messy fast.
- Group with a count badge. Show a few units plus `+N`. Keeps the board cleaner, but needs a second step to choose a specific unit.
- Group by type. Render something like `PL x3` or `CV AP HE`. Best for readability on dense tiles, but a little less immediately clickable.
- Tile-first selection. First click selects the tile, then a small unit picker appears. This works well with grouped rendering and scales cleanly.
- Hybrid approach. Show individual chips for small stacks and switch to grouped display only when a tile gets crowded. This is usually the best balance.

My recommendation is the hybrid approach later: keep direct chips when there are only a few units, then collapse into a grouped stack UI when needed.
