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

## 2026-12-26: runs 33 to 43 (15 commits, `6351961f` to `94499b89`)

Looked at: rivals passing on roads and their lanes in the cities, steering in snow, sand and mud with the gas off, the
wheel coming straight when let go, the convoy rig on roads and among city traffic, hill hold and the one reverse gear,
bodies over their axles, the race driver leaning at obstacles, the nose trimmed in the air.

Checks on the hourly branch: 34 pass (the eight new ones: jumps, reverse, release, city-convoy, city-race,
race-obstacles, and the longer convoy and terrain-modes; and the older ones, online and race-online included); 140 of
140 obstacles hold. Hill hold tried in a browser on the steepest part of Hell's Revenge (43%): feet off it stands still
for six seconds, and the gas lets it go at once. `tests/race.mjs` failed: see below.

Checks on all eight open branches together (this branch's base, then `xra6lq`, `ut7ffv`, `udbpkh`, `nqjeab`, `ewe5p5`,
`lfgv1s`, `ouchuy`; a local build, not pushed): 40 checks pass, `race.mjs`, `fly.mjs` and `track.mjs` among them; 140
of 140 obstacles hold; the Playground and Salt Lake City open on a phone-size screen with no page errors. Conflicts
when combining, both sides kept in each: `css/app.css`, `js/physics.js` (the reverse gear's `vmost` and launch control's
`box.lc` on one line), `js/game.js` (the flying flags, then `read()` with the hill hold's third argument), `js/hud.js`,
`js/input.js` (`held` and `climb`), `js/race-driver.js` (`TOWN_GRIP`, `ROAD_GRIP`, `OFFROAD`), the notes.

Fixed:
- **The Hard rival lost half a minute on a leaning stretch of plain trail** (`RaceDriver.input`, run 42). Run 42 gave
  every rig the rule that kept the Unimog upright: leaning past 55% of its limit under 9 mph, steer down off the high
  side. It was measured at obstacles only. On Peters Mill Run a Wrangler on Hard spent 32 s of a 1.2 km race turning
  off its line near 900 m: 3:08 alone, where Medium takes 3:10 and the same driver did 2:42 the run before. For a rig
  of ordinary height the rule now holds only from 26 m before an obstacle to 13 m past it; a tall rig keeps it
  everywhere. Hard is back to 2:42, and `tests/race-obstacles.mjs t34,t8` is the same to the try (58 of 96 up, 17 set
  back, 2 rolled). On the eight branches together the fault did not show (2:29, the race branch picks another line),
  and the fix changes nothing there either.

Left:
- On the hourly branch alone `tests/race.mjs` still fails on Holy Cross (Hard 2:08, Medium 2:09; last from the grid).
  With `ewe5p5` it passes on every course, so the two should go to main together, as the hourly thread's notes say.
- Peters Mill Run on Hard was 2:29 on main and is 2:42 on this branch after the fix: 13 s went between runs 33 and 35
  (`8ef713be`), not traced further.
- `tests/convoy.mjs` on the hourly branch: 11 set back in 101 km (9 left behind), 7 at the last review; 5 on the eight
  branches together. Inside the check's limit, and the count swings on small changes.
- Not run: `all-trails.mjs`, sound by ear, a person driving. Hill hold and the trimmed jumps are new feel that nobody
  has had under a thumb.

## 2026-12-26, second review: runs 44 to 49 (`fa860e46` to `e2b7b0ab`), and what goes live (`99a2ebf5`, `cb0a6eab`)

Asked for by the owner before everything goes to the phone copy and the live site. Run 44: landings that settle. 45:
the convoy rig backs up for switchbacks and airs down in sand. 46: walls, cars and trees push the nose away. 47: two
rigs touch where their bodies meet (`js/contact.js`). 48: race rivals drive all of Boston on their own line
(`js/city-line.js`), garden walls no longer throw a passing rig. 49: ChatGPT's Roadster smoke merged, white at night.
After the freeze, `cb0a6eab`: trees have a height, a flying rig goes over them.

Checks on the hourly branch (`c2e6d4ef`, runs 44 to 48): 36 of 37 pass (the new `bumps` and `contact` among them;
coach 572 of 574, convoy 6 set back in 101 km, 11 at the last review); `tests/race.mjs` fails on Holy Cross alone, as
before, and passes with `ewe5p5`. At `e2b7b0ab`: 140 of 140 obstacles hold; `vapour`, `fly`, `fly-ui`, `models`,
`night`, `hud-overlap`, `gamepad`, `thumb`, `jumps`, `city-race` pass; the Roadster's smoke at night drawn on a
phone-size screen, no page or shader errors. On the combination `99a2ebf5` the 25 checks the live thread had not run
pass (race on every course, race-obstacles, race-ui, race-online, coach 582 of 585, convoy 10 set back, set-down,
garage-gear and the short ones); Boston driven on a phone-size screen, the rivals' line worked out there in 0.24 s.

Fixed:
- **A fast rig drove through city walls** (`City.collide`, run 48). To stop the far face of a garden wall throwing a
  rig that passes it, run 48 counts a rig as in a wall only to 0.45 m behind its face (it was 3 m). But the game looks
  at the walls once a frame, not once a physics step, and the checks look every step. Straight at a wall with the walls
  looked at every second step (30 frames a second) a Roadster came out of the far side from 100 mph and a Wrangler from
  160; every third or fourth step (20 and 15 frames a second) any of them from 30 to 80 mph. With the old 3 m: never.
  Now a wall also stops a rig whose nose, middle or tail has crossed its face since the last look, through the face and
  not round its end, so the garden walls stay as run 48 left them (`city-race`: 0 of 23,864 places in Boston push).
  Never through up to 160 mph at every second, third and fourth step; `tests/bumps.mjs` checks it.
- `tests/fly-ui.mjs` (not hourly work): the keyboard landing has 180 s, not 60. With the new trees the test browser
  took 70 s to land from 10 m; the game was right.

Left:
- Convoy on the combination: 10 set back in 101 km (9 left behind), 6 on the hourly branch alone. Inside the limit.
- Race rivals and the player still push each other apart as circles (`race-core.js`); run 47 changed the convoy,
  friends and rescued rigs only. Posts and parked cars are still looked at once a frame without the crossing rule: a
  very fast rig can pass through a lamp post.
- Not run: `all-trails.mjs`, sound by ear, a person driving. Landings, wall and rig contact are new feel that nobody
  has had under a thumb.

## 2026-12-26, third review: runs 51 and 52 (`27dced19`, `c54af55d`), before the afternoon's live push

Run 51: race rivals touch as other rigs do (`touch` from `js/contact.js` in `race-core.js`), trees, walls and posts
are looked at every physics step (so the crossing rule of the last review is now a second guard), Hard no longer cuts
across a tail. Run 52: no tree within 2.6 m of the driven line (`_onLine` in `js/scenery.js`), trees stop rivals and
the convoy rig (`trunks` in `js/contact.js`). Also: held thruster and rotor sounds stop on pause, and on the joined
branch (`d13295d3`) the camera drag renamed `orbitDrag`, which no longer overwrites the drag strip's `this.drag`.

Read: the code of all four. Checks at `c54af55d`: 24 pass (contact, bumps, trail-trees, city-race, city-convoy, race
on every course, race-obstacles, race-ui, race-online, recovery-jobs, jumps, mechanics, feel, fly, models, pace,
stock, lap, arena, playground, trees, night, coach 582 of 585, convoy 10 set back in 101 km). Peters Mill Run driven
on a phone-size screen: the trail is clear and the forest still reads as forest. On `d13295d3`: camera check, and the
drag strip opens without page errors.

Fixed: nothing needed.

Left: a race only passes your rig and the computer rivals to `touch`; a convoy rig in a race does not touch the
rivals. Not run here: obstacles on all trails (no physics change to the rig itself), `all-trails.mjs`, the camera
views and Low graphics of PRs 54 and 55 (not hourly work).

## 2026-12-26, fourth review: the site's offline worker and run 53 (`b8bc706a`, PR 57)

`tools/offline-worker.js` replaces the worker for all three games: a list of every file with a fingerprint
(`/offline-files.json`), read on each page open; a saved file is used only under the fingerprint on the list. Run 53
eases the drawn height of a car at the edge of a paved road (`js/rig-model.js`).

Tried on a small made-up site, starting from the worker that is live today (copied from the site): a device with the
old worker takes the new one within seconds of the first open, the old saved copies are deleted, and with no
connection afterwards the new files open; the list taking 7 s (the saved list is used after 3.5 s); a changed file
that hangs (the older copy is served after 3.5 s, the new one next time); an update landing while a page is open (the
open page keeps its files until the new worker takes over, a new page gets the update); no connection on the game,
the home page and an unknown address. The real site builds (1,425 files, 563 saved ahead, 27 MB) and no path in it
needs escaping. `tests/e2e/offline-update.mjs` and `tests/models.mjs` pass.

Fixed:
- **A stale copy could be kept as the new file for good.** The worker saved whatever came back under the fingerprint
  the list gave. If a changed file arrived as it was before the update (a copy from the moment of a deploy, or from
  anything on the way), it stayed until that file next changed: the fault the worker was written to end. It now
  works out the fingerprint of what it received (SHA-1, as the build does) and saves it only when it matches.
  The check has the case; it fails on the worker as it was.

Left, for the owner to know:
- The very first open after this goes live is still answered by the old worker, so old pictures and models can show
  for that one visit. From the second open on it is right.
- That first update deletes what the old worker saved, trails driven before included: each is downloaded again the
  next time it is driven. Later updates keep them.
- Not tried: a real iPhone, Safari's engine (the test browser here is Chrome's).

## 2026-12-26, fifth review: the offline worker takes over at once (`34eb729b`, PR 60)

After PR 57 went live the owner still saw the old Grave Digger: the new worker saved 27 MB before taking over, so the
first worker stayed in charge for several openings. PR 60: the worker takes over at once, opens a Rig Hero page again
once if the first worker's copies are on the device, saves files afterwards when a page sends `fill`, carries over the
first worker's files whose fingerprint matches, and clears its caches only when everything is saved.

Tried on a small made-up site from each state a device can be in (the first worker, copied from the site before PR 57;
PR 57's worker; this one): the update shows in the first opening; from the first worker the page opens again exactly
once and not on later updates; from the other two never; with no connection afterwards the new files open; a later
update shows at once. One trap in testing: a request left hanging holds Chrome's cache lock on that address for 20 s,
so a hang of a minute in a test makes the next opening look stale.

Fixed:
- **No connection before the saving had finished: the game did not open.** Once this worker is in charge it answered
  only from its own store. A phone that took the update, was shut within seconds and then had no signal (the drive to a
  trailhead) had every file in the first worker's cache and none in the new store. With no connection the worker now
  falls back to the first worker's saved file, and for a page to its saved page. Only then: online, nothing old is
  served. The check has the case; it fails on the worker as it was.
- The one-time reopening is noted on the device (`/offline-reopened` in the store). It was tied to the first worker's
  caches still being there, and those stay until a saving pass finishes without a failure: on a poor connection a later
  update could have opened the game again in the middle of a drive.

Left: the reopening comes a second or two after the first opening following this update, so a tap in that moment is
lost, once. Not tried: a real iPhone, Safari's engine.

## 2026-12-26, sixth review: run 54 (`e8408eb6`), written up a day late

The convoy rig in a town moves your tracks clear of walls by its own half width (`City.clear`), holds that line, and
takes a squeeze at 10 mph. Read, and driven four minutes at a time against the `convoy.js` before it, with "you" held
0.1 m and 0.5 m from the walls and changing sides every 60 m: Boston with a Bronco and a Unimog, Salt Lake City with a
Bronco and an F-150 Raptor R, 10 to 30 mph; with the strap on; after a 300 m jump on the map. It never stood more than
3 s, and ran into things fewer times and softer (Salt Lake City at 0.5 m: 2 knocks, the worst 4 to 9 mph, against 4 to
5 with a worst of 23). Nothing fixed. Left: where you run close to walls at speed for a long stretch every point is a
squeeze, so it holds 10 mph and falls back 75 to 100 m; a Unimog's wheel changes side 27 times a minute, 7 before.

## 2026-12-27: runs 55 to 67 (`bfe1bb13` to `99e30475`, PR 64)

Runs 55 to 58: the convoy rig in town (sent ahead it no longer blocks the way, keeps your tracks where a route doubles
back, big rigs take a second bite), rigs stand on roads and kerbs as drawn, the automatic gearbox holds its gear over a
short lift. Run 59: road cars keep driving with one side on grass, snow or mud. Runs 60, 63, 64, 67: running-wide help
(the wheel at its stop with the gas down no longer opens the circle; less gas for a turned wheel on dirt). Run 61: the
braking line on paved roads. Run 62: "Brake help" in Settings, off by default. Runs 65 and 66: traction control at a
jog for rear-drive rigs and road cars.

Read: all of `physics.js`, `gearbox.js`, `brake-line.js`, `world.js` (`stayOnPath`, `shown`), `stock.js`, the game and
scenery hooks. Checks at `99e30475`: 49 run, 48 pass (the new `brake-line`, `gears`, `stands-on` and `track` among
them; coach 573 of 575, convoy 5 set back in 101 km, set-down); 140 of 140 obstacles hold their grade. `race-online`
failed once with three other checks running and passes alone. The Transfăgărășan driven on a phone-size screen: the
line is drawn green ahead of the rig, no page errors.

Tried apart from the runs' own checks, new physics against old on level and sloping sand, mud, snow and dirt, the wheel
part or fully over and the gas down, aired down and not: the help never bogs a rig. It holds the speed the rig had and
brings it down to 13 mph at the lowest (below 11 mph nothing is changed), where the rig used to wind up to 50 mph on a
widening circle.

Fixed: nothing in the hourly work.
- `tests/fly-ui.mjs` (not hourly work): the backflip in flight has 180 s, not 60. It failed on one rig or another in
  three runs here and in a run on `main`, a different rig each time: the test browser, not the game.

Left, for the owner to judge by hand, since every run says "not tried by hand": the running-wide help and the gas
taken off for a turned wheel on dirt change how every rig feels above 11 mph with the aids On (aids Off is as it
was); the braking line replaces the orange line on paved roads by default.

## 2026-12-27, second review: runs 68 to 70 (`bd325d6a`, `9882524f`, `d7e8efe4`), before the live push

Run 68: the hints stop after three other lines and say that Back to trail sets the rig down past the spot, and it then
does so at the first press. Run 69: the wheelspin hint in mud is called twice at most. Run 70: the shelf road reaches to
14 m of an obstacle where the ground leans more than 20 degrees (only the stretch above The Steps on Black Bear Pass
changes: the tool run again on all trails gives the saved files), and a stick shift's engine no longer stalls while it
holds the rig back.

Checks at `d7e8efe4`: 19 run, 19 pass (coach 571 of 573, convoy, set-down, the new `coach-ui`, `wheels-ground`,
`shelves`, `mechanics`, `gears`, `feel`, `stock`, `terrain-modes`, `hairpins`, `smooth-road`, `road-grip`, `reverse`,
`release`, `race`, `skip`, `recovery-jobs`); Black Bear Pass 9 of 9 obstacles hold. The road above The Steps looked at
in the game: level, the rig stands on it, no page errors.

Fixed:
- `js/coach.js`: since run 68 a new place is told by the position along the trail. More than 30 m off the trail, and
  off the route in a town, the game holds that position still, so a rig stuck a second time somewhere else was taken to
  be at the first spot and went straight to "beaten". 45 m in a straight line now counts as a new place too. On the
  trail nothing changes (two trails of the coach check give the same counts); `tests/coach-ui.mjs` has the case.

Left: a stick shift rolling backwards down a climb in gear with the feet off no longer stalls either (it did before
run 70); the run's choice, not changed.

## 2026-12-27, third review: runs 71 to 74 (`f3969f38` to `7f736729`, PR 73) and the new gauges (PR 74, `950fd8fc`), before the live push

Runs 71 to 74: off the gas in low range down a hill, a turned wheel still steers; the Grave Digger gets the running-wide
help on pavement; run 73 changed nothing; a short hop now counts as a landing, so low cars do not patter after a dip in
a bend. PR 74: altimeter, live horsepower and torque in the gauges box.

Both diffs read, and the two merged locally (one conflict, in `physics.js`, both sides kept). Checks on that
combination: 26 run, 26 pass (coach 590 of 592, convoy, set-down, race, playground, hud-overlap with 13,312 layouts, the
new `altimeter` and `engine-output`, `jumps`, `track`, `wheels-ground` among them); 140 of 140 obstacles hold their
grade. The gauges looked at on a phone upright and sideways and on a desktop: nothing overlaps.

Fixed: nothing. Not reviewed: the ground and rock graphics branch (`astra/ground-and-rock`) and PR 75 (online rooms).

Left, for the owner: on an upright phone the gauges box is now about half the screen's width, where it was a third.

## 2026-12-27, fourth review: runs 75 to 77 and PRs 80, 81, 82, before the live push

Reviewed: PR 78 at `f519ea25` (hints for creeping through soft ground and for an engine out of pull, two places on t25
and t36 eased), PR 80 at `18c9622f` (gear a rig comes with counts as stock), PR 81 at `26bc1f14` (Kid controls, with
flying, and a crash in a race on a trail when a rival sits on your tail), PR 82 at `d9fd0c5e` (controller pedals,
steering reach, new layout). All read, and checked merged together on `main` (`d29042b0`).

- 28 checks pass on the combination (coach 788 of 789, convoy, set-down, gamepad, kid, kid-ui, kid-pad, kid-fly, race,
  race-ui, city-race, playground, hud-overlap among them); 140 of 140 obstacles hold their grade. The long ones ran with
  the first versions of PRs 81 and 82; what those changed after that is only the kid and controller code, checked again.
- Kid controls off: 40 s of scripted driving on t34 and k6 ends each 10 s in the same place as on `main`, to 0.1 mm.
- Kid controls on with a controller: drives itself, trigger and lower button are Go, the stick held over stays on the
  trail, the brake stops it without backing up, the other buttons switch nothing.
- The out-of-pull hint with the nose against a wall: the same hints in the same order as before.

Fixed:
- PR 81 (put in by its thread): turn assist left on is put away when Kid controls come on. It cut in now and then with
  the wheel held over, and a child cannot switch it off. `tests/kid-pad.mjs` is the controller check above.
- `tests/touch.mjs`: "a cancelled touch lets the gas go" failed once under load because it looked before the page had heard of the
  touch being cancelled. It waits 80 ms now. The game was right.

Left, for the owner: a real controller, a real child and tilt steering on a real iPhone have not been tried.

## 2026-12-27 evening: two-player split screen (PR 86, `95f691e7`) and kid controls on a controller (PR 85, `4080acb0`)

Asked for by the owner with the split screen itself ("Do it with Opus in careful steps, and then you can use Fable to
review the work"). PR 86 contains PR 85; both were read against `main` (`39427ba8`) and checked together.

Checks, all passing: `split` (side by side on t17, and `LAYOUT=stack VIEW=1536x730`), `split-places` (eight kinds of
place), `kid-pad`, `kid-ui`, `kid`, `gamepad`, `touch`, `online`, `race-online`, `race-ui`, `garage-reset`,
`garage-gear`, a third of `hud-overlap` on the five half-screen sizes (1,760 layouts, none failing), the client syntax
check and `tests/e2e/offline-update.mjs`. Also tried by hand in a browser, which `split.mjs` does not do: a new rig in the
middle of a drive (the other half swaps the model, and a touch still moves both rigs), one half restarting the trail,
Kid controls turned on from one half's own pause menu, and sound with and without a click on the page.

One driver: every change outside `js/split.js` was read for what it does when there is no seat. The sound levels are the
same numbers (0.5, and 0.14 in stealth), files load by the same fetch, the room link's delay and send rate are untouched,
and the only thing a one-driver player sees is the Split screen tile (screens of 600 px and up, not the phone copy).

Fixed (PR against the split screen branch):
- **Sound in only one half.** A browser lets a page make sound after a click or a key on it. A click on the two halves
  lands in one of them, and the other's sound stayed off until the next drive. Seen with a real mouse click in the test
  browser (half 1 running, half 2 suspended). The page now lets both go once any part of it has had a click
  (`Split._hear`). Played with controllers alone on a page never clicked there is still no sound, as in the one-driver
  game: whether Chrome counts a controller's button could not be tried here.
- **Units and sound in a half's pause menu** changed that half alone and were gone at the next split screen, though the
  notes say they follow the main Settings. They now change the main Settings and the other half (`Seat.keep`).

Left:
- A trail that fails to load in one half only leaves the other on "Waiting for Player 2" until the first presses Ready
  again. The halves share each download, so a failure is nearly always both halves', which recovers by itself.
- Player 1's rig and gear are copied from the owner's Garage the first time only; later Garage changes in the one-driver
  game do not reach the split screen's player 1. The build thread's choice, for the owner to judge.
- Not tried by anyone: real controllers, a real graphics chip, Safari. Two controllers of one make give the browser the
  same name: if both drop out and come back in the other order the halves trade hands (Swap sides is on the join screen
  only).

## 2026-12-27 night: split screen with friends online, four drivers (PR 88, `e80d47c6`, on top of PR 86)

Checks, all passing: `split-online` (t17), `split`, `online`, `race-online`. The room server is unchanged, and its rules
were read against the new client code: a seat is one connection, so a second request to sit from the same connection
cannot make a second seat; the names the two halves are known by pass the server's name rule untouched, which is what
lets a half tell its own computer's seats from a friend's.

Friends who each drive alone (`Net`, no split screen): the reconnect now waits to be seated before it calls itself up,
and asks a full room again for 70 s. A joiner is still set down behind a driver more than 30 m from the start, now
measured from the start line. In the arena a second driver starts 9 m to the side of the first, not on the same mark.
With three or more, Jump goes to the nearest driver who is not beside you. Two friends see nothing else new.

Fixed (PR against the four-driver branch):
- **A friend joining alone moved the host.** A split screen pair hosting at the trailhead was left waiting to line up
  with friends who were not there yet. When a friend who drives alone joined, on player 1's spot, it was player 1's rig
  that was set down 22 m up the trail. Seen in a browser with the real room code. With no friend in the room a half now
  stops waiting (`Game._joinIn`), and the one who arrives moves. New check: `tests/split-solo.mjs`.

Left: the friend still lands on player 1 for a moment before moving clear, as a joiner always has online. Not tried
over a real network, with real controllers or on a real graphics chip. Start places for four were the author's check
(k3, k4, k7, k20, t34), not repeated here.

## 2026-12-27 night: voice chat with friends (PR 90, `5f2e21f8`, on top of PRs 88 and 86)

Read for when the microphone is open, who can hear it and what the server lets through. Tried in a browser: on and off in
quick turns while the browser still asks, the device taking the microphone away twice at once, off or muted during that,
a refused microphone, a room that is lost. Checks with the fixes in: `voice` (both halves), `online`, `split-online`,
`split`, `race-online`, `kid-ui`, `hud-overlap`, `touch`, all server tests, types.

Fixed:
- **The microphone stayed open after a room was lost for good** (`js/net.js`). When the seat could not be taken again (one
  unanswered request is enough), the game let go of the room but not of the voice: friends linked directly still heard the
  driver, and neither the Voice key nor Off in the pause menu did anything. It closes now, and `tests/voice.mjs` checks it.
- **Room codes could be guessed by trying them all** (`server/rigRooms.ts`). There are 331,776 and nothing limited the
  tries (84,000 a second on this machine). It mattered less before people talked there. Now 20 wrong ones from an address, then one in 5 s.
- **Nobody was told who could hear them** (`js/voice.js`). A line now names whoever joins the talk, listeners included.
- The day's 90 MB of carried sound counted the sound but not what goes around each packet, about a third more (`TALK_OVER`).
- On an upright phone the room line cut "mic on" off; it stands before the number of drivers now (`js/hud.js`).

Left: the day's count starts again when the server has slept. Voice left on opens the microphone again in the next room
(shown on the key and the room line). Not tried by anyone: real phones, a real microphone, real networks, echo from speakers.

## 2026-12-27 night: nine pull requests together (PRs 92 to 96, 98, 100 and the hourly runs 78 to 84 in PR 84), on the garage and the signs

Heads: 95 `ba846344`, 96 `cbe27b5d`, 93 `c6214080`, 94 `7f9f2755`, 92 `c8bd5228`, 100 `40064a27`, 84 `34a816dd`, 98 `09c766c1`,
on main `170aa43d` (which has the garage, PRs 97 and 99, and the signs). Joined by
hand, since most of them change `js/app.js`, `js/game.js` and `server/rigRooms.ts`, and read and run as one. About 60 game checks, the
305 server tests and the type check pass. The hourly runs needed nothing.

Fixed:
- **A race could be called in the middle of shared recovery jobs** (95 with 96): friends' races now need `!this.jobs` (`js/game.js`).
- **The lot stuttered while it prepared rigs** (97): the ramp test behind a rig's numbers ran in one go, up to a second here. `statsAhead`
  (`js/stats.js`) does one lift at a time and waits while a rig rolls out. The numbers are the same.
- **A lift back before an obstacle cost trail score points at it**, and a third one made it a 0 (98, `TrailScore.watch`).
- Contact notes piled up for the whole drive with the sound off (98, `js/rub.js`).
- Checks that had fallen behind: `split`, `split-modes` (the lot's layout), `split-places` (Line up now asks by itself), `trail-score`,
  `city-convoy` and `city-race` (the signs' fonts; `race._mine`).

Also tried: Playground online with Regroup and the next trail; the next trail during shared jobs and a race in split screen; Line up four times
running in split screen, one driver late, one holding the gas (both on the line, in their own lanes, every run timed). Looked at: the hot
tubs, the Escalator, the Tumbler, the rock marks. Drawing cost: the workshop on Low 133 draws and 218,000 triangles against the old
garage's 201 and 372,000; every rock mark laid (2,600) made no difference that could be measured.

`drag`, `together`, `split-online` and `race-online` can fail on a busy machine; run alone they pass. Not tried by anyone: real phones,
the iPad, real networks. The contact sounds were judged by the owner, not here.
The garage's finishing pass and the signs were made and checked by their own threads; here they were only run together with the rest.
PR 101 (High becomes Medium) is not in it: the owner chose to wait until the new High is finished.

## 2026-12-28, small hours: the trail menu, the driving line and the faster opening (PRs 102, 104, 105), joined onto the batch above

Heads: 102 `b7fc4855`, 104 `ee2b29a4`, 105 `3ff902f7`. Read, joined and looked at. Split screen's own choice of race or jobs decides what the map offers,
as it does in the list; picking the next trail for a room stays the plain list. Hell's Revenge's ground model was made again for its new line.

Fixed:
- **An update could leave a phone with an empty screen** (105, `tools/offline-worker.js`). Rig Hero's ninety scripts became one. A phone that never finished
  saving the old ones, on a slow signal, goes by its old list, asks for scripts the site no longer has, and nothing starts. The new worker now looks for
  that as it takes over and opens the page again; and later updates do the same for themselves. Seen by going from the live site's build to this one.
- A list that came too late for one opening is now read to its end, so the next opening has it (105).
- With an older saved copy of the game behind the new page, an early tap left "Getting ready" over everything (105, `index.html`).
- **The map stayed frozen once a phone had taken its picture away** (which it may do while another app is in front): `js/trip-view.js`, and the
  same in the garage (`js/garage-view.js`). Both now draw again, light included.
- A race started from a trailhead's board, left by way of the home screen, made the next Race a plain drive (102, `_raceOnce`).
- The small ground models went on coming down behind a drive that was loading (102, `readyLands`).
- The line was laid once for good, so where its ground had not come down yet it stayed at the wrong height until driven past (104, `js/guide-line.js`).

Update tried as a phone, live build to this one, in a browser: good signal (new game at the first opening), slow list (old game once, then the
new one), no connection, some scripts never saved. Each opened and drove. Not tried: Safari, a real phone, an iPad or a controller.

## 2026-12-28, night: the winch, the camp and Skip (PRs 106 `54c3c1af`, 107 `3a203282`, 108 `90c6eab5`), on top of PR 103

Read, tried on climbs, joined, and gone to from today's website as a phone (good signal, slow, none, scripts missing).

Fixed:
- **The winch let go at the top** (106). All the way in, the line came off by itself: on a climb the rig that had just been
  pulled up rolled back down, 39 m in the worst try. A line between two rigs now holds until Unhook (`allIn`, `js/tie.js`).
- **A convoy rig on your line was put back on the trail by the game** (106, `Convoy._lost`), 6 s into the pull.
- **The camp's labels jumped when the picture came in**, up to 180 px (107): they start where they stood last time.

Checks: 15 on the three joined. `online.mjs` can fail "both room lines count two drivers", and `split-modes.mjs` "and drives
it", when this machine is busy; each passes on its own. Not tried: a real phone, iPad or controller, Safari.

## 2026-12-28, 01:55 to 02:30 Denver: everything after PR 103, in one version (PRs 107, 109 to 117 and hourly runs 85 and 86)

Asked for by the owner at 01:48 ("push it all to the phone copy as well as live to the website"). Heads: 106 `69c61cfc`, 107 `4ea9f485`, 108 `90c6eab5`,
109 `76e4ed5a`, 110 `b61aeed3`, 111 `857f33ed`, 112 `58284b29`, 113 `ec6f9d9c`, 114 `c75f4fa4`, 115 `2a3c0c01`, 116 `78afc34e`, 117 `6a3b9cf7`, 118 `8887e188`,
119 `d53a5af5`, runs 85 and 86 `43209bcb`. Each was fine or nearly so alone; most of what was wrong came from putting them together, so merging them again one by one brings it back.

Fixed:
- **Online, a gun's aim, a blast and a winch line used the same places in the position report** (106, 111, 115): the line has 25 and 26, the gun and
  blasts 27 to 32 (`js/remote.js`).
- **The tank**: it kept none of the rules of a line between two rigs, and slid on Antarctica's ice and packed snow (`js/tracks.js`).
- **The Batmobile's bigger blasts and the derby** (111, 115) each had their own way to hurt a rig: one blast now counts once, and a rival's gadgets do not
  set off yours.
- **Change rig in a derby** started a second game under the first. It is not offered there.
- **Split times, start signals and the ferry's arrival went away with Announcements off** (114 with 116 and 117): they use `hud.call`, which always shows.
- **A rally stage asked which car to take again** after Change rig (116).
- **Roofs turned white at some headings** (older, on the website too; seen by the Antarctica thread): the reflected sun is capped for every rig.
- **The end of the trailhead's own lane lay in the open** behind the camp when the camera stands far back, with the tank or on a square screen (107).
- **Online, the computer's rigs in a derby aimed their guns with the winch line's numbers** (115 with 106, `js/derby-link.js`).
- The bake script's height source, which 113, 116 and 117 each changed (`own_ground`, `tools/rig-hero/bake.py`).

Runs 85 and 86: nothing to fix. Update tried as a phone, from today's website: good signal, slow list, no connection, some scripts never saved.
Each opened and drove. Not tried: Safari, a real phone, an iPad or a controller.

## 2026-12-28, 02:35 to 04:20 Denver: solid collisions, the shifting and every rebuilt car (PRs 120, 121, 122, 125 to 128, and 115 to `4a11fc76`), in one version

Left out on purpose: PR 101 (High graphics, held until the owner has tried it), PRs 123, 124 and 129 (newer asks, for the
phone copy). PR 115's `1375cc5b` only adds PR 123 to it.

Faults that only show when they meet, or that a check here found, all fixed on PR 103:
- **Two uses of the same places in the online report.** The push on a rig that was hit is now 33 to 37, behind the winch
  line and the weapons.
- **A convoy rig was pushed twice a step**, by its own old touch rule and by the new one. Only the new one is left.
- **Online derby, a crash the two games saw at different strengths** (`rammed` in `js/derby-core.js`). A much harder report
  within 0.6 s was dealt out in full on top of the first: thrown and hurt twice. Now only the difference is added. The other
  misses of `tests/derby-online.mjs` were the test comparing before a last message had come; it waits for it now.
- **Low graphics drew the rebuilt rigs in full**: a race of four went from 0.72 to 1.05 million triangles. They are
  thinned as they load (`js/lighter.js`): 0.70. Medium draws 2.8 million in the heaviest race of four, against the
  3.0 that Bronco, Wrangler, G 63 and Jimny already draw.
- **Rigs' reach** (`js/bodies.js`) measured again for eleven rebuilt rigs.
- **Two obstacles lost their grade with the new shifting**, Castle Rock Headwall (k9) and Truckers' Ruts (k10). Sized
  again; every obstacle on all 25 places holds.
- `tests/engine-output.mjs` leaves out the tank at its governed top speed.

Checked on the joined version: about fifty of the game's checks, types, 306 server tests, and an update from today's
website as a phone does it. `drag`, `split`, `split-online`, `online`, `friends`, `camp`, `derby-ui` and `race-online`
fail now and then on a busy machine: believe them only when they run alone. Not tried on a real phone.

## 2026-12-28, midday Denver: weapons you aim, repairs, the driver, the easier derby and the real gearing (PRs 123, 124, 129 to 132, 134, 135), in one version (PR 133)

Fixed on PR 133:
- **An F1 engine in a truck stopped at 111 mph** (it had been 184, and a stock Wrangler does 143): the axle it is given now
  suits a higher speed (`SWAP_TOP` in `js/tuning.js`, 80 m/s). About 150 to 178 mph in most rigs, still through 4 to 6 gears.
- **A stuck race rival never backed off.** On smooth ground one rule put it back in high range, and its rear locker out, as
  fast as the rules for a stuck rig put them in. With the new gearing the Supra leaned on a wall in Boston for 20 seconds.
  They are left alone now while it is stuck (`js/race-driver.js`).
- **The convoy rig ran into more in Boston** (29 knocks against 16 over five drives). The livelier road pedal and the pull-away
  traction control in a turn are for a foot, not for its driver: `Vehicle.fine` leaves both off (`js/convoy.js`).
- **Two obstacles lost their rating with the new gearing**: Sidehill (k9, 11% taller) and Convoy Breaker (k10, 0.13 for 0.16).
- `tests/derby-online.mjs` waits for the first pictures on a slow machine.

Ratings PR 135's own resizing changed: Gambler's Wash 2 to 3 and Slickhorn Tilt 3 to 2 (t3), Spotter's Whaleback 4 to 3
(t5), Tailgate Dome 4 to 3 (t35), the Rock Pile 4 to 3 (t36). Grave Digger tops out near 72 mph, as the real truck does; it was 152.

Known and left: `obstacles k10` says Two Log Bridge (rated 2) is off. With open differentials it goes from about half the
starting lines, before the change (5 of 9) and after (4 of 9), and no height settles it: the logs would have to be laid anew.

A single drive through a city proves little: one more or one less mile an hour moves the knocks from 3 to 8. Compare five
speeds, or four seeds of a race, before and after.

## 2026-12-28, 14:00 to 16:25 Denver: weapons in magazines, then High graphics, the walker and a demolition anywhere (PRs 136, 137, then 101, 138, 139)

First push, PR 140 (`68d00002`): PRs 136 and 137. Fixed on it: with Kid controls and Go held, a truck stuck in the arena was
set back in the same spot over and over; it goes to open floor now, facing the clearest way (`js/kid-ui.js`).

Second push, PR 141 (`a925e214`): PRs 101, 138 and 139. Fixed:
- **The jungle's giant trees stopped nobody on High.** When the scanned plants arrive a tile is drawn again, and that threw
  away its list of solid trunks (`js/scenery.js`, `Forest._replant`).
- High's old meaning in newer code, the derby's rigs left out of the in-between pictures, and the text about who starts on
  what: found here, fixed in PR 101.
- `tests/derby-ui.mjs`: the computer's tank could hit the target before the tank under test did. It waits for its turn.

Checked on the joined version: `high` on 14 places, a demolition on Medium, on High and in the jungle, about 40 other checks,
types, 306 server tests, and an update from the live site as a phone does it. No shader reads more than 11 pictures.

Known and left:
- The walker's feet stay behind in the workshop when it stands out in the lot (its thread is on it).
- `release` fails on Grave Digger by a hair (4.2 degrees a second back at 60 on pavement), before this push as well.
- On Low, a camera far behind a tall rig can stand in a tree at a trailhead (seen with the walker on the Rubicon).
- High has never been timed on a real gaming chip.
- `brawl-split` on High misses the result card on a machine without a graphics chip: it has come and gone by then.
- `high` takes a trail's id; the arena is `k4`. For true High in a test, save `look: 2` beside the quality, or the old High
  is taken for the new Medium.

## 2026-12-28, 16:30 to 18:15 Denver: the garage's way back, the opening, the walker's sticks, stock as the default, sound, levels, the helicopter, the bulldozer and the excavator (PRs 138, 142 to 151)

First push, PR 147 (`09e08467`): PRs 142 and 143. Second, PR 149 (`3f29fd88`): the start screen, its sound and the menu's
tune, with PR 146 inside. Third, the join of 138, 144 (flashes and
the hit sign), 145, 148, 150 (the helicopter) and 151 (the bulldozer, the excavator and ground that moves) on top of those. All
read, and every place where 150 and 151 met. Fixed:
- **A broken dig message could hold a friend's game up for good.** The count inside it was believed, and one below zero went
  round for ever (`js/earth-link.js`, `take`). The server only checks that a message is numbers.
- `tests/digger-online.mjs` dug on bare rock; it looks for soft ground, and compares a blade with its own driver's game.
- `tests/reverse.mjs` held the walker to a car's pace, and steered the helicopter like a car.

Where 142 and 145 meet in `js/app.js`, the rivals' cards, the convoy rig and your own race card all ask `isStock`.

Checked: about 55 checks on the join, types, 306 server tests, updates from the live site as a phone does them, and pictures of
the walker at camp, on the lot and in the shop on a phone, a phone on its side and a laptop.

Known and left:
- `engine-output` fails on the walker, before this work as well (974 of 1,050 hp, now 717): legs on flat pavement never ask
  for all of it. The check would have to leave legs out, as it does tracks.
- `opening` leaves too early for its check when other checks run beside it. Run it alone; so with `online`, `friends`,
  `together`, `race-online` and `camp`.
- The Tumbler, the tank and the walker as derby rivals were not measured level by level, only ordinary rigs.
- Who wins a demolition with the helicopter, the bulldozer or the excavator in it was not measured level by level either.

## 2026-12-28, 19:20 to 20:15 Denver: map sounds, the memory each drive left behind, and team battles (PRs 153 to 156)

PR 154 (`eeb6d13e`, background sounds on the maps) needed nothing and went live on its own. PR 153 (`b9e348ec`, the friend at camp
drives the start screen's Wrangler) needed nothing either. PRs 155 (`5173353d`) and 156 (`950568a8`) are joined here.
Fixed:
- **The sides of a team battle stayed with whoever sat it out** (`js/brawl.js`). The sides and the computers are sent ahead of the
  places and kept until the demolition opens. For a driver who was not in it nothing ever opened, so the next ordinary
  demolition had red and blue on that driver's screen only. `tests/brawl-online.mjs` looks for it.

Where 155 and 156 meet, in `Derby.field`, 156's line stands: it has the side of each rig and shares the reflection picture too.

Checked: every part of `teams`, the brawl, derby and harm checks alone, on a split screen and online, `memory` on Medium and High,
and pictures of the new sheets on a phone, upright and on its side.

Known and left:
- On High the first city keeps 18 MB of pictures, once: three visits in a row added 0, 1 and 1 MB.
- The derby crash itself was never seen here, only the memory that was not given back. A real phone has not tried it.
- When the driver whose game runs the computers loses the connection, they stand still for up to 12 seconds, until
  another game takes over.

## 2026-12-28, 20:15 to 2026-12-29, 01:00 Denver: the menu's tune, the Wrangler at camp, the camp's labels, and one Back (PRs 158, 153, 159, 160)

PR 158 (the tune with banjo and whistling) needed nothing: its loop has no jump and it is as loud as the last one. PR 153 squeezed the
Friends label at the screen's edge (`width: max-content` in `css/camp.css`). PR 159 put right what the last review missed: team
battles' `.spot` in `css/app.css` also caught the camp's labels. Look at the start screen after any change to the css. PR 160 is here. Fixed in it:
- **A quick back right after a key could still leave the game** (`js/back.js`). The history entry for a step in was added with the next
  drawn frame, and a phone busy with the next screen may draw none for a while. It is now added in the tap itself. Found by pressing
  random keys and backs for a minute: 4 of 9 rounds left the game before, none of 6 after. `tests/back.mjs` looks for it.

Checked: back (with the trail map), gamepad, garage-return, workshop, trip, touch, camp, leave, opening, menu-music, race-ui, split, friends,
together, derby-online.

Known and left: not tried on a real phone. Inside a frame (the phone copy) the phone's own back is not handled.

## 2026-12-29, 00:50 to 01:45 Denver: the new High trees (PR 162)

Read and compared side by side with main: Black Bear Pass, the jungle, Salt Lake City and Boston, plus the hardwood trail's oaks on
their own. Clear at `5ca02b34`, with no fix of ours. The first head, `1d35e6d4`, drew a High frame on t38 about three times slower than
main in software drawing. Its own thread found and mended that (the shadow pictures read the leaf sheet the dear way); the review had
not timed frames. **Time a frame against main, not only its calls and triangles, when a shader changes.**

Checked on the first head: high on t9, t38, k10 and k20, trees, trail-trees, offline-update, types, syntax. Again on the last one: high on t9
and k20, types, syntax, pictures of the aspens. Its thread ran high on t38 and k10 and trees on it, and measured the frame times.

Known and left: never drawn on a real graphics chip. `memory.mjs high` kept 17 MB after Salt Lake City in the full run (on main too), but
not in four shorter runs; cause not found.

## 2026-12-29, 01:50 to 03:30 Denver: the High jungle, forest floor and rally pines (PR 164)

Read and compared side by side with main: the jungle road and its crowns, the rally stage's pines and birches, the floor under the oaks.

Mended:
- **The rally pines turned wide and dark at 85 m**, where a tree changes to its far shape: 20% more cover and 18% darker than the near one.
  Its thread narrowed the far fans; now 8% less cover and 9% darker (measured by drawing both shapes at 85 m, five variants each).
- **Some drives left a picture of 18 MB on the graphics chip** (`js/signs.js`; on the website before this too). Three's shared shadow
  material keeps the last picture it was given and hands it over again in the next place, after it was freed. The signs now have their
  own shadow material, thrown away with them. Salt Lake City leaves 0 to 1 MB; it left 17 to 18.

Checked on the two together: high on k10, memory high, signs, trees, offline-update, types, syntax. Before joining: high on k50, trail-trees, leave.

Known and left: never drawn on a real graphics chip. High keeps two painted leaf sheets, 21 MB each, for as long as the page is open.

## 2026-12-31, 23:05 to 2027-01-01, 01:30 Denver: nine updates read one by one and joined (PRs 177 to 185)

Kestrel (177), Laguna Seca (178), the police chase (179), Coppersmith (180), heavier hits (181), bigger race grids (182), three menus (183),
the arenas and ways to win (184) and four animals (185). Everything together is the branch `claude/project-thread-l1ud3k`; don't join the
single ones again, because what goes wrong where they meet is mended only there.

Mended where they met:
- Two different hits were both called "toss": Kestrel's throw (6) and the hippo's (24). The animals' one is "tusk". KINDS in
  `js/derby-link.js` and its copy in `js/harm.js` must stay the same list in the same order.
- Kestrel tore doors, bumpers and then the legs off a T-Rex. On an animal a pull is a plain blow (`take` in `js/derby-core.js`).
- Blows by Kestrel, Coppersmith, the excavator and the animals did nothing to police cars. They count now (`BLOW` in `js/heist.js`).
- A knockout replay is not shown across Coppersmith's change of form, where it drew the wrong shape (`js/replay.js`).
- `reset` keeps what the later updates added to `Damage` (lives, dents, who threw it), and a change of form sets the shape again.
- The chase belongs to the racing menu, and Back goes there. Rivals in a race leave Coppersmith's own paint alone.

Animals on their own (11cecf7a): the walker's 37 lines of results are the same as on main, `js/jungle.js` leaves the river as it was for
everybody else, and the barriers at Laguna Seca hold them. Not mended, and the same on main: driver-seat and reverse fail on Kestrel,
road-grip on the walker and the helicopter.

For the owner to decide: in a demolition Coppersmith wins nearly every heat it is in, and the T-Rex nearly all of the others.

### 01:00 to 02:30 Denver: four more, and newer heads (PRs 184, 180, 186 to 189)

The coliseum's wild T-Rex (184), Coppersmith's round Transform key (180), Lost Basin (186, in the Demolition menu on the owner's word),
Hunted (187), Meridian the space ranger (188) and the princess and the cowboy (189) are in the same branch. The animals and Kestrel are live.

Mended:
- Hunted: `this.round = 0` hid the method `round(kind, veh)`, so a bullet or a laser pulse that met the T-Rex threw an error. It is `shot` now.
- Hunted: when every runner had left a room in the middle of a hunt, the T-Rex's game never got out of that round. It ends after 7 s alone.
- Kestrel could not hit the wild T-Rex at all, and his punch from the ground never reached a T-Rex anywhere: it was measured to the
  body's middle, which is over his head (`reach` in `js/sling-combat.js`).
- The laser, the rope, the stars and the kick have a weight against police cars and the wild T-Rex. A laser leaves bullet marks.
- Nobody holds the hill or takes a flag from up in the air (`low` in `js/derby-games.js`).
- Meridian stands on what is in each arena (`place` in `js/ranger-play.js`, from the phone copy's thread).
- Coliseum: the seat by a gate put the view of a low animal inside the stone over the gate (`js/game.js`).

A new weapon or creature has to be added or tried in: KINDS (two lists), BLOW and ROUND in `js/heist.js`, `shot` and `strike` in
`js/hunted.js`, the list of bullets in `js/wreck.js` and `js/harm.js`, `low`, every arena's first view, and Kestrel's blows on it.

### 02:30 Denver on: the rest of the night's work (PRs 190 to 192, and newer heads of 178, 179, 187, 189; the giants)

Matt, 01:24 and 01:47 Denver: everything built tonight goes live in one push once it is finished and reviewed.

- **Race and Battle Index (191, 192)**: read and run with `LIST=1`. Mended: the riders' rope, stars and kick were worth nothing in the Battle Index (they stood at 279 to 295; now 375 and 386). After any new rig: `node tools/rig-hero/rank.mjs`.
- **Top Gear test track (178)**: `k12` was not in the racing menu's list of maps, so it would have shown under crawling.
- **Kid controls for every ability (190)** knew nothing of Meridian, the riders or the giants. Mended in the join: Meridian has Laser, Boost and Fly, finds his own way along the trail (`KidRanger`, `js/kid-sling.js`) instead of standing still, hops over what stops him, and comes down by himself; the riders and the giants have their moves with pictures of their own. `tests/kid-moves.mjs` covers all five.
- **Police chase with Chargers and Explorers (179)**: two ways of telling a police car it was hit had met, and every bite and bucket counted twice. Once now.
- **Resculpted horses (189)**, **Hunted (187)**, **the giants**: joined; garage pictures of the riders taken again, since the animals' shared drawing code had moved on.
- **Stock lines** for Kestrel and Meridian and an axle row for the Coppersmith were missing (`stock` and `tuning` failed). `tuning` also asked the helicopter to drive off on wheels, on main too; it is left out of that one check.
- **Controllers (193), menu music (195), the menu sweep (196)**: read, joined as they were. The sweep also mends the garage opening on far too many files at once.
- **DB5 gadgets (197)**: read and joined. Mended: with Kid controls the aim picked rigs that the DB5's smoke hides (`aim` in `js/kid-moves.js`).
- **Undertow on two legs** (the owner, 01:55 Denver) and the riders' jump sound, which the giants' code had silenced, are in.
- **The Kingdom of Rosemere (198, `p3`)**: read, looked at on a phone. In the crawling menu, as asked, and a key under Ways to play.
- **Loading and frame rate (200)**: read line by line. Split screen keeps its own mirror picture for each half (each is a page of its own). The finished site was built and t8, k12 and p3 driven on it.

To know about the push with 200 in it: the site build packs the trail data and takes 1.5 to 4 minutes, and the trail files on the site are no longer plain PNGs.
A page opened before the push, or opened on a very slow signal by its older saved list, cannot read a trail it has not saved yet; opening the game again puts it right.
The packed files come out of zlib, so another Node version may give other fingerprints than a build made here: compare with the same Node, or unpack.
- **The DB5's Oil and Smoke buttons with Kid controls** still read the old timers after 197, so they never showed that they were at work. They do again, and `tests/kid-moves.mjs` knows a laid mine.

Checks on everything together (head `ea6664cd`, and what changed after it again on `fa148277`): about 80, listed by area: menus, garage and kid screens; all 51 rigs' pictures, tuning,
buttons and controllers; physics (smooth road, hairpins, terrain modes); derby, arenas, heist, Hunted, DB5; kingdom, habitat, playground, town, rally, races; rooms with friends,
split screen; `hud-overlap`, `menu-cover` (533 screens), `stands-on`, `same-spot`. All pass. Stopped first, and passed when repeated with less beside them: `workshop`, `opening`, `menus`, `camp`.
Put right in the checks themselves: `driver-seat` (giants), `camp` (the kingdom's key), `kid-moves` (a laid mine), `together` (waits for the host's message instead of looking once).
Not done: a real phone, real friends, the sounds by ear. The breakable surroundings (later commits on PR 194) and the heist menu (201) are not in this version.

## 2027-01-01, 05:00 Denver: the heist as a menu of its own (PR 201)

The version above went live at 04:40 (`628114fa`). This one is PR 201 on top of it, and nothing else.

Read: `heist-core.js`, `heist-jobs.js`, `heist-net.js`, `heist.js`, and what it touches in `slicks.js` (a heist's oil slides like the DB5's), `physics.js`, `police.js`, `app.js`, `game.js`. Nothing to mend in the game.
Salt Lake City and Boston move from the racing menu to the heist menu; cruising and street races in both are under More there.
In the checks: `heist-online` gives a page a minute to open instead of 15 s (three games at once on one machine).

Seen on the way, older than tonight: in the Boston race a rival sometimes leans on a stopped city car in the narrow part about 750 to 780 m in for up to 9 s, so `city-race k21`
fails one run in three, on the old `main` too. For an hourly run to mend.

## 2027-01-01, 05:50 Denver: weapons break the surroundings (PR 194's last commit, 156405b0)

On top of what is live (`6839dc44`). Not for the website until the owner says yes to it.

Read: `ruin.js`, `ruin-link.js`, and its changes in `city.js`, `scenery.js`, `cannon.js`, `beast-ui.js`, `buildings-high.js`, `sling-*.js`. Mended:
- It and the heist both spoke under number -10, so in a room one would have taken the other's news. The ruins now use -11 (`net.js`, `split.js`).
- Meridian's laser did nothing to a wall, and went through trunks and parked cars when a wall stood behind them: it has a path of its own in `ranger-play.js`. It now stops there and counts. New part `laser` in `tests/ruin.mjs`.
- A round that a trunk or a parked car had stopped still hurt the rig behind it in a demolition (`cannon.js`).
- The stumps, flying pieces and dust clouds were not given back when a drive ended.

Tried: a police chase in both cities with the blocks around the start flattened first, from alarm to arrest; holes, rubble and wrecks on a phone screen.
Left as it is: "Try again" after a chase is the same drive, so what was broken stays broken; Painted Gap's buildings and the arenas cannot be broken.

## 2027-01-01, 06:10 Denver: Grave Digger's donuts (a commit of its own, after 2123f383)

Live since 2026-12-29: with Stock capability (the default since `f78f75e9`) the arena never counted a donut or a cyclone for it. Its lockers are there but off, and without traction
control an open axle drives one wheel, so it turned at 1.1 rad/s at most where the arena asks for 1.5. 
Now `Arena.stage` sets `spool` on a rig with rear steering, and both wheels of an axle drive there as they do with the full kit: two donuts again in `tests/arena.mjs`.
Nothing sets it on a trail or in a demolition, so those are as they were. Not for the website until the owner says yes.

## 2027-01-01, 10:45 Denver: breakable traffic (1a97b060) and the heist menu's music (PR 204, 4ac609a4)

PR 204: read, loudness and loops measured against the older tunes, six menu checks. Clear as it was.
Traffic, mended:
- Kestrel punching a car to pieces before any shot had been fired stopped the game with an error: the ruins had not yet looked up what stands where (`Ruin.struck`).
- Going round a wreck, cars went through parked cars in Boston and through those coming the other way. `Traffic._past` now looks for room first; they wait if there is none.
  Three minutes with twelve wrecks in Boston: a car inside something solid in 493 of 15,000 looks before, 0 after; inside another car 4 before, 0 after; inside a wreck 312 before, 12 after. Salt Lake City: 13 inside another before, 0 after.
Left: in Salt Lake City a car still brushes a wreck that lies askew (70 of 15,000 looks, 129 before).

## 2027-01-01, 11:00 Denver: ramming cars to pieces (67117829), all of it joined

Read `ram`, `rammed`, `_throw`, `dent`. Tried with the tank against five parked cars in each city: all broken, the wreck 8 to 14 m off, the tank goes on at 10 to 12 m/s. Somebody who joins
afterwards gets the same wrecks and the same empty kerbs (a phone on Low keeps five of them). Nothing to mend. The owner, 10:39: "Yes, everything can go live once the review's done."

## 2027-01-01, 11:30 Denver: Kestrel's swing and punches (PR 205, 6eeb1fcb), four garages (PR 206, 569ac14e), hourly runs 87 to 94 (1c40a2c6)

Joined on top of the breakable surroundings, no conflicts. Covered by the owner's "Yes, everything can go live once the review's done." (10:39).

Kestrel: looked at with `tools/rig-hero/sling-strobe.mjs`: the path is an arc round the anchor, his body lies along the web, and on a car he is on all fours between blows. The third blow is both fists on the
roof he sits on, not the ground slam the owner turned down; damage and timing are as they were. His checks with lower height floors are right for a path that dips: he still keeps or gains height on held swings.

Garages: looked at all three new ones, phone and desktop. Words clear, the rig and the lift in the same place, and going round the menus leaves nothing behind in memory.

Hourly: read `js/steady.js` (a dropped or hanging download is asked for again, a missing file is not) and `js/save.js` (every list it checks matches what the game writes, so a good save comes through whole).

## 2027-01-01, 12:15 Denver: heist crew and ways in (PR 210 at f85bd36c), racing pit wall and laps (PR 211, 2982eb9c), fight posters (PR 212, af366018)

Joined on main 6dda71c7. Los Angeles and New York were joined and checked too, then taken out again: the owner, 12:05, on Los Angeles: "Those graphics look below our standard." New York's branch holds it.

Mended where they meet:
- The pit wall always spoke of miles and feet; its table, facts and board now follow the units setting (`js/units.js`), as the hourly runs had just made every other menu do. So do the race's opening words and end card.
- `EventView.drag` asks the pit wall (`guest`) first, then the posters (`stage`). The two never stand in the same menu.
- `App.show` clears both menus' classes.

Read: the computer's drivers see laps as one long road (`LapRoad`); with one lap nothing differs from before. `PitWall.leave` puts back sky, fog, sun and floor. The fight is the one on the card (`app.bout`, used once).
Looked at on a phone screen: table, track and board; wall, drum and gate.

## 2027-01-01, 13:00 Denver: the model city (PR 210 at 1dfde381), the gear tab (PR 214, 3f684709), Hunted in the heist menu (PR 215, 67d88748)

Covered by the owner's card answers of 12:29 and 12:52 and, for the gear tab, "Yes, everything can go live once the review's done." (10:39).

Mended where they meet:
- The planning table took its distances from a function that was gone since the units setting came (`miles` in js/heist-menu.js, now `near`): the table would not have opened at all.
- Gear belongs to a menu, and Hunted has moved to the heist menu, so it lost the winch and the traction boards on a mud road by night. It keeps the trail gear: in its garage, on the drive and in a room (`placeFor`, `_gearPlace`; tests/gear-menus.mjs).
- Police Scanner and Fake Plates now count on top of the lookout's skill.

Left as proposals for the owner: how strong the nine new cards are.

Memory, going round the four menus with sound on, phone size, Medium: what is live leaves 17 MB behind a round on the page's own side (the camp's picture, held by textures the whole page shares).
This join leaves the same, no more. Its new pictures hold at most 73 MB of graphics memory while they are open (52 for those menus before, 67 for the camp).

### Joined on top the same evening (`c64ace05`): the crash fix, the inside job, Los Angeles and New York

Looked at: the menus' memory fix and the protection against a closed page (`281c15e5`, `3e6e37ed`, `ae177b2c`), the heist's
inside job, second car and big scores (PR 210 at `04695aa2`), Los Angeles at `04c38eb9`, New York at `bca27f49`.

Fixed:
- **A lost picture could leave the game frozen** (`App._foundPicture`). `g.stopped = false` stood behind a comment on the
  same line and never ran, so where a drive can't be drawn again on the spot it stayed under "One moment".
- **The model city brought a drawing surface of its own** (`js/model-city.js`), against the new rule in `js/easel.js`. It
  borrows one now, gives its size up while it waits, and sweeps before it goes.
- `tests/menu-memory.mjs` counts a picture's screen with its graphics: it called a level 320 MB a leak.

Known: memory on Medium at phone size is about 630 MB in New York and 547 in Los Angeles, against 417 in Salt Lake City.
No real phone tried.

### Second version the same evening (`c23a3447`, PR 210): heat 1 to 5, play, watch or skip, and bigger cities

Read in full, nothing to mend. Online heists, the inside job, the moments, the simulated chases, the heist's screens and its
layouts pass on the joined head. With it: the first tap after the page opens is no longer dropped (`js/menu-parts.js`).
For the owner: prison and tram jobs in New York and Los Angeles are hard on Medium; a stand-in driver did not get away
in four tries.

## 2027-01-01, 15:30 Denver: quiet or loud (PR 219, 4bda4ebd), spending the money, Quill and the news film (4e9d0a1c), steering wheel (PR 221, 936fd28d), cars in the menus (PR 220, b2356a75)

Mended:
- **Quill came to the next big score while she was "off the case"** (`js/heist-quill.js`). Beaten in one city, with the three pieces for another ready, her car still came. Now she stays away, and says so in the result.
- **Her streets were picked again after a change of rig**, from another place, so a street she had already used could count as new. They are kept as they were.
- **A car could stand in a menu twice** (`js/event-view.js`, `cast`): away to another menu and back while the cars were loading, and both rounds put theirs down. The older round now gives way.
- **The pool table and the heist car stood in each other.** The table is now left of your rig, where a phone shows it.

The steering wheel needed nothing: without one, `acceleration` and `hairpins` print the same numbers as main. No real wheel has been tried.

## 2027-01-01, 17:20 Denver: characters (PR 224, 3e6904d4), Play offline (PR 225, c1b67a00), High graphics in every place (PR 226, fde5c4db), Paris (PR 227, ff0bef9c), London (PR 228, 2c136384, not clear yet)

Mended:
- **A character's nose turned faster on a fast screen** (`js/game.js`, `_nosed`, PR 224). It went by drawn frames; now by time.
- **Kestrel and the ranger could break the game by hitting a London bus** (`js/sling-combat.js`, `js/ranger-play.js`). A bus had no weight there, so its speed became "not a number". It has one now, and its real length.
- **A burnt bus was solid only in its middle** (`js/ruin.js`), and police and convoy rigs saw only its middle (`spots` in `js/city-traffic.js`).
- **Racers near a wreck were told it had no length at all**, in every city (`Traffic.along`, new with London).

High graphics, Play offline and Paris needed nothing. High, Paris and London change the same files, so they are joined on London's branch and that join is looked at next.

Not tried: a real phone, a real gaming laptop, the new characters' sounds by ear.

Later the same evening: Paris joined with High graphics (5e61dcde), the plain Settings key (PR 222, fe24e10f) and London joined with Paris (f976741c) were read and are clear. Left for later: about 215 m from London's start a computer racer passing another on the left runs into a parked car, because `js/race-driver.js` looks for the room beside it too late.

18:07 Denver: the castle's inside and the Nightingale Tower (PR 229) are clear at 2c54e22e. Mended there:
- **Kid controls broke in every city** (`js/race-driver.js`, on the website too). The child's driver had no number for passing a city car, so near a slower one the gas was "not a number", then the rig's position, then every frame failed.
- **The yard's cobbles showed through the castle's marble floor** (`js/kingdom.js`). They are drawn with a pull toward the eye, which wins along a whole room. None are laid under the keep now.

Left: somebody who comes down on the keep's roof from the air falls through it into the room below.

18:30 Denver: Kid controls in the water and pause from the controller (PR 230) are clear at 5f50bbdc. Mended: after Go to, a rig fetched out of the water could be put back at the lake it was at before (`js/kid.js`). The G920's menu button pauses too. London, the characters and the chip notice were checked against main 79596b6e and are still clear. From now on a cleared head goes live without asking Matt again (his words, 18:24).

19:10 Denver: the 911 GT3 RS turning in on pavement (PR 231) is clear at ab61ffc5, unchanged. Every other rig drove the same 15 seconds as on main to the last digit. Aids Off still spins in the Pikes Peak hairpins, about as much as before.

19:30 Denver: better looking London and Paris (PR 232) are clear at fc1a500d, unchanged. The 50 map pictures turned only bare earth into asphalt, and running the tool again changes nothing. Heists, races, damage, standing on the ground and High pass in both cities, and both were looked at on Low, Medium and High. Low keeps its plain fronts. Not tried on a real phone or graphics chip.

20:30 Denver: three more are clear.
- Real tools for the trail repair (PR 233, 31c331d2). Mended: with the winch being aimed during a repair, the view round the repair took every drag, so the aim stood still (`js/mechanic.js`).
- The crash while flipping through cities on the heist table (PR 234, 56c81fa9). Every city shown was kept in memory; now only the one on the table is, and two rounds of all six stay level. Mended: when the phone took the graphics away and gave them back on the planning step, the table drew a plan with no city and threw an error (`js/heist-table.js`).
- The Heist Index (PR 236, 82e0bc7b), unchanged. Checked joined with the other two.
Not tried on a real phone. Nobody has listened to the tools' sounds.

21:05 Denver: every road car driving right (PR 235) is clear at 99cefd25, joined with tonight's other three, unchanged. Every wheeled rig was driven on both versions (power, lift and brakes in a bend, pavement and gravel, aids On, Sport and Off): the same or steadier. The one exception is Coppersmith with aids Off, which swings its tail far wider when floored in a bend at 30 mph. Trail grades hold on eleven trails. `race-grid` fails on t17 as on main. `tests/hunted.mjs` can fail with "it ends one way or the other": its stand-in driver misses the ferry and floats beside it, 4 of 18 hunts here and 3 of 18 on main, so it is the driver and not the physics.

21:30 Denver: the heist's second rig always arriving (PR 237) is clear at 380b8d3e, on main 098070bf. Called in all six cities from 60 places each, and driven in the real game (call, leave behind, swap) in Salt Lake City and London. Mended: a call for a rig already brought gave a free extra swap later (`js/heist-calls.js`). `heist-online` failed once under load on "a friend in the police who can see you counts" and passed alone.

22:35 Denver: three more are on main `014cd4e0`.
- PR 239 (a lighter Medium for phones, `lite`; the old Medium is a phone's High) at 7e200c2d, unchanged. 13 places opened at phone size with no errors.
- PR 238 (hiding takes longer than the drive to the safe house) at 9fb94455. Mended: a searching police car within 9 m of where you were last seen parked there for the whole search (`Cop.drive`). With the test driver in a Supra, Easy got away 11 of 12 times, Medium 2 of 8.
- PR 240 (gear cards bolted to the body) at df544df0. Mended: six cards made 110 more draws a frame on a phone; `js/gear-weld.js` joins parts that never move, now 12 fewer than before the change. New gear that does not move should go through it.

23:20 Denver: PRs 241, 243 and 242 reviewed, joined on the branch of PR 242 (`fa65a72f`, main `014cd4e0` merged in).
- PR 241 (the planned heist as a line on the road, Cancel plan key): unchanged.
- PR 243 (Tamarack stands, climbs walls and runs over roofs; `js/ape.js`, `js/facade.js`): unchanged. Every other rig drives the same over 15 seconds. In the browser it climbed, crossed the roof, jumped off and ran on.
- PR 242 (nobody leaves a heist city; `js/edge.js`, `js/city-edge.js`): only its tests mended. `city-convoy` and `city-race` had stand-in games without a scene, so the first roadblock stopped them. Tamarack climbed and leaped at the edge of Salt Lake City five times and never got nearer than 8 m. Memory on a phone's Medium: London 643 to 681 MB, New York 561 to 594 MB.
- Known: `city-convoy` "k21 lead" now fails at 25 mph. The convoy rig clips the same street corners on main at 26 and 30 mph, far from the edge. `city-race` k21 Easy swings between 0 and 2 s inside another car on main too.

00:10 Denver, 2027-01-02: PRs 243, 245, 244 and 247 reviewed, each joined on the one before.
- PR 243, its second part (c18a56be; Tamarack's movement and fighting, a Climb button for Kid controls). Mended: PR 242's shut streets had emptied Boston's start of traffic. Lanes behind a shut street stay in use, and cars wait at the corner for the roadblock (`js/city-traffic.js`, `tests/city-edge.mjs`).
- PR 245 (b22f31ae; nothing lies on the heist parts you tap): unchanged.
- PR 244 (92c2bb05; physics check of every menu): every road rig handles the same as before. Mended: a comment in the middle of a line had switched off most of `tests/derby-games.mjs`. Twenty city races with independent traffic gave 15 knocks with it and 11 without, 8 big ones each: no difference. Small seed changes give related races, so they don't show a swing.
- PR 247 (a973728b; Kestrel's Snare, Burst and fists). Mended: rigs of a finished game stayed in the list of tied rigs. `hunted` fails on one Jeep case on main too.

00:45 Denver: PR 246 (the Dragon, id `caldera`) is clear at ebdccc30. Mended: Coppersmith could not start on any trail, because its robot walks without `rig.tracks` and `js/hud.js` read `rig.tracks.wings`; and a rig tied by Kestrel's web stayed in the air if it was the dragon (`js/webbed.js` now brings it down). Every button, map and mode passes. In a demolition it was unhurt after 28 seconds among four computer rivals. Nobody has listened to its roar, or tried it on a phone or controller.

01:20 Denver: PR 248 (the DB5's oil and miniguns, the Tumbler's cannons) is clear at 120faf5b, joined with the dragon, otherwise unchanged. Every rig gets out of the oil, a car at 45 mph goes 65 degrees sideways on it, and it dries up in 40 seconds. `derby-online` failed twice in 12 rounds on timing checks ("one crash, thrown once", "which goes on in the same place for everyone") while other tests filled this computer, and passed every round with more room.

01:25 Denver: PR 248 grew by one commit (the Batpod's and the tank's machine guns) and is clear at 3c265cb2. PR 249 (real top speeds for eight trucks, `limit` in `js/rigs.js`) is clear at f26a98ab, joined with it, unchanged. Each truck stops at its figure on pavement and dirt and slows gently when pushed past it. Every rig drives the same 15 seconds to the last digit below the limit. `race-grid` still fails on t17 as on main. The speeds come from press and owners' pages, not the makers'.

02:00 Denver: PR 250 (recorded gun sounds, `js/gun-sound.js`) is clear at 821607f0 on main 52b52ed9. Every source recording is CC0, checked at its page, in the Debian copyright file of C-Dogs SDL, or in game-sfx's `more-sounds.json`. Mended: the credits name the fireworks' authors. `coppersmith-ui` failed two online checks under load and passed alone. Nobody has listened to the sounds.
