# Rig Hero | Kestrel
Branch codex/web-slinger from 74e770f. Development only.
Stage 1 | js/physics.js dispatches only flagged rigs to js/sling.js.
Fixed-step running, jump buffer, coyote time, landing and dodge. No selection yet.
Next add ropes, surface probes, art, controls, derby and verification. No device tests yet.

Stages 2–3 | sling-sites.js indexes city footprints, trees and terrain. sling.js handles independent reeling ropes and staggered launch release. node tools/rig-hero/sling-check.mjs passed synthetic street checks for jump, occlusion, each hand, velocity continuity and launch.
Stage 4 | Surface contact, perimeter corner arcs, cliff sampling and roof mantles in sling.js. Synthetic corner and rooftop checks passed after correcting lateral sign. Sloped roofs use flat top. No ceiling traversal.
Stage 5 | Kestrel under More. rigs.js, rig-model.js, sling-model.js, art/rigs/kestrel.webp. Blender inspected 12 poses from actual CPU-skinned geometry. Revised brace, optics and pose reset. Needs game integration. Chromium binary missing.
Stage 6 | sling-play.js, game.js, city.js, pad-ui.js. Existing stick + trigger input, touch/drag arbitration, camera probes and HUD. Salt Lake has 207 footprints at least 25m tall, Boston 567. No extra city required. Pending combat, effects and end-to-end tests.
Stage 7 | sling-combat.js, sling-sites.js, sling-play.js, sling.js, city.js, game.js. Simulated moving target kick, snare, break, bomb links, analog triggers and buttons passed. Physical devices untested. Derby strike uses existing cannon damage channel. Networked tethers pending.
Stage 8 | sling-fx.js, sling-play.js, game.js, garage-view.js, app.js. Pooled fibre geometry, audio via Sound.gate, vibration, camera and selection details. Syntax and Node suite passed. Not listened to on device.
Stage 9 first pass | remote.js sends wall, web and pose state in the existing tool-sized packet. sling-city.mjs runs real World heights, city geometry, Vehicle, model and pack/receive for Salt Lake and Boston. 41-rig finite speed smoke check. Tuned high anchors, ground brace and limb IK. Still need live validation.
Follow-up | derby.js and derby-link.js replicate tether and strike impulses. sling-input.mjs checks mock multitouch, real Pads.poll on a synthetic Xbox pad, camera math and two in-memory DerbyLink peers. More controls, trail clock, wall transitions, limb animation and damage checks. Needs real device review before merge.
