// The portraits of everybody who can be hired for a heist (js/heist-crew.js), one sheet: node tools/rig-hero/crew-art.mjs
// writes client/games/rig-hero/art/gear/crew.webp, six across in the order of PEOPLE. Run it again after changing what somebody looks like.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, S = 176, N = 6;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage(); p.on("pageerror", e => console.log(e.stack)); await p.goto(s.url + "css/app.css");
const data = await p.evaluate(async ([base, S, N]) => {
  const THREE = await import(base + "vendor/three.module.min.js"), { loadFigure } = await import(base + "js/driver.js"), { Actor } = await import(base + "js/heist-actor.js"), { PEOPLE, TIERS } = await import(base + "js/heist-crew.js"), M = await loadFigure(), L = Object.values(PEOPLE), rows = Math.ceil(L.length / N);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(S * 2, S * 2); r.toneMapping = THREE.ACESFilmicToneMapping; const out = document.createElement("canvas"); out.width = S * N; out.height = S * rows; const x = out.getContext("2d"); x.imageSmoothingQuality = "high";
  L.forEach((q, i) => { const sc = new THREE.Scene(), tone = ["#35566b", "#3d6650", "#7a5f2c"][q.tier]; sc.background = new THREE.Color(tone); sc.add(new THREE.HemisphereLight("#dfe8ff", "#4a4038", 1.15)); const key = new THREE.DirectionalLight("#ffe9cf", 2.1), rim = new THREE.DirectionalLight("#9fd0ff", 2.2); key.position.set(-2, 2.4, -4); rim.position.set(3, 2, 3); sc.add(key, rim);
    const a = new Actor(M, q, sc, { mask: false }), turn = [0.34, -0.3, 0.12][i % 3]; a.put(0, 0, turn); for (let k = 0; k < 40; k++) a.update(0.03, { face: turn }); const y = 1.57 * q.size, cam = new THREE.PerspectiveCamera(13, 1, 0.1, 20); cam.position.set(0, y + 0.06, -2.1); cam.lookAt(0, y + 0.035, 0); r.render(sc, cam); x.drawImage(r.domElement, (i % N) * S, Math.floor(i / N) * S, S, S); a.dispose(); });
  return out.toDataURL("image/webp", 0.86);
}, [s.url, S, N]);
fs.writeFileSync(new URL("../../client/games/rig-hero/art/gear/crew.webp", import.meta.url), Buffer.from(data.split(",")[1], "base64")); await b.close(); s.close(); process.exit(0);
