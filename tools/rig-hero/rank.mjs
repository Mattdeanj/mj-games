// node tools/rig-hero/rank.mjs      Writes client/games/rig-hero/js/rig-ranks.js: every rig's score in each menu as it comes from the factory,
// which is the order the garage's tabs stand in. Run it after adding a rig or changing how one drives, fights or scores. About 20 seconds.
import fs from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { RIGS, fitIds } from "../../client/games/rig-hero/js/rigs.js";
import { INDEX } from "../../client/games/rig-hero/js/indexes.js";

const COLUMNS = [["crawl", true], ["kit", false], ["race", true], ["derby", true], ["heist", true]];      // name, Stock capability
if (!isMainThread) { const [name, stock] = workerData; parentPort.postMessage(RIGS.map(r => INDEX[name === "kit" ? "crawl" : name].stats(r, fitIds(r).concat(stock ? ["stock"] : [])).score)); }
else {
  const cols = await Promise.all(COLUMNS.map(c => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: c }); w.once("message", ok); w.once("error", no); })));
  const rows = RIGS.map((r, i) => '  "' + r.id + '": [' + cols.map(c => c[i]).join(", ") + "]");
  fs.writeFileSync(new URL("../../client/games/rig-hero/js/rig-ranks.js", import.meta.url), `// Written by tools/rig-hero/rank.mjs; do not edit. Each rig's score as it comes, for the order of the garage's tabs: the most capable first, by
// the menu you are in (the owner, 2027-01-01). Kept here because working them all out takes the better part of a minute.
// [Crawl Index, Crawl Index with the full off-road kit, Race Index, Battle Index, Heist Index]
const RANKS = {
${rows.join(",\n")}
};
// A copy of a list of rigs, best first. menu: "crawl", "race" or "derby"; stock: whether Stock capability is on. One with no score yet goes last.
export const bestFirst = (rigs, menu, stock = true) => { const k = menu === "race" ? 2 : menu === "derby" ? 3 : menu === "heist" ? 4 : stock ? 0 : 1, of = r => (RANKS[r.id] || [])[k] ?? -1; return [...rigs].sort((a, b) => of(b) - of(a)); };
`);
  console.log(rows.length + " rigs ranked");
}
