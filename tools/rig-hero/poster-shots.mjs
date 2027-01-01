// The pictures the demolition posters are printed from: two rigs running into each other in every arena, seen from low down.
//   node tools/rig-hero/poster-shots.mjs OUT [arena,arena,...]        then: node tools/rig-hero/posters.mjs OUT
// A new arena needs a line in SCENE: [your rig, theirs, x, z where they meet, the way your rig goes (rad, 0 is -Z), the camera: how far
// round from your rig's side, how far off, how high, seconds into the heat].
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
import { ARENAS } from "../../client/games/rig-hero/js/derby-picks.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const SCENE = {
  pit: ["chevy-k5", "jeep-wrangler-jl", 0, -6, 1.35, 0.4, 11, 0.75, 2], jumps: ["ford-bronco", "toyota-older", 0, -16.8, 1.5, 0.3, 11, 1.1, 2], yard: ["humvee", "toyota-older", -6, -7, 1.45, 0.3, 11, 0.8, 2], mud: ["toyota-older", "defender-classic", 0, 1, 1.4, 0.4, 10, 0.8, 2],
  crusher: ["grave-digger", "chevy-k5", 2, -8.5, 1.5, 0.3, 12.5, 0.8, 11.7], squeeze: ["cybertruck", "chevy-k5", 0, -5, 1.5, 0.35, 11, 0.8, 112], lake: ["jeep-wrangler-jl", "ford-bronco", -2, -9, 1.45, 0.3, 11, 0.9, 100], roof: ["tumbler", "chevy-k5", -6, -9, 1.45, 0.4, 11, 0.75, 2],
  carrier: ["m1-abrams", "jeep-wrangler-jl", 8, -7, 1.45, 0.3, 13, 0.9, 2], volcano: ["ford-bronco", "humvee", 2, -4, 1.5, 0.3, 11, 0.8, 145], coliseum: ["t-rex", "chevy-k5", 3, -4, 1.4, 0.35, 13.5, 0.8, 2], quarry: ["defender-classic", "toyota-older", 0, -6, 1.5, 0.35, 11, 0.9, 2]
};
const [out = "/tmp/posters", list = ""] = process.argv.slice(2), jobs = list ? list.split(",") : ARENAS.map(a => a.id), s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }); fs.mkdirSync(out, { recursive: true });
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) {
  const id = jobs.shift(), [me, foe, x, z, way, round, off, high, at] = SCENE[id], c = await b.newContext({ viewport: { width: 760, height: 620 }, deviceScaleFactor: 1 }), p = await c.newPage(); p.setDefaultTimeout(110000); p.on("pageerror", e => console.log(id, e.message));
  try {
    await p.addInitScript(foe => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "chevy-k5", gear: [], gearMine: 1, settings: { quality: "medium", sound: false }, derby: { n: 1, level: "easy", weapons: false, who: "pick", cars: [{ rig: foe }] } })), foe);
    await p.goto(s.url + "?hook=1&mode=derby&trail=k4&rig=" + me + "&q=medium&time=noon&arena=" + id + "&way=last"); await p.waitForFunction(() => window.__rh.game && window.__rh.game.running);
    await p.evaluate(([x, z, way, round, off, high, at]) => {
      const g = window.__rh.game, D = g.derby, H = D.heat, inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }; g.running = false; window.__rh.hooks = { input: () => inp }; for (let t = 0; t < 4; t += 1 / 60) g.tick(1 / 60); H.t = Math.max(H.t, at); for (let i = 0; i < 4; i++) g.tick(1 / 60);
      const [a, o] = D.cars, go = (q, k) => { const v = q.veh, dx = Math.sin(way) * k, dz = -Math.cos(way) * k; v.place(x - dx * 8.5, z - dz * 8.5, way + (k < 0 ? Math.PI : 0)); v.v[0] = dx * 12; v.v[2] = dz * 12; }; go(a, 1); go(o, -1);
      for (let i = 0; i < 90; i++) { g.tick(1 / 60); if (Math.hypot(a.veh.p[0] - o.veh.p[0], a.veh.p[2] - o.veh.p[2]) < (a.veh.L + o.veh.L) / 2 * 0.95) { for (let k = 0; k < 9; k++) g.tick(1 / 60); break; } }
      const X = (a.veh.p[0] + o.veh.p[0]) / 2, Z = (a.veh.p[2] + o.veh.p[2]) / 2, Y = Math.min(a.veh.p[1] - a.veh.cgH, o.veh.p[1] - o.veh.cgH), C = g.camera, u = way + Math.PI / 2 + round; g._camera(1 / 60); g._lr = performance.now() - 16; g.render(); C.position.set(X + Math.sin(u) * off, Y + high, Z - Math.cos(u) * off); C.lookAt(X, Y + high + 0.9, Z); C.fov = 48; C.updateProjectionMatrix(); C.updateMatrixWorld(); g.scene.traverse(o => { if (o.isSprite) o.visible = false; }); for (const q of document.querySelectorAll("body > *")) if (!q.contains(g.renderer.domElement)) q.style.visibility = "hidden"; g.renderer.render(g.scene, C);
      window.__png = g.renderer.domElement.toDataURL("image/png");
    }, [x, z, way, round, off, high, at]);
    fs.writeFileSync(`${out}/${id}.png`, Buffer.from((await p.evaluate(() => window.__png)).split(",")[1], "base64")); console.log(id);
  } catch (e) { console.log(id, "FAILED", e.message.slice(0, 300)); } await c.close();
} })); await b.close(); s.close();
