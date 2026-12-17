/* Mud, Steel & Glory offline worker (scope: this folder). Keeps the page, scripts and art so solo
   and pass & play games run without signal. Code is network-first (so updates arrive), art is
   cache-first. Online play (socket.io) is never cached. Generated from sw.src.js by
   `node tools/msg-offline.mjs`; do not edit sw.js by hand. */
const VERSION = "e355217dc805";
const FILES = ["./","./assets/app/icon-180.png","./assets/app/icon-192.png","./assets/app/icon-512.png","./assets/app/icon-maskable-512.png","./assets/app/icon-maskable.svg","./assets/app/icon.svg","./assets/app/manifest.webmanifest","./assets/atlas.webp","./assets/gear/40s-with-a-lift.svg","./assets/gear/40s-with-a-lift.webp","./assets/gear/air-lockers.svg","./assets/gear/air-lockers.webp","./assets/gear/beadlock-wheels.svg","./assets/gear/beadlock-wheels.webp","./assets/gear/coilovers.svg","./assets/gear/coilovers.webp","./assets/gear/drone-survey.svg","./assets/gear/drone-survey.webp","./assets/gear/gas-cans.svg","./assets/gear/gas-cans.webp","./assets/gear/limited-slip-differential.svg","./assets/gear/limited-slip-differential.webp","./assets/gear/mud-tires.svg","./assets/gear/mud-tires.webp","./assets/gear/portal-axels.svg","./assets/gear/portal-axels.webp","./assets/gear/prints/40s-with-a-lift.webp","./assets/gear/prints/air-lockers.webp","./assets/gear/prints/beadlock-wheels.webp","./assets/gear/prints/coilovers.webp","./assets/gear/prints/drone-survey.webp","./assets/gear/prints/gas-cans.webp","./assets/gear/prints/limited-slip-differential.webp","./assets/gear/prints/mud-tires.webp","./assets/gear/prints/portal-axels.webp","./assets/gear/prints/re-gear-kit.webp","./assets/gear/prints/roll-cage.webp","./assets/gear/prints/rooftop-tent.webp","./assets/gear/prints/shovel.webp","./assets/gear/prints/skid-plates.webp","./assets/gear/prints/snorkel.webp","./assets/gear/prints/spare-tire.webp","./assets/gear/prints/spotter.webp","./assets/gear/prints/studded-tires.webp","./assets/gear/prints/tow-strap.webp","./assets/gear/prints/traction-boards.webp","./assets/gear/prints/v8-swap.webp","./assets/gear/prints/winch.webp","./assets/gear/prints/zip-ties.webp","./assets/gear/re-gear-kit.svg","./assets/gear/re-gear-kit.webp","./assets/gear/roll-cage.svg","./assets/gear/roll-cage.webp","./assets/gear/rooftop-tent.svg","./assets/gear/rooftop-tent.webp","./assets/gear/shovel.svg","./assets/gear/shovel.webp","./assets/gear/skid-plates.svg","./assets/gear/skid-plates.webp","./assets/gear/snorkel.svg","./assets/gear/snorkel.webp","./assets/gear/spare-tire.svg","./assets/gear/spare-tire.webp","./assets/gear/spotter.svg","./assets/gear/spotter.webp","./assets/gear/studded-tires.svg","./assets/gear/studded-tires.webp","./assets/gear/tow-strap.svg","./assets/gear/tow-strap.webp","./assets/gear/traction-boards.svg","./assets/gear/traction-boards.webp","./assets/gear/v8-swap.svg","./assets/gear/v8-swap.webp","./assets/gear/winch.svg","./assets/gear/winch.webp","./assets/gear/zip-ties.svg","./assets/gear/zip-ties.webp","./assets/icon.svg","./assets/rigs/bronco-raptor.webp","./assets/rigs/chevy-k5-print.webp","./assets/rigs/chevy-k5.svg","./assets/rigs/chevy-k5.webp","./assets/rigs/cybertruck-print.webp","./assets/rigs/cybertruck.svg","./assets/rigs/cybertruck.webp","./assets/rigs/defender-classic-print.webp","./assets/rigs/defender-classic.svg","./assets/rigs/defender-classic.webp","./assets/rigs/defender-new-print.webp","./assets/rigs/defender-new.svg","./assets/rigs/defender-new.webp","./assets/rigs/ford-bronco.svg","./assets/rigs/ford-bronco.webp","./assets/rigs/gmc-hummer-ev-print.webp","./assets/rigs/gmc-hummer-ev.svg","./assets/rigs/gmc-hummer-ev.webp","./assets/rigs/humvee-print.webp","./assets/rigs/humvee.svg","./assets/rigs/humvee.webp","./assets/rigs/jeep-wrangler-jl.svg","./assets/rigs/jeep-wrangler-jl.webp","./assets/rigs/lexus-gx-print.webp","./assets/rigs/lexus-gx.svg","./assets/rigs/lexus-gx.webp","./assets/rigs/mercedes-g-class-print.webp","./assets/rigs/mercedes-g-class.svg","./assets/rigs/mercedes-g-class.webp","./assets/rigs/rivian-r1t-print.webp","./assets/rigs/rivian-r1t.svg","./assets/rigs/rivian-r1t.webp","./assets/rigs/suzuki-jimny-print.webp","./assets/rigs/suzuki-jimny.svg","./assets/rigs/suzuki-jimny.webp","./assets/rigs/toyota-fj40-print.webp","./assets/rigs/toyota-fj40.svg","./assets/rigs/toyota-fj40.webp","./assets/rigs/toyota-older-print.webp","./assets/rigs/toyota-older.svg","./assets/rigs/toyota-older.webp","./assets/rigs/toyota-trd-pro-print.webp","./assets/rigs/toyota-trd-pro.svg","./assets/rigs/toyota-trd-pro.webp","./assets/rigs/willys-mb-print.webp","./assets/rigs/willys-mb.svg","./assets/rigs/willys-mb.webp","./assets/rigs/wrangler-392.webp","./assets/trails/t1.webp","./assets/trails/t10.webp","./assets/trails/t11.webp","./assets/trails/t12.webp","./assets/trails/t13.webp","./assets/trails/t14.webp","./assets/trails/t15.webp","./assets/trails/t16.webp","./assets/trails/t17.webp","./assets/trails/t18.webp","./assets/trails/t19.webp","./assets/trails/t2.webp","./assets/trails/t20.webp","./assets/trails/t21.webp","./assets/trails/t22.webp","./assets/trails/t23.webp","./assets/trails/t24.webp","./assets/trails/t25.webp","./assets/trails/t26.webp","./assets/trails/t27.webp","./assets/trails/t28.webp","./assets/trails/t29.webp","./assets/trails/t3.webp","./assets/trails/t30.webp","./assets/trails/t31.webp","./assets/trails/t32.webp","./assets/trails/t33.webp","./assets/trails/t34.webp","./assets/trails/t35.webp","./assets/trails/t36.webp","./assets/trails/t37.webp","./assets/trails/t38.webp","./assets/trails/t39.webp","./assets/trails/t4.webp","./assets/trails/t40.webp","./assets/trails/t5.webp","./assets/trails/t6.webp","./assets/trails/t7.webp","./assets/trails/t8.webp","./assets/trails/t9.webp","./css/app.css","./css/atlas.css","./css/passport.css","./css/stage4.css","./js/advisor.js","./js/ai.js","./js/badges.js","./js/dashboard.js","./js/data.js","./js/dice-motion.js","./js/engine.js","./js/gearart.js","./js/hand.js","./js/map.js","./js/neighbors.js","./js/online.js","./js/rigs.js","./js/trail-motion.js","./js/tray.js","./js/ui.js"];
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

// "Your turn" reminders from the MJ Games push service (shared with Naval Warfare). The server's url
// is relative to the site root (e.g. client/games/mud-steel-glory/?room=ABCD, or ?room=X for Naval Warfare).
function siteRoot() { const sc = self.registration.scope, i = sc.indexOf("/client/"); return i >= 0 ? sc.slice(0, i + 1) : new URL("../../../", sc).href; }
self.addEventListener("push", (event) => {
  let m = { title: "Mud, Steel & Glory", body: "It's your turn." };
  try { if (event.data) m = Object.assign(m, event.data.json()); } catch (e) { /* plain text: keep the default */ }
  event.waitUntil(self.registration.showNotification(m.title, {
    body: m.body, tag: m.tag || "msg-turn", renotify: true,
    icon: new URL("assets/app/icon-192.png", self.registration.scope).href,
    data: { url: m.url || "" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "client/games/mud-steel-glory/", siteRoot()).href;
  const isMsg = (u) => u.includes("/games/mud-steel-glory/");
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = wins.find((c) => c.url.startsWith(siteRoot()) && isMsg(c.url) === isMsg(target));
    if (open) { await open.focus(); open.postMessage({ type: "open-room", url: target }); return; }
    await self.clients.openWindow(target);
  })());
});
