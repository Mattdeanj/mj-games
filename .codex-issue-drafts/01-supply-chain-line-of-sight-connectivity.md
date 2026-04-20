# Expand supply-chain connectivity to unobstructed same-row / same-column islands

## Summary
Supply-chain routing currently only connects docked islands to the shipyard, or to each other, when they are immediately orthogonally adjacent. This breaks intended long straight-line logistics: islands that share the same row or column should count as connected as long as no island tile sits between them.

## Problem
Right now the resource network is built from direct orthogonal neighbors only. In practice that means:

- an island only ships resources if another captured island is touching it on the x or y axis
- a straight lane with open water between owned docked islands does not count as connected
- resources get stranded even when there is a visually clear uninterrupted route toward the shipyard

## Desired rule
Two nodes in the supply network are connected when all of the following are true:

- both nodes are valid logistics nodes for the same player
- the nodes are on the same row or the same column
- there is no island tile between them

Valid logistics nodes are:

- the player shipyard
- player-owned islands with docks

This should allow resources to flow:

- directly to the shipyard when there is an unobstructed same-row or same-column line
- through intermediate connected islands until they reach the shipyard

## Clarifications
- Water between two connected nodes does not break the connection.
- Any island tile between the two nodes blocks the connection, regardless of owner.
- Diagonal lines do not count.
- The rule should be symmetric for shipyard-to-island and island-to-island links.
- This issue is only about whether islands are considered connected to the shipyard network, not about animating or logging each intermediate transfer hop.
- If an island is connected to the shipyard by any chain of valid row/column line-of-sight links, all of its stored resources should bank normally during the resource phase.
- Existing disconnected-cluster stockpile behavior should still apply only when no valid network path to the shipyard exists.

## Proposed implementation
- Replace the current adjacency-only edge construction in `server/gameEngine.ts` supply-chain resolution with row/column visibility checks.
- Build graph edges between every pair of candidate nodes that share a row or column and have no intervening island tile.
- Keep the current BFS from the shipyard to determine which islands are fully connected.
- Do not add a separate per-turn "closest connected island toward the shipyard" forwarding mechanic in this issue. Once an island is in the connected component that contains the shipyard, it counts as connected and pays to bank the same turn.
- Keep the current disconnected-cluster stockpile behavior for islands that are not part of the shipyard-connected component.

## Acceptance criteria
- An owned docked island on the same row as the shipyard transfers resources even when separated by multiple water tiles.
- Two owned docked islands on the same row or column connect through open water if there is no island in between.
- A chain of multiple same-row/same-column line-of-sight connections causes the farthest island in that chain to count as connected to the shipyard.
- A neutral or enemy island located between two owned islands breaks that connection.
- Diagonal alignment alone does not create a connection.
- Existing adjacent-island chains still work.
- Existing disconnected-cluster stockpile behavior still works when no unobstructed row/column route exists.

## Test coverage
- Add tests for shipyard-to-island same-row connection across open water.
- Add tests for island-to-island same-column connection across open water.
- Add tests showing an intervening island blocks the connection.
- Add regression coverage for current adjacent connection behavior.

## Relevant code
- `server/gameEngine.ts`
- `server/tests/phase3.test.ts`
