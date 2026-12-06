/* Mud, Steel & Glory offline worker (scope: this folder). Keeps the page, scripts and art so solo
   and pass & play games run without signal. Code is network-first (so updates arrive), art is
   cache-first. Online play (socket.io) is never cached. Generated from sw.src.js by
   `node tools/msg-offline.mjs`; do not edit sw.js by hand. */
const VERSION = "__VERSION__";
const FILES = __FILES__;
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
