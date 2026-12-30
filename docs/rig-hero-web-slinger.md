# Kestrel | Rig Hero development handoff

Kestrel shipped in PR #169. The ground animation shipped in PR #170. Branch codex/kestrel-landing starts from 9fe0c29 and skips vehicle suspension pitch for Kestrel in game.js. Stages 1–8 have development implementations. Stage 9 has local integration tests and simulated peers. Hardware and online acceptance remain open.

## Ground animation

sling.js now advances the footfall phase by distance and speed without changing velocity. sling-model.js solves hip, knee and boot angles from the support and recovery phases, blends a staggered rest pose and adjusts shoulder rotation, arm drive and forward lean. The contact plane is local to the player. Check steep terrain, abrupt turns and transitions after a long swing in play.

## Try it

Garage → More → Kestrel. Start in Downtown Salt Lake City (k20) or Boston Freedom Trail (k21). These maps already have 207 and 567 buildings at least 25 m tall, respectively. No separate training map.

- Xbox uses left stick to move or crawl, right to aim, LT and RT to reel independently. Hold both for up to .95 s then release together (140 ms tolerance). A jumps or detaches, B flips, X strikes close, Y web-kicks, LB snares, RB fires a bomb. Stick clicks sprint and recenter.
- Keyboard uses WASD, Shift, arrows, Q/E or mouse buttons, Space, B, X, Y, F/G and C in the same order. Backspace resets.
- Touch uses the movement stick and full deflection to sprint, a swipe for camera, a tap or hold for a direct shot, L/R to swing, Jump, Flip, Snare and Burst. Hold Snare to bias the second anchor with the camera.
- Derby weapons must be enabled. Moving traffic also accepts physical impulses. Tethers last up to 4 s and break at 4 m extension. Kick damage uses the existing cannon strike channel.

## Changed files

Under client/games/rig-hero/js, physics.js dispatches to sling.js at 240 Hz. sling-sites.js indexes city outlines and terrain/tree probes. city.js keeps point obstacles and traffic while the controller handles walls and roofs. sling-model.js and rig-model.js build and pose a procedural skinned suit. rigs.js, garage-view.js, app.js and art/rigs/kestrel.webp cover selection. game.js, pad-ui.js, sling-play.js and sling-fx.js cover input, camera, HUD, particles, gate-routed audio and web draws. sling-combat.js, derby.js, derby-link.js and remote.js handle combat and numeric pose/derby reports. No server changes.

## Verification

From the repository root run each with Node 24.

- node tools/rig-hero/sling-landing.mjs — passed at 30 and 60 fps. Includes the post-animation body nod after sprinting, jumping onto a wall, climbing, jumping off, landing, running and stopping. At 60 fps the previous extra body pitch was 3° idle and 10° running. After 16 repeated climbs, wall jumps and sprint stops at 60 fps, the old body leaned forward 39.75° at zero speed. The fix held extra pitch at zero in both tests. A vehicle still pitches under acceleration. Verify on device.
- node tools/rig-hero/sling-gait.mjs — passed at 30 and 60 fps for both suit meshes. Checks skinned boot heights, ankle drift, leg alternation, opposite arm drive, flight and return to idle on level ground. A separate 30 fps comparison at 1.5 m/s reduced mean planted ankle drift from 5.97 to 0.72 cm per frame. Reviewed the old and new meshes in Blender.
- node tools/rig-hero/sling-check.mjs — passed synthetic street, jump, occlusion, hand independence, slack, release continuity, ground and air launch, staggered triggers, jump off, wall pull, corner, mantle, moving kick and elastic weapon checks.
- node tools/rig-hero/sling-city.mjs — passed 9 s scripted routes per model setting in both cities using real World, first near pack, city footprints, Vehicle, three.js skeleton, line buffers and remote pose round trips. Eight successful sampled attachments in each run. K20 reached a roof. Also smoke tested every rig. A separate 30-step check compared positions and velocities for all 40 pre-existing rigs with the starting physics and matched exactly.
- node tools/rig-hero/sling-input.mjs — passed simulated pointers, blur, two camera aspects, Damage reset, placement, injected Xbox button and axis data through Pads.poll and two in-memory DerbyLink peers.
- Blender renders inspected from actual deformed mesh in bind and action poses. Refined mask, seam details, stance, hand/foot IK, launch and weapon poses. Motion study used scripted K20 simulation and simplified scenery before final detail and timing tweaks.

## Next session

Read docs/rig-hero.md and this file first. Run the five checks, then exercise the real Garage → More → Kestrel path on a WebGL browser. Capture the selection screen and all actions with terrain, web effects and HUD. Check iPhone portrait and landscape including gestures around safe areas, controller rumble, audio mix, respawn and damage, two live clients including a host change, Low/Medium/High frame times and shader compilation. Review the captures and tune before seeking Matt’s approval. Never push to main without that approval.

Chromium lacked its binary and WebKit lacked a working display here. No real browser gameplay, layout, device, GPU or network sign-off. The poses use procedural blends and IK. Roofs approximate pitched shapes with flat tops, cliff traversal uses terrain slopes, overhangs and ceilings are unsupported, and occlusion breaks a strand instead of wrapping. Test concave corners, short roof lips, tree clearance, long free swings, avatar damage labels inherited from tracked rigs, rapid camera turns and wall-to-web transitions. Medium and High share the denser suit. Split-screen and live server relay of new derby records remain unverified.
