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
- Obstacle zones (rock gardens, mud, sand, snow, fords) exist in `bake.py` but are off; a trail would
  have to set `obstacles=True` in `trails.py` to get them.
- Google Maps is not used: its terms do not allow extracting terrain, and open data is better here.
- `node tools/rig-hero/report.mjs` prints a table (length, climb, start and end coordinates, lidar share)
  for checking each trail against the real one.

## Layout
- `js/physics.js`: the rig (240 Hz): suspension, anti-roll bars (sway bar disconnect), open and
  locked axles, transfer case, tyre pressure, sinkage, wading, winch, traction boards.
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
node client/games/rig-hero/tests/shot.mjs out.png "?trail=t34&hook=1" 393 852 20 mobile   # browser screenshot
```
`?hook=1` exposes `window.__rh` (the app, and `game` while driving).

## The rigs' real numbers

`js/rigs.js` holds a `SPEC` table with each rig's published ground clearance, approach, breakover and departure
angles, horsepower, torque and curb weight, with the source beside each row. Breakover angles marked "est" were not
published and are worked out from the wheelbase. The driving model uses them directly: weight and power come from the
table, the low point of each bumper sits on the approach or departure line off the tyre, the belly sits on the
breakover lines, and the axles sit at the ground clearance (`physics.js`, "Heights above level ground"). `tests/mechanics.mjs`
checks that a 36 degree face stops a GX 550's bumper and not a Wrangler's, and that a 34 cm ridge touches a Land
Cruiser 80's belly and not a Hummer EV's. Changing a number in `SPEC` is the owner's call.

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
