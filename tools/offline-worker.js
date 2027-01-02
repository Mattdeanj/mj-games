/* MJ Games offline worker (tools/offline-worker.mjs writes the version in). Keeps the games on the device.
 *
 * The site has a list of its files with a fingerprint of each (/offline-files.json). It is read afresh each time a page
 * opens. A saved file is used only while its fingerprint is the one on the list, so a changed file shows the first time
 * the game is opened after an update, and a file that did not change is never downloaded twice. With no connection the
 * last list read is used, and with it the files saved then.
 */
const VERSION = '__VERSION__';      // a new version makes the browser install this worker again, which saves what changed
const STORE = 'mj-files', LIST = '/offline-files.json', TIMEOUT_MS = 3500, LIST_MS = 2000;      // (every opening waits for the list: on a weak signal, not for long)
// "/x/" and "/x/index.html" are one page.
const pathOf = (url) => (url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
const slot = (path, print) => path + '?print=' + print;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

// { files: { path: fingerprint }, keep: [paths to save before they are asked for] }
async function freshList() {
  const response = await fetch(LIST, { cache: 'no-store' });
  if (!response.ok) throw new Error('no file list');
  const copy = response.clone(), list = await response.json();
  await (await caches.open(STORE)).put(LIST, copy);
  return list;
}
async function savedList() {
  const hit = await (await caches.open(STORE)).match(LIST);
  return hit ? hit.json() : { files: {}, keep: [] };
}
// A copy is saved only if it is the file the list means: its fingerprint is worked out again here. A file that came from
// just before or after an update (or a stale copy from anywhere on the way) is then asked for again next time, and never
// kept under the wrong fingerprint, where nothing would replace it until the file next changed.
async function save(store, path, print, response) {
  const copy = response.clone(), sum = new Uint8Array(await crypto.subtle.digest('SHA-1', await response.arrayBuffer()));
  let hex = ''; for (let i = 0; i < 6; i++) hex += sum[i].toString(16).padStart(2, '0');
  if (hex !== print) return false;
  await store.put(slot(path, print), copy);
  return true;
}
let listNow = null, coming = Promise.resolve();      // coming: the list on its way, which is read to its end and saved for the next opening even where this one went ahead without it
const list = () => (listNow ||= withTimeout(coming = freshList(), LIST_MS).catch(savedList));
// A page opened by the list last saved (slow signal) asks for a script it never saved and the site no longer has, since an
// update took it away: it can't start. Once the list as it is now has been read, the page is opened again by that. Not for
// a file the new list still has, so it can't go round and round.
async function reopen(path, clientId) {
  const now = await freshList(); if (now.files[path]) return;
  listNow = Promise.resolve(now); const client = clientId && await self.clients.get(clientId); if (client) await client.navigate(client.url).catch(() => {});
}

// The worker takes over at once and saves files afterwards. (It used to save all 27 MB first: on a phone's connection
// the worker before it, with its older files, stayed in charge for several openings, as closing the game cut that short.)
const olderCaches = async () => (await caches.keys()).filter((name) => name.startsWith('mj-offline-'));      // the first worker's: a whole copy for each version

async function firstWorkers(path) {
  for (const name of await olderCaches()) { const hit = await (await caches.open(name)).match(path); if (hit) return hit; }
  return null;
}

// Under the worker before this one a game may be stuck opening: by its old list, on scripts saved here that want others which
// never were, and which the site has since done away with (Rig Hero's ninety became one). Whoever has them all opens as before.
// (Read from the scripts themselves: by now the old list may have been written over by the new.)
let stuck = false;
async function lacksScripts(now) {
  const store = await caches.open(STORE), keys = (await store.keys()).map((request) => new URL(request.url)).filter((url) => url.pathname.endsWith('.js')), saved = new Set(keys.map((url) => url.pathname));
  for (const url of keys) {
    if (now.files[url.pathname] === url.searchParams.get('print')) continue;
    for (const [, wants] of (await (await store.match(url.href)).text()).matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+\.js)["']/g)) { const path = new URL(wants, url).pathname; if (!now.files[path] && !saved.has(path)) return true; }
  }
  return false;
}

let upgraded = false;      // looked at before taking over: a page may ask for `fill`, which clears those copies, ahead of `activate`
self.addEventListener('install', (event) => {
  event.waitUntil((async () => { upgraded = (await olderCaches()).length > 0; stuck = await lacksScripts(await freshList()); await self.skipWaiting(); })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    // A driving game just opened under the first worker has its older models on screen: open it again, this once.
    // (Not waited for: a page opening waits for this worker to be ready.)
    // (Once for a device, noted in the store: those copies can outlast this worker's version if saving keeps being cut short,
    // and a later update must not open a game again in the middle of a drive.)
    const store = await caches.open(STORE), ONCE = '/offline-reopened';
    const first = upgraded && !(await store.match(ONCE));
    if (!stuck && !first) return;
    if (first) await store.put(ONCE, new Response('1'));
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      if (new URL(client.url).pathname.startsWith('/client/games/rig-hero/')) client.navigate(client.url).catch(() => {});
    }
  })());
});

// Save what is to be there with no connection, a few at a time so a game loading is not held up, then clear out what
// the site no longer has. Cut short, it carries on from there the next time a page opens.
let filling = Promise.resolve();
const fill = (from) => (filling = filling.then(() => fillUp(from)).catch(() => {}));      // one after another: with nothing missing it is only a look
// One file from the site into the store. Asked for twice at once (by `fill` and by the page), it comes down once.
// 'saved'; 'gone': not on the list; 'full': the device has no room; 'failed': no connection, or not the file the list means (an update on its way).
const onTheWay = new Map();
function bring(path) {
  if (!onTheWay.has(path)) onTheWay.set(path, bringOne(path).catch((e) => (e && e.name === 'QuotaExceededError' ? 'full' : 'failed')).finally(() => onTheWay.delete(path)));
  return onTheWay.get(path);
}
async function bringOne(path) {
  const print = (await list()).files[path], store = await caches.open(STORE); if (!print) return 'gone';
  if (await store.match(slot(path, print))) return 'saved';
  const response = await fetch(path, { cache: 'no-cache' });
  return response.status === 200 && (await save(store, path, print, response)) ? 'saved' : 'failed';
}
// The game that is open comes first, its page and scripts before its pictures, its sounds last: closed early, it still opens with no connection.
const turn = (path, home) => (path.startsWith(home) ? 0 : 10) + (/\.(html|js|css|json|woff2)$/.test(path) ? 0 : /\/sounds\//.test(path) ? 2 : 1);
async function fillUp(from) {
  const { files, keep } = await list(), store = await caches.open(STORE);
  const saved = new Set((await store.keys()).map((request) => { const url = new URL(request.url); return url.pathname + url.search; }));
  const missing = (path) => files[path] && !saved.has(slot(path, files[path]));
  // What the first worker saved and has not changed since, trails driven included, need not come down again.
  for (const name of await olderCaches()) {
    const old = await caches.open(name);
    for (const request of await old.keys()) {
      const path = new URL(request.url).pathname;
      if (!missing(path)) continue;
      try { if (await save(store, path, files[path], await old.match(request))) saved.add(slot(path, files[path])); } catch {}
    }
  }
  const home = from ? new URL('.', from).pathname : '/', todo = keep.filter(missing).sort((a, b) => turn(a, home) - turn(b, home)); let failed = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let path; (path = todo.shift());) {
      if ((await bring(path)) !== 'saved') failed++;
    }
  }));
  if (failed || !keep.length) return;
  for (const name of await olderCaches()) await caches.delete(name);
  // An older copy of a file the site has changed stays until the new one is here (the newest of them, if there are more): a
  // trail saved for a trip still opens if the update could not be fetched in time.
  const now = new Set(), last = new Map(), requests = await store.keys();
  for (const request of requests) { const url = new URL(request.url); if (files[url.pathname] === url.searchParams.get('print')) now.add(url.pathname); else last.set(url.pathname, request); }
  for (const request of requests) {
    const url = new URL(request.url), path = url.pathname;
    if (path === LIST || path === '/offline-reopened' || files[path] === url.searchParams.get('print')) continue;
    if (!files[path] || now.has(path) || last.get(path) !== request) await store.delete(request);
  }
}
// Each page asks for `fill` as it opens (tools/vercel-build.mjs). Rig Hero's "Play offline" asks for one file at a time, { save: path },
// and is answered on the port it sends along; a browser ends a worker that takes long over one message.
self.addEventListener('message', (event) => {
  const ask = event.data, port = event.ports[0];
  if (ask === 'fill') event.waitUntil(fill(event.source && event.source.url));
  else if (ask && ask.save && port) event.waitUntil(bring(ask.save).then((how) => port.postMessage(how)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === LIST) return;
  const path = pathOf(url);
  if (request.mode === 'navigate') { listNow = null; list(); event.waitUntil(coming.catch(() => {})); }
  event.respondWith((async () => {
    const print = (await list()).files[path], store = await caches.open(STORE);
    if (print) {
      const hit = await store.match(slot(path, print));
      if (hit) return hit;
    }
    // An older copy of it, for when the network fails or, having one, is slow.
    const older = print ? await store.match(path, { ignoreSearch: true }) : null;
    try {
      const response = await (older ? withTimeout(fetch(request), TIMEOUT_MS) : fetch(request));
      if (print && response.status === 200 && response.type === 'basic') event.waitUntil(save(store, path, print, response.clone()).catch(() => {}));
      if (print && response.status === 404 && request.destination === 'script') event.waitUntil(reopen(path, event.clientId).catch(() => {}));
      return response;
    } catch (error) {
      if (older) return older;
      // No connection, and this worker has not saved it yet: what the first worker saved is still there until `fill` has
      // been through it, so the game opens with no connection in between as it did before.
      const first = await firstWorkers(path);
      if (first) return first;
      if (request.mode === 'navigate') {
        const home = await store.match('/index.html', { ignoreSearch: true }) || await firstWorkers('/index.html');
        if (home) return home;
      }
      throw error;
    }
  })());
});
