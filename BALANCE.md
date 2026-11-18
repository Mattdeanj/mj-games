# Balance pass — November 2026

Measured with CPU-vs-CPU games (`npm run balance`, i.e. `tests/e2e/balance.mjs`):
18 games per run, Hard CPU on both sides, Carrier Hunt (random and open-ocean
maps) and King of the Hill, about 3–20 turns each.

## What changed

| Unit | Before | After | Why |
| --- | --- | --- | --- |
| Destroyer | cost 4 | **cost 5** | The CPU's best ship by far: lowest loss rate of any warship (14%), top surface damage per cost, plus range 3, 2 HP and the escort rule. It crowded out everything else (133 of ~250 builds). |
| Battleship | cost 20 | **cost 16** | Worst firepower per cost on paper: 20 buys five destroyers (5 dice, 10 HP) vs one battleship (3 dice, 5 HP). Never bought by the CPU or worth saving for. |
| CPU builds | — | mixed fleets | Diminishing returns per hull type, battleships now considered, submarines favoured against destroyer-light enemies. |

## Before vs after (per unit fielded)

| Unit | Built (before → after) | Loss rate | Damage / cost |
| --- | --- | --- | --- |
| Destroyer | 133 → 84 | 14% → 23% | 0.154 → 0.192 |
| Frigate | 30 → 55 | 30% → 38% | 0.078 → 0.194 |
| Tower | 11 → 18 | 45% → 39% | 0.030 → 0.148 |
| Helicopter | starting only | 97% → 94% | 0.278 → 0.278 |
| F/A-18 | starting only | 88% → 91% | 0.216 → 0.228 |

Frigates went from clearly weakest to on par with destroyers, and fleets are
more varied.

## Caveats

- These are CPU habits, not human ones. The CPU still never saves up for a
  battleship or buys submarines, F-35s or SWCC boats, so there is no
  simulation data for those; the battleship change comes from the cost math.
- Most games hit the time limit before a winner, so the numbers measure
  attrition rather than win rate.
- Aircraft show huge loss rates (≈90%) because they trade themselves for
  damage; per cost they are still the most efficient attackers. Left as is.

Re-run with: `GAMES=18 CONC=6 RUN_MS=150000 node tests/e2e/balance.mjs out.json`
