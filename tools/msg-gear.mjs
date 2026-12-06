// Write the gear card art (client/games/mud-steel-glory/js/gearart.js) to assets/gear/<id>.svg.
// Usage: node tools/msg-gear.mjs [--sheet out.html]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const game = path.join(repo, "client/games/mud-steel-glory");
const A = require(path.join(game, "js/gearart.js"));
const D = require(path.join(game, "js/data.js"));
const dir = path.join(game, "assets/gear");
for (const id of D.gearIds) fs.writeFileSync(path.join(dir, id + ".svg"), A.svg(id, D.gear[id].group, D.gear[id].terrain));
console.log(`Wrote ${D.gearIds.length} gear cards to ${path.relative(repo, dir)}`);
const i = process.argv.indexOf("--sheet");
if (i > 0) fs.writeFileSync(process.argv[i + 1], `<!doctype html><body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(6,200px);gap:6px;padding:6px;font:12px sans-serif;color:#ccc">` +
  D.gearIds.map((id) => `<div><div style="width:200px">${A.svg(id, D.gear[id].group, D.gear[id].terrain)}</div>${D.gear[id].name}</div>`).join("") + `</body>`);
