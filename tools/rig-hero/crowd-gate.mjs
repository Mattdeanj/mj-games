// The crowd heard at the demolition's gate (js/bill.js), from the arena's own (js/crowd-sound.js): sounds/crowd-gate.m4a, mono. First the murmur of a full
// house waiting, then the roar with the clapping in it, each laid so that it can go round for ever: js/bill.js has where (CROWD).
//   node tools/rig-hero/crowd-gate.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bakeCrowd } from "../../client/games/rig-hero/js/crowd-sound.js";
const SR = 22050, EDGE = 0.25, out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/sounds/crowd-gate.m4a"), L = bakeCrowd(), claps = L.claps, mixed = L.roar.map((v, i) => v + claps[i % claps.length] * 0.45), part = d => { const e = Math.round(EDGE * SR), o = new Float32Array(d.length + e * 2); for (let i = 0; i < o.length; i++) o[i] = d[(i - e + d.length * 2) % d.length]; return o; };
const all = [part(L.talk), part(mixed)], n = all.reduce((a, d) => a + d.length, 0), pcm = new Int16Array(n); let o = 0; for (const d of all) for (const v of d) pcm[o++] = Math.max(-1, Math.min(1, v * 2.4)) * 32767; const raw = out + ".raw"; fs.writeFileSync(raw, Buffer.from(pcm.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", String(SR), "-ac", "1", "-i", raw, "-c:a", "aac", "-b:a", "56k", "-bitexact", out]); fs.unlinkSync(raw); let at = 0; console.log("crowd-gate", fs.statSync(out).size, "bytes; goes round between", all.map(d => { const a = at + EDGE, b = a + d.length / SR - EDGE * 2; at += d.length / SR; return [a.toFixed(3), b.toFixed(3)]; }).join("  "));
