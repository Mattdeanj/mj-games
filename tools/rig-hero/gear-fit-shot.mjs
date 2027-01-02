// Pictures of gear fitted to rigs, to look at: node tools/rig-hero/gear-fit-shot.mjs OUT.jpg "rig,rig" "card,card;card,card" [views]
// A row for each rig and set of cards, a column for each view: fl, fr, rl, rr (from a corner), l, r (from the side), f, b, t (front, back, top), lo (low, from a front corner).
// W=tile width. With no cards ("") the rig is bare. What hangs in the air is counted by client/games/rig-hero/tests/gear-fit.mjs.
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [out, rigs, sets = "", views = "fl,rr,l"] = process.argv.slice(2), W = +process.env.W || 480, s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage(); page.on("pageerror", e => console.log(e.stack)); await page.goto(s.url + "package.json");
  const got = await page.evaluate(async ({ base, rigs, sets, views, W }) => {
    const T = await import(base + "vendor/three.module.min.js"), { RIG } = await import(base + "js/rigs.js"), { Vehicle } = await import(base + "js/physics.js"), { loadRig, buildRig } = await import(base + "js/rig-model.js");
    const H = Math.round(W * 0.6), R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(W, H); R.toneMapping = T.ACESFilmicToneMapping; const all = document.createElement("canvas"); all.width = W * views.length; all.height = H * rigs.length * sets.length; const g = all.getContext("2d"); let row = 0;
    for (const id of rigs) for (const set of sets) {
      const rig = RIG[id], gear = new Set(set), v = new Vehicle(rig, gear), S = new T.Scene(); S.background = new T.Color("#b9c4cd"); S.add(new T.HemisphereLight("#ffffff", "#8a8378", 2.6)); const sun = new T.DirectionalLight("#fff", 2.4); sun.position.set(-3, 6, -4); S.add(sun);
      const m = buildRig(rig, v, gear, await loadRig(rig, { empty: true })); v.p[1] = v.cgH; for (const w of v.wheels) { w.cx = w.lx; w.cy = v.r; w.cz = w.lz; } m.sync({ drive: 0, brake: 0, steer: 0 }); S.add(m.root);
      const L = v.a + v.b + rig.fo + rig.ro, mid = (v.b + rig.ro - v.a - rig.fo) / 2, hi = rig.roof * 0.5, cam = new T.PerspectiveCamera(26, W / H, 0.1, 100), far = Math.max(L, rig.roof * 1.7) * 1.75 + rig.w * 0.4;
      const at = { fl: [-0.72, 0.34, -0.72], fr: [0.72, 0.34, -0.72], rl: [-0.72, 0.34, 0.72], rr: [0.72, 0.34, 0.72], l: [-1, 0.1, 0], r: [1, 0.1, 0], f: [0, 0.1, -1], b: [0, 0.1, 1], t: [0.01, 1, 0], lo: [-0.6, -0.12, -0.75] };
      for (const [i, w] of views.entries()) { const d = at[w]; cam.position.set(d[0] * far, hi + d[1] * far, mid + d[2] * far); cam.lookAt(0, hi * 1.08, mid); R.render(S, cam); g.drawImage(R.domElement, i * W, row * H); }
      g.fillStyle = "#101418"; g.font = "13px sans-serif"; g.fillText(id + ": " + (set.join(", ") || "bare"), 8, row * H + 16); row++; m.dispose();
    }
    return all.toDataURL("image/jpeg", 0.86);
  }, { base: s.url, rigs: rigs.split(","), sets: sets.split(";").map(x => x.split(",").filter(Boolean)), views: views.split(","), W });
  (await import("node:fs")).writeFileSync(out, Buffer.from(got.split(",")[1], "base64"));
} finally { await browser.close(); s.close(); }
