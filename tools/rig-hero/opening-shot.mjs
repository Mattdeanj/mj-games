// The opening's five pictures (css/camp.css): the game's Wrangler 392 nose on in the game's own workshop. Dark, only its outline
// against the light under the roll-up door; lit from behind by its own backfire; its headlights on; the garage's tubes on; its
// light bar on too.
//   node tools/rig-hero/opening-shot.mjs [out dir] [webp path]      (about two minutes)
// Rendered with the game's own model, room and lamps, the glow painted over it, laid one above the other in one file:
// art/opening.webp. The edges run out to the page's own black (#0a0908), so it can stand on a screen of any shape.
import fs from "node:fs";
import path from "node:path";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const out = process.argv[2] || "/tmp/opening", W = 1600, H = 1600; fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage(); page.on("pageerror", e => console.log(e.stack)); page.on("console", m => console.log(m.text())); await page.goto(s.url + "data/catalog.json");
  // Offline only: load the close mesh directly, with studio reflections instead of the trail probe.
  await page.route("**/models/jeep-wrangler-jl.glb", r => r.fulfill({ path: path.join(ROOT, "models/jeep-wrangler-jl-close.glb") }));
  await page.route("**/models/gamrig.hdr", r => r.abort());
  const shots = await page.evaluate(async ([base, W, H]) => {
    const at = p => import(base + p), THREE = await at("vendor/three.module.min.js"), { loadRig, buildRig } = await at("js/rig-model.js"), { RIG } = await at("js/rigs.js"), { Vehicle } = await at("js/physics.js");
    const rig = RIG["jeep-wrangler-jl"], gear = new Set(["trail-lights", "40s-with-a-lift"]), hold = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
    const asset = await loadRig(rig, { empty: true });
    const floor = { waters: [], boards: [], meta: {}, height: () => 0, normal(x, z, o) { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => 1, waterDepth: () => 0, board: () => null };
    const v = new Vehicle(rig, gear, floor); v.place(0, 0, 0); for (let i = 0; i < 200; i++) v.step(1 / 60, hold);
    const model = buildRig(rig, v, gear, asset); model.sync(hold);
    const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(2); R.setSize(W, H); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const { Workshop, ROOM } = await at("js/workshop.js"), BLACK = "#0a0908", N = W, V = (x, y, z) => new THREE.Vector3(x, y, z), Z0 = 2;      // Z0: how far back in the bay it stands
    const S = new THREE.Scene(); S.background = new THREE.Color(BLACK); model.root.position.z += Z0; S.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); model.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model.root), zf = box.min.z, zr = box.max.z;
    const shop = new Workshop(); S.add(shop.group); if (shop.lot) shop.lot.visible = false; shop.sling && (shop.sling.visible = false); for (const k of ["hoist", "crane"]) if (shop[k]) shop[k].visible = false;
    await document.fonts.ready;
    // what paint reflects: a black room with one long cold window behind (dark), and the garage's own soft boxes (lit)
    const envOf = panes => { const room = new THREE.Scene(); for (const [c, w, h, x, y, z] of panes) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0.8, 0); room.add(m); } const pm = new THREE.PMREMGenerator(R); return pm.fromScene(room, 0.03).texture; };
    const DARK = envOf([[[0.5, 0.75, 1.25], 16, 1.6, 0, 3.2, 9]]), FIRE = envOf([[[3, 1.1, 0.25], 12, 4, 0, 1, 8]]), LIT = envOf([[[3, 4.5, 7], 0.48, 4.1, -4.1, 2.4, -2], [[5, 3.6, 2.2], 0.34, 3.2, 3.9, 1.8, -1.6], [[1.1, 1.35, 1.65], 5, 0.32, 0, 2.9, -4], [[7, 6.6, 6], 1, 14, -3.4, 5, 0], [[7, 6.6, 6], 1, 14, 3.4, 5, 0], [[0.5, 0.45, 0.4], 14, 4, 0, 1.5, 11], [[0.35, 0.33, 0.32], 20, 20, 0, -3, 0]]);
    const spot = (c, p, x, y, z, tx, ty, tz, a, shade) => { const l = new THREE.SpotLight(c, p, 40, a, 0.8, 1.5); l.position.set(x, y, z); l.target.position.set(tx, ty, tz); if (shade) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; } S.add(l, l.target); return l; }, dot = (c, p, x, y, z, d = 14) => { const l = new THREE.PointLight(c, p, d, 1.6); l.position.set(x, y, z); S.add(l); return l; };
    // dark: light spills in low under the roll-up door behind it, and a little lies along the back wall
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.13), new THREE.MeshBasicMaterial({ color: "#cfe0ff", toneMapped: false })); slit.position.set(0, 0.075, ROOM.z - 0.12); slit.rotation.y = Math.PI; S.add(slit);
    const night = [spot("#86a8ff", 60, -2.2, 0.25, ROOM.z - 0.5, -1.2, 3.2, ROOM.z, 1.2), spot("#86a8ff", 60, 2.2, 0.25, ROOM.z - 0.5, 1.2, 3.2, ROOM.z, 1.2), dot("#9db8ff", 7, 0, 0.35, ROOM.z - 0.7, 8), spot("#8fb4ff", 26, -2.6, 4.2, ROOM.z - 1.2, 0, 1.4, 1, 0.5), spot("#8fb4ff", 26, 2.6, 4.2, ROOM.z - 1.2, 0, 1.4, 1, 0.5)];
    // its own backfire, behind it on both sides
    const fire = [-0.75, 0.75].flatMap(x => [dot("#ff7a1e", 90, x * 1.5, 0.55, zr + 0.5, 12), dot("#ffb050", 24, x * 1.9, 0.35, zr - 1.6, 5)]);
    const beams = [-0.62, 0.62].map(x => spot("#ffd9a0", 150, x, 1.2, zf + 0.2, x * 1.6, -0.2, zf - 5, 0.55)), bounce = dot("#ffdcae", 0, 0, 0.35, zf - 1.7), bounce2 = dot("#dfe9ff", 0, 0, 0.9, zf - 3), wide = spot("#dfe9ff", 150, 0, 2.3, zf + 1.8, 0, -0.4, zf - 4, 1.0);
    // the garage's tubes: six fittings, three a side
    const tubes = [new THREE.HemisphereLight("#fff1dc", "#4a3d2e", 0.5), spot("#fff0d8", 62, -1.5, 4.5, -1.2, 0, 0.3, 1.6, 1.1, true), spot("#fff0d8", 62, 1.5, 4.5, -1.2, 0, 0.3, 1.6, 1.1, true), dot("#fff0d8", 15, 0, 4.1, 5.6, 12)]; S.add(tubes[0]);
    // the floor is polished: what stands on it is seen in it
    const floor2 = shop.group.children.find(o => o.isMesh && Math.abs(o.rotation.x + Math.PI / 2) < 0.01); floor2.material.transparent = true; floor2.renderOrder = -1;
    const twin = new THREE.Group(); twin.scale.y = -1; twin.position.y = -0.01; const copy = model.root.clone(true); copy.traverse(o => { o.castShadow = false; }); twin.add(copy); const slit2 = slit.clone(); twin.add(slit2); S.add(twin);
    const cam = new THREE.PerspectiveCamera(31.6, 1, 0.1, 80); cam.position.set(0, 0.86, zf - 6.6); cam.lookAt(0, 1.5, zf); cam.updateMatrixWorld();
    // the lamps, by where they are on the rig: [x, y, z, how big its glow is, colour]
    const HEADS = [[-0.528, 1.26, zf + 0.15, 1, "255,240,214"], [0.528, 1.26, zf + 0.15, 1, "255,240,214"], [-0.615, 0.87, zf + 0.025, 0.42, "255,232,196"], [0.615, 0.87, zf + 0.025, 0.42, "255,232,196"]], BAR = [];
    for (let i = 0; i < 7; i++) BAR.push([-0.53 + i * 0.1767, 2.17, Z0 - 0.34, 0.62, "226,236,255"]); for (const x of [-0.84, 0.84]) BAR.push([x, 1.44, Z0 - 0.56, 0.5, "236,240,255"]);
    const mats = {}; model.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) (mats[m.name] ||= new Set()).add(m); }); const each = (n, f) => mats[n] && mats[n].forEach(f);
    // Thin reflected highlights along the wheel arches and cool edge light in the dark.
    const rimLights = [-1, 1].map(s => spot(s < 0 ? "#8bbfff" : "#ffbd84", 33, s * 2.5, 2.8, Z0 + 1.2, s, 1, zf, 0.74));
    const flat = shop.flatMats.filter(m => m.isMeshBasicMaterial).map(m => [m, m.color.clone()]);
    const door = flat.find(([, c]) => c.getHexString() === "b8b0a4")[0];      // the roll-up door behind it: what its outline stands against
    const glowSprite = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const C = c.getContext("2d"), g = C.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [t, k] of [[0, 1], [0.12, 0.75], [0.35, 0.28], [0.7, 0.06], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${k})`); C.fillStyle = g; C.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
    const flames = [], puff = (x, y, z, w, h, c, k) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: new THREE.Color(c).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })); m.position.set(x, y, z); m.scale.set(w, h, 1); S.add(m); flames.push(m); };
    for (const s of [-1, 1]) { puff(s * 0.95, 0.75, zr + 0.3, 5.2, 4.2, "#ff6a12", 0.55); puff(s * 1.05, 0.55, zr + 0.2, 2.2, 1.7, "#ff9a35", 0.9); puff(s * 1.12, 0.5, zr + 0.1, 0.95, 0.7, "#ffe2a0", 1.5); } puff(0, 1.2, zr + 1, 8, 5, "#c8400c", 0.4);
    const out = document.createElement("canvas"); out.width = N; out.height = N * 5; const O = out.getContext("2d");
    for (let n = 0; n < 5; n++) {      // dark, backfire, headlights, the garage's tubes, everything
      const head = n >= 2, lit = n >= 3, all = n === 4;
      each("Daylight", m => { m.color.set(head ? "#fff6e6" : "#15171b"); if (m.emissive) m.emissiveIntensity = head ? 1 : 0; }); each("Amber", m => { if (m.emissive) m.emissiveIntensity = head ? 1 : 0.02; }); each("TrailLamp", m => { m.userData.c ??= m.color.clone(); m.color.copy(m.userData.c).multiplyScalar(all ? 1 : 0.05); m.emissiveIntensity = all ? 3 : 0; });
      S.environment = lit ? LIT : n === 1 ? FIRE : DARK; S.environmentIntensity = lit ? 0.34 : 1; R.toneMappingExposure = lit ? 0.82 : 0.95;
      shop.mats.glow.color.setScalar(lit ? 1 : 0.012); shop.mats.glow.toneMapped = false; for (const [m, c] of flat) m === door ? m.color.set(lit ? "#b8b0a4" : n === 1 ? "#c4581a" : "#34508f").multiplyScalar(lit ? 0.75 : n === 1 ? 0.9 : 0.8) : m.color.copy(c).multiplyScalar(lit ? 0.8 : n === 1 ? 0.06 : 0.02); slit.visible = slit2.visible = !lit; floor2.material.opacity = lit ? 0.88 : 0.72;
      for (const l of night) { l.visible = !lit; l.userData.p ??= l.intensity; l.intensity = l.userData.p * (n === 1 ? 0.25 : 1); } for (const l of fire) l.visible = n === 1; for (const f of flames) f.visible = n === 1; for (const l of beams) l.visible = head; for (const l of tubes) l.visible = lit; wide.visible = all; bounce.intensity = head ? 1.5 : 0; bounce2.intensity = all ? 3 : 0;
      for (const l of rimLights) l.intensity = lit ? 34 : n === 1 ? 0 : 5;
      shop.look(cam); shop.front.w.visible = false; R.render(S, cam);
      const c = document.createElement("canvas"), w = c.width = N, h = c.height = N, C = c.getContext("2d"), U = N / 1440; C.imageSmoothingQuality = "high"; C.drawImage(R.domElement, 0, 0, w, h); C.globalCompositeOperation = "lighter";
      const at = ([x, y, z]) => { const q = V(x, y, z).project(cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
      const glow = (x, y, r, rgb, a, sx = 1, sy = 1) => { r *= U; C.save(); C.translate(x, y); C.scale(sx, sy); const g = C.createRadialGradient(0, 0, 0, 0, 0, r); for (const [t, k] of [[0, 1], [0.06, 0.72], [0.16, 0.36], [0.36, 0.13], [0.65, 0.035], [1, 0]]) g.addColorStop(t, `rgba(${rgb},${a * k})`); C.fillStyle = g; C.fillRect(-r, -r, 2 * r, 2 * r); C.restore(); };
      const lamp = ([x, y, z, k, rgb], a) => { const [px, py] = at([x, y, z]); glow(px, py, 220 * k, rgb, a); glow(px, py, 460 * k, rgb, a * 0.32, 1, 0.029); };
      if (n < 3) { const [sx, sy] = at([0, 0.08, ROOM.z - 0.12]); glow(sx, sy, 620, "120,155,255", 0.3, 1, 0.42); }
      if (head) { const [, hy] = at(HEADS[0]); glow(w / 2, hy + 50 * U, 760, "255,176,92", lit ? 0.1 : 0.16, 1, 0.62); for (const l of HEADS) lamp(l, lit ? 0.56 : 0.82); }
      if (all) { const [, by] = at(BAR[3]); glow(w / 2, by, 900, "150,180,255", 0.2, 1, 0.6); for (const l of BAR) lamp(l, 0.47); glow(w / 2, by, 720, "220,232,255", 0.6, 1, 0.05); }
      // Faint, elongated pools of scattered light on the concrete in front of the fog lamps.
      if (head) for (const side of [-1, 1]) {
        const [x, y] = at([side * 0.66, 0, zf - 0.64]);
        glow(x, y, 215, "255,212,155", lit ? 0.12 : 0.21, 0.59, 0.17);
      }
      C.globalCompositeOperation = "source-over";      // out to the page's own black on all four sides
      const edge = (x0, y0, x1, y1) => { const g = C.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(10,9,8,1)"); g.addColorStop(0.3, "rgba(10,9,8,.74)"); g.addColorStop(1, "rgba(10,9,8,0)"); C.fillStyle = g; C.fillRect(0, 0, w, h); };
      edge(0, 0, w * 0.2, 0); edge(w, 0, w * 0.8, 0); edge(0, h, 0, h * 0.82); edge(0, 0, 0, h * 0.2); O.drawImage(c, 0, n * h);
    }
    return { png: out.toDataURL("image/png"), webp: out.toDataURL("image/webp", 0.91) };
  }, [s.url, W, H]);
  const put = (f, d) => { const b = Buffer.from(d.split(",")[1], "base64"); fs.writeFileSync(f, b); console.log(f, Math.round(b.length / 1024) + " KB"); };
  put(out + "/opening.png", shots.png); put(process.argv[3] || path.join(ROOT, "art/opening.webp"), shots.webp);
} finally { await browser.close(); s.close(); }
