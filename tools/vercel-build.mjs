// Build the MJ Games static site for Vercel (vercel.json runs this).
// Starts from the offline copy (tools/artifact-build.mjs: both games, vs computer and pass & play,
// no server) and turns it into an installable site that plays with no connection, as the old server did:
//   - home-screen install: the web app manifest, icons and iPhone launch screens come back;
//   - offline play: a service worker (offline-sw.js) keeps every file of both games on the device,
//     refreshed on each deploy. It prefers the network when online, so new versions show up.
// Usage: node tools/vercel-build.mjs [outDir]   (default vercel-site)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(repo, process.argv[2] || "vercel-site");
execFileSync(process.execPath, [path.join(repo, "tools/artifact-build.mjs"), out], { stdio: "inherit" });
fs.rmSync(out + "-files.json", { force: true });

function edit(rel, fn) {
  const file = path.join(out, rel);
  const before = fs.readFileSync(file, "utf8");
  const after = fn(before);
  if (after === before) throw new Error("vercel-build: nothing changed in " + rel);
  fs.writeFileSync(file, after);
}
function swap(text, from, to, what) {
  if (!text.includes(from)) throw new Error("vercel-build: couldn't find " + what);
  return text.replace(from, to);
}

// Home-screen icons and launch screens (the offline copy leaves them out).
fs.cpSync(path.join(repo, "client/assets/app-icon"), path.join(out, "client/assets/app-icon"), { recursive: true });

const register = `<script>
      if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.register(new URL('/offline-sw.js', location.href), { scope: '/' })
          .catch((error) => console.warn('Offline play unavailable:', error));
      }
    </script>`;

// Naval Warfare page: put back the manifest and apple-touch links, and word it as a site.
const srcHead = fs.readFileSync(path.join(repo, "client/src/index.html"), "utf8");
const iconLinks = srcHead.match(/^\s*<link rel="(?:apple-touch-icon|apple-touch-startup-image|manifest)"[^>]*>$/gm) || [];
if (!iconLinks.length) throw new Error("vercel-build: no icon links in client/src/index.html");
edit("index.html", (t) => {
  t = swap(t, "<title>MJ Games (offline copy)</title>", "<title>MJ Games</title>", "title");
  t = t.replace(/\s*<meta name="claude:search"[^>]*>/, "");
  t = swap(t, '<meta name="theme-color"', iconLinks.map((l) => l.trim().replaceAll("__APP_BASE_PATH__", ".")).join("\n    ") + '\n    <meta name="theme-color"', "theme-color meta");
  t = t.replace("<p>Offline copy: play against the computer or pass and play. Sign-in and online games are on the live site.</p>",
    "<p>Play against the computer or pass and play. Works with no connection once opened.</p>");
  t = t.replace('<p class="offline-copy-note">Offline copy: computer and pass &amp; play only. Online rooms, sign-in and turn reminders need the live site.</p>',
    '<p class="offline-copy-note">Computer and pass &amp; play. Plays offline once opened.</p>');
  return swap(t, "</body>", "  " + register + "\n  </body>", "Naval Warfare </body>");
});
edit("client/games/mud-steel-glory/index.html", (t) => swap(t, "</body>", "  " + register + "\n  </body>", "Mud, Steel & Glory </body>"));

// Every file, for the worker to keep (iOS reads launch screens itself, once).
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d).sort()) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p); else files.push("/" + path.relative(out, p).split(path.sep).join("/"));
  }
})(out);
const keep = files.filter((f) => !f.startsWith("/client/assets/app-icon/splash/"));
const hash = crypto.createHash("sha1");
for (const f of keep) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const version = hash.digest("hex").slice(0, 12);

fs.writeFileSync(path.join(out, "offline-sw.js"), `/* MJ Games offline worker (tools/vercel-build.mjs). Keeps both games on the device. */
const VERSION = ${JSON.stringify(version)};
const PREFIX = 'mj-offline-';
const CACHE = PREFIX + VERSION;
const FILES = ${JSON.stringify(keep)};
const TIMEOUT_MS = 3500;
// "/x/" and "/x/index.html" are one page.
const key = (pathname) => (pathname.endsWith('/') ? pathname + 'index.html' : pathname);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One file failing (a flaky network) shouldn't block the rest; the fetch handler fills gaps.
    await Promise.all(FILES.map(async (file) => {
      try {
        const response = await fetch(file, { cache: 'reload' });
        if (response.ok) await cache.put(file, response);
      } catch {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

const isPicture = (p) => /\\.(png|jpe?g|webp|gif|svg|ico|woff2?|mp3|ogg|wav)$/i.test(p);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const cacheKey = key(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Pictures, sounds and fonts only change with a deploy, which refreshes the whole cache.
    if (isPicture(cacheKey)) {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    }
    // Pages, code and rules: a fresh copy when online (kept), the saved one when offline or slow.
    try {
      const response = await withTimeout(fetch(request), TIMEOUT_MS);
      if (response.ok && response.type === 'basic') cache.put(cacheKey, response.clone());
      return response;
    } catch (error) {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const home = await cache.match('/index.html');
        if (home) return home;
      }
      throw error;
    }
  })());
});
`);
console.log(`Vercel site: ${out} (${files.length} files, ${keep.length} kept offline, version ${version})`);
