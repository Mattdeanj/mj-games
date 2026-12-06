/* Mud, Steel & Glory offline worker (scope: this folder). Keeps the page, scripts and art so solo
   and pass & play games run without signal. Code is network-first (so updates arrive), art is
   cache-first. Online play (socket.io) is never cached. Generated from sw.src.js by
   `node tools/msg-offline.mjs`; do not edit sw.js by hand. */
const VERSION = "31f60cd5a4dd";
const FILES = ["./","./assets/gear/40s-with-a-lift.webp","./assets/gear/air-lockers.webp","./assets/gear/beadlock-wheels.webp","./assets/gear/coilovers.webp","./assets/gear/drone-survey.webp","./assets/gear/gas-cans.webp","./assets/gear/limited-slip-differential.webp","./assets/gear/mud-tires.webp","./assets/gear/portal-axels.webp","./assets/gear/re-gear-kit.webp","./assets/gear/roll-cage.webp","./assets/gear/rooftop-tent.webp","./assets/gear/shovel.webp","./assets/gear/skid-plates.webp","./assets/gear/snorkel.webp","./assets/gear/spare-tire.webp","./assets/gear/spotter.webp","./assets/gear/studded-tires.webp","./assets/gear/tow-strap.webp","./assets/gear/traction-boards.webp","./assets/gear/v8-swap.webp","./assets/gear/winch.webp","./assets/gear/zip-ties.webp","./assets/icon.svg","./assets/rigs/chevy-k5.webp","./assets/rigs/cybertruck.webp","./assets/rigs/defender-classic.webp","./assets/rigs/defender-new.webp","./assets/rigs/ford-bronco.webp","./assets/rigs/gmc-hummer-ev.webp","./assets/rigs/humvee.webp","./assets/rigs/jeep-wrangler-jl.webp","./assets/rigs/lexus-gx.webp","./assets/rigs/mercedes-g-class.webp","./assets/rigs/rivian-r1t.webp","./assets/rigs/suzuki-jimny.webp","./assets/rigs/toyota-fj40.webp","./assets/rigs/toyota-older.webp","./assets/rigs/toyota-trd-pro.webp","./assets/rigs/willys-mb.webp","./css/app.css","./js/ai.js","./js/badges.js","./js/dashboard.js","./js/data.js","./js/engine.js","./js/hand.js","./js/map.js","./js/online.js","./js/tray.js","./js/ui.js"];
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
