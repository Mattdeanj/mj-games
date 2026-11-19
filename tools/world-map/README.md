# World map generator

The World Map board (`shared/world-map.js`) is generated from hand-drawn
coastlines so territory shapes are free-form rather than square.

1. `gen.py` – coastline polygons (world units, 100 × 62) and one or more seed
   points per territory. Rasterises the land with wiggly coasts and splits each
   landmass between its territories (nearest seed, with a slight warp so
   borders wander). Writes `terr.npy`.
2. `build.py` – tidies stray specks, decides which 20 × 20 sea squares count as
   land (≥ 50 % covered; every territory gets at least one), traces outlines,
   label spots, drawn borders and the dashed sea routes. Writes `out.json`.
3. `make_js.py` – writes `shared/world-map.js` from `out.json`.

Run from this folder: `python3 gen.py && python3 build.py && python3 make_js.py`
(needs numpy and opencv-python).
