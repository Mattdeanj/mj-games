// Pack Rig Hero's scripts for playing: about 95 small files, each found only once the one before it has been read, become
// one, js/app.js. On a phone's connection that is one wait instead of seven. The source stays as it is and runs unpacked;
// the website (tools/vercel-build.mjs) and the phone copy (tools/rig-hero/artifact.mjs) are packed after copying.
//   pack(dir): dir is a copy of client/games/rig-hero. Returns false, with the copy left unpacked (it still plays), when
//   esbuild is not installed.
import fs from "node:fs";
import path from "node:path";
// what the page or the browser asks for by name: the game, the worker that unpacks trails, the voice chat's sound worklet
const KEEP = ["app.js", "decode-worker.js", "voice-worklet.js"];

export async function pack(dir) {
  let esbuild; try { esbuild = await import("esbuild"); } catch (e) { console.warn("Rig Hero: esbuild is not here, so its scripts are not packed (slower to open)"); return false; }
  const js = path.join(dir, "js"), vendor = path.join(dir, "vendor");
  const made = await esbuild.build({ entryPoints: KEEP.map(f => path.join(js, f)), outdir: js, bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "inline", write: false, logLevel: "warning" });
  for (const f of fs.readdirSync(js)) fs.rmSync(path.join(js, f), { recursive: true });
  for (const f of fs.readdirSync(vendor)) if (f.endsWith(".js")) fs.rmSync(path.join(vendor, f));      // (the licences and fonts stay)
  for (const o of made.outputFiles) fs.writeFileSync(o.path, o.contents);
  return true;
}
