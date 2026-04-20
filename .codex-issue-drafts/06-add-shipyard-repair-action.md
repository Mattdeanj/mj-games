# Add shipyard repair action: spend 1 material to heal 1 HP

## Summary
Units at their shipyard should be able to optionally repair by converting materials into health at a 1:1 rate.

## Problem
There is already a `repairCostPerHp` config value, but players do not currently have a way to spend materials at the shipyard to heal damaged units. This leaves a partially implemented rule surface without gameplay support.

## Desired rule
A unit on its owner’s shipyard may optionally heal 1 hit point by spending 1 material from that player’s bank.

## Clarifications
- Repair is optional, not automatic.
- A unit cannot repair above `maxHp`.
- A repair costs exactly 1 material per 1 HP healed.
- The action should only be available while the unit is on its own shipyard tile.
- This issue should implement exactly 1 HP healed per repair action.
- Repair should consume the unit's action for the turn.
- A unit that has already acted this turn cannot repair.
- A repaired unit cannot move or attack later in the same turn.

## UI scope
- This issue requires a UI addition.
- When a friendly damaged unit on its own shipyard is selected during the action phase, the client should show a `Repair (1)` action button.
- The button should be disabled or hidden when the repair is not legal.
- The button label should make the material cost obvious.

## Proposed implementation
- Add a dedicated repair action in the server API.
- Validate ownership, shipyard position, current HP, and available bank resources.
- Deduct 1 material and increase HP by 1.
- Mark the unit as acted after a successful repair.
- Add the matching client control to trigger the server action.

## Acceptance criteria
- A damaged friendly unit on its shipyard can spend 1 material to gain 1 HP.
- The player bank decreases by 1.
- The unit cannot exceed max HP.
- Repair is rejected if the unit is not on its owner’s shipyard.
- Repair is rejected if the player lacks materials.
- Repair is rejected if the unit has already acted.
- After repairing, the unit is marked as acted and cannot move or attack again that turn.
- The action is exposed in the UI when legal and is unavailable when illegal.

## Test coverage
- Add tests for successful repair on shipyard.
- Add tests for insufficient resources.
- Add tests for full-health units being ineligible.
- Add tests for non-shipyard locations being ineligible.

## Relevant code
- `rules/config.json`
- `server/roomManager.ts`
- `server/gameEngine.ts`
- `client/index.html`
- `server/tests`
