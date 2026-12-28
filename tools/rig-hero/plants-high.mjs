// Step 2 of plants-high.py: photographs the branches it cut out, straight on and without light. For each picture two PNGs:
// N-c.png (colour, and the outline in alpha) and N-n.png (which way the leaves face, seen from the camera).
//   node tools/rig-hero/plants-high.mjs MODELS WORK [SIZE=1024]
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"); const { chromium } = pw.default || pw;
const [models, work, size = "1024"] = process.argv.slice(2), game = fileURLToPath(new URL("../../client/games/rig-hero/", import.meta.url));
const roots = { m: models + "/", w: work + "/", v: game + "vendor/" };
const server = createServer((q, r) => {
  const [, k, ...rest] = decodeURIComponent(q.url).split("/"), f = roots[k] && !rest.includes("..") && roots[k] + rest.join("/");
  if (q.url === "/") { r.setHeader("content-type", "text/html"); return r.end("<!doctype html>"); }
  if (!f || !existsSync(f)) { r.statusCode = 404; return r.end(); }
  if (f.endsWith(".js")) r.setHeader("content-type", "text/javascript"); createReadStream(f).pipe(r);
}).listen(0);
await new Promise(ok => server.once("listening", ok));
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage(); page.on("pageerror", e => console.log(e.message)); page.on("console", m => m.type() === "error" && console.log(m.text()));
await page.goto(`http://localhost:${server.address().port}/`);
const cells = JSON.parse(readFileSync(work + "/cells.json"));
for (const [id, cell] of Object.entries(cells)) {
  const out = await page.evaluate(async ({ cell, size }) => {
    const THREE = await import("/v/three.module.min.js");
    const big = size * 2, renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    renderer.setSize(big, big); renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const { lo, hi } = cell, cam = new THREE.OrthographicCamera(lo[0], hi[0], hi[1], lo[1], 0, 200); cam.position.z = 100;
    const scene = new THREE.Scene(), mats = [], load = async f => { const t = await new THREE.TextureLoader().loadAsync("/m/" + f); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    for (const l of cell.layers) {
      const v = new Float32Array(await (await fetch(`/w/${l.file}.v`)).arrayBuffer()), i = new Uint32Array(await (await fetch(`/w/${l.file}.i`)).arrayBuffer());
      const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(v, 8);
      g.setAttribute("position", new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute("normal", new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute("uv", new THREE.InterleavedBufferAttribute(b, 2, 6)); g.setIndex(new THREE.BufferAttribute(i, 1));
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { d: { value: await load(l.diff) }, a: { value: l.alpha ? await load(l.alpha) : null }, n: { value: await load(l.normal) }, hasA: { value: l.alpha ? 1 : 0 }, face: { value: 0 } },
        vertexShader: "varying vec2 u; varying vec3 N, P; void main() { u = uv; N = normal; P = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `varying vec2 u; varying vec3 N, P; uniform sampler2D d, a, n; uniform float hasA, face;
          void main() { if (hasA > 0.5 && texture2D(a, u).r < 0.4) discard; if (face < 0.5) { gl_FragColor = vec4(texture2D(d, u).rgb, 1.0); return; }
            vec3 g = normalize(N), dp = dFdx(P), dq = dFdy(P); vec2 du = dFdx(u), dv = dFdy(u); vec3 T = dp * dv.y - dq * du.y; T = normalize(T - g * dot(T, g) + 1e-6); vec3 t = texture2D(n, u).xyz * 2.0 - 1.0;
            vec3 w = normalize(T * t.x + cross(g, T) * t.y + g * t.z); if (w.z < 0.0) w = -w; gl_FragColor = vec4(w * 0.5 + 0.5, 1.0); }` });
      mats.push(m); scene.add(new THREE.Mesh(g, m));
    }
    const shots = [];
    for (const f of [0, 1]) {
      for (const m of mats) m.uniforms.face.value = f; renderer.render(scene, cam);
      const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(renderer.domElement, 0, 0, size, size); shots.push(c.toDataURL("image/png"));
    }
    renderer.dispose(); renderer.forceContextLoss(); return shots;
  }, { cell, size: +size });
  out.forEach((u, i) => writeFileSync(`${work}/${id}-${"cn"[i]}.png`, Buffer.from(u.split(",")[1], "base64"))); console.log("picture", id);
}
await browser.close(); server.close();
