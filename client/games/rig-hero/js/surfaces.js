// Ground types. Ids match tools/rig-hero/bake.py. Numbers are for an all-terrain tyre at street pressure.
//   mu    grip      rr   rolling resistance (share of the load)     soft  how far a spinning tyre digs in
//   air   how much grip airing down adds        float  how much airing down cuts the drag of soft ground
export const DIRT = 0, ROCK = 1, SAND = 2, MUD = 3, SNOW = 4, GRASS = 5, GRAVEL = 6, BED = 7;
export const SURFACES = [
  { id: "dirt",   name: "Dirt",   mu: 0.74, rr: 0.035, soft: 0.12, air: 0.08, float: 0.2, dust: 0.6, terrain: null },
  { id: "rock",   name: "Rock",   mu: 0.86, rr: 0.018, soft: 0.0,  air: 0.16, float: 0.0, dust: 0.1, terrain: "R" },
  { id: "sand",   name: "Sand",   mu: 0.50, rr: 0.13,  soft: 1.0,  air: 0.36, float: 0.55, dust: 1.0, terrain: "S" },
  { id: "mud",    name: "Mud",    mu: 0.36, rr: 0.11,  soft: 0.85, air: 0.14, float: 0.3, dust: 0.0, terrain: "M" },
  { id: "snow",   name: "Snow",   mu: 0.30, rr: 0.075, soft: 0.6,  air: 0.26, float: 0.4, dust: 0.0, terrain: "N" },
  { id: "grass",  name: "Grass",  mu: 0.60, rr: 0.05,  soft: 0.18, air: 0.08, float: 0.2, dust: 0.15, terrain: null },
  { id: "gravel", name: "Gravel", mu: 0.68, rr: 0.03,  soft: 0.06, air: 0.08, float: 0.1, dust: 0.8, terrain: null },
  { id: "bed",    name: "Creek bed", mu: 0.50, rr: 0.06, soft: 0.22, air: 0.14, float: 0.2, dust: 0.0, terrain: "W" }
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
