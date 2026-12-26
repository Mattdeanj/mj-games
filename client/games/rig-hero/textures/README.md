# Ground photos

`ground.jpg` is eight 512 px squares stacked top to bottom: rock, slickrock, dirt, gravel, grass, sand, mud, snow.
Each square is a photo divided by its own average, so in the game it adds grain to the ground's colour without changing it.

The photos are from Poly Haven (polyhaven.com), released as CC0 (public domain):
rock_boulder_dry, sandstone_cracks, rock_ground, floor_pebbles_01, forrest_ground_01, sand_01, brown_mud_03, snow_02.

# Relief and leaves

`relief.jpg`: the shape of the same eight surfaces (red and green: the photo's normal map; blue: its height), from the
same Poly Haven assets. Built by `tools/rig-hero/ground-relief.py`.

`leaves.webp`: the leaf pictures the plants wear, four cells across and two down, from Poly Haven's CC0 plant models
(fir_tree_01, pine_tree_01, tree_small_02, island_tree_02, fern_02, grass_medium_01). Built by `tools/rig-hero/leaf-atlas.py`.
