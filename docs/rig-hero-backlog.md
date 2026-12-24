# Rig Hero: hourly improvement backlog

The owner asked (2026-12-24) for "large substantial improvements every hour on this game", and separately that
drivability on and off road is the top priority. Each hourly run takes ONE substantial item (or two related ones) from
the top section that still has open items, does it properly, and logs it at the bottom. Add better ideas as you find
them. Rules for a run are in the scheduled task's prompt and in `docs/rig-hero.md`.

## 1. Drivability (first, until the owner says it feels right)
- [x] Launch: measured 2026-12-24. In a straight line the Wrangler 392 does 0-30 in 1.88 s and 0-60 in 4.23 s (real:
      about 4.5 s to 60), the 911 GT3 RS 1.18 s and 2.58 s. The 2.8 s figure was a launch with a third of full steering
      held, where the tyres share their grip with the turn. Nothing to change.
- [ ] Braking in a straight line pulls the 911 6 degrees off line from 60 mph. Find the cause (wheelScale, brake bias).
- [x] Light rigs over a one-sided bump at speed (Jimny leaned 21 degrees, the Willys rolled over at 40 mph): done
      2026-12-24, see "Road manners, fourth pass" in `docs/rig-hero.md`.
- [ ] Phone steering feel: record what the touch steering sends during a real lane change and a hairpin, and tune the
      dead centre, the curve and the return speed against it (`js/input.js`). Consider a "steering sensitivity" setting.
- [ ] Off road at speed (20 to 35 mph on dirt and rock): whoops, washboard and ledges. (The fourth pass halved the
      buck over a whoop above 25 mph; at 15 mph a Jimny still pitches 23 degrees and flies 0.4 s over a 0.3 m whoop.) Measure with `rough.mjs`-style
      runs on five trails and tune damping so the rig neither pogo-sticks nor snaps sideways.
- [ ] Crawling: wheel placement feedback. A lifted or spinning wheel should be obvious (sound, HUD wheel lamps), and
      easing the throttle should recover grip the way it does in a real rig.
- [ ] Downhill: engine braking in low range and trail control should hold steep slickrock descents without sliding.
- [ ] Sand, mud and snow: the "needs momentum" rule was added on request; check it against each soft-ground trail so
      a correctly driven rig gets through and a crawled one does not.
- [ ] Camera at speed on circuits: look-ahead into corners, less lag behind a fast car.
- [ ] Grave Digger rear steering (the real truck steers both axles).

## 2. Feel and feedback
- [ ] Tyre and surface sound: scrub when sliding, gravel ping, splash; nobody has confirmed sound on a real iPhone yet.
- [ ] Skid marks and dust that match slip, on every surface.
- [ ] Haptics on phones that support them (bumps, lockers engaging, hitting the rev limit).

## 3. Tracks and trails
- [ ] Banking and kerbs on the circuits (they come from 10 to 30 m elevation tiles, so they are flat across).
- [ ] Solid guard rails on circuits.
- [ ] Lap timing with sectors and a ghost of the best lap on the three tracks.
- [ ] Real positions for the named obstacles on trails other than Hell's Revenge.

## 4. Vehicles
- [ ] The models built by loft (see `chatgpt-rigs-prompt.md` in the project files) are waiting for a redo by ChatGPT;
      when a `codex/rigs-detail` branch appears, merge it, run `tests/models.mjs`, update the phone copy.
- [ ] Afterburner on the Tumbler and Roadster: the owner has not said whether it should stack.

## Log
(one line per run: date and time in Denver, what changed, how it was checked)
- 2026-12-24 04:40 Denver. Hits at speed are swallowed: the load at one corner past 2.3 times its resting load lifts the rig from the middle instead of tipping it, and the tyre sidewall gives before the bump stop (`HIT_G`, `HIT_SOFT`, `HIT_PITCH`, `TYRE_GIVE` in `js/physics.js`). One-sided 0.3 m bump at 40 mph: Jimny 21 to 7 degrees of lean, Willys rolled over to 13 degrees, FJ40 22 to 8. Launch item measured and closed without a change. Checked: bump script on four rigs, cornering grip unchanged, rig cards, `obstacles.mjs t34` (4 of 5, same as before the change: Hell's Gate fails the stock test either way), `all-trails jeep-wrangler-jl t34` (2 resets, 0 undriveable, same as before), syntax, tsc.
