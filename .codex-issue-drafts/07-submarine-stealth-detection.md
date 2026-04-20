# Implement short-range submarine detection and targeting

## Summary
Submarines are currently visible and attackable at normal combat ranges. They should instead be targetable only by units that are within 1 tile of the submarine.

## Problem
Players report that destroyers, submarines, and other units can currently see and attack submarines at their usual attack ranges. That removes the intended stealth role of submarines.

## Desired rule
A submarine may only be targeted by an attacking unit if that attacker is within 1 tile of the submarine.

## Clarifications
- This is a targeting / visibility rule, not a movement rule.
- The default should apply to all attackers unless a future unit explicitly gains a sonar-style exception.
- Being within normal weapon range is not enough if the attacker is more than 1 tile away from the submarine.
- Existing rules about whether a unit can attack submarines at all must still be respected.

## Proposed implementation
- Add submarine-specific visibility gating to attack validation before an attack is accepted.
- Mirror the same rule anywhere else enemies are selected automatically, such as tower attacks, so behavior stays consistent.
- Consider centralizing "can target this unit" logic so visibility and weapon eligibility do not drift apart between server paths.

## Acceptance criteria
- A destroyer more than 1 tile away cannot attack a submarine even if its normal range would allow it.
- A submarine more than 1 tile away cannot attack another submarine unless the design explicitly allows this.
- An attacker within 1 tile can target a submarine if all other attack rules allow it.
- Towers and any other automated attacks follow the same visibility restriction.

## Test coverage
- Add a test proving long-range attacks on submarines are rejected.
- Add a test proving adjacent attacks on submarines still work when otherwise legal.
- Add a regression test for tower interaction if towers can ever target submarines in the future.

## Relevant code
- `server/roomManager.ts`
- `server/gameEngine.ts`
- `rules/units.json`
- `server/tests/phase1.test.ts`
