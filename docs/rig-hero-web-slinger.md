# Kestrel | Rig Hero development handoff

Kestrel shipped in PR #169. The ground animation shipped in PR #170. PR #171 removed cumulative vehicle pitch from Kestrel. Stages 1–8 have development implementations. Stage 9 has local integration tests and simulated peers. Hardware and online acceptance remain open.

## Vehicle combat

Branch codex/kestrel-derby starts at 49b8743. In a weapons-enabled derby, hold one web toward a car or tap Y to board. On touch, tap the car or hold L or R. Punch with X or the Punch button, jump with A, Space or Jump, or fire a fresh web to leave. Hold both triggers on a car more than 4 m away to charge against its roof rails. Release together for a kick. The launch leads once so a driver can dodge.

- derby-core.js uses 100 HP in the existing health field. A collision costs at most 18 HP with 0.65 s of protection against secondary collisions after a significant hit. Weapon hits cap at 22 HP each. derby-link.js records knockouts.
- sling-sites.js and sling.js handle roof selection, approach, riding and release. contact.js and city-traffic.js exempt only the vehicle being boarded from ordinary collision response. sling-combat.js handles punches and mass-dependent kick impulses. sling-model.js, sling-play.js and remote.js cover poses, input and replicated animation.
- Node tests passed for 50 m/s impact survival, eventual knockout and reset, moving roof transfers, punches, jumping, swinging off, slingshot timing, dodging, target removal and a simulated remote pose. The k4 arena test used a computer-driven Humvee. Blender inspection used a flat roof proxy and the skinned suit. Verify real iPhone targeting, Xbox timing, live multiplayer and roof fit on unusual vehicles. Roof points use rig dimensions and approximate city traffic heights. Ordinary traffic has no derby health.

## Strength, holding on, and the moves that came with them (2026-12-31)

The owner: "he's supposed to be a superhero, but he's incredibly weak in demolitions". He approved everything proposed except a ground slam, which he does not want.

- **Hits count everywhere.** `Combat.step(dt, input, derby, game)` reports to whichever counts hits: the derby, or `game.strike` (js/harm.js), which covers the Damage setting and "Demolition here". Before, those two never heard of his punches. With weapons off in the derby his fists still count; Snare and Burst do not.
- **Strength.** (Raised 2027-01-02, below.) `WEAPONS.fist` in derby-core.js, one blow every 0.8 s. On the ground a punch is less, and steps in up to 4 m to land. A full launch kick is about one blow.
- **Holding on.** `s.grip` runs from 1 to 0 while the car throws him about: its acceleration, its turning, and its driver sawing at the wheel (`CALM`, `LOOSEN`, `WHIRL`, `SAW` in sling-combat.js). At 0 he is thrown, loses a few HP and cannot board for 1.6 s. People shake him off the same way. Computer drivers notice him after `shake` seconds and saw at the wheel, holding each lock for `saw` seconds (`DERBY_LEVELS`): a ride lasts about 3 s on Easy, 2 to 3 on Medium and 1.6 on Hard.
- **Rip.** B, or Flip which reads Rip while he is on a roof. `Damage.rip` takes off the panel nearest the way he looks, then the wheels there, two pulls each. What was under a panel is open to the next punch.
- **Swing.** Hold Snare on the ground within 16 m of a car under 8 t: it goes round him and flies where he looks when he lets go, or at a rig near that line. For 2.2 s what it does, and what is done to it, is credited to him (`slung`, `flung` in Damage). A car driven by another player's game (`s.theirs`), a heavier one and city traffic are snared as before.
- **Brace.** Hold Punch on the ground: for up to 1.9 s he weighs 26 t (`plant` in sling.js) to whatever comes from in front, so js/contact.js stops the car and the crash hurts it. From behind he is knocked over. A friend's game does the same with his copy there.
- **On the wire.** Three more bits in the pose number (2048 braced, 4096 ripping, 8192 swinging). Weapon kinds `fist`, `rip`, `toss` are at the end of both KINDS lists; a friend with an older copy of the game open does not feel those hits until they reload.
- **Touch.** Punch has a key of its own, across the bottom. His keys stand in the pedals' place in the layout, so the row of gear keys makes room. Camera (he has one view) and, in the derby, Flip upright are not shown for him.

## Snare, Burst and harder blows (2027-01-02)

The owner: "seems pretty underpowered. His snare and burst hardly do anything. They break out of snare way too easy and I don't even know if burst does anything".
Measured first: a snared rig drove on 20 to 33 m and never stopped (one elastic line, broken by 4 m of stretch), and a burst was thrown at where a car was, so it flew past anything that moved, and did no damage.

- **js/webbed.js** is what a web does now: `veh.webbed` seconds in which the rig stands still, gives no gas and fires nothing (`held`, called by `Vehicle.step`). About 6.5 s for a light rig, 4 s for the tank; half as long within 4 s of getting free; 0.65 of it for a rig another game drives. A derby helicopter is pulled down.
- **Snare** takes whoever he looks at, else whoever is near and not behind him, and on a roof the rig under him. Wait 4.5 s.
- **Burst** follows its target. Everybody within 12.5 m is thrown, hurt (`WEAPONS.burst`) and webbed about 3.5 s once down. Wait 8 s.
- **Blows**: `WEAPONS.fist` 92 (was 66): roof punches to finish are 4, 7 and 14 (were 5, 9 and 20). From the ground a punch is .75 of one (was .6) and shoves about twice as hard. A webbed rig takes 1.3 times as much.
- The rig's own game does the holding: the hit travels as weapon kind `web` or `burst` (at the end of both KINDS lists) and `Damage.take` applies it. Everybody else's copy is only `shown`. Weapons off: neither works.
- Drawn by `Ties` in js/sling-fx.js, on every screen, by js/game.js.
- Checks: `tools/rig-hero/sling-webs.mjs` (how long, how far, how much) and `client/games/rig-hero/tests/sling-webs.mjs` (real keys in a real demolition; `his` or `yours` runs half).

## Walls and roofs (2026-12-31)

- js/roofs.js is the one place that knows a roof's shape: js/city.js draws from it, js/sling-sites.js stands on it. Skillion, gambrel, saltbox and round roofs used to be drawn flat and metres above the walls: 23 buildings in Salt Lake City, 14 in Boston. Flat roofs are stood on at the deck, 0.8 m below the top of the wall round it.
- A "skillion" in the map data has no direction. Most are the sides of one pitched roof, so each is low at its longest outside wall and rises to where it meets the others.
- He hangs 0.415 m from the wall, checks every step that no neighbour fills the place he is going to, carries on along a row of houses, takes hold of the wall that is in his way, and leans out round balconies, awnings and fire ladders (High).
- `tools/rig-hero/sling-walls.mjs` crawls 400 random walls and lands on every kind of roof in both cities.

## Swinging (2026-12-31)

The owner: "he really struggles to keep altitude". A web used to be a slack rope for most of a swing: he flew at its anchor faster than it was reeled in, so nothing held him up. A scripted player averaged 2.5 to 3.5 m up and was in the street about every two seconds.

- (Replaced on 2027-01-01, see "Swinging like a weight on a line".) `Slinger.swing` carried him at a steady climb while one web held something overhead.
- No height limit is set. Above the roofs there is nothing to hang from, so he falls until something is overhead again. A web key held with nothing in reach keeps looking (`seek`).
- Webs not aimed by a tap add no speed past `CRUISE` (34 m/s), so there is time to steer. The stick bends the path (`TURN`), and the camera follows him round.
- `Sites.pick` prefers anchors well overhead, and a wall ahead only when there is nothing better. Brushing along a wall faster than 9 m/s no longer stops him; push the stick into it to hold.
- Outside a demolition, L and R pass over cars (`Slinger.passing`): they used to take hold of traffic and pull him down to it. Look down at a car, tap it or press Y to board one.
- `tools/rig-hero/sling-swing.mjs` plays seven kinds of thumb along the streets of both cities. Now: 17 to 26 m up at an easy rhythm, 9 m mashing, two to seven landings a minute.

## Swinging like a weight on a line, and the crouch on a car (2027-01-01)

The owner: "definitely keeps his altitude but it looks fake", and "him wacking the car on top looks so goofy. Make him more crouched on the car like he is climbing a wall and his hits look cooler". Strobe pictures showed why: one speed, one upright pose, up a ramp.

- **Path.** `Slinger.swing` keeps his way square to the web: down while the anchor is ahead, up once he is past it, so it is an arc round the anchor. The web only bends his path (`HEAVE` down, `LIFT` up). Falling gives him speed and climbing costs it (about 28 to 36 m/s). He pulls himself up the web, so the bottom comes by `BOTTOM` seconds at the latest.
- **Height.** `top(pitch)` is how steep the way up gets. Near the street it is steeper and the dip shallower; above about 16 m, looking level only holds his height (`EASE`) and looking up climbs. Letting go tips his path up a little at the speed he has (`off`). Past `SPENT` the web lets go by itself, and a key still held throws the next one once he is coming down.
- Anchors are nearer and higher than before (`Sites.pick`), so the web passes over him during a swing.
- **Body.** `hang` in sling-model.js lays him along the web. Legs trail on the way down, tuck at the bottom and kick out in front; the free hand goes back, then up to the web, then reaches for the next. Thrown well up, every other time he turns over once.
- **On a car.** On hands and feet, square to the roof however the car leans. Blows go right, left, both fists. They still land at `s.punch` .17, and damage is unchanged. Sparks, a ring of dust and a small jolt of the view (not with reduced motion) come from `feedback`.
- `tools/rig-hero/sling-strobe.mjs <folder> [swing|car] [rig id]` draws all of it for judging by eye. Look at it after any change here: the other checks cannot tell graceful from goofy.

## Dive, wall run, perch (2027-01-01)

The owner picked all three ("Yes do all three of those").

- **Dive.** Hold Jump in the air, 9 m up or more: he goes head first, twice as fast as falling. Any web that catches a fall faster than 18 m/s (`plunge`, `pull`) bends it round into flight and keeps the speed, on the widest circle that clears what is below. Afterwards a swing eases him back to `CRUISE`. Coming down without a web he just lands: the owner does not want a ground slam.
- **Wall run.** Meeting a wall at an angle faster than 9 m/s (`wallrun`, `along`): about two seconds along it, feet `RUN` from the wall. Jump leaps off, a web swings off, stick back or hard into the wall holds on, the end of the wall throws him on, and near the top he vaults over. Head on he takes hold, as before.
- **Perch.** Airborne with no web, no key and the stick let go for .3 s, he settles on the nearest roof edge or pole he would come down by (`roost`, `sit`, `perched`); standing still by an edge for .6 s does it too. Tapping a pole or the edge of a roof pulls him up to sit on it. Jump launches where he looks, L and R charge a launch from there, the stick takes him off.
- On the wire: pose bits 16384 and 32768 (wall on the left, on the right), 65536 (dive), 131072 (perched). An older copy of the game ignores them.
- `tools/rig-hero/sling-moves.mjs`: made-up streets, then 150 wall runs and 150 edges in each city.

## Ground animation

sling.js now advances the footfall phase by distance and speed without changing velocity. sling-model.js solves hip, knee and boot angles from the support and recovery phases, blends a staggered rest pose and adjusts shoulder rotation, arm drive and forward lean. The contact plane is local to the player. Check steep terrain, abrupt turns and transitions after a long swing in play.

## Try it

Garage → More → Kestrel. Start in Downtown Salt Lake City (k20) or Boston Freedom Trail (k21). These maps already have 207 and 567 buildings at least 25 m tall, respectively. No separate training map.

- Xbox uses left stick to move or crawl, right to aim, LT and RT to reel independently. Hold both for up to .95 s then release together (140 ms tolerance). A jumps or detaches, B flips, X strikes close, Y boards a vehicle, LB snares, RB fires a bomb. Stick clicks sprint and recenter.
- Keyboard uses WASD, Shift, arrows, Q/E or mouse buttons, Space, B, X, Y, F/G and C in the same order. Backspace resets.
- Touch uses the movement stick and full deflection to sprint, a swipe for camera, a tap or hold for a direct shot, L/R to swing, Jump, Flip, Snare and Burst. Hold Snare to bias the second anchor with the camera.
- Moving traffic also accepts physical impulses. Tethers last up to 4 s and break at 4 m extension. Kick damage uses the fist kind.

## Changed files

Under client/games/rig-hero/js, physics.js dispatches to sling.js at 240 Hz. sling-sites.js indexes city outlines and terrain/tree probes. city.js keeps point obstacles and traffic while the controller handles walls and roofs. sling-model.js and rig-model.js build and pose a procedural skinned suit. rigs.js, garage-view.js, app.js and art/rigs/kestrel.webp cover selection. game.js, pad-ui.js, sling-play.js and sling-fx.js cover input, camera, HUD, particles, gate-routed audio and web draws. sling-combat.js, derby.js, derby-link.js and remote.js handle combat and numeric pose/derby reports. No server changes.

## Verification

From the repository root run each with Node 24.

- node tools/rig-hero/sling-derby.mjs and node client/games/rig-hero/tests/derby.mjs — passed the vehicle combat checks and the existing derby regression suite.
- node tools/rig-hero/sling-landing.mjs — passed at 30 and 60 fps. Includes the post-animation body nod after sprinting, jumping onto a wall, climbing, jumping off, landing, running and stopping. At 60 fps the previous extra body pitch was 3° idle and 10° running. After 16 repeated climbs, wall jumps and sprint stops at 60 fps, the old body leaned forward 39.75° at zero speed. The fix held extra pitch at zero in both tests. A vehicle still pitches under acceleration. Verify on device.
- node tools/rig-hero/sling-gait.mjs — passed at 30 and 60 fps for both suit meshes. Checks skinned boot heights, ankle drift, leg alternation, opposite arm drive, flight and return to idle on level ground. A separate 30 fps comparison at 1.5 m/s reduced mean planted ankle drift from 5.97 to 0.72 cm per frame. Reviewed the old and new meshes in Blender.
- node tools/rig-hero/sling-check.mjs — passed synthetic street, jump, occlusion, hand independence, slack, release continuity, ground and air launch, staggered triggers, jump off, wall pull, corner, mantle, moving roof boarding and elastic weapon checks.
- node tools/rig-hero/sling-city.mjs — passed 9 s scripted routes per model setting in both cities using real World, first near pack, city footprints, Vehicle, three.js skeleton, line buffers and remote pose round trips. Eight successful sampled attachments in each run. K20 reached a roof. Also smoke tested every rig. A separate 30-step check compared positions and velocities for all 40 pre-existing rigs with the starting physics and matched exactly.
- node tools/rig-hero/sling-input.mjs — passed simulated pointers, blur, two camera aspects, Damage reset, placement, injected Xbox button and axis data through Pads.poll and two in-memory DerbyLink peers.
- Blender renders inspected from actual deformed mesh in bind and action poses. Refined mask, seam details, stance, hand/foot IK, launch and weapon poses. Motion study used scripted K20 simulation and simplified scenery before final detail and timing tweaks.

## Next session

Read docs/rig-hero.md and this file first. Run the seven sling checks and the derby suite, then exercise the real Garage → More → Kestrel path on a WebGL browser. Capture the selection screen and all actions with terrain, web effects and HUD. Check iPhone portrait and landscape including gestures around safe areas, controller rumble, audio mix, respawn and damage, two live clients including a host change, Low/Medium/High frame times and shader compilation. Review the captures and tune before seeking Matt’s approval. Never push to main without that approval.

Chromium lacked its binary and WebKit lacked a working display here. No real browser gameplay, layout, device, GPU or network sign-off. The poses use procedural blends and IK. Cliff traversal uses terrain slopes, overhangs and ceilings are unsupported, and occlusion breaks a strand instead of wrapping. Test concave corners, short roof lips, tree clearance, long free swings, avatar damage labels inherited from tracked rigs, rapid camera turns and wall-to-web transitions. Medium and High share the denser suit. Split-screen and live server relay of new derby records remain unverified.
