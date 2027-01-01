// node tests/ready.mjs [trail ids]      ("Ready check passed.")
// The loading screen goes once the shaders are built (js/game.js, `_ask`): the first pictures of a drive ask for next to none,
// and none is built twice, which is what happens when they are asked for in another state than they are drawn in. And the
// ground a worker cuts out is, to the bit, the ground the page cuts out where there is no worker (js/work.js).
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (id, worker) => {
  const p = await (await b.newContext({ viewport: { width: 260, height: 440 }, isMobile: true, hasTouch: true })).newPage(), errs = []; p.on("pageerror", e => errs.push(e.stack));
  await p.addInitScript(worker => {
    localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: "medium", look: 2, sound: false } })); if (!worker) delete window.Worker;
    const G = WebGL2RenderingContext.prototype, link = G.linkProgram; window.__links = 0; G.linkProgram = function (x) { window.__links++; return link.call(this, x); };
    for (const n of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) G[n] = function () {};      // (what is drawn does not matter here, and drawing in software is slow)
  }, worker);
  await p.goto(s.url + "?hook=1&trail=" + id); await p.waitForFunction(() => window.__rh && __rh.game && __rh.game.hud && __rh.game.running, null, { timeout: 90000 });
  const r = await p.evaluate(async () => {
    const g = __rh.game, at = __links; for (let i = 0; i < 12; i++) await new Promise(f => requestAnimationFrame(f)); g.running = false; let sum = 2166136261; const near = [...g.world.near.entries()].sort((a, c) => a[0] - c[0]).slice(0, 24);
    for (const [, t] of near) for (const a of [new Uint8Array(t.h.buffer), t.s]) for (let i = 0; i < a.length; i++) sum = Math.imul(sum ^ a[i], 16777619);
    return { built: at, after: __links - at, names: g.renderer.info.programs.map(q => q.cacheKey.split(",").pop()).filter(k => /^[\w-]+(\|\w+)*(\|grime[\d.]+)?$/.test(k)), tiles: near.length, ground: sum >>> 0 };
  });
  assert.deepEqual(errs, []); await p.context().close(); return r;
};
try {
  for (const id of (process.argv[2] || "t8,k5").split(",")) {
    const r = await open(id, true); assert.ok(r.after <= 3, id + ": " + r.after + " shaders were first asked for after the loading screen went");
    const twice = r.names.filter(n => !n.includes("|grime") && r.names.includes(n + "|grime1")); assert.deepEqual(twice, [], id + ": a rig's paint was built both without its dirt and with it");
    const here = await open(id, false); assert.equal(here.ground, r.ground, id + ": the ground is the same with no worker"); assert.ok(r.tiles > 8);
    console.log("ok   " + id + "  " + r.built + " shaders before the drive, " + r.after + " in its first pictures, " + r.tiles + " tiles the same");
  }
  console.log("Ready check passed.");
} finally { await b.close(); s.close(); }
