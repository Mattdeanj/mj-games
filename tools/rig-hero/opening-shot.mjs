// The opening's three pictures (css/opening.css): a rig nose on in the dark; its headlights on; its light bar and ditch lights on too.
//   node tools/rig-hero/opening-shot.mjs [out dir]      (about a minute)
// Rendered with the game's own model and lamps, the glow painted over it, laid one above the other in one file:
// art/opening.webp. The edges run out to the page's own black (#0a0908), so it can stand on a screen of any shape.
import fs from "node:fs";
import path from "node:path";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const out = process.argv[2] || "/tmp/opening", W = 1280, H = 960; fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage(); page.on("pageerror", e => console.log(e.stack)); page.on("console", m => console.log(m.text())); await page.goto(s.url + "data/catalog.json");
  const shots = await page.evaluate(async ([base, W, H]) => {
    const at = p => import(base + p), THREE = await at("vendor/three.module.min.js"), { loadRig, buildRig } = await at("js/rig-model.js"), { RIG } = await at("js/rigs.js"), { Vehicle } = await at("js/physics.js");
    const rig = RIG["jeep-wrangler-jl"], gear = new Set(["trail-lights", "40s-with-a-lift"]), hold = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
    const asset = await loadRig(rig, { empty: true });
    const floor = { waters: [], boards: [], meta: {}, height: () => 0, normal(x, z, o) { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => 1, waterDepth: () => 0, board: () => null };
    const v = new Vehicle(rig, gear, floor); v.place(0, 0, 0); for (let i = 0; i < 200; i++) v.step(1 / 60, hold);
    const model = buildRig(rig, v, gear, asset); model.sync(hold);
    const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(2); R.setSize(W, H); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const S = new THREE.Scene(); S.background = new THREE.Color("#0a0908"); S.fog = new THREE.Fog("#0a0908", 9, 26); S.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    // reflections: a black room with one long cold window behind and one over the top
    const room = new THREE.Scene(), pane = (c, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0.8, 0); room.add(m); };
    pane([1.3, 1.9, 3.2], 16, 2.4, 0, 5.5, 8); pane([0.5, 0.7, 1.1], 3, 9, -10, 4, -1); pane([1.5, 0.8, 0.3], 1.6, 8, 10, 3, -1.5); const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(room, 0.03).texture;
    // the ground: dirt from the game, rough
    const tex = await new THREE.TextureLoader().loadAsync(base + "textures/ground.jpg"); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 14); tex.colorSpace = THREE.SRGBColorSpace;
    const rnd = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(7), g = new THREE.PlaneGeometry(40, 40, 400, 400); g.rotateX(-Math.PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, 0.03 * Math.sin(x * 5.1 + Math.sin(z * 3.3) * 2) * Math.sin(z * 6.7 + x) + 0.02 * rnd() - 0.04); } g.computeVertexNormals();
    const dirt = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: "#6d5a49", roughness: 0.93, envMapIntensity: 0.05 })); dirt.receiveShadow = true; S.add(dirt);
    const stone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#4a3b2e", roughness: 0.95, envMapIntensity: 0.15 }), 420), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    for (let i = 0; i < 420; i++) { const x = (rnd() - 0.5) * 16, z = -9 + rnd() * 13, k = 0.012 + rnd() ** 5 * 0.08; M.compose(new THREE.Vector3(x, k * 0.2, z), Q.setFromEuler(E.set(rnd() * 6, rnd() * 6, rnd() * 6)), new THREE.Vector3(k * 1.3, k * 0.8, k)); stone.setMatrixAt(i, Math.abs(x) < 1.3 && z > -3 && k > 0.03 ? M.makeScale(0, 0, 0) : M); } stone.castShadow = stone.receiveShadow = true; S.add(stone);
    // cold light over the shoulder: the edge of the roof, the fenders and the hood
    const rim = (c, p, x, y, z, a = 0.6) => { const l = new THREE.SpotLight(c, p, 30, a, 0.8, 1.6); l.position.set(x, y, z); l.target.position.set(0, 0.8, 0); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; S.add(l, l.target); return l; };
    rim("#8fb4ff", 150, 2.6, 4.4, 6.5, 0.42); rim("#8fb4ff", 120, -4.6, 3.2, 5, 0.42); const face = (c, p, x, y, z) => { const l = new THREE.PointLight(c, p, 14, 1.6); l.position.set(x, y, z); S.add(l); return l; }; face("#7ea2ff", 5, -3.6, 2.6, -4.2); face("#ffab5c", 3.4, 3.8, 1.5, -3.6);
    const box = new THREE.Box3().setFromObject(model.root), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 80); cam.position.set(0.0, 0.82, box.min.z - 6.6); cam.lookAt(0, 1.12, box.min.z); cam.updateMatrixWorld();
    // the lamps, by where they are on the rig: [x, y, z, how big its glow is, colour]
    const zf = box.min.z, HEADS = [[-0.55, 1.25, zf + 0.35, 1, "255,240,214"], [0.55, 1.25, zf + 0.35, 1, "255,240,214"], [-0.645, 0.87, zf + 0.1, 0.42, "255,232,196"], [0.645, 0.87, zf + 0.1, 0.42, "255,232,196"]], BAR = [];
    for (let i = 0; i < 7; i++) BAR.push([-0.53 + i * 0.1767, 2.17, -0.34, 0.62, "226,236,255"]); for (const x of [-0.84, 0.84]) BAR.push([x, 1.44, -0.56, 0.5, "236,240,255"]);
    const mats = {}; model.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) (mats[m.name] ||= new Set()).add(m); }); const each = (n, f) => mats[n] && mats[n].forEach(f);
    const spot = (c, p, x, y, z, tx, ty, tz, a) => { const l = new THREE.SpotLight(c, p, 40, a, 0.8, 1.5); l.position.set(x, y, z); l.target.position.set(tx, ty, tz); l.visible = false; S.add(l, l.target); return l; };
    const beams = [-0.62, 0.62].map(x => spot("#ffd9a0", 240, x, 1.2, zf + 0.2, x * 1.6, -0.2, zf - 5, 0.55)), wide = spot("#dfe9ff", 260, 0, 2.3, -0.6, 0, -0.4, zf - 4, 1.0), bounce = face("#ffdcae", 0, 0, 0.35, zf - 1.7), bounce2 = face("#dfe9ff", 0, 0, 0.9, zf - 3);
    const out = document.createElement("canvas"); out.width = 1440; out.height = 1080 * 3; const O = out.getContext("2d");
    for (let n = 0; n < 3; n++) {      // dark, headlights, everything
      each("Daylight", m => { m.color.set(n ? "#fff6e6" : "#15171b"); if (m.emissive) m.emissiveIntensity = n ? 1 : 0; }); each("Amber", m => { if (m.emissive) m.emissiveIntensity = n ? 1 : 0.02; }); each("TrailLamp", m => { m.emissiveIntensity = n === 2 ? 3 : 0; });
      for (const l of beams) l.visible = n > 0; wide.visible = n === 2; bounce.intensity = [0, 1.5, 2.6][n]; bounce2.intensity = [0, 0, 3][n]; R.render(S, cam);
      const c = document.createElement("canvas"), w = c.width = 1440, h = c.height = 1080, C = c.getContext("2d"); C.drawImage(R.domElement, 0, 0, w, h); C.globalCompositeOperation = "lighter";
      const at = ([x, y, z]) => { const q = new THREE.Vector3(x, y, z).project(cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
      const glow = (x, y, r, rgb, a, sx = 1, sy = 1) => { C.save(); C.translate(x, y); C.scale(sx, sy); const g = C.createRadialGradient(0, 0, 0, 0, 0, r); for (const [t, k] of [[0, 1], [0.06, 0.72], [0.16, 0.36], [0.36, 0.13], [0.65, 0.035], [1, 0]]) g.addColorStop(t, `rgba(${rgb},${a * k})`); C.fillStyle = g; C.fillRect(-r, -r, 2 * r, 2 * r); C.restore(); };
      const lamp = ([x, y, z, k, rgb], a) => { const [px, py] = at([x, y, z]); glow(px, py, 300 * k, rgb, a); glow(px, py, 520 * k, rgb, a * 0.5, 1, 0.045); };
      if (n) { const [,hy] = at(HEADS[0]); glow(w / 2, hy + 60, 760, "255,176,92", n === 2 ? 0.2 : 0.16, 1, 0.62); for (const l of HEADS) lamp(l, 0.92); }
      if (n === 2) { const [, by] = at(BAR[3]); glow(w / 2, by, 900, "150,180,255", 0.24, 1, 0.6); for (const l of BAR) lamp(l, 0.62); glow(w / 2, by, 720, "220,232,255", 0.6, 1, 0.05); }
      C.globalCompositeOperation = "source-over";      // out to the page's own black on all four sides
      const edge = (x0, y0, x1, y1) => { const g = C.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(10,9,8,1)"); g.addColorStop(0.35, "rgba(10,9,8,.72)"); g.addColorStop(1, "rgba(10,9,8,0)"); C.fillStyle = g; C.fillRect(0, 0, w, h); };
      edge(0, 0, w * 0.26, 0); edge(w, 0, w * 0.74, 0); edge(0, h, 0, h * 0.8); edge(0, 0, 0, h * 0.2); O.drawImage(c, 0, n * h);
    }
    return { png: out.toDataURL("image/png"), webp: out.toDataURL("image/webp", 0.8) };
  }, [s.url, W, H]);
  const put = (f, d) => { const b = Buffer.from(d.split(",")[1], "base64"); fs.writeFileSync(f, b); console.log(f, Math.round(b.length / 1024) + " KB"); };
  put(out + "/opening.png", shots.png); put(process.argv[3] || path.join(ROOT, "art/opening.webp"), shots.webp);
} finally { await browser.close(); s.close(); }
