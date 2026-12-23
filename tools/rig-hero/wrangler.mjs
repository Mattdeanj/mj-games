import { model } from "./hero.mjs";
import { exportLevels } from "./export-levels.mjs";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
await exportLevels(
  RIGS.find((r) => r.id === "jeep-wrangler-jl"),
  model,
);
