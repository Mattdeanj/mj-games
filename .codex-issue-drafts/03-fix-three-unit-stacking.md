# Fix stacking so three friendly units can reliably occupy one tile

## Summary
The configured stack limit is 3, but gameplay currently feels limited to 2 in at least some move and convoy flows. Friendly stacks should reliably support up to three units on the same tile.

## Problem
Players report that assembling three units on one tile is difficult or impossible. The rules already declare `maxUnitsPerTile = 3`, so the likely issue is inconsistent enforcement between:

- move validation
- convoy selection
- move submission from the client
- attack flow after stacking

## Desired rule
Any legal combination of up to 3 friendly units should be allowed to occupy the same tile, provided:

- the destination terrain is valid for all units in the group
- no enemy unit occupies the destination
- the resulting stack size does not exceed 3

## Clarifications
- This issue is about reliability and consistency, not increasing the cap above 3.
- The cap should apply after movement resolves.
- The same rule should hold whether units are moved individually into a stack or moved together as a convoy.

## Proposed implementation
- Audit stack-size checks in movement generation and server-side move validation.
- Audit client selection and payload construction for convoy moves to ensure 3-unit groups can be selected and submitted.
- Add end-to-end regression coverage for forming, moving, and keeping 3-unit stacks.

## Acceptance criteria
- A player can move a third friendly unit onto a tile already containing two friendly units when terrain rules allow it.
- A 3-unit convoy can be selected and moved as a group.
- A move that would create a 4-unit stack is rejected.
- Combat and counterattack resolution still work with 3-unit stacks.

## Test coverage
- Add a test for moving a third unit onto a 2-unit stack.
- Add a test for selecting and moving a 3-unit convoy.
- Add a test that 4 units on one tile are still rejected.

## Relevant code
- `shared/movement.js`
- `server/roomManager.ts`
- `server/tests/phase1.test.ts`
- `server/tests/phase3.test.ts`
