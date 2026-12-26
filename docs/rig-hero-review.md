# Rig Hero: daily review of the hourly runs

Once a day the hourly runs' unmerged work (the open hourly pull request) is read and checked by a second model before it
goes live. One entry per review: what was looked at, what was wrong, what was fixed, what was left.

How: read the diff against `main`; run the checks each run names and the older ones (`client/games/rig-hero/tests/`);
open the changed places in a browser (`tests/shot.mjs`) and look for page errors. Obstacle grades are the hourly thread's
to settle. Fixes go on their own branch and pull request, based on the hourly branch.

## 2026-12-25: runs 19 to 29 (13 commits, `34013ea6` to `32905212`)

Checks: the nine that came with these runs and fifteen older ones all pass (coach, hairpins, road-grip, shelves,
smooth-road, terrain-modes, convoy, playground, mechanics; feel, wheels-ground, arena, lap, stock, recovery-jobs,
set-down, skip, camera, thumb, gamepad, hud-overlap, night, models, pace). In a browser Black Bear Pass on a shelf road,
Devil's Backbone and the Nordschleife load and draw with no page errors. Not run: `obstacles.mjs` on every trail (a
regrade was under way), `all-trails.mjs`, sound, online.

Fixed:
- **A Playground goal nobody could earn** (`js/playground.js`). "Conquer every five and six-diamond obstacle" asked for
  every place whose rating was not under five, and the sixteen places with no rating at all (the oval, base camp, the
  lake) are not under five either. Run 19 rewrote the line and kept the fault, which is also on the live site as
  "every five-diamond obstacle". Now only places rated five or six count.
- **Stuck hints for a rig that is parked** (`Coach.watch`, run 23). The second stuck timer only ever counted up while
  the rig stayed within 1.5 m: eight one-second dabs of the pedal, minutes apart, read as three seconds stuck and brought
  "Air the tyres down". It now winds down while the pedal is released. For the player's rig only: with it, the convoy
  rig was left behind 9 times in `tests/convoy.mjs` in place of 4, because it stops to wait in the middle of being stuck.
- **The convoy rig and packed mud** (`Convoy._unstick`, run 25). Told "a burst of wheelspin throws it clear" it did
  nothing, was told again every two seconds, and after sixteen calls was set down behind you. It now gives it full
  throttle for two seconds. Not measured: the Bronco never packs its tread on Peters Mill Run in `tests/convoy.mjs`
  (0 set back before and after), so the case was not met in a test.

Left, for the owner or the thread that owns it:
- The G key is bound twice in `Game._keys` (nitrous, then show and hide the rig controls). The second wins, so nitrous
  has no key on a keyboard. From the build thread, on the live site. Every letter is taken; it needs a key chosen.
- `tests/smooth-road.mjs` passes Dickey Bell Trail with 3 of 49 tile edges still over 10 cm (the most 21 cm): the ones
  within 12 m of an obstacle, left alone on purpose so the grades hold.

## 2026-12-25 evening: runs 30 to 32, and the five open branches combined

Asked for ahead of the push live. Looked at: the hourly branch from `b516225a` to `ad32724b` (the obstacle regrade, the
convoy rig on switchbacks, Devil's Backbone and three taller Playground obstacles, a locked rig that comes round when held
hard over, test rigs geared for their tyres), and the combination that goes live: the hourly branch with
`claude/project-thread-3jmp2m` (Pikes Peak, which holds the Transfăgărășan), `-nqjeab` (regear and suspension) and
`-ewe5p5` (race mode, to `5e9a693e` and the fix after it).

This branch is that combination. Conflicts were in `js/game.js` (five places), `js/convoy.js` (one) and the notes; both
sides are kept in each: the race is made before the rig is set down on a hill climb's start line, a run ends at
`race.finish || w.finishS`, the result keeps both the race and the hill climb's length, and the convoy rig takes its own
gear and still runs without a model in the tests. `tools/rig-hero/catalog.mjs` changes nothing after the merge.

Checks on the hourly branch alone: `tests/obstacles.mjs` on all 23 trails, 140 of 140 hold their grade. Note: its tests
now ask for `axle-4.88` and `axle-5.13`, gear that only exists with the regear branch, so its grades for 37s and 40s
are only meant on the combination.

Checks on the combination: 140 of 140 obstacles hold; 34 checks pass (race-ui, race-online, online, tuning, mechanics,
hairpins, road-grip, smooth-road, shelves, terrain-modes, playground, feel, wheels-ground, arena, lap, stock,
recovery-jobs, skip, camera, thumb, gamepad, hud-overlap, night, models, pace, engine-sound, crowd-sound, coach,
convoy, set-down; `tsc` and the 294 server tests). Pikes Peak, the Transfăgărășan and the Rubicon open on a phone-size
screen with no page errors. Convoy: 7 set back in 101 km, as before. Coach: 649 of 654.

Nothing in the hourly code needed a fix this time.

Left:
- `tests/race.mjs` fails on two of six courses. Holy Cross (t10): Hard is 5% quicker than Medium alone (2:05, 2:12; the
  check asks 7%) and comes last from the back of the grid (3:23, held up for over a minute). Pikes Peak (k7): Hard is
  put back once and loses 37 s in traffic. The other four pass. A weak spot in the rivals, not a fault that stops a
  race; t10 from the grid failed on the race branch alone as well.
- The online checks need the repository's own packages (`npm ci`): with the machine's newer TypeScript the server does
  not start under ts-node.
- Not run: `all-trails.mjs`, sound by ear, a person driving.
