# Polish log

One entry per run of the hourly polish agent, newest first:
date and time, what changed (commit), how it was verified, or why nothing shipped.

## 2026-12-21 19:17 UTC: rules audit (the computer's own turns on the world map and Three Isles in team games of 4, offline and online): rules held, nothing to fix; layout clean; MSG: the rig card shows all 10 lamps when both V8 Swaps are played in 2H
- Run note: hourly run, both games. The two mains had the same files (41b8513 / 011da87, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy was current at the start; after the push it was updated with this run's MSG fix
  (version 1797882874-3bfa, `js/dashboard.js` only).
- Rules audit, this run's area: the queue's next item. `tests/e2e/cpu-world-game-parity.mjs` gains `TEAMS=1` (every
  game 4 computer fleets in two teams, 2 v 2 or 3 v 1, levels 1-5 per seat, carrier, domination and King of the
  Hill) and two checks: no attack, special weapon, torpedo, Tomahawk, ram or boarding the computer picks aims at its
  own side, and no territory passes from a fleet to its teammate. `SEED=1`, `LAYOUT=three_isles SEED=3`, `SEED=5
  GAMES=8`: 32 games, ~135,000 listed actions tried offline and online, ~21,000 computer picks replayed online with the
  same dice, ~3,900 attacks picked (none at a teammate), territories changed hands ~1,160 times (never between
  teammates), continent Marines as the map's continents give them. Boards equal every time; no change to the game.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): two of each gear card are dealt, so one hand can hold both V8 Swaps; in 2H that turn has 10
  actions, but the rig card drew 8 lamps (all lit at 10 and 9 left). The lamps now grow to the turn's limit
  (`js/dashboard.js`, not held by any branch). New `tests/v8-lamps.mjs` fails before, passes after. Seen, small, left
  in the fix list: the knob's shift preview doesn't add lamps a bigger range would bring. `js/ui.js` / `css/app.css`
  still held by claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: the three Naval runs above, text-fit, client syntax; MSG 57 unit tests, smoke, offline build + offline
  test, dashboard, shift-warn (failed once under load from the parallel Naval runs, passed on its re-run),
  gas-cans-rig, layout, v8-lamps. Before/after: /mnt/project-files/msg-fixes/v8-lamps-before-after.png.

## 2026-12-21 18:17 UTC: rules audit (the computer's own turns in fog in team games of 4, offline and online): rules held, nothing to fix; layout clean; MSG: the dice tray scanned on every trail stage at six sizes, two text clips found in held files
- Run note: hourly run, both games. The two mains had the same files (27f1d0d / cfb69ef, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797863290-edca) was current; this run changes no game file, so
  nothing to republish.
- Rules audit, this run's area: the queue's next item. `tests/e2e/cpu-fog-game-parity.mjs` gains `TEAMS=1` (every
  game 4 computer fleets in two teams, 2 v 2 or 3 v 1, levels 1-5 per seat, fog or storms, carrier, King of the Hill,
  domination and Pirate Killer, four maps) and two checks: every teammate's unit is in the computer's sight (fog is
  shared), and no pick aims an attack, special weapon, torpedo, Tomahawk, ram or boarding at its own side. `SEED=1`,
  `SEED=3`, `SEED=5`: 44 games, ~150,000 listed actions tried offline and online, ~17,000 computer picks replayed
  online with the same dice, ~51,000 teammates' units checked in sight. Boards equal every time; fair view held; no
  change to the game. Two first-run flags were the check, not the game: on Three Isles, troops on one territory stand
  together on its army square, and when that square changes (an enemy dock on a nearer square was destroyed) they
  gather there on the next move, in both engines; and a won Risk battle moves the winners in ("1 moved in"). The
  check now allows both, as it already did for "troops took".
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix (`js/ui.js` / `css/app.css` still held by claude/project-thread-ik0bhd until
  2026-12-22 01:35 UTC). Scanned the dice tray on every stage of all 40 trails, in 2H and in 4L with a locker on and
  5 damage, at 320x568, 393x660, 393x852, 740x360, 852x393 and 1280x800 (~1,500 trays): no console errors. Two text
  clips, both styled in the held files, added to the fix list: at 740x360 a gear chip's short reason "Guards this
  run" is 8 px wider than its box (`.tg-why-s`), and at 1280x800 a gear chip's name "Limited Slip Differential" is
  cut (164 > 117 px).
- Verified: the CPU fog check above, text-fit. Test and docs only.

## 2026-12-21 17:17 UTC: rules audit (the world map's action phase in fog in team games of 4 through a person's taps, offline and online): rules held, one rule question for the owner; layout clean; MSG: the phone test brought up to date, passes in full again
- Run note: hourly run, both games. The two mains had the same files (1e66c0d / 857ec74, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797863290-edca) was current; this run changes no game file, so
  nothing to republish.
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-fog-people-parity.mjs` and
  `tests/e2e/world-fog-strike-people-parity.mjs` gain `TEAMS=1` (every game 4 fleets in two teams, 2 v 2 or 3 v 1)
  and a new check in any team game: every teammate's unit is in sight of the person (fog is shared), and a tap on a
  teammate's land with nothing picked opens no battle or strike card against it. Marches, landings and battles:
  `SEED=1`, `SEED=9`, `LAYOUT=three_isles SEED=3`, 30 games, 7,798 picks compared online, 508 battles lit (none
  against a hidden army), 2,616 taps on hidden land, 86,068 teammates' units checked in sight, 3,309 taps on a
  teammate's land. Strikes: the same seeds, 30 games, 7,525 picks compared online, 8,630 shots at hidden armies
  refused by both engines, 63,158 teammates' units in sight, 3,154 taps on a teammate's land. Boards equal every time;
  no change to the game. One flag: a Marine in Congo shot a Marine in Egypt with a normal gun attack from the strike
  card (Congo's top square touches Egypt's on the grid, though the map doesn't link them, so no Risk battle). Both
  engines allow it: the troop's one-square gun range still counts beside the territory reach. Whether that's right
  isn't written down, so it's a question in the backlog, not a change; the check now counts such shots.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): `tests/phone.mjs` had stopped part way (the save prompt now lists Shovel before Winch, so the
  test tapped Shovel, and later checks broke on that). It now finds the keys by their words: 483 checks pass, none
  fail. No game file changed (`js/ui.js` / `css/app.css` still held by claude/project-thread-ik0bhd until
  2026-12-22 01:35 UTC). 57 unit tests pass.
- Verified: the six Naval runs above, text-fit, client syntax; MSG unit tests and phone.mjs. Test and docs only.

## 2026-12-21 16:17 UTC: rules audit (the world map's build phase in fog in team games of 4 through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: the damage gear cards checked against their text (new engine test), one rule question for the owner
- Run note: hourly run, both games. The two mains had the same files (273a993 / 934ec86, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797863290-edca) was current; this run changes no game file, so
  nothing to republish.
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-fog-build-people-parity.mjs` gains `TEAMS=1`
  (every game 4 fleets in two teams: 2 v 2 or 3 v 1; a teammate's army is a friend, never a hidden enemy). `SEED=1`,
  `SEED=9` and `LAYOUT=three_isles SEED=3`, 30 games in fog and storms: 3,094 picks compared online (3,042
  wrong-seat tries refused), 1,244 people's build picks, 249 Marine buys, 27 Raider drops; 1,947 hidden enemies while
  the Raiders key was lit (22,698 drop squares checked, none left dark), 9 Raider drops and 16 Marine taps on a hidden
  army's land handled as the rules say. Boards equal every time; no change to the game. (Three Isles 3 v 1 carrier
  games often end in turn 2-3: three fleets reach the lone carrier at once; both engines agree.)
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix (still held: `js/ui.js` / `css/app.css`, branch claude/project-thread-ik0bhd, until
  2026-12-22 01:35 UTC). New `tests/damage-cards.test.mjs`: 1,500 obstacle rolls with every mix of Roll Cage, Skid
  Plates, Spotter, Zip Ties and Beadlock Wheels, bumped or not, with 0-6 damage: the total, damage dice and damage
  taken follow each card's text every time. One rule question added to the fix list (Roll Cage and a pass's bump
  damage). layout, guided, fullgame, gas-cans-rig and reroll-help browser tests pass; 57 unit tests pass.
- Verified: the three Naval runs above, text-fit; MSG unit and browser tests above. Test and docs only.

## 2026-12-21 15:17 UTC: rules audit (the world map's build phase in fog in zombie games through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: computer drivers checked after the Gas Cans change, nothing to fix outside held files
- Run note: hourly run, both games. The two mains had the same files (10564b8 / aa5febe, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797863290-edca) was current; this run changes no game file, so
  nothing to republish.
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-fog-build-people-parity.mjs` gains `ZOMBIE=1`
  (as `world-fog-people-parity.mjs` has it: one or more zombie seats, never all; the zombie list compared online after
  every pick). `SEED=1` and `SEED=9` on the world map, `LAYOUT=three_isles SEED=3`, 30 games in fog and storms: 2,867
  picks compared online (2,025 wrong-seat tries refused), 1,261 people's build picks, 193 Marine buys, 38 Raider
  drops; 3,431 hidden enemies while the Raiders key was lit (38,745 drop squares checked, none left dark), 10 Raider
  drops and 38 Marine taps on a hidden army's land handled as the rules say. Boards equal every time; no change to
  the game. One flag on the first run was the check's own mistake: Raiders dropped into North Africa (no enemy army,
  a hidden enemy harbor) claim the territory and its dock, as the rule says, and gather on its army square, the
  dock's; the check took that square for the drop square. It now reads the drop square from the log, here and in
  `world-build-people-parity.mjs` (4 games re-run, passed).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no fix. After the 10:30 Gas Cans change (the turn waits for free moves), 500 computer-only games
  through the engine with no fallback for a refused move (2-4 drivers, Boss, Weekend and Rookie mixed, quick and trail
  list games): 108,822 moves, none refused, no stall, 64 made at 0 actions on Gas Cans moves; 450 head-to-head games,
  no stall. The fix list's Gas Cans question is marked answered by that fix. Still waiting on `js/ui.js` /
  `css/app.css` (branch claude/project-thread-ik0bhd, until 2026-12-22 01:35 UTC).
- Verified: the four Naval runs above, text-fit, client syntax, types, server tests (283 pass); MSG engine runs above.

## 2026-12-21 14:17 UTC: rules audit (Three Isles' build phase in fog and storms through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: the rig card no longer warns that a shift ends the turn while a free obstacle try or Gas Cans moves keep it open
- Run note: hourly run, both games. The two mains had the same files (af1ddb2 / 892379a, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797859877-4410) was current at the start; after the push it gets the
  MSG fix (`js/dashboard.js`).
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-fog-build-people-parity.mjs` gains
  `LAYOUT=three_isles` (every game on that map; before, one game in five). `SEED=1`, `SEED=9` and `SEED=3`, 30 games
  in fog and storms: 2,003 picks compared online (937 wrong-seat tries refused), 794 people's build picks, 396 continent
  Marine turns checked, 319 build keys, 178 Marine buys, 9 Raider drops; 249 hidden enemies while the Raiders key was
  lit (2,010 drop squares checked, none left dark), 1 Raider drop and 2 Marine taps on a hidden army's land handled
  as the rules say. Boards equal every time; no change to the game.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. Dragging the transfer case knob turns the rig card's action lamps red when the shift
  would end the turn, but it counted actions only: a driver held at an obstacle (free attempt owed) or with Gas Cans
  moves left was warned on the last action though the engine keeps the turn, and a shift the engine refuses warned
  too. It now asks the engine (the shift tried on a copy of the game), `js/dashboard.js`, not touched by any open
  branch. New tests/shift-warn.mjs fails before, passes after. Before/after:
  /mnt/project-files/msg-fixes/shift-warn-trapped-before-after.png. Still waiting on `js/ui.js` / `css/app.css`
  (branch claude/project-thread-ik0bhd, until 2026-12-22 01:35 UTC).
- Verified: Naval fog build checks on Three Isles (three seeds), text-fit, client syntax; MSG unit tests (56), smoke,
  offline build and offline check, dashboard, Gas Cans rig, a11y, fullgame and the new shift warning check.

## 2026-12-21 13:17 UTC: rules audit (Three Isles in fog and storms through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: the dice tray no longer promises fresh rerolls on a next stage the trail doesn't have
- Run note: hourly run, both games. The two mains had the same files (5621472 / bc5b681, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797856045-8f74) was current at the start; after the push it was
  updated with the MSG fix (version 1797859877-4410, `js/tray.js` only).
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-fog-people-parity.mjs` and
  `tests/e2e/world-fog-strike-people-parity.mjs` gain `LAYOUT=three_isles` (every game on that map; before, one game
  in four or five). Marches, boardings, landings and Risk battles: `SEED=1`, `SEED=9` and `ZOMBIE=1 SEED=3`, 30 games,
  4,163 picks compared online, 53 battles lit for people (none against a hidden army), 938 taps on hidden armies'
  land (no battle card opened). Strikes by ships and aircraft: the same seeds, 30 games, 4,321 picks compared online,
  3,227 shots at hidden armies, refused offline and online alike. Boards equal every time; no change to the game.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. Once the rerolls on a stage ran out, the dice tray's help (under "Why?") said "No rerolls
  left on this stage (the next stage gets fresh ones)." even on a trail's last stage and on the three one-stage
  trails (Bearwallow, Wolf Den Run, Holly Oaks), where there is no next stage; the phone's short line ("The next
  stage gets fresh rerolls.") and "Each stage gets fresh ones." did the same. It now says "No rerolls left on this
  trail's last stage." (or "only stage") and only mentions next stages when one is left (`js/tray.js`, not touched by
  any open branch). New tests/reroll-help.mjs fails before, passes after. Before/after:
  /mnt/project-files/msg-fixes/reroll-help-last-stage-before-after.png. Still waiting on `js/ui.js` /
  `css/app.css` (branch claude/project-thread-ik0bhd, until 2026-12-22 01:35 UTC).
- Verified: Naval fog checks on Three Isles (six runs above), text-fit; MSG unit tests (56), smoke, offline build and
  offline check, dice, close-call text, a11y, fullgame and the new reroll help check.

## 2026-12-21 12:17 UTC: rules audit (a person's moves on Three Isles and the world map in zombie games, step by step): rules held, nothing to fix; layout clean; MSG: the rig card no longer offers Gas Cans free moves while the rig is held at an obstacle
- Run note: hourly run, both games. The two mains had the same files (17a7060 / fc5655c, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  The offline copy (1797852564-c32e) was current at the start; after the push it was updated with the MSG fix
  (version 1797856045-8f74, `js/dashboard.js` only).
- Rules audit, this run's area: the queue's next item. `tests/e2e/world-move-parity.mjs` gains `ZOMBIE=1`: boards in
  zombie mode (no teams; one or more zombie seats, never all; player 1 on either side; troops gathered by side), so
  every square a person is offered and every move made (offline `resolveMoveOnState`, online `move_unit`) is
  compared with zombie allies and enemies. `LAYOUT=three_isles` with `SEED=1` (60 boards) and `SEED=9` (80 boards),
  and the world map with `SEED=4` (40 boards): 6,382 movers, 51,850 squares offered, 16,093 moves made (628 with a
  battle, 963 took land), squares and boards equal every time. No change needed to the game. The check also counts
  moves that turn a unit to another side (none: land battles don't infect in either engine, as before).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. A free Gas Cans move into an obstacle state holds the rig there; the turn then waits for
  the free obstacle attempt, but the rig card's head still read "1 free move" (lamps "plus 1 free move"), though no
  move can be made until the obstacle is beaten. It now reads "0 actions" while held (`js/dashboard.js`, not touched by
  any open branch). tests/gas-cans-rig.mjs checks it; its first move had gone into an obstacle state and so checked
  the wrong text, now it goes to a trail state. Fails before, passes after. Before/after:
  /mnt/project-files/msg-fixes/gas-cans-held-before-after.png. Still waiting on `js/ui.js` (branch
  claude/project-thread-ik0bhd, until 2026-12-22 01:35 UTC): the actions pill and laptop Here card at 0 actions.
- Verified: Naval world move check in zombie mode (three runs) and the plain default, text-fit; MSG unit tests (56),
  smoke, offline build and offline check, dashboard, fullgame and the Gas Cans rig check.

## 2026-12-21 11:17 UTC: rules audit (Three Isles played through by computers in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: the rig card says "3 free moves" instead of "0 actions" while Gas Cans moves are left
- Run note: hourly run, both games. The two mains had the same files (7574fa6 / c0bf1c4, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797850305-dc1f) was current at the start; after the push it was updated with the MSG fix
  (version 1797852564-c32e, `js/dashboard.js` only).
- Rules audit, this run's area: the queue's next item, Three Isles (9 territories on three islands) played through by
  computers in zombie games: `LAYOUT=three_isles ZOMBIE=1` on `tests/e2e/cpu-world-game-parity.mjs` with `SEED=1`
  (12 games) and `SEED=9` (8 games): 38,914 listed actions tried offline and online, 5,708 computer picks replayed
  online with the same dice, boards equal every time, who has gone over equal, 20 zombie-mode wins with no survivor
  of the losing side afloat. No change needed to the check or the game.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. Since the 10:17 run, a turn with Gas Cans moves left stays open at 0 actions, but the
  rig card's head still read "0 actions" (and its lamps "0 of 6 actions left" to screen readers), so it looked as if
  nothing was left to do. It now reads "3 free moves" (then 2, 1) at 0 actions, and the lamps say "0 of 6 actions
  left, plus 3 free moves" (`js/dashboard.js`, not touched by any open branch). New tests/gas-cans-rig.mjs fails
  before, passes after. Before/after: /mnt/project-files/msg-fixes/gas-cans-rig-head-before-after.png. Still to do
  once `js/ui.js` is free (claude/project-thread-ik0bhd, until 2026-12-22 01:35 UTC): the actions pill on the map
  and the laptop side panel's lamps say "0 actions" the same way.
- Verified: Naval text-fit and the computer world game check (two seeds); MSG unit tests (56), smoke, offline build and
  offline check, a11y, dashboard, fullgame and the new Gas Cans rig check.

## 2026-12-21 10:17 UTC: rules audit (the world map played through by computers in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: Gas Cans moves are no longer lost when the last action is spent
- Run note: hourly run, both games. The two mains had the same files (b21d2af / 365e08b, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797846105-21dc) was current at the start; it gets the MSG engine fix
  after the push.
- Rules audit, this run's area: the queue's next item, the world map played through by computers in zombie games.
  `tests/e2e/cpu-world-game-parity.mjs` gains `ZOMBIE=1`: zombie games (one zombie seat, the lobby's default, or
  more, never all; seat 1 either side; 2-4 fleets, levels 1-5 per seat), every seat the computer; who has gone over
  is compared online too, and a zombie win must leave no survivor ship afloat, a survivor win no zombie ship or
  aircraft. `ZOMBIE=1` with `SEED=1` (4 games) and `SEED=9` (3 games): 35,014 listed actions tried offline and
  online, 4,248 computer picks replayed online with the same dice, boards equal every time; 6 wins (5 zombie, 1 by
  holding every territory). One flag came from the check, not the game: a troop that went over to the zombies stays
  on its square until the next action gathers it onto its new side's army square in the same territory (as every
  side's troops in a territory gather), which the check read as a second move; it now allows that, in zombie games
  only. The default run still passes.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. With Gas Cans working ("Up to three moves are free this turn"), spending the last action
  on anything else (a rig switch, a repair, a finished trail or obstacle) ended the turn at once and threw the free
  moves away, though the engine lets free moves be made with no actions left and the computer plans them so. The
  turn now waits while free moves are left and the rig can drive (`owed` in `js/engine.js`, shared with the trapped
  driver's free obstacle attempt). New tests/gas-cans-turn.test.mjs fails before, passes after. `js/engine.js` isn't
  touched by any open branch. Seen, for later: the actions pill reads "0 actions" then (`js/ui.js`, held by
  claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC).
- Verified: Naval syntax check, text-fit, the computer world game check in both modes; MSG unit tests (56, fuzz
  included), h2h (200 games, no stalls), smoke, offline build and offline check, fullgame; before/after screenshot.

## 2026-12-21 09:17 UTC: rules audit (saved games reopened in world map, team, per-seat level and mission games): rules held, nothing to fix; layout clean; MSG: online rooms no longer take "toString"-style names as a rig setting, a state or a seat
- Run note: hourly run, both games. The two mains had the same files (330a1f5 / d2cbe45, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  The 08:17 run was still working (world map fog in zombie games), so this run took a different area. The offline
  copy (1797819603-cfa9) was current at the start; after the push it was updated with the MSG engine fix (version
  1797846105-21dc, `js/engine.js` only).
- Rules audit, this run's area: a saved offline game reopened after a reload, in the settings the first resume check
  (2026-12-19 04:17) left out. `tests/e2e/resume-parity.mjs` gains `WIDE=1`: world map games, 3-4 fleets in teams,
  each computer fleet on its own level (1-5), zombie games with the last seat a zombie, and one game in four a mission
  started from the Training list (`startScenario`, solo or co-op on one phone). After each reopen it now also
  compares the lobby settings a rematch starts from (`gameSetupSettings`) and, in a mission, the mission and its
  coach's step. `WIDE=1 GAMES=8` and `WIDE=1 GAMES=16 SEED=9`: 215 reopens (89 in a computer's turn, all carried on
  by themselves; 52 in a mission): the state, the moves on offer, computer seats and levels, rematch settings and the
  coach all came back the same. The default run still passes (93 reopens).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): one fix. Online rooms apply what any seated device sends, and the engine looked names up as plain
  object keys: "shift" or "tire" to "toString"/"constructor" was accepted (that driver's rig shown in gear
  "toString" to everyone), Drone Survey spent the card on "constructor", and Rooftop Tent / Tow Strap aimed at seat
  "length" threw inside the engine. Names now must be the tables' own entries and seats whole seat numbers
  (`js/engine.js`, `own` / `seatAt`); new tests/action-names.test.mjs fails before, passes after. `js/engine.js` isn't
  touched by any open branch. The open layout fixes still wait on `js/ui.js` / `css/app.css`, held by
  claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: Naval syntax check, typecheck, server tests, text-fit, resume check in both modes; MSG unit tests (53),
  smoke, offline build and offline check, fullgame, trail list and online browser tests, MSG room server tests.
## 2026-12-21 08:17 UTC: rules audit (the world map's fog and storms in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: 19 browser tests run end to end, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (330a1f5 / d2cbe45, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy was current, and this run changed only docs and tests, so it wasn't
  republished.
- Rules audit, this run's area: the queue's next item, the world map's fog and storms in zombie games.
  `world-fog-people-parity.mjs` and `world-fog-strike-people-parity.mjs` gain `ZOMBIE=1` (one zombie seat or more,
  never all, seat 1 on either side; who has gone over compared too), with the same check changes as the 07:17 run
  (ships named before each pick, taps around enemy planes overhead, units compared counted). `ZOMBIE=1` with `SEED=1`
  and `SEED=9`: 6,068 marches-and-battles picks and 5,551 strike picks agree online (wrong-seat tries refused), 713
  marches, 270 landings, 276 battles; 728 battles lit for people, never against a hidden army; 58 picks sent into
  hidden enemies agree; 6,083 shots at hidden armies refused by both engines. Two flags, both from the check, not the
  game: aircraft fire before ships in a volley, and a zombie helicopter's shot infected the target, so the picked ship
  never fired (also allowed for in `world-strike-people-parity.mjs`); one Marine landed from a carrier whose only
  landing square held its own helicopter climbed aboard it, as a march onto a one-square land does (now counted, not
  flagged). The default runs (no zombies) still pass.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. Browser tests no recent run had used, end to end: journey, passport,
  trail-list, living-trails, stale-pick, close-call-text, dashboard, dice, atlas, reload (standalone build),
  reload-roll, twoh-help, motion-switch, trail-art, online-signin (real Socket.IO); the h2h and 4-driver table sims
  (no stalls); the gear cards' text against the engine. All pass; 51 unit tests pass. The open layout fixes still wait
  on `js/ui.js` / `css/app.css`, held by claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: syntax check, the fog checks in both modes, the clear-weather strike check, text-fit, MSG unit tests.

## 2026-12-21 07:17 UTC: rules audit (the world map's action phase in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: reduced motion read through, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (6a8f018 / 114e4c8, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797819603-cfa9) was current, and this run changed only docs and tests,
  so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the world map's action phase in zombie games.
  `world-action-people-parity.mjs` and `world-strike-people-parity.mjs` gain `ZOMBIE=1` (one zombie seat or more,
  never all, seat 1 on either side; who has gone over compared too). `ZOMBIE=1` with `SEED=1`, `9` and `4` (marches
  and battles) and `SEED=1`, `9` (strikes): 6,300 action picks and 4,343 strike picks agree online (wrong-seat tries
  refused), 539 marches, 226 battles, 214 landings, 108 strikes and 100 strike cards fired. The first runs flagged
  four things, all from the check itself, not the game: the online room names new ships on the same dice (now named
  before each pick, as `world-fog-strike-people-parity.mjs` already did); a square with an enemy plane overhead is
  shot at first on a tap (on purpose; the check now taps another square of the same land; infected units keep their
  ids, so "p1-plane-0" can be a zombie's); a volley stops when a zombie's shot infects its target; a Marine
  swimming in coastal water (left there when its carrier sank) fires as a ship does, in both engines. Units are now
  compared counted, so two like units on one square can't hide a difference. The default runs (no zombies) still pass.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. Reduced motion read through in the files no branch holds (`tray.js`,
  `dashboard.js`, `dice-motion.js`, `trail-motion.js`): each follows both the system setting and the game's own Calm
  switch. Unit tests (51) pass. The open layout fixes still wait on `js/ui.js` / `css/app.css`, held by
  claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: syntax check, both world map checks in both modes, text-fit, MSG unit tests.

## 2026-12-21 06:17 UTC: rules audit (the world map's build phase in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: mixed-level computer games, 2-4 drivers, both modes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (2b32882 / 0ce005c, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797819603-cfa9) was current, and this run changed only docs and a
  test, so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the world map's build phase in zombie games.
  `tests/e2e/world-build-people-parity.mjs` gains `ZOMBIE=1`: world map and Three Isles zombie games (one zombie
  seat, the lobby's default, or more, never all; seat 1 a survivor or a zombie), a person's build turns through the
  real taps (continent Marines on the army sheet, ship keys at the yard, Marine buys on gold squares, Raider drops,
  regroups) and the computer's picks, every pick sent online from the seat's own device and from the wrong one; who
  has gone over is now compared too. `ZOMBIE=1 GAMES=20` with `SEED=1` and `SEED=9`: 3,415 picks agree online (2,143
  wrong-seat tries refused), 619 continent grants equal the bonus, 123 placements, 219 ship builds at the side's own
  yard, 235 Marine buys, 10 Raider drops never within 2 of an enemy yard, 60 taps that should be refused changed
  nothing. The default run (no zombies) still passes.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. A new kind of check: 120 computer-only games straight through the engine,
  2, 3 and 4 drivers, Weekend and Boss seats mixed in the same game, quick and trail list games alternating: every
  computer move accepted, no stuck turn, no stall (25 rounds on average), the save survives a JSON round trip after
  every turn. Unit tests (51) pass. The open layout fixes still wait on `js/ui.js` / `css/app.css`, held by
  claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: syntax check, the world build check in both modes, text-fit, MSG unit tests.

## 2026-12-21 05:17 UTC: rules audit (the end-of-turn hand-over in zombie games, offline and online): rules held, nothing to fix; layout clean; MSG: nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (e89ab3f / bbc1d94, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  The offline copy (1797819603-cfa9) was current, and this run changed only docs and a test, so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the end-of-turn hand-over with zombie seats. New
  `tests/e2e/handover-parity.mjs` ends seat 1's turn on random zombie boards (one or two zombie seats among 2-4 fleets,
  units that just went over, ships with passengers and loose SEALs/Marines/helicopters on their square, docked
  aircraft, docks with stores, seats with nothing left or only a flag bridge) through the online room's `end_turn`
  handler (fake socket) and `applyLocalEndTurn`, and compares who plays next, the turn count, every unit (owner,
  square, aboard what, ready flags), banks and dock stores. `SEED=1` (200 boards) and `SEED=9 BOARDS=300`: agree
  everywhere (114 skipped seats, 235 round wraps, 226 hand-overs to a zombie seat, 100 boards with units taken back
  aboard). `PLAIN=1 SEED=4` (carrier, domination and team games): agree. One thing learned, not a bug: the online room
  counts its seats by their shipyards and offline by the players record; every real game gives each seat a yard
  (Gauntlet's wave seats are added separately), so they agree, and the check keeps a yard per seat.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. The online room server (`server/msgRooms.ts`) computer driver and request
  handlers read again: guarded. Unit tests (51) and smoke pass. The open layout fixes still wait on `js/ui.js` /
  `css/app.css`, held by claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: the hand-over check in both modes, text-fit, MSG unit and smoke tests.

## 2026-12-21 04:17 UTC: rules audit (the build phase in zombie games: builds, Raider drops, refits, the shipyard menu and the computer's plans, offline and online): rules held, nothing to fix; layout clean; MSG: random-tap play at six sizes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (aa05f8a / 526e413, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797819603-cfa9) was current, and this run changed only docs and
  tests, so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the build phase in zombie games. `shipyard-parity.mjs` and
  `refit-parity.mjs` gain `ZOMBIE=1`: zombie games with one zombie seat, or two of three (allies of each other), seat 1
  on either side; refit boards add units that have just gone over to the zombies (spent for the turn, as infection
  leaves them). The shipyard check now also sends every build the computer plans (`getLegalBuildActions`) to the
  online room, in every mode. `ZOMBIE=1 BOARDS=300` with `SEED=1` and `SEED=9`: 15,600 builds (7,498 allowed,
  1,755 Raider drops), 5,735 computer build
  plans, 990 refits, 979 shipyard menu keys and 797 computer refits: offline and online agree everywhere, every key
  and plan goes through. The default runs (no zombies) still pass.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. A new kind of check: random taps on whatever keys, map states and trail
  rows are on screen and not covered (a quarter of the steps a Weekend move instead), against a computer driver:
  quick games of 2,500 steps at 393x660, 852x393 and 1280x800 (two seeds), trail list games of 2,000 steps (rounds
  15-22) at 320x568, 1024x768 and 393x852 with reduced motion: no page or console errors, no move refused with an
  error, the computer's turn always came back (a first "stall" was the test's own: a computer clearing stages adds
  no log line until its run ends). Unit tests (51) pass. The open layout fixes still wait on `js/ui.js` /
  `css/app.css`, held by claude/project-thread-ik0bhd until 2026-12-22 01:35 UTC.
- Verified: syntax check, types, server tests (283), the shipyard and refit checks in both modes, text-fit, MSG unit tests.

## 2026-12-21 03:17 UTC: rules audit (the computer in zombie games, every seat a computer, offline and online): rules held, one question for the owner (SEAL raids by a unit that just went over); layout clean; MSG: computer games at five new sizes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (13f3b12 / e404837, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797819603-cfa9) was current, and this run changed only docs and a
  test, so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the computer in zombie games from both sides.
  `tests/e2e/zombie-people-parity.mjs` gains `ALL_CPU=1`: every seat a computer (levels 1-5; seat 1 is still sent from
  the host's device online, the computer picks for it), survivors and zombies alike, random/Open Ocean/Strait/Arctic,
  clear, fog and storms, 2-4 fleets. Every pick replayed online with the same dice; all the zombie checks as before
  (strikes next door only, who goes over and when, nothing comes back, spent the turn it turned, the winner, the
  escort rule, fog boards). `ALL_CPU=1 GAMES=24` with `SEED=5` and `SEED=11`: 11,055 computer picks agree online,
  493 units gone over, 47 wins, 640 fog boards drawn without a hidden unit. The queue's strategy question: computer
  survivors spend a good share of their shots on the zombies' aircraft (632 of 1,584 shots at the zombies).
- Two cases the check flagged, neither a rule break by today's rules: (1) a ship that had just gone over took aboard
  a zombie SEAL Team already on its square; loading moves neither unit and isn't held back for any ship that has
  moved or fired, so it's a free step like a radar switch, and the check now allows it. (2) A SEAL Team that went over
  aboard its ship raided from it that same turn. SEAL raids aren't held back by a spent ship or SEAL anywhere in the
  game, and both engines agree, so whether a SEAL that just turned should wait is a rule question: written up in the
  backlog's "Needs the owner's decision" and counted by the check, not failed. The default run (people and computers,
  `GAMES=8 SEED=2`) still passes.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. Three-computer quick games watched at sizes not tried before, 412x915,
  768x1024 (tablet portrait), 1366x768, 915x412 and 320x568, 200 steps each (rounds 14-27), each dock tab scanned for
  clipped or off-screen text every 8 steps, console watched: no errors; clean but for the known small gear card clip
  at 915x412 (Re-Gear Kit's text 170 > 166 px, `.gcard-text` in `css/app.css`, held by claude/project-thread-ik0bhd
  until 2026-12-22 01:35 UTC). Unit tests (51), smoke, online and offline browser tests pass.
- Verified: syntax check, types, the zombie check in both modes, text-fit, MSG unit/smoke/online/offline tests.

## 2026-12-21 02:17 UTC: rules audit (computer seats in online rooms as devices hide, drop and rejoin): rules held, nothing to fix; layout clean; MSG: checked at five more sizes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (08ff1f6 / 6f9cdc3 at the start, histories
  differ); nothing new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both
  games were free. The 01:17 run was still working on the queue's zombie item, so this run took an area off the
  queue; it shipped meanwhile (863506e) and this run was rebased onto it. The offline copy (1797819603-cfa9) was
  current, and this run changed only docs and a server test, so it wasn't republished.
- Rules audit, this run's area: who plays the computer seats in an online room. They run in one connected
  player's browser (the "driver", `syncCpuDriver` / `loadRoomForAction` in `server/roomManager.ts`). New server test
  `server/tests/cpu-driver-online.test.ts` drives the room handlers with stand-in sockets (host, an online guest and
  a computer seat, open ocean): the host drives at first; a guest that isn't driving, and a socket outside the room,
  are refused when they act for the computer; when the host hides its tab the guest drives and may end the
  computer's phase, but never the host's own; the host coming back doesn't take it back mid-turn; when the driving
  guest drops the host drives; a rejoining guest gets its seat, the board and no computer seat; a stale disconnect
  from the guest's old connection (phones often reconnect before the server sees the old socket go) leaves the seat
  with the live one and tells nobody the guest left. Then 400 random hides, shows, drops, rejoins and computer
  actions: always exactly one driver among the connected devices, each seat on its live connection, and a computer
  action accepted only from the driver or the host's account. All held. Client side read through
  (`cpu_driver` in `07-session-and-lobby.js`, `scheduleCpuTurnIfNeeded` in `15-cpu-ai.js`): a device told it no
  longer drives clears its pending computer step and fallback timer, and the new driver picks the turn up at once.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. A 3-driver trail list game (two computers) at sizes not tried before,
  375x667, 360x740, 430x932, 667x375 and 1024x768: home, setup, the map and every dock tab scanned for clipped or
  off-screen text, console watched: no errors; clean but for one run at 667x375 where a small gear card's text
  (Tow Strap) was 4 px wider than its box (127 > 123, a hand-dependent, intermittent cut), in `css/app.css`, held by
  the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule from 2026-12-22 01:35 UTC); logged in
  the Fixes list. 51 unit tests pass.
- Verified: syntax check, types, server tests (with the new test), text-fit, MSG unit tests.

## 2026-12-21 01:17 UTC: rules audit (zombie mode through a person's taps, survivors and the zombie fleet, offline and online): a unit that had just gone over to the zombies could still strike, and fly on, in the same turn (aircraft and SWCCs), fixed in both engines; layout clean; MSG: checked at four new sizes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (08ff1f6 / 6f9cdc3, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797806600-3028) was current at the start; republished after the push
  with the engine fix (version 1797819603-cfa9, one file: `nw/js/08-unit-rules.js`).
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/zombie-people-parity.mjs` (built on
  `points-people-parity.mjs`): zombie games from the lobby's settings on the random, Open Ocean, Strait and Arctic
  maps, clear, fog and storms, 2-4 fleets with one or more zombie seats, seat 1 a person (survivor or zombie), the
  others people or computers (levels 1-5). People's moves go through the real taps. Every pick replayed online from
  the seat's own device and refused from anyone else's; offline: a zombie seat's strikes (guns, specials, torpedoes,
  Tomahawks, ramming) land next door only; a unit goes over to the zombies only when a zombie's shot (or zombie
  return fire) sank it, never a dock, tower, mine, iceberg or pirate; nothing comes back but by a capture; a unit that
  went over is spent until the zombies' next turn; the winner exactly when the rules say (the zombie fleet's last ship
  or aircraft gone: survivors; the survivors' last ship gone: zombies); no attack on your own side; the escort rule;
  fog boards draw no hidden enemy. `GAMES=24 SEED=3`: 10,192 picks compared online (all agree), 17,015 wrong-device
  sends refused, 485 zombie strikes checked, 361 units gone over (77 by people's zombie seats), 10 captures, 12 wins
  (8 by the zombies), 520 fog boards drawn: clean after the fix (a radar switch on a unit that just turned is allowed:
  it's a free switch). The check's default is 600 picks a game: at 900, a long four-fleet game's picks ran the page
  out of memory (test only).
- Fixed (`08-unit-rules.js` and `server/gameEngine.ts`, `infectUnitAndAttachments`): an infected unit is marked as
  having moved, attacked and acted this turn, but aircraft count their strikes in `aircraftActionsUsed` and split-move
  units (SWCC, aircraft) in `aircraftActionStage`, and infection reset both. So a helicopter or plane that had just
  turned could strike twice, and the strike then let it fly on, in the zombies' same turn (the computer did this in
  most zombie games with aircraft; people were offered it too). Now an infected aircraft has used its strikes and a
  split-move unit has attacked; the turn start resets them as before. Same in both engines, so online and offline
  agree. The new check fails before (17 problems in 6 games: offered strikes and moves with units that had just
  turned) and passes after. `tests/e2e/zombie-parity.mjs` still passes.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. A boss-driven solo game at 375x667, 414x896, 932x430 and 1440x900 (~550
  moves each), text scanned for overflow every 4 moves: no console errors, no text out of its box. Seen: the toast
  reads as off screen for a moment on portrait phones (its box centred near the left edge while the bottom-docked
  phone rule's `transform: none` and the centred rule's `translate(-50%)` trade places), not seen in screenshots;
  `css/app.css`, held by the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule from
  2026-12-22 01:35 UTC), so logged in the Fixes list for then.
- Verified: build, syntax check, types, server tests (276 pass), zombie parity, the new check (24 games), text-fit,
  ui-smoke, full-game.

## 2026-12-21 00:17 UTC: rules audit (King of the Hill, domination and Pirate Killer on the ocean maps through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: checked (unit tests, the whole phone test), nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (3a13697 / a200df5, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797806600-3028) was current at the start, and this run changed only
  docs and a test, so it wasn't republished.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/points-people-parity.mjs` (built on
  `flag-people-parity.mjs`): King of the Hill, domination and Pirate Killer from the lobby's settings on the random,
  Open Ocean, Strait and Arctic maps, clear, fog and storms, 2-4 fleets, free-for-all and teams, seat 1 a person and
  the others people or computers (levels 1-5). People's moves go through the real taps (`handleTileClick` on the
  squares the board lights), leaning towards the Hill, the pirates or the enemy they can see. Every pick replayed
  online from the seat's own device (same Hill and Pirate Points, island owners, units, turn and winner) and refused
  from anyone else's; offline: Hill Points only at the start of a fleet's own turn, 1 when it holds the Hill (owner,
  with a dock) and 0 when it doesn't; Pirate Points only with a "destroyed a pirate ship" line and never more than
  the pirates that went down; the winner set exactly when the rules say (first to the target, ties only between
  allies; domination: last side standing); no attack on your own side; the escort rule; fog boards draw no hidden
  enemy. `GAMES=24`: 15,225 picks compared online (all agree), 20,859 wrong-device sends refused, 391 Hill turn starts
  checked, 13 Hill captures, 26 Hill Points, 70 Pirate Points, 10 wins (6 by people), 826 fog boards drawn: clean.
  Noticed, not a rule problem: all 70 Pirate Points went to people's seats; computers in Pirate Killer games scored
  none (they were few in those games); worth a look next time the computer's Pirate Killer play is checked.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. 51 unit tests pass, and `tests/phone.mjs` now runs end to end (all 49
  batches, 393x852 to 852x393, no FAIL, no page errors). The open layout fixes are still in `js/ui.js` /
  `css/app.css`, held by the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule from
  2026-12-22 01:35 UTC).
- Verified: docs and a new test only; syntax check, text-fit, the new parity check (24 games), MSG unit and phone tests.

## 2026-12-20 23:17 UTC: rules audit (the clear-weather campaign missions through a person's taps, solo and co-op, offline and online): rules held, nothing to fix; layout clean; MSG: checked (keyboard focus, contrast, four browser tests), nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (77d90f9 / 9227046, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797806600-3028) was current at the start, and this run changed only
  docs, so it wasn't republished.
- Rules audit, this run's area: the queue's next item, the four campaign missions that start in clear weather
  (Shakedown Cruise, Wolfpack, Hold the Line, Harbor Assault), through `mission-fog-people-parity.mjs` with
  `MISSIONS=c1-shakedown,c2-wolfpack,c4-hold-the-line,c5-harbor-assault ROUNDS=2 SEED=1`: each solo, co-op on one
  device and co-op online, from the mission's own settings. 24 games, 11,928 picks compared online (all agree),
  9,225 wrong-seat tries refused, 633 builds, 608 attacks, 36 wave rounds moved on, 1 harbor capture; the escort
  rule, no attacks on your own side and the carrier-win check held. One thing looked odd and was looked into: the
  random person lost Shakedown Cruise (Easy enemy) on turn 3-5 in all six games; game 0's last shot was an enemy
  F-18 Harpoon at a carrier the random person had left at 1 of 5 hp with no destroyer on its square, which the rules
  allow. With this, every Training list mission has been played through a person's taps.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. New scans (scripts not kept): keyboard Tab order through the map screen and
  mid-run at 393x852, 852x393 and 1280x800 (every stop on screen, not hidden, with a visible focus ring; the map's
  states draw theirs on the state's outline), and text contrast on home, setup, the start pick and sheet, the map,
  each dock tab and a trail run at 393x852 with reduced motion: clean (no text under 4.5:1 on a solid backing).
  51 unit tests; layout, fullgame, online and a11y browser tests pass. The open layout fixes are still in
  `js/ui.js` / `css/app.css`, held by the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule
  from 2026-12-22 01:35 UTC).
- Verified: docs only; text-fit, mission parity (24 games), MSG unit and browser tests above.

## 2026-12-20 22:17 UTC: rules audit (the First Command tutorial through a person's taps, and its board online): rules held; on a phone the coach's "Read the threat" step couldn't be done and the coach stuck on it once the frigate was fired at, fixed; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (8b2b2c6 / 1d7578c, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797799739-2970) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/tutorial-coach.mjs`: the tutorial started
  as the Training list starts it, every coach step done with real taps (the glowing stack and the piece list, an
  outlined tile, the frigate, a ship in range then Fire, End Phase, a build key and Build, End Turn, Got it), at
  393x852, 393x660, landscape and desktop, plus three other ways through at 393x852: firing before reading the
  threat, ending the phase before firing (the Build step, then "Open fire" again next turn), and Skip. Each step:
  the glowing things are the person's own and on screen (the stack is at the yard and holds the Destroyer), the
  outlined tiles are within the Destroyer's move, the tapped move/shot/build goes through (no refusal toast; the
  bank drops by the Frigate's cost), the coach's text stays in its box and doesn't cover the board in portrait.
  The tutorial's board online: `MISSIONS=tutorial` (new option) on `mission-fog-people-parity.mjs`, 4 games, 412
  picks compared online: boards agree.
- Fixed (`07a-scenarios.js`, `17-selection-and-input.js`): step 3 says "with nothing selected, tap the enemy frigate"
  to see its red striped zone, but a tap on an enemy that any of your ships can reach opens the attack card instead,
  and in the tutorial the frigate starts in reach, so on a phone the step could only be skipped (desktop hover
  worked). Also, firing at the frigate before that (or sinking it) left the coach on "Read the threat" for good. Now,
  while the coach is on that step, the tap shows the zone, and an attack or a sunk frigate passes the step. Fails
  before (3 of the 4 ways through at 393x852), passes after.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean; the coach box at
  every tutorial step at the same four sizes: clean.
- MSG (priority D): no game fix this run. 51 unit tests pass; the map and trail data checked (48 states, borders
  two-way, every trail and start state on the map, no repeated trail names); `js/online.js` (connect, sign-in
  expiry, reminders) read through: clean. The open layout fixes are still in `js/ui.js` / `css/app.css`, held by the
  unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule from 2026-12-22 01:35 UTC).
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, text-fit, tutorial coach (4 sizes),
  tutorial board online.

## 2026-12-20 21:17 UTC: rules audit (the campaign missions that start in fog or storms, through a person's taps, solo and co-op, offline and online): rules held, nothing to fix; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (fad464c / c3608aa, histories differ); nothing
  new from ChatGPT. Busy check: every game commit in the last 90 minutes is an hourly run's, so both games were free.
  No other run was working. The offline copy (1797799739-2970) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/mission-fog-people-parity.mjs`, built on
  `gauntlet-fog-people-parity.mjs` (build keys as drawn, the Next key, taps the board lights, attacks; every pick
  replayed online from the seat's own device and refused from another), on the missions whose settings start foggy or
  stormy (Storm Front, Trident), each solo, co-op on one device and co-op online, from `getMissionSettings` with
  player 1 first, as the Training picker starts them. Checks: a picked unit never lights a hidden enemy and the client
  rules refuse a shot at one, as does the server; the Next key never counts a unit ready because of a hidden enemy;
  the build menu is the same with or without hidden enemies; the escort rule; no attack on your own side; and (new)
  a carrier-elimination win only once every other side's carriers are sunk.
- Results: seeds 1-2, 36 games (the random person lost each, turns 3-36), 7,979 picks compared online, 6,031
  wrong-seat tries refused, 28,531 hidden enemies checked against picked units (383 targets lit, none hidden),
  5,671 Next-key units, 671 build menus compared, 546 shots at hidden ships sent online (all refused).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean. The Training and
  campaign list checked at the same four sizes: nothing out of its box.
- MSG (priority D): no game fix this run. 51 unit tests; layout, journey, reload (standalone build), a11y, dashboard,
  trail art, living trails, 2H help and online browser tests pass; 200 Boss-v-Weekend games, no stalls. Shown text in
  the files not held (tray, dashboard, engine, hand, badges, advisor) scanned for number/plural slips: clean.
  `tests/phone.mjs` timed out (known flaky on main). The open layout fixes are still in `js/ui.js` / `css/app.css`,
  held by the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule from 2026-12-22 01:35 UTC).
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, text-fit, mission fog parity (seeds 1-2).

## 2026-12-20 20:17 UTC: rules audit (Harbor Town and the Gauntlet in fog and storms, through a person's taps, offline and online): fog held; a SEAL Team capturing the last ship of a wave didn't clear the wave offline until a later move, fixed; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (50cafea / f44f2e4, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797795676-0ebe) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/gauntlet-fog-people-parity.mjs`, built on
  `gauntlet-people-parity.mjs` (same lobby settings, build keys as drawn, the Next key, taps, attacks, online replay
  from the seat's own device and refused from another, the round banner), in foggy and stormy games. Added checks: a
  picked unit never lights a hidden enemy as a target and the client rules refuse a shot at one, as does the server's
  'attack' message; the Next key never counts a unit ready only because a hidden enemy is in reach; the build menu
  lights the same keys with or without the hidden enemies (Harbor Town's shared yard included); people only attack
  what their side sees.
- Fixed (offline, `14-local-engine.js`): `applyLocalDeploySealTeam` never ran `updateWinner`, which the server's
  `deploySealTeam` does. So offline a SEAL Team capturing the last ship of a Gauntlet wave (or taking the last island
  or ship that decides any game) didn't end the wave or the game until some later move ran the check; online it did
  at once (seen as "round 3/4 online, 3/ offline" after a computer's SEAL capture). Both branches now run it. Fails
  before (seed 1), passes after.
- Results: seeds 1-2, 24 games, 16,901 picks compared online, 20,866 hidden enemies checked against picked units
  (797 targets lit, none hidden), 13,677 Next-key units, 1,720 build menus compared, 898 shots at hidden ships sent
  online (all refused).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. 51 unit tests, smoke and the offline build pass; `server/msgRooms.ts`
  computer scheduling, stall recovery and turn reminders read through: clean. The open layout fixes are still in
  `js/ui.js` / `css/app.css`, held by the unmerged branch claude/project-thread-ik0bhd (free under the 3-day rule
  from 2026-12-22 01:35 UTC).
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, text-fit, raid parity, winner parity,
  Gauntlet fog parity (seeds 1-2).

## 2026-12-20 19:17 UTC: rules audit (the world map's build phase in fog and storms, through a person's taps, offline and online): with the Marine Raiders key pressed the board left dark the squares where hidden enemies stood, fixed; Raider drops, Marine buys and placements agree offline and online; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (813b2be / 1b40a05, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797788538-5223) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-fog-build-people-parity.mjs`, built
  on `world-build-people-parity.mjs` (same taps: continent Marines on the army sheet, Marine buys on gold squares,
  Raiders dropped by a tapped territory, regroups; same online replay from the seat's own device, refused from
  another), in foggy and stormy games on the world map and Three Isles, 2-4 fleets, free-for-all and teams. Added
  checks: with the Raiders key pressed the board lights the drop squares as the side sees them; Raiders tapped onto a
  hidden army's land drop on a free square in that territory, never on the army's square; Marine taps on a hidden
  army's square place nothing and send nothing.
- Fixed (fog, offline and online, `09-movement-and-attack-rules.js`, `17-selection-and-input.js`): the lit Raider
  drop squares skipped every square holding an enemy, seen or not, so in fog the one dark square in an enemy
  territory showed where its hidden army stood (2,700 hidden enemies in 6 games, 40 turns where the board gave them
  away). The board now lights drops as the side sees them (`getMarineRaiderDeploymentTiles(state, owner, true)`);
  the drop itself still checks every unit, as the server does, so a Raider tap on a lit square that holds a hidden
  enemy is refused ("Raiders can't drop there.", like a move into hidden ships) and a world-map tap on that land
  drops them on another free square there. Fails before, passes after. The computer never buys Raiders.
- Results: seeds 1-2, 12 games, 1,334 picks compared online, 4,594 hidden enemies while the Raiders key was lit
  (32,541 drop squares checked), 28 Raider drops, 6 tapped onto a hidden army, 13 Marine taps on a hidden army's
  square. Classic map checked by hand in a foggy game: a lit drop square with a hidden Marine refuses with the toast,
  builds nothing.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. Motion switch, reload mid-roll, passport, stale pick, close-call text and
  200 Boss-v-Weekend games (no stalls) pass; `server/msgRooms.ts` request handling read through (bad payloads are
  refused, not thrown). The open layout fixes are still in `js/ui.js` / `css/app.css`, held by the unmerged branch
  claude/project-thread-ik0bhd (free under the 3-day rule from 2026-12-22 01:35 UTC).
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, board-patch, text-fit, world fog build
  parity (seeds 1-2).

## 2026-12-20 18:17 UTC: rules audit (aircraft and ships striking armies on the world map in fog and storms, through a person's taps, offline and online): rules held, nothing to fix; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (497def4 / bf6a537, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797788538-5223) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-fog-strike-people-parity.mjs`, built
  on `world-strike-people-parity.mjs` (same taps: a plane or ship picked then an enemy territory, the strike card's
  Fire, "Attack with troops instead", "Fire ships/aircraft instead"; same online replay from the seat's own device,
  refused from another), in foggy and stormy games on the world map and Three Isles, 2-4 fleets, free-for-all and
  teams. Added checks: a picked plane or ship never lights a hidden army as a target, and a tap on that army's land
  arms no shot at it; with nothing picked, a tap on a hidden army's land opens no strike card; a shot at a hidden
  army that the shooter could make in clear weather is refused by the client rules and by the server's 'attack'
  message; the strike card only fires at armies the person saw.
- Results: seeds 1-3, 30 games, 7,655 picks compared online (311 strikes and 136 strike cards fired by people), 4,757
  targets lit (none hidden), 22,209 bare taps and 98,862 taps with a unit picked on hidden armies' land (none armed a
  shot), 10,653 shots at hidden armies, all refused offline and online. Nothing to fix.
- Test note: the check names new ships before each pick, as the real game does on every redraw; without that the
  server's ship naming drew on the same dice after the first shot of a volley and the dice parted (not a rule
  difference).
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. 51 unit tests and the atlas (search, tap targets, route stops, private
  obstacles), expedition replay and living-trails browser tests pass; `js/badges.js` and `js/hand.js` read through,
  clean. The open layout fixes are still in `js/ui.js` / `css/app.css`, held by the unmerged branch
  claude/project-thread-ik0bhd (last changed 2026-12-19 01:35 UTC; free under the 3-day rule from 2026-12-22 01:35).
- Verified: build (no client change), syntax, types, server tests (276), ui-smoke, full-game, text-fit, world fog
  strike parity (seeds 1-3).
- Offline copy: no game file changed, so nothing to republish (still 1797788538-5223).

## 2026-12-20 17:17 UTC: rules audit (the world map in fog and storms through a person's turns, offline and online): the board lit Risk battles and shore assaults against armies the person couldn't see, and a tap on their land opened the battle card, fixed; marches and landings into hidden armies agree offline and online; layout clean; MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (3383d85 / b6c4ab0, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. The
  offline copy (1797785830-c47d) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-fog-people-parity.mjs`, built on
  `world-flag-people-parity.mjs` (same taps and online replay), foggy and stormy games, world map and Three Isles,
  2-4 fleets, free-for-all and teams, carrier, King of the Hill and domination. Checks: the board never lights a
  battle against an army the person can't see; a tap on a hidden army's land with nothing picked up opens no battle
  card against it; marches and landings into hidden armies play the same offline and online.
- Fixed (fog, `12f-risk-armies.js`, offline and online): an army's targets and a ship's shore assaults lit every
  enemy army next door, hidden or not. The hidden army's counter isn't drawn, but its land turned red, so fog showed
  where it was (about half the lit battles in fog were against hidden armies: 1,020 in 10 games). A tap on that land
  with nothing picked up also opened the battle card. Now only armies the side can see are lit or offered; the
  computer already plays from that view (`15f-cpu-fog.js`). A march into the hidden army's land still goes, and the
  army is seen once troops stand beside it. Fails before, passes after.
- Results: seeds 1-3, 26 games, about 6,600 picks compared online, about 1,500 battles lit (none hidden after the
  fix), 56 marches and landings into hidden armies, 619 taps on hidden armies' land checked.
- Layout (priority B): `tests/e2e/text-fit.mjs` at 393x852, 393x660, landscape and desktop: clean.
- MSG (priority D): no game fix this run. 150 computer-only games (both modes, 2-4 drivers, three levels) with every
  log line scanned for broken text: clean; the online room view keeps other drivers' scouting private; 51 unit tests
  pass. The open layout fixes are still in `js/ui.js` / `css/app.css`, held by the unmerged branch
  claude/project-thread-ik0bhd (last changed 2026-12-19 01:35 UTC; free under the 3-day rule from 2026-12-22 01:35).
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, text-fit, world fog parity (seeds 1-3).

## 2026-12-20 16:17 UTC: rules audit (Capture the Flag and Smear the Engineer on the world map through a person's turns, offline and online): a troop carrying a flag that fell in a land battle took the flag with it for good, both engines, fixed; online refused an army marching with its flag carrier, fixed; a harbor that took the last territory didn't end the game, both engines, fixed; layout clean (world map flag goal lines added to text-fit); MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (5947786 / 2e8c4b3, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797782008-486d) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-flag-people-parity.mjs`, built on
  `world-score-people-parity.mjs` (same taps and online replay), Capture the Flag and Smear the Engineer games only,
  world map and Three Isles, 2-4 fleets, free-for-all and teams. Checked on every board: each flag is loose or held by
  a live unit that may carry one (no aircraft), on its square, and every unit marked as carrying a flag holds it;
  Engineer Points move only at the start of a fleet's own turn, by 1 when it carries the Engineer flag; the winner is
  set when the rules say (every territory, else a captured flag home at an allied yard, else 5 Engineer Points) and
  a finished game takes no more picks, offline or online; the goal panel names each fleet's Engineer Points.
- Fixed (rule restored, both engines, `shared/world-map.js`): a troop carrying a flag (a SEAL swims onto one and
  carries it ashore) that fell in a Risk battle was removed with the flag still marked as held by it, so the flag
  was gone for the rest of the game (Capture the Flag couldn't be won with it; in Smear the Engineer nobody could
  score again). Fallen troops now drop their flag on their square, as a sunk ship does ("... flag was dropped at").
  A flag also follows its troop when troops gather on one square or advance after a battle. Test:
  `server/tests/world-flag-drop.test.ts` (fails before, passes after).
- Fixed (online, `server/roomManager.ts`): troops in a world-map territory stand on one square, so the troop
  carrying a flag is always in the army; offline the army marches with it (the flag goes along), online refused
  the march ("Units carrying a flag or SEAL Team must move alone."). A land army of troops is now exempt online, as
  it is from the stack limit. Test added to `server/tests/world-army-march-online.test.ts`.
- Fixed (win condition, both engines): building a harbor with an assault ship on the last territory a side lacked
  didn't check for a winner, so the game went on until some later pick (`applyLocalCaptureIsland`, server
  `captureIsland` now call `updateWinner`). Test added to `server/tests/world-harbor-capture.test.ts`.
- Not changed, logged as an owner question: a lone Marine marched into a one-square territory (Western Europe)
  where its own helicopter hovers boards the helicopter instead of holding the land (seen once in 24 games).
- Results: seeds 1-3, 24 games, about 7,100 picks compared online, about 12,000 boards checked for flags, 22
  pickups, 346 Smear turn starts (42 Engineer Points), 17 wins (one by a flag brought home).
- Layout (priority B): `tests/e2e/text-fit.mjs` now also opens the world map's goal line for Smear the Engineer
  (Engineer flag carried, long fleet names) and Capture the Flag at 393x852, 393x660, 852x393 and 1440x900: clean.
- MSG (priority D): no game fix this run. The engine, `server/msgRooms.ts` and the trail list read through again;
  51 unit tests and the a11y, dice, dashboard, trail list and full-game browser tests pass with no console errors.
  The open layout fixes are still in `js/ui.js` / `css/app.css`, held by the unmerged branch
  claude/project-thread-ik0bhd.
- Verified: build, syntax, types, server tests (276), ui-smoke, full-game, text-fit, world flag parity (seeds 1-3),
  world scoring, world action, world battle, winner, post-move and movement parity.
- Offline copy: updated right after the live push (shared/world-map.js by an in-place edit, then
  nw/js/14-local-engine.js), version 1797785830-c47d; both files' hashes match the build.

## 2026-12-20 15:17 UTC: rules audit (King of the Hill and domination on the world map through a person's turns, offline and online): an assault ship's "Build harbor" took land from under an enemy army (the Hill too), both engines, fixed; a lone Marine marched or landed onto its own helicopter's square climbed aboard instead of holding the land, fixed; scoring, winners and goal panels held; layout clean (world map goal lines added to text-fit); MSG: checked at four sizes, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (a78e840 / 2dfcfa6, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797778272-ccfb) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-score-people-parity.mjs`, built on
  `world-action-people-parity.mjs` (same taps and online replay), King of the Hill and domination games only, world
  map and Three Isles, 2-4 fleets, free-for-all and teams. Added checks: Hill Points move only at the start of a
  fleet's own turn, by 1 when it holds the Hill territory then and 0 when not, and online gives the same points;
  land never changes hands to a side while only another side's troops stand in it; the winner is set exactly when
  the rules say (every territory, else first to 5 Hill Points with the tie rule, else last side standing in
  domination) and the turn can't be ended after a win, offline or online; the goal panel drawn by the real
  `renderGame` names each fleet's points, the Hill territory and its holder, and domination's enemy count.
- Fixed (rule restored, both engines): an assault ship's "Build harbor" on a world-map territory ignored the army
  standing in it, so for 2 materials a ship took enemy-held land (the Hill included) from under the enemy's troops
  and built a dock there. It now follows the troops' rule like a march or a SEAL raid: no harbor while any enemy is
  in the territory (`WorldMap.canTakeTerritory`, `getCapturableIslandsForUnit`, `applyLocalCaptureIsland`, server
  `captureIsland`). Test: `server/tests/world-harbor-capture.test.ts` (fails before, passes after).
- Fixed (tap layer, `12f-risk-armies.js`): marching or landing ONE Marine into a territory sent it to the army's
  square even when the fleet's own helicopter sat there, and a lone Marine moved onto a transport climbs aboard, so it
  ended in the air instead of holding the land ("1 sent, 0 arrived"). The square is now one where it stays ashore
  when there is one (`pickTroopCell`).
- Not changed, counted: troops can stand in land another side still owns (its last defender struck from the air)
  without taking it until they move in again (seen 5 times in 36 games); logged as an owner question.
- Results: seeds 1-3, 36 games, about 9,300 picks compared online, 544 turn starts checked for Hill Points (93
  points paid), 27 wins (each with a late end of turn refused online), about 2,000 goal panels read.
- Layout (priority B): `tests/e2e/text-fit.mjs` now also opens the world map's goal line for King of the Hill (the
  longest territory name, long fleet names) and domination at 393x852, 393x660, 852x393 and 1440x900: clean.
- MSG (priority D): no game fix this run. A full game at 360x640, 393x660, 740x360 and 1280x800 scanned every step for
  text out of its box: only CSS clipping in css/app.css (score chip names, gear chip names at 360 px), which the
  unmerged branch claude/project-thread-ik0bhd holds; journey, h2h, trail-list, dice, dashboard and the 51 unit tests
  pass. One suspected log bug (a capped dead-on named in the damage line) proved unreachable.
- Verified: build, syntax, types, server tests (271), ui-smoke, full-game, text-fit, world scoring parity (seeds
  1-3), world action and elite parity (the march change).
- Offline copy: updated right after the live push (shared/world-map.js by an in-place edit, then nw/js/09-movement-
  and-attack-rules.js, 12f-risk-armies.js and 14-local-engine.js), version 1797782008-486d.

## 2026-12-20 14:17 UTC: rules audit (Marine Raiders and SEAL Teams on the world map through a person's taps, offline and online): a SEAL raid took land enemy troops still held, both engines, fixed; the boarding sheet sent SEALs that swam beside the ship, fixed; the best-of-two dice and loss order held; layout clean (battle card with Raiders and SEALs added to text-fit); MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (0df9711 / 73c43f3, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797775843-a076) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-elite-people-parity.mjs`, built on
  `world-action-people-parity.mjs` (same games and taps), with about a third of every fleet's Marines made Raiders or
  SEALs as they appear and SEALs aboard a person's ships; a person also presses the SEAL raid key on any target it
  lists. Checked: online from the seat's own device gives the same board (another person's device refused); in the
  first round of every battle with elites the best-of-two dice are as many as the Raiders/SEALs in the fight (the
  troop that stays home is a Marine when there is one; 3/2 dice limits); after "Roll once" the cheapest troops fell
  first (Raiders, Marines, SEALs, the lead last); SEAL raids spend the SEAL and the ship's action.
- Fixed (rule restored, both engines): a SEAL raid from a ship next to enemy land took the whole territory with the
  enemy's troops still standing in it (the world map's rule: land changes hands only when no enemy is left in it,
  `applyTroopCaptures`), and flipped only a dock on the territory's first square. Now the raid key lists only land
  no enemy holds, both engines refuse the rest (`WorldMap.canSealRaidTerritory`), and a raid takes the land as troops
  do, docks and stored resources included (`WorldMap.takeTerritoryBySealRaid`; `08-unit-rules.js`,
  `14-local-engine.js`, `server/gameEngine.ts`). Test: `server/tests/world-seal-raid.test.ts` (fails before, passes
  after). Owner question added to the backlog: whether a world-map SEAL raid should do something else.
- Fixed (tap layer): the army's boarding sheet sent the army's first movers, often SEALs, which swim, so they ended
  on the ship's square without boarding ("boarding 1 put 0 aboard"). It now sends Marines and Raiders (whose room the
  sheet counts); SEALs keep their own Board key (`getArmyBoarders`, `12f-risk-armies.js`).
- Results after the fixes: seeds 1 and 2, 20 games, 5,945 picks compared online, 203 battles with elites (dice
  checked in each first round), 80 "Roll once" loss orders, 98 SEAL raids (58 on land), 1,365 raids on held land
  tried offline (all refused, never listed) and 429 online (all refused). Not reproduced: once, before the boarding
  fix, the server refused a 4-troop march the client allowed ("Destination is not a valid move"); not seen in the
  20 games after it.
- Layout (priority B): `tests/e2e/text-fit.mjs` now also opens the battle card with Raiders and SEALs on both sides
  (its "keep the best" note, starred dice counts) at 393x852, 393x660, 852x393 and 1440x900: nothing out of its box.
- MSG (priority D): no game fix this run. `tests/phone.mjs`'s turn-pill checks pass now (no FAIL up to batch 24);
  the layout fixes still wait on the unmerged branch claude/project-thread-ik0bhd (js/ui.js, css/app.css).
- Offline copy: updated right after the live push (shared/world-map.js by an in-place edit, then nw/js/08-unit-rules.js,
  12f-risk-armies.js and 14-local-engine.js), version 1797778272-ccfb.
- Verified: build, syntax, types, server tests (269), ui-smoke, full-game, text-fit, world elite parity (seeds 1
  and 2).

## 2026-12-20 13:17 UTC: rules audit (aircraft and ships striking armies on the world map through the real taps, offline and online): the rules held; computer world-map stand-offs: it stopped buying Marines that only sit at its shipyard, so stuck games end; layout clean (strike cards added to text-fit); MSG: checked, nothing to fix outside the files an open branch holds
- Run note: hourly run, both games. The two mains had the same files (0e807de / 96ce419, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797771036-1fd9) was current at the start.
- Rules audit, this run's area: the queue's next item. New check `tests/e2e/world-strike-people-parity.mjs`: world map
  (and Three Isles) games from the lobby's settings (2-4 fleets, free-for-all and teams, carrier / domination / King
  of the Hill), people and computers mixed. A person's picks go through the taps on a phone: a plane or ship picked,
  then any square of an enemy territory it can hit (the attack card, Fire); nothing picked, an enemy army tapped (the
  strike card listing every ship and plane in reach, Fire); the same card's "Attack with troops instead", then Roll
  once or Blitz; an army picked up and an enemy army next door (the battle card), then "Fire ships/aircraft instead"
  and Fire. Every pick's messages go to a server room from the seat's own device (between a volley's shots the
  server's answer is the offline result) and must leave the same board; the same messages from another person are
  refused. Also checked offline: each pick does something; the card is the one the taps call for; a strike fights no
  troop battle, fires only the player's own ships and aircraft, the picked unit among them (the volley fires the
  ones out of return fire's reach first, so the picked one may not be needed), and hurts only enemies in the tapped
  territory (own units only by return fire on a shooter or those aboard it, never an ally); "Attack with troops
  instead" fights the troop battle; "Fire ships/aircraft instead" fires and fights none. Rules: clean (seeds 1 and
  2, 28 games, 7,477 picks compared, 6,107 wrong-device tries, 191 strikes by a picked unit (119 aircraft, 72
  ships), 167 strike cards fired, 32 "troops instead" battles, 15 "ships/aircraft instead" volleys, 268 troops
  destroyed). Nothing to fix.
- Computer (backlog item "World map stand-offs", main cause fixed): with nothing else affordable a computer fleet
  bought a Marine at its shipyard every turn, and a +240 "spend, the dock can wait" pull in `getCpuBuildAdjustment`
  made that the top pick; those Marines stand on the yard's water until a ship carries them, so stuck games had 35-70
  of them parked at a Three Isles yard (721 on the world map) and nothing else built for 40 turns. Now, with two
  already waiting, the computer saves the money instead (a transport or a warship scores well once affordable), and a
  Marine drop on a territory whose army is already 8+ and not outnumbered by more than a quarter is skipped too
  (`15b-cpu-world.js`, `15c-cpu-brain.js`; a per-seat switch, `cpuStandoffSaveOff`, for benches). Measured with the
  new `tests/e2e/world-standoff-bench.mjs` (Hard fleets, 2 fleets, carrier games): Three Isles to turn 40, 48 of 48
  games end vs 36 of 48 before (seeds 4 and 5); world map to turn 30, 8 of 8 vs 6 of 8; one fleet with the change
  against one without (3 seeds, 72 games), the one with it won 40 of 62 finished games.
- Layout (priority B): `tests/e2e/text-fit.mjs` now also scans the world map's strike card (an F-35 over an enemy
  army, nothing picked: "Attack with troops instead", the Army chip) and the battle card with "Fire ships/aircraft
  instead" at 393x852, 393x660, 852x393 and 1440x900, and checks the switch key is there: nothing out of its box.
- MSG (priority D): no game fix this run. Checked: the log text of 16 computer-only games, `js/online.js`, a hands-on
  game at 852x393 and 393x660, and 16 browser tests (all pass; passport failed once under load, passes alone). The
  layout fixes still wait on the unmerged branch claude/project-thread-ik0bhd (js/ui.js, css/app.css);
  `tests/phone.mjs` stops at its turn-pill check (a test to update).
- Verified: build, syntax, types, server tests (267), ui-smoke, full-game, text-fit, world strike parity (seeds 1
  and 2), CPU world game parity (4 games).
- Offline copy: updated right after the live push (2 files: Naval's nw/js/15b-cpu-world.js and 15c-cpu-brain.js),
  version 1797775843-a076.

## 2026-12-20 12:17 UTC: rules audit (a person's world map action phase through the real taps, offline and online): the rules held; three tap-layer problems fixed (a tap right after a march sent online could throw, a helicopter over land offered a landing that did nothing, the "keep attacking" note named the wrong land or stayed silent); layout clean (march sheet and battle card added to text-fit); MSG: the 2H help said "every stage" on an obstacle, fixed
- Run note: hourly run, both games. The two mains had the same files (4127d91 / 2e32a3d, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797767493-481a) was current at the start.
- Rules audit, this run's area: the queue's next item, the world map's action phase for a person. New check
  `tests/e2e/world-action-people-parity.mjs`: world map (and Three Isles) games from the lobby's settings (2-4 fleets,
  free-for-all and teams, carrier / domination / King of the Hill), people and computers mixed. A person's action
  phase goes through the real taps on a phone: an army picked up by tapping its territory, then a lit square: a
  territory to march to (the army sheet, a count), a ship alongside to board, an enemy army (the battle card, then
  "Roll once" or "Blitz" pressed on the card); a ship with troops picked, then a shore to land on (the landing sheet)
  or an enemy shore to storm. Every pick's messages go to a server room from the seat's own device and must leave the
  same units, islands, banks, turn, phase and winner; the same messages from another person are refused. Also
  checked offline: a lit square is never refused; a march moves as many as the sheet said and one troop stays; a
  landing puts as many ashore as the sheet said; battles only against enemy troops, led by the player's army; Blitz
  never stops with the fight still on; a win by a crossing leaves a troop at home; after a win the army stays picked
  up to push on, with the "X taken! Those troops can keep attacking." note; after "Roll once" the card comes back.
  Rules: clean (seeds 1 and 2, 20 games, 6,250 picks compared, 5,311 wrong-device tries, 823 marches, 40 boardings,
  166 landings, 275 battles (20 from the sea, 164 Blitz, 111 Roll once, 123 won), 92 armies kept picked up).
- Fixed (tap layer, not rules; offline and online):
  - Online, a tap on the board after sending a march (before the server's answer redraws the board) could throw
    ("Cannot read properties of null"): the army picked up was read from the last redraw, stale by then.
    `handleWorldTerritoryTap` reads it afresh (`12f-risk-armies.js`).
  - A helicopter hovering over land with a Marine aboard offered "Land Marines" and a landing sheet for the land under
    it, and the landing did nothing (both engines treat a move onto the square it rides on as nothing). The landing
    plan and landing square now leave that square out (`getLandingPlan`, `getLandCellFor`).
  - "X taken! Those troops can keep attacking." named the first fresh army on the board, not the land just taken, and
    stayed silent when the same troops took a second territory. It now names the last battle's territory and shows
    for each new one (`noteKeepAttacking`, `12e-risk-rules.js`).
- Layout (priority B): `tests/e2e/text-fit.mjs` now also scans the world map's action phase: the march sheet (two-digit
  counts) and the battle card (Roll once / Blitz, a long fleet name) at 393x852, 393x660, 852x393 and 1440x900, and
  checks each is showing: nothing out of its box.
- MSG (priority D): in 2H with no Re-Gear Kit, the dice tray's Why? help on an obstacle said "Shift to 4H or 4L for
  rerolls on every stage" (an obstacle is one roll); it now says "on this obstacle" (trails unchanged). `js/tray.js`
  (no open branch holds it). Check: tests/twoh-help.mjs (fails before, passes after). Before/after:
  /mnt/project-files/msg-fixes/twoh-obstacle-help-before-after.png. MSG unit tests (51), smoke, offline, a11y,
  dashboard, dice, close-call text, stale pick pass. Layout fixes still wait on the unmerged branch
  claude/project-thread-ik0bhd (js/ui.js, css/app.css).
- Verified: build, syntax, types, server tests (267), ui-smoke, full-game, text-fit, world build parity (4 games),
  world action parity (seeds 1 and 2).
- Offline copy: updated right after the live push (3 files: Naval's nw/js/12e-risk-rules.js and 12f-risk-armies.js,
  MSG's js/tray.js), version 1797771036-1fd9.

## 2026-12-20 11:17 UTC: rules audit (a person's world map build phase through the real taps, offline and online): the rules held; layout clean (world map build sheets added to text-fit); MSG: gear card keys told screen readers neither their group nor when they're played, fixed
- Run note: hourly run, both games. The two mains had the same files (52a313b / 301ffc5, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. The
  offline copy (1797763939-ba6d) was current at the start.
- Rules audit, this run's area: the queue's next item, the world map's build phase for a person. New check
  `tests/e2e/world-build-people-parity.mjs`: world map (and Three Isles) games from the lobby's settings (2-4 fleets,
  free-for-all and teams, carrier / domination / King of the Hill), people and computers mixed. A person's build
  phase goes through the real taps: continent Marines placed by tapping a territory (`handleWorldTerritoryTap`) and
  a count on the army sheet (`executeArmySheet`), lit keys from the build menu as drawn, the Marine key then a gold
  territory and a count (the sheet sends one build_unit per Marine), the Raiders key then a territory, regroups,
  and taps that should be refused (land not held, nowhere for Raiders to drop). Every pick's messages go to a
  server room from the seat's own device and must leave the same units, islands, banks, Marines to place, turn and
  winner; the same messages from another person are refused. Also checked offline: Marines land in the tapped
  territory, as many as the sheet said, at that many times the price; Raiders never within 2 of an enemy yard nor on
  an enemy square; placed Marines come off the count; a refused tap changes and sends nothing; the Marines to place
  at the start of a person's turn equal the continent bonus (`getContinentBonus`) and the Place Marines key shows
  that count. Clean: 10 games, 780 picks compared online, 357 wrong-seat tries, 262 people's build picks, 141 turn
  starts (11 Marines granted), 6 placements, 48 Marine buys (69 Marines), 40 yard builds, 2 Raider drops, 10
  refused taps, 11 regroups. Nothing to fix.
- Layout (priority B): `tests/e2e/text-fit.mjs` now also scans the world map's build phase: the Place Marines key,
  the army sheet for continent Marines and for bought Marines (two-digit counts) and the Raiders' drop prompt, at
  393x852, 393x660, 852x393 and 1440x900: nothing out of its box.
- MSG (priority D): a gear card key's screen-reader label (it replaces the card's own text) left out the card's band,
  so screen readers never heard the group or when it's played ("During a roll", "When you'd fail", "Any time"). The
  label now reads e.g. "Winch, Recovery, when you'd fail: ...". `js/hand.js` (no open branch holds it). Check added to
  tests/a11y.mjs (fails before, passes after). MSG unit tests (51), smoke, offline, a11y, phone pass; also run clean:
  layout, fullgame, journey, h2h (200 games), atlas, dice, dashboard, trail-list, reload-roll, passport. The online
  room server (server/msgRooms.ts) read through for bad input: already guarded. Layout fixes still wait on the
  unmerged branch claude/project-thread-ik0bhd (js/ui.js, css/app.css).
- Offline copy: updated right after the live push (1 file: MSG's js/hand.js), version 1797767493-481a.

## 2026-12-20 10:17 UTC: rules audit (a person's Gauntlet and Harbor Town turns through the real tap path, offline and online): the rules held; on world-style maps the Next key handed over armies that had nothing to do, fixed; layout clean; MSG: the dice tray's verdict left out a bump's damage on a pass, fixed
- Run note: hourly run, both games. The two mains had the same files (6b69cb2 / e598ba9, histories differ); nothing
  new from ChatGPT (codex/nw-cic-13 appeared on mj-games, unmerged, not touched). Busy check: every commit in the last
  90 minutes is an hourly run's, so both games were free. No other run was working. The offline copy
  (1797760616-90df) was current at the start.
- Rules audit, this run's area: the queue's next item, a person's Gauntlet turns through the real tap path. New check
  `tests/e2e/gauntlet-people-parity.mjs`: Gauntlet and Harbor Town games from the lobby's settings (solo / co-op,
  normal / Extreme, random, Open Ocean and Three Isles boards); the friendly seats are people (co-op: two people
  passing the device or a person with a computer ally), the wave fleets computers at levels 1-5. A person plays as on
  the board: in the build phase a key from the build menu as drawn (`renderBuildButtons`, lit keys only, pressed
  through `buildUnit`; on Three Isles the Marine key's gold square tapped); in the action phase a unit handed over by
  the Next key (`selectNextReadyUnit`) or picked by hand, then a lit square (`handleTileClick`), or an attack. Every
  pick is sent from the seat's own device to a server room with the same dice and must leave the same round, round to
  come, Harbor Town counts, turn, phase, winner, banks and units; the same message from the other person's device is
  refused. Offline: a lit key is never refused and builds at the side's own yard (Harbor Town: the shared yard); the
  Next key only hands over the person's own units that can still move or shoot; no attack on your own side; the
  escort rule; rounds move on only at a turn's end and one at a time. The round banner, drawn by the real
  `applyGameState` for each round as it arrives, says that round once. Rules: clean (seeds 1 and 2, 24 games,
  16,215 picks compared, 4,250 wrong-device tries, 851 build keys (15 Marines placed on Three Isles), 2,157 Next
  presses, 55 rounds moved on, 2 harbor captures, 57 banners).
- Found by it (Next key, not a rule): on world-style maps (Three Isles here, every world map) an army moves by
  territory, never inside its own, but the Next key counted a troop as ready when it could reach another square of
  its own territory, so it handed over (and counted, "Next · 3") an army whose board lit nothing: on an island with
  no ship alongside, a person pressing Next got a selection with nothing to tap. The Next key now counts a world
  army only when the board would light a square for it (`getArmyTargets`: march, board, attack), as it does for
  ships (`12b-battle-feel.js`). The check fails before (4 armies in one Three Isles game), passes after.
  `world-move-parity.mjs` (Three Isles), UI smoke, full game and text fit pass.
- Layout (priority B): Gauntlet and Harbor Town co-op at 393x852, 393x660, 852x393, 1440x900 and 320x568: the
  turn, the Next key's pick, the build menu with money to spend and the final round banner, scanned with
  text-fit's check: nothing out of its box.
- MSG (priority D): after a bump the d8 is taken as damage on a pass too (engine `passStage`), but the dice tray's
  verdict only counted close calls: a bumped pass read "Clear by 3" and then took 5. It now says "Clear by 3 · 5 dmg"
  ("Dead on · 6 dmg" with a 4 bumped; none with Spotter; capped by Skid Plates as the engine caps it). `js/tray.js`
  (not held by any open branch). Check: tests/close-call-text.mjs, five bump cases (fail before, pass after; compares
  the tray with the engine's commit on a copy); fits at 320 and 360 px. Before/after:
  /mnt/project-files/msg-fixes/bump-damage-verdict-before-after.png. Rule question logged (Spotter and a failed
  bumped roll). MSG unit tests (51), smoke, offline, layout, a11y, dice, stale pick, motion switch pass.
- Offline copy: updated right after the live push (2 files: the Next key and MSG's dice tray), version
  1797763939-ba6d.

## 2026-12-20 09:17 UTC: rules audit (the Gauntlet's wave spawns and round hand-over over whole games, offline and online): the rules held; "END PHASE" spilled out of its key on phones when Attack shared the dock, fixed; MSG: the dice tray's "Dead on · 2 dmg" ignored Spotter and Skid Plates, fixed
- Run note: hourly run, both games. The two mains had the same files (0866eb6 / a2def35, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797757701-7a15) was current at the start.
- Rules audit, this run's area: the queue's next item, the Gauntlet's wave spawns and round hand-over. New check
  `tests/e2e/gauntlet-wave-parity.mjs`: Gauntlet games (and Harbor Town, whose later rounds hand over by turn counts)
  from the lobby's settings (solo / co-op, normal / Extreme, Open Ocean, random and Three Isles boards), the computer
  at levels 1-5 in every seat, played through offline; every pick is also sent from the same board to a server room
  with the same dice. After each one the round, the round still to come, whose turn, the phase, the turn number, the
  winner and Harbor Town's turn counts must match, and for all but dice actions every unit (square, HP, owner, what
  it rides on), so each wave that arrives must land on the same squares with the same aircraft and troops aboard.
  Every new wave is checked against the agreed rules: the round's listed wave per wave fleet (plus a flag bridge per
  admiral in rounds 9 and 10), on water, off the yards, on open water when there is any, ships on at most two
  squares, aircraft aboard a ship of the wave, Marines and SEALs aboard their transport; a Gauntlet round moves on
  only once the last wave is gone, one round at a time; each wave fleet gets a turn before the next wave; a win
  before round 10 is cleared fails. Rules: clean (seeds 1 and 2, 12 games each, ~11,800 picks compared, 87 waves
  compared unit for unit, rounds up to 10). One thing for the owner (logged in the backlog, not changed): on Three
  Isles, holding every territory wins in any mode (as agreed), so a Gauntlet there was won in rounds 2-4 by taking
  the islands, 7 of 24 games; both engines agree.
- Layout (priority B): portrait phones at a turn's start with enemies in reach (the dock holds Attack, End Phase,
  More and Next): Attack kept the 40% width meant for its own row, so "END PHASE" ran 10-18 px out of its key over
  More (393x852 and 393x660; text-fit missed it because the key lets text show). In the one-row portrait dock a
  context key now shares the row like the others (`06-phone.css`); landscape unchanged. text-fit now fails a dock key
  whose label spills out (fails before, passes after). Before/after:
  /mnt/project-files/naval-fixes/end-phase-key-before-after.png. Gauntlet and Harbor Town screens (opening, round 10
  arriving, won) at 393x852, 393x660, 852x393 and 1440x900: no other text out of its box. Build, syntax, types,
  server tests (267), UI smoke, full game and text fit (4 screens, 18 views) pass.
- MSG (priority D): the dice tray's verdict on a pass by 0 or 1 said "Dead on · 2 dmg" / "By 1 · 1 dmg" even with
  Spotter working (no close-call damage) or Skid Plates capping the turn at 3; it now says what the engine will take
  ("Dead on" with Spotter, "Dead on · 1 dmg" with 2 taken under Skid Plates). `js/tray.js` (not held by any open
  branch). Check: `tests/close-call-text.mjs` (fails before, passes after; compares the tray with the engine's
  commit on a copy). Before/after: /mnt/project-files/msg-fixes/spotter-dead-on-before-after.png. Also: 120 computer
  games' log lines scanned for broken text: clean. MSG unit tests (51), smoke, offline, layout, a11y, dice, stale
  pick, motion switch and reload-roll checks pass.
- Offline copy: updated right after the live push (2 files: Naval's phone styles and MSG's dice tray), version
  1797760616-90df.

## 2026-12-20 08:17 UTC: rules audit (Harbor Town's shared yard over whole games, offline and online): the rules held; a computer fleet whose way to the yard went round its island stayed parked for good, fixed; MSG: checked, clean
- Run note: hourly run, both games. The two mains had the same files (d445641 / 6d0ca9e, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797752533-033e) was current at the start.
- Rules audit, this run's area: the queue's next item, Harbor Town's shared yard. New check
  `tests/e2e/harbor-yard-parity.mjs`: Harbor Town games from the lobby's settings (solo / co-op, normal / Extreme), the
  computer at levels 1-5 in every seat, played through offline; every pick is also sent from the same board to a
  server room (dice actions with the same dice). After each one the yard's holder, the capture, the round, the round
  still to come and the round's turn counts must match (and the units, for moves, builds and phase ends); the yard
  changes hands only under a ship of the new holder; builds land only at a yard of the builder's side; every dozen
  actions each friendly fleet is handed the build phase and asked to build a destroyer and a submarine and repair its
  carrier at the central yard, held as it is, by itself and by an ally: both engines give the same answer. Rules:
  clean (seeds 1 and 2, 8 games each, ~5,500 picks compared, ~6,000 probes). Builds at an ally's yard are taken and
  repairs there refused in both engines (the open owner question on repairs at a teammate's yard). Play: in a solo
  Extreme game the computer's fleet (carrier and amphibious ship two squares from the yard, waves all sunk) ended
  every turn without moving for 170 turns: the yard sits behind its island and the harbor pull (`15-cpu-ai.js`)
  measured the straight line, so every first move of the way in scored as moving away. Ships now go by sea distance
  round land (`getCpuHarborSeaDistance`, new); marines keep the straight line. Matters in co-op with a computer ally
  and for any computer seat. The check now fails on such a stall (fails before the fix, passes after); that game
  now ends. Harbor Town only, so no level bench.
- Layout (priority B): text fit (4 screens, 18 views): pass. Build, syntax, types, server tests (267), UI smoke and the
  full game pass; CPU waves and CPU turn parity checks pass.
- MSG (priority D): no new problem found outside the files the unmerged branch claude/project-thread-ik0bhd holds
  (`js/ui.js`, `css/app.css`; the open layout fixes still wait on it): 480 computer-only games (~192,000 actions,
  none refused, none stalled), `js/online.js` read through, a solo game scanned at 320x568, 568x320, 393x660 and
  1280x800 (only toasts and a banner caught mid-slide, in ui.js/app.css). MSG browser tests pass. No game file changed.
- Offline copy: republished right after the live push (1 file: the Naval computer file), version 1797757701-7a15.

## 2026-12-20 07:17 UTC: rules audit (the computer's torpedoes, Tomahawks and special weapons at escorted ships, offline and online): the rules held; it scored torpedoes and Tomahawks as if escorts weren't there, fixed; MSG: a tied trail list finish now says what decided it
- Run note: hourly run, both games. The two mains had the same files (4c62a71 / 67c68f6, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797749361-ccbd) was current at the start.
- Rules audit, this run's area: the queue's next CPU item, the computer's strikes at escorted ships. New check
  `tests/e2e/cpu-strike-parity.mjs`: boards in a 4-fleet team game, the computer at levels 1-5 with submarines
  (torpedo), destroyers and battleships (Tomahawk), cruisers (SM-6), F/A-18s (Harpoon) and B-2s (JASSM) in reach of a
  cluster of enemies (escort destroyers on some ships, some at 1 HP; aircraft with flares; a teammate's and its own
  units about). It plays its whole action phase; every action goes through offline and its online message through
  the server room; no strike names or hurts its own side; every strike keeps the escort rule offline and online, and
  torpedoes and Tomahawks (no dice) leave the same HP in both engines. Rules: clean (seeds 1 and 2, 600 boards each:
  ~6,000 actions, ~1,070 strikes, none refused). Play: each strike is compared with the same weapon at every other
  target it could hit. The computer scored a torpedo or Tomahawk at an escorted ship by the ship's full value (escorts
  ignored) and never counted the escorts a strike sinks on the way, so it often hit a lone 1 HP destroyer instead of
  a ship whose 1 HP escort and the ship itself would both have gone down. Fixed (better play, no rule change):
  `getCpuStrikeOdds` (`15a-cpu-tactics.js`, new) lands a strike as the engines do (escorts first, flares spoil a
  lethal hit); torpedoes, Tomahawks and special weapons now score what reaches the target, the kill odds and the
  escorts hurt or sunk (`15-cpu-ai.js`). Value given up per strike, levels 2-5: seed 1 8.7-12.9 -> 4.4-6.9, seed 2
  6.9-10.8 -> 3.2-5.8. The check now fails above 12. Level 5 v level 3, 50 games: ahead in 33, behind in 15. CPU
  focus, pattern, turn and mode parity checks pass.
- Layout (priority B): text fit (4 screens, 18 views): pass. Build, syntax, types, server tests (267), UI smoke and the
  full game pass.
- MSG (priority D): one fix outside the files the unmerged branch claude/project-thread-ik0bhd holds (`js/ui.js`,
  `css/app.css`; the five open layout fixes still wait on it): a trail list game ending with no trail left that can
  add to anyone's list logged "X wins with the fullest list." even when lists were tied and points decided it; it now
  says which tie-break decided it (`js/engine.js`, new test in `tests/expedition.test.mjs`). MSG unit tests (51),
  smoke, offline and trail list checks pass.
- Offline copy: republished right after the live push (3 files: the two Naval computer files and MSG's engine),
  version 1797752533-033e.

## 2026-12-20 06:17 UTC: rules audit (the computer's focus fire, offline and online): every action went through and the rules held; the computer fired at escort destroyers instead of the ships they guard, fixed; MSG: reloads in the middle of a trail run checked (yours and a computer's), clean, check added
- Run note: hourly run, both games. The two mains had the same files (477d425 / 94e82ea, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797745743-14d5) was current at the start.
- Rules audit, this run's area: the queue's next item, the computer's focus fire. New check
  `tests/e2e/cpu-focus-parity.mjs`: boards in a 4-fleet team game, the computer at levels 1-5 with 2-4 warships in reach
  of a cluster of enemies (some damaged, some ships with escort destroyers, some escorts down to 1 HP, a teammate's and
  its own units about). The computer plays its whole action phase; every action goes through offline and its online
  message through the server room; no attack names or hurts its own or a teammate's unit. For every shot, each other
  target that ship could have fired at is tried 100 times through the engine and the values compared. Rules: clean
  (seeds 1 and 2: ~1,600 actions, none refused, no friendly hits). Play: levels 2-5 often fired at an escort destroyer
  when firing at the ship it guards was clearly better (37% of the shots where that came up, seed 1): under the escort
  rule a shot at the guarded ship hits the escort just the same and what's left over reaches the ship, but the computer
  scored any shot at an escorted ship as doing nothing (`getCpuAttackOdds` counted 0 damage and took 70+ points off) and
  scored a shot at a ship by its dice as if no escort were there. Fixed (better play, no rule change):
  `getCpuEscortSpread` (`15a-cpu-tactics.js`, new) lands each number of hits as `NavalExtras.soakHitsWithEscorts` does;
  the odds count only what reaches the target, credit the escorts sunk or hurt on the way as a shot at them would, and a
  shot at an escort loses the hits it would waste when the ship it guards was in reach; the plain score counts escort
  hits too (`15-cpu-ai.js`); levels 4-5 look ahead from every number of hits with the escorts hurt
  (`evaluateCpuEliteAttack`, `15e-cpu-elite.js`). After: 12 of 251 such shots at levels 2-5 (5%, two seeds), value given
  up per shot down at levels 3-5 (e.g. seed 1 L4 13.6 -> 8.1). The check now fails at over 25%. Whole games: Hard with
  the fix vs Hard without, 400 games mirrored by seat, 125 wins to 123 (even: no weaker, no measurably stronger);
  level 5 v level 3 (100 games): 36 wins, 9 losses. CPU pattern, turn and mode parity checks pass.
- Layout (priority B): text fit (4 screens, 18 views): pass. Build, syntax, types, server tests (267), UI smoke and the
  full game pass.
- MSG (priority D): no new problem found outside the files the unmerged branch claude/project-thread-ik0bhd holds
  (`js/ui.js`, `css/app.css`; the five open layout fixes still wait on it). Checked: a reload in the middle of your own
  trail run brings back the same stage with the dice tray, and a reload while a computer is mid-run lets it finish and
  hand the game on, at 393x852 and 852x393, no console errors. New check `tests/reload-roll.mjs`. `server/msgRooms.ts`
  and `js/online.js` read through again (bad requests, profile credit, reconnects): nothing to fix.

## 2026-12-20 05:17 UTC: rules audit (the computer's battleship fire patterns, offline and online): it never used them; levels 2-5 now pick one when it's worth more and the rules hold; world map: a Marine on a helicopter "moving" onto its own square, offline and online now agree; MSG: the dice tray and rig card ignored Reduce Motion switched on mid-game, fixed
- Run note: hourly run, both games. The two mains had the same files (1323fd1 / 5fd19b0, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797741190-cc8a) was current at the start.
- Rules audit, this run's area: the queue's next item, the computer's use of battleship fire patterns. Finding: the
  computer never used them (every computer attack was sent without an `attackMode`, so a battleship always fired its
  three dice at the target, even with an escort soaking them all and enemies next door). Better play, no rule change:
  `client/src/app/15g-cpu-patterns.js` (new, wraps `chooseCpuAction` last) picks the pattern for a battleship shot the
  computer has already chosen, at levels 2-5: each way to fire is followed die by die as the engines land it (escorts
  soak a hit on their fleet's other units, gunfire at a destroyer is shared round the destroyers there, flares spoil a
  lethal hit, bonus dice on the target), every outcome is counted, and a pattern is taken only when it beats the plain
  shot by 8%. In fog only enemies the fleet can see count. Zombie fleets and the world map keep the plain shot.
  `executeCpuAction` now sends the pattern offline and online. New check `tests/e2e/cpu-pattern-parity.mjs`: boards in a
  4-fleet team game, the computer at levels 1-5, clear and fog, escorts, splash squares with enemies, own and
  teammate's units; 400 shots per board through each engine. Seeds 1 and 2 (200 boards each) pass: engines agree, no
  own or teammate's unit hit, nothing outside the pattern hit, the target never hit while its escort is afloat, every
  pick offered by the card and taken by the server room, level 1 never picks one, fog picks unchanged with the hidden
  enemies removed. Patterns picked on 85 and 91 boards; each removed ~45-49 more enemy value per shot on average than
  the plain shot (worse on 1 board). A whole-game strength bench is left for later (backlog). cpu-mode-parity passes.
- World map (backlog [2], found 2026-12-20 00:17): the computer listed a "move" for a Marine aboard a helicopter onto
  the square it was already on. Offline the Marine stepped off and back aboard and was marked as moved for the turn;
  online `applyMove` does nothing for a move that goes nowhere. Online is right (nothing moved): `resolveMoveOnState`
  now returns no change for it too, and `getCpuWorldExtraActions` (`15b-cpu-world.js`) no longer lists it.
  `undo-game-parity.mjs` checks the moved mark for units on a transport again: seeds 1 and 2 pass (16 games each).
- Layout (priority B): text fit (4 screens, 18 views): pass. Build, syntax, types, server tests (267), UI smoke and the
  full game pass.
- MSG (priority D): with the game open, turning on the device's Reduce Motion didn't reach the dice tray or the rig
  card: both read the setting once when the page loaded, so the rig still drove along the trail strip after a stage
  and the transfer case knob still slid. Both now follow the device setting when it changes (the game's own Calm
  setting still counts), `js/tray.js`, `js/dashboard.js`. New check `tests/motion-switch.mjs` (each half fails before,
  passes after). MSG unit tests (50), smoke, offline, dice, dashboard, a11y, stale pick and full game pass. The five
  open layout problems still wait on the unmerged branch claude/project-thread-ik0bhd (`js/ui.js`, `css/app.css`). Also
  played 300 computer-only games (2-4 drivers, both levels, both modes): no refused computer action, no stall.

## 2026-12-20 04:17 UTC: rules audit (battleship fire patterns and Saturation strike, offline and online): both engines agree and the rules held; the attack card under-forecast the convoy pattern, fixed; MSG: a reroll picked on a die a rig change took away spent a reroll for nothing, fixed
- Run note: hourly run, both games. The two mains had the same files (54c862c / 8b76bd2, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy (1797736814-1484) was current at the start.
- Rules audit, this run's area: the queue's next item, the attack card's battleship fire patterns and Saturation
  strike (the odds check covered guns, torpedo, Tomahawk and special weapons only). Two new checks:
  - `tests/e2e/pattern-odds-parity.mjs`: seeded boards in a 4-fleet team game (1+3 v 2+4): a battleship of yours
    2-4 squares from an enemy, escort destroyers and other units on its square (some another enemy fleet's),
    enemies, your own and a teammate's units on the squares a pattern splashes, damaged units, flares, veterans, a
    frigate nearby. With the vertical, horizontal or convoy pattern picked on the card, the card's forecast (sink,
    damage, HP lost to return fire, losing the battleship) is compared with 1,500 shots through each engine; the
    engines are compared with each other (damage to the target and to everything else); and on every shot: no own
    or teammate's unit is hit, nothing outside the pattern's squares is hit, and the target takes no damage while an
    escort destroyer of its fleet is still afloat on its square.
  - `tests/e2e/saturation-parity.mjs`: the card's Saturation strike key pressed for real (offline) on random mixed
    squares in a team game; every attack it sends is checked against the server's attack checks and its
    `resolveAttack`; it never fires at a teammate's or your own unit or off the square; the key shows only with two
    or more enemies you can hit; the toast's count matches the units gone.
- Results: engines agree and every rule held (seeds 1 and 2: 500 pattern boards, 375,000 shots per engine, ~195
  with escorts; Saturation 60 boards, 104 attacks, 40 units sunk). The card did not: on 18 to 21 boards per seed,
  all convoy pattern, its forecast was too low (a carrier with an escort and another ship: damage 0.36 vs 0.51; a
  Marine behind two escorts: 0% sink vs 29%; a destroyer with two more units: 50% vs 75%). The convoy pattern's
  other two dice land on the other units on that square, and a hit there is soaked by the first destroyer of that
  unit's fleet still afloat, which can be the target itself or its escort; the card counted the target's die and
  its bonus dice only. Fixed in `client/src/app/12a-combat-preview.js` (display only): the convoy pattern is followed
  die by die in `getBattleshipModeTargets` order, as the B-2 stick is, and that stick walk now follows
  `applySingleDieAttackToTarget` exactly (a destroyer takes its own die; another unit's die is soaked by the first
  destroyer of its own fleet afloat there, target included; another fleet's units don't touch the target; each die
  uses its own hit chance). Both seeds pass after; the odds check (`preview-odds-parity.mjs`, 150 boards) still
  passes. The card's note for the convoy pattern now says "Splash dice also hit the other units on that square".
- Layout (priority B): text fit (4 screens, 18 views): pass; the card with the convoy pattern picked at 393x852,
  393x660, 852x393 and 1280x800: no text out of its box. Build, syntax, types, server tests (267), UI smoke and the
  full game pass.
- MSG (priority D): in the dice tray, a die picked for a reroll stayed picked after a mid-roll rig change took it
  away (a locker switched off, fewer tires aired down, a terrain mode change, a Shovel's fresh roll), so the key
  still read "Reroll 1 die" and pressing it spent one of the stage's rerolls and rolled nothing. The tray now drops
  picks whose die is gone (`js/tray.js`), and the engine refuses a reroll naming no die it can roll ("Pick the dice
  to reroll."; the bump die, ids not in the roll, or a non-list), so none is spent (`js/engine.js`, the only guard
  online). New check `tests/stale-pick.mjs` (fails before, passes after). Before/after:
  /mnt/project-files/msg-fixes/stale-reroll-pick-before-after.png. MSG unit tests (50), smoke, offline, dice,
  full game and a11y pass. The five open layout problems still wait on the unmerged branch
  claude/project-thread-ik0bhd (`js/ui.js`, `css/app.css`).

## 2026-12-20 03:17 UTC: rules audit (ramming, probed next to every target, offline and online): both engines agree and the rule held, nothing to fix; MSG: the online room server no longer fails on a room asked for with odd seats
- Run note: hourly run, both games. The two mains had the same files (0db62ed / ba38c8a, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. The
  02:17 run was still shipping when this one started, so this run took the queue item after its (attack card odds)
  and waited for it to push before writing docs. No game file changed, so the offline copy (1797736814-1484, published
  by the 02:17 run) stays current.
- Rules audit, this run's area: ramming, the one attack the escort checks (`engine-parity.mjs`) left out and the Ram
  part of the queue's next item. New check `tests/e2e/ram-parity.mjs`: probe boards from open ocean games (2 fleets,
  and 4 in teams p13 v p24 / p12 v p34; clear and fog). A rammer of every type (destroyer, amphibious, battleship, and
  cruiser, frigate, carrier as controls) at every HP, sometimes undamaged, having attacked or acted, its fleet having
  rammed this turn (or last turn), on or off its fleet's turn; targets of every kind on its four sides, a diagonal and
  2 away (ships, a submerged sub, aircraft, a mine), an enemy's or a teammate's; escorts: the target's own destroyer,
  a teammate's, a sunk one, one riding an amphibious ship, sometimes two. Checked against the rule written out on its
  own: the attack card's Ram list (`getRammersFor`) and the computer's legal moves offer exactly the allowed rams; the
  server (`ramShip`) allows exactly those; each ram applied offline (`applyLocalRam`) and online leaves the same board
  and winner; a destroyer of the target's own fleet on its square takes the ram and sinks, the target untouched; else
  the target loses the rammer's HP; the rammer sinks, nothing else changes; the card's preview (escort, damage, sinks)
  says what happens; a second ram the same turn is refused by both.
- Results, seeds 1 and 2 (1,000 boards, 1,079 rams, 254 into an escort, 494 sinking the target; 25 boards where a
  fleet could ram only off its turn, offered nothing): 0 engine differences, 0 rule breaks. (The check's first run
  flagged pass & play cards for fleets 2 to 4: the script hadn't handed the device over; fixed in the check.)
- Layout (priority B): text fit (4 screens, 17 views each): pass. No client file changed (build output identical), so
  UI smoke and the full game weren't re-run; syntax, types and server tests (267) pass.
- MSG (priority D): online rooms (`server/msgRooms.ts`): a request to open a room whose seat list held something
  other than a seat (`null`, a bare word) failed with the server's own error text ("Cannot read properties of null
  (reading 'rig')"); such seats now open as human seats. Test in `server/tests/msgRooms.test.ts` (fails before,
  passes after). Only a hand-made request could send it (the game's own page always sends seat objects). MSG unit
  tests (50), smoke and online tests pass. The five open layout problems still wait on the unmerged branch
  claude/project-thread-ik0bhd (`js/ui.js`, `css/app.css`), the fourth run in a row.

## 2026-12-20 02:17 UTC: rules audit (the attack card's odds against what the engines roll): both engines agree; the card's forecast was off for aircraft facing air defence, B-2 bomb sticks, special weapons at destroyers and escorts sinking mid-volley, fixed; MSG: the rig caption and dice tray count the Re-Gear Kit and V8 Swap
- Run note: hourly run, both games. The two mains had the same files (6ac8673 / 209fa7b, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy was current (1797719975-62b4).
- Rules audit, this run's area: the attack card's odds, the queue's next item. New check
  `tests/e2e/preview-odds-parity.mjs`: seeded random boards (one to four of your units 1 to 4 squares from an enemy,
  escort destroyers on its square, some at 1 HP, flares, veterans, damaged units, a frigate beside the target, a
  drone, aircraft, submarines, every weapon mode the card offers). The card opens as a player opens it (a unit that
  can hit the target picked, or none), its plan is read (`getVolleyPlan`), and 1,000 volleys are fired the way
  `fireVolley` fires them (one unit at a time, return fire after each, stopping once the target sinks) through the
  client engine and through the server engine (with the online attack handler's own checks). Sink chance, damage,
  HP lost to the enemy and the chance of losing a unit must sit within 4.5 standard errors of each engine.
- Results: the two engines agree on every board. The card did not: 13 of the first 450 boards (seeds 1 to 3) were
  off, from four causes, all in `client/src/app/12a-combat-preview.js` (display only; no rule changed):
  - an aircraft striking near an enemy cruiser with its radar on, or an F-22 patrolling the target, is fired on
    before it strikes (`NavalExtras.interceptAircraft`). The card showed that as a warning line but left it out of
    the odds (F-35 at an F-22: card 75% sink, really 36%; F/A-18 with flares at an F-22: card 30% lost, really 65%).
    The odds now count it (`getInterceptOutcomes`), and the unit's row says "sunk" when the defence could down it;
    the old one-aircraft-only scaling is gone (it would now count twice).
  - a B-2's bomb stick: the bombs on the other ships of the convoy wear the escorts down too, so a later shot can get
    through (card 0%, really 25%); the stick is now followed bomb by bomb.
  - special weapons (JASSM, SM-6, Harpoon) at a destroyer hit that destroyer alone, but the card shared the hits with
    the destroyers beside it, as gunfire is (JASSM at an escorted destroyer: card 12% sink, really 49%).
  - escorts that sink mid-volley: the card shared gunfire at a destroyer evenly whatever each one's HP; it now
    follows each escort's HP, round the destroyers still afloat (`NavalExtras.soakHitsWithEscorts`).
  After: 900 boards over seeds 1 to 6 (about 106 guns, 10 SM-6, 7 Harpoon, 11 JASSM, 10 sensor link, 5 Tomahawk and
  4 torpedo boards a seed): every board within the bounds. The older `tests/e2e/odds-check.mjs` still passes.
- Layout (priority B): `tests/e2e/text-fit.mjs` now also opens an aircraft's attack card with an enemy cruiser in
  range (the air defence warning and "sunk" odds): passes at 393x852, 393x660, 852x393 and desktop (18 views each).
- MSG (priority D), two fixes, outside the files held by the unmerged branch claude/project-thread-ik0bhd:
  - the rig card's caption ("2H: 6 actions · no rerolls") ignored gear working this turn; with V8 Swap and a Re-Gear
    Kit played it now reads "2H: 8 actions · 2 rerolls/stage", as the engine gives (`js/dashboard.js`).
  - in 2H with a Re-Gear Kit, once its two rerolls were spent the dice tray said "No rerolls in 2H. Shift to 4H or
    4L" / "none in 2H"; it now says none are left on this stage (`js/tray.js`).
  Before/after: /mnt/project-files/msg-fixes/regear-kit-2h-before-after.png. The five layout problems in `js/ui.js` /
  `css/app.css` are still held by that branch (its thread waits on the owner).
- Offline copy updated to version 1797736814-1484 (the three changed files).
- Verified: build, syntax, types, server tests (266), UI smoke (its fog log check failed once, passed on a re-run and
  on main), full game, engine and targeting parity, odds check, text fit; MSG unit tests (50), smoke, offline (sw.js
  regenerated), layout, dashboard, dice, a11y, fullgame, phone (failed once with no message, passed on a re-run).

## 2026-12-20 01:17 UTC: rules audit (drones and cruiser radar stripping stealth, square by square): both engines agree and the rule held, nothing to fix; one return-fire question logged; MSG: screen-reader names and gear card wording checked, clean, no fix shipped (files held by an unmerged branch)
- Run note: hourly run, both games. The two mains had the same files (4bfe766 / 19083ec, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. No game file changed, so the offline copy (1797719975-62b4) stays current.
- Rules audit, this run's area: what strips stealth, the queue's next item. New check
  `tests/e2e/stealth-strip-parity.mjs`: 9 shooters (cruiser, destroyer, battleship, F/A-18, B-2, submarine,
  helicopter, F-35, frigate) at 1 to 4 squares from 9 targets (F-35, F-22, B-2, submarine surfaced and submerged,
  SWCC, SEAL Team, and an F/A-18 and a destroyer as controls), with one spotter on every square within 3 of the target
  (a drone or a cruiser: the shooter's own, a teammate's, the enemy's, a lost one, a docked or carried drone, a cruiser
  gone radar-silent), clear and fog. Compared client and server on the attack, range, dice, visibility, return fire
  both ways, torpedo, Tomahawk and the special weapon (fired through `fireSpecialWeapon` online); and checked the rule
  itself: no shot of any kind at a stealthy unit 2+ away (torpedoes at subs excepted) and no return fire at one
  unless a live drone of the shooter's side is within 2 (not on a submerged sub) or, for aircraft, an active cruiser
  (the shooter itself counts) is within 2.
- Results: 166,374 cases, 0 engine differences, 0 rule breaks (17,424 with stealth stripped, 10,920 long shots at
  stealthy units allowed, 14,296 cases of return fire at a stealthy attacker). The check's first runs failed on its own
  oracle (it forgot a cruiser shooter's own radar, and that a submerged sub can't open fire); fixed in the check.
- Logged for the owner (backlog, question): with a drone over a surfaced submarine that attacks, a unit that can't
  attack subs (an air-defence cruiser) still fires back at it, 184 cases. Both engines do the same; not changed.
- Also run: syntax, text fit (4 screens, 17 views each): pass. No client file changed (build output identical).
- MSG (priority D): every key and control on the game screen at 1280x800, 393x852 and 852x393 (reduced motion) has a
  name, a role and a state where it needs one; no console errors. Every gear card's text read against `js/engine.js`
  (dice, damage and save cards: Roll Cage rounding, Skid Plates cap, Spotter, Zip Ties, Rooftop Tent with an empty
  deck): they match, beyond the Portal Axles and Gas Cans questions already with the owner. Unit tests (50), smoke,
  a11y, layout, fullgame, guided, trail list and online tests pass. No fix shipped: the five open layout problems are
  all in `js/ui.js` / `css/app.css`, still held by the unmerged branch claude/project-thread-ik0bhd (desktop layout,
  third run in a row blocked on it). No game file changed.

## 2026-12-20 00:17 UTC: rules audit (the Undo key over whole games, offline and online): offline held; online, the host's device could take back a computer's move, fixed; one world map difference logged; MSG: Expedition Passport clean at seven sizes, no fix shipped (files held by an unmerged branch)
- Run note: hourly run, both games. The two mains had the same files (8e094ff / 2b2a995, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy was current (1797719975-62b4) and this run changes no client file, so the
  build lists nothing to publish.
- Rules audit, this run's area: the Undo key over whole games, the queue's next item. New check
  `tests/e2e/undo-game-parity.mjs` (built on `aircraft-game-parity.mjs`): 16 whole games a seed (open ocean, random,
  Strait and world map boards; clear, fog, storm; carrier, Pirate Killer, King of the Hill, domination; people and
  computers mixed, people leaning toward moves and pressing Undo about half the time they hold one). Offline, through
  the device's own paths (the move, then the real Undo key): after a person's move the key is offered, holding the
  board as it was before that move (none once the game is won); after anything else, or a computer's step, no undo
  is held; Undo gives back exactly that board. Every pick replayed online from the seat's own device with the same
  dice and the undo the device held: same board, the server holds an undo exactly when the device does, its Undo
  gives back the same board, anyone else's Undo is refused, and with none held `undo_last_move` is refused.
- Results, seeds 1 and 2 (32 games, 10,761 picks replayed online, 2,255 people's moves, 1,147 Undos pressed and
  replayed online, 802 a second move on top of the first; undos taken away by end of phase 168, attacks 103, special
  weapons 16, Tomahawks 4, mines 4, captures 4, builds 3, a torpedo; 2,200 refused online with none held): offline
  held every check.
- Found and fixed (online only): a computer's move, sent by the host's device, left an undo on the server, so
  `undo_last_move` from the host took the computer's move back (offline a computer's move never holds one; the Undo
  key never showed for it, so only a hand-made message could). The server now holds no undo for a computer seat's
  move, regroup or placement (`server/roomManager.ts`); test in `server/tests/room-undo.test.ts` (fails before,
  passes after).
- Logged, not fixed (backlog Open, [2]): on the world map the computer sends a Marine already riding a helicopter a
  "move" onto its own square; offline marks it moved this turn, online doesn't (9 such steps in 32 games). The check
  leaves that mark out for units on a transport until it's settled.
- Also run: build, syntax, types, server tests (266), UI smoke, full game, undo parity (120 boards), text fit (4
  screens, 17 views each): pass.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): the Expedition Passport (stamps, medals, trip log with a trip open, a trail page) after a real
  finished game at 360x640, 375x667, 430x932, 667x375, 812x375, 1024x768 and 1920x1080, reduced motion: no text out of
  its box or off screen, no console errors. `js/engine.js` read through again: nothing new beyond the Gas Cans
  question already with the owner. No fix shipped: the open problems are all in `js/ui.js` / `css/app.css`, still held
  by the unmerged branch claude/project-thread-ik0bhd, whose thread ("Improve both games on desktop") waits on the
  owner. No game file changed.

## 2026-12-19 23:17 UTC: rules audit (aircraft over whole games, away from their decks, offline and online): rules held, nothing to fix; MSG: 240 computer-only games and the browser tests clean, no fix shipped (the logged problems are all in files an unmerged branch holds)
- Run note: hourly run, both games. The two mains had the same files (6723425 / 77789b1, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy was current (1797719975-62b4).
- Rules audit, this run's area: aircraft over whole games away from their decks, the queue's next item. New check
  `tests/e2e/aircraft-game-parity.mjs` (built on `carrier-parity.mjs`): 16 whole games a seed (open ocean, random and
  Strait boards; clear, fog, storm; carrier, Pirate Killer, King of the Hill, domination; people and computers mixed,
  people leaning toward aircraft strikes, special weapons, flying, and buying aircraft and their reloads), every pick
  replayed online from the seat's own device with the same dice and refused from anyone else's. After every step,
  offline: no aircraft past its 2 aircraft actions or its strike limit (B-2 once, others twice; the F-35's sensor
  link doesn't count, as its card says); a spent aircraft neither moves nor strikes; no aircraft flies further in a
  turn than its move (split moves added up); move left never below 0; drones never strike; a B-2 never strikes an
  aircraft; an aircraft that strikes loses HP only to return fire the target may give (stealth immunity unless a drone
  or a cruiser's radar strips it); the escort rule on every strike, special weapons included.
- Results, seeds 1 to 5 (80 games, 23,751 picks replayed online, 8,542 aircraft moves, strikes: F-18 1,256,
  helicopter 433, B-2 54, F-35 43, F-22 31; special weapons in seeds 3 to 5: Harpoon 180, JASSM 14, sensor link 6;
  587 aircraft built, 235 lost striking): every check held and both engines agree board for board. The only failure
  on the way was the check's own (it counted the F-35's free sensor link as a strike); fixed in the check.
- Also run: build, syntax, types, server tests (265), UI smoke, full game, text fit (4 screens, 17 views each),
  `aircraft-parity.mjs` (120 boards): pass (UI smoke had one failed check the first time and passed on the re-run).
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): 240 computer-only games straight through the engine (2 to 4 drivers, quick and trail list,
  Boss and Weekend): none stuck, no refused computer move, no throw. Browser tests run: smoke, fullgame, guided,
  trail-list, living-trails, atlas, dice, h2h (200 games, 0 stalls), trail-art, dashboard, journey, passport, a11y,
  layout, offline: pass; phone.mjs ran past this session's 400 s limit (no failure before it was stopped);
  reload.mjs needs its root/out arguments; online.mjs and online-signin.mjs can't load the server's TypeScript here
  (same as earlier runs). No fix shipped: every open problem on the Fixes list is in `js/ui.js` / `css/app.css`,
  which the unmerged branch claude/project-thread-ik0bhd (desktop layout, no pull request, last changed 01:35 UTC)
  still changes. No game file changed.

## 2026-12-19 22:17 UTC: rules audit (aircraft carriers' decks over whole games, offline and online): decks held; offline, the unit card let a player launch or land another fleet's helicopter, fixed; MSG scanned at four new phone sizes, three small layout problems logged (files held by an unmerged branch)
- Run note: hourly run, both games. The two mains had the same files (33ebe62 / 96a55c9, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy was current (1797710819-47d6).
- Rules audit, this run's area: aircraft carriers' decks over whole games, the queue's next item. New check
  `tests/e2e/carrier-parity.mjs` (built on `raid-parity.mjs`): 16 whole games a seed (open ocean, random and Strait
  boards; clear, fog, storm; carrier, Pirate Killer, King of the Hill, domination; people and computers mixed, people
  leaning toward flying aircraft, landing and launching helicopters and buying aircraft), every pick replayed online
  from the seat's own device with the same dice and refused from anyone else's; the online board must match offline
  deck by deck (which ship each aircraft sits on, aircraft actions used). After every step, offline: an aircraft on a
  deck sits on a live ship of its own owner, on its square, of a type that ship carries; no deck over its capacity
  (carrier 10, battleship 2, assault ship 2, destroyer 1); no aircraft past its 2 actions; aircraft on a deck never hit
  while their ship floats; a sunk ship's aircraft go down with it; aircraft leave or join a deck only by their own
  move, take-off or landing, or the turn-start auto-load. On four boards a game, every helicopter's Land and Take Off
  is tried (own side's or not, action and build phases) offline and online and compared with the rule.
- Results, seeds 1 to 3 (48 games, about 14,700 picks replayed online, 851 launches, 143 landings, 97 turn-start
  auto-loads, 148 aircraft bought, 5 ships sunk with 7 aircraft aboard, fullest deck 7, 1,100+ helicopter probes):
  every deck check held and both engines agree board for board.
- Found and fixed (offline only; online already refused it): during your turn, tapping another fleet's helicopter
  (an enemy's or a teammate's) showed Take Off or Land on its card, and offline it worked, spending that
  helicopter's aircraft action. The card now shows them only for the side to play's own helicopters
  (`18-hud.js`), and the offline engine refuses anyone else's helicopter and the build phase, as the server does
  (`applyLocalSetHelicopterLanded` in `14-local-engine.js`). The check fails if it comes back.
- Also run: build, syntax, types, server tests (265), UI smoke, full game, text fit (4 screens, 17 views each): pass
  (UI smoke's fog log check failed once and passed on the re-run).
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): 3-driver games (one computer, Boss picks, reduced motion) played to the finish at 430x932,
  375x812, 812x375 and 932x430 (sizes no earlier run used), every dock tab opened every 30 moves, shown text scanned
  for overflow: no console errors, no refused or stalled turns. Three small layout problems found, all in
  `js/ui.js` / `css/app.css`, which the unmerged branch claude/project-thread-ik0bhd changes, so logged in the Fixes
  list, not fixed: the computer's bar reads "Computer 1 is driving…" cut short at 812x375; a gear card's text runs
  4 px past its box at 430x932 (the same clamp as the 667x375 one); a damage toast sits over the bottom of "See the
  finish" on the claim card at 812x375. No game file changed.

## 2026-12-19 21:17 UTC: rules audit (harbor and SEAL raids over whole games, offline and online): rules held; online now says why a SEAL Team can't deploy; MSG trail list (new default) checked, nothing to fix
- Run note: hourly run, both games. The two mains had the same files (3a9c356 / f9ecc25, histories differ); nothing
  new from ChatGPT. Busy check: the only commits in the last 90 minutes without the run trailer were the Vercel site
  files (`tools/vercel-build.mjs`, `vercel.json`), no game paths, so both games were free. No other run was working.
  The offline copy was current (1797710819-47d6).
- Rules audit, this run's area: harbor and SEAL raids over whole games, the queue's next item. New check
  `tests/e2e/raid-parity.mjs` (built on `mine-parity.mjs`): 16 whole games a seed (open ocean, random and Strait
  boards; clear, fog, storm; carrier, Pirate Killer, King of the Hill, domination; people and computers mixed, people
  leaning toward assault ships, SEAL Teams, Marines, harbors and towers), every pick replayed online from the seat's
  own device with the same dice and refused from anyone else's. After every step, offline: an island changes hands
  only by capture_island (unowned or an enemy's without dock or tower, own assault ship next to it, not frozen, rocky
  or Harbor Town, 2 paid, stored resources taken, dock built), by a SEAL Team next to an enemy island (dock and tower
  go with it, the team is used up) or by losing its dock (island no one's, tower gone); a ship changes sides only by a
  SEAL Team (enemy destroyer or assault ship next to it) or a boarding (1 HP, not a carrier, alone on its square, the
  Marines used up); nobody takes a teammate's island or ship; docks and towers belong to whoever holds the island and
  are built only in the build phase on an own island that can hold them, paid for. Because whole games seldom bring a
  SEAL Team to a target, three boards from each game are also probed: a SEAL Team placed next to every island and
  every ship (on its own, aboard an own ship, aboard one that already fired), a deployment tried at each offline and
  online, and what the menu offers compared with what goes through.
- Results, seeds 1 to 4 (54 games, 17,980 picks replayed online, 216 islands taken by assault ships, 62 lost with
  their dock, 16 boardings, 118 docks and towers built, 6,552 SEAL probes, 1,049 allowed; seed 4 run after the fix below): every check held, both
  engines agree board for board, the menu offers exactly the deployments that go through, no teammate's island or
  ship is ever taken.
- Fixed (online only, not a rule): the server refused a SEAL deployment it couldn't make by sending the board back
  unchanged with no message, so a tap on a stale board just did nothing; it now says "No SEAL Team is ready to take
  over that target." as offline does (`server/roomManager.ts`). The check now fails if that comes back.
- Question for the owner (backlog): a SEAL Team takes a destroyer or assault ship even when it shares a square with
  other ships (e.g. a carrier's escort), while Marines can't board a ship with company. Same rule for both, or is the
  SEAL meant to slip past?
- Also run: build, syntax, types, server tests (265), UI smoke, full game, text fit (4 screens, 17 views each): pass.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): the trail list became the default game at 19:38 (another thread), after the last run's checks.
  Played 3- and 4-driver trail list games (pass & play with a computer, reduced motion) through to the finish or for
  two minutes at 393x660, 852x393, 1280x800, 320x568, 360x640, 667x375 and 1024x768, scanning shown text for overflow
  and watching the console: no errors, no refused or stalled turns, nothing out of its box but one: on 667x375 the
  hand's gear card text is 4 px wider than its box on "Tether an opponent..." (a word cut by the clamp; in
  `css/app.css`, which the unmerged branch claude/project-thread-ik0bhd changes, so logged, not fixed). Layout, a11y,
  dashboard, dice, guided, passport, atlas and living trails tests all pass on the new default. No game file changed.

## 2026-12-19 19:17 UTC: rules audit (mines over whole games, offline and online): Tomahawks and torpedoes could hit a mine, fixed in both engines; the computer stopped mining its own yard and sailing onto its own side's mines; MSG: a duplicate gear card was wasted, fixed
- Run note: hourly run, both games. The two mains had the same files (d3dd109 / 57a749b, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. The
  offline copy was current (1797698363-29ea) before this run.
- Rules audit, this run's area: mines over whole games, the queue's next item. New check `tests/e2e/mine-parity.mjs`
  (built on `arctic-parity.mjs`): 16 whole games a seed (open ocean, random and Strait boards; clear, fog, storm;
  carrier, Pirate Killer, King of the Hill, domination; people and computers mixed, people leaning toward buying,
  laying and running onto mines), every pick replayed online from the seat's own device with the same dice and
  refused from anyone else's. After every step, offline: a mine appears only from place_mine, where picked, next to
  the ship that laid it, on water with only aircraft there, and the ship's mine is used; a mine goes only by going off
  (a log line) under a surface ship that just came in (a destroyer first), which takes 3; no surface ship ends a step
  on a live mine; nobody targets a mine; mines are bought only in the build phase onto a ship on its own yard; the
  computer never sails a surface ship onto its own side's mine.
- Found and fixed (rule restored, both engines): "Mines cannot be attacked" (Special Weapons tab), but a Tomahawk or a
  torpedo could be fired at an enemy mine (`isValidTomahawkTarget` / `isValidTorpedoTarget` in 08-unit-rules.js and
  server/gameEngine.ts left mines off their lists); the computer did it (seed 2). Both now refuse. Server test
  `server/tests/mine-targets.test.ts` (fails before, passes after).
- Found and fixed (computer play, not a rule; 15-cpu-ai.js): the computer laid mines on its own yard square (it scores
  mines near its yard), so every ship it built appeared on its own mine and the next one sailing home set it off; and
  it sailed ships onto mines its own side had laid (4 times in seed 3, levels 3 and 4, a carrier among them). It now
  never mines a yard of its own side and never moves a surface ship onto its own side's mine
  (`isCpuMoveOntoOwnSideMine`). Not measured with level-bench (a blunder removed, not a strength change).
- Question for the owner (backlog "Needs the owner's decision"): any side may lay a mine on a yard square, and a ship
  built there appears on the mine without setting it off. Keep mines off yards, or should a build set it off?
- Results after the fixes, seeds 1, 3 and 4: 48 games, 13,477 picks replayed online, 61 mines laid, 40 gone off
  (34 ships sunk): all agree, every check held. Seed 2 (14 games) passes too, once the check knew that a pirate
  can appear and sink on a mine in the same step. After the push the offline copy was updated to 1797710819-47d6.
  Also run: targeting parity, engine parity, CPU turn parity (387 mines laid offline and online), server tests, UI
  smoke (one signed-in lobby check failed once, passed on the re-run), full game, text fit: all pass.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): a second copy of a gear card already working this turn was taken and thrown away by the engine
  (the sheet says "Already active this turn", but online the engine is the only guard); now refused and kept, V8 Swap
  still stacks. Drone Survey given one state twice now scouts 3 different ones. js/engine.js,
  tests/card-guards.test.mjs. 300 computer games never played a duplicate. Unit tests (49), smoke, offline, fullgame,
  journey and h2h pass. `css/app.css` and `js/ui.js` left alone (unmerged branch claude/project-thread-ik0bhd).

## 2026-12-19 18:17 UTC: rules audit (the Arctic map's icebergs over whole games, offline and online): rules held; MSG checked, nothing to fix, one card question for the owner
- Run note: hourly run, both games. The two mains had the same files (32833ec / 74c3829, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes is an hourly run's, so both games were free. No
  other run was working. The offline copy was current (1797698363-29ea); no game file changed, so no republish.
- Rules audit, this run's area: the Arctic map's icebergs over whole games, the queue's next item. New check
  `tests/e2e/arctic-parity.mjs` (built on `strait-density-parity.mjs`): 60 opening Arctic boards (every density,
  2-4 fleets, five goals) offline vs online, then 16 whole Arctic games a seed (clear, fog, storm; carriers, King of
  the Hill, domination, Pirate Killer; people and computers mixed), every pick replayed online from the seat's own
  device with the same dice (so each turn's iceberg drift is compared) and refused from anyone else's. After every
  step, offline: icebergs never change in number, drift only when a turn starts, one square up, down or sideways,
  never onto land, a yard, a loose flag or another unit; no ship stands on an iceberg; no move picked ends on one;
  nobody shoots at one. Results, seeds 1 and 2: 120 opening boards, 32 games, 10,940 picks replayed online (people
  5,716, computers 5,224), 12,702 sent from the wrong device (all refused), 3,880 iceberg drifts: all agree, every
  check held. Nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): no game file changed. Read through js/engine.js's actions (shifts, switches, repair, moves,
  attempts, rerolls, bump, commit and the gear plays) and server/msgRooms.ts (create, join, watch, start, act,
  computer turns, reminders): nothing broken. Played Boss-driven games through the real page at 320x568, 393x660,
  852x393 and 1024x768 with reduced motion, scanning keys for missing or odd names and HTML text out of its box: clean,
  no console errors. Unit tests (46), smoke, layout, dice, dashboard and online pass. Question for the owner logged
  in the Fixes list (Tow Strap: a second strap ends the first early). `css/app.css`, `js/ui.js` and `sw.js` left alone
  (unmerged branch claude/project-thread-ik0bhd changes them).
- Verified: Arctic parity runs above, text fit. Test script and docs only.

## 2026-12-19 17:17 UTC: rules audit (the Three Isles map played by people and computers, offline and online): rules held; computer games there can stall in a Marine arms race (logged); MSG checked, nothing to fix
- Run note: hourly run, both games. The two mains had the same files (ccb4c20 / 43dbebc, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797698363-29ea); no game file changed, so no
  republish.
- Rules audit, this run's area: the Three Isles map (9 territories on three islands), the queue's next item. The two
  world-map checks now take `LAYOUT=three_isles`: `tests/e2e/world-move-parity.mjs` (a person's moves square by
  square, client offers vs server allows, then made in both engines with the same dice) and
  `tests/e2e/cpu-world-game-parity.mjs` (whole computer games from the lobby settings, 2-4 fleets, team games,
  carrier / domination / King of the Hill, levels 1-5, every pick replayed online). Results: moves, seeds 1 and 5,
  140 boards, 3,538 movers, 24,666 squares offered, 8,747 moves made (441 with a battle, 386 took land): all agree.
  Computer games, seeds 1 and 4, 24 games, 1,051 sampled turns, 41,445 actions tried, 13,218 picks replayed online
  (territory changes, continent Marines, Risk battles, escort rule, no attack on your own side): all agree. The
  world map's move check (seed 1) still passes with the change. Nothing to fix in the rules.
- Found (computer play, not a rule; logged in the backlog under "World map stand-offs"): 4 of the 24 Three Isles
  computer games never ended (138-221+ turns). E.g. seed 4 game 6 (2 fleets, carriers): by turn 34 both sides are
  down to a carrier each, hold the Crown Isle between them and nothing else, the four small islands empty; every turn
  each side spends its whole income on one more Marine dropped on the Crown Isle (213 vs 211 by turn 221), neither
  dares the battle, and no ship is ever built again, so no carrier can be hunted and no island taken.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): no game file changed. 450 computer games (quick and trail list, 2-4 drivers, Boss, Weekend and
  mixed, 177,590 moves) played straight through the engine: no move refused, no stall, no throw. Read through
  `server/msgRooms.ts` and `js/online.js` (rejoin after a drop, watchers, turn reminders, refused sign-in): nothing to
  fix. Unit tests (46), smoke, layout, a11y and guided pass. `css/app.css`, `js/ui.js` and `sw.js` left alone
  (unmerged branch claude/project-thread-ik0bhd changes them).
- Verified: Three Isles and world map parity runs above, text fit. Test scripts and docs only.

## 2026-12-19 16:17 UTC: rules audit (the Strait map and island density, offline and online); dense boards could wall a fleet's yard in, fixed in both engines; MSG played and read through, nothing to fix
- Run note: hourly run, both games. The two mains had the same files (3138c8f / 40bbdd1, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797694553-1e7e).
- Rules audit, this run's area: the Strait map and the island density setting (scarce / normal / dense), the queue's
  next item. New check `tests/e2e/strait-density-parity.mjs` (built on `custom-board-parity.mjs`): 180 opening boards
  a run (Strait, random and Arctic in turn, every density, 2-4 fleets, five game modes, team modes, all weathers),
  built offline and online with the same dice and compared (islands, values, frozen, hill, yards, units, banks,
  turn, land squares, flags, icebergs); no ship or yard on land or an iceberg; random boards hold 9 / 13 / 29
  islands (scarce / normal / dense) with even halves, Arctic ones 2 / 4 / 6 icebergs; every yard can reach every
  other by sea. Then 16 games a seed on the Strait and on scarce and dense random boards, people and computers mixed,
  every pick replayed online from the seat's own device and refused from anyone else's (fair view, escort rule, no
  attack on your own side, used-up moves).
- Found and fixed (both engines, offline and online, agreeing dice for dice): about 1 dense random or Arctic board
  in 2,000 ringed a fleet's yard with islands (e.g. P1's yard at 5,0 with islands on every square around it but
  one, itself closed in), so its ships and everything it built could never sail out. The board maker now deals the
  islands again (up to 20 times) until every yard can reach every other by sea (`areShipyardsConnectedBySea` in
  05-units.js and server/roomManager.ts; Harbor Town's fixed map left as it was). Icebergs aren't counted: they
  drift. Server test `server/tests/island-walls.test.ts` (2,500 dense boards per layout; fails before, passes after).
  Scarce and normal boards never walled anyone in (24,000 checked), nor did the 120 Strait boards.
- Results: two seeds, 360 opening boards, 32 games, 10,776 picks replayed online (people 5,697, computers 5,079),
  12,460 sent from the wrong device (all refused). All agree.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): no game file changed. Played Boss-vs-Boss games to the finish through the real UI at 393x660
  and 740x360 with reduced motion on, and at 1280x800, scanning every 6 steps for text out of its box and console
  errors: clean. Read through js/engine.js's actions (free obstacle try after the last action, shifts, tow strap,
  trades, drone survey) and server/msgRooms.ts: nothing to fix. css/app.css, js/ui.js and sw.js left alone (unmerged
  branch claude/project-thread-ik0bhd changes them).
- Verified: build, client syntax, typecheck, server tests (263), UI smoke, full game, text fit, setup parity, custom
  board parity, Strait and density parity (two seeds).
- Offline copy: updated right after the push (version 1797698363-29ea; the one changed unit script).

## 2026-12-19 15:17 UTC: rules audit (boards from the custom board editor, offline and online); with 3-4 fleets the editor let an island sit on a fleet's starting yard, fixed; MSG small-landscape roll layout found (file held by an open branch)
- Run note: hourly run, both games. The two mains had the same files (60f04fa / 1fbf0f3, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797693211-15d2).
- Rules audit, this run's area: boards from the custom board editor (`customIslandCells`), the queue's next item. New
  check `tests/e2e/custom-board-parity.mjs` (built on `mixed-seat-parity.mjs`): 160 boards a run, 2-4 fleets, five
  game modes, two in three laid as the editor lets you (any square it leaves tappable, some leaning to the edges where
  the fleets start), one in three that it must refuse (an island on a yard, the 3rd and 4th fleets' included, two on
  one square, too few, off the board). Checked: the lobby (`isCustomBoardReady`) and the server
  (`createInitialGameState`, which refuses to open the room) agree on every board; the opening board offline and
  online with the same dice (islands and values, the hill, yards, every unit, banks, turn, land squares, flags); no
  ship or yard on land; then 16 games per seed played through with people and computers mixed, every pick replayed
  online from the seat's own device and refused from anyone else's; fair view, escort rule, no attack on your own
  side, used-up moves.
- Found and fixed (client: offline games and the lobby of online rooms): with 3 or 4 fleets the editor offered the
  3rd and 4th fleets' starting yards (mid top and mid bottom edge) as island squares; it only knew the map's two
  yards. Online the server refused the board ("Custom islands cannot be placed on starting tiles"), so the room
  couldn't start; offline the game started with that fleet's carrier group on land. The editor now lays the board
  on the map with every seat's yard (`getCustomBoardMapData` in 05-units.js, used by `isReservedCustomTile` and
  `isCustomBoardReady`; the editor greys out and labels those yards), opening a saved board drops an island that
  now sits on a yard, and the lobby says "An island sits on a fleet's starting yard. Edit the board to move it."
  The new check fails before the fix (66 problems in 90 boards) and passes after.
- Results: two seeds, 320 boards (212 playable, 108 refused by both), 212 opening boards compared, 32 games, 10,248
  picks replayed online (people 5,427, computers 4,821), 12,011 sent from the wrong device (all refused). All agree.
- Layout: `tests/e2e/text-fit.mjs` clean; the custom board editor with the 3rd fleet's yard checked at 393x852.
- MSG (priority D): no game file changed. Checked: a long-time player's Expedition Passport (9999 games, all badges,
  30 logbook trips) at six sizes, and the dice tray's names and pressed states mid-roll; clean. Found, not fixed:
  on 568x320 to 667x375 landscape phones the map hides during a roll, leaving half the screen empty with the run
  in a narrow column and Send it below the fold. The rule is in css/app.css, which the unmerged branch
  claude/project-thread-ik0bhd changes, and it needs a landscape roll layout (design), so it's logged in the Fixes
  list. Unit tests (46), smoke, a11y, dice, dashboard pass.
- Verified: build, client syntax, typecheck, server tests (261), UI smoke, full game, text fit, custom board parity
  (two seeds).
- Offline copy: updated right after the push (version 1797694553-1e7e; the three changed lobby/unit scripts).

## 2026-12-19 14:17 UTC: rules audit (Capture the Flag and Smear the Engineer played by people, offline and online); a flag left behind when its Marine Squad sailed aboard, fixed in both engines; MSG phone test's last flaky check pinned down
- Run note: hourly run, both games. The two mains had the same files (65733cb / 9e47b06, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797689129-3598).
- Rules audit, this run's area: Capture the Flag and Smear the Engineer played by people (the queue's next item). New
  check `tests/e2e/flag-people-parity.mjs` (built on `mixed-seat-parity.mjs`): games from the lobby settings (2-4
  fleets, free-for-all and team games, clear and fog, four maps), seat 1 a person, the other seats people or
  computers (a third of the games all people, pass & play). A person's moves go through the real tap path: the unit,
  or a whole stack as the stack picker offers it, is selected and a square the board lights up is tapped
  (`handleTileClick`, `getSelectionModel().validMoveKeys`), leaning towards loose flags and, with a flag aboard, home
  yards; the same tap online sends its own message, played into a server room from the seat's own device with the
  same dice. Checked: flags (where, who carries them), flag points, units, turn and winner agree; the same message
  from anyone else in the room is refused; a carried flag sits on its carrier's square; a CTF game is only won by an
  enemy flag at your side's yard (or every territory on a world-style map), Smear by 5 points; no attack on your own
  side; the escort rule; used-up moves stay used.
- Found and fixed (both engines, offline and online): a Marine Squad that picked up a flag and then went aboard (an
  amphibious ship sailing onto it, or a helicopter picking it up) kept the flag, but the flag stayed on the square
  where it boarded while the ship sailed on: drawn in the wrong place, carrier elsewhere. The flag now goes with the
  squad (`syncCarriedFlagToUnit` in 05-units.js, used by 14-local-engine.js's move; `syncTransportedUnitsForCarrier`
  in gameEngine.ts). Server test `server/tests/flag-aboard.test.ts` (fails before, passes after); the new check also
  taps an amphibious ship and a helicopter with a flag-holding squad aboard and fails before the fix. Asked the owner
  (backlog, "Needs the owner's decision") whether ferrying a flag aboard is meant to be allowed at all.
- Results: three seeds, 36 games, 23,963 picks replayed online (people 19,593, computers 4,374), 8,991 taps,
  33,821 sent from the wrong device (all refused), 62 flag pick-ups (47 by people), 23 drops, 15 wins. All agree.
- Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): the last flaky check in `tests/phone.mjs` (the 0% run's Stuck stamp, one run in three on
  landscape phones) was not the stamp: with a Winch or Shovel in the random starting hand, "Roll for damage" offers
  the card first, so the run never failed. The test now holds a hand without one for that run (test only); 9 of 9
  passes at 852x393 and the whole phone test runs clean (no failures). No game file changed.
- Verified: build, client syntax, typecheck, server tests (261), UI smoke, full game, text fit, post-move parity, CPU
  flag parity, people flag parity (three seeds); MSG unit tests (46), smoke, fullgame, layout, guided, a11y,
  dashboard, dice, trail list, passport, atlas, trail art, journey, online, phone.

## 2026-12-19 13:17 UTC: rules audit (training missions and the campaign, offline and online); Wolfpack could not be won, fixed in both engines; MSG phone test brought up to date
- Run note: hourly run, both games. The two mains had the same files (8196f03 / 8c4b396, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797680717-3189; the 12:17 run changed a test only).
- Rules audit, this run's area: the training missions and the Operation Trident campaign (the queue's next item). New
  check `tests/e2e/mission-parity.mjs` (built on `mixed-seat-parity.mjs`): every mission solo, co-op on one device and
  co-op online (the wingman's seat played from their own device), from the mission's own settings
  (`getMissionSettings`, player 1 first, as `startScenario`). Checked: nobody has won on the opening board; the opening
  board offline and online with the same seeded dice (islands, fleets and their squares and hit points, banks,
  yards, teams, wave settings, first player, grid, `campaignMission`); the mission's setup took (replaced fleets,
  reinforcements, the damaged forward scout, bonus money, ships on water, no shared squares); then each mission
  played through (people at random from what they see, the computer and wave fleets their own picks), every pick
  replayed online with the same dice from the seat's own device and refused from anyone else's; fair view, escort
  rule, no attacks on your own side, used-up moves.
- Found and fixed (both engines, offline and online): Chapter 2, Wolfpack ("Submarines and a lone destroyer against
  a carrier group"), replaces your fleet with three submarines and a destroyer, no carrier. It is a carrier game, so
  the win check counted your fleet out at once: the computer won on your first action and the mission could never
  be won (solo and co-op). A mission fleet built without a carrier is now recorded (`state.carrierlessPlayers`, set
  by `applyScenarioSetup` in 07a-scenarios.js and roomManager.ts) and stays in the game, and in the turn order,
  while any of its ships or aircraft is left (`isStillInCarrierGame`, 10-npc-factions.js and gameEngine.ts); you win
  by sinking their carrier as the briefing says. Every other game is unchanged. The goal line tells that fleet "you
  are beaten only if every ship of yours is sunk". Server test `server/tests/carrierless-mission.test.ts`.
- Results: three seeds, 95 opening boards and 95 missions played, about 24,500 picks replayed online, all agree. Before the fix the check failed on all three Wolfpack ways of playing; Wolfpack games
  now run 7 to 22 turns.
- Layout: `tests/e2e/text-fit.mjs` clean; the Training picker and the Wolfpack board scanned at 393x852, 393x660,
  852x393 and 1280x800: nothing out of its box (the chapter line under the coach ends in an ellipsis by design).
- MSG (priority D): `tests/phone.mjs` had failed 11 checks on main for days. Each was looked at on screen: all were
  checks written before later redesigns, no real layout problem. Updated (test only): the Here card's first trail
  is in view without a scroll now; gear chips in the landscape tray are 44 px tap targets; the turn pill is checked
  for a light pill with readable ink (contrast) instead of one exact cream; stacked seats may touch; drivers start
  with two gear cards, so the empty-hand check empties the hand first; the column may open flush on the summary;
  on landscape phones the Gear panel opens from the top bar's tab (the test crashed looking for the dock's); the
  0% run's Stuck stamp is waited for instead of read at a fixed 250 ms. All of those now pass; one check still fails
  now and then on landscape phones (the 0% run's Stuck stamp, one run in three) and stops the test there: left open in
  the MSG Fixes list. No game file changed.
- Verified: build, client syntax, typecheck, server tests (259), UI smoke, full game, text fit, winner parity,
  mission parity (three seeds); MSG unit tests (46), layout, phone (all updated checks pass; one flaky check open). Offline copy
  republished (1797689129-3598).

## 2026-12-19 12:17 UTC: rules audit (pass & play and online games with people and computers mixed, fog handed over); rules held, nothing to fix; MSG test flake fixed
- Run note: hourly run, both games. The two mains had the same files (291bca9 / 5c70cf3, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797680717-3189).
- Rules audit, this run's area: games with people and computers mixed (the queue's next item). New check
  `tests/e2e/mixed-seat-parity.mjs`: games from the lobby settings (2-4 fleets, free-for-all and team games, clear,
  fog and storm, four maps, carrier, King of the Hill, domination and Pirate Killer, levels 1-5 per computer seat),
  seat 1 always a person, at least one computer, and with 3+ fleets at least two people so turns hand over between
  people with a computer in between. A person's seat plays a random action from what its side can see (moves
  resolved as a tap is); a computer seat plays its own pick. Checked: whose view the board shows (the person to
  play; during a computer's turn the last person to play), and that the board drawn for that view (real
  `renderGame` at 393x852) shows no enemy unit hidden from that side; the fair view for people and computers; no
  attack on your own side; the escort rule; a used-up move never comes back; every pick sent online from the seat's
  own device (seat 1 the host, other people as guests who joined the room, computer seats from the host) leaves the
  same units, islands, points, turn and winner with the same dice; and the same message from anyone else in the room
  is refused and changes nothing.
- Results (two seeds): 32 games, 10,634 picks replayed online (5,028 people's, 5,606 computers'), 11,147 sent from
  the wrong device (all refused), 487 hand-overs between people, 823 fog boards drawn and checked (13,559 units drawn,
  18,966 hidden enemy units correctly left off). All agree; nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): `tests/living-trails.mjs` failed on main now and then (it read the claim badge's opacity as
  0.98-0.9999 while it was still fading in: the test waited for the scene to hide, not for the badge's own
  animation). It now waits for the badge's animations to finish; three runs in a row pass. `tests/phone.mjs` isn't
  stuck, it takes about 7 minutes (earlier runs cut it off); run to the end on main it fails 11 older layout checks
  (turn pill, Here card scroll, landscape tray with two gear chips, stacked seats) written before later redesigns,
  then times out on the Rooftop Tent card; not from this run (no game file changed). A tablet-size scan (768x1024, 1024x768, 820x1180,
  1180x820, 1366x1024: home, setup, map, a trail run, each panel) found one gear card name ("Limited Slip
  Differential") 13 px wider than its box in the Gear panel at 1024x768, seen once with a random hand and not
  reproduced; left for later because `css/app.css` and `js/ui.js` are changed by the unmerged branch
  claude/project-thread-ik0bhd. No game file changed, so the offline copy has nothing new.
- Verified: build, client syntax, typecheck, server tests, UI smoke, full game, text fit, mixed seat parity (two
  seeds); MSG unit tests (46), smoke, layout, a11y, dashboard, dice, living trails (x3). `tests/phone.mjs`: see above, already failing on main.

## 2026-12-19 11:17 UTC: rules audit (fog and storm games played through by the computer, offline and online); pirates no longer sail onto a hidden submarine's square offline; MSG online sign-in fix
- Run note: hourly run, both games. The two mains had the same files (21cdad6 / ecb0a98, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. No other run was working. The offline copy was current (1797676316-0620).
- Rules audit, this run's area: fog and storm games played through by the computer from the lobby (the queue's next
  item). New check `tests/e2e/cpu-fog-game-parity.mjs`, built on `cpu-points-parity.mjs`: fog and storm games from the
  lobby settings (2-4 fleets, free-for-all and team games, four maps, carrier, King of the Hill, domination and Pirate
  Killer, levels 1-5 per seat) played offline by the computer for every seat. Checked: the fair view (no pick, and
  nothing listed from the computer's own view, names an enemy unit hidden from its team, or anything riding on one);
  at every 12th step every action listed from that view (moves resolved as a person's tap is) goes through offline
  and online; every pick, ends of phase and turn included (icebergs drift and pirates sail at a turn's start), sent to
  a server room with the same dice must leave the same units, islands, points, turn and winner; no attack on your own
  side; the escort rule.
- Found and fixed (offline only): in fog and storms, pirates could sail onto the square of a hidden stealthy ship (a
  submerged submarine), sharing a square with an enemy; online they stop next to it. The fog "masking" that lets a
  person tap a square where a hidden ship might be (`canMaskFogEnemyTileForMover`, 09-movement-and-attack-rules.js)
  also applied to pirates, who see nothing, so every stealthy ship's square opened up to them. It now applies to
  fleets only. Seen as 8 board differences after end of turn in 2 Pirate Killer fog games; none after the fix.
- Results (two seeds): 32 games, ~99,500 listed actions, 12,301 computer picks replayed online, ~187,000 hidden
  unit-steps (up to 74 enemy units hidden at once), ~3,700 listed moves stopped short by a hidden enemy, 1,411 iceberg
  drifts, 19 wins. All agree; the fair view held. (The check skips the points-win test outside points games, and
  counts troops taking an island by moving onto it as an advance, as on the world map.)
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): online play kept a dropped connection trying with the sign-in it started with, so after signing
  in again on the Naval Warfare tab (or once the 7-day sign-in ran out) the server refused it and the page said
  "Reconnecting to the server…" for good. Reconnections now read the current sign-in, and a refused one says "Your
  sign-in expired. Sign in again on the Naval Warfare tab." (badge and toast); the next Play online or rejoin starts
  afresh and clears the badge. js/online.js; new check `tests/online-signin.mjs` over a real Socket.IO connection
  (fails before, passes after). No screenshot: the change is the badge's words on a lost connection.
- Verified: build, client syntax, typecheck, server tests (256 pass), UI smoke, full game, text fit, cpu fog game
  parity (two seeds), pirate, movement, fog and cpu fog parity; MSG unit tests (46), smoke, offline (sw.js
  regenerated), online (bridge and real socket), online sign-in, layout, fullgame, guided, trail list, dashboard, dice,
  passport, atlas, journey, trail art, table. Already failing or slow on main, not this change: `tests/phone.mjs`
  timed out (known slow/flaky), `tests/living-trails.mjs` read a badge mid-fade (opacity 0.99994, not 1).

## 2026-12-19 10:17 UTC: ran alongside the 09:17 run, which shipped first; this run's audit agreed with it; docs only
- Run note: this run started while the 09:17 run was still working and did the same queue item (the world map
  played through by the computer); that run pushed its `cpu-world-game-parity.mjs` first, so this run dropped its own
  copy and shipped notes only. Its independent check agreed: two seeds, ~68,000 listed actions and 10,336 picks
  replayed online, plus Pirate Killer world games and long 2-fleet games to the end (6 wins, 2 by every territory):
  territory holders, Marines to place, units and winners matched offline and online, and a regroup happened at most
  once per turn, always in the build phase. Nothing to fix. Layout: `tests/e2e/text-fit.mjs` clean.
- MSG (priority D): no new problem found: quick and trail list games to the finish at 393x852, 393x660, 852x393 and
  1280x800 scanned for odd text, unnamed controls and console errors; server/msgRooms.ts and js/online.js read
  through. No game file changed, so the offline copy has nothing new.

## 2026-12-19 09:17 UTC: rules audit (the world map played through by the computer from the lobby, offline and online); rules held, nothing to fix; MSG screen reader fixes
- Run note: hourly run, both games. The two mains had the same files (901256a / 0ffbead, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797670034-5f51).
- Rules audit, this run's area: the world map played through by the computer (the queue's next item). New check
  `tests/e2e/cpu-world-game-parity.mjs`, built on `cpu-points-parity.mjs`: world map games from the lobby settings
  (2-4 fleets, free-for-all and team games, carrier, domination and King of the Hill, levels 1-5 per seat) played
  offline by the computer for every seat. At every 12th step every listed action goes through offline and online;
  every pick (ends of phase and turn included) is sent to a server room with the same dice, and every territory's
  holder, the Marines still to place, the hill, the winner and every unit must agree. Seat 1 online is the room's
  host (a person), so the server leaves its continent Marines to place; the check now places them as the computer
  does (`autoPlaceReinforcements`, focused) and compares, instead of skipping those turns. Checked offline: continent
  Marines only to the fleet whose turn starts, exactly what its whole continents are worth; a fleet's unplaced
  Marines put down when its turn ends; a territory changes hands only to the side playing; win conditions; no attack
  on your own side; the escort rule. Seed 1: 12 games, ~47,600 listed actions, 8,157 picks replayed online, 454 turn
  starts, 93 continent bonuses (752 Marines), 826 territory changes, 377 battle steps, 11 wins (4 by holding every
  territory); seed 3: ~43,500 actions, 7,174 picks, 100 bonuses, 674 territory changes, 9 wins. All agreed.
- Found along the way (computer strength, not a rule; in the backlog): in some 3-4 fleet world games the computer
  side that holds most of the map piles up Marines (500+ units by turn 20) instead of finishing the last enemy
  carrier or territories. Those games are stopped at 450 units in the check: the test page's copies of so big a
  board ran it out of memory (that was the "page died" seen in the first runs, not the game).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): screen readers skipped the rig card's action lamps ("4 of 6 actions left") and the dice tray's
  roll meter ("Roll 16 against 31"): both labels sat on a plain span/div, which screen readers ignore. The lamps are
  now an image and the meter a group (js/dashboard.js, js/tray.js; check in tests/a11y.mjs, fails before, passes
  after). No visual change. The laptop side panel's lamps (js/ui.js) are still open: unmerged branch
  `claude/project-thread-ik0bhd` changes ui.js. Also checked: the computer drivers never chose a refused move in 144
  games (~59,000 moves, both modes, 2-4 drivers, both levels).
- Verified: build, client syntax, typecheck, server tests (256 pass), UI smoke (one check failed while the parity
  runs loaded the machine, passed on the re-run), full game, text fit, cpu world game parity (two seeds); MSG unit
  tests (46), smoke, offline (sw.js regenerated), dashboard, layout, dice, a11y.

## 2026-12-19 08:17 UTC: rules audit (King of the Hill and Pirate Killer played through by the computer, offline and online); rules held, nothing to fix; one MSG keyboard fix
- Run note: hourly run, both games. The two mains had the same files (ae374e7 / e4b9f89, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797663060-362e; the last run changed only server code).
- Rules audit, this run's area: King of the Hill and Pirate Killer games played through by the computer (the queue's
  next item). New check `tests/e2e/cpu-points-parity.mjs`, built on `cpu-ctf-parity.mjs`: games from the lobby
  settings (2-4 fleets, free-for-all and team games, four maps, levels 1-5 per seat) played offline by the computer for
  every seat. At every 12th step every listed action goes through offline and online; and every pick, end of phase
  and end of turn included (hill points are paid and pirates sail at a turn's start), is sent to a server room with the
  same dice, and the hill and pirate points, island holders, whose turn, the winner and every unit's square and hit
  points must agree. Checked offline: a hill point only to the fleet whose turn starts while it holds the hill, one at
  a time; a pirate point only for a pirate just sunk, one each; a points win needs the target (hill: its pointsToWin,
  pirates: 10) with no rival on as many; no attack on your own side; the escort rule. Seed 1: 16 games, ~37,700 listed
  actions, 7,031 picks replayed online, 20 hill points, 48 hill changes, 101 pirates sunk, 91 pirate points, 6 wins;
  seed 3: ~29,700 actions, 5,757 picks, 35 hill points, 149 pirates sunk, 135 pirate points, 11 wins. All agreed.
  (Two first-draft differences were the test's own set-up, not the game: continent Marines on Three Isles are massed
  at a computer's turn start, which offline reads from the lobby's computer seats and online from the seat modes, where
  seat 1 is the room's host; and a pirate can appear and sink on a mine in the same step.)
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): the rig dashboard's five Terrain response keys were five separate Tab stops named "slippery
  mode", "rock mode"..., and the arrow keys did nothing in the group. They now read as the keys do ("Slippery",
  "Rock", in the "Terrain response" group), the group is one Tab stop (the picked key), and the arrows move between
  keys without spending an action; Enter or Space picks, as before (js/dashboard.js; check in tests/dashboard.mjs,
  fails before, passes after). No visual change. css/app.css and js/ui.js still left alone (unmerged branch
  `claude/project-thread-ik0bhd`).
- Verified: build, client syntax, typecheck, server tests (256 pass), UI smoke (one check timed out while the parity
  runs loaded the machine, passed on the re-run), full game, text fit, cpu points parity (two seeds); MSG unit tests,
  smoke, offline (sw.js regenerated), dashboard, layout, a11y.

## 2026-12-19 07:17 UTC: rules audit (Capture the Flag and Smear the Engineer played through by the computer, offline and online); rules held, nothing to fix; MSG online rooms fix
- Run note: hourly run, both games. The two mains had the same files (88aae70 / aab4e21, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797663060-362e).
- Rules audit, this run's area: flag games played through by the computer (the queue's next item). New check
  `tests/e2e/cpu-ctf-parity.mjs`: Capture the Flag and Smear the Engineer games from the lobby settings (2-4 fleets,
  free-for-all and team games, four maps, levels 1-5 per seat) played offline by the computer for every seat. At
  every 9th step every listed action (`getLegalActions`) goes through offline and online, as in `cpu-waves-parity.mjs`;
  and every move or attack the computer plays is also sent to a server room with the same dice, and the flags (where
  each is, who carries it), each unit's flag, the flag points and the winner must agree. Checked offline along the
  way: a carried flag sits on its carrier's square and the carrier knows it, a CTF win only comes from an enemy flag
  at one of your side's yards (or, on a world map, from holding every territory, as agreed), a Smear win needs 5
  points, no attack on your own side, the escort rule. Seed 3: 20 games, 1,152 sampled turns, ~99,500 listed
  actions, 7,834 computer moves replayed online; 26 flag pick-ups, 16 drops when a carrier sank, 20 point changes, 9
  wins (one by territories). Seed 1: 12 games, 746 sampled turns, ~65,000 actions, 4,931 moves replayed online, 20 pick-ups, 14 drops, 5 wins (two by territories). All agreed. (Two first-draft checks were wrong, not the game:
  world map troops that win a battle advance into the land they took, and holding every territory wins in any mode.)
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D), online rooms (server/msgRooms.ts): (1) asking to join a lobby that was full answered "That room
  is full." but still signed that page up to the room, so its lobby changes and then the game itself, when it
  started, were pushed to the refused driver's screen (it opened as a watcher). A refused join now leaves the page
  out; joining a started game to watch still works. (2) Changing your rig with a room code that doesn't exist said
  "The game has started."; now "No room with that code." Check added to server/tests/msgRooms.test.ts (fails before,
  passes after). css/app.css and js/ui.js still left alone (unmerged branch `claude/project-thread-ik0bhd`).
- Verified: build, client syntax, typecheck, server tests (256 pass), UI smoke, full game, text fit, cpu flag parity
  (two seeds); MSG unit tests, online rooms browser test, layout, journey, passport, atlas, dice, dashboard, trail
  list, a11y. No MSG client file changed, so the offline copy has nothing new.

## 2026-12-19 06:17 UTC: rules audit (the computer's turns in Gauntlet and Harbor Town, offline and online); an SWCC could move twice in a turn offline, harbor keys on tower islands; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (655dc90 / c2f274a, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797659133-77ee).
- Rules audit, this run's area: the computer's turns in The Gauntlet and Harbor Town (the queue's next item). New check
  `tests/e2e/cpu-waves-parity.mjs`: games from the lobby settings (both modes, solo/co-op, normal/Extreme, four maps,
  levels 1-5 per seat) played offline by the computer for every seat (wave fleets, co-op allies, the player's seat);
  at every 9th step every action the computer lists (`getLegalActions`, build and action phase; up to 160 a turn) and
  its own pick go through offline (`executeCpuAction`) and online (its message into a server room). Also checked: no
  fleet lists an attack on its own side, a wave fleet's build phase is only its end of turn, the escort rule after
  every action, and a unit whose move is used up doesn't move again that turn. Seed 1: 16 games, 613 sampled turns
  (197 a wave fleet's), ~51,000 actions; seed 5: 558 turns, ~45,000 actions. Found and fixed:
  - Both engines (offline the move went through; online the server refused it): an SWCC (the one ship that splits
    its move) that used up its move inside a convoy got its full move back, because the convoy move cleared its
    "moves left" instead of keeping 0. Offline it then sailed a second full move that turn (a wave SWCC with SEALs did
    it every game it came up); online the squares were offered and the server refused them. The convoy move now keeps
    0 for a split mover, as a move on its own does (`14-local-engine.js`, `server/gameEngine.ts`).
  - The assault ship's harbor key and the computer's list (`getCapturableIslandsForUnit`) offered islands with a tower,
    enemy islands with a harbor, and left out the Arctic hill island; the capture itself refuses the first two and
    allows the third. A Harbor Town computer tried the same towered island every turn for 80+ turns (each try refused),
    and a person whose ship sat next to a towered and an open island got the towered one on the key. The list now
    makes the capture's own checks.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): with every gear card in someone's hand (deck and discard both empty), driving into an unscouted
  obstacle state or beating a red one froze the screen: the engine reported a gear card that wasn't there and the
  toast threw. The engine now reports no card when none is left (js/engine.js). css/app.css and js/ui.js still left
  alone (unmerged branch `claude/project-thread-ik0bhd`).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke, full game, text fit, cpu waves parity
  (two seeds), movement, post-move and special-ops parity; MSG unit tests, smoke, offline (sw.js regenerated), full game.

## 2026-12-19 05:17 UTC: rules audit (world map moves for a person, offline and online); rules held, nothing to fix; one MSG wording fix, one MSG rule question
- Run note: hourly run, both games. The two mains had the same files (2ab22fe / f892ba5, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797651815-f976; the last run changed only docs and a test).
- Rules audit, this run's area: moving on the world map as a person, step by step (the backlog's next audit; the
  computer's own picks were checked 2026-12-18 18:17, pirates' moves dice for dice in `pirate-parity.mjs`). New check
  `tests/e2e/world-move-parity.mjs`: random world boards (2-3 fleets, territories dealt out, troops at home and in
  enemy and open land, troops and one SEAL Team aboard coastal ships, some units already moved). For every player-1
  troop, ship and stack, the squares the client offers (`getValidMovesForUnit` / `getValidMovesForGroup`) must be the
  squares the server allows (`getValidMoves`); then up to four of them are moved to in both engines (offline
  `resolveMoveOnState` after `getResolvedMoveDestination`, as a tap; online the `move_unit` message in a server room)
  with the same dice, and every unit's square, owner, hit points and ship, and every island's holder, must agree.
  Seed 1: 60 boards, 3,879 movers, 35,698 squares, 9,775 moves (228 set off a battle, 631 took land); seed 7: 40
  boards, 7,124 moves. All agreed. (A first version put SEALs aboard without the ship's SEAL marker, which neither
  engine ever does; the two engines then disagreed about stacking with it. Fixed in the test, not a game bug.)
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): Settings > Turn reminders toasted "Turn reminders on." / "Turn reminders off.", which reads as an
  instruction; now "Turn reminders are on. ..." / "Turn reminders are off." (js/online.js). Found and written up for
  the owner, not changed (a rule): Gas Cans' three free moves are lost when the last action is spent before them,
  since the turn ends at once (progress doc, Fixes > Open). css/app.css and js/ui.js still left alone (unmerged branch
  `claude/project-thread-ik0bhd`).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke (one flaky failure, passed on re-run),
  full game, text fit, world move parity; MSG unit tests, smoke, offline (sw.js regenerated), online rooms.

## 2026-12-19 04:17 UTC: rules audit (saving and reopening a game offline); rules held, nothing to fix; MSG checks, nothing new to fix
- Run note: hourly run, both games. The two mains had the same files (bd9253e / 06b55a6, histories differ); nothing
  new from ChatGPT. Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were
  free. The offline copy was current (1797651815-f976).
- Rules audit, this run's area: a saved offline game reopened after a reload (the offline copy reloads on every
  publish; iPhones drop backgrounded pages). New check `tests/e2e/resume-parity.mjs`: games from random lobby
  settings (nine modes, five maps, fog and storms, person and computer seats) played by the computer's own choices
  for every seat; at random moments the game is saved (`persistLocalGameNow`), the page reloaded and the game reopened
  (`restoreLocalGame`). Checked: the reopened state equals the saved one field for field (moves, shots, loads,
  charges, banks, points, phase, turn, waves, flags), the actions the rules offer next (`getLegalActionPhaseActions`)
  are the same, computer seats stay computer seats and people stay people, and a computer whose turn it was carries
  on by itself. 20 games (seed 5): 1,800 steps, 182 reopens, 46 of them in a computer's turn, all carried on; 6 games
  (seed 2): 55 reopens. Nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG (priority D): unit tests (46), smoke, a11y, dashboard, dice, passport, atlas, guided, trail list, journey, trail
  art, online rooms, offline and h2h (200 games, no stalls) pass; 3-driver games played to the finish at 430x932,
  375x812, 932x430, 1024x600 and 1920x1080 scanned for text out of its box and console errors: clean. The unmerged
  branch `claude/project-thread-ik0bhd` (desktop layout) changes css/app.css and js/ui.js, so those two files were
  left alone this run. tests/phone.mjs still fails only its older pre-redesign checks (pill turn line, landscape
  Here card scroll and tray fit).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke, full game, text fit, resume parity.

## 2026-12-19 03:17 UTC: rules audit (Gauntlet and Harbor Town wave rounds, offline and online); a Harbor Town round could stop counting down; MSG skipped (busy)
- Run note: hourly run. The two mains had the same files (9ec8eb3 / de19881, histories differ); nothing new from
  ChatGPT. Busy check: the MSG commits from 02:00 and 02:06 UTC ("obstacles show their terrain", "Return to menu on
  the finish screen") lack `Hourly-Plan: run` and are still inside 90 minutes, so MSG was skipped again. Naval was free.
- Rules audit, this run's area: wave rounds in The Gauntlet and Harbor Town. New check `tests/e2e/waves-parity.mjs`:
  games from the lobby settings (both modes, solo/co-op, normal/Extreme, four maps), then chains of up to 40 turns;
  between turns the test sinks the whole wave, all but one wave ship, one of Extreme's two wave fleets, a whole
  friendly fleet, or parks a friendly ship on Harbor Town's yard. Then the winner check and the end of the turn run in
  the local engine (`updateWinner`, `applyLocalEndTurn`) and a server room (`updateWinner`, `end_turn`) with the same
  dice. Both must agree on round, waiting round, Harbor Town turn counts, whose turn, turn number, winner, every unit
  and the yards; rules checked: each new wave is exactly that round's list with aircraft, troops and SEALs aboard,
  rounds go up by one (Harbor Town: guard to round 5 when the harbor is taken), a win only after round 10, losing
  every friendly unit loses, and a Harbor Town round ends once every fleet still playing has had five turns.
- Bug fix (both engines, offline and online): the Harbor Town countdown ("Next wave after everyone completes 5 turns")
  counted every seat, including a co-op fleet that had been wiped out and an Extreme wave fleet already sunk. Those
  seats never take another turn, so the count never reached 5 and the next wave only came once every wave ship was
  sunk. It now counts the fleets still in the game (`getHarborTownRoundPlayers`, 10-npc-factions.js; the same filter
  in roomManager.ts `end_turn`), and the banner's "n/5" uses the same fleets. Before the fix the check found 12 stuck
  rounds in 30 slow games (SEED=3 CLEAR=0.03 TURNS=80); after, none.
- After: 60 games (seed 7, 998 turns, 343 waves, 32 wins) and 30 slow games (seed 3, 847 turns): engines agree, no rule
  broken.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke (one flaky failure, passed on re-run),
  full game, text fit, winner parity, setup parity, turn start parity, waves parity.

## 2026-12-19 02:17 UTC: rules audit (how a game starts, offline and online); online solo Gauntlet waves fought each other, hill and island anchors differed in 3-4 fleet games; MSG skipped (busy)
- Run note: hourly run. The two mains had the same files (2943d90 / dd10f4b, histories differ); nothing new from
  ChatGPT. Busy check: two MSG commits from 02:00 and 02:06 UTC ("obstacles show their terrain", "Return to menu on
  the finish screen") lack `Hourly-Plan: run`, so another thread is working on MSG: MSG skipped this run. Naval was
  free (the Vercel commit touches neither game). The offline copy was current (1797646059-376d).
- Rules audit, this run's area: the opening board. New check `tests/e2e/setup-parity.mjs`: random lobby settings
  (every mode, every map, 2-4 fleets, team modes, weather, density, banks, zombie seats, Gauntlet and Harbor Town
  solo/co-op/extreme), normalized as the lobby does, then the client's `createInitialLocalGameState` and the server's
  `createInitialGameState` run with the same seeded dice. They must agree on islands (anchors, cells, values,
  flags), starting fleets, banks, yards, flags, hill, teams, wave seats, first player and the grid; and every
  friendly seat has a fleet (a carrier where carriers matter), ships start on water, no two enemy fleets share a
  square.
- Bug fixes (online only, offline is the reference):
  - Solo Gauntlet on Extreme (you against two wave fleets): online gave each wave fleet its own team, so the two
    computer fleets were enemies of each other and could fire on one another. The server now puts the friendly
    fleets on one side and every wave fleet on the other, as offline (`createInitialGameState`, roomManager.ts).
  - King of the Hill with 3 or 4 fleets (and 2-fleet maps with no exactly-equal island): the server picked the hill
    only by fleets 1 and 2's distances, so on the Strait with 3-4 fleets it crowned the North Channel Bank (next to
    fleet 3's yard) where offline makes a fresh hill in the middle of the strait; on the world map it chose another
    square too. `resolveHillIslandLayout` (roomManager.ts) now uses every fleet's yard, as the client does.
  - Strait with 3-4 fleets: the channel through the middle turns the North/South Channel Banks' anchor square into
    water; the server kept that water square as the territory's anchor (where distances are measured from). The
    server now drops yard squares from islands and re-anchors like the client (`removeShipyardCellsFromIslandLayout`).
- Client fixes (offline): adding the 3rd/4th yard re-anchored every island on its first cell, even when nothing was
  removed (Strait banks' labels and distances moved to a corner); now only an island whose anchor square was taken
  moves (03-maps.js). A hill made for the match had no cells, owner or dock fields; it now is a full island like
  the rest and like online (06-game-state.js).
- After: 300 games (seed 7) and 150 games (seed 1): client and server agree on every game, no rule problems.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- Offline copy: updated to version 1797647473-15e6 (nw/js/03-maps.js and 06-game-state.js sent).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke, full game, text fit, winner parity,
  computer-in-modes parity, setup parity.

## 2026-12-19 01:17 UTC: rules audit (what happens at the start of a turn, offline and online); engines agree; clearer log lines for turn-start boarding; MSG checks, nothing new to fix
- Run note: hourly run, both games. The two mains had the same files (1b2af93 / 66657ca, histories differ); nothing
  new from ChatGPT (no unmerged branch changes MSG; codex/nw-cic-13 is Naval menu work, not merged). Busy check: the
  only commit in the last 90 minutes without `Hourly-Plan: run` is the Vercel hosting one (vercel.json, .gitignore),
  which touches neither game, so both games were free. The offline copy was current.
- Rules audit, this run's area: the resource phase at the start of each fleet's turn. New check
  `tests/e2e/turn-start-parity.mjs`: real boards of seven kinds (King of the Hill on open ocean, Three Isles and the
  strait; Smear the Engineer; Harbor Town; Arctic; random 4-fleet), with island owners, docks, stored goods, banks,
  points, the engineer flag, a ship parked on Harbor Town's yard, team games and loose SEALs, Marines and aircraft on
  friendly and enemy ships shuffled; six turn starts chained per board with the same dice in both engines. Checks:
  the local engine and the server agree on every unit, island, bank, score, yard, sailboat and log line; points go
  only to the fleet whose turn it is and never two at once; a hill point needs the hill island with a dock (Three
  Isles: holding the territory); an engineer point needs the flag; nothing boards an enemy ship or one on another
  square. 40 boards (seed 1) and 140 boards (seed 7, 814 turn starts, 114 hill points, 44 engineer points, 425 units
  boarded): all agree, no rule broken. Nothing to fix.
- Polish found by the audit: both engines log turn-start boarding with unit type ids ("Player 1 f35 auto-loaded onto
  carrier", "Player 1 amphibious auto-loaded 2 infantry units"), shown raw in the match log. `formatLogEntries`
  (07-session-and-lobby.js) now words them "Black's F-35C Lightning II landed on a Ford-class Aircraft Carrier at the
  start of the turn.", "... took a SEAL Team aboard ...", "... took 2 squads aboard ...". Engine log text unchanged.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: nothing new to fix. 4-driver games (2 people, 2 computers) and 2-driver games to the finish at 320x568,
  360x640, 640x360 and 568x320 with every dock tab opened: no text out of its box, no odd text, no console errors.
  MSG unit tests (46) pass.
- Offline copy: updated to version 1797644135-aaac with an in-place edit of nw/js/07-session-and-lobby.js. The live
  copy had newer versions from the "Improve both games on desktop" thread (desk layout files not on main yet, and its
  own 07 file), so this run changed only its own lines and left that thread's files as they were.
- Verified: build, client syntax, typecheck, server tests, UI smoke, full game, text fit, turn start parity.

## 2026-12-19 00:17 UTC: rules audit (mines, SEAL Teams, boarding and harbors, offline and online); team games let a SEAL take a teammate's island or ship; MSG checks, nothing new to fix
- Run note: hourly run, both games. The two mains had the same files (6f56ce3 / c8e29aa, histories differ); nothing
  new from ChatGPT (no unmerged branch changes MSG). Busy check: every commit in the last 90 minutes carries
  `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: special operations. New check `tests/e2e/special-ops-parity.mjs`: crowded random
  boards (two or three fleets, team games most of the time); for every op player 1 could try (each loaded minelayer
  and nearby square, each transport on a SEAL's square, each SEAL or SEAL carrier and nearby square, each marine and
  nearby ship, each island) the local engine and a server room must agree on allowed/refused and on the board
  afterwards, the action menu must offer exactly what the engines allow, and no op may take a teammate's island,
  ship or structure.
- Bug fixes (team games):
  - Online and offline: a SEAL Team deployed next to a teammate's island took it (both engines checked "not my
    own island" instead of "not my side's"); the menu never offered it, but the engines accepted it.
    `deploySealTeam` (server/gameEngine.ts) and `applyLocalDeploySealTeam` (14-local-engine.js).
  - Online only: a SEAL could capture a teammate's destroyer or assault ship (offline refused). `deploySealTeam`.
  - Online only: an assault ship could "capture" an island its own side already held (paying 2 again and rebuilding
    the harbor), where offline says "already controlled by your team"; and the enemy-harbor check ignored teams.
    `captureIsland` (server/gameEngine.ts) now matches offline.
  After: 120 boards (seed 1) and 200 boards (seed 7): mines 444/5,272 and 729/8,904 allowed/tried, SEAL deploys
  75/1,872 and 157/3,352, loads 56/62 and 91/97, boardings 47/1,105 and 65/1,731, harbors 34/962 and 55/1,603: all
  agree, menu included.
- For the owner (backlog "Needs the owner's decision"): neither engine stops a transport that has already fired this
  turn from then deploying its SEAL Team (deploying marks it as having acted). Not changed.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: nothing new to fix. Played 2-driver games to the finish at 768x1024, 1024x768, 1024x1366 (tablets) and
  360x780, opening each dock tab every 25 actions: no text out of its box, no odd text, no console errors (a 2 px
  overflow on the Tow Strap card at 768x1024 did not repeat). Finish sheet, reload on the finish: fine. MSG browser
  tests journey, dice, trail-list, passport, atlas, dashboard, trail-art and online (`npx tsx`) pass.
- Offline copy: updated to version 1797642182-cfcf (14-local-engine.js sent).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke (one flaky failure, passed on the
  re-run), full game, text fit, engine parity, CPU turn parity, special ops parity.

## 2026-12-18 23:17 UTC: rules audit (taking back a move, offline and online); online accepted an undo after the game was won; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (42b5d77 / 332b935, histories differ); nothing
  new from ChatGPT (no unmerged branch changes MSG). Busy check: every commit in the last 90 minutes carries
  `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: the Undo key. A player may take back only their last move, and only until they do
  anything else, or they could roll dice, dislike them and undo the move to roll again. New check
  `tests/e2e/undo-parity.mjs`: random boards (as in cpu-turn-parity) where player 1 makes a legal move, then a
  second legal action of any kind, in the local engine and a server room; plus radar switches, dives, helicopter
  landings, Auto Attack and End Phase after the move. Checks: an undo is offered after the move and restores the
  board exactly in both; after a second move it goes back to before that move; after anything else neither offers
  one and the server refuses `undo_last_move`. 400 boards (seeds 1 and 7): all held.
- Bug fix (online only): once a move had won the game, the server still accepted `undo_last_move` from the player
  who made it (the client hides the key once there is a winner). It now refuses. `server/roomManager.ts`.
- For the owner (backlog "Needs the owner's decision"): both engines let a player undo a move that ran onto a mine
  or into a ship hidden in fog, so they keep what the move showed and lose nothing. Not changed.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. With Settings > Left-handed dock on, the phone dock was mirrored (`flex-direction: row-reverse`), so
  besides End turn moving left, the panel tabs read Log, Gear, Here, Rig, and keyboard focus ran right to left.
  End turn is now placed first and the tabs keep their order (js/ui.js `dock()`, the CSS rule removed).
  Before/after: /mnt/project-files/msg-fixes/lefty-dock-before-after.png. Also checked with Shape markers on at
  393x852, 393x660, 852x393 and 1280x800: markers show, no text out of its box, no console errors.
- Offline copy: updated to version 1797637098-43e7 (ui.js and app.css edited in place; sw.js is not in the copy).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke, full game, text fit, undo parity;
  MSG unit tests (46), smoke, offline, a11y, layout, guided, full game.

## 2026-12-18 22:17 UTC: rules audit (combat credit and veteran dice, offline and online); Auto Attack credited no kills; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (deb5b21 / 81fd213, histories differ); nothing
  new from ChatGPT (no unmerged branch changes MSG). Busy check: every commit in the last 90 minutes carries
  `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: combat credit. A unit's kills earn it extra attack dice (+1 at 3 kills, +2 at 6), so
  every path that sinks something must credit the same unit in both engines. New check `tests/e2e/credit-parity.mjs`:
  random boards where player 1's ships and aircraft (many one kill short of a pennant, some with torpedoes or
  Tomahawks) face enemy groups (carriers with escorts, crippled ships); each board plays a chain of up to 6 links of
  gun attacks, torpedoes, Tomahawks, special weapons, rams and Auto Attack at a miss, middle and hit roll. After every
  link each unit's kills, damage dealt, kill marks, hit points and position must match offline and online, and every
  unit sunk must be somebody's kill.
- Bug fix (offline and online): Auto Attack credited no kills or damage in either engine, so a fleet that used it
  never earned veteran dice from those sinkings; worse, its per-shooter volley records stayed in the game and were
  paid out at the next gun attack (to whoever had fired), or made the next torpedo/missile kill go uncredited. Each
  Auto Attack volley now credits its kills like a single attack (`resolveAutoAttack` in server/gameEngine.ts,
  `resolveAutoAttackOnState` in 14-local-engine.js); server test server/tests/auto-attack-credit.test.ts.
  After: 200 boards (seeds 1 and 7), 1,875 links (Auto Attack 348, attacks 962, specials 351, Tomahawks 159,
  torpedoes 48, rams 7): all match.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. Landscape phones under 700 px wide (568x320, 667x375) keep the two-column page, and the guided game's
  coach card sat centred at the bottom, over the trail panel it was describing (Here card, the run). It now sits over
  the map column on the left, as on wider landscape phones. One rule at the end of css/app.css. Before/after:
  /mnt/project-files/msg-fixes/landscape-guide-card-before-after.png. Also checked: reduced motion through 2-driver
  games at 393x852, 393x660 and 1280x800 (no looping or long animation at any step); home sheets (How to play,
  Settings, Play online, Passport, Game code) and setup at 568x320, 667x375 and 320x568: clean.
- Offline copy: updated to version 1797633911-7a6f (app.css edited in place, 14-local-engine.js sent).
- Verified: build, client syntax, typecheck, server tests (255 pass), UI smoke, full game, engine parity, text fit,
  credit parity; MSG unit tests (46), smoke, offline, guided, layout, a11y. (MSG tests/phone.mjs still fails on main
  before this change: its "turn line in a pill" and landscape Here-card checks predate ChatGPT's restyle.)

## 2026-12-18 21:17 UTC: rules audit (battleship fire patterns, submarine dives, radar switches, offline and online); nothing to fix; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (b133b24 / a00d54f, histories differ); nothing
  new from ChatGPT (no unmerged branch changed MSG in the last 3 days). Busy check: every commit in the last 90 minutes
  carries `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: the moves the action panel offers that the computer's action list doesn't, so no
  earlier audit played them: the battleship's four fire patterns (Unit, Vertical, Horizontal, Convoy, sent as an
  `attackMode`), a submarine diving or surfacing, and a surface ship switching its radar. New check
  `tests/e2e/battleship-parity.mjs`: random boards with player 1's battleships (some hurt, some moved, some dark),
  submarines (some down) and radar ships against enemy stacks, lines of neighbours, carriers with destroyer escorts and
  aircraft; each board plays a chain of up to 6 links mixing those with the same ships' moves, attacks, torpedoes,
  Tomahawks and mines, at a miss, a middle and a hit roll. After every link every unit's position, hit points, actions,
  dive and radar state must match offline and online, and the escort rule must hold in both (a non-destroyer with its
  own side's destroyers on its tile loses nothing while one is afloat; return fire on the attacker is left out, the
  open question in "Needs the owner's decision"). 400 boards (seeds 1 and 7), 7,200 links: all match. Nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. Landscape phones narrower than 650 px (e.g. 568x320): the Expedition Passport (Garage) put its
  stats in a second grid column that only existed implicitly, so the tabs and the Trophy case were squeezed into the
  first ~350 px and each medal's text broke a word per line ("Ten-/pointer"). The sheet now has two real columns
  there, as it does from 650 px, so the tabs and medals use the full width. One rule in css/passport.css. Before/after:
  /mnt/project-files/msg-fixes/landscape-passport-before-after.png. Also scanned the Passport's three tabs and a trail
  page at 320x568, 360x640, 393x660, 568x320, 740x360 and 1440x900 for text out of its box: clean.
- Offline copy: updated to version 1797630051-f6f1 (passport.css).
- Verified: build, client syntax, typecheck, server tests (254 pass), UI smoke, full game, text fit, battleship parity;
  MSG unit tests (46), smoke, offline, passport, layout, a11y.

## 2026-12-18 20:17 UTC: rules audit (aircraft sorties step by step, offline and online); a B-2 stayed "ready" offline after its one strike; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (4c6e2ac / 5660222, histories differ); nothing
  new from ChatGPT (the unmerged branches changed in the last 3 days are already in main). Busy check: every commit in
  the last 90 minutes carries `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: aircraft sorties. New check `tests/e2e/aircraft-parity.mjs`: random boards with
  player 1's carriers (some nearly full) and helicopter hosts with aircraft aboard, airborne planes, drones, F-35s,
  F-22s, B-2s and helicopters (some part-flown, some carrying a SEAL or marines), against cruisers, F-22s, ships and
  aircraft. Each board flies one chain of up to 6 links (take off, fly, strike, special weapon, land), picked from
  what the computer lists for player 1's aircraft, at a hit roll and a miss roll; after every link every unit's
  position, hit points, aboard/landed state, actions used, move left and spent flag must match offline and online.
- Bug fix (offline / vs computer): the B-2 strikes once a turn (`getAircraftAttackLimit`), but after its strike with
  no move left the offline engine only marked an aircraft spent after 2 actions, so the B-2 stayed "ready" with
  nothing it could do (online marked it spent). `markLocalUnitAttacked` and the attack path in 14-local-engine.js now
  use the attack limit, as the server does; the level 4-5 look-ahead (`markCpuEliteAttacker`, 15e-cpu-elite.js) too.
  After: 240 boards (seeds 1 and 7), about 2,870 links (moves 1,740, attacks 657, special weapons 476): all match.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. On phones a toast showing as the drawer closed (or opened) slid across from its old spot to the new
  one for 0.2 s, off centre meanwhile; it now moves at once (js/ui.js, `phoneDrawer`). Before/after:
  /mnt/project-files/msg-fixes/toast-drawer-close-before-after.png. Also scanned 2-driver points games at 320x568,
  375x667, 568x320 and 393x660 and 3-driver trail list games at 320x568, 568x320 and 852x393 to the finish, every dock
  tab opened along the way, for text out of its box, odd text and console errors: clean.
- Offline copy: updated to version 1797626952-2c03 (the three changed files edited in place).
- Verified: build, client syntax, typecheck, server tests (254 pass), UI smoke, full game, engine parity, text fit,
  aircraft parity; MSG unit tests (46), smoke, offline, a11y, layout, fullgame, guided, dashboard.

## 2026-12-18 19:17 UTC: rules audit (the computer in zombie, King of the Hill, domination and battleship-heavy games, offline and online); nothing to fix; two MSG wording fixes
- Run note: hourly run, both games. The two mains had the same files (c23a58d / 4943b60, histories differ); nothing
  new from ChatGPT (no unmerged branch changes MSG; codex/nw-cic-13 touches only the Naval menu). Busy check: every
  commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were free. The offline copy was current.
- Rules audit, this run's area: the computer's turns in the other game modes. New check `tests/e2e/cpu-mode-parity.mjs`:
  random 12x12 boards in zombie mode (one or two zombie fleets), King of the Hill, domination and carrier games with
  battleship-heavy fleets; half the boards play the zombie fleet's (or another computer's) turn. Every action the
  computer lists is run offline and, as the message it sends, online through the server room (the host drives the
  computer seats); what it actually picks at its seat's level (1 to 5) runs too; and no listed attack, special,
  torpedo, Tomahawk or ram may target its own side (a teammate, or a fellow zombie fleet). 320 boards (seeds 1 and 7,
  about 90,000 actions, 120 picks): none refused, none aimed at its own side. Nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each, all objective modes) clean.
- MSG: two wording fixes found by playing 4-driver trail list and 3-driver points games at 393x660, 393x852, 740x360
  and 1440x900 (scanning text, labels and boxes every few moves, each dock tab opened). (1) With one gear card the
  dice tray's gear group read "Your gear (1 cards)" to screen readers; now "1 card". (2) The quick game's Trails sheet
  said "1 points still to go" one point from the target; now "1 point". Both js/ui.js, one line each; display only.
  Seen, not fixed: a toast can sit half off the right edge for a moment when the phone drawer closes while it shows
  (it switches from the drawer's full-width placement to the centred one mid-slide); couldn't make it stick on demand.
- Verified: build, client syntax, typecheck, server tests (254 pass), UI smoke, full game, text fit, CPU mode parity;
  MSG unit tests (46), smoke, offline, a11y, layout, fullgame, guided, passport, atlas, journey, trail list, dice, trail art.

## 2026-12-18 18:17 UTC: rules audit (world map computer turns, offline and online); online refused big army marches; one MSG fix
- Run note: hourly run, both games, the first since the builds resumed. The two mains had the same files (b418a0d /
  71fb138, histories differ); nothing new from ChatGPT (no unmerged branch changed in the last day). Busy check: no
  commits in the last 90 minutes, so both games were free. The offline copy was current (published 2026-12-17 22:46).
- Rules audit, this run's area: the computer's turns on the world map. New check `tests/e2e/world-cpu-parity.mjs`:
  the real world map with its territories dealt out to 2 or 3 fleets (sometimes teams), armies of 1 to 6 troops
  gathered on one square per territory as in a game, ships along the coasts carrying troops, action and build phases;
  every action the computer lists (`getLegalActions` with the world layer) is run offline and, as the message it sends,
  online through the server room.
- Bug fix (online, world map): the server's move handler refused any group of more than 3 with the ships' convoy cap
  ("Convoys can include at most 3 ships or infantry"), but troops marching onto land have no stacking limit (offline
  and the shared movement rules skip it, `troopsIgnoreStackLimit`). The computer marches its armies as one move, so
  online every march of 4+ troops was refused and ended its phase ("stalled on an action"); people march by single
  moves and weren't hit. The handler now skips the cap for an all-troop group moving onto a territory; ships keep it.
  Before: 64 refusals on 20 boards; after: none on 160 boards (seeds 1 and 7, about 50,000 actions).
  `server/tests/world-army-march-online.test.ts` (fails without the fix).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. Closing a sheet (How to play, Settings, Play online, the in-game Menu and others) dropped keyboard
  focus to the top of the page, so a keyboard or screen-reader user lost their place. Focus now goes back to the key
  that opened the sheet (js/ui.js, `openSheet`/`closeSheet`; the Passport already did this). Check added to
  tests/a11y.mjs (fails without the fix). Not visual, so no screenshots. Also scanned 2-driver games at 393x660,
  852x393, 1440x900 and 393x852 (about 240 actions each) for text out of its box and console errors: clean.
- Verified: build, client syntax, typecheck, server tests (254 pass), UI smoke (the flaky fog-log check passed on re-run), full game, text fit, world CPU parity;
  MSG unit tests (46), smoke, offline, guided, a11y, layout, fullgame, dashboard.

## 2026-12-17 22:17 UTC: rules audit (the computer in fog and storms, fair view, offline and online); its moves into a hidden ship were refused and ended its phase; two MSG fixes
- Run note: hourly run, both games. The two mains had the same files (50de493 / 7807fb2); nothing new from ChatGPT
  (codex/nw-cic-13 is unmerged and touches only the Naval menu files). Busy check: every commit in the last 90 minutes
  carries `Hourly-Plan: run`, so both games were free. The offline copy was current (published 22:03).
- Rules audit, this run's area: the computer in fog and storms. New check `tests/e2e/cpu-fog-parity.mjs`: random
  foggy and stormy 12x12 boards (2 or 3 fleets, teams, capture the flag, levels 1 to 5); the computer's fair view
  (`getCpuFogView`) is built, every action it lists from that view is played on the real board offline and, as the
  message it sends, online (server room through a stand-in socket), and what each level actually picks is played
  too. Fairness held: no listed or picked action names a unit hidden from it (~250 hidden enemies per 100 boards).
- Bug fix (computer, offline and online, fog/storm games): a person's move is resolved against the real board before
  it is sent (`getResolvedMoveDestination`: stop where a hidden ship blocks the way or a drone spots a contact), but
  the computer sent its planned square as is. A path through a hidden enemy was refused online ("Destination is not a
  valid move."), and a plane sent onto a hidden carrier's square was refused offline too; a refused action ends the
  computer's whole phase ("stalled on an action"). Now `chooseCpuActionInFog` (`15f-cpu-fog.js`) resolves moves the
  same way (`resolveCpuFogMove`); a move blocked with nowhere to stop is dropped and it plans again without it.
  Before: 42 refusals on 40 boards (10 offline, 32 online; `RAW=1`); after: none on 200 boards (seeds 1 and 7, about
  95,000 listed actions), 12 blocked moves not sent.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: two screen-reader fixes, found by tabbing through home, setup, a turn and every dock tab at 393x852 and
  1280x800. (1) The phone dock's Rig, Here and Log keys had the label "null" (VoiceOver read "null"): `el()` set
  `aria-label` even when given none, since the 12:30 "You starts" fix. It now skips an empty label (js/ui.js, one
  line). (2) With the phone drawer closed (slid off screen, `aria-hidden`), its "Close panel" grip still took keyboard
  focus; the closed drawer is now `inert` (js/ui.js, two lines). Not visual, so no screenshots; a played game at both
  sizes finds no `aria-label="null"` after (three dock keys before) and no focus stop off screen.
- Verified: build, client syntax, typecheck, server tests (253 pass), UI smoke, full game, text fit, CPU fog parity;
  MSG unit tests (46), smoke, offline, a11y, dashboard, guided, fullgame, layout. `tests/phone.mjs` timed out, as it
  fails on main (older checks).

## 2026-12-17 21:17 UTC: rules audit (the computer's own turn, offline and online); nothing to fix; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (3f6bf26 / 2571d09); nothing new from ChatGPT
  (codex/nw-cic-13 is unmerged and touches only the Naval menu files). Busy check: every commit in the last 90 minutes
  carries `Hourly-Plan: run`, so both games were free. The offline copy was current (published 21:03).
- Rules audit, this run's area: the computer's own turn in the action phase. New check `tests/e2e/cpu-turn-parity.mjs`:
  random 12x12 boards (2 or 3 fleets, sometimes teams, capture the flag, islands owned and open, crippled and damaged
  ships, torpedoes, Tomahawks and mines loaded, submerged subs, loose SEALs and Marines, mines on the water, units that
  already moved or fired); every action `getLegalActionPhaseActions` lists for the computer is run through
  `executeCpuAction` offline (local engine) and, as the message it sends online, through the server room (driven
  in-process through a stand-in socket). 120 boards (seed 1) and 150 (seed 7): about 200,000 actions (moves, convoys,
  ~8,700 attacks, ~2,500 special weapons, ~1,240 Tomahawks, torpedoes, mines, harbors, SEALs, rams, prize crews), none
  refused by either engine. A planted illegal move and attack are caught, so the check bites. Nothing to fix.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. Mid-run, the gear sheet's key for V8 Swap and Gas Cans read "Use it on this roll", though those cards
  give actions and free moves for the turn, not anything on the roll; it now reads "Use it this turn" (dice, terrain
  and damage cards keep "on this roll"). js/ui.js, one line. Before/after:
  /mnt/project-files/msg-fixes/v8-swap-key-before-after.png. Also tapped every one of the 23 gear cards mid-run at
  393x660, 852x393 and 1440x900: every sheet opens, no console errors, no text out of its box.
- Verified: build, client syntax, typecheck, server tests (253 pass), UI smoke (one flaky fog-log check, passed on
  re-run), full game, text fit, CPU turn parity; MSG unit tests (46), smoke, offline, online, layout, a11y, fullgame,
  guided, trail list, passport, journey, dashboard, dice, h2h, atlas, trail art. `tests/phone.mjs` fails the same older
  checks as on main (pill turn line, landscape Here card aim, 36 px chips, seats, empty hand, a timing-dependent Stuck
  stamp).

## 2026-12-17 20:17 UTC: rules audit (refits at the yard, client vs server); the computer planned refits the rules refuse; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (2361917 / 8641d2a); nothing new from ChatGPT
  (codex/nw-cic-13 is unmerged and touches no MSG file). Busy check: every commit in the last 90 minutes carries
  `Hourly-Plan: run`, so both games were free. The offline copy was current (published 20:07).
- Rules audit, this run's area: refits at the yard (torpedo, Tomahawk, mine, flares, special-weapon reloads, Admiral).
  New check `tests/e2e/refit-parity.mjs`: random boards, 2 or 3 fleets (teams, harbor town, yards listed in either
  order), ships and aircraft on and off the yards with random loadouts and banks 0-11; every refit on every unit,
  offline (`applyLocalBuy*`) against the online room's `buy_*` handlers (driven in-process through a stand-in socket),
  plus every refit key the shipyard menu shows and every refit the computer plans. The two engines agreed everywhere
  (costs, battleship's two Tomahawks, flag bridge on an Admiral) and every menu key went through.
- Bug fix (computer, offline and vs computer): in team games the computer took the first ALLIED yard in the list as
  its own (`getCpuBuildAnchor`, `15-cpu-ai.js`), so when a teammate's yard came first it planned refits for ships at
  that yard, which both engines refuse (refits and builds happen at your own yard; harbor town keeps the shared
  yard), and steered "home" to the teammate's yard. It now uses the same yard as the engines. Also, it offered a
  Tomahawk to destroyers that already carry their starting one (`tomahawkCharges` 1, `tomahawkLoaded` unset); it now
  reads the charges, as the engines do. 20 refused refit plans on 200 boards before, none on 500 after (seeds 1, 7).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. On 360x640-class phones mid-run the gear chips still sat 3 px under the dock (the 680 px rule from
  the last run wasn't quite enough); at 650 px tall or less the trail strip is 28 px instead of 36, so the chips clear
  the dock (one rule in css/app.css). Before/after: /mnt/project-files/msg-fixes/360-phone-gear-chips-before-after.png.
  Also played full games (two seats, one computer) at 360x640, 393x660 and 667x375 scanning for text out of its box
  (clean apart from intended ellipses and a toast caught mid-slide), and scanned home, setup and play for unnamed
  controls or images without alt text (none).
- Verified: build, client syntax, typecheck, server tests (253 pass), UI smoke (one flaky failure, passed on re-run),
  full game, text fit, refit, repair and shipyard parity; MSG unit tests (46), smoke, offline, layout. `tests/phone.mjs`
  fails the same older checks as on main (pill turn line, landscape Here card scroll, seats, empty hand); its gear
  check passes.

## 2026-12-17 19:17 UTC: rules audit (pirates' own turn, then carrier repairs, client vs server); the computer and the Repair key offered repairs the rules refuse; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (46fa4ca / 6a8f12a); nothing new from ChatGPT
  (codex/nw-cic-13 is unmerged and touches only the menu files, left alone). Busy check: every commit in the last 90
  minutes carries `Hourly-Plan: run`, so both games were free. The offline copy was current (published 18:38).
- Rules audit, this run's area: the pirates' own turn (Pirate Killer). New check `tests/e2e/pirate-parity.mjs`:
  random 12x12 boards, 2 or 3 fleets (sometimes teams), escorted carriers, 0-6 pirates already out, mines, damaged
  ships; 4 pirate phases chained (spawn and the cap of six, chase moves, mines, attacks, return fire, winner) with the
  same dice in both engines, then every fleet ship next to a pirate fires on it (Pirate Points). Plus rule checks:
  pirates stay on open water, never share a square with a fleet's ship, and an escorted carrier takes nothing while
  its destroyer is afloat. 200 boards, 300 more with seed 7 (8 phases) and 200 with seed 11: everything agreed, rules
  held (346 escort soaks on the first 200). Nothing to fix.
- Second area, carrier repairs at the yard. New check `tests/e2e/repair-parity.mjs` (plain, team and harbor-town
  games; damaged carriers on their own yard, a teammate's, the harbor yard or open sea; bank 0-4; already repaired):
  the two engines agreed, but the computer's build list and the shipyard menu did not follow the rule. The computer
  looked for a damaged carrier at the first ALLIED yard (often a teammate's), so in team games it offered repairs
  that were then refused and skipped its own carrier sitting on its own yard; in harbor town the menu showed a Repair
  key on a yard an ally holds, and tapping it said "No damaged carrier is at your shipyard". Both now use the fleet's
  own yard, as both engines do (`getCarrierRepairShipyard`, `07-session-and-lobby.js`; `15-cpu-ai.js`,
  `17-selection-and-input.js`). 6 of 300 boards before, 0 of 600 after. Whether a carrier may repair at a teammate's
  yard is a question for the owner (backlog).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. On short phones (393x660, 375x667) mid-run, the painted gear chips sat half under the dock (the
  "Gear · 3" caption pushed them down; `tests/phone.mjs` "the gear sits right under the roll keys" failed). At 680 px
  tall or less the caption is dropped (the group keeps it as its screen-reader label), so the chips clear the dock
  (one rule in css/app.css). Before/after: /mnt/project-files/msg-fixes/short-phone-gear-chips-before-after.png.
  Also: 1,350 random taps at 393x852, 393x660, 852x393, 740x360 and 1440x900 with reloads (no console errors, no
  stuck screens), every home and menu sheet scanned for text out of its box at 393x660 and 740x360 (clean).
- Verified: build, client syntax, typecheck, server tests (253 pass), UI smoke, full game, text fit, pirate and repair
  parity; MSG unit tests (46), smoke, offline, layout, a11y, fullgame, guided, dice, online. `tests/phone.mjs` still
  fails on older checks that predate ChatGPT's redesign (pill turn line, chip height 36, Here card scroll) and stops
  on a missing element at 740x360, as on main; the gear check now passes.

## 2026-12-17 18:17 UTC: rules audit (shipyard and build phase, client vs server); Raider drops near a teammate's yard refused offline; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (8630a35 / 868433b); nothing new from ChatGPT.
  Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were free. The offline
  copy was current (published 17:45).
- Rules audit, this run's area: the shipyard and build phase. New check `tests/e2e/shipyard-parity.mjs`: random
  12x12 boards, 2 or 3 fleets (sometimes teams, sometimes harbor town with one shared yard), 0-3 ships already at each
  yard (some foreign, some docked planes), banks 0-29, build or action phase; every unit type built at the yard and 10
  Raider/Marine drops on random squares, offline (`applyLocalBuildUnit`) against the online room's `build_unit` handler
  (driven in-process through a stand-in socket): allowed or refused, the bank after, and every unit that appears
  (type, square, carrier wing and assault-ship troops aboard, Tomahawks, Raider build-ready). 200 boards (5,200
  builds), 200 more with seed 7: costs, ship capacity (3, SWCC as three boats), harbor-town yards and loadouts agreed.
- Bug fix (client, so offline and vs computer): a Marine Raider drop within 2 squares of a TEAMMATE's shipyard was
  refused offline ("not a valid Raider drop tile"), while online allowed it and the prompt itself says "not within 2
  tiles of an enemy shipyard". The client now uses the alliance check (`getMarineRaiderDeploymentTiles`,
  `09-movement-and-attack-rules.js`); the computer's Raider drops use the same list. 4 of 2,600 cases before the fix.
- Online hardening: the server's build handler refused pirates, icebergs and mines but would build a tower, a dock or
  a flag bridge as a unit if a client sent one; it now refuses everything the build menu doesn't offer
  (`server/roomManager.ts`). Server test `server/tests/build-unit-online.test.ts`.
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: one fix. In trail list games the Saved games list and the Abandon sheet named the points leader ("Driver 1
  leads with 24") when another driver had more of their list done; both now rank by trails on the list and say so
  ("Computer 1 leads with 2 of 8 trails", "Driver 1 0/8 · Computer 1 2/8"); points games unchanged (js/ui.js).
  Before/after: /mnt/project-files/msg-fixes/trail-list-leader-*-before-after.png. Also played pass & play and solo
  games (quick and trail list) at 393x660 and 852x393 reloading every 5 to 17 actions (76 reloads): every reload came
  back to the same game, turn and actions used; no console errors.
- Verified: build, client syntax, typecheck, server tests (253 pass), UI smoke, full game, shipyard and movement
  parity, text fit; MSG unit tests (46), smoke, offline, layout, a11y, trail list, guided.

## 2026-12-17 17:17 UTC: rules audit (fog, storms and icebergs, client vs server); fog moves cut short could stop on an illegal square; two MSG fixes
- Run note: hourly run, both games. The two mains had the same files (af42d73 / 60103c1); nothing new from ChatGPT.
  Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were free. The offline
  copy was current (published 17:16).
- Rules audit, this run's area: fog, storms and icebergs. New check `tests/e2e/fog-parity.mjs`: random 12x12 boards
  in fog or storm, 2 or 3 fleets (sometimes teams), carriers, drones, air-defence cruisers, submerged subs, stealthy
  units, ships gone radar-silent, 3-6 icebergs; client vs server on what every fleet sees of every unit, every shot
  within 6 squares (can target, can attack, torpedo past icebergs, Tomahawk, return fire), where each of four movers
  may go, and where the icebergs drift (same dice in both). 200 boards, 400 more with seed 7 and 300 with seed 11:
  sight, shots and drift agreed everywhere (`isUnitVisibleToOwner` and `resolveArcticIcebergDrift` are now exported
  from `server/gameEngine.ts` for the check; no behaviour change).
- Bug fix (client, so offline and online): when a move is cut short in fog (a drone stops on spotting a contact, or a
  hidden stealthy enemy sits on the route), the client picked the stop square without asking whether the mover may
  end there: a plane stopped on an iceberg or on a hidden enemy ship it was flying over, or on a square it could only
  reach through the hidden enemy. The move then failed ("Destination is not a valid move.", and a drone still said
  it stopped). 19 of about 600 cut-short moves on the first 200 boards. The stop now walks back along the route to
  the last square the mover may end on (`getLegalMoveStop`, `16-pathfinding.js`); if there is none it stays put and
  says the way is blocked (`17-selection-and-input.js`).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: two fixes. Landscape phones: the dice tray's gear chips were capped at 132 px with room to spare, so names were
  cut ("Traction Bo…"); the chips now share the row (one rule in css/app.css; before/after in
  /mnt/project-files/msg-fixes/). A console error on loading into a game: vibration fired before the first tap; it now
  waits for it (js/dashboard.js, js/ui.js). Also checked: 450 all-computer games (no illegal or stuck computer move),
  reload mid-roll at three sizes, the online rooms code.
- Verified: build, client syntax, typecheck, server tests (252 pass), UI smoke, full game, text fit, fog, movement and
  post-move parity; MSG unit tests (46), smoke, offline, layout, dashboard, a11y, dice.

## 2026-12-17 16:17 UTC: rules audit (world map turn economy and turn order, client vs server); online carrier games gave turns to a fleet with no carrier; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (78af5ed / 32ee758); nothing new from ChatGPT.
  Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were free.
- Rules audit, this run's area: the world map's turn economy and who plays next. New check
  `tests/e2e/economy-parity.mjs`: random 3-fleet world maps (territories split among the fleets, sometimes a whole
  continent, troops, carriers, banked Marines, regroup already used or not, action or build phase, carrier or
  domination game), client vs server on: the start-of-turn resource phase (continent bonus, income, gather-up),
  auto-placing leftover Marines (border and the computer's "mass for an attack"), placing Marines by hand (any land
  square, 1 to 4 at once), regroup (fortify) to offered and random squares, and the next seat at the end of a turn.
  300 cases, and 600 more with seed 7: the economy agreed everywhere (shared `shared/world-map.js` code).
- Rule fix (online only): the server's end of turn handed play to any seat with a ship left, so in a carrier game
  with 3 or 4 fleets a fleet whose carrier was sunk kept taking turns online, while offline skips it (it is out).
  The server now picks the next seat with `getNextPlayerInRotation` (`server/gameEngine.ts`), the client's rule
  (carrier games: a carrier; other games: anything on the board; gauntlet waves keep their enemy seats). The parity
  check fails 3 of 20 end-of-turn cases with the old rule. Server tests `server/tests/turn-rotation.test.ts` (3).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: played 3-driver trail list games (one driver, two computers) at 393x660, 852x393, 393x852 and 1440x900,
  opening every menu item and side key each few turns and scanning for text out of its box and console errors, and
  again with reduced motion on (no running animations): clean but for one fix. On laptops the gear cards in the side
  panel cut their text at three lines, but the card's bottom padding let the top of a fourth line show under the
  "…" (Drone Survey: a sliver of "them"); the padding is now a margin (one rule in css/app.css), so the cut is clean
  (text box 60.6 -> 54.6 px, exactly three lines). Before/after: /mnt/project-files/msg-fixes/.
- Verified: build, client syntax, typecheck, server tests (252 pass), UI smoke, full game, economy parity, text fit;
  MSG unit tests (46), smoke, layout, a11y, dashboard, full game, offline.

## 2026-12-17 15:17 UTC: rules audit (world map Risk battles, client vs server); online refused troop battles offline allows; one MSG fix
- Run note: hourly run, both games. The two mains had the same files (f54f935 / d189c84); nothing new from ChatGPT.
  Busy check: every commit in the last 90 minutes carries `Hourly-Plan: run`, so both games were free.
- Rules audit, this run's area: world map troop battles (Risk). New check `tests/e2e/world-parity.mjs`: random
  battles on the world map (across a border, inside one territory, from a ship onto a shore, and between territories
  that don't touch), 1 to 4 attacking troops of mixed kinds (some having moved or fired already), 0 to 3 defenders,
  round or blitz, the same seeded dice fed to both engines; client `resolveAttackOnState` (offline) vs the online
  attack handler's checks plus server `resolveAttack`, compared troop by troop (owner, square, aboard or ashore),
  territory owners, winner and the battle record. 300 battles, and 600 more with seed 7.
- Rule fix (online only): the online attack handler (`server/roomManager.ts`) ran the per-unit gun checks on troop
  battles too, so it refused battles that offline (and the game's own Risk rules) allow: when the troop chosen to lead
  had already fired at a ship this turn (any troop of the army can lead; the battle itself doesn't use up a troop's
  attack), and when the defender tapped was a SEAL more than a square away (stealth limits aiming at a unit, but a
  troop battle is army against army). 20% of the sampled battles disagreed before. A troop battle now needs only
  your lead troop and armies able to fight (one troop stays home across a border), as offline; a refusal says why.
  Server tests `server/tests/world-risk-online.test.ts` (3; 2 fail before). When the battle is fought, both engines
  roll and resolve it identically (shared code).
- Layout: `tests/e2e/text-fit.mjs` (4 screens, 17 views each) clean.
- MSG: played 2-, 3- and 4-driver games (pass and play with computers, quick and trail list) at 393x852, 393x660,
  852x393 and 1440x900, scanning each new screen for text out of its box and console errors, plus the home screens,
  menu sheets, game code, abandon and reload: clean. One fix: in an online room's lobby, "Copy link" did nothing when
  there was no share sheet and copying was refused (and left an error behind); it now says "Couldn't copy the link.
  Share the code ABCD instead." Check added to tests/online.mjs (fails before).
- Verified: build, client syntax, typecheck, server tests (249 pass), UI smoke, full game, world parity, text fit;
  MSG unit tests (46), smoke, offline, online, a11y.

## 2026-12-17 14:17 UTC: rules audit (zombie mode, client vs server); zombie missiles fired from range and sank instead of infecting; two MSG fixes
- Run note: hourly run, both games. The two mains had the same files (ceb788b / 59b07c3); nothing new from ChatGPT.
  Busy check: last outside commits 12:43 (more than 90 minutes), so both games were free.
- Rules audit, this run's area: zombie mode. New check `tests/e2e/zombie-parity.mjs`: random duels on open ocean
  (zombie on human and human on zombie; guns, special weapons, torpedoes, Tomahawks; 1 to 3 squares; carriers with a
  docked F-18, some with a destroyer escort), the online attack handler's own checks applied on the server side,
  client vs server compared unit by unit (owner and hit points), plus the zombie rules themselves: zombies only strike
  next door, and whatever a zombie sinks rises as a zombie. 900 attacks, and 1,800 more with seed 7.
- Rule fix (both engines, shared code): special weapons broke both zombie rules. A zombie cruiser's SM-6 (or B-2
  JASSM, F-18 Harpoon) could hit from up to 5 squares away, though its guns, torpedoes and Tomahawks stop at 1; and a
  zombie missile kill sank the ship instead of infecting it. `fireSpecial` / `getSpecialTargets`
  (`shared/naval-extras.js`) now take `isZombie` and `infect` from each engine; the targeting highlights and the
  computer use the same list, so a zombie CPU no longer picks those shots. Server tests
  `server/tests/zombie-specials.test.ts` (2; both fail before).
- Agreed between the engines, not changed: an escort sunk while shielding a carrier from a zombie sinks rather than
  infects (guns do the same: only the target is infected).
- Layout: text-fit (4 screens, 17 views each) clean.
- MSG fixes (see "Fixes" in docs/mud-steel-glory-progress.md): the guided tour's "Gear cards" step now says how gear
  really comes (two to start, one for being first into an obstacle state or beating a red 30+ obstacle); on phones a
  toast no longer covers the guided coach card's heading, it drops just below the card. Played full games at 393x660
  and 852x393 scanning for text out of its box: clean.
- Verified: build, client syntax, typecheck, server tests (246 pass), UI smoke, full game, engine and targeting parity,
  zombie parity, text fit; MSG unit tests (46), smoke, offline, guided, layout, a11y, fullgame.

## 2026-12-17 12:17 UTC: Mud, Steel & Glory fixes only (Naval busy); guided tour survives a reload, "You starts" wording
- Run note: first run of the combined hourly task (Naval + MSG fixes). The two mains matched at 04010a5. Busy check:
  51cee91 (11:47, client/src, another session, no `Hourly-Plan: run` trailer) means someone else is on Naval, so no
  Naval work this run (no rules audit, no Naval layout pass). MSG had no outside commits in 90 minutes.
- MSG fixes (see "Fixes" in docs/mud-steel-glory-progress.md): the guided tour's step is saved per game and comes
  back after a reload; "You starts in" / "You's turn" / "You wins!" read as plain English in the guided game; the
  turn recap's "drove Alabama" now "drove to Alabama". Re-checked and closed: free obstacle try, finish sheet reopen,
  solo recap after a CPU failure (all fixed earlier), toasts over the dock (clear of it), "Trail #26" (real name).
  The guided "Gear cards" text is still wrong but waits for PR 30's branch, which edits the line next to it.
- Verified: MSG unit tests (42 pass), smoke, offline, guided (new reload and wording checks), layout, fullgame, a11y;
  a trial merge of the open MSG branches conflicts only on the generated sw.js and the manifest, as before.

## 2026-12-17 11:17 UTC: rules audit (who has won, client vs server); online team games and points races could never end
- Run note: hourly run, Naval Warfare only. The two mains matched at be49de1 (the 10:17 run); nothing new from ChatGPT.
- Rules audit, this run's area: the win conditions. New check `tests/e2e/winner-parity.mjs`: random boards with 2 to 4
  fleets, with and without teams, in every mode (carrier elimination, king of the hill, pirate killer, engineer flags,
  zombies, domination, gauntlet, harbor town, capture the flag), client `updateWinner` (offline) vs server
  `updateWinner` (online): 2,000 states, and 4,000 more with seed 7. Before the fix 160 of 2,000 disagreed.
- Rule fix (online only), team games: the server ended a carrier game only when a single fleet had a carrier left, so
  an online team game never ended while two allies both kept theirs. Now, as offline, the last team with a carrier
  wins.
- Rule fix (online only), points modes: when two fleets were over the target at once (king of the hill can score
  several fleets in a round), the server named no winner, and since points never fall, the game could never end. Now,
  as offline: the higher score wins; a tie at the top wins only for allies. Server tests
  `server/tests/team-and-points-winner.test.ts` (4; 3 fail before).
- Not covered: world map wins (both engines call the same `shared/world-map.js`), capture the flag (scored on the
  move, checked by post-move parity last run).
- Layout: `tests/e2e/text-fit.mjs` now also scans the phase banner's goal line, opened, in king of the hill, pirate
  killer and zombie games with long fleet names, and the end report of a team game, at 393x852, 393x660, 852x393 and
  1440x900. Clean.
- Verified: build, client syntax, typecheck, server tests (244 pass), UI smoke, full game, engine and post-move parity,
  winner parity, text fit.

## 2026-12-17 10:17 UTC: rules audit (what happens after a move, client vs server); team capture the flag online; flag on the unit card
- Run note: hourly run, Naval Warfare only. The two mains matched at ae5a61f (the 09:33 run); nothing new from ChatGPT.
- Rules audit, this run's area: everything that happens when a move ends (resources picked up and delivered, mines,
  SEAL / Marine / aircraft boarding, flags picked up, carried, returned and scored, move left for a second leg). New
  check `tests/e2e/postmove-parity.mjs`: random boards in carrier, capture-the-flag and engineer-flag games, 2 and 3
  fleets with and without teams, a random legal move for every player-1 unit and stack, client `resolveMoveOnState`
  (offline) vs server `applyMove` (online) compared unit by unit plus flags, islands, banks and winner: 3,447 moves on
  250 boards and 5,523 on 400 more (seed 7).
- Rule fix (online only), capture the flag with teams: the server let a ship lift a teammate's flag from its home
  square, then "won" by bringing it to its own shipyard, and only counted the ship's own shipyard as home. Now, as
  offline: a teammate's flag at home stays put, a carried teammate's flag goes back to base, and the enemy flag scores
  at any shipyard of your side (`resolveFlagInteractions`, `server/gameEngine.ts`).
- Rule fix (online only), split moves: the server charged the straight-line distance, so a helicopter, aircraft or
  SWCC that went round a blocking fleet kept move points it had spent for its second leg. It now pays the path's real
  cost (`getMoveDistance`, `shared/movement.js`), as offline. Server tests `server/tests/flag-teams-and-detours.test.ts`
  (4, all fail before).
- Layout: `tests/e2e/text-fit.mjs` now also scans the shipyard in the build phase, the match log, the rules sheet and a
  capture-the-flag team game with a flag carrier selected and long fleet names, at 393x852, 393x660, 852x393 and
  1440x900. Clean.
- Polish: a flag carrier's unit card said nothing about the flag (only a tiny "F" on the board). Its status line now
  leads with "Carrying Gray flag · to a friendly Yard" in amber ("take it home" for your own side's flag; enemies read
  "Has Black flag") (`getUnitSheetFlagNote`, `18a-unit-sheet.js`); text-fit checks it.
- Verified: build, client syntax, typecheck, server tests (240 pass), UI smoke, full game, engine, movement and
  post-move parity, text fit.

## 2026-12-17 09:17 UTC: rules audit (movement, client vs server); "More orders" cue; reusable text-fit scan
- Run note: hourly run, Naval Warfare only. The two mains matched at 2010ef1 (06:59, over 2 hours old); nothing new
  from ChatGPT on mj-games main.
- Rules audit, this run's area: where every unit type (and a stack moving together) may move. New check
  `tests/e2e/movement-parity.mjs` builds random 12x12 boards (islands, friendly and enemy stacks, carriers with parked
  aircraft, amphibious ships with marines aboard, SWCCs and subs carrying SEALs, submerged subs, flag carriers,
  aircraft with actions spent, 3-fleet team games) and compares the client's `findReachableTiles` (offline) with the
  server's `shared/movement.js` (online): 3,003 movers on 200 boards, and 6,120 on 400 more with another seed.
- Rule fix (offline only): a SEAL Team aboard a submerged submarine could swim off in a vs-computer or pass & play
  game; online the server keeps it aboard until the sub surfaces, and both engines already refuse its actions
  (`getSealActionUnit`). The client's pathfinding now stops it too (`16-pathfinding.js`).
- Layout: new `tests/e2e/text-fit.mjs` scans every visible box with text for clipped or off-screen text at 393x852,
  393x660 (isMobile), 852x393 and 1440x900: the turn view, each of 13 unit types selected, the attack card, the More
  keys and the end report. Clean. Seen in the shots: on a sideways phone (and at 393x660) the orders panel holds more
  than it shows (a battleship's runs ~65 px over), so its Weapons row sat under the keys with no sign it was there.
  It scrolls fine on touch (checked with a touch drag); now its foot fades and an amber "More orders" tag shows until
  it's scrolled to the end (`updateCommandConsoleScrollCue`, `18b-command-console.js`; `07b-command-console.css`).
  New UI smoke check at 852x393 and 393x660.
- Verified: build, client syntax, typecheck, server tests (236 pass), UI smoke, full game, engine, targeting and
  movement parity, text fit.

## 2026-12-17 06:17 UTC: rules audit (who may attack whom, client vs server); online team games' friendly fire
- Run note: hourly run, Naval Warfare only. The two mains had the same tree (0760409 / 86b4aa0, the 04:41 commits, no
  run trailer, 98 minutes old). Nothing new from ChatGPT on mj-games main.
- Rules audit, this run's area: target legality, range, dice, return fire, torpedo and Tomahawk targets for every pair
  of unit types at distances 1 to 6, with each modifier (submerged sub, spotting drone, frigate range aura, enemy
  cruiser radar, radar-silent attacker or target, veteran, allied target, target on an island). New check
  `tests/e2e/targeting-parity.mjs` compares the client engine (offline, vs computer) with the server (online):
  17,604 cases.
- Rule fix (online only): the server's `canTargetUnit` and its torpedo / Tomahawk target checks never asked whether
  the target was an ally (only "not your own"). In an online team game a battleship's line salvo (vertical or
  horizontal) or a B-2's spread hit a teammate's ships in the line that the same shot offline spares, and a request
  could torpedo or Tomahawk a teammate. Now `areOwnersAllied` is checked as in the client. Server test
  `server/tests/ally-missiles.test.ts` (fails before). Ram, boarding and special weapons already used the ally check.
- Save fix: a local game's save is queued for 2 seconds; leaving the game screen straight for the lobby let that save
  fire after the lobby's setup had replaced the game's settings, so a pass & play game could reopen with seat 2 run by
  the computer. `showScreen` now saves the game as it leaves the game screen. Found because UI smoke's "picking a
  battle up again" check failed on main at 0630ebd too (timing: it now lands inside the 2 seconds every time here).
- Layout: overflow scan of a 4-fleet team game at turn 5+ (the turn view, each of my unit types selected, the More
  keys, the end view) at 393x852, 393x660, 852x393 and 1440x900: nothing out of its box (only visually hidden text).
- Verified: build, client syntax, typecheck, server tests (236 pass), UI smoke, full game, engine parity, targeting parity.

## 2026-12-17 04:20 UTC: rules audit (pirates and the escort rule, client vs server parity); landscape toasts
- Run note: hourly run, Naval Warfare only. The two mains matched at 5750b71; the last commits (02:45, no run trailer)
  were just over 90 minutes old. The 03:17 run left no trace (likely stopped by the busy check).
- Rules audit, this run's area: every damage path outside normal attacks and specials (pirate raids, mines,
  battleship modes, counterattacks, towers), and client vs server agreement for every attack kind.
- Rule fix: pirate raids (`resolvePirateAttackDirectly`, `10-npc-factions.js` and `server/gameEngine.ts`) used an
  old escort rule: escorts took every hit, even past sinking, and the carrier was never touched. Now they use the
  shared `soakHitsWithEscorts` like every other attack: escorts soak one hit at a time while afloat; the rest goes on
  to the target. Server test `server/tests/pirate-escorts.test.ts` (fails before).
- New check `tests/e2e/engine-parity.mjs`: 13 attacks (destroyer, battleship, F-18, B-2, submarine guns; Harpoon,
  JASSM, SM-6; torpedo; Tomahawk; pirate raids) on an escorted carrier, each with all hits, mixed and all misses, run
  through the client engine in the browser and the server engine in node; every unit's hit points must match, and
  the carrier must take nothing while its escort is afloat. 39 of 39 agree.
- Checked and fine: mines pick a destroyer first in both engines; battleship single-die modes soak escorts.
  For the owner (backlog "Needs the owner's decision"): return fire on an escorted attacker skips the escort;
  island towers have attack stats but never fire (`processTowerAttacks` is unused).
- Layout: overflow scan of the opening board, a selected ship, the More keys, the rules sheet and the end report at
  393x852, 393x660, 852x393 and desktop: no text out of its box. Found: on a landscape phone, once the battle ended
  (phase banner gone) a toast fell back to the top centre over the board's top rows and the first player card. It
  now sits on the unit guide strip in the side rail when the board reaches the top of the screen
  (`placeLiveStatusStack`, `06b-connection-status.js`); portrait and desktop unchanged. New UI smoke check.
- Verified: build, client syntax, typecheck, server tests, UI smoke, full game, engine parity.
- Offline copy updated at 04:30 (2 files) on the owner's standing rule that anything live is in the copy at once,
  ahead of the 2-hour spacing.

## 2026-12-17 02:50 UTC: rules audit (escorts vs special weapons) and the squeezed bottom keys
- Asked by Matt (not an hourly run): his carrier took Harpoon and JASSM hits while a destroyer on its tile was untouched.
- Rule fix: `fireSpecial` (`shared/naval-extras.js`, used by both the client engine and the server) put SM-6, Harpoon
  and JASSM damage straight on the target. Now the escort rule applies as for torpedoes and Tomahawks: destroyers on a
  non-destroyer target's tile soak the hits one at a time while afloat; the rest reaches the target. The attack card's
  odds (`bypassEscorts`, `12a-combat-preview.js`), the computer's special-weapon scoring (`15-cpu-ai.js`) and level 4-5
  look-ahead (`15e-cpu-elite.js`) count the escorts too. Tests in `server/tests/special-weapons.test.ts` (fail before).
- Audit: the CIC visual series (01-09) changed no rule code (shared/, server/, engine and rules files unchanged since
  ef95486); its 99-*.js files only wrap render functions. 231 server rule tests pass.
- Layout fix: 99-cic.css gave the phone keys flex-basis 0, overriding the dock's two-row layout, so with five keys
  (Deselect, Attack, End phase, More, Next) all squeezed into one row and "More" / "Next" ran off their keys. The CIC
  flex rules now skip `.dock-two-rows`. With the taller second row, the board fit and the orders panel chased each
  other for a few frames after a tap; the fit now keeps 12 px slack for the panel (`BATTLE_CONSOLE_SLACK`, 22h).
- Verified: an overflow scan of every text box with each unit type selected and the attack card open at 393x852,
  393x660, 375x667 and 852x393, plus the build panel (clean apart from intended ellipses and badges); all verify steps
  pass (the fog log check failed once under load, passed twice alone).

## 2026-12-16 04:20 UTC: in fog the computer remembers where it last saw a carrier
- Run note: hour 04 (Naval Warfare only); no Naval commits in the last 90 minutes without the run trailer; the two
  mains matched at 5098309. Took the open fog follow-up (the computer forgot a ship the moment it slipped into fog);
  a phone screenshot pass (full-game shots at 393x852 and 393x660) found nothing new to fix (the build-phase tip over
  the board's top rows on short phones is the existing compact-tip fallback, `placeTipBubble`).
- Built (no rule changes; nothing the computer couldn't see): each computer side keeps the square and turn where it
  last saw each enemy carrier (`updateCpuFogSightings`, `15f-cpu-fog.js`). With no enemy carrier in sight, the
  carrier pull now heads for the freshest sighting (nearest home among equals) before falling back to the enemy
  shipyard (`getCpuBestCarrierTarget`). A sighting is dropped once that side can see the square again and the carrier
  isn't there, after 4 rounds, or in a new game (`resetGameSessionState`); a carrier sunk out of sight stays
  remembered until then, since nobody on that side saw it go. People already had the same thing on the board
  (`applyFogGhosts`, faded "last seen" marks), so the backlog note's "a person would remember" was only missing for
  the computer.
- Measured (`level-bench.mjs`, `WEATHER=foggy`, Hard v Hard, random + open ocean, `INIT` switching the memory off for
  one seat): with both remembering, seat 1 was ahead in 65 of 120 (its usual edge); with only one side remembering,
  that side was ahead in 67 of 120 vs 52 (wins 53 vs 41), a small gain about the size of the noise, and no harm.
- New UI smoke check: the heading is the last-seen square, then the shipyard once the sighting is 4 rounds old or the
  square is back in sight and empty.
- Verified: build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Board untouched (no board-patch).
- Offline copy republished (last was 01:41): this run's and the 02:20 and 03:17 runs' changes (4 files).

## 2026-12-16 03:17 UTC: the computer plays fair in fog; free-for-all fleets out of reach head for the middle
- Run note: hour 03 (Naval Warfare only); no Naval commits in the last 90 minutes without the run trailer; the two
  mains matched at b7c8e59. Took the open priority-2 stand-off item, and found a fairness bug in the computer players.
- Built (no rule changes): (1) in fog or storms the computers used to plan with every unit on the board: the carrier
  pull (`getCpuBestCarrierTarget`), threat counts and the level 4-5 look-ahead all saw hidden ships, so a computer
  could steer straight at a carrier no person could see. Now every level decides from its own team's view
  (`15f-cpu-fog.js`: `chooseCpuAction` gets a copy of the state without the enemy units hidden from it, or riding on
  them; the action is played on the real board). A look-ahead copy never calls a winner (a view with the enemy's
  carriers out of sight would look like a won game). With no enemy carrier in sight, the carrier pull heads for the
  nearest enemy shipyard, which is on the map for everyone (without that, open-ocean fog games sat still for 16 turns).
  Clear weather is unchanged. (2) In a carrier or domination free-for-all (3+ fleets, no allies), a Hard ship (levels
  3-5) out of every enemy's reach drifts toward the middle of the board, 8 a square, while it stays out of reach
  (`CPU_FFA_DRIFT`, `isCpuFreeForAllBattle`, `15-cpu-ai.js`). One-on-one and team games are untouched.
- Measured: fog, level 5 vs Hard (`level-bench.mjs`, new `WEATHER=foggy`, random + open ocean, 40 games each):
  seeing everything, 5 was ahead in 19 of 40 (wins 4, losses 5); fair, 25 of 40 (wins 20, losses 12): games now reach
  a result instead of drifting. Three Hard fleets, 60 turns (`ffa-bench.mjs`): a winner in 19 of 32 games with the
  drift vs 7 of 20 without it in the same build (18 of 36 last run). Units still mostly idle by turn 60 (72% vs 74%),
  so the stand-off item stays open.
- New UI smoke check: in fog the computer's view leaves out a hidden carrier, never calls a winner, and heads for the
  enemy shipyard; clear weather keeps every unit.
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Board untouched (no board-patch).
- Offline copy not republished: the last publish was 01:41 (under 2 hours at push time); the next run picks up this
  run's and the 02:20 run's changes.

## 2026-12-16 02:20 UTC: Hard fleets far ahead in a free-for-all go for the kill
- Run note: hour 02 (Naval Warfare only); no Naval commits in the last 90 minutes without the run trailer; the two
  mains matched at 6883464. Took the open priority-2 item (leaders that never finish a beaten enemy).
- Built (no rule changes; the computer sees only what fog shows it): `getCpuPressTarget` (`15-cpu-ai.js`). In carrier
  and domination games with three or more fleets and no allies, a Hard fleet (levels 3-5) worth at least twice the
  strongest enemy fleet it can see picks a kill target: the weakest fleet's nearest visible carrier, or that fleet's
  shipyard when fog hides every carrier. Then its spare escorts may leave a carrier (each carrier keeps one destroyer;
  the -320 / -160 pull back stays for the last one), every other ship except carriers and landing craft gets 14 a
  square for closing in, and aircraft with nothing to strike stage forward onto squares where they can land or be
  carried. One-on-one and team games are untouched.
- Measured with the new `tests/e2e/ffa-bench.mjs` (three Hard fleets, 60 turns, random + open ocean): winners in 18 of
  36 games after vs 14 of 36 before; games where a fleet held a 4x+ lead and still didn't win by turn 60: 1 after
  (it had pushed its idle count down to 3 of 24) vs 2 before (8x leads, 43 of 51 units idle). The games still without
  a winner are mostly even three-way stand-offs on open ocean (no fleet twice another), now the backlog item.
- Tried and dropped: (1) pressing in one-on-one games too: Hard vs Medium (`level-bench.mjs`, 100 games) 64 of 100
  vs 73 of 100 on the old build, the same loss "press when ahead" showed on 2026-12-10; so it's free-for-alls only.
  (2) a stronger pull (24 a square) and half the threat penalty at a 3x lead: 9 of 24 free-for-alls won.
- New UI smoke check: the press target is the weakest fleet's carrier, a carrier's spare destroyer is free to leave
  while its last one stays, and a one-on-one game doesn't press.
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Board untouched (no board-patch).
- Offline copy not republished: the last publish was 01:41 (under 2 hours); the next run picks this up.

## 2026-12-16 01:20 UTC: the unit card's status line fits a 375 px phone; Hard stops piling up aircraft with nothing to do
- Run note: hour 01 (Naval Warfare only); no Naval commits in the last 90 minutes without the run trailer; the two mains
  matched. Took the three findings from the last run's iPhone SE audit.
- Built (no rule changes): (1) the selected ship's status line ("Ready · radar silent · torpedo loaded · 12 dmg dealt")
  ended in "…" at 375 px. It now wraps to a second line beside the radar scope (clamped at two), and the radar words
  are left to the scope, which already reads "EMCON" or its reach; they stay for screen readers and show where the
  narrow sideways rail hides the scope (`18a-unit-sheet.js`, `07c-cic.css`, `08-landscape.css`). The card grows 2 px
  in the worst case. (2) The "×140" stack: a scratch script logged three-fleet Hard free-for-alls every 10 turns. Hard
  kept buying aircraft that had no enemy in reach, so they never moved: 14 helicopters and 4 planes on one shipyard,
  31 helicopters on a destroyer group. Hard (and levels 4-5) now stops buying aircraft while three already wait with
  no enemy it can see within one move and a shot (`getCpuIdleAircraftCount`, `evaluateBuildOption`, `15-cpu-ai.js`).
  After: biggest air pile 4 in four 60-turn free-for-alls.
- Measured: Hard vs Medium (`level-bench.mjs`, random + open ocean, 100 games, 30 turns): 70 of 100 after, 72 and 67
  of 100 before (a first version counting only the shipyard square read 62; noise band about 6).
- Still open (backlog, priority 2): leading Hard fleets still don't go for the kill in free-for-alls (carriers parked
  with escorts, frigate trios, idle aircraft that stay put); notes on where in the code.
- New UI smoke checks: the 375x667 status line wraps (fails on the previous build), and Hard's idle-aircraft build rule.
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Board untouched (no board-patch).
- Offline copy republished (version 1797385307-94d9): the 6 changed Naval files (this run's and the 23:17 run's).

## 2026-12-15 23:17 UTC: the lobby says where skill 4 and 5 play as Hard; computer think time measured on a phone
- Run note: hour 23 (Naval Warfare); no Naval commits in the last 90 minutes without the run trailer (only ChatGPT's MSG
  commits and the offline copy record); the two mains matched. The open items are device checks and owner questions, so
  this run audited an iPhone SE size screen (375x667: lobby, a turn, a selected ship, the shipyard) and the computer
  opponents (think time on a slowed phone, long all-computer games), and added the next batch of ideas to the backlog.
- Built (no rule changes): (1) on the world map, and for the zombie fleet, levels 4 and 5 play as Hard (their look-ahead
  doesn't plan army battles or infection), but the lobby promised "plays out every shot and missile...". The skill line
  now adds "On the world map it plays as Hard." / "As the zombie fleet it plays as Hard." (`getCpuLevelPlaysAsHardNote`,
  `04-modes-and-storage.js`). (2) `tests/e2e/cpu-phone-think.mjs`: times every computer choice on a 393x852 phone screen
  with the CPU slowed 4x. Level 5, turns 6-12, 281 choices: median 46 ms, 90th percentile 91 ms, worst 142 ms.
- Profiled a level 5 turn at 4x: the redraws after each action (layout in `syncBoardFit` and the move animations) cost
  more than the thinking, but each is the page's one layout per redraw; no cheap win there.
- New backlog items (from the audit): a "×140" stack count seen once on a shipyard late in an all-computer game (not
  reproduced), Hard fleets that can't finish a beaten enemy in free-for-alls (turn 70, 26 units vs a lone carrier), the
  unit card's status line cut at 375 px.
- UI smoke check extended: "computer skill: ..." now checks the world map note comes and goes.
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Board untouched (no board-patch).
- Offline copy not republished: the last publish was 23:11 (under 2 hours); the next run picks this up.

## 2026-12-15 22:17 UTC: wave modes' enemy card counts the enemies left; the Gauntlet's goal line fits a phone
- Run note: hour 22 (Naval Warfare); no Naval commits in the last 90 minutes; the two mains matched. The open items are
  device checks and owner questions, so this run audited every objective mode at 393x852 and 393x660 (turn 1, a few turns
  in, and the finished board in all-computer games), plus the world map and zombie modes.
- Found: (1) in The Gauntlet and Harbor Town the enemy waves never build (`chooseCpuAction` ends their build phase at
  once), but their player card showed a growing bank ("Gray (CPU Hard) · 93 materials" by Harbor Town's turn 7) and a
  Build light. (2) The Gauntlet's goal line was cut off on a 393 px phone: "THE GAUNTLET · ROUND 1 OF 10 · 2 ENEMIES ...".
  (3) A bank of one read "1 materials".
- Built (no rule changes): (1) `getWaveEnemyCardCount` (`20-log-and-reference.js`): a wave enemy's card reads "6 units
  left" (the units it still has, as the goal line counts them) and hides its Build light (`21-render-game-and-boot.js`).
  (2) `getObjectiveGoal` (`22b-premium-turn.js`) splits a wave mode's count off as a badge kept whole beside the round
  ("The Gauntlet · Round 1 of 10" + "2 left"), as the carrier count does; the title text says "· 2 left". (3) "1 material".
- New UI smoke check: "wave modes: the enemy waves' card counts their units ..." (Gauntlet and Harbor Town).
- Checked by eye: an all-computer Gauntlet through round 6 at 393x852 (card and goal line each round). Other modes'
  screens looked right; the shipyard menu covering the board's lower half at 393x660 is the existing design (stops below
  the shipyard).
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke, full-game test. Board
  untouched (no board-patch).
- Offline copy republished (version 1797374126-ea17): the 3 changed Naval scripts plus MSG's 21:36 computer changes (ai.js, ui.js).

## 2026-12-15 20:17 UTC: a reopened fogged pass & play game is covered; a game's toasts leave with it; online battles name their map
- Run note: hour 20 (Naval Warfare); no Naval commits in the last 90 minutes without the run trailer; the two mains matched.
  The open items are device checks and owner questions, so this run audited leaving and picking up a battle (Main menu,
  login card, local lobby's Your games, Resume) in a fogged pass & play game at 393x852, plus the settings and More sheets.
- Found: (1) Resume on a saved pass & play game in fog showed the active fleet's sight at once, with no cover (whoever
  opened the app saw Gray's view). (2) Main menu soon after a game started left "New battle: Seal Team Six." over the login
  card; resuming then showed it as the earlier line under "Back to the battle: Seal Team Six.". (3) Online battles in the
  profile's history had no map, though the room state already carries `setupSettings`.
- Built (no rule changes): (1) `coverResumedPassAndPlay` (`22r-pass-and-play.js`) wraps `restoreLocalGame`: fog or storm,
  a human's turn, pass & play: the cover comes up reading "Back to the battle · Turn N / Gray's turn / Start Gray's turn"
  (clear weather opens straight in, as before). (2) `showToast` notes the screen and time it was raised; leaving the game
  screen hides a game toast older than 600 ms (one raised on the way out stays) and drops the earlier line
  (`06b-connection-status.js`). (3) `describeReportMap` reads `state.setupSettings.boardLayoutMode` for online rooms.
- New UI smoke check: "picking a battle up again: ..." (fails on the previous build: the game toast stayed over the lobby).
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (229 pass), UI smoke ("All UI checks passed."),
  full-game test. Screenshots of the lobby after leaving and the resume cover at 393x852. Board untouched (no board-patch).
- Offline copy republished (version 1797366608-65f0): the 4 changed Naval scripts.

## 2026-12-15 18:17 UTC: fog keeps its secrets in the log, the camera and the dice; pass & play keeps the right view in a computer's turn
- Run note: hour 18 (Naval Warfare); no Naval commits in the last 90 minutes; the two mains matched. The open items are
  device checks and owner questions, so this run took the pass & play cover's open follow-up (the view during a computer's
  turn) and audited what else gives fog away, playing fogged games vs Hard (2 and 3 fleets) at 393x852.
- Found: (1) the game log listed every enemy move and build with squares and a View key, so in fog anyone could open the
  log and read where each hidden ship went (vs computer, pass & play and online). (2) "Follow the action" panned the board
  to any enemy ship that moved, seen or not. (3) Attack arrows and the dice tray showed battles between two other fleets
  you can't see (3-4 fleet games), arrows starting at the hidden shooter. (4) Pass & play Black, Gray, computer: while the
  computer played, the board showed Black's fog view to Gray (`getVisibilityPerspectiveAnchor` fell back to the first seat).
- Built (no rule changes): (1) `veilLogGroupsInFog` (`22c-premium-info.js`): in fog or a storm, until the battle ends, a
  log card stays when your side (you or an ally) is in it, by seat or by unit, and captures stay (island colours show on
  the board anyway); the rest of each turn folds into one "≈ Hidden by the fog: Gray took 11 actions out of sight." line
  with no View key. (2) the camera only follows a mover you can see (`22a-premium-map.js`). (3) attack arrows are drawn when
  your side fired or was fired on, or the shooter is in sight, the same rule as the shot animations; the dice tray skips
  battles your side isn't in (`12d-engagement.js`). (4) the board keeps the view of whoever last played on the device
  (`lastLocalSightSeat`, `02-game-settings.js`, cleared for each new game).
- New UI smoke check: "fog: the log hides other fleets' moves; pass & play keeps the last player's view during a computer
  turn" (fails on the previous build: the log had Gray's moves, and the computer's turn showed seat 1's view).
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke ("All UI checks passed."),
  full-game test, board-patch check. Screenshot of the fogged log at 393x852 (3 fleets).
- Not done: online, the server still sends every unit and the whole log, so fog is only kept by the client (backlog).
- Offline copy republished (version 1797359435-fcbd): this run's changes plus the 16:17 run's pass & play cover and MSG's 17:17 computer changes.

## 2026-12-15 16:17 UTC: pass & play hands the device over behind a cover; tidier seat rows; zoom keys stay on screen
- Run note: hour 16 (Naval Warfare); no Naval commits in the last 90 minutes; the two mains matched. The open items are
  mostly device checks and owner questions, so this run audited screens recent runs hadn't: the lobby's Seats card,
  Training, How to play, and a whole pass & play game at 393x852, 393x660 and sideways (667x375, 568x320).
- Found: (1) pass & play had no hand-over at all: End Turn flipped the board to the next fleet at once, so the player who
  had just moved saw the next fleet's yard, bank and, in fog or a storm, everything its ships can see (the fog was no
  secret between the two players); turn 1 said nothing about passing the phone and later turns only had "Pass to Gray"
  on the briefing card, over a board that was already showing. (2) Seats & starting materials: Black's row had a chip
  and the materials box beside it, the other rows a full-width picker with Materials wrapped under it; the picker said
  "CPU" and "Remote Player" where the rest of the lobby says Computer and Online. (3) On a 393x852 phone the zoom keys
  above the board ended up off the screen's right edge after a redraw happened while any sheet was open (they measure
  0 wide under a sheet and were placed by their left edge).
- Built (no rule changes): (1) `22r-pass-and-play.js` + `13g-handoff.css`: in a local game with more than one person on
  the device, an opaque cover comes up the moment another person's turn starts: "Pass & play · Turn 2", the fleet's
  colour, "Pass to Gray", a line on why (fog: nobody sees another fleet's view), chips for the bank, units in play and the
  weather, and an amber "Start Gray's turn" key (48 px). A tap beside the card or Escape leaves it up; the board behind is
  inert (modal focus), auto-advance (`getAutoAdvanceReason`) and the turn briefing (`deferUntilHandoffEnds`) wait for
  it. Not for the first player of a new or reopened game, computer seats, the guided game or online games. Always on in
  fog and storms; Settings > Play > "Pass & play cover" turns it off in clear weather (pref `handoff`). The briefing's
  kicker now reads "Gray's turn" instead of repeating "Pass to Gray". Reduced motion: no slide-in. Sideways phones get a
  wider, shorter card (fits 568x320). (2) Seat rows as a two-column grid (`10-lobby.css`), option labels "Online player",
  "This device", "Computer". (3) The keys above the board are anchored by their right edge (`syncZoomControls`).
- New UI smoke checks: "pass & play: a cover hides the board until the next player starts their turn; zoom keys stay on
  screen" and "lobby seats: every seat reads its player beside its starting materials on a phone".
- Verified (`npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke ("All UI checks passed."),
  full-game test, board-patch check. Screenshots of the cover at 393x852, 393x660 (fog), 667x375 and 568x320, and of the
  seat rows in pass & play and vs computer.
- Not done: checking the cover on a real iPhone (VoiceOver focus, reach of the Start key).
- Offline copy not republished: the last version went out at 15:49, under 2 hours ago; the next run picks these up.

## 2026-12-15 14:17 UTC: hold a red number to see who could hit you there; Arctic frozen fields join into one ice sheet
- Run note: hour 14 (Naval Warfare); no Naval commits in the last 90 minutes; the two mains matched. The open items are
  mostly device checks and owner questions, so this run took the last two runs' board follow-ups (danger counts,
  Arctic ice) and played the full-game flow at 393x852 and 393x660 with screenshots (nothing new found there).
- Built (no rule changes): (1) on a phone a tap on a move square moves the ship, so the enemies behind a red count
  could only be seen with a mouse. Press and hold a red number (380 ms) and those enemies glow for ~2 s, a toast names
  them ("2 enemies could hit you at B2 next turn: Destroyer, MH-60R Seahawk."), there's a light buzz, and letting go
  doesn't move (`12d-engagement.js`, using the board's click guard from `12b-battle-feel.js`; a finger that slides
  cancels it). The "Red numbers" tip now ends "Press and hold a number to see which enemies." (2) Short phones (21 px
  squares): a count on a yard square that also holds a unit sits halfway down the right edge, clear of "Yard"
  (`danger-badge-mid`, `07-tactical.css`). (3) Arctic Pass: neighbouring frozen fields get `ice-join-n/s/e/w`
  (`19-board-render.js`), drawn as a strip of the same ice under each slab's edge, and a shadow fills the board's 1 px
  hairline between them (`04-board-motion.css`), so two fields read as one sheet with a pressure ridge.
- New UI smoke checks: "move squares: holding a red number lights the enemies behind it and names them, without moving
  the ship" (393x660, touch) and "Arctic Pass: frozen fields side by side join into one sheet of ice".
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke
  ("All UI checks passed."), full-game test, board-patch check. Screenshots of Arctic boards at 393x852 and 393x660
  (2x) before and after, and of a held red number at both sizes.
- Not done: checking the hold on a real iPhone (Safari's magnifier is off on the board via `user-select: none`).
- Offline copy not republished: the last version went out at 13:49, under 2 hours ago; the next run picks these up.

## 2026-12-14 12:04 UTC: the red numbers on move squares are explained and stay off unit tags; the unit card leads with its status
- Run note: hour 12 (Naval Warfare); no Naval commits in the last 90 minutes. The backlog's open items are device checks,
  owner questions and priority-3 follow-ups, so this run played a vs-computer game to turn 3 (Medium) at 393x852 and
  393x660 and audited picking a ship: a carrier, a helicopter, a drone, a plane from a carrier, the build phase, the log.
- Found: (1) selecting any ship marks its move squares with red numbers (`applyDangerPreview`, `12d-engagement.js`):
  the number of enemy units that could hit it there next turn. The only explanation was a hover title, so on a phone
  nothing says what "8" means. (2) Those numbers sat in each square's bottom right corner, over the type and health
  tag of a ship on that square ("C 5/5" read "C 5/" with a red 2 on it) and over an island tower's health. On short
  phones (21 px squares) the 14 px badge filled most of the square. (3) The unit card's one-line status put the
  record first, so a ship that had scored read "★ 1 dmg dealt Ready · rad…": the status was what got cut, and the two
  ran together without a separator. The star repeated the kill marks shown on the row below.
- Fixed (no rule changes): (1) a one-time tip "Red numbers: A red number on a square counts the enemy units that could
  hit you there next turn. Fewer is safer; no number means none can reach you." the first time a selection shows them
  (`FIRST_TIPS.danger`, `22b-premium-turn.js`; it steps aside if the ship is deselected). (2) The numbers sit in the top
  right corner; a square with a marker across its top ("Yard") and no units keeps the bottom corner; under 26 px
  squares (`board-micro`) the badge is 11 px (`07-tactical.css`). (3) The card's line reads "Ready · radar on · 3 dmg
  dealt": status first, damage last (`renderServiceRecordTail`, `12b-battle-feel.js`, replacing `renderServiceStars`).
- New UI smoke check: "move squares: red danger counts sit clear of unit and marker tags, a tip explains them; the unit
  card leads with its status" (fails on the previous build: "danger counts cover tags: C 5/5").
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke
  ("All UI checks passed."), full-game test, board-patch check. Screenshots at 393x852 and 393x660 (drone, plane and
  carrier selected, the tip) before and after.
- Not done: on 21 px squares a Yard square that also holds a unit still has the count over the end of "Yard".
- Offline copy not republished: the last version went out at 10:23, under 2 hours before this run shipped (12:20);
  the next run picks these files up.

## 2026-12-14 10:04 UTC: the opening fleet stack says "start here"; the lobby's Arctic ice matches the board
- Run note: hour 10 (Naval Warfare); no Naval commits in the last 90 minutes. Open items are mostly device checks and
  owner questions, so this run took the Arctic Pass follow-ups (backlog) and audited the start of a battle in every
  objective mode (capture the flag, domination with fog, gauntlet, king of the hill, pirate killer, smear the engineer,
  strait in a storm) at 393x852 and 393x660, plus a first turn (tap the stack, launch all aircraft, pick a ship).
- Found: on every map the whole fleet starts as one "Yard ×3" square with the ships drawn dark under the Yard tag; a
  first-time player sees a shipyard, not their fleet (the backlog's open Arctic note). The lobby's Arctic Pass card drew
  frozen fields as near-white rounded shapes, like the icebergs beside them, after the board switched to pack ice.
  Checked and fine: every mode's goal line sits in the phase banner once the "New battle" toast goes; launching all
  aircraft from the stack shows their reach (an early screenshot caught it mid-redraw).
- Fixed (no rule changes): (1) on turn 1, until a unit is picked or any unit has moved, squares holding two or more of
  your units still waiting for orders get a slow amber ring (`getFleetStartTileKeys`, `19-board-render.js`; the same
  compositor-only `.tile-pulse` as the move squares, `.fleet-start` in `03-theme.css`; reduced motion keeps only the
  still ring). (2) A one-time tip "Your fleet: Your whole fleet starts stacked on one square: the one glowing amber. Tap
  it to pick a ship, or move them all together." (`FIRST_TIPS.fleet`, `22b-premium-turn.js`; leaves once a unit is
  picked). (3) Lobby Arctic card (`renderFlatBoard`, `22e-lobby-art.js`): frozen fields are grey-blue slabs with a
  shadow on the water, a thickness edge, a snow drift and a crack, like the board's pack ice.
- New UI smoke check: "turn 1: the opening stack glows until a unit is picked; the lobby draws Arctic ice as slabs".
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke
  ("All UI checks passed."), full-game test, board-patch check. Screenshots at 393x852 and 393x660 (start with the tip,
  a picked ship) and the lobby Arctic art before and after.
- Not done: joining neighbouring frozen fields into one sheet (still in the backlog).
- Offline copy republished (this run's four Naval Warfare files; the Mud, Steel, and Glory files the build still listed
  went out at 07:15 with the atlas map, so the manifest is recorded with them as published).

## 2026-12-14 06:04 UTC: Arctic's frozen fields look like pack ice and say what they are; player cards name their materials
- Run note: hour 06 (Naval Warfare); no Naval commits in the last 90 minutes without the run trailer. The backlog's
  open items are device checks, owner questions and priority-3 follow-ups, so this run audited screens a player meets
  every game at 393x852 and 393x660 (start of a battle vs the computer, pass & play with 2 and 4 fleets, Arctic Pass,
  a mid-game turn 3 against Hard, the lobby and Training sheet).
- Found and fixed (no rule changes): (1) Arctic Pass's frozen fields (frozen islands) were flat near-white squares
  with a 2 px frame, the brightest thing on the board, reading as blank or missing tiles. They are now a broad slab
  of pack ice over the land (four shapes, picked per square like the islands' layouts): a thickness edge, a shadow on
  the water, snow drifts and cracks, grey-blue so they don't pass for the drifting icebergs (small, bright, faceted).
  The water's hairlines show round the edge (`.frozen-island`, `04-board-motion.css`; inline SVG, no new files).
  (2) Tapping one with nothing selected did nothing; it now says "Frozen field: ice-bound land. It can't be captured,
  and docks and towers can't be built on it." (the engine's own refusals; `explainTerrainTap`,
  `17-selection-and-input.js`, called from the tile's tap in `19-board-render.js` only when the square has no unit).
  (3) The player cards showed a bare number ("BLACK 2"): it is the fleet's materials, now said in small plain caps
  after the amber number ("2 MATERIALS"); with four fleets in a row on phones under 380 px, or a 3-digit bank, the
  short form "MAT" (the full word stays for VoiceOver). The label is only rewritten when the bank changes.
- New UI smoke checks: "player cards say their number is materials; four fleets on a 320 px phone use the short form"
  (393 px with 2 and 4 fleets, 320 px with 4) and "arctic: frozen islands are drawn as ice floes in the water, not flat
  white squares" (also taps one and reads the toast). Both fail on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests (221 pass), UI smoke
  ("All UI checks passed."), full-game test, board-patch check. Screenshots before and after at 393x852 (Arctic board,
  the cards with 2 and 4 fleets at 393, 320, 740x360 and 1440 wide, banks of 30 and 125).
- Offline copy republished (seven Naval Warfare files: this run's and the 04:04 run's tap speed-up).

## 2026-12-14 04:04 UTC: tapping a ship costs half the work; the unit card no longer slides
- Run note: hour 04 (Naval Warfare); no Naval commits in the last 90 minutes. First republished the offline
  copy with Mud, Steel, and Glory's pending files (Batches 46-49: app.css, advisor.js, badges.js,
  dashboard.js, ui.js), read at the start of the run while there was room. Then played a turn against
  the computer at 393x852 and 393x660 and measured taps with `tests/e2e/select-perf.mjs` (the
  backlog's priority-2 performance item: "#unit-sheet's 260 ms max-height transition").
- Found: a tap on a ship (and letting it go) cost ~550 ms of main thread at 4x slowdown, 310 ms of it
  restyling. A trace showed ~30 frame restyles of the whole page (~1600 elements) per tap: the unit card
  eased its height 68 -> 102 px, a ResizeObserver followed it and rewrote `--dock-clearance` on `<body>`
  every frame (a custom property there restyles everything), then `--action-bar-height` was written in a
  second pass and the clearance again, plus a 1 px correction.
- Fixed (no rule or layout changes; same screens before and after): (1) the scroll room under the board
  budgets the unit card at its tapped height (as the board's fit already did), so tapping a unit or opening
  the guide no longer changes it; (2) it is measured before either property is written, and both are
  written together, once (`syncBoardDockClearance`, `18a-unit-sheet.js`); a 1-2 px change is skipped;
  (3) while the guide slides open or shut the clearance waits for the slide to end; (4) the card now takes
  its new height at once when a unit is tapped or let go and its contents fade in (opacity only;
  `noteUnitSheetSubject`, `sheet-subject-swap` in `06-phone.css`); swiping the guide open still slides.
- Result at 4x slowdown, 40 units: per tap restyle 310 -> ~96 ms (852) and 320 -> ~108 ms (660), layouts
  20 -> 7, main thread 557 -> ~260 ms (852) and 574 -> ~300 ms (660).
- New UI smoke check: "tapping a ship and letting it go restyle the page once each, with no unit card
  slide" (393x852). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before and
  after at 393x852 and 393x660 (a ship selected, moved, the build phase, the guide opened).
- Offline copy: Mud, Steel, and Glory's files republished first (above); this run's Naval Warfare change
  waits for the next run (the copy was just republished, and each version reloads the page).

## 2026-12-14 00:04 UTC: a lost battle isn't cheered; a win's fireworks stop and stay on the board; the winner is marked
- Run note: hour 00 (Naval Warfare); no Naval commits in the last 90 minutes. The backlog's open items
  are device checks and owner questions (the battle camera clip waits in PR 21), so this run audited
  the start and end of a battle on phones: the full-game test's screenshots (a loss to a level 1
  computer), all-computer games, rules / settings / More, at 393x852 and 393x660.
- Found and fixed (no rule changes): (1) losing to the computer started the victory show anyway:
  "HOOYAH!" over every computer ship and fireworks, and the bursts never stopped while the finished
  board was open (one every 0.7 s, over the units the player taps to look over), some placed over the
  player cards above the board. Now `shouldCelebrateVictory` (`11-board-effects.js`) cheers only a win
  by this device's fleets or their allies (or an all-computer game being watched); a win gets 9 bursts
  (~5 s), placed inside the board's frame; none when motion is reduced (the HOOYAHs stay). (2) The
  finished board's player cards kept their dark Action / Build lights, reading as a paused game: the
  winning fleet (and allies) now shows an amber "Winner" chip and plate edge (`syncFleetResultChip`,
  `17-selection-and-input.js`; `13e-game-over.css`). (3) At the first turn the "Now acting" callout
  faded in over the phase banner and the "New battle" toast, so for ~150 ms three lines of text read
  through each other ("BLACK · TURN 1" / "New battle: Seal Team Six." / "Black fleet"); while the
  callout stands over the banner, the banner and the toast step back (`turn-callout-over-banner`,
  `22j-turn-callout.js`, `06-phone.css`) and return as it goes.
- New UI smoke checks: "the first turn callout stands alone over the phase banner" (393x852) and
  "finished board: a win gets a short show on the board and a Winner chip; a loss is not cheered"
  (393x660). Both fail on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before
  and after at 393x852 and 393x660 (first-turn frames at 0-2000 ms, finished boards after a win and a loss).
- Offline copy republished with this run's five Naval Warfare files. Mud, Steel, and Glory's four changed
  files (app.css, badges.js, dashboard.js, ui.js, ~290 KB) were left out again: too large to read in full
  this run. The manifest keeps their old hashes, so the next run that publishes sends them.

## 2026-12-13 20:04 UTC: a selected ship no longer keeps the phone busy; islands to claim are marked
- Run note: hour 20 (Naval Warfare); no Naval commits in the last 90 minutes. Took the backlog's
  priority-2 performance item (the 16:04 note on tapping ships), measured with a new script,
  `tests/e2e/select-perf.mjs` (4 fleets, 40 units, 393x852, 4x CPU slowdown).
- Found: with a ship selected and nothing happening, the page restyled and laid out 60 times a second,
  ~780 ms of main thread a second (style ~330, layout ~44): the lit squares pulsed by animating their
  `box-shadow`, and the radar scope on the unit card turned a group inside its SVG (and grew its blips'
  `r`). The world map did the same (~700 ms a second) though its land squares draw no glow.
- Fixed (no rule changes): (1) lit squares get a `.tile-pulse` element (`19-board-render.js`); a dim
  ring stays on its `::before` and the bright ring fades in and out on its `::after` (opacity only,
  `03-theme.css`; hidden on world map land; still for reduced motion); (2) the scope is layers
  (`18c-cic.js`, `07c-cic.css`): face, a sweep SVG that rotates as a whole, strobes that fade as one,
  and the blips and own-ship dot as small HTML dots that fade and scale. Same picture (before/after
  crops of the squares at the pulse's peak and the scope match). Now ~2 ms a second.
- Also fixed: an island the selected amphibious ship can build a harbor on was clickable but unmarked
  (the old `capturable-team-*` styles never matched the `capturable-player-N` class the board sets);
  it now gets an amber ring with the same pulse.
- Tried and dropped: a board-size memo per page state (docked / undocked). It skipped the measure before
  patching on 19 of 24 taps but the layout just moved to `syncBoardFit`; no measurable gain, so reverted.
- New UI smoke checks: "with a ship selected the glowing squares and radar scope don't restyle the page
  every frame" (393x852) and "an island the amphibious ship can build a harbor on is marked" (393x660;
  fails on the previous build).
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before and
  after at 393x852 and 393x660.
- Offline copy republished with this run's five Naval Warfare files. Mud, Steel, and Glory's four changed
  files (app.css, badges.js, dashboard.js, ui.js, ~290 KB) were left out again: too large to read in full
  this run. The manifest keeps their old hashes, so the next run that publishes sends them.

## 2026-12-13 16:04 UTC: a selected ship's card no longer hides under an old toast
- Run note: hour 16 (Naval Warfare); no Naval commits in the last 90 minutes. The open backlog items are
  device checks and owner questions (the battle camera clip waits in PR 21), so this run audited phone
  screens: pass & play turns, a four-fleet storm game, the finished board, the lobby and a skirmish with
  a ship selected, at 393x852 and 393x660.
- Found and fixed (no rule changes): with a ship selected the status lines sit over the dock's unit card,
  stretched to the card's full height (~111 px), so tapping a ship in the first seconds of a battle showed
  a big box reading "New battle: ..." instead of the ship's name, Move, Range and Attack. Now (1) a toast
  that has been up 1.2 s or more (counted after any turn callout) is dismissed when a unit is selected
  (`TOAST_READ_BEFORE_SELECT_MS`, `06b-connection-status.js`; a toast the tap itself raises stays);
  (2) a toast raised while docked takes only its own height at the card's top (`over-dock`,
  `06c-connection-status.css`), so the stats row stays readable under it.
- Measured and left for later: tapping a ship in a 42-unit battle costs ~217 ms a redraw at 4x CPU
  slowdown, ~70 ms of it forced layout in `computeBoardMetrics` (noted in the backlog's performance item).
- New UI smoke check: "phone: selecting a ship clears an old toast, and a new one leaves the unit card's
  stats in view" (393x660). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before and
  after at 393x852 and 393x660.
- Offline copy republished with this run's three Naval Warfare files. Mud, Steel, and Glory's three
  changed files (app.css, dashboard.js, ui.js, ~275 KB) were left out again: too large to read in full
  this run. The manifest keeps their old hashes, so the next run that publishes sends them.

## 2026-12-13 12:04 UTC: online rooms show only the fleets in play; the wait for a friend is spelled out
- Run note: hour 12 (Naval Warfare); no Naval commits in the last 90 minutes. The backlog's open items
  are device checks and owner questions (the battle camera clip waits in PR 21), so this run took the
  online room waiting screen audit: a real server (temp DB) with two 393x852 / 393x660 phones, one
  opening a room and the other joining it from the lobby.
- Found and fixed (no rule changes): (1) every two-fleet online game showed four player cards ("GREEN 0",
  "RED 0"): the server's state always carries all four seats with a bank of 0. A seat past the room's
  fleet count with no materials, no units and not acting is now left out (`isUnseatedPlayer`,
  `getPlayerNumbersFromState`, `02-game-settings.js`), which also keeps those seats out of the score
  lines, the log's turn numbers and the end report. Local games are unchanged (their states only hold
  the seats in play). (2) While a room waited, nothing on the board said so and the room's name is
  hidden on phones: the empty seat's card now reads "Open seat" (dashed, unlit plate, `seat-open`,
  `11-mechanical.css`), the banner reads "SEAL TEAM SIX: waiting for a friend · 7 ready" on your turn
  and "Gray's seat is open / Waiting for a friend to join SEAL TEAM SIX." when play passes to the
  empty seat (no more "Open seat fleet, Action phase" callout). (3) When the friend sat down the
  host only got a second "Room ready." toast; now it's "queequeg joined as Gray." (`room_ready`,
  `noteOnlineSeatsFilled` in `07c-invites.js`).
- Looked at and left: the ~60 px under the board at 393x852 is the board being width-bound (it is
  as wide as the screen) and centred in the leftover height; nothing to win there.
- New UI smoke check: "online room on a phone: only the fleets in play get cards, an open seat says
  so, the banner names the room, a joiner is announced" (393x660). Fails on the previous build
  (cards "ishmael, Gray, Green, Red").
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before
  and after at 393x852 and 393x660 (host waiting, host after passing the turn, guest joined, host
  after the join).
- Offline copy republished with this run's nine Naval Warfare files. Mud, Steel, and Glory's two
  changed files from its 10:04 run (app.css, ui.js, ~250 KB) were left out: too large to read in full
  in this run's remaining room. The manifest keeps their old hashes, so the next run that publishes
  sends them.

## 2026-12-13 08:04 UTC: world map health badges no longer cover each other or hide under army counters
- Run note: hour 08 (Naval Warfare); no Naval commits in the last 90 minutes. The open backlog items
  are device checks and owner questions, and the battle camera clip is waiting in PR 21, so this run
  audited the world map mid-game (all-computer games handed back after a few turns) at 393x852 and
  393x660.
- Found and fixed (no rule changes): (1) a ship's health badge ("C 5/5", ~27 px) is wider than a world
  map square (~18 px at 393 wide, ~13 px at 393x660), so two ships side by side covered each other
  ("C 5/" under "A 3/3"), and badges hid under stack counts. (2) An army counter (a circle bigger than
  its square) covered a dock's health on its own or the next square ("2/2" read as a stray "2").
  A new decorator, `spreadCrowdedHealthBadges` (`19-board-render.js`, run after every redraw, only on
  small squares: `board-micro` or the world map), measures the badges once and, where one would
  collide, moves the badge already placed (or this one) to its square's top edge, or, when both edges
  are taken, slides it right just past the badge it would cover, else takes the spot that hides the
  least. A dock's health under a counter drops to just below the counter (`dock-hp-clear`,
  `05-board-units.css`). Very crowded straits at 393x660 (two armies, a dock and two ships in a 2x2
  patch) can still overlap a little.
- New UI smoke check: "world map on a phone: ships side by side keep whole health badges; army
  counters leave docks' health in view" (393x852 and 393x660). Fails on the previous build
  ("D 2/2 / C 5/5, 2/2 under 1").
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots before
  and after at 393x852 and 393x660 (several random world-map games).
- Offline copy republished (two files: the board script and its styles).
- Next: the online room waiting screen audit, or the 393x852 board's gap under it.

## 2026-12-13 04:04 UTC: More with a ship selected keeps whole labels; the custom board editor fits a phone
- Run note: hour 04 (Naval Warfare); no Naval commits in the last 90 minutes. The backlog's open
  items are device checks and owner questions, so this run audited phone screens at 393x660 and
  393x852 (modes, pass & play, More, lobby setup, Training & Scenarios, the custom board editor).
- Found and fixed (no rule changes): (1) with a ship selected, tapping More squeezed seven keys into
  one row ("DESELEC", "END PHA", "MAIN M", "END GAM") on upright phones; sideways (852x393) the
  added row pushed the unit card's name and HP off the top. The dock now counts its keys again when
  More opens or closes (`resyncDockAfterMoreToggle`, `21-render-game-and-boot.js`; More's own keys
  don't count towards the first row in `syncBattleDockKeyRows`, `18d-battle-dock.js`) and Main
  menu / Rules / End game take their own row under the dock's keys (`06-phone.css`). (2) The custom
  board editor (Custom map, Start) used the board's 48 px squares, so on a phone only columns 1-6 of
  11 showed, the card's text ran off its right edge and Save Board sat ~90 px below the screen.
  Squares now fit the card (`fitCustomBoardTiles`, `07-session-and-lobby.js`, 25 px at 393 wide;
  desktop keeps 48), small squares show "Yard" / "I2" in place of the square's name, and Reset /
  Save stick to the card's foot as 44 px keys (`02-game-layout.css`).
- New UI smoke checks (both fail on the previous build): "phone 393x660 / 393x852 / 852x393: More
  with a ship selected puts Main menu, Rules and End game on their own row, labels whole" and
  "phone 393x660 / 393x852: the custom board editor fits every column and keeps Save in reach".
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660, 393x852, 852x393 and 667x375 (667x375 keeps Next on a row of its
  own with More open, as before: the rail is too narrow for four keys).
- Offline copy republished (index.html plus two Mud, Steel, and Glory scripts from its last run).
- Next: another screen audit (online room waiting screen, world map mid-game), or the 393x852
  board's gap under it.

## 2026-12-13 00:04 UTC: briefings sit under the player cards; a quiet battle's report without empty boxes
- Run note: hour 00 (Naval Warfare); no Naval commits in the last 90 minutes. Took the campaign
  follow-up (briefing over the player cards) and audited the lobby, settings, rules, More menu and
  the end report at 393x660 and 393x852.
- Found and fixed (no rule changes): (1) on upright phones the mission briefing and every guided-game
  step sat at the very top, over the player cards, hiding whose turn it was and both fleets'
  materials until Begin mission. The card now takes the phase banner's slot just under the cards
  (`placeTutorialCoachUnderCards` in `07a-scenarios.js`; the banner waits underneath, as it does for
  the turn callout). Sideways phones (rail) and desktop are unchanged. At 393x852 the briefing now
  opens folded (the full card under the cards would shrink the board ~11%); More opens it in full.
  (2) A short or quiet battle's report showed three empty boxes ("The battle was too short to
  chart.", MVP "—", Biggest battle "—") that pushed the fleet table under the keys at 393x660. What
  didn't happen is now one line ("The battle was too short to chart, no unit scored a kill and there
  were no large clashes."), and a highlight that did happen keeps its box at full width
  (`renderEndReportCard` / `describeQuietReport`, `22d-premium-progress.js`). Applies to history
  reports too.
- New UI smoke checks: "phone 393x660 / 393x852: a mission briefing and the guided game's coach sit
  under the player cards, not over them" and "phone: a short battle's report says what didn't happen
  in one line, with no empty boxes". The full-game test accepts the quiet line where it looked for
  the empty chart box.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660 and 393x852 (mission start, guided game, end report); the guided game
  also at 852x393 and 1280x800 (unchanged).
- Offline copy not republished: the last publish (22:30) is under 2 hours old; the next run picks
  this up.
- Next: the 393x852 board's ~60 px gap under it (kept for a tapped unit's card), or an audit of
  another screen.

## 2026-12-12 20:04 UTC: shipyard upgrades one key per kind of ship; no second banner on a new mission
- Run note: hour 20 (Naval Warfare); no Naval commits in the last 90 minutes. Took the shipyard and
  campaign follow-ups from the backlog and audited the lobby, More menu and pass & play at 393x660.
- Found and fixed (no rule changes): (1) four aircraft at the yard meant four Flares keys numbered
  across every aircraft ("F/A-18 Super Hornet 1/2/3", "MH-60R Seahawk 4"), names that point at
  nothing on the board (they share the yard square). `upgradeGroups` in `renderBuildButtons`
  (`17-selection-and-input.js`) gives one key per kind of ship with the same HP and kit: "F/A-18 Super
  Hornet ×3" (spoken "F/A-18 Super Hornet (one of 3)"); ships that differ keep their own key with
  "HP 2/3". Torpedo, mine, Tomahawk, special reloads and Admiral group the same way; the menu at
  393x660 shows 2 Flares keys instead of 4. (2) Ship pictures on these keys (Repair carrier, cruiser
  reloads, Harbor's assault ship) stood upright, a dark sliver; they lie on their side as on the
  unit keys (`fillBuildExtraKey`, `17c-build-keys.js`; `13f-card-icons.css`). (3) A new campaign
  mission showed "New battle: Seal Team Six." in a toast under its briefing card, two banners over
  the board's top at 393x660; the briefing names the mission, so the toast is skipped there
  (`startLocalGame`, `07-session-and-lobby.js`). Resumed games and plain battles keep theirs.
- Looked at and left: cosmetic keys in a row already share a height (the grid stretches them).
- New UI smoke check: "phone: a new mission opens on its briefing without a second "New battle"
  banner"; the shipyard upgrades check now asserts the grouped Flares key.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660 and 393x852 (shipyard, mission start), keys at 2x.
- Offline copy not republished: the last publish (18:26) is under 2 hours old; the next run picks
  this up.
- Next: the briefing card covering the player cards at a mission's start, or an audit of another
  screen (the owner questions and real-iPhone checks fill the rest of the open list).

## 2026-12-12 16:04 UTC: shipyard upgrades as compact keys with a reason, and a header key that jumps to them
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  mostly real-iPhone checks and owner questions, so this run audited the build phase on phones
  (393x660 / 393x852), a screen not looked at lately.
- Found and fixed (no rule changes): (1) the shipyard's second list (torpedo, flares, mine,
  Tomahawk, special-weapon reloads, carrier repair, Admiral, docks, towers, harbors) was still the
  old card: stencil capitals over 5-9 lines, 160-210 px tall each, and a greyed key gave no reason.
  Every key now uses the unit keys' look (`fillBuildExtraKey` in `17c-build-keys.js`; the ten
  hand-built blocks in `renderBuildButtons`, `17-selection-and-input.js`, went from ~450 lines to
  ~190): icon with the cost on its corner, a short name, what it goes on, what it does or why it
  can't be bought ("Need 3 more", "Already repaired this turn"). Keys are 56-96 px. They sit under
  "Weapons and repairs" and "Island works" (the section is "Upgrades and structures", it was "Build
  Structures" over torpedoes). A second key of the same kind skips the repeated sentence (still in
  its spoken label and hover title). The Admiral line no longer says "carrier only" (battleships
  can take it too). (2) That list started ~800 px (393x660) to ~1600 px (393x852) down the menu,
  under all 18 unit keys: an "Upgrades 7" key in the menu's header jumps there and turns into
  "Units" to come back; it hides when the menu is folded or doesn't scroll, and jumps without
  the smooth scroll under reduced motion. Applies on phones, sideways phones and desktop.
- New UI smoke check: "phone: shipyard upgrades are compact keys with a reason, and a header key
  jumps to them and back" (393x660).
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660, 393x852, 320x568, 852x393 and 1280x800.
- Offline copy not republished: the built page is a 2.3 MB file that has to be read through in
  full before publishing, which this run can't do; the offline copy still shows the 13:26 build.
- Next: the shipyard follow-ups in the backlog (one Flares key per kind), or the campaign's tall
  "New battle" toast at 393x660.

## 2026-12-12 14:04 UTC: the profile's Medals and Cosmetics fit a phone; a new profile opens without nine zeros
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the profile
  follow-ups from the last run and audited all three profile tabs at 393x660 / 393x852 / 320x568
  (fresh and played profiles) and 1280x800.
- Found and fixed (no rule changes): (1) Medals were 18 two-column tiles, four in view at 393x660
  and one column of tall cards at 320 px. They're compact rows now (icon, name, how to earn, date
  or "+40 XP") under "Earned 5" and "Still to earn 13" (`renderMedalsTab` / `renderMedalRow`,
  `22d-premium-progress.js`); 7-8 in view at 393x660, and the tab is 2178 -> 1426 px tall at 320.
  Two columns of rows on wide screens. (2) A locked medal didn't say what it's worth: it names
  the cosmetic it unlocks ("Unlocks Gunmetal theme."), and the two counted medals show progress
  ("7 / 10 battles", "31 / 100 kills") with a bar; under way ones sort first, then smallest reward.
  Gunmetal's lock reads "Earn Veteran · 7 / 10 battles". (3) Cosmetics: two columns of 90 px keys
  (one column at 320 px) with lock lines in stencil capitals over three lines; now three to a row
  (two at 320) with a slimmer swatch and plain-type lock lines. (4) A brand-new profile showed nine
  zero / dash stats and an empty history card; it shows the campaign panel and one line ("Your
  record starts with your first battle") until the first battle.
- New UI smoke check: "phone: the profile's medals are compact rows, cosmetics three to a row, a
  new profile has no zero stats" (393x660). The campaign check now seeds a played profile.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660, 393x852, 320x568 and 1280x800 (fresh and played profiles).
- Offline copy not republished: the last publish (13:26) is under 2 hours old; the next run picks
  this up.
- Next: the campaign's tall "New battle" toast at 393x660, or the Medals follow-ups in the backlog.

## 2026-12-12 12:04 UTC: the profile shows the campaign and keeps the battle history in view on phones
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the mission
  picker follow-ups and audited the profile (Career, Medals, Cosmetics) at 393x660 / 393x852 / 320x568.
- Found and fixed (no rule changes): (1) the profile's Career tab didn't show the campaign: it now
  opens with a campaign panel (chapter lights, "2 / 6", "Next up: chapter 3, Storm Front.") and an
  amber 44 px key (Start training / Continue / Replay a mission) that closes the profile and opens
  the mission picker on the next mission (`renderCampaignProgress`, `22d-premium-progress.js`; on
  320 px the key drops under the text). (2) Nine stats in two columns of 64 px tiles pushed "Recent
  battles" off a 393x660 screen; they're three to a row in smaller tiles now (four on wide screens),
  so the history starts in view. (3) The Career / Medals / Cosmetics keys sat in a dark box with a
  10 px strip hanging under them; the box is gone. (4) The finale's tag read "Finale · Hard CPU";
  it's "Chapter 6 · Finale" (its card's facts already say "Computer 3 · Hard").
- New UI smoke check: "phone: the profile shows campaign progress and keeps the battle history in
  view" (393x660: "2 / 6" and Storm Front, Continue >= 44 px, no strip under the tabs, Recent
  battles in view, no "CPU" in the finale's tag, the key opens the picker).
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660, 393x852 and 320x568 (fresh, mid-campaign, campaign won), and the
  picker opened from the profile.
- Next: Medals tab density on phones (noted in the backlog).
- Offline copy not republished: the built page is a 2.3 MB file (plus two changed Mud, Steel, and
  Glory files) that this run couldn't read through in full before publishing, and publishing needs
  that. The offline copy still shows the 09:26 build.

## 2026-12-12 10:04 UTC: the mission picker in the hardware look, opening on the next mission; campaign progress on the lobby tile
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  mostly real-iPhone checks and nits, so this run audited screens not looked at lately on phones
  (lobby, Training & Scenarios, How to play, the profile) at 393x660 / 393x852.
- Found and fixed (no rule changes): (1) the Training & Scenarios picker still wore the old blue
  theme: 26 px pill keys, and locked chapters faded to 60% opacity with grayscale (body text under
  4.5:1) showing three dead keys each. Cards are now dark hardware panels with 44 px keys (amber
  Solo / Replay, Co-op "this device" and "online"; signed out the online key says "log in first"),
  and a locked chapter shows readable text naming the mission that unlocks it, with no keys.
  (2) A card didn't say what you'd face: each campaign card lists its map, the computer's level
  (or "Enemy waves") and the weather, read from the mission's settings. (3) With progress, the
  picker opened on the tutorial and you scrolled to find your place: the next mission is marked
  "Next up", lit, and scrolled into view; six chapter lights show progress. (4) The header took
  three lines at 393x660; it's one title line and a shorter two-line note. (5) The lobby's
  Training tile hid the campaign: it now reads "Start here", chapters done ("2 / 6"), or "Won"
  (`refreshMissionsTile`, `22f-lobby.js`; updated when a mission is won).
  Code: `renderMissionCard` / `openScenarioModal` in `07a-scenarios.js`, styles at the end of
  `11-mechanical.css`.
- New UI smoke check: "phone: the mission picker opens on the next mission, with real keys and
  readable locked chapters" (393x660: next mission in view, no keys on locked cards, no fading,
  keys >= 44 px, three facts, tile "2 / 6").
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots
  before and after at 393x660 and 393x852 (fresh, mid-campaign, campaign won) and 1280x800.
- Offline copy not republished this run.

## 2026-12-12 08:04 UTC: small sideways phones keep the zoom keys off the board; a trimmed log opens cleanly
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the sideways
  phone and game log follow-ups, and audited sideways phones (667x375, 640x360, 568x320, 844x390)
  through a game, the More row and the end report, plus a campaign start at 393x660 / 393x852.
- Found and fixed (no rule changes): (1) at 667x375 and 640x360 the rail stays at its 250 px floor
  and the centred board left ~25 px each side, so the zoom keys sat on its top-right squares. When
  the rail is that tight the board keeps to the left edge (`isLandscapeRailTight` in `18-hud.js`,
  `08-landscape.css`), which puts the slack in one margin beside the rail, and the keys stand there
  (`22a-premium-map.js`). 568x320 still leaves too little without shrinking the board: noted.
  (2) More open on the computer's turn (Next ready hidden): "Main menu" climbed into the first row
  beside a wider End Phase and read "MAIN ME…"; a zero-height row break keeps Main menu, Rules and
  End Game on the second row on every turn (same height). (3) The end report's strength chart was a
  550 px wide panel with the plot shrunk into its middle and the axis numbers floating beside it;
  sideways, its box now follows the drawing. (4) A trimmed game log (long games keep the latest
  400 lines) could open with stray "Attack roll ..." / "No return fire." cards whose attack was cut
  off; those leading lines are dropped (`buildLogDisplayGroups`, `22c-premium-info.js`).
- Looked at and left: the campaign briefing strip sits over the player cards at the very start (by
  design since 2026-12-11 18:04, gone after Begin mission); the "New battle" toast at 393x660 waits
  for the "Now acting" card and sits in its place, not on the board.
- New UI smoke checks: "landscape phone: small screens keep the zoom keys, the More row and the
  report chart clear" (667x375, 640x360, 852x393) and "phone: a trimmed game log does not open with
  a stray "No return fire."". The existing sideways rail check now also checks the zoom keys at
  667x375. All fail on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test at 393x852 and 393x660, board-patch
  check. Screenshots before and after at 667x375 (board, More row on the computer's turn, report).
- Offline copy not republished: the last publish (07:23) was under 2 hours ago; the next run picks this up.

## 2026-12-12 04:04 UTC: the attack card shows its volley on upright phones; tips step aside when the phase moves on
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  mostly real-iPhone checks and nits, so this run audited a human player's turn (lobby, first
  move, shipyard, attack card, briefing) at 393x852 and 393x660.
- Found and fixed (no rule changes): (1) the attack card's volley list (which ships fire, tap to
  hold one back) showed one row at 393x852 and none at 393x660, tucked under Cancel / Fire; the
  card had 525 px of content in 352 / 293 px. On upright phones a card with its own Cancel now
  also takes the action keys' place (they hide while it is open and come back on Cancel;
  `positionCombatPreview` in `12a-combat-preview.js`, `06-phone.css`), the odds boxes give the
  return-fire column room (79 -> 55 px tall) and a weapon key keeps its range on the same line.
  3+ ships show at 393x852, 2 at 393x660. (2) A ship's line in the list cut off its risk
  ("fires 23% · SUN…"); it wraps now. (3) The first-run Undo tip left up at End Phase covered the
  score and phase cards through the build phase, with the Build phase tip waiting behind it; tips
  about one moment (select, undo, build, enemy turn) now step aside when the game moves past it
  (`22b-premium-turn.js`).
- New UI smoke checks: "phone portrait: the attack card takes the action keys' place, so the volley
  list shows its ships" (393x852 and 393x660) and "phone portrait: the Undo tip steps aside at End
  Phase for the Build phase tip". Both fail on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test at 393x852 and 393x660, board-patch
  check. Screenshots of the attack card at both sizes before and after.
- Offline copy not republished: the last publish (02:19) was under 2 hours ago; the next run picks this up.

## 2026-12-12 02:04 UTC: the battle camera leaves the board's surroundings alone, no ICE tags on Arctic
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  mostly real-iPhone checks and nits, so this run audited real all-computer games (Arctic, 2 fleets;
  Island Chain, 4 fleets) at 393x852 and 393x660, frame by frame through computer turns.
- Found and fixed (no rule changes): (1) the battle camera (torpedo / missile / killcam push-in,
  `12b`, `13a`, `12c`) scales the board with a transform, and the zoom keys, dice tray, board fit,
  minimap, turn banner, battle dock and tall layout all measured that zoomed box. On a 393x852
  phone the zoom keys landed on the Gray player card (or mid-board) and stayed there after the
  shot, the dice tray covered the scores, and the board's centring was worked out from a 2x
  height. `getBoardLayoutRect()` (`22-premium-core.js`) undoes a plain scale/shift for those
  layout measurements; the shot effects still follow the zoomed picture. (2) The zoomed board
  painted over Black's phase chips: under `killcam-on` the player-card row stays on top
  (`06-phone.css`). (3) Arctic: every ice floe carried an "ICE" tag (13 on a board) that sat under
  the unit labels on it; ice floes can't be taken and the white art says ice, so the tag is gone
  (`19-board-render.js`). The island-value pill on 23 px squares looked at 2x: fine.
- New UI smoke check: "phone: the battle camera leaves the zoom keys, dice tray, board fit and phase
  chips where they were; no ICE tags" (393x852, a held 2x camera). Fails on the previous build
  (ICE tags; zoom keys [325,220] -> [362,146]).
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots of
  camera shots in all-computer games at 393x852 and 393x660 before and after.
- Offline copy republished (02:19): this run's fixes plus Mud, Steel, and Glory chunks 148-150.

## 2026-12-12 00:04 UTC: pirate and zombie battles one card in the game log, income on the turn divider
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the open game
  log follow-up (pirate, zombie and NPC battles never checked with real games) and audited the log
  sheet in all-computer Pirate Killer and Zombie games at 393x852 and 393x660.
- Found and fixed (no rule changes, `22c-premium-info.js`, `07-session-and-lobby.js`): (1) the
  grouping only knew fleets 1-4, so every pirate battle was 3-6 loose cards; a real Pirate Killer
  game's log went from 202 battle cards to about 70. Pirate battles are one card; a Pirate Point,
  flares ("deployed flares and avoided destruction") and marines lost with their transport join
  their battle; a zombie infection is the card's headline. (2) The pirates' dice read "Gray rolled
  a 0.30" (the last fleet to attack): "Player pirate pirate attacks ..." names its ship, which the
  roll formatter didn't expect; they now read "The pirates rolled a 0.30". (3) The pirates' moves
  and shots get a "Pirates" divider instead of opening the next fleet's turn; turn numbers skip it.
  (4) "Black gained 1 shipyard income." (one card every turn) is "+1 income" on the turn divider.
  (5) Under All, a log holding only a phase line said "Nothing of that kind yet" with a "Show all 1
  event" key that led nowhere; it now says the log is quiet.
- New UI smoke check: "phone: pirate and zombie battles fold into one card each, the pirates roll
  their own dice" (393x852; also the dividers and the quiet log). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots of
  the log sheet in real pirate games at 393x852 and 393x660.
- Offline copy not republished: the last publish (23:31) was under 2 hours ago; the next run picks this up.

## 2026-12-11 22:04 UTC: every kind of battle one card in the game log; saved missions keep their coach
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the game log
  follow-ups left by the 20:04 run (same sheet) and the campaign follow-up about resumed missions.
- Found and fixed (no rule changes): (1) fed every attack the engines log (torpedo, Tomahawk,
  SM-6, Harpoon, ram, mine, broadside, intercepts, world-map battles) into the log sheet at 393x852:
  only gun attacks were grouped; the rest were 2-5 loose cards each, some reading backwards. Each is
  now one card, outcome first; intercepts join the strike they met, a mine joins the move that set
  it off, world-map dice rounds read "Round 1: Black 6-4-2 vs Gray 5-3. Gray lost 2." under the
  battle's result (also listed under Captures when it took land). (2) An aircraft's move, strike,
  move on is one card. (3) Weapon rolls read like gun rolls. (4) A saved mission reopened from the
  lobby had no training coach and no Next mission key: the save keeps the mission's mode and the
  coach's step; older saves are read from their seats.
- New UI smoke checks: "phone: the game log folds torpedo, missile, ram, mine, intercept and
  world-map battles into one card each" (393x660) and "phone: a saved mission picked up again keeps
  its coach and its Next mission key" (393x852, reloads the page). Both fail on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots of
  the log sheet at 393x852 and 393x660 with every battle kind.
- Offline copy not republished: the last publish (21:19) was under 2 hours ago; the next run picks this up.

## 2026-12-11 20:04 UTC: the game log: one card per battle, turn dividers, a compact sheet
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks plus nits, so this run audited the in-game sheets the last runs hadn't (More,
  the goal line, the game log, End game) at 393x852 and 393x660 after a few all-computer turns.
- Found and fixed (no rule changes): (1) the game log listed one attack as 4-6 cards that read
  backwards newest first ("Counterattack: none (attacker out of range)." above "...fired on...",
  the roll at the bottom). Each attack is now one card: the outcome as headline, the shot, rolls,
  missiles shot down, a sinking (highlighted) and the return fire beneath in order; "Counterattack:
  none (attacker out of range)" reads "No return fire: out of range" (`buildLogDisplayGroups`,
  `renderLogEntryItem`, `22c-premium-info.js`). (2) Turn dividers ("Turn 3 · Gray", fleet colour,
  "now" on the current one) replace the "ended their turn" / "entered build phase" cards; filters
  keep a turn's divider only when it has matching lines. (3) The log sheet's top lost ~90 px: no
  subtitle or second "Match log" heading, the five filters on one row (they wrapped to two) that
  stays in view while the list scrolls. At 393x660 the first screen now shows a whole battle and
  the turn before it instead of four fragments.
- New UI smoke check: "phone: the game log shows one card per battle in order, turn dividers,
  filters on one row" (393x660). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots of
  the log at 393x852 and 393x660 mid-game and after a win, and the Settings sheet at 1280x800
  (unchanged, keeps its "Match log" heading).
- Left for later (in the backlog): moves of an aircraft's move-fire-move still sit as separate
  cards around its battle card; world-map battles and missile / mine lines aren't grouped.
- Offline copy not republished: the last publish (19:14) was under 2 hours ago; the next run picks this up.

## 2026-12-11 18:04 UTC: campaign missions on phones: a briefing off the board, Next mission, a real Retry
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks plus nits, so this run audited screens the last runs hadn't: the lobby, the
  Training & Scenarios sheet, the training game and campaign missions at 393x852 and 393x660.
- Found and fixed (no rule changes): (1) a mission's briefing card stayed full over the board while
  play went on; with a ship tapped it covered all but the bottom rows at 393x660 (card bottom 182,
  board top 8). It now folds like the training coach (title, the mission's one-line goal, More;
  Begin mission is amber) and the board fits below it; sideways and on desktop it shows in full
  as before (`07a-scenarios.js`, `11-mechanical.css`). (2) Winning a mission only toasted "Next up";
  the finished board and the report now lead with Next mission (same way of playing), and a lost
  mission with Retry mission; beside Next mission the report's keys read Replay / View board / Main
  menu so none is cut at 393 px (`getFinishedMissionFollowUp`, `syncWinnerMissionKeys`,
  `22d-premium-progress.js`, `13e-game-over.css`). (3) Play again after the training game started a
  plain rematch with no coach; missions and the training game now restart as themselves
  (`restartFinishedMission`, `21-render-game-and-boot.js`). Long chapter tags shorten with "…" in
  the folded strip.
- New UI smoke check: "phone: a mission briefing folds off the board; a finished mission offers Next
  mission or Retry, and Play again restarts the coach" (393x660). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots at
  393x852 and 393x660 (briefing folded, More open, the end report and finished board after a win and
  a loss, Wolfpack started from Next mission), 852x393 and 1280x800 (briefing in full, unchanged).
- Offline copy not republished: the last publish (16:30) was under 2 hours ago; the next run picks this up.

## 2026-12-11 16:04 UTC: how a battle was won, scores that fit the goal line, a quiet finished board
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks plus nits, so this run audited the modes the last runs hadn't: Harbor Town,
  Gauntlet, Zombie, Capture the Flag, King of the Hill, Pirate Killer, Smear the Engineer, Arctic and
  Domination, at 393x852 and 393x660 (start), and all-computer games to the end at 393x852.
- Found and fixed (no rule changes): (1) every finished battle said only "Battle over after N turns":
  a Harbor Town loss after 4 turns gave no reason. The finished card and the end report now say how
  it was won, read from the final state per mode (`describeBattleWin`, `02-game-settings.js`;
  `21-render-game-and-boot.js`, `22d-premium-progress.js`, `.pm-end-reason`). (2) The goal line of
  the points modes read "King of the Hill (Black 2 • Gray (CPU Me…" on a phone, Gray's score cut off:
  the score is now a dot and points per fleet beside the mode's name, which shortens instead
  (`getObjectiveScoreRace` / `renderGoalScore`, `22b-premium-turn.js`, `.pm-goal-score`; screen
  readers hear "Black 3, Gray 1, first to 5"). "Sink the carriers" keeps "1 left" whole at 320 px.
  The objective panel's title drops "(CPU Medium)" from names. (3) The finished board kept the last
  mover's card and phase chip lit as if the game went on (`syncPhaseBadges`); the zombie winner read
  "Zombie Fleet (Gray (CPU Medium))" and now reads "Zombie Fleet (Gray, CPU Medium)".
- New UI smoke check: "phone: the goal line keeps every fleet's score whole; a finished battle says
  how it was won and no one is acting" (393 and 320 px; Hill, Pirate Killer with 4 fleets, carriers,
  zombie). Fails on the previous build.
- Verified (packages installed with `npm ci`): build, client syntax check, typecheck, server tests
  (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check. Screenshots of
  the goal line at 393 and 320 px (2 and 4 fleets), finished boards and the Victory report.
- Left for later (in the backlog): Arctic's ICE tag on every ice square; the 393x660 board's spare room.
- Offline copy republished (version 1797006595-32fb, with Mud, Steel, and Glory chunks 128-133).

## 2026-12-11 14:04 UTC: small sideways phones fit the attack card, the ship's status and toasts
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the priority-3
  sideways follow-up plus what a screenshot audit at 667x375, 852x393, 393x852, 393x660 and 320x568
  turned up on the same screens.
- Found and fixed (no rule changes): (1) at 667x375 the docked attack card needed ~70 px more than
  it had, so it scrolled with its weapon keys sliding under the sticky Cancel / Fire row (the
  Tomahawk key's caption hidden, "No return fire" out of view). Short landscape now lays the odds two
  to a row with label and value side by side, tightens the weapon keys and hides the track number
  and the "or tap the target again" hint (`08-landscape.css`). (2) The 250 px rail's unit card read
  "Ready · ra…" next to the ~90 px radar scope; a card row under 260 px drops the scope (container
  query, `08-landscape.css`). (3) The status panel's dimmer earlier line ("Tip: pinch the board…")
  ran past the 250 px panel's edge: its grid column grew to fit the unbroken line
  (`06c-connection-status.css`, `minmax(0, 1fr)`). (4) On phones the "Now acting" card sits exactly
  over the status panel, so the new battle's name toast spent ~1.5 s of its 3 s hidden under it
  (upright the card is opaque); a toast now waits out the card (`getTurnCalloutCoverMs` /
  `deferToastBy`, `22j-turn-callout.js`, `06b-connection-status.js`, `showToast`).
- New UI smoke checks: the landscape rail check also asserts the attack card doesn't scroll and the
  ship's status line isn't cut; "phone: a new battle's toast waits out the Now acting card and stays
  inside its panel" (393x852, 667x375). Both fail on the previous build.
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check.
  Screenshots before/after at 667x375 (selected ship, attack card, start-of-game toast), 393x852,
  393x660 and 320x568 (portrait unchanged).

## 2026-12-11 12:04 UTC: sideways phone keeps a selected ship's card on screen, wider rail, whole stat values
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks plus small nits, so this run audited phones in play: 393x852, 393x660 (2 and 4
  fleets), 320x568 and sideways at 852x393, 667x375 and 932x430, with a ship selected and an attack
  card open.
- Found and fixed (no rule changes): (1) sideways, a selected ship's rail stacked player cards, unit
  card, orders and keys (~510 px) in a 393 px screen: the unit card sat 60 px off the top with its
  name and HP hidden, over the player cards, while ~200 px beside the board stayed empty, and the
  orders' Tomahawk key had its range over its caption. New "rail dock" (`18d-battle-dock.js`,
  `08-landscape.css`): with a unit or target worked the rail's player cards and banner fold away and
  the orders scroll in the room left; keys share one row when the rail is 330 px or more. (2) The rail
  takes the width the board leaves, 250-400 px (`getLandscapeRailWidth`, `18-hud.js`), keeping a
  margin for the zoom keys beside the board (`getZoomKeysGapBeside`, `22a-premium-map.js`). (3) The
  docked attack card covers the orders down to the keys (`getPhoneCardDock`, `12a-combat-preview.js`):
  at ~160 px its Fire row hid the odds. (4) Unit card stats: the value no longer shrinks ("RET FI… 1…"
  at 320 px); "Ret fire" drops "fire" on a card under 300 px (container query; screen readers still
  hear the full label) (`18a-unit-sheet.js`, `07c-cic.css`).
- New UI smoke check: "landscape phone: a selected ship's card, orders and attack card stay on
  screen, keys clear the board" (852x393, 667x375, 932x430).
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (221 pass), UI smoke ("All UI checks passed.", 39 checks), full-game test, board-patch
  check. Screenshots before/after at 852x393, 667x375, 320x568 and 393x852 (portrait unchanged).
- Left for later (in the backlog): the 667x375 rail stays 250 px (keys still on the board's corner,
  ship names shortened).

## 2026-12-11 10:04 UTC: rules sheet tabs all in view, unit guide shorthand explained, readable phase chips
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks plus the thinly spread performance item (two runs in a row went to it), so
  this run audited screens at 393x852, 393x660 and 320x568 (login, lobby, How to play / Rules,
  in-game More, a finished game) with a contrast scan of every visible text element.
- Found and fixed (no rule changes): (1) the Rules sheet's five section tabs overflowed a phone's
  sheet: Units sat fully off the right edge and Modes was cut, with nothing hinting the row scrolls.
  The tabs now share the row (one row at 393 px, two at 320 px) and the unit filters stretch to fill
  their rows instead of leaving Structures alone on a second one (`11-mechanical.css`). (2) The unit
  guide showed the battleship's attack as "3*" and the landing ship's as "W2 / L1" with no key; their
  cards now say what the shorthand means (`unitGuideStatNote` in `22c-premium-info.js`). (3) The
  waiting Action / Build chips under the fleet cards were 3.8:1 on their dark face; now 5.3:1, still
  dimmer than the lit chip (`11-mechanical.css`).
- New UI smoke check: "rules sheet on a phone" (tabs and filters in view at 393 and 320 px, the
  shorthand notes present, waiting chips not too dim).
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check.
  Screenshots before/after: Rules > Units at 393 and 320 px, a game at 393x660.

## 2026-12-11 08:04 UTC: faster targeting checks for computer turns (performance part 4)
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. Took the
  priority-2 performance item. The backlog pointed at `getCpuTacticalContext`, but a sampling
  profile of a 4-fleet computer game on a 393x852 phone put it at about 7% of choice time; the
  bigger cost was the targeting rules (`canTargetUnit`, via `getAttackableTargets` for every square
  each plane could reach), which walked every unit for drone coverage before the cheap tests.
- Changes (no rule or decision changes): `09-movement-and-attack-rules.js` (`canTargetUnit` asks
  for drone coverage and the stealth exemption only when a submerged sub or stealthy target needs
  them), `16-pathfinding.js` (`getAttackableTargets` tests range, then dice, then the targeting
  rules; all read-only). `tests/e2e/cpu-same-scores.mjs` now swaps in the old copies of all three
  sped-up functions.
- Measured (same seeded games, 300 choices each, phone viewport): 4 fleets total 3.35 -> 3.23 s,
  slowest 5% 26.4 -> 22.8 ms; open ocean Hard vs 5 total 5.61 -> 5.12 s, slowest 5% 44.9 -> 37.5 ms.
  Same scores for all ~126,000 actions scored. A modest gain: the rest is spread thin (team and
  square lookups called very often, the level 4-5 look-ahead).
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check,
  same-scores check. No screen changed, so no screenshot audit this run (time went to profiling).

## 2026-12-11 06:05 UTC: faster computer turns in big battles (performance part 4)
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. A phone
  screenshot audit (lobby, local setup, 4-fleet computer game mid-game and finished, build phase,
  More, at 393x852 and 393x660) found nothing new, so this run took the one priority-2 item.
- Found (CDP sampling profile, 393x852 phone, 4 computer fleets with ~42 units, Math.random
  seeded so runs repeat): the computer's choice of action took ~15-17 ms (median) and about a
  quarter of the busy time; inside it, the "step into a firing position" check ran the full
  targeting rules for every square a ship could reach against every enemy, before the cheap
  range test. Also: a showing tip re-measured the page mid-render on every redraw; battle effects
  measured squares one by one with sprites added in between (a fresh layout each); the board-fit
  memo missed on every kill shot (the letterbox's `killcam-on` body class).
- Changes (no rule or decision changes): `15a-cpu-tactics.js` (`canCpuUnitHitTargetNow` runs the
  same three read-only tests cheapest first), `11-board-effects.js` (tile centres cached until the
  next frame or board redraw; `19-board-render.js` clears it), `22b-premium-turn.js` (tip placed in
  the next frame only), `18-hud.js` (paint-only body classes left out of the fit memo key). New
  check `tests/e2e/cpu-same-scores.mjs`: scores every legal action before every computer choice
  with the current code and the old function, over a 4-fleet game (levels 2-5), open ocean
  (Hard vs 5) and the world map; fails on any difference (checked it does, with a broken copy).
- Measured (same seeded game, two runs each): choice median 14.5-17.6 -> 11.3-12.3 ms, total
  6.0-7.1 -> 4.7-5.0 s over ~410 choices, page busy time 25.0-26.2 -> 21.5-22.0 s; forced layouts
  from measuring 3.0 -> 1.5 s. Same scores for every one of ~110,000 actions scored.
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (221 pass), UI smoke ("All UI checks passed."), full-game test, board-patch check,
  the new same-scores check. Screenshots: 393x852 and 393x660 mid-game with a tip up and the
  finished report, unchanged.

## 2026-12-11 03:05 UTC: zoom keys off the board on short phones, enemy reach on the world map
- Run note: odd hour (Mud, Steel, and Glory), but that game is busy: PR #19 touched it at 02:32
  without the `Hourly-Plan: run` trailer. Switched to Naval Warfare (its last commit, 02:19, is an
  hourly run). The open list is mostly real-iPhone checks; a phone screenshot audit (393x852,
  393x660, 320x568, 3-fleet and world-map games, finished boards) found the zoom keys sitting on
  the board's top-right squares, and the world-map reach overlay is a backlog follow-up on the
  same corner keys.
- Changes (no rule changes): `22h-board-fit.js` (`fitBoardForZoomKeys`, `zoomKeysNeedGapAbove`,
  slack above the board when the keys need it), `18-hud.js` (portrait budget goes through it),
  `22k-threat-overlay.js` (available on the world map; edge classes there), `11-mechanical.css`
  (world-map reach: outline only, no counts).
- Verified (packages installed with `npm ci`, full list): build, client syntax check, typecheck,
  server tests (217 pass), UI smoke ("All UI checks passed."; two new checks: at 393x660/700/740/780
  no zoom key overlaps the board mid-game or after the battle ends; on the world map the reach key
  shows, the reach has edge lines, no fill and no counts, and the key turns it off), full-game test,
  board-patch check. Probe over 28 sizes (320-430 wide, 568-932 tall): 13 overlaps before, 0 after.
  Screenshots: 393x740 mid-game and 393x660 finished board before/after, world map with the reach
  on and off at 393x852. World-map overlay cost about 1 ms a redraw (20x20 map, 31 units).

## 2026-12-11 02:00 UTC: profile Close on landscape phones, a lobby sound switch, no more "Soon" tab
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  real-iPhone checks, priority-3 follow-ups and performance part 4. Looked at part 4's first idea
  (skip building unchanged squares): each square's click handlers close over that redraw's state,
  so it needs a handler rework for ~2-3 ms a redraw on a real phone; left it, with a note in the
  backlog. A phone screenshot audit (lobby, local setup, training, game at 393x852 / 393x660,
  build phase, rules, More, a 3-fleet landscape game, finished board) turned up the stale "Soon"
  chip; with it, two lobby / profile follow-ups from the backlog.
- Changes (no rule changes): `22d-premium-progress.js` (tabs and a second Close in one bar, shown
  once the header scrolls away; its own `data-profile-close-bar` so the header Close stays the one
  Escape and the tests find), `11-mechanical.css` (bar sticky and opaque at height <= 480 px),
  `22m-feedback.js` + `10-lobby.css` (lobby Sound effects switch, synced both ways with Settings),
  `index.html` + `12-mj-games.css` + `tools/artifact-build.mjs` (Soon chip removed).
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; two new checks: the lobby switch sits above the
  sign-in link, starts off, turns sound on everywhere and follows Settings back off, no tab says
  Soon; at 852x393 the profile bar's Close is hidden with the header in view, shows and stays in
  the card after scrolling a 14-battle history, the bar covers the rows, Close closes), full-game
  test (failed once on the duplicate Close selector, fixed with the separate attribute), board-patch
  check. Screenshots: profile at 852x393 and 667x375 (top and scrolled), lobby switch at 393x852,
  320x568 and 852x393.

## 2026-12-11 00:25 UTC: faster redraws in big battles (performance part 3)
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes without the
  trailer. The open list is mostly real-iPhone checks and priority-3 follow-ups; the one priority-2
  item is performance, so this run took it as one substantial item.
- Found (CDP trace + sampling profile, 393x852 phone, 4x CPU slowdown, 4-fleet game with 42 units,
  redrawing after tapping ships one after another): each tap restyled ~1,500 elements (50-90 ms),
  because `syncBattleDock` moved `--battle-dock-top` on `<body>` (inherited by everything; no CSS
  used it); the board was measured (forced layout) before it was patched and again after;
  `getReadyUnits` ran a path search per idle ship up to three times per redraw (~18 ms); the
  threat overlay took `showing-range` off the board and put it back in every redraw.
- Changes (no rule changes): `18d-battle-dock.js` (dock top kept in JS, console cap set on the
  console, key-row count from computed style), `12a-combat-preview.js` (reads the JS value),
  `18a-unit-sheet.js` (`setBodyStyleVar` writes body variables only on change),
  `12-tactical-overlays.js` (board class set once), `18-hud.js` + `19-board-render.js` +
  `22h-board-fit.js` (redraws reuse the size `syncBoardFit` last measured, keyed on class names,
  the orders list's length, grid size and world map; a resize clears it; upright phones only),
  `12b-battle-feel.js` (ready list kept until the game state, the skipped list or the seat changes).
- Measured, same script before/after: redraw after tapping a ship ~224 -> ~167 ms; plain redraw
  ~65 -> ~44 ms; select/deselect toggling ~134 -> ~123 ms (the `battle-dock` body class still
  restyles the page once). Forced style passes per tap: 3 (one of ~1,500 elements) -> 2 (~300 each).
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new check at 393x660: after selecting, switching,
  moving and deselecting, the board is drawn at the size a live measure gives, its bottom stays
  above the dock, a plain redraw doesn't measure the page, and the kept ready list equals a fresh
  one), full-game test, board-patch check (all 12 scenarios). Ad-hoc: drawn vs live tile size over
  16 steps at 393x852 and 393x660 identical to the old build; before/after screenshots of the
  battle dock and attack card at both sizes match apart from the water animation.

## 2026-12-10 22:05 UTC: ship pictures lie flat on cards, opaque guide header, guide folds with its cards
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes. The open list is
  mostly real-iPhone checks and priority-3 follow-ups, so this run took the unit guide / shipyard
  card items (ship icons ~8 px wide; guide contents vanish when it folds) plus one problem found on
  a 393x660 screenshot (cards scrolled under the open guide's sticky header showed through it).
- Changes (no rule changes): `createCardUnitIcon` / `LONG_HULL_TYPES` (`00-core.js`), used by the
  guide (`20-log-and-reference.js`) and shipyard keys (`17c-build-keys.js`); new
  `13f-card-icons.css` (hull pictures rotated 90 degrees, sized by ship; opaque peek bar on phones;
  `visibility` delayed 260 ms on fold, no delay with reduced motion).
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; the unit sheet check now asserts frigate and carrier
  pictures lie flat, frigate >= 36 px long, carrier longer, F-35 upright, the peek bar is opaque
  over scrolled cards, cards visible right after a fold starts and hidden after; the shipyard check
  asserts the destroyer key's picture lies flat >= 34 px), full-game test, board-patch check.
  Screenshots at 393x852 (shipyard ships), 393x660 (guide open, scrolled, mid-fold, folded) and
  852x393 landscape (guide scrolled under its header).

## 2026-12-10 19:50 UTC: computer skill levels 1 to 5, one per computer fleet (owner's request, not an hourly run)
- Asked for by Matt in a live session: levels 1 to 5 chosen for each computer fleet, the old Easy,
  Medium and Hard becoming 1, 2 and 3 unchanged, and two new levels above them, 5 stronger than 4.
  CPU strategy is normally the owner's call; this change is that call.
- Changes: `settings.cpuLevels` / `state.cpuLevels` by seat (client `02-game-settings.js`,
  `03-maps.js`, `06-game-state.js`; server `roomManager.ts`, `shared/types.ts`); a seat without a
  level uses the game-wide `cpuDifficulty`, so saved games, missions and rooms from before load as
  they were. The lobby's three "Computer skill" pills became a row of five keys for each computer
  fleet (`04-modes-and-storage.js`, `22f-lobby.js`, `10-lobby.css`); the start bar reads "vs Computer
  (levels 1 · 4 · 5)"; names read "Gray (CPU Brutal)" / "(CPU Merciless)", online seats "CPU Brutal".
  The Tactician medal needs every computer fleet at level 3 or above.
- Levels 4 and 5 (`15e-cpu-elite.js`): start from the Hard CPU's score, play the best candidates
  out on a copy of the board, and judge what is left afloat and the best volley the enemy could
  fire back next turn (each enemy unit taking the target that hurts most, escorts respected). Level
  5 plays out many more candidates, its own Tomahawks, torpedoes and Harpoons, and counts the
  enemy's loaded missiles; level 4 uses a lighter version with a little randomness. Same fleets as
  Hard, no extra resources, and nothing a player couldn't see. World map and zombie fleets: Hard's play.
- Measured with the new `tests/e2e/level-bench.mjs` (Carrier Hunt, Island Chain and Open Ocean,
  seats alternating, 40-turn cap; a game with no winner counts for whoever holds more). Final
  settings: level 5 v 4, 200 games: 75 wins, 51 losses, ahead in 124. Level 4 v 3, 100 games: 35
  wins, 25 losses. Level 5 v 3, 100 games: 35 wins, 23 losses (earlier runs of near-identical
  settings: 43-21, 46-21, 44-23). Results swing about 6 games per 100; the first 16-game runs
  were misleading (10-1, then 2-5 for the same code).
- Tried and dropped, each over 100 games: assuming the enemy focuses all fire on one ship (56
  ahead v 65 without); valuing this turn's remaining shots (50 v 64); pressing when ahead (37-22
  and 30-26 v 43-21); holding fire on losing trades (25-37 against level 4); closing the range
  before firing (28-27 against level 4); buying more planes, submarines, helicopters or torpedoes
  than Hard does (all level or worse). Hard's fleet mix is already well tuned.
- Thinking time on a desktop: 10 to 20 ms a choice on average for level 5, 250 ms at worst.
- Verified: build, client syntax check, typecheck, server tests (221 pass; new
  `cpu-levels.test.ts`), UI smoke ("All UI checks passed."; new check at 393x852: a row of five
  keys only for computer fleets, taps set each level, the game plays each seat at its level, old
  games map to 1, 2, 3), full-game test (now taps the level 1 key), board-patch check, and the soak
  with `LEVELS=5,4,5,4` across all 48 scenarios ("No stalls or errors.").

## 2026-12-07 18:40 UTC: pressed keys on iPhone, two-line toasts, a unit guide that follows the finger, launch screens
- Run note: even hour (Naval Warfare); no Naval commits in the last 90 minutes without the
  `Hourly-Plan: run` trailer. Took the micro-interactions item whole (pressed states, sheet
  drags, toast stacking) and the home-screen item's launch screens, plus a stale-square ordering
  bug the board-patch check turned up (2 of 4 runs failed on it before the fix).
- Found: a key-press audit (forcing :active through DevTools on every visible key) showed all
  buttons have a pressed look but the MJ Games tabs and the unit guide's peek bar don't; on iOS
  none of it shows without a touch listener. Three toasts in a row left only the last on screen.
- Changes (no rule changes): `22q-key-press.js` (passive touchstart listener, `.nw-pressed` held
  >= 110 ms, released on scroll-away / cancel), `.nw-pressed` added beside every `:active` rule;
  toast "earlier" line (`06b-connection-status.js`, `06c-connection-status.css`); unit guide drag
  that follows the finger with flick detection (`18a-unit-sheet.js`, `06-phone.css`), picker sheet
  flick; `tools/build_splash.mjs` + 12 launch screens + links in `index.html`, excluded from the
  offline bundle (`server/index.ts`); vet pennant inserted before last-stand fire (`12d`).
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new check at 393x660: End Phase presses under a
  touch and lets go on cancel, a quick tap on More stays pressed briefly then clears, two toasts
  show both lines without reaching the board, the guide follows a 160 px drag and settles open,
  a flick down folds it), full-game test, board-patch check (3 passes after the fix). Screenshots
  at 393x852 and 393x660: two-line toast, pressed End Phase, guide mid-drag, the launch screen.

## 2026-12-07 17:20 UTC: zoom keys beside the board, arrow keys on the board, unit guide labels
- Run note: even hour (Naval Warfare). The last Naval commits (15:16, 16:17) carry the
  `Hourly-Plan: run` trailer; a Mud, Steel, and Glory commit at 15:31 UTC doesn't (another session).
  Took the board screen: the board-on-a-phone follow-up (zoom keys on the squares of short phones)
  and accessibility part 3 (arrow keys; shipyard and unit guide for screen readers), plus two
  problems seen on screenshots (zoom keys floating over the pulled-up unit guide; "Started SEAL TEAM
  SIX." toast) and one found in the guide's accessibility tree (submarine and infantry listed as
  "Surface unit").
- Changes (no rule changes): zoom / threat keys in the right margin at 393x660 and 320x568, hidden
  while the unit guide is up; arrow keys / Home / End between board keys, focus restored after a
  redraw (keyboard only, never on touch); guide unit names as headings, "Move: 4" read as one, kinds
  Surface ship / Submarine / Infantry / Aircraft; shipyard group headings; new-battle toast wording.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new check: arrow keys reach the cruiser and the
  battleship, stop at the edge, reach a "move here" square, and focus returns after the move; board
  labels check now also asserts the keys stand beside the board at 393x660; unit sheet check asserts
  the keys hide and the guide's headings / "Move: n" / no "Surface unit"), full-game test at 393x852
  and 393x660, board-patch check. Screenshots at 393x852, 393x660 (with a selected destroyer) and
  320x568.

## 2026-12-07 16:15 UTC: readable board labels, one row of player cards for four fleets, zoom keys off the board
- Run note: odd hour (Mud, Steel, and Glory), but a Mud, Steel, and Glory commit at 15:31 UTC had
  no `Hourly-Plan: run` trailer (another session working on it), so this run did Naval Warfare
  (its last commit, 15:16, carries the trailer). The open list is priority-3 follow-ups and
  performance part 3; a profile of a 40-unit redraw (4x CPU slowdown: ~25 ms board, of which
  ~7 ms is the forced layout in `computeBoardMetrics` and ~11 ms building squares) didn't show a
  safe big win for one run, so this run took problems seen on screenshots at 393x852 and 393x660.
- Problems and changes (no rule changes): (1) square labels 5-6 px and low contrast on phone
  boards -> 7-8.5 px bold on a dark or team pill, "Yard"/"Flag" alone on small squares;
  (2) four fleets at 393x660: two rows of player cards left 20 px squares -> one row of cards,
  24 px squares (board ~245 -> ~285 px); (3) zoom / threat keys on the board's top-right squares
  -> in a row in the gap above the board when there is one; (4) found by the full-game test (also
  failing on main, 2 of 8 runs): after "View board" the finished board could stay oversized
  under the unit guide at 393x660 -> refit when the report closes; (5) board-patch check found a
  kept square ordering a damaged veteran's smoke after its pennant -> fixed.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed.", with a new check: label sizes and clipping at
  393x660 and 393x852, four cards in one row of equal height, zoom keys clear of the board, 4-fleet
  squares >= 23 px at 393x660), full-game test at 393x852, 852x393 and 393x660 (8 of 8 passes at
  393x660 after the fix, against 6 of 8 on main; new assertion: the finished board ends above
  the unit guide), board-patch check (one failure on the smoke/pennant order before the fix,
  passing twice after). Before/after screenshots at 393x852 and 393x660 (2 and 4 fleets, a
  selected destroyer) and 852x393.

## 2026-12-07 14:40 UTC: the board redraws only what changed; unit cards on the finished board
- Run note: even hour (Naval Warfare); no other session's Naval commits in the last 90 minutes
  (Mud, Steel, and Glory had two at 13:54-13:56 without the trailer). Took the one priority-2 item,
  performance part 2 (square-by-square board updates), which earlier runs held back until there
  was a stale-square test, so this run built that test first; plus the finished-board follow-up
  (tapping a unit did nothing).
- Change: `renderBoard` still builds each square off-screen, then `patchBoardRows` keeps any square
  whose markup is unchanged and swaps in only the changed ones; square and unit-key click handlers
  are bound through `bindBoardClick` so a kept element runs the new handler. World-map boards
  rebuild whole as before. Fixes found by the new test: `decorateDamagedUnits` (12) appended a
  second smoke and never removed the damaged look from a repaired ship; `applyLastStand` (12d)
  never removed its fire; ended wakes/hit flashes on kept squares (`syncBoardEffectLayers` after
  each redraw). Finished board: `inspectFinishedBoardUnit` shows any unit's card (kind `final`:
  "Gray · afloat"), a stack cycles through its units, open water closes it. No rule changes.
- Measured (4-player Hard CPU game, 41 units, 393x852, 4x CPU slowdown, median of 40): board
  redraw 52-54 -> 29-35 ms; whole-screen redraw 66-77 -> 26-54 ms; select/deselect a ship
  82-93 -> 56-75 ms. Unthrottled desktop: 9-10 -> 5-6 ms.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; one run with four other browser tests alongside
  failed the unit-list sheet check mid-animation, passed alone), full-game test at 393x852,
  393x660 and 852x393 with a new step (tap a unit on the finished board: card shows, result card
  stays, card doesn't cover the board, open water closes it). New `tests/e2e/board-patch.mjs`:
  12 games (carrier, 4-player fog and Hard, storm, flag, hill, arctic, harbor, zombie, gauntlet,
  domination on the strait, world map), about 1,300 redraws in all compared with a full rebuild,
  real taps on kept squares; it fails on a deliberately broken patch (stale move highlights).
  One unexplained stale stacked square (Harbor Town, F2) showed once under heavy parallel load
  and not in 24 runs since; noted in the backlog. Screenshots at 393x852 and 393x660 (select,
  move, re-tap on the moved ship; finished board with a unit card).

## 2026-12-07 12:40 UTC: the finished board as an end screen, readable fleet table in the report
- Run note: even hour (Naval Warfare); no other session's Naval commits in the last 90 minutes
  (Mud, Steel, and Glory had two at 11:50-11:55 without the trailer). The open list is priority-3
  follow-ups plus performance part 2 (still waiting on a stale-square test harness), so this run
  took problems found on screenshots of a whole game (lobby to report) at 393x852 and 393x660,
  then checked 852x393, 834x1194, 1024x768 and 1280x800.
- Problems: (1) after "View board", the win card floated over the top of the screen: it covered
  the player cards in portrait and the board's top rows in landscape (with the zoom key drawn
  over it), overlapped the unit guide on a desktop ("Play again" on two lines), and the dock
  still showed a dead "End Phase" and "More"; there was no way back to the report; (2) the
  report's fleet table wrapped "Gray (CPU Easy) 🏆" over three lines beside the numbers.
- Change: `#winner-box` now sits in `.actions-grid` (index.html) and, with `body.game-over` set
  by `renderGame`, replaces the dock's keys on every layout (`13e-game-over.css`; the old fixed
  `#winner-box` rules removed from 02/06/08 CSS). The card shows the battle's length and a new
  Report key (shown once this game's report exists; `syncWinnerReportButton` /
  `forgetEndOfGameReport` in `22d-premium-progress.js`). Board fit and the unit guide already
  measure the dock, so the board grows into the freed space. Fleet table: `renderEndTableName`
  (seat name, bracketed part as a small second line, trophy beside), name column takes the rest
  of the width and shortens with … . Fade-in respects reduced motion. No rule changes.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."), full-game test at 393x852, 393x660 and 852x393
  with a new step (result card in the dock, End Phase and More gone, card overlaps neither the
  board nor a player card, Report reopens the report; fails on the old code). Before/after
  screenshots at 393x852, 393x660, 852x393, 834x1194, 1024x768 and 1280x800; fleet table at 320
  and 393 px.

## 2026-12-07 10:40 UTC: steady board when you select a ship, unit list as a sheet, readable shipyard keys
- Run note: even hour (Naval Warfare); no other session's Naval commits in the last 90 minutes
  (Mud, Steel, and Glory had one at 09:51 without the trailer). Took the unit list follow-up from
  the backlog, plus two problems found on screenshots at 393x852 and 393x660.
- Problems: (1) tapping a ship moved the board three times in ~0.7 s (shrink, jump up as the
  player cards folded, grow and re-centre), deselecting twice; at 393x660 the orders panel and the
  board fed back on each other every ~300 ms down to the smallest squares; in the first seconds
  of a turn the "Now acting" card and any toast lay over the board once it moved up; (2) the unit
  list covered the square you tapped; (3) shipyard keys: dim icon, "COST: 4", no stats, no reason
  when greyed out; in the landscape rail two keys a row broke names mid-word.
- Change: `applyBattleDockMode` (18d) runs in `renderGame` before the board is drawn;
  `getPhoneDockTop` (22h) budgets the battle dock's orders panel by its content (capped at 30% of
  the screen, min 150 px) and places the unit guide strip from the keys, and the strip's settled
  height; battle-dock centring uses the full strip height; toasts sit over the unit guide strip in
  the battle dock (06b); the turn callout holds while it's open (22j). New `17b-picker-sheet.js`
  (sheet placement, spotlight, drag to close, follows the square if the board settles) and
  `17c-build-keys.js` (key contents); CSS in new `13d-picker-sheet.css`. No rule changes.
- Measured (frame-by-frame board position after a tap, 2-player local game): select 3 moves ->
  1 (852 and 660), deselect 2 -> 1; board at 393x660 with a ship selected 244 -> 255 px.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new checks: the sheet stops short of a high and a
  low square, the spotlight sits on it, a drag closes it, picking still works, desktop keeps the
  dialog; select/deselect move the board once and a toast and the callout stay off it (both fail
  on the old code); shipyard keys show cost, stats and "Need N more"), full-game test (393x852).
  Before/after screenshots at 393x852, 393x660, 852x393 and 1280x800.

## 2026-12-07 08:40 UTC: stacks and convoys in plain words (unit list, convoy card and orders)
- Run note: even hour (Naval Warfare); no other session's Naval commits in the last 90 minutes
  (Mud, Steel, and Glory had one at 07:58 without the trailer). The open list is priority-3
  follow-ups plus performance part 2 (square-by-square board patching: about a dozen decorators
  rework the squares after each redraw, too risky to ship unattended without a stale-square test
  harness first). So this run took problems found on screenshots at 393x852 and 393x660 on the
  first screen of every game: the shipyard square's unit list and the convoy it offers.
- Problems: (1) unit list rows: 28 px icons, "FORD-CLASS AIRCRAFT CARRIER · USS FRANKLIN D.
  ROOSEVELT" wrapped over three uppercase lines; at 393x660 only two and a half units fit;
  (2) group keys in jargon ("Move as Convoy (3 surface + 0 air)"), nothing about how far the group
  goes, and a disabled key's reason only in a `title` (invisible on a phone: the tap did nothing);
  (3) a selected convoy got a card reading "Convoy · 3 units · 10 HP total" over ~60 px of empty
  space, and no orders panel: nothing said it moves at the slowest ship's pace or what's in it.
- Change: new `17a-stack-groups.js` (group wording and pace from `getMovementAllowance`, the
  rule `findReachableTiles` already uses; picker rows; `renderConvoyConsole`). `openStackPicker`
  uses them (same orders, same enable rules, reasons now on the key). `renderUnitSheet` convoy
  branch: Move / HP / In reach / Units stats. `renderCommandConsole` shows the convoy panel when a
  group is selected; tapping a member selects it alone (`selectUnitFromConsole`). CSS in
  `11-mechanical.css` and `07b-command-console.css`. No rule changes.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new check: the group key's pace line, three rows,
  the convoy panel lists three ships under the board, a member tap selects that ship alone, a
  blocked key shows its reason), full-game test (393x852). Before/after screenshots of the unit
  list and the convoy at 393x852 and 393x660, plus 1280x800 and a 852x393 landscape phone.

## 2026-12-07 06:40 UTC: smoother big battles (fewer board redraws, cheaper board shifts)
- Run note: even hour (Naval Warfare); no other session's commits on it in the last 90 minutes.
  The open list is mostly priority-3 follow-ups, so this run took the one priority-2 item.
- Problem (backlog: performance [2]): profiled a 4-player Hard CPU game (30-42 units, 393x852,
  Chrome tracing and a sampling profile): (1) half of all full board redraws during a computer
  turn (164 of about 310 in 20 s) re-drew the same state just to add or remove a hit flash, wake
  trail or jet flare, and every one rebuilt all the squares and restarted any flash still
  playing; (2) the board's portrait centring offset was a custom property on its frame, which
  every square inherits, so each shift of the board (the turn banner swapping for the "Now
  acting" card, about twice a turn per fleet) restyled the whole board; (3) every phase banner
  pulse forced a reflow mid-redraw.
- Change: `11-board-effects.js`: `requestEffectRender` now runs `syncBoardEffectLayers` on the
  next frame (adds and removes the effect layers on just their squares and units; same stacking
  as a full redraw), with `createTileMoveEffect`, `createTileHitEffect`, `createJetFlare` shared
  with `19-board-render.js`. `22h-board-fit.js`: the offset is the board's own margin-top (the
  CSS var rule in `06-phone.css` removed); `22b-premium-turn.js` leaves that margin alone on
  portrait phones (it uses the same margin for the desktop banner push). `22-premium-core.js`:
  `pulseElement` reflows only to restart a pulse that's still playing. No rule changes.
- Measured (15 s traces, desktop Chrome, same game setup): board redraws 297 -> about 150; the
  restyle after a board shift about 6.5 ms -> 1.5 ms. Left for part 2 (in the backlog):
  square-by-square board patching, CPU decision time, one fewer forced layout per redraw.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."; new check: wake trails and hit flashes appear and
  clear with no board redraw, survive a full redraw, sit under the square labels, and the board
  stays centred with the offset on the board), full-game test (393x852). Before/after
  screenshots at 393x852 and 393x660 with a wake, a hit and a sinking flash playing: identical,
  board position unchanged.

## 2026-12-07 04:40 UTC: their-turn replay in order with shooters, enemy reach per ship
- Run note: even hour (Naval Warfare). The 03:49 Naval commit carries `Hourly-Plan: run` (its
  trailer sits in its own paragraph, so `%(trailers)` misses it; this run's commits keep the
  trailer in the attribution block so git parses it).
- Problem (backlog: replay follow-ups [3], threat overlay follow-ups [3]; both board overlays):
  (1) the their-turn replay played every move, then every arrival, then every hit, so a ship
  that fired and then sailed away showed the move before the shot, and a hit showed only on its
  target, with no hint who fired; (2) the enemy-reach overlay painted every square any visible
  enemy reached, whatever ship you were thinking of moving: around a submarine the cruiser's
  anti-air reach showed red; and nothing said how many guns covered your own ships.
- Change: `22p-turn-replay.js`: snapshots keep the log length; the raw engine lines since then
  (moves, attacks, torpedo and Tomahawk hits, losses, build phase) order the board-diff steps and
  name each hit's or loss's shooter, placed where it stood when it fired; a dotted tracer and a
  ring on the shooter, a spark that travels (not with reduced motion), shot steps 1.4 s.
  `13c-turn-replay.css`. `22k-threat-overlay.js`: with your ship or convoy selected the counts
  come from `getMostExposedThreats` (the move badges' rule); key label and toast name the ship;
  a count on squares your ships sit on. `11-mechanical.css`. Tests: smoke checks the replay's
  order, shooter text and tracer, and a new check that a submarine sees no cruiser reach while a
  destroyer does; `ONLY=<text>` runs a subset of the smoke checks. No rule changes.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."), full-game test (393x852). Screenshots at
  393x852 of the replay's first step (tracer from the frigate's starting square) and its loss
  step, the overlay for a selected destroyer, and the own-ship count at 393x852 and 393x660.

## 2026-12-07 03:40 UTC: match history on the profile, a fixed profile header
- Run note: odd hour (Mud, Steel, and Glory's turn), but that game had a commit at 03:08 without
  the `Hourly-Plan: run` trailer (another session on it), so this run did Naval Warfare.
- Problem (backlog: match history [3, hourly plan]; found while checking it): (1) the profile's
  "Recent battles" showed eight plain rows (mode vs opponent, turns, kills): no map, no date, no
  length in minutes, and a finished battle's report was gone for good once closed; (2) the whole
  profile card scrolled, so with the history open Close and the callsign went off the top;
  (3) the Victory hero's small lines were white at 85% opacity on the brightest part of the gold.
- Change: `22d-premium-progress.js`: the end-of-game report is built from plain data
  (`buildEndReportData`, names and colours copied) and drawn by `renderEndReportCard`; the data is
  stored with the recorded game (the 20 most recent keep theirs, `saveProfile` in
  `22-premium-core.js`), and the history rows (`renderBattleHistory`) open it again
  (`showArchivedEndReport`, keys "‹ History" and Close, back to the list with the row focused).
  Map name from the local game's settings (missions and Harbor Town too; online rooms show none).
  `09-premium.css`, `11-mechanical.css`: row layout, the profile header fixed above a scrolling
  body (heights over 480 px), the hero casing. Live end-of-game report unchanged otherwise.
  No rule changes.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed."), full-game test at 393x852 and 393x660 (new step:
  the finished battle shows in the profile history with its map "Open Ocean", opens its report
  with the same headline, chart and fleet rows, History returns with the row focused).
  Before/after screenshots of the profile and an archived report at 393x852, 393x660, 852x393 and
  1280x800, no page errors.

## 2026-12-07 02:40 UTC: their-turn replay, the welcome card on the start screen
- Run note: even hour (Naval Warfare). Mud, Steel, and Glory also had commits in the last 90
  minutes without the trailer (another session on it), so no switch was possible anyway.
- Problem (backlog: opponent turn replay [2], first-run follow-ups [2]): (1) when an online turn
  came back to you, the board simply showed the new positions: nothing said which enemy ships had
  moved, from where, or what hit your fleet beyond the briefing's "Lost 1: Frigate", and after
  reopening the app the briefing couldn't even say that (it only remembered within one visit);
  vs the computer, its moves flash by and can't be watched again; (2) a brand-new player landed on
  the sign-in screen with no welcome until they found Play Locally.
- Change: new `22p-turn-replay.js` snapshots the board (as you could see it) when each of your
  turns ends, kept per game in localStorage, diffs it against the board when your turn returns
  and plays the steps on a board overlay with a bar over the turn banner (Skip, then Again/Done).
  Online turns you didn't watch replay by themselves before the briefing (`deferUntilTurnReplayEnds`
  holds the briefing; tips and the "Now acting" callout wait); the briefing and the match log get
  a Replay key otherwise. New `13c-turn-replay.css`. `22b-premium-turn.js`: the welcome card also
  shows on the login screen. No rule changes.
- Verified (packages installed, full list): build, client syntax check, typecheck, server tests
  (217 pass), UI smoke ("All UI checks passed.", 21 checks; new: an online turn played while away
  replays by itself after a reload, the bar doesn't touch the board, Skip hands over to the
  briefing's Replay key, a board tap ends it, the log key counts 3 events), full-game test at
  393x852 and 393x660 (now starts with the welcome card on the start screen). Screenshots of the
  replay at 393x852, 393x660, 852x393, 932x430, 820x1180 and 1280x800 (reduced motion too) and of
  the welcome on the login screen at 393x852, 393x660 and 852x393.

## 2026-12-07 01:40 UTC: a band under the board on portrait tablets, a short zoomed-in banner
- Run note: odd hour (Mud, Steel, and Glory's turn), but that game had two commits in the last
  90 minutes without the `Hourly-Plan: run` trailer (another session working on it), so this run
  did Naval Warfare.
- Problem (backlog: portrait tablets part 2, zoomed-in board on tablets/desktops, the first-run
  item's portrait-tablet coach check; seen at 820x1180, 768x1024 and 1024x1366 (isMobile, touch),
  1180x820 and 1440x1000): (1) on upright tablets a selected ship's orders panel (560x420) covered
  the board's lower right rows, the shipyard menu and first-run tips sat on its edges, and the
  unit guide made the page ~7000 px tall; (2) the turn banner between the player cards was ~220 px
  tall (its goal column squeezed the hint to ~40 px) and in four-player games hid the 3rd and 4th
  cards, whose phase chips also overlapped at 768 px; (3) zoomed in on any tablet or desktop the
  banner shrank to 300 px beside the board, ~250 px tall, half off the left edge, under the
  overview map.
- Change: new `22o-tall-layout.js` (not phone, not the wide side column, taller than wide): a band
  about 30% of the screen under the board (`getTallBoardHeightCap`, used by `computeBoardMetrics`;
  re-sizes once if the banner moves the board); new `13b-tall-layout.css` puts the orders panel and
  keys on the band's right and the guide, shipyard menu, tips and coach card on its left, compacts
  the first player's column (room label and Log on one row; `positionPhaseBannerInRail` makes the
  board clear it), spaces four player cards evenly and moves the banner under them.
  `09-premium.css`: the banner's goal takes its own row at 721-1000 px; zoomed in, the frame wraps
  so the banner gets its own line (no transform, no shrinking) between the overview map and the
  zoom keys. Phones and the wide side column are unchanged. No rule changes.
- Verified (packages installed this run, so the full list ran): build, client syntax check,
  typecheck, server tests (217 pass), UI smoke ("All UI checks passed.", 20 checks; two new:
  portrait-tablet band at 820x1180 and 768x1024 four players, zoomed banner at 1180x820 and
  820x1180), full-game test (passed). Before/after screenshots at 820x1180, 768x1024 and
  1024x1366 (ship selected, four-player build phase, guided game) and zoomed at 820x1180,
  1180x820 and 1440x1000; phones at 393x852 and 393x660 measured identical before and after.

## 2026-12-07 00:40 UTC: a side column on wide screens, the whole board on landscape phones
- Problem (backlog: iPad / tablet layout, landscape phone layout part 2, the first-run item's
  desktop coach; seen at 1180x820 and 820x1180 (isMobile, touch), 1280x800, 1366x1024,
  1440x1000, 1920x1080, 852x393 and 932x430): (1) on every tablet-held-sideways and desktop size,
  selecting a ship opened its orders panel (560 px wide) over the board's right columns, a third
  of the board at 1180x820; (2) the unit guide sat below the board and made the page ~6000 px
  tall; (3) in four-player games the turn banner hid the 3rd and 4th player cards; (4) the
  shipyard menu, first-run tips and the guided game's coach card also sat on the board's edges;
  (5) landscape phones drew the board 1.2x the screen height, so its bottom rows needed a scroll.
- Change: new `22n-wide-layout.js` (width >= 960 and >= height, not phone): plans a right-hand
  column (248-360 px), moves the board left only as far as needed (still centred when there's
  room) and narrows it rather than letting the column cover it (`getWideBoardWidthCap`, used by
  `computeBoardMetrics`); new `13-wide-layout.css` puts the orders panel and keys, the unit
  guide (its own scrolling box between the player cards and the keys), the shipyard menu,
  tips and the coach card in the column, stacks players 3 and 4 under player 2, centres the turn
  banner and "Now acting" callout on the board, and lets the radar switch's captions wrap.
  `18-hud.js`: landscape phones fit the board to the screen height (minus safe areas);
  `getSafeAreaInsets` now also reports top/bottom. Two new UI smoke checks (no overlaps and no
  page scroll at 1180x820 and 1440x1000 with a ship selected; four-player build phase; landscape
  board fits). Portrait phones and portrait tablets are unchanged. No rule changes.
- Verified (client-only mode: no node_modules and no network for installs, so the typecheck and
  server tests were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build,
  client syntax check, UI smoke ("All UI checks passed.", 18 checks), full-game test (passed).
  Before/after screenshots at all the sizes above, with a ship selected, in the build phase
  (2 and 4 players), the guided game and zoomed in; world map at 852x393 and 1180x820.
  Found and logged, not fixed: portrait tablets (orders panel over the lower rows) and the tall,
  half-off turn banner when zoomed in on a desktop (both existed before).

## 2026-12-06 22:40 UTC: the match log in plain words, a paused board while reconnecting
- Problem (backlog: copy voice, connection states part 3; seen at 393x852 and 393x660, isMobile,
  touch): (1) the match log mixed reworded lines with raw engine text: "Gray (CPU Hard)'s MH-60R
  Seahawk", "Gray (CPU Hard) destroyer hit Black carrier with a Tomahawk", "from stealth_bomber",
  "destroyer p1-destroyer-0", squares as "5,10" or "(5, 10)" while the board says "F11", and
  "Player pirate pirate attacks …"; (2) in an online game that lost its connection the board
  looked live, taps silently did nothing, and right after the browser went offline (before the
  socket noticed) moves were still accepted.
- Change: `07-session-and-lobby.js` `formatLogEntries` rewritten: a few whole-line patterns
  (moves, attacks, damage, counterattacks, losses, builds) and a general rewording pass for the
  rest (fleet names without the CPU tag, unit labels with "a/an", internal ids, board squares,
  pirates, mode banners). `22c-premium-info.js` no longer turns "P1" into a fleet name in the
  log (it is a square now). `06b-connection-status.js` `syncLinkDownBoard` /
  `nudgeLinkDownBanner`, `canInteract` also waits while `connectionWasLost`, styles in
  `06c-connection-status.css`. Player cards keep "Gray (CPU Easy)" ("Computer" wraps at 320 px).
  Two new UI smoke checks (log wording; pause, tap, reconnect). Raw log lines in the game state
  are unchanged, so the server and saved games are untouched. No rule changes.
- Verified (client-only mode: no node_modules and no network for installs, so the typecheck and
  server tests were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build,
  client syntax check, UI smoke ("All UI checks passed.", 16 checks), full-game test at 393x852
  and 393x660 (passed). 308 distinct log lines from CPU games in all nine modes reworded and read
  through. Screenshots: the log sheet at 393x852; the paused board, its status line and the
  reconnect at 393x852 and 393x660.

## 2026-12-06 20:40 UTC: sound, one switch for vibration, a grouped Settings sheet
- Problem (backlog: sound, haptics, settings screen; seen at 393x852, 393x660, 852x393 and
  1280x800, isMobile, touch): the game had no sound at all; vibration fired from 14 places with no
  setting and ignored reduced motion (and never worked on iPhones, which lack
  `navigator.vibrate`); the Settings sheet was a stack of full-width keys, a "Preferences" card
  and a "Report Log" with no grouping.
- Change: new `22m-feedback.js`: Web Audio cues (20, synthesised, no files), `playSound` with
  per-cue throttle and a voice cap, `buzz` (vibrate, or a hidden switch-control tap on iOS Safari),
  launch and impact sounds per shot from `triggerProjectileAnimations`, sinking from
  `triggerHitEffects`, moves / builds / phases / your turn / result from `onPremiumStateChange`.
  Prefs `sound` (off) and `haptics` (on) in `22-premium-core.js`. Settings sheet regrouped (Game,
  Sound & feel, Play, Match log), styles in `11-mechanical.css`. New UI smoke check (group order,
  the sound switch, sample and shot cues played, vibration on a shot and none with reduced motion).
  No rule changes.
- Verified (client-only mode: no node_modules and no network for installs, so the typecheck and
  server tests were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build, client
  syntax check, UI smoke ("All UI checks passed.", 14 checks), full-game test at 393x852 and
  393x660 (passed). Every cue rendered offline for errors and levels. Screenshots before/after of
  the Settings sheet at all four sizes; log-only mode still shows just the log. Not checkable here:
  real audio on an iPhone and the iOS haptic tap.

## 2026-12-06 18:40 UTC: tips off the board, a battle-dock key row that fits, one voice for toasts
- Problem (backlog: first-run tip over the board, shipyard keys dimmed, copy voice; seen at
  393x852, 393x660 and 320x568, isMobile, touch, `?premium=1`): (1) the "Changed your mind?" tip
  sat over the bottom third (852) to half (660) of the board until dismissed; (2) found while
  checking it: with a unit selected after a move, the battle dock squeezed six keys into one
  row at 393 px, cutting "DESELECT" and "END PHASE" and leaving 34 px keys; (3) the "dimmed"
  shipyard keys; (4) toasts mixed player wording with the engine's developer wording, and the
  leave key had three names.
- Change: `22b-premium-turn.js` `placeTipBubble` picks the bottom slot, the top slot or a compact
  tip by measuring against the board, re-placed after render, after the board's glide and on
  scroll; `.pm-tip-compact` in `11-mechanical.css`. `18d-battle-dock.js`
  `syncBattleDockKeyRows` + `06-phone.css` `.dock-two-rows`. Shipyard: the 160 ms open fade, no
  code change. `07-session-and-lobby.js` `toPlayerVoice` (20 engine/server refusals reworded,
  everything else unchanged), CPU-error and "Room ready." toasts, "Lobby" labels in
  `index.html` and `01-reference-and-setup.js`. Three new UI smoke checks (tip vs board in action
  and build phase at 393x660, battle dock rows and labels, toast voice); the first two fail on
  the old code. Full-game test waits out the shipyard fade and checks a buy doesn't replay it.
  No rule changes.
- Verified (client-only mode: no node_modules and no network for installs, so the typecheck and
  server tests were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build,
  client syntax check, UI smoke ("All UI checks passed.", 13 checks), full-game test at 393x852
  and 393x660 (passed). Screenshots before/after: action phase with the tip (now at the top,
  board clear) at 852, 660 and 320x568; build phase; battle dock with six keys at 852.

## 2026-12-06 16:40 UTC: signed-in lobby boot fix, dialogs inert, board names for VoiceOver
- Problem (backlog: accessibility part 2, lobby light-theme audit; seen at 393x852 and 393x660,
  isMobile, touch): (1) auditing the signed-in lobby (with `/session`, `/rooms`, `/my-games`
  stubbed) showed a real bug: a returning signed-in player with any saved game saw "Couldn't load
  open rooms right now." and no Your Games panel on first load, because `restoreSession` draws
  the lists during boot, before `MODE_INFO` (22c) exists; (2) with a dialog open, VoiceOver could
  still swipe onto the lobby or board behind it; (3) the board's unit keys never said whose they
  were or where, and empty squares you could move to weren't reachable by keyboard or named.
- Change: `07-session-and-lobby.js` `readLateBinding` (mode name and card art fall back during
  boot); `22f-lobby.js` redraws the lists once the art exists. `22i-modal-focus.js`: siblings of
  the top dialog and of its ancestors become `inert` (toast, connection and status lines exempt),
  released on close or when another dialog takes over. New `22l-board-a11y.js` (called from
  `applyEngagementLayers`): board `role="group"` with a size label, unit key labels ("F2, Black
  (yours): USS Laffey (Destroyer) · HP 2 of 2 · Ready · selected"), actionable empty squares get
  `role="button"`, `tabindex=0`, "B2: move here" etc., and Enter/Space taps them;
  `11-mechanical.css` inset focus ring. Lobby colour audit found no light leftovers. Two new UI
  smoke checks (signed-in boot lists; inert + labels + Enter moves a ship); the boot check fails
  on the old code. No rule changes.
- Verified (client-only mode: `npm ci` failed without network, so the typecheck and server tests
  were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build, client syntax check,
  UI smoke ("All UI checks passed.", 10 checks), full-game test at 393x852 and 393x660 (passed).
  Screenshots: signed-in lobby before (error card, no Your Games) and after (Your Games with art,
  open room listed), welcome card, game board and end report at both sizes (unchanged visually).

## 2026-12-06 14:40 UTC: full-game phone test, and what it turned up
- Problem (backlog: full-game regression test, end-report hero, Reminders tile; seen at 393x852
  and 393x660, isMobile, touch, `?premium=1`): nothing checked a whole game the way a phone
  player plays it. Writing that test turned up: (1) in the build phase the first-run tip ("Changed
  your mind?", then "Build phase") sat over the shipyard keys, so the first purchase needed the
  tip dismissed first; (2) a tip left open stayed on the finished board after the report;
  (3) signed out, the report's third key said "Lobby" but led to the start screen (the board's
  own key already says "Main menu"); (4) the hero of a battle that doesn't count for you was the
  old navy gradient; (5) the Reminders tile's "Not here" / "Blocked" states were dimmed keys that
  did nothing when tapped.
- Change: new `tests/e2e/full-game.mjs` (login -> Play Locally -> welcome card -> Open Ocean vs
  easy computer -> Next ready + tap a square to move -> End Phase -> buy in the shipyard -> End
  Turn -> ends each phase, tapping Got it / To battle, until the computer wins -> Defeat report
  -> View board -> Main menu -> lobby; no page errors, no sideways scroll; SIZE= for other
  phones); added to CLAUDE.md. `22b-premium-turn.js`: `placeTipBubble` puts the tip at the top
  (`.pm-tip-top`) in phone portrait while the build menu shows; tips are dropped once there's a
  winner. `22d-premium-progress.js`: the report hides any tip, and its exit key follows
  `getExitScreen()` ("Lobby" / "Main menu"). `11-mechanical.css`: gunmetal/brass neutral hero,
  `.pm-tip-top`. `07b-turn-reminders.js`: unavailable/blocked tiles stay tappable and explain
  why in a toast. No rule changes.
- Verified (client-only mode: `npm ci` failed without network, so the typecheck and server tests
  were skipped; nothing outside client/, tests/, docs/ and CLAUDE.md changed). Ran: build, client
  syntax check, UI smoke ("All UI checks passed."), full-game test at 393x852 and 393x660
  (passed, about 15 s each). Scripted: Reminders tile signed in on desktop Chrome, iPhone Safari
  tab, no PushManager and notifications denied (states and toasts read right); neutral hero
  before/after screenshots. Screenshots of every test step checked at both sizes.

## 2026-12-06 10:50 UTC: desktop unit reference clear of the action keys
- Problem (backlog: desktop End Game overlap; seen at 1440x1000, 1280x800, 1024x768 and
  768x1024): the fixed action-key column sits over the unit reference panel under the board, so
  its right edge (stat columns, long Special lines, the Special Weapons tab with More open) was
  hidden behind the keys as you scrolled; the panel's intro line also sat on its border.
- Change: `11-mechanical.css`, desktop/tablet only (`min-width: 721px` and `min-height: 501px`):
  the panel gets 14/18 px padding and a 192 px right margin (160 px keys + edge + gap).
- Verified: build, syntax check, UI smoke ("All UI checks passed."); measured the panel's right
  edge against the key column at all four sizes (clear everywhere); screenshots scrolled with
  More open; 393x852, 393x660 and 852x393 unchanged.

## 2026-12-06 10:40 UTC: threat overlay, and the folded build bar on short phones
- Problem (backlog: threat overlay from the hourly plan, and the folded build menu item; seen
  at 393x852, 393x660, 320x568, 852x393 and 1440x1000, isMobile, `?premium=1`): (1) to see
  where the enemy could hit you next turn you had to tap every enemy ship in turn; (2) at
  393x660 and 320x568 the build menu's folded "Shipyard · Show" bar covered 17-28 px of the
  board's bottom row, because the board fit didn't count it.
- Change: new `22k-threat-overlay.js`: a crosshair key appended to the zoom keys
  (`pm-zoom-controls`), `aria-pressed`, remembered in localStorage (try/catch); when on, every
  board render (`applyEngagementLayers` in `12d-engagement.js`) adds a `.threat-tint` span to
  each square in `getEnemyThreatZones(state, null)`, levelled by how many enemy units reach it
  (1 / 2 / 3+). Styles in `11-mechanical.css` (red key while on; hatched tint under the units).
  No animation. `22h-board-fit.js` `getPhoneDockTop`: while the build menu shows, subtract the
  folded bar's room (measured while folded, 62 px default). UI smoke gained an overlay check.
  No rule changes: the overlay only reads the existing reach and range helpers.
- Verified (client-only mode: `npm ci` failed without network, so the typecheck and server tests
  were skipped; nothing outside client/, tests/ and docs/ changed). Ran: build, client syntax
  check, UI smoke ("All UI checks passed.", 8 checks incl. the new one). Scripted: overlay on/off
  at 393x852, 393x660, 852x393, 1440x1000 (tint on the right squares, key in the board corner,
  no page errors); build phase folded on Open Ocean, default and Strait at 393x660 / 393x852 /
  320x568 (bar now 16 px clear of the board; was overlapping 17-28 px); open menu still clears
  the shipyard on Open Ocean, default, Three Isles and Strait at 393x660 / 393x852 / 320x568 /
  852x393. Before/after screenshots checked.

## 2026-12-06 UTC: build phase on phones: shipyard stays in view, coach and callout stop stacking
- Problem (backlog: build menu follow-up, the first-run item's build-step part, and the turn
  callout over the coach card; seen at 393x852, 393x660 and 320x568, isMobile, `?premium=1`):
  (1) in the build phase the shipyard menu (38vh, rising from the dock) covered the board's
  shipyard row on every map, because the board stays centred in its space; (2) in the guided
  game's build step the full coach card also pushed the board down, so the yard sat well under
  the menu; (3) at the start of the tutorial the "Now acting · Black fleet" callout landed on the
  coach card for 1.5 s, the two texts overprinting.
- Change: `22h-board-fit.js`: while the build panel shows in phone portrait the board is
  top-aligned (no centring offset), and `fitBuildPanelToShipyard` caps the open panel's height
  so its top sits 8 px below the active player's build anchor tile (`getBuildAnchorForPlayer`),
  never below 156 px; cleared when zoomed in, in landscape/desktop, or when the panel hides.
  `17-selection-and-input.js`: Hide/Show re-runs the board fit. `07a-scenarios.js`: the coach
  card uses its folded strip while the build panel shows. `22j-turn-callout.js`:
  `isTurnCalloutOverCoach` skips the callout when its slot overlaps a visible coach card.
  No new animation; landscape and desktop layouts unchanged.
- Verified (client-only mode: no node_modules; `npm ci` failed without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted: the tutorial start and
  build step at 393x852, 393x660, 320x568, 852x393 and 1440x1000; build phase for both players
  on Open Ocean, default, Three Isles and Strait at 393x852, 393x660, 852x393 and 1440x1000:
  the yard tile is clear of the menu in every case (it was covered before); Hide/Show keeps
  the board still; buying a Super Hornet works; rotating to landscape clears the inline cap.
  Before/after screenshots checked; no page errors.

## 2026-12-06 UTC: landscape phones: coach card and turn callout in the rail, welcome card
- Problem (backlog: landscape phone layout, and the first-run item's landscape part; seen at
  852x393 and 667x375, isMobile, touch, `?premium=1`): (1) the guided game's coach card (440 px
  wide, fixed at the top) sat over the board's top rows and over the player cards in the rail;
  (2) the "Now acting" callout landed mid-board; (3) the welcome card was taller than the screen
  with `overflow: hidden`, so "I know the ropes" was cut off and unreachable; (4) the unit
  guide's tip wrapped to a second line the rail clipped ("stats").
- Change: `07a-scenarios.js`: `fitTutorialCoachInRail` puts the card in the rail at the phase
  banner's slot (`coach-rail`), full when it fits above the unit guide, else the folded strip
  (always folded while the shipyard menu is open); More opens it down to the action keys; sets
  `body.coach-in-rail` / `--coach-rail-bottom` so the build menu starts below it; cleared on
  rotation back to portrait and on leaving the game. `22b-premium-turn.js`: the coach arrow only
  dodges the card when it is above the target, and never points from below a key at the screen
  bottom; welcome art uses `slice`. `22j-turn-callout.js`: the over-banner placement also applies
  to landscape phones. `18a-unit-sheet.js` + `06-phone.css` / `08-landscape.css`: a short tip
  ("Tap a unit · swipe up for all units", 11 px, one line) in landscape. `11-mechanical.css`:
  rail coach styles, two-column landscape welcome card. Portrait and desktop unchanged.
- Verified (client-only mode: no node_modules; `npm ci` timed out without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke twice ("All UI checks passed."). Scripted at 852x393 and 667x375
  (isMobile, touch): tutorial step 1 (folded strip in the rail, board untouched), More/Less,
  the build step (shipyard menu below the card, arrow on End Turn), a campaign briefing (full
  card in the rail, Begin clears it), rotation portrait -> landscape -> portrait (classes and
  inline styles cleared), ending the tutorial; portrait 393x852 / 393x660 coach unchanged.
  Before/after screenshots checked; no page errors (only the expected socket.io 404 in tests).

## 2026-12-06 UTC: end-of-game keys and the game log's empty states
- Problem (three backlog items; seen at 393x852, 393x660 and 320x568, isMobile, `?premium=1`):
  (1) the end-of-game report's Play again / View board / Lobby keys were 23 px tall, wrapped to
  two uneven rows, Play again looked like the others, and at 320x568 the keys sat below the
  fold of the scrolling card; the hero said "1 turns". (2) The game log's empty state was a
  bare "No events yet.", and an empty filter said "Nothing of that kind yet." with no way back.
  (3) Theme colour: the backlog said `theme-color` (#0d2238) didn't match the app.
- Change: `22d-premium-progress.js`: "turn"/"turns", Play again gets `pm-end-primary`.
  `22c-premium-info.js`: `renderLogEmptyState` (quiet-log message; per-filter "No captures
  yet." with a "Show all N events" key that resets the filter and focuses the All tab).
  `20-log-and-reference.js`: same quiet-log copy in the base renderer. `11-mechanical.css`:
  the key row is a sticky footer of 44 px keys (amber primary full width on phones, 3 across
  above 520 px), tighter keys under 360 px, "By fleet" table cells tightened under 360 px (it ran
  25 px past the card at 320, before this change too), log empty-state layout. No new animation.
  Theme colour: measured the page's top edge (#0f2439 in game): the navy meta already matches
  it, so no change; closed with a note.
- Verified (client-only mode: no node_modules; `npm ci` timed out without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted at 393x852, 393x660, 320x568
  (isMobile, touch) and 1440x1000: report for a hotseat game and for a counted win vs CPU
  (promotion, 3 medals, 5 unlocks); keys 44 px, footer flush with the card bottom when scrolled
  to the end, no horizontal scroll in the card; View board closes the report, Play again starts
  a fresh game; log empty, filtered-empty and "Show all" (back to All, focus on the All tab).
  Before/after screenshots checked; no page errors.

## 2026-12-05 22:30 UTC: commander profile and progress: medals, cosmetics, promotion
- Problem (three backlog items plus one found in the profile at 393x852, isMobile,
  `?premium=1`): (1) locked cosmetics were dimmed twice (button opacity on a muted label):
  "🔒 Reach level 2" measured 3.24:1. (2) In the Medals tab earned and locked medals looked
  nearly alike (same lit plate, only the icon greyed), with a plain "0 of 18 earned" line.
  (3) A promotion was a bare "· Promoted!" after the level in the end-of-game report, and
  nothing said what it unlocked. (4) Recent battles' empty state was one terse line; `html` had
  no background, so iOS overscroll could show white.
- Change: `22d-premium-progress.js`: `renderMedalsTab` (progress meter, earned first, newest
  first, "✓ Earned <date>" / "🔒 +XP", list markup with aria-labels); cosmetics get a `locked`
  class, "✓ Equipped", `describeUnlockProgress` ("· N XP to go" for level unlocks), aria-labels
  and aria-pressed; `finishGameTrack` snapshots unlocked cosmetics and passes `xpBefore` and
  `newUnlocks`; `renderEndXp` shows a promotion plate (rank badge pop + one shine), unlock chips
  and an XP bar that animates from the pre-battle value (from 0 after a promotion).
  `11-mechanical.css`: dashed "locked" outlines, swatch dimmed instead of text, readable
  colours, empty-state layout, promotion plate, reduced-motion overrides, `html` background.
- Verified (client-only mode: no node_modules; `npm ci` fails without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted at 393x852, 393x660 and
  320x568 (isMobile, touch; with and without reduced motion): all three profile tabs on a fresh
  profile and after a forced CPU-game win from 90 XP (promoted to level 3, 3 medals, 5 unlock
  chips); no element past the card edge, no horizontal scroll. Contrast measured: locked
  cosmetic text 8.5:1 (was 3.24:1), locked medal text 7.7-10:1, empty state 8.5:1. Equipping an
  unlocked theme still works; locked ones stay disabled with a spoken reason. Desktop
  (1440x1000) medals and cosmetics checked. Before/after screenshots checked; no page errors.

## 2026-12-05 21:30 UTC: first run on phones: coach card off the board, welcome keys
- Problem (priority-1 first-run item; seen by playing the guided game at 393x852 and 393x660,
  isMobile, with `?premium=1` so the welcome card shows under webdriver): the welcome card and
  7-step guided game already exist, but (1) the coach card (fixed at the top, 120-175 px) sat on
  the board's top rows once a ship was selected and the player cards tucked away: board top at
  42 px vs card bottom at 185 px at 393x852; at 393x660 it covered about 70% of the board,
  including the frigate the step asks you to tap. (2) Ending the action phase out of range (as
  the "Open fire" card suggests) left "Open fire" up for the whole build phase. (3) The card's
  content was rebuilt on every render (role="status", so VoiceOver could re-read it) and was
  slightly see-through over the player cards; its keys were about 30 px. (4) The welcome card's
  three keys were 22 px slivers with no primary key. (5) "End tutorial" ended silently.
- Change: `07a-scenarios.js`: each step gets a one-line `hint`; `fitTutorialCoach` keeps the
  full card when the board still gets its full width below it, otherwise folds it to a strip
  (progress, title, hint, More/Less) and records `tutorialCoachReserveBottom`; markup is only
  written when it changes; a build-phase interlude shows the Build step when the player ends the
  action phase early, then resumes; ending early toasts "Tutorial ended. Replay it any time from
  Training." `22h-board-fit.js`: the board's budget and offset start below the coach (full or
  folded), and re-fits the coach before fitting. `22b-premium-turn.js`: the coach arrow flips
  below a target that sits right under the card. `11-mechanical.css`: folded-strip layout, 40 px
  keys (44 px on touch), opaque card, 44 px welcome keys with an amber "Play the guided game".
- Verified (client-only mode: no node_modules; `npm ci` fails without network, so the typecheck
  and server tests were skipped; they don't cover client/ or docs/). Ran: build, client syntax
  check, UI smoke ("All UI checks passed."). Scripted walk through all 7 steps at 393x852 and
  393x660 (isMobile, touch) plus 320x568 (reduced motion): card and board never overlap in
  portrait (folded strip 59-76 px tall), More/Less and Skip work, the build interlude shows
  "Training · Build phase" and resumes; End tutorial toasts and hides the card; no horizontal
  scroll; welcome keys 44 px. Landscape (852x393) and desktop (1440x1000) unchanged (the card
  still overlaps the board's top there, as before; logged in the backlog). Before/after
  screenshots checked; no page errors (only the harness's expected socket.io 404).

## 2026-12-05 20:30 UTC: dialog Close keys: real tap targets, never off the card
- Problem (seen at 393x852 and 320x568, isMobile): every dialog's Close key (rules, log /
  settings, scenarios, stack picker, custom board, commander profile) had browser-default
  padding: 23 px tall, about half of a 44 px touch target, in a small default font. In the
  commander profile the callsign field (fixed `min(240px, 52vw)`) pushed Close past the card's
  right edge: 7 px over at 393 px and 42 px over at 320 px, where only "CL" showed. At 320 px
  the Career / Medals / Cosmetics tabs also ran off the card ("COSMETIC").
- Change (CSS only, `11-mechanical.css`): `.modal-top > button` is a proper mono key, 40 px
  tall (44 px on touch screens), never shrinks. The profile header's id block can shrink and
  the callsign field fills what is left (ellipsis when long; 18 px type under 360 px). Profile
  tabs share the row equally (36 px tall).
- Verified (client-only mode: no node_modules; `npm ci` timed out without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted at 393x852, 393x660,
  320x568 (isMobile, touch) and 852x393 on all three profile tabs: no element past the card's
  right edge, no horizontal scroll in the card, Close 44 px tall; rules, settings and scenario
  dialogs at 393 and 320: Close 44 px, inside the card. Tapping Close (320, touch) and clicking
  it (1440x1000) closes the profile. Before/after screenshots checked; no page errors.

## 2026-12-05 19:30 UTC: lobby lists: friendly load errors, Retry, local games kept
- Problem (seen at 393x852 signed in, server unreachable): the Open rooms box and Your games list
  both showed the raw fetch error ("Request failed"; on an iPhone "Load failed") with no way to
  retry except the small Refresh key, which gave no feedback while loading and could stack
  requests. Worse, an outage replaced the player's games saved on this device with that error,
  so an offline player couldn't resume a local game from the lobby. Empty-state text was about
  4.4:1.
- Change: `07-session-and-lobby.js` `loadOpenRooms` catches the server fetch on its own: open
  rooms show a plain-language reason (network vs server) with a Retry key
  (`makeLobbyLoadErrorState`); local saved games still render, and with none the list says
  online games will show once the server is reachable; cached room lists are kept on failure.
  Refresh reads "↻ Loading…", disabled, aria-busy while waiting; a sequence number drops stale
  replies. `11-mechanical.css`: amber error row with the Retry key beside it; empty-state text
  alpha 0.55 to 0.72.
- Verified (client-only mode: no node_modules, `npm ci` fails without network, so typecheck and
  server tests skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI
  smoke ("All UI checks passed."). Scripted at 393x852, 393x660 (reduced motion) and 320x568
  (isMobile, touch) with mocked /rooms and /my-games: aborted request, slow (Refresh shows
  Loading…, disabled), success after Retry (normal empty states return), HTTP 500, and a local
  saved game during an outage (still listed with Resume). No horizontal overflow; Retry 36 px
  tall inside the box. Before/after screenshots checked; no page errors.

## 2026-12-05 18:30 UTC: login card: readable errors, busy keys, iPhone-friendly inputs
- Problem (backlog item, seen at 393x852 signed out): the login card had ~50 px of dead space
  under its last key: the empty `#auth-error` line reserved 20 px plus a 12 px margin. When an
  error did show, it was old-theme dark red (#8d1e1e, about 2:1 on the dark card) below all
  four keys, far from the fields. Tapping Login gave no feedback until the server answered and
  could be tapped twice. On an iPhone the username auto-capitalised and autofill had no hints;
  placeholders (the only labels) were about 2.6:1.
- Change: `client/src/index.html` moves `#auth-error` (role="alert") between the password and
  the keys and gives the inputs aria-labels, `autocomplete` username / current-password,
  `autocapitalize="none"`, `autocorrect="off"`, `enterkeyhint` next / go. `11-mechanical.css`:
  the error is a red-on-dark line (#ffc9bb) that takes no room when empty; placeholders 0.4 to
  0.68 alpha (about 5.9:1). `07-session-and-lobby.js`: `setAuthBusy` shows "Signing in…" /
  "Creating account…" and disables both keys while waiting; empty fields are caught locally.
  `21-render-game-and-boot.js`: Enter on the username moves to the password if it is empty;
  typing clears a stale error. Server behaviour unchanged.
- Verified (client-only mode: no node_modules; `npm ci` timed out without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted with a mocked /login (401
  after 600 ms) and /register (success) at 393x852, 393x660 (reduced motion), 320x568
  (isMobile, touch), 852x393 and 1440x1000: empty submit focuses the empty field with a
  message; Enter on the username moves focus; keys read "Signing in…" and are disabled while
  waiting, then restore; the error shows under the password, inside the viewport, no overflow;
  a successful register lands in the lobby with the keys restored. Before/after screenshots
  checked. No page errors (only the mocked 401s and expected 404s).

## 2026-12-05 17:30 UTC: phase banner and Next key fit 320 px phones
- Problem (backlog item, seen at 320x568): the phase banner measured 360 px on a 320 px screen
  (-20..340): it is a centred flex item in `.board-wrap`, so the goal line's nowrap text set its
  min-content width. The toast and the "Now acting" callout sit over the banner, so they ran off
  the edges too. Also the action rail's "Next ready · 7" key clipped its count (103 px of text in
  an 87 px key).
- Change: `09-premium.css` caps the banner at `calc(100% - 16px)` on phones and lets its top row
  wrap; under 360 px the name and step pills are a little tighter so they stay on one row.
  `12b-battle-feel.js` puts " ready" in a span that `07-tactical.css` hides under 360 px
  ("Next · 7"). Nothing changes at 393 px or in landscape (measured: same banner box).
- Verified (client-only mode: no node_modules and `npm ci` hangs without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted at 320x568, 393x852,
  393x660 (isMobile, touch) and 852x393: no banner child or button outside the viewport or
  clipped; a toast at 320 sits inside the banner (23..297). Before/after screenshots checked.
  No page or console errors.

## 2026-12-05 16:30 UTC: Rules key in the game's More row; leave key says "Main menu"
- Problem: in a game the rules were unreachable (the floating Rules / Settings keys are hidden
  in the current layout, not even under More), so a player who forgot how something works had
  to quit to the lobby. And signed out, the leave key read "Return to Login" (and the end
  report's "Back to Login"), which sounded like a sign-in step rather than leaving the game.
- Change: new `#more-rules-button` in the actions grid (`client/src/index.html`), shown only
  while More is open, on every layout; it opens the rules sheet (`21-render-game-and-boot.js`)
  and the More row folds as for any other key. Phone/landscape row is Main menu · Rules · End
  Game (Rules takes the smaller share so "Main menu" fits on landscape phones; an invite key,
  when present, drops to its own full-width row) (`09-premium.css`). Labels in
  `syncExitControls` (`01-reference-and-setup.js`): "Lobby" / "Main menu" in the row (with an
  aria-label saying it leaves the game), "Return to Lobby" / "Main menu" in the settings sheet,
  "Back to Lobby" / "Main menu" on the end report.
- Verified (client-only mode: no node_modules and `npm ci` fails without network, so the
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted at 393x852, 393x660
  (reduced motion), 320x568 (isMobile, touch), 852x393 landscape and 1440x1000 desktop: the
  Rules key is hidden until More opens; with More open no label overflows; tapping Rules opens
  the sheet, folds More and moves focus into the sheet; Escape closes it; signed-in exit reads
  "Lobby". Before/after screenshots checked. No page errors (only the expected 404s).
- Noticed (added to backlog): the phase banner overflows the screen at 320x568; on desktop the
  End Game key overlaps the unit reference panel with More open.

## 2026-12-05 15:30 UTC: turn callout stays off the board at game end and out of dialogs
- Problem: the "Now acting" callout (z-index 9000) was a standalone inline script that only
  watched the bank cards. When a game ended with a seat change it popped up "Now acting ·
  Black fleet · Action phase" in the middle of the board, under the "Black wins the battle"
  banner (seen at 393x852: not over the phase banner, because that hides at game end). It
  also showed above any open dialog (Log, Rules, end report), bright over the dimmed backdrop,
  including a turn change while a dialog was already open.
- Change: the callout moved into the app closure as `client/src/app/22j-turn-callout.js`
  (same markup, placement and timing; inline script removed from `client/src/index.html`).
  It now holds back when `currentGameState.winner` is set or a dialog is open
  (`getTopModalShell()` from `22i-modal-focus.js`), and a showing callout goes away at once
  when a dialog opens or the win banner shows. Closes the two backlog follow-ups about it.
- Verified (client-only mode: no node_modules and network installs are off, so `npm ci`,
  the typecheck and the server tests were skipped; they don't cover client/ or docs/). Ran:
  build, client syntax check, UI smoke ("All UI checks passed."). Scripted at 393x852 and
  393x660 (isMobile, touch), 852x393 landscape, 1440x1000 desktop and reduced motion: a seat
  change still shows the callout over the phase banner (top 91 px), and a real End Phase x2
  into the CPU turn shows "Gray (CPU Medium) fleet"; opening the Log during it hides it;
  a seat change under an open Rules sheet shows nothing; a win with or without a seat change
  hides it. Before/after screenshots checked. No page or console errors.
- The stale remote branch `polish/2026-12-05-0529` (already shipped to main) is still on
  origin: deleting it was refused in this session. The owner can delete it.

## 2026-12-05 14:30 UTC: dialogs take focus, trap Tab and close on Escape
- Problem: none of the eight dialogs handled the keyboard or screen readers: opening one left
  focus on the page behind it (VoiceOver kept reading the lobby/board), Tab wandered out,
  Escape did nothing, and closing dropped focus on the body. Also, in a game the toast panel
  (z-index 70) sat over an open dialog's title and Close key (seen on the Rules sheet at
  393x852 with "Started …" showing).
- Change: new `client/src/app/22i-modal-focus.js` watches every `.modal-shell` (including the
  ones built later: welcome, end report, profile). On open it remembers the opener and focuses
  the dialog card (tabindex -1, no scroll, no ring); Tab/Shift+Tab cycle inside the top
  dialog; Escape clicks its Close key (or "I know the ropes" on the welcome card, or a
  backdrop tap for the end report); on close focus goes back to the opener if it is still on
  screen. The dialogs' own open/close code is untouched. `06c-connection-status.css`: while a
  dialog is open in a game the status panel drops under it (z-index 29) and comes back on
  top when it closes. `11-mechanical.css`: no outline on the focused card itself.
- Verified (client-only mode: no node_modules and no network for `npm ci`, so typecheck and
  server tests were skipped; they don't cover client/ or docs/). Ran: build, client syntax
  check, UI smoke ("All UI checks passed."). Scripted at 393x852, 393x660 (isMobile, touch,
  reduced motion) and 1440x1000 with the premium UI on: welcome card takes focus and Escape
  closes it; lobby Training and How to play, and the in-game Log key: focus moves in, 25 Tabs
  + 5 Shift+Tabs never leave, Escape closes (aria-hidden true), focus is back on the key; end
  report takes focus and Escape closes it; backdrop taps still close; Escape with no dialog
  does nothing; a toast raised over the Rules sheet leaves its Close key hit-testable, panel
  back to z-index 70 after. Screenshots checked. No page errors; only the expected 404s.
- Noticed: the in-game Rules / Settings keys are never visible in the premium layout (added
  to the backlog).

## 2026-12-05 13:30 UTC: toasts can be tapped away and repeats count instead of flashing
- Problem: an in-game toast sits over the phase banner for 3-7 s. A player tapping around
  (invalid moves, not enough resources) re-triggered the same message each time: it faded in
  again, restarted its full timer, and kept the phase line hidden, with no way to clear it.
- Change: `06b-connection-status.js` gains `fillToast` / `toastDuration` / `hideToast`.
  The same message while it is still up isn't re-animated: it gets a small amber "×2", "×3"
  count chip (a quick scale bump, off under reduced motion) and stays up max(remaining, 2.5 s)
  instead of the full reading time again. A different message resets the count and fades in
  as before. Tapping a toast clears it (in a game only the toast takes taps; the rest of the
  status panel stays click-through). `showToast` in `07-session-and-lobby.js` uses them.
  Styles in `06c-connection-status.css`.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Scripted at 393x852 and 393x660 (isMobile, touch) plus reduced
  motion: three identical toasts read "Destination is not a valid move. ×3", panel exactly over
  the phase banner (91-174 px); a new message replaced it without a count; a touch tap cleared
  the toast and the panel (no unit selected underneath); a lone toast still expires on its
  own; lobby pill toast taps away; count animation is "none" under reduced motion. Screenshots
  checked. No page or console errors (only the expected socket.io 404).

## 2026-12-05 12:30 UTC: lobby keys no longer cut off their labels
- Problem: signed in, the three tiles under the profile card read "TRAINING / HOW TO PL… /
  REMINDERS" on a 393 px phone; on a 320 px phone (iPhone SE size) all three were clipped and
  the "Pass & play" opponent key overflowed. The theme's wide mono tracking (0.08em) plus
  `nowrap` + ellipsis didn't fit three keys across.
- Change: one phone-only block (max-width 720px) at the end of
  `client/src/styles/11-mechanical.css`: tile labels and opponent keys use 0.03em tracking,
  a font size that scales with the screen (clamp, 0.68-0.86rem), 3 px side padding, and wrap
  between words (balanced) instead of being cut off. Landscape and desktop are unchanged.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Scripted lobby (Play locally, signed-in state faked) at 393x852,
  393x660, 320x640 (isMobile), 852x393 and 1440x1000: clipped labels before 1 / 1 / 4 / 0 / 0,
  after 0 everywhere; tile and key sizes at 852x393 and 1440x1000 identical before and after.
  Before/after screenshots compared ("HOW TO PLAY" on one line at 393, "HOW TO / PLAY" and
  "PASS & / PLAY" at 320). No page errors; only the expected socket.io 404.
- Noticed: the Reminders tile is a disabled key reading "Sign in" even when signed in if push
  isn't available; added to the backlog.

## 2026-12-05 11:30 UTC: joining a room says what's happening
- Problem: tapping Join / Resume / Open Room gave no feedback until the board appeared. A light
  "Share this name" box (white, light text, unreadable on the dark theme) appeared above,
  usually off-screen; a second tap on Open Room could create a second room; a refusal
  ("Room not found") left the lobby half-joined (room and online mode still set, so a later
  socket drop showed "Connection lost" on the lobby and re-sent the join). Open-room cards in
  the lobby were white with near-white text.
- Change: new `client/src/app/07d-room-join-status.js` turns `#share-room-box` into a dark
  join card: "Joining room HARBOR" / "Opening a new room" with a pulsing amber dot and a
  status line (Connecting to the game server… → Taking your seat… / Can't reach the game
  server. Retrying… / You're offline… / Still trying… after 12 s) and a Cancel key (drops the
  socket, back to a clean lobby). The card scrolls into view when tapped from lower down.
  `joinRoom` ignores taps while a join is in flight; a `game_error` during a join resets the
  session and toasts "Couldn't join HARBOR. Room not found."; socket drops during a join show
  in the card, not the game banner. Also fixed: a create emitted on an already-connected socket
  left `pendingCreateRoomRequested` set (a reconnect could open a second room). Styles in
  `06c-connection-status.css`; open-room cards and the Refresh key restyled dark in
  `11-mechanical.css`. Server untouched.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Scripted a fake socket at 393x852 and 393x660 (isMobile), and
  1440x1000: join → connect → refused (toast, room/mode cleared, card hidden); double tap
  (one `join_room` emitted); connect_error → "Can't reach…" → Cancel (card gone, socket
  closed); Open Room with an online seat → "Opening a new room" → slow → room_ready (game
  screen, card cleared); Resume from Your games (card scrolled into view). Reduced motion: dot
  doesn't pulse. Before/after screenshots compared. No page or console errors.

## 2026-12-05 10:30 UTC: in-game toasts finally show up
- Problem: `.banner-stack` is hidden on the game screen, so every `showToast` during a game
  (about 150 call sites: "Not enough resources.", "Destination is not a valid move.", server
  `game_error`s, "Tip: pinch the board to zoom") was silent; taps just did nothing.
- Change: toasts join the in-game status panel from the previous run
  (`06b-connection-status.js`): `syncLiveStatusStack` counts a visible toast, `showToast`
  re-syncs on show and hide, so the panel sits exactly over the phase banner and disappears
  when the last line clears. Toasts read as one light sentence with a steady amber mark, fade
  in on each new message (off under reduced motion), have `role="status"`, and stay up for
  3-7 s depending on length (was a flat 3 s). Menu-screen toasts unchanged.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Scripted hot-seat game at 393x852, 393x660, 852x393 (isMobile)
  and 1440x1000: before, the toast had a 0x0 box; after, the panel matches the phase banner's
  box (91-174 on phones) and is gone after the timeout. A 115-character hint wraps to three
  lines inside the banner area; toast + "Connection lost" together still fit over the banner,
  and the connection line stays after the toast clears. Reduced motion: no animation. No page
  or console errors.

## 2026-12-05 09:30 UTC: connection status you can actually see in a game
- Problem: the banner stack is hidden on the game screen, so in an online game a dropped
  connection, the reconnect, and "Opponent disconnected" showed nothing at all; the board just
  froze. Outside a game, errors read "Connection failed: xhr poll error".
- Change: new `client/src/app/06b-connection-status.js` + `client/src/styles/06c-connection-status.css`,
  hooks in `07-session-and-lobby.js`. In a game the status floats as one dark panel laid
  exactly over the phase banner (measured, re-placed on resize/scroll), on every layout:
  "Connection lost · Reconnecting… (try N)" (socket.io `reconnect_attempt`), "You're offline"
  (window `offline`, without waiting for the ping timeout), a green "Reconnected · Back in the
  game." that fades after 2.6 s, and "Opponent disconnected" / "Opponent is back". On menu
  screens: "Can't reach the game server · Retrying… Local games still work." Banners have
  `role="status"`/`aria-live`. Pulse dot is off under reduced motion. Game toasts stay hidden
  (separate backlog item). Server behaviour unchanged.
- Verified (client-only mode: `npm ci` left node_modules without TypeScript/ts-node, so
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted a fake socket through
  connect → disconnect → reconnect_attempt 3 + connect_error → player_left → connect → fade →
  lobby-side connect_error → connect at 393x852, 393x660, 852x393 (isMobile) and 1440x1000,
  with and without reduced motion: every message appears, the panel matches the phase banner's
  box (e.g. 91-174 on phones) and never overlaps the board, it clears correctly. Before/after
  screenshots compared (before: nothing visible). No page or console errors.

## 2026-12-05 08:30 UTC: fleet strength chart joins the dark theme
- Change: the end-of-game "Fleet strength" / "Territories held" chart was a white card. It is
  now a dark instrument panel with a dotted grid and light mono labels
  (`client/src/styles/11-mechanical.css`). Each line is drawn over a casing (light for dark
  seat colours like Black, dark for the rest) so every fleet reads on the dark panel; Gray
  keeps its dashes (`renderStrengthChart` + `isDarkSeatColor` in
  `client/src/app/22d-premium-progress.js`). Legend text is light.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Before/after screenshots of a scripted 4-fleet report at 393x852
  and 393x660 (isMobile, `?premium=1`): chart no longer white, all four lines distinct, Black
  clearly visible. No page or console errors.
- Noticed: if a game ends while the turn callout is showing, it sits over the report (backlog).

## 2026-12-05 07:30 UTC: "Now acting" callout stays truthful and off the board
- Change: the turn callout (inline script at the end of `client/src/index.html`) now watches
  the phase chips. If the phase changes while it is up (e.g. End Phase within its 1.5 s), it
  switches to the new phase and fades out early; before, it kept saying "Action phase" during
  build. On phone portrait it is laid exactly over the phase banner (measured from its layout
  box, so the banner's own entrance animation doesn't skew it), with a compact, opaque style
  (`.over-banner` in `client/src/styles/06-phone.css`); before, it covered the turn card on
  393x660 and the top of the board on 393x852. Landscape and desktop placement unchanged.
- Verified (client-only mode: `npm ci` left node_modules without TypeScript/ts-node, so
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted hot-seat game at
  393x852 and 393x660 (isMobile), plus 852x393 and 1440x1000: after End Phase at 150 ms the
  callout reads "Build phase" and is hidden; on phones its box matches the banner
  (91-174 vs 91-174) and the board position is unchanged. Before/after screenshots compared.
  No page errors; only the expected socket.io 404 from the static test server.
- Housekeeping: `polish/2026-12-05-0529` is fully merged into main, but deleting it from
  this session was refused; the owner can delete it on GitHub.

## 2026-12-05 06:30 UTC: shipped the build-menu fold to main
- Change: merged the client-only work from `polish/2026-12-05-0529` (entry below) unchanged;
  it was already based on main. The branch is deleted after the push.
- Verified (client-only mode): `npm ci` failed (no network for installs), so typecheck and
  server tests were skipped; they don't cover client/ or docs/, which is all this touches.
  Ran: build (output already up to date), client syntax check, UI smoke ("All UI checks
  passed."). Before/after build-phase screenshots at 393x852 and 393x660 (isMobile): the open
  menu is 324px tall vs 392px before at 852, 251px vs 304px at 660; folded it is a 54px bar
  and both shipyards are visible. Hide/Show label and aria-expanded flip. No page errors; only
  the expected socket.io 404 from the static test server.
- Noticed: the "Now acting" banner says "Action phase" during build and overlaps the turn
  card on short phones (added to the backlog).

## 2026-12-05 05:29 UTC: build menu folds away on phones (branch only at the time)
- Change: the build menu has a header ("Shipyard · N to spend") with a Hide/Show key
  (aria-expanded). Folded, it is one slim bar; it reopens at the start of each build phase.
  On phone portrait it is capped at min(38vh, 330px) (was 46vh) and its list scrolls under
  the header. In landscape, folded, it drops to sit above the keys. The list fades in
  only when reduced motion is off. Files: `client/src/index.html`,
  `client/src/app/17-selection-and-input.js`, new `client/src/styles/06b-build-panel.css`.
- Verified: build, client syntax check, UI smoke ("All UI checks passed."). Screenshots
  before/after at 393x852 and 393x660 (isMobile), plus 852x393 landscape and 1440x1000
  desktop: Hide/Show works, it stays folded across re-renders, and it reopens next build
  phase. No page errors (only the expected socket.io 404 from the static test server).
- Why not on main: node_modules is missing and this session can't install packages, so
  `tsc --noEmit` and the server tests couldn't run (the only global TypeScript, 7.0.2, rejects
  `moduleResolution=node10`). Pushed to `polish/2026-12-05-0529` instead. No server
  code changed; run the full check list and merge.
