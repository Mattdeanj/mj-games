// Ground types. Ids match tools/rig-hero/bake.py. Numbers are for an all-terrain tyre at street pressure.
//   mu    grip      rr   rolling resistance (share of the load)     soft  how far a spinning tyre digs in
//   air   how much grip airing down adds        float  how much airing down cuts the drag of soft ground
export const DIRT = 0, ROCK = 1, SAND = 2, MUD = 3, SNOW = 4, GRASS = 5, GRAVEL = 6, BED = 7, ASPHALT = 8, ICE = 9, PACKED = 10;
// lat: share of the grip left for holding a line sideways (loose ground lets the tail step out, mud slides off camber)
// berm: at speed, the grip a tyre sliding sideways gains from the loose ground it piles up against itself (a locked one too): on gravel the quick way round is sideways
// drop: grip lost when the tyre is spinning hard (snow polishes, grass tears, gravel rolls; on rock and dirt it is the same modest loss)
export const SURFACES = [
  { id: "dirt",   name: "Dirt",   mu: 0.74, rr: 0.035, soft: 0.12, air: 0.08, float: 0.2, dust: 0.6, lat: 1, drop: 0.15, berm: 0.12, terrain: null },
  { id: "rock",   name: "Rock",   mu: 0.86, rr: 0.018, soft: 0.0,  air: 0.16, float: 0.0, dust: 0.1, lat: 1, drop: 0.15, terrain: "R" },
  { id: "sand",   name: "Sand",   mu: 0.50, rr: 0.13,  soft: 1.0,  air: 0.36, float: 0.55, dust: 1.0, lat: 0.85, drop: 0.1, berm: 0.2, terrain: "S" },
  { id: "mud",    name: "Mud",    mu: 0.36, rr: 0.11,  soft: 0.85, air: 0.14, float: 0.3, dust: 0.0, lat: 0.78, drop: 0.1, berm: 0.1, terrain: "M" },
  { id: "snow",   name: "Snow",   mu: 0.44, rr: 0.06, soft: 0.5,  air: 0.26, float: 0.4, dust: 0.0, lat: 0.82, drop: 0.3, berm: 0.18, terrain: "N" },
  { id: "grass",  name: "Grass",  mu: 0.60, rr: 0.05,  soft: 0.18, air: 0.08, float: 0.2, dust: 0.15, lat: 0.92, drop: 0.22, berm: 0.06, terrain: null },
  { id: "gravel", name: "Gravel", mu: 0.68, rr: 0.03,  soft: 0.06, air: 0.08, float: 0.1, dust: 0.8, lat: 0.88, drop: 0.24, berm: 0.2, terrain: null },
  { id: "bed",    name: "Creek bed", mu: 0.50, rr: 0.06, soft: 0.22, air: 0.14, float: 0.2, dust: 0.0, lat: 0.9, drop: 0.18, berm: 0.08, terrain: "W" },
  // the paved circuits under Tracks: a dry race surface
  { id: "asphalt", name: "Asphalt", mu: 1.02, rr: 0.012, soft: 0.0, air: 0.0, float: 0.0, dust: 0.0, lat: 1, drop: 0.2, terrain: null },
  // bare glacier ice, blown clean by the wind (Antarctica): the least grip there is, and a spinning tyre only polishes it
  { id: "ice", name: "Ice", mu: 0.33, rr: 0.014, soft: 0.0, air: 0.12, float: 0.0, dust: 0.0, lat: 0.86, drop: 0.26, terrain: "N" },
  // snow groomed into a road or carved and packed hard by the wind (Antarctica). Never in a tile: js/world.js `surface` says where
  { id: "packed", name: "Packed snow", mu: 0.56, rr: 0.026, soft: 0.04, air: 0.16, float: 0.1, dust: 0.0, lat: 0.86, drop: 0.24, berm: 0.08, terrain: "N" }
];
// Terrain-response modes, as on the rig card in Mud, Steel, and Glory. Slippery covers snow and water.
export const MODES = [
  { id: "auto", name: "Auto", matches: [] },
  { id: "slippery", name: "Slippery", matches: ["N", "W"] },
  { id: "mud", name: "Mud", matches: ["M"] },
  { id: "sand", name: "Sand", matches: ["S"] },
  { id: "rock", name: "Rock", matches: ["R"] }
];
export const TERRAIN_NAMES = { R: "Rock", S: "Sand", W: "Water", N: "Snow", M: "Mud" };
