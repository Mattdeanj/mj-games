# Rig Hero

A third-person off-road driving game built on Mud, Steel, and Glory: the same rigs, gear cards,
terrain types and trails, but you drive. It lives at `client/games/rig-hero/` as a standalone page
(ES modules, no build step; three.js 0.160 and fflate are vendored under `vendor/`).

## What is real
The owner's rule (2026-12-22): the trails must be legit. No stages, no damage or repair; the game is
the drive. So the ground is never altered where it was surveyed.
- **Route**: the trail's own named line on OpenStreetMap (read through Overture Maps). A trail whose
  line is not on the map is **not built**: do not stand in other tracks from the same park for it.
  It needs a GPS track of the real trail (see the commented entries in `tools/rig-hero/trails.py`).
- **Ground**: USGS 3DEP 1 m lidar, exactly as surveyed. Older lidar projects name their tiles
  `USGS_one_meter_x..y..` with no UTM zone; `idx1m.py` files those under zone 0 and `bake.py` checks the
  zone when it opens them (missing these is what left the Hell's Revenge trailhead without lidar at first).
  Where no lidar exists the trail falls back to 10 to 30 m elevation (AWS Terrain Tiles) with a levelled
  tread; `meta.json` records the lidar share (`lidar`) and the trail picker shows it.
- **Colour and vegetation**: Sentinel-2 summer imagery (true colour and NDVI). Surface type (rock, sand,
  dirt, grass) is inferred from slope and vegetation, not surveyed.
- **Terrain zones** (asked for by the owner, 2026-12-23): on top of the surveyed ground each trail gets the terrain
  types of its Mud, Steel, and Glory card (rock, sand, mud, water, snow), plus a little of the others where the
  country would have them. There are no stages: `bake.py` puts each kind where it fits the ground (snow on the
  highest ground, fords and mud in level hollows, sand on the flats, rock gardens on the climbs). The places are
  chosen by rule, not surveyed. `obstacles=False` in `trails.py` turns them off for a trail.
- **Named obstacles** (owner's design, 2026-12-23): about one every 1.3 miles, with easy driving between, each a real
  test with its own name. `tools/rig-hero/obstacles.py` plans them: staircases of ledges, one tall "waterfall" ledge,
  boulder fields, V-notches, off-camber slabs, humps, squeezes, and mixes with water, mud, sand or snow. Real obstacle
  names are used where a trail has them (`REAL` in that file, with sources), in their real order, but the spot is
  chosen by rule, not surveyed, except where "Real places" below moved it. Invented names are unique across the game (`obstacle-names.json`). The shapes are
  exact height functions (`World.featAdd`) that `Rocks` in `scenery.js` also draws. `meta.obstacles` feeds the
  progress bar: next obstacle and distance, ticked off when passed without Back to trail.
  `node tests/obstacles.mjs <trail> [rig] [gear,gear]` sends the autopilot at each obstacle on its own.
  The owner found the first version too easy ("Hell's Gate was underwhelming ... not take two seconds with no
  lockers", 2026-12-23), so every type is long (20 to 60 m), tall, and twists the rig: ledge edges run skewed,
  notch walls bulge in turn, and the "T" twister shape lifts opposite wheels so open diffs spin.
  `OPEN=1 node tests/obstacles.mjs <trail>` drives them with lockers held off; most should fail that way.
  Each has a `rating`, 1 to 5, worked out from its own size (a rule, not a tested score), shown as diamonds in the
  HUD and on a trail sign before it. Rock obstacles rated 4 or 5 get `bypass` (+1 right, -1 left): the shapes sit to
  one side and the other side is plain ground. Driving that side marks the obstacle "taken by the easier line", not
  conquered (`game.js`, `obLane`).
- **Sound** (`js/audio.js`): all synthesised. Engine voices plus exhaust rumble that follow revs and load, tyre roll,
  rubber scrub on rock, water hiss and a splash on entering water. Phones only start sound from a touch, so
  `app.js` calls `sound.unlock()` on every tap; the iPhone ring/silent switch still mutes it.
- **Home screen app**: `manifest.webmanifest`, `icons/`, and the `apple-mobile-web-app-*` tags in `index.html` make
  the site copy run full screen from the home screen. The claude.ai phone copy leaves these out (`artifact.mjs`).
- **Rock gardens** are separate rocks, not part of the 1 m height grid: `meta.rocks` lists `[x, z, radius, height]`
  (0.1 m and cm), `World.rockAt` adds them to the ground the physics drives on, and `Rocks` in `scenery.js` draws the
  same shape. Rocks in the wheel tracks are kept low enough for a stock rig; the big ones sit beside the line.
- Google Maps is not used: its terms do not allow extracting terrain, and open data is better here.
- `node tools/rig-hero/report.mjs` prints a table (length, climb, start and end coordinates, lidar share)
  for checking each trail against the real one.

## Layout
- `js/physics.js`: the rig (240 Hz): suspension, anti-roll bars (sway bar disconnect), open and
  locked axles, transfer case, tyre pressure, sinkage, wading, winch, traction boards.
  Trail control (`crawl`, named Crawl Control on the Toyotas and the Lexus; low range only) holds 1.5, 3 or 5 mph
  with no pedal and limits wheel slip. Trail turn assist (`turnAssist`: four-wheel drive, lockers open, under
  12 mph, near full lock) drags the inside rear wheel and lets the tail step out; the sway bar reconnects by itself
  above 45 mph. The touch gas pedal is progressive (`hud.js`): its first touch
  (`BASE_GAS`) asks the physics for a pace (`BASE_MS`: 5 mph in low range, 10 mph in high), sliding forward adds
  throttle on top, and sliding back coasts down to the base pace.
- `js/world.js`: terrain heights, surfaces and the trail line; `js/terrain-view.js`, `js/scenery.js`,
  `js/rig-model.js`: what you see; `js/game.js`: one drive; `js/app.js`: menus and saved progress
  (`localStorage` key `rig-hero-v1`); `js/rigs.js`: rig numbers and what each gear card does when driving.
- `data/<trail id>/`: one baked trail (height atlases as 16-bit PNG, surface PNG, colour JPEG,
  `meta.json`); `data/catalog.json`: every trail of the board game and which are built.
- Rig and gear art is read from `../mud-steel-glory/assets/`. Names and stats of rigs, gear and trails
  come from Mud, Steel, and Glory and are not changed here.

## Baking a trail
```
pip install numpy scipy rasterio pyarrow fsspec aiohttp pillow
RH_CACHE=~/rh-data python3 tools/rig-hero/bake.py t34     # or: all
node tools/rig-hero/catalog.mjs
```
`tools/rig-hero/trails.py` holds where each trail is and how its route is found (`route.py` walks
Overture segments, cached by `ovt.py` as `all_seg.pkl` in the cache folder). `idx1m.py` builds the index
of 1 m lidar tiles. Hosts used: `overturemaps-us-west-2`, `prd-tnm`, `elevation-tiles-prod` and
`sentinel-cogs` on amazonaws.com.

## Checks
```
node client/games/rig-hero/tests/mechanics.mjs      # lockers, sway bar, airing down and low range each change the outcome
node client/games/rig-hero/tests/all-trails.mjs     # an autopilot tries every built trail; on real ground it may need a spot of help
node client/games/rig-hero/tests/drive.mjs t34 jeep-wrangler-jl 10400   # one trail, with a log
node client/games/rig-hero/tests/pad-map.mjs            # what every controller button does on each kind of rig (all: every rig)
node client/games/rig-hero/tests/gamepad.mjs            # controllers, with made-up pads: feel, buttons, rig wheel, menus
node client/games/rig-hero/tests/shot.mjs out.png "?trail=t34&hook=1" 393 852 20 mobile   # browser screenshot
PART=1/4 node client/games/rig-hero/tests/heist-touch.mjs      # the parts of a heist you tap, with every kind of controls: nothing on them ("Heist touch check passed."; four parts side by side take a minute)
node client/games/rig-hero/tests/hud-overlap.mjs      # no control on the driving screen sits on another, on any screen ("HUD overlap check passed.")
node client/games/rig-hero/tests/back.mjs             # after adding a screen or a sheet, or touching a way back: the key, B, Esc and the phone's back go the same way from each menu ("Back check passed."); LIVE=1 adds the trail map
node client/games/rig-hero/tests/touch.mjs            # after touching a held control or the page's touch rules: pedals and pad come on and let go, the browser keeps out ("Touch check passed.")
node client/games/rig-hero/tests/ambience.mjs        # after touching the maps' background sounds: each kind of place has them, soft, varied, by day, night and rain ("Map sounds check passed.")
node client/games/rig-hero/tests/sound-start.mjs     # after touching how sound starts: heard from the first moment of a trail, a race and a derby, by an iPhone's rules ("Sound start check passed.")
node client/games/rig-hero/tests/leave.mjs            # after touching sound, voice or pausing: leaving the game silences and pauses it, coming back works ("Leave check passed.")
node client/games/rig-hero/tests/tips.mjs             # Settings, Tips and Announcements: each takes its own lines off, key answers stay ("Tips check passed.")
node client/games/rig-hero/tests/stands-on.mjs        # after touching a road, kerb or pavement mesh: rigs stand on what is drawn, not in it ("Stands-on check passed.")
node client/games/rig-hero/tests/kid.mjs             # Kid controls: four "children" drive trails and roads ("Kid controls check passed."; LONG=1 drives them end to end)
node client/games/rig-hero/tests/kid-fly.mjs         # Kid controls in the air ("Kid flying check passed.")
node client/games/rig-hero/tests/kid-pad.mjs         # Kid controls with a controller ("Kid controller check passed.")
node client/games/rig-hero/tests/kid-water.mjs       # Kid controls in the water, and one press of a controller's menu button to pause ("Kid water check passed.")
node client/games/rig-hero/tests/kid-moves.mjs       # Kid controls: a button for each thing each rig can do, Kestrel, a controller ("Kid moves check passed."; a name runs part)
node client/games/rig-hero/tests/kid-ui.mjs          # Kid controls in the browser: switch, screen, touches, flip, stuck, places, race ("Kid screen check passed.")
node client/games/rig-hero/tests/split.mjs           # split screen, end to end, with two made-up controllers ("Split screen check passed."; LAYOUT=stack VIEW=1536x730 for one above the other)
node client/games/rig-hero/tests/split-places.mjs    # split screen on each kind of place: both rigs start clear of each other and drive ("Split screen places passed.")
node client/games/rig-hero/tests/split-online.mjs    # two computers, a split screen each, in one room: four drivers ("Split screen online check passed."; START=1 with a place's id for a quick look there)
node client/games/rig-hero/tests/levels.mjs drag     # how each level does against an ordinary person; also derby, race ("Levels check passed.", 1 to 4 minutes)
node client/games/rig-hero/tests/drag.mjs            # drag strip: Line up is the next run, lanes, two friends ("Drag strip check passed."; PART=solo or friends)
node client/games/rig-hero/tests/together.mjs        # Regroup, the host's next trail, the ready check: two friends in a room ("Together check passed."; PART=rules, race or move for one part)
node client/games/rig-hero/tests/derby-games.mjs     # after touching an arena or a way to win: computers play whole heats in each ("Derby games check passed.")
node client/games/rig-hero/tests/arenas-split.mjs    # the same, on a split screen: both halves agree ("Split screen arenas check passed.")
node client/games/rig-hero/tests/arenas-guests.mjs   # Kestrel, hooked bumpers and the last knockout's replay in every arena ("Arena guests check passed.")
node client/games/rig-hero/tests/derby-wild.mjs      # what comes out of the coliseum's gates, alone ("Derby wild check passed."); derby-wild-online.mjs: three friends, and its driver leaves
node client/games/rig-hero/tests/split-modes.mjs     # split screen: the keyboard, jobs together, computer rivals ("Split screen modes check passed."; keys, jobs or race for one part)
node client/games/rig-hero/tests/playground-online.mjs # the Playground in a room
node client/games/rig-hero/tests/voice.mjs           # voice chat: three friends, one of them only reachable through the server, then a split screen ("Voice chat check passed."; PART=friends and PART=split side by side)
node client/games/rig-hero/tests/split-perf.mjs t34 1440x760   # what split screen costs a frame against one driver (Q=low, medium or high)
node client/games/rig-hero/tests/garage-reset.mjs    # the Garage's Reset to factory key, and a rig change redraws everything at once ("Garage reset check passed.")
node client/games/rig-hero/tests/rig-pictures.mjs    # every rig has a studio picture no older than its model ("Rig pictures check passed.")
node client/games/rig-hero/tests/workshop.mjs        # the lot and the shop on a phone both ways up, an iPad and a laptop, and with no WebGL ("Workshop check passed."; VIEW=phone, side, ipad or laptop runs one, SHOT=dir keeps pictures)
node client/games/rig-hero/tests/trip.mjs            # the trail menu: every trail's land, then the map, land and board on four screens ("Trip planning check passed."; VIEW, SHOT as above, DATA=1 for the land files alone)
```
`?hook=1` exposes `window.__rh` (the app, and `game` while driving).

## Fingers on the glass (owner, 2026-12-27: "sometimes lifting my finger doesn't release the pedal")
`js/touch.js` holds the rules; `tests/touch.mjs` checks them with real multi-touch on a phone both ways up and a tablet.
- **Held controls** (the pedals, the steering pad) are made with `hold(el, { down, move, up })`. Each follows one finger by
  its pointer id, with the pointer captured. It is let go by that finger's `pointerup`, `pointercancel` or
  `lostpointercapture`, by the same events seen anywhere on the page, by the last finger leaving the screen, by `blur`,
  `pagehide` and a hidden page, by a pause or a sheet opening (`releaseAll`), and by the control going out of sight
  (`sweep`, each frame while something is held). A new finger on a control takes it over, so a finger the browser never
  reported as lifted cannot leave a pedal dead: coming on matters as much as letting go.
- The gas is still a pedal with travel: sliding up the screen, on past the top of the key, adds throttle. So "slid off the
  button" lets go only when the thumb is 48 px off the side or the bottom, and takes up again when it comes back.
  A touch in the gap between the pedals goes to the nearer one.
- A new held control must use `hold`; a key that is only tapped stays a plain `onclick`.
- **Tapped keys** stay a plain `onclick`, but `taps(root)` (called once by the HUD) presses them. A browser makes no click for
  a finger that lands while another is down, so with a thumb on the gas every key was dead. Down on the key and lifted on
  it or within 24 px is one press. Skip's touch area also reaches past its label, so a low tap is not taken by the
  progress bar under it (which went to the last obstacle).
  A button in a list that scrolls (the Playground's Go to list) keeps the browser's click, except for a second finger.
- **The browser keeps out**: `guard()` (called once by the app) refuses page drags outside a list that really scrolls,
  pinch and double-tap zoom (the second quick tap is handed to the key as a click, so fast taps are not lost), the
  long-press menu, selection and image drags. The style sheet asks for the same (`touch-action: none` on the view and the
  whole HUD, `overscroll-behavior: none` on html and body, no selection or callout) and the viewport tag does not scale.
  The menus and sheets still scroll (`touch-action: pan-y`, `overscroll-behavior: contain`).
- **Full screen**: `full` in `js/touch.js`. The key in the HUD's top row and the Settings row show only where the browser
  has the Fullscreen API and the game was not opened from the home screen. Safari on an iPhone has no such API for a page:
  there Settings says how to add the game to the home screen, where `manifest.webmanifest` (`display: fullscreen`) and the
  `apple-mobile-web-app-capable` tag open it with no browser bars.
- Not checked on a real iPhone or iPad: the checks run in headless Chrome with a touch screen emulated.
- **The strip at the bottom** (owner, 2026-12-29): opened from an iPhone's home screen, the page started 59 px (one status bar) short
  of the bottom, upright or sideways, until the phone was turned. It is an iOS fault that comes with the `black-translucent` status bar (WebKit bugs
  301994, 313800, 336512). `innerHeight`, `100%` and `100dvh` are all short, so a fixed box cannot reach the strip; a page that is itself
  `100vh` tall makes iOS give it the whole screen. So in the installed game `html` and `body` are in the flow and `100vh` tall
  (`css/app.css`). Keep them so, and do not measure the screen once: the height changes just after opening. Check: `tests/home-screen.mjs`
  (the rule only; Chrome does not have the fault). Taking `black-translucent` out would need the icon added again, which can wipe the saved game.

## Back (`js/back.js`; owner, 2026-12-29: "The back button doesn't work very well or very consistently while navigating through the menus")

- The Back key on the screen, B (and Menu) on a controller, Esc, and the phone's or browser's own back all call `app.back.press()`, which presses
  the way back that is on the screen: a key marked with `wayBack(...)`, else one that says Back, else Cancel, Close, Done, Resume and so on.
  **A new screen or sheet needs one of those**, and a screen more than one step in from home sets `app.menu.dataset.depth`.
- Before: the phone's back left the game from any menu, Esc did nothing in them, a tap that slid 16 px did nothing, and B on
  a result closed it with nothing behind it.
- The phone's back: one history entry for each step in (`level`), taken out again when the player goes back another way. None on the home screen, so
  there it leaves the game. While driving it pauses. Off inside a frame (the phone copy, half a split screen).
- Trails opened from the garage go back to the garage. A room called off while the server is being reached stays called off (`_called`).
- A result ignores Back for 0.7 s, as B is also nitrous. Among friends it stays up: leaving the room is its own key.

## Tips and announcements (owner, 2026-12-28: "you should be able to turn it off if you want")
Two switches in Settings, both on to begin with: Tips (`settings.tips`) and Announcements (`settings.news`). A new message picks its call in `js/hud.js`:
- `hud.tip(text, secs)`: how to drive something, or what to try when stuck.
- `hud.news(text, secs)` for a line and `hud.flash(title, sub)` for a banner: names of places, what was conquered, what other drivers are doing.
- `hud.say(text, secs)` and `hud.call(title, sub)` always show. Only for what the driver would be lost without: the answer to a key,
  why the rig will not go, a start signal, a timed result or a trail score, a friend's request, the connection.

## Kid controls (`js/kid.js`, `js/kid-ui.js`; owner, 2026-12-27: "make it easier for a toddler to play this game")

A switch in Settings, off by default. Off, `g.kid` is null and nothing of it runs: the physics knows nothing about it.
- **Pace.** `KidHelp` drives at 10 mph (`BASE`) with nobody on the gas. Go is the throttle, with no top speed of its own (owner,
  2026-12-28: "if they hold the go button, it should accelerate as if you're holding the throttle ... if they have a straight shot,
  it should go"): flat out on a straight, and the help brakes in time for bends, rough ground, obstacles, edges, walls and other
  cars. Held, it plans with more of the grip (`QUICK`) than the cruise does (`LEVEL`). Above 20 mph a full turn asks for less
  lock. Near an edge with Go held it eases off, it does not drop to a walk. With no trail it looks as far ahead as it needs to
  stop (`_clear`, 240 m at most) and slows for crests and dips. A brake (keyboard) stops the rig and never backs it up.
- **Straights.** Rounded path points make a dead straight road read as a bend good for 80 mph. `RaceDriver` reads a gentle bend
  over 40 m, not 8, and looks 520 m ahead. The race rivals have this too (owner, 2026-12-28: "they shouldn't ease off at 80"): a GT3
  RS on Hard tops 169 mph at Le Mans, not 103, and does 4.8 km in 2:07, not 2:28. Trail races take the same time as before.
- **Steering.** The ground, pace and rig setup (low range, lockers, sway bar, tyre pressure) are read by the race rivals'
  `RaceDriver`. The child has the wheel inside the room there is either side of the line (`_room`: drops, banks, trees,
  walls, and ground that leans outward more than `LEAN` end it, 3 m at most). Near the edge the help takes over; hands off, it
  follows the trail. Where there is no trail (`_roam`: Playground, town, arena) it feels ahead and turns or backs away.
- **Rescue.** On its side 1.4 s: stood up on the trail. Sliding over an edge (1 m down and past the room) 0.4 s, or 9 m
  off: put back. No progress for 5 s: a gentle push for 2.5 s, then set down past the place. With no trail, 12 s
  inside 4 m counts as stuck too. No time is added.
- **Screen.** The ordinary controls are hidden. Each half of the screen steers; Go, the horn and a small Menu key are
  there, with Fly on a rig that flies and a button for each thing the rig can do (next). "Kid steering" can be Tilt: iOS asks permission, and if it is refused the setting goes back to touching.
- A run with it on is marked skipped (no time) and conquers nothing in the logbook.
- **Moves** (`js/kid-moves.js`; owner, 2027-01-01: "if something has cool capabilities ... it should be buttons for those"). `movesOf(g)`
  gives one button for each weapon or move in the rig's `Crosshair` list (`g.sight.list`), in its order, so a new rig that uses
  one has them with nothing written for it (add an icon to `ICONS`, or it gets a star). Added by hand: the gadgets' other keys,
  Jump and Trick, the DeLorean's Time (`Gadgets.leapNow`, at any speed), Boost, the Tumbler's Bike, the Coppersmith's change, and
  Meridian's Boost, the helicopter's Up (held it climbs, Go holds the height, with neither it floats down). A rig with something else hands it in
  as `g.kidMoves`. When the rig changes form (`formKey`) the buttons are made again. Held, a move repeats; a gun fires 0.8 s at least.
  The horn goes where there are six moves or the rig has weapons of its own.
- **Aim.** Nobody aims: `aim` in `kid-moves.js` picks the nearest rig more or less ahead that is no friend's, or the ground 42 m on.
  Cannons, car guns, the walker's head and the animals turn to it.
- **Kestrel** (`js/kid-sling.js`, in the place of `KidHelp`). It presses his own buttons for the child; his rules are untouched. He
  strolls along the way, runs with Go, and a side turns him. Swing held: up, and web after web, climbing; with Go he keeps the height;
  with neither he comes down. Punch goes to the nearest car (across a gap by web, onto its roof) and punches there. Web ties one up,
  or held close by swings it round. Burst, Jump and Flip (Rip on a roof) are as they were. `tests/kid-moves.mjs` checks all of it.
- **Flying** (owner, 2026-12-27: "make sure they can still fly with thrusters"). A rig that can fly gets a third button, Fly:
  held, it takes off and climbs; let go, it rests a moment and floats down (`KidHelp.fly`). Go holds the height and flies on, up to
  35 mph. The higher it is the further it may wander (28 m at most); it climbs over ground, trees and walls in front, comes
  home as it sinks and is set down over the trail. The put-back and the push do not run in the air; held still there for
  14 s it is put back. On keys, Page Up is Fly.
- **Water** (owner, 2027-01-02: "allow you to go into the water"). In the places with no trail (the Playground, Lost Basin, the
  Kingdom, the town) a child who steers at water or holds Go goes in (`KidHelp._wet`, `_clear`); with nobody steering it keeps out.
  Animals swim as they do for a grown-up. Anything else is held up at about its belt, rides level, paddles along at 5 mph (10 with Go)
  and turns with the wheel (`_paddle`), and no engine drowns. This is the help's doing: for a grown-up a car stalls in deep
  water as before. Stuck in there, it is set down on the bank it went in from. A rig that flies may come down on the water.
  Trails are as they were: the crossings on the line, and no lake beside it. Check: `tests/kid-water.mjs`.
- **Controller** (owner, 2026-12-27: "you need to create kid controls for a controller"). A layout of its own (`kidPad` in
  `js/gamepad.js`, whatever the grown-up's layout is): either stick or the D-pad steers, either trigger or the lower button is Go, the
  top button flies, the other face buttons and the bumpers are the horn. A rig with moves has them on those, in order: B, X, right
  bumper, left bumper, top button, D-pad (`PAD` in `kid-ui.js`); the spare ones are the horn, or the first move. Kestrel: either trigger
  swings, X punches, B webs, and the lower button alone is Go. On a keyboard the moves are 1 to 9. No brake, no camera. The
  menu is one press of Options, Menu or +, as for a grown-up (owner, 2027-01-02; it had to be held 1.2 s), wherever the grown-up's layout
  has pause; a second press drives on. The screen's controls wear the pad's own signs and light up as they are
  pressed. It is a flag on that player's `Pads` (`pads.kid`, set by `Kid`), so in split screen one player can have it and the
  other not.
- **Button sizes.** On a phone on its side Go is 72 px (owner: "way too massive ... when you turn the phone sideways").

## Standing on what is drawn (owner, 2026-12-26: "cars are falling through the ground slightly on some of the maps")
Some surfaces are drawn above the ground the rig drives on, on purpose: a paved track's road is laid 7 cm over the
terrain so the two do not flicker, the Playground's oval 5 cm, and a city's pavements are drawn 17 cm over the street
while the ground under them is only 8 cm up (so a low car gets up the kerb) and not raised at all in the first metre
inside the kerb. A rig parked on a Boston pavement therefore stood 9 to 17 cm deep in the bricks.
- `World.shown(x, z, surf)` says how far the drawn surface stands over the ground at a spot. On a paved road it goes by
  the road's own strip (the line and `halfAt`, plus a kerb where there is one), not by the asphalt surface class, which
  runs on past the edges and through a whole town. In a city it looks the pavement up (`City.walkY`: every pavement
  triangle, found through an 8 m grid, `_walkIndex`). The Playground sets the same hook for its oval.
- `sync` in `js/rig-model.js` stands each wheel on that height and carries the body on the four: raised by their mean,
  leant by their differences, so a car with two wheels on the kerb leans as it would. A wheel comes up over about a
  third of a metre of travel; the body follows on time alone (`ride`), or it would tick up at every road edge taken at
  speed (`tests/models.mjs` measures that at 60 mph). This is drawing only: what the rig does is still worked out on the ground alone, so no
  grade, lap time or obstacle moves.
- Found on the way and fixed: the Freedom Trail's brick line hung 17 cm over the asphalt where it crosses a street;
  Salt Lake's long pavement strips stood up to 44 cm clear of a rise (now cut to 16 m like Boston's); the right-hand
  kerbs of every circuit faced down and were never drawn; a hotel's rooftop pool was laid on the road in Monaco's tunnel.
- `tests/stands-on.mjs` looks straight down at the scene beside the line of every paved map and checks the drawn
  surface against the ground plus `shown`, then parks a rig across an edge and checks each tyre's foot.
- Not covered: a pavement drawn more than 30 cm over the ground (a paved deck over a sunk road, one place in Boston) is
  left alone; rocks and water on trails are not looked at.

## Low, Medium and High (owner, 2026-12-27)
"Leave the low graphics the way they are ... turn the current high into the new medium, and then the new high, let's leave it grayed out for now until we're finished."
- **What each draws.** Low is unchanged. Medium is what High was: sharpness up to 2, 4096 shadows over 112 m, crease shading, true reflections, thick grass, trees in full out to 162 m. The lighter Medium of before is gone, so anything older in this file about "Medium" describes that one, and "High only" now means "not on Low".
- **In code** the test is `quality !== "low"` for all of that. `quality === "high"` is only for the new High.
- **High is open** since 2026-12-28 (`HIGH_READY` in `js/quality.js`), on the owner's word and before anyone had measured it on a gaming chip. Nobody is moved to it: it has to be picked, on any device. Its files (`textures/high/`, 33 MB) are fetched only then.
- **Older saves** (`settle`, once, marked `look: 2`): High becomes Medium with the sharpness it had settled at. Medium becomes the new Medium, except on a device whose picture was already down to about its smallest, on a tablet, and for split screen on a computer's small chip: the new Medium draws about twice the old one, so those go to Low.
- **New players** start on Medium; a tablet (touch, short side 700 or more) on Low.
- **Graphics chip.** On a computer, Settings names the chip the game runs on, and says how to change it when it is the small one in the processor. Chrome on Windows does not let a page choose (Chrome's own docs: it uses the adapter its other work is on, usually the integrated one). The game also says so once when it opens on Windows on a small chip (`_smallChip`), and Settings says what it is open in (`shellOf`).
- **Installed from the browser** ("Install Rig Hero" in Chrome or Edge), the game runs in the same browser program as a tab: same chip, same settings, nothing faster. The owner, 2027-01-01, found the installed one slower than the tab. Not reproduced: in an app window (`--app`) the menu loads as in a tab. Chrome's `force-high-performance-gpu` flag is being retired (Chromium 570641499), so the steps use Windows' own Graphics page.
- **A computer's first time** (`startOn` in `js/quality.js`): an older built-in chip, or none, starts on Low; the rest on Medium. What a player picked is never changed (owner, 2027-01-01: a friend's computer has no gaming card).
- **The Windows app** (`desktop/rig-hero/`, the owner's pick on 2027-01-01): Electron, a window on the live site, so always the newest game; offline through the site's own worker. Being a program of its own, it can ask Windows for the fastest chip the computer has: it writes the note Windows Settings' Graphics page writes (`GpuPreference=2`) before its drawing process starts, names no card, and leaves a choice made by hand alone. It is not signed, so Windows warns the first time. Its saves are its own, apart from Chrome's. The page sees `window.rigHeroApp` (`version`, `chips`: how many chips the computer has, 0 not known). `.github/workflows/rig-hero-windows.yml` builds the installer and runs `test.mjs` on a Windows machine that has no graphics card. **Not yet tried on a two-chip laptop.**
- **High, step 1: light** (target: an RTX 4060 laptop, 2880 x 1800).
  - `js/sun-cascade.js`: three sun shadow pictures, 60, 240 and 960 m across, each 4096. The second and third belong to lights that shine nothing; the shared lighting code (`THREE.ShaderChunk`) reads the finest picture that holds a spot when there are exactly three shadow-casting suns, and is unchanged otherwise. The wide two are drawn every second and fifth frame and move by whole dots, so edges do not crawl. Far trees throw shadows and plants receive them. A new shadow-casting directional light in a scene would break the count of three.
  - `js/ao.js`: shade where things meet, at half size, in place of Medium's crease shading.
  - `js/natural.js`: foliage and grass moved from emerald toward olive. More sun, a brighter exposure; less of both on pale ground (slickrock, desert, cities).
  - Cost over ten frames (`node tests/high.mjs t9`): 624 calls and 4.08 M triangles against Medium's 487 and 3.35 M. **Not yet run on a real graphics chip.**
- **High, step 2: ground and rock.** Medium and Low neither draw nor download any of it.
  - `textures/high/` (13.9 MB, built by `tools/rig-hero/ground-high.py`): 2048 px photos of the eight kinds of ground, each with its shape (slope and height, 1024 px), two whole cliff faces, and asphalt. The game starts on the Medium photos and changes over when all are in. The site's offline worker keeps them the first time they are used, and the phone copy leaves them out.
  - `js/ground-high.js`: the ground is traced through its height map out to 30 m, so stones stand proud, hide what is behind them and shade each other. The traced surface is never above the drawn one, so the tyres still stand on what the physics uses. Bare rock also wears a cliff face 13 to 16 m across. Farther off each photo is laid over itself turned and larger, so it does not repeat as a grid.
  - Where kinds of ground meet, `TerrainView._ease` spreads each kind over two metres and the shader (`HIGH_EDGE`) draws a ragged line through the spread. Looks only: grip still changes where the bake says.
  - `js/loose-stones.js`: up to 14 cm stones within 26 m of the rig on numbered trails, fixed by place. Looks only.
  - `roadLook`: circuits, mountain roads and towns get asphalt grain, stains, cracks and worn paint. Cities' open ground wears asphalt in place of soil.
- **High, step 3: trees and plants.** Medium and Low neither draw nor download any of it.
  - High builds layered jungle crowns, folded bananas, wet leaf litter and Scots pines with grey lower plates and orange upper bark. A separate 2048 px canvas shares the spray shader and measures its own coverage for colour and shadows. Tree placement still uses the original random sequence.
  - `js/trees-high.js` paints a second 2048 px sheet over several frames for aspen and birch, oak, bushes, ferns and fallen leaves or needles. Colour and depth share per-tile alpha thresholds measured from the painted mip levels. The spray tiles pack leaf slope into red and blue and brightness into green. Crown bends start above the lower trunk. Litter patches use a separate seed and skip uneven ground and the driving line. After looking at it: conifers whose scan had flat slabs for dead branches get a new round trunk along the scanned one's middle, with thin dead branches (`deadwood`); the painted sheet is read one size sharper and small sprays are as see-through as their leaves (`rhSpray`, `rhCover`), or crowns melt into sheets; one fern for both `Forest` and `Grass`; birches stay green. `node tools/rig-hero/tree-shot.mjs OUT [names]` takes the pictures. Against the trees before, one frame: t9 1,106 to 1,120 calls and 10.1 to 9.7 M triangles, t38 1,015 to 1,029 and 11.0 to 10.0 M.
  - `js/plants-high.js` and `textures/high/plants.bin`, `leaves*.webp`, `bark*.webp` (8 MB), built by `tools/rig-hero/plants-high.py` from Poly Haven's scanned trees. A scanned fir is four million triangles. The tool photographs real branches and leaf clumps (16 pictures, colour and facing), then stands each real branch back on its own simplified trunk as a curved card: 1,400 to 8,400 triangles near, 100 to 260 past 85 m times the reach.
  - They keep the old plants' places and heights, so what a rig hits and flies over is unchanged. The game starts with the usual plants and replants a square a frame once the files are in. Kinds with no scanned twin (yucca, cactus, palmetto, stone pine, snags, logs) keep their shape and wear the new pictures.
  - Into the shadow pictures goes the far shape, which sits behind the near one in the same buffers (`withThin`, `shadowFewNear`).
  - A picture drawn small averages thin needles away: `cut` in `plants.bin` holds, per picture and size, the see-through limit that keeps its outline as full.
  - Light passes through leaves from behind. Wind leans the plant, nods its branches and trembles their ends; `prefers-reduced-motion` stops it.
  - Grass reaches 46 m, worked out 26 rows a frame. On roads coloured by the satellite picture it grows wherever that picture is green, in its colour.
  - Trunks are thickened to the old ones' girth, since that is what a rig comes up against (`stout`).
  - Cost over ten frames (`node tests/high.mjs t9`): 606 calls and 7.1 M triangles against Medium's 458 and 3.35 M; the frame that draws all three shadow pictures has 13 M. **Not yet run on a real graphics chip.**
- **High, step 4: rigs up close** (`js/shine.js`; Medium and Low have none of it).
  - `Surround` draws the land round the rig into a 256-pixel cube, one side a frame, without the rig, its dust, the grass and the driving line. Every rig in the game mirrors that one cube, so another rig shows the land round yours. It replaces the studio probe in `rig-model.js` and the Jeep's own cube in `wrangler.js`.
  - `shine(material)` is put on from `Grime._patch`, once a material. Paint: metal flake under clear lacquer, reflections 1.9 times what lacquer really gives (a look choice). Glass: more mirror the flatter you look along it. The sun's glint is held down so a flat roof no longer burns out white.
  - `rhUnder` shades the ground and paved roads under your own rig, darkest at the tires. Other rigs do not have it.
  - Cost over ten frames: t9 723 calls and 7.6 M triangles (step 3: 606 and 7.1 M), k6 974 and 5.7 M. `?reflect=0` turns the cube and the finish off. **Not yet run on a real graphics chip.**
- **High, step 5: clouds, dust, water, street trees.** Medium and Low have none of it, and nothing more is downloaded.
  - Clouds (`js/clouds-high.js`): real volumes, marched through once into a 2048-pixel picture of the whole sky, one 128-pixel square a frame. The wind slides the picture along between redraws; every 30 s a fresh one fades in. `HEAPS` is how cloudy a clear day is, by country. The dome keeps its old clouds until the first picture is whole. `?clouds=512` makes the picture smaller (the test does).
  - Dust and spray (`js/dust-high.js`): the same `emit` calls, up to 2,400 at a time, drawn as lit volumes that thin out at the ground. Twice as many puffs, each about half as solid, hanging 1.7 times as long, so the rig stays in sight. Thrown water is torn sheets of drops.
  - Water (`js/water-high.js`): laid over the usual material. Depth is judged from how far in from the shore a spot is, not from the bed. Rings spread from tires standing in it.
  - Street trees (`scannedTrees` in `js/scenery.js`): Boston, Salt Lake City and Monaco wear the scanned oaks, pruned so boughs start above a rig's roof. Palms and stone pines keep their shape in the new pictures.
  - Cost: t9 729 calls and 7.6 M triangles over ten frames, as step 4; Boston 908 and 4.7 M. **Not yet run on a real graphics chip**: watch for a hitch every 30 s while the sky is redrawn.
- **High, step 6: motion and edges.** Medium and Low have none of it.
  - `js/between.js`: the driving still steps 60 times a second, but each picture shows the rigs part way between two steps, so they glide on a 120 Hz screen. Only what is drawn moves (`show` before `render`, `back` after). `tests/between.mjs`.
  - Motion blur (`RH_BLUR` in `js/post.js`): each spot is smeared along the way it crossed the picture since the last one, for a shutter of 1/110 s, so it looks the same at 60 and 120 pictures a second. Your own rig stays sharp. It replaces the streaked edges at speed, and is off for `prefers-reduced-motion`. `post.shut` holds the shutter for tests.
  - Leaf and grass edges are shared over the graphics chip's four samples a pixel (`alphaToCoverage`), and the edge smoothing phones use runs on top for wires and glints.
  - Dust thins out where it meets your rig (`uRigInv` in `js/dust-high.js`), so no puff is cut off along a door. `Surround`'s camera never stands exactly over a line of the ground's grid: on the arena's start it did, and the garbage it drew speckled the rig (`tests/high.mjs` looks for it).
  - `js/pace.js` still aims for 60 pictures a second on High and gives up sharpness, not detail, when it falls well short.
- **High, second round: light on its way to the eye** (`js/air-high.js`, laid over the picture by `RH_AIR` in `js/post.js`). Medium and Low have none of it.
  - Air: at half size, each line of sight is walked in 28 steps out to 320 m and asks the sun's three shadow pictures whether light reaches it, so beams stand between trees. Out in the open it is held to a third, where it would only be a veil. At night the headlight and light-bar cones show instead.
  - Bounce: at half size, light from what stands next to a surface, strongest in the shade.
  - Eye: 64 looks at the picture set the exposure, 0.72 to 1.4 (1.08 at night), followed over about a second. The glow round bright things spreads in three sizes.
  - The dial (`rich` in `js/pace.js`, 0 to 3, saved as `settings.rich`; starts at 1): 1 turns air and bounce on; 2 and 3 take full trees from 85 m to 149 and 204 m and grass from 46 m to 66 and 90 m (`RICH_TREES`, `RICH_GRASS` in `js/game.js`). It goes up while there is room and is given up before any sharpness is.
- **High, ChatGPT's trail pass** (`astra/high-trail-detail`, 2026-12-28; numbered trails only). Boulders wear the cliff scans from three sides (`boulderDetail` in `js/ground-high.js`; granite toned from white to pale grey); a finer exposure of the ground close to (`HIGH_GRAIN`) and a bent repeat (`rhBend`); shade baked into crowns and flared trunks (`shapeTree`), bark moved per tree; grass and ferns in drifts. Draw calls and triangles stay about level.
- **The High test copy.** `HIGH=1 node tools/rig-hero/artifact.mjs <dir>` keeps the High pictures and opens High (`window.RH_HIGH`); a computer starts on it. `ONLY=t9,k6` leaves the other places out. It is its own private artifact, never published over the phone copy. Settings there also shows "Frame rate" (also on a phone): pictures a second, picture size, sharpness and the dial, as `?high=1` does.
- **High in every place** (owner, 2027-01-01: "make sure the city and wherever else, demolition pit, I want it to look pretty good"). The scanned ground had only ever been on for the numbered trails. `photoGround` (`js/terrain-view.js`) now turns it on for every place except the dunes, the cities and circuits in a town, which have their own. Medium and Low are untouched.
  - **Made things** (`js/made-high.js`): `madeLook(material, { layer, ... })` dresses any standard material with one of eight photographed surfaces, laid by place from three sides: painted steel, ribbed steel, tread plate, floor slab, cast concrete, cut blocks, dark crag, planks (`MADE`), or with the ground's own photos (`GROUND`, needs `view`). All materials share one picture sheet, counted and let go of with the last of them: about 45 MB on a computer, a quarter of that each way on a phone (3 MB). Files: `textures/high/made.webp` and `made-shape.jpg`, built by `tools/rig-hero/made-high.py` from eight Poly Haven textures (CC0).
  - **Demolition** (`js/derby-yard.js`, `js/arena.js`, `js/yard-high.js`): the pit's floor, ramps and banks are the same dirt, clay a shade darker so it no longer glares; containers have real ribs, rust and dirt up their sides; the crowd's brightest shirts are toned down and each person's varies. The lake has deep cracked ice, drifts and scanned firs; the roof stands in a town with streets; the volcano has crusted lava; the quarry cut rock; the carrier a worn deck, tie-downs and jets. On every level two of the roof's lamp posts moved, as one stood in the camera at the start.
  - **Heists** (`js/room-high.js`, on a computer only): the lamps throw shadows, walls, wood and metal are dressed, and the bank's and museum's floors mirror the room. The hideout is dressed too.
  - **Cities**: asphalt is grey and not coal black, the shade between buildings is lifted, and a hall's long blank wall has panels, fins, louvres and rain marks.
  - The Kingdom, Painted Gap and the circuits' tunnels and bridges have the grain of stone and concrete (a computer only).
  - **On a phone** High takes the photographed ground, which it already had loaded, and the small sheet in the arenas. The rooms, hideout and towns stay as they were there.
- Checks: `node tests/quality.mjs`, `node tests/high.mjs <trail>`. Against the version before, the new Medium has the old High's exact draw calls and triangles on t34, t9 and k1, and Low its own on t34.

### A phone's own Medium and High (owner, 2027-01-02)
"My phone was running really slow on medium, let's make medium the new high for phones ... what are the biggest costs for graphics that don't add much to the experience that we can remove to make medium run better but not be very compromised". It was on a trail.
- **On a touch device** (`POCKET`) Settings offers Low, Medium and High, and they are `low`, `lite` and `medium` in code (`PHONE_GRAPHICS`, `graphicsFor`, `graphicsName` in `js/quality.js`). So a phone's High is a computer's Medium, unchanged, and a computer's High is no longer offered there (`?high=1` still opens it). Computers keep the three they had, and Low is unchanged everywhere.
- **Older saves** (`look: 3`, once): a phone on Medium stays on "Medium", so it gets the lighter one without doing anything; one on High gets the new High.
- **RULE**: `lite` passes every `!== "low"` test. Anything that costs a lot and shows little goes on `=== "medium"` (or is smaller where `lite`).
- **What costs the most**, found by switching parts off one at a time at a phone's size (software drawing, so shares and not times): in the woods the shadows, 70% of the Rubicon's frame, nearly all of it leaves drawn into a 4096-dot picture; then sharpness (30% on Hell's Revenge from 2 to 1.5). Crease shading and edge smoothing are 2 to 4% each, grass next to nothing.
- **What lite leaves out**: trees throw the shadow of their far shape (`withThin` in `js/thin.js`, `shadowFewThin`); the shadow picture is 2048 dots over 88 m, not 4096 over 112 (16 MB, not 64); sharpness 1.6, not 2; no crease shading; no mirrored view in mud and rain (pools and lakes keep theirs: without it the water is a white sheet); the Jeep's own live mirror picture; trees in full to 98 m, not 162; 1 m ground to 105 m, not 131. Every tree stands where it does on High: a rig comes up against them.
- Frame time in the headless browser at 393x852, a phone's High to its Medium:

| Place | Draw time, ms | Triangles, M | Draw calls |
| --- | --- | --- | --- |
| Rubicon (t8), 400 m in | 3,711 to 1,149 | 2.66 to 1.56 | 405 to 352 |
| Amazon road (k10), 600 m in | 5,460 to 1,811 | 3.32 to 2.60 | 495 to 462 |
| The lake on t9 | 3,247 to 1,208 | 2.28 to 1.46 | 374 to 337 |
| Hell's Revenge (t34), the start | 1,456 to 821 | 1.18 to 1.11 | 250 to 253 |
| Salt Lake City (k20), the start | 1,493 to 1,054 | 2.15 to 1.94 | 525 to 515 |

- No recent update made trails slower: t34 and t8 had the same calls and triangles, and no more draw time, as on 2026-12-29. What did was the change of 2026-12-28, when the old High became Medium and phones on Medium went up with it.
- **Not run on a real phone.** If it is still slow there: the rig (about 110 calls, drawn twice) and the near ground are next.

## High: buildings and people

Use `?high=1` and select High. The default gate in `quality.js` is unchanged. The new branches in `city.js` and `arena.js` run only on High. The spotter reads the same High flag the game sets on `NATURAL` before building the scene and excludes k30.

- `js/buildings-high.js` gives each wall a right-facing metre grid. The fragment shader intersects a 10–25 cm reveal and a second box beyond the glass, with room finishes, partial blinds, shop displays and night lighting. Reveal depth fades between 30 and 100 m. The glass samples the existing rig cubemap, so its viewpoint is approximate and reflections need the usual reflection setting. Shop lettering comes from a local canvas.
- Trim, projecting awnings, ladders, rails, rooftop plant and pavement furniture use boxes instanced in 64 m cells. Cells leave the scene at 175 m from their centres. No new collision segments or changes to the surveyed outline. The placement pass checks road segments, kerb outlines, pavement triangles, buildings and the existing solid grid. It skips the Freedom Trail line. Furniture and pedestrian positions are decorative. Walkers turn back along short checked stretches and people disappear immediately beside the rig.
- `js/people-high.js` builds ten figures (427–451 triangles), with shared poses and an atlas projected from their triangles. The stands use up to 140 close instances per design within 32 m of the rig, then flat pictures. Scoring drives the visual cheer even if sound is muted. In the stands they wear bright shirts and their normals lean up (`lift`), so the lights above reach them; without it the stands went nearly black. The spotter uses separate shoulder pivots for the same six signals. Reduced motion at entry freezes walking, cheering, sway and the repeated signal wave. Direction cues still follow the driving state. City and arena teardown releases instance buffers along with the place's textures, materials and geometries.
- Five WebP files in `textures/high/` total 11,742,506 bytes. Each has a 2048 × 2048 diffuse photo in RGB and the corresponding 2K displacement in alpha. Both inputs were checked against the Poly Haven file manifest before conversion. No external models or runtime asset services.

| Surface | Poly Haven source (diffuse and displacement) | Licence |
| --- | --- | --- |
| Brick | [Red Brick](https://polyhaven.com/a/red_brick) | [CC0](https://polyhaven.com/license) |
| Limestone | [Medieval Blocks 05](https://polyhaven.com/a/medieval_blocks_05) | [CC0](https://polyhaven.com/license) |
| Concrete | [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) | [CC0](https://polyhaven.com/license) |
| Granite | [Granite Tile](https://polyhaven.com/a/granite_tile) | [CC0](https://polyhaven.com/license) |
| Pavement | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) | [CC0](https://polyhaven.com/license) |

### Cost and checks

Chromium with SwiftShader, starting at `8e61b3e`. The High rows use the ten-frame average printed by `node tests/high.mjs` at 640 × 360 including the extra passes. Triangle differences use the printed rounded values. These are starting views. Boston also measured 930 calls and 4.79 M triangles in an earlier pass, so the small call difference should be treated as run variation. The measurements do not bound every view.

| High | Base calls | New calls | Change | Base triangles | New triangles | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Boston k21 | 910 | 909 | −1 | 4.65 M | 4.72 M | +0.07 M |
| Salt Lake City k20 | 1,182 | 1,306 | +124 | 6.07 M | 6.26 M | +0.19 M |
| Arena k4 | 669 | 689 | +20 | 2.69 M | 3.68 M | +0.99 M |

For the exact Low and Medium comparison, both checkouts ran the same seeded Wrangler start at 640 × 360, five fixed ticks, a warm-up draw and one counted render with the animation loop stopped. Each entry below was identical before and after.

| Place | Low calls | Low triangles | Medium calls | Medium triangles |
| --- | ---: | ---: | ---: | ---: |
| Boston | 478 | 1,341,961 | 612 | 2,364,903 |
| Salt Lake City | 736 | 1,464,425 | 881 | 2,731,157 |
| Arena | 240 | 494,383 | 433 | 1,294,412 |

Reviewed 1920 × 1080 renders of both city starts, shop streets, close fronts, skylines and the arena floor in day and night light. The camera and rig were staged for the detail shots. The arena views use noon and its default stadium lighting. No RTX 4060 was available to check 2880 × 1800, 60 fps or GPU memory. The street view uses the existing reflection probe and distant pedestrians and hardware have a finite draw range.

Quality, arena, stands-on and night passed. At the default 1280 × 620, split-screen missed the remote-position tolerance, then timed out at the finish and could not find the result or exit button. Both the base and this branch did that when run alone. The same test passed at `VIEW=960x600` on this branch.

The Node stubs in city-race and city-convoy both lack the `document.fonts.load` used by the existing signs module. With a temporary font stub outside the repository, city-race passed. City-convoy reported the Boston Grave Digger time off route failure. The same test with the same stub on the base commit produced byte-identical output. No gameplay code or test thresholds were adjusted.

## Keeping it smooth (owner, 2026-12-24: "make sure this isn't laggy ... like a production game")

What a frame costs is measured with `node client/games/rig-hero/tests/perf.mjs t34,t38,k1 medium 393 852 3` (draw calls,
triangles, memory, script time, and what each part of the scene adds). Headless Chrome draws in software here, so its
drawing times say nothing about a phone's graphics chip: go by draw calls, triangles and script time, and try the real
device. A phone's browser pays for every draw call, so a change that saves triangles by adding calls is not a clear win.

- `js/pace.js` watches real frame times and, when a device cannot hold 60 a second, gives the canvas fewer pixels
  (`app.resScale`, read by `app.fit()`), down to 0.55 of its size (0.7 on Low), then tries the full size again now and
  then. If the smallest picture is no faster, pixels are not the limit (Low Power Mode caps the screen at 30; a slow
  processor) and the full picture goes back. Where a device settled is kept in `settings.pace` for the next drive.
  `node client/games/rig-hero/tests/pace.mjs` runs it against made-up devices. The HUD is page elements and stays sharp.
- Trail data is unpacked by two workers (`js/decode-worker.js`, handed out by `js/work.js`): the files are read, the tiles of a
  pack cut out and, on pavement and bare sand, evened out there (`js/unpack.js`), and the ground's and leaves' photos turned
  into pixels. Without a worker (Node, a page that may not start one, one that fails or does not answer in 10 s) the page
  does the same work itself, the tiles a few milliseconds at a time.
- The mirrored picture in pools and wet ground (`js/reflect.js`) is the whole scene drawn again. It is drawn every other
  frame: the one between uses the last, found by the matrix it was drawn with, unless the view jumped or swung over a degree.
  On the Amazon road (wet all the way) that is a fifth fewer draw calls over a drive.
- Ground (`js/terrain-view.js`): the sheet to the horizon is drawn as 4 by 4 pieces so the ones out of view are skipped
  (`_pieces`; the pieces share one set of points). Lowering the 16 m sheet under detailed ground (`_depress`) works a
  point out once and leaves it alone once it is settled. The picture's colours come from a table (`linT`).
- Trees (`Forest` in `js/scenery.js`): every plant mesh has a bounding ball, so a square of forest out of view is not
  drawn. A tree wears its full shape by its own distance from the rig (`FULL_TREE` times the quality's reach), not by the
  square it stands in: each square's meshes keep their lists in order of distance (`_order`) and draw the front of them.
  Only the trees near enough to fall in the sun's shadow box go into the shadow picture (`shadowFew`). Squares beyond
  the full shapes are drawn one mesh per kind of tree (all oaks in the first oak's cheap shape), a third of the calls.
- The HUD's read-outs drop a write that changes nothing (`js/hud-lean.js`), and the canvas is measured when its size
  changes, not every frame: together the page no longer lays itself out again on every frame.

Still to do, largest first: the rig model is about 110 draw calls and is drawn twice (once for shadows); near ground is
up to a million triangles mid-trail; trail data is never let go of, so a 45 km trail ends up holding about 100 MB.

### Memory (owner, 2026-12-28: "when it first rendered the first time, it crashed. Brought me back to the intro")

A phone closes and reopens a page that holds too much, and it comes back at the start screen. The biggest derby (five armed rivals) was
the last straw, not the cause: every drive on every map left the sun's shadow picture behind, so three or four drives without a reload
filled the phone. Counted on Medium at a phone's size, in a headless browser (what is asked for, not what a real chip rounds it up to):

| Graphics memory, MB | Before | Now |
| --- | --- | --- |
| The biggest pit, first thing | 276 | 214 |
| The same pit straight after | 417 | 218 |
| Left behind by each drive, any map | 137 | 0 to 1 |

- `sky.dispose` lets go of the sun and its shadow, and of the sky's reflection whole (disposing a render target's texture frees nothing).
- **The rigs of one drive share the studio probe** (`shareKit` in `js/rig-model.js`, `game.kit`): one, not one a rig. Every `loadRig` for a drive passes `kit`.
- On Medium the shadow picture sorts by a 16-bit depth: 32 MB less, and at most 2 of 255 steps of colour different anywhere.
- The menus (owner, 2027-01-01: "I was just in the menu going between the different tabs ... and it crashed on me twice"). Each round of the
  four tabs left the old camp behind, whole: three.js has every shared texture (the leaves, the glow) remember each renderer that drew it, and a
  renderer holds its canvas and its scene. Now `js/easel.js` lends the menus their drawing surfaces: `borrow()`, `sweep()` first in `dispose`,
  `giveBack()` last, and `shrink()` while a picture is kept out of sight (a phone's full screen is 45 MB). Two rounds with music and eight quick
  taps: 306 to 308 MB, three surfaces made in all. Before: 371 to 428 MB in three rounds, 23 made. None of it was measured on a real phone.
- RULE: a menu picture never makes its own `THREE.WebGLRenderer`. Check: `node tests/menu-memory.mjs`.
- The heist's planning table kept every city it had shown (Matt, 2027-01-01: "I had the app crash again while flipping through different cities"): the painted ground, the windows, the lights and the city's own data. At a phone's size on Medium: 135 MB when opened, 351 after all six cities, 535 after twelve. Now only the city on the table is held: 122 when opened and the same after two rounds, 209 at most (New York). The old city is let go before the next is fetched, so the two are never there together. Trail map, pit wall and fight posters were measured the same way and stay level (126, 123, 105 MB).
- RULE: whatever is made for one city, track or poster is let go when the next is shown, its textures too (three.js does not free a material's textures with it). Check: `node tests/table-memory.mjs` and `node tests/flip-memory.mjs`. Not tried on a real phone.
- Dispose a render target, not its `.texture`: that frees nothing.
- When it is closed all the same (`js/black-box.js`; check: `node tests/black-box.mjs`): the game notes what it is doing and marks the note when it
  is left the ordinary way. A note without the mark at the next opening means it was closed by itself. A plain drive is then offered again where it
  was (written down every 5 s; not races, heists, derbies, the arena, jobs or rooms), a phone or tablet runs lighter for a day (no menu picture
  kept, the drive drawn at 1.5 instead of 2), a second time in a day offers Low, and Settings, Picture lists the last ones to copy. If the graphics
  chip lets go of a drive's picture, the trail is built again in place; a drive that fails 60 pictures in a row asks instead of standing frozen.
- RULE: `node tests/memory.mjs` after adding anything that makes a picture, a light with a shadow or a render target. `LIST=1` names what is held.
- High is for computers: its pit holds 700 MB, and its rock and ground pictures (145 MB) are kept from drive to drive on purpose. They do not add up.
- High on a phone or tablet (owner, 2026-12-29: "High keeps crashing the website at least on my phone", as soon as a trail had
  loaded, or on switching to High mid-drive). It held 1,518 MB on the Amazon road against 514 on Medium. `POCKET` in
  `js/quality.js` (a touch screen; `?pocket=1` or `0` tries either) halves the width of the shadow, ground, leaf, cloud and
  city wall pictures and lets go of the page's own copy once the chip has a picture (`letGo`): 718 MB there, Salt Lake City
  812. A computer's High is as it was. RULE: anything new on High needs a `POCKET` size if it is over 1024 px, and `letGo`.
  A drive on High there leaves a note until it has run 25 seconds; if the game opens and finds the note, the page was
  closed, so Graphics goes back to Medium and says so (`Trial`). Never tried on a real phone. Check: `tests/phone-high.mjs`.
- Not seen on a real phone. If a page is still closed, next: the shadow picture itself (64 MB since 2027-01-01), and the ground's two photo sets (21 MB).

### Loading a trail (owner, 2026-12-26: "it takes a long time for maps to load")
- A trail's files are asked for together (`read.ahead` in `js/game.js`): far ground, mid sheets, the ground round the
  start, the picture and the city, where each step of the load used to fetch its own and wait.
- The rig's model starts with the load, not after the map is read; model, decoder and studio probe are fetched side by
  side and kept in memory (`file` in `js/rig-model.js`), and the menus ask for the chosen rig's ahead of time (`warmRig`).
- Measured from the menu in the headless browser on a 20 Mbit/s link with 80 ms delay and a CPU slowed three times:
  forest trail 4.4 to 2.9 s (again in the same visit: 3.4 to 2.1 s), Pikes Peak 5.3 to 3.9 s, Salt Lake City 6.6 to 5.4 s.
- **Shaders are asked for together, before the loading screen goes** (`_ask` and `_shaders` in `js/game.js`, 2027-01-01). The first
  picture used to ask for its 35 to 45 one at a time and wait for each. An earlier try built each twice; they must be asked for as
  they will be drawn: into the finishing pass's picture (`post.rt`), and with the dirt already on the rigs' paint (`grime._scan`).
  RULE: a new material that changes itself on its first frame has to do that before `_ask`. Check: `tests/ready.mjs`.
- The website's trail files are packed by `tools/rig-hero/grid.mjs` (the phone copy's way, to the bit the same): 169 MB became
  116. The names stay `.png`; the reader is added to the built copy only. It adds about a minute and a half to the site's build.
- Built site, 20 Mbit/s, 80 ms, CPU slowed three times, menu to driving (headless browser, 2027-01-01): Rubicon 5.2 to 4.2 s,
  Salt Lake City 8.1 to 6.1 s, Amazon 4.5 to 4.2 s; the longest freeze as the drive opens 158 to 310 ms before, 76 to 94 after.
  Not measured on a real phone, where building shaders takes a larger share.
- Left, largest first: building the ground round the start (`_grid`, `_buildNear`), a city's pavements (`_walks`), drawing the signs.

### Opening the game (owner, 2026-12-28: "when you first open the game ... sometimes that takes awhile")
- The screen used to stay blank until 93 script files were there, each found only once the one before it had been read.
  `tools/rig-hero/pack.mjs` makes them one (esbuild) in the website and the phone copy. The source runs unpacked, as before.
- `index.html` shows something before the script: the title the first time, and after that the home screen as it was left
  (`App.home` keeps its markup under `rig-hero-home`). A key tapped on it is remembered and pressed when the game can answer.
- The site's offline worker waits at most 2 s for its list of files (was 3.5 s), then opens what is saved on the device.
- Measured on an 8 Mbit/s link with 60 ms delay and a CPU slowed three times: something to see after 0.27 s (was 1.6 to
  1.8 s), the home screen usable the first time after 1.1 s (was 1.6 to 1.8 s) and shown at 0.23 s on later openings.
- Check: `node client/games/rig-hero/tests/open.mjs`. Not measured on a real phone.

### The opening (`index.html`, `css/camp.css`; owner, 2026-12-28)
- He wanted something to look at "while you load the main menu", then: "a dark garage with the silhouette of the Wrangler 392 with a really
  cool looking start button, and you push the start button and then you hear the V8 crackle to life with some backfires or whatever, and the
  garage lights come on, and the headlights ... Maybe get some exhaust, lit up". The line is his too: "Your warranty ends here."
- **The button is there before any script and waits for ever.** The press is also what lets an iPhone make sound, so it is always asked
  for, also where a browser would not need it. A press anywhere, a key or a controller button counts (a controller cannot open the sound).
- From the press, in seconds: starter .08, catch .85, backfires .98 1.3 1.86, headlights 2.06, tubes 2.75, light bar and name 3.4, off to the
  camp at 5. **The times are in three places** and must agree: `css/camp.css`, `tools/rig-hero/menu-sound/opening.py`, `LOOP`/`ROAR` in `index.html`.
- It leaves when the camp is there (`RH_OPENING.ready`, called in `js/home.js`), idling on until then, or after 14 s without one. A tap
  or key while it runs ends it once there is a home screen, and presses nothing behind it (the menu is `inert`).
- **What is got ready behind the button**, in this order (`js/home.js`, `start`): the camp and the friend's rig, the garage with the player's
  rig in it (`_shopReady`; not on Low or under 4 GB, for the memory), the files of the trail on the Drive button (`trailAhead`: into the
  browser's cache only). First garage visit in software drawing: 5.9 s before, 2.9 s with it ready; the longest freeze 2.3 s before, 0.6 s now.
  The camp stands still meanwhile (`held`), and the friend drives up as the view opens (`hold`; owner: "I like to see it drive up").
- **Only opacity and transform move**, so the browser can go on drawing it while the page builds the camp. Keep it so. Never more than
  three full flashes in a second. Reduced motion: no flashes or smoke, the lit picture and a fade.
- Not for a link to a room or a trail, nor a split screen's halves. The checks (`?hook=1`) go without it unless they add `&opening=1`.
- The picture is `art/opening.webp` (285 KB, five lights one above the other), made by `node tools/rig-hero/opening-shot.mjs` from the
  game's own Wrangler standing in the Garage's own workshop. In the phone copy it goes inside `index.html`.
- Its sound is `sounds/opening.m4a`, made by `menu-sound/opening.py`: the start, an idle that loops, the roar of leaving, one after the other in
  one file. Pressed before the game has loaded, the page makes the sound card and leaves it in `window.RH_CARD` for `Sound.open`.
- Checks: `tests/opening.mjs`, `tests/menu-music.mjs`. Not seen or heard on a real phone.

### Menu music (`js/music.js`; owner, 2026-12-28: "some just nice trail music playing in the main menu too. Some Outwood type instrumental music")
- `sounds/trail.m4a`, written for the game by `tools/rig-hero/menu-sound/theme.py`: two minutes, six parts of eight bars (guitar asks, guitar
  answers, banjo, a lone whistler, whistle and guitar, everybody). Owner, 2026-12-28, of the first version (`outlaw` in `tune.py`): "I like
  the tune, just make it sound better, and maybe add a banjo portion and then a whistling portion". The melody is that one, note for note.
  `theme.py` prints `LOOP` for `js/music.js`; if the loudness changes, so must `LOUD`. `tune.py` holds two more tunes.
- **Racing and demolition have three tunes each** (owner, 2026-12-31: the camp's tune "seems like weird music for racing or for demolition";
  2027-01-01: "have racing and demolition rotate around it's three options but crawling will just keep the one"): `sounds/menu-*.m4a`,
  Getaway, Night Grid and Hot Lap, and Junkyard Stomp, Crusher and Crooked Fair, about a minute each, written by
  `tools/rig-hero/menu-sound/bands.py`. One plays through, then the next, on the beat; every visit begins with the one after the last, and
  the first of a session is picked at random. A new tune: its file, its `LOOP` (bands.py prints it) and its name in `TUNES`.
- **Heist has three too** (owner, 2027-01-01: "does the heist menu have a main theme yet?", and of the demos "Push those live"): Inside Job
  (sneaky jazz), The Vault (a ticking clock) and Hot Money (funk and a flute), written by `tools/rig-hero/menu-sound/heist.py`, 64 to 73 seconds.
- **The change from one menu to another** (owner: "some clever transitions"; the kind was the thread's pick) is the sound of the place:
  start lights and a launch, a crash that cuts the old tune dead, a safe coming open for heist, an engine dying and a whistle. All four are in `menu-changes.m4a`
  (bands.py `changes`, heist.py `event`; laid in one file at the seconds in `CHANGE`). `App.goTo` sends `rh-place`; the old tune plays on until the new one is down, 2.5 s at most.
- A tune is fetched only when its menu opens, and only the one that plays is kept, with the next one for its last 15 seconds.
- Music plays in every menu, fades out for a drive and gives its memory back (24 MB for the camp's, 11 to 15 for the others, decoded at
  24 kHz), and goes on where it was if the player is back in the same menu within 90 seconds. Settings, Menu music: On, Quiet, Off. Not in a
  split screen, nor while voice chat is on. It goes through `Sound.gate`, so leaving the game stops it. Check: `tests/menu-music.mjs`.

### Low graphics is the bare minimum (owner, 2026-12-26)
The owner's iPad lagged on every setting, Low included: "if we change the graphics to low, I'm okay with you giving
it the old rendering of trees ... baseline, bare minimum renderings ... Even potentially older renderings of the rigs
... But that's only when you turn the graphics to low. Leave the medium and high how they are." So Low now draws:
- **Plain ground** (`_bareMaterial` in `js/terrain-view.js`): the tiles' own colours, one read of grain, the hills'
  shade, tyre tracks, falling snow, rain and the dark under the rig. No photos, bumps, shine or puddles. 1 m ground only
  on the squares round the rig, and the sheets beyond at a point every 32 m, not 16.
- **Solid trees** (`barePlant`, `Forest._addBare` in `js/scenery.js`): a trunk and a cone or a faceted ball, a mound for
  a shrub, sized and coloured from the cheap shape they replace; one mesh a square, no ground cover, no wind. The trunks
  the rig hits are placed exactly as before. Cities get the same plain tree (`cityTrees(time, true)`).
- **A cloudless sky** and **round dust puffs** (the `RH_PLAIN` define in each shader), 200 puffs at most.
- **The lighter rig model** (`-far.glb`) at any distance (`choose` in `js/wrangler.js`): 67,000 triangles, not 192,000.
- The frame-rate keeper may shrink the picture to half size on Low (it was 0.7).

Measured in the headless browser at iPad size (1366x1024), old Low to new Low, at the start line: software drawing time
per frame 586 to 176 ms on Hell's Revenge, 889 to 216 ms in the forest, 662 to 226 ms on the Nürburgring, 743 to 255 ms in
Salt Lake City; triangles 0.69 M to 0.34 M, 1.38 M to 0.55 M, 0.96 M to 0.65 M, 1.46 M to 1.05 M. Medium draws exactly
what it did. **Not measured on a real iPad.** Still heavy on Low: the cities (about 680 draw calls, mostly buildings and
street furniture in small batches) and the rig's 89 separate parts.


## The rigs' real numbers

`js/rigs.js` holds a `SPEC` table with each rig's published ground clearance, approach, breakover and departure
angles, horsepower, torque and curb weight, with the source beside each row. Breakover angles marked "est" were not
published and are worked out from the wheelbase. The driving model uses them directly: weight and power come from the
table, the low point of each bumper sits on the approach or departure line off the tyre, the belly sits on the
breakover lines, and the axles sit at the ground clearance (`physics.js`, "Heights above level ground"). `tests/mechanics.mjs`
checks that a 36 degree face stops a GX 550's bumper and not a Wrangler's, and that a 34 cm ridge touches a Land
Cruiser 80's belly and not a Hummer EV's. Changing a number in `SPEC` is the owner's call.

## Split screen (`js/split.js`; owner, 2026-12-27: "a split screen with true 2 drivers with a controller each")

Two drivers on one laptop, a controller each. It is under Friends in all three menus (owner, 2027-01-01: "Have it under Play with Friends"; a phone shows the key with the reason it cannot run), and says "Two controllers
connected" when it sees two. The browser only shows a page a controller once a button on it has been pressed.
- **Each half is a whole game.** The page opens itself twice in frames (`?seat=1`, `?seat=2`), so each driver has their
  own rig, Garage, camera, dashboard, rig wheel, pause, recovery and prompts, and the ground loads round each of them
  however far apart they are. One-driver play runs the code it always did: what a half needs is behind `app.seat`.
- **Joining.** The first button pressed takes player 1, the next controller player 2 (`SeatPads`). Swap sides trades them.
  Either controller works the shared menus; each works its own half's Garage. A half that is ready waits for the other.
- **Kid controls for one player.** A key on each player's card. The setting is that half's alone.
  A child held up behind the other player's parked rig waits, then is past it by itself in 6 to 15 s (measured on t17,
  t34 and k6): Kid controls' own rule for being stuck.
- **The link** (`LocalNet`) has the same face as the online room's `Net`, so what friends can do online works here:
  strap, Jump to, a race between the two. It hands over in memory every frame, with none of the online delay.
- **Two rigs that touch** are worked out once, by the first half, on both real rigs (`peerVeh`), so the push is shared by
  weight. Online, each side moves only its own rig.
- **Start.** Player 2 is set down a rig's length clear of player 1 (11 m ahead, or behind where the start is a line;
  beside on the drag strip and in the arena).
- **A controller that drops out** pauses that half only, and says how to come back: a button on the same controller or on
  another one. The other driver keeps driving. Two controllers of one make look the same to a browser, so if both drop out
  they can come back the wrong way round: Swap controllers, in either pause menu, trades them. A pause is also one half's alone.
- **Saves.** `rig-hero-split-1` and `-2` in `localStorage` keep each half's rig, gear and controller settings. The owner's
  own save is untouched: split drives add no times, logbook entries or conquered obstacles to it.
- **Screen**: side by side, or one above the other. **Graphics** is set apart (Medium to begin with), since the trail is
  drawn twice. Time of day, weather, units and sound follow the main Settings; units or sound changed in one half's pause
  menu change in the main Settings and in the other half too (`Seat.keep`). Each half uses the tablet layout.
- **Sound** needs one click or key on the page, as in the one-driver game (a browser's rule; a controller's button is not
  known to count). A click lands in one half only, so the page lets both halves' sound go once any part of it has had one
  (`Split._hear`). Played with controllers alone on a page never clicked, there is no sound until someone clicks.
- **Cost** (`split-perf.mjs t34 1440x760`, Medium): the pixels are the same as one driver's, draw calls 658 against 261
  with both rigs in both views (498 with the other rig out of sight), triangles 2.5 million against 1.1, script 0.7 ms
  against 0.4, memory 187 MB against 88. The two halves share one
  download of each trail file. Measured in a headless browser: **not tried on a real graphics chip, or with real
  controllers**.
- **Not covered**: phones (under 600 px), and the claude.ai phone copy, which hide it; the computer's convoy
  rig (each player's convoy is the other player).

### One player on the keyboard, recovery jobs together, computer rivals (owner, 2026-12-28: "Go ahead and do all of them")

The split screen menu has a "What to do" row: Just drive, Recovery jobs, Race rivals. The last two are for "Just us": in a
room they are not offered, and nothing of them goes through the room server. Check: `tests/split-modes.mjs`
(parts `keys`, `jobs`, `race`; `SHOTS=dir` saves pictures).
- **The keyboard** (`SeatPads.takeKeys`). "Play on the keyboard" on a player's card, or "Use the keyboard" where a controller
  has dropped out. It drives that half only, wherever the browser's focus is (`Split._listen`); the other half still needs a
  controller. The driving keys are the one-driver game's; the arrows and Enter work the menus; Space hooks the winch
  straight ahead while aiming. A second controller's button takes the seat over from the keyboard.
- **A place in the menu for each half** (`PadUI._at`): a browser keeps one focus for the whole page, so each half remembers its own.
- **Jobs together** (`Jobs.pair`, shared `split.crew`): one list of stuck rigs and one score. The rig is worked out once,
  by the first half, and shown in the second. Each player can put a line on it (`strap`, `strap2`), and the two pulls add up. The next
  rig waits until a player has left the last one. A player who is paused holds nobody up, and the results say who pulled what.
- **Rivals** (`Race.pair`, shared `split.heat`): one to three, with the ordinary race's levels and lengths. The first half
  drives them, the second draws the same rigs. One set of lights, one clock and one order; a pause stops only that player's rig.
  `Race._clear` moves player 2 off a grid spot that overlaps (a narrow trailhead has no room for two lanes).
- **Not covered**: rivals or jobs with friends online; city traffic is separate in each half; real controllers.

### Friends online: two computers, four drivers (owner, 2026-12-27: "you have 2 computers, both on split screen, a total of 4 players")

On the split screen's own menu: Just us, Host a room, or Join a room (the code can be put in from a controller).
- **Each driver has their own seat in the room** (`RoomNet` in `js/split.js`, one `Net` a half), so the room server needs
  nothing special: its limit of four drivers is two split screens, or one split screen and up to two friends who drive alone. A
  room with one seat left says so to a split screen.
- **The two on one computer still use the direct link.** What the room repeats about them is dropped (`names`). A rig
  report goes to the room 15 times a second, and to the other half every frame. `RemoteRig.near` tells the two kinds apart.
- **Names** are the name typed there and P1 or P2 ("Ann P1").
- **Start.** `slot` (the order the seats were taken) gives each rig its own place: 11 m apart on a trail, lanes on the drag
  strip, 9 m aside in the arena. A pair that joins a run under way is set down behind whoever is in front.
- **Jump to** goes to the nearest driver who is not right beside you, or it would always be the other half.
- **A dropped connection** leaves the two halves driving together, and takes both seats again when it is back. A full room
  usually holds this computer's own old seats for a while, so `Net` asks again every 5 s for 70 s. This helps a driver alone too.
- **Cost**: with all four rigs in view on both halves, 1469 draw calls a frame at Medium on t34 (two rigs: 658).
- **Not covered**: more than four drivers, and a real
  network: tried with two browsers and the real room code on one machine.

## Steering wheels: the Logitech G920 (owner, 2027-01-01: "optimize this game for a G920 steering setup with manual")

A wheel has no standard layout in a browser, so `js/rim.js` turns one into the shape of a controller (menus, prompts and each rig's buttons then work as
for a pad) and adds the wheel's angle, a clutch and the lever's gear (`pads.rim`). "Rim" is the steering wheel in the code; "wheel" is the ring of rig controls.
`js/rim-drive.js` works the gearbox and the motor while driving, `js/rim-force.js` is the motor, and the sheet is `_rimSheet` in `js/pad-ui.js`. Check: `node tests/rim.mjs`.

- **Never tried on a real wheel.** The G920's axis and button numbers are from other projects' notes (reverse, button 11, from one source only). Any control can be
  taught again in the sheet (`Teach`, saved in `settings.pad.rim.map`), which is also how another make of wheel is set up. The wheel must be in PC mode (G HUB does that).
- **Steering** goes straight to the front tires: no dead centre, curve or smoothing (`veh.direct`). Full lock comes in 540 degrees unless another turn is picked.
  The driving model holds the lock back with speed; `rimSteer` with "Real" undoes that, so the tires follow the rim at one ratio, "Calm" leaves it, "Standard" is half way.
- **Gears.** Plugged in, it is shifted by hand: paddles until the lever is first seen in a gear, then the lever, and the paddles go back to 4 Low and tire pressure.
  The lever has six gears, so a box with more gives it six of its own ratios, first to top, evenly spread (`Gearbox.fit`). The lever is the truth every frame:
  a gear the rig lacks is neutral, and reverse goes in once the rig has all but stopped. The F1 car and the Batpod stay on the paddles.
- **Clutch** (`box.e`, how much grips): it slips, frees the engine, and let out at high revs the flywheel gives a kick (`dump`). Helped (default): changes go in without
  it, no stalling. Real: no change without it, and it stalls when let out too early; clutch in starts it again.
- **Force feedback** is over WebHID (Chrome, Edge), in the HID++ commands the Linux driver uses. Each push fades in 250 ms unless renewed, nothing but a soft nudge is sent until
  that nudge has shown which way the motor turns, and it lets go on a pause. Not in split screen. Felt: the front tires' pull, going light when they slide, rocks, and the end of the lock.
- On legs and tracks: pedals go ahead and back, the wheel turns, the paddles fire. A wheel cannot aim a view or fly a thruster rig up and down; use a controller for those.

## Controllers

`js/gamepad.js` reads the controller and holds the feel; `js/pad-ui.js` does everything on the page (buttons while
driving, the rig wheel, menus, prompts, the Controller sheet). The browser gives PlayStation, Switch Pro, Xbox and
phone-grip controllers in one "standard" layout, so buttons are named by position and only the labels change
(`padType`, `labelsFor`). Asked for by the owner 2026-12-24, with PlayStation and Switch Pro first.

- **Gas** (`gasCurve`): the first 22% of the trigger's travel is the pace zone, ending exactly on `BASE_GAS`, so a
  light pull holds the same 5 or 10 mph as a plain press of the touch pedal; the rest adds throttle on a curve, a finer
  one in low range (`LOW_SLOPE`), where the tyres let go at about a third of the throttle.
  **Brake** (`brakeCurve`): half the trigger is about a third of the brakes.
- **How far a trigger is pulled** is `button.value`, never `button.pressed` (`pull`): Chrome sets `pressed` from 30/255 of the
  travel, and reading that as a full pull made both pedals switches (owner, 2026-12-27: "too much on and off").
- **Triggers that are on or off** (a Switch Pro's ZL and ZR, or any pad whose triggers only ever read 0 or 1): the
  trigger ramps (a press is the pace at once, held it builds to full in 0.6 s, it falls back faster) and the right
  stick becomes the pedal, forward for gas and back for brake. "Right stick" in the Controller sheet forces either way.
- **Steering**: a round dead centre, full lock from 88% sideways (`steerAxis`: a thumb swings in an arc, and turn assist needs the last of the lock), the speed curve `Input.read` already had, then the wheel follows the stick at a
  limited rate (slower with speed) and centres faster than it turns.
- **Buttons** (defaults in `ACTIONS`; any can be traded for another in the Controller sheet, saved in
  `settings.pad.map`): triggers gas and brake, lower face button handbrake, left bumper 4 Low on and
  off, right bumper tire pressure (owner, 2026-12-27; in manual they change gear and those two are on the rig wheel; on rigs with weapons the bumpers fire them, see "The tank"), D-pad up and down the lockers, left sway bar, right terrain mode (trail control
  is on the rig wheel, beside its pace), right face button nitrous
  or the rig's first gadget key, left face button winch (then the handbrake button hooks it 12 m ahead, or where the right stick has slid the view), upper face
  button camera, left stick click turn assist, right stick click look behind, Start pause.
- **Each rig has its own layout** (`js/pad-map.js`; owner, 2027-01-01: "If a rig under stock capability doesn't have lockers and all that other stuff, then those
  buttons should be remapped to what makes most sense"). A button whose job the rig has keeps it. One whose job it lacks (Stock capability, tracks, legs) is given
  the next thing it does have, in this order: Nitrous, its gadgets, rear steering, 4 Low or tire pressure where a weapon has the bumper, the horn (left stick click), Repair, traction and
  launch control, Retry, gear cards, the convoy, shifting by hand. Weapons: on a rig with pedals the bumpers; on two sticks without pedals right trigger, left
  trigger, right bumper, left bumper; the helicopter keeps its triggers for up and down. Kestrel's own layout is `SLING`. The keys on the screen, the pause menu
  (`helpRows`) and the Controller sheet all read the same `layout(game)`. It follows what is fitted, never the moment, so a button does not change while driving.
  A new rig needs nothing here if its abilities are weapons (`Crosshair`) or gadget keys; anything else goes in `game.padJobs`. Which spare button gets what is my choice, except the walker's.
  `node client/games/rig-hero/tests/pad-map.mjs [all]` prints every rig's buttons and checks them: "Pad map check passed."
- **The rig wheel** (Select, Create or Minus): every other control in a ring, built from the range, tire pressure,
  trail control and whatever gear keys are on screen. Hold, point the right stick, let go; or tap it and use the D-pad.
- **Menus**: the D-pad or left stick moves the focus to the nearest control that way, the lower face button picks
  (the right-hand one on a Switch pad, as on a Switch) and the other goes back.
- **On screen**: once the controller is used the touch steering pad and pedals step aside and the keys show that
  controller's button names (`body.pad`); a touch brings the touch controls back. Nothing new is placed in `#hud`:
  the prompts sit inside the keys they belong to, and the wheel and the connect note are on the page above it.
- **Rumble** (`Game._pad`): engine under load, wheelspin, limiter, handbrake slides, hard braking, knocks and gear
  changes, through `vibrationActuator.playEffect`. Safari on the iPhone and iPad has no rumble (WebKit bug 263022,
  open when this was written), so there it is silent.
- A page inside a frame that is not allowed controllers gets an error from `navigator.getGamepads()`; `Pads` stops
  asking and the Controller sheet says so. Whether the claude.ai phone copy passes controllers through is not known.
- `node client/games/rig-hero/tests/gamepad.mjs [dir for screenshots]` drives all of this with made-up DualSense,
  Switch Pro and Xbox pads and prints "Gamepad check passed." It has not been tried with a real controller.

## The dashboard

`js/dash.js` draws the rig's controls in the style of the Mud, Steel, and Glory dashboard (gated transfer-case lever,
tyre-pressure gauge, rocker switches, terrain keys). They are always on screen above the steering pad; nothing is in a
sub menu.

## Checking a trail's line

A name on the map is not always the trail. "Holcomb Creek Road" covers trail 3N93 and the easy road
3N08 beyond it; "Crown King Trail" is only the middle of the Backway. After tracing a route in
`tools/rig-hero/trails.py`, compare its length and its two ends with a published guide before baking,
and use a `via` step with waypoints where the name runs short or long.

## The phone copy

`node tools/rig-hero/artifact.mjs <dir>` builds a copy of the game that runs as a claude.ai artifact.
An artifact holds at most 512 files, so the build packs each trail's tiles into a few bundle files
(`base.bin`, `nNN.bin`) and lists where each tile sits in `meta.bundles`. The game reads a tile from
its bundle when the trail has that list, and from the loose file otherwise (`reader` in `js/game.js`).
A last bundle under 650 kB joins the one before it, and a city's `city.json` goes in gzipped as `city.bin`.

## Rig models

### Mercedes-AMG G 63

The G 63 follows the rig card's graphite finish, 2.89 m wheelbase, 1.65 m
track, 1.98 m body width and 32-inch tyres. The polished cover encloses the
rear spare. Door hinges, fender indicators, side exhausts and the vertical
grille are separate surfaces. The brake calipers follow steering and travel.
The renderer cancels wheel roll on the calipers and their lettering, with
opposite signs for the two sides.

| Camera distance from body | GLB | Triangles including spare | Bytes |
|---|---|---:|---:|
| Under 6.25 m on medium or high | mercedes-g-class-close.glb | 556,840 | 2,459,880 |
| Default through 14 m | mercedes-g-class.glb | 165,064 | 1,048,688 |
| Above 14 m through 32 m | mercedes-g-class-far.glb | 52,257 | 369,492 |
| Beyond 32 m | mercedes-g-class-distant.glb | 15,971 | 112,660 |

Use the Wrangler dependencies below and run these commands from the
repository root. Model checks include rear wheel well coverage, caliper
orientation under roll and the full mesh count after a close-up switch.

```sh
node tools/rig-hero/g63.mjs
node client/games/rig-hero/tests/models.mjs
node client/games/rig-hero/tests/mechanics.mjs
node client/games/rig-hero/tests/all-trails.mjs mercedes-g-class
```

### Lexus GX 550 Overtrail

The GX retains the rig card's sand paint, 2.85 m wheelbase, 1.69 m track,
2.00 m body width and stock 33-inch tyres. The independent front links
and rear live axle follow the simulated wheel positions. The spare lies
under the cargo floor. The black roof, stepped quarter glass, recessed
grille, projector units and liftgate light bar are part of the GLBs.

| Camera distance from body | GLB | Triangles including spare | Bytes |
|---|---|---:|---:|
| Under 6.25 m on medium or high | lexus-gx-close.glb | 550,618 | 2,279,276 |
| Default through 14 m | lexus-gx.glb | 165,622 | 964,856 |
| Above 14 m through 32 m | lexus-gx-far.glb | 47,083 | 295,476 |
| Beyond 32 m | lexus-gx-distant.glb | 15,212 | 105,836 |

Use the Wrangler build dependencies below. Run `node tools/rig-hero/gx.mjs`
from the repository root to regenerate all four files. The model test checks
both door skins, underbody spare position and the rendered close-up triangle
count after switching levels. Compare the trail run with the baseline.

```sh
node client/games/rig-hero/tests/models.mjs
node client/games/rig-hero/tests/mechanics.mjs
node client/games/rig-hero/tests/all-trails.mjs lexus-gx
```

### Suzuki Jimny Sierra

The three-door Jimny uses Kinetic Yellow paint, a black roof, round lamps,
a covered spare and a separate cabin. Its 2.25 m wheelbase, 1.40 m track,
1.65 m body width and 27-inch stock tyres follow the existing rig card.
The renderer scales tyre flex and weathering for this smaller body.

| Camera distance from body | GLB | Triangles with spare | Bytes |
|---|---|---:|---:|
| Under 6.25 m on medium or high | suzuki-jimny-close.glb | 545,724 | 2,438,788 |
| Default through 14 m | suzuki-jimny.glb | 161,991 | 928,284 |
| Above 14 m through 32 m | suzuki-jimny-far.glb | 52,159 | 366,832 |
| Beyond 32 m | suzuki-jimny-distant.glb | 15,545 | 108,996 |

Use the Wrangler build dependencies below. From the repository root run
`node tools/rig-hero/jimny.mjs` to regenerate all four levels, then
`node client/games/rig-hero/tests/models.mjs` to check fit and switching.
Run `node client/games/rig-hero/tests/all-trails.mjs suzuki-jimny`
to check the trail results against a baseline.

### Orange Bronco Raptor

The Bronco uses four original models and the same switching distances, lighting
and surface effects as the Wrangler. The default download stays under 1 MB.
The 37-inch tyres, 2.95 m wheelbase, 1.87 m track and 2.18 m body width follow
the existing rig card. The independent front links, half-shafts, chassis-mounted
differential and rear live axle are visual components driven by the existing
wheel positions. Driving, controls and trail data are unchanged.

| Camera distance from body | GLB | Triangles with spare | Bytes |
|---|---|---:|---:|
| Under 6.25 m on medium or high | ford-bronco-close.glb | 531,630 | 2,298,064 |
| Default through 14 m | ford-bronco.glb | 163,885 | 996,592 |
| Above 14 m through 32 m | ford-bronco-far.glb | 48,980 | 359,084 |
| Beyond 32 m | ford-bronco-distant.glb | 15,871 | 114,836 |

High in the garage loads the close mesh directly for the parked Bronco, falling
back to the driving file if the download fails. The selection photo in
`art/rigs/ford-bronco.webp` shows the close geometry and assembled suspension.
The four road wheels carry counter-rotated calipers. The spare omits the brakes.

The shared exporter bakes the wheel and shell separately. All four models use
the renderer in `js/wrangler.js`. Optional downloads, shaders and reflection
caches are scoped to the selected vehicle. The close mesh adds optical fluting,
raised sidewall lettering, shoulder sipes and finer panel curvature.

Run the dependency install below, then use these commands for the Bronco.

```sh
node tools/rig-hero/hero.mjs
node client/games/rig-hero/tests/models.mjs
node client/games/rig-hero/tests/mechanics.mjs
node client/games/rig-hero/tests/all-trails.mjs ford-bronco
```

The earlier orange Bronco GLBs passed the Khronos validator with zero errors or warnings.
The game decoder checks all four levels, both vehicle configurations and
the stock clearance planes. The original 23 Bronco autopilot results matched the
75724e6 baseline byte for byte. Physical phone performance remains unmeasured.

### Forest green Wrangler Rubicon 392 detail study

The Wrangler update at 75724e6 followed 211f2f0. Its original meshes use the game's
wheelbase, tyre size and clearance planes. The exporter bakes short-range ambient
occlusion into vertex colors separately for the shell and rotating wheels.

| Camera distance from body | GLB | Triangles with spare | Bytes |
|---|---|---:|---:|
| Under 6.25 m on medium or high | jeep-wrangler-jl-close.glb | 603,732 | 3,024,776 |
| Default through 14 m | jeep-wrangler-jl.glb | 184,627 | 1,147,396 |
| Above 14 m through 32 m | jeep-wrangler-jl-far.glb | 59,803 | 439,108 |
| Beyond 32 m | jeep-wrangler-jl-distant.glb | 18,541 | 135,532 |

The driving GLB loads first. Optional geometry is fetched on demand and cached
until the drive ends. Missing detail files fall back to the driving GLB. The
renderer keeps wheel transforms, brake lights and trail accumulation across
switches. The HDR panorama supplies base lighting. Nearby on medium or high,
a 64-pixel cube face updates every eight or four frames respectively until a
capture completes, then restarts after two metres of motion. The probe omits
the rig. Fast motion can leave stale reflections. Low quality skips capture.

The suspension links, spring compression and tyre deformation follow the
existing vehicle state. Mud spray, dust, water sheen and drying are cosmetic.
The updated body has curved grille corners, individual door crowns, recessed handles,
a vent, a framed plate and machined wheel lips. A mipmapped noise texture adds
paint flakes and varies surface roughness. Splash along the lower windows and
the spare is lighter than the deposits on the rolling tyres. Four soft contact
shadows follow the sampled ground normal, including when a tyre lifts clear.
No collision or handling parameters change. The close geometry and shader
effects still need frame-time and memory profiling on physical phones.

Rebuild from the repository root with Node 24. Leave DRAFT unset to bake shading.

```sh
npm install --prefix tools/rig-hero --no-save --package-lock=false three@0.160.0 gltfpack@1.3.0 three-mesh-bvh@0.7.8
node tools/rig-hero/wrangler.mjs
node client/games/rig-hero/tests/models.mjs
node client/games/rig-hero/tests/mechanics.mjs
node client/games/rig-hero/tests/all-trails.mjs
```

For a WebGL smoke test, run `node client/games/rig-hero/tests/wrangler-browser.mjs`
with Playwright and Chromium installed. Set PLAYWRIGHT_MODULE and CHROMIUM_PATH
to override their locations. It exercises both stock and lifted versions of each rig, all
four cameras, a full cube refresh and the close-up shader in two viewport sizes.

The four GLBs passed the Khronos validator with zero errors and warnings.
The shipped decoder and model tests checked all four levels and the stock
and equipped versions of all 16 rigs. The mechanics checks passed and the
23 trail runs matched the prior baseline byte for byte.

### Earlier Wrangler Rubicon 392 and Bronco Raptor study

Commit 211f2f0 replaced only the two GLBs below relative to 8f04510. The original
contact sheets further down the page show the earlier versions of these two vehicles.
The body panels, wheels and interior in each study are original offline mesh work,
based on the game's trim illustrations and existing Vehicle dimensions.

| Model | Triangles with spare and four road wheels | GLB bytes |
|---|---:|---:|
| Wrangler Rubicon 392 | 168,492 | 683,836 |
| Bronco Raptor | 164,692 | 641,440 |

The game decodes the selected model with MeshoptDecoder 0.22.0 (MIT, see
vendor/meshopt.LICENSE). Only these two vehicles request the 1,609,207-byte
[Gamrig HDR panorama from Poly Haven](https://polyhaven.com/a/gamrig) (CC0).
RGBELoader comes from Three.js r160 under vendor/three.LICENSE. The probe
gives view-dependent reflections of a fixed outdoor environment. It does not
capture moving objects or the trail itself. The existing sky is the fallback.
Physical paint, tinted glass, lamp optics, tread blocks, beadlock rings,
seats and instruments are in the GLBs. The renderer adds a seeded mipmapped
spray mask, roughness variation and washing with immersion. The other vehicles
retain their original shader. Standard equipment remains separately attached.

To reproduce this earlier pair, run these commands at 211f2f0. On the current branch hero.mjs exports only the Bronco.

```sh
npm install --prefix tools/rig-hero --no-save --package-lock=false three@0.160.0 gltfpack@1.3.0
node tools/rig-hero/hero.mjs
node client/games/rig-hero/tests/models.mjs
```

The exporter for the other fourteen skips this pair. Rebuilding the detailed
models reproduced both binaries byte for byte. The Khronos validator returned
zero errors or warnings, with informational messages for meshopt compression and
its buffer. The game loader separately decoded both payloads and the tests
checked the resulting triangle counts and contact geometry. The suite exercised
all 16 rigs stock and equipped. The mechanics suite passed, and all 23 autopilot
logs matched the 8f04510 baseline exactly.

Chromium with SwiftShader ran all four camera modes in the packaged build,
including a lifted Jeep in desktop layout and a lifted Bronco in portrait touch
emulation. The external Barlow stylesheet was unavailable in the test environment.
Physical iPhone frame time, memory use and thermal performance remain unmeasured.

### Original model set

[Front views](rig-hero-front.jpg) · [Rear views](rig-hero-rear.jpg)

The game loads only the selected vehicle from `client/games/rig-hero/models/<id>.glb`.
Each file is an original, stylized game asset built offline from the rig's dimensions.
The body meshes are interpretations of the trims, not manufacturer scans. The Three.js
r160 GLTFLoader and its utility dependency are bundled in vendor with the same MIT
license as Three.js. No model server, decoder or build step is needed to play.

The asset uses metres and +Y up, with the front facing -Z. Body is in ground coordinates.
FL, FR, RL and RR are wheel pivots at the stock hub centres. The game moves those
pivots to the simulated contacts, scales for upgraded tyres and applies suspension,
steering and roll. The spare stays on Body. Optional equipment and articulated axle
and shock links are separate. The original sky environment provides reflections.
Paint uses clear coat except on the stainless truck. Lamps are emissive, with
brake-responsive tails. Dirt builds on painted panels with distance and surface
type and washes off in deep water. These effects do not alter traction or contacts.

### Maintenance

From the repository root, run the checks with Node 22 or newer.

```sh
node client/games/rig-hero/tests/models.mjs
node client/games/rig-hero/tests/mechanics.mjs
node client/games/rig-hero/tests/all-trails.mjs
```

The model check parses the actual files twice per rig, stock and equipped.
It probes the underbody and bumpers, checks hub locations and tyre sizes,
then exercises wheel motion, lift, brake lamps and dirt. To regenerate the assets
after a spec edit, install Three.js 0.160.0 in tools/rig-hero and run the exporter.

```sh
npm install --prefix tools/rig-hero --no-save --package-lock=false three@0.160.0
node tools/rig-hero/models.mjs
node client/games/rig-hero/tests/models.mjs
```

### Original model verification on 23 December 2026

All 16 GLBs passed Khronos glTF Validator without messages. The 32 stock and
equipped checks and the mechanics suite passed. All 23 built trails finished
with the same autopilot output as before the model change, including resets.
Chromium with SwiftShader rendered both angles of every rig. On Hell's Revenge
the Wrangler ran through all four cameras and the Bronco ran in portrait
emulation with the bundled phone copy. The existing Google Fonts request
failed in this environment, so the UI used fallback fonts. No physical device
frame rate or memory measurements were taken.

## Convoy rig, tow strap and winch

- `js/convoy.js`: a second rig the computer drives (`?convoy=<rig id>` or the "Convoy rig" picker on the rig screen, saved as `save.convoy`). It follows about 11 m behind, or leads about 13 m ahead after the Convoy key (J). It escalates 4L, lockers, sway bar and tire pressure when stuck, and is set back near the player if it rolls or falls far behind. The two rigs push apart when close; they do not truly collide.
- Tow strap (Strap key, U): both rigs stopped within `STRAP_REACH` (12 m). The rig in front pulls. It is a second tether in `physics.js` beside the winch (`veh.strap`), with no reel.
- Winch: the Winch key enters aim mode (`game.aim`) and a tap on the ground (3 to 45.7 m from the hook, ahead or behind) sets the anchor (`game._aimAt`, `_hookTo`). It takes up line with throttle; Pull in (Z) sets `winch.auto` and reels with no throttle.
- Placing the line (`js/aim.js`; owner, 2026-12-28: "pinch zoom out and in and not be centered around the rig anymore"): the view leaves the rig and looks at a spot on the ground. One finger drags the ground, two pinch, slide and twist, the wheel zooms, the right mouse button turns, the controller's right stick slides the view and its handbrake button hooks to the middle (12 m ahead if it was not moved). A pale blue ring shows where the rope runs out. The usual view, angle and zoom are left alone and come back afterwards. Driving off puts the winch away.
- Rope: 100 ft on the winch (real ones: WARN VR EVO 10-S 90 ft, Smittybilt X2O Gen3 98.5 ft), plus a 50 ft extension, 150 ft in all (owner, 2026-12-28). The extension (`winch.ext`, drawn orange) goes on by itself only past 100 ft, or past 50 ft with the line doubled ("only if we go past the 100 or if we double up on line"); doubled reaches 75 ft. Constants are in `js/aim.js`; recovery jobs use the same. Check: `node client/games/rig-hero/tests/winch-aim.mjs [folder]` (about 30 s).
- Check: `node tests/convoy.mjs`. How it drives now: "A convoy rig that keeps up" below.

- Winch another rig (`js/tie.js`; owner, 2026-12-28): with Winch pressed, tap the convoy rig, the other half of a split screen or a friend's rig (a controller hooks one straight ahead, or in the middle of the view). Whoever is on the brake stays: hold yours and they come to you, let it off while they hold theirs and you go to them. The convoy rig's driver goes by your brake. The pull starts with Pull in or your throttle. All the way in, the line stays on and holds until Unhook (come off by itself, it let the rig that was just pulled up a climb roll back down); only a convoy rig that came to you is let go, since it brakes at once. It comes off on a reset by either, or 8 m past its length. While your line is on it, the game does not put a convoy rig back on the trail.
  - The other rig feels the line in its `strap2` slot. For the convoy rig one tension is worked out at your end. Between two drivers each works out its own end, capped at what the winch can pull (`max`); the line's length goes in the position reports (numbers 25 and 26).
  - Online it travels as a `strap` event with four numbers (length, 0, the winching rig's end, the other rig's end) and comes off as `unstrap` with `n: [1]`, so the room server did not change. One friend's line at a time; the Strap key ("Line off") lets go of it.
  - With their feet off, the rig being pulled is out of gear while the line is taut (`led` in `physics.js`), or its engine braking would drag the winching rig instead.
  - A line between two rigs eases as either end comes in. The older lines (to the ground, the strap, recovery jobs) have that term the other way round for your own end and pull harder as you come in; left alone, because trails and jobs are graded with it.
  - Not drawn for a third driver looking on (nor is the strap). Checks: `tests/winch-convoy.mjs`, `tests/split-modes.mjs winch`, `tests/online.mjs`.

## Recovery jobs (`js/recovery-jobs.js`; owner, 2026-12-24: "recovery jobs sounds like fun. Let's have that be a game mode")

- "Recovery jobs", under Ways to play on the home screen, opens the trail list in jobs mode (`app.mode`, link `?mode=jobs`; `&seed=7` fixes the
  jobs, `&stuck=<rig id>` picks the first rig). Real trails only: not tracks, the Playground or an online room.
- Two to five rigs by trail length (`jobCount`), one in each equal share of it, clear of the named obstacles. `Jobs._site` picks the most
  level, softest spot beside the line. It waits for every ground tile within 12 m (`World.groundIn`): tiles
  come in a few at a time, and with only the trail's own tile in, a rig could be set down 2 m from the line, on top of yours. They are real off-road rigs from the main garage list, never yours. Jobs get harder down the trail (level 1 to 3).
- The stuck rig is a real `Vehicle` in the game's convoy slot (`isJob`), so there is no convoy rig in this mode. `Vehicle.mire` holds it:
  a grip on the spot worth `HOLD` of its weight, fading to nothing `HOLE` metres out. `holdOf` scales that by the trail's grip and caps it for a
  light puller, and it works loose under a steady hard pull (`LOOSEN`), so no job is a dead end.
- Strap (within `STRAP_REACH`), or Winch and tap the rig (`Jobs.aim`). One tension is worked out at your end and handed to the other (`give`, `imp`,
  `vr` in `physics.js`): two ends working it out apart made pull out of nothing. The convoy strap still does the latter.
- Score (`jobScore`): level x 500, quick (up to 400, gone at two minutes), heavier than you (up to 300), first hook-up 150, less 100 for each
  Back to trail during a job, never under 100. Best per trail in `save.jobs`; a jobs run is never a trail time.
- Check: `node client/games/rig-hero/tests/recovery-jobs.mjs [folder]` (about 30 s). Also swept once by script over all 23 trails with a Wrangler in 4L, locked and aired down.

## Gear cards you can see (no damage, nothing breaks)

The owner wants no breaks or damage, so no card may depend on something failing.
- Spotter (`Spotter` in `js/scenery.js`): a figure at the next obstacle who walks ahead of the rig and signals come ahead, driver left or right, easy, stop (rig tipping) and through. The signal comes from where the nose points against the trail line.
- Drone Survey (`Drone`, `game.useGear("drone-survey")`): lifts off the roof, then the view flies the next obstacle end to end with its note on screen. Needs the rig stopped.
- Winch snatch block (`winch.double`, the "2x line" key): twice the pull limit, half the reel speed.
- Roll Cage: on its side or roof the rig keeps rolling until it is back on its tyres, every time (`rollDir` in `physics.js`).
- Skid Plates: lower belly friction on rock.
- Spare Tire, Rooftop Tent and Gas Cans are greyed out in the picker (`off` in `GEAR`) until they get a job.

## Retry, and what lockers cost

- Retry obstacle (`game.retry()`, key Y, shown only while `game.obNow()`): back to 9 m before the obstacle's start with no time added; the attempt still counts as conquered if it is clean.
- A locked axle fights the turn (`LOCK_SCRUB` in `physics.js`: front, rear) and a locked front slows the steering. Measured on dirt at pedal pace in 4L with the Wrangler: turning radius about 5.3 m open, 6 m rear locked, 7 to 8 m front locked, 8 to 9 m both.
- The convoy driver locks up before obstacles rated 3 and up (rear at 3, front and sway bar from 4) as well as when it gets stuck.

## Terrain looks and terrain feel

- Ground (`js/terrain-view.js`): each vertex carries what it is (`aMat` rock, sand, gloss, worn line; `aCls` wet, snow, grass, loose stone).
  The shader gives each its own look: jointed and bedded rock with lichen, stones of different shades on gravel, blades and dry
  patches on grass, wind ripples on sand, puddles that reflect the sky in mud, sparkle and blue shadow on snow. A second texture
  of slopes (`bumpTexture`) lets the sun catch the surface near the camera. The game hands it the sun and sky (`view.light`).
- Plants (`js/scenery.js`): every kind is built from a seed in three shapes, with a cheap far version shown beyond 150 m
  (`LOW`). `MIX` says what grows in each biome, `COVER` what small ground cover each ground type gets (kept off the trail and
  drawn only near the rig). Leaves sway unless the system asks for reduced motion.
- Boulders and ledges take `stoneLook` (grain, joints, bedding, streaks, moss or lichen on top by biome). Water ripples.
  `Tracks` lays the lines the tyres leave: ruts in mud, pressed lines in snow and sand, wet or muddy prints carried onto rock.
- Feel (`js/physics.js`, `js/surfaces.js`): `lat` is the share of grip left for holding a line sideways, `drop` the grip lost
  to wheelspin. A tyre out of water is wet for a few seconds (`wh.wet`: less grip on rock, a little less on dirt). Mud packs
  the tread (`wh.clog`) until wheelspin or water clears it; a packed tyre grips less in the mud and on what follows. Sand
  drags less the faster the tyre rolls, mud and snow drag more with speed, and deep water takes weight off the tyres.
  Rock keeps `drop` 0.15: lowering it changed lines enough to fail two Rubicon obstacles in `tests/obstacles.mjs`.
- HUD: the progress box is one line and a thin bar with a Skip button (`game.skipAhead`, key O) that sets the rig down before
  the next obstacle. At or inside an obstacle Skip goes on to the one after (owner, 2026-12-25: "instead of being forced to
  pass it"), and from the last one to just past it. The bar itself takes touches (`game.skipTo(i)`): the marker nearest the
  finger, named in the hint while the finger is down, and lifting goes there, ahead or back; sliding off the bar calls it
  off. Going back keeps what was conquered and makes the skipped ones ahead again. `node tests/skip.mjs` checks all of it
  with taps on phone screens ("Skip check passed."). With a convoy rig, Jump to convoy (`game.jumpToConvoy`, key L) sets it down behind that rig; obstacles
  jumped over count as skipped, not conquered.
- Rigs without the detailed model rebuild are greyed out on the rig screen and in the convoy picker: `DETAILED` in
  `js/rigs.js` lists the finished ones (add a rig's id when its `-close.glb` lands). A `?rig=` link still loads any rig.

## Graphics, second pass
- Trees near the rig wear leaf pictures (`leafAtlas` in `js/scenery.js`: broad leaves, a conifer bough, small round leaves,
  needle tufts, drawn once on a canvas). `blob()` turns into a dark core plus `card()` sprays when a plant has a `LEAF`
  entry; conifers get `bough()` rings. The far version stays solid shapes. `leafDepth()` makes shadows follow the leaves.
- `TrackMap` replaces the painted track strips: a 64 m picture around the rig of how far each spot is pressed in and how
  stained it is. The ground shader reads it for rut walls that catch light, darker floors, water standing in mud ruts and
  wet or muddy prints on hard ground.
- `js/grime.js` adds mud, dust and a wet shine to any rig by wrapping the rig's own materials (it does not edit the rig
  model files). It chains each material's `onBeforeCompile` and cache key, and skips a shader that is already wrapped.
- Time of day and weather: `TIMES` and `WEATHER` in `js/scenery.js`, chosen in Settings or with `?time=` and `?weather=`.
  Rain darkens and wets the ground, adds puddles, keeps tyres wet (less grip on rock and dirt) and washes dust off the rig.
- Settings changed in the middle of a drive. Time of day and weather act at once (`Game.setHour`): the sky, sun, clouds,
  reflections and the rest keep their objects and take new values (`sky.set` in `js/scenery.js`), so anything new that reads
  the hour or the weather must follow there too. Graphics cannot be changed under a drive, so `App.redraw` loads the trail
  again and puts everything back where it was, still paused (`js/same-spot.js` copies the rig, its switches and the ground).
  `Game.canRedraw` says where that waits for the next drive: races, derby, demolition, rally, a drag or freestyle run, on a
  ferry, in the Batpod. LESSON: a new vehicle shares its spec tables with the old one, so copies are taken with `still()`
  before the old game is cleared, and only values that differ are written. Checks: `tests/same-spot.mjs` (`ONLY=trail,spot`
  runs parts), `tests/same-state.mjs` (every rig, no browser), `tests/settings-live.mjs` (every other row in Settings),
  `tests/same-room.mjs` (in an online room: rigs there hold each other, so a copy must never follow one rig into another).
- `js/post.js` is the finishing pass (Medium and High; `?post=0` turns it off): the frame is drawn to a half-float target,
  then one pass adds crease shading from the depth picture (High only), glow from a quarter-size blur, sun-warmed haze
  with distance, contrast and a vignette. High also widens the shadow area. Far ground gets broad patches, bedding and
  clumped tree cover in the ground shader (`#ifndef RH_NEAR`). Water has foam at the edge and a splash on entry.
- Ground photos: `textures/ground.jpg` holds eight 512 px photos (rock, slickrock, dirt, gravel, grass, sand, mud, snow)
  from Poly Haven, CC0 (`textures/README.md`). Each is divided by its own average, so the near ground shader multiplies
  the trail's colour by it: real grain, same colours. Read as a texture array, only for the ground types present at a
  pixel. Off on Low and with `?photo=0`. To rebuild the strip, the cloud environment must allow `api.polyhaven.com`
  and `dl.polyhaven.org`.

## Obstacles that belong where they are (owner, 2026-12-23)
- The owner: obstacles looked "super out of place ... sudden V-notch with nothing to the side of it"; real ones should sit
  where they really are, as far as the data allows; fitting in matters more than a go-around lane (the maps are open).
- `tools/rig-hero/obstacles-site.mjs` works on the baked `meta.json` (no bake needed) and marks it `sited`:
  real obstacles with a published position go there (`GUIDE`: Hell's Revenge only so far, from the csginger.com guide:
  Hell's Gate about mile 3.3, the Escalator mile 5, Tip-Over Challenge mile 5.2). Every climbing obstacle (ledges,
  waterfall, notch, hump) is slid up to about 320 m onto a stretch of the surveyed ground that climbs about one in eight on
  a straight bit, on rock if there is any. Water, mud, sand and snow obstacles stay (their ground is in the tiles).
  No other real obstacle has a published position in it yet: their spots are still chosen by rule.
- No `bypass` lanes any more: shapes are full width, both wheel tracks carry rocks. `BYPASSED` in `obstacles.py` is empty.
- Shapes no longer stop at the trail edge: `World._fade` keeps a shape whole to `core` then thins it out over 7 to 13 m
  along a ragged edge, so a ledge is a rib of rock across the hillside and a notch is a slot through an outcrop. The tool
  also scatters broken rock beside each obstacle. The driving line (within about 2 m of the centre) is unchanged.
- Lockers (owner, 2026-12-23): rear locker works in any range including 2H; front locker in 4H and 4L. The Air Lockers
  card now means locking at any speed (without it, slow below 20 mph).

## Carved obstacles, driving feel, logbook (owner approved 2026-12-23)
- Shapes cut below the ground as well as standing on it (`CARVE` in `js/world.js`, 0.42 of a shape's height): a notch is a
  slot whose floor is below grade, a ledge has a scoured hollow at its foot (same face height), twister bulges have holes
  opposite, a slab's low side is worn down. `featAdd` is signed; `rockAt` = deepest cut + tallest rock; `cutAt`, `cutNear`.
- Drawing a cut: near ground tiles a shape reaches (`world.featTiles`) drop their vertices under a cut (`_buildNear`), and
  the shape's own mesh covers the cut and a 2.4 m strip round it. That mesh uses the ground's own material
  (`TerrainView.rockMaterial`, `shadeRock`) so it has the same colour, photo grain, light, wet and tyre tracks: no seam.
- After any change to shapes run every trail's `tests/obstacles.mjs`; lower what fails with
  `node tools/rig-hero/obstacles-ease.mjs <trail> "<name>" 0.85` (`eased` is kept on the obstacle).
  (Since 2026-12-24 heights are set by `obstacles-grade.mjs` instead: see "Obstacle grades that are tested".)
- Engines (2026-12-23): `ENGINES` in `js/rigs.js` gives each rig its real engine (layout, turbo, fuel, idle, redline; from memory, not a fetched sheet); `engineOf(rig, gear)` returns it, or a V8 when the V8 Swap card is fitted. `js/engine-sound.js` builds the voice from it: baked loops of exhaust pulses in the engine's firing order (two loops, low and high revs, cross-faded), intake roar, diesel knock, turbo whistle with blow-off or wastegate flutter, overrun pops on the loud V8s, motor whine tied to road speed for electric rigs. Check: `node tests/engine-sound.mjs` ("Engine sound check passed."; it checks levels, not how it sounds: nobody has listened to it yet). `physics.js` uses the same engine for throttle response: electric and plain petrol answer at once, carburettor and diesel a beat later, turbos build boost (`respT`, `boostT`).
- iPhone sound: the ring/silent switch mutes Web Audio. `Sound.unlock()` (every touch) sets `navigator.audioSession.type = "playback"` and keeps a silent looping `<audio>` playing so the game is heard on silent. Not yet confirmed on a real iPhone.
- Leaving the game (`js/leave.js`; owner, 2026-12-28: "once you leave the game, the audio and everything stops", "even if you just go to a different tab ... ideally I guess the game would pause"). Before this only the silent `<audio>` was paused, and the Web Audio graph played its last notes on under the "playback" session.
  - Hidden, `pagehide` or `freeze`: the drive pauses (they come back to the pause menu), the audio context is suspended, the audio session goes back to "auto", the co-driver stops, and voice chat closes the microphone and shows as muted. Coming back, or a touch, undoes all but the pause.
  - Told nothing (a copy inside another app): four seconds of timers without a frame shut the gate only (a busy phone does that too, and a suspended card may need a tap to come back); after twenty it counts as gone.
  - Last guard: `Sound.gate`, the way out, closes by the audio clock three seconds after the last frame, with no script needed. Any new sound must go through `Sound.master`, or it escapes this.
  - Not tried on a real iPhone.
- Sound that came on partway through a drive (owner, 2026-12-28: "the audio starts off and then I'll be in the demolition, and partway through it will turn on"). An iPhone starts sound only from a tap that holds still, not from a finger that slid (WebKit bugs 212117, 248265), and the audio context was first made when the trail had loaded, so it waited for a key to be tapped. Now `Sound.open()` makes it on the first tap in the menu (`Sound.card`), and `Sound.start()` builds the engine into it.
- Sound pass (2026-12-24, Matt: "Engine and tire sound pass", each car sounding like itself, especially the V10 and the Group B cars). Still no sound files, and still nobody has listened to it: the checks measure levels and spectra only.
  - Engine (`js/engine-sound.js`): two tables. `LAY` is the voice a cylinder layout gives; `TUNE` is each rig's own engine by rig id (pipe notes, rasp, cam lope, fixed resonances, induction howl, gear whine, limiter, shift cut, pops, anti-lag, blow-off kind, loudness). A new vehicle needs no entry (it gets its layout's voice); add one to `TUNE` to make it its own. The sound code keys on the rig id so `ENGINES` in `js/rigs.js` did not change.
  - The loops: up to five per engine, spread from idle to redline (`points`), each baked for its revs and cross-faded, so no loop is played far from the speed it was made for (before: two loops, one stretched up to five times for the V10). Each exhaust pulse is a puff plus a ringing pipe; the puff takes over as revs rise, which is what gives the firing note its harmonics (the V10's scream, the flat six's wail). Fixed resonances (`fm`) sit after the drive stage and do not move with revs.
  - Per car: the Audi's five warbles (unequal runners, `run`), chirps its wastegate and bangs on anti-lag after a lift; the Lancia's blower whine fades as the turbo comes in, wastegate flutter, lighter anti-lag; both and the RB1 have straight-cut gear whine and a hard limiter. The RB1 and GT3 RS have an induction howl. Upshifts cut the drive (`shift`: 35 ms and total on the RB1, a soft dip on road cars) using `veh.gearNo`. The DeLorean's PRV V6 fires unevenly (`int`). Cammed V8s (K5, dune buggy, Grave Digger, Tumbler, the swap) lope at idle. The four electric rigs each have their own motor note.
  - Tyres (`js/audio.js`): counted per surface each frame. New: asphalt hiss that climbs with speed, tread hum on rock and asphalt (pitch is road speed over the tread block spacing; mud tyres lower and louder, road tyres nearly silent), a squeal on asphalt for wheelspin, a locked wheel or a slide (it wanders in pitch and lets go slowly), sand hiss, snow creak and squeak, grass brush, a duller roll when aired down, silence in the air and a slap on landing. A limiter sits on the master output so everything at once cannot clip.
  - Check: `node tests/engine-sound.mjs` now also renders the tyres on every surface, a slide, wheelspin, a jump and the landing.
- Sound refinement (2026-12-24, Matt: "refine engine sounds even more. And shift sounds and downshifts when you're braking ... it should sound pleasant ... Not annoying"; he asked for the acoustics and music theory behind it). The reasoning is written at the head of `js/engine-sound.js` and `js/gearbox.js`.
  - `js/gearbox.js` replaces the made-up five gears in `physics.js` (which swept two octaves per gear and pinned the revs at the redline above 112 mph). It is still only for the tachometer and the sound. Each rig has its real kind of box and number of gears (`BOX`); gears are a fixed ratio apart, so each change moves the note by one interval (a fifth for up to five gears, a fourth for six to eight, a major third for nine and ten). It changes up early on a light throttle and at the redline flat out, kicks down, and comes down through the box under braking; pulling away the revs follow the throttle (converter or clutch slip). `veh.shiftN`, `veh.shiftDir`, `veh.boxKind` tell the sound.
  - Shift sounds by box: automatic slurs (drive eased), manual lifts off and the lever knocks home, twin-clutch barely breaks with a soft thump, race sequential cuts dead and cracks. Coming down the box off the throttle, every box but the automatic blips the engine, with a pop on engines that pop.
  - Tone: the pipe's ring is its note plus odd harmonics 3 and 5 (a quarter-wave tube), not unrelated partials. Banks are tuned a minor third apart on cross-plane V8s and a hair apart on everything else, to keep roughness where it belongs. Each voice ends in a high shelf down and a low shelf up; idle sits back; whistles are lower and capped; the limiter hammers only on race engines; electric motor partials are whole-number intervals. Two-bank engines are baked in stereo, one bank each side. A short dull echo on the master gives it some open air.
- Torque and power curves (2026-12-24, Matt: "every engine should have ... a plot ... the torque curve ... the horsepower curve, and have the rig react in relation to the gear, to its speed"; and "have it all play nicely together ... one coherent experience").
  - One engine state, owned by `js/gearbox.js` and `js/powertrain.js`: `veh.box` (gear, revs `box.x` as a share of redline, kind, ratio), `veh.curve` (`tn(x)` torque and `pn(x)` power as shares of their peaks), and from them `veh.rpm`, `veh.gearNo`, `veh.shiftN`. The sound, the tachometer and the drive force all read that one state; nothing else keeps a second rpm or gear (agreed with the main build thread, which reads it for engine braking, crawl and haptics).
  - `powertrain.js`: a torque shape per kind of engine (`SHAPE`: naturally aspirated, high-revving, race, carburettor, turbo, twin turbo, one big turbo, diesel, blower, electric), with the last stretch to the redline fitted so that torque times revs peaks at the published horsepower (hp = lb-ft x rpm / 5252). The shapes are my estimates of how each kind breathes, not dyno data. Boost build-up over time is not in the curve: turbo lag stays `respT`/`boostT` in `physics.js`.
  - `physics.js`: the one `Fmax` line. In high range it is the old envelope (first-gear torque, power over speed) times the curve at the revs the current gear gives (`box.pull`): power builds toward the redline, a change up drops it back, a tall gear is weak until kickdown, and a hard change up interrupts the drive (manual fully, race box briefly, automatic and twin-clutch a little). Pulling away, the converter or slipped clutch holds launch revs and makes up the torque. In low range the force is exactly as before: the hardest obstacles are tuned within a few percent of a stock rig (Hell's Gate failed the obstacle test at 85% power), so the crawl was left alone.
  - Measured on flat asphalt, before and after (0 to 60 mph, s): Wrangler 392 4.3 to 4.8, Jimny 8.8 to 11.6, Bronco Raptor 4.9 to 5.5, GT3 RS 2.7 to 2.9, RB1 1.8 to 1.9, Rivian unchanged 3.8. Top speeds within 3 mph. Obstacle test: same passes as before on the 16 trails tried, one more on t36.
  - Garage: a dyno chart under the Engine scale (`App.dyno`), drawn from the same curve, with both peaks and the gearbox named.
- Supercharger and engine swaps (2026-12-24, Matt: "turn the V8 swap into just a supercharger", an engine swap option below the lift with the stock engine "lined up wherever it does in that lineup for horsepower, similar to what you do with the tires").
  - The card keeps its id `v8-swap` (saves, rooms, art) but is now the Supercharger: the rig keeps its own engine and voice and gains a blower (same owner's rule for power: double under 300 hp, a third more otherwise, judged on the engine fitted). It does nothing on electric motors, and shows no blower there. My choice, not asked: before, the card also added power to electric rigs.
  - A swap brings its own gearbox (Matt: "when you do an engine swap, the gearbox should come with it"): `box` on each entry of `SWAPS` (Cummins 6-speed manual, 392 8-speed automatic, AMG 7-speed automatic, Quattro 6-speed manual, Predator 7-speed twin-clutch, F1 7-speed sequential, 2JZ 6-speed manual, Roadster one gear).
  - `SWAPS` in `js/rigs.js`: Cummins 5.9 (325 hp), 392 HEMI (470), AMG 63 (the 4.0 L twin-turbo, 577, the G 63's own; it was the 6.2 L M156 until the owner corrected it, and he wants it still called AMG 63), Quattro five (540), Ford Predator (760), Cosworth F1 V10 (915), 1,000 hp 2JZ, Tesla Roadster motors (1,341 hp, 1,033 lb-ft: the Roadster rig's own figures; Matt: it "should say Tesla Roadster and be however much horsepower that is"; first built as a 1,020 hp tri-motor under the id `tesla-tri`, which still resolves). Matt named all but the Cummins and the V10, which are my suggestions. Figures are from memory. A rig that has one of these from the factory (Wrangler, Quattro, RB1) shows it as Stock and is not offered it twice.
  - The pick is saved per rig in `save.fit[rig].engine` and travels as the gear id `eng-<swap id>` (like `tire-` and `lift-`). `engineOf` returns the swapped engine (`swap`, `hp`, `lbft`, `voice`); `Vehicle` takes its power, scales torque by lb-ft, and sets `veh.ev` from the engine, not the rig (gears, top speed in low range, the D readout, exhaust flames all follow `veh.ev`). Going between electric and fuel also changes the gearing by a factor of two (single tall gear against a short first), my estimate.
  - Garage: `engineChoices(rig)` feeds a third scale under Lift, in order of horsepower, three keys to a row on a phone.
- Steering pad: the knob runs the whole track (end of track = full lock). A locked axle caps the steering (`LOCK_STEER` in `js/physics.js`: front 0.7, rear 0.86 of full lock, multiplied when both; `veh.steerLimit()`), and the pad shows it as hatched red stops at both ends. This is on top of `LOCK_SCRUB`. 0.62 for the front failed three obstacles.
- Feel: the camera is steady. The jolt from hits, the tremble on rough ground, the speed zoom and pull-back and the
  look into the turn were removed on 2026-12-23 (the owner: "I do not like the camera shaking and moving"); do not
  bring them back. One finger on the view drags the camera round, two fingers pinch it nearer or farther (mouse wheel
  too): `game.zoom`, 0.5 to 2.6 times the usual distance, kept until the trail is left. The angle stays where it is put
  too (the owner, 2026-12-26: "once I move the camera, it stays where I place it. I would like to use it for some hard
  obstacles"): it no longer swings back behind the rig after three seconds, for the finger or the controller's right
  stick. It goes back when the view is changed or the view is tapped twice (`centreCamera`). The Camera key steps
  through `VIEWS` in `js/game.js` in the order of `VIEW_ORDER`: Chase, Far chase, Bird's eye, Side, Front bumper, Over
  the hood, Front wheel, Rear axle, and says the name of each. The ones that circle the rig (`orbit`) and the two from
  the rig itself (`look`: hood, bumper) can be turned and tilted. `tests/camera.mjs` checks all of it. Sounds for steel on rock (`js/metal-sound.js`, see "Scrapes, marks and the trail score"), gravel, mud, wind, gear whine in low range,
  suspension knocks, transfer case clunk and locker hiss and snap (`js/audio.js`).
- Logbook (`app.logbook()`, `save.log`): trails finished, best time and rig, times by rig, each obstacle conquered clean
  and in which rigs (saved the moment it happens). A run with Skip or a forward Jump to convoy is not a time.

## Online convoy (owner asked 2026-12-23: "make the convoy rig a real online player", built to be clean at launch)
Up to four drivers in a room on the same trail. Each browser drives its own rig with its own physics; nobody's rig is
simulated twice, so nothing can disagree about who climbed what.
- Server: `server/rigRooms.ts`, Socket.IO namespace `/rig`, wired in `server/index.ts`. It only keeps rooms (four-letter
  code, the trail, who is in) and passes messages on, after checking them: a position report is at most 48 finite
  numbers and at most one per 30 ms per driver; other messages are from a fixed list (`strap`, `unstrap`, `conquer`,
  `finish`, `horn`, `regroup`, `call`, `ready`, `race` and the like) and at most one per 150 ms. Rooms are memory only and close when empty. Tests:
  `server/tests/rigRooms.test.ts`.
- Who may drive: guests, with a typed name. A signed-in MJ Games player's token is read if present and their username
  used. `RIG_REQUIRE_SIGN_IN=1` on the server turns guests away: that is the switch for "only buyers drive online",
  once there is something that says who bought the game.
- Client: `js/net.js` (the link; finds the server from `?server=`, a `<meta name="rh-server">`, or the page's own site
  when the page is under `/client/games/rig-hero/`), `js/remote.js` (`RemoteRig`: another driver's rig, shown 0.13 s
  behind and eased between reports; wheels set on the ground from the reported spring travel; a name tag). In `game.js`
  the nearest other driver stands in as `game.convoy`, so Strap and Jump work on them. A report is 25 numbers, 15 a second.
- Strap: the driver who taps Strap sends the line length and which rig is in front; each side then pulls only its own
  rig toward the other's hook, so both feel it. Rigs that touch push only the local rig aside (each side does its own).
- Joining a run in progress sets the joiner down 10 m behind the nearest driver (a skip: no time for that run).
  A dropped connection re-takes the seat by itself. A link with `?room=CODE` joins straight away.
- Check: `node tests/online.mjs` (two browsers, the real room code): "Online convoy check passed."
- Keeping the room together (Regroup, the next trail, the ready check): "Keeping friends together", below.
- **Voice chat** (owner, 2026-12-27: "use the microphone from any device ... so that you can talk to each other while
  playing. It should be selectable on and off"): `js/voice.js`. Off until the driver turns it on, in Play with friends, in
  the split screen's menu, in the pause menu, or with the Voice key (J), which then mutes and unmutes. The choice is remembered
  (`settings.voice`), but the microphone opens only in a room, and closes when voice is off or the room is left.
  - Sound goes device to device (WebRTC, one link a pair). The server introduces them (`rig:voice`, `rig:signal`). Whoever
    turns voice on later calls the others. So friends in a talk can see each other's internet address, as in any such call.
  - Where two devices cannot reach each other within 4 s, or the link breaks, the room server carries that pair's sound
    (`rig:talk`: 40 ms packets of 324 bytes, four bits a sample at 16 kHz, `js/voice-worklet.js`, only while someone talks).
    No paid relay is needed. It costs about 38 MB for an hour of one voice to one listener, and the server stops at 90 MB a
    day (counted in memory, so a server that has slept starts again), because Render's free plan has 5 GB a month and stops
    the rooms when that is gone.
  - A room is only as private as its code, so 20 wrong codes from one internet address and it has to wait (`GUESSES` in
    `rigRooms.ts`). Whoever has voice on is told when someone joins the talk. A room lost for good closes the microphone.
  - Whoever talks has an amber name plate, and the game's own sound drops to 40% meanwhile. No microphone, or refused: listening only.
  - A split screen has one microphone and one voice, on player 1's seat (`App.main`); both halves show and work it.
  - An iPhone turns all other sound down while a page has the microphone (WebKit bug 236219, open): nothing here can undo it.
  - Check: `node tests/voice.mjs`. Not tried: real devices, real networks, a real microphone (Chrome's made-up one beeps).
- **Getting friends in** (owner, 2026-12-27, from a list he said yes to: wake the room server early, scan to join, a connection
  meter and a voice volume for each friend): `js/friends.js`.
  - *Waking the server*: `wake()` in `js/net.js` asks `/healthz` until it answers: as the home screen opens for a driver who has
    typed a name before, and as Play with friends, a room link or the split screen's Host or Join opens. The sheet says
    "Waking" and then "ready" (`serverLine`), and asks again every five minutes while it is open, so the server stays up.
  - *Scan to join*: hosting ends at a sheet with the room's QR code, the rig standing still until Drive. The code is the
    `?room=CODE` link, made in the game (`js/qr.js`), so no other site sees it. Whoever scans it goes straight into the room;
    someone new types a name first. The sheet opens again from the room line at the top of the driving screen, from "Friends and
    room code" in the pause menu, and from "Show QR code" in a split screen's Garage.
  - *Connection*: three bars on each friend's name plate and in that sheet (`js/link.js`), from how evenly their reports come in and
    from their own round trip to the server (`rig:ping`, every 3 s; number 24 of a position report). This device standing still
    for a moment is not held against them. At one bar the room line names them ("Cy is lagging"), or says your own is slow.
  - *Loudness*: 0 to 200% in steps of 25 for each friend with voice on, remembered by name (`save.vol`). Up to 100% it is the audio
    element's volume; above that, and on an iPhone, where a page cannot set that, the sound goes round through a gain.
  - Checks: `node tests/friends.mjs` (`PART=join`, `PART=split`), `node tests/qr.mjs`. Not tried: a real phone's camera, real networks.
- Where the rooms run (owner, 2026-12-27: "it won't find hosted rooms"; he chose a free room server on Render). The
  rooms function on the Vercel site (`api/rig.ts`) cannot hold rooms: Vercel runs several copies of a function, a
  connection stays on one, and a reconnect (every five minutes there) can reach another, so a friend was told "No room
  with that code" for a room that was open (measured on the live site: 33 of 40 joiners at once could not find it).
  `server/rigServer.ts` is the rooms alone as one process (`render.yaml`: a free Render web service that rebuilds only
  when the room code changes). `RIG_SERVER` in `tools/vercel-build.mjs` is its address (`/api/rig` there goes back to
  the function). Render's free plan sleeps after 15 quiet minutes and takes about a minute to wake, so `js/net.js` gives a
  server on another site 90 s for the first connection, says "Waking the game server" after 4 s, and asks `/healthz`
  ahead of time ("Getting friends in"). `ROOMS=1 node tests/online.mjs` runs the check against that server.
- A room whose last driver's connection dropped is kept 10 minutes (a phone that leaves the game to text the code
  closes its connection); a driver who leaves closes it at once.
- Where it does not work: the phone copy artifact and the static site on Vercel have no game server, so the
  Play with friends sheet says so there. It needs the Node server from this repo running (`npm start`) and the game
  page either served by it or pointed at it with the meta tag.
- Still to do for a sale launch (none built): accounts that say who bought the game; a hosted server with more than one
  process needs the Socket.IO Redis adapter or sticky rooms; a public room list or invites; voice or quick chat;
  reporting and name filtering; cheating is not policed (a driver's own browser says where their rig is and what it
  conquered, fine among friends, not for public leaderboards).

### Keeping friends together (`js/together.js`; owner, 2026-12-27, yes to: "one press brings everyone to the lead rig or the next obstacle", "host picks the next trail, everyone moves together", "a ready check and shared countdown")

All three work in an online room, in a split screen, and with both at once (up to four drivers).
- **Regroup** (gear key, 6 on a keyboard, on the rig wheel with a controller; shown once another driver is on the trail).
  The rig furthest along that has not finished is the lead. It stays, and so does anyone within 35 m of it or waiting at the
  obstacle it is in. The others are set down behind it, 11 m apart, never inside an obstacle. When everyone is together
  already the key says Next obstacle and takes all of them to its start. In the Playground everyone comes to whoever pressed.
  - Whoever presses works out every place (`plan`, `places`) and sends them in one `regroup` message, so the screens agree.
    Each game then sets its own rig down, and that rig's run is no longer a time, as with Jump to.
  - A child on Kid controls is brought along and cannot press it. Off during a race, on the drag strip and in the arena.
- **Next trail** (pause menu, finish and race result). The host picks from the usual list and everyone's game loads it. Guests
  see who picks. The host is whoever opened the room, and the longest there once they leave; they get it back when they return
  (`key`). At one split screen either player may pick, and in a room either player at the host's computer.
  - Server: the request `rig:trail`, from the host only, changes the room's trail and tells everyone (`Room.leg` counts the
    moves). Seats and connection stay (`App.moved` keeps the same `Net`), so voice chat goes on through the loading.
  - A move that comes while a trail is still loading is followed as soon as it is in (`leg`, in `App.drive`). A driver who was
    cut off hears of it when they are back. Report number 23 says which trail a rig is on, so nobody is drawn on the wrong one.
  - The Playground is left out of a room's list (`canHost` in `js/net.js`, `TRAIL_ID` in `server/rigRooms.ts`).
- **The ready check** (`ReadyCheck`). Race, or Start on the drag strip, asks everyone. A card shows who is set; it stands among
  the messages while driving and on top of the pause menu, Garage or result when one is open. Ready (Enter, or a tap of the
  rig wheel button and then the lower button), or Sit out: that driver goes on driving and is not in the race. The lights
  start when nobody is left to answer. After 12 s the caller may start without the ones who have not. A child is always ready.
  - The caller repeats the call every 2 s and the others repeat their answers, so late loaders and dropped connections are
    asked again and the server keeps nothing. Two calls at once count as both being ready.
  - **One countdown**: `race` carries the caller's clock. With how far that runs ahead of ours (`RemoteRig.lead`) and the
    measured trip (`Net.lag`), each screen joins the lights where they are by then, and then goes by the clock. Two browsers
    on one test machine: green 20 ms apart; two split screens: 31 ms at most.
- Two messages in quick succession used to be refused by the server's 150 ms rule, and the second was lost (over the line,
  then trail finished). `Net.event` now sends them one after the other. A driver alone in a room who changed rig closed the
  room behind them; that is fixed on the server.
- Checks: `node tests/together.mjs`, and parts of `split.mjs`, `split-online.mjs`, `split-places.mjs` and `voice.mjs`.
- Not confirmed by the owner: Regroup moves people without asking them; anyone but a child may press it; only the host picks
  (no vote); 35 m, 12 s. Not tried: real devices and real networks.

## Axles, articulation, weight and the Crawl Index (owner asked 2026-12-23)
- `AXLES` in `js/rigs.js` (`rig.ax`, front then rear, `s` solid or `i` independent) is how each rig is really built.
- Physics (`js/physics.js`): an independent wheel's spring works alone. A solid axle's pair share: their average travel
  carries the load, their difference is resisted only `ROLL_SOLID` (0.5) as much, and a tyre can reach `ext` (0.45 of
  travel) below full droop as the other side comes up. So a solid axle keeps weight on the low tyre far longer and an
  open differential keeps driving; an independent rig lifts a tyre sooner and needs its lockers. With lockers held off
  the Wrangler now clears more obstacles than before (Hell's Revenge 4 of 5, was 2 of 5; Hell's Gate still needs them).
- Weight: `gp` is load per tyre over footprint (radius squared), 1 for a 5,100 lb rig on 35s. On sand, mud and snow it
  scales how fast and deep a spinning tyre digs and the drag of the ground. Damping scales gently with mass
  (`zeta`), so a light rig skips where a heavy one stays planted. Power to weight was already in the drive model.
- `js/stats.js`: `rigStats(rig, gear)` builds the real `Vehicle` and reads its numbers, so gear that changes the driving
  changes the readout. Articulation is a ramp travel index measured in the physics (one front tyre raised until
  another unloads, sway bar disconnected). Published clearance and angles are shown as published for a stock rig; a
  lift or bigger tyres add the worked-out gain.
- Crawl Index (`crawlIndex`, my working name): weights in `STAT_ROWS` (pull 13, power to weight 8, clearance 14,
  approach 9, breakover 9, departure 6, tyres 10, travel 4, articulation 17, flotation 5) scaled to about 900, plus
  fixed points for gear whose help is not in a number (`EXTRA`). Stock: Willys 246, Jimny 252, Wrangler 444, Bronco 439.
  The logbook keeps the lowest index that finished each trail and conquered each obstacle ("Biggest flex").
- Garage readout: amber bar for stock, red continuing for what gear adds (hatched red for a loss), new total in red.
- Sway bar: the front bar is `0.9` of the spring rate on an independent front and `ARB_SOLID` (0.7) on a solid one;
  disconnected it is zero. `rigStats` gives both ramp scores (`rtiOn` connected, `rti` disconnected): Wrangler 440 and
  610 (+39%), Bronco 460 and 560 (+22%), new Defender 290 and 380 (+31%). A softer solid-axle bar (0.5, +30%) rolled the
  rig in three notches, so 0.7 it is.

## Race Index and Battle Index (owner, 2027-01-01)
- "I like everything to still have that index when we're in the crawl menu, but now that we have two other menus, we should have two other
  indexes, right? Like a race index and a battle index, where there's new criteria, and every rig gets one of those scores when it's in that."
- `js/indexes.js`: `INDEX.crawl`, `.race` and `.derby`, by menu (`app.place`), each with `rows`, `stats(rig, gear)`, `ahead(rig, gear, breath)`, a name and
  words. The garage shows the one of the menu it was opened from (`_menuHere`; on a drive, of the menu that has the map), the cards of the race and
  derby screens have a line of it (`_indexLine`, filled in one rig at a time), and a finished drive on one of racing's maps keeps its lowest Race
  Index (`flexR` in the logbook, beside `flex` for the trails). Crawl is unchanged, and its ramp test is now only run when it is asked for.
- Race (weights): speed after a quarter mile 35, fast corners (63 mph) 22, quarter mile 20, braking 12, cornering (31 mph) 11. Measured by driving the real
  `Vehicle` with its gear on level pavement. 0 to 60, power and weight are shown and not counted. Pavement only: it says nothing of the rally stage.
- Battle (weights): toughness 37 and weight 34 (both by doublings), weapons 22 (guns, teeth, buckets and fists, damage a minute with reloads), ramming 7.
  Read from the derby's own rules (`js/derby-core.js`), so a change there moves it.
- The weights were fitted, not guessed: every rig driven by the Hard computer on the Nordschleife (5 km) and Laguna Seca, and 358 derby heats of six rigs
  drawn by lot, Hard, weapons on. Order against order (1 is the same): race 0.96 on the Nordschleife, battle 0.96.
- **Heist Index** (owner, 2027-01-02: "Heist needs its own index looks like it shares the race index right now"). Weights: round the block 36, first 100 yards 20,
  weight 24 (by doublings), weapons 20. `city` in `js/indexes.js` drives the real `Vehicle` with three bags (165 kg) on board: how it gets going, stops and corners at
  31 mph. From those it works out the average speed round blocks of 130 m with a square corner at each end. Cornering and braking are shown and counted only in
  there. All live, so a change to the driving moves it; the garage order (`js/rig-ranks.js`) then has to be written again.
  - Fitted to whole getaways without a browser (980 of them, `GETAWAYS` in `tests/indexes.mjs`): the stand-in driver of `tests/heist.mjs`, cornering as hard as the rig can and firing what it has, the
    bank on Medium in Salt Lake City and Boston. Luck is a large part of one getaway, so the order agrees far less closely than lap times do: about half as well, which is
    still about twice as well as the Race Index did. A computer plays them, and nobody has checked it against how he drives.
  - Toughness made no difference (police only dent you with the Damage switch on) and is left out.
  - By eye: Kestrel, over the roofs on his webs (`ON_WEBS`), and Meridian flying.
  - Hunted, in the same menu, keeps the Crawl Index, and a race through a city the Race Index (`_scoreHere`, `scoreOf` in `js/app.js`).
- By eye, not measured: Kestrel (races at a sprint, no buildings to swing from; no computer can fight as him), Meridian (races flying at Boost), what the two
  of them can take (`HERO`), and the points for nitrous and beadlocks.
- A new rig needs nothing, unless it fights with something other than `armsOf` or a beast's moves: then add it to `hands`.
- Check: `tests/indexes.mjs` (`PART=scores` with no browser, `LIST=1` prints all three for every rig). Measure its `LAP` and `WINS` again after a change to how
  rigs drive or what hurts them.

## On the MJ Games site (owner, 2026-12-23: "I would like the game on MJ games ... only ... if you're able to keep it free")
- `tools/vercel-build.mjs` copies the game into the site, adds a Rig Hero tab to the other two games' switcher (in the
  built pages only), points the game at the rooms function with `<meta name="rh-server" content="/api/rig">`, and
  registers the offline worker. Trails and rig models are not fetched up front (over 100 MB): the worker keeps each one
  the first time it loads.
- Updates show on the first open (owner, 2026-12-26: "Looks like Gravedigger is not on the website yet"). It was, but the
  worker answered from its saved copy of the older version until the whole new one had come down in the background, which
  took two openings, and each update threw away every saved trail. `tools/offline-worker.js` now goes by a list of
  fingerprints (`/offline-files.json`), read as a page opens: a saved file is used only while it is the one the site has.
  Measured on the built site: the new truck shows on the first opening, not the third, and an update of three files
  downloads 0.6 MB, not 30. The worker takes over at once and saves files afterwards, when a page asks (`fill`), and picks
  up where it left off if the game is closed. (Its first form saved all 27 MB before taking over: at 1.5 MB a second a
  phone with the older worker still showed the old truck for three openings.) A driving game opened under the older
  worker is opened again once by itself, and trails that worker saved are kept.
  Check: `node tests/e2e/offline-update.mjs`.
- Play offline (owner, 2027-01-01: "make it so this game supports offline play on phone or desktop"): Settings, "Play offline" (`js/offline.js`). It saves
  every place (245 MB; 279 with High's photos, which a phone below High leaves out) or the ones picked, each after the game itself and every rig. The page asks
  the worker for one file a message (`{ save: path }`), so a closed game or a lost connection only stops it, and it goes on the next time the game opens; an update's
  changed files come the same way. What is saved is read from the store, never from a note. With no connection a place that is not saved says so at once.
  The sheet is only there where the built site has `<meta name="rh-offline">`. In the Windows app (`window.rigHeroApp`) everything is saved without being asked.
  An older copy of a changed file stays until the new one is here. `/offline-files.json` has `sizes`, in the order of `files`. A new folder of big files
  that is not a place needs a line in `partOf`, and in `tooBigToPrefetch` in `tools/vercel-build.mjs`. iPhone: the Home Screen icon and Safari keep separate copies.
  Check: `node tools/vercel-build.mjs vercel-site`, then `node tests/offline.mjs` from the game folder. Never tried on a real iPhone.
- `api/rig.ts`: the rooms as a Vercel Function (Socket.IO, WebSocket only, at `/api/rig` exactly: Vercel sends only that path to the function). On the free plan a
  connection is cut every 300 s: the game retakes its seat and, with `revive`, reopens a room that was lost. Rooms are in
  one instance's memory; if two friends ever land on different instances, the fix is a shared store (Redis).
- Check before pushing a change to either: `node tools/vercel-build.mjs /tmp/vsite` then, from the game folder,
  `SITE=/tmp/vsite FN=1 node tests/online.mjs`.

## Gear that shows on the rig (`js/gear-looks.js`)

Every gear card must be visible on the rig and change how it drives (the owner's rule). The cards the stock
models do not show are drawn by `gearLooks()`, called from `buildRig` in `js/rig-model.js`. It adds parts on top
of whatever model is loaded, and measures the model (ray casts for the bonnet, roof and back bumper, the tyre's
own size) instead of trusting the rig's nominal dimensions, so it works on every rig.

- Portal axles: a gear case inboard of each hub; the axle beam is drawn `PORTAL_DROP` above the wheel centres.
- Mud tyres: staggered shoulder lugs and side biters. Studded tyres: rows of studs and a pale sidewall band.
- Air lockers: red diff covers and a blue air line. Limited slip: finned cover. Re-gear: gold cover with a tag.
- V8 swap: a blower through the bonnet, and nothing else. Matt (2026-12-23): no extra exhaust tips, the rig models have their own; and a blower must sound like one. `SWAP.blower` in `js/rigs.js` adds the supercharger whine in `js/engine-sound.js` (pitch geared to the revs, louder with load, no lag).
- Tow strap: a rolled strap and shackle at the back. Roll cage on a closed body: an outside cage over the roof.

### Nothing floats (Matt, 2027-01-01 21:14 MT: "the tumbler and some of the other more interesting shaped rigs have a lot of floating gear")

Gear is never placed from the rig's nominal length, width or height: those boxes do not describe a Tumbler. Places come from
`survey(shell, body)` in `js/gear-fit.js`, three depth pictures of the real model at 2 cm (from above, ahead and beside), made
only when a card asks. It answers how high the body is at x, z (`top`, `topOf`, `under`), where the nose, tail and sides are (`noseOf`,
`tailOf`, `flankOf`), and where on an end something can be bolted (`perch`). Each tyre is measured too (`tyres[]` in
`gear-looks.js`), since the Tumbler, the RB1 and the 911 wear different ones front and back.

- `js/gear-looks-trail.js`: winch, roof rack, boards, tent, cans, snorkel, shovel, and the hoop on rigs with no roof.
- `js/gear-looks-road.js`: wing, brakes, lightweight hood, armor, ram bumper, guard, run-flats, scanner, plates.
- Every part has a foot, bracket, strap or leg that reaches the body. With no roof the boards go on the left side; where the nose
  is too low for the radiator guard (the RB1) it stands on the ram bumper.
- `veh.hApp`, `hDep` and `hBelly` already hold the lift (use `G(h)`); stock heights do not (use `Y(h)`).
- Meshes carry `userData.gear`. Gear inside a wheel node is on the tyre, so 66s do not shrink it with the stock wheel.

`node tests/gear-fit.mjs [rig ids] [card ids]` fits each card alone to each of the 35 wheeled rigs and fails for any group of pieces
that does not touch the rig (2.2 cm). It counted 231 before this and 0 after. `WITH=tire-66,lift-3` tries it on a build. Run it after
adding a card or a rig, or changing a model. Then look, since touching is not the same as looking right:
`node tools/rig-hero/gear-fit-shot.mjs OUT.jpg "tumbler,dune-buggy" "winch,snorkel;nitrous,rear-wing" [views]` from the repo root.
Building a rig with gear also got quicker (Wrangler with six cards 418 to 66 ms here), as it casts far fewer rays.

## Soft ground needs momentum

Sand, mud and snow let a tyre that keeps moving ride on top and swallow one that crawls: below `SOFT_SLOW` m/s a
tyre settles `SOFT_SETTLE` m deeper (times the ground's softness, the tyre's ground pressure and what airing
down saves), and the drag of that rut stops the rig. By `SOFT_FAST` m/s it is riding on top. Mud tyres settle
about half as deep in mud; snow settles deeper than its softness alone. `tests/mechanics.mjs` checks it: crawling
into level sand or mud bogs a stock Wrangler at street pressure, arriving with speed carries it across, airing
down lets it crawl across sand, and mud tyres keep going in mud. Lunchbox Headwall (Fins and Things) was eased
x0.9 because its sand approach now bogs the computer driver at street pressure.

## The Cybertruck model (`tools/rig-hero/cybertruck.mjs`)

Built by its own file on the detail kit's `studio` and on `panels.mjs`. The body side is described by four lines: rocker,
crease, upper edge and the flat top. `skin(s, d)` is that side with `d` measured from the crease, so the fold runs along a
grid line and stays sharp (`folds`). Each sheet is its own panel with real gaps; the stainless is a brushed-grain normal
and roughness map (`brushed.mjs`) packed into the glb, laid on by `grain`.
Rebuild: `node tools/rig-hero/cybertruck.mjs` (needs three in `tools/rig-hero/node_modules`, see above).

- Trail picker (Matt, 2026-12-23: "let's hide those for now"): only built trails and the states that have one are listed. The 17 unbuilt trails stay in `data/catalog.json`; they show again as soon as each is baked.

## Game-only rigs: Ineos Grenadier and the Tumbler

Two rigs that are not in Mud, Steel, and Glory, added on the owner's request (2026-12-24). The game is for fun and not for sale
(his words), which is why the film car is in it. Both are marked `art: true` in `js/rigs.js`: their garage picture is the game's
own render at `art/rigs/<id>.webp` (960x540, made from the in-game model), because there is no board game print to borrow.

- **Ineos Grenadier Station Wagon** (`tools/rig-hero/rigs/ineos-grenadier.mjs`): figures from the published petrol specification
  (281 hp, 331 lb-ft, 5,827 lb, 10.4 in clearance, 36.2 / 28.2 / 36.1 degrees, 2,922 mm wheelbase, beam axles both ends,
  3.0 L turbo straight six).
- **Tumbler** (`tools/rig-hero/tumbler.mjs`): the film car's published figures are 2.5 tons, 500 hp from a 5.7 L V8, about
  9 ft wide and 15 ft long, on 44 inch rear tyres. Everything else is an estimate from its proportions: wheelbase 3.0 m,
  13 in clearance, 55 / 24 / 38 degrees, 500 lb-ft. Assumptions made for the driving model, which has one tyre size and
  one track for all four wheels: it drives on a 38 inch tyre (drawn 33 inch at the front and 44 inch doubled at the rear,
  `wheelScale`), all four wheels are driven so the transfer case and lockers work as on every other rig, and its
  suspension counts as independent.
- Both generators share `tools/rig-hero/bodykit.mjs` (panels, tyres, saving). They follow the model rules in
  `tests/models.mjs`. Hooks in `js/rig-model.js` for the Tumbler: `wheelScale`, `openFront` (hides the stock front axle
  beam and dampers; the model has its own arms), `snorkelX`, and no roof rack; `js/gear-looks.js` skips its roll cage.
- `tools/vercel-build.mjs` and `tools/rig-hero/artifact.mjs` copy the `art` folder.

- **Rear sidewalls** (owner, 2026-12-27: "sidewalls on the back tires are not there"): the rear carcass was wound inside
  out, so its walls were culled and you saw through to the far side. `swampTyre` in `tumbler.mjs` keeps the paddles as they
  were over the detail kit's carcass. Nothing else on the model changed. `tests/models.mjs` now looks for a sidewall on
  every tyre of every rig. `save(..., baked)` in `bodykit.mjs` keeps a rebuild
  of the Tumbler or Batpod as it was: not shaded twice, not packed.
  With 66 inch tires the fill-in walls (`gear-looks.js`) stand at each tyre; they used to float beside the Tumbler's wheels.

### The Tumbler's jet and the Batpod (owner's request, 2026-12-24)

- **Look**: reshaped to the owner's reference photo: a low, wide armoured deck with the cockpit as its own pod (split
  screen, slit side lights), wedge plates on the flanks, rails behind the cockpit, and wide racing front tyres drawn
  0.3 m inboard of the driving model's track (`IN` in `tumbler.mjs`; `tyre(..., { lug: 0 })` in `bodykit.mjs`).
- **Jet**: `jet: true` on the rig. With the pedal on its stop (`drive > 0.96`) `physics.js` sets `jetOn` and doubles
  the drive force limit, which is double the torque and double the power. `game.js` `_jet` draws the flame on the
  model's `Afterburner` mesh and trails sparks; the engine voice adds a roar (`jet()` in `engine-sound.js`).
- **Eject Batpod** (gear controls, key E, Tumbler only): `game.js` `ejectPod`. The Tumbler is left burnt out where it
  stood, without its front wheels, and the same `Vehicle` object is refilled as the Batpod (`POD` in `rigs.js`, model
  from `tools/rig-hero/batpod.mjs`), so the HUD, camera and convoy carry on. It cannot be undone during a run.
- **The Batpod stays upright**: for `rig.pod`, `physics.js` swings the frame back to level whatever pushes it, and
  where it leans past about 6 degrees the tyres roll round the long axis instead (`podRoll`, drawn in `game.js` `_wreck`).
  It can still pitch end over end on a big drop. Its figures are estimates. The driving model has four wheels, so each
  tyre is two contact points 0.2 m apart; the right-hand wheel node carries the whole tyre.
- Not done: other players in an online convoy still see the Tumbler after an eject.
- **Front, second pass** (owner: "you're not getting the front right"): nothing stands ahead of the front tyres but a low
  carrier plate (it is what the approach angle is measured to, so `fo` stays 0.62); the hull starts at the axle line and
  the cockpit sits forward between the tyres with a wide V windscreen. `tumbler.mjs` measures from the datum `F0`.

### V8 swap power (owner's rule, 2026-12-24)

"If something has less than 300 horsepower, the V8 swap should double its horsepower": in `physics.js` the card doubles
power and torque on a rig whose stock `hp` is under 300 (Willys, FJ40, K5, classic Defender, Land Cruiser 80, Humvee,
Jimny, Grenadier) and adds a third on the rest. Doubling torque as well as power is my reading; he said horsepower.

## James Bond's DB5, Q Branch, and the Tumbler's weapons

- The Aston Martin DB5 (`aston-db5`) is a game-only rig built by `tools/rig-hero/rigs/aston-db5.mjs`, drawn from
  panels (see "Grenadier, Unimog, dune buggy and DB5, panel by panel"). Its figures in
  `js/rigs.js` are from memory (the web search gave no sheet): 282 hp, 288 lb ft, 3,311 lb, 98 in wheelbase. Clearance
  (5 in) and the angles are estimates. It has no low range. The computer driver needs about 22 lifts back to the trail
  on Hell's Revenge in it, with four spots it cannot drive: it is a low road car, and that is left as it is.
- Gadget parts are separate named nodes in the model (`Shield`, `Rams`, `Guns`, `Minis`, `Hatch`, `Passenger`,
  `PlateF`, `PlateR`, a `Slasher` in each wheel). The exporter drops hidden nodes, so they are exported visible and
  `js/gadgets.js` hides them. The loader numbers repeated names (`Slasher_1`), so find them by prefix.
- `js/gadgets.js` (`Gadgets`, made in `game.js` for a rig with `bond` or `jet`) adds one key to the action row, Q Branch
  or Weapons, that opens a panel of keys. DB5 (trimmed by the owner to six): ejector seat (overhead view for
  four seconds), miniguns (about 130 rounds a second), oil slick, smoke, tire slashers and mines
  (how those four work now: "The DB5's oil, smoke, mines and slashers", at the end). Removed on his word: machine guns, plates, rear shield, bumper rams, tracker, water jets, door phone,
  champagne; their model parts stay (shield hidden, plates fixed at BMT 216A). Tumbler: cannons, rockets, mines, stealth (lights out, sound
  down). Batpod: cannons, machine guns, grapple (a fast winch line fired 24 m ahead). Blasts shove rigs; nothing breaks.
- Reset Tumbler (action row, shown once the Batpod is out) puts a whole Tumbler back where the Batpod stands; Eject
  works again after it. The Batpod's tyres now also flip half a turn sideways on a slide, full lock above about 9 mph,
  or the handbrake in a turn (`podTo` in `physics.js`), one flip per event.

## Aired-down tyres

`Vehicle.squash` is how far the tyre sits lower: the sidewall (44% of the radius) gives 11% of its height at 12 psi
(a 33 in tyre: 0.45 in at 20 psi, 0.8 in at 12, just over 1 in at 8). The physics uses it as the loss of rolling
radius, so clearance and the belly drop by the same amount (it was a fixed 18 mm). `js/tyre-squash.js` draws it on
every rig: each wheel part is flattened at the ground and the sidewall bulges above the flat, in the hub's frame, so
the wheel still turns. Grip and flotation from pressure are unchanged.

## Afterburner card

A gear card of this game's own (not in Mud, Steel, and Glory).
`js/gear-looks.js` straps a jet to the roof of any rig, with a disc whose material is named `Afterburner`; from there it
is the Tumbler's jet: `Vehicle.afterburner` lights `jetOn` at full throttle and doubles the drive force, `game._jet`
draws the flame on the disc, and `engineOf` adds the jet's roar to the engine. A Jimny reaches 82 mph in 10 seconds on
the flat with it, against 59 without.

## Tesla Roadster (owner's ask, 2026-12-24)

- The second Roadster in its Rocket trim, from reports of the October 2026 reveal (1 MW, over 1,400 N·m through 8.4:1
  gears, just under 1,700 kg, 2,825 mm wheelbase, four 20 kW suction fans with dropping skirts, ten cold-gas thrusters
  fed from 690 bar tanks). Length, height, clearance and angles are estimates.
- The white Roadster uses separate wing, door and glass surfaces, forged wheel faces and ten nozzle bells.
  The four `Fan` groups, `Skirts` and `Wing` move independently inside `Body`. The gas outlets follow the game coordinates.
  With the Rig detail kit dependencies installed, run `node tools/rig-hero/rigs/tesla-roadster.mjs` from the repo root.
  The generator uses `detail.mjs` to bake vertex shading and pack the GLB. Use `DRAFT=1` only for an unbaked preview.
- `JETS` in `js/rigs.js` places the bronze outlets over the four recessed fans and the rear lift pipes outboard.
  Change it before rebuilding the body. Thrusters gear reports its fitted nozzle lips, with `CARD_JETS` as fallback.
  `js/vapour.js` draws cores, world-space wakes and terrain wash in one instanced batch independent of tyre spray.
  Run `node tests/vapour.mjs` from the game folder to check budgets, reduced motion, drift and expiry.
  At night the gas is lit white by a cool light at the nozzles (`glow`), with only a trace of the tail lamps; jets and
  columns thin out into the ground bank (`axial`, `height`) so they never end in a straight line. Hovering costs one draw
  call and under 0.1 ms of script a frame (roll: 330 parcels on Medium).
- `rig.rocket` gives it the SpaceX panel in `js/gadgets.js`: Fans (`veh.suck`: tyre grip times 2.2 and half its
  weight again pulling it down, skirts drop, a whine), Fly (hover 2.2 m up; gas and steering fly it), Jump, Kickflip,
  Backflip, Flat spin. `veh.man` in `physics.js` is the flight: the thrusters turn it one whole turn about an axis,
  level it, and slow the fall below 1.8 m so it sets down.
- At full throttle the rear four nozzles fire, as the Tumbler's jet does: motor force doubled, plus 2.2 g pushed
  straight on the car (thrusters do not need the tyres). The gas never runs out; the real car has five or six seconds.

## Tracks: paved circuits (owner's ask, 2026-12-24)

- "Tracks" is a choice after the states on the trail picker (state id `TRK`). A track is an entry in
  `tools/rig-hero/tracks.json`: its lap as `line` (lon, lat), its named parts, its width. `catalog.mjs` adds them.
- Where the line comes from: OpenStreetMap's `highway=raceway` ways (© OpenStreetMap contributors, ODbL), read from
  api.openstreetmap.org (the owner allowed that host), because Overture leaves raceways out. Nordschleife: the ways
  joined into one 20.7 km lap from T13, with OSM's own names for its parts.
- Heights are the open worldwide elevation tiles, about 10 to 30 m detail: the lap's rise and fall is real, banking
  (the Karussell) is not there. `bake.py` with `paved` lays the road level across its width on the line's own
  smoothed profile, sets the surface to asphalt (`ASPHALT`, class 8: grip 1.02) with grass verges, and keeps trees back.
- `js/track.js` draws the road, kerbs where it bends, guard rails and the start line. The rails do not stop a rig.
- On a paved track a rig's top speed follows its power (`physics.js`, `vlim`); trails still hold everything to 62 m/s.
- One lap is one run: the clock stops at the finish and the best time is kept like a trail's.

## Cities: downtown Salt Lake City (`js/city.js`, trail `k20`; owner's ask, 2026-12-24)

A city is a square of real streets to drive round freely, listed with the tracks. `tools/rig-hero/cities.json` holds each
one (its box, the corners its tour runs through, its sights); `python3 tools/rig-hero/city.py k20` bakes it and
`catalog.mjs` lists it. The first is 2.0 by 2.3 km of Salt Lake City round Temple Square, from 400 South to the Capitol.

- **What is real**: every street, its width from the mapped lanes, the trees, lamps, traffic lights, lawns, tram rails and
  the wall round Temple Square are OpenStreetMap's (read from api.openstreetmap.org, cached under `$RH_CACHE/slc`).
  Building outlines, heights and roof shapes are Overture Maps' buildings and building parts: the temple's six spires,
  the Tabernacle's dome and the Capitol's dome come from those parts, not from hand modelling. Where a building has no
  height it gets one by rule from its kind and size.
- **What is by rule**: walls and windows (a shader in `city.js` works them out from metres along the wall and up it; seven
  kinds: glass tower, office, brick, car park, house, stone, big hall), crossings and lane lines, the figure on the
  temple's tallest spire and Eagle Gate (four arms over State Street with the eagle on top, placed at its mapped spot).
- **Ground**: the 10 m elevation tiles, smoothed in town. The 8 m grid in 0.1 m steps is the street level; the 1 m tiles
  are that grid interpolated plus 0.10 m inside the blocks (`KERB`). So `world.coarse(x, z)` is the street level anywhere,
  and everything `city.js` draws sits on it: pavements 0.15 m up with a kerb face, paint 3.5 cm up.
- **Solid**: walls of anything that reaches the ground, tree trunks, lamp and signal posts, the gate's piers
  (`City.collide`, a 16 m grid of wall stretches and posts, tested at the rig's nose, middle and tail once a frame).
- **The tour**: `meta.path` is a 3 mile signposted drive (amber arrows on the street) from Delta Center along South Temple,
  round Temple Square, down State Street to the City and County Building and back up through Eagle Gate to the Capitol.
  The sights are the lap's `sections`. Leaving it is allowed (no "off the trail" hint); coming back anywhere picks it up
  again, and a run only counts as a time if 80% of the tour was driven (`City.step`).
- **Graphics pass** (owner's ask, 2026-12-24): the wall shader adds window frames, sills, blinds, shop fronts with sign boards, a
  cornice or cap at the roof line and round-headed windows on stone buildings; flat roofs sit 0.8 m below their walls (a
  parapet) and carry plant rooms; tree crowns are several lumps shaded from below; parked cars (three shapes, eight paints,
  solid) stand along the kerbs of streets 12.5 m and wider, placed by rule, not surveyed.
- **Map** (`js/city-map.js`; owner's ask, 2026-12-24): a Map key in the rig's action keys (Q) opens the city from above: streets,
  buildings, trees, the tour and the named sights, the rig as a red arrow. Drag to move it, pinch or wheel to zoom. A tap
  sets the rig down there, facing along the nearest street; a tap inside a building or against a wall lands on that street.
  The game is paused while it is open. Only cities have it so far.
- Not there yet: traffic and people, signs, night lighting beyond lit windows, the ground beyond the square
  (it is plain), and the look of the buildings is generic apart from their real outline and height.
- Check: `node client/games/rig-hero/tests/shot.mjs out.png "?trail=k20&hook=1" 393 852 20 mobile`; `PRE="g._spawn(4200); g._camera(0.1,true);"`
  in front of it jumps to a place on the tour (4200 is State Street below the Capitol).

### Boston: the Freedom Trail (trail `k21`; owner's ask, 2026-12-24: "I really only care about the Freedom Trail")

The same baker and the same `js/city.js`, with what an old harbour town needs. Everything below is switched on by the
city's entry in `cities.json`, so Salt Lake is untouched.

- **The tour is the mapped walk** (`"trail": "Freedom Trail"`): the OpenStreetMap route relation of that name, taken
  site to site in the order of `sights` (the 16 official sites, Boston Common to Bunker Hill). Its stretches do not all
  touch, so the nearest ends are joined. It runs along pavements, so it is eased 2.6 m off walls and water; where two
  buildings leave less room than a rig is wide, the plain one gives up its corner (13 do); trees and lamps it brushes are
  drawn but not solid (`soft`), and nothing is parked on it. `lift` in `city.json` says, every 2 m, whether the route is on
  a street, a square or a pavement, so the line is drawn at the right height.
- **Dead ends**: where the walk goes up to a site and back, the route gets a turning loop (7.5 m) on the nearest open
  ground. The walk stops at the Navy Yard gate, about 100 m short of the ship, so there the route runs on across the
  pier to a loop beside her.
- **The red brick line** (`"line": "brick"`): drawn from end to end with the orange arrows on it; the game's own orange
  line is switched off here, because it sat on top of the brick.
- **Water** (`water` in `city.json`): the sea side of the mapped coastline plus mapped rivers, less piers, bridges and
  the route. The elevation data reads water as 0, so the banks' height is carried across: the bridge to Charlestown is a
  level causeway with rails, not an arch. A stone rail runs round every water's edge and is solid: there is no driving in.
- **Landmarks**: USS Constitution is a ship built in code (hull, gun stripe, three masts, yards, rigging, ensign) on
  her mapped berth, bow to the harbour (she is turned round each year; this is one of the two). Bunker Hill Monument
  tapers. The State House dome is gilded. Steeples and cupolas are Overture's building parts (Old North, Park Street,
  Old State House, Faneuil Hall). `markStyle` makes the named landmarks red brick with round-headed windows and no shop
  fronts. Burying grounds get rows of slate headstones by rule (not solid).
- **Streets** are narrower (`"streets"`, `"walk"`), and plain buildings under seven floors are brick (`"brick"`).
- **The camera** (both cities): `City.sight` brings the chase camera in to the near side of a wall that would hide the rig.
- Checked: the autopilot drives all 5.5 km with no hits (`node tests/shot.mjs out.png "?trail=k21&hook=1" 960 540 1700`).
- Not right: the ground beyond the square is bare; few street trees are mapped outside the Common; King's Chapel, the
  Old Corner Bookstore and the Old South Meeting House are plain blocks (no parts mapped for them); the Charlestown
  bridge is flat; elevated roads and the tunnels are left out.

**The Boston look** (owner, after the first build: "Looks like Boston still has the worst graphics"). Three keys in
the city's `cities.json` entry turn it on, so Salt Lake is untouched:
- `paved: "brick"`: everything in a block that is not lawn is brick paving (herringbone, drawn in `city.js`), not a
  kerb strip round bare dirt. Lawns keep a paved border, parks and burying grounds push the street a pavement's width
  back from their railings, and mapped footpaths through lawns are gravel. Each lawn is a hole in its block; the bake
  cuts a hair-wide slit from every hole so the outlines it writes have no holes (the triangulator got those wrong).
- `plant: 8.5`: trees and lamps by rule along the kerbs of streets at least that wide, clear of corners, buildings,
  water, mapped trees and the route. These are not surveyed trees.
- `narrow: true`: parked cars down one side only.
- Fronts: the facade shader's `uTown` uniform (set for a city with `line`) gives laid brick, stone lintels, a front
  door with a white surround on house fronts, dark painted sign boards on a share of blocks, and a stone cornice.
  The trail's brick line has pale stone edges so it reads on brick paving.

**City trees** (owner: "The trees are still the old poor graphics one in Boston"). Both cities now use the trails'
leafy trees: `cityTrees()` in `js/scenery.js` builds a street tree (clear trunk, forked limbs, crown of leaf sprays)
in three shapes with the trails' leaf material, sway and leaf shadows. `city.js` keeps them in 192 m groves; a grove
within about 130 m of the rig shows the full tree (about 800 triangles), the rest a plain one (about 200), and Low
quality always the plain one.

**City traffic** (owner, 2026-12-24: "I'm okay with city traffic for Salt Lake and Boston, but not Monaco"). On for a
city with `"traffic": true` in `cities.json`; `js/city-traffic.js` drives it, `js/city-cars.js` builds the bodies.
- 28 cars (12 on Low) live within 280 m of the rig on the city's own streets; one left behind is put back ahead. They
  keep right, queue, stop at the lights the city shows, wait at a junction for anyone whose way through meets theirs,
  and brake for the rig. It is made-up traffic on real streets: turn restrictions are not read.
- The bake writes `c` for each street: how far left and right of its middle line stays clear of pavements and
  buildings. A stretch with no room for a lane gets no cars.
- The rig can never be walled in: a car it blocks pulls over, can be nudged aside, after 5 s drives on unless the rig
  is square in front of it, and after 25 s is taken away. Nudging does no damage.
- Walk signals on the light masts share the lights' clock: figure, flashing hand, steady hand.
- Three made-up bodies (saloon, SUV, pickup), used for parked cars too: full near the rig, plain further off.
- `k20`'s ground was baked by an older `city.py`; only its `streets[].c` came from a new bake, so a full rebake will
  change its tiles a little.

## The drag strip (`js/drag.js`, trail `k3`)

The third entry under Tracks is not a real place: a dead level two-lane strip, 1.55 km long, laid on the Bonneville salt
flats (`tools/rig-hero/tracks.json`, `drag: true`, `flat: true`; the bake levels it and `meta.drag` switches the game over).

- The progress box is replaced by the strip's keys: 1/8, 1/4, 1/2 (mile) and Start. Start runs the tree: three ambers half
  a second apart after a random wait, then green. The rig is held on its brakes on the line until it gets throttle.
- Timing is a real strip's: reaction is green to the nose rolling 0.3 m past the line, elapsed time is from there to the
  finish line, trap speed is the speed across it. Crossing times are interpolated inside the physics step. Leaving before
  the green is a red light and loses.
- The other lane is the convoy rig (the same rig as the player's when none is picked), kept in its lane by `Drag._cpu`
  and driven by `DragDriver` (`js/race-driver.js`) at Easy, Medium or Hard, the key beside the distances (`save.dragLevel`; see
  "How hard the levels are"). It is always the same rig, only driven worse. Winner is the lower reaction plus elapsed time.
- Online, Start asks the others first ("Keeping friends together"); then the one who pressed it sends `drag` (distance, wait) and every browser runs the same tree; each rig is timed in
  its own browser and sends `dragdone` (the server's `EVENTS` list in `server/rigRooms.ts` allows both). Lanes are by id order.
- **Line up is the next run** (owner, 2026-12-27: "it doesn't start the drag race over again"): it puts the rigs on the line
  and the lights follow by themselves; with others here it asks everyone (`ReadyCheck`). Enter does the same as the key,
  and on a controller Start or Line up is the first thing on the rig wheel (it was not on it at all).
- **Nothing takes a rig off the line before a run.** What did: another rig in the same lane (a driver who comes back into
  the room, with a new rig or after a dropped connection, has a new seat, so the lanes change over; `still` lets nothing
  push a waiting rig, and `start` puts everyone in their own lane), a thumb still on the gas from the last run (`held`:
  the gas counts once it has been let go), and a jump through time in progress (`Gadgets.home`).
- A driver who only rolls off the line is not on a run after 10 s, so the next lights include them (`racing`).
- Best time and trap speed per rig and distance are kept in the save (`save.drag`).
- Check: drive it with `?trail=k3&hook=1`, `game.drag.start(i, wait)` and
  `game.tick`. A stock Wrangler 392 runs the quarter in 12.2 s at 110 mph (the real one: about 13.0 at 104).

## The freestyle arena (`js/arena.js`, trail `k4`; owner's ask, 2026-12-24)

The fourth entry under Tracks is not a real place: a stadium floor, 124 by 80 m with round corners, for Grave Digger.

- **Ground**: `python3 tools/rig-hero/arena.py && node tools/rig-hero/catalog.mjs` writes `data/k4/` (nothing is fetched): a dead
  level dirt floor in rolling parkland, `meta.arena` (`floor`: half length, half width, corner radius; `y`). `tracks.json` has
  the entry (`arena: true`), which the catalog passes on so the trail list shows what is in it and the best freestyle score.
- **What stands on the floor** is made in the browser, and the physics reads the same numbers: `World.props` (set by the
  arena) adds a height at a point (`add`) and names its surface (`surf`); `World.height` and `World.surface` ask it. Every
  shape is a profile along its length times a profile across it (`_ramp`, `_car`, `_bus`), or a round mound. The layout
  (`_layout`): the Wall in the middle (3.25 m, its faces curl up to 60 degrees), a row of six cars and a row of eight
  between ramps, a deck of three shipping containers 2.6 m up with a ramp at each end, two buses to jump, dirt in the
  corners, a few wrecks. The edge of the floor is a concrete bank (1.9 m up per metre out) under the stands.
- **Cars and buses crush**: a wheel carrying weight on one presses it down (to 45% of its height, a bus to 62%), and the
  drawn car is pressed the same amount. Start puts them all back.
- **Freestyle**: Start gives 90 seconds from the first touch of the gas. Scores: air (time and height), backflip and front
  flip 2,500, barrel roll 2,000, spins, wheelie and sky wheelie, nose wheelie (moonwalk in reverse), two wheels, donuts
  (three turns or more is a cyclone), cars 150 and buses 400. Each trick adds a quarter to a multiplier (to 4) that lasts
  5 seconds. A jump is judged 0.4 s after it lands and only counts on its wheels; a bounce is part of the jump it came from;
  the body on the ground the wrong way up is a crash. The best score per rig is `save.freestyle[rig id]`. With the clock
  stopped it is free driving and tricks are still called out. The scoreboard over the far stands shows the same score.
- **In the air the pedals turn the rig** (arena only, any rig): gas brings the nose up, brake drops it, steering rolls it
  (`AIR_PITCH`, `AIR_ROLL`, up to `AIR_MAX`), and with hands off it stops turning (`AIR_DAMP`). So a backflip is: hold the gas
  up the Wall and through the air, let go as the wheels come round. The camera holds its direction through a flip.
- "Back to trail" is "Flip upright" here: the rig is set on its wheels where it lies, at no cost. It also happens by
  itself after two seconds on the roof, or over the wall.
- **Rear steering** (`rig.rearSteer`, degrees; Grave Digger 24): the rear wheels turn against the fronts, all of their lock
  below `REAR_STEER_FULL` (3 m/s) and none above `REAR_STEER_OUT` (10 m/s). A "Rear steer" key (Q) with the gear keys turns
  it off and on; it works on any trail. Full lock at a walking pace: a circle 3.8 m across against 8.2 m without.
  In the arena (`spool`, set by `Arena.stage`) both wheels of its axles drive with Stock capability too, or it could not spin donuts.
- Check: `node client/games/rig-hero/tests/arena.mjs` ("Arena check passed."): a landed backflip, crushed cars, the
  turning circle, a cyclone, the wall, Flip upright, a stock Wrangler.
- **How it looks** (second pass, the owner: "I think you can do better graphics than that"): two tiers of stepped rows with
  a walkway and doorways between them and a roof over the top tier; a person in nearly every seat (a body, a head, some
  standing with their arms up; about 44,000 at high quality, fewer at medium and low, one mesh); camera flashes in the
  stands, more of them during a jump or a combo; advertising boards, a ribbon of lights and flags; light towers with a
  glow; tyre marks, ruts and damp patches laid over the floor (the ground's own fresh tracks still show under them); cars
  and buses made from a side view pushed out to width, with glass, lamps and bumpers. On the trail's default time of day
  the arena is a night show (`TIMES.stadium` in `js/scenery.js`, `game.stadiumNight`): a dark sky, the one shadow-casting
  light high overhead as the floodlights, and a soft fill. Any time of day chosen in Settings is used instead.
- **The crowd is heard** (`js/crowd-sound.js`; the owner: "a low baseline and then incrementally louder cheering depending
  on how awesome the trick is ... maybe some disappointment sounds if you don't stick the landing"; then, of the first
  try, a filtered drone: "That doesn't really sound like people, keep trying"). No sound files. Every voice is sung by a
  small model of a throat and mouth (`sing`): the buzz of the vocal folds at a moving, slightly unsteady pitch, with
  breath, through the four resonances of a mouth on a vowel (`VOW`), which move as the vowel changes; men, women and
  children differ in pitch and mouth length. While the arena loads `bakeCrowd` makes, from that: people talking, all far off (the owner on near talkers: "a weird bumbling noise"; made-up syllables heard close are babble)
  (syllables, pauses, consonants; the murmur), 240 shouts of "yeah", "wooo" and "aaah" (the roar, heard through a filter
  that opens as it gets louder, "oooh" to "aaah"), one falling "ohhh" from a hundred people, a few single shouts, and claps.
  Three numbers move the levels: the baseline murmur; `excite`, what is happening now (air time, how far round a
  flip is, a held wheelie, donuts, the multiplier), so the noise builds while a jump is still in the air; and
  `cheer(k)`, set by each landed trick from its points with the multiplier (a crushed car about 0.2, a backflip about 1),
  which dies away into applause, with single voices close by shouting over the big ones. `groan(k)` is a hundred people's
  falling "ohhh" that cuts the cheer off:
  a jump that does not land on its wheels (bigger jump, bigger groan), or going over on the floor. The end of a run gets
  a cheer sized by the score. It plays through the game's own sound (starts with the first touch of the gas, obeys the
  Sound setting) and fades out when the game is paused. Check: `node client/games/rig-hero/tests/crowd-sound.mjs`
  ("Crowd sound check passed."; levels and balance only. Give it a file name and it writes what it rendered as a WAV;
  a spectrogram of that is the only other check there is from here, and it shows harmonics that glide and stop, as voices
  do. Whether it passes for people is for ears to say).
- Not done: other drivers in an online room do not see which cars you crushed or your score (each browser has its own);
  nobody has driven it by hand on a phone yet, so its frame rate there is not measured.

## The demolition derby (`js/derby-core.js`, `js/derby.js`, `js/wreck.js`; owner, 2026-12-28: "its own gaming mode ... any body parts that can fall off, tires that can pop, systems that can become disabled ... vehicles with weapons to actually do damage ... some vehicles are more armored than others")

Its own mode on the home screen: 1 to 5 computer rigs in a pit 76 by 50 m, last one running wins. It has damage always; everywhere else
it is a switch (next section). `game.derby` is not there in any other mode.

- **The rules** are in `derby-core.js` and draw nothing, so Node can play whole heats. `Damage` is one rig's state: five sides, engine,
  gearbox, radiator, steering, weapons, four wheels (over half gone the tire is flat, at nothing the wheel is off) and ten panels. A hit is worth
  the speed it takes out of the rig, so a heavy rig hurts a light one more; the rig that drives into another is braced and hurt less.
  What gets past a side grows as that side is beaten flat. Engine or gearbox at nothing, three wheels gone, or boiled dry: out.
- **Armor** (`armorOf`): divides what lands by 1 + 4 x armor. Tumbler 0.7, Aston Martin 0.4, Humvee and Cybertruck 0.3, the tank 1, the walker 0.95. `rig.armor` in
  `js/rigs.js` wins over the table. Skid plates and a roll cage from the gear cards add a little.
- **Weapons** (`WEAPONS`): what each round does, and how long until it works again. `js/gadgets.js` asks `derby.arm(id)` before anything fires and reports
  through `derby.round`, `burst` and `slash`; `js/cannon.js` reports to `game.strike`. Computer rigs fire through `RivalArms`, the same gadgets without a screen.
  The film cars cannot fly or eject here. A front beaten in puts the weapons out.
- **The drivers** (`DerbyDriver`): pick somebody near and hurt, aim where they will be, back out after a hit, turn round and use the tail once the nose is gone. Easy
  drives slower and mostly leaves you alone. Two rules end a heat that would drag: metal tires (`TIRED`), and 55 seconds without a hit is counted out.
- **The metal** (`Wreck`): when the pit loads, each rig's body is thinned to a budget (`BUDGET`, by graphics quality), cut into panels along where they
  meet, and its big faces divided so they can fold. After that a hit moves points near it. Loose panels hang, then come off as `Scrap`. Nothing was
  remodelled for this: the cuts are boxes worked out from the rig's own measures. The damage log (`Damage.log`) is all `Wreck.play` reads.
- **The tank** (`Hull`) keeps its own model: it does not dent, it sparks, and a thrown track is gone. Nine seconds between rounds here, not 4.5.
- **Two on one screen, and friends in a room** (`js/derby-link.js`; owner, 2026-12-28: "split screen and online Derby play"). Up to six rigs, people first and the computer's
  in what is left (0 to 4, picked by the host). Each game drives and damages only its own rig; the lead (the host's game, or the left half) also has the computer's.
  A hit is worked out by the game that owns the rig that is hurt, and its damage log goes to the others, who replay it on their own `Wreck`. So everybody sees the same
  damage, and nobody can be hurt twice for one crash. Your own rig is thrown by what you see; a crash the other one saw first arrives as `RAM`, and for `ECHO` (0.35 s)
  after a crash the late picture of the other rig does not throw yours again. Records and their numbers are listed at the top of the file.
  - The pit is a place of its own in a room, `PIT` = `k99` in `js/net.js`, standing on the stadium's ground (`groundOf`). Friends join with the ordinary code. The host's
    sheet shows who is here and starts it; who comes later watches and is in the next one. If the host leaves, the next one takes the computer's rigs over where they are.
  - **The room server** passes it on with one new message, `rig:pit` (`server/rigRooms.ts`), so it has to be redeployed with the site. A server without it is noticed
    (`net.canPit()`) and the sheet says so; split screen does not need it.
- **The floor and the handling** (owner, 2026-12-28: "it's a little hard to drive in the demolition derby. Is it mud or dirt? ... it should definitely
  just be dirt"). It always was DIRT, flat and without ruts, but it was drawn dark and damp. `meta.clay` (set in `game.js` for every derby) gives it a dry
  tan colour in `terrain-view.js` and pale marks in `arena.js`; the freestyle arena keeps its dark floor. `CLAY` in `derby-core.js` is how it drives:
  1.2 times dirt's grip, a quarter more steering lock, and less of a loose rig's late steering. `js/derby.js` puts it on `world.clay`, for every rig in the
  pit; with no `world.clay` nothing in the physics changes. Steering damage is gentler too, here and with the Damage switch: a bent axle or a lost front
  wheel pulls by `PULL` (0.06), and a lost wheel locks only the rear axle. The trail coach is silent in the pit.
- **Checks.** `tests/derby.mjs` (rules, no browser), `tests/derby-sim.mjs [heats] [level] [rig,rig,...]` (whole heats, who wins, how long; run it after changing any
  number above), `tests/derby-ui.mjs` (the screens, a hit, the weapons, the tank, the camera; `ONLY=` runs one part), `tests/derby-split.mjs` (two halves), `tests/derby-online.mjs`
  (three browsers, the real room code, 0.1 s of delay), the `derby` scene of `tests/hud-overlap.mjs`. After a change to `js/contact.js` run all of them: the derby uses `touch` and `HIT`.
- **Not done.** Heats last 2 to 5 minutes. The balance was set by computer drivers against each other,
  not by a person. The cuts leave a faint seam on flat dark bodies (Tumbler, Cybertruck). Nothing was timed on a real phone, iPad or laptop, or played over a real network.

### Arenas, ways to win, classes (owner, 2026-12-31: "I would like some more options for arenas. Not just one open pit ... more ways to win. King of the Hill, capture the flag, waves of rivals"; of classes, "those can be presets. I want to be able to be whatever class I want")
- What can be picked is three lists in `js/derby-picks.js` (no three.js in it): `ARENAS`, `GAMES`, `CLASSES`. Kept in `save.derby.arena`, `.game`. New arenas and games go at the END: a room's messages name them by their place. `?arena=roof&way=flag` in the address picks them for a test.
- **Arenas** (`js/derby-arenas.js`, class `Yard`, rules only, runs in Node): pit, jumps, yard (containers), mud, crusher (rams), squeeze (closing walls), lake (ice opens in holes), roof and carrier (gaps in the edge), volcano (lava creeps in), coliseum (pillars fall), quarry (two deep pools beside a causeway). `solids` stop rigs and shells, `props` are ground, `shun(x, z)` above 0 is somewhere a rig is lost (computers keep clear), `danger` ends a rig: "Off the edge", "Through the ice", "Melted down", "Drowned" (never one with `rig.swims`). Times come from the heat's clock, so every game of a room agrees without messages; only a toppled pillar is sent (`FELL`).
- The open ones stand `BASE[id]` metres over the stadium's ground, which is hidden with its trees and hills (`game.wild`, `view.group`); the sea and the quarry's pools are the game's own water (`world.sea`). Drawn by `js/derby-yard.js`: `openGround` for those, `insidePit` for what stands in the stadium's pit, `GameView` for the hill and the flags.
- **Ways to win** (`js/derby-games.js`, `heat.rules`): hill (most rigs in the ring scores, 30 s, or best after 300), flag (always two sides, 3 flags, or best after 360; with both flags carried for 25 s, `FLAG.both`, one counts without your own at home), waves (people against up to five computers, a few at a time, ordered by `threat`; some repairs between waves; a wrecked friend is back with the next). In hill and flag a wreck is back after 6 s, whole. The Batpod does not launch in these. Online the lead decides and sends `GAME` (score, flags, wave); `BACK` and `PATCH` are a rig's own. The best wave is kept per level (`save.derby.waves`); the other two keep no best.
- **Classes**: small, truck, armed, giant, worked out from the rig by `classOf` (`cls` on a rig in `js/rigs.js` wins). A class is only a way to pick: yours is a short cut to a rig of it, a rival can be an exact rig or "any" of a class, and Who you face can be one class for all. `cpu: false` keeps a rig from being drawn for a computer.
- Who else is in there: Kestrel climbs and hangs webs from containers, rocks, jets and stacked cars (`Sites.arena`, js/sling-sites.js; the rams and pillars only push him). Animals that swim do not drown, and do not steer round the quarry's pools. The Coppersmith on its feet walks round what stands there and round every edge (`_spar`). The knockout replay's camera keeps out of boxes (`Yard.within`), and a way to win other than the last one running has no replay.
- **The T-Rex behind the coliseum's gates** (`WILD` and `Heat._wild` in `js/derby-core.js`, `wildOf` in `js/derby-picks.js`; only when the last rig running wins). One car more, `c.wild`: on nobody's side, in no count, list or place. It waits like a wave's rig (`gone`, `bench`); at 45 s the gate `c.gate` (from the heat's seed, so the same in every game) goes up and it walks in from behind the wall (`c.coming`: no wall for it until it is inside), roars, and goes for whoever is nearest. Computers do not look for it but fight back. It has a T-Rex's moves at a fifth of the force and a tenth of the hide, and the easy driver: with five ordinary rigs it wrecked 0 to 3, 1.6 a heat (10 heats, computers only). Online the lead drives it, `BACK` lets it out for the others, and whoever takes over from a lead takes it too. Checks: `tests/derby-wild.mjs`, `tests/derby-wild-online.mjs`.
- Checks: `tests/derby-games.mjs` (computers play whole heats in every arena and every way, no browser; `ONLY=arena:lake`, `robot:lake`, `beast:lake` or `flag:roof` for one), `tests/arenas-guests.mjs` (Kestrel, hooked bumpers and the knockout replay's camera in every arena; `ONLY=lake` for one), `tests/arenas-split.mjs` (two halves agree on flag, hill, waves, pillars), `ONLY=ways tests/derby-ui.mjs` (setup and result cards). Pictures: `node tests/arenas-shot.mjs OUT lake:last,roof:flag 8 393 852 medium trail`.
- Not covered: a real phone, a real network, a person playing it. Points, times and how fast ice and lava come are guesses.

### Teams (`js/teams.js`; owner, 2026-12-28: "the option of team battles, split however you'd like to, for demolition and whatever, whether it's with friends or with computers in the demolition derby or impromptu")
- Two sides, Red and Blue: `team` 1 or 2 on each car, 0 for all when there are none. `mates` in `js/derby-core.js` is the only place that says who is on whose side. Mates shove each other but take no damage from each other, by bumper or weapon; their mines let them by; a computer never goes for one; a touch does not count against the idle rule. Your own mine still hurts you.
- A heat ends when only one side has a rig running (`Heat.settled`). Everybody on that side has won, wrecked or not (`Heat.won`), and is placed before the others. The idle rule holds until then. Team heats do not count for the best result kept per level.
- Picking them is the same four keys everywhere: Off (to begin with), Even, Together (the people against the computers; only with two or more people), Custom. A tap on a name moves it over, and turns whatever was picked into Custom. Each side keeps at least one rig, and with fewer than three rigs there are no teams. What was tapped is kept by seat (p1, c1); if somebody leaves and a side is empty, it is shared out again (`sides`).
- Where: the derby's own screen, the split screen's set-up, the room's sheet before an online derby (the host picks, the others see it: record `SIDES_ARE`; the sides themselves go at the end of `SETUP`, so the room server knows nothing), and the sheet for a demolition on the spot.
- On screen: `2 v 3` in the sides' colours instead of `5 left`, names and plates in the side's colour, a green dashed ring and "Teammate" when you aim at one, no hit marks on them, results by team.
- Checks: `tests/teams.mjs` (`ONLY=rules|derby|split|online|spot`). My choices, not the owner's: two teams and no more, no damage between mates, Off to begin with.

### Hits that feel heavy (`js/wreck.js`, `js/tangle.js`, `js/impact.js`, `js/replay.js`; owner, 2026-12-31: "metal that folds where it's struck, bumpers that hook and lock together, a brief slow-down on a huge hit, and a replay of the final knockout")

In the derby and in a demolition on the spot, alone, on a split screen and online. How much damage a hit does has not changed.

- **Folding** (`Wreck._crumple`). A crash of more than 2.5 presses the metal to a flat line across the width the two met on (`HIT.wide` in `js/contact.js`), and what is behind goes up out of the hood in a tent and in pleats. The pleats stay in the same places hit after hit. `Damage.fold` shortens that end of the body too (`folds(d)`, to 0.34 m at most), so the next rig meets the metal where you see it. `Damage.reset` and the body repair make it whole.
- **Hooked bumpers** (`Tangles`). Rigs that meet at 4.2 m/s or more with a bumper still on one of them are caught about one time in three, more often when faster or when the bumper already hangs. Each drags the other about until somebody has pulled for 0.9 to 1.7 s of the lighter rig's weight, or for 6.5 s at the most, and the weaker bumper usually comes off. Teammates, tanks, walkers, diggers, the Batpod and Kestrel never catch. In simulated heats: 5 to 8 a heat, mostly 1 to 5 s. Online the game of the rig that comes first decides and tells the other (records 22 and 23 in `js/derby-link.js`, 48 and 49 in `js/brawl.js`).
- **Slow-down** (`Impact`). A hit of yours, dealt or taken, of 15 or more damage, or the one that finishes somebody: a fifth of the speed for 0.3 s, back to normal in 0.35 s, and not again for 5 s. Two halves of one screen slow together. Never with friends in a room, whose games would run on. The camera does not shake: the owner had all of that taken out.
- **Knockout replay** (`Replay`). Kept in memory only while three rigs or fewer are running. When a heat ends with a real blow in its last four seconds, that blow is shown once more from the side, in slow motion, for about five seconds; then come the results. A tap, a key or a controller button skips it. There is none for a rig that was counted out or left, for Kestrel, or when `heat.game` is set (modes that are not won by wrecking). The game itself stands still: the rigs' places are borrowed for each picture and given back (`show`, `back`).
- **Check:** `node client/games/rig-hero/tests/heavy-hits.mjs` ("Heavy hits check passed."), and the hooked bumpers of both halves in `tests/derby-split.mjs`.

### The Batpod in the derby (`js/batpod.js`; owner, 2026-12-28: "even to the point where if like the Batmobile or the tumbler breaks, then it automatically launches ... he has the weaker gun, and he's going to have a whole lot less health, and then once it breaks, he'll just fall off the bike")
- A Tumbler that would be out for its engine, gearbox, wheels or heat has `Damage.spare`: `kill` sets `bail` instead of `dead`, and whoever steps the rig calls `launch`. Eject Batpod does the same at any time after the start. Being counted out, or leaving, ends it as it is.
- The vehicle object stays the same and is made into the Batpod (`remake`); `Damage.become` starts it whole with the score so far, and nothing hurts it for 1.4 s. It has the light guns only. Five hits of 20 finish it, against 143 for the Tumbler and 9 for an old Toyota (`tests/derby.mjs`).
- `Husk` is the burnt Tumbler (gone after 7 s in a heat). `Fall` is the bike going over and the rider rolling clear and getting up: looks only, on every screen.
- `Stock` keeps loaded models ready, as many Batpods as there are Tumblers: `buildRig` takes a loaded model apart, so each serves once.
- Online: record `BIKE` in `js/derby-link.js`, and bit 128 of a report's flags, so a friend who misses the message sees it from the next report. Computer Tumblers do the same.

## A demolition on the spot (`js/brawl.js`; owner, 2026-12-28: "you can be on any map and do an impromptu race or an impromptu demolition, and then it will automatically turn on ... the damage and stuff, and the last man standing")
- With friends in a room or on a split screen: the Demolition key beside Race asks everyone (`ReadyCheck`, data `CALL` = -1). The caller's game works out the places (`pitch`) and sends them; each game sets its own rig down, says when its ground is there, and the lead starts 3, 2, 1. Not in the derby, recovery jobs or a race set up from the menu, and not while a race is on.
- Since the same evening there can be computer rigs and teams in it, and it can be had alone. The key (alone: **Demolition here** in the pause menu, `game.spot()`, which makes `Harm` and `Brawl` the first time) opens a sheet, `app.spotSheet`: computers 0 to 4 (1 to 4 alone; six rigs at most), how good, teams. It is kept in `save.brawl` and a second time is one tap (Ask everyone, or Start). Again on the result card asks at once with the same setup; Change opens the sheet.
- The computers are ordinary unarmed rigs from the derby's Mixed list, numbered from 900 (`BOT`). The keeper's game drives them (`Brawl.step`, the derby's `DerbyDriver` with a ring for a pit, `pit.open`), and tells the others where they are (`WHERE`, 12 a second), what they have been through (`LOG`, `STATUS`) and whom they met (`RAM`), all in the derby's own records. A hit between one of them and any rig is the derby's `clash`; between two people it is still `js/contact.js` and `Hurt.met`. One that has not moved for 8 s is set back on a free starting place at no cost. Terrain does not damage them. If the keeper leaves, the next one drives them on (`_adopt`).
- Alone, the convoy rig is out of sight while it lasts, the menu pauses the game, and Damage goes back to how it was.
- Where: near the caller. On a trail, the most level stretch within 130 m and between obstacles; places are on the trail itself or on ground that `fits` (level, dry, clear of trees and walls). In the Playground and the arena, open ground.
- It runs on the Damage switch's code (`js/harm.js`): `harm.brawl` is the one that is on, `harm.still` before the start and after the end. The switch goes on for everyone who is in and back to each driver's own afterwards. No repairs meanwhile. Only rigs that are in hurt each other. `g.heat` is the derby or the demolition: weapons wait as in the derby, nothing flies, held guns do the derby's share (`HELD`).
- The ring (45 m) is a wall (owner, 2026-12-31: "I think you shouldn't be able to leave the ring. I think it should lock you in there"; before that, ten seconds outside it and you were out). `Brawl._lock` runs the pit's own `wall` on your rig and the computers' every physics step, from the count until the end, with damage off for that step; a rig a long way out is slid back 0.6 m a step. Anybody out of it who stays to watch is held too; Drive on lets go.
- Out: broken, 55 s without a hit, Drop out, or gone from the room. On the roof four seconds: set upright, at a price. Back to trail does that too, or moves a stuck rig to a free starting place.
- Afterwards rigs are whole, a Tumbler is a Tumbler again, and on a trail everyone is back where they were with the clock as it was. A finished run starts again at the trailhead. In the Playground and the arena you stay where you are.
- Messages: records 40 to 47 (46 the computers, 47 the sides, both sent before the places) on the Damage switch's link; the room server knows nothing about them. A friend on an older version answers the call as if for a race and is then left out. One from before teams (28 December) takes part but knows nothing of sides or computers: reload it.
- Kid controls sit it out.
- Checks: `tests/brawl-split.mjs [trail]` (run on t34, p1, k20, k4, k6), `tests/brawl-online.mjs [trail]` (three drivers, real room server), both with computers and teams at the end; `ONLY=spot tests/teams.mjs` (alone, from the menu).
- Not covered: four players, a real network, real phones; two people calling at the same moment is only the ready check's own rule. Ring size and times are a guess, not played by a person.

### New York: Midtown Manhattan (trail `k22`, `js/city-ny.js`; owner, 2027-01-01: "Salt Lake is a funny place to be doing that. Let's add downtown or whatever, New York, most popular parts of New York")

In the heist menu only, room `k95`. Midtown from the south end of Central Park to the Flatiron, 8th to 3rd Avenue: 2,048 by 3,456 m, 1,387 stretches of street, about 12,000 buildings and parts of buildings at their mapped outlines and heights (OpenStreetMap and Overture). Not in it: Lower Manhattan (Wall Street, the bridges, the Statue), which would be a map of its own. Left out on purpose: tunnels, the Park Avenue viaduct and other roads in the air (`flat`).

- **The bake** (`python3 city.py k22`, then `catalog.mjs` and `relief.mjs k22`) has keys no other city uses; without them nothing changes. `turn`: the map is turned 28.33 degrees so the avenues run along z (uptown is -z) and the files stay small; `origin` and `span` say where and how big. `dense`: the map data comes in small boxes, since one request is too much; also, parts of buildings mapped as hanging in the air are brought down to what stands under them. `beyond`: how far past the edge buildings stand in full; `skyline`: the rest of the city as plain blocks (`skyline` in `city.json`, seven numbers each). `closed`: striped barriers where the map ends. `drives`: Central Park's drives are open to cars; `quiet`: no traffic, paint or parked cars on them. `planted`: how many street trees and lamps are added where none are mapped. `parkfar`: parked cars are drawn within so many metres (they were most of the work on a long avenue). `cabs`: the share of yellow cars. `plazas`: paved squares by name that the map calls a park or closes to cars, made streets (the two sides of Park Avenue in front of Grand Central).
- **How it looks (second round, 2027-01-01, after the owner found Los Angeles's first look below our standard).** As in Los Angeles, Medium wears the fronts of High (`Streets`, `js/buildings-high.js`), with street furniture and people. What is New York's own there hangs on the `tall` uniform (on when a city has a `skyline`): above the shops office blocks get one of three fronts, piers running up with dark panels between, paired sashes, or bands of glass, with stone courses on the tall ones (`kin`); stone is sawn and laid in courses; made-up New York shops (`cityShops`); dark awnings. Windows smaller than a pixel turn into their average by day (`lod`), or the towers shimmer, and into points of light by night, or the far skyline goes dark. The sky is `SKIES.manhattan` (`sky` in `cities.json`): the sun stands nearly straight up the avenues, since this map is turned to them; from the side they lie in shade all day. Tree greens are `LEAVES_OF.ny`. Low keeps the plain fronts (`uTall` in `facadeMaterial`, the same three in short).
- **`js/city-ny.js`** draws what no other city has, by eye and not surveyed: the Chrysler crown, the Empire State's mast and lights, Grand Central's front, the library and its lions, the cathedral's roof, the column in Columbus Circle, the flags and rink at Rockefeller Center, the tower on four legs, the Flatiron's cornices; Times Square's 146 or so screens (one mesh and one picture of 16 adverts, which change every 6 to 10 s, and hold still with reduced motion), the ball and the red steps; 690 water tanks, fire escapes, subway stairs, food carts, newsstands, hydrants, steam. Every advert is for something made up: keep it so. Small things are in squares that show only when near (`_many`). `NewYork.ready(data)` changes the map before the town is built.
- **Night**: `Night.set` now tells the city (`city.hour(sky, true)`), so windows, shop fronts, lamps and screens light up when the driver turns Night on. Salt Lake City and Boston gain this too: only the evening setting did it before. A lit sign must set `material.userData.lit`, or the night dims it.
- **What weapons break** (`js/ruin.js`): landmarks (`b.k`), walls that carry a screen, and what stands in the same place are `keep` (`_stays`): they take holes and stand. Everything else comes down, and takes its water tank and fire escape with it (`_gone`). `CITY=k22 node tests/ruin.mjs` passes but for two that depend on the spot: the tank hits two cars parked close together, and the sea monster's breath strikes the house next to the one it is measured on.
- **Checks**: `heist-layout`, `heist`, `stands-on`, `city-race` with `k22`; `heist-ui.mjs york`. Triangles drawn on Medium: 3 to 5 million on most corners, 6 on the busiest (Salt Lake City and Boston 2 to 3.5); Low 1 to 1.5. Not tried on a real phone.
- **Known**: computer racers still clip a car stopped at the lights now and then (a light every 80 m): about one Easy run of `city-race k22` in six has 3 knocks over 10 mph where the limit is 2. Far fewer than before: a racer held up 4 s used to barge on for 6 s blind to every car; now it shoulders past that one only, and it slows to squeeze by a standing car (`_shoved`, `THREAD` in `js/race-driver.js`).
### Paris (trail `k24`, friends' room `k93`, `js/city-paris.js`; owner, 2027-01-01: "Let's add Paris and London. To the cities")

- **What it is**: the real middle of Paris in one piece, from the Trocadéro and the Arc de Triomphe to Notre-Dame and the Pompidou Centre, 5 by 3 km, about 11,000 mapped buildings. The map is turned 26.28 degrees so that the Champs-Élysées runs along x (the Arc at -x, the Louvre at +x, the left bank at +z); the middle is the obelisk on the Place de la Concorde.
- **The bake** (`python3 -W ignore city.py k24`, then `catalog.mjs` and `relief.mjs k24`; about 4 minutes) has keys no other city uses; without them nothing changes. `shape`: boxes instead of one square. `rows`: houses wall to wall (`paris.py`): outlines eased together, heights from floors or from the neighbours, and for each wall `b.w` (-1 another house stands against it and it is not drawn, -2 on a street, 0 a court, more: blank from that height up, in tenths). `quay`: how far the river lies below the streets, with its islands. `gravel`: gardens in sand. `own`: what `js/city-paris.js` draws itself; only its outline is kept. `tall`: heights the open data has wrong. `omit`, `stone`, `glass`, `flatroof`: lists of names. `roofs`: how far past the barriers plain houses stand. `white`: white centre lines. `meta.rows` holds the boxes; with it the ground's slope into the river is not drawn.
- **The houses**: `flats` in `js/buildings-high.js` (2.4 m bays, 3.3 m floors, limestone, painted shop fronts) and `lean` (the slate storey on top). Iron balconies on the 2nd and 5th floor, dormers, chimney pots, café terraces, poster columns, kiosks, Metro entrances and booksellers' boxes are instanced by squares and shown only when near.
- **Landmarks** are by eye in code, standing where and as large as the map says; most are lit at night, and the Eiffel Tower twinkles (not with reduced motion). You can drive under the Eiffel Tower and through the Arc. All shops, posters and boats are made up.
- **What weapons break**: landmarks (`b.k`) take holes and stand. A house that falls bares the walls of the ones it stood against (`_gone`). Walls share corners only within one wall (`weldRuns` in `js/city-buf.js`), so that each can still be taken down alone.
- **Cost**: about 616 MB in `TRAILS=k24 node tests/memory.mjs` (New York 604 in the same run), 2.6 to 4.7 million triangles on Medium, 1.1 to 1.7 on Low. Not tried on a real phone.
- **Checks**: `heist-layout`, `heist`, `stands-on`, `city-race`, `ruin` with `k24`; `heist-ui.mjs paris`. Now and then an Easy computer racer leans on a car stopped ahead of it in a one-lane street for a few seconds (`city-race k24`, about one Easy run in three); races are not offered in the heist cities. The planning table's camera stands back further for a town this wide (`whole` in `js/model-city.js`).
- **Left out on purpose**: the lower quays and the tunnels along the river; footbridges. Sacré-Cœur, the Panthéon and the towers of La Défense are only scenery in the distance.

### Los Angeles (trail `k23`, friends' room `k94`; owner, 2027-01-01: "Let's do LA as well")

- **Three real parts set side by side.** Downtown, Hollywood and Santa Monica lie 10 to 25 km apart, so `tools/rig-hero/la.py` moves and turns each one until they meet: real streets, buildings (Overture, OpenStreetMap) and heights inside a part, made-up where they meet: two freeways on the seams (drawn as wide boulevards with junctions), the strip with the LA River, the hill with the Hollywood sign. 3.3 by 2.7 km, 2,900 buildings, a 5.7 mile signposted drive.
- **A made town.** `"made": "la"` in `cities.json` hands `city.py` a module of its own (`osm`, `overture`, `ground`, `streets`, `picture`, `slabs`, `extras` ...), and `data.made` in `city.json` switches on `js/city-la.js`, which draws what only this town has: palms, river, beach, pier, landmarks, signs, the low town past the edge. Another city passes all of it by. Places in `la.py` are metres east and north of the map's south-west corner: game x = east - 1664.5, z = 1280.5 - north.
- **Marks in the data:** a street with `x` (the river bed, the pier) can be driven, with no paint, signs or traffic; a building with `x` is only solid, and `city-la.js` draws it. `"heist": {"x1": 1470}` keeps jobs out of the river bed.
- **Ground:** Hollywood is 50 m up in life and comes down to the sea here. `ground()` holds the land down near the coast; too sharp a release there once left the Chinese Theatre standing above its forecourt, so look at it after changing that line.
- **What weapons break** (`js/ruin.js`): palms are in `city.loose` like any tree; a building with a mark (`b.k`) or a sign, crown or front built onto it is `keep` (`_stays`): it takes holes and stands, or the sign would hang in the air.
- **Memory:** it has nearly twice the pavement of the others, so that is laid in slabs 24 m across (`slabs`); as whole outlines it took 96 MB, now 14.
- Names and lettering are of places; the arena, the police and the shops have made-up ones.
- Bake: `cd tools/rig-hero && python3 -W ignore city.py k23`, then `catalog.mjs` and `relief.mjs k23`. Checks: `heist-layout.mjs k23`, `heist.mjs k23`, `stands-on.mjs k23`, `heist-ui.mjs side`, `TRAILS=k20,k23 node tests/memory.mjs`.

**How it looks (second round, 2027-01-01, after the owner found the first one below our standard).** Los Angeles has the fronts of High on Medium too: `Streets` (`js/buildings-high.js`) runs there with small pictures (`textures/city/`, 512 px), a sky worked out in the shader where there is no mirrored street, stucco, Los Angeles shop names, and street furniture and people. On a hill each side of a building starts its ground floor at the street in front of it (`hilly` in `_buildings`). `la.py: yards()` lays car parks (`lots` in city.json: a row is the line along the heads of its stalls, 2.7 m each), lawns and planted freeway verges behind the pavements. Palms wear a drawn leaf sheet (`frondSheet`), street trees are dusty greens with jacarandas among them (`LEAVES_OF.la`, `js/scenery.js`), and the sky is `SKIES.socal` (`sky` in meta.json). Parked cars more than 190 m off are 50 faces each (`farCar`, `js/city-cars.js`), in every city, and town meshes hold their normals in 4 bytes (`slim`, `js/city-buf.js`). Medium at a phone's size: 519 MB (605 before the trim below), against 593 before; drawing cost about Salt Lake City's.

**Lighter on a phone (2027-01-01, same pictures).** `weld` (`js/city-buf.js`) keeps a corner of pavement, kerb or paint once; `slimColor` holds colours in 8 bytes; near ground tiles share one triangle list (`slimGround`, and a mesh that goes must go through `dropGround`; a dug tile gets its own list); Medium's shadow picture holds 16 bits of depth, not 32 (every map, `js/sun-cascade.js` writes the coarsest byte first); in a city of more than 14 packs, ground nobody asked about for some seconds is folded up (`Napper`, `World.nap`). Measured with `tests/memory.mjs` on Medium: Los Angeles 519 MB, Salt Lake City 394, Boston 393. `SETTLE=25000` waits for the late photo textures, which add about 30. `tests/city-race.mjs k23` can fail on easy for one knock too many: the traffic is random, and the code before this did the same.

### How London and Paris look (owner, 2027-01-01: they "don't seem to be up to our graphic standards")
- **After every `city.py k24` or `city.py k25`, run `python3 tools/rig-hero/street-edges.py k24` (or `k25`).** The land-cover map leaves strips of bare earth along the kerbs; drawn as sand and weeds on every street, they were the worst of it. The tool turns earth within 4 m of a street, and scraps under 260 square metres, into asphalt (class and tread only). A second run changes nothing. Those strips drive as road too.
- **Fronts** (`js/buildings-high.js`): `lon` draws London's Portland stone, stucco and brick (sash windows, rubbed arches, string courses, cornice, painted shopfronts), `classic` the public buildings of both cities. Storeys are fitted to the wall, so a cornice is never cut. About one London front in seven stays a modern glass one. All in the shader: no extra draw calls.
- **Underfoot:** `flags` in the same file draws York stone in London and granite in Paris; `js/city.js` adds a pale granite kerb top, the old quay walls and the river's green-gray. `mownPark` in `js/scenery.js` keeps lawns mown.
- **Sky:** in `js/scenery.js`, a higher `fair` means fewer clouds (0.3 is almost none). `js/terrain-view.js` has both cities' own asphalt and grass colors on Medium.
- High is lit brighter than Medium, so pale stone is deepened there (`rich` in `front()`), or every wall washes out to cream.

### London (trail `k25`, friends' room `k92`; owner, 2027-01-01: "Let's add Paris and London. To the cities.")

In the heist menu only. From Buckingham Palace to Tower Bridge, both banks of the Thames: 5.1 by 1.9 km, about 11,000 buildings and parts at their mapped outlines and heights, a 7 mile signposted drive. Paris is `k24`, room `k93`.

- **The bake** (`cd tools/rig-hero && python3 -W ignore city.py k25`, then `catalog.mjs` and `relief.mjs k25`) has keys only London uses. `cross`: streets mapped as passing over or under each other meet at one level. `open`: kinds of road whose carriageway stays clear; a building mapped across one is split and the part over it raised. `wet`: points known to lie in the river, since a river that cuts a town in two is neither a lake nor the sea; bridges get room to walk either side, the river is cut into the far 8 m ground too, and a pond or fountain lies under its own banks (`y` on its outline in `water.polys`). `viaducts`: railway arches. `slabs`: pavement in pieces 32 m across, as Los Angeles has it, which takes half the memory. `guess`: heights where none is mapped, from the kind of building. `through`: the tour never turns round in a side street. `skip`: what the game draws itself. `spots`: where that goes. `heights`: for the far tower blocks.
- **Driving on the left** is `"left": true` in `city.json`: lanes, turns, parked cars, where cars pull over, signal posts and paint are mirrored (`kerb` in `js/city-traffic.js`, `near` in `js/city.js`). Everything else passes it by. The player may drive where they like.
- **`js/city-lon.js`** draws what only London has, by eye and not surveyed: Elizabeth Tower with working clocks, Parliament's pinnacles, the turning wheel, Tower Bridge (the road runs through both towers), Trafalgar Square, Admiralty Arch, the Palace, its memorial and The Mall in red with flags, Piccadilly's screens and Eros, St Paul's dome, the grey warship, Cleopatra's Needle, the railway and foot bridges, chimney stacks, phone boxes, pillar boxes, bus stops, double yellow lines and LOOK RIGHT. `London.ready(data)` tints and roofs the buildings before the town is built. Shops and adverts are made up: keep it so.
- **Buses and cabs** (`bus`, `cab` in `js/street-cars.js`) drive only where `town` is `london`. A bus is longer, which traffic's spacing knows as `ex`.
- **The fronts** are those of High, on Medium too, with a `london` uniform for stock brick and `londonShops` (`js/buildings-high.js`). Sky: `SKIES.london`.
- **The model city** (`js/model-city.js`) stands a long town on end on a phone; its camera may now go farther off than it used to.
- **Checks**: `heist-layout`, `heist`, `stands-on`, `city-race` with `k25`; `heist-ui.mjs london`. Not tried on a real phone.

### Where a city ends (`js/edge.js`, `js/city-edge.js`; owner, 2027-01-02: "I've ran to a barren desert on every heist map where the map ends. We need to make it so you can't leave the map")

Four ideas were put to the owner, and the answer was yes to all of them. In all six cities, in every mode:

- **The line** (`Edge`, js/edge.js) runs 2.5 m in from the edge of the detailed ground, all the way round. `City.collide` holds every rig to it: yours, the convoy's, rivals, the crew, the police. It depends on nothing that stands there, so no weapon opens it. On the ground it is a hard stop; more than 3 m up it is a wind that lets you go no faster outward than 1.1 times what is left, each second, from 55 m in. Paris is four boxes side by side (`shape` in js/heist-cities.js, the same numbers as `rows` in its meta.json).
- **What stands there** (`CityEdge`, js/city-edge.js): each street out of town is shut by police (one or two cars, spikes 9 m in front), roadworks (narrow streets), a tunnel with its door down, or a raised bridge where there is water ahead. Real police cars are only drawn at the nearest four (Low: two). The spikes flatten tires in a chase only. Roadblocks stay 16 m clear of a city's own tour.
- **The city goes on** (`grow`, and `_ground`, `_walks`, `_blocks`, `_beyond` in `CityEdge`): rows of houses fill the gaps on the line, streets run on for 440 m (Low: 300) with the town's own pavement and kerb, houses, trees and parked cars along them, and plain blocks stand behind. Streets along the line and within 60 m have ordinary buildings of that city, which weapons cannot take down; the rest are plain blocks. No soil shows between them (owner, 2027-01-02, of the first version: "You can still see the bare dessert City around those barriers. Probably generate some extra city around so it looks cleaner"): the ground is one picture of lawns, car parks and paving, 96 m across, on 16 m squares that share the ground's own points. From there to 1900 m (Low: 1000) stand instanced boxes with a picture of windows, none on steep ground or on water. Streets stop where the land climbs more than 17 in 100. Harbors and rivers run on where the land beyond is as low as the water (`TerrainView.sink` puts it under). All by rule and always the same; none of it is the real street plan.
- **Flyers** get a "Turn back" call and a police helicopter in front of them, then the wind. No damage.
- **Nobody else has a way out**: `townRoads` (the police, the jobs, the safe houses) and the traffic leave out every street that reaches within 16 m (`KEEP`) of the edge, and traffic is not sent down a street whose only way on is shut. Near the edge there are fewer cars, by the share of streets that are shut, so the open ones are no busier than before. The map (Q) takes no tap within 12 m.
- Numbers, Medium, against a city with none of this: about 4 to 10% more triangles drawn and up to 15% more draw calls; memory +49 MB in London (686 to 735), +47 MB in Los Angeles (521 to 568), counted by `tests/memory.mjs`. Not tried on a real phone.
- **Checks**: `tests/city-edge.mjs [cities]` drives, flies and throws rigs at the edge all round each city, and looks at the police's roads, the traffic, the roadblocks and the helicopter ("City edge check passed."). Then `heist-layout`, `heist`, `stands-on`, `city-race`. In Boston `city-race k21` and the "lead" line of `city-convoy` depend on luck with the traffic: both fail some runs with and without this (lead: 2 of 6 traffic seeds each way, and the built-in seed is now one of the unlucky ones).

## The heists (`js/heist.js`, `js/heist-core.js`, `js/heist-jobs.js`, `js/heist-ways.js`, `js/heist-net.js`; owner, 2027-01-01: "I really like the idea of the heist. I could see it becoming its own menu if we're able to beef it up enough")

The fourth main menu, the hideout, in Salt Lake City (k20) and Boston (k21), in any rig. It grew out of the police chase (owner: "we should make that a CPU cop chase, right? ... I want to be able to be in any rig I want, not just a truck"), and he said "Go ahead and build all of those" to nine ideas: different jobs, a plan, a crew of friends, playing the police, greed, ways to escape, smarter police, getaway gadgets and the hideout itself. `app.mode` is `"chase"` and `game.heist` is there only in one. Places, people and jobs are made up.

**The files.** `heist-core.js` is the chase: streets, police drivers, sight, heat, arrest, the detective and the blocker. `heist-crew.js` is who can come along, `heist-jobs.js` what is taken, the gadgets and the detective's tricks. `heist-ways.js` lays out a job in a city from a seed (`layout`) and has the escapes (`Ways`). None of them draws: `heist.js` does, with `heist-props.js`, sounds it and keeps the bar and the radar. `heist-menu.js` has the job board, the planning table, the posters, the friends screen and the result; `hideout-set.js` the warehouse. `heist-net.js` is a room's.

**The jobs** (`JOBS`). The bank: eight bags, each one worth more and weighing 55 kg. The armored truck: on its round, runs once it is hit, opens when it is dented enough. The museum: three pieces that lose value with every knock. Night freight: a freight tram; stay beside it at its speed. Prison pickup: park by the broken-down bus out of the searchlight while three friends run over. Every bag raises the heat and really weighs on the rig. Pay is 0.8, 1 and 1.5 times by level (`LEVEL_PAY`).

**The plan** (`save.heist.plan`). Three ways in: nearer is quicker, further gives you up to 9 seconds before the police are called. Three safe houses, at the far ends of town (`AWAY` in `js/heist-ways.js`; owner, 2027-01-01: "the safe houses are way too close"): by the streets usually 1.3 miles in Salt Lake City (it was 0.6, and as little as a quarter) and 0.9 in Boston, which is smaller. Reach one unseen and you are away with 15% on top. Halfway to each there is one more paint shop and one more scaffold. A second rig can wait in one of three places; stop beside it unseen and the same chase goes on in it (`_swap`: the game loads again with `heistSetup.back`). One gadget a job (smoke, oil, tacks, radio jammer: the 0 key and the round button). And the crew.

**The plan as a line on the road** (`js/heist-plan.js`; owner, 2027-01-01: "If I make a plan for the heist can you put the race line on the ground to help me follow my plan? If I don't make a plan I'm okay without it also have a cancel plan button in the gear menu in case I need to improvise").
- It is the line of the circuits (`js/guide-line.js`) on a way by the streets: to the job, then to the second rig if the plan has one, then to the planned safe house. Also on the radar and the city map. A truck or tram is followed as it moves.
- A plan is made (`made` in `js/heist-menu.js`, `plan.made` is the seed of that job) by picking a way in, a safe house, a second rig, quiet or loud, or by "Start the job" on the planning table. Opening the table, or hiring somebody, is not one. No plan, or a room with friends: no line and no key.
- Cancel plan is a gear key (L on a keyboard, where the convoy key is elsewhere); it then says Follow plan. Canceled stays canceled in the second rig.
- `PlanRoute` keeps its own distances beside the police's (`_field`), and works the way out again 15 m off it, when the goal moves, or when a street is shut. Pointing the wrong way it goes round ahead of you. It does not go through walls (`_wall`), if there is another way.
- Checks: `node tests/heist-plan.mjs k24` (a city at a time, side by side) and `node tests/heist-plan-ui.mjs phone|short|side|desk`.

**The crew** (`js/heist-crew.js`; owner, 2027-01-01: "It could be fun to have to pick a team, hire a team in the planet phase"). Four seats, eight roles, three people for each: a rookie (4% of the take, about half as good, gets better with every job, may lose their nerve when the alarm goes or the heat reaches 3), a pro (6%) and a legend (8%, never panics). One of a role. Driver: brings a second rig near you once the police have lost you (the one from the plan, or their own), and you may swap into it. How it is brought is below, "The other rig". Blocker: rams police in their own heavy rig. Lookout: a drone over you, red marks over police through buildings, a longer radar, and the police give up sooner. Hacker: the alarm is raised later, green lights ahead of you (`city.hold`), garage cameras wiped. Safecracker: loads quicker and halves knocks to the museum's pieces. Muscle: bags weigh less and there are one or two more. Inside man: the first bag or two without an alarm, a truck that is half open, a slower tram and searchlight. Mechanic: mends one thing at a time while you hide or stand (`Harm.patch`) and airs spiked tires sooner. What each is worth is `gives` there, which is also the text on the screen; the chase asks `sk(role)`, 0 for nobody or somebody in a panic. When you are busted some of them may be locked up for three jobs, rookies more often than legends, or until you pay bail from the hideout (`settle`). Saved as `save.heist.crew`, `.people` and `.spent`. `heistSave` must give back the same object each time. In a friend's room whoever drives brings their own crew, without driver and blocker, and without a lookout when a friend is that: those are for friends. The portraits are `art/gear/crew.webp`, made by `node tools/rig-hero/crew-art.mjs`: run it again after a change to somebody's looks.

**The other rig** (`_ride`, `_park` and `RIDE` in `js/heist-core.js`; owner, 2027-01-01: "I picked the second get away and ordered someone to bring it to me but I never saw it"). It did come, but to any street within 170 m, as often behind you as ahead, with a small sign over it, and it stayed there while you drove on. In 30 whole chases with the call made (`tests/heist.mjs`'s stand-in driver) it was over 300 m behind 12 to 70 s later (but once) and the driver came within 15 m of it once. Now:
- "Bring it" always brings it, 1.2 s after you ask: to the street ahead of you that is best to drive to and to see, 55 to 230 m off and clear of the police; where there is none it asks for less, and in the end for nothing. A driver who loses their nerve after you asked still comes.
- Parked, it is brought along: 240 m behind you and it moves up, not sooner than every 9 s, and costs no second call. One that came by itself does that only while the police search; one you asked for in the chase too. Asking with it within 120 m costs nothing.
- A purple light stands over the second rig from the alarm on (the planned one too), its mark on the radar is larger, and the bar says how far and which way. Changing still needs the police not to see you.
- Check: `node tests/heist-ride.mjs k20,k21,k22,k23,k24,k25`, 60 places in each city.

**Inside** (`js/heist-inside.js`, `js/heist-visit.js`, `js/heist-actor.js`; owner: "I would like you to go into the bank, into the museum, and be able to watch them do the job"). While the rig stands still and loads, the picture is a room of its own in place of the city (`Visit.draw`, called from `Game.render`): the bank's hall and vault, the museum's gallery, the back of the truck, or the prison bus. Who you hired is who you see. It only shows: every step is worked out from the job's own `load` and `left`, so a bag lands on the cart as it counts, and nothing waits for it. A tap or the Camera key is the next camera (three or four, one of them a security camera), a finger looks round, Look outside goes back to the street, and the gas does at once. In the prison job you need to see the searchlight, so there it is off until you ask. The room and its shaders are made while the city loads. People are `Actor`, the mechanic's figure in other clothes and a mask. On the freight tram somebody stands in the open and throws the crates over (`Heist._hand`). A new kind of room is a function in `ROOMS` that gives back where things are.

**Ways out.** Paint shops ($50,000, and they do not know you), garages that bring you out elsewhere, alleys (7.7 m and narrower: harder to see into), scaffolding that falls behind you, and ramps over a gap.

**Heat and police.** Heat climbs with the time they can see you, with bags and with wrecks: a patrol Charger and Explorer; a pursuit Charger; roadblocks; armored Explorers and spikes; the helicopter (Easy stops at 4). Each car is a real `Vehicle` with the same physics as yours, on the city's street graph (`Roads`); they box in, tap the back corner, stand head-on. Four seconds out of sight makes them search, and a bar fills until you are away. Under 2 m/s beside a police car fills the arrest bar. Flying brings the helicopter at once. Detective Quill remembers how you got away (`save.heist.habits`, `learned`) and waits at the tricks you use most; the planning table shows the notebook.

**Any rig.** Weapons, nitrous, flying and the web slinger count on the police (`Heist.round`, `strike`; `Chase.struck`), and a blow is worth what it is in a demolition (`WEAPONS`). Off during a job: the convoy rig, skips, retries, jumping about on the map, Change rig, split screen. With kid controls nobody is arrested, and it is not counted.

**With friends** (`RoomHeist`): places k97 (Salt Lake City) and k96 (Boston) on the same ground (`room` in `js/heist-cities.js`). One crew: the wheel goes round, the others block or keep watch and jam the radios. Cops and robbers: odd and even seats switch sides every round, and the police's round button calls a roadblock. The host's game deals the parts (`deal`) and starts each round; the driver's game runs the whole chase and tells the rest nine times a second (`-10` over the derby's line); everybody else has a `Shadow` of it. A friend who is police sees you, arrests you and takes a computer car's place; they get no job marks, no name tag and only where you were last seen. What you get away with is split evenly and goes in each hideout. The room server did not change.

**What it costs.** About 0.2 ms of physics a step for each car (Node). Low draws and drives at most three police cars at a time, phones four. `dispose` lets go of all of it.

**The cars** are Dodge Chargers and Ford Explorers (owner, 2027-01-01: "these cop cars should be Dodge Chargers and the Ford Explorers"): `js/cop-cars.js` draws both at their real sizes, by eye; `js/police-model.js` adds the lights, wheels and lettering and picks the livery. Sizes and weights are in `COPS`. The departments are made up.

**The model city** (`js/model-city.js` the picture, `js/heist-table.js` the words and keys; owner, 2027-01-01, of the trail menu's map: "What can we do that's similar for the other menus?", and "I'm great with all those"). "Jobs" and "Plan it" in the hideout open a card model of the town on a table under a lamp, built from `city.json` alone: its own houses (1.3 times as tall as life), streets, water and trees.

- Three steps, `data-step` on `#menu`: `town` (five jobs, each somewhere else in town), `job` (the camera goes in, the roof comes off) and `plan` (yellow string in, green string out by way of the second rig, the crew's photographs on the corkboard). Same keys in all of them: a tap on the model or on a card below it.
- Each job has a seed of its own, kept in `save.heist.board`; the one picked becomes `heist.seed`, so the open house is where the job is. `layout(..., true)` gives just the target.
- The open house is the nearest one to the curb you stop at with room for a vault (`_house`); the truck, the tram and the bus are toys with a lid (`TOYS`). Houses in the way sink (`uF`, in the shader of walls, roofs and their shadows).
- "List" goes to the plain screens (`jobScreen`, `planScreen`) and is remembered (`save.heist.list`); "Model" comes back. Without a second WebGL picture, or without the map, the lists open by themselves.
- The van's doors (`vanDoors`) shut on the menu, the city loads behind them and they open on it. With less motion asked for they fade, and the camera and lids jump.
- The same town stands very small on the table in the hideout (`tinyTown`).
- Kept between screens like the other pictures (`kept.model`), let go for a drive. Low: no shadows, no trees, half the ground picture. New York (11,500 houses) is built in about 0.2 s on a computer.
- Checks: `tests/heist-ui.mjs`, `tests/menu-cover.mjs "heist model"`.

**Heat, 1 to 5** (`js/heist-core.js`; owner, 2027-01-01: "if you leave earlier, you start at a lower heat level ... If you crash a bunch of cop cars or you take too long to get away, the heat levels start to rise. As you start to get away, the heat level decreases until it goes away").

- It starts at 1 with the first bag (2 on Hard). Every bag after it adds `hot` (js/heist-jobs.js, half a level at the bank, a whole one at the museum), a wrecked police car a third, and time in their sight the rest (`climb`, js/police.js).
- Out of sight for four seconds it falls, a light at a time (`peak`, `_fade`), and at nothing you are away. Seen again, it goes on from where it had come down to.

**Bigger cities** (`pay`, `run`, `hide` in `js/heist-cities.js`; owner, 2027-01-01: "the bigger cities should have the further away hideouts ... you can get more money from those bigger cities with the bigger banks, but you have a much further way to drive with the police on your tail"). Boston pays 1, Salt Lake City 1.2, New York 1.8, Los Angeles and Paris 2 times; the safe houses are usually 0.9, 1.3, 2.1, 2.2 and 2.6 miles off by the streets. With `run` the jobs are at the half of the places with the longest way out of them, and the safe houses in the last sixth of the way to the far end of town: nobody is sent in circles. With `hide` the heat takes a quarter longer to fall, so that the drive is worth it.

**Hiding or the safe house** (`wait`, `net`, `_home` in `js/heist-core.js`, `wait` in `POLICE_LEVELS`; owner, 2027-01-02: "I always seem to wait out the police instead of go to the safe house, maybe we need to make the cooldown take longer"). Hiding took 9 to 20 seconds, whatever the safe house was worth.

- With something on board it takes 45, 60 or 75 seconds by level (a little less at heat 2 and under, more above it, a quarter more in the big cities), and never less than the drive to the nearest safe house from where they lost you at an easy 40 mph with a quarter on top (`HOME_S`), up to three times that base. Parking does not make it go faster any more; it still makes you harder to spot. With nothing on board, with Kid controls and for a friend's second car it is as it was (`cool`).
- They look round the place they last saw you, wider the longer it takes (180 m after 20 s, up to 420), and cars that join in come there, not to wherever you are: the drive to the safe house is a clear run, sitting close by is not.
- The bar says both: "Safe house 0.8 mi, or hide 75 s". Detective Quill no longer says she watches the safe house (she only ever said so).
- `LOST=1 GO=safe node tests/heist.mjs` and `GO=wait` start with the police just shaken off. Medium, a Supra, 12 each in four cities: 7 got away making for the safe house, 3 by parking 20 seconds on.

**Play, watch or skip** (`js/heist-hands.js` the rules, `js/heist-hands-ui.js` the panel, `js/heist-visit.js` the picture; owner, 2027-01-01: "3 options that you're given when you pull up and drop off your crew ... You can either play, watch, or skip"). At the bank, the big score and the museum, once a job, while nobody has called the police yet.

- **Play**: two small things, a few seconds each (`TASKS`): the wire to the bell and then the safe's dial, or the glass cutter at the museum. **Watch**: you are inside for four seconds while they do it. **Skip**: done at once, and you stay in the street.
- All three come to one number, -1 to 1, for `Chase.settle`: 0.6 and up is 15% more money and a level less heat (the first level the bags would add doesn't count), -0.5 and down is 10% less and a level more, and between them nothing changes. Played, it is how well you did (wrong wires, going past the spot on the dial, off the line with the cutter). Watched or skipped, it is a bell curve, about 7 in 10 ordinary; an insider, a hacker or a safe cracker makes the good ones likelier.
- Still the owner's rule: "not as stressful as the driving", "still not like tedious or annoying". No clock, and greed and driving decide. Keep it so for anything new in there.
- The truck has no choice at the door, because the alarm has gone by the time it is open; the tram and the prison bus have nothing inside. At the truck and the bank, whoever plays can tap the bags to throw them in.
- In a room with somebody inside, they are asked and not the driver, and it counts for both.

**A friend inside, and a second getaway car** (`js/heist-second.js`; owner, 2027-01-01: "you can be one of the inside job guys and have a second getaway vehicle"). Online, from two people up: role 5, dealt in turn, on the jobs with an inside (`hasInside`).

- The friend drives their own rig to the job and does the hands' part there; the crew waits for them, at most 30 s in all. With both cars standing there every other bag goes into theirs.
- Then they drive it away, or get in with you: what they have moves over, and the gadget key is theirs.
- The main driver's game runs it all. About a third of the police go after the second car (`Cop.prey`); it hides and is stopped like the first, but not within 120 m of the job. Caught, it loses only what was in it; what got away is kept when the first is caught (`saved`).

**One big score for each city** (`js/heist-big.js`: names, pieces, pay). Three of the four other jobs in the same city bring a piece each: silent first bags (truck), 8 s more before the police (museum), a fifth quicker loading (tram), two more bags (prison). Then the bank is the big one: 2.5 times the pay, and no more heat than any bank job: how much you take decides that. Away with the silent bags before the alarm, and the police are called 8 s later still. (It began half a level hotter at first: with the same three bags on Medium a stand-in driver, without crew or gadget, then got away in 3 of 20 against 12 of 20 from the ordinary bank. Now it is 22 of 47, and 17 of 47 with the detective there, against 27 of 46.) Winning it uses the pieces up; losing it doesn't. Kept in `save.heist.prep[city]` and `save.heist.big`; the best one is under `city:bank:big`.

**The crew's moments** (`js/heist-calls.js`). The Crew key (9 on a keyboard) opens who is with you; each does one thing once a job: Bring it, Hit them, Dazzle, All green, Wide open, Lighten up, False alarm, Patch it. Better people do it for longer. On an upright or a small sideways phone the key is away while you look inside.

Checks: `node tests/heist-moments.mjs` (rules of all four, no browser), `node tests/heist-inside.mjs` (two players, the friend inside), and both are tried by tap in `tests/heist-ui.mjs`. Not tried: a real phone, real people, the sounds by ear, the Crew key on a controller.

**Quiet or loud** (owner, 2027-01-01, on the idea: "I'm fine with all that"; `WAYS` and `waySaid` in `js/heist-jobs.js`, `plan.way`). Two keys on
the planning table, under "Way in". Quiet: two bags or crates leave without a sound (one piece at the museum; never more than four with a good inside man
on top), and each takes 1.25 times as long. The truck is not rammed: stay within 11 m behind it for about eight seconds and the crew picks the lock; a
knock makes it a chase. Loud: each takes 0.6 times as long, the truck's doors start 30% gone, the prison's passengers run light or no light, the inside
job is one thing shorter (nobody minds the bell), and the heat starts a level higher. Without `way` (the tests) it is as it was before there was a choice.
In a room the host's choice goes along with the way in.

**Things go wrong** (`js/heist-trouble.js`; the owner wanted this, "except for the rival crew. I don't want a rival crew showing up"). At most one a job,
14 to 40 seconds after the alarm, in 35, 55 or 70% of them by level, never with Kid controls. It changes where you drive, not what you have on board:
police at your safe house, so another one at least 350 m off is ready; whoever minds the second rig has moved it; or a water main bursts on the way out,
75 to 260 m ahead, which slows whatever drives through it, throws it up in the middle, and sends the police round for 70 seconds. (A bridge that goes up was the first idea:
none of the four cities has one with traffic on it.) The driver's game decides, friends are told (`M.thing` 6 and 7). Checks: `tests/heist-moments.mjs`,
`tests/heist-online.mjs`; `TROUBLE=water WAY=loud node tests/heist.mjs` for whole chases.

**Spending the money** (`js/heist-spend.js`, `js/hideout-things.js`; owner, 2027-01-01: "all getaway cards should be unlocked, but I'm okay with the
other spending money stuff"). "Spend it" in the hideout has eight things. Four help a little: the radar reaches a quarter further, new paint is free,
arrested crew are out a job sooner, and the bolt hole, a safe house about halfway out in every city, without the 15% (not in a room, where the others
would not see it). Four are to look at: a neon sign, a pool table, an arcade corner and a golden rig. Each is paid once and stands in the warehouse. No
rig, gear card, job or city has a price, and none may get one. Money spent comes off `cash(H)`, never off the posters. New jobs are not part of it.

**Quill gets personal** (`js/heist-quill.js` the rules, `js/heist-phone.js` her call on the screen; owner, 2027-01-01: "I'm fine with all that"). Besides the notebook:
she calls once or twice in a chase (first after 16 s, never while you are boxed in) and nothing has to be done about it. "Keep her talking" (8) for six seconds and she says where she is
waiting, a red Q on the radar; the heat does not go down meanwhile. Waiting: the places you drove through with loot are kept by city in squares of 64 m (`H.quill.roads`, older jobs count
70%), and from the second time on she puts a roadblock in the most used one that is at least 170 m from the job, two of them once you have got away four times in a row. For the big score she
comes herself, in a dark red Charger (`COPS.quill`), from 45 s on and heat 3, in the place of one of the other cars. Get away with the big score and she is beaten: notebook and streets are
forgotten, for three jobs nobody is ready for you, and her badge hangs in the hideout. Alone only; in a room (`quill: null`) and with Kid controls there is the notebook and no more.
Checks: `tests/heist-moments.mjs`, `tests/heist-ui.mjs`; `BIG=1 QUILL=1 node tests/heist.mjs` for whole chases.

**The getaway on the news** (`js/heist-film.js`; the same message). "Watch it on the news" on the result plays about half a minute from a helicopter: how you left, the best one or two moments
(`NEWS` says what counts, how much, and the line for it), and the end. Places of all cars within reach are kept ten times a second, only for the last seven seconds and the pieces that
may be shown, under a megabyte. To play them each picture borrows the cars' places and gives them back, as in `js/replay.js`, whose `read` and `write` it uses; `game.replay` is the film meanwhile. The
camera goes where it can see the rig over the houses, and cuts to another shot when it cannot for a third of a second. The station is made up. Alone only, and after a change of rig it starts with the new one.

**A new city for the heists.** Build the map first ("Cities"), then:

1. One line in `CITIES` (`js/heist-cities.js`): name, its room's id (a free `k` number from k99 down, no map has it: k99 derby, k98 Hunted, k97 Salt Lake City, k96 Boston, k95 New York, k94 Los Angeles, k93 Paris), the made-up police department, a few words on its streets. The job board, the planning table, the posters, friends' rooms, Cruise and Race in "More", the street signs and which menu the map is in all follow. Don't add it to `MAPS`.
2. Everything else is worked out from the map's `streets` and `sights` in `city.json` (`layout`, `js/heist-ways.js`), anew for each job, the same on the planning table and in the city: the target, two more places to take from, ways in, safe houses, paint shops, garages, scaffolds, leaps, second rigs, the truck's round. Nothing is placed by hand.
3. So the map needs: at least five `sights` with a street 7 m or wider within 150 m (banks and museums stand at them; the names show in the game); streets 8 m and wider on all sides, for safe houses; some of 7.7 m and less, which are alleys; 2.5 km or more from end to end by the streets, or the safe houses come out close; straight streets of 43 m and more without a junction, for the leaps.
4. A part of town nobody can drive to (over water, behind a fence): `"heist": {"x0", "x1", "z0", "z1"}` in `tools/rig-hero/cities.json`, metres in the map's own measure, any of the four. `city.py` copies it to `city.json`. Boston has one.
5. Check: `node tests/heist-layout.mjs <id>` says at once whether the streets are good enough for every kind of job; `N=3 JOB=bank,truck,museum,tram,prison node tests/heist.mjs <id>` plays them; `tests/heist-ui.mjs`, `tests/menus.mjs`; by eye, the planning table and a safe house or two.

Checks: `node tests/heist-layout.mjs [cities]` lays out 60 of each job in each city and looks at the distances. `node tests/heist.mjs [cities] [rigs]` plays whole jobs without a browser with a stand-in driver (`JOB= N= LEVEL= BAGS= GADGET= CREW= HABITS=`, CREW by id or by role); `tests/heist-ui.mjs [phone|short|side|desk]` the menu and the jobs on a screen; `tests/heist-online.mjs` rooms of two and three. With three bags the stand-in gets away about three times in four on Easy, a little under half on Medium and about one in five on Hard; the truck is the hardest job for it. It knows the streets and no tricks, so it is only a guess at a player.

## The city's cars (`js/car-shape.js`, `js/street-cars.js`, `js/city-cars.js`; owner, 2027-01-01: "the regular cars are incredibly basic and not good looking")

Everything on a street that is not a rig is worked out in code when a place loads; there are no model files, so nothing is downloaded and the phone copy only gains a few kilobytes.

- **`js/car-shape.js`** is the method. `Body.shell` wraps a skin round the sides, nose and tail from a few curves (side view, plan, cross-section) and closes it over the top; a car is two shells, body and cabin. `cut` then cuts an outline (window, lamp, grille, gap, wheel arch) into the skin from the side, front, back or top, or measured round the corner (`wrap`, `tail`), and can sink it (`push`). The corners keep the smooth light of the body, so edges are crisp and panels still shine as one. `pod`, `block`, `rod`, `slab` are bolt-on pieces, `wheel` the wheels, `decal` a piece of skin for lettering.
- **`js/street-cars.js`**: seven bodies with no maker's badge, in the three sizes traffic and physics know (`SIZE`): sedan, hatch | crossover, big SUV, minivan | crew-cab pickup, work van. A new one is a row in `KIND` and a face in `FACE`.
- **Three levels** (`lv`): 2 up close (16,000 to 19,000 triangles), 1 down the street (7,000 to 9,000), 0 far off (1,000 to 1,200). `REACH` in `js/city-cars.js` says how near and how many: a computer draws up to 14 at level 2 and 56 at level 1, a phone 18 at level 1 and none at 2, Low 6 at level 1. `Parked` keeps far cars in squares of four shapes at most and takes the nearest out; `Moving` draws the traffic, with wheels that turn and brake lights (`drive`).
- **Cost**, Boston on Medium, four places on the route, before to after: about 30% more triangles on a computer, 20% on a phone, 30% on Low, and 5 to 10% more draw calls. Loading took under half a second more here. Not timed on a real phone.
- Race days and the desert town use the same bodies through `cityCar`.


## Hunted (`js/hunted.js`, `js/hunted-core.js`, `js/hunted-ground.js`; owner, 2027-01-01: "Haunted sounds like a lot of fun ... I want to be able to be in any rig I want, not just a truck", and of the mud road: "it doesn't give you a lot of left and right to run, just straight")

Night on the Amazon mud road with a wild T-Rex after you. Get down 2.7 miles of road to the ferry, call it over, and be aboard when it leaves. Any rig. It is the last entry under More in the heist menu (`js/menus.js`), and nowhere else: the owner, 2027-01-01, did not want it in crawling ("crawl's just meant to be like easygoing trail running"), nor eyes on a menu, nor on the front of the heist menu ("just bury it in with the other game modes"). `app.huntScreen()`.

**Where.** It is place `k98` (`HUNT` in `js/net.js`), which stands on k10's ground the way the derby pit (k99) stands on k4's, so a room can be on it and the server needs nothing new. The ordinary mud road (k10) is not touched: everything here is added to the loaded ground by `HuntedGround` while this mode loads. That is: nine logging tracks that leave the road and come back to it, clearings with stumps, a shallow creek you can drive along, nooks in the thick of it to hide in, and giants fallen across the road (always with a track round them). The road's holes outside the two named ones are kept to one side, so a rear-drive car can get through. It changes with a seed: a new one each hunt alone, the same one for everybody in a room. Tiles the road's own packs do not have are made from the coarse heights, out to 205 m either side.

**How it hunts** (`Hunting`, no drawing in it, so Node can play whole hunts). It hears you (speed and gas; a creek drowns most of it, electric rigs are quieter), sees you (lights from far off, much less without, hardly at all parked dark in a nook), and loses you when both have been gone long enough. Then it goes to where it last had you and noses about. Between goes it keeps level with you in the trees and comes in closer. Leave it far behind and it takes the short way through and comes out ahead, never where you could see it put down. A bite costs part of your rig (`health`), after which it stands and roars, and mostly goes off for a while. Weapons send it off; nothing kills it. `HUNT_LEVELS` has every number. Flying rigs are held under about 7 m ("the storm sits on the treetops"). With Kid controls on it bites and does no harm.

**What you hear and see first.** Its steps in the ground out to 130 m, the insects falling silent (`Ambience.hush`), branches, leaves shaking where it walks (`STIR` in `js/hill-shade.js`, read by the plant shaders), two eyes when it looks your way. The little map in the bar has the ways through the trees and the hiding spots, but never the animal: only an arc on the rim for where the sound comes from. Fireflies hang where there is somewhere to hide. Lights are the round key and 0 (`night.dark`); the moon is a bit brighter and the headlights stronger than in ordinary night driving (`night.dim`, `night.beam`).

**With friends.** Whoever has picked the T-Rex in the Garage hunts; the rest run, and there is no computer T-Rex. The host's game starts a round once there is one of each. The T-Rex waits 14 s, hears engines as an arc on its map, and has Ambush, a short cut ahead of whoever is nearest, every 38 s. Each driver's own game decides what a bite did to them. Messages are numbers over the derby's line, first number -9 (`onHunt` in `js/net.js` and `js/split.js`; `MSG` in `js/hunted.js`). Rounds follow one another until you leave.

**A wild animal** is a `Vehicle` with `v.wild = true`, kept out of `game._rigs()`: its own rules decide who it hits, and `Hunt._happened` only makes the noise, the dust and the shake for it.

**Checks.** `node tests/hunted.mjs` (the ground on three seeds, then whole hunts with a stand-in driver; `N=`, `LEVEL=`, `GROUND=1`, `LOG=1`, a list of rigs; about 10 s a hunt), `tests/hunted-ui.mjs [phone|short|side|desk]` (menu to result sheet; `SHOT=dir`), `tests/hunted-online.mjs` (two in a room). The stand-in gets away in a Jeep nearly always on Easy, most times on Medium and one time in five on Hard; a low rear-drive car has it much harder. It is a guess at a player: nobody has played it by hand yet, the sounds have not been listened to, and no real phone has run it.

## The city's cars (`js/car-shape.js`, `js/street-cars.js`, `js/city-cars.js`; owner, 2027-01-01: "the regular cars are incredibly basic and not good looking")

Everything on a street that is not a rig is worked out in code when a place loads; there are no model files, so nothing is downloaded and the phone copy only gains a few kilobytes.

- **`js/car-shape.js`** is the method. `Body.shell` wraps a skin round the sides, nose and tail from a few curves (side view, plan, cross-section) and closes it over the top; a car is two shells, body and cabin. `cut` then cuts an outline (window, lamp, grille, gap, wheel arch) into the skin from the side, front, back or top, or measured round the corner (`wrap`, `tail`), and can sink it (`push`). The corners keep the smooth light of the body, so edges are crisp and panels still shine as one. `pod`, `block`, `rod`, `slab` are bolt-on pieces, `wheel` the wheels, `decal` a piece of skin for lettering.
- **`js/street-cars.js`**: seven bodies with no maker's badge, in the three sizes traffic and physics know (`SIZE`): sedan, hatch | crossover, big SUV, minivan | crew-cab pickup, work van. A new one is a row in `KIND` and a face in `FACE`.
- **Three levels** (`lv`): 2 up close (16,000 to 19,000 triangles), 1 down the street (7,000 to 9,000), 0 far off (1,000 to 1,200). `REACH` in `js/city-cars.js` says how near and how many: a computer draws up to 14 at level 2 and 56 at level 1, a phone 18 at level 1 and none at 2, Low 6 at level 1. `Parked` keeps far cars in squares of four shapes at most and takes the nearest out; `Moving` draws the traffic, with wheels that turn and brake lights (`drive`).
- **Cost**, Boston on Medium, four places on the route, before to after: about 30% more triangles on a computer, 20% on a phone, 30% on Low, and 5 to 10% more draw calls. Loading took under half a second more here. Not timed on a real phone.
- Race days and the desert town use the same bodies through `cityCar`.

## Damage anywhere, and trail repair (`js/harm.js`, `js/damage-ui.js`; owner, 2026-12-28: "a selectable option anywhere in the game that is normally off", "when you hold trail repair, let's have me get out of the car and fix whatever's broken")

The derby's damage as a switch: Damage in Settings and in the pause menu, off until it is turned on. The rules (`Damage`) and the metal (`Wreck`)
are the derby's own. With it off nothing in the physics changes, so grades, races and times are as before.

- **What hurts** (`Hurt`, which the physics calls): walls, trees and rails (`solid`), other rigs (`met`, `fell`), a rock under the floor (`under`), a side or a bumper
  on the ground (`ground`), landings (`land`), water in the engine (`water`), and rounds, rockets, mines, shells and hub cutters. The numbers are at the top of the file.
  They are set so that creeping over obstacles, a scrape or an ordinary jump breaks nothing: computer drivers ran 3 km of six trails and roads with only scuffs.
- **Repair.** Stop and hold Repair (8 on a keyboard; from a controller's rig wheel one press starts it, gas or brake ends it). `jobsOf` lists what is broken, the worst first:
  engine, radiator, gearbox, lost wheels, then steering, tires, weapons, body panels, bodywork. Each is fixed as it is worked on, so letting go halfway leaves
  the rest broken. It says what is being fixed, and when the rig can be driven (`drives`). A wreck takes about 25 s, under 10 to be drivable; Zip Ties halve it.
- **The figure** that gets out is `js/mechanic.js`, which reads `game.harm.fix`. Both walk the same line round the rig (`walk` here, `wayRound` there).
- **The tools** (`js/repair-kit.js`; owner, 2027-01-01: "improve the repair animation? Probably actually have some tools and such?"). The order and the times above are as they were;
  this only shows. The driver carries a toolbox from job to job and stands it open beside them. `plan` says which tools a job takes and until how far through it: a dead engine is sprayed
  with an extinguisher first, then a ratchet and oil (an impact driver and a screwdriver on an electric rig); coolant; a ratchet under the sill for the gearbox; a lost wheel is a farm jack, the
  wheel lifted on, and a cross wrench; a wrench for the steering; an air line from a compressor for a flat; an impact driver for panels; a hammer and block, then a rag, for the bodywork. Shapes are
  in `DRAW` (working end at 0, handle towards +z), how each is held and moved in `MOVES`, its sounds in `toolSound`. A new tool is a row in `DRAW`, `ARC` and `MOVES`. Each tool is two draw calls.
- **The rig while it is worked on** (`Mechanic._rig`): the corner with the lost wheel is drawn up on the jack (the model's root is turned; the physics knows nothing), the hood is open for the
  engine and the radiator (`Wreck.prop`, when the body has been taken apart), and all of it is put back when a job ends or Repair is let go.
- **The view** (`Mechanic.watch`, at the end of `Game._camera`): while somebody is out, it comes round to beside them, whichever view was on, and goes back after to exactly where the driver had
  put it. A drag turns it about the work and it stays there; two taps undo the drag, then leave; the Camera key leaves at once. Not with reduced motion. Animals, riders, the robot and the two living cars have nobody out, so nothing changes for them.
- **It stays until you repair it** (owner, 2026-12-29: "I think the damage should stay with you until ... you repair it"). Back to trail, Retry, a skip, a regroup, the Playground's
  reset and Flip upright set the rig down as broken as it was (`Harm.back`), and a dead one is reminded of Repair. A change of gear cards on the same rig is a new game, so
  `keep` and `give` carry the damage over. `setDown` tries its spots with `veh.harm` off, so being set down hurts nothing. Whole again without a repair: another rig, a new drive,
  the switch turned off, Kid controls turned on, a demolition (before and after). The convoy rig is still put right when you are set down: nobody can repair it.
- **Computer rigs** (the convoy rig, race rivals) break too, and patch themselves up after `PATCH` = 15 s dead. Kid controls: nothing breaks.
- **Friends and split screens** (`HarmLink`): each game says what its own rig has been through, with the derby's records under a leg number of their own (-7) in
  `rig:pit`. Whoever arrives later is told everything so far. Each driver's own switch says whether they can be hurt; on a split screen it is one switch. Friends
  see the damage and the repair happen, but not the figure.
- **Checks.** `tests/harm.mjs` (rules and repair, no browser), `tests/harm-ui.mjs` (`ONLY=switch|stays|repair|tools|others|weapons`), `tests/harm-online.mjs`, `tests/harm-split.mjs`, and the
  `damage` scenes of `tests/hud-overlap.mjs`.
- **Not done.** The thresholds were set by computer drivers and arithmetic, not by a person. Taking the body apart the first time something bends costs one long frame,
  not timed on a real device.

## The Playground (`js/playground.js`, trail `p1`; owner's ask, 2026-12-24)

"A playground that has all the terrain types, really difficult obstacles, like even more difficult obstacles than we've put
into the trails ... an oval track ... some jumps. Really pretty scenery ... the ultimate hangout spot." It is not a real
place and nothing in it is fetched: `node tools/rig-hero/playground.mjs` writes `data/p1/` from height functions in that
file, in the form `bake.py` writes a surveyed trail, and adds its line to `data/index.json`. It is listed with the tracks
(`tools/rig-hero/tracks.json`, `made` and `blurb`; `bake.py` skips it because it has no route). Run `catalog.mjs` after.

- **Online** (owner, 2026-12-28): it can be hosted like a trail (`TRAIL_ID` in `server/rigRooms.ts`, `canHost` in `js/net.js`), so
  the room server must be on that version first. Up to four drivers, alone or on split screens. A friend is set down beside
  whoever is there, and Jump to finds clear ground near them. The teeter and the crush cars answer to every rig, but each
  screen works them out itself. Check: `tests/playground-online.mjs`.
- Layout (x east, z south, metres): a one mile oval, 16 m wide, banked 2 degrees on the straights and 14 in the turns
  (in the ground itself). Inside it, west to east: Mount Frostbite (snow, 20 m), two lanes of rock obstacles driven north,
  The Cauldron (a rock bowl), Boulder Alley, The Whaleback (a rock fin whose west face goes from 25 degrees at the south
  end to 45 at the north, "The Wall"), the camp with Hog Wallow (mud) north of it and Gator Hole (a pond) south, Little
  Sahara (dunes, with the 16 m Big Kahuna), and the jump park (three tabletops, the Moon Shot gap jump, whoops). Outside:
  a lake with a beach, forest, hills, and mountains.
- `meta.free` makes it a place to roam: `game.js` skips the trail end and the off-trail hint, takes the rig's place on the
  route from anywhere, and hands Back to trail, Skip and Jump to convoy to `Playground`. `physics.js` gives it the
  circuits' top speed. `meta.play.spots` is the Go to list; a spot with `ex`, `ez` is an obstacle, conquered by driving
  from its start to its end without Set upright (kept in the logbook under `p1`). Laps of the oval are timed from the
  line while the rig stays on the road; the best per rig is `save.playLap`.
- **Devil's Backbone** (hourly run 19, 2026-12-25, on the same ask): a 226 m rock trail north of the oval, through a timber gate and
  up to a flag. `BACK` and `SPINE` in `tools/rig-hero/playground.mjs` place it; `BACK=1.1,1,1,1` with `OUT=<folder>` builds other
  sizes to try without touching the game's data. Four obstacles in a row, each its own place on the Go to list. Five starting lines:

  | | rating | 35s locked | built, 40s | Grave Digger |
  |---|---|---|---|---|
  | Knucklebuster (three ledges, 127 to 147 cm) | 7 | 0 | 0 | 5 |
  | The Rack (cross-axle holes, then a ledge) | 7 | 0 | 0 | 5 |
  | Giant's Marbles (120 boulders, 0.67 to 1.7 m) | 7 | 0 | 0 | 5 |
  | The Throne (9 m up, three ledges, 145 to 160 cm) | 8 | 0 | 0 | 4 |

  Resized 2026-12-25 (hourly run 31): the better test driver (three looks a metre) had got locked 35s up The Throne 4 times in 5 and
  The Rack 2, and 40s up all four at least once. Over 11 starting lines each, 40s now get up once in 44 tries. The Throne was
  15 m up 27 degrees: a slope like that stops Grave Digger before it stops 40s, whatever the ledges, so it is now a gentler slope
  with taller ledges, 10 m apart so that its long wheelbase has room. Ratings: 6 beats 40s or leaves it to luck, 7 and
  8 stop them every time; every one must go for Grave Digger at least 4 times in 5, so nothing there is impossible. New challenge:
  all four on Devil's Backbone.
- **Past the trail scale** (owner, 2026-12-25: "The playground should have trails and stuff that is past 5 in difficulty").
  The wheel and axle physics (PR 33) made crawling harder and the sizes were left alone, so Widowmaker and Stairway are now
  rated 6: a built Wrangler on 40s gets up them 0 and 3 times in 5, Grave Digger 5 in 5 (Widowmaker also goes on 66s). Big
  Kahuna wants sand tires. Do not shrink the Playground when the trails are regraded. The figures below are from before.
- **Three older rocks made taller** (the owner said yes, 2026-12-25 15:48): with the better test driver, 40s got up Widowmaker and
  Stairway (both 6) every time and locked 35s got up The Vise (5) every time. Ledges are now 20%, 10% and 15% taller. Over 11 lines:
  35s none at any of them; 40s 2 at Widowmaker, 3 at Stairway, 11 at The Vise; Grave Digger 11 at each. `tests/playground.mjs` passes.
- How hard it is, and how that is checked (regraded 2026-12-24 evening): `node tests/playground.mjs` ("Playground check
  passed.", 45 s) drives every obstacle. A stock Jimny on open diffs gets through 4 of 13, a built Wrangler 11 of 13 (it
  wants a snorkel for Gator Hole and a full-pedal run for Avalanche Chute). The five fives, all rock, follow the owner's
  rule for the trails: a Wrangler on 35s with both lockers in is stopped, a built one goes. Five starting lines each.
  `node tests/playground.mjs <rig> <gear,gear>` prints one build's results. Unlike the trails there is no 37s rule for all
  of them: The Vise and (on two lines of three) Twisted Sister go on 37s, the other three want 40s and a lift.
- Why it was regraded: the check used a driver that held a straight line and never looked at the ground. The trail test
  driver now takes the rock (sand, snow, mud, water and the bare climbs keep the plain one, which carries speed; the trail
  driver crawls into those and stops). It found what a player would have:
  - Widowmaker let 35s up on 2 lines of 3. Its first ledge was the tallest here but tilted so much that one end was easy.
    Both ledges now stand about the same height (0.92 and 0.9) and hardly tilt: 35s 0 of 5, built 5 of 5.
  - The Vise was backwards: 35s walked it, 37s mostly did not, and 40s ended on their side every time. A deep notch leans
    a wide rig further than a narrow one, so the notch went from 1.08 to 0.75 and its exit ledge from 0.7 to 0.82:
    35s 0 of 5, 37s 5 of 5, built 5 of 5.
  - Boulder Alley: the boulders are 10% lower. Built 1 of 5 lines before, 5 of 5 after; 35s still 0 of 5.
  - The Wall: the slope met the flat at a square 45 degree corner, and a rig on 40s with a lift that took a run at it
    rammed it and stopped, 12 pulls of 12. The foot of the whole fin is now rounded over 5 m, and all 12 go up.
  - The Wall and Avalanche Chute are fours now, not fives: speed gets a stock rig up them, so they are not tyre gates.
- Drawn by `playground.js`, not by the ground: the road surface and gantry, signs, the camp (shelter, fire, flags, tents,
  lights), a grandstand, light masts, a dock, balloons, and snow peaks on the skyline. Posts and the like are solid
  (`solid`, circles); the dock and grandstand are blocked the same way. Flags, fire and balloons hold still under
  reduced motion.
- Not done: the convoy computer rig only knows the oval; banking and kerbs from the circuits are separate (`track.js` is
  not used here, so its guard rails do not fence the infield); the phone copy needs `data/p1`, `js/playground.js` and
  `art/trails/p1.webp` added by whoever updates it.

### Second round (owner: "go ahead and add all of those, as well as a pyramid", then "pull up a map ... click on different spots to teleport there", 2026-12-24)
- In the ground (`playground.mjs`): the rally loop (gravel round the lake, centre line = the lake's ellipse times `rallyF`, sampled into
  `meta.play.rally`), the mega ramp (`RAMP`, aimed at the lake), the hill climb ladder (`HILL`: 20, 30, 40 and 50 degree lanes up one
  14 m hill, rounded foot), two mud run lanes (`MUDRUN`) and the tug of war pad (`PAD`).
- On the ground (`Playground._structs`): flex ramp, step pyramid, teeter-totter and crush cars are heights laid over the world's own.
  `world.height` is wrapped for the life of the playground and restored in `dispose()`. The teeter's slope and the cars' squash change live.
- Measured (`Playground._scores`, bests per rig in `save.playBest`): RTI (left front wheel's distance up the ramp over the wheelbase,
  times 1000, while the other three wheels carry weight), pyramid steps (same rule), hill height per lane, jump distance from the ramp's
  lip to touchdown, rally time (must stay within 13 m of the line), mud run time (stop on the line, 3-2-1-GO, a jumped start is void).
  Tug of war calls a winner when a strapped pair on the pad moves 6 m: not tested with two real players.
- Challenges: `GOALS` in `playground.js`, ticks in `save.playDone`, listed under the places on the Go to list. Every figure in them is my choice.
- Night: the Night key on the Go to list (`Playground.night`, saved in `save.playNight`) dims the sun, sky and fog in place, shows stars,
  and turns on four floodlights and a beam ahead of the rig.
- Map: the Map key in the rig controls (`js/play-map.js`, Q). Same look and gestures as the city's `js/city-map.js` on the Salt Lake
  branch, on purpose; they are separate files so the branches do not collide. A tap on a named place goes to its start; a tap anywhere
  else sets the rig down there, nudged off trees, rocks and structures.
- Test driven in the browser by a scripted driver (stock Wrangler): jump 175 ft at full throttle, rally 1:31 at 29 mph, mud run 10.7 s,
  20, 30 and 40 degree lanes topped with an 18 mph run and 32 ft up the 50, teeter crossed, all eight cars flattened, RTI 239 and
  2 pyramid steps for a driver that does not stop (it rolled the rig both times, which is what the far end of each is for).

### The convoy rig follows the player anywhere (owner, 2026-12-24: "even if you go off the map, they follow you. With the exception being if you told them to go ahead, then they're following the map")
- This is in the shared `js/convoy.js`, so it holds on every trail, track and city. Behind you (`mode` "follow") the computer steers along
  your own tracks: `Convoy._track` lays a point every 1.5 m you move and `_drive` aims a little way along them, stopping a gap short of you.
  Sent ahead (`mode` "lead") it drives the route exactly as before.
- Left more than 130 m behind, rolled, or after you jump somewhere (reset, Go to, map), it is set down behind you with `placeBehind`:
  on the route if you are on it, else on the ground behind your rig. `ahead()` (which end the strap hooks to) now goes by where the rig
  actually is relative to yours.
- Checked in a browser with a scripted player: in the Playground it left the oval after the player, doubled back, waited 9 m behind and
  reappeared after a Go to; on t34 it followed 8 m off the trail; sent ahead it went back to the route. Not checked: long drives far
  from the route on a surveyed trail, where the ground beyond the trail corridor is coarse.

## The garage's five tabs (owner, 2026-12-31; they replace the "More" list)

Off-road, Race and street, Gadget cars, Heavy machines, Heroes and beasts: `TABS` in `js/rigs.js`, and `IN_TAB` under it says which rig is
where. **A new rig** says `tab: "<id>"` on its own row, or is added to `IN_TAB`; one that says neither goes by what it is.

- The lot opens on the tab that fits where you came from: the off-road rigs from the camp, Race and street from a race, Heavy machines from
  a demolition (by the event's name, or `tab` on the event handed to `App.garage`). In the middle of a drive, on a split screen and for a
  rival or the convoy rig it is the tab of the rig in hand. Any rig can be picked from anywhere ("selectable in any of the 3 menus").
- Over the tabs is your own row: starred rigs, then the last four driven, whatever tab they are in, and the rig in hand when it would be in
  neither that row nor the open tab. With nothing in it, it is not there.
- **The most capable rig stands first in every tab**, by the score of the menu you are in (owner, 2027-01-01: "organize the rigs from ... most capable to
  least capable ... and that will change from menu to menu"). The order is of the rigs as they come, from `js/rig-ranks.js`, so mods move nothing; the
  Crawl Index has two orders, with Stock capability and with the full kit. After adding a rig or changing how one drives or scores:
  `node tools/rig-hero/rank.mjs`. `tests/indexes.mjs` fails when the order has gone stale.
- A controller's bumpers step through the tabs. Anything but an off-road rig stands on the back lot at night (`Workshop.back`).
- Recovery jobs still never strand the Unimog or the dune buggy (`TOO_ODD`).

## Rig pictures: one studio (owner, 2026-12-31: "we need to standardize the picture for everything")

`node tools/rig-hero/cards.mjs` takes them all (about 4 minutes), `cards.mjs <ids>` some, `cards.mjs --stale` only those whose model changed since.
Same lens, lights, angle and turned wheels, a dark floor, the tab's colour behind, and the rig filling the frame. (A figure
for size was tried; the owner: "Let's do no figure".) The rig is the game's own, built and settled on its springs, so what code
draws is in the picture too. `art/rigs/taken.json` keeps what each picture was taken of; `tests/rig-pictures.mjs` fails when one is missing or
older than its model. **After changing a rig's model, run `--stale` and commit the picture and `taken.json`.** If two branches clash in
`taken.json`, take either side and run `--stale`.

## Road manners (`js/physics.js`, 2026-12-24)

The owner: "You roll too easy in this game, like unrealistically easy. Also your pavement does not handle like pavement",
and "going straight should not be as hard as it is". What was measured on the level strip (`?trail=k3`): on a side slope
every rig slides (about 37 degrees on rock) before it tips, so the standing balance was right; the rollovers came from
driving. A Wrangler at full lock rolled at 45 mph and up on asphalt (1.02 g of grip under a 1.19 stability factor on soft
springs), and any rig given full power in a bend spun (all of a tyre's grip went to drive, none was left to hold the tail)
and then tripped sideways. What changed:

- **Aids** (`AIDS`, fading in from 4 to 10 m/s, so crawling is untouched): traction control holds the engine to what the
  driven tyres have left after cornering (`wh.fyWant`); braking leaves the tyre its cornering share (not the handbrake);
  roll mitigation gives up side grip as the inside tyres unload (`ROLL_*`), so a rig slides wide before it trips.
- **Pavement tyres**: asphalt grip is scaled by `rig.pave` (0.8 for an off-road tyre, `PAVE_OFFROAD`; Roadster 1.12,
  DB5 0.9, Tumbler 0.86), and the tread is stiffer there (less slip, shorter build-up). `rig.cg` sets a centre of
  gravity height where clearance plus 0.40 m is wrong (Roadster 0.42).
- **Steering at speed** is limited to the lock for about 1.2 g plus working slip (`STEER_G`, `STEER_SLIP`), with the
  slide angle added back for catching a slide. The touch wheel and sticks have a 5% dead centre and are finer near the
  middle the faster the rig goes (`js/input.js`).
- After: Wrangler and Jimny corner at 0.72 to 0.76 g on asphalt at full lock from 30 to 80 mph without going over; the
  Roadster holds about 1.1 g. Obstacles (low speed) test as before.

Second pass, off road (same day; the owner: "we need big improvements still in the drivability both on and off road"):

- **Digressive dampers** (`DAMP_KNEE`, `DAMP_KNEE_REB`, `DAMP_BLOW`): firm for body movement, a quarter of the slope
  past the knee, so a sharp hit moves the wheel instead of throwing the rig. The bump stop is a tyre's stiffness
  (`BUMP_STOP` 5, was 9) and its damping is digressive too.
- **Ground slope read wider at speed** (`NORMAL_WIDE`): a tyre answers to 0.3 m of ground at a crawl and up to 1.2 m at
  speed, so small stuff pushes it up without shoving it off line.
- Measured with a one-foot half-sine bump under the left wheels only (made-up flat world): Wrangler at 40 mph leaned
  15 degrees and ended 4.5 m off line, now 6 degrees and 0.2 m; the Jimny rolled over at 40 mph, now leans 29 degrees
  and stays up. `tests/obstacles.mjs t34` passes the same four of five; Tip-Over Challenge now goes in 4H where it took
  4L and the rear locker, so obstacles are a little easier than before.

## Grave Digger and the lofted-body kit (`tools/rig-hero/loft.mjs`, `gravedigger.mjs`)

`loft.mjs` is the DB5 and Roadster method made reusable for the vehicles added after them: `car(id)` gives the rig's
figures, default materials and mesh helpers; `shell({ yTop, yDeck, xDeck, yBot, ... })` gives one smooth body surface
with `patch()` for glass, lamps and shut lines; `finish(wheel)` assembles, sizes the wheels to the tyre's exact radius
and saves. A patch can carry vertex colours (`colour(s, y, side)`), which is how a painted body is done with no texture.

Grave Digger (`grave-digger`, under More): 10,000 lb, about 1,450 hp, 66 x 43 inch tyres and the 21.8:1 drive are from
Edmunds' test of Grave Digger 20; torque, wheelbase (3.56 m), track (2.7 m), 26 in of travel and the heights are
estimates. `rig.hNose` / `rig.hTail` give the body's end heights because its body ends inside its own tyres, and
`rig.cg` its centre of gravity (1.18 m). The engine retains its blower whine and the headlamps are red.
The panel van uses separate wings, a tube cage and articulated `AxleF` and `AxleR` groups. Each link runs along local Y
from its chassis pin to the moving axle pin. `gravedigger-art.mjs` draws the two flanks and flames into one embedded JPEG.
Install the Rig detail kit dependencies together with `@resvg/resvg-js@2.6.2 jpeg-js@0.4.4` in `tools/rig-hero`.
Run `node tools/rig-hero/gravedigger.mjs` at the repo root to bake shading, embed the painting and compress the GLB.
Check the model budget, shared dirt mask and suspension pins with `node tests/models.mjs` from the game folder.

## The DeLorean time machine

Under More in the garage. `tools/rig-hero/rigs/delorean.mjs` builds the model, with the film car's flux bands (material
`Coil`), cables, reactor vents and Mr. Fusion on the DMC-12's body.

- **The body (2026-12-28, "see if you can make that look more realistic").** Drawn on the studio in `detail.mjs`, not on the
  truck kit. A few lines along the car (`W`, `sh`, `xin`, `rail`) say where its folds run, and every outer surface is worked
  out from them. The wings, doors, bonnet, sails and roof are separate sheets (`panel`) with turned-in edges and 7 mm gaps
  over a dark liner. Overall length, wheelbase and track are the real car's; the lines between are drawn by eye.
- **The steel** is bare metal with a fine grain along the car: `tools/rig-hero/brushed.mjs` makes the grain maps and packs them
  into the file (shared with the Cybertruck). It has no clear coat, so `tests/models.mjs` lets it off that check.
- **Wheels** are the turbine casting, smaller in front than behind (14 and 15 inch). A rig file can give `wheel()` a function as
  its `face`, and draws its own wheel that way.
- **Budget**: about 121,000 triangles and 0.9 MB; `tests/models.mjs` holds it to 125,000 and 1.2 MB.
- A body is drawn with the centre of gravity 49% back even where `rearW` moves it, as `cgShift` in `js/rig-model.js` expects.
  `studio()` now sees to that, or a rebuilt 911, ZR1X, buggy or rally car would sit off its wheels.

The rig entry has `time: true` and `hover: true`; figures are the real DMC-12's (2.85 L PRV V6, 130 hp).

- **Time circuits** (`_time` in `js/gadgets.js`, on by default, a key under "Flux"). From 60 mph the flux bands start to
  glow; sparks, arcs over the body and a field of light on the nose build until 88 mph. At 88 there is a white flash,
  the car is gone and two rows of flame burn where its tyres ran (in the air if it was flying). The camera stays on the
  fire for 1.7 s. The car comes back with three flashes, each a ring of sparks closing on the spot, frosted white, and
  the frost clears in about 7 s. It re-arms once the speed has dropped under 70 mph.
- **Where it comes out.** On a trail: 30 m short of the next obstacle at 25 mph, and the run counts as skipped (no best
  time). With no obstacle ahead, or on a circuit: the straightest stretch 350 to 950 m up the road, still at 88 on
  pavement. On the drag strip: 150 m straight ahead, and never during a timed race.
- **Fly**: the same hover as the Roadster (`rig.hover` in `js/physics.js`, less air drag so it can reach 88 flying); the
  wheels fold flat under the car (`Gadgets.post`, after the model is posed each frame).
- Sparks are their own additive points (`Sparks`), the flames one instanced mesh per jump, so neither uses up the
  shared dust particles. Under `prefers-reduced-motion` the white flash is a third as strong.
- Not done: the sky does not change with the date shown on arrival (the sky cannot be rebuilt mid-run).

## Unimog and the V8 dune buggy

Both under More, both on the lofted-body kit.

- **Unimog U 4023** (`tools/rig-hero/rigs/unimog.mjs`): cab, drop-side bed, raised air intake, and portal axles drawn with
  the tube above the wheel centre. 170 kW, 900 Nm, 3.85 m wheelbase and 6.0 m length are from Mercedes-Benz Trucks;
  clearance (410 mm), angles (44/34/51) and kerb weight (6.1 t) are from memory. Very low gearing (`low: 3.0`).
- **VW dune buggy** (`tools/rig-hero/rigs/dune-buggy.mjs`): a Manx-style tub on a Beetle pan shortened 14.25 in (2.04 m
  wheelbase) with a 6.2 L LS3 (430 hp) in the open behind, 790 kg. Paddle tyres at the back: `sand: 1.45` in the rig
  entry multiplies grip on sand and cuts how far a slow tyre settles into it (`js/physics.js`), so it is quick on dunes
  and ordinary elsewhere. Weight, clearance and angles are estimates.

## Group B, the track cars and the F1 car

All under More. `tools/rig-hero/coupe.mjs` holds what the closed cars share (shell, glass, shut lines, wells, a
spoked wheel, level beads and painted bands on the flank); each car's file holds its lines and its own parts.

| Rig | File | Real figures used | From memory or estimated |
| --- | --- | --- | --- |
| Audi Sport Quattro S1 E2 | `rigs/audi-quattro-s1.mjs` | 540 bhp, 590 Nm, 1,090 kg, 2,224 mm wheelbase, size (ultimatecarpage.com) | clearance, angles |
| Lancia Delta S4 | `rigs/lancia-delta-s4.mjs` | 490 PS, 890 kg, 2,440 mm wheelbase, size (Wikipedia) | torque, clearance, angles |
| Red Bull RB1 (2005) | `rb1.mjs` | Cosworth TJ2005 3.0 V10, 915 hp at 19,000 rpm (Wikipedia). It is the only V10 Red Bull: the team started in 2005 and V10s were banned for 2006. | 605 kg, size, torque, downforce |
| Porsche 911 GT3 RS (992) | `rigs/porsche-gt3-rs.mjs` | 518 hp, 342 lb-ft, 184 mph | weight, size, tyres, downforce |
| Corvette ZR1X | `rigs/corvette-zr1x.mjs` | 1,250 hp combined, front motor 186 hp (GM) | weight, size, engine torque |

New rig fields, all read in `js/physics.js`:
- `loose`: grip multiplier on dirt and gravel (rally tyres; 1.18 for both Group B cars).
- `aero` and `aeroMax`: downforce in newtons per (m/s) squared, used as extra grip up to `aeroMax` times the car's
  weight (the springs are not loaded with it, so cars do not bottom out). RB1 2.3 up to 2.6 g, GT3 RS 1.35, ZR1X 0.78.
- `vmax`: top speed on a circuit in m/s, in place of the rule from power.
- `diffR` (read in `js/rig-model.js`): caps the generic diff ball, which showed between the F1 car's open wheels.
- Engine voices `f6`, `v8f` (flat-plane) and `v10` in `js/engine-sound.js`.

The RB1 rides at 75 mm, not the real 30 to 50: the circuits come from 10 to 30 m elevation tiles and it grounded on
crests. It still cannot be driven over one crest of the Nordschleife at walking pace (metre 10,838 in the test drive).

### Road manners, third pass: lift-off, lane changes, stability control

Measured with a scripted set of manoeuvres on the level strip (braking from 60, a step of steering, a lane change at
55 mph, lifting off / braking / full power in a bend at 50, a launch with steering), on asphalt and dirt:

| | Before | After |
| --- | --- | --- |
| Lift off the gas in a bend at 50 mph (Wrangler / Jimny) | slides 64° / 120° (a spin) | 13° / 14° |
| Lane change at 55 mph, Wrangler | 23° slide, 4 s to settle, ends 39° off line | 5°, 0.7 s, 4° |
| Lane change at 55 mph, Jimny | 38° slide, ends 61° off line | 6°, 0.7 s, 5° |
| Hands off after a steering step | 2 to 3.3 s to stop turning | 0.4 to 0.6 s |

Two causes, both in `js/physics.js`:
- The steering limit at speed gave back the slide's angle in *either* direction, so holding the wheel over while the
  tail stepped out wound on more lock. Now only steering against a slide gets the angle back; steering into one loses
  lock past `SLIDE_FREE` at the rate `SLIDE_BACK`.
- There was no yaw damping beyond the tyres. Stability control (`ESC_DEAD`, `ESC_GAIN`, `ESC_MU`) pulls the yaw rate
  back toward what the steering asks whenever the rig turns faster than that, using at most 55% of one tyre's grip and
  scrubbing a little speed. It fades in with the other aids (4 to 10 m/s), is off while the handbrake is held and
  during trail turn assist. Cornering grip, braking distances, drag times and the obstacle results are unchanged.

## Road manners, fourth pass: hits at speed

Measured with a made-up bump on the level strip (half a sine, 0.3 m tall and 1.2 m long, under the left wheel track
only, hands off the wheel). Heavy rigs with long travel shrugged it off; light, narrow rigs with short travel went
past full travel into the bump stop, which is five times the spring rate, on one side only:

| One-sided bump, lean | 15 mph | 25 mph | 40 mph |
| :-- | :-- | :-- | :-- |
| Jimny, before | 13° | 17° | 21°, 4.5 m off line |
| Jimny, after | 11° | 10° | 7°, 0.8 m off line |
| Willys MB, before | 19° | 25° | rolled over |
| Willys MB, after | 19° | 14° | 13° |
| FJ40, before | 14° | 17° | 22° |
| FJ40, after | 13° | 10° | 8° |
| Wrangler, before and after | 6° and 5° | 8° and 3° | 6° and 2° |

(The bump alone tilts a 1.25 m track 13 degrees if the rig creeps over it, so the low-speed figures are geometry.)
Over the same bump under both sides (a whoop) the Jimny's pitch went from 27 to 14 degrees at 25 mph and from 25 to 9
at 40 mph; at 15 mph it still bucks 23 degrees.

What changed in `js/physics.js`, all of it faded in with speed like the other road manners (nothing below 4 m/s, all
of it from 10 m/s, so crawling, ledges and obstacles are as they were):

- `HIT_G`, `HIT_SOFT`: what one corner sends into the body past 2.3 times its resting load is a hit, not cornering
  (flat-out cornering stays under that; grip figures did not move). 80% of that excess still lifts the rig, but it is
  applied at the middle of the axle, so it cannot tip the rig onto its door.
- `HIT_PITCH`: the same excess is also moved 60% of the way from the axle toward the middle of the rig, so a whoop
  lifts more than it bucks.
- `TYRE_GIVE`, `TYRE_RATE`: past full travel the tyre's sidewall gives first (14% of its radius at 1.6 times the
  spring rate) before the bump stop. Applying this while crawling let the body sit lower on ledges and left the stock
  Wrangler stuck at two places on Hell's Revenge, which is why it is tied to speed.

Launch was on the list as too slow (2.8 s to 30 mph). Measured straight, the Wrangler 392 does 0-30 in 1.88 s and 0-60
in 4.23 s and the 911 GT3 RS 1.18 s and 2.58 s; the 2.8 s was with steering held. No change made.

Not checked: how this feels by hand on a phone; whoops in a row (washboard) on real trail ground.

## Off road at speed: washboard and whoops

Measured on made-up ground on the level strip, hands off, speed held (`body g` is the rms of the body's vertical
acceleration over the section, `light` the share of the time the four tyres together carry under half the rig's weight):

- washboard: 6 cm ripples every 0.6 m for 30 m;
- whoops: seven 0.3 m whoops 4 m apart;
- a ledge: 18 cm up, 8 m on, 18 cm down.

| | Before | After |
| :-- | :-- | :-- |
| Wrangler, washboard 15 / 25 / 35 mph, body g | 0.63 / 0.66 / 0.60 | 0.48 / 0.34 / 0.32 |
| Wrangler, washboard, light | 31 / 35 / 38% | 24 / 19 / 23% |
| Jimny, washboard, body g | 0.48 / 0.49 / 0.45 | 0.38 / 0.31 / 0.35 |
| 4Runner TRD Pro, washboard, body g | 0.49 / 0.49 / 0.45 | 0.37 / 0.30 / 0.30 |
| Jimny, whoops 25 mph | 22° pitch, 1.50 s in the air | 21°, 0.70 s |
| Jimny, whoops 35 mph | 30°, 0.78 s | 16°, 0.55 s |
| 4Runner, whoops 25 mph | 16°, 0.70 s | 11°, 0.23 s |
| Wrangler, whoops 25 mph, body g | 0.88 | 0.75 |
| Wrangler, ledge, landing hits | 4 at each speed | none |

Why it shook: there is no wheel weight or tyre between the ground and the spring in this model, so every ripple went
straight through the damper into the body. What changed in `js/physics.js`, all faded in with speed (off below 4 m/s):

- `TYRE_SOAK`, `TYRE_TAU`: the springs and dampers see the wheel's travel less up to 2.5 cm either side of where it
  was 0.04 s ago. Ripples vanish; slow body movement and big hits pass whole. The delay would cost damping on slow
  movement (the spring answers late), so the damper is given `k * TYRE_TAU` more to make it up.
- `STOP_BACK`, `STOP_BACK_AT`: a wheel leaving the bump stop quickly gets back only 40% of the stop's force. A
  bottomed rig is no longer fired back into the air, which is most of the whoops result.

Tried and dropped: the same bump stop rule as a hard switch at any speed, and a damper that answered a filtered wheel
speed. Both left the stock Wrangler stuck near metre 5290 of Hell's Revenge in `tests/all-trails.mjs`, and the filtered
damper made whoops worse (less damping where it is needed). A light rig at 25 mph still flies through 0.3 m whoops:
the ground alone throws it up at about 2.6 m/s there, so slowing down is the answer, as it is for real.

Not checked: real trail ground beyond Hell's Revenge; how it feels by hand on a phone.

## Steep descents

Measured on a made-up rock ramp on the level strip (15, 25, 32 and 36 degrees, tilted 4 degrees to one side), rolled
onto at 3 mph. Wrangler; the Jimny's figures are within a few tenths.

| | 15° | 25° | 32° | 36° |
| :-- | :-- | :-- | :-- | :-- |
| Low range, feet off, before | 5.1 mph | 7.3 | 10.3 | 20.0 and climbing |
| Low range, feet off, after | 1.8 | 1.9 | 1.9 | 2.0 |
| Low range, pedal just touched, before | 26 mph | 50 | 67 | |
| Low range, pedal just touched, after | 5.0 | 5.1 | 5.1 | |
| High range, feet off, after 12 s, before | 24.5 mph | 52.9 | 71.6 | 81.7 |
| High range, feet off, after 12 s, after | 5.1 | 13.1 | 22.1 | 27.1 |
| Full brake from 10 mph: how far the rig slewed, before | 13° | 29° | 94° | 27° |
| Full brake from 10 mph, after | 13° | 6° | 6° | 5° |

Trail control already held 1.5 mph on all of them and still does. Stopping distances did not change (1.7, 3.9, 9 and
19 m: on 36 degrees the rock barely holds a rig at all).

What was wrong, in `js/physics.js`:

- Engine braking only answered speed (and weakly), so the steeper the hill the faster the rig settled, and past 30
  degrees it ran out of hold altogether. Now it also works against the slope itself: `EB_LOW` (90% of the slope's
  pull in low range) and `EB_HIGH` (55% in high range, so high range still gathers speed), with a firmer hold on speed
  in low range (`EB_GAIN`). The limit is the tyres.
- With the pedal touched at all, engine braking was switched off and the pace governor could only hold back 7% of the
  rig's weight, so touching the gas on a descent meant a runaway. The governor now holds its pace (5 mph in low range,
  10 in high) against the slope with the same engine braking; it fades out as the pedal goes down.
- The brakes left the tyre no side grip below 9 mph (the anti-lock share only came in with the road manners), so a
  hard stop on a side slope slewed the rig round. They are anti-lock from a walking pace now (`ABS_FROM`); a parked
  rig holds as before.

Not checked: braking while steering down a real fin by hand; reverse down a climb (the code is symmetric, not run).

## Soft ground, checked

The "needs momentum" rule was checked on a made-up strip (50 m of dirt, then 80 m of level sand, mud or snow, or the
same on a 12% hill) with the Wrangler, Jimny, GX 550, 4Runner and Hummer EV, physics only, no browser:

- Crawling in at the pedal's first touch bogs every rig in all three (after 11 to 53 m). Arriving at 15 or 25 mph
  and keeping the pedal in carries every rig across level sand and snow; in mud the light Jimny and the heavy Hummer
  need 25 mph. Lifting off half way bogs the rig in mud, and the heavier rigs in sand.
- A rig that stops in it stays there at any throttle, with or without lockers (all four tyres sit the same on level
  ground) and with trail control. Airing down to 20 psi gets it going again in most cases, 12 psi in all of them, and
  it can back out along its own length (not the 4Runner in mud).
- `tests/all-trails.mjs` with the stock Wrangler drove Peters Mill Run (1.9 km of mud), Rocky Gap (1.8 km of sand)
  and Black Tail Wild Bill (1.8 km of snow) end to end with no resets.

That is what was asked for, so nothing was changed. Two things are the owner's call and are on the backlog: whether
trail control should work a bogged rig out, and whether a gentle start should get a stopped rig going on level sand
or snow without airing down.

## Braking in a straight line

Hard braking pulled a rig off its line wherever the ground was not dead flat (the 911 turned 6 degrees stopping from
60 mph on the drag strip). On perfectly flat ground every rig stops straight; on a made-up 2% camber, hands off:

| Full brake, 2% camber, how far the rig turned | from 60 mph | from 100 mph |
| :-- | :-- | :-- |
| 911 GT3 RS, before and after | 3.7° and 0.8° | 5.5° and 1.4° |
| Corvette ZR1X | 4.1° and 0.7° | 5.7° and 2.0° |
| Wrangler | 4.0° and 2.8° | 3.9° and 2.4° |
| Jimny | 3.0° and 1.6° | |

The tyres on the low side carry a little more and brake a little harder, and the turn that makes was slower than
stability control's slack, so nothing answered it. Now, braking with the wheel straight, the brakes are shared side
to side to hold the heading the rig had when the pedal went down (`BRAKE_HOLD` in `js/physics.js`; it uses the same
share of grip as stability control and ends the moment the wheel is turned). What is left happens in the last few
mph, where the road manners fade out. Stopping distances are unchanged (911: 32 m from 60, 86 m from 100).

## Off road at speed on real ground: landing in a bend

A computer driver that slows for bends the way a person would was sent down five trails (Hell's Revenge, t5, t10,
t21, t38) at 20 and 30 mph from three starts each, logging every rollover, slide past 25 degrees and lean past 30. The
rollovers at speed were all the same thing: the rig comes over a crest or off a drop while turning, lands on its
outside tyres with two or three times their resting load, and because grip grew with load without limit the landing
tyres bit with up to 1.5 g of side force and threw it over (Hell's Revenge metres 1008, 1252 and 1628).

Two changes in `js/physics.js`, both faded in with speed like the other road manners (nothing changes while crawling):
- `LAT_LOAD = 2`: a tyre's side grip stops growing past twice its resting load. Steady cornering never reaches that
  (measured grip on the level is unchanged), only landings and hits do.
- `TIP_FROM`, `TIP_FULL`, `TIP_LEAD`, `TIP_CUT`: once the rig is up on one side and still going over (lean past 17
  degrees, counting 0.3 s of its roll rate, with most of its load on one side), the loaded tyres give up to 90% of
  their side grip, so it slides and drops back onto its wheels instead of tripping.

Measured on made-up ground (rock, a third of full steering held), peak lean before and after:

| | 20 mph | 25 mph | 30 mph | 35 mph |
|---|---|---|---|---|
| Wrangler, 0.6 m crest in a bend | 9 / 6 | 12 / 10 | 17 / 13 | 20 / 14 |
| Wrangler, 0.4 m drop in a bend | 7 / 6 | 10 / 9 | 12 / 9 | 13 / 11 |
| Wrangler, 12 degree side slope | 7 / 7 | 8 / 7 | 13 / 9 | 18 / 11 |
| Jimny, 12 degree side slope | 7 / 7 | 10 / 10 | 16 / 13 | 27 / 15 |

On the real trails the three Hell's Revenge rollover spots are gone. Rigs still go over where a driver charges a
ledge or an obstacle at 15 to 20 mph with the wheel hard over (Hell's Revenge metre 3408, on the climb to Tip-Over
Challenge): that happens below the speed where the aids work and is left as it is. The trail scan itself is too
jumpy to quote totals from (the same drive changes with a metre's difference in line).

Also checked this run: the "911 takes 3.2 s to settle after a quick half turn" backlog item was the test's fault (the
car had turned off the paved strip onto rough ground). On flat ground the 911 settles in 0.23 s, the Wrangler in
0.38 s, the Unimog in 0.87 s. Nothing changed.

Checked: steady cornering grip unchanged (Wrangler 0.71 g, DB5 0.83 g at 30 mph), obstacles 5 of 5, `all-trails`
Hell's Revenge 3 resets and 0 undriveable (as before), mechanics, syntax and types pass. Not checked: a real phone;
rigs other than the Wrangler and Jimny on the made-up ground.

## Changing rig or gear on the trail

"Change rig" in the pause menu (`App.paused`, `app.swap()`; a gear key until 2026-12-28) opens the Garage over the paused run. "Drive on" (`app.swapDone()`)
with a different rig, gear or convoy rig reloads the trail in the new build and hands the run over with
`Game.snapshot()` / `Game.resume()`: the clock, penalties, resets, obstacles done, checkpoint and gear uses are kept,
and the rig is set down where it stood, or at the start of the obstacle it is in or has just failed (that obstacle is
open again). A run driven in two builds is marked like a skip: its time is not a record. Nothing changed means the
run just carries on. In an online room the driver takes their seat again with the new rig (`join` with `revive`), so
the others see the swap.

On a phone in portrait the gear keys are one row that now slides sideways when it holds more keys than fit; the fold
key stays at the right edge.

Rooms can be hosted on the three tracks: the server's room check only took trail ids (`t34`), not track ids (`k3`).
This is a server change, so it works on the live site only once merged.

## Phone steering at speed

Measured with a made-up thumb on the real pad geometry (a 43 px run each way on a 393 px wide phone): it rests 2 px
off centre with 3 px of jitter for 6 s, then makes a lane change by moving 40% of the run one way for 0.6 s, the
same the other way, and back to centre. Flat asphalt.

The curve between pad and steering already bent with speed up to 30 mph and then stopped, while the steering lock
the physics allows at speed is mostly a fixed slip allowance, so the same thumb movement turned the rig harder the
faster it went. `STEER_FAST` in `js/input.js` keeps the curve bending between 30 and 75 mph (touch and gamepad
sticks; keys are untouched). Full lock is still at the end of the pad.

| Wrangler | hold straight, drift in 6 s | lane change peak | lane change moved |
|---|---|---|---|
| 25 mph | 0.57 m / 0.57 m | 0.40 g / 0.40 g | 2.6 m / 2.6 m |
| 45 mph | 0.61 m / 0.33 m | 0.55 g / 0.47 g | 2.9 m / 2.8 m |
| 70 mph | 1.04 m / 0.19 m | 1.02 g / 0.69 g | 6.9 m / 2.4 m |

(before / after). The 911 GT3 RS at 70 mph: 1.23 g and 6.8 m became 0.83 g and 3.3 m.

The wheel diagram in the readout was too faint on a phone: a wheel in the air is now ringed in amber, a spinning one
glows red, and the diagram is 30 by 36 px (was 26 by 32). Not checked: a real thumb on a real phone.

## Set down where it can stand

Hourly run 18. Check: `node tests/set-down.mjs [trails] [metres between spots]` ("Set-down check passed."; all trails at the default
120 m take a few minutes on one core).

Retry, Skip, Back to trail and catching up used to put the rig on the trail's line at one fixed spot. On real ground a few of those
spots are sidehills or slabs a parked rig slides off or rolls over on, and pressing the key again did the same. `setDown` in
`js/set-down.js` tries the spot with the brakes on (the 1.5 s of settling there always was, and up to 2.5 s more if the rig is still
moving) and goes to the next one along if it slides 0.35 m or leans past 37 degrees. Retry and Skip only look back from the obstacle,
so nothing of it is skipped; "set down just past" only looks ahead. If no spot within 20 m will do, it is the least bad one.

23,448 set-downs, three rigs, 23 trails, every 40 m and before every obstacle: 61 slid or rolled before, 0 after. Most moved 0 to 4 m,
the furthest 12 m (Hell's Revenge). A Skip takes 12 ms in a browser here. The convoy rig is set down the same way. Not changed: recovery
jobs' stuck rigs, the arena, the drag strip and the Playground, which have their own places. It tries spots with whatever
physics the game has, so it should carry over to the new wheels and axles; rerun the check then.

## Where the thumb lands

Hourly run 17. Check: `node tests/thumb.mjs` ("Thumb check passed."). The thumb is made up; no real one has been recorded.

The steering pad read the thumb's place literally, so a thumb put back down without looking steered by however far it missed the
middle. `landing` and `slideFrom` in `js/input.js`: a landing within 28% of the run is taken as the middle for as long as that thumb
is down; from 60% out it steers at once by that much, as before; in between, some of each. The slide from there does the same
wherever it started, and both ends are still full lock. A landing dead on is exactly as it was. The knob shows the steering, so it
can sit a little beside the thumb.

| Before / after | 12 px off and held 2 s, meant straight | same lane change from three landings, how much it varied |
|---|---|---|
| Wrangler 6 mph | 1.21 / 0 m | 1.38 / 0.08 m |
| Wrangler 25 mph | 2.83 / 0 m | 3.32 / 0.32 m |
| Wrangler 45 mph | 1.87 / 0 m | 2.78 / 0.28 m |
| Jimny 45 mph | 2.97 / 0 m | 3.75 / 0.40 m |
| GT3 RS 70 mph | 4.93 / 0 m | 6.31 / 0.67 m |

Same run, **tyre marks**: `rubberOn` now covers the Playground's oval too, and lifts the asphalt of the laid roads (oval, circuits, drag
strip) from near black to a worn grey (`WORN` in `js/scenery.js`), lines untouched. Rubber was being laid on the circuits but could not be
seen against the black. City streets are the ground itself and already showed it.

## Circuits: the lap join, solid rails, what stands beside the road

- **Lap join.** A loop's last path point stops a few metres short of its first. `Track` now appends point 0 so the road,
  kerbs and rails are drawn across the start line, and `World.want` also loads the ground packs one lap length either
  side of `s`, so the end of the lap is there at the start (it used to show bare coarse ground: grass and dirt).
- **Guard rails hold.** `Game._rails` (tracks only): the rail stands `width/2 + 3.3` m from the line, 0.84 m tall. A rig
  whose lowest tyre is under the top of the rail is pushed back to its side of it, loses the speed into the rail
  (`RAIL_BOUNCE`), is scrubbed along it (`RAIL_RUB`) and turned by where it was hit. Which side it is on (`railIn`) only
  changes while it is above the rail, so jumping or flying over works and the rail then holds it from outside.
- **Trackside buildings.** `tools/rig-hero/trackside.py` reads OpenStreetMap building footprints within 150 m of the
  line (`api.openstreetmap.org` map boxes, cached in `~/rh-data/osm`) into `meta.paved.side`: `k` is `stand` (grandstand),
  `roof` (open roof) or `b`, `h` the height in metres (from the map's height or levels, else a default), `p` the footprint
  in world metres. `Track._side` draws them: buildings as their footprint pushed up with windowed walls, grandstands as a
  bank of seats facing the road under a roof on posts. Nothing is placed that the map does not have.

## Nitrous

A gear card of this game's own (`nitrous`). The key (G) gives `NITRO_SECS` = 6 s of
`NITRO_GAIN` = 1.5 times the drive force (`Vehicle.nitro` counts down in the physics), then `NITRO_COOL` = 60 s before it
can be used again (`Game.nosCool`; the key shows the seconds). `gear-looks.js` straps a blue bottle along the roof edge
(skipped where the roof is not flat there) and leaves two empty `NosFlame` marks under the tail, where `Game._nos` draws
the blue flame; no pipes are added. EVs get the boost and no flame. `Sound.nitro` is the hiss. The figures are mine.

## Tablets

Above 700 px wide and 520 px tall a touch screen gets its own layout (end of `css/app.css`): the rig controls keep a
fixed shape at the left above a larger steering pad, the gear keys wrap at the right above larger pedals. Before, the
phone layout stretched across an iPad and the terrain keys covered the hero buttons and the pedals. Check with a
820x1180, 1180x820, 744x1133 and 1366x1024 touch viewport that no two keys overlap.

The trail picker's last entry is now **More** (state id still `TRK`): circuits, the drag strip and other places.

## Tyre size and lift (the garage's two scales), and the live picture

"40s With a Lift" is no longer a card. Each rig has its own tyre size and lift, kept in `save.fit[rigId] = { tire, lift }`
and carried with the gear as the ids `tire-<inches>` and `lift-<inches>` (`fitOf`, `fitIds`, `tireChoices` in
`js/rigs.js`; `App.build()` is the gear plus those ids), so physics, the model, the stats and friends online all get them
with no other plumbing. They take no gear slot. A save that had the old card gets 40s on the rig it was using.

- Tyres: 31, 33, 35, 37, 40 and the rig's own size, up or down. The axle rides higher or lower by the change in radius,
  the set weighs `TIRE_KG` = 9 kg more per inch, and everything that reads `Vehicle.r` follows: pull at the tyre, gearing,
  flotation, what ledge it climbs, the wheel on the model.
- Lift: 0 to 3 in. Clearance and the body go up by that much (so approach, breakover and departure improve), the centre
  of gravity goes up with it (`cgH` follows `clr`), so the rig leans and tips sooner. 8 kg an inch.
- Nothing stops 40s on a stock-height Jimny: fitment is not modelled. The figures (weights, no travel gain from a lift)
  are mine.
- The stats take the maker's published angles for a build at stock height and size, and add or subtract what the model
  works out for anything else.

The picture behind all this is the workshop, next.

## The garage is a workshop with a lot out front (2026-12-27)

The owner: "I'd like the garage to look more like a garage, like in the mod menu the background will be your rig in the
garage getting fitted", and the page where you pick a rig is the lot of the same shop.

- **Two places, one scene.** `App.garage()` lays out both and `App.garagePlace("lot" | "shop")` moves between them. The lot
  is where a rig is picked: name, three figures, the star, "Mods", "Gear", the onward key, the tabs and a row of picture
  cards. The shop is the mods sheet with a strip of bays (Stats, Tires, Suspension, Engine, Gear); scrolling the sheet moves
  the strip and the camera, and a tap on the strip scrolls the sheet.
- **Which cards**: the five tabs and your own row, above.
- **It goes back where it was opened from** (owner, 2026-12-28: "it should bring you back to the demolition derby or the race"). The derby's and the
  race's own screens open it with `App._myRig(name, show)`: the onward key, in the lot and in the shop, reads "Back to the derby" or "Back to the race",
  and so does the Back key, also after a visit to the convoy rig's setup. The event's choices and its place on the page are kept. A new event with a
  setup screen should do the same. From the camp the key is still "Continue to trails". Check: `tests/garage-return.mjs`.
- `js/workshop.js` (`Workshop`) builds the room, lift, engine hoist, props, lot and back lot in code, with canvas textures
  and nothing to download. Shapes are merged per finish (`Kit`). It owns `lift(h, arm)`, `fitRig`, `engine(e)`, `hang` and
  `look(cam)`, which hides whichever wall stands between the camera and the bay. The rig's nose points down -Z, at the lot.
- `js/garage-view.js` (`GarageView`) puts the rig in it. `BAYS` holds each camera and lift height. The rig rolls between lot
  and lift, its wheels hang as the lift takes it (both poses come from `Vehicle`), new tyres slide on one at a time, the
  engine on the hoist follows the rig's layout and upgrades, and a gear card turns the camera to where that gear sits. The
  picture is framed into whatever the panels leave free. Drag turns, pinch or wheel zooms.
- **A picked rig arrives at once.** The roll out takes half a second whatever the distance, and the lift comes down three
  times as fast when the rig is wanted out front. While a player looks, the rigs whose cards are in view are made ready one at
  a time (`ahead` in `App.garage`): the model file, and the ramp test behind the numbers. Not with the browser's data saver on.
  The last model is let go only once the next is drawn, so their shared shaders are not compiled again.
- Hoods do not open: the rigs are finished models with no engine inside, so the engine hangs beside the rig instead.
- **Cost**: roughly 95 to 175 draw calls and 185,000 to 265,000 triangles with the rig. Shadows are redrawn only while
  something moves. Low uses pixel ratio 1, a 512 shadow map, no work light and no idle drift. Reduced motion skips the moves.
  With no WebGL the print stays (`shop-still`). The context is freed when the garage closes.
- Check: `node client/games/rig-hero/tests/workshop.mjs`. Not seen on a real phone or iPad.

## Each main menu has its own garage (`js/garage-looks.js`; owner, 2027-01-01: "I think different menus need their own garage")

Crawling keeps the off-road workshop. Racing has a pit garage at night with the lane, the other teams' garages and the grandstand out
front; demolition the shop of a scrapyard at dusk; heists the crew's hideout, with the plan on the wall and a vault door leaning by it.

- **The same in all four:** every rig, its mods, the lift, the engine on its hoist, the camera's places and the building's measures. So a
  rig is picked and fitted the same way wherever you are, and its mods go everywhere. The gear cards do not: each menu has its own (next section). Only what is round it changes, and the panels' colors (`css/menus.css`).
- **A look** is an object in `LOOKS` (its parts are listed at the top of the file); `new Workshop({ lite, look })` draws it, and none means the
  off-road one. A new main menu without a look gets the off-road garage.
- **Which one:** `App._menuHere`, the menu you are in, or in the middle of a drive the menu that owns the map.
- **One garage is kept, as before**, not four. `GarageView.dress(place)` changes the building round the rig; `App._shopReady` does it out of
  sight once a menu has settled. The new building asks for its shaders before the old one is let go, since nearly all are the same.
- **Rigs too big for the door** stand on that garage's own yard: the paddock, the dirt yard, the docks (`yard` of a look).
- **Cost** beside the off-road one (software browser, Medium, the Bronco out front): 159 to 170 draw calls against 156, 275,000 to about 350,000
  triangles against 298,000. Pictures 30 to 38 MB against 41; building the room 71 to 94 ms against 114. On Low: 10 to 16 MB against 13.
- Text on the back wall stands left of its middle, or the lift's post cuts it in two. The signs are 4.6 to 5 m wide: wider goes under the Back key on a phone.
- Check: `node client/games/rig-hero/tests/garages.mjs`. Pictures: `node tools/rig-hero/garage-shot.mjs OUT race-phone-lot,heist-desk-rig`.

## Gear belongs to a menu (`GEAR_IN` in `js/rigs.js`; owner, 2027-01-01: gear should "be a separate tab and unique to the menu")

- **A tab of its own.** The lot has Mods, Gear and the onward key; in the shop, Gear is the last key of the strip, set apart, with a count of
  what is on. It opens a page that replaces the mods: this menu's heading, six slots (a tap takes that card off), then the cards. The Off-road controls and the convoy rig are with the mods.
- **Which cards:** `GEAR_IN`, its own first. Nitrous, Afterburner and Thrusters are in all four. The greyed cards are at the end of crawling's. It only decides
  what a garage offers: a card works wherever a rig carries it, and a computer's rig keeps what it came with.
- **Whose picks:** `save.gear` is crawling's list and `save.kits = { race, derby, heist }` the others', six each. A save from before is shared out once: each menu gets
  those of the old picks that it has. Always read them with `App.gearOf(place)` and `App.build(rigId, place)`. With no place it is the menu you are in, or the one that
  owns the map being driven (`placeFor`). A room is joined with the gear of its map's menu, and when a room moves to a map of another menu the seat is taken again with that gear (`App.moved`).
  Reset to factory takes off this menu's cards only.
- **The nine that came with this** (numbers by their names in the files): Big Brakes, Rear Wing, Lightweight Kit (`js/physics.js`); Armor Plating, Ram Bumper, Radiator Guard, Run-Flat Tires (`js/derby-core.js`,
  run-flats also in `js/physics.js`); Police Scanner, Fake Plates (`js/heist-core.js`, `js/heist.js`). On the rig they are drawn by `js/gear-looks-road.js`, which finds the bodywork with rays, so they sit on any rig.
- **Pictures:** `node tools/rig-hero/gear-cards.mjs` takes them all, from models in `tools/rig-hero/gear-items.js`, onto four sheets (`art/gear/sheet-1.webp` on, eight to a sheet in the order of `GEAR`, `gearArt` finds one).
  Sheets, because the phone copy has room for few files. The painted ones in Mud, Steel, and Glory's folder are that game's alone now.
- **A new card:** a row at the END of `GEAR` (the order is the pictures'), its id in `GEAR_IN`, its effect, its look on the rig, a model in `gear-items.js`, a place for the camera (`ON` in `js/garage-view.js`), then the pictures again.
- Check: `node client/games/rig-hero/tests/gear-menus.mjs`.

## The home screen is your camp (`js/home.js`, `js/camp.js`; owner, 2026-12-28)

The owner took all five ideas: your own rig at camp, things in it to tap, one big Drive key, fewer choices, and a camera that goes
where you tap.

- **What is there.** Your rig with its tires, lift, gear and the mud of its last drive (`save.mud`), in the last trail's kind of
  country. The light is the clock's (`js/hour.js`: the sun over 39 degrees north; night has stars, a lantern and the fire). A
  friend pulls in, always in the start screen's green Wrangler 392 with its 40s, lift and light bar (`friend` in `js/camp.js`;
  owner, 2026-12-28: "always be the wrangler ... the thing that starts it is always in the next scene"), whatever you or the convoy drive. It parks where your rig
  does not hide it (`ASIDE`, `ANY`: one spot for a tall window, one for a wide one); `tools/rig-hero/camp-seen.mjs` measures that, run it for a new big rig. Trails is the map on the hood, or on a folding table for
  a rig with no hood to lay it on; Garage is up the road; the logbook and the radio (Settings) lie on a camp table by the rig's
  tail, since most rigs here have no tailgate that opens.
- **Few keys.** Drive (the last trail in one tap), five labels, and Ways to play: recovery jobs, other
  places, and the other MJ Games. A new crawling mode goes in `waysToPlay`; racing and demolition have menus of their own (below). How to drive is in Settings, and on the screen until the first drive.
- **It moves.** `CampView` is a `TripView`: tapping Trails leans the same camera in to the map (`App.takeCamp` hands the picture to
  `js/trip.js`), tapping Garage rides up the road. The ride comes to
  rest where the garage's own camera stands (`_doorPose`; the camp's garage front has the workshop's measures), its last picture is
  held while the garage is built, and `GarageView.enter` carries on from the same spot: a fade, and the rig drives out of the door.
  Move the workshop's front or the lot's camera and `_doorPose` and `_atShop` have to follow. Reduced motion cuts instead.
- The camp's look (fire, props, garage front, backdrops in `textures/camp/`, 680 KB) is from the outside model Astra, `astra/camp-look`.
- **Labels** are placed over their things on every picture, pushed apart where two would touch, and always whole and on the screen;
  a stalk points to the thing when the label had to move. A tap near the thing itself counts too.
- **Never waited for.** The keys come first. Behind them is the camp as it was last time, a small JPEG kept with the saved copy of
  the screen (`rig-hero-home`; its labels are placed in percent), or the rig's print the first time; the live picture fades in.
- **Low** draws the camp once, keeps the picture and lets the 3D go; it is drawn again when the rig, its gear, the trail, the light
  or the screen's shape changes.
- **One 3D picture at a time.** `App._leaveCamp` ends it before any other screen or a drive.
- Cost on Medium: 140 to 197 draw calls and 225,000 to 340,000 triangles (a trail draws more). Not timed on a real phone.
- Nothing grows in the camera's view (`_clearing`). New scenery in `js/trailhead.js` that is not an instanced plant can stand in the
  camp: look at every kind of country after changing it.
- Check: `node client/games/rig-hero/tests/camp.mjs` (`VIEW=phone` for one screen, `SHOT=dir` for pictures).
  To look at it in every country and light: `node tools/rig-hero/camp-shot.mjs OUT [day,night,...]`.

### Moving between the menus (owner, 2026-12-28: "as smooth as possible")

Every return to the camp and every visit to the garage used to make its 3D picture from nothing, and nearly all of that wait was the
browser building shaders while the screen stood still. Now:

- **One camp and one garage are kept** between the menus, still and off the page (`App._putAway`, `kept`, `_take`; `put`, `wake` and
  `lean` in `js/camp.js`; `put` and `open` in `js/garage-view.js`). The trail map is the camp's picture too, also when it was opened from
  elsewhere. A drive or a split screen lets both go (`App._letGo`). Low graphics, data saver and devices that report under 4 GB keep none.
- **Back from the map the camera draws out to the camp**, the way it leaned in.
- **The garage is made ready** about a second after the camp has settled (`App._shopReady`, `GarageView.ahead`).
- **Nothing is built in one go** (`js/ready.js`): shaders beside the game, pictures one by one, the first drawing ten things at a time,
  each finished by the graphics chip before the next. three's shader error check is off in the menus, because asking makes the browser wait.
- The camp stands still while a sheet (Settings, Friends) is open over it.

From the tap until the next picture is there, and the longest time nothing moved, on Medium at 393x660 in a browser that draws in software
(any picture takes it 0.3 s, so read these against each other, not as phone times):

| Move | Before | Now |
| --- | --- | --- |
| Garage to camp | 5.8 s, 2.6 s still | 0.9 s, 0.5 s |
| Logbook to camp | 5.6 s, 2.5 s still | 0.8 s, 0.4 s |
| Map to camp | 5.7 s, 2.6 s still | 2.7 s, 0.4 s (a move of the camera) |
| Camp to garage | 7.9 s, 4.4 s still | 3.4 s, 0.5 s (the ride itself is 1.5 s) |

RULE: a new menu picture goes through `js/ready.js`, and anything a kept picture is told later must check that it is still this screen's
(`here()` in `js/trip.js`).

## Nothing covers a key in the menus (owner, 2027-01-01)

"Especially if you hold your phone sideways, sometimes some of the buttons are covered up by other menus." In the garage opened from a
drive (Change rig) or for an opponent, the note made the rig's plate taller than the room over the rail of pictures, and the pictures lay
over Mods, Gear and Drive on or Done.

- Check: `node client/games/rig-hero/tests/menu-cover.mjs` ("Menu cover check passed."; `side-short` for one view, `garage` for some screens,
  `SHOTS=dir` for pictures). It opens every menu, sheet and result on twelve screens and asks the page what a tap on each key would hit. Give
  a new screen or sheet a line in `MENU` or `DRIVE` there. The driving screen has its own, `hud-overlap.mjs`.
- On its side the lot is a grid: the plate (`.lot-info`) gets what the rail leaves, and its keys stick to its foot. The notes
  (`.lot-notes`) stand under the title instead of in the plate on a short screen.
- Long screens and sheets keep the way out in sight: a slim bar with Back once the heading has scrolled off (`App._stickBack`), a cross in
  the corner of a sheet that is too long for the screen (`App._shutKey`, which presses the sheet's own Close, Done, Resume, Cancel or OK), the
  starting key (`.garage-foot`) along the bottom, and in the shop the way on at the top of the picture.
- Settings are in five groups with a row of keys to each (`App.settingsRows`). A new setting goes in the group it belongs to: `rows = parts.Sound`.
- Words: the computer's drivers are "opponents" wherever a player reads it ("What is rivals? I don't even know what that is"). The code and
  saved games still say rivals.

## Four main menus: crawling, racing, demolition, heist (owner, 2027-01-01)

"Maybe we should have a separate type of main menu when you go over to the racing, and then a different type of main menu when you go
over to demolition. And then we can tailor those menus more to each of the three."

- **Where you are** is `app.place`: `"crawl"` (the camp), `"race"`, `"derby"` or `"heist"`. `app.home()` opens that one, `app.goTo(place)` changes it
  (and the window hears `rh-place` with `{ from, to }`). A page just opened is always at the camp ("I still want that to be the menu that opens
  up first"). `drive()` sets it to the menu that owns the map, and every result leads back to that menu.
- **From one to the next:** the tabs under the title, a finger drawn sideways along the title or the bottom keys (not over the picture: there
  it turns the camera), the bumpers of a controller, the left and right arrow keys. Back goes from the others to the camp.
- **Every map is in one menu** ("maps I want to be unique to that menu"; any rig goes in all four): `MAPS` in `js/menu-parts.js`. A map not
  named there is crawling's. The paper map, the list and the room sheet go by it (`mapsOf`); the next trail of a room does not, so friends can go anywhere.
- **The files:** `js/menus.js` (keys and words of racing and demolition), `js/menu-parts.js` (tabs, tiles, icons, where the labels go: shared
  with the camp), `js/event-view.js` (the picture: rig, the cars beside it, camera, light), `js/grid-set.js` (starting grid at night), `js/yard-set.js` (scrapyard
  at dusk), `css/menus.css`. Colors are variables set by `body[data-place]`, so every screen opened from a menu has them too. `LOOK` in
  `js/menus.js` goes up by one when a picture changes, or Low keeps the old still.
- **Racing:** the big key races the track raced last. Events (`js/events.js`) has the kinds of event, then a card for each map that fits: its
  outline (from `art/land/<id>.bin`), length, best time and rig. What kind a map is: `KIND` there; anything else of racing's is a circuit.
- **Heist** ("The heists"): the two cities are its maps, so they left racing; "More" there has cruising and street races in both, so nothing is lost. The warehouse (`js/hideout-set.js`) shows what you got away with.
- **The cars beside yours** (`js/co-stars.js`; owner, 2027-01-01: "The Ford Broncos and all the menus. I don't think that should be the car that appears for racing and all
  these other ones", and "That sounds good" to this list). Crawling: the green Wrangler (`js/camp.js`). Racing: Porsche GT3 RS with the Corvette ZR1X behind. Demolition: Grave Digger under the
  gate and a wrecked Blazer. Heist: the DB5. (An unmarked Charger across the street was there for a day; he did not like it, so the back door is closed. Don't bring it back.) While you drive one of them, the Supra, the tank or
  the Tumbler has its place, so there are never two of the same. They do not follow the opponents you picked. Places are in metres there; a bigger rig of yours pushes them outward.
  They come from `models/<id>-menu.glb` (`tools/rig-hero/menu-cars.py`, run it again after such a car's model changes), reflect the set and not the 14 MB studio, and are joined into a few
  pieces (`settle`). The Blazer is folded by the derby's own `js/wreck.js` (`beat`). Medium at 393x852, before and after: racing 197 and 176 draws, demolition 179 and 161, heist 132 and
  153 (it had no second car); triangles 293,000 and 261,000, 429,000 and 433,000, 199,000 and 250,000. `tests/menu-memory.mjs` shows the same memory as before.
- **Free drive** (`app.cruise`, `game.cruise`): "nothing against the clock, no rivals. It's just you driving". No clock, splits, finish or convoy rig; a
  circuit goes round and round, both ways; the rally stage has no start control.
- **Demolition:** arena and way to win from the lists in `js/derby-picks.js` (`app.arenaSheet(after)`, `app.gameSheet(after)`), kept in `save.derby.arena` and `.game`.
- **Memory:** a touch screen holds one main menu's picture and the garage's, a computer all of them; a drive lets every one go; Low draws one still and lets the 3D go.
- Check: `node client/games/rig-hero/tests/menus.mjs` (`VIEW=phone|side|laptop|moves|events`). Pictures: `node tools/rig-hero/menu-shot.mjs OUT race-phone,derby-desk`.

## The racing menu is the pit wall (`js/pit.js`, `js/pit-view.js`; owner, 2027-01-01: "the really clever trail menu for crawl. What can we do that's similar for the other menus?", and "great" to this one)
- **Tracks** in the racing menu opens the crew's table: a sheet of paper for every racing map (`MAPS.race` in `js/menu-parts.js`), its outline from the same line the trail menu uses, its name, and your best time or its length. A tap brings that track up off the table as a model, with your own rig, tiny, going round it and your best time chalked at each corner (`save.sect`, the splits the game already kept). **To the grid** walks the camera to the starting grid, where a board sets the race; **Race now** skips the board.
- **The board**: Go (race, with friends, free drive), opponents, how good, laps or how far, weather, hour. The sky, rain and snow over the grid change with it. It writes the same settings the race screen and Settings do, so nothing is set twice.
- **List** is the plain list of events as it was; the game remembers it (`save.pitList`), and **Map** in the list goes back to the table. Without 3D it is always the list.
- **No second 3D view.** The table is a guest in the picture that is already on the racing menu (`view.guest` in `js/event-view.js`): same canvas, same grid, same rigs. That is why it opens without a wait. `leave()` must put back all it changed (fog, sun, sky light, camera); `tests/pit.mjs` checks it.
- Budget: under 215 draw calls and 435,000 triangles at every step. Reduced motion cuts between places and the car stands still.
- A new racing map shows up by itself. If its name is long, give it a short one in `SHORT` in `js/pit.js`.
- The chalk figures are Permanent Marker (Apache 2.0), digits only, inside `css/pit.css`.

### Laps (`js/laps.js`)
- A race against the computer on a paved loop can be 1, 2, 3, 5 or 10 laps, as many as fit in 42 km (`lapsFor`). Split screen, online, hill climbs, rally stages and cities stay as they were: once through.
- The computer's drivers see the laps as one long road (`LapRoad`), so their driving is the same code. The player's place is laps done (`race.turns`) plus how far round. Going back over the line takes the lap off again, so crossing it twice is not two laps.
- Each lap counts for your best time and corner times (`keepLap`); the end card shows the best lap.
- Checks: `node client/games/rig-hero/tests/pit.mjs` ("Pit wall check passed."; `VIEW=phone` for one part) and `tests/laps.mjs` ("Laps check passed."). Not tried on a real phone, iPad or controller.

## The demolition menu's fight posters (`js/bill.js`; owner, 2027-01-01)

"We have the really clever trail menu for crawl. What can we do that's similar for the other menus?" He said yes to: a scrapyard wall covered in
torn posters, one for each arena; tap one and a junk model of it drops onto an oil drum, with bottle caps for the rigs; then the chain-link gate, a
fight card with who you're up against, and a crowd that gets louder until you drive in. A plain list stays one tap away.

- **The files:** `js/bill.js` (words, keys, steps), `js/bill-view.js` (the wall, the drum, the gate), `js/junk.js` (the models), `js/bill-sound.js`
  (the crowd, the knocks), `css/bill.css` over `css/trip.css`. Opened by Arena on the demolition menu: `openBill(app, "wall" | "gate")`.
- **Nothing to wait for:** the wall, drum and gate stand in the menu's own scrapyard, so the camera walks over to them. They are a `stage` of the menu's
  `EventView`, built once the menu stands still (not with the phone's data saver on, and on Low only when Arena is pressed). Until the
  3D is ready, or where there is none, the posters hang there flat and every key works. The opponents' models start loading at the gate.
  No lamp is added: the yard's own is carried along (`set.lamp`), as one more would have every shader built again.
- **The steps** are wall, drum, gate, named `map`, `land`, `board` in `dataset.step` as on the trail menu, so `js/back.js` counts them. From the gate to the
  Garage or More choices `app._gate` is set, and Back comes to the gate again.
- **The card is the fight:** the rigs on it are drawn there and handed to `App.derbySetup()` in `app.bout`. Five are drawn at once, so one more opponent does not change the others.
- **The model** goes by the arena's real rules (`Yard` in `js/derby-arenas.js`), run fast: ice breaks, lava creeps, rams punch, walls close in.
- **The list** is kept in `save.arenaList`; "Show the posters" in it brings the wall back. Split screen has only the list.
- **A new arena** needs: a line in `SCENE` (`tools/rig-hero/poster-shots.mjs`) and in `INK` (`tools/rig-hero/posters.mjs`), both run again; a look in `js/junk.js`.
- **The crowd** is `sounds/crowd-gate.m4a`, from `tools/rig-hero/crowd-gate.mjs` (the arena's own crowd, `js/crowd-sound.js`).
- **Check:** `node client/games/rig-hero/tests/bill.mjs [part]` ("Bill check passed."), and `menu-cover.mjs` and `back.mjs` go through the three steps.

## The trail menu is planning a trip (2026-12-28)

The owner picked three of five ideas for it: the paper map on the hood, the real trail in 3D, and the trailhead board.
Not wanted: a rig readiness line, quick picks. The plain list stays one tap away.

- **Three steps.** The map lies on your own rig's hood, a pin for every place, coloured by difficulty (blue: circuits, cities
  and other places), with a flag where you have finished. Tap a pin or a card and that trail's land rises off the map: turn it
  with a finger, tap a marker for the obstacle's name, rating and what it needs. "Drive now" goes from there; "To the trailhead" is
  the board, where weather, time of day, night, friends and rivals are picked.
- `App.pickTrail(state, places)` opens it from everywhere a trail is picked (home, race, jobs, split screen, the garage,
  leaving a drive). `App.trails()` is still the plain list. List and Map swap them and the choice is kept (`save.tripList`).
  No 3D to be had, or the map's files missing: the list.
- `js/trip.js` is the menu, `js/trip-view.js` the picture (rig, cloth, pins, camera, sky), `js/paper-map.js` draws the paper,
  `js/land.js` builds a trail's model, `js/trailhead.js` is the country, the board and the table. The last two and the
  paper's look can be dressed without touching the rest.
- **On any hood.** `frontOf` reads the rig's shape from above off its own triangles, `hoodOf` finds the flattest place wide
  enough that is not the roof, and `_lay` lets the cloth down over it. The RB1, the Tumbler and the Batpod have no such place
  and get a folding table. A new rig needs nothing.
- **The cards** under the map run west to east, then the circuits, cities and other places, west to east too.
- **Pins** closer than a fingertip gather into one with a count; a tap on it looks closer, where they lean apart and show names.
- **The land** is one file a trail, `art/land/<id>.bin` (1 to 44 KB, 0.85 MB for all 34): heights, colours made from the
  trail's satellite picture, the route and the places along it. A new trail, a re-baked one or one whose obstacles change needs
  `node tools/rig-hero/relief.mjs <id>`; the check fails without it. Gentle land is drawn up to four times its height. Where a
  satellite picture was stretched past its own edge (Black Bear Pass, t38), the model paints that part in the picture's
  average colours.
- **Nothing is waited for that can be fetched before.** The land used to be read from the trail's own files, which in the phone
  copy meant its whole driving bundle, 1 to 3 MB. Now the home screen fetches the map after the rig's model; once the map is
  up the lands follow, the last trail driven and those in view first, and then the cards' pictures as they come near the
  screen. With the data saver on, a land is fetched when it is tapped. It rises in 0.45 s.
- **The board's face is as high as its keys need** with every row out, so nothing on it has to be slid. The rest of the
  picture shows the sign (`js/signs.js`) and the country. Night chosen here is for that drive only, as is a race.
- `tools/rig-hero/paper-map.py` bakes the paper's lines (Natural Earth, public domain) and hill shade: 0.38 MB. Besides the
  lower 48 it has a box each for Europe (Portugal to central Finland), the Amazon and Antarctica (seen from over the pole).
  A place gets its pin from `lat` and `lon` in the catalog. One outside every box needs a new frame there; the check says so.
- The country behind the board comes from the trail's biome. Open dunes (`dunes` in the land file, written by `relief.mjs`
  from `meta.dunes`) get pale sand ridges and `PALETTES.dunes` in place of the desert's red mesas. `polar` has bare snow slopes.
- Cost at 393x740 on Medium with the Bronco: map 107 to 114 draw calls and 212,000 triangles, land 113 and 249,000, board
  about 30. It draws only when something moves, and everything it holds is let go when a drive starts.
- Check: `node client/games/rig-hero/tests/trip.mjs`. Not seen on a real phone or iPad, nor with a real controller.

## The workshop, detailed

The existing lift, sling and wall groups carry their new hardware. The nine engine layouts use
bank-local castings, gaskets, rails, ignition leads, accessory drives and induction hardware.
Stage changes affect exhaust finish, inlet size and braided plumbing. The EV has a finned inverter,
shaft bearings and cable glands. Low keeps the simpler geometry.

The slab has tracks from the front door, spills, worn stripes, a grate and baked pools under the tubes.
Mortar and aggregate catch light through procedural normals above Low. The street face has folded ribs,
drainage and service hardware. The gravel yard leads to layered sandstone and scrub. More switches
the yard to a cooler map with tripod lamps, a container and stars. No new lights, external assets or
camera changes. No mechanic. A future figure could wipe a cloth between their hands at the bench,
with a still pose for reduced motion.

**Finishing pass (2026-12-27).** Turbo pipes on the straight and flat engines run across the front of the head to the intake
(they looped high over the engine). Stars are points (`Workshop._stars`): painted on the sky they came out as dashes. The sky is
painted at 2048 above Low, so the far buttes have clean edges. `look()` hides the evening when the camera sees in over the
walls. The numbers behind the lot's cards are worked out in small pieces (`statsAhead`), not while a rig is rolling.

Drawn cost, whole picture with the Wrangler, software Chromium, against 9b256369 (the first version of the shop):

| View | Medium before | Medium now | Low before | Low now |
| --- | --- | --- | --- | --- |
| Lot | 161 draws, 266,031 triangles | 163, 316,083 | 161, 263,151 | 161, 263,151 |
| Back lot | 164, 271,871 | 168, 322,635 | 164, 268,991 | 165, 268,991 |
| Stats | 152, 266,013 | 154, 316,065 | 152, 263,133 | 152, 263,133 |
| Engine | 148, 265,717 | 150, 315,769 | 148, 262,837 | 148, 262,837 |

So 2 to 4 more draws and about 50,000 more triangles, inside the limits of 25 and 70,000; the biggest engine with its chain was
measured at 21,528. Building the room, 11 runs each, alternating: median 73 ms before and 88 ms now, on Low 59 and 36.
108 engine swaps and a closed garage left no geometry or texture behind.

Looked at: Bronco, Humvee, Jimny and Grave Digger on the lot and in every tab, on a 393x852 phone, a phone on its side, an iPad
and a laptop; all nine engine layouts, one and two turbos, blower and carburettor, stages 0 and 3. On the unhurried machine
all nine garage tests pass on both the starting branch and this one, with no timeouts: the ones met earlier came from a
loaded machine. On small rigs the top of the sign is cut off on some screens, because the camera frames the rig. No real
phone, iPad or controller has been tried. No mechanic: left out on purpose.

## Circuits: banking and kerbs

The survey under the circuits is 10 to 30 m a sample, so a road comes out flat across. `World._bankInit` (loops only)
works a cross slope out of the line: toward the inside of each bend, `BANK_GAIN` (7) times the curvature up to `BANK_MAX`
(6%), and up to `BANK_KAR` (22%, about 12 degrees) in the sections named Karussell; plus a kerb `KERB_H` (5 cm) high and
`KERB_W` wide along both edges where the bend is tighter than about 130 m radius. `_bankTile` presses that into each 1 m
ground tile as it loads, easing back to the surveyed ground over `BANK_EASE` (2.4 m) outside the kerb, so the tyres and
the picture share one ground; `track.js` lays the road and kerb meshes to the same figures, and `Game._rails` allows for
the raised edge. The figures are a rule of mine, not measured camber; the real Karussell banks only its concrete inner
lane and more steeply. Checked: GT3 RS through the Karussell at 60 mph and Le Mans at 90 mph with no roll, snap or lean
event; rail hits as before.

## The Nitrous key as a gauge, and the sliding brake pedal

- The Nitrous key is drawn each frame in `Hud.frame` (it sat in `sync`, which only runs on a key press, so it never
  moved): `--fill` drains while the shot burns, refills over the wait with the seconds written on the key, and the key
  glows when ready (`.key.nos`, `.burn`, `.wait` in `css/app.css`).
- The touch brake pedal slides like the gas: a plain press is `MIN_BRAKE` (0.4, a 60 mph stop in 73 m in a Wrangler),
  sliding up `TRAVEL_B` px reaches full braking (44 m), and `HAND_AT` px up sets `input.touch.hand`: the handbrake
  (rear axle, the stability aids stand down), shown red with "E-brake" on the pedal. It lets go 14 px lower than it
  came on. Not while reversing, and holding it does not start reverse.

## The handbrake turn

With the e-brake on, the rear tyres are locked (`HB_MU` = 0.85 of a rolling tyre's grip, all of it against the way the
tyre is sliding): going forward they hold almost nothing sideways, so the tail follows the steering round, and they
catch again as the rig comes sideways. Before, the rear brakes took 0.225 g a wheel and the tyre kept about 40% of its
side grip. Measured on Le Mans' start straight, full lock plus e-brake, pedal up: Wrangler at 40 mph turns 193 degrees
(180 in 1.8 s), GT3 RS 187 degrees (was 167, short of a 180); at 25 mph both stop at 110 to 140 degrees, so a 180 needs
about 35 mph, which is about right for the real thing. No rig left its wheels up to 80 mph (upright 0.99). Parked (under
1 m/s) the handbrake holds as before.

## Announcements kept small

Owner, 2026-12-24: the announcements were "way too much in your face", wanted "smaller and higher up", and they stayed too
long. The banner (trail name, obstacle name, track section) is now a small plate under the top row (15 to 21 px type,
2.2 s) instead of up to 68 px type across the middle for 3.6 s, and a hint is a slim 13 px line under it that stays
`min(asked, 3.5, 1.2 + length / 28)` seconds (`Hud.say`). A message too long for that comes a sentence or two at a time (`pages`, 74 characters), so write long ones as short sentences. The rules are at the end of `css/app.css`.

## The camera at speed, and phone steering again

- **Camera.** The chase camera eased toward a moving rig, so it trailed by its speed over the easing rate: 10.4 m back
  parked, 14.3 m at 60 mph, 19.7 m at 140 mph, and the point it looks at ended up 2.7 m behind the rig. That was a speed
  pull-back nobody meant to keep (the owner had it removed on 2026-12-23). `Game._camera` now carries the camera and its
  target along with the rig as speed builds (from 4 to 14 m/s) and eases only the rest: 10.4 to 11.2 m at every speed, looking
  ahead of it, and a full stop no longer swoops in (3.5 m/s before, 1.1 after). Heights are still eased, so bumps stay
  soft, and nothing changes at a crawl. There is still no look into the turn and no speed zoom: the owner turned those down.
- **Phone steering.** "Steering per rig" (below) softened the middle of the steering after the touch curve had been tuned
  ("Phone steering at speed"), and the two stacked: 40% of the pad for 0.6 s each way at 70 mph fell from 0.59 g and 1.9 m
  to 0.14 g and 0.7 m in a Wrangler. `TOUCH_EXP` in `js/input.js` scales the touch curve, never below a straight line, so crawling and
  full lock are as they were. Settings has "Touch steering": Calm is the curve as it was, Normal the new default, Quick
  goes further. Controllers and keys are untouched.

| 40% of the pad | Calm (before) | Normal | Quick |
| --- | --- | --- | --- |
| Wrangler 45 mph | 0.14 g, 0.6 m | 0.24 g, 1.0 m | 0.37 g, 1.4 m |
| Wrangler 70 mph | 0.14 g, 0.7 m | 0.26 g, 1.1 m | 0.42 g, 1.7 m |
| Jimny 70 mph | 0.25 g, 1.0 m | 0.44 g, 1.6 m | 0.62 g, 2.4 m |
| GT3 RS 70 mph | 0.35 g, 1.2 m | 0.59 g, 2.0 m | 0.85 g, 2.9 m |
| Wrangler 70 mph, jittery thumb held straight, drift in 6 s | 0.02 m | 0.16 m | 0.85 m |

- Check: `node client/games/rig-hero/tests/camera.mjs` ("Camera check passed."). Not checked: a real thumb on a real phone.

## Steering per rig

Matt asked for the steering to be honed, with a Jeep or Bronco looser and a Porsche sharper, and everything still easy
to drive. Measured with a held steering step on flat asphalt (how soon 63% of the turn arrives, how far the yaw
overshoots where it settles, steady cornering g).

- `Vehicle.sharp` (0.08 to 1, or `rig.sharp`): from the front axle (solid is looser), tyre size, weight and a low
  centre of gravity. Wrangler 0.31, Bronco 0.47, Jimny 0.55, 911 GT3 RS 0.97, Grave Digger 0.08.
- Above a jog a loose rig gets a softer centre (`STEER_SOFT`), a short lag (`STEER_LAG0`, `STEER_LAG`) and a longer
  centre-to-lock time (`STEER_T0`, `STEER_T`). Crawling is unchanged: all three fade in between 3 and 12 m/s.
- The lock at speed is sized to the grip the front tyres have right now (`STEER_MU`), so 30% of the stick is about half
  the grip rather than nearly all of it, on any surface.
- Grip given up by the roll guard comes back over `GUARD_BACK` s. Given back at once, a truck at the limit rocked on
  its outside tyres and weaved about once a second.
- Stability control damps the weave (`WEAVE_GAIN`): it pulls the yaw toward the rate the path is actually bending.
  The handbrake still switches it off.

| held step | before | after |
| --- | --- | --- |
| Wrangler 40 mph, 30% | 0.13 s, 19% over, 0.72 g | 0.37 s, 0%, 0.38 g |
| Wrangler 70 mph, 30% | 0.07 s, 117% over, 0.56 g | 0.33 s, 0%, 0.55 g |
| Wrangler 70 mph, full | 92% over | 0.18 s, 48% over, 0.69 g |
| GT3 RS 40 mph, 30% | 0.15 s, 2%, 0.90 g | 0.15 s, 0%, 0.65 g |
| GT3 RS 70 mph, full | 52% over, 1.19 g | 0.12 s, 23% over, 1.21 g |
| Grave Digger 70 mph, full | 146% over | 0.23 s, 63% over, 0.67 g |

Handbrake turn still comes round (Wrangler 60 mph 238 degrees, 180 at 2.4 s). Simulator only; not judged on a phone.

## Weight transfer you can see, and the tyre at its limit

- `Game._nod`: the suspension already dives, squats and leans by real amounts (Wrangler 2.4 degrees in a 0.86 g stop,
  GT3 RS 0.9, Grave Digger 6.5), which is hard to read from behind. The body shell alone is pitched a little further on
  a sprung, underdamped hinge (`NOD_BASE`, `NOD_LOOSE` degrees per g by `Vehicle.sharp`, `NOD_HZ`, `NOD_DAMP`): about
  1.4 degrees more on a Wrangler in a hard stop, 0.3 on the GT3 RS, and it nods back when the rig halts. Looks only:
  wheels, physics and camera are untouched; no rebound with reduced motion.
- Side grip no longer arrives all at once (`LIMIT_SOFT`): above a crawl the last of it builds over twice the slip, and
  a tyre sliding sideways fast gives up to 8% on pavement, 4% off it (`SLIDE_FADE`). Steady cornering g is unchanged
  within 0.03 g; a provoked handbrake slide recovers in the same time as before (measured, no gain there).
- The loose-steering lag fades in from 5 m/s, and so does the soft limit (by the rig's own speed, 5 to 12 m/s). The
  first version softened the tyre from 2 m/s of wheel speed, and that, not the steering, is what failed Hell's Gate
  for the computer driver: found by switching each change off in turn. Hell's Gate is marginal for that driver
  either way: started 1 m, 0.5 m either side of its usual spot, it passes 3 of 5 before the change and 3 of 5 after
  the fix (0 of 5 with the soft limit at crawl speed). `tests/obstacles.mjs t34` is 5 of 5 again.

## Quick air, reusable gear, the Nitrous key, Thrusters (Matt, 12-24)

- Tyre pressure changes on the move in `AIR_DOWN` / `AIR_UP` seconds (0.8 / 1.4); no stop, no hold.
- Traction boards, the shovel and the tow strap are no longer counted: `Game.uses` never goes down.
- Nitrous is its own round key (`.nosb`, `Hud.nos`) at the right, outside the gear menu; the ring is the gauge.
  Positions per layout are at the end of `css/app.css`; no overlap at 393x852, 393x660, 852x393, 1180x820, 744x1133, 1280x720.
- Thrusters gear card: `Vehicle.rocket` is the Roadster's own or the card's. Any rig gets the rear thrust at full
  throttle and, where the rig has no panel of its own, a Thrusters panel (Fly, Jump, Kickflip, Backflip, Flat spin;
  no fans). The DB5, Tumbler and DeLorean keep their own panels and get the rear thrust only. Nozzles in `gear-looks.js`.
- Thrusters, the Afterburner and the Tumbler's jet no longer fire in reverse (`jetOn` needs forward drive).

## Tyre types (Matt, 12-24)

The Mud Tires and Studded Tires cards are gone. Tyre type is a row in the garage under Engine (`TREADS` in
`js/rigs.js`): all-terrain, mud-terrain, studded snow, sand paddles, street, performance, slicks. Every rig has a stock
type (`stockTread`: all-terrain unless named; Grave Digger mud, dune buggy paddles, DB5, DeLorean and the rally cars
street, Roadster, GT3 RS and ZR1X performance, RB1 slicks). A non-stock pick is `save.fit[rig].tread` and rides in the
build as the gear id `tread-<id>`; old `mud-tires` / `studded-tires` ids still read as those types.

- Physics: `Vehicle.tread`. Grip on each ground is the surface's all-terrain figure times `tread.g[surface]`; asphalt
  is `tread.pave` times what the chassis adds over its factory tyres (`rig.pave / stock pave`), so every rig on stock
  tyres grips pavement as before. `tread.sink` scales how far it settles in mud, sand and snow, `tread.rr` its drag off
  pavement. Changed for stock rigs: cars on street or performance tyres now have less grip off pavement than a truck
  on all-terrains (GT3 RS on dirt at 40 mph: 0.50 g on its own tyres, 0.68 g on all-terrains).
- Measured: Wrangler on asphalt 0.67 g stock, 0.76 performance, 0.81 slicks, 0.52 paddles; on snow 0.27 g stock,
  0.45 studded. The figures in the table are estimates, not test data.
- Garage: the row shows the type's note and a bar chart of its grip against an all-terrain (`App.treadChart`).
- Looks (`js/gear-looks.js`, from `veh.tread`): mud lugs, studs, sand scoops, smooth bands for slicks (one), performance
  (two grooves) and street (three). Crawl Index: mud +12, snow +8, sand +4, street -8, performance -14, slicks -20.
## Manual shifting (optional)

Matt, 2026-12-24: "an optional manual mode where you can shift the gears manually. Like the H-pattern shifter ... Clutch
will just automatically go ... an option in the gear menu ... your shifter will go on and off the screen ... it'll stay in
that gear till you shift ... it should follow whatever type of transmission you have", "You should be able to downshift,
obviously, and upshift", "it'll kind of bog down if you're in too high of a gear."

- The "Manual" key is first among the gear keys (keyboard I). It is remembered (`settings.manual`). Electric rigs have one
  gear, so they have no key.
- `js/shifter.js` builds the control. Every rig gets an H gate with its own number of gears (touch a slot or slide to
  it) and shifts and sounds like a manual while the mode is on, even if built as an automatic or twin-clutch (Matt: "most
  of the rigs to have the H pattern gate, with the exception being like the F1 ... Pretty much everything else I'd like to
  actually be a manual"): `Gearbox.gate`, `Gearbox.feel`. Only race sequential boxes (RB1, Batpod, the F1 V10 swap) keep
  a lever: + up, minus down. Keys `.` and `,` change up and down on either. A swapped engine brings its box, so the shifter follows the swap.
- `Gearbox.manual`: no changes by itself. At the redline the limiter holds the rig at that speed. Above first gear the
  engine gets no slipped-clutch help: it gives what its curve has at those revs through that gear's ratio, so a tall gear
  at low speed bogs (Jimny from rest in fifth: 9 mph after 5 s, against 28 in first). The clutch only keeps it from
  stalling. A change down that would pass the redline is refused (the shifter shakes, "Too fast for that gear").
  Reverse is still the held brake, and is its own short gear.
- Where it sits (agreed with the build thread, whose Nitrous key has the right side): left edge above the gear keys in
  portrait, above the rig controls on a phone on its side and on a tablet.
- Neutral (Matt: "I want you to be able to put in neutral too"): the middle of the gate, or minus below first on a
  lever. The engine revs freely and nothing drives. Smooth changes (Matt: "auto blipping the throttle if I'm trying to
  downshift, and then getting off the throttle if I'm shifting"): a change up under throttle cuts the drive for the
  0.3 s of the change, a change down slides the revs up to the lower gear with the blip sound.
- My choices, not Matt's: no stalling; skipping gears on the gate is allowed; low range is manual too
  when the mode is on (first gear in low range is very short).
## Rig detail kit (2026-12-24)

Every rig that does not have one of ChatGPT's models is now built on one shared kit, so a new rig starts at the same level
of detail. ChatGPT's rigs (Wrangler, Bronco, Jimny, GX 550, G 63, Tumbler and Batpod) are not touched by it.

- `tools/rig-hero/detail.mjs`: the studio. Materials, primitives, the tyre (`drawTyre`: a carcass with a bulged sidewall,
  rim guard, ribs, a lettering band and shoulder buttresses, and treads `at`, `mt`, `bar`, `monster`, `paddle`, `road`,
  `slick`), wheels with a brake behind the spokes, lamps, mirrors, seats, the baked shading (`bakeTree`: ambient occlusion
  into vertex colours, so seams and wheel wells are dark without a texture) and the compressed save (`pack`: gltfpack).
- `tools/rig-hero/truck.mjs`: a 4x4 body from its lines. A rig file gives the plan, shoulder, top and rocker lines as
  functions of the distance behind the nose, the wheel arches and the cab; the kit makes the pressed body, the glass you
  can see through, the cabin and an underside that sits exactly where the driving model's approach, departure and belly
  heights are (it prints a warning when it does not).
- `tools/rig-hero/rigs/<id>.mjs`: one file per rig, about a hundred lines: the lines of the body, then its own face, tail
  and fittings. Built this way: Willys MB, FJ40, K5 Blazer, Defender 90, Land Cruiser 80, Humvee, 4Runner TRD Pro,
  Defender OCTA, Rivian R1T, Hummer EV, Ford Ranger Raptor, Ford F-150 Raptor R, and the two low cars that were the
  roughest shapes, the 911 GT3 RS and the Corvette ZR1X (the kit draws a low car as well as a tall one).
- On the owner's word (2026-12-24, "reshape all of them, other than the ones chat has done") the lofted cars were
  rebuilt on the kit too: Quattro S1, Delta S4, DeLorean, Grenadier, Unimog, dune buggy, DB5, Roadster. Their old build
  files are gone. Three keep their own builders and only take the kit's tyres, shading and compression, because their
  shapes are not a pressed body: Grave Digger (`gravedigger.mjs`, with its painted livery), the RB1 (`rb1.mjs`) and the
  Cybertruck (`cybertruck.mjs`, flat panels by design).
- Parts the game moves (`js/gadgets.js`): `c.part(name, draw, pivot)` in a rig file makes a node of its own inside Body
  (the DB5's Shield, Rams, Guns, Minis, Hatch, Passenger; the Roadster's Fan, Skirts, Wing), and `after(root, ctx)`
  adds what must be its own mesh (the DB5's number plates and the Slasher in each wheel). The DeLorean's flux bands
  are the material named Coil.
- Rebuild one: `node tools/rig-hero/rigs/<id>.mjs` (`DRAFT=1` skips the bake, `COUNT=1` prints triangles per part), then
  `node client/games/rig-hero/tests/models.mjs`. Tools, not committed:
  `npm install --prefix tools/rig-hero --no-save --package-lock=false three@0.160.0 three-mesh-bvh@0.7.8 gltfpack@0.22.0`.
- A rig built on the kit must be listed in `kitIds` in `js/rig-model.js` (it needs the meshopt decoder and the studio
  reflections).

### The two Defenders, panel by panel (owner's ask, 2026-12-28)

"See if you can make those look more realistic." Both were rebuilt; their driving figures did not change.

- `tools/rig-hero/panels.mjs` is a second way to draw a body: each door, wing and bonnet is its own panel cut from a
  surface function (`u`, `v` to `x`, `y`, `z`), with rolled edges, thickness, window holes and real gaps between panels.
  `panels(S)` gives `panel`, `band` (rubbers and frames), `gap` (the dark behind a seam), `rivets` and `letters`. It
  warns, with the rig file's line, when holes touch and a panel loses area. Fine grids matter: the baked shading sits
  on the corners, so a coarse flat panel shows streaks.
- `spec.skin: false` in a rig file stops `truck.mjs` drawing its pressed body and cab. The cabin, underside and the check
  of approach, departure and belly heights stay. A wheel's `face` can be a function that draws its own.
- `defender-classic` is a 90 station wagon of the Td5 years; `defender-new` a 110 OCTA. Shapes are drawn by eye, not from
  photographs or drawings. Only overall sizes were looked up.
- In `js/rig-model.js` both use the Ranger's cap on bright sun spots in the reflections (`softSun`) and a lower paint
  reflection, because their flat bonnets went white in the sun. `snorkelX` in `js/rigs.js` stands the snorkel by the body.
- Sizes: classic 1.26 MB and 214,000 triangles (was 0.66 MB, 126,000); new 1.30 MB and 214,000 (was 0.70 MB, 132,000).

### Five classic 4x4s, panel by panel (owner's ask, 2026-12-28)

"Improve the visuals of every car that Chat GPT hasn't already updated." `willys-mb`, `toyota-fj40`, `chevy-k5`,
`toyota-older` (Land Cruiser 80) and `humvee` were rebuilt the way the Defenders were. Driving figures did not change.

- `tools/rig-hero/classic-bits.mjs` holds what they share on top of `panels.mjs`: `path` (a smooth line read by its
  length), `classic(c)` with `cut` and `footS` (points of a wheel arch for an outline), `wrap` (a side that turns the back
  corner), `bonnet`, `wing`, `lip`, `pane`, `lamp`, `block`, `hinge`, `plate`, `wiper`, `gauges`, `bumper` and `roof`,
  and `pressed` for steel wheels.
- "missing -x% of its area" with a minus is a small overlap and harmless. A plus means a hole or a corner failed.
- Raised ribs need a grid of about 0.025 on the panel under them, or the baked shading shows teeth along the rib.
- `truck.mjs` keeps the wheel wells and floor behind the body's front where an arch starts ahead of it (the Humvee).
- Each body must use the `Trim` and `Gunmetal` materials somewhere: the snorkel and winch borrow them, and turn white without.
- The Humvee's front seats sit 15 cm lower than before, so a driver's head clears the roof. It has no head restraints.
- All five share the Defenders' calmer reflections (`PANELS` in `js/rig-model.js`). Shapes are drawn by eye.
- Sizes, new then old: willys-mb 0.80 MB (0.50), toyota-fj40 1.18 MB (0.64), chevy-k5 1.25 MB (0.44),
  toyota-older 1.26 MB (0.51), humvee 1.28 MB (0.53). Triangles 143,000 to 268,000 each.

### Grenadier, Unimog, dune buggy and DB5, panel by panel (owner's ask, 2026-12-28)

"Go ahead and improve the visuals of every car that Chat GPT hasn't already updated." These four were redrawn the way the
Defenders were. Size, wheel positions and driving figures did not change. Shapes are drawn by eye.

- `tools/rig-hero/parts.mjs`: `parts(c)` is everything in `panels(S)` plus what these rigs share: `lamp` and `signal`
  (a bowl, a bulb and a domed glass), `pane` (rubber, set-back glass and inner frame), `flare` (a lip swept round a wheel
  arch), `hinge`, `wiper`, `plate`, `shackle`. In `panels.mjs` a panel's `out` may be a function of `u, v`, for one that wraps
  round a corner.
- The buggy is one moulding, as the real one is, with an open V8. The DB5 is one front clip and one rear clip that wrap round the nose
  and the tail along a line seen from above (`skin(u, w)`), with the bonnet, doors and boot lid let into them. A symmetric
  surface drawn as two mirrored halves shows a dashed line down the middle: draw it as one sheet.
- DB5: right-hand drive, so the driver sits on the right and the ejector seat stays on the left. The hatch is a real cut in the roof,
  and the hole shows when it has gone. The front over-riders are the `Rams` node. The guns run back into the body, and the gun
  tips are where they were, because `js/gadgets.js` fires from fixed points.
- `studio()` in `detail.mjs` now draws every rig with its weight 49% back (the same two lines as in the DeLorean's pull
  request): without that, a rebuilt rig with `rearW`, such as the buggy, sat 6 cm off its wheels.
- `PANELS` in `js/rig-model.js` sets how strongly each one's paint reflects.
- Sizes, old to new: Grenadier 0.70 to 1.37 MB, 92,000 to 192,000 stored triangles; Unimog 0.43 to 1.08 MB, 68,000 to 168,000;
  buggy 0.46 to 1.02 MB, 57,000 to 140,000; DB5 0.62 to 1.25 MB, 75,000 to 205,000. On Hell's Revenge at
  Medium a frame with the Grenadier goes from 185 to 211 draw calls and from 0.96 to 1.18 million triangles.

### The modern trucks, panel by panel (owner's ask, 2026-12-28)

F-150 Raptor R, 4Runner TRD Pro, R1T, Hummer EV and Cybertruck were redrawn the same way. Driving figures did not change.

- `tools/rig-hero/modern.mjs` holds what the first four share: `modern(c, lines)` gives wings with a rolled shoulder,
  swellings over the wheels, the glasshouse, screen, bonnet, roof, bed, mirrors and `sideText`; `forged` draws wheels.
  A rig file gives the body lines, then draws its own face and tail. `side` is the body without the swelling over a
  wheel, `swollen` with it. The wing's top runs to the bonnet's own edge (`edgeY`), so the seam stays even at the nose.
- The area warnings left (R1T, Hummer EV, F-150, each a few per cent too much) show nowhere on the model.
- `spec.wellLow(s)` in `truck.mjs` says how far down the tub over a wheel hangs; the Hummer EV's nose is too high for the default.
- `js/rig-model.js`: the four painted ones take the Defenders' calmer paint reflection (`modern`).
- Front seats and steering wheels stand where they did, for the driver figure. Shapes are drawn by eye, not from photographs.
- Size and triangles, before to after: F-150 128,000 to 221,000 (1.23 MB), 4Runner 119,000 to 197,000 (1.11 MB), R1T
  108,000 to 183,000 (0.96 MB), Hummer EV 113,000 to 184,000 (0.95 MB), Cybertruck 51,000 to 137,000 (0.84 MB). On t34 at
  Medium the F-150 adds 8 draw calls and the Cybertruck 32.

### The race cars, panel by panel (owner's ask, 2026-12-28)

"Improve the visuals of every car that Chat GPT hasn't already updated." The 911 GT3 RS, Corvette ZR1X, Quattro S1, Delta S4
and RB1 were redrawn; their driving figures did not change. Shapes are drawn by eye, not from photographs or drawings.

- `tools/rig-hero/coupe.mjs` gives the panel kit smooth car bodies: `hull` (sides wrapped round the nose and tail), `loft`
  (wings, doors, bonnet), `dome` (screen, side glass and roof in one skin), and the parts that go with them: `cabin`, `cockpit`,
  `lip` (splitters), `plane` and `airfoil` (wings), `boxed` (rally arches), `stripe` (paint that stops at the wheels), `liner`
  (the dark behind the gaps) and `under`. An edge that follows a hull at one distance from the nose needs several points
  (`up` in the rig files), because the place on the skin shifts with height.
- The RB1 (`tools/rig-hero/rb1.mjs`) is closed shells on the detail kit; it no longer uses `loft.mjs`. It keeps its helmet.
- The builder may warn that small trim pieces lose area (thin bands and lamp strips); those were looked at and are drawn right.
- `studio()` in `detail.mjs` draws every rig with its weight 49% back, because the game moves the body for `rearW` itself.
- `diffR` in `js/rigs.js` keeps the plain round differential from showing under these low cars.
- Sizes: 911 1.16 MB and 188,000 triangles, ZR1X 1.16 MB and 187,000, Quattro 1.01 MB and 176,000, Delta 0.95 MB and
  171,000, RB1 0.73 MB and 117,000.

### Ford Ranger Raptor and F-150 Raptor R

Added on the owner's request (2026-12-24), under More until he says where they belong. Figures are from Ford's 2024
technical specification sheets: Ranger Raptor 405 hp, 430 lb-ft, 5,325 lb, 10.7 in clearance, 33 / 24.2 / 26.4 degrees,
128.7 in wheelbase, LT285/70R17; F-150 Raptor R on 37s 720 hp, 640 lb-ft, 13.1 in, 33.1 / 24.4 / 24.9 degrees, 145.4 in
wheelbase, 37x12.5R17, 13.0 and 14.1 in of wheel travel. Not on Ford's sheets: the Raptor R's kerb weight (about 5,950 lb
as reported), the Ranger's wheel travel (estimated) and the engines' idle and redline. Body lines are estimates from
photographs. Garage pictures are studio renders of the models (`art/rigs/<id>.webp`). Retake them with
`node tools/rig-hero/cards.mjs --stale` after a model changes.

The US Ranger has its own generator. Run `node tools/rig-hero/rigs/ford-ranger-raptor.mjs` from the repository
root with the detail kit dependencies installed. Leave `DRAFT` unset for baked shading and meshopt packing.
The shell follows curved cross sections, with separate lamp pockets, bed liner, cockpit and LT285/70R17 wheels.
Its nose is one curved surface: `skin` turns the corner in plan (`corner`, `lean`, `turn`), and `wrap(u, y)` walks along it
from the centre line, so the lamps, grille, letters and bumper are outlines drawn on that surface with `panels.mjs` and
bend round into the wing. Move a lamp by moving its outline, not by placing boxes in front of the body.
The Bronco Raptor and Wrangler 392 (`hero.mjs`) have their noses made the same way: `cornerNose` in `nose.mjs` is the
surface, `raptorFace` and `wranglerFace` draw on it, and the bonnet is one sheet whose front edge follows it (`lip`).
Only the Ranger limits bright peaks in its local reflection probe. Its front arms follow each hub separately
and the rear axle carries the Watts linkage. These transforms only read wheel positions. Run `node tests/models.mjs`
in `client/games/rig-hero` to check both cross-axle poses, dirt materials and the mobile budget. Refresh the
960 × 540 WebP separately from a clean front three-quarter studio view.

## Engine braking by gear

With the feet off in high range the hold used to be 0.13 g for every rig in every gear. It now comes from the one
engine and gearbox state (`veh.box.x`, revs as a share of redline): `EB_MIN + EB_REV * x^2 / speed`, capped at
`EB_MAX`, 1.3 times that for a diesel, and a flat `EB_EV` of regeneration for electric rigs. Wrangler lifting off at
60 mph: 0.10 g in 8th, 0.14 g held in 6th; at 30 mph 0.15 g in 5th, 0.22 g held in 3rd (figures include drag and
rolling resistance). Dropping a gear in the manual mode now slows the rig, and the revs heard are the revs doing it.
Low range is unchanged.

## Engine braking by gear

With the feet off in high range the hold used to be 0.13 g for every rig in every gear. It now comes from the one
engine and gearbox state (`veh.box.x`, revs as a share of redline): `EB_MIN + EB_REV * x^2 / speed`, capped at
`EB_MAX`, 1.3 times that for a diesel, and a flat `EB_EV` of regeneration for electric rigs. Wrangler lifting off at
60 mph: 0.10 g in 8th, 0.14 g held in 6th; at 30 mph 0.15 g in 5th, 0.22 g held in 3rd (figures include drag and
rolling resistance). Dropping a gear in the manual mode now slows the rig, and the revs heard are the revs doing it.
Low range is unchanged.

## Combined build check, 12-24 (curves, gears, steering, tyres together)

Quarter mile on the drag strip with the torque curves and gearbox driving the rig (`/tmp` script, flat out from the
green): Wrangler 392 12.95 s at 103 mph through seven gears, GT3 RS 10.76 s at 123 mph, Jimny 17.99 s at 72 mph; no
revs past the redline, upright throughout. Full-throttle runs to 110 mph: revs rise within each gear and fall only at
a shift. Places loaded on the combined phone-copy build with no errors: t34, k2, k4, p1, k20, k21.
Haptics came later ("Tyres you can hear and feel"; a web page on an iPhone still cannot vibrate the phone). Surface tug: a tyre sunk deeper on one side
already drags that side (`rr` includes `sink / r`), so ruts pull the rig through the physics; nothing was added.

## Tyres you can hear and feel

Hourly run 16. Check: `node tests/feel.mjs` ("Feel check passed."). It measures; nobody has judged it by ear or by hand.

- **Stones** (`Sound.ping`): dull ticks off the arches and floor on gravel, at uneven moments: none at a crawl, 5 or 6 a second at
  27 mph, more with the wheels spinning; half as many in a creek bed, the odd one on dirt. A stone peaks at about three times the
  rolling noise and is kept below 3 kHz so it never pings sharply.
- **Loose ground sliding**: gravel spray now follows wheelspin and sideways slide, not only road speed.
- **Water**: one splash per wheel as it goes in, by speed and depth, from its own side; it must come out before it can splash again.
  Before, any ripple across the 3 cm line set it off (29 splashes in 3 seconds of a film of water). The hiss follows depth too.
- **Feel** (`js/feel.js`): TEXTURE per surface (two motors, table at the top of the file) plus BUMPS from how fast each spring is
  pushed up. The threshold rises with speed, so at a crawl each rock counts and at speed only real hits do. A controller gets both
  on top of the engine, wheelspin and brake rumble it had; its ground part used to be the same on every surface.
- **Phones**: single taps for bumps, hits, lockers, the range shift and the rev limiter, never closer than 0.13 s unless something
  was pressed or hit. A Wrangler on three trails: under 0.1 taps a second at 6 mph, 0.35 to 0.65 at 12, 0.75 to 1.4 at 20. Android only:
  Safari has no vibration for web pages, so the **Vibration** switch in Settings is not shown on an iPhone or iPad. Off when a
  controller is connected (it has its own Rumble setting). It used to follow the Sound switch; it no longer does.

## Tipping at a jog

The roll aids fade in between 4 and 10 m/s, so a narrow rig turned hard across rough rock at 12 to 20 mph (5 to 9 m/s)
had little of them and went over slowly. The second half of the guard, the one that lets the loaded tyres slide once
the rig is already up on two wheels and still going over, now has its own fade from 2.5 to 5 m/s (`TIP_SLOW`). Crawling
is untouched, and nothing changes for a rig with four wheels on the ground. Measured with full lock at 12, 15, 18 and
22 mph, left and right, from four spots on Hell's Revenge (32 runs a rig): Jimny on its side 8 times before, 2 after
(both at 22 mph); Wrangler and Bronco 0 before and after.
### Manual shifting, second round (Matt, 2026-12-24 11:51 MT)

His words: "we should include reverse and a small little rev readout ... a rev readout all the time for everything ... top
center somewhere small"; "You can drop to first if restart or retry or skip back"; "let's go ahead and do each car's real
ratios ... if you can't find it, just do what makes sense for that type of car"; "if you downshift, it just engine brakes
like crazy to the top of that gear."

- Real ratios: `BOX` in `js/gearbox.js` and `box` on each `SWAPS` entry now carry the gearbox's ratios (from memory of the
  makers' figures; the Quattro, Delta S4, RB1, Batpod and Tumbler are estimates) and, where needed, the reference gear:
  the one that reaches the redline at the rig's top speed. By default that is the last gear that is not an overdrive, so
  trucks have real overdrives above it; sports and race cars top out in top gear. This holds in automatic mode too.
  0 to 60 mph in automatic after the change: Wrangler 4.7 s, Jimny 11.9, GT3 RS 2.8, RB1 1.8 (before: 4.8, 11.6, 2.9, 1.9).
- A change down always goes in. Past the redline (`Gearbox.over`) the engine holds the rig back at `OVER_REV_G` (0.5 g) in
  `js/physics.js` until the speed is down to the top of that gear (Jimny, fifth to second at 74 mph: 60 mph in 1.4 s).
- Reverse is gear -1: the last slot of the gate, or below neutral on a lever. It, and a forward gear from it, need the rig
  under about 3 mph ("Stop first."). In manual mode the lever decides the direction (`Input.stick`): the gas always
  drives, and holding the brake at a stop no longer selects reverse.
- `Vehicle.place` calls `Gearbox.home()`: any retry, skip, reset or jump sets the lever to first.
- Rev readout (`.revs`, built in `js/shifter.js`): the gear and a rev bar, red near the redline, glowing on the limiter.
  Every rig, both modes. Top centre on tablets and desktop; on a phone the top row is full, so it sits just under it
  beside the gauges (upright) or under the gauges (on its side).
- Dyno chart (Matt: "have it as 1,000, and then for anything above 1,000, it expands to 1,500"): one scale for every
  engine, with labelled lines, in `App.dyno`.

Only with the wheel turned (`TIP_TURN`, 25% to 60% of lock). When the real gear ratios arrived, 4 low passed 2.5 m/s on the
cross-axle test climb in `tests/mechanics.mjs`; a rig driven straight up it rocks onto two wheels from side to side, the
guard took its side grip and the locked Wrangler slid off at 3 m instead of climbing 82 m. With the turn condition the
climb is back to 82 m and the ledge test is 1 of 32 for the Jimny.

## Monster truck tyres for any rig

The garage's tyre scale ends in 66 in, Grave Digger's size (`TIRE_SIZES` in `js/rigs.js`; gear id `tire-66`). On a rig not built
round them (`Vehicle.monster`): the track goes out until the tyres stand clear of the body (body width plus a tyre 36% as wide
as it is tall, `MONSTER_W`), the axle and belly rise by the change in radius, the set weighs what four such tyres weigh (`tyreMass`, below),
and the axles are geared for the tyres so the rig pushes as hard as it would on 40s (my choice: without it a Jimny could not
pull them; Grave Digger itself runs 21.8:1). The model draws its wheels at the physics' wheel positions, so it follows; the
axles are shown heavier and in black on every rig, an open-wheel front included (`js/gear-looks.js`).
Measured on the Le Mans straight: Wrangler track 1.64 to 2.60 m, clearance 0.33 to 0.72 m, 0 to 60 in 5.0 s stock and 5.4 s on
66s; Jimny 53 mph after 15 s stock, 45 on 66s; none tips at full lock at 40 mph. The tyre type is still its own choice.

### Lightning McQueen, No. 95 (2026-12-26)

Adapted from the owner's four reference images. Garage → More retains the `cherry-bomb` save key and the original
stock-car tuning. Rebuild with `node tools/rig-hero/rigs/cherry-bomb.mjs`. The generator embeds the supplied
`stock-art.png` atlas (editable source in `stock-art.svg`) and prints the windshield and mouth anchors for
`js/rigs.js`. `js/stock-face.js` defines the rounded nose and windshield used by the generator
and animated face. The eyes follow the screen tangent as they turn. The painted bumper undersides meet the stock
approach and departure heights. Keep the rear quarter badge projected onto the curved return if the fenders change.

- `js/alive.js` (`rig.alive`): hides the face at rest and draws one that moves. Eyes look into the bend, further up
  the road with speed, and glance about when stopped; they blink every few seconds. The mood comes from the driving:
  calm, happy (over about 20 mph), flying (over about 85 mph), launch (hard acceleration), brake (hard braking, a
  grimace), ouch (a hit or a landing, eyes shut), whoa (in the air), back (reversing). `MOODS` holds each face.
- In the live garage or at a stop, orbit to the front to see McQueen look toward the camera, blink and smile.
  The greeting uses the camera in body coordinates and resets when the face leaves the view or the driver sets off.
  Reduced motion keeps a steady smile. Convoy and remote cars retain the static face.
- The hood profile in `tools/rig-hero/rigs/cherry-bomb.mjs` eases to a horizontal tangent at the fender.
  Its geometry, hood seams and artwork use the same profile in `truck.mjs`.
- Check the embedded artwork, wheel lettering, face animations and geometry budget with `node tests/models.mjs` from the game directory.

### Tow Mater (2026-12-26)

Garage → More uses the existing `hitch` rig key. The model follows the three supplied reference views.
His exposed engine, single lamp, green doors, blue bed and striped tail board are part of the truck.
The tapered front teeth follow the upper lip using the shared contours in `js/wrecker-face.js`. His eyes follow the camera when you stop in front of him.
The inner rear tyres turn with their outer partners on the same simulated hubs.

- **Figures** are estimates for a 1970s one-ton wrecker (215 hp big-block V8, three-speed automatic, 7,600 lb, 33 in
  tyres, solid axles, part-time four-wheel drive): `js/rigs.js`, `js/gearbox.js`, `js/tuning.js`, `js/stock.js`,
  `js/engine-sound.js`. None is from a maker's sheet, because he is not a real truck.
- **What he carries.** `comes: ["winch", "tow-strap"]`: both are always fitted and take no gear slot, so he can take
  any recovery job with no cards picked. He is never one of the stuck rigs (they come from the main list).
- **His hook** (`js/wrecker.js`, `rig.wrecker`). The model has three nodes for it: `Cable`, `Hook` and `Drum`. With
  nothing hooked up the hook hangs from the boom and swings: a pendulum that feels his braking, cornering and the slope,
  held short of his tail board. A strap or winch line on at his back leaves him under the tip of the boom (`towZ` on
  his row, used by `Vehicle.hook` and the line's pull; the height is the usual recovery point, so a pull does not tip
  him), and the cable runs taut from the boom to that point, so the strap is on his hook. The drum turns by the line
  the winch takes in. His beacon flashes slowly (1.5 Hz) while any line is on, and stay steady with reduced motion.
  A friend's copy of him online and a convoy copy keep the hook hanging straight.
- **His face** uses `js/alive.js`, which now takes the screen and nose surfaces per rig (`rig.face.shape`:
  `js/stock-face.js` for the stock car, `js/wrecker-face.js` for Mater), per-rig faces for each mood
  (`rig.face.moods`), a size for the grin he greets you with (`rig.face.greet`) and his eye height (`rig.face.eyeY`).
  A line pulling hard (over 1,500 N on the strap or winch) gives any living rig the dug-in face.
- **Building him.** `node tools/rig-hero/rigs/hitch.mjs` (it prints `FACE_HITCH` for `js/rigs.js`). The kit draws no
  windscreen for him (`cab.screen: false` in `tools/rig-hero/truck.mjs`); his eyes are a bowed white sheet there.
  The paint, door signs, plate and tail board share one indexed PNG. Rebuild it only when changing the artwork
  with `node tools/rig-hero/rigs/hitch-art.mjs` using `@napi-rs/canvas`, DejaVu Serif and ImageMagick.
  The generator embeds the PNG with `embedArt` in `rigs/stock-art.mjs`. The model is 910,700 bytes and 118,084 triangles.
- **Checks.** `node client/games/rig-hero/tests/models.mjs` (his face on his own screen, the hook at rest, swinging,
  within its limits and on a strap, the drum, the beacons) and `node client/games/rig-hero/tests/hitch.mjs` in a
  browser at phone size (Garage card and picture, winch and strap fitted with no slot used, the strap on his hook,
  a stuck Jeep pulled out; "Mater check passed.").
- **Test coverage** includes a phone-size Chromium recovery run. Physical phone performance, online play,
  race opponents and convoy behaviour still need testing. The strap uses the shared line renderer.

### Toyota Supra Mk4 targa (2026-12-26)

The orange A80 under More keeps the built 2JZ, nitrous, tyre sizes and suspension from the previous rig.
The roof panel is shown removed. The owner's side and rear photographs supplied the artwork and plate
in `tools/rig-hero/rigs/supra-art.png`. The generator uses the wheel centres to align the graphic with the
flanks, mirrors the figure and keeps the lettering readable on both sides. The markings share one embedded
texture and stay separate from the customisable Paint material. The standard nitrous flame follows the
single left outlet through `PIPES` in `js/gear-looks.js`.

Run `node tools/rig-hero/rigs/toyota-supra-mk4.mjs` from the repository root with the rig generator
dependencies installed. Leave `DRAFT` unset to bake ambient occlusion. The garage fallback image is a
960 × 540 WebP render of the mesh. From `client/games/rig-hero`, run `node tests/models.mjs` to check
the embedded texture, wheel parts, underside, and the 120,000 triangle and 1,200,000 byte limits.

## Stock capability (owner's ask, 2026-12-24)

Every rig drives with **Stock capability** unless the player picks **Full off-road kit** (owner, 2026-12-28: "I'd like
stock capability to be the default"; the other choice's name is his, "Say full off-road kit"). The pick is two keys at the
head of the Garage's Gear section; both names are constants in `js/stock.js` (`STOCK_NAME`, `KIT_NAME`). On stock the build
carries the gear id `stock` (it takes no slot, and rides with `tire-N`, `lift-N` and the rest through `App.build`, Change
rig and the online room), and the rig keeps only the drivetrain controls the real one left the factory with. A gear list
without that id is still the full kit (tests, a `?gear=` link, a friend on an older version).

- `save.stock` is only in a save once the player has pressed one of the keys: missing means stock, `false` the full kit.
  Always ask `isStock(build)`, never `save.stock`. A player who had switched stock on and off again before 2026-12-28 has
  `false` and keeps the full kit.
- Rivals, derby rivals and the convoy rig start on stock too, each with its own pick in its Garage setup. Their old
  `false` was written whenever a setup was opened, so it is dropped once (`save.kitMine`).
- Kid controls, race rivals and the convoy driver read `Vehicle.kit` and use what the rig has. When a stock rig without
  lockers is stuck, the hints end by naming the Air Lockers card (`fit` in `js/coach.js`).
- Kid controls roaming a place with no trail (`KidHelp._roam`) air the tyres down and feed the gas in on sand, mud and snow:
  flat out, the stock dune buggy (no traction control, no sand mode) dug itself in at Glamis and sat there.
- What it costs, measured with the test driver on 47 obstacles of eight trails, 45 s each, full kit then stock: Jimny 16
  then 13, 4Runner 17 then 16, Cybertruck 18 then 12. No rating was changed; Skip and Tow to trail are there for the rest.
- The table is `js/stock.js` (`STOCK`, one entry per rig id): the transfer-case positions it has, front and rear
  lockers, sway bar disconnect, turn assist, trail or crawl control, terrain modes, traction control, factory
  limited-slip differentials, and a motor per wheel. Each entry carries `has` (the Garage's line), `src` (the page it
  was read from, fetched 2026-12-24) and `unsure` (what could not be confirmed and is from memory or a judgement).
  A rig with no entry keeps the full kit, so a new rig never breaks. The Ranger Raptor and F-150 Raptor R are in the
  table ahead of their models.
- `Vehicle.kit` (`kitOf(rig, gear)`) is what the build can switch. `setTC` and `canLock` refuse what is missing, and
  the top of `step` clears anything the rig lacks, whoever set it (a key, the convoy driver, a friend's rig).
  A rear-wheel-drive car sits in `2H`, an all-wheel-drive one with no low range in `4H`; the speed readout says RWD or
  AWD. With no traction control an open axle pulls only as hard as its lighter tyre (`tbr = 1`); a motor per wheel
  shares torque as if locked.
- The dashboard (`js/dash.js`) does not build a control the rig lacks: the lever loses its 2H leg on a full-time rig
  and goes altogether with one range, hero keys and the crawl dial drop out, the terrain row goes, and the plate
  closes up round what is left (`.dash.stock` in the stylesheet). Keyboard keys for a missing control say so.
- The Crawl Index of a stock build drops for each missing control (`stockCost` in `js/stats.js`; the weights are a
  judgement), low range no longer counts in pulling force where there is none, and articulation is measured with the
  sway bar connected where it cannot be freed.
- Roll bars that free themselves (owner, 2026-12-24: "let's have it free by itself ... leave the button there and just
  says auto ... it'll light up when it's doing it"): `sway: "auto"` on the G 63, Defender OCTA and Rivian. The key
  reads AUTO, cannot be pressed, and its lamp is lit while the bars are free: off the pavement below 20 mph, held to
  25 mph (`SWAY_FREE_MS`, `SWAY_BACK_MS` in `js/physics.js`; the speeds are a judgement). The GX 550 keeps a key the
  driver switches, as the owner asked.
- The same for a differential that locks itself (owner: "if it locks by itself, let's give it the auto treatment"):
  `rl: "auto"` on the Defender OCTA. It locks when a rear tyre spins or hangs in the air below 25 mph and stays
  locked two seconds after (the rule is a judgement).
- The Air Lockers card is a fitted mod (owner: "if you add air lockers, then you should get lockers on something that
  doesn't normally have lockers"): on a stock rig it adds a rear locker, a front one where the front axle is driven,
  and turns a self-locking one into a key.
- Trail control in high range (owner: "let's have trail control work in high range ... the Cybertruck has instant
  torque"): `crawl: "high"` on a rig with no low range, today the Cybertruck (its Trail Assist). `Vehicle.crawlOK()`.
- The owner confirmed keeping optional factory lockers (Land Cruiser 80, Grenadier). Not modelled: four-wheel
  steering (Hummer EV, Cybertruck).
- Check: `node client/games/rig-hero/tests/stock.mjs` ("Stock capability check passed.").
### Electric motor sound, reworked (Matt, 2026-12-24 12:20 MT)

His words: "Have you reworked the Tesla sound? The old one is a little bit annoying, and I don't think it was realistic.
Or I guess electric vehicle sound in general."

What the first version did wrong (measured, Roadster): pure sine tones with nothing under them; the main note at
1,220 Hz at 30 mph, 2,525 Hz at 70 and 4,226 Hz at 120, with a third note at three to four times that and an inverter
tone above; two motor notes 0.6% apart, so they beat; and a cruise nearly half as loud as flat out.

Now (`EngineVoice`, the `ev` branch, and the `ev` rows of `TUNE` in `js/engine-sound.js`): the whine is two soft notes
an exact interval apart through a low-pass (404 Hz at 30 mph, 807 at 70, 1,340 at 120 on the Roadster; lower on the
trucks), its level follows how hard the motor is working (pulling, or regenerating on a lift) and is eased down as the
pitch rises; a cruise is about an eighth of the level of full power; filtered noise is the drive unit's rush; below about
20 mph there is a quiet two-note hum, as real electric cars play for people on foot. Flat out it is about half as loud
as before, and a fifth to a tenth of a petrol engine. Tyres and wind (`js/audio.js`) carry the rest, as they do in a
real one. Nobody has listened to it yet.
## Monster truck tyres for any rig

The garage's tyre scale ends in 66 in, Grave Digger's size (`TIRE_SIZES` in `js/rigs.js`; gear id `tire-66`). On a rig not built
round them (`Vehicle.monster`): the track goes out until the tyres stand clear of the body (body width plus a tyre 36% as wide
as it is tall, `MONSTER_W`), the axle and belly rise by the change in radius, the set weighs what four such tyres weigh (`tyreMass`, below),
and the axles are geared for the tyres so the rig pushes as hard as it would on 40s (my choice: without it a Jimny could not
pull them; Grave Digger itself runs 21.8:1). The model draws its wheels at the physics' wheel positions, so it follows; the
axles are shown heavier and in black on every rig, an open-wheel front included (`js/gear-looks.js`).
Measured on the Le Mans straight: Wrangler track 1.64 to 2.60 m, clearance 0.33 to 0.72 m, 0 to 60 in 5.0 s stock and 5.4 s on
66s; Jimny 53 mph after 15 s stock, 45 on 66s; none tips at full lock at 40 mph. The tyre type is still its own choice.
The wheel stays the rig's own (owner, 2026-12-24: "keep the wheels what they are stock, just increase sidewall"; he also
confirmed the gearing): `js/gear-looks.js` brings everything in the scaled wheel node that is not rubber back to its stock
diameter and adds a sloped sidewall from the stock rim's bead out to the scaled tyre.


### Engine upgrade stages (Matt, 2026-12-24 12:45 MT)

His words: "Instead of just having a supercharger, let's get rid of that and have several upgrades below the engine swap
that can increase power by 50, 100, 150, and finally the supercharger at 200. Have torque increase and the curve change
appropriately as well and each of those changes should have the accompanying change in engine and exhaust sound.
Electric vehicles and electric swaps will have that section greyed out".

- `TUNES` in `js/rigs.js`: Stock, Stage 1 intake and exhaust (+50 hp), Stage 2 headers and a tune (+100), Stage 3 cam
  and heads (+150), Supercharger (+200). One at a time, on the stock engine or a swap. What each stage is, and how much
  torque comes with the power (90%, 85%, 70% and 100% of the power gain's share), are my choices.
- It travels with a build as the gear id `tune-<n>` (`save.fit[rig].tune`). The Supercharger gear card is gone; a saved
  build that had it gets stage 4, and the old id `v8-swap` still reads as stage 4. The old rule "double under 300 hp, a
  third more above" is replaced by the flat +200 hp.
- Curve (`shapeOf` in `js/powertrain.js`): stages 1 and 2 keep the engine's shape with more at the top; stage 3 moves
  the torque peak up the revs on an unblown engine; the supercharger gives the flat blower curve to anything but a diesel.
- Sound (`profile` in `js/engine-sound.js`): each stage opens the exhaust and is 0.6 to 1.7 dB louder when working;
  stage 2 adds rasp and overrun pops; stage 3 a lumpy idle and a harder edge; the supercharger its whine. The blower
  on the bonnet (`js/gear-looks.js`) shows at stage 4 only.
- Garage: an Upgrades row between the Engine row and the dyno chart; its keys are disabled and dimmed for electric rigs
  and the Roadster motor swap.
- Example: Jimny 101 hp / 96 lb-ft stock, 301 hp / 286 lb-ft supercharged; Wrangler 470 / 470 to 670 / 670.

## Braking down a real fin

Hourly run 10. The made-up ramp of "Steep descents" could not show this, so the test (`/tmp/w/down.mjs` at the time) finds
the four steepest descents on Hell's Revenge (20, 19, 14 and 14 degrees over 30 m), rolls a stock Wrangler into each at
8.5 mph in 4 low and 4 high, and brakes at half and full pedal, wheel straight and half turned.
What it found: stops take 1 to 4 m and no wheel locks, but on the 20 degree fin, which has a camber, a full-pedal stop
with the wheel straight swung the rig 18 to 21 degrees. The brake's heading hold belongs to the road manners, which sleep
below 4 m/s. It now has its own fade from a crawl (`HOLD_SLOW`, 0.4 to 1.2 m/s, only where the other aids are not yet
in): 1 degree in 4 low and 3 in 4 high. Any steering still ends the hold, so braking with the wheel turned is unchanged.
Low range by itself holds 1.6 to 1.9 mph down those slopes with no pedal, 5 to 6 mph in high: as a 4:1 transfer case
does. Trail control is not made pointless by it: it still brakes each wheel and works up hill.

## Stages and induction (replaces the fourth "blower" stage)

Matt: "Let's have stage 1 through 3 and then below that you can pick naturally aspirated, single turbo, supercharged,
and then twin turboed. The rig is preselected for what's stock. I want you to decide how much power is added for each,
it should probably depend on the engine and stage already selected".

- Two rows under the Engine row in the garage: **Upgrades** (Stock, Stage 1 to 3: `TUNES` in `js/rigs.js`, gear id
  `tune-<n>`, `save.fit[rig].tune`) and **Induction** (`INDUCTIONS`: N/A, single turbo, supercharged, twin turbo; gear id
  `ind-<id>`, `save.fit[rig].ind`, nothing stored when it is the engine's own). The engine's own induction
  (`stockInd`) is the one selected and marked "stock". Picking another engine puts the induction back to that engine's
  own. Both rows are greyed out for electric rigs and electric swaps.
- The figures (mine): `engineOf` takes the engine back to what it would make with no boost (its published figure divided
  by its own induction's factor), adds the stage (50, 100, 150 hp on that unboosted engine, with torque as before), then
  multiplies by the induction picked: single turbo 1.35 power and 1.45 torque, supercharger 1.5 and 1.5, twin turbo
  1.7 and 1.75. So boost adds more to a bigger or a built engine, a stage adds more to a boosted engine, and taking the
  turbos off a turbo engine loses what they gave. Examples: Wrangler 392 470 hp; turbo 635, blower 705, twin 799; with
  stage 3 620, 837, 930, 1,054. Jimny 101; 136, 152, 172; with stage 3 251, 339, 377, 427. Bronco Raptor (twin turbo as
  built, 418): 246 with them off, stage 1 with them on 503.
- Each key shows the horsepower the engine would make with it, the rest of the build as it is.
- Curve (`shapeOf` in `js/powertrain.js`): an induction other than the engine's own takes that induction's curve
  (turbo soft then flat, twin sooner, blower nearly flat from idle, none: the plain or the cammed curve).
- Sound (`profile` in `js/engine-sound.js`): `engineOf` sets `air` and `blower`, so the whistle and blow-off or the
  blower whine come or go with the pick; a turbo added takes a little edge and level off the pipe, turbos removed open
  it up, a blower smooths a cammed idle a little. The blower on the hood shows for a supercharger that was added.
- Older builds: the Supercharger card and the short-lived fourth stage read as stage 3 plus supercharger (the card
  alone: supercharger, no stage).
- The dyno chart goes to 2,000 for the few builds past 1,500 (the F1 V10 with twin turbos and stage 3 is about 1,800).
- Not done: nobody has listened; the turbo lag in the driving model (the build thread's) follows `eng.air`, not checked
  with an added turbo beyond starting a drive.

## Rubber and smoke

Hourly run 11. Until now only soft ground kept a tyre's print (ruts) and hard ground only mud or water carried onto it.
`tyreBurn(wh)` in `js/scenery.js` is how hard a tyre is sliding over pavement or bare rock: its sideways speed while it
is at its limit (`wh.slip > 0.85`), its wheelspin, and the rig's speed while the handbrake has it locked (`wh.hbLock`,
set in `physics.js`). From 1.5 m/s of sliding to 6 it lays rubber (square root, so a short slide already shows) into the
stain channel of the tyre-print picture (`TrackMap`); rock takes 60% of what pavement does. Braking lays none: the
brakes are anti-lock. On pavement the same number makes pale smoke that hangs and spreads (`wheelSpray`).
The circuits draw their road as a mesh of its own over the ground, which hid every print: `rubberOn(material, trackMap)`
patches a standard material to show the stain, and `Game` applies it to the circuit road. The ground shader darkens a
strong stain further (the squared term), so rubber reads black and a muddy print stays a stain.
Measured with a GT3 RS at Le Mans (marked cells of 12.5 cm, smoke puffs): gentle driving to 40 mph 0 and 0; lane change
0 and 0; full lock at 40 mph 213 and 4; handbrake turn 979 and 118; full-throttle launch 89 and 12; hard stop 0 and 0.
Not covered: the cities' streets and the Playground's oval (their own meshes, other threads' files), and the picture
only reaches 32 m round the rig, so marks are gone when you come round the lap again.

## Obstacle grades that are tested, and a test driver that drives (owner, 2026-12-24)

The owner: the obstacles on the regular trails had become too easy for the rigs ("improve your standards"), and
"your hardest obstacles are passable with 35-inch tires. That's unrealistic. Like the Rubicon, some of these really
difficult trails, you should have at least 37s, if not higher". Monster trucks are outside the standard. He also asked
for a smarter computer test driver "so that our tests are more accurate".

- **The test driver** is `tests/driver.mjs` (`Autopilot`, same interface as before; `harness.mjs` re-exports it and
  keeps the old one as `SimpleAutopilot`). It reads the ground ahead and takes the cheapest line within 1.6 m of the
  trail line (lean, axle twist, belly, diffs, rock beside the sills, the face the front tyres meet), slows for what it
  sees, goes to low range and drops the sway bar before the rough part, locks the rear for the hard ones and the front
  only when a wheel spins, feeds the throttle in against a ledge and eases it when tyres spin, keeps its pace up on
  sand, mud and snow, and when it stops making ground airs down, backs off and comes again on a line a little to one
  side with more pace each time. It backs down before it rolls. With the old driver a pass turned on the starting
  line (Hell's Gate 3 of 5); with this one bigger tyres get further in order: 33s, 35s, 37s, 40s, 40s with a lift.
- **A grade is the obstacle's `rating`, 1 to 5, and it is measured** on a Wrangler Rubicon from three starting lines:
  5 stops it on 35s with everything locked and goes on 37s (or, where 37s stop too, on 40s with a lift: the note
  says which); 4 goes on locked 35s and would stop them 15% taller; 3 goes on locked 35s and either open diffs do
  not, or it would stop locked 35s a third taller; 2 goes with open diffs; 1 is comfortably inside that.
- `node tools/rig-hero/obstacles-grade.mjs [trail ...]` does the sizing: it only changes heights. For each obstacle it
  finds how tall it can be before each test rig stops and sets the height for the grade aimed at, then rates it by
  what the saved heights did in the test. The step from 35s to 37s is about 5% of an obstacle's height, so it is
  searched 2% at a time. Kept on the obstacle: `scaled`, `was` (the old rule's rating), `needs` (also the last
  sentence of its note). Aims: `PIN` (the well-known ones, my reading of the guides: Little Sluice, Big Sluice,
  Cadillac Hill, the Rock Pile, Yellow Hill, Rocker Knocker, Axle Hill, the Escalator, Cleveland Rock and Thompson
  Hill at 5; Hell's Gate, Tip-Over Challenge, Walker Hill, the Waterfall, the Wedgie and the Steps at 4) and `GRADES`
  (shares by trail difficulty: fives only on trails rated 8 and up). Water, mud, sand and snow obstacles are never a
  tyre-size gate and grow by half at most; nothing grows past twice its height.
- `node tests/obstacles.mjs <trail>` now checks that every obstacle holds its grade
  ("N of N obstacles hold their grade"); with a rig named it drives each obstacle once as before.
- Run the grading after `obstacles-site.mjs` on a new bake, and again after any change to crawl grip, clearance,
  wheel size or articulation. `RH_GAME=<checkout>/client/games/rig-hero` measures with another checkout's physics.
  A trail with a 5 on it cannot be finished on 35s without driving round it or Skip: that is the point.
- **Physics moves, grades drift.** A grade sits within a few percent of a limit, so a change to gearing, grip or the
  tip guard on another branch moves some of them (17 of 140 after one afternoon of changes). `FIX=1 node
  tools/rig-hero/obstacles-grade.mjs` (3 minutes on 4 cores) leaves every obstacle that still holds its grade alone
  and resizes only the ones that do not, aiming at the grade they had; `ONLY='Cadillac Hill=5'` regrades the named
  ones. Run `FIX=1` before a phone copy or a merge whenever the driving physics changed, then `tests/obstacles.mjs`.

## Obstacles that grow out of the trail (owner, 2026-12-24)

The owner, after the obstacles were made taller: "Reimplement the obstacles into the trail around them. Make it all
look natural". An obstacle's mesh was painted as bare rock right to its last vertex, so on a dirt or forest trail it
was a grey patch with a stepped outline.
- `Rocks._feat` (`js/scenery.js`) now works out how bare each point is: rock where the shape stands well proud, is cut
  into the ground or is steep; towards the edges the ground it stands in laps onto it along an uneven line.
  `TerrainView.shadeEdge` mixes the rock with that ground's own class, colour, grain and tyre wear, read from the
  tile. On slickrock and granite the ground is rock already and nothing changes.
- `Forest.add`: no tree stands in rock more than 22 cm proud or deep, and ground cover stops at 14 cm.
- Looks only: the heights the rig drives on are untouched. Checked by eye on Cadillac Hill, the Steps, Lug Nut
  Terraces and Hell's Gate (`/mnt/project-files/rig-hero/obstacles-blended.png` is Cadillac Hill before and after).
- Not done: the sand, mud, water and snow obstacles. Their ground is painted into the baked tiles as a strip with
  straight sides (Gambler's Wash on the Backway to Crown King shows it), and their boulders sit in an even row;
  softening that needs the tiles rewritten.

## The driving screen's layout
Nothing on the driving screen is placed at a fixed spot (the owner, 2026-12-24: the shifter sat on the closed rig
controls and Nitrous on the thruster keys). `#hud` is a grid (`css/app.css`, "the driving screen's layout"):
- `.hud-top`: the progress box (or the drag strip's keys), the gauges on a phone or tablet, the clock and Menu. The
  announcement and the hint share one column (`.hud-msg`) that hangs under this row.
- `.hud-l`, the left stack, from the bottom up: steering pad, rig controls (or the key that brings them back), shifter.
- `.hud-r`, the right stack, from the bottom up: Nitrous and the pedals (`.hud-feet`), the gear keys, the gadget keys.
- On an upright phone the stacks dissolve (`display: contents`) into full rows: shifter and Nitrous, gadget keys, gear
  keys, rig controls, steering pad and pedals. On a phone on its side the shifter sits beside the steering pad.
A new control goes into one of these boxes (`hud.left`, `hud.right`, `hud.feet`, `hud.top`), never onto `#hud` with its
own `position`. The rev readout (the gear and a rev bar, `shifter.js`) is the bottom line of the gauges box, the one
with the four wheels (the owner asked for the two to be one box).
The same box has the altimeter (the owner, 2026-12-27: "include an altimeter to our dash with the other vehicle data"):
feet or metres above sea level, with the speed setting. The game's ground is stored at its real height, so it is simply
the rig's own height (`Hud.altitude`). It ends the rev line on a phone or tablet and starts the bottom line on a desktop.
In the air it still reads from sea level; the ground line gives the height over the ground. `tests/altimeter.mjs` checks it.
At its left the box shows the horsepower and torque the engine is making at that moment (the owner, 2026-12-27; he asked
for the box to grow to the left for it). `Vehicle.output` works it out from the same curve the garage's dyno sheet draws,
at the revs on the tachometer, times the share of it that is in use: the foot, turbo lag, thin air, damage, a gear change,
traction control and Nitrous all show. Off the gas it reads 0. Jets, thrusters and the Roadster's fans are not the engine
and are left out. `tests/engine-output.mjs` holds every rig to its rated figures.
**What opens over the driving screen** (the inside job, "Look inside", the crew's calls) has no fixed place: `js/free-spot.js` looks at what this rig has on
this screen and takes the nearest free place, and looks again four times a second. Where there is no room at all, keys that are not for driving make way
while it is open (class `under`). During the inside job everything in the two stacks is put away but the gas, or the stick a rig walks with. Something new that
opens there: make a `Spot` for it. In a heist the Crew key and the gadget's are flat and stand in the row of weapons, on a rig that has one (`_seat`, `js/heist.js`).

`node client/games/rig-hero/tests/hud-overlap.mjs [scene or screen]` opens a drive for each kind of rig and measures every
pair of controls in every combination of shown and hidden, on phones (upright, on the side, inside the Claude app, with
a notch), iPads and a desktop; `SHOTS=dir` saves pictures of what fails. Run it after any change to the driving screen.
It also drives Monaco (a lap alone and a race with the start lights), the Freestyle arena, race day, a city and
recovery jobs: 10,816 layouts in all. `FONTS=off` runs it with the game's typefaces blocked, so wider stand-in letters
are used; that is a stress run and a few everything-open layouts on a phone on its side still touch there.

Two things keep it passing (2026-12-26, after ChatGPT saw 25 failures on a machine that could not fetch the web font):
- **The typefaces ship with the game** (`vendor/fonts/`, Barlow and Barlow Condensed, SIL Open Font License, declared at
  the top of `css/app.css`). Nothing is fetched from a font service, so letter widths are the same everywhere.
- **The screen tightens itself when the controls do not fit** (`Hud.fit` in `js/hud.js`; `#hud[data-tight]` at the end of
  `css/app.css`). Every gear and gadget key is shown in as many rows as it takes, so a short screen with everything open
  can need more height than it has. `fit` tries full size, then three tighter steps (smaller keys and messages; lower
  pedals, pad, rig controls and shifter; keys across the full width left over) and keeps the first that fits. No key goes
  under 28 px and nothing is hidden. It reruns when the screen size, what is shown, the number of keys or a message changes.
The start lights, the announcement, the hint and the arena's trick call all live in `.hud-msg` (`hud.msg`); put any new
passing message there too.
It also checks that the two hide keys (rig controls, gear keys) and every gear and gadget key are in sight and take a
touch. The owner, 2026-12-25: "if things get pushed to a third row I guess do a third row, not showing options is not
an option". The keys used to slide inside their box on a phone (one row upright, two on its side), so a key at the far
end went out of sight: the gear keys' hide key on a phone on its side, Camera whenever Retry obstacle appeared. Now the
gear and gadget keys wrap onto as many rows as they need and nothing slides; on short screens the keys are lower so the
worst case (every gear card, a convoy, the winch out, the gadget panel open) still fits. Camera sits right after
Manual. Never put the keys back in a box that scrolls or clips.

**What is a gear key and what is in the menu** (the owner, 2026-12-28, on shortening the gear menu: "I'm fine with those
first 4. Going to settings, but I do feel like the convoy command needs to stay there"). Traction control, launch
control, Night and Change rig are in the pause menu; the first two are in the home screen's Settings as well, since they
hold for every drive. They act at once and keep their keyboard keys (4, 5, 0). The convoy command, Strap and Jump stay
gear keys. On the drag strip and the lap circuits (`Game.onTrack`) traction and launch control are gear keys too. A
controller's rig wheel lists the gear keys on screen, so it is shorter in the same way; Pause reaches the rest. New
switches that are set once and left go in the menu, not in the gear keys. Check: `tests/gear-menu.mjs`.

## Monaco Grand Prix (trail `k5`; owner, 2026-12-24: "to the same standard of the other 2 tracks")

A circuit through a town, so it needed things the two country circuits do not: `street` in `tracks.json`.

- **The lap** (`tools/rig-hero/monaco.py`, which writes the `k5` entry): OpenStreetMap's relation 148194 "Circuit de
  Monaco" (the town's own streets plus the short raceway links), its ways joined end to end from the line on Boulevard
  Albert 1er the way the race runs. 3,319 m against the published 3,337 m. The
  map leaves a few metres open at Massenet, closed with a straight join.
- **Heights are not surveyed.** The open elevation tiles see roofs and cliffs here (they put the harbour front at 15 m
  and the tunnel at 30), so the road's profile is `pins` in `monaco.py`: heights at places along the lap, set from what
  is published (Casino Square 42 to 44 m above the lowest part, which is just before La Rascasse; about 12% at the
  steepest, on Avenue d'Ostende), the quays a little above the water, and the tiles where the street is open
  hillside. `bake.py` runs the profile through them and builds the town's ground from the road outward (each spot
  takes after the road nearest it), handing over to the tiles 120 to 350 m out.
- **The sea, parks and quays** (`tools/rig-hero/coast.py`): the mapped coastline, flooded from a point in Port
  Hercule, is the sea (the ground drops to a bed at -3 m and `track.js` lays level water at 0); mapped parks, gardens
  and woods are the only places with grass and trees; everything else on land is paved (surface class asphalt, drawn
  pale off the road: `TOWN` in `terrain-view.js`). A rig that goes in the harbour sinks to the bed; "Back to trail"
  brings it back.
- **Barriers at the road's edge**: `rail` (0.9 m outside the edge; the country circuits keep 3.3 m) is read by
  `track.js` and `Game._rails`. The road's width changes along the lap (`paved.hw`, half of it in cm at each path
  point; `World.halfAt`): `pavements()` in `monaco.py` measures between the mapped pavements, which cover 69% of the
  lap, and gives 7.8 to 11.0 m; the rest is filled in between.
- **The tunnel** (`paved.tunnel`, metres along the lap): where the map marks the road as a tunnel (a short covered
  piece at Portier, then 362 m under the hotel). `Track._tunnel` draws walls, a ceiling 5.6 m up, lamp strips and
  portals. The roof is drawn, not solid.
- **Buildings** (`trackside.py`, town branch): the map's footprints within 230 m, multipolygons included, cut back to
  the barrier line where they reach the road instead of dropped; a building over the tunnel is split so the part
  above the road starts over the roof (`o`); pieces of one building share `g` and one roof height. 390 of the map's
  1,659 buildings carry a height or levels; the rest get one from their footprint (`TOWN_H`), a rule.
- **Boats** (`paved.boats`, from `Town.moorings`): moored stern-to along the mapped quays. The quays are real; which
  berths are taken and by what size of boat is a rule. **Pools**: the map's swimming pools near the road.
- **Named parts**: Sainte-Dévote, Beau Rivage, Massenet, Casino, Mirabeau Haute, Grand Hotel Hairpin, Mirabeau Bas,
  Portier, Tunnel, Nouvelle Chicane, Tabac, Louis Chiron, Piscine, La Rascasse, Antony Noghès, each begun at its bend
  of the mapped line (`PARTS`).
- **What stands round it** (owner, 2026-12-24: "build the stuff that you said is still lacking"): placed by
  `tools/rig-hero/street.py`, drawn by `js/street.js` in place of `Track._side` when `paved.stands` is there, in
  160 m squares so what is behind the camera is skipped.
  - *Pit lane* (`paved.pit`): the mapped way, drivable. You leave the lap after La Rascasse and rejoin before
    Sainte-Dévote; its walls hold a rig (`Game._pitWalls`), and crossing the start line in the lane finishes the lap
    (`Game._pitS`). The pit building between lane and straight faces the lane, as the real one does; its length is what
    fits (224 m), its look is mine. No pit stop and no speed limit.
  - *Grandstands*: twelve, named and placed at the corners the ticket guides give (`STANDS`: A1, B, C, K, L, N, O, P,
    T, V, X1, X2). Their exact outline, height and the people are a rule.
  - *Kerbs, crash barriers, catch fences*: at the bends I listed (`KERBS`, `BLOCKS`, the stands' stretches), not surveyed.
  - *Grid*: 20 painted slots, 8 m apart.
  - *Building looks* (`look()` in `trackside.py`): old stucco with shutters and tiles, towers with balconies, plain
    modern, stone hotels, churches (the Sainte-Dévote chapel at its mapped spot) and the casino with two copper-capped
    towers. By the map's tags where it has them, by size otherwise; shops on the ground floor within 80 m are invented.
  - *Trees and lamps*: palms, stone pines and broad-leaved street trees (`townTrees` in `js/scenery.js`, leaves as on
    the trails). Each stands where the map has one; its kind is mostly a guess. Lamps are by rule.
- Rebuild: `python3 tools/rig-hero/monaco.py && RH_CACHE=~/rh-data python3 tools/rig-hero/bake.py k5 &&
  python3 tools/rig-hero/trackside.py k5 && node tools/rig-hero/catalog.mjs` (pip also needs `shapely`).
- Check: `node client/games/rig-hero/tests/lap.mjs k5 [rig] [grip]` drives a lap in the real game with the barriers
  on. Wrangler 2:56 with 2 barrier touches, 911 GT3 RS 2:30 with 3, RB1 2:15 with 21 (a simple driver), none left the
  road; Le Mans in the GT3 RS still laps clean.
- Not there: grandstands, the pit building and pit lane, the chapel, kerbs as the real ones are, the real street
  widths, traffic furniture. Building looks are the circuits' plain windowed blocks. Not seen on a real phone.
## Transfăgărășan (trail `k6`; owner, 2026-12-25: "I'd rather do Transfăgărășan")

Romania's DN7C over the Făgăraș mountains, as a road to drive from end to end: 29.8 km (18.5 miles) from the Bâlea valley
up the north side past Bâlea Cascadă, the hairpins under Bâlea Lac, through the summit tunnel and down the Capra valley
to Piscu Negru. It is listed under More with the circuits, but it is a public road, not a lap: `road` and `open` in
`tracks.json` (the bake calls it a mountain road; `meta.paved.loop` is false, `meta.paved.road` true).

- **The line** (`tools/rig-hero/transfagarasan.py`, which writes the `k6` entry): OpenStreetMap's ways with ref DN7C
  joined north to south. The same file takes the named places (`PARTS`: all the map's own except "Bâlea hairpins" and
  "Bâlea valley", which are mine), the stretches the map marks as tunnel or covered, the lakes, the buildings within
  170 m and the cable car from Bâlea Cascadă to Bâlea Lac.
- **Heights** are the open elevation tiles, about 30 m detail here. On a mountainside that puts a hand-drawn line on
  the leg above or below wherever the road doubles back, so `pass` makes the bake fit the nearest profile that climbs
  all the way to the top and falls all the way down, eases it over 60 m and holds it to 9.5% (`max_grade`): 977 m of
  climb, top at 2,052 m (the pass is 2,042 m on the map). The bends and the climb are real; the cuttings and banks
  beside the road are the bake's, not surveyed.
- **The summit tunnel is bored through the mountain.** A covered stretch with more than 7 m of ground over it keeps
  the mountain's own shape; the road runs in a slot 21 m wide (wide enough that the lining hides the slot's sides even
  where the ground is drawn at 4 m steps). `meta.paved.bores` holds five heights across at each path point, and
  `Track._lid` lays the mountain's surface back over the slot as the ground itself (`TerrainView.shadeAs`) with a rock
  face round each mouth. The coarse ground has no slot (`nat_tiles` in the bake), so the roof is only shown within
  760 m. `World._boreY` gives the road's height in a bore while the close-up ground is still loading, so nothing is set
  down on top of the mountain. Four stretches are bored (the 895 m Bâlea tunnel and three short ones); the other
  thirteen (snow sheds, short cuttings) are linings standing in an open cutting. Linings are `Track._tunnel`, as at Monaco.
- **Barriers** (`meta.paved.rails`, one digit per path point: 1 left, 2 right): only on a side where the land 12 m out
  lies more than 2 m below the road, and both sides under cover. `Game._rails` holds a rig only where there is one.
  A rule, not the real barriers.
- **Hairpins and loading**: a square of ground here is passed by several legs of the road. For a `road` the bake sorts
  squares by the first leg that needs them and writes every stretch that passes a pack (`ss`); `World.want` reads it.
- **Tree line** (`treeline`: 1,600 to 1,780 m, a round figure for these mountains, not mapped): no forest above it,
  grass where the satellite sees growth, and the far ground is grass without painted woods (`_coarseColor`).
- **Lacul Bâlea** and three small lakes: the mapped shore, level water (`Track._lakes`), the bed 1.6 m under it. Driving
  in gets no wading physics. **Cabins**: the map's footprints, heights by rule, with the circuits' windowed walls
  (`Track._side`). **Cable car**: the mapped line and pylons; pylon height, rope sag and the two cabins are a rule.
- No kerbs, no start line; a dashed centre line. No traffic.
- Rebuild: `RH_CACHE=~/rh-data python3 tools/rig-hero/transfagarasan.py && RH_CACHE=~/rh-data python3 tools/rig-hero/bake.py k6 &&
  node tools/rig-hero/catalog.mjs` (pip: `shapely` too).
- Check: `node client/games/rig-hero/tests/lap.mjs k6 jeep-wrangler-jl 5 lap 2600` drives it end to end (the last figure is
  the seconds allowed): 25 min 50 s, never off the road, 59 barrier touches by a simple driver.
- Not right: the waterfalls (Cascada Bâlea, Cascada Capra) are names only; the viaducts are banks, not bridges; the
  snow sheds are closed boxes, not open-sided; buildings look like the circuits' blocks; a rig that leaves the road
  beside a shed can end up outside its barrier (Back to trail); the lakes are not solid water; not seen on a real phone.

### Graphics pass and the map (owner, 2026-12-25: "We need the improved graphics now", with two photos; and "you don't have a map like we did for the playground and cities to fast travel places. Make sure you add that here and on similar builds in the future")

- **Standing rule: every new place (a road, a city, a track, a playground) ships with the fast-travel map.** For a
  road that is `js/road-map.js` (`RoadMap`), made by `game.js` for any trail whose `paved.road` is set: the Map key
  in the rig controls (Q on a keyboard) shows the trail's satellite picture with the road drawn on it, a dot and a
  name where each named stretch begins, the lakes and the rig. A tap on a dot goes to the start of that stretch; a tap
  anywhere near the road goes to the nearest point of the road. The ground there is fetched first (`world.want`), a
  jump forward marks the run as skipped (no time), and `secNext` is set so the stretch names carry on from there.
- **The picture is graded, and the ground takes its colour straight from it.** The only clear Sentinel pass is late
  August: brown, and deep in shadow. Its near-infrared reads full everywhere (NDVI 0.999), so greenness is measured
  from the picture's own colours (excess green). `summer` in the trail's entry makes the bake repaint the picture:
  growth goes meadow green, bare ground and faces too steep to hold turf go streaked grey rock, the woods below the
  tree line stay dark, and above 1,950 m the north-facing hollows keep old snow (placed by rule, not seen). The game
  then mixes 85% of that picture into the ground colour (`direct` in the palette, `terrain-view.js`) instead of only
  tinting by it, near and far. Old snow is also the SNOW surface in the near ground, but never within 30 m of the road.
- `crags` (metres) adds ridged noise to the coarse ground's heights away from the road, so the 30 m survey's round
  hills get ribs. It does not touch the ground within 60 m of the road.
- **The road**: pale sun-bleached asphalt; where the first build had steel rails there is now a stone parapet 0.75 m
  high whose outer face runs 3.4 m down the bank as the retaining wall (`stone` in `track.js`). The barrier the rig
  hits is where it was (`_rails`), so nothing about the driving changed.
- **Bâlea Lac**: the mapped buildings are cabins with pale walls on a stone foot and steep red roofs (`_side`, when
  the trail is a road); the lake is the teal of the photo.
- **Streams** (owner, 2026-12-25: "Go ahead and build all that stuff now"): `transfagarasan.py` takes every mapped
  stream and river within 500 m of the road (`streams`); the bake keeps the stretches clear of the road's banks and
  writes a point every 1.5 m with the ground's height (`paved.streams`); `Track._streams` lays a soft-edged ribbon
  of water down each, teal where it runs quietly, whiter where it runs steep, with a picture that slides downstream
  (still under `prefers-reduced-motion`). Looks only: there is no wading.
- **The two named waterfalls** (owner, same day, of the first try: "Double check your waterfall, looks a little off").
  The first try only whitened the steepest stretch of a stream: a flat white board on a slope, and not where the
  map puts Cascada Bâlea. Now the mapped waterfall nodes are used (`falls`): at each, the bake gathers the stream's
  drop over 80 m into one rock step (`fall_shift`: 34 m at Cascada Bâlea, 39 m at Cascada Capra; the real Bâlea
  fall is 60 m), moved up the stream where needed to stand 55 m clear of the road, and paints the step as wet rock.
  `Track._falls` hangs three ragged veils of falling water over it, narrow at the lip and spreading as they drop,
  with a foam pool and standing spray at the foot. The step is a rule: the 30 m survey shows only a slope there.
  The water lies a hand's breadth off the rock (owner: "This one appears to float above rock": the first veils
  leaned up to 6 m out, and their heights came from `natural()`, which by then counted the step twice). Anything
  laid on the ground after the tiles are made (streams, falls, bridge walls) is measured with `ground_at`, the
  finished close-up ground. A stream's ribbon stops short of a fall's lip and starts again below its pool.
  Seen from far off, on the coarse ground, the step is a slope and the lower half of the water is hidden by it.
- **Viaducts**: the map's bridges on DN7C (`bridge`, 28 on this stretch). The 30 m survey cannot see the gully under
  a bridge, so the bake cuts one by rule: down to 6 m under the deck mid-span, fading out 45 m either side of the
  road (`gully`). The bank under the deck stands as a wall, both sides get a parapet, and `Track._spans` faces each
  side that has a drop with a painted stone arcade (`paved.spans`: the gully floor's height each side). A mapped
  bridge where the land stands above the road is left as plain road (20 of the 28 are built). The deck is still
  solid ground: nothing drives under it.
- **Boulders** (`boulders` in the entry, the number tried): the game's ordinary solid rocks, scattered beside the
  road by rule, thick on bare rock and scree, a few in the high meadows and woods, none within 4.5 m of the road's
  edge on any leg, under cover, on a bridge or by a building (2,732 placed).
- Not done: people and parked cars at the top, spray at the falls, snow sheds as open galleries. The crag faces
  are colour, coarse shape and boulders: there are no modelled cliffs.

## Pikes Peak, race day (trail `k7`; owner, 2026-12-25: "let's go ahead and do Pikes Peak as it's set up on race day")

The Pikes Peak Highway as the hill climb uses it: from the start line at Mile 7 (9,390 ft) to the summit (14,115 ft).
The real course is 12.42 miles with 156 turns; ours measures 12.45 miles, starts at 9,385 ft and finishes at 14,097 ft.
It is listed under More, difficulty 4, with 230 m of pit road below the start line and a short run-out past the finish.

- **The line** (`tools/rig-hero/pikes-peak.py`, which writes the `k7` entry): OpenStreetMap's ways named "Pikes Peak
  Highway", walked from the toll road to the summit. The same file takes the lakes, the three mapped buildings (Glen
  Cove's two and the Summit Visitor Center), eight car parks, the map's mile markers and the cog railway's last stretch.
- **The road's height** is surveyed, not smoothed from coarse tiles: `survey` in `tracks.json` makes the bake follow the
  USGS 1 m lidar along the centre line (all of this trail is covered). Grades: 7.1% mean, 16.5% at most.
- **The ground's colour** is the Sentinel-2 summer picture (29 July 2024) used directly (`picture`), so it goes from
  forest to tundra to bare granite where the mountain does. Tree line 3,480 to 3,650 m.
- **The names** (`PARTS`): the organisers' course reference points in their published order. Those the map also names
  are placed from the map; the rest are placed by the road's shape or in order between their neighbours, and the file
  says which is which. The start line is placed to within about 100 m.
- **Race day** (`js/raceday.js`, data in `meta.paved.raceday`): built a 100 m stretch at a time once the ground is in,
  and taken out again when it is 900 m behind. From the organisers' spectator guides: the pits and paddock below the
  start line, a big screen there, portable toilets, metal crowd fencing, hay bales, and the seven spectator areas
  (Pits/Turn 1, 9 Mile, Halfway Picnic Grounds, Ski Area, Glen Cove, Cove Creek, Devils Playground). By rule: where each
  canopy, car, person, fence panel and bale stands; bales go two high round the outside of every bend tighter than 38 m
  that has a barrier; a marshal with a yellow flag and two cones stands at every reference point; mapped car parks are
  full; the paved apron and finishers' cars between the road's end and the summit house. The arches' wording is ours.
  The cars under the canopies are the city traffic models in race colours, not real race cars.
- **Barriers** (`rails: "bends"`): steel guard rail only on the outside of bends under 70 m radius with a drop, and of
  all bends under 38 m. Most of the real road has none either. The road has a double yellow centre line.
- **The run** starts 4 m before the line (`meta.paved.start`) and ends at the summit arch (`meta.paved.finish`); the
  result shows the course's length, not the whole road's. The Map key works as on any road, with every reference point.
- **Fixed in the bake on the way**: trails without `summer` lost their colour picture altogether; Sentinel's offset is
  now detected instead of assumed (greenness read 0.997 everywhere); the pit-lane name filter no longer drops real
  place names with "Pit" in them on a road.
- **Rebuild**: `RH_CACHE=~/rh-data python3 tools/rig-hero/pikes-peak.py && RH_CACHE=~/rh-data python3
  tools/rig-hero/bake.py k7 && node tools/rig-hero/catalog.mjs` (the lidar index `idx1m.json` must be in the cache).
- **Check**: `node tests/lap.mjs k7 jeep-wrangler-jl 5 lap 2600`: 20 min 6 s, top 68 mph, never off the road, no
  barrier touches. The Transfăgărășan drives as before (72 touches before, 73 after).
- **Not done**: opponents on the course (the race mode is separate work), crowd sound, timing splits by section, snow
  banks, real race cars and sponsor banners, the cog railway below the top, grandstands. Car park edges are stepped.
  Not seen on a real phone.

## Night wheeling (`js/night.js`; Matt, 2026-12-24: night "like something you decide to turn on", and one gear card, not three)

- Night is the driver's switch: the Night row in the pause menu (0 on a keyboard; a gear key until 2026-12-28), or the Playground's Go to list. Every
  trail starts by day, and nothing in the game turns night on. The one exception is the Playground, which remembers its own
  last setting (`save.playNight`). The freestyle arena picks its own hour, so the row is not shown there.
- `Night.set` turns the one sky down in place (sun to a dim moon, sky light, fog, clouds, reflections, the haze in
  `post.js`), shows stars, and dims what is drawn unlit: painted signs, dust, rain and snow. Day puts every value back exactly.
- Every rig has headlights at night. The Trail Lights card (`trail-lights`) adds a
  roof light bar (far), ditch lights (wide) and rock lights (under the rig). `HEAD`, `BAR`, `DITCH` and `ROCK` at the top of
  `night.js` are their colour, power, reach and spread; the figures are mine, tuned by eye on Hell's Revenge and Black Tail.
- The parts are in `gear-looks.js`, sat on each model by measuring it. Their lenses share a material named `TrailLamp`.
  A rig whose model already has a row of lamps up top is listed in `BAR_OWN` (the dune buggy) and gets no second bar.
- Cost: four lights at most and no shadows from them; by day they are off and cost nothing. Low graphics leaves out the
  ditch and rock lights' glow on the ground. The first switch each way rebuilds shaders, so expect a short hitch then.
- Only the player's own rig throws light. Convoy rigs show lit lenses. Night is each player's own: friends online don't share it.
- Check: `node client/games/rig-hero/tests/night.mjs` ("Night check passed.").
  on; add `pit` to come home by the pit lane. Wrangler 2:56 and 911 GT3 RS 2:30 with no barrier touches, RB1 2:12 with
  49 (a simple driver, too fast for it); all three also finish through the pits. Draws 0.9 to 1.3 million triangles a
  frame at phone size against 3 million on the Nordschleife.
- Not there: marshals, pit crews and cars in the garages, advertising, pavement kerbs, the casino's real carving.
  Not seen on a real phone.

## Laguna Seca (trail `k11`; owner, 2026-12-31: "And yes, build Laguna Seca")

WeatherTech Raceway Laguna Seca, Monterey, California: 2.24 miles, 11 corners, 180 ft between its lowest and highest points, and the Corkscrew. `tools/rig-hero/laguna.py measure` turns a laser survey and the map into `laguna.json`, `laguna-ground.png` and the `k11` entry of `tracks.json`; `bake.py k11` bakes it. Its docstring names the three files `measure` needs.

**Measured** (USGS airborne lidar, 2018, about 12 points a square metre): the line and width of the road (9 to 14 m), its rise and fall, how far each metre of it is tilted (`paved.bank`, mm in each metre, in place of the rule in `_bankInit`), the paved run-offs and gravel, 1,815 trees each at its height, buildings and bridges. The lap comes out 3,592 m (the circuit says 3,602), the climb 55 m, the Corkscrew 18% at its steepest: all three agree with what the circuit publishes.
**From the map** (OpenStreetMap): barriers and tyre walls, buildings, grandstands, bridges, pit lane, lakes, corner names. Where a mapped barrier lay on the measured road it is set half a metre off the edge.
**Newer than the survey**: the steel start and finish bridge of 2023, drawn from its published size.
**Rules, not facts**: where kerbs stand and that they are red and white, the colour of the new bridge, gates across gaps in the barriers, lorries in the paddock, corner numbers and 3-2-1 boards.

- **The line overlaps itself.** It starts 110 m before the start line, so the grid stands on it (20 slots two abreast, painted from `gridSlot`), and runs 40 m past the finish. `paved.lap` is the number of points in one lap; `world.lapN` and `world.lapL` are a lap's points and metres. Anything that wraps round a loop uses `lapL`, not `length` (on other tracks they are the same). `meta.rounds` ties the two copies of the overlap together.
- **Barriers stand where they really do** (`js/walls.js`, `paved.speedway.walls`), up to 90 m from the road, instead of at a fixed distance. The run-offs are open to drive on. Computer rivals are not held by them, as on the other tracks.
- **`js/speedway.js`** draws it all (it builds on Monaco's `Street`). `meta.look: "golden"` gives the land its dry-hill colours while the biome stays `prairie`; the oaks come from `paved.speedway.trees`.
- The Map key opens the fast-travel map (`paved.speedway`).

Checks: `tests/barriers.mjs` (28 runs flat out into the barriers), `tests/lap.mjs k11 [rig] [grip] [pit]`, `race.mjs k11 porsche-gt3-rs`, and `k11` in the lists of `brake-line`, `guide-line`, `stands-on` and `split-places`.

## Top Gear test track (trail `k12`; owner, 2027-01-01: "Now build the top gear test track")

Dunsfold Aerodrome, Surrey: a lap of 2,844 m (the published figure is 1.75 miles) over the perimeter road and the old runways, with its eight named corners. `tools/rig-hero/dunsfold.py measure` turns the map and two surveys into `dunsfold.json`, `dunsfold-ground.png` and the `k12` entry of `tracks.json`; `bake.py k12` bakes it. Its docstring names the files `measure` needs and where they are from.

**From the map** (OpenStreetMap): the lap's line and corner names, runways, grass, woods, aprons, 90 buildings, fences, where the three parked 747s stand, their size and which way they point.
**Measured**: the ground's height and tilt (Environment Agency lidar; the whole lap rises and falls 3 m), the trees and their heights (canopy height map), the width of the perimeter road between its grass edges.
**Rules, not facts**: the 12 m width across the open runways, exactly where the tyre stacks, cones and white lines are, the runway's own paint, how the buildings look (33 of the 90 have a height by size alone), plain white 747s. The map has one short wall at Chicago, 3 m from where the rule puts that tyre stack.

- **The lap crosses itself twice, on the flat**, 630 and 2,002 m, 848 and 2,211 m. Two roads cannot each level the ground across themselves where they meet, so here none does: `paved.flush` means the tarmac is laid on one even surface, `bankAt` is 0 (the tilt is in the ground) and the road itself is only its rubber and start line. White course lines stop where the other pass goes through.
- **`js/airfield.js`** draws it (it builds on `js/speedway.js`): tarmac and concrete as flat pieces, runway paint, hangars, control tower, 747s, cones. `meta.look: "airfield"` gives the grass its colours.
- **Barriers** (`js/walls.js`): fences, tyre stacks, and kind `h`, not drawn, for buildings and the wheels and engines of the 747s. Everything else is open to drive on.
- A lap starts as at Laguna Seca: the line starts 110 m before the start line, and `world.lapL` is a lap.

Checks: `tests/barriers.mjs k12` (on an open airfield it drives straight at the barriers), `tests/lap.mjs k12 [rig] [grip]`, and `k12` in the lists of `brake-line`, `guide-line`, `stands-on` and `split-places`.

## Split times on the circuits

A circuit's `meta.paved.sections` are the named parts of its lap. `Game._split(j)` runs as the rig leaves part `j`: it
stores what the part took and returns the note shown under the next part's name. On a first lap that is
"Part 4 of 20 · 8.3 s". Once a best lap is on record the note is the split and the gap to that lap at this point,
"8.3 s (fastest) · −1.5 vs best lap", kept to one line of the small plate. `(fastest)` means the quickest that part
has ever been driven here. A lap with a skip, a jump or a change of rig in it is not timed (`this.skipped`).

At the finish the result carries `splits` (tenths of a second). `App.finished` keeps two things in the save: the best
lap's own splits in `save.best[trail].splits` (what the next lap is measured against) and the fastest time ever through
each part in `save.sect[trail]`. The finish sheet adds a "Parts of the lap" row: how many parts were your fastest yet
and the ideal lap (the sum of the fastest parts). Nothing is drawn straight onto the driving screen: the note uses the
existing banner. There is no ghost car.

Before building this, run 12 measured pavement grip on the drag strip (stock tyres, full pedal): 60 to 0 mph in
43.8 m for the Wrangler, 43.4 m Jimny, 31.9 m GT3 RS, 32.1 m ZR1X, 29.1 m RB1, 37.0 m DeLorean, 43.9 m Cybertruck;
full steering lock at 60 mph gives 0.79 g Wrangler, 0.72 g Jimny, 1.26 g GT3 RS, 1.77 g RB1, 0.96 g DeLorean, 0.77 g
Cybertruck. These are close to the real cars, so pavement grip was left alone.
- The sand, mud, creek and snow obstacles are done separately, below.

## Sand, mud, snow and dry creeks that look natural (owner, 2026-12-24)

The bake paints each soft zone into the tiles as a strip with straight sides and square ends. `tools/rig-hero/zones-blend.py`
(run after a bake, before `obstacles-grade.mjs`; needs numpy and Pillow only) reworks the baked tiles of the 23 trails:
- every sand and mud strip is redrawn as a patch with rounded ends and two sides that swell and pinch on their own; what
  it gives up takes the surface of the ground beside it. Snow edges are moved by a slow noise warp, the same for the trail;
- a named creek on ground too steep to hold water (French Creek, Outlaw Crossing) had no water at all: it is now a dry
  creek bed that winds across the trail, cut up to 26 cm in, with boulders along it, and its note says so (`dry`);
- boulders are scattered beside the sand washes and round the creek pools, clear of a rig on the trail, so the ones in the
  wheel tracks no longer stand in a row by themselves.
A trail is done once (`meta.zonesBlended`): to do it again, restore its data from before. Moving a surface edge moves grip,
so regrade with `FIX=1` afterwards. The pools keep their oval shape.

## Real places: obstacles where they are, and landmark signs (hourly run 15, 2026-12-24)

`node tools/rig-hero/obstacles-real.mjs [trail]` works on the baked `meta.json`, no bake needed. It moves an obstacle with its
shapes, its rocks and the broken rock beside it; run `obstacles-grade.mjs` with `ONLY=` on the moved ones after.

- Where from: OpenStreetMap points (© OpenStreetMap contributors, ODbL), turned into the trail's UTM metres. Done that way, mapped
  points on the Rubicon land 1 to 3 m from our line. A flat degrees-to-metres sum is 450 m out at the far end: do not use one.
- Metres along the trail, before and after:

| Trail | Obstacle | Was | Now | Known from |
| --- | --- | --- | --- | --- |
| Rubicon | Walker Hill | 5,091 | 3,309 | a mapped point |
| Rubicon | Little Sluice | 9,095 | 5,035 | mapped: between the two ends of its bypass |
| Rubicon | Granite Slab | 13,843 | 5,915 | order only |
| Rubicon | Big Sluice | 18,374 | 9,450 | between Buck Island's dam and the Rubicon River bridge |
| Rubicon | Cadillac Hill | 22,550 | 13,105 | the climb from Rubicon Springs to Observation Point |
| Black Bear Pass | The Steps | 9,757 | 10,240 | a mapped point, 24 m before |
| Poison Spider | The Waterfall | 2,324 | 3,906 | a guide's mile 2.3 |
| Poison Spider | The Wedgie | 10,319 | 4,660 | a guide's mile 2.8 |

- So the Rubicon's hard part is now its first eight miles, as it is, and the run out to Tahoe is easy.
- Cadillac Hill is a five again (new ground let it be sized to one). The Steps came out a two: the surveyed ground there drops 18
  degrees beside a cliff, and ledges tall enough to stop 35s rolled the rig off it. The exposure is the test, as in life.
- The Steps starts 24 m late on purpose: a rig set down by Retry on the sidehill before the mapped point slid and rolled.
- `meta.marks`: 36 landmarks on 13 trails from `tools/rig-hero/landmarks.json`, as brown signs beside the trail with the way and the
  distance if they are off it (`Markers` in `js/scenery.js`). No pop-ups.
- Not placed: Pritchett Canyon, Fins and Things, Dusy Ershim and Cleveland Rock (no open source gives a spot). Holy Cross's French Creek
  is water in the baked tiles, so moving it takes a bake; the mapped stream meets the trail at 4,094 and 4,312 m, ours is at 761.
- Cost: the scripted Wrangler on 35s now fails to drive two spots on the whole Rubicon (Blacksmith's Gap and Big Sluice), none before.
  Big Sluice is a five and should stop it. The Gap was not touched and passes when driven by itself.

Also measured, nothing changed: 12 rigs at up to 30 mph down 14 stretches each of eight trails. None rolled or spun except where the script
drove flat out into a rated obstacle.

## Graphics, third pass (owner, 2026-12-24: "Go ahead with all of these")

Nine weak spots from a review of the game at the Medium setting (what a phone gets), all in the drawing code:
- Sky (`buildSky` in `js/scenery.js`): heaped clouds on a flat deck (`deck()`), lit on the sun's side by a second look
  toward the sun, with wisps between them; they drift (`uT`) unless the system asks for reduced motion. `uCloud`, `uW`
  and the rest are as before, so night and weather still drive it.
- Light: the sky's light (`HemisphereLight`) went from 1.15 to 1.6 and the sun from 2.7 to 2.5, so shade is a cool darker
  patch, not a black one. Morning, golden hour and dusk have their own `amb`. Night's `AMB` came down to match. The sun's
  shadow box is 46 m a side on Medium (was 38). The ground under the rig is shaded in the ground shader (`light.rig`,
  `light.rigBox`, set each frame in `Game.render`).
- Far country (`js/terrain-view.js`): the 16 m sheets have their own material (`matMid`); it and the far sheet paint tree
  cover where no tree is drawn (`RH_TREES`, how much by biome in `TREE_COVER`), and the far sheet gets ridges lit on the
  sun's side.
- Edges (`js/post.js`): with no smoothing from the graphics chip (touch devices), the finishing pass smooths edges
  (`RH_FXAA`), in the same pass as before.
- Plants (`js/scenery.js`): the leaf picture is now four cells by two (fern frond, grass clump and an open spray added);
  leaves are hand sized. Conifers have many narrow boughs that sag and lift (`bough`), aspens an open crown (`sprays`),
  wood has bark (`wood()` marks it with `luv` -2), and leaves glow when you look through them toward the sun.
  `WOODS` adds ferns, grass clumps and fallen logs to the floor of wooded country, and the ground shader adds moss and
  leaf litter there (`RH_WOODS`).
- Water (`buildWater`): shallow and clear at a wandering shoreline, dark in the middle, calm ripples, the bank mirrored
  along the edge. Mud in the ground shader is smoother, with flat puddles that take the sky.
- Weather on the ground: falling snow lies on level ground, plants and stones (`light.snow`, `SNOWFALL`); this changes looks
  only, grip is unchanged. Rain puddles have a dark wet rim and rings from the drops (`light.time`).
- Dust and spray (`Particles`): puffs are ragged, each its own shape (`aSeed`), small thrown things are solid and lit from
  above, and all of it takes the colour of the day's light (`uTint`). Dust is a stream of small puffs and next to none at
  a crawl.
- Circuits (`js/track.js`): trackside walls, the seats and the sea are redrawn at twice the size.

Cost, from `tests/perf.mjs t38,t9,t34,k1 medium 393 852 3` against the version before: 3 to 6 percent more draw calls
and 5 to 12 percent more triangles in wooded country (ferns, clumps, logs and the fuller conifers), none on slickrock.
The extra work per pixel (edge smoothing, clouds) is not measured here: headless Chrome draws in software. `js/pace.js`
gives the picture fewer pixels if a device cannot hold 60.
Not seen on a real phone. `tests/playground.mjs` fails one check ("a built rig gets through most of it") before and
after this change.

## Wheels, axles and ground with physics of their own (owner, 2026-12-24)

The owner asked what the driving model neglected, was given eleven items, and said: "Implement everything with fable
except 6, 8, 9, and 10". Built: 1 wheel weight and spin, 2 real solid axles, 3 ground that changes, 4 tyre width,
5 engine load, 7 water, 11 drag and gear weight. Declined, do not build unprompted: 6 transfer case binding, 8 taking
ABS and traction control off old rigs, 9 brake fade, 10 winch load and angle.

All of it is in `js/physics.js` and `js/world.js`; the check is `node tests/wheels-ground.mjs`
("Wheels, axles and ground checks passed.").

- **Wheels with weight and spin.** Each hub is its own mass (`wh.um`: tyre and wheel, plus a share of the axle on a
  solid end) between the tyre's spring (`wh.kt`, `TYRE_SAG`) and the strut. The body feels the strut, the ground feels
  the tyre. A spinning wheel has a flywheel (`wh.J`, plus the engine's reflected through gear and range, `J_MAX`), so
  it takes time to spin up, keeps turning when the throttle shuts and brings its speed back to the ground on landing.
- **Solid axles.** On a solid end the differential hangs from the two hubs (`this.axle`, `this.axDrop`, section 5b),
  not from the body. A suspension lift no longer raises it: only taller tyres (or portals) do. When it lands on a rock
  the axle carries weight and the tyres beside it go light. Independent ends keep the body-mounted point.
- **Ground that changes.** `World` keeps ruts on a sparse grid (`press`, `rutAt`, `fill`, `restore`; `RUT_CELL`).
  Soft ground is pressed into ruts that the next tyre runs in more easily (`RUT_KEEP`, `RUT_MAX`); a spinning tyre
  digs its own hole and it stays. Traction boards and the shovel fill the hole in. About half the smaller trail rocks
  are loose (`LOOSE_SHARE`, by weight under `LOOSE_KG`): a tyre or the belly can shove them (`World.shove`), and
  `Rocks.sync` redraws them. A restart of the trail puts everything back (`World.restore`).
- **Tyre width.** The contact is read on three rows across the tread (`this.tw`): `wh.patch` is how much of the
  width is on the ground, `wh.side` which edge. A tyre half on a ledge has less grip (`PATCH_MIN`), and an aired-down
  tyre wraps further over an edge (`TYRE_WRAP_AIR`).
- **Engine load.** Low range follows the engine's own curve (`js/gearbox.js`, `pull`). A clutch gearbox lugged at full
  load with the rig held still stalls (`STALL_T`, event `stall` with `why: "lug"`); automatics and electric rigs do
  not. Power falls with altitude on real trails (`AIR_H`, `this.thin` by induction: carburettor most, turbo little,
  electric none) and the screen says so once above about a tenth lost.
- **Water.** Tyres and the body below the floor float (`FLOOR_UP`), so a light rig in deep water loses grip and can
  drift; `World.flowAt` gives each creek pool a current from the fall of the ground along it (`FLOW_MIN`, `FLOW_MAX`),
  which pushes on what is under water (`CURRENT_K`).
- **Drag and weight.** Each rig has its own drag coefficient (`CD`, `CD_TYPE`) and frontal area from its size, and
  air thins with height. Every gear card has a weight and a place (`GEAR_LOAD`): a rooftop tent raises the centre of
  gravity, skid plates lower it, a winch moves weight forward.

Hard hits: a tyre pushes at most `TYRE_MAX` times its resting load, then folds and gives back only `TYRE_BACK` of
it; the hub then works into the bump stop as far as `HUB_OVER`, as the wheel always did here. A hard stop at the end
of the suspension's travel was tried and turned the arena's mound into a wall, and a tyre with no limit threw the
truck off the crushed cars, so leave these three alone without running `tests/arena.mjs`.

After this change the obstacle grades were resized with `FIX=1 node tools/rig-hero/obstacles-grade.mjs` (heights
only; 140 of 140 hold). The crawl limit moved by roughly a tenth, mostly because a beam axle's differential now
catches. The tool and the tests start every drive from untouched ground (`World.restore`): ruts and moved rocks left
by one test drive change the next.

`tests/arena.mjs` now takes the turning circle from distance travelled per radian on clear floor. Its old measure ran
a full circle into the row of cars, and where the truck hung up decided the number (on the old physics too).

Creek current is kept to wading speed (`FLOW_MAX` 1.3 m/s). At 2.4 m/s a grade 2 crossing that runs along its
creek (Bighorn Crossing) stopped the Wrangler and carried it into deep water.

Choices the owner has not confirmed: the drag coefficients (from memory of published figures, not looked up), the gear
weights, how many rocks are loose and how heavy, the stall rule, altitude loss by induction type, and the creek
current being worked out from the terrain rather than from real flow data.

Not done: the water does not look like it flows; ruts show only through the existing tyre track marks and the
lowered ground under the wheel, the terrain mesh itself is not re-shaped; nobody has driven it on a phone.
Measured and not chased: a Nordschleife lap by the test driver is 2% slower (859 s against 840 s) and brushes the
barriers more often (345 ticks against 119); cornering grip on flat tarmac is unchanged. The Grave Digger flies a
little higher off the mound than before.
Known and left alone: a rig with a roll cage parked across a slope past about 37 degrees is turned over by the cage
logic (it did the same before).

## Monster tyres that weigh what they weigh (hourly run 20, 2026-12-25)

A rig on the garage's 66s rolled over on almost anything rough, and a Jimny or a Willys went over at full lock on flat asphalt. Cause: a
66 in monster tyre on its wheel is about 290 kg, and the wheel physics already used that, but the rig as a whole gained only 9 kg an inch
(303 kg on a Wrangler, not the 1,000 it should) and its resistance to rolling was the body's alone. Half the rig was missing from the sum.
Now (`Vehicle.monster` only; every other tyre size is as it was, to the last digit): the set adds its real weight at axle height, which
also brings the centre of gravity down (Wrangler 1.15 to 1.09 m), and the tyres out at the corners count toward `Ix`, `Iy` and `Iz`.

| on 66s | before | after |
|---|---|---|
| Wrangler, six Playground obstacles, five lines each: made it / rolled over | 9 / 20 of 30 | 17 / 7 |
| Jimny, the same | 0 / 30 | 14 / 6 |
| Jimny, full lock at 25 mph on asphalt | rolls over | leans 4 degrees |
| Willys, full lock at 40 mph | rolls over | leans 4 degrees |
| Wrangler, a 30 cm bump under one side at 40 mph | leans 23 degrees | 7 |
| Wrangler, 0 to 60 | 6.0 s | 6.8 s |
| Jimny, 0 to 60 | 17 s | 26 s |

What still goes over goes over backwards, on ledges taller than a metre: a short wheelbase with that much low gearing does.

## Wheels that hopped on a smooth road (hourly run 21, 2026-12-25)

The wheel physics of PR 33 (a hub with its own weight on a springy tyre) left the low, stiff cars shaking their own wheels off the road. On
a smooth straight, one tyre or more was light or in the air 43 to 78% of the time on eight cars: 911 GT3 RS, Corvette ZR1X, RB1, Supra,
Tesla Roadster, DeLorean, DB5 and Cherry Bomb. No off-road rig did it. Cause: `TYRE_SOAK` hides small quick wheel movement from the spring and
the shock, so washboard does not reach the body. That was harmless while a wheel had no weight. With weight, the shock no longer saw the
hub's shaking, and the 40 ms lag fed it. Now the quick part of a hub's movement is damped directly (`HOP_ZETA`), above `HOP_FROM`
(7 m/s) only, so nothing done on an obstacle changes. Traction control on asphalt also cuts less while a tyre spins (`TC_BITE_ROAD`).

| Le Mans straight | before PR 33 | with it | now |
|---|---|---|---|
| 911 GT3 RS, 60 mph to 0 | 32.6 m | 52.8 m | 33.0 m |
| Corvette ZR1X, the same | 32.9 m | 57.4 m | 33.5 m |
| RB1, the same | 29.5 m | 52.8 m | 31.7 m |
| 911, full lock at 60 mph | 1.10 g | 0.51 g | 1.10 g |
| 911, 0 to 60 | 3.0 s | 3.6 s | 3.2 s |
| Wrangler, 0 to 60 | 4.8 s | 5.5 s | 5.3 s |

What is left in 0 to 60 is the wheels' and engine's own inertia, which PR 33 meant to add. `tests/road-grip.mjs` drives every rig and fails if
a tyre goes light. Ten rigs were also measured on a bump, washboard, gravel, sand, snow, mud and a 27 degree slope: PR 33 changed nothing
there for the worse.

## Full throttle in mud, sand and snow (hourly run 22, 2026-12-25)

The second half of the check on PR 33's physics. A physics step costs 0.07 to 0.18 ms (0.04 to 0.12 before), the
ruts kept are bounded, and handbrake turns are as they were. A Wrangler and a Jimny were then driven down all 23 trails
end to end on the physics before and after. Most trails came out even; some got better (Wrangler: the Rubicon 9 resets to 3) and some worse (Wrangler on Black Bear Pass 17 to 27, Jimny on the Rubicon 5 to 22).
Many of the new stops are inside graded obstacles, whose places and heights changed between the two as well, so those
counts do not compare the physics alone. Fourteen of the stops were driven again on both
physics, aired down in 4 low with both lockers in: half throttle gets through 12 of them (14 before PR 33) and full
throttle 9 (10 before), so it is mostly the throttle that stops a rig, and holes that stay in the ground make it a little worse.

Spinning tyres dig, and the terrain modes, which say they match the throttle to the ground, hardly did: Mud and Sand
allowed as much wheelspin as Auto, Slippery about half. Now the right mode for the ground holds the tread to 1.5 m/s
faster than the ground (`MODE_SPIN` in `js/physics.js`), on rigs that have traction control. 0.5 packed the tread with mud and 3
still dug in. Every other case is untouched: Auto, Rock, a mode on ground it is not made for, trail control.

`tests/terrain-modes.mjs`: full throttle through every stretch of mud, sand and snow on t9, t10, t21 and t25, three rigs:

| | Auto | right mode, before | right mode, now |
|---|---|---|---|
| Snow, of 177 | 128 | 144 | 157 |
| Mud, of 150 | 123 | 131 | 146 |

On sand the modes make little difference (tried on every trail: 214 of 225 before, 216 now). The coach's hints now name the
mode when tyres are digging, and if that is not to be had say to back up and come again on half throttle.

## Hints that get you out (`js/coach.js`; hourly run 23, 2026-12-25)

The hints a stuck rig gets ("Dig the tyres out", "Lock the rear axle") had never been followed to see whether they work. `tests/coach.mjs`
does: a made-up player who knows nothing follows the middle of the trail with the gas held flat to 10 mph, touches no switch,
and when stuck does exactly what the hint says, a second and a half after it shows. All 23 trails, default gear:

| | Wrangler before | now | Jimny before | now |
|---|---|---|---|---|
| Stuck at | 1,198 places | 638 | 1,193 | 655 |
| Not out after following the hints | 62 | 8 | 69 | 5 |
| Took over 30 s | 226 | 47 | 282 | 62 |
| Time at a place | 21 s | 14 s | 24 s | 15 s |
| On its side | 27 | 26 | 29 | 27 |

- Nearly every failure was the same: on soft ground the boards and the shovel came first, full throttle dug the tyres straight back in, and the
  player was told to dig again, for ever. The terrain mode and airing down were never reached. Now what is free and lasting comes
  first (terrain mode, then air), the boards and the shovel are called once each at a place, then 4 low and the lockers.
- The coach remembers what it has said at this spot and forgets it 8 m on. It also notices a rig that slews about on one spot
  without standing still; before, that one got no hint at all.
- The order is in `advise()`. `COACH=<file> node tests/coach.mjs <rig> <trails>` tries another one; `V=1` lists every place.
- Found on the way: the first picture can carry a time from before `start()` ran, so the game's clock began behind and the rig stood
  dead on the gas until it caught up (0.6 s on the slow test machine; not measured on a phone). Time can no longer run backwards (`Game._frame`).

## Hairpins (hourly run 24, 2026-12-25)

The made-up player of `tests/coach.mjs` went off the edge at the same switchbacks on Black Bear Pass in every rig. All 126 hairpins on the 23 trails were then
driven with a Wrangler, a Jimny and an F-150 Raptor R. Unlocked in 4H, 37, 26 and 45 were not made cleanly; with both lockers in, 123 or 124.

- **Turn assist did next to nothing.** It let go whenever the pedal was off, so at 1.5 m/s the Wrangler's circle went from 10.2 m to 10.1. It now holds on for
  0.6 s between dabs (`PIVOT_HOLD`) and the tail steps out further (`PIVOT_TAIL`): 7.0 m, Jimny 7.5 to 4.8, Raptor R 13.2 to 9.0, about a third less.
  Fox News gives Ford's system about 40 percent.
- **Down a steep grade in low range the wheel did nothing.** Engine braking could take all the grip the tyres had: on a 25% grade, dabbing the pedal at full
  lock, the Wrangler had turned 2 degrees after 6 seconds. With the wheel held over on even ground (`held`), it leaves half the grip for turning (`EB_TURN`): 57 degrees in
  8 m. Driving straight, up on rocks and in every short correction it is as before.
- **A hint before each hairpin** (`hairpins()` and `beforeBend()` in `js/coach.js`): unlock, if a locker is in; otherwise, for a bend tight for this rig, turn assist, or
  for a switchback too sharp to make in one go, swing wide or back up. Those two at most four times a drive. With the lockers left in the test driver makes 0 or 1 of 47 on
  three trails; doing what the hint says, about 30. The rest are the switchbacks that turn 90 degrees in 4 m, which take a three-point turn in life too.
- **The circle with the lockers in** (hourly run 32). It was 43 m for a Wrangler with both in, 10 m open. The scrub (`LOCK_SCRUB`) now gives way by `SCRUB_HELD` (0.9)
  once the wheel is held hard over (`this.held`), and only within `SCRUB_TILT` of level: past 10 degrees of lean or climb nothing has changed, because there a locked rig
  holds its line by the same force. Without that tilt limit 11 of 140 obstacles moved off their grade; with it 4, which were resized.

  | circle, m | open | rear | front | both |
  |---|---|---|---|---|
  | Wrangler, before | 10.2 | 14.5 | 36.4 | 42.6 |
  | Wrangler, now | 10.2 | 12.8 | 14.8 | 19.4 |
  | Jimny, now | 7.5 | 9.6 | 11.3 | 15.8 |
  | Raptor R, now | 13.2 | 16.3 | 19.2 | 24.9 |

  A hairpin still wants the lockers out: with both left in the test driver makes none of 25 on Black Bear Pass, as before.
- Check: `node tests/hairpins.mjs`.

## A convoy rig that keeps up (`js/convoy.js`; hourly run 25, 2026-12-25)

The computer's convoy rig had no test. `tests/convoy.mjs` runs it with the game's own code beside the test driver, following and leading, and counts what a player
would mind: it is set back near you (on its side, or left behind), or it stands in your way for 20 seconds. All 23 trails, a stock Bronco behind and ahead of a Wrangler, 557 km:

| | before | now |
|---|---|---|
| set back near you | 57 | 29 |
| of those, on its side | 14 | 3 |
| in your way for 20 s | 108 | 18 |
| set back after you went over an edge yourself | 24 | 34 |

A Jimny on the four hardest trails (101 km): 19 to 11 set back, 57 to 4 in your way.

- **Stuck**, it now does what the hints call (`Coach` in `js/coach.js`), one thing at a time: terrain mode, air, low range, lockers, sway bar, digging, its winch, another line. Its winch line
  is drawn (`line2` in `js/game.js`). After 16 tries at one place it is set back near you. The lockers come out again once it is past: before, it kept them in and ran wide at bends.
- **It makes room** (`_makeWay`): back up or turn round towards it and it backs up the way it came. Backing up 15 m for another go at a ledge, you were stopped by its bumper after 7 m on two of three places;
  now there are 5 m between the two.
- **Bends** (`_bendSpeed`, `_look`): it slows ahead of a bend, aims nearer in a tight one, and uses turn assist. **Shelf roads** (`_shelf`): it keeps off the side where the ground falls away.
- **You go over a drop**: following, it stays at the top (`_drop`) and carries on by the road once you are back on it (`_byRoad`); leading, it waits. Off the map over drivable ground it follows as before.
- **Leading round a hairpin** it stopped with its full gap of trail ahead but a few metres from you in a straight line, and neither could move. The straight line now counts too.
- Left over: Black Bear Pass and the last 5 km of t3, where it slides off the leaning road, are 16 of the 29. The test's own driver falls off Black Bear Pass about 20 times.

## Shelf roads (`meta.shelf`, `World._shelfTile`; hourly run 26, 2026-12-25)
The survey's 1 m grid rounds the edges of a road cut into a mountainside, so a 3 m road came out about 2 m wide, less than the
track of a full size truck. `tools/rig-hero/shelves.mjs` finds those stretches and writes them into the trail file as `shelf`;
as the ground loads, `js/world.js` presses a 3.2 m level bench into it, blended out within 7 m. The line's own rise and fall is
the surveyed one. Left alone: slickrock, water, paved ground, and 24 m either side of a named obstacle (10 m moved the grades
of Dynamite Boulder Field and Coyote Tilt). 11.2 km on 16 trails (Black Bear Pass since run 27). Rerun it after a re-bake or after an obstacle moves.

| 15 trails, before and after | before | after |
| --- | --- | --- |
| Shelf stretches driven one by one by a simple driver (376, three rigs): over the edge or on its side | 77 | 31 |
| 21 convoy drives on Holy Cross, t22, t7 and t3: your Back to trail | 52 | 33 |
| The same drives: the convoy rig set back | 32 | 27 |

Stretches where that driver just stops are about the same for the two bigger rigs (77 both times) and fewer for the Jimny (48 to 33).
Check: `node tests/shelves.mjs`.

Tried and left out:
- Black Bear Pass (t9), until run 27 (next section). Your own resets fell there too (106 to 70 over five drives), but the convoy rig following in a Bronco was
  left behind or tipped 13 times instead of 4, and `tests/convoy.mjs` failed. Having the convoy rig winch itself
  back to the road did not help (100 set backs without, 105 with, over 27 drives).
- Moving the trail line onto the turning pad at 113 switchbacks, which the mapped line cuts inside of. It took losses there from 187
  to 165 of 756 tries, but every mark further along shifts, and about 1 in 12
  obstacle grades flipped (why: see run 28, "Why obstacle grades flipped"). The obstacles themselves had not changed. The grades need a steadier test first. Note for whoever tries: distance
  along the line is added up in 32 bits, which drifts 0.2 m over 20 km, so a tool must add it up the same way.

## The convoy rig minds the edge (`Convoy._drift`; hourly run 27, 2026-12-25)
It steered at a point about 6 m ahead on your track, which cuts the inside of a bend, and on a shelf road the inside can be the
drop. On Black Bear Pass at 404 to 420 m it drifted from 0.3 to 2.6 m off the line with the wheel nearly straight, then slid down.
Now, where the ground beside the road falls more than 0.7 m within 4 m on the side it has drifted to, it steers back from 0.4 m off
the middle (`EDGE_FREE`, `EDGE_STEER`) and slows past 1 m. With that, Black Bear Pass gets the one lane bench too.

| Bronco, Wrangler, Jimny, each following and leading | before | after |
| --- | --- | --- |
| Black Bear Pass, 6 drives: convoy rig set back, counting after you went over the edge | 89 | 57 |
| The same drives: your Back to trail | 121 | 93 |
| t10, t22, t7 and t3, 24 drives: convoy rig set back | 35 | 13 |

`tests/convoy.mjs`: 7 set back in 101 km (10 before). Still open on Black Bear Pass: switchbacks and snow (near 1700, 7100, 10790,
10950 and 12690 m), where the line cuts inside the turning pad.

## Why obstacle grades flipped, and the ratings made true (hourly run 28; the owner said yes 2026-12-25 13:21 Denver)
Run 26 put it down to test drives starting 2 mm off. That was wrong. The obstacles, ground and line were identical; the faults are
in the test driver (`tests/driver.mjs`):
- It judged the ground once per metre along the line, counted from the trailhead, so a ledge face could fall between two looks.
  Moving the line anywhere earlier on the trail moved the looks. Fix: three looks per metre, keeping the worst.
- With tyres spinning it eases to exactly 0.3 throttle, but only counted itself stuck above 0.3. It could sit spinning for two
  minutes without locking the front or trying again, and that counted as "stops 35s". Fix: stuck counts from 0.2.
With both fixed, 9 of the 10 fives checked go on locked 35s in at least one of six starts, and 36 of 84 obstacles on 9 trails are
easier than their rating. The ratings were made true by height alone: 51 of 140 obstacles taller, 9 lower, by a tenth in the
middle. 20 ratings changed (five up, fifteen down), 10 obstacles are fives, and all 140 hold (`tests/obstacles.mjs`).
Shipped with it: `tools/rig-hero/hairpin-line.mjs` moves the trail's line onto the turning pad at 113 switchbacks, where the
mapped line cut across the inside. After a new bake the order is hairpin-line, shelves, obstacles-grade.

## Even pavement (`World._roadTile`, `World._evenTile`; hourly run 29, 2026-12-25)

Found by driving five rigs down the first 3.5 km of the Transfăgărășan at 0.4, 0.6 and 0.8 g in the bends: tyres went light
on a road that should be smooth, and cars left it in bends they have the grip for. Both causes were in the ground, not the rigs.

- **A jolt every 128 m.** `bake.py` evens the tread of coarse ground tile by tile with a blur that mirrors the ground at
  the tile's edge. On a slope that mirror is a crease, so the middle 5 m of the road got a step of up to 1.5 m times the
  grade wherever the line went from one tile to the next: up to 27 cm on the Nordschleife (32 over 10 cm), 14 cm at Monaco,
  13 cm on the Transfăgărășan (40), 31 cm on Dickey Bell Trail (25 of its 49 edges). Trails with lidar never had it.
- **Steps of 2 cm.** Heights are stored in 2 cm steps, 1 m apart: a washboard under a stiff tyre at 40 mph.
- `_roadTile` lays a track's road on its line's own profile (`paved.y`, evened within its rounding) as far as 1 m past the
  edges. `_evenTile` finds the evenest ground that would have been stored as the same numbers (never more than 1 cm off),
  on every paved place, the cities too. About 3 ms a tile, inside the loader's time slices. Trails are not touched.
- `tools/rig-hero/seam-fix.py` takes the same jolts out of a baked trail; run once, on t24 (12 m either side of an
  obstacle left alone, and all three still hold their grade). `bake.py` itself was mended on 2026-12-26
  (run 40): it carries the ground on at its own slope past the tile's edge before the blur, so a new bake should not need this tool.
  Tried on made-up ground only (steps of 13 to 113 cm between tiles, now 0); check the first real bake with `tests/smooth-road.mjs`.

| | before | now |
|---|---|---|
| Tile edges with a jolt over 10 cm, four tracks | 74 | 0 |
| Same, Dickey Bell Trail | 25 | 3 |
| Two tyres light, 911 at 0.8 g, Transfăgărășan / Nordschleife | 3.2% / 4.8% | 0% / 0% |
| Off the road, 911 / Supra at 0.8 g, Transfăgărășan | 4.7% / 4.4% | 0% / 0% |
| Test lap of the Nordschleife, barrier touches | 211 | 45 |

A stock Wrangler or Bronco still runs wide on the Transfăgărășan when asked for 0.6 g: that is the loose steering, as wanted.
Check: `node tests/smooth-road.mjs`.

## The convoy rig does not roll back (`js/convoy.js`; 2026-12-25)

A trace of the convoy rig going over the edge at a Black Bear Pass switchback (10,790 m) showed it had not driven off: it ran
its nose up the bank, lost way, and rolled backwards across the pad and over the drop with its foot lightly on the gas. Now, rolling
back at over 0.3 m/s when it means to go on, it brakes to a stop first and then pulls away with at least 65% pedal for 1.5 s.
Eight drives of the pass (four rigs, following and leading): set back 41 times before, 22 now; after you went over the edge
yourself 44 before, 37 now. The new obstacle heights were not the cause: 28 set backs with them, 26 without (three rigs).

## Regear and suspension setups (owner, 2026-12-25: "not overly complicated ... realistic and fun")

Two rows in the Garage under Lift, no sliders. Data and helpers: `js/tuning.js`. Check: `node client/games/rig-hero/tests/tuning.mjs`
("Tuning check passed.").

**Regear.** Each rig that burns fuel has a row of real ring-and-pinion ratios (`AXLE`), the factory one marked stock. A
build carries its pick as the gear id `axle-<ratio>` (saved per rig as `fit.axle`).
- What it does (`physics.js`, `gearingOf`): the push at the tyres in every gear scales with ratio / factory ratio, and the
  engine's speed at a road speed scales with `gearing` = that times factory tyre / fitted tyre. So every gear tops out
  sooner on deep gears and later on tall ones or big tyres, low range's top speed moves the same way, and a rig whose top
  gear runs out of revs loses top speed (the track cars; a truck with overdrives mostly just revs higher).
- Big tyres on factory gears were already weaker at the tyre (force over radius). They now also sit lower in the revs, so
  a weak engine is properly lazy: the Land Cruiser 80 takes 3.7 s to 30 mph on its own tyres, 4.6 s on 40s, 3.8 s on 40s
  with the matched 5.29s.
- "Matched" is the ratio on offer nearest factory ratio x fitted tyre / factory tyre. It is ringed when it is not the one
  fitted, and the row's line says whether the gears are tall, matched or deep for the tyres.
- The line also gives the crawl ratio (first gear x low range x axle; the Low Range Kit card's deeper low range counts; that card is Mud, Steel, and Glory's Re-Gear Kit, id `re-gear-kit`,
  renamed in this game on the owner's pick, 2026-12-25, so it is not taken for this row)
  and the revs at 60 mph in top gear by the usual formula (mph x axle x top gear x 336 / tyre diameter). Bronco Raptor
  comes out at Ford's 67.8:1 and Ranger Raptor at Ford's 61.59:1.
- Monster tyres (66s) on a rig not built for them come with their own gearing, so they count as 40s for gearing.
- Electric drive (as the build is powered now, so a swap counts) has nothing to regear: the row is greyed.
- A stock build has `gearing` 1 and drives exactly as before: `tests/obstacles.mjs t34` prints the same file before and after.

Where the ratios come from. Fetched 2026-12-25: 4Runner 3.58 (Toyota source book), GX 550 3.307 (Lexus specification
sheet), Jimny 4.09 manual / 4.30 automatic and the kei Jimny's 3.818 / 5.375 (bigjimny.com differential table), Grenadier
4.56 and 4.88 sets (Agile Offroad). Ford's sheets (already in `rigs.js`): Ranger Raptor 4.27, F-150 Raptor R 4.10. From
memory, not fetched: Wrangler 392 Xtreme Recon 4.56 and the Dana 44 sets, Bronco Raptor 4.70, Willys 4.88, FJ40 4.11,
K5, Defender Td5 3.54, Land Cruiser 80 4.10, Humvee (differential x 1.92 hubs), Grenadier factory 4.1, Supra, DB5, Beetle
transaxle. Rows marked `est` (G 63, OCTA, Tumbler, Unimog, DeLorean, the rally and track cars, Cherry Bomb, Grave Digger's
steps) are a plausible final drive with steps either side: no real catalogue was found or looked for.
Known mismatch: the 4Runner's first gear in `gearbox.js` is 4.596 and Toyota's book says 4.41, so its crawl ratio reads
about 4% high.

**Suspension.** One of three setups (`SETUPS`), carried as `susp-crawl` or `susp-fast`; All-round is the rig as it was.

| | springs | dampers | bars | solid axle tilt | solid axle reach | steering feel |
|---|---|---|---|---|---|---|
| Crawl | 0.76 | 0.9 | 0.6 | 0.75 | 1.25 | -0.08 |
| Fast | 1.25 | 1.4 | 1.6 | 1.15 | 0.92 | +0.1 |

Ride height does not move: a softer spring is wound further at rest (`cs`), so it has more droop and less bump travel, and
a firmer one the other way. Measured on the Wrangler (Crawl / All-round / Fast): RTI 770 / 700 / 560, with the sway bar
connected 720 / 550 / 390; lean in a 45 mph corner 9.2 / 5.5 / 3.9 degrees; bump-stop hits over a run of 22 cm whoops at
34 mph 950 / 336 / 0. The Articulation row and the Crawl Index follow, since both come from the driving model.
The numbers are this thread's, tuned by those measurements; nobody has driven them on a phone yet. Time in the air over
whoops is about the same on all three: what Fast buys is not bottoming and not leaning.

**Stock capability** leaves both alone (owner, 2026-12-25: it "should not interfere with gear or mods, it's more so for
the in game off road equipment, awd vs rwd cars etc"). The first build locked them and greyed the rows; that is gone.
Every other use of the stock kit was checked and is a driver control (ranges, lockers, sway bar, turn assist, trail
control, terrain modes, traction control): no gear card or mod reads it. `tests/tuning.mjs` holds that with a build
carrying twelve mods, with and without the switch.

## Racing (`js/race.js`, `js/race-core.js`, `js/race-driver.js`; owner, 2026-12-25)

Asked for (the field has since grown, see "A full grid" below): a race mode against one to three computer drivers or friends, three levels for all the computer drivers
together, rivals that drive every obstacle and can only be put back on the trail, the player's usual keys (skip, map)
left alone, and a rig with its own gear cards and mods for each rival and for the convoy rig.

- **Setting it up.** Home, Race: how many rivals, the level, the length, and a card for each rival with "Change rig and
  setup". That opens the ordinary Garage pointed at the rival's build (`app._editOn`: the save is swapped for a stand-in
  whose rig, gear and fit are the rival's, so every Garage control works unchanged and new ones come for free). The
  convoy rig gets the same through "Gear and mods" beside its picker (`save.convoyBuild`; without one it carries the
  player's gear cards, as before). Races are kept off the drag strip, the arena and the Playground.
- **The race.** `Race` lines the rigs up two abreast at the trailhead (player front left), holds everyone on the brakes
  through three lights (the lights wait for the ground under every rig), then runs each rival's own `Vehicle` in the
  game's physics steps. Rigs that touch push each other apart (`shove`); there is no damage. The finish is a gate: the
  end of the trail, or for Short and Medium just past the first or third obstacle (a mile or three where there are
  none), `raceEnd`. The clock line shows the place and the distance left, rivals are dots on the progress bar.
- **Back to trail in a race** costs only the ground lost (`RESET_HOLD` was 10 seconds standing still; the owner asked
  for it to go, 2026-12-25, so it is 0; a third call at the same spot still sets the rig down past it and holds it for
  `SPOT_HOLD` 25) for the player and the computer alike, in place of the 30 seconds on the
  clock. A rival is put back when it is on its side, far off the trail, or has made no ground for `GIVE_UP` seconds (45; `giveUp` in `LEVELS` makes it 32 for Medium and 20 for Hard, so a Hard that an obstacle beats does not lose to a Medium that got lucky).
  The player's Skip still works; a skipped race is shown as not counted and leaves no best. Change rig is off.
- **The driver** (`RaceDriver`) reads the ground across the trail and picks a line like the test driver, then sets its
  pace from a braking profile over the bends, crests, drops and obstacles ahead. `LEVELS` holds everything that differs
  between Easy, Medium and Hard: how much of the grip and braking it uses, its top speed, how long it takes to react
  and to sort itself out when stuck, and whether it sets the rig up (low range, lockers, sway bar, pressure) before the
  rough parts. All levels air down on soft ground and hold the wheelspin. It uses nitrous on Hard when the rig carries
  it; it never uses the winch, boards or shovel. It goes round a slower rig where the ground beside it is fit to drive
  on, commits once alongside, and shoulders past one that has stopped.
- **Getting past another rig on a trail (2026-12-25, second pass).** Rigs push each other apart at their real width
  (`shove`: a line down the middle of each with its half width round it). Before, each was a circle as wide as it is
  long, so two rigs side by side were shoved 5 m apart and the one passing went off the trail; that was why Hard got
  stuck behind slower rigs. The driver now plans its line round a slower rig ahead (`_blocks` in `plan`: the rig is a
  cost on the line, so any ground beside it that will take the rig is used). A computer rig with a quicker one on its
  tail for a second or two moves over and eases off (`_yield`); Hard does that only for another computer rig, never for
  the player. On a shelf road (`_shelf`: the ground beside the trail falling away) the line keeps off the drop and the
  pace comes down, and ground that tilts to one side caps the pace ("camber"). Paved roads use `_lanes` (hourly run).
- **With friends.** In a room the HUD has a Race key. Any driver presses it, everyone is asked ("Keeping friends together"), and the `race` event
  carries the finish and who is in it so every screen agrees, and `racedone` carries each time. Humans only: no computer rivals in a room.
- **Checks.** `node tests/race.mjs [trails]` (no browser): each level finishes, Hard is quicker than Medium is quicker
  than Easy by a clear margin, and Hard wins from the back of a mixed grid. `node tests/race-ui.mjs`: the screens and
  a whole race on phone sizes ("Race screens check passed."). `node tests/race-online.mjs`: two browsers in a room
  ("Online race check passed."). Run `tests/race.mjs` after any physics change: on a short race Medium should take
  about 1.25 times Hard's time and Easy about 1.75 times.
- Not confirmed by the owner: the three lengths, the hold times, no rig swap in a race, humans only online, and how
  hard each level feels to a person (tuned against the computer's own times only).

### How hard the levels are (owner, 2026-12-28: "medium is brutal ... they're not just all super optimized to do everything perfect")

What was found: the drag strip had no levels, its driver left 0.16 to 0.46 s after the green and then drove without a fault; in the derby an
ordinary person came 3.6th, 3.4th and 3.1st of five on Easy, Medium and Hard, so the three were one level. Now the levels differ in the
mistakes the driver makes, and the rig is the same:

- **Drag strip** (`DRAG_LEVELS`): reaction, how fast the foot goes down, changing up early or on the limiter, a breath off the gas for each
  change, now and then too much wheelspin. Only Hard uses launch control, and not every time.
- **Derby** (`DERBY_LEVELS`): how old what it sees is, whether it leads its target, goes for the engine end, uses its tail once the nose is
  gone, sees the wall coming, loses its nerve, sits dazed after a hit, how it aims a turret, and how much it is after you.
- **Races** (`LEVELS`): bends misread (`judge`, the same bend the same way for one driver), late back on the gas, slow gear changes, a slow start,
  drifting about on a road, coming to an obstacle without having set the rig up. Never an easing off along a straight. Kid controls
  borrow this driver with a level of their own that has none of these numbers, so nothing changes there.

`tests/levels.mjs` measures them against `tests/person.mjs`, an ordinary person made up from guesses (a thumb 0.28 s behind, 0.42 s at
the lights, straight at the nearest rig). If the owner's own times say otherwise, change that first and the levels after it.

| the person | Easy | Medium | Hard |
|---|---|---|---|
| wins the quarter mile, same rig | 100% | 64% | 7% |
| derby, four rivals: average place, first or second | 2.1, 75% | 2.4, 50% | 3.8, 13% |
| short races: the rival's time against theirs | 34 to 46% slower | 1 to 4% slower | 10 to 23% quicker |

### Passing on a road (hourly run 33, 2026-12-25)

A Hard rival starting behind slower rigs lost a third of its time on paved roads. Four causes, all in `js/race-driver.js`, all on paved roads only:

- **Low range for the whole race.** Held up at the start it counted as stuck and went into 4L, and it only came out below 4 m/s, which on
  an open road was never: 33 mph to the finish. It now shifts up on the move, and being held behind another rig is not being stuck.
- **The last rig in the list decided.** Each rig ahead was looked at in turn and overruled the side chosen for the one before. `_lanes()`
  takes the place of `_traffic()`: four times a second it scores the lanes across the road, half a metre apart, by how fast the rigs in
  them and the bends ahead would let it go, and takes the best.
- **A lane change was taken for running wide**, which cuts the grip it trusts for the rest of the race. It is now measured against a lane
  that moves over at 2.5 m/s (`LANE_RATE`).
- **With a clear road it overcooked bends** on Pikes Peak and the Transfăgărășan. All levels plan bends on 12% less grip (`ROAD_GRIP`); alone that
  costs a Wrangler at most 1 s in 90, and nobody was set back in the twelve races below.

| time Hard loses in traffic, short race, 3 rigs / 4 rigs | before | now |
|---|---|---|
| Nordschleife, Wrangler | 15 / 64% | 5 / 22% |
| Monaco, Wrangler | 11 / 53% | 2 / 6% |
| Transfăgărășan, Wrangler | 23 / 60% | 3 / 16% |
| Pikes Peak, Wrangler | 15 / 59% | 3 / 8% |
| Pikes Peak, 911 | 18 / 69% | 6 / 6% |
| Le Mans, 911 | 12 / 21% | none / 21% |
| races won, of 12 | 4 | 12 |

What is left is the first 200 m, where three rigs side by side fill the road.

### A full grid, and rivals with a character (`js/rivals.js`, `js/rival-far.js`; owner, 2026-12-31)

Asked for: "a full grid: 12 cars on the computer and about 8 on phones, instead of 4" and "rivals with personality: named drivers
who block, dive in late or crack under pressure, and who remember if you wrecked them".

- **How many.** `MAX_RIVALS` 11, `POCKET_RIVALS` 7 (a touch screen), `SPLIT_RIVALS` 5 (two drivers on one screen). A save from before
  starts at the full grid once (`race.grid`). Up to three rivals you start at the front as before, above that in the middle
  (`yourSlot`), and a big grid stands far enough up the road that the sign over the trailhead is behind you (`gridSlot`).
- **Who.** `DRIVERS`: eleven invented people with a colour (their rig's paint, but not on a rig known by its own: `OWN_PAINT`), a few
  lines, and numbers for `block`, `dive`, `nerve`, `grudge` and `pace` (3% either way). `save.race.cars[k].who` says who sits in
  which rig; Swap driver on a card changes it. Off-road mix, Sports cars and All like mine set every rival's rig at once.
- **How it shows.** A `Temper` beside each `RaceDriver` moves its lane (`lane`), its brakes (`late`) and its foot (`gas`); without one
  a driver is as it was (Kid controls, the strip, `tests/race.mjs`). Blocking is one move at a time, never across a rig that is alongside.
  A dive is the inside of a bend with the brakes 10 to 26% late. A mistake comes after 4 to 20 s with a rig on its tail (`nerve`, longer on
  Hard): wide and off the gas on a road, over to one side on a trail. In a city and off the road there is no diving or leaning.
  Levels set how much of it there is (`LV`), never more speed.
- **A grudge.** `Race._met` decides whose doing a hit was (from behind, or the one moving across); going off within 5 s of it is a wreck
  (`_wreck`). An angry driver always covers you, goes for your inside and leans on your doors on a straight below 85 mph, a second at a
  time. `save.rivals` keeps grudge, wrecks and who beat whom; a grudge halves with every race you leave that driver alone. Leaving a
  race early does not wipe it. What they say follows the Announcements switch.
- **Queues.** In a field of more than four (`crowd`), a rig leaves room behind one that is stopped on an obstacle, and waiting there is not being stuck. One that is
  put back with somebody standing behind it is set down past the spot and held, as after three tries. Over the line, a rig is taken off the
  road after 4 s so that the next can finish.
- **What it costs.** A full model is about 75 to 120 drawing calls with its shadow, one from `FarRig` about 11: its body packed into a few pieces of 7,000 to
  25,000 triangles. The nearest 5 within 55 m wear the full one (2 within 28 m on a phone); what is not shown is out of the scene. Driving eleven takes 2 to 3 ms a step here. Eight rigs on a phone hold
  220 MB of graphics memory on t17, four held 218; the page's own arrays went from 90 to 111 MB.
- **Checks.** `node tests/race-grid.mjs [trails]` (whole fields, then who blocks, cracks and pays back; `""` for only the second part,
  `ONLY=1` for only the first), `tests/race-ui.mjs`, `tests/split-modes.mjs race`, `RACE=t17 GRID=7 node tests/memory.mjs`.
- Not done or not known: never tried on a real phone. On a narrow trail the last of twelve takes about twice as long as the first. Rivals do not hold grudges against each other. Online races are people only.

## Steering in soft ground without the gas (hourly run 34, 2026-12-25)
Snow, sand, mud and water hold a rig back because the tire has to push them out of its way. That push lands on the
tire's face, not on its tread, so it slows the rig without using up grip. The game had been taking it out of the grip
(`fxw` in `js/physics.js`), and with the gas off nothing cancelled it: the front tires had nothing left to steer with.
Now the side grip is worked out from what the tread itself is doing (`plough`, `tread`). It only ever gives grip back,
and the speed a rig loses, its traction and its stopping distances are worked out as before.

Heading turned in 1.5 s at 35 mph, on the gas / coasting / braking, in degrees:

| | before | after |
|---|---|---|
| Wrangler, snow | 14 / 12 / 8 | 14 / 16 / 15 |
| Wrangler, mud | 11 / 0 / 0 | 11 / 13 / 13 |
| Hummer EV, snow | 13 / 1 / 1 | 13 / 14 / 14 |

The handbrake slides the tail 23 to 45 degrees on snow (it was 2 on the Hummer EV). `tests/terrain-modes.mjs` checks it.

## Letting go of the wheel (hourly run 35, 2026-12-25)
Two things made a rig at speed feel as if it answered late, both in `js/physics.js`:

- The weave damping turns the rig as fast as its path is bending. When the driver straightens the wheel the path is
  still bending, so the damping held the turn on. It now lets go by how much less turn the wheel asks for than the path
  has (`WEAVE_BACK`). In a long bend, where the wheel still asks for the turn, it works as before.
- On loose ground the lock at speed went well past the slip the tyres can use, so half the thumb's travel gave the whole
  turn and the rest only wound the wheel up. The extra lock is now 0.08 rad instead of 0.15 (`STEER_SLIP`). The most a
  rig turns is the same. Pavement keeps its lock.

Both fade in from 22 to 34 mph (`FAST`), so obstacles, driven slower, are as they were graded.

Full lock let go, seconds until the turn is two thirds gone:

| | pavement 60 mph | gravel 50 mph | snow 40 mph |
|---|---|---|---|
| Wrangler, before | 0.70 | 1.08 | 0.78 |
| Wrangler, after | 0.6 | 0.6 | 0.6 |

`node tests/release.mjs` checks every vehicle.

## The convoy rig on a road (`_road` in `js/convoy.js`; hourly run 36, 2026-12-25)

The convoy driver was written for trails: it never went over 20 mph and crawled for every bend. On the circuits, mountain roads and city streets it was left behind
and set back near you every 200 to 300 m. On a road it now drives like traffic (`_onRoad`: on the paved route, or two tires on tarmac anywhere on a paved map or the
Playground). On trails nothing changed. A Wrangler driven by the Medium racer for 3 km, a stock Bronco behind it (`>60 m`: share of the time):

| | your pace | average gap, >60 m, set back: before | now |
|---|---|---|---|
| Transfăgărășan | 37 mph | 61 to 74 m, 48 to 64%, 14 times | 25 m, 0%, never |
| Pikes Peak | 33 mph | the same range, 13 | 22 m, 0%, never |
| Monaco | 35 mph | 12 | 27 m, 1%, never |
| Nürburgring | 42 mph | 16 | 26 m, 0%, never |
| Salt Lake City | 47 mph | 15 | 32 m, 0%, never |
| Boston | 25 mph | 11 | 33 m, 5%, never |

- Pace: yours, plus up to 14 m/s while it has ground to make up. The gap is 11 m and 0.7 s (`HEADWAY`). It can always stop short of you: brake hard from 60 mph and there are 7 m between the bumpers.
- Bends: read from your own tracks (from the road when leading) as far ahead as it takes to brake for them, with 60% of the tires' grip and of the pull that lifts a wheel. After running wide it counts on less grip
  for a while (`trust`). Where your line put a wheel over the edge, its own stays on the road.
- City traffic that comes between you and it: it slows for that car and stops short of it.
- Left behind anyway (a stock Bronco after a 911 driven hard: 3 times in 3 km), it is set down already rolling at your pace, and the distance that counts as left behind grows with your speed.
- Leading works over the start line of a circuit; it was set back there every lap.
- Not good yet: a stock FJ40 sent ahead up the Transfăgărășan has too little power to stay ahead of a Wrangler; Grave Digger puts a wheel off the road there about 3 s in 3 minutes.
- Check: `node tests/convoy.mjs` ends with roads, a hard stop, a city car in the way and the start line.


## Road, track and rally physics (`js/road.js`, `js/physics.js`, 2026-12-25)

The owner asked what the driving model had neglected on pavement, on a track and on a rally stage, and picked from the
list. The rule for all of it: nothing changes at a crawl. Each effect is scaled by `fastK` (0 below 8 m/s, 1
from 14 m/s: `ROAD`, 18 to 31 mph), or works only on pavement, or only on the road cars, so the obstacles are graded on
the rig they always were. `ROAD` is deliberately above the road manners' own fade (`AID_FROM` 4 to `AID_FULL` 10 m/s):
with the new effects on that lower fade, three of the 140 obstacle grades moved (load sensitivity and the per-rig
brakes reach a rig running at an obstacle at 10 to 20 mph), so after any change here run `tests/obstacles.mjs` on
every trail. Check: `node tests/track.mjs` ("Track physics check passed."), which
prints what each rig does and fails if it leaves its band (`node tests/track.mjs corner|stop|upset|drift|launch|cars`
for one part; `cars` times the road cars against the real ones, whose figures were written from memory, not looked up).

- **Traction control** (Settings and the pause menu, key 4; also a gear key on the drag strip and the circuits): On, Sport, Off (`veh.aidMode` 0, 1, 2; kept in `settings.aids`). On is as
  before. Sport lets the driven tyres turn about 5 mph faster than the road (`TC_SPORT`) and stability control waits for
  a real slide (`ESC_SPORT`). Off: no traction control and no stability control. Rollover control (`ROLL_CUT`) is not on
  the switch (the owner: "it should just stay on similar to ABS"). Anti-lock brakes are not
  on the switch. On pavement, On now bites harder the faster the tyres spin (`TC_BITE_MOST`): a 1,000 hp car spun its
  tyres for five seconds with the switch on.
- **A spinning tyre** at speed grips against the way its tread slides (`SPIN_SLIDE`): more spin, less side grip, and
  once the rig is sideways the same tyre pushes less and holds more. That is what lets a slide be held on the throttle.
  Before, a spinning tyre had no side grip at all.
- **Load sensitivity** (`LOAD_SENS`): a tyre loses 16% of its grip coefficient for each doubling of its load, and gains
  as it unloads, with `LOAD_EVEN` given back all round so the skidpad figures hold. Weight moved by a bend, the brakes
  or the throttle now costs grip, so height, track width and which axle carries the roll matter.
- **Loose ground** (`berm` in `js/surfaces.js`): a tyre sliding sideways on gravel, dirt, sand or snow piles the surface
  up against itself and grips up to a fifth more than one rolling straight; a locked one too (the handbrake). Sideways
  is the quick way round a gravel bend.
- **Brakes, each rig's own** (`BRAKE` in `js/road.js`): how hard they bite at the rig's own weight and tyre size, and
  the front axle's share. A bigger tyre is a longer lever against the same brake. The pedal is shaped so a plain press
  is the same 0.48 g in anything. At a crawl every rig keeps the strong brakes it had (a drum holds a parked rig).
  Hard braking in a bend takes a quarter of the cornering share (`ABS_SHARE`), so trail braking moves the tail.
  `veh.absOn` lights the ABS lamp in the tyre readout.
- **Downforce is load**: it presses on the body at the point that shares it between the axles as the wings do
  (`aeroF`), each corner carries its share on a stiff carrier (`AERO_GIVE`), thins with the air and falls in a wake.
  The lock at speed grows for tyres with more than 1.1 g (`STEER_G_MU`), which a winged car needs to use it.
- **All-wheel drive without a transfer case** (`SPLIT`): the Delta S4 sends 30:70 through a viscous centre, the ZR1X's
  front motor fills in up to a third. A transfer case in 4H or 4L is locked, as before: the axles turn together and each
  takes what its tyres hold. A rig built with rear-wheel drive now starts in 2H (`rearDrive`, `js/stock.js`).
- **Launch control** (in the same places, key 5; on by default, `settings.launchOff`). Brake and gas together at a standstill
  on firm level ground in high range: the engine sits where its torque peaks with its boost built, and when the brake
  comes off it gets exactly what the tyres can take until 67 mph. On a race grid the gas can be held through the
  lights. On the drag strip gas alone is a jumped start: the rig is put back on the line and the tree runs again
  (`again` in `js/drag.js`; online the one who jumped sends a `drag` event with a third number 1 and everyone's lights run again), so a launch there is brake and gas, brake off on the green. Off: the same two feet are a burnout (front brakes hold, rear tyres spin) and nothing helps the start.
  On rock, sand, mud and snow, in low range, on a slope or with trail control on, two feet do what they always did.
- **Drafting** (`draftOf`): within 45 m behind another rig above 40 mph, up to 38% less drag and 25% less downforce.
- **Rain on pavement** takes 15% of a treaded tyre's grip and 29% of a slick's, more in standing water at speed.
- **Top speed follows the engine**: a rig's `vmax` scales with the cube root of its power, so an engine swap is not
  held to the stock car's top speed. Wheelspin on pavement costs a fifth of the grip (`drop`, was 0.12).
- **The Supra** carries the built 2JZ (1,000 hp, 800 lb-ft, one big turbo) as its own engine, on the owner's word.
- `rearW` (rigs.js) puts a little more weight on the rear of the 911, ZR1X, DeLorean and buggy (52%; the real cars
  carry about 60%, which made them slow to come straight on loose ground in `tests/release.mjs`).
- **How the 911 GT3 RS turns** (`TURN` in `js/road.js`, 2027-01-02; the only rig with a row, the rest drive as before). The owner, after racing it up Pikes
  Peak: no turn-in against what you expect of that car, "either true neutral turn in or controlled oversteer", and later "it was just loosing traction like
  crazy". Two causes. The front tyres slipped further than the rear in any hard bend, more so the further the wheel was turned. And in the steep tight
  hairpins past 12 km the inside rear tyre lifts: a limited-slip differential can hand nothing across from a tyre with no load, and traction control counted
  the outer tyre's grip, so the inside one spun up 35 mph past the road on full gas while the car crawled. Now: softer bars, a little more front grip,
  quicker tyres, less wasted lock at speed, an electronic differential lock, and traction control that knows what the differential can pass on.

  | GT3 RS | before | now |
  |---|---|---|
  | front slipping more than the rear at 60 mph, 70% lock / full lock, aids On | 3.1 / 5.7 deg | 2.0 / 3.5 deg |
  | round in the first second from 60 mph, aids On | 27.7 deg | 30.4 deg |
  | full gas in a bend from 50 mph, Sport: tail out | 6 deg | 11 deg, and held there |
  | Pikes Peak 12 to 13.4 km, a simple driver, aids On: a wheel spinning / stability control at work | 5.9 / 16.3 s | 0.2 / 5.5 s |

  Softer bars and the extra front grip are left out with the aids Off: there a lift or a dab of brake in a bend brought the tail round 38 degrees. Off it
  still spins if floored in a bend. Checks: `node tests/track.mjs gt3`. Not driven by hand. Other quick rear-drive cars (Supra) spin the same inside tyre in
  those hairpins, and so does the ZR1X: give them a `lock` if the owner wants it.

- **Why every road car drove wrong, not only the GT3 RS** (`js/physics.js`, 2027-01-02; the owner: "I don't just want to fix that one car. We need to figure out
  why the driving characteristics were so off to start with"). All 35 wheeled rigs were measured the same way (steady bends at several amounts of lock, turn-in,
  power and lift in a bend, the Pikes Peak hairpins from 12 to 13.4 km, aids On, Sport and Off). Four faults were shared, and all four are fixed for every rig
  they touched. The GT3 RS's `TURN` row keeps only what is that car's character (`lock`, its own differential lock, is gone: every road differential does that now).

  1. **The wheels hopped on their tyres** (`HOP_HIGH`). What a tyre soaks up the shock never sees (`TYRE_SOAK`), and the damping that holds the hub itself
     (`HOP_ZETA`) woke 3 m/s later than the soak. Between 9 and 18 mph nothing held the hubs of a short stiff suspension: on flat pavement in a steady bend each
     tyre's load swung by 0.4 of its resting load at 11 mph and by 1.5 to 2 times it at 16, many times a second, in every low car (C10, Supra, Cherry Bomb, DB5,
     Roadster, DeLorean, RB1, GT3 RS, ZR1X) and in none of the trucks. It now wakes with the soak, for rigs with no low range only: trail rigs take runs at graded
     obstacles in high range, and 10 grades moved when it reached them. Check: `node tests/track.mjs hop`.
  2. **A bend took the drive away** (`ROAD_DIFF`, `TC_BRAKE`). An axle could pass on 2.7 times what its lighter tyre held, and a car's own limited-slip
     differential only worked with one side on grass or snow. Out of a hairpin the inside tyre is light, so the power went into spinning it; traction control counted
     the grip of both tyres and did not brake the spinning one. Now, on pavement in high range (above trail pace elsewhere): a limited-slip differential hands
     the gripping tyre 2.8 times the other's drive plus a preload, traction control's brake does the same for cars without one (aids On and Sport), the engine is held
     to what the differentials can pass when they are the limit, and a tyre spinning faster than its partner is braked. Check: `node tests/track.mjs hill`.
  3. **Holding the wheel over braked the car to a crawl** (`WIDE_LOW`). The running-wide help (hourly runs 60 and 67) acted on the thumb's position, not on
     what the car was doing: aids On, wheel past 85%, gas down, and after 0.4 s every rig lost 3 m/s each second down to 13 mph. A Supra cornering happily at
     1.0 g at 40 mph was at 15 mph six seconds later with the foot flat. That help was written for a Wrangler leaving the road. It is now scaled by how tall
     the rig is for its width (half the track over the height of its mass: in full at 1.4 and under, none from 1.6): tall rigs are braked out of the bend as
     before, low cars have the engine held so they gain nothing and keep cornering at the speed they had.
  4. **Sport had no traction control below 10 mph** on pavement (it woke with the trail aids between 9 and 22 mph), so 1,000 hp out of a 14 mph hairpin spun
     both tyres to three times road speed. It is awake from a standstill there now, with the slip Sport allows.

  | aids On unless said | before | now |
  |---|---|---|
  | a tyre's load swing, steady bend at 16 mph, low road cars | 1.5 to 2.0 of its resting load | 0 |
  | Supra, full lock and full gas from 40 mph, six seconds on | 15 mph, 0.8 g | 39 mph, 0.98 g |
  | Pikes Peak hairpins, Supra: a wheel spinning | 6.8 to 10 s | 0.5 s |
  | same, GT3 RS without its own differential row | as bad as the Supra | 0.2 s |
  | same, Sport: Supra, Cherry Bomb, DB5 | did not finish, 3.9 s, 1.8 s | all finish within 2 s of aids On |
  | GT3 RS, aids Off, standing start up a 12% ramp: mph at 2 s | 9, one wheel spinning, then swapped ends | 32 |

  Unchanged: every trail obstacle grade (all trails rerun), the launches timed against road tests (`tests/acceleration.mjs`), steering lock at trail pace.
  Known and left: at the limit every rig's front tyres still give up first (front 0.97 of their grip, rear 0.7 to 0.85), which is what keeps a thumb from
  spinning it; aids Off in the Pikes Peak hairpins is hard (a countersteering test driver gets the GT3 RS up, the Supra and ZR1X spin); the GT3 RS in Sport,
  half brake in a bend at 110 mph, still swings its tail 29 degrees. Simulated, not driven by hand. My choices the owner has not confirmed: the 1.4 to 1.6
  band, the differential figures, and that low cars are no longer slowed for the driver at full lock.

Not built, by the owner's choice: tyre temperature and wear, alignment, pavement tyre pressure.
Not checked: how any of it feels by hand on a phone.

## The convoy rig in city traffic (`js/convoy.js`, `js/city-traffic.js`; hourly run 37, 2026-12-25)

Sent ahead through a city it drove into the cars in front of it, and the cars braked for your rig only. Four minutes of each city's tour, with the real walls and traffic (a stock Bronco):

| | ran into something, times (worst, speed lost) before | now |
|---|---|---|
| Salt Lake City, ahead of you | 17 (29 mph) | 0 |
| Salt Lake City, behind you | 1 (4 mph) | 2 (6 mph) |
| Boston, ahead of you | 3 (13 mph) | 3 (4 mph) |
| Boston, behind you | 7 (13 mph) | 3 (6 mph) |

- Leading, it goes round a car that stands or comes the other way where the street has room, and waits behind it where not. It waits at a red light when the car in front does.
- City cars brake for every rig on the street: yours, the convoy rig, friends' and race rivals.
- In a city it takes bends a little slower, looks less far ahead (it cut corners into walls) and catches up at 13 mph over your pace, not 31.
- Leading on any road, it reads the bends over eight metre stretches of the road, so a kink in the mapped line no longer slows it.
- Not done: computer race rivals still do not look out for city cars.
- Check: `node tests/city-convoy.mjs` (the real city code, no screen).

## The convoy rig on a road (`_road` in `js/convoy.js`; hourly run 36, 2026-12-25)

The convoy driver was written for trails: it never went over 20 mph and crawled for every bend. On the circuits, mountain roads and city streets it was left behind
and set back near you every 200 to 300 m. On a road it now drives like traffic (`_onRoad`: on the paved route, or two tires on tarmac anywhere on a paved map or the
Playground). On trails nothing changed. A Wrangler driven by the Medium racer for 3 km, a stock Bronco behind it (`>60 m`: share of the time):

| | your pace | average gap, >60 m, set back: before | now |
|---|---|---|---|
| Transfăgărășan | 37 mph | 61 to 74 m, 48 to 64%, 14 times | 25 m, 0%, never |
| Pikes Peak | 33 mph | the same range, 13 | 22 m, 0%, never |
| Monaco | 35 mph | 12 | 27 m, 1%, never |
| Nürburgring | 42 mph | 16 | 26 m, 0%, never |
| Salt Lake City | 47 mph | 15 | 32 m, 0%, never |
| Boston | 25 mph | 11 | 33 m, 5%, never |

- Pace: yours, plus up to 14 m/s while it has ground to make up. The gap is 11 m and 0.7 s (`HEADWAY`). It can always stop short of you: brake hard from 60 mph and there are 7 m between the bumpers.
- Bends: read from your own tracks (from the road when leading) as far ahead as it takes to brake for them, with 60% of the tires' grip and of the pull that lifts a wheel. After running wide it counts on less grip
  for a while (`trust`). Where your line put a wheel over the edge, its own stays on the road.
- City traffic that comes between you and it: it slows for that car and stops short of it.
- Left behind anyway (a stock Bronco after a 911 driven hard: 3 times in 3 km), it is set down already rolling at your pace, and the distance that counts as left behind grows with your speed.
- Leading works over the start line of a circuit; it was set back there every lap.
- Not good yet: a stock FJ40 sent ahead up the Transfăgărășan has too little power to stay ahead of a Wrangler; Grave Digger puts a wheel off the road there about 3 s in 3 minutes.
- Check: `node tests/convoy.mjs` ends with roads, a hard stop, a city car in the way and the start line.

## Gear starts empty

Matt, 2026-12-25: no gear cards preselected. A new save has `gear: []`. A save that still holds the six cards the game
used to hand out, in their original order, is cleared once (`save.gearMine` marks it done), so cards picked by hand are
never touched. Race rivals still start with Air Lockers (their own setup, not the player's), and `DEFAULT_GEAR` in
`js/rigs.js` remains only as the kit the coach test drives with. Check: `node client/games/rig-hero/tests/garage-gear.mjs`.

## Flying: up and down on the steering (owner, 2026-12-25)

On a rig that can fly (the Roadster, the time machine, any rig with the Thrusters card: `gadgets.canFly`) the steering
also goes up and down. Up on the ground, pushed firmly and held a quarter of a second, takes off, so the Fly key is
not needed; in the air up and down climb and descend (`input.climb`, which moves `man.alt` in `js/physics.js` between
`FLY_ALT`'s floor and no ceiling, at `FLY_RATE`; the owner: "I don't want to put a ceiling on the flying"); held down at the floor it sets down (`Gadgets.steerFly`). Down does
nothing on the ground. A rig that cannot fly has none of this.
- Touch: the steering pad is tall on these rigs (`.steer.air`) and the knob slides both ways; the down arrow lights
  once flying. Up and down are measured from where the thumb landed, with a still band, so steering does not climb.
- Keys: Page Up and Page Down, or = and -. Controller: the steering stick, up and down (on the ground it must be
  pushed more up than sideways).
- Setting down from a height (`man.land`) lets the car fall only as fast as the thrusters can still stop.
- Checks: `node client/games/rig-hero/tests/fly.mjs` ("Fly check passed.") and `tests/fly-ui.mjs` ("Fly controls check
  passed."); the taller pad is covered by `tests/hud-overlap.mjs`.
## Race rivals in city traffic (`js/race-driver.js`, `js/city.js`, `js/city-traffic.js`; hourly run 38, 2026-12-25)
Only your own rig and the convoy rig were stopped by the walls, posts and cars of the two cities, and the computer drivers did not know the
cars were there. Three rivals spent 7 to 11 seconds inside cars over 1.5 km of Salt Lake City; now none.
- `City.step` runs its collisions for every race rig (`game.race.cars`).
- `CityTraffic.along(world)` lists the cars on or crossing the route in the shape the race driver already reads other rigs in, marked
  `car`. `_lanes()` sees them from 70 m, brakes in time to stop behind one (also when it stands in the lane the rig is heading for), and
  does not cut across in front of one it would reach first.
- `City.room(s)` is how much street there is left and right of the route: the nearest wall, post, tree or parked car, 8 m at the most,
  remembered every 2 m. Lanes are picked inside it. Only a city passes `room`, so other roads and trails drive as before.
- In a city bends are planned at `TOWN_GRIP` (0.6) and the rig steers at its lane directly. The planned line swung 2 m to either side
  of it after a bend, which was enough to clip a car it was passing.
- Medium and Hard still get knocked by a wall end or a car that turns out in front, one to four times over 10 mph for three rivals in 1.5 km.
- Check: `node tests/city-race.mjs` (the real city code, no screen). Results shift with any small change, so judge on all six lines.
- Take-off roll (owner, 2026-12-25: "when the Tesla or anything with thrusters equipped take off, let's have them do
  that barrel roll trick. Just by default"): a thruster rig's flight starts with one whole roll (the Kickflip's turn,
  set on the hover in `Gadgets.use("fly")`), which begins once the car is `FLY_ROLL_AT` clear of the ground, and then
  it is a plain hover at `TAKEOFF_ROLL_ALT`. The time machine takes off without one. `tests/fly.mjs` checks the roll.

## Reverse, and staying put on a hill (`js/physics.js`, `js/gearbox.js`, `js/input.js`; hourly run 39, 2026-12-26)
Measured for the first time. Reverse went up through the forward gears (68 mph in six seconds in a Wrangler, 82 in a Cybertruck), and full
lock at 20 mph backwards swung nearly every rig right round. On a climb there was no way to stand still: with the feet off a rig in high range
rolled back 24 m in five seconds on a 30% hill, and the brake pedal, held at a standstill, is reverse.
- One reverse gear: the box stays in it and the rig runs out of revs at `REV_MS` (36 mph, less with deeper gears).
- Backwards the steering wheels are at the tail. From a jog (`REV_FREE`) up, the lock is what a turn at `REV_G` (0.45) of the grip takes.
  Full lock is still there below 5.6 mph, for parking and backing round a hairpin.
- Both only act in high range, in reverse, above `REV_FREE` (`box.backing`). The first try acted at any speed and moved the grade of an
  obstacle on 11 of 23 trails, because the test driver backs off for another run at it.
- Hill hold (`Input._hill`): feet off, rolling against the gear and slower than `HOLD_MS`, the brakes hold until a pedal or the
  handbrake is touched. Rolling the way the gear points is left alone, so coasting down a hill works as before. Off while Crawl
  Control drives, on the winch or a strap, in neutral, in flight and in the air. It is in the player's input and not in the physics, so
  the computer drivers and the tests are not touched by it.
- Check: `node tests/reverse.mjs` (every rig, about 10 s).
## Graphics, fourth pass (owner, 2026-12-25: "everything but four and 7", then "Go" on detail by speed)
The owner's pick from a list of eight, for every quality setting. Looks only: nothing here changes how the rig drives.
- **Hill shade** (`js/hill-shade.js`). At load, in slices of a few milliseconds, the country round the trail is walked
  toward the sun on a grid (12 m cells or coarser, at most 640 a side): red is how much of the sun reaches each cell
  (soft at the edge of a shadow), green how much open sky it has (hollows and gullies sit up to 38% darker). The ground,
  plants and stones multiply their colour by it (`rhShade` in `SHADE_GLSL`); the sun lamp dims as the rig drives into a
  hill's shade, so the rig and its own shadow follow. Off at night. It costs one texture read a pixel.
- **Steep ground** (`js/terrain-view.js`). A face steeper than about 37 degrees reads its grain, its photo and its
  relief from the side it faces (two side views blended by the way it faces), where reading from above drew every
  speck out into a streak down the slope. Only steep pixels pay for the extra reads.
- **Relief from the photos** (`textures/relief.jpg`, built by `tools/rig-hero/ground-relief.py`): the normal map and
  height of each of the eight ground photos, in the same order as `ground.jpg`. Within about 40 m the ground's light
  leans by it, so stones, cracks and clods catch the sun as the photographed surface would.
- **Leaves, needles and bark from photos** (`textures/leaves.webp`, built by `tools/rig-hero/leaf-atlas.py` from
  Poly Haven's CC0 plant models). The same eight cells `leafAtlas` draws by hand; the drawing stands in until the photo
  sheet arrives and stays if it never does. Cells are near grey, so species keep their colours. Cell 7 is bark, read
  with its own slopes so the wrap leaves no seam. Far conifers are a dark cone with three crossed pictures of a needled
  spray (fewer triangles than the stacked cones they replace, and full to the edge).
- **Sharper when there is room, and detail by speed** (`js/pace.js`, owner: "if you're going slow, I'd like to make your
  environment as real as possible ... hopefully unnoticeably"). `extra` (0 to 1, `app.resExtra`) is allowed in full at or
  under 13 mph and not at all from 36 mph. It rises an eighth a second while every second holds 60 frames, drops as the
  rig speeds up, and a step that made a second slow is taken back and not tried again for 30 s (doubling). It raises
  the pixel-ratio cap (Low 1 to 1.25, Medium 1.5 to 2, High 2 to 2.5), brings the ground's fine detail out up to 1.8 times
  as far (`uFine`) and the trees' full shapes 1.4 times as far (`Forest.boost`). The frame-rate keeper stays in charge:
  no extra while the picture is already reduced. `tests/pace.mjs` covers it. Shadow reach does not change with speed.
- **Air** (`js/post.js`, Medium and High). Mist lies in the valleys (thickest at the valley floor `HillShade.floor`,
  none where the country has under 50 m of relief, most with a low sun or in rain or snow); shafts of light where the sun
  is in view (one quarter-size pass, skipped when it is not); the picture's edges streak past 55 mph, never for someone
  who asked their device for less motion.
- **Spectators** (`js/raceday.js`): drawn at twice the size with rounded limbs, a lit and a shaded side, collars, mouths,
  shoe soles. Shadows at their feet were tried two ways and did not draw; they are not in.
- Cost, measured with `tests/perf.mjs` against main at Medium: draw calls and triangles are level with main (far
  conifers are cheaper, nothing else adds geometry). The new cost is per pixel (hill shade, relief, mist) and is not
  measurable here: headless Chrome draws in software. Nothing was seen on a real phone.
- Downloads grow by about 1.2 MB (`relief.jpg` 0.9 MB, `leaves.webp` 0.27 MB).

### Fourth pass, what it costs and the High-only extras

Measured in headless Chrome (software drawing, 393x852, `tests/perf.mjs <trail> <quality> 393 852 1`, `drawMed`), against main:

- The first push of this pass drew 31% slower on Medium at the Hell's Revenge trailhead (t34). Nearly all of it was the surface relief: it was read once for every kind of ground blended at a pixel, with 4x anisotropy. Now it is read once, for the ground there is most of, without anisotropy, and only while the frame-rate keeper has room (`uFine` in the ground shader, from `app.resExtra`): it fades in at a crawl on a device with headroom and costs nothing at speed or on a busy phone.
- Hill shade is read at the near ground's corners (`vHill`), not per pixel; only the far sheet (corners 141 m apart, `RH_SHADE_PIX`) reads it per pixel.
- Steep-face side projection is off on Low (no `RH_PHOTO`) and fades out between 55 and 100 m.
- After that: Low is level with main (202 against 201 ms), Medium is 6% over on t34 (445 against 419) and 3% over on k6 (790 against 766). Draw calls and triangles are level on both. Not measured on a real phone.

High only (`quality=high`):

- Thick grass and undergrowth round the rig: `Grass` in `js/scenery.js` (one mesh, rebuilt every 2.5 m of travel, 26 m reach).
- True reflections: `js/reflect.js` draws the scene mirrored at half size for the nearest pool within 140 m, or for the ground under the rig in rain or on mud; the water and the wet ground read it (`rhRefl`). `?reflect=0` switches it off.
- Cost on High beside the t9 lake: 754 draw calls against 458, 4.1 M triangles against 2.5 M, 21% slower drawing in software. The mirrored view is the expensive part and only runs near water or on wet ground. It is skipped unless the pool is on screen and near enough for its size (`Game.render`), which took the dry woods at the t17 start from 1,424 ms to level with no reflection.

## Tall rigs and the race driver, and bodies over their axles (hourly run 41, 2026-12-26)

- `RaceDriver.edge` is the lean at which the computer stops and backs off: 0.62 rad for most rigs, 80% of the tipping angle for one
  that would be over by then. Only the Unimog is (0.52; it tips at 37 degrees). After backing off it comes again on the low side instead of the next line on the list. Two-wheelers are left out.
- `rig-model.js` draws the body so that its axles stay over the wheels (`cgShift`). The models have the centre of gravity 49% back;
  gear, and `rearW` in PR 48, move it, and the wheels are measured from the new place. The body used to stay, so wheels sat off centre
  in their arches: 3 cm on a Wrangler with a tent and gas cans, 10 on the Red Bull (26 with PR 48). Looks only. Check: `tests/models.mjs`.

## Leaning, and the race driver (hourly run 42, 2026-12-26)

The rolls at obstacles began with the driver up on one side at a walk, steering for its line up the high side, often in the run it takes at a thing
after backing off; then it backed down with the wheels straight. Now, for every rig, from 55% of `edge` (fully at 85%): no steering up the high side
and some down off it, no run at anything, and when backing off slower and with the nose brought down.

| | before | now |
|---|---|---|
| Six rigs, 840 tries: rolled / set back / got up | 31 / 156 / 622 | 26 / 140 / 625 |
| Second sample (two new rigs, other start), 560 tries | 23 / 88 / 438 | 17 / 83 / 440 |

A driver at the wheel is not touched. `node tests/race-obstacles.mjs <trails> [rigs]` repeats the survey (about a second a try).

## Off a jump (`AIR_*` in `js/physics.js`; hourly run 43, 2026-12-26)

A Wrangler off a 1.6 m ramp at 55 mph flew 50 m with its nose 20 degrees up, came down on its rear tyres, was thrown over its nose and landed on
its roof. The pedals did nothing on the way. Now, after 0.1 s with no tyre down and above 8 m/s, the nose is trimmed toward the lie of the ground
0.6 s ahead: gas holds it up to 4 degrees higher, the brake drops it up to 11, as a wheel spun up or stopped in the air does to a real truck (stronger
than real, so that it can be felt). At most 0.6 rad/s, so a short hop hardly changes. The arena keeps its own, much stronger, air control for tricks;
flight (`man`) and the Batpod are left out. Nothing at trail pace is touched.

| 36 jumps each: went over | before | now |
|---|---|---|
| Wrangler / Bronco | 6 / 3 | 0 / 0 |
| Jimny / Willys | 9 / 9 | 1 / 7 |
| Eight others (G 63, Raptor R, Cybertruck, Unimog, 911, Supra, buggy, Tumbler) | 0 | 0 |

Check: `node tests/jumps.mjs`. Nose at landing from 45 mph: 7 degrees up on the gas, 8 down on the brake.

## Landing (`LAND_*` in `js/physics.js`; hourly run 44, 2026-12-26)

A rig that came down from a jump sprang up again. Tyres and frame gave back most of what went into them, so it spent another 0.4 to 0.8 s off the
ground, with no steering. Dampers were not the cause: trebling the rebound damping changed nothing. Now a rig that has flown for 0.45 s and lands above
8 m/s is "spent" for 1.2 s: on the way out the tyres push 70% less, the frame 80% less and the bump stops not at all. The way in, and the load it
rests on, are as they were. The speed gate matters: without it, drops off rocks at walking pace counted too and Grave Digger got over The Throne 3
times in 5, not 4. The arena is left out (tricks need the bounce).

| 12 rigs, 72 jumps (1.2 and 1.6 m ramps, 30 to 60 mph) | before | now |
|---|---|---|
| Longest time back in the air, average | 0.45 s | 0.18 s |
| Until all four tyres stay down, average | 1.14 s | 0.75 s |

A flight of 6 m or more still ends with a hop. `node tests/jumps.mjs` fails above 0.4 s on average.

## The convoy rig takes a second bite (`js/convoy.js`; hourly run 45, 2026-12-26)

Following you on the hardest trail (t9) a Bronco and a Cybertruck were left behind or rolled 10 times in 23 km. Four causes, each traced:

- **Tight switchbacks.** Where the way on lay inside the circle it can turn, it held full lock and drove over the outside edge. Now it stops and backs
  up with the wheel the other way until the nose points round the bend, 4.5 m at most, and not where the ground behind falls away (`_bite`, `TURN_R`).
- **Coming by the road** used the nearest piece of road to you, which on a stack of switchbacks can be another leg. It uses your own distance along the trail.
- **Sand.** The Cybertruck crept at full gas for half a minute, never quite stuck, so nothing told it to air down. After 1.2 s of that it airs down and
  picks the terrain mode (`_soft`).
- **Your mistakes.** It drove every place where you slid off and climbed back. Loops in your tracks are skipped (`_skipLoop`), and more than 30 m
  behind, with you on the road, it comes by the road (`_catchUp`). Leave the road and stay off, and it still follows your tracks.

If it is more than 25 m off the road for 6 s while you are on it, it is fetched then, not at 130 m (`_lost`).

| Following a Wrangler, 100 minutes each on t9 | before | now |
|---|---|---|
| Bronco: rolled / left behind | 2 / 3 | 0 / 3 |
| Cybertruck: rolled / left behind | 2 / 3 | 2 / 0 |

On the first stretch of all 23 trails (46 drives of ten minutes, 67 km) it was set back 4 times before and never now.

Five short stretches where it was left behind every time are now in `tests/convoy.mjs`: five of five before, none now. The rise the daily review saw
(7 to 11 on the four hardest trails) was not the convoy rig getting worse: your rig goes over the edge half as often on t9 (22 to 12), so fewer of its set
backs are put down to you.

## Clipping a wall, a car or a tree (`Vehicle.bump`; hourly run 46, 2026-12-26)

In the cities and on the trails the turn a hit gives the rig had the wrong sign: touch a wall with the right front corner and the nose swung right, into
it, and stayed there with the gas on. Trees spun the rig right round the trunk. Only the race tracks' guard rails (`Game._rails`) had it right. All of
them now use one contact, `Vehicle.bump`: the speed into the thing is taken out where it touches, which turns the rig the way a real one turns, and the
scrape costs speed along it.

| Gas part down, hands off the wheel | before | now |
|---|---|---|
| Wrangler, city wall at 5 degrees, 49 mph: 2.5 s later | 5 mph, nose 48 degrees into the wall | 54 mph, along the wall |
| the same at 25 degrees, 45 mph | 1 mph, 86 degrees into it | 43 mph, along the wall |
| 911 GT3 RS, 12 degrees, 47 mph | 6 mph | 55 mph |
| Wrangler, tree at the right front corner, 38 mph | 11 mph, turned 143 degrees | 27 mph, turned 46 degrees away |

Anything round (a trunk, a post, a parked car) turns the rig by 15% of the full lever (`ROUND`): with all of it the nose flew off so fast that the tail
hit the same tree. Straight into a trunk still stops you dead. Check: `node tests/bumps.mjs`.

### Two rigs that touch (hourly run 47)

Your rig and your convoy rig, a friend's online, or one you came to rescue used to push each other apart as circles about 5 m
across: driving past a parked Bronco with a meter of air between you moved you 2 m sideways, and running into the back of it at
30 mph ended with one rig inside the other. `js/contact.js` (`touch`) now takes each as a rounded box as long and wide as the
rig, finds where the two bodies meet, shares the speed by weight and turns a rig that is hit off its middle. A friend's rig is
never moved on your side: their own game does that. Over 2.5 m apart in height, one is over the other and nothing happens. A
hit over 1.5 m/s makes the usual thump.

| Wrangler and a parked Bronco | before | now |
|---|---|---|
| passing 2.6 m from middle to middle, 30 mph | you move 2.6 m, it 2.0 m | 0, 0 |
| into its back at 30 mph, nearest middles | 1.4 m | 4.7 m (bumpers touch) |
| into its side at 25 mph | 2.5 m | 3.4 m |

Race rivals use the same since run 51 (below). Check: `node tests/contact.mjs`.

### Bodies that do not go into each other (2026-12-28, the owner: "I feel like we go through each other or something")

The rounded box was too small and in the wrong place. Its ends were half circles, so square corners went 0.4 m into the other rig; it sat
round the center of mass, so tails and spare wheels stuck out; only 40% of an overlap was undone a step, so rigs that lean on each
other stayed 0.3 m deep; and two rigs over 2.5 m apart in height did not touch at all, which on a steep climb is nose to tail.

- **Shape.** `js/bodies.js` holds how far each rig's body reaches ahead, behind and to the side, measured off its model. `touch` uses it as a
  real box. `node tests/bodies.mjs` measures again and prints the row for a new or changed rig (without one: catalogue length and width).
- **Which way out**: the side they came in by, so a fast hit on the nose is not pushed out sideways. Corner on corner glances (`CORNER`, `CUT`).
- **Height** is looked at where they touch, on the plane each stands on. Coming down on a roof or hood, a rig is held there and slides off (`land`).
- **Bodies rock**: the push lands below the center of mass (`LOW`), so a rig dips or leans on its springs, by at most `ROCK`.
- **Order**: touches are worked out after everyone has moved, so nothing is drawn inside something else.
- **City cars** (`Traffic.meet`) weigh 1.5 to 2.2 t, are thrown and turned, slide to a stop, and drive back to their lane. They used to be fixed posts.
- **Friends online** see each other a moment late, so one screen could show a crash the other never had. Each game now works out the hit it sees on
  both rigs, shows the friend's rig pushed at once, and sends the push with its reports (slots 31 to 35, no server change). The other game takes
  what is left of it after the push it saw itself, so one crash counts once. A friend on an older version just does not feel the extra push.
- `HIT` and the returned closing speed are what the derby reads for damage.
- `touch(a, b, true)` moves only `a`: the derby online uses it for a rig another game drives, and sends its own hits.

| at most inside each other | before | now |
|---|---|---|
| Wrangler into the back of a Bronco, 30 mph | 30 cm | 1 cm |
| corner on corner, 30 mph | 55 cm | 8 cm |
| into the tail of one across the road, 25 mph | 68 cm | 1 cm |
| at 45 degrees, 25 mph | 72 cm | 1 cm |
| nose to tail on a 40 degree climb | 94 cm | 0 |

Checks: `tests/contact.mjs` (also two friends 30, 120 and 250 ms apart), `tests/bodies.mjs`.

`tests/city-race.mjs` counted the speed lost in one frame, so a wall that dragged a rival to a stop was not counted at all. It now counts the most speed
lost within a second of a touch, and its limits were set again for that (2, 6 and 12 hard knocks on Easy, Medium and Hard). By that measure, six races on
the combined build: 20 knocks over 10 mph before, 21 now, race times a second or two apart. On this branch alone 16 before, 26 now, with the rivals 3%
quicker; two runs of the same code differ by about 5.

## The whole of Boston (hourly run 48, 2026-12-26)

`tests/city-race.mjs` only ever drove the first 1.5 km of a city. One rival alone on the whole Freedom Trail, no traffic, Hard:

| | against a wall | knocks over 10 mph | time |
|---|---|---|---|
| Wrangler, before / now | 122 s / 0.4 s | 6 / 0 | 609 / 433 s |
| Supra | 1.0 / 0.4 s | 14 / 0 | 439 / 406 s |
| Unimog | 191 / 7 s | 6 / 0 | 859 / 612 s |

Salt Lake City was clean and stays so. In races of three with traffic, Boston's knocks over 10 mph went from 19 to 9 at the three
levels together; Salt Lake City's stayed at about 6. What was wrong:

- **A wall's far face caught rigs passing on the near side**, yours too. A wall pushed out anything up to 3 m behind its face, and a
  garden wall or railing has two faces half a metre apart: passing within 2.5 m of one threw the rig through it. 13 places in Boston,
  none in Salt Lake City. Now 0.45 m (`BEHIND` in `js/city.js`), less than a garden wall is thick.
  The game looks at the walls once a frame, and at 30 frames a second a rig at 100 mph moves 1.5 m between looks, so with only
  0.45 m behind the face it could be through a wall before it was seen (daily review, 2026-12-26: a Roadster from 100 mph at 30
  frames a second, any rig from about 45 mph at 15). `collide` now remembers where the nose, middle and tail were at the last
  look, and a wall whose face one of them has crossed since stops it however deep it is. `tests/bumps.mjs` drives at a wall
  looked at every second and third step, up to 160 mph.
- **The tour's line turns corners in 2 or 3 m, about 2 m from the inside wall.** Rivals now have their own (`js/city-line.js`, worked out once
  while a race loads, 0.1 to 0.3 s): the same stations, each moved up to 3.5 m across the street, 2.3 m clear of anything solid where there is room, bending
  as little as that allows. `City.raceLine()` gives it and the room beside it.
- **The driver aimed at a point round the corner and so cut it.** In a street it steers by the line's own curve, and asks for more lock when the
  car turns less than it should (`lineBow`). It also counts on 0.6 of its braking there (`TOWN_BRAKE`).
- **The 3 m alley at 2,580 m** wedged rigs over 2.2 m wide for minutes, yours too. With walls on both sides of it at once a rig now needs only 0.8 of its
  width (`SLIM`).

`tests/city-convoy.mjs` was hollow in Boston: its "you" sat against one of those walls at 268 m. It now drives 2.1 km and must get past 1.5; the
convoy rig brushes corners nine times on the way, losing 5 mph at most. Checks: `node tests/city-race.mjs`, `node tests/city-convoy.mjs`.

## Flying: up and down on the steering (owner, 2026-12-25)

On a rig that can fly (the Roadster, the time machine, any rig with the Thrusters card: `gadgets.canFly`) the steering
also goes up and down. Up on the ground, pushed firmly and held a quarter of a second, takes off, so the Fly key is
not needed; in the air up and down climb and descend (`input.climb`, which moves `man.alt` in `js/physics.js` between
`FLY_ALT`'s floor and no ceiling, at `FLY_RATE`; the owner: "I don't want to put a ceiling on the flying"); held down at the floor it sets down (`Gadgets.steerFly`). Down does
nothing on the ground. A rig that cannot fly has none of this.
- Touch: the steering pad is tall on these rigs (`.steer.air`) and the knob slides both ways; the down arrow lights
  once flying. Up and down are measured from where the thumb landed, with a still band, so steering does not climb.
- Keys: Page Up and Page Down, or = and -. Controller: the steering stick, up and down (on the ground it must be
  pushed more up than sideways).
- Setting down from a height (`man.land`) lets the car fall only as fast as the thrusters can still stop.
- Checks: `node client/games/rig-hero/tests/fly.mjs` ("Fly check passed.") and `tests/fly-ui.mjs` ("Fly controls check
  passed."); the taller pad is covered by `tests/hud-overlap.mjs`.
- Take-off roll (owner, 2026-12-25: "when the Tesla or anything with thrusters equipped take off, let's have them do
  that barrel roll trick. Just by default"): a thruster rig's flight starts with one whole roll (the Kickflip's turn,
  set on the hover in `Gadgets.use("fly")`), which begins once the car is `FLY_ROLL_AT` clear of the ground, and then
  it is a plain hover at `TAKEOFF_ROLL_ALT`. The time machine takes off without one. `tests/fly.mjs` checks the roll.
## Trees, rebuilt

Six seeded forest shapes per tree species rotate across tiles, with at most three batches per species per tile.
Tapered trunks, flared roots, branching limbs and bent sprays replace solid crowns. The gold aspens use smaller
sprays along rising twigs. Ferns and grass arch out from the base. Near and far trees share branch layout seeds
and match height and spread. Fully distant tiles still share one silhouette per species, scaled per variant.

Checked close and valley views on t38, t9, t6, t34 and k6. `node tests/trees.mjs` found maxima of 802 triangles
near, 60 far and 120 for small plants. Five alternating Node builds of the forest geometry cache took a median
65 ms before and 51 ms after. The full SwiftShader benchmark did not finish. A separate count-only run of
`tests/perf.mjs t38,t9,t6,t34 medium 393 852 3` with WebGL draw submission suppressed and PARTS=0 gave these
median Three.js counts. It cannot verify tickMed, overdraw or GPU time. No real phone was tested.

| Trail | Calls before → after | Triangles before → after |
| --- | --- | --- |
| t38 | 450 → 426 | 2,549,369 → 2,130,154 |
| t9 | 445 → 434 | 1,926,100 → 2,067,026 |
| t6 | 495 → 474 | 1,828,132 → 1,763,219 |
| t34 | 288 → 288 | 1,033,054 → 1,033,181 |

Night, arena and the k5 Porsche lap passed. All 25 HUD overlap findings also reproduced on the starting branch
in the t34 many-keys and lever cases. The HUD check does not include k5.

Review of the rebuilt trees (2026-12-26, this branch's own measurements): the full `tests/perf.mjs` run does finish here.
Medium, 393x852, `drawMed` in software, before → after: t38 1,335 → 1,311 ms, t6 1,078 → 1,144 (6% more), t9 955 to 963 →
1,077 to 1,085 (13% more: the fuller spruce and fir cover more of the screen). Calls and triangles as in the table. Tree
heights are within a few percent of the old shapes, so what the rig bumps into still matches. `tests/trees.mjs`, pace,
night, arena, the k5 lap and `tests/hud-overlap.mjs` (7,072 layouts, none overlapping in this environment) pass.

## Rivals, trees and posts are solid (hourly run 51, 2026-12-26)

- **Rivals.** `shove` in `js/race-core.js` was a soft push of at most 40 kN: into the back of a standing rival from 30 mph you drove through it and
  came out in front. It now calls `touch` (`js/contact.js`) for every pair, as the convoy rig, friends and rescued rigs do.
- **Trees and posts** were looked at once a drawn frame. At 20 frames a second a rig could pass through one from 80 mph, at 30 from 140. `Game._trees` and
  `City.solid` (walls, posts, traffic) now run every physics step, inside the loop in `Game.tick`. Circuit rails stay once a frame: they remember which side the rig is on.
- **Hard cut across a tail.** With solid rivals Hard missed a pass on the Transfăgărășan in 3 of 10 starts: 3.5 m clear on one side, it chose the lane on the
  other and clipped the rig ahead at 57 mph. The rule for city cars, no time left to cut across, now holds for rivals too (`over` in `RaceDriver._lanes`).

| | before | now |
|---|---|---|
| Into a parked rival at 30 / 50 mph: nearest the middles come (cars 4.8 m long) | 0.1 / 0.1 m | 4.7 / 4.6 m |
| Straight at a tree or post, 80 to 140 mph at 20 frames a second: through it (12 tries at each speed) | 2 to 9 of 12 | 0 |
| Hard's time lost in traffic, 10 starts: Transfăgărășan / Monaco / Pikes Peak | 5.4 / 2.3 / 5.6% | 2.1 / 2.3 / 6.0% |

Checks: `tests/contact.mjs`, `tests/bumps.mjs`, `tests/race.mjs`. (Trail trees stop them too since run 52, below.)
- Free fall (owner, 2026-12-26): the steering all the way down (`FLY_CUT`) cuts the thrusters for as long as it is
  held (`man.cut`); short of that it is the held descent. Letting up lights them where the car now is: they stop the
  fall and hold that height. A fall that reaches the ground ends the flight there, as hard as it comes. Keys: Page
  Down is the held descent, Shift with it the cut. The pad's down arrow goes red and the gauges read "Free fall".
- The Thrusters card on the Tumbler and the DB5 (owner: "the Batmobile can't use thrusters even when equipped"): those
  two have a panel of their own, which never got the card's keys. `Gadgets.card` adds Fly, Jump, Roll, Flip and Spin
  to it (short names, so the panel still fits the lowest sideways phone). Not on the Batpod.
- Sound (owner: "they just have like a clicking noise ... a very pleasant yet realistic thruster sound"): the hover
  used to fire a short hiss four times a second. `Gadgets._thrust(k)` is one steady rush instead: low-passed noise, a
  breath of air above it and a low note under it, which rise and open with how hard the thrusters work and fall silent
  in a free fall. Nobody has listened to it in the game; a rendered sample went to the owner.
- Flat out in flight (owner, 2026-12-26: "at full throttle ... the back thrusters, and get you up to 100 miles an
  hour ... We don't need to go faster than that"): with the pedal on the stop the rear thrusters fire (`man.boost`) and
  push at `FLY_BOOST` until the car nears `FLY_TOP` (100 mph), then hold it there. Short of the stop it is the gentle
  push it was (about 47 mph). The time machine flies the same way now, so its 88 needs the pedal on the stop.
- Tricks in flight (owner: "the backflip and all that, I should be able to use once already in flight"): the Jump,
  Kickflip, Backflip and Flat spin keys work on a hover. The turn is set on the hover itself, waits for room as the
  take-off roll does (the car rises to `TAKEOFF_ROLL_ALT` first if it is lower), and the flight carries on. Jump is a
  hop of 4 m. One trick at a time, none in a free fall.
- The Roadster's fans (owner: "make sure it's doing its job. I feel like I can't climb up walls"; "the fan noise is a
  little annoying"). Measured before: at part throttle it stopped where a slope reached about 45 degrees, fans or not,
  and a nose meeting a wall stopped it dead. The `FAN_` numbers in `js/physics.js` say what changed; `tests/fans.mjs`
  ("Fans check passed.") holds it to climbing 75 degrees at part throttle. On the flat the fans now give about twice
  the cornering grip and 60 mph in under two seconds. The sound is `Gadgets._fans`: mostly moving air over a low hum
  (the saw-wave whine is kept only for the time machine's circuits).

## Nothing grows on the driven line (hourly run 52, 2026-12-26)

Where trees grow comes from the baked ground, which is a metre or two out in places against the route: 62 trees on seven
trails stood within 1.5 m of the line you are told to drive, some in the middle of it, and all of them are solid. `Forest`
now asks `_onLine` for each plant: no bark within 2.6 m of the line (`CLEAR`) and no bush within 1.4 m (`CLEAR_LOW`). The
line is kept by 4 m squares, so it costs next to nothing. A plant left out takes its random numbers all the same, so every
other tree stands where it did.

`trunks(v, world)` in `js/contact.js` is what a rig does at a tree, for yours, a race rival's (`Racer.step`) and the convoy
rig's. Trees are known only on the squares drawn near you, so a rig out of your sight meets none.

Check: `node tests/trail-trees.mjs` (all trails and roads at three graphics qualities, and a rival driven at a trunk).

## The car's height at the edge of a paved road (hourly run 53, 2026-12-26)

Paved tracks are drawn 7 cm above the ground the physics drives on (`world.trackLift`, `js/track.js`), and the car is drawn
up with them by how many of its wheels are on asphalt. Each wheel over the edge was a step of 1.75 cm. `js/rig-model.js` now
eases to that height (`LIFT_RATE`), and takes it at once on the first frame. Drawing only: the physics is untouched.
Checked at the end of `tests/models.mjs`.

## Room between the walls (hourly run 54, 2026-12-26)

Following you through a city, the convoy rig knocked into walls at the same dozen places in Boston whatever rig it was. Every
one was a place where you had brushed the wall yourself: it drives your tracks, and a wider or longer rig hits harder there.
Three things changed, in towns only (`js/convoy.js`, the figures above `EDGE_FREE`):
- Your tracks are laid down moved clear of anything solid by its own half width and `WALL_ROOM` (`City.clear`: between two
  walls too close for that, the middle).
- It holds that line. It used to aim about 6 m ahead and so cut 0.5 to 0.8 m inside a bend; now it aims nearer (`T_LOOK`) and
  steers back by how far off the line it is (`T_HOLD`). This fades out by `T_FAST`: held that hard at 37 mph it swung wide.
- Where the line had to be moved it goes through at `TIGHT`, 10 mph.

Seven rigs behind you at 18, 22 and 25 mph (21 drives of Boston): 139 knocks to 80, speed lost in all 631 to 288 mph, the worst 16 to
8 mph, the distance to you 32 to 30 m, set back 10 times both before and after. Sent ahead of you it drives as before.

## Steering at full lock (2026-12-26)

The owner felt full lock "is not aggressive enough". Measured (`node tests/track.mjs corner|turnin`, and a throwaway
script over 3 to 60 mph on five surfaces):

- In a steady bend every rig already corners at what its tyres or its height allow: a Wrangler 0.65 g (the inside front
  is nearly off the ground; the real one tests at 0.65 to 0.70), a Supra 0.98, a GT3 RS 1.1. More lock does not add
  any: the fronts are already past their peak, and the turn only gets wider.
- What was slow was turn-in with the aids on. The anti-weave damping (`WEAVE_GAIN`) holds the yaw to the rate the path
  bends at, which is right in a long bend and wrong while the driver is throwing the wheel over: it took a fifth to a
  third off the first second. It now lets go while the wheel is held past 60% and the nose is swinging into the turn,
  and comes back as the tail reaches `TURN_TAIL` (10 degrees on pavement and rock, 14 on loose ground). Above trail
  pace only (`ROAD`). First second at full lock, aids on: Wrangler on gravel at 40 mph 14 to 19 degrees of heading,
  Quattro on gravel at 55 mph 15 to 18, Supra 24 to 26, GT3 RS 23 to 25; tails stay under 8 degrees.
- Not changed, and why: the lock eases off with speed from a standstill (`1 / (1 + 0.045 v)`), so at 5 to 12 mph the
  turning circle is 6 to 15% wider than the rig's whole lock would give. Giving all of it back moved two of three
  obstacle grades on Holy Cross (the grading driver steers with it), and down a steep grade in low range more lock
  only ploughs (`tests/hairpins.mjs`). Changing it means regrading every obstacle; it is the owner's call.
- Sand, mud and snow push hardest (a Wrangler on sand uses 61% of its grip in a bend): the front tyres are spending
  theirs dragging the rig through the surface in 4H. That is what soft ground does; left alone.
- `tests/release.mjs`: the thumb-range limit went from 0.88 to 0.91 (a GT3 RS on gravel now reads 0.89).


## Radiator Springs on Route 66 (`k30`)

Based on the owner's street and aerial references. Choose Main Street under Go to for the view
toward the courthouse. Route 66 bends south around Stanley's square on its way to the rim.

- Made, not fetched: `node tools/rig-hero/route66.mjs` then `catalog.mjs`. It writes `data/k30` (1.4 MB) and the
  `k30` entry of `data/index.json`; the entry in `tracks.json` lists it under More. `meta.free` makes it a place to
  roam, `meta.play.town` makes the game build a `Town` (`js/town.js`) in place of the Playground it extends, and
  `meta.mix: "route66"` picks the plant mix (sage, saguaro, prickly pear, yucca) in `js/scenery.js`.
- The land: a plain at 1,500 m, a mesa to the north, Rimrock Canyon cut into it, Coyote Gorge beyond (360 m across,
  165 m deep, a river in it), buttes round about. The orange line runs 2.6 km from the highway west of town, down Main
  Street, left onto Rimrock Road, under three arches and out on the rim.
- Main Street passes Sarge’s Surplus, the Cozy Cone Motel, Flo’s V8 Café and Radiator Springs Curios.
  Luigi’s tire tower and Ramone’s Deco tower frame the courthouse and Stanley fountain.
  The rock cap above the baked hillside and the tilted fins are generated by `ornamentValley` in
  `town-sites.js`. The western approach is cracked, then gives way to fresh asphalt.
  Needle Gate, The Eyebrow and Last Light Arch stand over
  Rimrock Road; Sunset Rim Motel & Cafe, closed, is at the end of it. Dry Lake Speedway is a dirt oval south of town,
  driven anticlockwise and timed from the line; the first half of its east turn, The Dustpan, is deep sand that slopes
  the wrong way.
- `js/town-sites.js` draws the buildings. A `Site` is a lot with its own frame (x along the front, +z to the street);
  walls are painted on a canvas once (`front`, `face`), neon is a face that glows (`neon`), and `wall` and `post` are
  what a rig runs into (`T.boxes`, `T.solid`; `Town.update` does the pushing). Night is the Night key, as on the
  Playground: lamps and neon throw pools of their colour on the ground (two draws, no light apiece) and six real lights
  stand where it matters.
- Roads are ribbons drawn 5 cm over the ground, flat across, and `world.walkY` says so, so rigs stand on them
  (`tests/stands-on.mjs k30`). The canyon's walls start from nothing at the road's edge for that reason.
- It has the map (the Playground's, `js/play-map.js`, which now takes its box, title and colours from the place), the
  Go to list, five challenges (call at every stop, all three arches, the drive from the town limits to the rim, a
  speedway lap under 45 s, get impounded), and online rooms (the `k` id).
- Check: `node tests/town.mjs` ("Town check passed."): a driver takes the orange line to the rim in the real game
  without leaving the road, laps the speedway, every Go to place sets the rig down clear of walls, the map opens.
  Also `tests/stands-on.mjs k30` and `tests/hud-overlap.mjs town`.
- Not done: nobody lives there (no people, no moving traffic); the convoy rig and race rivals do not know about
  buildings; the gorge cannot be driven into and out of (Set upright hauls you back to the rim); the lap target is a
  guess; the Sunset Rim is two plain buildings.
## Ahead of you through a town (hourly run 55, 2026-12-26)

Sent ahead through Boston, the convoy rig stood still for good at 304 or 776 m. Three causes, all in `js/convoy.js` and `js/world.js`:
- It keeps a set length of road ahead of you and waits when it has it. Across a hairpin that length of road is a few metres in a
  straight line, so it waited in your way while you waited behind it. Closer than 11 m it now drives on, as it did on trails.
- "Where am I on the route" was the nearest point of it. Boston's tour runs back beside itself at 300 to 380 m and 745 to 783 m, and
  the nearest point flipped between the two legs. `World.stayOnPath` stays on the leg it is on unless another is 4 m nearer
  (`STAY_BY`) or it is over 12 m off the route (`STAY_MAX`). Your own progress (`js/game.js`) uses it too.
- Behind a car it matched the car's speed even when too close. It now drops back to its distance first (`hang`), in both modes, and
  ahead of you it counts a car that is turning in, by where that car will be when it gets there.

`tests/city-convoy.mjs` had hidden the first one: its driver stopped for traffic but not for the convoy rig, and pushed it along. That
also made most of the knocks counted when leading before this run, so those figures do not compare with later ones. Tried and dropped:
holding the line between walls when leading, as it does when it follows (fewer knocks in Boston, more in Salt Lake City).

| 21 Boston drives, leading, 200 s each | before | after |
|---|---|---|
| stopped for good in the first km | 21 | 0 |
| how far you got, on average | 0.32 km | 1.46 km |
| knocks, worst | 0 (it stood still) | 49, 9 mph |

## Close by on the other leg (hourly run 56, 2026-12-26)

Following you through Boston at 25 to 35 mph, the convoy rig fell far behind at the same two hairpins whatever rig it was. In `js/convoy.js`:
- `_makeWay` backs it up when you come at it. On the other leg of a hairpin you do come close and towards it, so it reversed, dropped
  your tracks and set off for you across the block. Now, when your tracks go on well past it and you will miss it or are still
  swinging round, it stays on them (`by`). Head on, or slower than 2 m/s, it still makes way.
- With the wheel at full lock it crept at 2.4 m/s. It now takes such a corner at `TURN` (4 m/s), on every road.
- In a town it makes up ground at `CATCH_UP` (38 mph) at most, or 4 mph over your own pace: at 46 mph it hit a wall hard.

Rivals (`js/race-driver.js`) use `World.stayOnPath` too. `tests/city-convoy.mjs`: "you" stop behind the convoy rig only when it leads.

| 14 Boston drives, following, 150 s each | before | after |
|---|---|---|
| set back | 8 | 4 |
| knocks, mph lost in all, worst | 30, 170, 25 | 27, 139, 14 |
| apart on average | 42 m | 39 m |

| Boston's route alone | before | after |
|---|---|---|
| Wrangler, Supra, Unimog | 432, 427, 616 s | 417, 403, 561 s |

On the other side, quicker rivals in a race there run into something more often (all levels, nine races: 12 times before, 18 after).

**Wheels climb the edge, the body follows (2026-12-26, after PR 65).** PR 65 stands each wheel on the drawn surface within about a third of a metre
of travel, and carried the body on them at the same rate: at speed that was one frame, up to 3.5 cm (the step run 53 had removed). The wheels still do
that; the body now follows on its own easing by time only (`ride` in `js/rig-model.js`), at most 0.5 cm a frame. `tests/models.mjs` checks it at 60 mph.

## Holding a gear (`js/gearbox.js`; hourly run 57, 2026-12-26)

The automatic picked its gear by where the pedal was at that instant. A lift of 0.7 s from 50 mph set off two or three changes, up on the lift and
back down on the gas, and a thumb on a phone lifts all the time: 43 changes a minute over five drives, over half of them taken back within 2.5 s.
It now remembers how hard it was being driven (`foot`): up with the pedal at once, held for `FOOT_HOLD` (1 s) after a lift, then fading by
`FOOT_FALL` a second, so it still goes up to a quiet gear on a cruise. Flooring it kicks down as before.

Three places keep the old behaviour: low range and under `HOLD_FROM` (11 mph), where trail obstacles are graded on it (holding gears there moved
15 of them), and traction control Off (`plain`), where a slide is held with the pedal.

| four rigs, medium computer driver | changes a minute | taken back within 2.5 s | mph |
|---|---|---|---|
| before | 43 | 23 | 25.5 |
| after | 20 | 9 | 25.5 |

The Transfagarasan with an on-off thumb: 43 to 9 a minute. `tests/gears.mjs` checks that, the kickdown and the cruise.

## A long rig in an old town (`js/convoy.js`; hourly run 58, 2026-12-26)

Following a Wrangler through Boston, a Humvee, Unimog, F-150 or Hummer EV met corners tighter than its own turning circle. It held full lock, ran out
5 to 10 m wide and came round in a whole circle. On trails the convoy rig already takes a second bite there; `_road` now does so in towns, with the
circle worked out from the rig's own wheelbase and lock, and only where `_behind` finds no wall and no car for its tail to meet. The Grave Digger weaved
for another reason: its rear wheels steer too (all of it under 3 m/s, none over 10), so it turned about twice as far as its driver asked.
`Vehicle.rearLockAt(speed)` says how far they turn, and the convoy driver and the race driver (on paved places) count it.

| Boston, you at 20, 25, 30 and 35 mph, 4 minutes each | before | after |
| --- | --- | --- |
| Humvee, Unimog, F-150 Raptor R, Hummer EV: seconds more than 3.5 m off the route | 246 | 160 |
| Grave Digger: from full lock one way to full lock the other | 105 | 38 |
| Grave Digger: set back near you | 7 | 2 |
| Eight rigs: knocks | 151 | 132 |
| The other seven rigs: set back near you | 15 | 17 |

The last line did not get better: at these speeds it is mostly traffic you got past and slower corners. The Grave Digger alone as a Hard rival through Boston:
3.6 s against walls to 0.5, same time. Tried and dropped: driving round a car stopped in traffic (the wait moved to the next junction, and one run hit
something at 33 mph), and three finer rules for when a bite starts and ends.

Checks: `tests/city-convoy.mjs` (three new lines), city-race, convoy on t37, t6 and t34, mechanics, obstacles and all-trails on t34, playground, track, contact,
recovery-jobs, skip, race on k7 and k5, arena, gears, syntax, types.

## One side on something slippery (`ownDrive` in `js/stock.js`, `share` in `Vehicle.step`; hourly run 59, 2026-12-26)

An open axle pulls only as hard as its slipping wheel allows. The 911, Supra, F1 car, Corvette and Delta S4 left the factory with limited-slip
differentials, and the Roadster with a motor for each wheel, but the game fitted those only with Stock capability on: with the full kit, then the default, they had
less than the real car. And no road car braked a spinning wheel hard enough to send the drive across, as traction control does.

Both now work, with any kit, where one side has at least 1.25 times the grip of the other (in full from 1.5: `SPLIT_MU`). A differential gives the gripping
wheel 2.8 times the slipping one's drive, a road car's rear brakes or wheel motors up to 4.5 (`EDIFF`, traction control On only). Pushing on one side swings the nose to the other,
so the 4.5 lets go as the car starts to turn further than the wheel asks (`EDIFF_YAW`): without that a Quattro or Corvette half on mud spun round.

| Flat out for 5 s from 5 mph, held straight, mph | half on grass | half on gravel | half on snow |
| --- | --- | --- | --- |
| 911 GT3 RS | 26 to 39 | 36 to 44 | 4 to 15 |
| Supra | 25 to 36 | 34 to 41 | 2 to 12 |
| Formula 1 car | 18 to 35 | 28 to 48 | 5 to 17 |
| Corvette ZR1X | 48 to 52 | 60 to 64 | 14 to 23 |
| DeLorean | 32 to 36 | 41 to 47 | 4 to 13 |
| DB5 | 30 to 34 | 37 to 37 | 5 to 17 |

Rigs with a low range and none of this from the factory (the Wrangler, the Jimny) are untouched, so no obstacle grade moved. Hands off the wheel, a car half on grass now drifts towards
the grass sooner than it did, since it is really being driven; a light touch holds it.

Tried and dropped: the same everywhere. On dry, even pavement it changed how the 911 and the Supra slide with aids Off, which was tuned with the owner.
Measured in the same survey and left alone: 50 to 0 mph with one side on gravel, snow or mud (at most 8 degrees off line), 55 mph onto a shoulder and back, a bend that turns
from pavement to gravel or snow, 15 and 30% side slopes at 30 mph, and lane changes on pavement, gravel and snow. No spin and no roll in any of them.

Checks: `tests/track.mjs` (new part `split`), road-grip, mechanics, obstacles and all-trails on t34, race on k7, k5 and k1, stock, tuning, release, playground, smooth-road, terrain-modes,
hairpins, gears, reverse, jumps, recovery-jobs, arena, city-race, city-convoy, fly, syntax, types.

## Running wide (`wideK`, `WIDE_*` in `Vehicle._sub`; hourly run 60, 2026-12-26)

Found with a computer driver that reacts like a person: 0.22 s late, a thumb that takes 0.2 s from centre to stop, gas on or off, and a guess at how fast each bend can be taken. The GT3 RS and
Supra held every paved road with it. The Wrangler, Bronco and F-150 left the Transfagarasan and Pikes Peak in bend after bend and rolled down the hillside. They were not tipping over on
the road: at full lock the front tires had nothing left, the engine kept adding speed, and the circle opened up. Stability control only caught spins; a real one also holds the engine back when a car runs wide.

With aids On, the wheel past 85% of its travel and the gas down, the rig now gains nothing on the speed it had when the wheel got there, and after 0.8 s (`WIDE_T`) is brought down by 2.2 m/s each second
(`WIDE_DEC`), by the engine first and then at most 15% brake. The stability light shows it. It is not there under 22 mph (in full from 31, so no obstacle grade moves), for a flick, with the
gas off, on the handbrake, while the tail is out (`WIDE_TAIL`), in Sport or Off, for cars whose wings do the holding (`WIDE_AERO`), or for the Grave Digger, whose rear wheels turn further the slower it goes.
Computer rivals (`wideOwn`) are left out: they pick their own speed, and Hard on Pikes Peak lost places with it.

| Full lock and full gas from 45 mph, three seconds on | before | after |
| --- | --- | --- |
| Wrangler | 99 m circle, 57 mph | 47 m, 36 mph |
| Bronco | 101 m, 58 mph | 44 m, 36 mph |
| Unimog | 97 m, 47 mph | 64 m, 35 mph |
| Supra | 59 m, 54 mph | 30 m, 36 mph |
| 911 GT3 RS | 59 m, 57 mph | 27 m, 36 mph |

| Off the road by 4 m or more, or rolled: Bronco, Wrangler, F-150 Raptor R, Quattro on k7, k6, k1, k2 | before | after |
| --- | --- | --- |
| that driver at a normal pace | 39 | 19 |
| at a brisk one | 116 | 56 |

Average speed is about 1 mph lower. Runs differ by a few either way with any small change, so judge on many. On dirt trails, mostly under the speeds it works at, the same driver ran wide as often as before.
Tried and dropped: cutting the engine at once with the brakes on (fewer still off the road, but a degree less turn-in in the first second, which was tuned with the owner), and starting it only after 0.9 s (a third of the gain).

Checks: `tests/track.mjs` (new part `wide`; `turnin` unchanged), road-grip, mechanics, obstacles and all-trails on t34, race on k7, k5 and k1, stock, tuning, release, playground, smooth-road, terrain-modes,
hairpins, gears, reverse, jumps, recovery-jobs, arena, city-race, city-convoy, fly, syntax, types.

## The line to follow (`js/guide-line.js`; owner's ask, 2026-12-28)

It was a flat, even orange strip. It is now a run of chevrons pointing the way, laid on the ground: they stay where they are, so they run under the rig as it drives. A thin dark edge keeps them clear of pale rock, a wash of
colour joins them up, and far off, where they are too small to tell apart, they become an even band and fade out. One mesh and one draw call on every trail and road. Its rows are a ring: only the ones the rig has passed are laid again,
at the far end, so it is closer to the ground than before (a row every 0.65 m on a trail, not 1.5) without reading more of it. Widths, spacing and colours are `LOOK` and the uniforms at the top of the file.
Check: `tests/guide-line.mjs` (rows on the ground and in order after driving, backing up and being set down; the colours of the braking line).

## The braking line (`js/brake-line.js`, drawn by `js/guide-line.js`; hourly run 61, 2026-12-26)

Every place has an orange line painted down it. On a paved road (not on trails) it now says how fast is too fast, like Forza's: green where the rig's speed is fine, amber where it is only just,
red and nearly twice as wide where it has to brake (the width is for anyone who cannot tell red from green). `BrakeLine.read` works backwards along the road from 90 m or more ahead: what each bend allows this rig (74% of
its tires' grip as they are now, rain included, or 60% of what would tip it), and what it can still slow down to in time, up or down hill. It turns round with the rig, and wraps at the end of a lap.
Colours follow the speed every frame; the road is read again every 1.5 m. About 0.03 ms a frame. Settings has "Braking line", On or Off; Off is the plain orange line. Boston keeps its brick line instead, and it is not shown while flying.

| Bronco, Wrangler, F-150 Raptor R, 4Runner TRD Pro on k7, k6, k1, k5, a driver 0.22 s late with a thumb's steering | off the road or rolled | mph |
| --- | --- | --- |
| guessing at the bends, normal pace | 21 | 46.1 |
| guessing, brisk | 71 | 45.6 |
| slowing only when the line is red | 1 | 44.9 |

Run 60's running-wide help faded out between 31 and 22 mph so as not to touch graded obstacles. With two or more tires on pavement it now works down to 18 mph and fades out at 13 (`WIDE_MS_ROAD`): the two guessing rows went from 92 together to 73
(10 and 63). Slowing down harder (3.2 m/s each second, not 2.2) gave 69, within the noise, and cost speed: left.

Looked at first: 64 drives on 16 trails at up to 29 mph and 64 at up to 15. At a trail pace rigs stay on the line but for obstacles that need the kit. At 20 mph over rock and snow they run off the edge and slide down the hill: no grip left to steer with, not a fault.

Checks: `tests/brake-line.mjs` (new: four rigs on four roads, both ways along the road, in the rain), and the same 23 as run 60.

## Brake help (`BrakeHelp` in `js/brake-line.js`; hourly run 62, 2026-12-26)

Settings has "Brake help", Off unless it is turned on. On a paved road the rig comes off the gas and brakes itself for a bend it is too fast for, from the same reading of the road as the braking line, so the gas can be held down and
only the steering is left. The gas comes off between 90 and 98% of what the road allows and the brake goes on between 98 and 114%, both over a quarter of a second. The driver's own brake wins if it is harder. It stands aside in reverse,
on the handbrake, more than 2 m off the road, in the air, on the winch or a strap, on the drag strip and at a start line, and it does nothing on dirt.

The gas held to the floor all the way, a driver 0.22 s late with a thumb's steering, on k7, k6, k1, k5:

| | off the road or rolled | mph |
| --- | --- | --- |
| Bronco, Wrangler, Unimog, F-150 Raptor R without it | 210 | 45.3 |
| with it | 1 | 41.3 |
| 911 GT3 RS, Supra, Quattro, DB5 without it | 221 | 52.2 |
| with it | 0 | 48.6 |

The first version kept the gas on until the line turned red and then braked: 3 off, but up to 42 stabs of the brake a minute. Easing off the gas first took that to 17 at most.

**Tried first and dropped: the braking line on dirt.** Eight trails, four rigs, up to 29 mph: 224 off or rolled at 20.6 mph guessing, 67 at 15.6 mph when obeying the line. But a plain speed limit gave 63 at 15.3 mph, so the line knew nothing a slower
driver does not. Rigs there leave nearly straight stretches of narrow bench, bounced 1.5 to 2 m off centre, not bends. A trail line would have to read the drop beside the track (`RaceDriver._shelf` does), and beat that control.

Checks: `tests/brake-line.mjs` now also drives four rigs on four roads with the gas held down, and the same 23 as before.

### The climb, the red wall and the state park (owner, 2026-12-26 late)
Three asks about the land of `k30`, made after the town on Main Street was rebuilt by another hand (that part is not
this section's business and was left alone). All three are in `tools/rig-hero/route66.mjs`; nothing here uses a name
or a design from anywhere else.
- **The scenic drive climbs.** The mesa has two tiers now: the bench over the town (`TOP`, 90 m up) and an upper tier
  (`TOP2`, 200 m up, its foot at `rim2Z`). Rimrock Road is 3.5 km: up the first canyon under two arches on to the
  bench, west along the bench past Valley View (`VIEW`, a pull-out on the rim with the town straight below), then up a
  second canyon under the third arch to the top and the gorge, which is 275 m deep from there. Steepest pitch 15%.
  The road must come at the Sunset Rim from the south-east: the motel wing stands across any other way in.
- **The Red Wall.** The oval's west turn runs up on to rock (`BANK`): a quarter pipe of 30 m radius, 17 m wider than
  the track and 15 m high, under a butte that wraps the turn. `oval.bank` in the meta tells `Town.update` that the
  high line is still on the track, so the lap stays timed. `tests/town.mjs` rides it 8 m up at 47 mph.
- **Thunderhead Buttes State Park** (`PARK`, name mine) is where the highway now ends, east of town under the
  mountains: a paved lot with bays, a sign, a fee hut, restrooms, two shelters and a trailhead board. The highway used
  to run on under the skyline rocks.
- Valley View, the park and the Red Wall are on the Go to list and so on the map; the map's box grew to hold them.

## Reset to factory, and changing rig in the Garage (owner, 2026-12-26)
- **Reset to factory** heads the mods panel (`drawFit` in `App.garage`). The first tap turns the row into a question with
  Reset and Keep; Reset deletes `save.fit[rig.id]`, so tires, lift, gears, suspension, engine, upgrades, induction and
  tire type all go back to stock on that rig only, and every gear card comes off (owner: "take off all the gear cards
  if you click reset"; `save.gear` is one list shared by every rig, so they are off for all of them). Gear a rig comes
  with stays, and so does the Stock capability switch. The garage numbers use the same idea of stock: gear in `comes`
  is inside the stock figures, so only what the player adds shows in red (owner, 2026-12-27). The row counts the mods and cards, and the key is greyed out
  when there are none.
- The owner saw the old rig stay in the live picture after picking another. `GarageView.show` kept the model in view
  until the next one was built, which is right for a mod on the same rig and wrong for another rig. Now a different rig
  drops the old model in the same call and the new rig's print shows until its model is ready. Picking a rig also
  redraws the gear cards (a rig's `comes` gear used to keep the last rig's marks).
- Check: `node client/games/rig-hero/tests/garage-reset.mjs`.
## Running wide on dirt (`WIDE_MS` in `js/physics.js`; hourly run 63, 2026-12-27)

A test driver on real trails at 18 mph (0.22 s late, a thumb's steering) was followed for the seconds before each time it left the trail: 100 times, at full lock for 89% of the way out, with the front wheels on the ground 77% of it, and turning at
only 0.16 rad/s where the grip allows about 0.7. The foot was still in, and the gas takes the front tires' grip first. A driver who lifts at full lock went off, spun or rolled 89 times where the other did 145.

Run 60's help already eases the gas at full lock, but off pavement it only started at 22 to 31 mph. It now fades in between 11 and 15 mph (`WIDE_MS` 5 to 6.5 m/s, was 10 to 14). Nothing else about it changed: aids On only, gas down, wheel past 85%, tail within 16 degrees.

| off, spun or rolled | before | after | mph |
| --- | --- | --- | --- |
| t10 t38 t39 t9 t31 t33 t24 t8, Wrangler, 4Runner, F-150 Raptor R, Quattro, 18 mph | 145 | 84 | 17.9, 17.8 |
| the same at up to 29 mph (fading in from 13 to 18 mph) | 309 | 194 | 20.6, 20.3 |
| fifteen trails it was not tuned on, Wrangler and Bronco, 18 mph | 48 | 27 | 17.5, 17.4 |
| full lock and full gas on level gravel from 18 mph, circle after 3 s | 23 m at 25 mph | 8 to 9 m at 13 mph | |

Lower still (4 to 5.5 m/s: 80), sooner (84 to 104) or harder braking with it (73) was within the noise. Tried first: warning of a drop or rise beside the trail (over 35% between 1.5 and 4 m out) by slowing to 16 mph for it: 80 at 16.4 mph, what a plain speed
limit gives at that speed. So the trail line idea is closed.

Checks: `tests/obstacles.mjs` on all 23 trails (every rating holds), the usual 24, and `tests/track.mjs wide` has four rigs on gravel (12 m at most).

## Less gas for a turned wheel on dirt (`LOOSE_GAS` in `js/physics.js`; hourly run 64, 2026-12-27)

After run 63 the same test driver was followed again at 18 mph. Most of what is left starts one way: a metre off the middle, where the ground beside a narrow trail falls away at 20 to 35%, wheel hard uphill, foot in, and the rig slides sideways down it.

Tried, no better: keeping run 63's help on through that slide (91, 87 and 100 against 84). Then the driver's own keys: Trail pressure 75, sway bar off 74, and Rock mode with Trail pressure 44, 59 and 47 in three rounds where Auto had 75, 75 and 74.
Of Rock mode's four parts it is the pedal: its softer gas alone gave 52, its extra grip 74, its stronger wheel braking 85. Tires that are pulling have that much less to steer with.

So, whatever the mode: off pavement, aids On, the engine gives up to 35% less as the wheel goes from 20% over to 60% over, fading in from 11 to 15 mph like run 63's help. Straight ahead nothing changes, nor below 11 mph, where obstacles are taken. Taking 60% was mixed (49 aired down, 81 at street pressure). Rivals drive without it.

| off, spun or rolled at about 18 mph | before | after | mph |
| --- | --- | --- | --- |
| t10 t38 t39 t9 t31 t33 t24 t8, Wrangler, 4Runner, F-150 Raptor R, Quattro | 84 | 62 | 18.0, 17.8 |
| fifteen other trails, 4Runner, Bronco, Lexus GX | 52 | 36 | 17.5, 17.6 |

A round moves by about 10 on its own, so read these as a quarter to a third fewer. The cost: a climb taken above 11 mph with the wheel turned has less pull.

Checks: `tests/obstacles.mjs` on all 23 trails and the usual 24.

## Traction control at a jog on dirt (`TC_LOOSE` in `js/physics.js`; hourly run 65, 2026-12-27)

The test driver took 33 rigs over Pikes Peak, the Transfagarasan, Holy Cross (t10) and t24. The trail rigs were as before. The dune buggy, the Corvette and the Supra spun at 11 to 20 mph on dirt over and over: the aids fade in from 9 to 22 mph, and a 430 hp buggy of 790 kg comes round before that.
With the switch On, a rig driving only its rear wheels, or a road car with a centre differential (those with a `split`: Quattro, Delta S4, Corvette and the like), now gets full traction control from 4.5 to 9 mph on loose ground.

| four trails (t10 t39 t9 t31), four minutes each | off, spun or rolled before | after | mph before | after |
| --- | --- | --- | --- | --- |
| dune buggy | 45 | 10 | 12 | 16 |
| Corvette ZR1X | 53 | 16 | 13 | 14 |
| Supra | 30 | 11 | 7 | 9 |
| 911 GT3 RS | 14 | 6 | 8 | 10 |
| DB5 | 8 | 3 | 13 | 13 |
| Wrangler, Bronco, old Toyota, in 2H | 11 | 9 | 14.2 | 14.7 |

Not for a trail rig in four-wheel drive: there it cut 50 to 39, but left them stuck 43 times, not 29, and they need the wheelspin to climb. Not on sand, where the spin is the drive (the buggy to 38 mph in 8 s instead of 43). Not on pavement, so launches and burnouts are as they were. Sport and Off are unchanged.

Looked at first: the suspension. On the trails that throw rigs off, the wheels are on the ground 93% of the time at 18 mph, and less or more rebound damping or softer bump damping each did worse (76, 78 and 90 against 50). Left alone.

Checks: `tests/track.mjs dirt` (new: full gas and some steering on gravel from 9 mph, tail under 7 degrees; the Supra's went to 27), obstacles on t34, t10, t38, t9 and t24 (Wrangler not affected in four-wheel drive), the usual 24.

## Traction control at a jog on pavement (`TC_LOOSE` again; hourly run 66, 2026-12-27)

Eight kinds of rig were driven for two minutes each over Salt Lake City, Boston, the Nordschleife, Le Mans, Monaco and the drag strip. All but one were sound (the Grave Digger is wide and tall for a road and runs off it, as it should). The dune buggy on its own sand
paddles, which have little over half the grip of an all-terrain on pavement, came round at nearly every tight corner: the gas spun a rear tire at 15 to 19 mph and it had nothing left to hold the tail.

Run 65's low-speed traction control now also works there, for a rig driving only its rear wheels while it is turning (the wheel over by 10 to 40%, or the nose still swinging: the first version let go as soon as the driver steered into the slide). It goes by the rig's speed in
any direction, not forward only, so it stays on in a slide. Straight ahead it does nothing, so launches and burnouts are as they were, and Sport and Off are unchanged.

| dune buggy, two minutes each | off or spun before | after | mph before | after |
| --- | --- | --- | --- | --- |
| Salt Lake City (k20) | 13 | 0 | 18 | 49 |
| Nordschleife (k1) | 9 | 2 | 25 | 45 |
| Le Mans (k2) | 5 | 2 | 24 | 44 |
| Monaco (k5) | 9 | 1 | 22 | 33 |
| Boston (k21) | 12 | 5 | 5 | 24 |

Checks: `tests/track.mjs dirt` has the buggy round a tight corner on pavement (tail under 4 degrees, was 6), and the same 28 as run 65.

## Holding the wheel over tightens the turn (`WIDE_T`, `WIDE_DEC`, `WIDE_BRAKE`; hourly run 67, 2026-12-27)

First, rain: four road cars and trail rigs on six paved places and three trails, dry and wet, with the test driver slowing a little for the wet. In all they went off, spun, rolled or stuck no more often wet than dry (single runs differ either way, and one 70 s run each is a small sample), so nothing was changed there.

What the same runs showed was a stock Wrangler leaving Pikes Peak and the Transfăgărășan at 45 to 55 mph, wheel at its stop, gas down. Run 60's running-wide help was on, but it waited 0.8 s and then took off only 2.2 m/s each second with at most 15% brake.
On pavement, with aids On, it now starts after 0.4 s, takes off 3 m/s each second and may use 30% brake. Loose ground keeps the old figures, and so do all the cases it leaves alone (flicks, slides, Sport and Off, winged cars, computer rivals).

| | before | after |
| --- | --- | --- |
| Six rigs, four mountain roads and circuits, a driver who takes bends too fast, 70 s each, 48 runs: off the road or rolled | 69 | 51 |
| of those, rolled | 9 | 5 |
| Average speed | 44.4 mph | 43.8 mph |
| Wrangler, full lock and gas from 45 mph: circle in the third second | 47 m | 37 m |
| Supra, the same | 30 m | 23 m |
| Wrangler, full lock and gas from 35 mph: turned in four seconds | 80 degrees | 98 degrees |

Slowing at 4 m/s each second kept a few more on the road (47), but braking that hard takes grip from the turn: a GT3 RS held 0.96 g at 60 mph where it should pass 1 g, and `tests/track.mjs corner` failed. At 3 it holds 1.05 (1.11 before).

Checks: `tests/track.mjs wide` has tighter limits on the circles. The full 28 were run with the stronger version (all but that one passed), then track and the 17 that touch pavement again with this one.

## Hints that know when to stop (`Coach` in `js/coach.js`, `reset` in `js/game.js`; hourly run 68, 2026-12-27)

`tests/coach.mjs` has a made-up player do exactly what the hints say. It had only been run with the six old starting gear cards, winch included, and new players now start with none (`GEAR="" node tests/coach.mjs <rig> <trails>`).
Without a winch a road car on a rough trail was told "Try another line" for ever.

- After three other lines at one spot (a rig that got out needed no more than that at 152 of 169 places) the hint is "Beaten here without a winch. Back to trail sets you down just past it." (with a winch: "Nothing left to try here.").
- Back to trail then does that on the first press. It always did on the third, and still does without the hint. It costs the same 30 seconds.
- Not in a race, where it takes three presses as it does for the computer's rigs, nor in the Playground or the arena.
- The hints forgot what had been tried 8 m from the spot, and backing up for another go can be 8 m, so the same list came round again. They now forget 8 m further along the trail (or 40 m back). The convoy rig's own use of the hints is as it was.

| no gear cards | on its way before | after | time at a place before | after |
| --- | --- | --- | --- | --- |
| Supra, t10 | 39 of 95 | 76 of 86 (49 set down past it) | 75 s | 45 s |
| DB5, t22 | 52 of 61 | 53 of 54 (6) | 28 s | 19 s |
| Wrangler, t10 and t38 | 53 of 53 | 53 of 53 (0) | 13 s | 13 s |

Three more road car runs were too slow to finish before the change in the time given, so they have no "before": 911 on t38 148 of 148 (134 set down past), Corvette on t24 83 of 84 (66), Supra on t9 155 of 166 (83).

Checks: a Wrangler with the old gear cards on all 23 trails (573 of 575 places, none set down past), new `tests/coach-ui.mjs` (the hint and the press in the real game on a phone), mechanics, syntax, types. Physics untouched.

### The same with stock equipment, and the convoy rig (hourly run 69, 2026-12-27)

`GEAR=stock node tests/coach.mjs <rig> <trail>` with eight trail rigs on t10 and t24: following the hints got them on their way at 393 of 411 places, 20 s each. So those rigs need nothing more, with one fault: a mud-packed rig was told
"A burst of wheelspin throws it clear" 16 times running. It is now called twice at most at a spot, then the next idea. No run repeats it more than that any more; the totals hardly move (it was one place).
Tried and taken out: calling the second and third line after 2.5 s instead of 5 (396 of 411 and 19 s, no more than chance).
The convoy rig keeps up as well with no gear cards as with lockers (t10 with a Jimny and a 4Runner, t24 with a GX: the same counts): it always has a shovel and a winch of its own.
Checks: coach (the old gear, three trails), coach-ui, convoy on t10 and t24, mechanics, syntax, types. The oldest Toyota with stock equipment is under the test's 96% (51 of 54), as it was before.

## Down the steepest trails with every rig (hourly run 70, 2026-12-27)

The three steepest 30 m descents of each of the 23 trails, eight rigs, nine seconds each: feet off in 4H and in 4L from 5.6 mph, and 70% brake from 13 mph (1,656 drives). Brakes and low range were sound. Two faults:

- **The road above The Steps on Black Bear Pass (t9, 10,198 to 10,208 m) leaned 35 degrees over the drop.** `shelves.mjs` leaves 24 m either side of a named obstacle as surveyed, so the 3.2 m bench stopped there and the bare hillside
  came through. Where the road leans over more than 20 degrees (`LEAN`) it now goes to 14 m from the obstacle (`NEAR`). Of all shelf trails only this stretch met that, so nothing else in the trail files changed; The Steps itself is untouched and every obstacle grade on t9 holds.
- **A stick shift rig's engine cut out down a steep hill.** Holding the rig back with nearly all it has was taken for lugging to a standstill (`STALL_T`, "it stalls"), so for two seconds nothing held it. Now it only stalls while pulling.

| | before | after |
| --- | --- | --- |
| Off the road by 4 m or more in high range, feet off (of 552) | 13 | 3 |
| Over 14 mph in high range, feet off | 32 | 12 |
| Off by 4 m or more on the brakes | 9 | 1 |
| Above The Steps, feet off in high range: top speed of the eight rigs | 18 to 24 mph, all off by 10 m or more | 6 to 8 mph, none off |

What is left is a natural 3 m ledge on t17 at 2,248 m and a switchback on t9 at 11,416 m taken too fast. Other places where the driven line leans over 25 degrees for a metre or two (t36, t37, t8, t3, t38) are boulders, left as they are.

Checks: 30 (the usual, plus shelves, convoy and obstacles on t9), and `tests/wheels-ground.mjs` has the Willys and the Jimny rolling down 24 degrees (the Willys reached 32 mph before, 6 now).

## Steering down a hill in low range (`EB_*` in `js/physics.js`; hourly run 71, 2026-12-27)

A computer driver took four rigs down every trail end to end. The widest, the F-150 Raptor R, left the plain road 43 times in over 200 km, 32 of them on Black Bear Pass (t9), at 7 mph with the wheel at full lock.
Off the gas in low range, engine braking could use every bit of the tires' grip, and it left some to steer with only once a turn had been held for a while. Down a hill the rig went straight on until then.

Now a turned wheel gets its share at once. It counts above a jog (`EB_JOG`, 3.6 to 5 mph), down a slope (`EB_DOWN`) and while all four wheels are pressed down (`EB_FIRM`).

| Off the plain road, t9 from 5 km to the end | before | after |
| --- | --- | --- |
| Wrangler at 12 mph | 23 | 13 |
| Wrangler at 7 mph | 61 | 19 |
| F-150 Raptor R at 7 mph | 62 | 18 |
| Jimny at 7 mph | 14 | 9 |

| Full lock for 2.5 s from 8 mph, 4L, off the gas, gravel: degrees turned | 8 degree slope | 12 | 14 | 16 |
| --- | --- | --- | --- | --- |
| Wrangler | 21 to 23 | 9 to 20 | -1 to 18 | -8 to 14 |
| F-150 Raptor R | 17 to 19 | 9 to 20 | 2 to 20 | -2 to 20 |

The first version had no slope or wheel load condition. It turned better still (31 degrees on 16) but moved seven obstacle ratings. Only above 5 mph kept the ratings and lost the gain (54 off, not 19).
**Hell's Gate (t34) is close to a coin flip** for a locked Wrangler on 35s: over 28 starting lines it got through 15 times before and 14 after, so its rating of 3 rests on which three lines the test takes. Left as it is.

Checks: obstacles on all 23 trails (every grade holds), track, road-grip, mechanics, all-trails t34, race, stock, tuning, release, playground, smooth-road, terrain-modes, hairpins, gears, reverse, jumps, recovery-jobs, arena, city-race,
city-convoy, convoy, fly, brake-line, syntax, types, and a new line in `tests/wheels-ground.mjs` (full lock down 14 degrees).

## The Grave Digger on a paved road (`WIDE_MS_REAR`, `WIDE_BACK` in `js/physics.js`; hourly run 72, 2026-12-27)

A careless driver (the one from "Running wide") took 34 rigs over seven places. On pavement most hold the road; the Grave Digger left it again and again. Its rear wheels let go of the steering at 22 mph, above that it corners
like any tall rig (0.6 g), and the help for a rig running wide had been left off it because it needs those wheels lower down. On pavement it now has that help, above 22 mph (all of it from 27). Loose ground and the arena are as they were.
When the wheel is let go its engine comes back over 0.6 s: 1,450 hp at once swung it 3.5 degrees a second the other way (`tests/release.mjs`).

| Grave Digger, aids On | before | after |
| --- | --- | --- |
| Off the road by 4 m or more, or rolled: 15 drives of 2 minutes on k7, k6, k1, k5, k2 | 79 | 23 |
| Rolled | 5 | 1 |
| Average speed | 47 mph | 42 mph |

Tried and dropped: the same on dirt. It went off t38 and t10 as often as before; the truck is wider than those trails.
Also seen: the dune buggy rolled twice in ten of these drives, the K5 and Hitch run off now and then.

Checks: track (new line: full lock and full gas from 45 mph), release, arena, playground, road-grip, jumps, hairpins, race, city-convoy, mechanics, obstacles and all-trails on t34, syntax, types.

## A dip in a bend (`LAND_AFTER`, `AERO_ZETA` in `js/physics.js`; hourly run 74, 2026-12-27)

Where the road drops away for a moment (a crest, a dip, a broken edge), low cars on stiff springs pattered: down, up, down, four or five times, and ran
wide while they did. Run 44 had taken the bounce out of landings, but only after 0.45 s in the air, and a 12 cm drop is over in 0.1 s. Any flight of
0.06 s or more now counts. The springs that carry a winged car's downforce were also half as damped as they needed to be: `AERO_ZETA` 0.5 to 1.

| 60 mph, half the wheel held, road drops 12 cm | hops after touching down | cornering lost |
|---|---|---|
| 911 GT3 RS | 4 to 1 | 1.05 to 0.39 s |
| Supra | 2 to 2 | 0.88 to 0.45 s |
| Corvette ZR1X | 4 to 1 | 0.90 to 0.40 s |
| Red Bull RB1 | 5 to 1 | 1.66 to 0.37 s |

"Cornering lost" adds up how far the bend fell short of what it was before the drop. Trail rigs already took this in one bounce and are
the same to within 0.1 s. Ordinary laps of k1, k6 and k7 are the same too: smooth roads hardly ever throw a car. 0.03 s was tried first: the Corvette on gravel
then took 1.17 s to straighten when the wheel was let go (0.53 s before and now), found by `tests/release.mjs`. `tests/jumps.mjs` guards the hops.

## Ground and rock, rebuilt

This pass applies to numbered off-road trails on Medium and High. Low uses the old plain material,
cover and dome geometry. Road, city, track and arena IDs keep the old rendering path. No changes to
surface queries, obstacle data, grip, heights, collision, tree placement or the rig. No new downloads.

- In `js/scenery.js`, `weatheredRock` makes eight seeded profiles each for granite, sandstone,
  woodland stone and creek cobble. The cap follows the 2.4-power driving surface. The shoulder and
  outline carry the breaks in the stone. Split normals at the broken lip, a dark base, pale crown,
  joints and local growth replace uniform flat shading. Each body has 300 triangles plus 65 for the
  apron. A tile shares one indexed mesh so different families do not require separate draws.
  Moved stones refit to the soil. Their apron stays behind while the tile is active.
- `Forest` places instanced groups of cobble and chips along the margins, on creek beds and in
  concave ground. They follow the slope and disappear with short cover. Hardwood tiles share one
  stone batch each. No new transparent surfaces or motion.
- In `js/terrain-view.js`, trail vertices carry ground coverage separately from gloss. Near a
  transition, photo brightness biases the winning surface and its relief. The vote softens with
  distance. Relief still samples only the dominant material per projection. A directional grain
  and patches of dried straw break up meadows. The dense grass mesh remains High only.
- `trailMargins` stores signed path offset, local concavity and a mask for damp soil at trunks.
  The shader draws pale wheel lines, a rough crown, darker hollows and rubber on stone. A seeded
  repeating texture adds hardwood leaves or conifer needles, cones, sticks and exposed wood.
  The wood is a surface pattern. Individual roots do not trace back to particular trees.
- Bedding, joint shadows and lichen vary over outcrops. Sandstone also gets cross beds, varnish,
  weathering pits and pale deposits in depressions. These are shading effects. Distant sheets
  vary their tint with existing samples. The original weather, tracks and rut overlays remain.
  Up to two new close reads (woodland litter and fine grit). Grit fades out by 9 m and requires
  `uFine`. No additional reads on Low or the far sheet.

### Verification against main at a3181755

From `client/games/rig-hero/`, run `node tests/rock-profile.mjs t6,t9,t34,t38,t3`. Rays on a sloped
plane across all 32 profiles found a maximum error of 3.29 cm on a 3.25 m rock. On baked terrain,
1,630,260 triangle centres within 70% radius were checked against individual rock profiles plus
ground and cuts. Worst error 4.92 cm. This samples the surface and does not bound every possible
contact during movement or rut deformation.
The full runs used `node tests/perf.mjs t34,t9,t6,t38,k6 medium 393 852 3` and its Low equivalent.
Each pair reads main → branch. Both ran concurrently in headless Chromium 158 with SwiftShader,
three logical CPUs apiece, while other browser checks were active. This machine has no phone GPU.
The times vary substantially even for unchanged code. No physical iPhone or iPad was tested.

**Medium, full run during development.** The first three scenes loaded before the final shader
shortcut. The follow-up below measures the final trail code. Paved k6 uses the same rendering path
on both versions.

| Trail | Calls | Triangles | drawMed (ms) | Draw change | tickMed (ms) |
|---|---:|---:|---:|---:|---:|
| t34 | 244 → 240 | 1,030,253 → 1,077,923 | 17,730.4 → 18,162.9 | +2.4% | 19.5 → 36.1 |
| t9 | 390 → 385 | 2,064,098 → 2,075,982 | 28,788.7 → 31,295.3 | +8.7% | 55 → 24.9 |
| t6 | 430 → 428 | 1,760,291 → 1,825,411 | 25,623.5 → 25,433.4 | -0.7% | 35 → 58.6 |
| t38 | 382 → 386 | 2,127,226 → 2,147,418 | 12,958.6 → 12,138 | -6.3% | 16 → 19.8 |
| k6 | 416 → 416 | 1,855,902 → 1,855,902 | 8,550.5 → 9,094.5 | +6.4% | 12.9 → 14 |

**Low, full run.** Every call and triangle count matches. Wall-clock parity was not demonstrated.
The separate `node tests/perf.mjs t34,t9 low 393 852 3` check repeated the same counts.
Its draw and tick medians in ms were 456.2 and 3.1 on t34, 753.8 and 6.4 on t9.

| Trail | Calls | Triangles | drawMed (ms) | Draw change | tickMed (ms) |
|---|---:|---:|---:|---:|---:|
| t34 | 121 → 121 | 342,853 → 342,853 | 929.1 → 818 | -12.0% | 3.7 → 8.7 |
| t9 | 160 → 160 | 467,447 → 467,447 | 884.6 → 1,041 | +17.7% | 4.5 → 7.1 |
| t6 | 134 → 134 | 385,494 → 385,494 | 796.6 → 849.8 | +6.7% | 4.7 → 11.2 |
| t38 | 132 → 132 | 424,679 → 424,679 | 755.8 → 736.5 | -2.6% | 5.1 → 3.6 |
| k6 | 194 → 194 | 519,241 → 519,241 | 1,213.3 → 886.5 | -26.9% | 5.8 → 9.7 |

**Medium, final trail comparison.** After the first run, the shader skips height competition on
uniform ground and skips litter outside dirt. Static instanced scenery retains its identity transform.
This paired run used `PARTS=0 node tests/perf.mjs t9,t38,t34,t6 medium 393 852 3` without CPU pinning.
It includes real drawing and pixel readback, omitting only the post-measurement breakdown by scene
object. Compare within a pair, not across runs.

| Trail | Calls | Triangles | drawMed (ms) | Draw change | tickMed (ms) |
|---|---:|---:|---:|---:|---:|
| t9 | 390 → 385 | 2,064,098 → 2,075,982 | 5,915.8 → 6,363.3 | +7.6% | 10.2 → 7.6 |
| t38 | 382 → 386 | 2,127,226 → 2,147,418 | 5,767.2 → 5,583.1 | -3.2% | 10.2 → 10.8 |
| t34 | 244 → 240 | 1,030,253 → 1,077,923 | 2,673.8 → 2,535.1 | -5.2% | 7.9 → 6.3 |
| t6 | 430 → 428 | 1,760,291 → 1,825,411 | 3,279.1 → 3,207 | -2.2% | 8.4 → 8.8 |

The call and triangle limits passed. The timing limits did not consistently pass. In particular,
t9 exceeded +5% draw time and tick time rose by 0.6 ms on t38 and 0.4 ms on t6 in the final pair. The same test on the unchanged
paved path also varied beyond the target. These are measurements of this host, not phone frame rates.

- `tests/trees.mjs`, `trail-trees.mjs`, `wheels-ground.mjs`, `pace.mjs`, `stands-on.mjs`, `night.mjs`
  and `hud-overlap.mjs` passed (13,312 HUD layouts). The night test needed the existing shared Wrangler
  image restored to the local checkout. No asset was changed.
- `tests/obstacles.mjs` needs an ID. Passed t34, t9, t6 and t38. On t3, 15/16 held. Otter Stairs
  failed the 15% taller case exactly as on main, with identical output. No grades were edited.
- Inspected 48 PNGs using `tests/shot.mjs` in a 1280 × 720 touch context, before and after, with
  chase, 1.5 m and 40 m views. Locations in metres were t6 at 86 and 5651 (Juniper Rock Pile),
  t9 at 70, t38 at 384, t3 at 408 and t34 at 1240 (rock climb) and 8100 (sand). Additional chase
  pairs covered t38 rain, t9 snow and t6 night. These were captured during development, before the
  last static transform optimization. The route guide stays visible. Weather overlays and lighting
  remain active. The far ground still relies on coarse source data and cannot show individual joints
  at the horizon.

## Creeping through soft ground (`CREEP` in `js/coach.js`; hourly run 75, 2026-12-27)

On street pressure most heavy rigs plough through sand, mud and snow at 1 to 4 mph with the gas held flat (Hummer EV in sand 1.2 mph; aired down, 99). That is what
airing down is for, but the hint that says so only came to a rig standing still, and a creeping one is never quite still. Now 2.5 s of digging below 5 mph with the gas down brings the
hint as well: only the ones that take a tap and keep the rig moving (4 high, the terrain mode, air). The convoy rig has had its own way out since run 45 and is as it was.

The player of `tests/coach.mjs` (does only what the hints say), stock equipment, first 3 km:

| average mph, before to after | t17 | t18 | t31 | t25 |
|---|---|---|---|---|
| Hummer EV | 4.9 to 6.7 | 5.6 to 7.6 | 6.6 to 8.6 | 6.1 to 6.8 |
| Wrangler | 8.1 to 9.1 | 9.1 to 9.3 | 10.0, same | 6.9 to 7.4 |
| F-150 Raptor R | 6.3 to 7.6 | 9.3 to 9.4 | 10.1, same | 7.5 to 7.7 |
| Tacoma TRD Pro | 6.5 to 7.9 | 8.3 to 8.4 | 8.2 to 9.0 | 6.0 to 6.3 |
| G-Class | 7.1 to 7.9 | 8.4 to 8.1 | 8.8 to 8.6 | 6.1 to 6.0 |
| Willys | 8.2 to 8.3 | 7.8 to 8.0 | 8.9, same | 5.3, same |

Physics untouched. Looked at first and found sound: a swerve of one lane and back, and full braking in a bend, in 17 rigs at 35 to 70 mph on pavement, dirt and gravel
(tail out 12 degrees at most in the swerve, nobody on two wheels).

## Two places on the plain trail that stopped everyone (`ease` in the trail files, `tools/rig-hero/ease.mjs`; hourly run 76, 2026-12-27)

The ground along all 23 trails was searched for places with no obstacle named that lean over 26 degrees or climb over 38, and eight rigs were driven over each of those and over
every unnamed place that had stopped a rig on the way. Most are sand or mud that wants the tires aired down, and then they go. Two were faults:

- **t25 (Firebreak), 2,447 m.** The way out of a creek leaned 20 degrees into a pool over a metre deep, and every rig slid into it. Drivers of the real ford would not have that hole beside them.
- **t36 (Pritchett Canyon), 5,518 m.** The mapped line crosses a ledge leaning 38 degrees. The Willys, FJ40 and Jimny went over, the rest took three tries. Nothing warned of it.

`ease` is the same thing as `shelf`: a bench level across, with the line's own rise and fall, 3.2 m wide with banks either side. Tires aired down, 24 tries each, then the whole trail on street pressure:

| | t25 before | now | t36 before | now |
|---|---|---|---|---|
| Got over, of 24 | 0 | 24 | 11 | 24 |
| Willys: back to trail / rolled, whole trail | 4 / 3 | 1 / 0 | 27 / 13 | 24 / 11 |
| Jimny | 3 / 0 | 0 / 0 | 12 / 5 | 9 / 5 |
| FJ40 | 3 / 0 | 0 / 0 | 34 / 9 | 31 / 7 |

What is left on t36 is at its rated obstacles. Black Gap's sand bank (t31, 5,279 m: the Hummer's place in the backlog) was tried too: easing it from 40 to 23 degrees changed nothing, on street
pressure no heavy rig climbs sand like that, and aired down seven rigs of eight already did. It is left as surveyed. `tests/shelves.mjs` drives three rigs over each eased place.

## Out of pull (`LUG_FOR`, `HOLDS`, `labours` in `js/coach.js`; hourly run 77, 2026-12-27)
Every check drove rigs on their own tires. Built up in the Garage (40s, 3 in of lift, Crawl suspension, a roof tent, a 1,000 hp swap)
they swerve, brake and corner about as well as stock, but a small engine on big tires got stuck far more: a Jimny on 40s needed 23
resets on Holy Cross (t10) with the computer driving, not 3. The pull is there in low range (a Willys on 40s climbs 55% from a stop). In high
range at 10,500 ft, with a third of the power gone, it is not: the tires hold, the engine is flat out, and the rig creeps or stalls.
The hints then called lockers, tire pressure and other lines, and 4L only past 11.5 degrees of grade.
- **High range, gas down, all four tires holding, under 5 mph for 2.5 s:** "The engine is out of pull. Stop and shift to 4L." First, and
  before the rig is quite stuck. Not for electric rigs, and not while a wheel slips or hangs, where the old order still holds.
- **The same in 4L, once stuck:** "Out of pull even in 4L. Back up and take a run at it.", twice at most, and with gears too tall for the tires it adds
  that deeper axle gears in the Garage would help. The convoy rig follows both.

`tests/coach.mjs` (a player who does only what the hints say), places it was left stuck / seconds a place, before and after:

| | before | after |
|---|---|---|
| Willys, 40s, t10 t38 t24 | 17 of 105, 33 s, on its side 13 | 3 of 104, 12 s, on its side 4 |
| Jimny, 66s, t10 t9 | 99 of 355 and set down past 141 more, 55 s | 18 of 187 and none, 19 s |
| Jimny, 40s, Crawl, t10 t38 t24 | 0 of 31, 25 s | 0 of 31, 12 s (first hint only) |

Rigs on their own tires come out the same (Wrangler, Willys, Jimny). The check now also puts a Willys on 40s and a stock Wrangler on a 22% grade
at 10,500 ft: the first is told 4L and nothing else, the second nothing. What is left is a Jimny on 66s, which is simply too weak for them.
The winch was measured too, for the first time: pulled over 26 obstacles rated 4 and up, a G-Class and a Jimny got over 49 of 52 on the
line alone, with 2 rollovers. Nothing changed there.

## Traction control on a trail rig built up past what it weighs for (`TC_WILD` in `js/physics.js`; hourly run 78, 2026-12-27)
Run 65 left trail rigs in four-wheel drive their wheelspin at a jog, because they need it to climb. A build with the 1,000 hp class swap, stage 3 and
twin turbos on 37s has up to 580 W/kg, more than the Corvette ZR1X (418), and with aids On and a careless driver it swung round at 11 to 25 mph all over the dirt
trails. The jog-speed traction control now counts for those as well, fading in from 180 to 260 W/kg in 4H. No trail rig as built reaches 180, so
nothing changes for them; not in 4L, not on sand, and Sport and Off are unchanged.

A made-up careless driver, two minutes on each of 14 trails, five rigs (Jimny, Bronco, Wrangler, G-Class, FJ40) with that build:

| | before | after |
|---|---|---|
| spun, rolled, stuck or off the trail | 242 | 177 |
| rolled over | 31 | 24 |
| stuck | 21 | 13 |
| seconds off the trail | 833 | 644 |
| average mph | 22.7 | 23.4 |

## Sticky tires on a tall rig (`HOLD_UP`, `upright` in `js/physics.js`; hourly run 79, 2026-12-27)

The Garage sells performance tires and slicks to anything. No run had driven them. On three paved roads (k1, k6, k7) with the careless
driver, a rig on slicks went off or rolled far more often than on the tires it came on, at the same cornering speeds. The extra
grip lifted the inside wheels, rollover control (`guard`) then took up to half of the side grip away and gave it back over 0.6 s,
and the rig ran wide or came back too fast. The steering and stability control were also reckoning with grip the rig could not use,
and the running-wide help took the rubber for wings and stayed off (`WIDE_AERO`).

Now stickier tires than the rig's own hold sideways up to 0.7 of what would tip it (`HOLD_UP` times half the track over the height
of the weight), and never less than 1.06 times its own tires. Only on pavement, only with speed for the aids to be working. Pulling and braking keep
all the grip. `wh.muNow`, which the steering, stability control and running-wide help use, has the same limit. A rig on its own tires, or on less
sticky ones, is not touched: the drives come out identical.

Seven rigs on slicks (Wrangler, Bronco, Raptor R, G-Class, Jimny, GX, R1T), off the road or rolled, 21 drives a row unless said:

| | before | after |
|---|---|---|
| careful in bends | 13, 43.9 mph | 1, 45.8 mph |
| usual | 27, 45.3 mph | 10, 47.2 mph |
| pushing | 53, 45.8 mph | 31, 48.0 mph |
| usual, 1,000 hp class engine (14 drives) | 31, 46.7 mph | 19, 46.9 mph |

Performance tires, usual: 9 to 6. Six sports cars on slicks, 18 drives: 4 to none (measured with a limit of 0.66).
The price: held at 60% of the wheel a tall rig on slicks corners about 5 to 12% less hard (Wrangler 0.79 to 0.76 g, Raptor R 0.87 to 0.77), still well above its own tires
(0.64, 0.65). What is left is mostly one wheel dropped off the pavement, where slicks have next to nothing, as their note says.
Limits from 0.55 to 0.78 were tried: 9 to 12 events, so it is not finely balanced. Check: `node tests/track.mjs sticky`. Not driven by hand.

Looked at in the same survey and sound: big engines in sports cars on paved roads, the same in the rain, and 40s with a lift and a tent on five trail rigs.

## Driving a trail back the other way (`metT`, `MEET`, `placeBehind` in `js/convoy.js`, `backM` in `js/game.js`; hourly run 80, 2026-12-27)

Nobody had tried turning round. Two things went wrong:

- **The convoy rig was in the way.** It backs up for you along its own tracks (`_makeWay`), about 70 m, and then it had nowhere to go. Two convoy rigs on
  twelve maps, four places each, two minutes of driving back (96 drives): you were held up 27 s a drive, and in 8 of them over 40 s, most of those for good.
  And when it was set back "behind you" it went by the trail's direction, which put it in front of you again.
- **Back to trail turned you round** to face the trail's end, and the lift past a spot (third press) put you back on the side you had come from.

Now, nose to nose with you on the gas or closing on it, the rig still backs up, but after 3 s standing or 9 s backing (`MEET`) it is set down behind you: "is behind you now."
Behind you is the way you came from, whichever way that is. Held up 6 s a drive, 10 s at most, on the same 96 drives. Backing up for another go at a ledge is as before:
you face away from it then. On a strap, sent ahead, or in recovery jobs nothing changes.

The game counts metres driven back down the trail (`backM`, up to 40; driving forward counts down). Past 24 m, Back to trail sets the rig down facing that way, 6 m
further up, and the lift past a spot goes 10 m down the trail. Not in a race. Retry, Skip, Go to and the last checkpoint face forward as always.

Checks: `tests/convoy.mjs` (turns round on t34, t10 and t17), `tests/coach-ui.mjs` (Back to trail both ways in the real game). Not driven by hand.

Same run, looked at and sound: rain (six trail rigs, 18 drives each: none off the road at an ordinary pace; 9 off or rolled only at a pace that is on the edge in the dry),
and 17 kinds of Garage build on dirt (suspension setups, tires, gears, engines, turbos, heavy loads): about as many mistakes as the rigs as they come.

## The hints call on your convoy rig (`mate` in `js/coach.js`, `_mate` in `js/game.js`; hourly run 81, 2026-12-27)

The tow strap from a convoy rig sent ahead gets a stuck rig out nearly every time, which no run had tried: a Supra and a Bronco, eight trails, 149 places,
ahead at 143, out at 141, about 11 s of pulling each. But the hints never mentioned it. A low road car with no gear cards was told to back up three times and then to be set down past.

Now, with a convoy rig and one other line tried, the hint is "Ford Bronco can pull you out. Send it ahead with the Convoy key (J) and hold still.", then "Ford Bronco is in place. Hook the tow strap (U).",
and 12 m on "You're through. Take the strap off (U)." If it is already in front and in reach, the strap is called at once. Once a spot; after that the old order goes on.
While it pulls nothing else is called unless you stand still for 10 s: the first version told you to back up against the strap. Not for a friend's rig, recovery jobs, races, the arena or the Playground.

`MATE=<rig> node tests/coach.mjs` drives with a convoy rig, `MATE_OFF=1` keeps the hints from calling on it, `FROM` and `TO` take a part of a trail. No gear cards, nine drives
(Supra on all of t24 and on t10; ZR1X t31; GT3 RS t22; DB5 t38; DeLorean t6; dune buggy t35; old Toyota t10; Bronco t24, 1.5 km each): set down past a spot 80 times of 156 before, 8 of 139 after;
the strap was called at 96 and got the rig out of 82. A place takes longer (28 s before, 42 after, on t24), since the rig is pulled through and not lifted over. The off-roaders never needed it.
Where it fails: the convoy rig cannot get past you in 40 s on a narrow bit (t24 at 1559 m, t7 at 154 m), or the strap comes off.

Checks: `tests/coach-ui.mjs` (the three lines and the strap in the real game on a phone), coach, convoy, recovery-jobs, skip, mechanics, syntax, types. Not driven by hand.

## Stuck on trail control (`Coach.watch` in `js/coach.js`; hourly run 82, 2026-12-27)

Trail control was surveyed over whole stretches for the first time: feet off the pedals, only steering, in 4L on 20 psi. 1.5, 3 and 5 mph, up to eight trail rigs, nine trails,
about 24 km in all: it held its pace nearly everywhere and stood still twice (t22 at 616 m, t7 at 264 m). A made-up foot holding the same pace stood still 15 times. So the system itself is left alone.

The fault was in the hints. They watched the pedal, and on trail control nobody presses it, so a rig standing there spinning was never told a thing.
Now trail control pushing counts as the pedal down. Where the rig is out of pull the hint is "Trail Control only creeps. Switch it off (K), back up and take a run at it." (Crawl Control on the Toyotas and the Lexus).
The hints for creeping through soft ground still go by the pedal, since creeping is what trail control is for.

`CRAWL=1 node tests/coach.mjs <rig> <trail>` drives on trail control. Six drives of 900 m with no gear cards (Supra and old Toyota t24, GX t9, DeLorean t6, Wrangler and GT3 RS t22): before, 20 places where it stood
90 s with no hint, out of none; now stuck at 43 (a place counts as soon as a hint shows), out of all 43, 18 of them by being set down past, 27 s each. `tests/coach.mjs` also drives trail control into a bank and up a plain grade.

Tried and dropped: a hint to switch trail control on when stuck. On eight drives, before or after the lockers, it got nobody out who was not out anyway.

Checks: coach (both ways), coach-ui, convoy, split, mechanics, models, syntax, types. Physics untouched. Not driven by hand.

## Steering with keys (`KEY_*`, `Input._keyRate` in `js/input.js`; hourly run 83, 2026-12-27)

The touch pad, the thumbstick and tilt had each been tuned; the arrow keys never had, and split screen and four on two laptops make them matter. A key took the wheel to full lock in 0.4 s at any speed,
so a tenth of a second was a quarter of the lock, at 70 mph as at a walk. The same made-up driver left the road, spun or rolled 38 times in 34 drives on keys and 13 on a stick, and the rig's nose wandered 3 to 7 times as much.

Now, from 2 mph up and fully by 16: out at 1.4 of the lock a second, not 2.6, and past 0.4 of the lock at 0.56 (full lock is 1.4 s, a key held on purpose); back to the middle at 6, not 4; the other key
through the middle at 7, not 2.6, which catches slides. At a walk, with the handbrake, and in the air: as before. Touch, stick and tilt untouched, physics untouched.

Measured with two kinds of key driver (0.2 s late; one eases off early, one late), 34 drives each of 22 s, ten rigs, k6, k7, k1, k30 and six trails, half of them not used for tuning:

| | off, spun or rolled | seconds off the road | mph |
|---|---|---|---|
| paved, before / now | 11 / 3 | 56 / 19 | 32 / 39 |
| dirt, before / now | 18 / 4 | 69 / 12 | 15 / 17 |
| all, driving aids off (one driver) | 66 / 49 | 221 / 167 | 21 / 22 |

A third kind of driver, who taps towards an exact wheel angle, did about the same before and after. Slower or quicker rates than these were worse on one ground or the other.

Checks: new `tests/keys.mjs` (18 drives: 16 before, 2 now), mechanics, thumb, gamepad, kid, fly, release, split, drive, syntax, types. The driver is made up: nobody has tried real keys.

## Hot tubs on Hell's Revenge (`tools/rig-hero/hot-tubs.mjs`; owner, 2026-12-27: "disappointed that Hell's Revenge doesn't have any hot tubs. Add a section of all the hot tubs")

- **They were in the ground already.** The tubs are potholes in the sandstone, and the 1 m USGS lidar the trail is baked from has
  them as closed bowls. The route map's line goes a few metres to the side of each, so nobody drove into one. Filling the
  surveyed ground from below finds the bowls. The tool takes the line through three of them, as the side tracks on
  OpenStreetMap do (© OpenStreetMap contributors, ODbL, read 2026-12-28), and adds 56 m to the trail.
- Where, in metres along the trail now:

| Tub | Metre | Bowl (survey) | Known from |
| --- | --- | --- | --- |
| Devil's Hot Tub | 5,867 | 10.7 by 7.0 m at 1.7 m up, 3.7 m to where it spills | mapped side track (way 947389791) goes through it; name by description |
| Car Wash | 5,941 | 11.0 by 5.6 m at 0.6 m up, 0.8 m to where it spills | name by description |
| (no name) | beside 5,917 | 8.4 by 4.6 m at 1.7 m up, 2.8 m to where it spills | the mapped track goes round it, and so does ours |
| Mickey's Hot Tub | 6,369 | 6.9 by 3.7 m at 1.4 m up, 2.4 m to where it spills | mapped by name (node 8669825415, way 935565491) |

- **The names of the first two are a reading, not a fact.** Guides agree there are three tubs (moabadventurecenter.com,
  schwarttzy.com) and that Devil's is the widest and deepest, the Car Wash the shallowest and right beside it, and
  Mickey's farther on. The bowls are matched to that by their measured size. One guide has the Car Wash first; here Devil's comes first.
  Owner, 2026-12-27, from driving it: two are "in spitting distance", the third "around the corner", Mickey's last. That is how the survey
  has them: three bowls within 75 m, then Mickey's. A guide with mile marks (thecureforcuriosity.com) has Devil's at 4.7 and Mickey's at 5.0,
  480 m; from our Devil's it is 502 m, from the Car Wash 428 m, so Devil's stays the first.
- In life only Mickey's is open: the county's page says the other potholes are closed to vehicles (they are on private land).
- **Shape `B`** (`World._bowl`): h, half-width, half-length, turn, floor height, water height. Heights 1 m apart round a bowl off, so
  this takes the foot of the wall out to where it stands: a flat floor and a steep wall, never below the surveyed floor
  (`tests/hot-tubs.mjs` checks that). h is what `obstacles-grade.mjs` sizes. How steep the real walls are is not in any source
  found, so the wall is set by the grade: Devil's 5, Mickey's 4, Car Wash 2, my reading of trail reports (one of a group got up
  Devil's, several got up Mickey's, the Car Wash is "fairly easy").
- **Look** (`TerrainView._tub`): silt on the floor, damp rock over the water, a brown tide mark and pale mineral lines at levels the
  water has stood at, varnish run down the walls, tyre rubber on the way out. Rain stands 30 cm deep in the Car Wash, 16 cm in
  Mickey's and 55 cm in the unnamed one (`rain` on a pool: no foam, no current). Devil's is dry.
- Photographs were found (amusingplanet.com, traildamage.com, utvguide.net) but could not be opened from here, so the look is
  from written descriptions and what sandstone potholes are like, not matched to a picture.
- After a re-bake of t34: `hot-tubs.mjs` once, `obstacles-grade.mjs` with the `ONLY` line at the head of the tool, the new length in
  `data/index.json`, then `catalog.mjs`.
- Checked: `tests/hot-tubs.mjs` (new), obstacles on t34 (8 of 8 hold), all-trails, race over the full trail, convoy, kid, set-down, skip, mechanics and
  wheels-ground on t34, types, room tests. In a browser at 393x852 a frame at Devil's and at Mickey's took no longer than on main (539 against 613 ms,
  697 against 772, software drawing). The scripted Wrangler on 35s cannot drive Devil's, as meant, and was put past Mickey's once in the whole-trail run.
  Not checked: a real phone, or how the tubs feel by hand.

## The real Escalator and Tip-Over Challenge (`tools/rig-hero/escalator.mjs`; owner, 2026-12-27: "try and match the real trail ... the escalator did not have enough elevation")

- Ours was a made-up notch (63 cm ledge) on a gentle slope 640 m too far along. **The real one was in the survey**, 100 m to the side of our line:
  OpenStreetMap has it by name (way 935565490, ODbL, read 2026-12-28), and there the 1 m ground has a V-shaped notch with two steps and a hole
  over each. It climbs 15.4 m in 58 m of trail (about 55% over the lower step). Drivers tell it the same way: "a multi tiered climb up a narrow
  V shaped notch" (rr4w.com), the second step the steepest, with a second hole (tacomaworld.com). No source found gives its height; the survey does.
- **Tip-Over Challenge** (way 935565492) is a side track too, across a slope under a wall. The line takes the slope 2 to 6 m uphill of the map's
  rough line, where the ground as surveyed leans a Wrangler 36 degrees. The old one, a made-up slab 850 m farther on, is gone.
- The shapes added are ledges only (`L`: five in the notch, two on Tip-Over): heights a metre apart make a ramp of a ledge, and these put the
  edge back. How tall they are is set by the grade, not by a source: Escalator 4, Tip-Over 3 (aimed at 4, which this ground does not give).
- **The Escalator is a loop**: up the notch, over the top, down the easy side to the trail 168 m before the turning, and those 168 m again.
  `meta.rounds` holds the route points of that stretch, first and second time. `World.pass` tells which of the two a rig set down there is on;
  `World.stayOnPath` notices a rig that drives straight on past the turning (`cut`): the Escalator counts as passed by the easier line, and a
  race as one with a skip.
- After a re-bake of t34: `hot-tubs.mjs`, then `escalator.mjs`, each once, grade both sets, the new length (10,758) in `data/index.json`, `catalog.mjs`.
- `tests/kid.mjs` now carries a rig past a place it has had to be put back at twice, as the game itself does (`kid-ui.js`): with Kid controls a
  rig slides off Tip-Over and is then set down past it.
- Checked: `tests/escalator.mjs` (new), `hot-tubs`, obstacles (8 of 8), all-trails (the test rig drives both), race, convoy, kid (whole trail),
  set-down (318), skip, trail-trees, online, town. Not checked: a real phone, or by hand.
- Hell's Gate has its own section, below.

## The real Hell's Gate

Asked for by the owner after the Escalator: "if you can build the real [Hell's Gate], that would be great". Ours was a made-up
notch on the main line. The real one is 590 m north of it, on a spur to the overlook over the Colorado River.

- **Where**: OpenStreetMap node 8623737727 ("Hell's Gate") and node 1556400347 ("Colorado River Overlook"), both ODbL. Nobody
  has mapped the spur's line there. Where it leaves the trail and its length (2,976 ft one way, to the overlook) are from
  trailforks.com/trails/hells-gate; what comes in what order (a long rutted drop, a sandy flat, a turn east, a steep narrow
  V-notch) is from trailsoffroad.com's scout route 2124. The line itself (`tools/rig-hero/hells-gate.json`) was read by us off
  the 1 m survey, which shows the spur's wheel tracks, a 17 m drop into a wash, its flat floor and, at the mapped spot, a
  V-shaped notch that climbs 16 m to the east in 44 m of line, about 30 degrees near the top.
- **Ground**: the bake had no close-up squares there. `add-ground.py` bakes only the missing 15 from the same sources, into a
  pack of their own (`near-08`), and takes the 28 m fade to the coarse ground back out of the 6 old squares that used to be the
  edge. It checks first that the old squares are the same survey (they are, to 5 mm).
- **The line** (`hells-gate.mjs`): out along the spur, round through the Gate, back along the same spur; 1,678 m more, 12,435 m
  in all. `meta.rounds` now also holds a stretch driven back the other way (second pair running backward), read by
  `World.pass` and `World.stayOnPath`. A rig that drives on past the spur, or turns round on it, is picked up on the trail and the
  Gate counts as gone round. Packs before the fork are wanted a second time after it (`ss`).
- **Rating 5** by the test driver: locked on 35s 0 of 3, on 37s 3 of 3. The four shelves in it (0.5 to 0.7 m, shape "L") were
  sized to reach that; guides mention shelves but give no heights.
- Putting metres into the line moved three later obstacles a hair along it, and they sit on their limits: Devil's Hot Tub 3%
  taller, Mickey's Hot Tub's wall 1.30 to 1.36 m, Rubble Trouble 1% lower, all to keep the rating they had.
- **After a re-bake**: hot-tubs.mjs, escalator.mjs, add-ground.py, hells-gate.mjs, then the grades, `index.json`, `catalog.mjs`.
- Check: `tests/hells-gate.mjs`. Not checked: a real phone, and the look against photos (none could be opened from here).

## The sound of a place (`js/ambience.js`; owner, 2026-12-28: "soft bird noises in the forest or a soft city sound ... Desert ... easy wind ... I don't want anything to be really annoying ... enough variation to make it tolerable for long periods of times, but it shouldn't just be silent")

- **What is heard**: `SCENES` by the trail's biome, `PLACES` for a few by id. Woods and mountains: two bird recordings, wind, now and then a raven. Desert and
  slickrock: wind, a bird or a hawk rarely. Dunes and Antarctica: wind only. Cities: far traffic, one nearer street, a few birds; waves and gulls by Boston's and
  Monaco's harbour (`SEA`). Race tracks: birds and wind. The arena and the derby have their crowd and get nothing. A new place gets its biome's sounds with no work.
- **What changes it** (`_want`): night swaps birds for crickets and an owl; rain brings rain and quiets the birds; running water within about 45 m; above the tree
  line (`TREES`) and up in the air fewer birds, more wind; at speed it drops to 40%.
- **Why it does not repeat**: nothing is a loop. Each layer plays 10 to 24 seconds from anywhere in its recording, at a slightly different speed, loudness and side,
  crossfaded into the next, never starting where the last two did. Birds take rests of 6 to 26 seconds; single calls come minutes apart.
- **Settings, Nature and city**: On, Quiet, Off. It goes through `Sound.master`, and it is silent in the pause menu.
- **Files**: `sounds/map-*.m4a`, 24 kHz, one channel, cut by `tools/rig-hero/map-sounds.py`, all at one loudness, so the numbers in `ambience.js` are the mix. A
  drive fetches only what it uses (four or five of them, about 1 MB) and lets go of them at the end. Sources: `sounds/CREDITS.txt`.
- **Check**: `node client/games/rig-hero/tests/ambience.mjs [folder]` renders three minutes of 14 cases and, given a folder, writes the first minute of each as WAV.
  Levels sit 6 to 11 dB under an idling V8 or four-cylinder (owner, 2026-12-28, of a sample: "those sound really good ... Just make sure they're not overwhelmingly loud"); `LOUD` in `ambience.js` moves all of it.

## Scrapes, marks and the trail score (owner, 2026-12-28)
Three things from one set of contact notes. The physics writes on each body point and axle housing how hard, how fast and how far
it touched (`rubF`, `rubV`, `rubS`, `rubD`), plus `veh.bumped`, and never reads them back, so no obstacle grade can move. `Rubs` in
`js/rub.js` reads and clears them once a tick and feeds the sound, the marks and the score.
- **Sounds (`js/metal-sound.js`), always on.** Real recordings in `sounds/` (credits and licences in `sounds/CREDITS.txt`, and in the credits at the foot of the help page, `app.how()`).
  The owner picked them from numbered takes: scratch 4, scrape 2 and 3, skid plate 1 and 3, hit 2 and 3. A light rub (`LIGHT`) is short scratch strokes; a harder one gets one of the pair and the next touch the other; hits go by how
  hard the blow is. Speed and force drive pitch, level and brightness. They go straight to the master volume beside the engine, never through it.
  He turned down two things: the first version, synthesized ("more like someone sucking out of a straw": a steady hum, nothing above 2.5 kHz, none of the cracks real scrapes have), and
  scratches 1 to 3 (steady and thin: the ones he liked keep the metal's low body).
  `tools/rig-hero/contact-sounds.py` cuts every take from the source recordings (kept in the project files, `rig-hero/contact-sounds/sources`). To add one, copy it into `sounds/` and
  list it in `LOOPS` and `TAKES`. `tests/metal-sound.mjs [out.wav]` checks levels and records them without an engine.
- **Marks (`js/rock-marks.js`), always on.** One mesh of 2,600 strips, the oldest reused: pale crushed stone with steel or paint in it, faded
  at the ends, and a bruise where something hit. Not on water or loose rocks. The convoy rig leaves them too; friends' rigs do not. `tests/rock-marks-shot.mjs`.
- **Trail score (`js/trail-score.js`), a switch in Settings, off by default.** Each named obstacle starts at 10. All numbers are in `COST` and the
  constants beside it: scratch 1, scrape 2, long scrape 3, hard hit 3, big hit 4, rollover 5, winch, boards, strap or a lift back to the
  trail 2 each, retry 1 (touches start over). A skid plate or sliders halve what the belly and sills cost. Tires never count. Skipped is 0, getting
  over is at least 1. 10 is clean, 7 to 9 a close call, 6 and under rough, each with its own `LINES`; none repeats until its level is used up.
  Up to 3 bonus points: lockers off where the rating calls for them, tires smaller than called for, nothing added. The end sheet shows the total
  out of 10 an obstacle, and the Logbook keeps the best.
- **Touches do not simply add up.** They did at first, and nearly every real obstacle came out 1. The worst touch now costs its full price and
  each other one a quarter (`MORE`). The computer driving a Wrangler over five trails then averages, per obstacle, 2 to 8 stock, 5 to 9 on 37s
  with 3 in of lift, and 8 to 9 on 40s with 6 in and skid plates.
- Chosen without asking the owner: `MORE`, the easier line earning at most 5, the lift costing 2, an obstacle flown over not being scored,
  a rig change inside an obstacle counting as a retry, and no score in races, recovery jobs or places without a trail. `tests/trail-score.mjs`.

## The gas on a key (`GAS_*`, `Input._keyGas` in `js/input.js`; hourly run 84, 2026-12-27)

The gas key gave the whole engine the moment it went down. On a trail that spun the wheels and ran past the speed that was wanted; Shift (18%)
was the only other setting. Off the pavement the key now starts at 20% and builds while it is held, half a share a second at a crawl and 0.8
once rolling, so all of it takes 1.6 s from a stop. Let go, it is gone at once. The key that backs up does the same. It is all there at once, as
before, with a wheel on pavement, on the drag strip, in the arena, in the air and with the handbrake. Pedals on a phone or controller are
not touched (`input.paved` is set by the game each frame).

Measured with a made-up driver who presses and lets go to hold a speed, 0.2 s late, five rigs on six trails, 45 s each:

| | before | now |
|---|---|---|
| holding 4 and 11 mph: a wheel spinning (24 drives) | 392 s | 188 s |
| same: metres run past 1.15 times the speed wanted | 222 | 99 |
| same: average speed | 5.1 and 11.6 mph | 4.7 and 10.9 |
| 27 mph where the trail lets it: off the trail, spun or stuck (12 drives) | 6 | 3 |

Climbing, 124 obstacle tries a row (two rigs, eight trails, 37s and lockers, low range), key held down: 92, 93 and 96 cleared before and 92, 95 and
98 now, from 6, 3 and 20 m back. Kept to 9 mph by letting go and pressing again it is a little worse: 67 and 59 before, 59 and 57 now. Tried and left out:
building faster when the rig is not gaining speed, or on a climb. Both brought most of the wheelspin back and cleared about as many.
Paved roads were measured too (all at once, against building): no clear gain, so they were left alone (fast bends since run 85, below).

Checks: `tests/keys.mjs` (new part), mechanics, thumb, gamepad, coach-ui, kid, fly, release, split, drive, syntax, types. The driver is made
up: nobody has tried real keys.

## The brake key, and the gas key in a paved bend (`BEND_GAS` in `js/input.js`; hourly run 85, 2026-12-27)

**The brake on a key was measured and stays as it is**, all or nothing. A made-up driver who presses and lets go 0.2 s late, 60 s a drive, on the steepest
falls of seven trails (three rigs, 2.5 to 20 mph, high and low range), seven dirt trails and four paved roads, against four keys that build up and a
perfect pedal. Off the pavement a softer key changed nothing that could be told from chance: slides, time off the trail and rolls went either way, and so did the
perfect pedal's. On pavement it runs further past the speed wanted before a bend (metres past it up by 10 to 110%), which is what a brake is for.

What the paved drives did show: tall rigs ran wide where the gas key was pressed again in the middle of a bend, the whole engine at once with the wheel hard over.
Now, on pavement, faster than 18 mph and with the wheel past 35%, the key pressed again starts at 20% and builds in 0.8 s; once the wheel comes
straight the rest comes in a quarter of a second. A key held on into the bend is not taken back. Aids On only: with Sport or Off, in the arena, on the drag strip, in the air and with the
handbrake it is as before (`input.bends`, set by the game). Phone and controller pedals are not touched.

| six rigs, 60 s a drive | before | now |
|---|---|---|
| Nürburgring, Transfăgărășan, Pikes Peak (198 drives): seconds with the rig off the road | 97 | 46 |
| same: spun, rolled or well off the road | 15 | 13 (no real change) |
| same: average speed | 40.3 mph | 40.2 mph |
| Monaco, Salt Lake City, Boston (54 drives): seconds off the road | 71 | 68 |

Building over 0.4 and 1.3 s was tried too, 96 drives each: 51 s off the road before, 26 with the quicker one, 16 with this one, 14 with the slower, which cost speed.

Checks: `tests/keys.mjs` (new part), mechanics, thumb, gamepad, coach-ui, kid, fly, release, split, drive, syntax, types. The driver is made up; not driven by hand.

## Keys that do what they say (`tests/key-map.mjs`; hourly run 86, 2026-12-27)

G had two jobs in `Game._key`: nitrous, and hiding the rig controls, which was added later and won. So on a keyboard the nitrous card could only be
fired with the mouse, though its button says G. Now G is nitrous on a rig that carries it, and 7 hides and shows the rig controls; without
nitrous G still does that too. The pause screen's list also names nitrous, night, shifting by hand and the rig controls, which it left out.

The new check clicks every button on the driving screen that names a key and presses that key, and both must come to the same thing: 46 buttons on
three rigs (every gear card with a convoy rig, no gear, the Tumbler). Only G was wrong. It also fails when a list of keys in the code names one twice. The controller's list was read through, not tested: nothing wrong.

Boston at 348 m, where a made-up driver ran off at 12 to 14 mph every time: a hairpin through 200 degrees with a line of 3 m radius on a street 6 m to each side. Five rigs at 6 to 10 mph
get round inside the street (3.3 to 5.5 m from the line, at full lock). The driver was too fast; nothing changed.

## Signs, rebuilt

Every sign used to be a flat, unlit rectangle with a post through its middle. They are now built things, made by one
kit, `js/signs.js` (ChatGPT's work on `codex/signs-detail`, finished and checked here, 2026-12-27 and 28).

- **How to put one up**: `sign(world, kind, x, y, z, yaw, w, h, text, options)`, with the centre of the face and the way
  it looks. Kinds: `arch`, `endArch`, `obstacle`, `land` (brown landmark sign), `banner` (printed, with a gantry unless
  `mounted`), `mile`, `grade`, `drag`, `park`, `map`, `fee`, and the road plates `triangle`, `bend`, `chevron`, `oneway`,
  `parking`. It returns a function that takes the sign down (the race finish uses it). `Markers` in `js/scenery.js` owns
  the kit (`markers.signs`) and frees everything in it when the place is left.
- **What is drawn**: thick boards with their own edges, plain backs, posts behind the face, bolts, straps, collars and
  stones at the foot. Wood comes from `world.meta.biome`: red dusty timber in the desert, dark mossy wood in the
  forest, silvered wood in the mountains. Each sign leans, chips and weathers by its position, so it is the same on every
  visit. Rain darkens the wood; settled snow lies on the top edge and on an arch's beam. Banners are printed on both sides.
- **One print sheet per place** (2048 wide, 1024 on Low, only as tall as its signs need), with a relief sheet at half that
  size on Medium and High. Lettering is the bundled Barlow Condensed 700 and Barlow 600; both cover every letter in use,
  the Romanian and French ones too. Names are never cut: a long one goes on two lines.
- **Night**: signs are lit by the lamps like anything else, and metal plates also throw the headlight beam back
  (`finish`). They are no longer part of the flat 30% dimming in `js/night.js`.
- **Cost**: one mesh per kilometre of country. A sign shows its full shape to 80 m, a plain board and post beyond, and
  nothing past 800 m (180 m for road plates). Trail signs are 400 to 576 triangles, 412 to 588 with snow on them, arches
  and gantries 644 to 1,056.
- **No trail, no arches**: the Playground, the drag strip and the arena call `markers.hide()`, which takes the trail's own
  signs down and leaves the ones the place puts up.
- **New signs** that were not there before: bend warnings and chevrons on `k6`, bend arrows on `k7` (`bends`), and in
  `k20` and `k21` a brown sign for each sight of the tour, one-way arrows and no-parking plates (`streetSigns`). They are
  looks only, nothing hits them. The city data has no street names, so there are no street name signs.

Put right after the first version: trail arches standing across the Playground, the drag strip and the arena; two
blank bend signs on Pikes Peak (a true 180 has no turn in its headings, so the way it goes now comes from where the far leg
lies); Transfăgărășan bend signs hidden behind the parapet; bolts on the first and last letters of the arches; ratings of 6
and 7 on the Playground shown as 5; banners blank from behind; and the time it took to draw the sheet.

### Measured against main

Headless Chrome, `tests/perf.mjs`, 393x852 at 3x. Software drawing, so compare the columns and not the milliseconds.

| Place | Draw calls | Triangles | Draw, median ms |
| --- | --- | --- | --- |
| t3 Medium | 313 to 308 | 1,345,034 to 1,346,166 | 805 to 806 |
| t8 Medium | 420 to 412 | 2,361,294 to 2,362,430 | 1,424 to 1,425 |
| k7 Medium | 349 to 347 | 1,519,531 to 1,521,579 | 1,169 to 1,182 |
| p1 Medium | 282 to 273 | 1,063,415 to 1,067,593 | 1,310 to 1,316 |
| t3 Low | 134 to 130 | 407,923 to 407,879 | 86 to 86 |

Opening a place, median of five from page open to driving: t8 Medium 6.2 to 6.5 s, k20 Medium 7.4 to 7.9 s, t3 Low 3.7 to
3.7 s. Making the signs themselves takes 45 ms on t8 and 18 ms on t3 Low (it was 210 ms on t8 before the grain was cut from
one sheet).

`tests/signs.mjs` builds the signs of all 34 places: positions as before, whole names inside their margins, nothing in front
of a face, triangle limits, bend signs that point the right way and stand above the road, everything freed on leaving.
`tests/night.mjs` reads the drawn pixels of a sign by day, in the dark and in the beam. Night, Playground, arena, town,
race, pace and hud-overlap pass on both main and this. The hud-overlap failures reported from ChatGPT's workspace did
not happen here on either.

Not checked: a real iPhone or iPad. How it runs, how bright the plates look on a phone screen at night and whether the
smallest lettering reads outdoors have only been seen in headless Chrome.

## The trailhead, detailed

The map still uses the hood survey and cloth grid. Its ink paths are cached by source array, and the wear is drawn
from the same seeded paths in sheet coordinates at both scales. The bar represents 500 km along a US Albers standard
parallel. The compass and stone sit at (73, 620) and (1556, 51) on the 1600 × 1000 sheet. The compass samples the local
slope. Both are rebuilt by the one call to `dress` in `setRig`. They stay in the margins during a close look and the
terrain preview. No visibility hook is needed. A needle and its fading footprint share one instance. The pennants use
the pin height to scale the depth of their folds.

The roll-top table has crossed folding legs, pivot caps, rubber shoes and webbing. The board uses seven separate timbers,
a backing in the gaps, side fasteners, split posts, cedar shakes, drip edges and a leaflet pocket. The existing light
sits forward and slightly inboard of the lantern to reach across the face. Stars show on dry nights. The camera crops
the legs, outer posts, roof and surroundings differently at each aspect ratio. The writing plane, sign mounting
contract, option layout, cameras, controls, driving and route data are unchanged.

The approach passes through open gate leaves between split rails. Gravel shares the boulder instances. The ground uses
the country palette, with tread on the two-track only. Elevation-mapped rock bands run across the desert mesas and
mountain ridges. The relief model uses its original perimeter triangles with soil colors by country and bedding by
height on Medium and High. The top, markers and route use their original geometry and colors.

All new pictures are generated locally. The largest new canvas is 1024 × 256. No added asset downloads, dependencies,
shadow lights or continuous redraws. Low omits loose gravel, cliff textures and fine timber details, and uses fewer
ground rings. The planner disposes its canvases' textures on teardown and releases the old props when swapping rigs.

### Measured cost

Chromium 143, SwiftShader, 393 × 740 CSS pixels, DPR 1, Medium, Ford Bronco, reduced motion, Hell's Revenge.
Compared with `b7fc485` using the same setup and `TripView.info()`. The settled map frame here had fewer calls
than the earlier example above. A frame updating the shadow map can include more work.

| View | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Whole map | 92 → 96 | 180,921 → 182,817 |
| Land | 113 → 117 | 248,498 → 259,307 |
| Clear board | 31 → 35 | 25,395 → 39,768 |
| Board in rain | 32 → 36 | 25,395 → 39,768 |
| Board in snow | 32 → 36 | 25,407 → 39,864 |
| Board at night | 31 → 36 | 25,395 → 39,768 |

Low geometry audit across the seven countries, before culling, counting the ground, kiosk, table and both weights
together even though they need not all show at once, found 56 to 264 fewer triangles than before. The pin changes
add two triangles per shaft and 59 per individual finished pennant. The four JS files grew by 19,503 bytes uncompressed.

Timed JS calls with performance.now(), alternating old and new in one browser, seven warm-ups and 21 measured
calls per version. Median full drawPaper went from 3.8 to 0.9 ms, and the 225-unit close draw from 4.0 to 0.9 ms.
One first full draw after loadPaper went from 37.0 to 14.9 ms. Preparing the paths now happens in loadPaper, during
the existing prefetch. Median country across rotating biomes increased from 8.7 to 13.2 ms. Constructing a fresh
Trailhead with initial slickrock country and tearing it down took 35.2 versus 26.4 ms. These are CPU measurements,
sensitive to machine load, excluding network, GPU completion and time to the first visible frame.

### Review coverage

Inspected whole and close views of the Bronco, Wrangler, Humvee, Willys, dune buggy, Grave Digger and RB1,
and clear, rain, snow and night boards at Hell's Revenge, Black Bear Pass, the Rubicon, Turkey Bay and the
Playground. Used 393 × 852, 852 × 393, 1024 × 1366 and 1280 × 720 Chromium viewports. The visual sweep switched
the 3D board directly under the expanded three-rival layout, so the menu heading and choices remained those
of the original trail. It was a visual inspection, independent of the interaction tests. Some shots preceded
final lighting, fold, terrain and performance adjustments. No physical phone, iPad or controller was tested.

### Verified separately (2026-12-28)

All seven checks (trip on phone, side, iPad and laptop, recovery jobs, race UI, gamepad) were run one at a time on
`b7fc4855`, on this work as delivered and on the final code. All pass all three times, laptop and race UI included: the
earlier timeouts came from the machine they ran on. No test was changed.

- **Cost**, measured apart from the table above with the shadow pass drawn (393 × 740, Medium, Bronco, Hell's Revenge): at
  most 7 more draw calls and 24,000 more triangles. On Low 3 or 4 more calls and fewer triangles.
- **Disposal**: three rounds of map, land and board, with rain, snow and night, settle at the same count of geometries and
  textures each time, and closing the menu leaves the same 6 geometries and 9 textures as before.
- **Fixed**: the glossier pin heads put a glint beside the number ("1" read as "-1"), so they are duller. The finished
  pennants stood edge-on to the camera and could hardly be seen: they are tipped to face it and sit on the pin's upper right,
  clear of the number and of the neighbours' names. The road and river key was printed over the California coast: it is above
  the scale now. "Pacific" moved out from under the compass.
- Looked at: whole and close map, land, and boards in clear, snow and night, on phone, iPad and laptop, and on Low (some
  boards before these fixes, which do not touch the board). Rain on a phone on its side. Not on a real phone or iPad, nor with a real controller.

## The tank (`js/tracks.js`, `js/tank-model.js`, `js/cannon.js`; owner, 2026-12-28: "I'd like a tank ... like an American Army tank", "the cannon has to fire. That'd be really dramatic, too")
The M1A2 Abrams, `m1-abrams`, under More. A rig with a `tracks` row in `js/rigs.js` is a tracked vehicle, and one with `cannon` has a gun.

- **Driving.** `Vehicle` hands every step to `Tracks.sub`: seven sprung rollers a side, the track laid round them, and a patch of
  ground under each that slides forwards and sideways. Steering makes one track slower than the other, or run backwards when it stands: it turns on the
  spot. No wheel code runs for it, and no wheeled rig runs any of this: their obstacle runs came out the same to the letter before and after.
  Against the real one: 0 to 20 mph in 5.8 s (7.2), 42 mph governed, 60% grade, 9 ft ditch, 42 in step (checked at 40).
- **What it cannot have.** `fitsRig(rig, id)` says which cards and mods go on; `NOT_ON_TRACKS` lists what does not (tires, lifts, lockers, boards, nitrous,
  engine work). It has no shifter, traction control or launch key, and no rig controls panel (`.dash.bare`).
- **The model.** `node tools/rig-hero/rigs/m1-abrams.mjs` builds `models/m1-abrams.glb` (nodes Body, Turret > Gun > Barrel, Roller, Idler, Sprocket,
  Link). `buildTank` lays 78 links a side along the track's line every frame. The white stars are there because it was asked to read as an Army tank; no real
  unit's markings are on it.
- **The gun.** One `Cannon` a game, made by `game.guns()`. The turret turns to the middle of the view at the real 40 degrees a second, and leans to a rig close to it.
  F, the round Cannon key, the controller's right bumper, or the horn key of Kid controls fire it; 4.5 s to load. The shell flies at 420 m/s, a quarter of the real speed, so it can be
  seen. It leaves a crater and throws rigs within 11 m. Outside a derby it does no damage.
- **Weapons that are aimed** (owner, 2026-12-28: "You should be able to fire its machine gun too, have it aim the same way just a separate button. Have the tumbler and Aston have
  the same attack set up with the crosshairs and button controls"). `js/crosshair.js` is the driver's side for all of them: a round key per weapon in `.fires`, the ring
  (what the view is on) and the cross (where a round goes). Whichever rig has one, it is `game.sight`. Tank: Cannon, Guns. Tumbler: Rocket, Cannons. Batpod: Cannons, Guns. DB5: Mine, Guns.
  Two at most, the heavier first (owner, the same day: "it'd be good to limit weapons to 2", "Let's drop the mines for the Batmobile"); the DB5's oil, smoke, slashers and seat are gadgets.
  What does not shoot stays a gadget key: a panel, or one plain key when only one is left (Stealth, Grapple). Keyboard F (heavier), R. Controller: the
  right bumper is the heavier weapon and the left the lighter (owner: "the lighter of the two weapons on the left bumper, the heavier of the two weapons on the right bumper"). Tire
  pressure and 4 Low, which the bumpers do on other rigs, take a button this rig has no use for, else they are on the rig wheel (`Crosshair.buttons`). With manual shifting on the
  bumpers still change gear: the heavier weapon is on the special button, the lighter on a spare one or the rig wheel. Nitrous stays on special.
  - Aiming with a finger (owner, 2026-12-28: "trying to drag and move it is a little tricky ... It doesn't always register and it's not very intuitive"): `Swipe` in
    `js/crosshair.js`, one a finger. The aim goes the way the finger goes (it used to go the other way sideways); a slow finger places it finely, a quick one swings it, and it slows on a rig.
    The finger holding a fire key can slide to aim as well. While someone is aiming (`sight.aiming`: a finger, the right stick, or anything in `sight.swipes`) the aim holds its
    direction as the rig turns (a car's within its weapons' reach) and the drag is not eased. A second finger is a pinch only once both have moved; one that lifts leaves the other
    going; with a wall behind the rig (the derby's start) the camera comes in over the roof and looks the same way as ever; only two still, quick taps centre the view. Rigs without weapons keep the old direction and speed. Check: `tests/aim-touch.mjs`.
  - The muzzle flash (owner, 2026-12-29: "a little bit more machine gun fire from ones that don't already show it ... Like some muzzle flash"): `_spark` in `js/cannon.js`, called for every
    round of every stream in `STREAM`, whoever fires it, so rivals and friends online show it too and a new gun gets it by itself. Two sprites a barrel: a small star at the muzzle, and a
    soft light as wide as the rig (`HALO`, `WIDE`), because from behind the tank and the DB5 hide their own muzzles. Green for lasers. With reduced motion it is dimmer and does not turn.
  - The hit sign (same day: "a really subtle way to tell you if it's hitting or not ... it just would stay whatever it is when it's a miss"): `Crosshair.hit`. Four short white strokes inside
    the ring when a round of the driver's own lands on a rig; larger for a direct hit of a shell, rocket or heavy laser; larger still and red when that finishes the rig. A miss shows nothing.
    Shells and grenades show it when they land. A gun that keeps hitting keeps it lit, without blinking. The shape and size say it, not the colour. A weapon that goes through `_round` or
    `_land` has it; any other calls `game.sight.hit(1 or 2, rig)`. Check of both: `tests/hits.mjs`.
  - A gun fires for as long as its key is held and its magazine lasts (`js/mags.js`): the key shows rounds left out of the size, and it reloads only when it is empty, in a derby too, for
    rivals too. The tank's machine gun has 250 (21 s), the DB5's miniguns 3,000 (22 s), the Batpod's .50s 400 (22 s), the Tumbler's and Batpod's cannons 100 (20 s). The sizes
    of the cars' machine guns come from what such guns carry on vehicles: 400 for an M2 on a CROWS station (Wikipedia, "CROWS"), 3,000 for an M134 (Dillon Aero catalog); the tank's is the owner's (1,000 was "too many", "maybe more like 250"), and so are the cannons' 20 to 22 s; the
    6 to 9 s to reload are mine. In a derby each round is worth `HELD` (half or so) of what it was when a burst was all you got. `Cannon.volley(veh, id)` fires one volley of a `STREAM` weapon,
    `trace` finds what a round meets (rig, building, water, ground), `coax(veh)` is the machine gun's muzzle. It pushes rigs a little; only a derby counts damage.
  - A car's weapons turn 60 degrees either side of the nose, 15 down and 29 up (`swing`, `veh.sight`); past that the ring goes dashed and the cross stops at the edge. A rocket goes straight
    for the cross, ahead of a moving rig. Rivals in a derby have no `veh.sight` and shoot straight ahead, as before.
  - Online: numbers 38 to 40 of a report are which guns fire and where a car's weapons point. Check: `tests/aim.mjs`.
  - **Damage of the DB5's miniguns and the cannons** (owner, 2027-01-02: "the machine gun also seems to hardly do any damage", "the tumbler also seems too weak with its cannons"). Every round on target, five seconds of miniguns in
    the tail of a Jeep took 4 of its 100, of cannons 7. Both are about two and a half times that now, and get through armor better (`pierce`). `node tests/gun-power.mjs` prints how long each gun takes to put a rig out.
    The Batpod's .50s and the tank's machine gun, one kind of round (`gun`), followed the same night ("raise those too"): 81 s of fire to put a Jeep out from behind with the Batpod's, now under 20.
    The tank's fires two thirds as many rounds. The computer's tanks use only their cannon, so this is for a tank somebody drives.
    The walker's lasers fire the cannons' round and were left as they were (`LASER`, `js/mags.js`). Rounds now count as far as they are drawn (`FAR`, 350 m): past 70 m they sparked and did nothing.
    Heists and Hunted have numbers of their own for a round (`ROUND` in `js/heist.js`, `shot` in `js/hunted.js`): the cannon's are doubled there, the miniguns' already stopped a police car in a second.
- **For a game mode.** `game.guns().fire(veh, model, point)` fires any rig's gun, each with its own time to load; set `veh.gun.aim` and call
  `train(veh, dt)` each step to turn it. Every rig thrown is reported to `game.strike({ kind: "shell", by, veh, direct, power, p, at, dir, speed })` if there is one.
  `veh.tracks.thrown[0 or 1] = true` takes a track off: it then only turns.
- **Other weapons** (owner, 2026-12-28: "The Batmobile with its rocket or whatever it has should have that same effect"). `Cannon.burst(p, { by, veh, at, dir, size })` is
  the same blast for anything else. `Gadgets.blast` calls it: the Tumbler's rockets and the DB5's mines at size 1, cannon rounds of the Tumbler and the Batpod at
  `ROUND` (0.35), every one of them: they fire one barrel and then the other, five a second, and a round does 2.5 times what it did at 12.5 a second (owner: "Cannons should fire slower than the machine gun because they hit harder"). It throws rigs but reports nothing to `game.strike`. Each one goes to friends online through `veh.blasts`.
  The rocket (`js/rocket.js`; owner: "actually animate or display the rocket, launching and blowing up") is thrown out, lights its motor and flies on a flame with a smoke trail, larger than life
  so it can be seen; the firing number also counts launches (`LAUNCH`, 0 to 3 and round again), and friends' games fly one each time it changes until its blast is reported.
  Check: `tests/blasts.mjs`.
- **Online.** `js/remote.js` sends the turret, the count of rounds and where the last one goes. Each game flies the shell itself and throws only its own rig. Someone
  on an older version sees no shots.
- **Checks.** `tests/tank.mjs` (driving and the gun, no browser), `tests/tank-online.mjs` (two browsers), the `tank` scene of `tests/hud-overlap.mjs`, `tests/models.mjs`.
- **Not done.** Trees stop it as they stop any rig. The test driver, which drives it like a car, gets through 6 of the 8 obstacles on Hell's Revenge; the two it does not are hot tubs.

## What the guns sound like (`js/gun-sound.js`; owner, 2027-01-02: "work on the guns sound effect it is not convincing")

- Before, every gun was a 60 to 85 ms burst of filtered noise, the same one for a tank's machine gun and a helicopter's, and above 300 Hz (all a phone plays)
  a machine gun was about a tenth as loud as an engine at work. Now they are recordings of real gunfire and explosions (`sounds/CREDITS.txt`, all CC0).
- **Made by** `tools/rig-hero/gun-sounds.py SOURCES` (the recordings are in the project files, `rig-hero/gun-sounds/sources`): a shot is a real one, slowed
  for a bigger gun, with the body of an explosion, the gun's metal and the ground's echo behind it, and overtones of its bass for small speakers. It writes `sounds/guns.m4a`
  and `js/gun-sound-map.js` (where each take lies). The file opens with a click: decoders put different silences in front, and the click says how much.
- **Playing one**: `game.guns().snd`, a `GunSound`. `volley(id, rig)` for a gun in `STREAM`, `cannon(p, mine)`, `blast(p, k)`, `play(name, p)`. How loud each is: `LEVEL`;
  how far it carries: `CARRY`. Several takes a gun, never the same twice running; farther off is quieter, duller, later and from its own side. The miniguns
  are a loop kept open round by round, and an end. All leave through one soft ceiling into `Sound.master`. A new gun: an entry in `S` in the script, in `LEVEL`, and in `STREAMS`.
- `tests/gun-sound.mjs [folder]` plays every gun at its own rate through the game's sound chain, measures it, and writes each as a .wav. Nobody but the owner can say how they sound.

## The walker (`js/legs.js`, `js/walker-model.js`, `js/walker.js`; owner, 2026-12-28: "let's build a walker that will crush crawling ... walk up steep inclines and have good traction and slippery surfaces ... rival the tank in the demolition")
The Imperial AT-ST appears under More. Its grey armour, hinged shutters, cheek weapons, chin barrels, cooling fans and circular feet follow the supplied Star Wars references. The chin barrels are decorative. The existing side weapons fire as before. The internal ID stays `ibex-walker` for saves and multiplayer. Game dimensions and performance are unchanged. Its row has `tracks: { legs: true, ... }`: all that asks `rig.tracks` ("no wheels") holds for it too.

- **Controls** (owner, 2026-12-28: "I don't think he needs a throttle or a brake ... steering controls go in all directions ... the other spot be to control his targeting system"). `sticks: true` in a rig's row
  gives it two sticks in place of steering and pedals (`Hud._sticks`, `.wstick`): the left walks it, any way and as fast as it is pushed, the right one aims; dragging the view aims too. Letting go is the brake.
  Controller: left stick and right stick, no pedals. Keyboard: WASD walks, Shift slowly, Space stands still, arrows aim. `Input.walk` returns `way: { x, y }`, `Game._walk` turns that from the view into
  `inp.go = { x, z, face }` (which way on the map, 0 to 1, and the heading to turn to), and `Legs` walks it: ahead at full speed, `ASTERN` and `ABEAM` of it back and sideways. The view is its own and does not
  turn with the hull; walking aslant it comes round gently (`FOLLOW`). Computers, friends, kid mode and the older tests still drive with `drive` and `steer`.
  Checks: `tests/walker-ui.mjs` (real touches, keys and a controller; `ONLY=phone`, "short phone", "phone on its side", tablet), `ONLY=ibex-walker` on `tests/aim.mjs` and `tests/aim-touch.mjs`.
- **Walking.** `Vehicle` hands every step to `Legs.sub`. A hoof that is down stays where it is; when the hull has gone half a stride past, the leg swings to a new foothold, the flattest it can find
  round the spot where it would land, lifted over whatever is between. All the push comes out of a friction cone under each hoof (`GRIP`), so it can slide. The feet take turns at every speed (`STRIDE`, `SWING`, `APART`; owner: "he does some weird hops"), one always down, with a little `BOB` and `SWAY`. Gyros hold it level; a hard enough hit
  knocks it over and it gets up by itself after about a second. `tests/walker.mjs`: 26 mph flat out, 50 degrees of rock, 38 of sand, 36 of mud, 30 of ice, a 51 in ledge, a 6 ft ditch; a 13 ft wall stops it.
  It wades 8.5 ft. Standing, the wheel turns it on the spot. The test driver took it along the first 25 minutes of Hell's Revenge, Pritchett, the Rubicon, Black Bear, Holy Cross, Black Gap and Glamis and never got stuck or fell over (`tests/walker.mjs` does not run these).
- **The model.** `node tools/rig-hero/rigs/ibex-walker.mjs` builds `models/ibex-walker.glb` (Body, Cab > GunL, GunR, and one right leg: Thigh, Shin, Hoof). `buildWalker` bends the legs so each hoof is where the
  physics has it, knees to the front. Where the front is rock (a steep climb) the knee swings round the outside to the back, and home again once there is room (`choose`); hooves settle on what is under
  their toes and heel (`Legs._rest`). `tests/walker-legs.mjs` walks the real model over slopes, ledges and gullies and feels every piece for ground above it (owner: "it's legs are sticking through the rock").
  Taking a picture somewhere far along a trail: load the ground first (`world.loadAll()`, then `view.update` until it returns 0), or the rough far ground is drawn there and swallows the legs. `tracks.falls` lists hooves set down; `footfalls` makes the thud (`sound.step`) and dust of them.
- **Three weapons**, his exception to two on a rig: green lasers on its left (left trigger, R), the big red laser from the middle gun under the cab (right trigger, F), and a grenade launcher on its right
  ("I want it to be on its right"; right bumper, B). "Those triggers should both be weapons, and probably the bumper should be the third weapon" (owner, 2027-01-01). The launcher is built in code by `fit()` in `js/walker-model.js`, in place of the right gun of whatever model is loaded, and the Ibex
  gets a gun under its chin there too. `js/grenade.js` works out the arc (`lob`) and draws the round; `Cannon.toss`/`lob`/`_nades` fire, fly and burst it, as "rocket" to the derby and the Damage switch: same blast, same wait.
- **Lasers** (`beams: true`; his words: light "green lasers ... pretty comparable to the cannons on the Batmobile", heavy "a heavy, thicker red laser ... comparable to like the tank's cannon"). The same keys, aim and
  counter as the tank (above), in `js/cannon.js`: `BEAMS` has the muzzles and how far the guns swing. Light: STREAM `lasers`, the Tumbler's cannons' rate (five a second, one barrel and then the other), damage and magazine (100, `MAGS.cannons`), without the burst on each round.
  Heavy: `Cannon._beam`, there at once and flat, then the blast, damage and wait of a tank's round.
- **In a derby.** Armor 0.95. A bumper meets its legs: `LOW` of a crash reaches the machinery in the cab, and a leg that is beaten enough goes out (it limps; with both out it is finished, "Legs gone"). What it runs into
  is kicked, `KICK` times its weight. Computer walkers use all three weapons. Practice heats (`tests/derby-sim.mjs`, medium, computer drivers): 43 to 29 against the tank one on one (55 to 45 before the grenades).
  Before the leg and kick rules it lost all 9. Armor, legs and kick are my choice. The Damage switch uses the same rules.
- **In the menus** (owner: "it's like floating in the air with its feet in the garage and it's sticking out"). It is 15 to 16 ft tall and the garage door is 12.6 (`DOOR` in `js/workshop.js`), so
  `js/garage-view.js` has it duck (`UNDER`), walk its feet along with it (`_walk`), and stand clear of the building out front; under the lift it stays crouched and the lift is not used. Any rig taller than
  the door stands clear. The camp (`_contacts` in `js/camp.js`) draws hoof shadows and footprints for it. `VIEW=walker node tests/workshop.mjs`.
- **Online.** Sent as the tank is; firing bit 32 is the green pair, and numbers 41-43 are where its last grenade was thrown at, so it bursts in the same place on both screens. A friend's walker walks by itself under the hull they report (`Legs.follow`). `RIG=ibex-walker node tests/tank-online.mjs`; `tests/brawl-walker.mjs` puts it in a demolition on the spot with a friend.
- **Not done.** Trees stop it as they stop any rig. Nobody has listened to it, and it has not been driven by a person.

## The Coppersmith (`js/coppersmith*.js`; owner, 2026-12-31: "a semi-truck that transforms into a robot fighter", "Black and copper should be fine")

A long-nose sleeper cab that stands up as a robot about 24 ft tall. Our own design: no film or toy robot's shapes, name, face, markings or colours, and it stays that way.

- **One model, two forms.** Every solid is drawn once, in the truck (`tools/rig-hero/rigs/coppersmith.mjs`). `js/coppersmith-pose.js` says where each goes in the robot, when it moves, and the robot's joints. `js/coppersmith-model.js` makes one skinned mesh per finish with a bone per piece, all in the body's own space: 18 draws and no work per vertex here. Pictures of both forms and the change: `tools/rig-hero/coppersmith-look.mjs`.
- **Two rows, one id.** `RIG.coppersmith` is the truck (`morph: true`). `BOT` is the robot (legs, a cannon), never listed: garage, saves and friends' games all begin with the truck. `inForm(rig, bot)` gives the other.
- **The change** (`js/coppersmith.js`, `Forms`): 2.1 s, by key, on the move. Halfway the physics are swapped inside the same `Vehicle` object (`turn`), so the camera, derby and network keep hold of it. While it changes its weapons are dead and hits count 1.35 times. Damage carries over (`Damage.reform`).
- **The robot** (`js/coppersmith-body.js`): walks on the walker's legs code and controls. Cannon from the right forearm, a punch (12), and a grab that lifts a rig overhead and then throws it. What it can hurt, and how: `_spar` in `js/derby-core.js`, which also serves the Damage switch outside the derby.
- **Controls.** Phone: a round Transform key that is always on screen (never one of the keys that fold away; owner, 2027-01-01), then two sticks and three weapon keys. Keys: E changes, F cannon, R punch, B grab and throw. Controller: the special button changes, right trigger cannon, left trigger punch, right bumper grab and throw.
- **Online.** Two bits in the report's flags say which way it is going and which physics are under it; the derby link carries the form too, so someone who joins late finds the right one.
- **Balance**, by computer drivers only: about 6 wins in 10 against the tank one on one. In a crowd with the tank it seldom wins. Armor 0.5.
- **Measured.** Its drawing cost is that of an ordinary rig (444,000 triangles in the whole Hell's Revenge view on Low, 397,000 with the 4Runner). Nobody has listened to it: the change peaks at 0.38 of full scale.
- **Checks:** `tests/coppersmith.mjs` (physics, no browser), `tests/coppersmith-ui.mjs` (phone both ways, a computer driving one, keyboard and controller, online), `tests/models.mjs`, `tests/derby-sim.mjs`.

## The animals (`js/beasts.js`, `js/beast-data.js`, `js/beast-model.js`, `js/beast-skin.js`, `js/beast-sound.js`, `js/beast-ui.js`, `js/paws.js`; owner, 2026-12-31: "I would like to add a T-Rex and a raptor, like actual dinosaurs, into this game", "I'd like to add a hippo and a crocodile as well")
Four rigs that are alive: `t-rex`, `utahraptor`, `hippo`, `crocodile`, under Heroes and beasts. Their shapes are drawn from real anatomy and are our own; do not copy a film's animal.
- **Rows.** `beast: true`, `tracks: { legs: true, ... }` and `yard: true` on the row in `js/rigs.js`. Everything that is only an animal's (joints, pose, words in the garage, moves) is its entry in `BEASTS` in `js/beast-data.js`. They take no gear, mods or tires (`fitsRig`).
- **Two legs** walk with `js/legs.js`, the walker's. `gait.lie` is how much of a hill the back lies along, `gait.holds` its own most grip. **Four legs** walk with `js/paws.js`, which is `Legs` with four feet in the order of wheels: a clock that
  goes from a walk (three feet down) to a trot (opposite corners together). `js/physics.js` picks it when the row has `tracks.fore`. Code that asks for `tracks.feet` must not expect two.
- **Water.** `gait.swim: { draft, lift, top }`: the depth at which it is carried, how hard water lifts it against its weight, and its speed there. `lift` over 1 floats; the hippo's 0.8 sinks, so it runs along the bottom, as real ones do.
  Water does not stall an animal. `swims: true` on the row tells the flooded quarry (PR 184) not to drown it; once that is in, a computer's animal should not steer round the pools (`yard.shun`). Where the bank is too steep to walk up it heaves itself out (`haul` in `Legs.sub`). On the Amazon road the river turns clear round an animal that is under it (`_through` in `js/jungle.js`),
  and `_wake` in `js/beast-ui.js` makes foam and bubbles.
- **Moves.** Each has a time `T`, a window `hit` in which it lands, and a `wait`. `Beast.go(id)` starts one, `_<id>` in `js/beasts.js` does it, `POSES` bends the body, and `blow` turns what happened into a derby weapon (`WEAPONS` bite, tail, stomp, claw, roll, toss in `js/derby-core.js`).
  T-Rex: bite, tail, stomp, roar. Raptor: bite, pounce, leap, sprint. Hippo: bite, charge (it runs by itself and is only steered), toss, tusks. Crocodile: lunge, death roll, tail, bellow. A new weapon goes at the END of `KINDS` in `js/derby-link.js` and `js/harm.js`: friends are told its number.
- **Hurt.** An animal has one pool of health (`_flesh`), no parts to lose, and limps for a while when a leg is hit. It is "Beaten", never dead.
- **Models.** `node tools/rig-hero/beasts/<id>.mjs` sculpts `models/<id>.glb`: smooth shapes blended in `sculpt.mjs`, meshed, painted and weighted to the bones in code. 21,000 to 43,000 triangles, a light copy for Low. The skin's scales and feathers are a texture made in `js/beast-skin.js`.
- **Sounds** are made in code from a throat's pitch and resonances (`CALLS`). Nobody has listened to them.
- **Balance**, by computer drivers only (`tests/derby-sim.mjs`, medium, 10 heats a pair): the T-Rex beat the tank 10 to 0; hippo against tank 4 to 6; crocodile against tank 1 to 9; hippo beat crocodile 10 to 0; crocodile beat raptor 10 to 0; all beat a Bronco. In six-rig heats with the tank and the Tumbler: tank 5, T-Rex 4, hippo 1.
- **Checks.** `tests/beasts.mjs [id]` (no browser: walk, run, climb, ledges, boulders, ice, falls, a crash, a river, a steep bank, every move, the voices), `tests/beast-derby.mjs [id ...]` (the real game: every move lands and hurts; the computer fights with it), `tests/beasts-online.mjs` (two friends, a river), `tests/models.mjs`.
- **Online.** A friend's animal is told by which move it is doing; each game plays the move itself (`Hunt.before` steps it) and throws its own rig when it is hit. Damage is told by whoever did it.
- **Not done:** wild ones that chase you; anyone driving them on a real phone.

### Somebody, not a car (`js/nose.js`, `js/beast-life.js`, `js/character.js`, `js/vitals.js`; owner, 2027-01-01: "their controls and animations and weapons feel a little bit more natural", "the T-Rex kind of sounds like a car when it's going", "It should feel like you're playing a dinosaur in a dinosaur game")
For every animal, both riders, and the Coppersmith on its feet.
- **Going where the stick points.** `nose()` turns the stick into a heading: it walks nose first, slows for a tight turn and wheels round when the stick is pulled back, always the one way. `turn`, `ease` and
  `wheel` in the `gait` of a row in `js/rigs.js` say how fast, how soon and how much it slows. `Game._nosed()` decides; the robot steps sideways again while it fights. The walker, Kid controls, computers and friends' rigs go as before.
- **Moves.** `Beast.press(id)` is the driver's key: a press up to `KEEP` s early is kept and done as soon as it can be. The first key held repeats. `square()` turns the body to the prey while a move winds up. No damage or wait was changed.
- **Life.** `Life.pose()` is added to whatever pose it is in: rise and fall with the steps, a jar at each footfall, leaning, nose down to run and chest up to stop, a start when hit, a limp when badly hurt, idles (`KIND`), and lying down while it is mended (`tool.rest`).
- **Sound.** `quiet` and `onFoot` in `js/audio.js`: no engine for what is alive, no tires for anything on feet. Footsteps are `paw()` in `js/beast-sound.js`, by weight and ground; the walker and the robot keep the steel `step()`.
- **Dash.** `Vitals` takes over the gauges' box: heart, what it is doing, speed, footprints for pace, and who is nearest and which way (or how long a roar or a charge lasts).
- **Damage.** `tell(rig, text)` gives the car words as they are said of this one, and `figure(rig)` its picture. New words about damage need a line in `WORDS`. Nobody gets out with a spanner. Rules and times are the same.
- **Checks.** `tests/nose.mjs`, `tests/beast-steps.mjs` (rendered sound, not listened to), `tests/character.mjs`; film strips with `tools/rig-hero/beast-strobe.mjs <out> <rig|robot> <walk,run,turn,stop,rest,move>`.

### The giants (`tamarack`, `undertow`; owner, 2027-01-01: "I'd like you to build a King Kong and a Godzilla")
Two giant monsters of our own, built on the animals. They are not the film characters: keep the names, shapes, colors, voices and details original (no black gorilla, no upright grey reptile with back plates, no film roar).
- **Tamarack**, a golden mountain ape with slate skin and slabs of granite grown into its back: 36 ft, 44 tons, upright when it stands and walks, on all fours when it runs. Swing (F), Throw (R), Pound (B, everybody near), Leap (G, the landing shakes them).
- **Undertow**, a violet sea reptile, smooth as a seal, that stands on two legs (the owner, 2027-01-01: "I want the sea reptile to stand on two legs not 4"; it was built on four first), with a long neck, coral gill fronds, webbed hands and feet, a tail fluke and amber lamps down its sides: 37 ft tall, 66 ft from nose to tail, 99 tons. It walks on `js/legs.js` like the T-Rex, bows from the hips to bite, and lies down to swim (`pose.swim.lay`). No plates on its back: that is the film's. Bite (F), Breath (R, a jet of scalding brine that looking round sweeps), Tail (B), Surge (G). About 21 mph on land, 35 in water.
- **Size.** They are sculpted small and grown: `grown(B, k)` in `js/beast-data.js` (`.sketch` the small one, `.grow` k). `huge: true` on the row turns on the rest: longer sight, trees and fallen pillars that do not stop them, footfalls that thump, shake and raise dust (`_giant` in `js/beast-ui.js`), and a hide that feels 0.55 of a hit (`TOUGH` in `js/derby-core.js`).
- **Weapons** `maul` and `scald` are at the end of `KINDS`. The breath is stopped by city walls and by what stands in an arena (`_clear`).
- **Balance**, computer drivers, medium, 6 heats a pair: Undertow beat the T-Rex, the tank and the hippo 6 to 0 each; Tamarack beat the T-Rex 6 to 0; Undertow beat Tamarack 5 to 1 alone in the pit, and in two heats in each of the other 11 arenas with a Jeep and a Bronco it was Tamarack 12, Undertow 10.
- **Not done:** buildings do not break and trees do not fall; nobody has listened to the voices, or played either on a real phone.

#### The Dragon (its id in the code is `caldera`; `js/dragon.js`, `js/dragon-pose.js`, `js/dragon-moves.js`, `js/dragon-fire.js`; owner, 2027-01-02: "I would like a dragon. Should be the same size as the monkey. Fly, breath fire, have a loud roar that has some knock back, scratch that launches opponents, and a bite. Try and make them move and fight as natural as possible" and "It should be able to climb as well")
Called plain "Dragon" on screen (owner, 2027-01-02: "Just call it dragon"). Our own design: a green mountain dragon with rust-red wings and embers under its throat plates. 44 tons like Tamarack, 96 ft across the wings. Sculpt: `node tools/rig-hero/beasts/caldera.mjs`.
- **On the ground** it is `js/paws.js`, four feet and never two; on a building `js/facade.js`, as the ape (`tracks.limbs`: where each hand and foot holds). A rig with `tracks.wings` is a `Wyrm` (js/dragon.js).
- **In the air.** Up has it crouch and spring; held it climbs (10 m/s), Down sinks and lands it, on the ground or a roof. With neither it keeps its height and rises over what is coming. The stick is where to: it goes nose first and banks round, 60 mph flat out, more in a dive; with the stick let go it rears back and hangs there. Flown at a wall it takes hold; Up on a wall springs it off. Walked off a roof it opens its wings by itself. A blow that changes its speed by over 6 m/s makes it reel.
- **Keys.** Glass: Up and Down. Keyboard: Space or E, and Z (Q is the map). Controller: A held, B held, the triggers and bumpers being its four moves. Kid controls: Up, and let go to come down.
- **The wings** (`flap`) beat hard to climb and hover, and a few beats and a glide at speed. A friend's are worked out from where that dragon is and how it moves: nothing was added to the messages for flying.
- **Moves.** Bite; Scratch (`rake`: throws a Jeep about 10 to 20 m and 2 to 7 m up; reaches down from the air); Fire (`blaze`: 30 m, three seconds, counted five times a second, swept by looking round; sets trees, walls and parked cars going too); Roar (everybody within 24 m is shoved, `push`, and nobody hurt; its own blows are harder after it, as with every roar).
- **In a demolition** its wings last 9 s and then need the ground, and it goes no higher than 16 m, so the others get their turn (`limited`). Everywhere else it flies as long and as high as it likes. Computers that are dragons hop over to whoever is far off.
- **The flames** are one instanced mesh, no lamp. Fewer of them on Low.
- **Checks.** `node tests/dragon.mjs [fight,city,kid,screen,keys,pc]` (the real game; SHOTS=<dir>), `RIG=caldera node tests/ape-climb.mjs 15 k20`, `RIG=caldera node tests/ape-online.mjs`, `tests/beasts.mjs caldera`, `tests/beast-derby.mjs caldera`, `tests/nose.mjs caldera`, `tests/hud-overlap.mjs dragon`. Its looks: `node tools/rig-hero/beast-strobe.mjs <dir> caldera up,hover,fly,bank,dive,land,^fire`.
- **Not done.** Its sounds were measured, not listened to. No real phone or controller. Kid controls do not steer it in the air beyond the trail.

#### Tamarack on two feet, and up the buildings (`js/ape.js`, `js/facade.js`; owner, 2027-01-02: "I would like the big monkey to be on two feet if he's standing or walking, running he can do on all four. Also he should be able to climb buildings")

- **Two feet.** `tracks.upright: [4.8, 6]` in its row: past 6 m/s (13 mph) it drops on to its hands, below 4.8 it stands up again. On a hill over about 20 degrees, in deep water, hurt or lying down it is on all fours. The body box, the weight and the damage are as they were: `rise` (0 to 1) only says how it is drawn (`pose.up` in `js/beast-data.js`) and where its hind feet stand. In a move, `stand` says how far it stoops.
- **Walls.** In a city, its own driver pushes it at a building taller than it can step (3.4 m) and it takes hold. The stick is up, down and sideways (4.5, 5.5 and 4 m/s); let go of, it holds on. It goes round corners, over setbacks and up towers, and pulls itself on to the roof. Roofs are ground to it: it walks, runs, leaps and pounds up there. Pushed at the edge of a roof for a third of a second, it turns round and climbs down. Leap throws it off the wall backwards, turning in the air; Swing works there, Throw and Pound do not. A hard blow (6 m/s) or the building coming down has it off.
- **How.** The walls are `js/sling-sites.js`'s, as Kestrel's are, and only buildings: no fence, garden wall or barrier. On a wall the physics stand still and `Facade` moves it; `City.collide` leaves it alone meanwhile. `Facade.land(world)` is the world with the roofs in it, and stands in for the real one only while its legs are worked out. Anything else that asks the ground's height under it up there gets the street: ask `tracks.land || world`.
- **Who.** Its own driver's ape and friends' (seen here from nothing but where they are: no new messages). Not the computer's. Under Kid controls only by the Climb button (below). A roof is high enough to leap a low barrier from: whatever keeps a rig inside a map has to go by where it is, and not by a wall's height.
- **Checks.** `node tests/ape-climb.mjs [walls] [cities]` (real walls of the cities, up, over and down again), `node tests/ape-online.mjs` (a friend sees it climb), `node tests/beasts.mjs tamarack`, and for its looks `node tools/rig-hero/beast-strobe.mjs <dir> tamarack walk 4 near 2`.
- **Climb under Kid controls** (`js/kid-climb.js`; owner, 2027-01-01: "if something has cool capabilities ... it should be buttons for those"). One tap: it walks to the nearest wall it can see within 75 m (8 to 75 m tall), goes up and
  stands on the roof. The key then says Down. A tap, Go, or 15 s with nobody asking, and it comes down the same side, walks back to where it left the road and `KidHelp` has it again. Nothing at hand: it goes on looking for 12 s. Getting nowhere gives that wall up;
  stuck on the way down, it is set down on the road. Not in a race, a heist, the hunt or a recovery job. Check: `node tests/kid-moves.mjs climb`.
- **How it carries itself** (owner, 2027-01-02: "Can you make he move and fight a little more natural?"). All of it is how it is drawn, but for the bound. In `js/beast-model.js`, from numbers in `pose.up` (`js/beast-data.js`): the arms hang from the
  shoulders and swing against the legs, a little late; the shoulders turn against the hips (`twist`); it leans and shifts over the foot it stands on (`list`, `shift`); a hand with nothing under it goes on along its forearm instead of lying flat like a foot; with
  somebody near to fight, both are up in front of it (`S.ready`). It runs in a bound (`gait.gallop` in its row, as the horses do). With nothing to do it also drums on its chest and scratches its ribs (`IDLES` in `js/beast-life.js`).
- **How it fights** (`POSES.tamarack` in `js/beasts.js`). `flow` goes through its points where `key` stops at each, so a fist is still moving as it lands. `step`: a foot goes forward; `z`: the hips follow; `at`: for a moment the hands are where the one it means
  really is (`T.hitOn` or `T.prey`), as far as the arms reach. The fists take turns. When a blow lands, how far it reaches, what it costs and how long it takes to come back are as they were.

## What weapons break (`js/ruin.js`, `js/ruin-link.js`; owner, 2027-01-01: "Let's make the environment destroyable when using weapons by anything")

- What breaks: trees everywhere (streets and trails), and in the two cities street lamps, traffic lights, cars that are parked or driving, garden walls, High's street furniture and every building. What does not: hills, boulders, roads, trail signs, the Constitution, Eagle Gate, and the buildings of Painted Gap and the arenas, which are not made by `js/city.js`. A new drive is a new `City`, so all of it is whole again. Under the easy controls nothing breaks. The Damage switch is about rigs and has no say here.
- Ways in: `blast` (`Cannon._land`, so every shell, rocket, grenade, mine and Kestrel's web bomb), `chip` (`Cannon._round`, each round of a gun; Starling's laser asks for itself where a wall, a trunk or a parked car stops it, `js/ranger-play.js`), `blow` (`BeastUI._wreck` and `_trample`: fists, teeth, tails, stamps, the breath) and `tread` (a giant walking). A new weapon that calls `guns().burst` needs nothing more. The Coppersmith's fists and the excavator's bucket do not count yet; its cannon does.
- Cars that drive (owner, 2027-01-01: "See if you can have traffic break without it costing too much"): `Ruin._moving` gives each car of `js/city-traffic.js` 75 points to lose, as a parked one has. At half it smokes; at zero (`_wreck`) it leaves the traffic, whose place goes to another car out of sight, and a burnt shell stands where it was thrown (`_stand`, kept in `drove` and, for other drivers, in `Traffic.wrecks`). Traffic slows and drives round it, on the side where nothing stands and nobody comes the other way (`Traffic._past`), and waits where there is none; after 14 s such a car is taken away if you are not near; the convoy, race rivals and police look at `Traffic.all`, which has the wrecks in it. Kestrel's fists (five punches) and Meridian's laser come in by `struck`. Ramming breaks cars too (owner, 2027-01-01: "I like ramming a card to break it"), parked or driving: `ram` and `rammed`, by `dent`: a Jeep does it at about 45 mph, or with two knocks at 25, the tank at a little over 20. Only your own rig does, not the computer's. A rammed car lands ahead and to one side, so the way is open, and the rig goes on with what its weight leaves it; with no room beside, it is run over flat. At most 12 wrecks lie about (5 on Low): the oldest one out of the way is cleared. Each friend has traffic of their own, so the news is the wreck itself (kind 5: where, which way, which shape), and their own cars on that spot make room. Check: `node tests/ruin.mjs traffic ram`.
- How much: `HOLDS` and `CHIP` are in `js/ruin.js`; a tank's shell is 120, a giant's fist about 180. `holds(area, height)` for a building: a house of three floors about five shells, a tower of a hundred metres thirteen or more.
- Shots now meet trunks, posts and parked cars (`Ruin.along`, asked by `Cannon.trace` and `_fly`), which they used to fly through.
- Holes: a struck wall is drawn again with the hole cut out of it (`_patch`), in the city's own wall material. At zero the building's corners are copied to a mesh of its own that sinks in its dust, its walls leave `City.grid`, and a heap (`heapOf`) rises that `world.height` counts, so rigs climb it.
- What `js/city.js` keeps for this: `loose` (things that stand alone and where each is drawn), `blocks` (buildings: their stretch of the mesh and their walls), `fences`, `down`. Anything new that stands in a street should go in `loose`.
- Friends: whoever's weapon it was tells the others what broke, by the derby's relay under number -11 (-10 is the heist's); who comes late, or comes back, asks for all of it. A building is named by its place in `city.json`, a tree by where it stands.
- Cost: 0.1 ms a frame in the middle value, 3 ms once for a hole or a fall, about 20 to 30 more draw calls while it lasts (one computer, no real phone tried). Low has fewer pieces, clouds and fallen trees. A wreck from the traffic is one draw call (two with its shadow), finely drawn only within 38 m, and under 0.1 ms a frame for all twelve.
- Checks: `node tests/ruin.mjs`, `node tests/ruin-online.mjs`.

## Lost Basin, the animals' map (`p2`; `js/habitat.js`, `js/critters.js`, `tools/rig-hero/habitat.mjs`; owner, 2027-01-01: "you also need to build like a habitat for them to play in")

A walled crater 560 m across, green, with a waterfall. It is not a real place and it is nobody's film park: the plants, the rock and the animals come from nature. Any rig can drive there; only an animal can catch anything.
It is in the Demolition menu (owner, 2027-01-01), as a key beside the freestyle arena; "Demolition here" in the pause menu starts a fight where you stand.

- **The ground** is made by `tools/rig-hero/habitat.mjs` from height functions (as the Playground is): `node tools/rig-hero/habitat.mjs && node tools/rig-hero/catalog.mjs && node tools/rig-hero/relief.mjs p2`. The layout is the constants at the top of that
  file (pool, river, fords, lagoon, island, wallow, mesa, pillars, vents, nest hill, bones, walls), and the same numbers go into `meta.play`, which `js/habitat.js` reads. Move something there and both follow. `clearings` keeps trees from a spot and from the camera behind it.
- **Water** is one sheet at `meta.play.level` (`water: [{ lay: true }]`, `layWater` in `js/scenery.js`). `aEdge` is how deep it is at each vertex, so it is clear at the edge. `water.see` makes it clearer for an animal under it. Under the surface `_dive` swaps the scene's fog, and
  `_below` is the surface seen from below.
- **A run for each animal** (`runs` in the tool): Thunder Road (T-Rex, smash twelve mounds), The Leaps (raptor, seven pillars to the mesa), River Run (crocodile), Sunken Road (hippo, along the bottom), and a Grand Tour for anybody. The clock starts at the first move. Best times are saved with the game's other bests (`hab-<id>`), goals in `habDone`, nests in `habNests`.
  The pillars are at most 12.5 m apart and about 2 m higher each time: that is what the raptor's `leap` does from a slow run. Change the leap and they must be measured again.
- **What lives there** (`js/critters.js`, shapes made in code): each kind is one instanced mesh whose legs, neck, tail and wings move in the vertex shader (`Herd`). Runners graze, notice what comes (a creeping animal later than a running one), bolt and tire; fish; three long-necked giants on the ring path, too big to hurt and solid to
  big rigs, while the small animals can walk between their legs; pterosaurs; birds that go up from the island. The herds are each player's own: with friends in the room everybody has their own to chase.
- **The rest:** mounds and dead trees to smash, eight nests to find, a skeleton, steam vents, and a geyser every 30 seconds that throws what stands on it.
- **Check:** `node tests/habitat.mjs` (parts can be named and run side by side). Simple drivers finish each run inside its goal time and catch a runner or a fish.
- **Not done:** the herds are not shared online; nothing there hunts the player ("Hunted" is its own mode); the sounds were not listened to; not tried on a real phone.

## The Kingdom of Rosemere (`p3`; `js/kingdom.js`, `js/kingdom-build.js`, `tools/rig-hero/kingdom.mjs`; owner, 2027-01-01: "I need you to create a kingdom map in line with the princess. Should go in crawl")

The princess's home: a round green valley 560 m across with a castle on an island in a lake. It is in the crawling menu (Ways to play, and Other places). It is a made-up place and our own design: no castle, village or creature out of a film or a storybook. Any rig can go there.

- **The ground** is made by `tools/rig-hero/kingdom.mjs`: `node tools/rig-hero/kingdom.mjs && node tools/rig-hero/catalog.mjs && node tools/rig-hero/relief.mjs p3`. The layout is the constants at the top (pool, lake, castle, bridge, square, lists, steeplechase, maze, mill, glade, mountain) and the same numbers go into `meta.play`.
  `tools/rig-hero/made-place.mjs` has what this tool and Lost Basin's share: smoothing a line, writing the ground's tiles, the route and the index entry.
- **The class** is `Kingdom extends Habitat`: the waterfall, the rings, the runs against the clock and the underwater view are Lost Basin's. `js/game.js` fetches it only when `meta.play.kingdom` is set.
- **The buildings** (`js/kingdom-build.js`) are made in code. `Mason` gathers boxes, towers, roofs, arches and flags into one shape for each site, and one material (`masonry`) draws every stone, tile, timber, window, hedge and cobble by a number at each corner (`aKind`), so there are no picture files. `U.lit` is 1 at night: windows, lanterns and toadstools glow.
  Walls and posts that stop a rig are given as each thing is built (`T.wall`, `T.post`). `Kingdom.sight` brings the camera in when a wall comes between it and the rig.
  The cobbles are a skin 3.5 cm over the ground (`_cobbles`); `w.walkY` tells the rig's model how high they are.
- **Runs** (best times in `hab-<id>`, goals in `kingDone`): Queen's Gallop round the valley, under 1:30; the joust, twelve straw knights, under 40 s (the princess's stars knock one down from a distance, one a throw); the steeplechase, ten fences, under 45 s, where a rail knocked down costs two seconds; the rose maze, under 50 s; Dragonback, foot to summit, under 4:00.
- **Dragonback** is the crawl: 350 m of rock trail up the mountain with four obstacles, difficulty 3, 3, 4 and 4. Measured with a simple driver: a Wrangler with lockers on 37s climbs it in about two minutes without backing up once; on its stock setup it cleared three of the four and did not reach the top in 330 s. The princess's horse walks up in 71 s.
- **The dragon** sleeps on its gold at the top. Come within 11.5 m and it wakes, flies round the castle for about a minute breathing fire, and comes home. It harms nobody and nobody can hurt it. It sleeps on until you have gone 22 m away and come back.
- **Who lives there** (`KINDS` added to `js/critters.js`'s `Herd`): townsfolk who look at you, step out of any rig's way and go back to where they were; a crowd at the joust that jumps about when you win; deer that bolt from speed and let a slow walker come close; swans.
- **Magic:** eight fallen stars to find (`kingStars` in the save) and fireworks when the last is found; three times round the fairy ring lifts you; the castle at night.
- **Weight:** 1.0 MB of ground, no pictures but its card. On Medium it draws fewer triangles and calls than Lost Basin from the same kind of view.
- **Inside the castle** (`js/kingdom-inside.js`; owner, 2027-01-01: "my daughter is very disappointed that you can't actually go inside the castle, so please fix that", and of the rooms "Probably all those ... maybe you have a really tall tower off in the woods somewhere"). The keep is hollow: throne room in the middle, ballroom west, feast east, a stair (its own door from the yard, and one from the feast) up to the princess's bedroom and out on the roof. Doors open as somebody comes near.
  Riding up to the throne makes the court bow, riding round the ballroom starts the waltz (`Music`, written here), and her own room, the throne, the waltz and the tower are four more goals (17 in all).
- **The Nightingale Tower** stands alone in the wood in the south-west: a ramp five times round the inside, 35 m up, a bird that sings, and a balcony. Ride off it and the wind carries her down (`FALL`); nobody is hurt.
- **Floors over floors.** The ground is one height to a spot, so `Floors` is set as `world.props` and answers with the highest floor that whoever is nearest could step onto (`STEP`, 0.9 m). Set `floors.force` while placing somebody upstairs. A wall box has a foot (`b[8]`, `wall(..., foot)`) so that one upstairs does not stop anybody below. `Kingdom.over` keeps the camera under the ceiling and the arches.
  `w._bare` is the ground without the floors: the cobbles use it.
- **Kid controls in there.** `Kingdom.tight(x, z)` says where there are rooms and doors: the help looks only a few steps ahead and goes gently, somebody on legs turns on the spot at a wall, and nosing at a wall does not count as stuck.
- **Check:** `node tests/kingdom.mjs` (parts can be named and run side by side; `inside` rides the princess through all of it, `KID=only` with Kid controls).
- **Not done:** people, deer, fences, knights and the dragon are each player's own, not shared online; Kid controls have no button of their own for the jump there; the sounds were not listened to; not tried on a real phone.

## The riders (`js/rider-data.js`, `js/rider-pose.js`; owner, 2027-01-01: "I want you to build to horseback riders. 1 a princess and 1 a cowboy.")
Two more animals, `princess` and `cowboy`, under Heroes and beasts: a horse with somebody in the saddle. Everything in "The animals" holds for them; this is what is different. Both are our own: nobody out of a film or a storybook.
- **One skeleton** for both (`joints` in `js/rider-data.js`): the horse's bones, and the rider's, whose names start with a small r. `rider: true` on the entry in `BEASTS` is what the rest of the code asks for.
- **Gaits** (`js/paws.js`, `gait.gallop`): a four-beat walk, a trot with opposite corners together, and a gallop from 6 to 8.5 m/s: hind feet, then front, then a moment with none down. `tracks.gal` is how much of a gallop it is and `tracks.ph` how far through the stride.
- **The rider** is posed after the horse, every frame: rising to the trot, off the saddle at a gallop, upright on a hill, feet in the stirrups, left hand on the reins, head where the driver looks. The reins, the rope and the stars are meshes made there (`Cord`).
- **Moves.** Both: Kick (R, behind), Jump (B), Gallop (G, 4.5 s). Cowboy: Rope (F, 12.5 m): thrown, round whoever is ahead, and four hauls that turn and drag it. Princess: Stars (F, 15.5 m): a hit and a shove, and gold dust behind her at a gallop. Derby weapons `rope`, `star`, `kick`.
- **Kid controls.** The one button throws the rope or the stars, kicks if somebody is only behind, and jumps or gallops while that is not ready (`Hunt.act`).
- **Models.** `node tools/rig-hero/beasts/cowboy.mjs` and `princess.mjs`; the horse is `horse.mjs`, a face, a hand and how clothes follow the body are `rider.mjs`. About 76,000 and 79,000 triangles in the file, 64,000 and 67,000 up close; `tests/models.mjs` allows a rider 80,000. Hide kind `coat` in `js/beast-skin.js` tells hair, cloth, skin and metal apart by roughness: 0.1 to 0.24 is metal.
  No wounds show on them, only dust.
- **The horse, second pass** (the owner, 2027-01-01: "Its nose is way too long and skinny"). The head is a wedge: about 0.25 m deep at the jaw, 0.19 halfway down, 0.15 at the muzzle (it was 0.11), and hangs 54 degrees from level. Its own axes are `headS` and `headP` in `horse.mjs`; the bit's place is in `js/rider-pose.js` too (`BIT`). Mane and tail are sculpted in strands with loose locks over them. A leg may not pull the belly, the girth or the top of the croup along (`core`), or they tear at a gallop.
- **Balance**, by computer drivers only (6 heats a pair, medium): both beat a Bronco 6 to 0, they are level with each other 3 to 3, and the hippo beat the princess 6 to 0.
- **Checks.** `tests/beasts.mjs cowboy`, `tests/beast-derby.mjs cowboy princess`, `tests/riders-online.mjs`, `tests/hud-overlap.mjs riders`, `tests/models.mjs`.
- **Not done:** the sounds (whinny, snort, hooves, star chimes) have not been listened to; nobody has ridden them on a real phone; the riders do not fall off.

## The helicopter (`js/chopper.js`, `js/chopper-model.js`, `js/cannon.js`; owner, 2026-12-28: "I think I'd like a helicopter", "Think about how you're going to display those in the garage too", and of its controls, "Give good options both for the phone and for remotes")
An AH-64D Apache, `apache`, under More: chin gun and rockets, thin skin, a rival to the tank. Size, weight, power and top speed are the real one's (sources in its row in `js/rigs.js`).
- **Flight** (`Chopper`, a driving model of its own beside `Tracks` and `Legs`; `tracks.rotor` in the row). The stick asks for a speed over the ground, whichever way it is pushed; the rotor leans to get
  it and leans back to stop, so it hovers when let go. `fly.up` climbs and sinks. Below `HIGH` it keeps its height over the ground by itself, looking `LOOK` seconds ahead; above, it keeps its altitude. No
  ceiling. Up lifts it off; Down at the bottom lands it and the rotor idles. With the engine dead it comes down turning. Only its hull and wheels meet
  things. The rotor itself does not: blades pass through trees and buildings (known, not done). About 181 mph flat out. Pedal drivers (computers on a trail, Kid controls) steer it like a car at `FLY_AT` m.
- **Controls.** `sticks: true` gives it the walker's two sticks (`Hud._sticks`, `Input.walk`), and `Game._pilot` turns them into flight. Phone: left stick flies, right stick (or a drag anywhere) turns and
  aims, Up and Down between them. Controller: left stick flies, right stick aims, right trigger up, left trigger down, left bumper chin gun, right bumper rockets. Keys: W A S D, E up, Q down, arrows aim, R
  chin gun, F rockets, Space stops it. The nose follows the view. Height under the wheels is where 4H is on other rigs. Checks: `tests/chopper-ui.mjs` (`ONLY=phone`, "short phone", "phone on its side",
  tablet; Switch, Xbox and PlayStation button layouts), `tests/chopper.mjs` (flight with no browser), `RIG=apache node tests/tank-online.mjs`.
- **Weapons** (`CHIN`, `PODS`, `STREAM` in `js/cannon.js`, `MAGS` in `js/mags.js`). The chin gun turns to the ring: 300 rounds, 625 a minute, 9 s to reload. Rockets: 76, two at a time out of four pods, 10 s
  to reload; they leave where the nose points, up to `POD_SWING` off it. Hold either key to keep firing. Online: bits 16 and 256.
- **In a derby** (`ceiling`, `CEILING`, `LOWERED`, `FLAT_OUT` in `js/derby-core.js`; the same in a demolition on the spot). It may fly 6 m up while both magazines hold something; while either reloads, or its
  weapons are out or switched off, it sinks to 0.3 m, where every bumper reaches it. 15 m/s at most. Every gun on the ground can look up at 6 m, computers aim at it, and those with no guns wait for it to
  come down (`DerbyDriver._pick`). Armor is nearly none (`ROTOR`, 0.12). Practice heats, computers only, against the tank alone: it wins 14 of 24 on Easy, 19 of 24 on Medium, 7 of 24 on Hard. It beats the
  Tumbler (14 of 14, Hard) and loses to the walker (0 of 14, Hard). Five ways with tank, walker, Tumbler and a Bronco on Hard it is out early every time: everybody can hit it.
- **In the garage** it has its own pad in the yard (`Workshop._pad`, `yard(on, pad)`): picked, it comes down onto the H with its rotor at full speed, then stands with it turning slowly. The rotor stands
  still for reduced motion. Its picture: `node tools/rig-hero/cards.mjs apache`; its model: `node tools/rig-hero/rigs/apache.mjs`.
- **Dust.** Low over the ground the rotor blows up dust, snow or spray in a ring (`wash`).

## Glamis, Imperial Sand Dunes (`k8`; owner, 2026-12-28: "I like the idea of having sand dunes. Pick the most famous sand dunes")

The dunes south of Highway 78 at Glamis, California: 19.8 km² of close-up ground, to roam or to follow a 9.7 mile line
from the Glamis Beach Store up the Sand Highway to Oldsmobile Hill, along the great ridge and out to the Swingset.

- **How it is made**: `tools/rig-hero/glamis.py` (its header has the command), then `catalog.mjs` and `relief.mjs k8`. The
  USGS 3DEP 1 m lidar survey (CA_SaltonSea_EarthMRI_2021_D21, public domain) is used as it is: no dune is added, moved or
  steepened. Roads, railway, store buildings and the Sand Highway are OpenStreetMap's (ODbL). Plants stand where the
  satellite picture is green. Hill names and spots are from riders' maps (glamisguide.app/map, the atvriders.com archive);
  the whip flag is the dunes' own rule (BLM: every off-road vehicle carries one).
- **What is ours**: the line past Oldsmobile Hill (nobody maps one, there is no trail in open dunes; `gentlest` finds the
  easiest way over the surveyed ground), the big bowl, witch's eye and razorback spots (found in the survey, not official
  names), and the looks of the store, camp, flagpole and swing set. Dunes move: this is how they lay in 2021.
- **Roaming** (`meta.roam`): `World.roam` keeps the squares within 620 m of each rig and lets go of those past 1,100 m, so
  memory stays level however far you go (269 squares at most in the check). `World.loadPack` hands back the load already
  under way, and tries again 3 s after a failure. `Dunes.ready` waits for the ground before a jump; the last jump asked wins.
- **The place** (`js/dunes.js`, `Dunes extends Town`): the map and Go to list with 19 places, four timed hill climbs
  (Oldsmobile, Competition, Brawley, Lizard), six goals, the camp and night. `meta.free` keeps it out of race mode.
- **Looks** (`RH_DUNES`, `PALETTES.dunes` in `js/terrain-view.js`): wind ripples in the shader. `meta.mid.fine` draws the
  distant ground every 8 m instead of 16 where a good piece of the dunes is close-up ground (5 MB a square, 11 of 35).
- **Driving it**: physics are unchanged. In Sand mode with the tires aired down, the buggy and both Raptors climb all four
  hills at about 50 mph (Oldsmobile in about 21 s). At street pressure the Raptors dig in at the foot of them, and the buggy
  only makes Oldsmobile. Flat out at 75 to 80 mph the buggy goes over on Oldsmobile and Brawley.
- **Check**: `node tests/dunes.mjs` ("Dunes check passed."; `ONLY=places`, `climbs` or `leg` runs one part, side by side):
  every place, the climbs with three rigs, and the whole line in five legs (no rescues, no rollovers). Also
  `stands-on.mjs k8`, `hud-overlap.mjs dunes`, `split-places.mjs k8`.
- **Cost**, headless at 393x852x1, Medium: 207 draw calls and 1.68 million triangles (`k7`: 347 and 1.52 million), 188 MB
  of script memory (`k7`: 127). Low at iPad size draws in the same time as `t3`. Not tried on a real phone or iPad.
- **To take pictures**: replace `game._camera` with nothing first. After physics is stepped in one go the chase camera is
  left behind, under the sand, and a dune seen from below looks like a wall with a hole in the ground.

## Antarctica, trail k9 (owner, 2026-12-28: "And then let's do Antarctica")

Eleven miles on Ross Island: Hut Point, through McMurdo Station, the Castle Rock Loop over the ice cap, down to the Ross
Ice Shelf, across the pressure ridges to Scott Base, past the wind turbines and up Crater Hill. Listed under More.

**Real.** The ground is REMA v2.0 (Polar Geospatial Center, 2 m satellite stereo survey, CC BY 4.0), moved from ellipsoid to
sea level (`SEA`). The colour, and with it which ground is snow, rock or blue ice, is Copernicus Sentinel-2. The station
roads, the Castle Rock Loop, and the footprints of the buildings, tanks, masts, poles and turbines are OpenStreetMap.

**Ours.** The line of about a mile across the pressure ridges (in life a guided walk, not a road), and the short join from
the Scott Base road up Crater Hill. The thirteen named obstacles and the wind-cut snow. Heights, colours, windows and roofs
of the buildings. Parked vehicles, flags, seals and penguins. The flags follow the real code: red and green for a safe way,
black for danger. Emperor penguins do pass there, but rarely.

**Rebuild** (from `tools/rig-hero`, cache in `RH_CACHE`): `antarctica.py` (fetches, draws the route, writes `k9` in
`tracks.json`), `bake.py k9`, `node catalog.mjs`, `node obstacles-site.mjs k9`, `node obstacles-grade.mjs k9`,
`node relief.mjs k9`. Obstacles are asked for by name and place in `PLAN` in `antarctica.py`; `aim` is the grade wanted.
Then `node tests/obstacles.mjs k9` and `node tests/all-trails.mjs jeep-wrangler-jl k9`.

- **Biome `polar`** (`meta.biome`), with `meta.polar` for what stands there: `js/antarctica.js` builds and animates it
  (stations, tanks, turning turbines, shelters, flags, vehicles, animals, the steam over Mount Erebus, blowing snow). No
  blowing snow on Low or with reduced motion. `solid(veh, R)` is what the rig hits.
- **Two surfaces**: `ICE` (9, blue ice) and `PACKED` (10, the groomed line and wind-packed snow). Snow obstacles ride as
  packed snow; as loose snow a rig needed seven minutes for 200 m. No other place uses either number.
- **Fast-travel map**: any place whose `meta.places` lists spots gets the Map key, not only paved roads.
- A building the road touches is moved back from it when the place is built, never the road.
- `.snowy` on the driving screen darkens the see-through pedals, Menu and Full screen, which could not be read over snow.
- **Cost** beside Black Bear Pass (`tests/perf.mjs`, Medium): 294 draw calls and 1.42 M triangles against 361 and 2.08 M.

## Ouninpohja, Rally Finland (`k50`; owner, 2026-12-28: "We need a proper rally map too", "optimized for rallying, just like you have the arena optimized for the Gravedigger")

The most famous stage in rallying, from the start at Hämepohja to the finish on Hassintie: 33 km of fast gravel in the
Finnish lakeland. It is an event of its own, not a trail with a rally car on it.

- **What is real.** The road is OpenStreetMap's, chosen so that it follows the rally's own route (33.01 km). Its heights
  are Finland's 2 m laser survey (National Land Survey of Finland, elevation model 2 m, CC BY 4.0, from the FUNET mirror),
  start to finish, eased by only 2.2 m along the road, so the crests are the ones the cars jump: 89 to 182 m above the sea,
  654 m of climbing, up to 20%. At a steady 75 mph a ballistic car leaves the ground about 42 times, the longest 38 m.
  Lakes, houses and the junctions' names are the map's. The ground picture is Sentinel-2.
- **The line is checked against the survey.** `snap_to_roadbed` moves it onto the graded strip (mean 1.2 m). The map is up
  to 17 m off the road over the last 700 m of Hassintie, more than the snap can see, so `nudge` in `ouninpohja.py` slides it
  over by hand (`nudge_line` in `bake.py`). A wider automatic search was tried and dropped: it preferred ditches.
- **What is a rule or a choice.** Crowds, tape, tents and boards stand where spectators do (the yellow house, Mutanen,
  Kakaristo, Liisanmutka) but each one is placed by rule. The start is right to about 100 m, and the way it turns on
  Hassintie is my reading of the map. The road is 6.4 m wide throughout. The record on the result sheet is Mikko
  Hirvonen's 15:17.3 from 2012.
- **The event** (`js/rally.js`). Held on the line until the gas is pressed, then a count from five; a jump start cannot
  happen. Pace notes are written from the road itself (`js/pace-notes.js`: 1 to 6 and hairpin, long, tightens, crest, jump)
  and shown as a strip and read out ("Co-driver" in Settings: Voice, Notes only, Off). Four splits against your best, or the
  record's average pace; a flying finish; a result sheet with the longest jump. Picking the stage offers the Audi Quattro S1
  and the Lancia Delta S4 first, for that drive only. No computer rivals: a stage is run against the clock. With friends
  nobody is held, and on a split screen the notes are not read out.
- **How it looks.** A `boreal` biome (Scots pine, spruce, birch), a gravel road drawn as its own strip (`paved.gravel`,
  `Track._gravel`), and `js/far-woods.js`: simple trees on the hills past the detailed ground, wherever the satellite
  picture shows closed forest (Medium and High; about a tenth of the triangles). Low graphics leaves them out.
- `js/raceday.js` is shared with Pikes Peak; `js/rally-day.js` extends it.
- Rebuild: `python3 tools/rig-hero/ouninpohja.py`, `python3 tools/rig-hero/bake.py k50`, `node tools/rig-hero/catalog.mjs`,
  `node tools/rig-hero/relief.mjs k50`. The survey sheets come from www.nic.funet.fi.
- Check: `node client/games/rig-hero/tests/rally.mjs` ("Rally check passed."), and
  `node client/games/rig-hero/tests/lap.mjs k50 audi-quattro-s1 3.4 lap 2600` end to end. The 3.4 is the grip
  the driver counts on; the 6 used on pavement puts it in the trees here.
- Not seen on a real phone, and nobody has driven it by hand.

## Amazon Mud Road, trail k10 (owner, 2026-12-28: "I would like you to do an Amazon jungle mud road if you can")

22.3 km (13.9 mi) of federal road BR-319 in Amazonas, Brazil, from just north of the Igapó-Açu river ferry southwards.
Listed under More, difficulty 6, 13 obstacles. No race (nobody races for a ferry) and no recovery jobs, like the other places there.

**Real**, from public data: the line of the road, the river's shores, where the ferry crosses, the outlines of the 37 village
houses and the 36 m wooden bridge near the end (OpenStreetMap, ODbL); the lie of the land (the 30 m height survey used for
the other places); the far ground's colours (Sentinel-2).

**Made up**, because nobody has surveyed the floor of that forest: every mud hole, rut, puddle, ditch and gully, the short log
bridges and the washed-out one, the logs across the road, the stuck lorry, the way the wheel line weaves, all names but the
river's and the village's, how the houses look, and every tree. The survey saw treetops, so `amazon.py` takes the low values round each spot
and smooths them: hills are real, bumps are not. The real crossing takes about ten minutes; here it is 23 seconds.

- **Bake**: `tools/rig-hero/amazon.py` writes the entry in `tracks.json` and its `Land` class is what `bake.py` calls for a trail
  with `jungle`: line, coarse ground, obstacles, tiles. `SPOTS` is the list of obstacles. After a bake:
  `catalog.mjs`, `relief.mjs k10`, `tests/obstacles.mjs k10`.
- **Two new obstacle shapes** in `js/world.js`: `K`, a log lying across, and `R`, a stretch of road sunk between walls with two ruts and a
  ridge between them. In `earth` country the shapes are mud, and only the logs and boulders count as rock. No physics was changed.
- **`js/crossings.js`** (no drawing, so Node can test it): the decks, through `world.props` as the arena's ramps are, and the ferry. It waits on the bank the
  rig is on, takes it aboard, holds it, lifts its ramps, sails and lets it off. A convoy rig close behind is waited for; one
  that missed the boat is set down behind on the far bank. Back to trail, Skip and the map never set a rig down in the river.
  Online, each player has their own ferry.
- **`js/jungle.js`** draws the river, the ferry and its pusher boat, the bridges, the logs, the village, the lorry, the dolphins, and the
  forest roof: trees stand only on the detailed ground by the road, and beyond it a lumpy sheet of leaves, in squares that come
  and go within 1,250 m (800 m on Low).
- **Map**: the Map key lists the ferry, the village and every obstacle (`meta.places`, `js/road-map.js`).

Measured in headless Chrome (`tests/perf.mjs`; software drawing, so compare the columns): Low at 1366x1024, k10 225 ms, 202 calls and
739,000 triangles, against t3 253 ms, 168 and 811,000, and t38 209 ms, 145 and 547,000. Medium at 393x852 (2x), k10 1,641 ms, 486
calls and 2.94 M triangles, against t38 1,481 ms, 381 and 2.15 M: it is the heaviest wooded trail measured there, by about a tenth.

Checks: `tests/ferry.mjs` (the ferry both ways, the banks, every bridge), `tests/obstacles.mjs k10` (13 of 13 hold their rating),
`tests/all-trails.mjs jeep-wrangler-jl k10` (end to end, no resets). Not done: jungle sounds. Not tried: a real phone or iPad.

## Shifting on loose ground (`js/gearbox.js`, 2026-12-28)
Matt: "does it shift too early on loose Ground?", "I spin my tires a lot on dirt", "And rock too ... if you're stuck, cars don't
just start shifting up a bunch." It did: the automatic read the driven wheels alone, so wheelspin ran it up. Floored on sand the G 63 was in third
at 3 mph; in 4 Low in mud it reached fourth without moving.
- `Gearbox.held`: off the pavement (more tyres on anything else than on `ASPHALT`), while the driven wheels turn more than `SPIN_OVER`
  past the rig's own speed, the box keeps its gear until the road speed reaches `SPIN_ROAD` of the change-up point. The driving model hands it
  `loose`, `road` and `soft` just before `step`. With the aids on or off; never in manual mode, and electric rigs have one gear.
- On loose ground the rev limiter works in the automatic too (`pull`), so a held gear cannot spin past its redline.
- `SOFT_UP`: it changes up later on loose ground in low range and in the Sand, Mud and Slippery modes.
- Pavement is the same to the figure. Floored for ten seconds on deep sand in 4 Low a Wrangler now gets 85 m, against 15.
- Less wheelspin climbs better, so the obstacles that moved were resized with `FIX=1 node tools/rig-hero/obstacles-grade.mjs`.
- Check: `node tests/loose-gears.mjs` ("Loose ground gear check passed.").
## The space ranger (`js/ranger.js`, `js/ranger-model.js`, `js/ranger-play.js`; owner, 2027-01-01: "a Space Ranger that can run and has a laser on his wrist to shoot things. He has his own space helmet and a jetpack with wings that allow him to fly")

Meridian (rig id `meridian`, under Heroes and beasts) is our own design: marigold suit, charcoal shell, a faceted helmet with a gold
visor, two pairs of dragonfly wings. Keep him so. He must not take on the suit, colors, badge, clear dome, wing shape, name or lines of
any film or toy ranger.

- **On foot** he is a `Slinger` (`js/slinger.js`) without webs: `rig.slinger` and `rig.ranger` are both set, and `Ranger extends Slinger`.
  Full stick or Shift sprints, 12 m/s. He stands on roofs as Kestrel does, and has no wall run or perch.
- **In the air.** Jump again in the air, or keep Jump held, and the wings open. Let go of everything and he hovers. Forward follows the view, so looking up
  climbs. 24 m/s, 46 with Boost. Up and Down keys; Down at the ground lands and the wings fold down his back. No ceiling. In a derby or brawl
  the pack runs 8 s (`AIR`), then cools on the ground and works again from half full.
- **The laser** is `STREAM.wrist` in `js/cannon.js` and `WEAPONS.wrist` in `js/derby-core.js`: 40 pulses, 3 s to recharge. A finger held on the
  view shoots there; the Laser key shoots at the ring; holding it and sliding aims. Six pulses stop a city car. `tools/rig-hero/ranger-check.mjs` prints how
  long each rig lasts under it: about 10 s (front) to 21 s (side) for a light car, 63 s for the tank's side.
- **Keys**: WASD, Shift, Space (again: wings; held: up), Q down, F laser. Controller: left stick, left trigger boost, A up, B down, right trigger
  or bumper laser. Kid controls: sides turn, Go, Fly lifts, letting go sinks gently, the horn is the laser.
- **Online** he has his own packing in `js/remote.js` (bytes 38 to 42). "wrist" is at the end of KINDS in `js/derby-link.js` and `js/harm.js`: add new kinds after it.
- **Computer driven** in a derby he runs on foot and shoots in 2 s bursts; he does not fly.

Checks: `node tools/rig-hero/ranger-check.mjs` (movement, wall, roof, jetpack limit, online pose, damage), `tests/same-spot.mjs` with `ONLY=ranger`,
`tests/hud-overlap.mjs ranger`. Model from nine sides: `node tools/rig-hero/ranger-shot.mjs out.png`.

## The driver (`js/driver.js`, `js/driver-pose.js`, `tools/rig-hero/driver.mjs`; owner, 2026-12-28: "have me drive whatever I'm driving")

The owner is at the wheel of every rig on the trail, and for now so is everyone else: friends online, split screen, rivals,
the convoy, stuck rigs ("For now everyone will be me"). `SEATS` in `js/driver.js` says where. Nobody is drawn in the Tumbler
or the tank, or in the two living cars. The RB1 keeps the helmet that is part of its model, and the Batpod its rider. A rig that
is parked, in the Garage or on the trailhead map, is empty (`loadRig(rig, { empty: true })`).

**The figure.** Modelled in code, shaped by eye; no picture is in the model or the repository: `tools/rig-hero/driver.mjs` draws the body as distance fields, turns them
into two meshes (24,000 and 5,000 triangles, 170 KB together) with colours on the points, and hangs them on 14 joints.
One skinned mesh, so one more draw call for each rig. The plain mesh takes over 13 m away and at any distance on Low graphics;
past 110 m nobody is drawn. To rebuild, in a scratch copy of `tools/rig-hero`:
`npm i three@0.160.0 gltfpack@0.24.0 meshoptimizer@0.22.0 && node driver.mjs` (about 45 s). The figure's size is for looks only;
it is no part of a rig's weight.

**Sitting.** `fit(SEATS[id])` finds the pose: on the cushion, against the backrest, under the roof, within reach of the wheel.
In low cars the figure sits deeper and leans back, then is drawn a little smaller (the smallest is the Roadster, 0.85). `back`
slides the drawn seat along the floor in nine rigs whose seat and wheel do not suit anybody. Hands turn with the wheel, the
head looks into the bend and over the shoulder in reverse, and the body leans with the ground.

**After a rig is remodelled** run `node tests/driver-seat.mjs`. It fails when the steering wheel is not where `SEATS` has it, the
head goes through the roof, the wheel is out of reach, or a hand is off the rim. Then correct that rig's row: the wheel's middle
(x, y, z), radius and tilt, the cushion's top, and the backrest's face and lean, as the glb has them (a kit rig with `rearW`
is shifted by `(rearW - 0.49)` wheelbases from the numbers in its tool file).

Not checked: a real phone. The seats of the DeLorean and both Defenders are for their new models (PRs 118 and 119).

**Out of the rig, mending it** (`js/mechanic.js`; owner, 2026-12-28: "have me get out of the car and fix whatever's broken").
The same figure, stood up and without the seat belt, acts out `game.harm.fix` while the repair sets it (the fields are at the
top of the file). It climbs out by the seat, goes round the rig along a line 0.4 m off the body and never through it, kneels or
stands with both hands on the job, and climbs back in. A door does not open: in a closed rig it passes through. It comes out of
the Tumbler and the tank too, from the top. The living cars have nobody, so nobody gets out of them. `wayRound(veh, from, to).len` is how far
it has to go, for allowing time. Friends online do not see it. `node tests/mechanic.mjs` checks every rig on a slope. What is in
its hands is under "Damage anywhere, and trail repair".

### Rebuilt rigs on Low graphics (2026-12-28)

The panel by panel rigs hold two to three times the triangles they had. On Medium a race of four of them costs what a race of the Bronco,
Wrangler, G 63 and Jimny already did (2.8 against 3.0 million triangles a frame). On Low those four have lighter files (`-far.glb`) and the
rebuilt ones had none: a race of four went from 0.72 to 1.05 million. `js/lighter.js` now thins a rig to about 100,000 triangles as it loads
on Low: 0.70 million, less than before, with no extra download. The Garage and the camp show the full model.

## Real gearing, real acceleration (`js/gearbox.js`, `js/tuning.js`, `js/road.js`; owner, 2026-12-28: "maybe it's revving too quickly and jumping to the next gear. There's not like enough build up to the next gear")

What was wrong, measured on level pavement, floored from a stop with the aids On:

- The tires were spun up about 20 mph past the road before traction control woke (it faded in from 9 mph), and the gearbox counts the
  driven wheels. The Wrangler was in second at 4 mph and back in first at 12, with the needle on the redline after 0.4 s.
- The gearing was not real. One gear was set to reach the redline at an assumed top speed, so a Willys pulled first to 52 mph (26
  really), a Humvee to 56 (30), and the 4Runner, GX and G-Class ran out of first too early. The Regear row printed the true figures.
- Wheelspin was added to the revs twice, so the tachometer and the horsepower and torque figures ran ahead of the engine.
- At half to 70% pedal it changed up at 64 to 77% of the revs, and the pedal's curve gave 20% of the power at half travel.

The readout itself was honest: rated peaks, horsepower = torque x rpm / 5252. Floored, a rig averages about 75 to 80% of its rated power on
the way to 60 mph, because tires limit it at the start and the revs drop at each change.

How it works now, high range only (low range, where obstacles are graded, drives as before; only its tachometer lost the double count):

- `redlineSpeed` (`js/tuning.js`): the road speed at the redline from the redline, first gear, the axle and the tire. Rigs in `GUESSED`
  (figures estimated) and electric rigs keep the old way. An engine swap that revs far higher gets an axle to suit (`SWAP_FIRST`, `SWAP_TOP`), and top gear is good for 50 mph on any tire (`TOP_LEAST`). A box with a crawler gear pulls away in `lo` (the Unimog in third).
- Traction control from the first turn of the wheels on pavement, aids On (`off`, `TC_AWAY` in `js/physics.js`). Launch control uses it in four-wheel drive.
- The box holds its gear while tires spin on pavement too, on the limiter, except with one side on the grass (`split`). `UP_FOOT` lets part
  throttle build more revs, `KICK` takes a lower gear sooner when floored, `STALL` holds the launch revs until the road catches up.
- `ROAD_PEDAL`: above about 16 mph on pavement in high range, wheel straight, the pedal gives more at part travel. On dirt and in a bend it is as fine as before.
- `PULL` (`js/road.js`): each rig's share of rated power that reaches the road (off the pavement this comes in with speed, `shareOf`, and with the aids Off not at all, so slides are held as before) and its grip under power on pavement, set from the road tests below.

| Rig | Real, 0 to 60 s (quarter mile) | Game | Source |
| --- | --- | --- | --- |
| toyota-fj40 | 14 | 14.0 | Motor Trend 1975, 0-60specs.com |
| defender-classic | 14.3 | 14.3 | encycarpedia (Td5) |
| toyota-older | 11.9, (18.6) | 11.8, (18.4) | MotorWeek 1993, 0-60specs.com |
| humvee | 9.4, 26.1 | 9.1, 25.9 | AM General, at full load (0 to 30, 0 to 50) |
| jeep-wrangler-jl | 4.5, (13.2) | 4.5, (13.2) | Edmunds and 0-60specs.com (4.0 to 5.2 published) |
| ford-bronco | 5.6, (14.4) | 5.6, (14.4) | Car and Driver |
| toyota-trd-pro | 7.1, (15.4) | 7.1, (15.3) | Motor Trend, 0-60specs.com |
| lexus-gx | 6.5, (14.9) | 6.2, (14.9) | 0-60specs.com |
| suzuki-jimny | 12.5 | 12.5 | Autocar India, Auto Express (estimated from 0 to 100 km/h) |
| mercedes-g-class | 4.1, (12.4) | 4.0, (12.4) | Edmunds |
| defender-new | 3.8, (12.3) | 4.0, (12.4) | MotorWeek (Octa) |
| rivian-r1t | 3.3, (11.7) | 3.3, (11.6) | Edmunds |
| gmc-hummer-ev | 3.3 | 3.3 | Car and Driver via Carscoops |
| cybertruck | 2.6, (11) | 2.8, (11.0) | Car and Driver via Carscoops |
| ineos-grenadier | 8.8, (16.6) | 8.9, (16.7) | Edmunds |
| ford-ranger-raptor | 5.3, (14.1) | 5.4, (14.1) | 0-60specs.com |
| ford-f150-raptor-r | 3.7, (12.1) | 3.7, (12.1) | MotorWeek |
| aston-db5 | 8.1 | 8.0 | Autocar |
| delorean | 10, (17.5) | 10.1, (17.6) | 0-60specs.com (the plain car) |
| grave-digger | 1.52 | 1.5 | Edmunds (0 to 30) |
| audi-quattro-s1 | 3.1 | 3.1 | Audi MediaCenter (0 to 62) |
| porsche-gt3-rs | 2.7, (10.8) | 2.7, (10.8) | dragtimes, fastestlaps |
| corvette-zr1x | 2.1, (9.2) | 2.1, (9.2) | Car and Driver |
| m1-abrams | 7.2 | 7.2 | globalsecurity.org (0 to 20) |

Run out to the redline (`UP_LAST`, `PEAK_LATE` in `js/gearbox.js`; owner, 2026-12-30: "I wonder if it was shifting around 6,000 RPM instead of its
9,000 RPM red line"): it was not, the GT3 RS changed at 8,430 to 8,630, but every rig stopped at 91 to 96% of its redline. Floored on pavement, an engine that
makes its power at the top now changes at 98.5% (the GT3 RS at 8,630 to 8,860). Engines whose power peaks earlier (4Runner, GX, Cherry Bomb, Grave Digger) still change at 96%.

Estimated, no road test found: K5 with the 350 (12.5, from 11.9 for the 400 V8), Willys, Unimog, Supra at 1,000 hp, Hitch, Cherry Bomb, Tumbler, buggy,
Batpod, RB1, Delta S4. The Cybertruck's quarter mile and the redline of some rigs are from memory. The DB5's and Grenadier's low `PULL` shares stand for
gross ratings and losses together. Consequences of real gearing: the Grave Digger is out of revs at 72 mph (it did 156; low range still runs to its old 90), the Unimog at 66, the Humvee at 76.

Where the power peaks (owner, 2026-12-31: "Double check that all of our revs and redline and engine" output "is really good right now"). Every rig and
swap ran out its gears and reached its published figures, but the curve put most power peaks on the redline itself, and the 4Runner's at 3,720 rpm. An engine
can now carry `hpAt` (`js/rigs.js`), the rpm its horsepower is published at; `pinned` in `js/powertrain.js` puts the peak there and lets power ease off to the
redline. Sixteen rigs and three swaps have it (all checked against published listings but the Unimog's). The extra power under
the curve is taken back in `PULL`, so 0 to 60 times hold. The trail test rig, the Wrangler, has none, so obstacle grades did not move. Check: `tests/engine-output.mjs`.

Climbing (owner, 2026-12-30, a Land Cruiser on a hill in first or second: "with full throttle, was not letting me get up to redline"). Altitude was
already in (`altK`: about a quarter less at 8,000 ft without a turbo, 6% with one). Two things were wrong. The box changed on speed alone, so on a
climb it held a tall gear at 2,200 rpm where a real automatic kicks down; now, floored in high range, the driving model tells it what holding the speed takes
(`box.need`) and it takes the lower gear when that pulls harder, and does not change up into one that could not hold the speed (`CLIMB_*`
in `js/gearbox.js`). And the power share set for 0 to 60 also cut the pull on steep hills: leaning on a climb nothing is being spun up, so half of what
it holds back returns as the hill takes more of the push (`CLIMB_EFF` in `js/physics.js`). Floored up a 12% dirt grade at sea level the 80 Series
went from 34 mph in second at 2,260 rpm to 43 mph in first at 5,200. In high range a steep hill at altitude still bogs these rigs down: that is what 4L is
for. Low range is untouched. Check: `tests/climb.mjs` (nine rigs, four grades, sea level and 8,000 ft).

Checks: `tests/acceleration.mjs` holds every rig to the table (5% or 0.2 s) and checks that no gear is taken back, revs do not sag and changes come near the redline.
`tests/engine-output.mjs` allows for `PULL`; `tests/loose-gears.mjs` expects the G-Class in third at about 58 mph on pavement (its real second); `tests/tuning.mjs` times
deeper gears to 15 mph, since by 30 the FJ40 on 5.29s has had to change twice.

## The bulldozer and the excavator, and ground that moves

The owner, 2026-12-28: "I'd like a helicopter, an excavator, and a bulldozer. Also, see what you can do by having the excavator and the
bulldozer actually move terrain around." Both are this game's own designs, sized like large real machines (61 and 57 tonnes) and much
quicker than any real one (about 22 and 19 mph) so a trail can be driven. They are under More.

**The ground.** `js/earth.js` is a sheet of height changes over the detailed ground: 0.5 m cells in 8 m squares that exist only where
something was moved. `World.height`, `ground` and `surface` add it in, so everything that stands on the ground stands on it, and
`js/earth-view.js` draws the same numbers. Nothing is lost: what is cut is in a blade, a bucket or a heap. Loose earth slides to its
slope (`settle`, once a frame). Limits: about 3 m down in soft ground (far less on slickrock), 5 m up, not in rock, pavement, ice or
concrete, not beside trees, buildings or props, only where the detailed ground is loaded, no overhangs. It lasts until the trail is left.
Grass, small plants and loose rocks where the ground was opened are refreshed by `js/digger-ui.js`.

**The machines.** `js/diggers.js` is the physics of the blade (`Blade`) and the arm (`Arm`), as `veh.tool`, for any row in `js/rigs.js` with
`blade` or `arm`. `tool.dig` is off until the game allows it: the driver's own rig, and never in the arena, a derby or on the drag strip.
The blade is held to a grade that follows the ground slowly, so it cuts flat. `js/digger-model.js` draws them; the models come from
`tools/rig-hero/rigs/bulldozer.mjs` and `excavator.mjs`. `high` on a row tips the chase views down so the machine does not hide its own work.

**The controls** (`js/digger-ui.js`; the keys are `js/crosshair.js` without its weapons):

| | phone | controller | keyboard |
|---|---|---|---|
| Bulldozer | steering and pedals; Raise and Lower | the same as other rigs; right bumper raises, left lowers | R, F |
| Excavator | left stick drives any way, right stick (or a drag) aims the arm; Dig, Smash | sticks the same; right trigger digs, left dumps or lets go; right bumper smashes | W A S D, arrows; F, R |

A tap on Raise or Lower is the next height (up, level, 8 in, 16 in down), a hold moves it. Dig becomes Dump with a load, Grab with a rig in
reach and Throw with one in the bucket. The house follows the view, and tilting the view down brings the bucket nearer. Kid controls: the
horn key works the blade or the bucket.

**In a demolition.** `tool.guard` is the share of a hit that gets past the steel: the blade stops nearly all of a shell from the front.
The bucket's hits (`smash`, `crush`, `thrown` in `WEAPONS`) count with weapons off, as a bumper does. Rigs over 26 t are crushed, not
lifted. By computer drivers on Hard: the tank and the bulldozer 7 to 5, the tank and the excavator 9 to 7, the excavator beats the bulldozer.

**Friends.** `js/earth-link.js` sends what each spot changed by, four times a second, over the derby's relay (`rig:pit`, number -8). A newcomer asks
and whoever has been there longest sends all of it. A friend's report carries the pose of the blade or the arm in places 41 to 43, with the
number of the rig it holds, and that rig's own game does the lifting. Outside a derby a smash does not move a friend's rig.

Checks: `tests/earth.mjs`, `digger-ui.mjs`, `digger-derby.mjs`, `digger-online.mjs`, and rows in `models.mjs` and `bodies.mjs`.

## The DB5's oil, smoke, mines and slashers

The owner, 2027-01-01: "I feel like the DB5's oil slick does not do much. It needs to make the environment much more slippery. And its mines
... are they motion detecting or on a timer? Because they should probably be motion detecting. And I like the smoke screen to be effective.
And the tire slasher things, those should do real damage. And pop tires." The mines had been on a 2.5 second timer. Every figure is ours.

The rules are `js/slicks.js` (plain numbers, no drawing); `js/qbranch.js` lays and draws them, one `Laid` a game, whoever laid them
(`laid(g)`; a computer's weapons pass their own small `g`, whose `real` is the game); `js/gadgets.js` works the keys.

- **Oil.** Five seconds a press, a patch every 2.6 m that spreads to 3.3 m, 72 at most. It had a tenth of a tire's grip for a whole minute, and a DB5 standing in it never got out. The owner, 2027-01-02:
  it "should lose its slipperiness at some point, rigs shouldn't stay stuck there and they should still have some traction, just a lot less ... or if they go into it with speed they might get out quickly
  but be sent sideways, following physics as best as possible". Now a tire keeps 30% of its grip at a walk, when it has time to press through the film, and 13% at speed or spinning (`slow`, `fast`, `ride`).
  A patch lasts 40 s and loses its slip over the last 25 (`slickness`), sooner where wheels roll or spin on it (`worn`); what is drawn fades with it. From a standstill in the middle of 24 m of it,
  rigs are out across it in 2 to 5 s and along it in 4 to 9 s. Met at speed it sets a rig turning (`turn`): little if it is rolling straight through, a lot if it was steering, braking or on the gas. At 45 mph with a little
  steering a DB5 goes 65 degrees or more sideways, a Jeep or Land Cruiser about 40. The heist's oil (`world.spill`) goes by the same rules, and a patch that has mostly dried no longer spins a police car.
  It starts 2.6 m behind the tail, so the DB5's own tires stay off it, but it is as slippery for the DB5 if it comes back.
- **Smoke.** Six seconds a press, clouds that hang 16 s. `hidden(world, a, b, me)` is asked by the demolition's drivers (they head for where they last saw you
  and hold fire), the police (they lose sight, the helicopter too if you are in it), the T-Rex, and the aim assist. Computer drivers also slow down
  in it. Whoever is inside somebody else's sees next to nothing (the veil); nobody is blinded by their own. It has its own clouds, not the
  shared particles, which were too few to hide anything.
- **Mines.** Armed after a second (a blinking red lamp), then they go off when a rig that is moving (over 0.5 m/s) comes within 1.7 m of its side:
  friends, computers, police, race rivals and the city's own cars. Not the rig that laid it, nor its team, though the blast hurts them too.
  Three at a time, a fourth replaces the oldest; they give up after two minutes, 45 s in a demolition.
- **Slashers.** Ten times a second, each hub's cutter meets the nearest wheel of a rig within 60 cm. Where damage counts a Jeep's tire goes in about 0.4 s and it loses
  about 40 of its 100 health in four seconds. With the Damage switch off a computer's tire still pops, and is up again after 25 s; a friend's rig goes by their own switch.

**Friends** see and feel all of it: `TAIL` in `js/qbranch.js` adds bits to report place 38 (oil, smoke, cutters, a count of mines laid). The mine is set off in
the game of whoever laid it, and the blast goes out like any other. The city's own cars take no notice of oil: they follow a line, not physics.

Checks: `tests/db5-gadgets.mjs` (the rules), `db5-gadgets-ui.mjs [dir]` (in the game, with pictures), `db5-online.mjs` (two players), and the mine in `blasts.mjs`.

## Words for distances and for what you drive on
A distance a player reads in a menu or on an end screen comes from `miles()` and `feet()` in `js/units.js`, which follow Settings (mph or km/h). On the driving screen, `game.wayWord` is "road" on paved maps and "trail" elsewhere: use it instead of writing "trail". `tests/end-words.mjs` looks for both.

## What is in the save
The save is read once, through `mend()` in `js/save.js`. Anything new kept there by trail, rig or name goes in its `BOOKS` list, with what an entry needs to be worth keeping; a new setting with a few choices goes in `CHOICES`. `tests/old-saves.mjs` opens the game with old, foreign and damaged saves.

## Downloads on a weak connection
A file the game cannot do without is fetched with `steady(url)` (bytes) or `steadyJson(url)` from `js/steady.js`, never with a bare `fetch`: it asks again when the connection drops it or goes silent. Sounds and decoration may still use `fetch`, as they have something to fall back on. `tests/weak-connection.mjs` drops, stalls and refuses every data and model file.

## When the device takes the graphics away
A phone may drop a page's WebGL context in the background, and a computer when its graphics chip restarts. `App._dark` pauses the drive, `App._light` puts it right when the context is back: three.js sends geometry and pictures again by itself, but not what was only ever drawn on the chip, which is the sky's reflection (`Game.setHour` draws it again). On High on a phone the page lets its own copies of pictures go (`letGo` in `js/quality.js`), so there the drive is built again on the same spot (`redraw(true)`). Anything new that is drawn once into a render target must be drawn again in one of those two places. A load cut short starts again, three times at most. `tests/picture-back.mjs [last]`.

## A physics check of every menu (owner, 2027-01-01: "a physics evaluation and fix for each of the menus. I want to make sure nothing is being neglected")

All 52 rigs were put through the same measurements on made-up ground (flat, slopes, a pool, a kicker), then what each of the four menus
adds was measured on top. What held, what did not, and what was left alone on purpose.

**Held (no change).** Every rig falls at 9.81 m/s² and lands in one thump (3 m in 0.78 s). Stopping distance is the same at 30 frames a
second as at 60 (the physics steps at 240 a second whatever the screen does). Left and right turns mirror each other to within 0.2 m.
The brake holds every rig on a 20 degree slope. Braking from 60 mph is 0.84 g for the trucks and 1.1 to 1.3 g for the sports cars;
grip on a 45 m circle is 0.7 to 0.85 g for trucks, 1.0 to 1.2 for sports cars, 1.8 for the RB1. Climbing in low range with both axles
locked tops out at 34 to 37 degrees on rock, 29 to 32 on dirt, 12 to 15 on snow and ice. Water: everything wades 0.4 m, trucks get
through 0.8 m slowly, 1.2 m drowns the engine, 2 m floats the body. Crawling's gear: 29 of 32 cards change the rig itself and the other
three (zip ties, spotter, drone) are tools. Demolition: two rigs that meet keep 91 to 100% of the momentum they came with, whatever
their weights (Jimny into Unimog, RB1 into Hummer EV, Batpod into Wrangler); what runs into the tank or a giant stops dead, as it
should. Heist: police cars are full rigs (0 to 60 in 3.3 to 4.9 s, 1.0 to 1.2 g of brakes), and loot has weight (a Wrangler with
1,200 kg aboard takes 6.5 s to 60 instead of 4.9, 4 m further to stop, and sits 8 cm lower).

**Fixed.**
- *Animals and riders turned over in the air.* With no hoof on the ground nothing held a rig on legs level: it kept whatever turn
  it left the ground with, and the Utahraptor, both riders and (less) the T-Rex came down on their backs off any ramp, even 8
  degrees. Now their balance works in the air as hard as on the ground (`AIR_SPIN` in `js/legs.js`), but only while they turn
  slower than 4 to 8 rad/s, so one thrown spinning by a hit still goes over. The crocodile, low and wide, now keeps its feet
  through the knock that rolls the others (`tests/beasts.mjs` knocks harder until each goes over).
- *The Roadster no longer got up a wall through a tight curve* (`tests/fans.mjs`: 38 m up a 75 degree wall in 8 s before the road
  differentials of "Why every road car drove wrong", 8 m after). Bounced about on the wall, it has two tyres in the air one moment
  and the other two the next; traction control read that as a differential at its limit and cut the motor each time the car came
  down. It now judges a differential only with the rig settled on at least three tyres (`TC_DOWN`, `set3` in `js/physics.js`). A
  hairpin that lifts the inside rear tyre leaves three down, so the GT3 RS fix stands (`tests/track.mjs gt3`).
  It does not settle `tests/city-race.mjs`, as first thought. That check runs three rivals through traffic and fails a line at
  1 s inside a city car or three knocks over 10 mph on Easy. Five versions of the code gave five different sets of lines: the
  live game before this failed k21 medium (3.3 s), this change passed, this change on top of the newest live game fails k20 easy
  (three knocks) and k21 medium (1.2 s), the same code with the gate switched off passes, and the newest live game alone passes.
  Counted over all six lines the versions are alike (13 or 14 knocks over 10 mph, about 1 s inside a car). Its limits sit inside
  its own scatter, so it cannot judge a physics change on one run.
- *The 911 GT3 RS's collision box* was 7 cm too wide each side (its model had changed; `js/bodies.js`).
- *Checks that had stopped looking.* `tests/bodies.mjs` died on the first rig without a model file (people on foot), so it had
  not compared a single box since Kestrel arrived. `tests/release.mjs`, `tests/reverse.mjs` and `tests/road-grip.mjs` failed on
  people on foot, the walker and the helicopter, which they were never about. `tests/hunted.mjs`: its test driver missed the
  ferry's ramp, drowned the engine in the river and sat there until the clock ran out; it now uses Back to track there, as a
  player would.

**New check.** `node tests/basics.mjs` (30 s): the list under "Held" for every rig, rigs on legs off ramps, and momentum in eight
collisions. Run it after any change to `js/physics.js`, `js/legs.js`, `js/tracks.js` or `js/contact.js`, and for a new rig.

**Left alone, and why.**
- Heavy rigs at street pressure bog in mud and sand (the Hummer EV, 4.2 t on 35s, cannot move in flat mud at any throttle; aired
  down it drives off). That is ground pressure doing what it says, and the coach names the fix.
- (The electric trucks had no speed limiter. Done since: see "Speed limiters" below.)
- A rig that leaves a kicker slowly enough for its front wheels to drop while the rear ones are still on it noses over (a Wrangler
  off a 2.7 m drop at 25 mph lands on its roof). Real, and the arena's ramps are shaped so it does not happen at speed.
- The Batpod can end on its back off a steep ramp and stays there until it is set down again.
- Rigs on legs climb far steeper than tyres on everything, ice included (the riders 40 degrees of ice, the Utahraptor 46).
- People on foot (Kestrel, Meridian) fall at 17 m/s², not 9.81: their own feel, in `js/sling.js`.
- The Unimog goes over on a 29 degree side slope; its track and the height of its mass alone would give 37. Soft long springs
  take the rest.
- Still open from before: `tests/race-grid.mjs` t17 (a grid of hard computer drivers is not quicker than a medium one: they
  get in each other's way), and with the aids Off the Supra and ZR1X spin in the Pikes Peak hairpins, as 1,000 hp does.
- `tests/convoy.mjs` fails one line on the live game and before the road fix too: in Salt Lake City the check's own driver now
  races at up to 110 mph, and the Bronco that follows is flat out and 60 m back 41% of the time. It is never set back. The
  follower is simply slower than a racer there, so nothing was changed. (The same check crashed on its last line, because its
  stand-in traffic lacked the list of cars that block a lane; it has one now and that line passes.)
- `tests/derby-games.mjs` failed one heat in one run: the Utahraptor's middle was inside a Coliseum pillar's outline for a single
  frame as it cut the corner. The check now allows two such frames; a beast that walks through a pillar is inside for many.
- `tests/city-convoy.mjs` fails one line on the newest live game too (k21 lead at 25 mph: the convoy rig runs into something 8 times).
- `tests/kid-fly.mjs` has one case in 144 (t9, DeLorean, wheel pulled about, from 900 m) where the car, after a soft landing on
  the trail, slides off it and Kid controls puts it back. Over eight other random seeds (576 flights) it never happens, before or
  after this change; any one-line change to the physics makes that case pass or fail.

## Speed limiters (owner, 2027-01-02: "Yes they should have real top speeds")

The physics check found the electric trucks running to 178 to 185 mph on a track, and gas trucks past their limiters too. Eight
rigs now carry `limit` in `js/rigs.js` (metres a second), the speed their maker holds them to:

| Rig | Before | Limit | Now | Figure from |
|---|---|---|---|---|
| GMC Hummer EV | 185 mph | 106 | 105 | RealTruck and Ford-Trucks lists of fastest pickups (Jalopnik: 112, or 105 on mud tyres) |
| Rivian R1T (835 hp quad) | 178 | 110 | 109 | Wikipedia, Rivian R1T (the 2026 quad is 130) |
| Tesla Cybertruck (Cyberbeast) | 179 | 130 | 129 | RealTruck, Ford-Trucks |
| Jeep Wrangler Rubicon 392 | 143 | 100 | 99 | Jalopnik, "vehicles that reach top speed in the quarter mile" |
| Mercedes-AMG G 63 | 154 | 137 | 134 | Top Gear first drive (149 with the AMG package) |
| Ineos Grenadier | 108 | 99 | 96 | Auto Express specification table |
| Ford Ranger Raptor | 136 | 107 | 105 | owners' reports on ranger6g.com, not a Ford page |
| Ford F-150 Raptor R | 160 | 114 | 112 | Jalopnik, RealTruck |

None of these came from a maker's own page: the search here returned press and reference pages only. No figure was found for the
Bronco Raptor (127 mph in the game), the GX 550 (134) or the 4Runner (132), so they are as they were; the Defender Octa (159
against a real 155) and the rest are within a few mph of real or are not real cars.

How: `limit` only caps speed (`vlim` in `js/physics.js`), on any ground. It is separate from a road car's `vmax`, which also
spaces the gears: the first try reused `vmax`, and that respaced a Wrangler's gearbox and changed how it drove at 15 mph. With
`limit`, a truck below its limit drives bit for bit as before (four trucks, nine seconds of full throttle with steering: same
position to the last digit), so no trail grade can move. An engine upgrade lifts the limit with the cube root of power, as
`vmax` does. Race Index: Hummer EV 530 to 496, R1T 527 to 501, F-150 Raptor R 522 to 513, Wrangler 474 to 459; the other four
never reached their limit on the ranking lap. Measure: `/mnt/project-files/rig-hero/physics-audit/top.mjs`.

