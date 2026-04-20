# Limit counterattacks to adjacent attacks only

## Summary
Counterattacks are currently triggering at any attack distance. That makes long-range attacks behave incorrectly, such as a destroyer counterattacking a submarine from beyond the destroyer’s effective range.

## Problem
The current combat flow appears to allow any surviving defender with `counterattackDice > 0` to counterattack, regardless of distance from the attacker. This produces unrealistic and rules-breaking outcomes for ranged engagements.

## Desired rule
Counterattacks should only be possible when the attacker is exactly 1 tile away from the defender at the time of attack resolution.

## Clarifications
- This applies to both vessels and aircraft unless a future rule says otherwise.
- If the attack comes from range greater than 1, the defender does not counterattack.
- Existing special handling that prevents submarine counterattacks against aircraft should remain in place.

## Proposed implementation
- Add a distance check to `resolveAttack` before rolling any counterattack.
- Counterattack eligibility should require:
  - defender survives the attack
  - defender has counterattack dice
  - attacker is at Manhattan distance 1
  - any existing special-case restrictions still pass

## Acceptance criteria
- A destroyer attacked by a submarine from range greater than 1 does not counterattack.
- Adjacent attacks still allow a counterattack when the defender survives.
- Aircraft attacking a submarine still follow the existing submarine-vs-air exception.
- Combat log messaging clearly states when no counterattack occurs due to range.

## Test coverage
- Add a regression test for long-range submarine attack with no defender counterattack.
- Add a regression test for adjacent surface combat where counterattack still happens.
- Keep or extend the aircraft-vs-submarine counterattack exception test.

## Relevant code
- `server/gameEngine.ts`
- `server/tests/phase1.test.ts`
- `server/tests/phase3.test.ts`
