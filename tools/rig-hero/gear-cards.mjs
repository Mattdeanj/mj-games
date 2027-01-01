// node tools/rig-hero/gear-cards.mjs [card ids...] : the photo studio for the gear cards. Models each thing (gear-items.js) and takes its picture
// the way cards.mjs takes the rigs': one lens, the same lights, a dark wall with a color on it and a pool of light on the
// floor. The pictures go on sheets, eight to each, in the order of GEAR in js/rigs.js (gearArt says where each one is):
// client/games/rig-hero/art/gear/sheet-1.webp and so on, 480x360 a card. Sheets, because the phone copy has room for few files.
// With ids: only those, as separate files in OUT (default /tmp/gear), to look at. Needs Playwright with Chromium.
// After a change to the order of GEAR, or a new card (model it in gear-items.js first), run it without ids.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const at = path.dirname(fileURLToPath(import.meta.url)), here = path.resolve(at, "../../client/games/rig-hero"), { GEAR } = await import(pathToFileURL(path.join(here, "js/rigs.js"))), { serve } = await import(pathToFileURL(path.join(here, "tests/serve.mjs")));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const only = process.argv.slice(2), ids = only.length ? only : GEAR.map((g) => g.id), out = only.length ? process.env.OUT || "/tmp/gear" : path.join(here, "art/gear"); fs.mkdirSync(out, { recursive: true });

// In the page: photographs cards, and keeps the pictures as canvases
async function open() {
  const T = await import("./vendor/three.module.min.js"), { ITEMS, setWheel } = await import("./__items.js"), { marshal } = await import("./js/people-high.js"), { RIG, fitIds } = await import("./js/rigs.js"), { Vehicle } = await import("./js/physics.js"), { loadRig, buildRig } = await import("./js/rig-model.js"), { FLOOR } = await import("./js/garage-view.js");
  const W = 960, H = 720, r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.VSMShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const pm = new T.PMREMGenerator(r), envs = {};
  const light = (tone) => envs[tone] ||= (() => { const room = new T.Scene(); room.background = new T.Color(0x3c3e46); const panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.6, 0); room.add(m); };
    panel("#fff4e4", 7, 9, 5, 0, 9, 2); panel("#ffffff", 5, 3, 7, 10, 3.5, 5); panel("#dfe9ff", 4.5, 2, 7, -10, 3.5, 2); panel("#fff4e4", 2.6, 9, 2, 2, 2.6, 12); panel(tone, 7, 12, 4, -3, 4, -11); panel("#fff8ee", 0.95, 12, 6, -2, 1.5, 11); panel("#cfd4dc", 0.5, 30, 30, 0, -6, 0); return pm.fromScene(room, 0.02).texture; })();
  const rig = RIG["ford-bronco"], gear = new Set(fitIds(rig)), veh = new Vehicle(rig, gear, FLOOR); veh.place(0, 0, 0); const model = buildRig(rig, veh, gear, await loadRig(rig, { empty: true, showroom: true })), k = veh.wheels.findIndex((w) => w.lx > 0);
  { const w = model.wheels[k].spin.children[0], hold = new T.Group(); w.parent.remove(w); hold.add(w); w.traverse((o) => { if (!o.isMesh) return; const m = o.material, q = new T.MeshStandardMaterial(); for (const k of ["name", "color", "map", "roughness", "metalness", "normalMap", "roughnessMap", "metalnessMap", "vertexColors", "side", "transparent", "alphaTest"]) if (m[k] !== undefined) { if (m[k] && m[k].isColor) q[k].copy(m[k]); else q[k] = m[k]; } o.material = q; }); /* plain copies: the game's own are pressed flat where they meet the ground */ setWheel(hold); }
  window.shots = {};
  window.shoot = async (id) => {
    const [hue, view, build] = ITEMS[id], tone = new T.Color(hue), scene = new T.Scene(), g = new T.Group(); scene.environment = light(hue); scene.environmentIntensity = 1; build(g, { marshal }); scene.add(g); g.updateMatrixWorld(true);
    const all = [], p = new T.Vector3(), q = new T.Matrix4(), low = new T.Box3(); const box = new T.Box3();
    g.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m.envMap && !m.userData.own) m.envMap = scene.environment; const air = o.userData.air; o.castShadow = !air && !o.material.transparent; o.receiveShadow = !air; if (air === 2) return; const a = o.geometry.attributes.position, n = Math.max(1, Math.floor(a.count / (o.isInstancedMesh ? 24 : 500))); for (let c = 0; c < (o.isInstancedMesh ? o.count : 1); c++) { if (o.isInstancedMesh) o.getMatrixAt(c, q); for (let i = 0; i < a.count; i += n) { p.fromBufferAttribute(a, i); if (o.isInstancedMesh) p.applyMatrix4(q); p.applyMatrix4(o.matrixWorld); box.expandByPoint(p); all.push(p.clone()); if (!air) low.expandByPoint(p); } } });
    const ground = low.min.y, mid = box.getCenter(new T.Vector3()), size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y) / 2, sgn = Math.sign(view[2]) || 1;
    const key = new T.DirectionalLight(0xfff3e2, 2.5); key.position.set(mid.x + 2.6 * size, ground + 5.4 * size, mid.z + sgn * 2.6 * size); key.target.position.copy(mid); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.blurSamples = 25; key.shadow.bias = -0.0005; key.shadow.normalBias = size * 0.012; Object.assign(key.shadow.camera, { left: -size * 2, right: size * 2, top: size * 2, bottom: -size * 2, near: 0.01, far: 14 * size });
    const rim = new T.DirectionalLight(tone.clone().lerp(new T.Color("#fff"), 0.35), 2.6); rim.position.set(mid.x - 4 * size, ground + 4 * size, mid.z - sgn * 5 * size); rim.target.position.copy(mid); scene.add(key, key.target, rim, rim.target);
    const floor = new T.Mesh(new T.PlaneGeometry(size * 40, size * 40).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.6 })); floor.position.y = ground; floor.receiveShadow = true; scene.add(floor);
    { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), f = x.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, "rgba(3,3,4,.8)"); f.addColorStop(0.55, "rgba(3,3,4,.45)"); f.addColorStop(1, "rgba(3,3,4,0)"); x.fillStyle = f; x.fillRect(0, 0, 128, 128); const m = new T.Mesh(new T.PlaneGeometry((low.max.x - low.min.x) * 1.35, (low.max.z - low.min.z) * 1.35).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); m.position.set((low.min.x + low.max.x) / 2, ground + size * 0.002, (low.min.z + low.max.z) / 2); m.renderOrder = -1; scene.add(m); }
    const cam = new T.PerspectiveCamera(20, W / H, 0.01, 400), dir = new T.Vector3(...view).normalize(), to = mid.clone(), c = new T.Vector3(); let d = 8 * size;
    for (let n = 0; n < 40; n++) { cam.position.copy(to).addScaledVector(dir, d); cam.lookAt(to); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const v of all) { c.copy(v).project(cam); x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); } c.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, to.clone().project(cam).z).unproject(cam); to.lerp(c, 0.8); d *= Math.max((x1 - x0) / 2 / 0.86, (y1 - y0) / 2 / 0.84); }
    r.setClearColor(0, 0); r.render(scene, cam);
    const o = document.createElement("canvas"); o.width = 480; o.height = 360; const x = o.getContext("2d"), css = (f, a) => { const t = tone.clone().convertLinearToSRGB(); return `rgba(${[t.r, t.g, t.b].map((v) => Math.round(v * 255 * f))},${a})`; };
    let f = x.createLinearGradient(0, 0, 0, 360); f.addColorStop(0, "#15161a"); f.addColorStop(0.56, "#22232a"); f.addColorStop(0.66, "#2a2b31"); f.addColorStop(1, "#131418"); x.fillStyle = f; x.fillRect(0, 0, 480, 360);
    const glow = (cx, cy, rx, ry, stops) => { x.save(); x.translate(cx, cy); x.scale(1, ry / rx); f = x.createRadialGradient(0, 0, 0, 0, 0, rx); stops.forEach(([t, s]) => f.addColorStop(t, s)); x.fillStyle = f; x.fillRect(-480, -2000, 960, 4000); x.restore(); };
    glow(240, 150, 300, 210, [[0, css(0.95, 0.66)], [0.5, css(0.7, 0.32)], [1, css(0.5, 0)]]); glow(240, 290, 270, 78, [[0, "rgba(226,222,214,.34)"], [0.6, "rgba(200,198,192,.12)"], [1, "rgba(200,198,192,0)"]]); x.imageSmoothingQuality = "high"; x.drawImage(r.domElement, 0, 0, 480, 360); window.shots[id] = o; return o.toDataURL("image/webp", 0.9);
  };
  window.sheet = (list) => { const c = document.createElement("canvas"); c.width = 1920; c.height = 720; const x = c.getContext("2d"); x.fillStyle = "#17181c"; x.fillRect(0, 0, 1920, 720); list.forEach((id, i) => x.drawImage(window.shots[id], i % 4 * 480, (i >> 2) * 360)); return c.toDataURL("image/webp", 0.82); };
}

const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await b.newPage(); page.setDefaultTimeout(600000); page.on("pageerror", (e) => console.log("  !! " + e.message));
await page.route("**/__card.html", (q) => q.fulfill({ contentType: "text/html", body: "<html><body></body></html>" })); await page.route("**/__items.js", (q) => q.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(at, "gear-items.js"), "utf8") }));
const save = (name, url) => { const buf = Buffer.from(url.split(",")[1], "base64"); fs.writeFileSync(path.join(out, name), buf); console.log(name, buf.length, "bytes"); };
try {
  await page.goto(new URL("__card.html", s.url).href); await page.evaluate(open);
  for (const id of ids) { const url = await page.evaluate((q) => window.shoot(q), id).catch((e) => (console.log(id + ": " + e.message), (process.exitCode = 1), "")); if (only.length && url) save(id + ".webp", url); }
  if (!only.length && !process.exitCode) for (let i = 0; i < ids.length; i += 8) save("sheet-" + (i / 8 + 1) + ".webp", await page.evaluate((l) => window.sheet(l), ids.slice(i, i + 8)));
} finally { await b.close(); s.close(); }
