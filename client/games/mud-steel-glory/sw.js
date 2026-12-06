/* Mud, Steel & Glory offline worker (scope: this folder). Keeps the page, scripts and art so solo
   and pass & play games run without signal. Code is network-first (so updates arrive), art is
   cache-first. Online play (socket.io) is never cached. Generated from sw.src.js by
   `node tools/msg-offline.mjs`; do not edit sw.js by hand. */
const VERSION = "a3d50557d92a";
const FILES = ["./","./assets/app/icon-180.png","./assets/app/icon-192.png","./assets/app/icon-512.png","./assets/app/icon-maskable-512.png","./assets/app/icon-maskable.svg","./assets/app/icon.svg","./assets/app/manifest.webmanifest","./assets/gear/40s-with-a-lift.svg","./assets/gear/air-lockers.svg","./assets/gear/beadlock-wheels.svg","./assets/gear/coilovers.svg","./assets/gear/drone-survey.svg","./assets/gear/gas-cans.svg","./assets/gear/limited-slip-differential.svg","./assets/gear/mud-tires.svg","./assets/gear/portal-axels.svg","./assets/gear/re-gear-kit.svg","./assets/gear/roll-cage.svg","./assets/gear/rooftop-tent.svg","./assets/gear/shovel.svg","./assets/gear/skid-plates.svg","./assets/gear/snorkel.svg","./assets/gear/spare-tire.svg","./assets/gear/spotter.svg","./assets/gear/studded-tires.svg","./assets/gear/tow-strap.svg","./assets/gear/traction-boards.svg","./assets/gear/v8-swap.svg","./assets/gear/winch.svg","./assets/gear/zip-ties.svg","./assets/icon.svg","./assets/rigs/chevy-k5.svg","./assets/rigs/cybertruck.svg","./assets/rigs/defender-classic.svg","./assets/rigs/defender-new.svg","./assets/rigs/ford-bronco.svg","./assets/rigs/gmc-hummer-ev.svg","./assets/rigs/humvee.svg","./assets/rigs/jeep-wrangler-jl.svg","./assets/rigs/lexus-gx.svg","./assets/rigs/mercedes-g-class.svg","./assets/rigs/rivian-r1t.svg","./assets/rigs/suzuki-jimny.svg","./assets/rigs/toyota-fj40.svg","./assets/rigs/toyota-older.svg","./assets/rigs/toyota-trd-pro.svg","./assets/rigs/willys-mb.svg","./css/app.css","./js/ai.js","./js/badges.js","./js/dashboard.js","./js/data.js","./js/engine.js","./js/gearart.js","./js/hand.js","./js/map.js","./js/online.js","./js/rigs.js","./js/tray.js","./js/ui.js"];
const CACHE = "msg-offline-" + VERSION;
const TIMEOUT = 3000;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (f) => { try { const r = await fetch(f, { cache: "reload" }); if (r.ok) await cache.put(f, r); } catch (e) { /* later */ } }));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("msg-offline-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes("/socket.io/")) return;
  const scope = new URL("./", self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope)) return;
  const isArt = /\.(webp|png|svg)$/.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.pathname.endsWith("/") ? url.pathname : url.pathname; // ignore ?room= etc.
    if (isArt) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    try {
      const res = await Promise.race([fetch(req), timeout(TIMEOUT)]);
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    } catch (e) {
      const hit = await cache.match(key) || (url.pathname.endsWith("/") ? await cache.match(scope) : null);
      if (hit) return hit;
      throw e;
    }
  })());
});
