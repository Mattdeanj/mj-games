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

// Rig Hero: the driving game, a standalone page that borrows Mud, Steel & Glory's art from next door. It gets a tab
// in the other two games' switcher, and its online convoy talks to the rooms function (api/rig.ts) on this same site.
const rhSrc = path.join(repo, "client/games/rig-hero"), rhOut = path.join(out, "client/games/rig-hero");
for (const part of ["index.html", "manifest.webmanifest", "css", "js", "vendor", "textures", "models", "data", "icons", "art"]) fs.cpSync(path.join(rhSrc, part), path.join(rhOut, part), { recursive: true });
edit("client/games/rig-hero/index.html", (t) => {
  t = swap(t, '<link rel="manifest"', '<meta name="rh-server" content="/api/rig" />\n    <link rel="manifest"', "Rig Hero manifest link");
  return swap(t, "</body>", "  " + register + "\n  </body>", "Rig Hero </body>");
});
const rigTab = (t, href, what) => {
  const m = t.match(/^(\s*)<a class="mj-tab" href="[^"]*"[^>]*>Mud, Steel &amp; Glory<\/a>$/m);
  if (!m) throw new Error("vercel-build: couldn't find the game tabs in " + what);
  return t.replace(m[0], m[0] + "\n" + m[1] + '<a class="mj-tab" href="' + href + '">Rig Hero</a>');
};
edit("index.html", (t) => rigTab(t, "client/games/rig-hero/", "Naval Warfare"));
edit("client/games/mud-steel-glory/index.html", (t) => rigTab(t, "../rig-hero/", "Mud, Steel & Glory"));
// Rig Hero's trails and rig models are big (over 100 MB together): the worker does not fetch them up front. It keeps
// each one the first time a player loads it, so a trail already driven still opens with no connection.
const tooBigToPrefetch = (f) => /^\/client\/games\/rig-hero\/(data|models)\//.test(f) && !/\/data\/(catalog|index)\.json$/.test(f);

// Every file, for the worker to keep (iOS reads launch screens itself, once).
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d).sort()) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p); else files.push("/" + path.relative(out, p).split(path.sep).join("/"));
  }
})(out);
const keep = files.filter((f) => !f.startsWith("/client/assets/app-icon/splash/") && !tooBigToPrefetch(f));
const hash = crypto.createHash("sha1");
for (const f of files) if (!f.startsWith("/client/assets/app-icon/splash/")) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const version = hash.digest("hex").slice(0, 12);

fs.writeFileSync(path.join(out, "offline-sw.js"), `/* MJ Games offline worker (tools/vercel-build.mjs). Keeps the games on the device. */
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
// Rig Hero's trails, rig models and libraries: large, and they only change with a deploy. Saved copy first; a
// first load goes to the network with no time limit and is kept.
const isBig = (p) => /^\\/client\\/games\\/rig-hero\\/(data|models|textures|vendor)\\//.test(p);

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
    if (isBig(cacheKey)) {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') cache.put(cacheKey, response.clone());
      return response;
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
