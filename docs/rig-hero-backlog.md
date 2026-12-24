# Rig Hero: hourly improvement backlog

The owner asked (2026-12-24) for "large substantial improvements every hour on this game", and separately that
drivability on and off road is the top priority. Each hourly run takes ONE substantial item (or two related ones) from
the top section that still has open items, does it properly, and logs it at the bottom. Add better ideas as you find
them. Rules for a run are in the scheduled task's prompt and in `docs/rig-hero.md`.

## 1. Drivability (first, until the owner says it feels right)
- [ ] Launch: full throttle from rest takes the Wrangler 392 2.8 s to 30 mph (real: under 2 s). Find what holds it back
      (base-gas governor, traction control cap, gearing) without bringing wheelspin back.
- [ ] Braking in a straight line pulls the 911 6 degrees off line from 60 mph. Find the cause (wheelScale, brake bias).
- [ ] Jimny over a one-sided 0.3 m bump at 40 mph still leans 30 degrees and ends 4.8 m off line. Short, narrow rigs
      need more roll damping or a softer first hit.
- [ ] Phone steering feel: record what the touch steering sends during a real lane change and a hairpin, and tune the
      dead centre, the curve and the return speed against it (`js/input.js`). Consider a "steering sensitivity" setting.
- [ ] Off road at speed (20 to 35 mph on dirt and rock): whoops, washboard and ledges. Measure with `rough.mjs`-style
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
