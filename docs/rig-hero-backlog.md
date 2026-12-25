# Rig Hero: hourly improvement backlog

The owner asked (2026-12-24) for "large substantial improvements every hour on this game", and separately that
drivability on and off road is the top priority. Each hourly run takes ONE substantial item (or two related ones) from
the top section that still has open items, does it properly, and logs it at the bottom. Add better ideas as you find
them. Rules for a run are in the scheduled task's prompt and in `docs/rig-hero.md`.

## 1. Drivability (first, until the owner says it feels right)
- [x] Launch: measured 2026-12-24. In a straight line the Wrangler 392 does 0-30 in 1.88 s and 0-60 in 4.23 s (real:
      about 4.5 s to 60), the 911 GT3 RS 1.18 s and 2.58 s. The 2.8 s figure was a launch with a third of full steering
      held, where the tyres share their grip with the turn. Nothing to change.
- [x] Braking in a straight line pulled the 911 6 degrees off line from 60 mph: done 2026-12-24, see "Braking in a
      straight line" in `docs/rig-hero.md`.
- [x] Light rigs over a one-sided bump at speed (Jimny leaned 21 degrees, the Willys rolled over at 40 mph): done
      2026-12-24, see "Road manners, fourth pass" in `docs/rig-hero.md`.
- [x] Phone steering feel at speed: done 2026-12-24 with a simulated thumb, see "Phone steering at speed" in
      `docs/rig-hero.md`.
- [x] Phone steering, the setting: done 2026-12-24 (run 13), "Touch steering" in Settings, and the numbness at speed taken out.
- [x] Phone steering, a thumb that lands off centre: done 2026-12-24 (run 17), see "Where the thumb lands" in `docs/rig-hero.md`.
- [x] Retry, Skip and Back to trail set the rig down where it can stand: done 2026-12-24 (run 18), see "Set down where it can stand"
      in `docs/rig-hero.md`.
- [ ] Phone steering, for the owner: nobody has recorded a real thumb yet (the test's thumb is made up).
- [x] Wheels, axles, ground, tyre width, low range engine, water and drag: built in PR 33 and live 2026-12-25. `js/physics.js` is open
      to hourly runs again.
- [x] Low, stiff cars lost grip with the new wheel physics (911 60 to 0 in 53 m, not 33): done 2026-12-25 (run 21), see "Wheels that
      hopped on a smooth road" in `docs/rig-hero.md`. Run `tests/road-grip.mjs` after any physics change.
- [x] Rigs on 66s rolled over on almost anything: done 2026-12-25 (run 20), see "Monster tyres that weigh what they weigh" in `docs/rig-hero.md`.
- [x] Off road at speed, first half (washboard and whoops on made-up ground): done 2026-12-24, see "Off road at
      speed" in `docs/rig-hero.md`.
- [x] Off road at speed, second half (real ground): done 2026-12-24, see "Off road at speed on real ground" in
      `docs/rig-hero.md`. Landing in a bend no longer trips the rig.
- [x] Charging a ledge at 15 to 20 mph with the wheel hard over rolled a rig slowly onto its side. Done 2026-12-24
      (run 9): the two-wheel guard now reaches down to a jog (`TIP_SLOW`). See "Tipping at a jog" in `docs/rig-hero.md`.
- [x] Crawling: wheel placement feedback. Looked at 2026-12-24: the wheel diagram, the coach's hints, the scrub sound
      and grip lost to wheelspin (`drop`) were already there; on a phone the diagram was too faint to read, so a lifted
      wheel is now ringed in amber and a spinning one glows red, and the diagram is a little bigger.
- [x] Downhill: done 2026-12-24, see "Steep descents" in `docs/rig-hero.md`.
- [x] Downhill, by hand (2026-12-24, see "Braking down a real fin" in `docs/rig-hero.md`): braking while steering down a steep fin (the made-up ramp could not test it well), and
      whether low range now makes trail control pointless on descents (it still does the work up hill and per wheel).
- [x] Hairpins: turn assist, steering down a steep grade in low range, and a hint before each one: done 2026-12-25 (run 24), see "Hairpins" in `docs/rig-hero.md`.
- [ ] With both lockers in a Wrangler needs 43 m to turn round (10 m open). Narrowing it (`LOCK_SCRUB`) moves rated obstacles off their grade, so it needs
      `obstacles-grade.mjs` run on every trail along with it.
- [x] The convoy rig, tested for the first time: done 2026-12-25 (run 25), see "A convoy rig that keeps up" in `docs/rig-hero.md`.
- [x] Shelf roads narrower than a rig, on 15 trails: done 2026-12-25 (run 26), see "Shelf roads" in `docs/rig-hero.md`.
- [x] Black Bear Pass (t9) gets the wider shelf, and the convoy rig no longer cuts bends over the edge: done 2026-12-25 (run 27), see
  "The convoy rig minds the edge" in `docs/rig-hero.md`. What is left there is switchbacks and snow (next item).
- [x] Devil's Backbone made hard enough for its ratings, and the online test's two false alarms: done 2026-12-25 (run 31).
- [ ] For the owner (asked 2026-12-25 15:20 Denver): Widowmaker and Stairway (rated 6) go on 40s 5 of 5, The Vise (5) goes on locked 35s 5 of 5.
  Tried in scratch: ledges x1.2 at Widowmaker (40s 2 of 5) and The Vise (35s 0, 40s 5 of 5), x1.1 or x1.4 at Stairway (40s 0 of 5); Grave Digger
  goes every time. `tests/playground.mjs` fails those three lines until then.
- [x] 60 of 140 obstacles resized so their ratings are true, and the line at 113 switchbacks: the owner said yes, done 2026-12-25, see
  "Why obstacle grades flipped, and the ratings made true" in `docs/rig-hero.md`.
- [x] Pavement with a jolt every 128 m and 2 cm steps all along it: done 2026-12-25 (run 29), see "Even pavement" in `docs/rig-hero.md`.
- [ ] Once PR 36 is on main (it changes the same line): in `bake.py`, blur the tread of coarse ground on
      `np.pad(h, 9, mode="reflect", reflect_type="odd")` and cut the 9 off again, so new bakes have no jolts at tile edges.
- [x] Hints for a stuck rig, tested by following them: done 2026-12-25 (run 23), see "Hints that get you out" in `docs/rig-hero.md`.
- [x] Second half of the check on PR 33's physics (phone time, handbrake turns, every trail end to end), and full throttle digging in on mud
      and snow: done 2026-12-25 (run 22), see "Full throttle in mud, sand and snow" in `docs/rig-hero.md`.
- [x] Sand, mud and snow: checked 2026-12-24 and left alone, see "Soft ground, checked" in `docs/rig-hero.md`.
- [ ] For the owner to decide, not for a run: should trail control (Crawl Control) work a bogged rig out of sand, as
      Toyota's does? Today it crawls at 1.5 mph, which is exactly what bogs a rig. And should a gentle start on level
      sand or snow get a stopped rig going without airing down? Today it does not.
- [x] 911 GT3 RS after a quick half turn at 50 mph: measured 2026-12-24, it settles in 0.23 s on flat ground. The 3.2 s
      was the test (the car had left the paved strip). Nothing to change.
- [x] Camera at speed: the lag behind a fast car is gone (2026-12-24, run 13). Look-ahead into corners is dropped: the owner
      had the look into the turn removed.
- [x] The Playground regrade (2026-12-24, see "The Playground" in `docs/rig-hero.md`): the check drove rock with a driver
      that never looked at it. All five fives now stop locked 35s and let a built rig through.
- [x] Grave Digger rear steering: built by the arena thread (PR 15).

## 2. Feel and feedback
- [x] Tyre and surface sound: scrub when sliding, gravel ping, splash (run 16). Nobody has confirmed sound on a real iPhone yet.
- [x] Skid marks and dust that match slip (2026-12-24, see "Rubber and smoke" in `docs/rig-hero.md`): pavement and bare rock done; loose ground already threw dust and roost by wheelspin. The Playground's oval followed in run 17 (cities already showed it: their streets are the ground itself).
- [x] Haptics on phones that support them (bumps, lockers engaging, hitting the rev limit), and the ground through a controller (run 16).

## 3. Tracks and trails
- [x] Banking and kerbs on the circuits (they come from 10 to 30 m elevation tiles, so they are flat across).
- [x] Solid guard rails on circuits.
- [x] The Playground past 5 (owner, 2026-12-25): Devil's Backbone, four obstacles rated 7 and 8 (run 19).
- [x] Lap timing with sectors on the circuits (run 12): each named part of the lap is timed, the note under the next part's name
  gives the split and the gap to your best lap, the finish sheet counts fastest parts and the ideal lap. A ghost car is
  not built (the owner did not pick ghost runs).
- [x] Real positions for the named obstacles, where an open source gives one (2026-12-24, see "Real places" in `docs/rig-hero.md`):
      eight moved on the Rubicon, Black Bear Pass and Poison Spider; 36 landmark signs.
- [ ] Holy Cross: French Creek is 3.5 km from the real crossing; it is water, so it needs a bake.

## 4. Vehicles
- [ ] The models built by loft (see `chatgpt-rigs-prompt.md` in the project files) are waiting for a redo by ChatGPT;
      when a `codex/rigs-detail` branch appears, merge it, run `tests/models.mjs`, update the phone copy.
- [ ] Afterburner on the Tumbler and Roadster: the owner has not said whether it should stack.

## Log
(one line per run: date and time in Denver, what changed, how it was checked)
- 2026-12-24 04:05 Denver. Hits at speed are swallowed: the load at one corner past 2.3 times its resting load lifts the rig from the middle instead of tipping it, and the tyre sidewall gives before the bump stop (`HIT_G`, `HIT_SOFT`, `HIT_PITCH`, `TYRE_GIVE` in `js/physics.js`). One-sided 0.3 m bump at 40 mph: Jimny 21 to 7 degrees of lean, Willys rolled over to 13 degrees, FJ40 22 to 8. Launch item measured and closed without a change. Checked: bump script on four rigs, cornering grip unchanged, rig cards, `obstacles.mjs t34` (4 of 5, same as before the change: Hell's Gate fails the stock test either way), `all-trails jeep-wrangler-jl t34` (2 resets, 0 undriveable, same as before), syntax, tsc.
- 2026-12-24 05:35 Denver. Off road at speed: the tyre soaks up quick wheel movement (`TYRE_SOAK`, `TYRE_TAU`) and the bump stop no longer springs back (`STOP_BACK`), both only at speed. Washboard body shake at 25 mph: Wrangler 0.66 to 0.34 g, Jimny 0.49 to 0.31 g; Jimny air time through whoops at 25 mph 1.5 to 0.7 s. Checked: rough-ground script on three rigs, one-sided bump (better again: Jimny 4 degrees at 40 mph), cornering grip and manoeuvres unchanged, rig cards, `obstacles.mjs t34` (4 of 5 as before), `all-trails jeep-wrangler-jl t34` (1 reset, 0 undriveable; was 2 and 0), syntax, tsc. Two versions were thrown away on the way: a hard switch on the bump stop and a filtered damper both left the stock Wrangler stuck near metre 5290 of Hell's Revenge.
- 2026-12-24 06:10 Denver. Steep descents: engine braking now works against the slope (`EB_LOW`, `EB_HIGH`, `EB_GAIN`), with the feet off and with the pedal just touched, and the brakes are anti-lock from a walking pace (`ABS_FROM`). Wrangler in low range, feet off: 5 / 7 / 10 / 20 mph on 15 / 25 / 32 / 36 degrees became 2 mph on all four; pedal just touched on 25 degrees: 50 mph became 5 mph. Full brake on a 32 degree side-tilted ramp: slewed 94 degrees, now 6. Checked: ramp script on two rigs, manoeuvres on the flat unchanged, rig cards, `obstacles.mjs t34` (5 of 5), `all-trails jeep-wrangler-jl t34` (3 resets, 0 undriveable), syntax, tsc.
- 2026-12-24 07:25 Denver. Two items. Soft ground was measured and left alone (it does what was asked; three soft trails driven end to end with no resets). Braking straight now holds the rig's heading (`BRAKE_HOLD`): on a 2% camber from 60 mph the 911 turned 3.7 degrees and now 0.8, the Corvette 4.1 to 0.7, the Wrangler 4.0 to 2.8; on the drag strip the 911's 6 degrees is 0. Checked: headless braking script on five rigs, manoeuvres, rig cards, `obstacles.mjs t34` (5 of 5), `all-trails jeep-wrangler-jl t34` (3 resets, 0 undriveable, as last run), syntax, tsc.
- 2026-12-24 08:45 Denver. Off road at speed on real ground: side grip stops growing past twice a tyre's resting load (`LAT_LOAD`) and a rig up on one side lets go (`TIP_*`), both only at speed. Wrangler over a crest in a bend at 35 mph leans 14 degrees (was 20), Jimny on a side slope 15 (was 27); three Hell's Revenge rollover spots gone. The 911 settle item was a test fault. Checked: grip unchanged, obstacles 5/5, all-trails t34 3 resets 0 undriveable, mechanics, syntax, tsc.
- 2026-12-24 09:25 Denver. Phone steering at speed: the touch and stick curve keeps bending past 30 mph (`STEER_FAST` in `js/input.js`). The same thumb lane change at 70 mph in a Wrangler peaks at 0.69 g and moves one lane (was 1.02 g and two lanes); holding straight with a jittery thumb drifts 0.19 m in 6 s (was 1.04 m). Wheel diagram on phones made readable. Checked: mechanics, syntax, tsc (physics untouched).

- 2026-12-24 09:50 Denver (Matt's asks): track start drawn and loaded across the lap join; guard rails hold; grandstands and buildings from the map on both circuits; Nitrous gear card; iPad layout; Tracks renamed More. Checks: rig card, syntax, types, rail hits at 40 to 120 mph, Hell's Revenge drive.
- 2026-12-24 10:40 Denver (Matt's asks): tyre and lift scales replace 40s With a Lift; live garage picture. Checks: rig card, models, syntax, types, online, change rig.
- 2026-12-24 10:55 Denver (Matt's ask): banking and kerbs on both circuits. Checks: Karussell at 60 mph, Le Mans at 90 mph, rail hits, syntax.
- 2026-12-24 10:10 Denver (hourly run 7): handbrake turn. Locked rear tyres slide (HB_MU): GT3 RS at 40 mph 167 to 187 degrees, Wrangler 186 to 193, 180 in 1.8 s; no roll to 80 mph. Checks: rig card, obstacles t34 5/5, all-trails t34, syntax, types.
- 2026-12-24 11:35 Denver (hourly run 8, with Matt's driving-feel asks): steering per rig and no weave at the limit (Wrangler full lock at 70 mph: yaw overshoot 92% to 37%; at 30% stick 117% to 0%), body nod, soft tyre limit above trail pace, engine braking by gear (Wrangler lift-off at 30 mph: 0.15 g in 5th, 0.22 g held in 3rd), tyre types, quick air, Nitrous key, Thrusters. Checks: rig card, obstacles t34 5/5, all-trails t34, models, engine sound, syntax, types, quarter mile 12.95 s at 103 mph.
- 2026-12-24 12:00 Denver (hourly run 9): tipping at a jog. Full lock across slickrock at 12 to 22 mph from four spots on Hell's Revenge, 32 runs a rig: Jimny on its side 8 times before, 2 after; Wrangler and Bronco 0 before and after. Checks: rig card, obstacles t34 5/5, all-trails t34, handbrake turn, syntax, types.
- 2026-12-24 13:00 Denver, run 10: braking down Hell's Revenge's four steepest descents (14 to 20 degrees) measured by script. A full-pedal stop on the cambered 20 degree fin slewed the rig 18 to 21 degrees because the brake's heading hold slept below 9 mph; it now works from a crawl (`HOLD_SLOW`): 1 to 3 degrees. Low range holds 1.6 to 1.9 mph on those slopes by itself, as a real 4:1 case does; trail control still adds per-wheel braking. Checks: mechanics, engine-sound, all-trails t34 (0 spots), syntax, tsc pass; obstacles t34 4 of 5 (Hell's Gate, failing since the real gear ratios, before this run; the obstacles thread is regrading on PR 21).
- 2026-12-24 16:00 Denver, run 11 (runs at 14:00 and 15:00 did not happen: the account's usage limit): skid marks and tyre smoke. A tyre sliding on pavement or bare rock (at its limit in a bend, spinning, or locked by the handbrake) lays rubber in the tyre-print picture and, on pavement, smokes; the circuits' road mesh now shows the prints. Measured GT3 RS at Le Mans: gentle driving and a lane change 0 marked cells and 0 puffs; full lock at 40 mph 213 cells; handbrake turn 979 cells and 118 puffs; launch 89 cells; hard braking 0 (anti-lock). Before: 0 everywhere on dry pavement. Checks: mechanics, syntax, tsc pass, four places load; obstacles t34 4 of 5 (Hell's Gate, second run in a row, unchanged since the real gear ratios; regrade pending on PR 21).
- 2026-12-24 17:00 Denver, run 12: measured pavement on the drag strip first (8 rigs; 60 to 0 mph: Wrangler 43.8 m, GT3 RS 31.9 m, RB1 29.1 m; full lock at 60 mph: Wrangler 0.79 g, Jimny 0.72 g, GT3 RS 1.26 g, RB1 1.77 g): all near real figures, nothing changed there. Built split times on circuits (`Game._split`, `save.sect`, `save.best[trail].splits`). Checked with three scripted Le Mans laps (splits, gap to best, sheet row), mechanics, syntax, tsc.
- 2026-12-24 18:52 Denver, run 13 (first on Opus 5.6): camera and phone steering at speed. Chase distance at 140 mph 19.7 to 10.4 m (10.4 parked); the thumb lane change at 70 mph in a Wrangler 0.14 to 0.26 g, with a Calm, Normal, Quick setting. Checks: new `tests/camera.mjs`, rig card, gamepad, obstacles t34, all-trails t34, recovery jobs, arena (its score check raced a late award, fixed), syntax, tsc.
- 2026-12-24 19:52 Denver, run 14: the Playground regraded with the trail test driver. Locked 35s against a built Wrangler, before: Widowmaker 2 of 3 and 3 of 3, The Vise 2 of 3 and 0 of 3 (40s rolled every time), Boulder Alley 0 of 5 and 1 of 5; after, all five fives 0 of 5 and 5 of 5. The Wall's foot is rounded: full-pedal runs on 40s 0 of 12 before, 12 of 12 after. Checks: playground (failing since 11:02, passes now with two checks added), rig card, syntax, tsc, night, control overlap, opened in a browser.
- 2026-12-24 20:52 Denver, run 15: real places. Drove 12 rigs down 8 trails at pace first: no driving fault found. Then moved eight real obstacles to their mapped spots (Cadillac Hill was 9.4 km off, Little Sluice 4.1 km, Walker Hill 1.8 km), regraded them, and put up 36 landmark signs. Checks: obstacles t8 11/11, t9 9/9, t35 7/7, t34 5/5; all-trails on the same four; rigs set down before each obstacle stay put; rig card, recovery jobs, syntax, tsc, seen in a browser.
- 2026-12-24 21:52 Denver, run 16: tyres you can hear and feel (`js/feel.js`, `js/audio.js`). Stones tick off the body on gravel (0 a second before, 5 to 6 at 27 mph now), a gravel slide sounds 26% louder than it did, deep water is 45% louder than a puddle (same before), and ripples no longer set the splash off over and over (29 in 3 s before, 4 now, one a wheel). A controller's rumble was the same on every surface; now each differs and bumps come from the springs. Android phones tap for bumps, lockers, the range shift and the limiter, with a Vibration switch. Checks: new `tests/feel.mjs`, engine-sound, gamepad, rig card, syntax, tsc, phone-size browser with and without vibration.
- 2026-12-24 22:52 Denver, run 17: phone steering and tyre marks. A thumb landing 12 px (2 mm) beside the middle of the pad and staying there drifted a Wrangler 2.8 m in 2 s at 25 mph and a GT3 RS 4.9 m at 70; now 0. The same lane change from three landings differed by 2.8 m at 45 mph, now 0.3. Tyre marks: the Playground's oval had none and the circuits' roads were too black to show them (0.00 and 0.05% of the picture changed, now 2.2 and 0.75%). Checks: new `tests/thumb.mjs`, the real pad in a phone-size browser, camera, gamepad, rig card, syntax, tsc.
- 2026-12-24 23:52 Denver, run 18: being set down. 23,448 set-downs with a Wrangler, a Jimny and a Willys on all 23 trails (before every obstacle, and every 40 m along the way): 61 slid off or rolled over, now 0. The spot is tried out first and moved along the trail if a rig cannot stand on it (`js/set-down.js`), 12 m at most and 0 to 4 m nearly always. Checks: new `tests/set-down.mjs`, Skip and Back to trail in a browser with a convoy rig, recovery jobs, arena, gamepad, rig card, syntax, tsc.
- 2026-12-25 00:52 Denver, run 19: Devil's Backbone in the Playground, a 226 m rock trail with four obstacles rated 7, 7, 7 and 8 (the hardest was 6). Five tries each: locked 35s 0 of 20, a built Wrangler on 40s 0 of 20, Grave Digger 20 of 20. No existing Playground obstacle was touched. Checks: Playground, rig card, night, online, syntax, tsc, seen in a browser at phone size.
- 2026-12-25 01:52 Denver, run 20: 66 inch tyres weigh what they weigh. A Wrangler on them rolled over on 20 of 30 tries at the Playground's hardest six, now 7; a Jimny 30 of 30, now 6, and it no longer rolls at full lock on flat road. Only rigs on 66s change. Checks: rig card, wheels and ground, stock, arena, Playground, Hell's Revenge obstacles and full drive, syntax, tsc.
- 2026-12-25 02:52 Denver, run 21: checked the road manners again after PR 33's physics. Off-road rigs held; eight low cars' wheels hopped on smooth road. 911 60 to 0 mph 52.8 m, now 33.0 (32.6 before PR 33); full lock 0.51 g, now 1.10. Checks: new `tests/road-grip.mjs` (all 33 rigs), obstacles on every trail, Playground, laps, arena, rig card, wheels and ground, stock, recovery jobs, camera, thumb, syntax, tsc.
- 2026-12-25 04:25 Denver, run 22: second half of the check on PR 33's physics. Step cost and handbrake turns fine; 23 trails driven end to end with two rigs. Full throttle was digging rigs in on mud and snow, so the Mud, Sand and Slippery modes now hold the wheelspin (`MODE_SPIN`): 303 of 327 soft stretches driven on full throttle, 275 before, 251 on Auto. Hints name the mode. Checks: new `tests/terrain-modes.mjs`, rig card, wheels and ground, stock, arena, Playground, obstacles t34, all-trails t34, road grip, recovery jobs, syntax, tsc, hint seen in a browser at phone size.
- 2026-12-25 05:32 Denver, run 23: the hints for a stuck rig, tested by a made-up player who only does what they say. 23 trails with a Wrangler and a Jimny: places the hints did not solve 131 before, 13 now; time at a place 21 to 24 s, now 14 to 15. Also fixed a rig standing dead on its first start while the clock caught up. Checks: new `tests/coach.mjs`, rig card, recovery jobs, arena, Playground, gamepad, syntax, tsc, seen in the game at phone size. Physics untouched.
- 2026-12-25 06:50 Denver, run 24: hairpins. Turn assist cuts a Wrangler's turning circle from 10.2 to 7.0 m (10.1 before); a rig in low range answers the wheel down a 25% grade (2 degrees in 6 s before, 57 degrees in 8 m now); hints before a hairpin. A tighter circle with the lockers in was tried and left out: it changed rated obstacles. Checks: new `tests/hairpins.mjs`, obstacles on all 23 trails, all-trails t34, Playground, arena, rig card, wheels and ground, stock, road grip, recovery jobs, camera, gamepad, coach, syntax, tsc, hint seen in the game at phone size.
- 2026-12-25 08:05 Denver, run 25: the convoy rig keeps up. Over 557 km on all trails it is set back 29 times (57 before), on its side 3 (14), in your way 18 (108). It backs up out of your way, uses the hints' own advice and its winch, slows for bends and keeps off edges. Checks: new `tests/convoy.mjs`, tow strap both ways, recovery jobs, mechanics, set-down, syntax, tsc, seen in the game at phone size.
- 2026-12-25 10:40 Denver, run 26: shelf roads wide enough for a rig, 8.4 km on 15 trails. Shelf stretches where a rig is lost 77 before, 31 now (three rigs, 376 stretches each); Back to trail over 21 drives 52 before, 33 now. Black Bear Pass, the switchback line and a convoy winch tried and left out. Checks: new `tests/shelves.mjs`, obstacles on 22 trails (t9 unchanged), convoy, hairpins, coach, mechanics, set-down, skip, recovery jobs, all-trails t34, syntax, tsc, seen in the game. Runs due 8:52 and 9:52 were used up by this one.
- 2026-12-25 11:10 Denver, run 27: the convoy rig minds the edge. Black Bear Pass, 6 drives: set back 89 before, 57 now, your Back to trail 121 before, 93 now; four other shelf trails, 24 drives: 35 before, 13 now. Black Bear Pass has the one lane shelf road too. Checks: convoy, shelves, obstacles t9, coach t9, hairpins, set-down t9, mechanics, skip, recovery jobs, all-trails t34, syntax, tsc.
- 2026-12-25 12:45 Denver, run 28: nothing in the game changed. Found why obstacle grades flip (the test driver missed ledges and could sit spinning without trying again) and that most fives go on 35s. A regrade that makes all 140 ratings true is ready and waits for the owner's answer. The Transfăgărășan (PR 36) went onto the phone copy with PR 35.
- 2026-12-25 13:05 Denver, run 29: even pavement. Jolts over 10 cm at tile edges on the four hilly tracks 74 before, 0 now; Dickey Bell Trail 25 before, 3 now. 911 at 0.8 g on the Transfăgărășan off the road 4.7% of the way before, never now; Nordschleife test lap barrier touches 211 before, 45 now. Checks: new `tests/smooth-road.mjs`, laps of k1, k2, k5, road grip, obstacles t24 and t34, all-trails t24 and t34, mechanics, skip, convoy t24, syntax, tsc.
- 2026-12-25 14:25 Denver, on the owner's yes (it took the 13:52 run's place): 60 of 140 obstacles resized so that every rating is true, the line at 113 switchbacks moved onto the turning pad, and the convoy rig no longer rolls back off a switchback (set back 41 before, 22 now, eight drives of Black Bear Pass). The daily review's three fixes (PR 37) merged in. Checks: obstacles on every trail (140 of 140), all-trails, coach, set-down on every trail, convoy, hairpins, shelves, skip, recovery jobs, mechanics, stock, terrain modes, wheels and ground, smooth road, syntax, tsc. Failing: `tests/playground.mjs` (7 lines, the better test driver, see the item) and two lines of `tests/online.mjs` (fail the same without this change).
- 2026-12-25 15:20 Denver, run 31 (the 13:52 one was the regrade): Devil's Backbone. Locked 35s got up The Throne 4 of 5 and The Rack 2 of 5, 40s 1 to 5 of 5 on each; now neither gets up any of the four in the check, Grave Digger 4 or 5 of 5. `tests/online.mjs` looked one frame too early: it waits now, all pass. Checks: playground (three lines left, older places, asked), online, mechanics, skip, syntax, tsc.
