// node tools/rig-hero/cards.mjs [rig ids...] : the photo studio. Takes the garage picture of every rig, or of those named,
// from the models as they are now (client/games/rig-hero/art/rigs/<id>.webp, 960x540), all the same way: one lens, one set
// of lights, wheels turned, a dark floor with the colour of the rig's garage tab behind it, the rig filling the frame, and
// somebody 1.85 m tall beside it for size.
//   --stale   only the rigs whose model has changed since their picture was taken (or that have none)
//   --check   take nothing: list those, and fail if there are any (tests/rig-pictures.mjs does this)
// OUT=<folder> writes the pictures there instead. Needs Playwright with Chromium.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero"), out = process.env.OUT ? path.resolve(process.env.OUT) : path.join(here, "art/rigs"), book = path.join(here, "art/rigs/taken.json");
const { RIGS, TABS } = await import(pathToFileURL(path.join(here, "js/rigs.js")));
// What a rig looks like comes from: its model file, the module that builds it if code does, its tab's colour and its stock size.
const built = (r) => r.slinger ? "sling-model.js" : !r.tracks ? "" : r.tracks.rotor ? "chopper-model.js" : r.tracks.legs ? "walker-model.js" : r.blade || r.arm ? "digger-model.js" : "tank-model.js";
const look = (r) => { const h = crypto.createHash("sha1"); for (const f of ["models/" + r.id + ".glb", built(r) && "js/" + built(r)]) if (f && fs.existsSync(path.join(here, f))) h.update(fs.readFileSync(path.join(here, f))); return h.update(r.tab + JSON.stringify([r.tire, r.clr, r.wheelScale])).digest("hex").slice(0, 12); };
const taken = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, "utf8")) : {};
export const stale = () => RIGS.filter((r) => !r.off && (taken[r.id] !== look(r) || !fs.existsSync(path.join(here, "art/rigs", r.id + ".webp")))).map((r) => r.id);

async function shoot(ids) {
  const { serve } = await import(pathToFileURL(path.join(here, "tests/serve.mjs")));
  const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
  const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), todo = ids.slice(), bad = [];
  const one = async () => {
    const page = await b.newPage(); page.on("pageerror", (e) => console.log("  !! " + e.message));
    await page.route("**/__card.html", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" })); await page.goto(new URL("__card.html", s.url).href);
    for (let id; (id = todo.shift());) {
      const url = await page.evaluate(studio, id).catch((e) => (bad.push(id), console.log(id + ": " + e.message), "")); if (!url) continue;
      const buf = Buffer.from(url.split(",")[1], "base64"); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, id + ".webp"), buf); taken[id] = look(RIGS.find((r) => r.id === id)); console.log(id, buf.length, "bytes");
    }
    await page.close();
  };
  await Promise.all(Array.from({ length: Math.min(ids.length, Math.max(1, os.cpus().length - 1)) }, one)); await b.close(); s.close();
  if (!process.env.OUT) fs.writeFileSync(book, "{\n" + RIGS.filter((r) => taken[r.id]).map((r) => JSON.stringify(r.id) + ": " + JSON.stringify(taken[r.id])).sort().join(",\n") + "\n}\n");
  if (bad.length) process.exitCode = 1;
}

// In the page: one rig, driven on, settled on its springs and photographed.
async function studio(id) {
  const T = await import("./vendor/three.module.min.js"), { RIGS, TABS, fitIds } = await import("./js/rigs.js"), { Vehicle } = await import("./js/physics.js"), { loadRig, buildRig } = await import("./js/rig-model.js"), { Alive } = await import("./js/alive.js"), { Wrecker } = await import("./js/wrecker.js"), { Mechanic } = await import("./js/mechanic.js"), { loadFigure } = await import("./js/driver.js");
  const W = 1920, H = 1080, TAU = Math.PI * 2, rig = RIGS.find((r) => r.id === id), tone = new T.Color(TABS.find((t) => t.id === rig.tab).tone), flat = { height: () => 0 };
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.VSMShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1;
  const scene = new T.Scene(), gear = new Set(fitIds(rig)), asset = await loadRig(rig, { empty: true, showroom: true });
  const { FLOOR } = await import("./js/garage-view.js"); const veh = new Vehicle(rig, gear, FLOOR), hold = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; veh.place(0, 0, 0); for (let i = 0; i < 90; i++) veh.step(1 / 60, hold);
  for (let i = 0; i < 40; i++) veh.step(1 / 60, { ...hold, steer: rig.tracks ? 0 : -0.62 }); if (rig.slinger) { veh.tracks.ground = true; veh.speed = 0; }
  const model = buildRig(rig, veh, gear, asset), car = model.root; scene.add(car); model.sync({ ...hold, brake: 0 });
  if (rig.alive) { const a = new Alive(model, veh, rig); if (a.update) a.update(0.02); } if (rig.wrecker) new Wrecker(model, veh, rig).update(0, true);

  // the lights: a big soft one overhead, a strip down each side to draw the edges, and the tab's colour from behind
  const room = new T.Scene(); room.background = new T.Color(0x14151a); const panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.6, 0); room.add(m); };
  panel("#fff4e4", 7, 9, 5, 0, 9, -2); panel("#ffffff", 5, 3, 7, 10, 3.5, -5); panel("#dfe9ff", 4.5, 2, 7, -10, 3.5, -2); panel("#fff4e4", 2.6, 9, 2, 2, 2.6, -12); panel(tone, 7, 12, 4, -3, 4, 11);
  const pm = new T.PMREMGenerator(r), env = pm.fromScene(room, 0.02).texture; scene.environment = env; scene.environmentIntensity = 0.9;
  const box = new T.Box3(), all = [], p = new T.Vector3(); car.updateMatrixWorld(true);
  car.traverse((o) => { if (!o.isMesh || !o.material) return; for (const m of [].concat(o.material)) if (m.envMap && !m.userData.own) m.envMap = env; o.castShadow = o.receiveShadow = true; for (let q = o; q; q = q.parent) if (!q.visible) return; const a = o.geometry.attributes.position; if (!a || /rotor|blade|disc/i.test(o.name + (o.parent && o.parent.name)) && rig.tracks?.rotor) return; const n = Math.max(1, Math.floor(a.count / 700)); for (let i = 0; i < a.count; i += n) { o.getVertexPosition ? o.getVertexPosition(i, p) : p.fromBufferAttribute(a, i); p.applyMatrix4(o.matrixWorld); if (p.y > -0.3) { box.expandByPoint(p); all.push(p.clone()); } } });
  const mid = box.getCenter(new T.Vector3()), size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, box.max.y) / 2;
  // somebody beside its tail (not for a rig that is a person)
  if (!rig.slinger) {
    const fig = await loadFigure(), g = { scene, world: flat, veh }; const m = new Mechanic(g, fig); m.material.vertexColors = false; m.material.color.set("#928f89"); m.material.roughness = 0.85; m.material.envMapIntensity = 0.7; m.material.onBeforeCompile = () => {}; m.material.customProgramCacheKey = () => "figure";
    const yaw = -2.55 + Math.PI, x = box.max.x, z = box.max.z + 0.5; m.group.visible = true; m.group.position.set(x, 0.97, z); m.group.rotation.set(0, yaw, 0); m.yaw = yaw; m.pace = m.phase = m.work = m.time = 0; m.lean = -0.03; m.group.updateMatrix(); m._pose(0, 0, 0, 1, null, flat, null);
    m.group.traverse((o) => { o.castShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; }); for (const a of [-0.26, 0.26]) for (const y of [0, 1.85]) all.push(new T.Vector3(x + a, y, z));
  }
  const key = new T.DirectionalLight(0xfff3e2, 2.3); key.position.set(mid.x + 3.2 * size, 5.2 * size, mid.z - 2.2 * size); key.target.position.copy(mid); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 10; key.shadow.blurSamples = 25; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; const R = size * 2; Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: 14 * size });
  const rim = new T.DirectionalLight(tone.clone().lerp(new T.Color("#fff"), 0.45), 2.4); rim.position.set(mid.x - 4 * size, 4 * size, mid.z + 5 * size); rim.target.position.copy(mid); scene.add(key, key.target, rim, rim.target);
  const floor = new T.Mesh(new T.PlaneGeometry(size * 30, size * 30).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.55 })); floor.receiveShadow = true; scene.add(floor);
  // the dark that gathers under it: one soft oval, and one under each tyre
  const soft = (x, z, w, l, a) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, `rgba(3,3,4,${a})`); q.addColorStop(0.55, `rgba(3,3,4,${a * 0.6})`); q.addColorStop(1, "rgba(3,3,4,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); const m = new T.Mesh(new T.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); m.position.set(x, 0.004, z); m.renderOrder = -1; scene.add(m); };
  if (!rig.slinger && !rig.tracks?.legs) { soft(mid.x, mid.z, (box.max.x - box.min.x) * 1.3, (box.max.z - box.min.z) * 1.2, 0.85); if (!rig.tracks) for (const w of veh.wheels) soft(w.cx, w.cz, 0.8, 1.1, 0.8); }

  // three quarters on from a little above with a long lens, as near as fills the frame
  const cam = new T.PerspectiveCamera(20, W / H, 0.1, 400), dir = new T.Vector3(0.74, 0.27, -0.86).normalize(), at = mid.clone(), c = new T.Vector3(); let d = 8 * size;
  for (let k = 0; k < 40; k++) { cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const q of all) { c.copy(q).project(cam); x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); } c.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, at.clone().project(cam).z).unproject(cam); at.lerp(c, 0.8); d *= Math.max((x1 - x0) / 2 / (rig.tracks?.rotor ? 0.76 : 0.85), (y1 - y0) / 2 / 0.79); }
  r.setClearColor(0, 0); r.render(scene, cam);

  // behind it, the same for every rig: a dark wall with the tab's colour on it, and a pool of light on the floor
  const o = document.createElement("canvas"); o.width = 960; o.height = 540; const x = o.getContext("2d"), css = (k, a) => { const q = tone.clone().convertLinearToSRGB(); return `rgba(${[q.r, q.g, q.b].map((v) => Math.round(v * 255 * k))},${a})`; };
  let q = x.createLinearGradient(0, 0, 0, 540); q.addColorStop(0, "#15161a"); q.addColorStop(0.56, "#22232a"); q.addColorStop(0.64, "#2a2b31"); q.addColorStop(1, "#131418"); x.fillStyle = q; x.fillRect(0, 0, 960, 540);
  const glow = (cx, cy, rx, ry, stops) => { x.save(); x.translate(cx, cy); x.scale(1, ry / rx); q = x.createRadialGradient(0, 0, 0, 0, 0, rx); stops.forEach(([t, f]) => q.addColorStop(t, f)); x.fillStyle = q; x.fillRect(-960, -2000, 1920, 4000); x.restore(); };
  glow(480, 235, 560, 300, [[0, css(0.95, 0.62)], [0.5, css(0.7, 0.3)], [1, css(0.5, 0)]]); glow(480, 430, 520, 120, [[0, "rgba(226,222,214,.3)"], [0.6, "rgba(200,198,192,.1)"], [1, "rgba(200,198,192,0)"]]);
  x.imageSmoothingQuality = "high"; x.drawImage(r.domElement, 0, 0, 960, 540); r.dispose(); r.forceContextLoss();
  return o.toDataURL("image/webp", 0.86);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), names = args.filter((a) => !a.startsWith("--")), old = stale(), unknown = names.filter((n) => !RIGS.some((r) => r.id === n)); if (unknown.length) throw new Error("No such rig: " + unknown);
  if (args.includes("--check")) { console.log(old.length ? "Pictures to retake: " + old.join(" ") : "Every rig's picture is up to date."); process.exit(old.length ? 1 : 0); }
  const ids = names.length ? names : args.includes("--stale") ? old : RIGS.filter((r) => !r.off).map((r) => r.id); if (ids.length) await shoot(ids); process.exit();
}
