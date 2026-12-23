# Rig Hero

A third-person off-road driving game built on Mud, Steel, and Glory: the same rigs, gear cards,
terrain types and trails, but you drive. It lives at `client/games/rig-hero/` as a standalone page
(ES modules, no build step; three.js 0.160 and fflate are vendored under `vendor/`).

## What is real and what is made up
- **Route**: the mapped line of the trail from OpenStreetMap (read through Overture Maps).
- **Ground**: USGS 3DEP 1 m lidar where the 1 m product covers the trail, blended into 10 to 30 m
  elevation (AWS Terrain Tiles) beyond the corridor and where lidar is missing. `meta.json` records
  the lidar share (`lidar`), and the trail picker shows it.
- **Colour and vegetation**: Sentinel-2 summer imagery (true colour and NDVI).
- **Made up for the game**: the Mud, Steel, and Glory stages are laid along the route in order, and
  each stage's terrain (rock, sand, water, snow, mud) gets obstacle zones baked into the ground. The
  trail is also "benched": the real rise and fall along the line is kept, but cross slope on the
  tread is capped so a mapped line a few metres off the wheel tracks is still drivable.
- Google Maps is not used: its terms do not allow extracting terrain, and open data is better here.

## Layout
- `js/physics.js`: the rig (240 Hz): suspension, anti-roll bars (sway bar disconnect), open and
  locked axles, transfer case, tyre pressure, sinkage, wading, winch, traction boards, damage.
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
node client/games/rig-hero/tests/drive.mjs t34 jeep-wrangler-jl 10400   # autopilot drives the trail in Node
node client/games/rig-hero/tests/shot.mjs out.png "?trail=t34&hook=1" 393 852 20 mobile   # browser screenshot
```
`?hook=1` exposes `window.__rh` (the app, and `game` while driving).
