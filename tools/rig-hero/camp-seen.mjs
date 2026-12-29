// How much of the friend's Wrangler the camp shows with your rig in front of it: node tools/rig-hero/camp-seen.mjs rig,rig   (about 10 s a rig)
// For a phone upright, a laptop and a phone sideways: rig, window, where the friend stands (x z), the share of 24 points on it that neither
// your rig nor a label hides (glass counts as hiding). Under 0.5 give the rig its own spot in ASIDE (js/camp.js). BEST=1 lists better spots.
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function run([rig, w, h]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" }), p = await c.newPage(); p.setDefaultTimeout(120000);
  await p.addInitScript(rig => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, last: "t34", settings: { quality: "medium" } })), rig);
  await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => __rh.campView?.info().friend, null, { polling: 300 }); await p.waitForTimeout(500);
  const r = await p.evaluate(async best => {
    const T = await import(new URL("vendor/three.module.min.js", document.baseURI).href).catch(() => import(new URL("vendor/three.module.js", document.baseURI).href)), v = __rh.campView; cancelAnimationFrame(v.raf);
    const cam = v.cam, R = new T.Raycaster(), o = cam.getWorldPosition(new T.Vector3()), out = [], root = v.model.root; root.updateMatrixWorld(true);
    const dots = [...document.querySelectorAll(".spot")].map(e => [e.textContent, e.getBoundingClientRect()]).filter(([t]) => !/Friends/.test(t)).map(x => x[1]);
    const score = (x, z, a) => { let n = 0, m = 0; for (const lx of [-0.8, 0, 0.8]) for (const y of [0.6, 1.1, 1.6, 2]) for (const lz of [-2, 0]) { m++; const q = new T.Vector3(lx, y, lz).applyAxisAngle(new T.Vector3(0, 1, 0), a).add(new T.Vector3(x, v.ground(x, z), z)), d = q.clone().sub(o), n2 = q.clone().project(cam); const sx = (n2.x + 1) / 2 * innerWidth, sy = (1 - n2.y) / 2 * innerHeight; if (sx < 5 || sx > innerWidth - 5 || sy < 0 || dots.some(r => sx > r.left && sx < r.right && sy > r.top && sy < r.bottom)) continue; R.set(o, d.clone().normalize()); R.far = d.length(); if (!R.intersectObject(root, true).some(h => h.object.isMesh && h.object.visible)) n++; } return n / m; };
    const here = v.pal.position, a = v.pal.rotation.y; out.push(["now", +here.x.toFixed(1), +here.z.toFixed(1), +score(here.x, here.z, a).toFixed(2)]);
    const L = []; if (best) for (let x = -4; x >= -16; x -= 1) for (let z = -6; z <= 16; z += 2) { const k = score(x, z, a), d = Math.hypot(x - o.x, z - o.z); L.push([x, z, +k.toFixed(2), +d.toFixed(0)]); } L.sort((p, q) => q[2] - p[2] || p[3] - q[3]); return out.concat(L.slice(0, 9));
  }, !!process.env.BEST);
  console.log(rig, w + "x" + h, r.map(x => x.join(" ")).join(" | ")); await c.close();
}
try { const J = []; for (const r of process.argv[2].split(",")) for (const z of [[393, 852], [1280, 720], [852, 393]]) J.push([r, ...z]); for (let i = 0; i < J.length; i += 3) await Promise.all(J.slice(i, i + 3).map(run)); } finally { await b.close(); s.close(); }
