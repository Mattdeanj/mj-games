// node tests/rig-pictures.mjs
// Every rig in the garage has a picture from the studio, taken since its model last changed. If this fails, run
//   node tools/rig-hero/cards.mjs --stale
// from the top of the repository, look at the new pictures, and commit them with art/rigs/taken.json.
import assert from "node:assert/strict";
import { stale } from "../../../../tools/rig-hero/cards.mjs";
assert.deepEqual(stale(), [], "rigs whose picture is missing or older than their model: node tools/rig-hero/cards.mjs --stale");
console.log("Rig pictures check passed.");
