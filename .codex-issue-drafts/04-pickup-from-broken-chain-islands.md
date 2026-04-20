# Allow manual pickup of resources from islands on a broken supply chain

## Summary
Resources stranded on a broken chain island are not always collectible by a unit moving onto that island. Manual pickup should work regardless of whether the island is currently connected to the shipyard.

## Problem
The intended loop appears to be:

- connected islands auto-transfer to bank
- disconnected clusters stockpile on a "closest" island
- a unit can manually visit an island tile and pick up stored resources

In practice, players report being unable to pick up stranded materials from an island on a broken chain.

## Desired rule
If a friendly unit legally enters an island tile that currently has `storedResources > 0`, the unit should pick up those resources, even if that island is not connected to the shipyard this turn.

## Clarifications
- Pickup should depend on the unit entering the island tile, not on supply-chain connectivity.
- This should work for stockpile islands created by disconnected-cluster logic.
- If the design intends cargo capacity limits, that should be specified explicitly; otherwise current unlimited cargo behavior should remain unchanged.

## Investigation notes
`shared/movement.js` already attempts to transfer `island.storedResources` to a unit during post-move effects, so the bug may instead be caused by one of these:

- the wrong island in a broken cluster receives the stockpile
- movement onto the relevant island tile is blocked unexpectedly
- the client is showing stale state or stale labels
- resources are being cleared before pickup in some turn order

## Proposed implementation
- Reproduce the broken-chain scenario with an automated test.
- Fix whichever layer breaks the expected manual pickup flow.
- Add explicit regression coverage for picking up from a disconnected stockpile island.

## Acceptance criteria
- A unit can move onto a disconnected stockpile island and collect its stored resources.
- The island’s `storedResources` becomes 0 after pickup.
- The unit’s cargo increases by the collected amount.
- Connected-island automatic banking behavior still works.

## Test coverage
- Add a test that creates a broken chain, confirms stockpile placement, then moves a unit onto that island and verifies pickup.
- Add a regression test showing normal pickup from connected islands still works.

## Relevant code
- `shared/movement.js`
- `server/gameEngine.ts`
- `server/tests/phase3.test.ts`
