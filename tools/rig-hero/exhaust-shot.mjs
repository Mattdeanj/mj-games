// Offline rear insert, using the same spec and 40-inch tires and lift as the opening.
// Run node tools/rig-hero/exhaust-shot.mjs followed by the clip encoder.
import fs from "node:fs";
import path from "node:path";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const out = process.argv[2] || "/tmp/open", W = 1080, H = 1080; fs.mkdirSync(out, { recursive: true });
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
    const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(W, H); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const { Workshop, ROOM } = await at("js/workshop.js"), BLACK = "#0a0908", N = W, V = (x, y, z) => new THREE.Vector3(x, y, z), Z0 = 0;      // Z0: how far back in the bay it stands
    const S = new THREE.Scene(); S.background = new THREE.Color(BLACK); model.root.position.z += Z0; S.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); model.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model.root), zf = box.min.z, zr = box.max.z;
    const shop = new Workshop(); S.add(shop.group); if (shop.lot) shop.lot.visible = false; shop.sling && (shop.sling.visible = false); for (const k of ["hoist", "crane"]) if (shop[k]) shop[k].visible = false;
    await document.fonts.ready;
    // what paint reflects: a black room with one long cold window behind (dark), and the garage's own soft boxes (lit)
    const envOf = panes => { const room = new THREE.Scene(); for (const [c, w, h, x, y, z] of panes) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0.8, 0); room.add(m); } const pm = new THREE.PMREMGenerator(R); return pm.fromScene(room, 0.03).texture; };

    const shell = model.root.getObjectByName("Body");
    const stock = new Vehicle(rig, []);
    const tip = x => shell.localToWorld(V(x, stock.hDep - 0.074, stock.tailZ - 0.007));
    const center = tip(0.525);
    const cam = new THREE.PerspectiveCamera(36, 1, 0.03, 60);
    cam.position.copy(center).add(V(1.41, 0.025, 1.40));
    cam.lookAt(center.clone().add(V(0, 0.165, 0.23)));
    cam.updateMatrixWorld();
    const point = (color, intensity, p, radius = 6) => {
      const l = new THREE.PointLight(color, intensity, radius, 1.7);
      l.position.copy(p); S.add(l); return l;
    };
    S.environment = envOf([[[2,3,5],.54,5,3,2,3],[[1.8,1.6,1.4],4,.42,0,4,5],[[3,1,.28],.32,3,-3,2,2]]);
    S.add(new THREE.HemisphereLight(0xa7c5ff, 0x4b3322, .35));
    point(0x99beff, 9, V(2.7,2.4,1.3));
    point(0xff3311, 1.2, center.clone().add(V(.2,.74,.24)));
    point(0xffac55, 3, V(-1,1,4));
    shop.flatMats.forEach(m=>{if(m.isMeshBasicMaterial)m.color.multiplyScalar(.045)});
    shop.mats.glow.color.setScalar(.01);
    shop.look(cam); shop.front.w.visible = false;
    const tips = [.475,.575].map(tip);
    const lights = tips.map(p=>point(0xff7623,0,p.clone().add(V(0,0,.14)),1.8));
    const frames = [];
    frames.push({tips: tips.map(p=>p.toArray()), view: cam.matrixWorldInverse.toArray(), projection: cam.projectionMatrix.toArray()});
    console.log("origins",JSON.stringify(tips.map(p=>p.clone().project(cam).toArray())));
    for (const strength of [0,1]) {
      lights.forEach(l=>l.intensity=strength*0.64);
      R.render(S, cam);
      frames.push(R.domElement.toDataURL());
    }
    return frames;
  }, [s.url,W,H]);
  fs.writeFileSync(out+"/scene.json", JSON.stringify(shots.shift()));
  shots.forEach((x,i)=>fs.writeFileSync(out+"/rear"+i+".png",Buffer.from(x.split(",")[1],"base64")));
} finally { await browser.close(); s.close(); }
