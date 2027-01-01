// The site's offline worker (tools/offline-worker.js): an update shows the first time a page is opened after it, only what
// changed is downloaded, and it all opens with no connection. On a small made-up site.
//   node tests/e2e/offline-update.mjs        ("Offline update check passed.")
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { writeOfflineWorker } from "../../tools/offline-worker.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;

const site = fs.mkdtempSync(path.join(os.tmpdir(), "offline-update-"));
const write = (f, text) => { const p = path.join(site, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const build = () => writeOfflineWorker(site, { later: (f) => f.startsWith("/game/models/") });
write("index.html", "<title>home</title>");
write("game/index.html", "<title>game</title><script>navigator.serviceWorker.register('/offline-sw.js', { scope: '/' }); const fill = () => navigator.serviceWorker.ready.then((r) => r.active.postMessage('fill')); navigator.serviceWorker.addEventListener('controllerchange', fill); fill()</script>");
write("game/code.js", "code 1"); write("game/truck.webp", "picture 1"); write("game/models/truck.glb", "truck 1"); write("game/models/other.glb", "other 1");
build();

let online = true, slow = 0, asked = [], stale = {};
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
const server = http.createServer((q, r) => {
  if (!online) { r.destroy(); return; }
  const f = q.url.split("?")[0].replace(/\/$/, "/index.html"), p = path.join(site, f);
  if (f.startsWith("/api/")) { r.writeHead(200); r.end("live " + Date.now()); return; }
  if (!fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  if (slow && f === "/offline-files.json" && !q.slept) { q.slept = true; setTimeout(() => server.emit("request", q, r), slow); return; }
  asked.push(f); r.writeHead(200, { "content-type": TYPE[path.extname(p)] || "application/octet-stream", "cache-control": "no-store" }); r.end(stale[f] ?? fs.readFileSync(p));
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), context = await browser.newContext();
const FILES = ["code.js", "truck.webp", "models/truck.glb", "models/other.glb"];
async function open(settle = false) {
  asked = [];
  const page = await context.newPage();
  await page.goto("http://localhost:" + server.address().port + "/game/");
  // (until the newest worker has taken over the page: what a page loads before that is not saved)
  if (settle) await page.evaluate(async () => { const sw = navigator.serviceWorker; for (let i = 0; i < 200; i++) { const r = await sw.getRegistration(); if (r && r.active?.state === "activated" && !r.installing && !r.waiting && sw.controller) return; await new Promise((ok) => setTimeout(ok, 100)); } throw new Error("the offline worker did not take over"); });
  const got = await page.evaluate(async (names) => Promise.all(names.map(async (n) => (await fetch(n)).text())), FILES);
  const from = asked.slice();
  await page.waitForTimeout(settle ? 600 : 0);
  return { page, got, from };
}
try {
  const now = ["code 1", "picture 1", "truck 1", "other 1"];
  assert.deepEqual((await open(true)).got, now); console.log("ok   first visit");
  let v = await open(true); assert.deepEqual(v.got, now); assert.ok(!v.from.some((f) => /code|truck|other/.test(f)), "asked again for " + v.from); console.log("ok   a second visit downloads none of it again");

  write("game/code.js", "code 2"); write("game/truck.webp", "picture 2"); write("game/models/truck.glb", "truck 2"); build();
  v = await open(); now.splice(0, 3, "code 2", "picture 2", "truck 2");
  assert.deepEqual(v.got, now); assert.ok(!v.from.some((f) => f.includes("other")), "an unchanged model was downloaded again"); console.log("ok   an update shows the first time the page is opened, and only what changed is downloaded");
  await open(true);

  online = false; v = await open(); assert.deepEqual(v.got, now); console.log("ok   no connection: the same files, saved");
  online = true; const a = await v.page.evaluate(async () => (await fetch("/api/x")).text()); assert.match(a, /^live/); console.log("ok   the online rooms are never answered from the saved files");
  // The list is new but a file still comes as it was (a copy from just before the update): it must not be kept as the new one.
  await open(true); write("game/code.js", "code 3"); write("game/models/truck.glb", "truck 3"); build(); stale = { "/game/code.js": "code 2", "/game/models/truck.glb": "truck 2" };
  await open(true); stale = {}; now.splice(0, 1, "code 3"); now.splice(2, 1, "truck 3");
  v = await open(); assert.deepEqual(v.got, now, "a stale copy was kept under the new fingerprint"); console.log("ok   a stale copy of a changed file is not kept as the new one");

  // A page asks for one file by name ("Play offline" in Rig Hero). And a file saved ahead of time that an update has changed: until the new one
  // is here the older one stays, so it still opens with no connection; then only the new one is kept.
  {
    write("game/models/trip.glb", "trip 1"); build(); const save = (page, f) => page.evaluate((f) => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); navigator.serviceWorker.controller.postMessage({ save: f }, [c.port2]); }), f), text = (page) => page.evaluate(async () => (await fetch("models/trip.glb")).text()), prints = (page) => page.evaluate(async () => (await (await caches.open("mj-files")).keys()).filter((r) => r.url.includes("trip.glb")).length);
    let { page } = await open(true); assert.equal(await save(page, "/game/models/trip.glb"), "saved"); assert.equal(await save(page, "/game/nothing.glb"), "gone"); await page.close();
    write("game/models/trip.glb", "trip 2"); build(); ({ page } = await open(true)); await page.waitForTimeout(600); assert.equal(await prints(page), 1); online = false; server.closeAllConnections(); assert.equal(await text(page), "trip 1"); assert.equal(await save(page, "/game/models/trip.glb"), "failed"); await page.close();
    online = true; ({ page } = await open(true)); assert.equal(await save(page, "/game/models/trip.glb"), "saved"); assert.equal(await text(page), "trip 2"); await page.close(); ({ page } = await open(true)); await page.waitForTimeout(600); assert.equal(await prints(page), 1); await page.close(); console.log("ok   one file asked for by name; an older copy stays until the new one is here");
  }
  // A phone that still has the first worker (before 2026-12-26), which answered from a whole saved copy of its version.
  await context.close();      // its open pages would ask for files too
  const RH = "client/games/rig-hero/", second = await browser.newContext(), at = "http://localhost:" + server.address().port + "/" + RH;
  write(RH + "index.html", fs.readFileSync(path.join(site, "game/index.html"), "utf8")); write(RH + "models/truck.glb", "old truck"); write(RH + "data/trail.bin", "trail"); build();
  write("offline-sw.js", `const C = 'mj-offline-1'; self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
    self.addEventListener('fetch', (e) => { const p = new URL(e.request.url).pathname; if (/models|data/.test(p)) e.respondWith((async () => { const c = await caches.open(C), hit = await c.match(p); if (hit) return hit; const r = await fetch(e.request); await c.put(p, r.clone()); return r; })()); });`);
  const visit = async () => { const page = await second.newPage(); page.loads = 0; page.on("load", () => page.loads++); await page.goto(at); return page; };
  const read = (page, f) => page.evaluate(async (n) => (await fetch(n)).text(), f);
  let page = await visit(); await page.evaluate(async () => { while (!navigator.serviceWorker.controller) await new Promise((ok) => setTimeout(ok, 50)); });
  assert.equal(await read(page, "models/truck.glb"), "old truck"); await read(page, "data/trail.bin"); await page.close();
  write(RH + "models/truck.glb", "new truck"); build(); asked = [];
  page = await visit(); for (let i = 0; i < 50 && page.loads < 2; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(1500); assert.equal(page.loads, 2, "the page is opened again once, not " + page.loads);
  assert.equal(await read(page, "models/truck.glb"), "new truck"); assert.equal(await read(page, "data/trail.bin"), "trail");
  assert.ok(!asked.some((f) => f.includes("trail.bin")), "a saved trail was downloaded again");
  assert.deepEqual(await page.evaluate(() => caches.keys()), ["mj-files"]); console.log("ok   from the first worker: new files within the first opening, saved trails kept");
  await page.reload(); await page.waitForTimeout(800); assert.equal(page.loads, 3, "it keeps opening itself again");
  // The same phone, but the game is shut before the new worker has saved anything, and then there is no connection:
  // what the first worker saved still opens.
  {
    await second.close(); const third = await browser.newContext(), open3 = async (quiet) => { const p3 = await third.newPage(); if (quiet) await p3.addInitScript(() => Object.defineProperty(navigator.serviceWorker, "ready", { get: () => new Promise(() => {}) })); await p3.goto(at); return p3; };
    write(RH + "models/truck.glb", "old truck"); const made = fs.readFileSync(path.join(site, "offline-sw.js"), "utf8");
    write("offline-sw.js", `const C = 'mj-offline-1'; self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
      self.addEventListener('fetch', (e) => { const u = new URL(e.request.url), p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname; if (/rig-hero/.test(p)) e.respondWith((async () => { const c = await caches.open(C), hit = await c.match(p); if (hit) return hit; const r = await fetch(e.request); await c.put(p, r.clone()); return r; })()); });`);
    let p3 = await open3(); await p3.evaluate(async () => { while (!navigator.serviceWorker.controller) await new Promise((ok) => setTimeout(ok, 50)); }); await read(p3, "models/truck.glb"); await read(p3, "data/trail.bin"); await p3.close(); p3 = await open3(); await p3.close();      // (and once more, so the page itself is among what it saved)
    write("offline-sw.js", made + "\n// again"); p3 = await open3(true); await p3.waitForTimeout(2500); assert.ok((await p3.evaluate(() => caches.keys())).includes("mj-offline-1")); await p3.close();
    online = false; p3 = await open3(true); assert.equal(await read(p3, "data/trail.bin"), "trail"); assert.equal(await read(p3, "models/truck.glb"), "old truck");
    online = true; console.log("ok   from the first worker, shut before anything was saved, then no connection: its saved files still open");
  }
  // An update does away with a script (Rig Hero's ninety became one) and the list is slow, so the page goes by its old one, and the phone
  // never saved that script: the page can't start, and is opened again by the new list. Once with the worker from before this
  // was thought of in charge, once with this one.
  for (const before of [true, false]) {
    const fourth = await browser.newContext(), S = "http://localhost:" + server.address().port + "/client/games/rig-hero/start/", part = "client/games/rig-hero/start/part" + before + ".js";
    write("client/games/rig-hero/start/index.html", fs.readFileSync(path.join(site, "game/index.html"), "utf8") + '<script type="module" src="main.js"></script>'); write("client/games/rig-hero/start/main.js", 'import "./part' + before + '.js"; window.started = "old";'); write(part, "export {};"); build();
    if (before) write("offline-sw.js", fs.readFileSync(path.join(site, "offline-sw.js"), "utf8").replace("request.destination === 'script'", "false").replace("if (!stuck && !first) return;", "return;"));
    let p4 = await fourth.newPage(); await p4.goto(S); await p4.evaluate(async () => { while (!navigator.serviceWorker.controller) await new Promise((ok) => setTimeout(ok, 50)); }); await p4.reload(); await p4.waitForTimeout(1500);
    assert.equal(await p4.evaluate(async (n) => { const c = await caches.open("mj-files"); let k = 0; for (const r of await c.keys()) if (r.url.includes(n)) { await c.delete(r); k++; } return k; }, part), 1); await p4.close();
    write("client/games/rig-hero/start/main.js", 'window.started = "new";'); fs.rmSync(path.join(site, part)); build(); slow = 3000;
    p4 = await fourth.newPage(); let loads = 0; p4.on("load", () => loads++); await p4.goto(S); await p4.waitForFunction(() => window.started === "new", null, { timeout: 15000 }); await p4.waitForTimeout(4000);
    assert.equal(await p4.evaluate(() => window.started), "new"); assert.ok(loads <= 3, "opened " + loads + " times"); slow = 0; await fourth.close();
    console.log("ok   a script the update did away with, never saved, on a slow signal" + (before ? ", from the worker before" : "") + ": opened again by the new list");
  }
  console.log("Offline update check passed.");
} finally { await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(site, { recursive: true, force: true }); }
