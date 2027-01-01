// node tools/rig-hero/ranger-shot.mjs <out.png> : the space ranger from several sides: standing, running, hovering, flying, shooting.
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1600, height: 1100 } });
p.on("pageerror", e => console.log("!! " + e.stack)); await p.route("**/__r.html", r => r.fulfill({ contentType: "text/html", body: "<body style='margin:0'></body>" })); await p.goto(new URL("__r.html", s.url).href);
console.log(await p.evaluate(async (low) => {
  const T = await import("./vendor/three.module.min.js"), { RIG } = await import("./js/rigs.js"), { Vehicle } = await import("./js/physics.js"), { buildRanger } = await import("./js/ranger-model.js");
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1600, 1100); r.toneMapping = T.ACESFilmicToneMapping; document.body.append(r.domElement); r.setScissorTest(true);
  const world = { meta: { id: "k4" }, height: () => 0, normal: (x, z, n) => { n[0] = n[2] = 0; n[1] = 1; } }, room = new T.Scene(); room.background = new T.Color(0x8fb4d6);
  const wall = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); }; wall("#fff", 5, 8, 4, 2, 9, -3); wall("#8a7352", 1, 60, 60, 0, -4, 0);
  const env = new T.PMREMGenerator(r).fromScene(room, .02).texture;
  const fly = (V, look, way, u, n) => { const S = V.tracks; V.p[1] = 30; S.ground = false; S.take(); for (let i = 0; i < n; i++) V.step(1 / 60, { way, sling: { yaw: 0, pitch: .18, ...u } }); };
  const shots = [["stand", 20, 1.2, 4], ["stand", 200, 1.5, 4], ["run", 90, 1.1, 4.2], ["hover", 25, 1.2, 5.5], ["hover", 190, 1.6, 5.5], ["fast", 100, 1.2, 5.5], ["fast", 205, 2.6, 6], ["gun", 50, 1.3, 4], ["face", 24, 1.75, 1.7]];
  let tris = 0;
  for (const [i, [kind, az, h, d]] of shots.entries()) {
    const V = new Vehicle(RIG.meridian, new Set(), world); V.place(0, 0, 0); const sc = new T.Scene(); sc.background = new T.Color(0x9db7cc); sc.environment = env; const sun = new T.DirectionalLight(0xfff2dd, 2.6); sun.position.set(3, 6, -4); sc.add(sun);
    const m = buildRanger(V, low), go = (n, way, u = {}) => { for (let k = 0; k < n; k++) { V.step(1 / 60, { way, sling: { yaw: 0, pitch: .18, ...u } }); m.sync(); } };
    go(30, {}); if (kind === "run") go(67, { x: 0, y: 1 }, { sprint: true }); if (kind === "hover" || kind === "fast") { V.p[1] = 30; V.tracks.ground = false; go(2, {}); V.tracks.take(); go(kind === "fast" ? 120 : 90, { x: 0, y: kind === "fast" ? 1 : 0 }, { sprint: kind === "fast" }); } if (kind === "gun") { V.tracks.aimAt = [6, 2, -30]; V.tracks.aim = 9; go(50, {}); }
    sc.add(m.root); const q = new T.Vector3().fromArray(V.p); q.y -= V.cgH; if (V.p[1] < 5) { const f = new T.Mesh(new T.CircleGeometry(6, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0xb59c74 })); f.position.set(V.p[0], 0, V.p[2]); sc.add(f); }
    const cam = new T.PerspectiveCamera(30, 533 / 366, .05, 100), a = az * Math.PI / 180, e = V.heading ? V.heading() : 0; cam.position.set(q.x + Math.sin(e + a) * d, q.y + h, q.z - Math.cos(e + a) * d); cam.lookAt(q.x, q.y + (kind === "face" ? 1.62 : 1.02), q.z);
    const X = i % 3 * 533, Y = (2 - Math.floor(i / 3)) * 366; r.setViewport(X, Y, 533, 366); r.setScissor(X, Y, 533, 366); r.render(sc, cam); tris = Math.max(tris, r.info.render.triangles);
  }
  return "triangles " + tris;
}, !!process.env.LOW));
await p.screenshot({ path: process.argv[2] || "ranger.png" }); await b.close(); s.close(); process.exit();
