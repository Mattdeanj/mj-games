// node tools/rig-hero/cards.mjs [rig ids...] : retakes garage pictures (client/games/rig-hero/art/rigs/<id>.webp, 960x540)
// from the models as they are now. Only for rigs marked `art: true` in js/rigs.js: the others show the board game's own
// prints. With no ids it does every rig in OWN. SRC=<folder> takes the models and code from another copy of
// client/games/rig-hero. Needs Playwright with Chromium.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero"), src = process.env.SRC ? path.resolve(process.env.SRC) : here;
const OWN = ["ineos-grenadier", "unimog", "dune-buggy", "aston-db5", "audi-quattro-s1", "lancia-delta-s4", "porsche-gt3-rs", "corvette-zr1x", "red-bull-rb1", "ford-f150-raptor-r"];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : OWN;
const { serve } = await import(pathToFileURL(path.join(src, "tests/serve.mjs")));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await b.newPage();
page.on("pageerror", (e) => console.log("  !! " + e.message));
await page.route("**/__card.html", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
await page.goto(new URL("__card.html", s.url).href);
for (const id of ids) {
  const url = await page.evaluate(async (id) => {
    const T = await import("./vendor/three.module.min.js"), { RIGS } = await import("./js/rigs.js"), { Vehicle } = await import("./js/physics.js"), { loadRig, buildRig } = await import("./js/rig-model.js");
    const rig = RIGS.find((r) => r.id === id), v = new Vehicle(rig, []), raw = await loadRig(rig), W = 1920, H = 1080; let car = raw;
    if (rig.tracks && (rig.tracks.legs || rig.tracks.rotor)) { const m = buildRig(rig, v, [], raw); v.p[1] = v.cgH; m.sync({}); car = m.root; }      // (its model file holds the pieces of one leg, or the rotors by themselves)
    const HIDE = /^(Shield|Guns|Minis|Passenger|Slasher)/; // gadgets that are put away until they are used
    car.traverse((o) => { if (HIDE.test(o.name) && !HIDE.test(o.parent?.name || "")) o.visible = false; if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    const scene = new T.Scene(); scene.background = new T.Color(0xb4b8c0); scene.add(car);
    const box = new T.Box3().setFromObject(car), mid = box.getCenter(new T.Vector3());
    const big = Math.max(1, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 7); const sun = new T.DirectionalLight(0xfff6ea, 2.1); sun.position.set(mid.x - 3.5 * big, 8 * big, mid.z - 3 * big); sun.target.position.copy(mid); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 9; sun.shadow.blurSamples = 25;
    Object.assign(sun.shadow.camera, { left: -4.5 * big, right: 4.5 * big, top: 4.5 * big, bottom: -4.5 * big }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target, new T.HemisphereLight(0xe4ecf6, 0x8d8a86, 1.5));
    const floor = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.42 })); floor.receiveShadow = true; scene.add(floor);
    // the dark that gathers under a car: one soft oval, one under each tyre
    const soft = (x, z, w, l, a) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, `rgba(10,12,16,${a})`); q.addColorStop(0.55, `rgba(10,12,16,${a * 0.6})`); q.addColorStop(1, "rgba(10,12,16,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); const m = new T.Mesh(new T.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); m.position.set(x, 0.004, z); scene.add(m); };
    soft(mid.x, mid.z, (box.max.x - box.min.x) * 1.35, (box.max.z - box.min.z) * 1.25, 0.6);
    for (const n of ["FL", "FR", "RL", "RR"]) { const o = car.getObjectByName(n); if (o) { const p = o.getWorldPosition(new T.Vector3()); soft(p.x, p.z, 0.75, 1.0, 0.7); } }
    const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.VSMShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    // three quarters on, a little above; far enough back that the rig fills the card (a rotor leaves the corners of its box empty: `full`)
    const cam = new T.PerspectiveCamera(24, W / H, 0.1, 100), dir = new T.Vector3(-0.72, 0.36, -0.86).normalize(), pts = []; for (const x of [box.min.x, box.max.x]) for (const y of [0, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new T.Vector3(x, y, z));
    let d = 20, at = mid.clone(); for (let k = 0; k < 40; k++) { cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld(); const q = pts.map((p) => p.clone().project(cam)), X = q.map((p) => p.x), Y = q.map((p) => p.y), w = (Math.max(...X) - Math.min(...X)) / 2, h = (Math.max(...Y) - Math.min(...Y)) / 2, cx = (Math.max(...X) + Math.min(...X)) / 2, cy = (Math.max(...Y) + Math.min(...Y)) / 2; const c = new T.Vector3(cx, cy, at.clone().project(cam).z).unproject(cam); at.lerp(c, 0.8); const full = rig.tracks && rig.tracks.rotor ? 1.27 : 1; if (k === 39 && full > 1) { at.y += d * 0.03; cam.position.y += d * 0.03; cam.updateMatrixWorld(); } d *= Math.max(w / 0.86, h / 0.8) / full; }
    r.render(scene, cam);
    const out = document.createElement("canvas"); out.width = 960; out.height = 540; const x = out.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(r.domElement, 0, 0, 960, 540); r.dispose(); r.forceContextLoss();
    return out.toDataURL("image/webp", 0.88);
  }, id);
  const buf = Buffer.from(url.split(",")[1], "base64"); fs.writeFileSync(path.join(here, "art/rigs", id + ".webp"), buf); console.log(id, buf.length, "bytes");
}
await b.close(); s.close();
