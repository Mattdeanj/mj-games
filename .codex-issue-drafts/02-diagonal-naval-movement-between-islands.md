# Allow diagonal naval movement through island corners

## Summary
Ships cannot currently move diagonally between two diagonally touching islands. This creates accidental landlocks and prevents navigating channels that should be traversable.

## Problem
The movement system only explores orthogonal steps. When two islands meet at a corner, ships cannot pass through the diagonal gap even though the target tile is water and should be reachable. This can fully trap islands behind corner geometry.

## Desired rule
Naval units should be able to move diagonally from one water tile to another water tile, including when the diagonal path passes between two island tiles that touch only at a corner.

## Clarifications
- This change applies to water-capable units only.
- A move may end only on terrain allowed for that unit.
- Moving diagonally between corner-touching islands is explicitly legal.
- This should not allow ships to move onto island tiles.
- Distance cost for a diagonal step should be defined consistently with the rest of the movement system.

## Recommendation
Treat each diagonal step as costing 1 movement point. That keeps pathfinding simple, avoids surprising reductions in movement range, and matches the intent of opening blocked channels rather than adding a more complex geometry model.

## Proposed implementation
- Extend move generation in `shared/movement.js` to consider diagonal neighbors in addition to orthogonal neighbors for units that can occupy water.
- Ensure diagonal destinations still respect tile occupancy, stack limits, and terrain rules.
- Confirm BFS/pathfinding uses the updated neighbor set so multi-step diagonal routes are available.

## Acceptance criteria
- A destroyer can move diagonally from one water tile to another when two islands touch at the corner between them.
- Ships remain unable to move onto island tiles.
- Existing orthogonal movement still works.
- Aircraft behavior is unchanged except where it already relies on the same shared move-generation code.
- Movement range remains predictable and documented for diagonal steps.

## Test coverage
- Add a test where a ship is blocked today by two corner-touching islands and can move through after the fix.
- Add a regression test proving water units still cannot enter island tiles.
- Add a regression test for normal orthogonal movement.

## Relevant code
- `shared/movement.js`
- `server/gameEngine.ts`
- `server/tests/phase1.test.ts`
