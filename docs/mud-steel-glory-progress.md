# Mud, Steel, and Glory: build progress

The owner asked (2026-12-05) for the game to be built out non-stop, chunk after chunk, until it's
as polished as Naval Warfare. Each run takes the **next unchecked chunk**, builds it, verifies it,
commits and pushes to `main`, then ticks it here and adds a log line.

- Rules: the owner's rules live in the claude.ai project doc `claude/mud-steel-glory-rules.md` and are encoded in `js/engine.js` + its tests. Do not change gameplay without asking.
- Plan: claude.ai project doc `claude/mud-steel-glory-build-plan.md` (dashboard design in section 2a).
- Code: `client/games/mud-steel-glory/` (standalone page, own JS, not part of the Naval Warfare build).
  - `js/data.js` (trails, gear, rigs, states), `js/engine.js` (rules, seeded dice; UMD so the
    server can reuse it), `tests/*.test.mjs` (`node --test client/games/mud-steel-glory/tests/*.test.mjs`).
  - Art: `assets/rigs/*.webp` (16 rigs, dashboard controls painted in), `assets/gear/*.webp` (23 cards, picture only).

## Verify every chunk
1. `node --test client/games/mud-steel-glory/tests/*.test.mjs`
2. `node client/games/mud-steel-glory/tests/smoke.mjs` (Playwright (Chrome at /usr/bin/google-chrome, module at
   /opt/node22/lib/node_modules/playwright/index.mjs) at 393x852 and 1280x800: no console errors,
   screenshot looks right. Respect prefers-reduced-motion.
3. If any file in the game folder changed: `node tools/msg-offline.mjs` (regenerates sw.js); `node client/games/mud-steel-glory/tests/offline.mjs` checks it.
4. Naval Warfare untouched unless the chunk says so. `main` auto-deploys: it must always work.

## Chunks
- [x] 1. Engine + data + art import: rules engine with seeded dice, all 40 trails, 23 gear cards,
      16 rigs, 48-state adjacency, obstacle generator, 13 rules tests.
- [x] 2. Game shell + map: new `index.html` (keeps the MJ Games switcher + sign-in greeting), new-game
      screen (2-4 players, names, rig picker with the watercolour rig art, CPU toggle per seat), watercolour
      US map in SVG (48 states, trail pins with counts, face-down obstacle tiles, rig tokens), pick start
      states, tap-to-move with route hint, pass & play hand-off screen. Saves the game in localStorage.
- [x] 3. The rig dashboard (top priority, see plan section 2a): the rig's art as the panel with live controls
      laid over the painted ones: drag shifter through the 2H/4H/4L gate with detents, amber action lamps,
      guarded locker/sway switches, draggable tire needle, terrain dial, damage warning light. Sounds (WebAudio,
      no files) + vibration, settings to mute / reduce motion.
- [x] 4. Attempts: dice tray (real die shapes, tinted by source, tumble animation, total bar vs target line,
      tap-to-hold + reroll, bump hazard switch, commit), live mid-attempt changes, trail run screen with stage
      strip and rig moving along it, obstacle screen, save-card prompts (Winch/Shovel), odds readout.
- [x] 5. Gear hand: fanned cards with the owner's art in the card frame, play flows for every card (Drone Survey
      map picking, Rooftop Tent trade picker, Tow Strap target + strap line on map), active-effect badges.
- [x] 6. Trail badges: 40 code-painted watercolour patches (SVG, per-trail motif), claim ceremony, badge shelf,
      claimed trails greyed on the map. Score track, win screen with recap.
- [x] 7. CPU drivers: two levels (Weekend Wheeler, Trail Boss): route planning, setup ordering under the action
      limit, reroll/bump/gear decisions. Solo mode. Balance simulator script + report in docs.
- [x] 8. Polish pass: turn callouts, log feed, tutorial / how-to-play sheet, first-run tips, landscape + desktop
      layouts, accessibility (labels, focus, contrast), performance on phone.
- [x] 9. Online multiplayer: server engine reuse (`require` the UMD engine), room type on the Socket.IO server,
      invites/rejoin, hidden info (obstacles, drone peeks) kept server-side. Needs typecheck + server tests.
- [x] 10. MJ Games integration: `/mud` route, per-game XP/medals/badges on the profile, app icon.

### Batch 2 (polish, added 2026-12-06 after the roadmap was done)
- [x] 11. Driving feel on the map: tap any state to see a route line with its action cost and obstacle warnings, "Drive there" moves step by step (stopping at obstacles), rig tokens animate along the route with a dust puff.
- [x] 12. Map gestures: pinch-zoom and drag-pan on phones (replacing the zoom toggle), double-tap to zoom, keep tap-to-select working.
- [x] 13. Works offline: service worker for the game page and its art so solo / pass & play run without signal (trailheads rarely have any).
- [x] 14. Rock-stage proposal: research each real trail and write `docs/mud-steel-glory-rock-proposal.md` (which unmarked stages are rock), for the owner to approve. Data stays unchanged until he does.
- [x] 15. Accessibility and performance audit: keyboard play end to end (map, dashboard, tray), contrast on the dashboard overlays, reduced-motion pass, phone CPU profile of the map filters.

### Batch 3 (polish)
- [x] 16. Turn recap: a short "what happened" strip when a turn passes to you (others' moves, claims, obstacle results), replayable from the log, so pass-and-play and online players don't miss CPU/opponent turns.
- [x] 17. End-of-game screen: final scores, badges earned per player, a mini map of everyone's route, rematch with the same rigs.
- [x] 18. Trail run feel: per-stage terrain strip above the tray (stage icons lighting up as you clear them, a crack on failure), with sound and haptics, reduced-motion aware.
- [x] 19. Rules reference in game: tap any lamp, die or gear card for a one-line explanation (long-press on phone), linked to How to play.
- [x] 20. Save slots and resume safety: keep the last 3 local games, guard against a corrupted save, and export/import a game code.

### Batch 4: ground-up redesign (owner, 2026-12-05)
Owner: the photo-with-overlays look "feels cheap, cropped out, not uniform"; build it up from the ground up, not necessarily watercolour.
Chosen: **rugged instrument cluster** look; **drawn rigs + icon gear cards** (photos retired from the UI). Rules unchanged.
- [x] 21. Theme: carbon/steel panels, lit gauges, one type system and colour tokens across home, setup, sheets, side panel, toasts, hand-off; dark topographic map (contours, lit borders, trail pins). Contrast >= 4.5:1, phone first.
- [x] 22. Dashboard from scratch (one SVG instrument cluster for every rig): action tach with LEDs, tire-pressure gauge with draggable needle, shifter gate 2H/4H/4L with a grabbable knob, rocker switches with LEDs (front, rear, sway), terrain-mode dial, damage readout. Same actions, same sounds/haptics, keyboard support.
- [x] 23. Drawn rigs: 16 SVG side profiles in one style (shared generator, per-rig silhouette), used in setup, turn card, hand-off, finish, garage.
- [x] 24. Gear cards: 23 SVG icons in one line style, one card frame with a group colour band, readable rules text; hand fan and gear sheet restyled.
- [x] 25. Dice tray, run strip, badges, ceremony and finish screen restyled to match; screenshot review on phone and desktop; republish the standalone copy.

### Batch 5 (after the redesign)
- [x] 26. Home hero: a drawn rig drives across a topo horizon (parallax hills, dust, wheel spin), cycling rigs; respects reduced motion.
- [x] 27. Map tokens: small drawn rig silhouettes (player colour outline) instead of dots, facing the way they drove; route lines in player colour.
- [x] 28. Sheets and state cards: restyle trail list, state sheet, obstacle sheet, gear sheet, how-to and online lobby to the cluster look (headers, dividers, chips), and check every sheet on phone.
- [x] 29. Landscape phone and tablet pass with the new dashboard (fit dashboard beside the map, no scrolling to reach the switches).

### Batch 6: owner direction, 2026-12-06 (takes priority over 29)
Owner: "I don't like how dark the theme is... a nature looking theme, brown, mud and rock or trees, very outdoorsy, not carbon fiber. But the interaction with the machine should be very mechanical." And: make the rigs "actually look like how they do in real life... they are just squares right now", with the same care as Naval Warfare's F-22, B-2 and ships.
- [x] 30. Outdoors theme: earth palette (mud brown, canyon rock, forest green, canvas, topo-paper map), wood/leather/canvas surfaces instead of carbon, warm daylight map (relief tones, contour lines, rivers). Dashboard keeps its metal mechanical controls, set into a worn steel and leather fascia. Contrast >= 4.5:1.
- [x] 31. Rigs, part 1: hand-authored side profiles for Ford Bronco, Jeep Wrangler JL, Toyota FJ40, Mercedes G-Class (real proportions, body lines, glass shapes, lights, grille, mirrors, door handles, hinges, tire tread), shaded with highlights; contact sheet reviewed against the real trucks.
- [x] 32. Rigs, part 2: Land Rover Defender (classic and new), Willys MB, Chevy K5 Blazer.
- [x] 33. Rigs, part 3: Toyota Tacoma TRD Pro, Toyota Land Cruiser 80 (older Toyota), Lexus GX, Suzuki Jimny.
- [x] 34. Rigs, part 4: Humvee, GMC Hummer EV, Rivian R1T, Cybertruck; then re-tune the home hero and map tokens to the new rigs.
- [x] 35. Gear icons and badges re-tinted for the light outdoors theme; final phone review of every screen.

### Batch 7: streamline play (owner, 2026-12-06: "a lot of zooming and scrolling and moving around to play... streamline it a lot, like the Navy game")
- [x] 36. Phone play audit: count taps/scrolls for a typical turn (drive 2 states, set up, run a trail) and record the baseline in this log; identify every forced scroll or zoom.
- [x] 37. One-screen turn on phones: the map stays on screen (compact sticky map strip that shrinks while you use the dashboard), a fixed bottom action bar (Run trail / Attempt obstacle / End turn / Gear) so the main actions never need a scroll, and the here-card/trail list in a pull-up drawer.
- [x] 38. Tap-to-drive without zoom: bigger touch targets for small Northeast states (tap snaps to the nearest reachable state, magnifier bubble for the Northeast), route preview with one confirm tap, no sheet needed for a plain move.
- [x] 39. Trail runs in place: the dice tray opens as a bottom sheet over the map (dashboard controls reachable from it in a compact strip), no page jump; return to the map when the run ends.
- [x] 40. Compact dashboard mode for phones (shorter cluster: gauge, shifter and switches in one row) with the full cluster one tap away; re-measure taps/scrolls against the baseline.
- [x] 41. Computer turns: watchable but quick (auto-follow on the map, skip button), recap stays.

### Batch 8: owner requests, 2026-12-06 01:24-01:25
- [x] 42. Starts east of the Mississippi (owner rule): any state east of the river (AL CT DE FL GA IL IN KY ME MD MA MI MS NH NJ NY NC OH PA RI SC TN VT VA WV WI); engine, AI start pick, setup text, how-to, rules doc, tests.
- [x] 43. Local camera on every device: on your turn the map zooms to your region (a state or two around you, more detail); drag to look around, Fit/zoom out for the whole country, tap a far state to get the route. Not just phones.
- [x] 44. Map tokens are your actual rig: the hand-drawn rig shrunk onto the map in a plate of your colour, facing the way you drove.

### Batch 9: map readability, 2026-12-06
- [x] 45. Tokens and obstacle tiles keep a steady size on screen: zoomed in they shrink on the map, sit above the trail badge, and no longer hide small states.
- [x] 46. Starting picks on phones: full-screen map framed on the states east of the Mississippi, the pick card under it, no dock; the map hint says "tap a lit state".
- [x] 47. Long drives: tapping a far state pulls the camera back just enough to show the whole route; the route line keeps a steady, bolder width at any zoom (still respects reduced motion).
- [x] 48. Laptops and landscape tablets (900px+ wide, 521-920px tall): the map fills the window height and the side column scrolls on its own, so there's no page scrolling and the local camera has room.
- [x] 49. Phone run screen: toasts sit at the top (they used to cover the terrain chips); "Slippery" fits its chip.
- [x] 50. Landscape phones: the fill layout too (map fills the height, no page scroll); during a run the map steps aside and the tray and dashboard sit side by side with every key on screen.

### Batch 10: product polish (renumbered 51-59 so they don't clash with batches 8-9) (hourly plan, 2026-12-06; after Batch 7. No rule changes)
- [ ] 51. Guided first game: a short scripted solo game (fixed seed, coach card like Naval Warfare's) that teaches drive, set up, run a trail, gear and claim in about 3 minutes; offered once on the home screen, replayable from How to play.
- [ ] 52. Sound pass: per-rig engine idle and rev while driving and rolling (WebAudio, no files), terrain sounds on stage results (mud squelch, rock crunch, water splash, sand hiss); respects the sound toggle; one master volume.
- [x] 53. Trail run scene: a small side-view strip of your drawn rig crawling the current stage's terrain during the roll (climbs on clear, spins wheels on stuck); static frame under reduced motion.
- [ ] 54. Settings sheet: sound, haptics, motion, colour-blind-safe player colours (shape markers on tokens), left-handed action bar; grouped, one line of explanation each.
- [ ] 55. Online polish: "your turn" push reminders through the MJ Games reminder service, quick reactions (5 emotes) on others' turns, rejoin card on the home screen, clear offline/reconnecting state.
- [ ] 56. Home-screen app: the game's own manifest, icons, splash and status-bar colour for /mud; install hint on iPhone; offline badge.
- [ ] 57. Performance on a slow phone (CPU throttle 4x at 393x852): 60 fps map pan and token glide, lazy badge painting, no long tasks over 50 ms on a turn change; record before/after.
- [x] 58. Full-game regression test: Playwright plays a complete 2-player game (1 human by script + 1 computer) at 393x852 and 1280x800 to the finish screen with no console errors; added to the verify list.
- [ ] 59. End-of-game replay: scrub through the game turn by turn on the mini map (routes grow, claims pop), share a text summary.

## Defaults used where the rules were silent (owner can change any)
- Target score 30 (2 players) / 25 (3-4). Start picks in reverse turn order, trail states only.
- Gear deck: 2 copies of each card, reshuffle discards. No hand limit.
- Re-Gear Kit: at least 2 rerolls per obstacle/stage. Bump: once per stage. Sway bar +1 applies to every die.
- Coilovers: +4 on every roll that turn. Spotter: no close-call or bump damage that turn.
- Rock vs plain stages: all unmarked stages count as plain until the owner confirms rock stages.

## Log
- 2026-12-06: chunk 53: run scene under the stage strip: each stage's ground drawn in its terrain (rock crags, sand dunes, mud puddles, water, snow), the driver's own rig crawls to the next stage on a clear and shakes in place when stuck (static with reduced motion). Phones and landscape phones get a shorter scene and one-line stage boxes so every key still fits (852x393: keys end at y=364).
- 2026-12-06: chunk 58: tests/fullgame.mjs plays a full 2-player game (seat 1 scripted through the UI's act(), seat 2 computer with Skip) to the finish podium at 393x852 and 1280x800, failing on console errors or a stall (~15 s each). Add it to the verify list.
- 2026-12-06: chunk 50: landscape phones get the fill layout (top offset measured, dvh); runs show tray + dashboard side by side (852x393: all tray keys end at y=360).
- 2026-12-06: chunk 49: phone toasts moved to the top; quick-rig terrain chip labels fit.
- 2026-12-06: chunk 48: desktop fill layout (body.deskfill): map is ~670px tall at 1280x800 (was 462); the camera uses the box's shape.
- 2026-12-06: chunk 47: planned routes are framed by the camera and drawn with a screen-width dotted line.
- 2026-12-06: chunk 46: starting picks use the phone layout (tall map framed on the east, pick card below); desktop also frames the east during picks.
- 2026-12-06: chunk 45: zoomed in, rig tokens and obstacle tiles shrink on the map (to 60% / 75%) so New England stays readable; tokens lift above the trail-count badge.
- 2026-12-06: batch 8 done. Starts: any of 26 states east of the Mississippi (MN and LA straddle the river, so they're out). Camera: on every device the map frames your region on your turn; Fit shows the country, tapping a far state still maps the route. Tokens: each driver's hand-drawn rig on a plate in their colour, facing the way it drove. Balance sim: seat 1 now wins 62% (was 71% with New England starts).
- 2026-12-06: chunk 41 done: computer turns get Faster and Skip (plays the rest of its turn at once, stops for ceremonies); on phones the bar sits above the dock and the camera follows the computer's rig. Owner asked for east-of-Mississippi starts, a local camera on every device and rig-shaped map tokens: batch 8.
- 2026-12-06: chunks 39-40 done: on phones a run opens in the drawer over the map (taller while rolling), with a compacted tray and, right under the roll keys, a quick rig strip (transfer case, lockers/sway, tires, terrain mode as lit mechanical chips) so mid-roll changes need no scrolling; the full cluster stays on the Rig tab. When the run ends the drawer closes back to the map. Toasts sit above the dock. Re-measured: a full turn (drive, run a trail, roll, end) is now taps only, zero page scrolls and zero zooms on 393x852.
- 2026-12-06: chunk 38 done: on phones a tap on a state previews the drive (route drawn, a Go bar above the dock with moves and what's there); Go or a second tap drives, Info opens the full sheet; tapping your own state opens Here. Taps on borders, the sea or a neighbouring state snap to the nearest reachable state within ~30px (Rhode Island etc. no longer need zoom). Covered in tests/phone.mjs.
- 2026-12-06: chunks 36-37 done. Baseline (393x852): page 1491px tall, map only 232px tall showing the whole country (Rhode Island ~6x7px, untappable without zooming), dashboard at 504-813, Run trail at y 1062 and End turn at 1129 (both below the fold), so a turn meant scrolling down and back up repeatedly. New phone play: the map fills the screen (734px) and the camera frames the current driver's region (~4x larger states, NH ~48px) and follows each move; a dock at the bottom (Rig / Here / Gear / Log / End turn) opens panels in a pull-up drawer over the map, so nothing scrolls the page. New tests/phone.mjs; smoke runs the classic layout with ?classic=1.
- 2026-12-06: owner rule: starting gear by turn order, 0 for whoever moves first, then 2, 3, 4. Engine + how-to + test; balance report: first mover now wins 71% (was 84%). Owner asked to resume polishing until usage runs out, focused on playability; added batch 7.
- 2026-12-06: balance report regenerated with the owner's new rules (New England starts, one trail per visit, all-terrain stages): seat 1 (picks start last, moves first) now wins 84%; games ~32 rounds; western trails almost never claimed by the computer. Reported to the owner as a decision; no rule changed. Auto-chain paused for owner review after batch 6.
- 2026-12-06: chunk 29 done: in landscape (phones, tablets, laptops up to 920 px tall) the dashboard sits at the top of the side column beside a sticky map, so every control is on screen without scrolling (landscape phones put it above the turn card). Tall wide screens keep it under the map. New tests/layout.mjs checks 852x393, 820x1180 and 1180x820. All batches done; next: owner review.
- 2026-12-06: chunk 35 done: gear art on warm leather-brown with earthier group colours, badges in a brass bezel with cream lettering. Final phone review fixed the last dark leftovers: claim ceremony (sunrise rays), garage stats and medals, finish rows and the failed-stage overlay are now light; only one turn callout at a time. Batch 6 complete; chunk 29 (landscape/tablet) is next.
- 2026-12-06: chunk 34 done: hand-drawn Humvee (long wheelbase, slatted sloped nose, sloping rear deck, armoured glass, portal hubs), Hummer EV (black roof with sky panels, sail panels, squared flares, light bar), Rivian R1T (raked cab, stadium headlamps, gear tunnel door) and Cybertruck (stainless wedge, angular cladded arches, light bar, aero covers). All 16 rigs are now hand-drawn; the old box generator only remains as a fallback. Hero and map tokens checked with the new art.
- 2026-12-06: chunk 33 done: hand-drawn Tacoma TRD Pro (double cab, short bed, hood scoop, snorkel, TRD PRO bedside), Land Cruiser 80 (burgundy, overfenders, blacked-out pillars, roof rails, rub strip, snorkel), Lexus GX 550 Overtrail (black roof and cladding, thick D-pillar, spindle grille, rack, beadlock-style wheels) and Jimny (kinetic yellow, black roof, drip rails, square flares, steel wheels, rear spare).
- 2026-12-06: chunk 32 done: hand-drawn classic Defender 110 (white roof, alpine windows, rack, A-pillar snorkel, wolf wheels, galvanised bumpers), new Defender 110 (black floating roof, alpine light, square side panel, cladding), Willys MB (open tub with door cut-out, fold-down screen, seat, wheel, pioneer tools, star and hood number, combat rims) and K5 Blazer (two-tone white top, big rear glass, chrome trim/bumpers, square-cut arches, rally wheels).
- 2026-12-06: chunk 31 done: Bronco, Wrangler JL, FJ40 and G-Class hand-drawn to real proportions (~48 units/m): real wheelbases, tire sizes and ride heights, wheel wells, signature details (Bronco squared flares, black top, trail sights, rear spare; JL trapezoid flares, exposed hinges, antenna, upright hinged windshield; FJ40 white top with wrap rear glass, fender mirrors, painted steel wheels; G-Class drip rails, fender-top indicators, rub strip, hinges, covered spare), tread-block tires with spoked/beadlock/steel wheels. Remaining 12 rigs still use the old generator until parts 2-4.
- 2026-12-06: chunk 30 done: outdoors theme. Canvas and topo-paper background, mud-brown and trail-orange keys with a real press, forest-green chips and badges, daylight relief map (sage/stone obstacle states, canyon/meadow trail states, blue-grey water, brown contours), light canvas trays and gear cards, ivory dice with source-coloured rims. The rig dashboard keeps its metal controls, now set in a stitched leather surround. Daylight sky/ridges/dirt road in the home hero and rig backdrops.
- 2026-12-06: chunk 28 done: reviewed every sheet on a phone (state, obstacle, gear, how-to, menu). Obstacle sheet now shows the tile itself (face-down striped tile listing the four possible terrains, or the terrain-coloured tile with its number; red ones glow). Run-trail key is amber (primary), not red. Turn callout sits under open sheets instead of covering them.
- 2026-12-06: chunk 27 done: map tokens are small plates in the driver's colour with a 4x4 silhouette and a pin; they flip to face the way they last drove, and the planned route is drawn in the driver's colour.
- 2026-12-06: chunk 26 done: home hero is a parallax topo horizon (two ridge layers, moving road, dust) with a drawn rig driving through; a new rig drives in every ~5 s. Static with reduced motion; paused when the home screen is hidden.
- 2026-12-06: chunk 25 done: dice tray rebuilt (readout row YOUR ROLL / TARGET / status pill over a scaled bar with a lit target notch), dark machined dice with source-coloured rims and numbers, hazard-framed Bump key, run strip and stage chips on the dark theme, badges in a steel bezel with amber trim (no watercolour filter), ceremony/finish on the dark theme. Sand icon no longer an emoji. Batch 4 complete; added batch 5.
- 2026-12-06: chunk 24 done: 23 gear icons drawn in one line style (`js/gearart.js`, `node tools/msg-gear.mjs [--sheet f]` writes `assets/gear/<id>.svg`), six groups with their own colour (Dice, Terrain, Recovery, Armour, Drive, Rivals; terrain cards use their terrain's colour), one dark card frame with a group band and when-to-play label. Gear photos removed.
- 2026-12-06: chunk 23 done: 16 rigs drawn by one generator (`js/rigs.js`, per-rig proportions, colours and details: spare, snorkel, rack, light bar, flares, two-tone roofs) on a dark topo backdrop; `node tools/msg-rigs.mjs [--sheet f.html]` writes `assets/rigs/<id>.svg`. Rig photos removed; every rig image in the game now uses the drawings.
- 2026-12-06: chunk 22 done: dashboard redrawn from scratch as one instrument cluster (no photo): action LED bar, 4x4/LOW indicators, green LCD damage readout, chrome-bezel tire gauge with zones and draggable needle, transfer-case gate plate with a grabbable knob (live ACTIONS/REROLLS readout, tick per detent), guarded toggles with LEDs for front/rear/sway, five backlit terrain keys with line icons. Same actions, sounds, keyboard. Smoke test now drives it by element.
- 2026-12-06: chunk 21 done: new instrument-cluster theme (carbon/steel panels, machined keys, amber backlight, green/red indicators, condensed display type) across home, setup, game, sheets, hand-off, toasts, overlays; map is now a dark topo sheet (grid, contour rings clipped to land, lit borders, amber trail pins). Photos still on the dashboard/rigs/cards until chunks 22-24.
- 2026-12-06: chunk 20 done: last 3 local games kept (`msg-games-v1`, migrates the old single save), saved-games sheet (continue/delete), a damaged save shows a notice instead of breaking, and game codes (menu: copy; home: "Open a game code") to move a game between devices. Tests in a11y.mjs.
- 2026-12-06: chunk 19 done: quick-rules tips. Tap the action lamps or a stage chip; long-press (or right-click) a die to see what it is without toggling it. Each tip links to How to play. Test in a11y.mjs.
- 2026-12-06: owner's server was down, so the game is also published as a standalone claude.ai artifact (slug 864f07cb-5c4e-424d-8738-840e45d6f874, https://claude.ai/artifact/HavywqMFN59V4Drn7b4okf): solo vs computer and pass and play, no online, no service worker. Build with `node tools/msg-standalone.mjs /home/claude/msg-standalone` and republish with publish_files (slug + base_version). **Republish at most once every 2 hours** (or when the owner asks): every new version reloads the page for anyone playing it, which kicked the owner out to the home screen mid-game when it was republished after each commit (2026-12-06).
- 2026-12-05: owner rules: (1) one trail per visit to a state: after claiming a trail you must leave the state and come back to run another (`p.doneHere`, cleared on any move); (2) everyone starts in New England (CT, ME, MA, NH, RI, VT; `D.START_STATES`). Starting in an obstacle state counts as arriving: it's revealed (first one in takes gear) and must be beaten before leaving (my default; owner can change). AI start pick weighs the trip west, NH's trail and scouting gear. Tests updated.
- 2026-12-06: chunk 18 done: run strip lights up a cleared stage (chime + haptic, rig marker slides on), and a failed trail stage shows a brief cracked-strip overlay (crunch + haptic) before the turn passes. Reduced motion: no shake/slide/crack animation. Tests in a11y.mjs.
- 2026-12-06: chunk 17 done: finish screen ranks every driver (rig, score bar, claimed badges), draws everyone's route on a mini map (engine now keeps `p.path`), and offers "Rematch, same rigs" (local games). Covered in tests/a11y.mjs.
- 2026-12-05: owner approved the terrain change: "no plain; every stage and obstacle has a terrain". Applied the rock and mud proposals and gave every remaining plain stage its real-trail terrain (rock 58, sand 27, mud 22, water 10, snow 10). Engine test asserts no plain stage; balance report regenerated (seat-2 edge unchanged at 78%).
- 2026-12-06: chunk 16 done: "Since your last turn" recap (hand-off screen in pass and play; dismissable side card in solo and online). The log now records moves (routes collapse to A → B → C) and where each turn ended. Covered in tests/a11y.mjs.
- 2026-12-06: chunk 15 done: new `tests/a11y.mjs` plays keyboard-only (menus, map, sheet, transfer case, gauge, lockers), checks every custom focusable has a focus-visible style (map states and gear cards were missing one; added) and that reduced motion leaves no long/looping animation. Rust darkened to #9a4a28 (4.46 -> 5.28:1 on paper). Refresh+paint ~40 ms at 4x CPU throttle on a phone viewport: fine, no filter change needed. Added batch 3 (16-20).
- 2026-12-06: chunk 14 done: `docs/mud-steel-glory-rock-proposal.md` proposes ~45 rock stages (per real trail) plus an optional 5 extra mud stages. Waiting on the owner; data unchanged.
- 2026-12-06: chunk 13 shipped: `sw.js` (built from `sw.src.js` by `tools/msg-offline.mjs`, versioned by a content hash) precaches the page, scripts and all art in the game folder; code is network-first with a 3 s timeout, art cache-first; socket.io never cached. `tests/offline.mjs` loads, goes offline, reloads and checks the page and art. Remember to regenerate sw.js after changing game files.
- 2026-12-06: chunk 12 shipped: viewBox pinch-zoom (up to 5x) and one-finger pan when zoomed, double-tap to zoom in, ctrl/trackpad-pinch wheel zoom on desktop (plain wheel still scrolls the page), a Fit button when zoomed; taps still select states (drags don't). Map keeps touch-action pan-y when not zoomed so the page scrolls normally.
- 2026-12-06: chunk 11 shipped: tapping any reachable state draws a marching route line with move/action count, how far you get this turn, and which obstacle states would stop you; "Drive there" drives it step by step. Rig tokens are persistent and glide between states with a dust puff (reduced motion: no glide/dust). Not in online games yet (each move is a server round trip; single-step moves work).
- 2026-12-06: chunk 10 shipped: `<base>/mud` redirects to the game (query kept, so `/mud?room=ABCD` works); per-game profile on the server (games, wins, points, badge collection; online games credited automatically, solo games via `msg:record`), local fallback when signed out; Your garage screen with rank (Weekend Warrior → Legend of the Rubicon), stats, 7 medals and the 40-badge collection; the game page has its own icon (assets/icon.svg). The shared MJ Games home-screen icon is still Naval Warfare's: left for the owner to choose.
- 2026-12-06: chunk 9 shipped: `server/msgRooms.ts` runs online rooms on their own Socket.IO namespace (`/msg`, same JWT sign-in), reusing the UMD engine and AI from the client folder; server rolls all dice and plays computer seats; each player gets a redacted view (no dice seed, deck order, unrevealed obstacles or others' drone peeks); rooms persist to `data/msg-rooms.json` (14 days). Client `js/online.js` + lobby (create with seat types, join by 4-letter code or `?room=` link, share, pick rig, host starts), "Your games" list with your-turn highlight, waiting bar on others' turns. Verified without npm packages: offline typecheck (tsc + @types/node + stubs for express/socket.io/jsonwebtoken/bcrypt, see /tmp/tc.sh recipe below), `server/tests/msgRooms.test.ts` (tsx), and `tests/online.mjs` (two browser pages talking to the real room logic through a bridge). First real check is the live deploy: if online fails there, local play is unaffected. Typecheck recipe: copy server/, shared/, tsconfig.json to a temp dir, symlink @types/node, add `declare module` stubs, set module/moduleResolution node16 and types ["node"] for TS 6.
- 2026-12-06: chunk 8 shipped: turn callout banner (round, driver, score) + screen-reader announcement; map zoom toggle on phones (230%, centred on your rig); desktop puts the dashboard under the map, landscape phones get a two-column layout (map + dash left, panel right); three first-run tips (once per device); a sectioned How to play. Still open for later polish: pinch-zoom gestures, a richer log feed.
- 2026-12-05: chunk 7 shipped: `js/ai.js` computer drivers (Weekend Wheeler, Trail Boss): start picks, target choice by points x odds / distance (sticks to a target until claimed), routes around obstacle traps, sets up under the action limit and runs when ready, rerolls low dice, adds lockers/terrain mid-roll, plays gear, bumps, uses Winch/Shovel. Setup seats are Human / Weekend Wheeler / Trail Boss; CPU turns play out on screen with a "driving" bar and fast-forward; hand-off only between humans. `tests/simulate.mjs` + `docs/mud-steel-glory-balance.md` (200 games): the second seat (who picks start first) wins ~78%: flagged for the owner.
- 2026-12-05: chunk 6 shipped: `js/badges.js` paints 40 watercolour patch badges in SVG (scene per real trail: slickrock domes for Hell's Revenge, fins for Fins and Things, the arch for Pritchett Canyon, granite + lake for the Rubicon, switchbacks + waterfall for Black Bear Pass, etc.). Claim ceremony with spinning rays and the badge, badge shelf per driver (tap a score), Trail guide in the menu (claimed ones greyed with the claimer's colour), progress bars on the scores, claimer dots on map pins, win screen with badges and standings. Owner may later swap in photo-watercolour badge art.
- 2026-12-05: chunk 5 shipped: `js/hand.js` draws the owner's card frame around his art; fanned hand that lifts on hover/focus and deals new cards in; card sheet with per-card play flow (Drone Survey picks 3 hidden states on the map with a Fly bar; Rooftop Tent shows opponents' cards to trade for; Tow Strap lists drivers in your state; save cards explain they pop up on failure); active-this-turn gear chips under the dashboard.
- 2026-12-05: chunk 4 shipped: `js/tray.js` dice tray (real die shapes tinted by source, tumble-in animation, tap-to-pick + reroll, sway +1 badges, hazard-stripe Bump, Send it / Go anyway), total-vs-target meter with close-call warnings, trail stage strip with the rig marker, odds readout (per stage, and whole-run odds on each trail card), result stamps (Cleared / Stuck / Trail claimed), and the hand-off waits for the stamp. On phones the map hides while rolling so tray + dashboard fit. Live dashboard changes mid-roll add or drop dice in the tray.
- 2026-12-05: chunk 3 shipped: `js/dashboard.js` lays live controls over each rig's painted ones: shifter dragged through the Z gate with magnetic detents + clunk + vibration, 4x4/LOW lamp; amber action lamps that preview (and flash red) when a shift would end the turn; locker/sway rockers with guards, LEDs and relay sounds, locked with NEEDS 4WD in 2H; live tire gauge with draggable needle, hiss and a squat bounce; terrain strip with ring light and a NO BONUS warning; damage warning light; dice-pool readout. Sound toggle in the menu; plain buttons behind a "Buttons" toggle. Smoke test drags the shifter, flips a locker and airs down. Polish idea: on desktop, move the dashboard under the map to use the empty space.
- 2026-12-05: chunk 2 shipped: playable pass & play shell. Map traced from hand-drawn outlines by `tools/us-map/build.py` (its borders match data.js adjacency exactly). Basic rig buttons, dice list and gear list are stand-ins for chunks 3-5. Browser test: `node client/games/mud-steel-glory/tests/smoke.mjs`. Follow-up for polish: pinch/tap-zoom on the phone map (pins are small at 393px).
- 2026-12-05: chunk 1 shipped (engine, data, tests, art). Page still shows "coming soon".
- 2026-12-06: fix: the artifact copy kicked players back to the home screen every few minutes. Cause: the artifact was republished after every commit, each new version reloads the open page, and the game always booted to home. Now a reload mid-game resumes that game ("Back in your game."; marker `msg-playing` in localStorage, cleared when you choose Home; resumes within an hour), and the artifact is republished at most every 2 hours. Test: `tests/reload.mjs` against the standalone build.
