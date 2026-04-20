# Let convoys move and attack in either order during the same turn

## Summary
If a convoy moves first, it is marked as `acted` and can no longer attack. Convoys should be able to move then attack, or attack then move, instead of being locked to a single action.

## Problem
Non-aircraft movement currently marks moved units as `hasActed = true`, which blocks later attacks in the same turn. That behavior makes convoys feel broken compared with the intended move/attack flow described by players.

## Desired rule
Convoys should be able to:

- move first, then attack later in the same turn
- attack first, then move later in the same turn

This should apply to grouped naval units selected and acting as a convoy.

## Clarifications
- This issue applies to convoy actions only, not to all single non-aircraft units.
- A convoy is the currently selected group of friendly units on one tile using the existing convoy-selection flow.
- A convoy gets at most 1 move action and at most 1 attack action per turn.
- The convoy attack should target from the convoy's current tile after movement, using the same same-tile group-attack concept as other grouped attacks.
- After a convoy attacks, it may still take its 1 move action later in the turn if it has not already moved.
- After a convoy moves, it may still take its 1 attack action later in the turn if it has not already attacked.
- This issue should not add aircraft-style partial movement or remaining-move accounting to convoys.

## UI scope
- This issue requires a UI addition.
- The client currently supports convoy selection for movement, but not a clear convoy attack action flow.
- When a convoy is selected, the UI should show attackable enemy targets for the convoy and allow sending an attack with the selected convoy member ids.
- Convoy status text should reflect whether the convoy still has a move available, an attack available, or both.

## Proposed implementation
- Introduce separate action-state tracking for convoy-capable non-aircraft units, such as `hasMoved` and `hasAttacked`, or an equivalent finite-state model.
- Update move validation so a selected convoy can move if each unit in the convoy still has its move available.
- Update attack validation so a selected convoy can attack if each unit in the convoy still has its attack available and the target is in range from the convoy tile.
- When a convoy performs one of the two actions, update the participating units' action state consistently so they cannot exceed 1 move and 1 attack in the turn.
- Extend the client convoy-selection and targeting flow so convoy attacks can actually be issued.
- Preserve existing single-unit behavior unless intentionally changed by a follow-up issue.

## Acceptance criteria
- A convoy can move and then attack in the same turn.
- A convoy can attack and then move in the same turn.
- A convoy cannot move twice in one turn.
- A convoy cannot attack twice in one turn.
- The client can submit a convoy attack, not just a convoy move.
- Turn-reset logic clears the new action state correctly.

## Test coverage
- Add a test for move-then-attack convoy flow.
- Add a test for attack-then-move convoy flow.
- Add tests rejecting double-move and double-attack in the same turn.

## Relevant code
- `server/gameEngine.ts`
- `server/roomManager.ts`
- `shared/types.ts`
- `client/index.html`
- `server/tests/phase1.test.ts`
