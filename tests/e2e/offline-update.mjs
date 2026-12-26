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
write("game/index.html", "<title>game</title><script>navigator.serviceWorker.register('/offline-sw.js', { scope: '/' })</script>");
write("game/code.js", "code 1"); write("game/truck.webp", "picture 1"); write("game/models/truck.glb", "truck 1"); write("game/models/other.glb", "other 1");
build();

let online = true, asked = [], stale = {};
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
const server = http.createServer((q, r) => {
  if (!online) { r.destroy(); return; }
  const f = q.url.split("?")[0].replace(/\/$/, "/index.html"), p = path.join(site, f);
  if (f.startsWith("/api/")) { r.writeHead(200); r.end("live " + Date.now()); return; }
  if (!fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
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
  console.log("Offline update check passed.");
} finally { await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(site, { recursive: true, force: true }); }
