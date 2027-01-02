// node tests/high.mjs [trail] — High graphics: the sun's three shadow pictures and the shade pass draw with no shader error,
// far trees throw shadows, the ground wears its own sharper photos with loose stones on it, the scanned plants grow, the rig mirrors the land, clouds stand in the sky, and Medium still has one sun picture and none of it. (?high=1 opens High until js/quality.js does.)
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, id = process.argv[2] || "t34";
let bad = 0; const check = (ok, what, more = "") => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more !== "" ? "  (" + more + ")" : "")); if (!ok) bad++; };
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const look = async (quality, q) => {
  const c = await b.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(), errs = [], big = [];
  p.on("request", r => { if (r.url().includes("/textures/high/")) big.push(r.url()); });
  p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 600)); });
  await p.addInitScript(v => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, settings: { quality: v, look: 3, sound: false } })), quality);
  await p.goto(s.url + "?trail=" + id + "&hook=1" + q); await p.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
  await p.evaluate(() => { __rh.game.running = false; });      // (drawing in software leaves no time for the photos to be unpacked)
  if (quality === "high") await p.waitForFunction(() => __rh.game.view.highOn.value === 1 && __rh.game.forest.plants, null, { timeout: 90000, polling: 500 }).catch(() => {});
  const r = await p.evaluate(() => {
    const g = __rh.game, R = g.renderer, I = R.info; g.running = false;
    // every stone drawn is on the ground, and going away and coming back finds the same ones
    const stones = g => { if (!g.stones) return null; const S = g.stones, v = g.veh.p, list = () => S.meshes.flatMap(m => { const a = m.instanceMatrix.array, o = []; for (let i = 0; i < m.userData.n; i++) o.push([a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]]); return o; });
      S.update(v[0], v[2]); const one = list(), key = l => l.map(q => q.map(x => x.toFixed(2)).join()).sort().join("|"); S.update(v[0] + 20, v[2] - 13); S.update(v[0], v[2]); const two = list();
      return { n: one.length, off: Math.max(0, ...one.map(q => Math.abs(q[1] - g.world.ground(q[0], q[2])))), same: key(one) === key(two) }; };
    // the scanned plants stand where the old ones did, as tall, and far fewer of their corners go into the shadow pictures
    const plants = g => { const F = g.forest; if (!F.plants) return null; const v = g.veh.p, before = [...g.world.trees.values()].map(t => t.length).join();
      while (F.replant) F.update(0.01, v[0], v[2]); for (let i = 0; i < 80; i++) { F.update(0.01, v[0], v[2]); g.grass.update(v[0], v[2]); }
      let nan = 0, thin = 0, bad = 0; for (const k in F.geo) { const q = F.geo[k]; for (const a of ["position", "normal", "color", "luv"]) { const A = q.attributes[a].array; for (let i = 0; i < A.length; i++) if (!(A[i] === A[i])) nan++; } const N = q.attributes.normal.array; for (let i = 0; i < N.length; i += 3) if (!N[i] && !N[i + 1] && !N[i + 2]) bad++; if (q.userData.thin) thin++; }
      return { same: before === [...g.world.trees.values()].map(t => t.length).join(), nan, bad, thin, kinds: Object.keys(F.geo).length, grass: g.grass.kinds.reduce((a, k) => a + k.im.count, 0) }; };
    const grown = plants(g);
    for (let i = 0; i < 4; i++) { g.tick(1 / 60); g.render(); }
    // over ten frames: the wide shadow pictures are not drawn in every one
    I.autoReset = false; I.reset(); for (let i = 0; i < 10; i++) { g.tick(1 / 60); g.render(); } const calls = I.render.calls / 10, tris = I.render.triangles / 10; I.autoReset = true;
    let suns = 0, far = 0; g.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) suns++; if (o.isInstancedMesh && (o.userData.kind === 1 || o.userData.kind === 3) && o.castShadow) far++; });
    g.night.set(true); g.render(); g.render(); g.night.set(false); g.render();
    // rigs mirror the land round them, drawn again a side at a time without the rig in it, and shade the ground beneath
    // (the person at the wheel is skin and cloth: no mirror)
    const shine = g => { if (!g.surround) return null; const S = g.surround; let paint = 0, plain = 0, probe = 0, junk = 0; g.model.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) { if (m._shine) paint++; else if (m.name !== "Driver") plain++; if (m.envMap) probe++; } });
      const px = new Uint16Array(64 * 64 * 4), sides = [0, 1, 2, 3, 4, 5].map(f => { R.readRenderTargetPixels(S.rt, 96, 96, 64, 64, px, f); let n = 0; for (let i = 0; i < px.length; i += 4) { if (px[i] || px[i + 1] || px[i + 2]) n++; for (let k = 0; k < 3; k++) if (px[i + k] & 0x8000 || (px[i + k] & 0x7c00) === 0x7c00) junk++; } return n / 4096; });
      return { paint, plain, probe, junk, dark: Math.min(...sides), hid: !g.model.root.visible || g.grass.kinds.some(k => !k.im.visible) }; };
    // the sky's picture of clouds gets finished and shown, and dust and splashes can be drawn
    const air = g => { const C = g.clouds; if (!C) return null; for (let i = 0; i < 40; i++) C.update(0.1, 16); const px = new Uint16Array(32 * 32 * 4); let some = 0, bare = 0, bad = 0;
      for (let y = 128; y < 384; y += 32) for (let x = 128; x < 384; x += 32) { R.readRenderTargetPixels(C.pics[C.shown], x, y, 32, 32, px); for (let i = 3; i < px.length; i += 4) { if ((px[i] & 0x7c00) === 0x7c00) bad++; if (px[i] > 0x3800) some++; else if (px[i] < 0x2e00) bare++; } }
      const v = g.veh.p; for (const [s, gr, b] of [[0.5, -0.2, 0.5], [0.06, 9.8, 0.4], [0.3, 9.8, 0.95], [0.2, -1, 0.1]]) for (let i = 0; i < 30; i++) g.parts.emit(v[0] + i * 0.1, v[1] + 0.5, v[2], 1, 2, 0, b < 0.2 ? 1 : 0.6, 0.6, b, 0.6, s, 2, gr, 0.5);
      g.parts.update(1 / 60, 720); g.render(); return { on: C.U.uSkyOn.value, some, bare, bad, drops: g.parts.points.isMesh && g.parts.life.filter(x => x > 0).length }; };
    const sky = air(g);
    // light in the air and off things is laid over the picture, and the eye settles on a sane brightness
    const glow = g => { const A = g.post && g.post.air; if (!A) return null; g.render(); const px = new Uint16Array(4 * 32 * 32), one = new Uint16Array(4), junk = b => { let n = 0; for (const v of b) if (v & 0x8000 || (v & 0x7c00) === 0x7c00) n++; return n; }; let bad = 0;
      for (const t of [A.a, A.c]) { R.readRenderTargetPixels(t, 100, 40, 32, 32, px); bad += junk(px); } R.readRenderTargetPixels(A.eyes[A.n], 0, 0, 1, 1, one); const h = one[0], eye = 2 ** ((h >> 10) - 15) * (1 + (h & 1023) / 1024); return { on: g.post.final.uniforms.uAir.value, bad, eye: +eye.toFixed(2) }; };
    return { glow: glow(g), sky, shine: shine(g), q: g.settings.quality, suns, far, shade: !!(g.post && g.post.shade), sharp: g.view.highOn.value, layers: g.view.photo.value.image.depth, stones: stones(g), grown, calls: Math.round(calls), tris: Math.round(tris) };
  }); await c.close(); return { ...r, errs, big };
};
try {
  const [h, m] = await Promise.all([look("high", "&high=1&clouds=512"), look("medium", "")]);
  check(h.q === "high" && h.suns === 3 && h.shade, "High: three sun pictures and the shade pass", JSON.stringify(h.suns)); if (/^t/.test(id)) check(h.far > 0, "High: far trees throw shadows", h.far);
  check(h.sharp === 1 && h.layers === 10, "High: the ground wears its sharper photos", h.layers + " kinds");
  if (h.stones) check(h.stones.n > 20 && h.stones.off < 0.05 && h.stones.same, "High: loose stones lie on the ground and stay where they are", JSON.stringify(h.stones));
  check(h.grown && h.grown.same && !h.grown.nan && !h.grown.bad && h.grown.kinds > 0, "High: the scanned plants stand where the old ones did", JSON.stringify(h.grown));
  check(h.shine && h.shine.paint > 5 && !h.shine.plain && !h.shine.probe && !h.shine.junk && h.shine.dark > 0.9 && !h.shine.hid, "High: the rig mirrors the land around it on all six sides", JSON.stringify(h.shine));
  check(h.sky && h.sky.on === 1 && h.sky.some > 500 && h.sky.bare > 500 && !h.sky.bad && h.sky.drops >= 120, "High: clouds stand in the sky with blue between them, and dust and drops fly", JSON.stringify(h.sky));
  check(h.glow && h.glow.on === 1 && !h.glow.bad && h.glow.eye > 0.6 && h.glow.eye < 1.6, "High: light in the air and off things, and an eye that adjusts", JSON.stringify(h.glow));
  check(!h.errs.length, "High: no errors, by day or by night", h.errs[0] || "");
  check(m.q === "medium" && m.suns === 1 && !m.shade && !m.far && !m.stones && !m.shine && !m.sky && !m.glow && !m.grown && !m.big.length, "Medium: as it was", [m.suns, m.far].join()); check(!m.errs.length, "Medium: no errors", m.errs[0] || "");
  console.log("  a frame: High " + h.calls + " calls, " + (h.tris / 1e6).toFixed(2) + " M triangles; Medium " + m.calls + ", " + (m.tris / 1e6).toFixed(2) + " M");
} catch (e) { check(false, "crashed: " + (e.stack || e)); }
await b.close(); s.close(); console.log(bad ? bad + " check(s) failed." : "High graphics check passed."); process.exit(bad ? 1 : 0);
