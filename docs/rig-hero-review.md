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
