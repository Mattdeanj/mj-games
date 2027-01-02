// Playing with no connection (the owner, 2027-01-01: "make it so this game supports offline play on phone or desktop"). The website's offline worker
// (tools/offline-worker.js) keeps the game itself on the device from the first visit, and each place once it has been driven. This is the rest:
// every place, or the ones picked, saved ahead of time from the "Play offline" sheet in Settings. The worker does the saving, a file for each
// message, so closing the game or a dropped connection only stops it, and it goes on from there by itself the next time the game is open. What is
// saved is read from the store itself, never from a note of what was asked for. Nothing here in a copy without that worker: the built
// website says so with <meta name="rh-offline">. In the Windows app (window.rigHeroApp, desktop/rig-hero) everything is saved without being asked.
import { btn, el, menuOf, PLACES } from "./menu-parts.js";
import { groundOf } from "./net.js";

const KEPT = "rig-hero-offline", STORE = "mj-files", HERE = new URL("../", import.meta.url).pathname, NEXT = new URL("../../mud-steel-glory/assets/", import.meta.url).pathname;
const meta = () => typeof document !== "undefined" && document.querySelector('meta[name="rh-offline"]');
export const canSave = () => !!(meta() && "serviceWorker" in navigator && "caches" in window && window.isSecureContext);
export const size = n => n >= 9.95e6 ? Math.round(n / 1e6) + " MB" : Math.max(0.1, n / 1e6).toFixed(1) + " MB";
const nap = ms => new Promise(r => setTimeout(r, ms)), print = request => { const u = new URL(request.url); return u.pathname + u.search; };
const FIELDS = ["game", "rigs", "high"];      // the parts that are not places: the game itself, every rig and character, and High graphics' photos

// Which part of the game a file belongs to: one of FIELDS, a place's folder ("t34"), or null for the other games' files.
export function partOf(path) {
  if (path.startsWith(NEXT)) return "game"; if (!path.startsWith(HERE)) return null;
  const at = path.slice(HERE.length).split("/");
  return at[0] === "data" && at.length > 2 ? at[1] : at[0] === "models" || at[0] === "textures" && at[1] === "city" ? "rigs" : at[0] === "textures" && at[1] === "high" ? "high" : "game";
}

export class Offline {
  constructor(app) {
    this.app = app; this.files = null; this.have = new Set(); this.busy = false; this.note = ""; this.draw = null; this.held = false;
    let k = null; try { k = JSON.parse(localStorage.getItem(KEPT) || "null"); } catch (e) { /* private mode */ }
    this.want = k && typeof k === "object" ? { all: !!k.all, places: Array.isArray(k.places) ? k.places.filter(x => typeof x === "string") : [] } : { all: !!window.rigHeroApp, places: [] };
    addEventListener("online", () => this.go());
  }
  keep() { try { localStorage.setItem(KEPT, JSON.stringify(this.want)); } catch (e) { /* private mode: for this visit */ } }

  // ---- what there is, and what is here. The list as the site has it now; with no connection, the one saved last.
  async look() {
    const url = meta().content, store = await caches.open(STORE); let list = null;
    if (navigator.onLine !== false) { const c = new AbortController(), t = setTimeout(() => c.abort(), 4000); try { const r = await fetch(url, { cache: "no-store", signal: c.signal }); if (r.ok) list = await r.json(); } catch (e) { /* no connection */ } finally { clearTimeout(t); } }
    if (!list) { const hit = await store.match(url); list = hit ? await hit.json() : null; } if (!list) return false;
    const old = list.sizes ? null : 1e5; this.files = Object.entries(list.files).map(([path, mark], i) => ({ path, slot: path + "?print=" + mark, bytes: old || list.sizes[i], part: partOf(path) })).filter(f => f.part);
    const keys = (await store.keys()).map(print); this.have = new Set(keys); this.any = new Set(keys.map(k => k.split("?")[0])); return true;
  }
  // { all, left, files } of one part, in bytes
  sum(part) { const o = { all: 0, left: 0, files: 0 }; for (const f of this.files) if (f.part === part) { o.all += f.bytes; if (!this.have.has(f.slot)) { o.left += f.bytes; o.files++; } } return o; }
  places() { const has = new Set(this.files.map(f => f.part)); return this.app.catalog.trails.filter(t => t.built && has.has(t.id) && groundOf(t.id) === t.id); }
  // A place opens with no connection: its files and the game's are here, if need be as they were before the last update.
  async ready(id) { try { if (!this.files && !await this.look()) return true; const keys = await (await caches.open(STORE)).keys(), any = new Set(keys.map(k => new URL(k.url).pathname)), part = groundOf(id); return this.files.every(f => f.part !== part || any.has(f.path)); } catch (e) { return true; } }
  // (High's photos are only fetched on High: they are left out on a phone that is set to less)
  high() { return !!window.rigHeroApp || this.app.settings.quality === "high" || !matchMedia("(pointer: coarse)").matches; }
  parts(all = this.want.all, ids = this.want.places) { return all || ids.length ? [...FIELDS.filter(p => p !== "high" || this.high()), ...(all ? this.places().map(t => t.id) : ids)] : []; }
  todo(parts = this.parts()) { const n = new Map(parts.map((p, i) => [p, i])); return this.files.filter(f => n.has(f.part) && !this.have.has(f.slot)).sort((a, b) => n.get(a.part) - n.get(b.part)); }
  left(parts) { return this.todo(parts).reduce((n, f) => n + f.bytes, 0); }

  // ---- saving
  async save(all, ids) { this.want = { all, places: all ? [] : [...new Set([...this.want.places, ...ids])] }; this.held = false; this.keep(); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* an older browser */ } return this.go(); }
  pause() { this.held = true; this.note = ""; if (this.draw) this.draw(); }
  async drop(ids) {
    const store = await caches.open(STORE), gone = new Set(ids); this.want = { all: false, places: (this.want.all ? this.places().map(t => t.id) : this.want.places).filter(id => !gone.has(id)) }; this.keep();
    for (const k of await store.keys()) { const at = new URL(k.url).pathname; if (gone.has(partOf(at))) await store.delete(k); } await this.look(); if (this.draw) this.draw();
  }
  async worker() { const r = await Promise.race([navigator.serviceWorker.ready, nap(20000)]); return r && r.active; }
  // "saved", "gone", "full" or "failed"; "" when it does not answer (the worker of an older version, or one the browser just ended)
  async ask(path, ms) { const w = await this.worker(); if (!w) return ""; return new Promise(done => { const c = new MessageChannel(), t = setTimeout(() => end(""), ms), end = v => { clearTimeout(t); c.port1.close(); done(v); }; c.port1.onmessage = e => end(e.data); w.postMessage({ save: path }, [c.port2]); }); }
  // What is wanted and not here yet, from the first. A few at a time in the menus, one at a time in a drive, none while a place loads.
  async go() {
    if (this.busy) { this.more = true; return; }      // (something was added to what is being saved: looked at again when this round is through)
    if (this.held || !canSave() || !this.want.all && !this.want.places.length) return; this.busy = true; this.more = false; this.note = "";
    try {
      if (!await this.look()) return; if (window.rigHeroApp && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      const due = this.todo(); let failed = 0, row = 0, stop = ""; if (this.draw) this.draw();
      const one = async k => { for (;;) {
        while (!stop && !this.held && (this.app._loading || k > 0 && this.app.game)) await nap(400);
        const wanted = new Set(this.parts()); let f; while ((f = due.shift()) && !wanted.has(f.part)) { /* taken off the list meanwhile */ } if (!f || stop || this.held) return;
        if (navigator.onLine === false) { stop = "off"; return; }
        let how = await this.ask(f.path, 120000); if (how === "") how = await this.ask(f.path, 120000);
        if (how === "saved") { this.have.add(f.slot); row = 0; } else if (how === "full") { stop = "full"; return; } else if (how !== "gone") { failed++; if (++row >= 6) { stop = "off"; return; } await nap(600); }
        if (this.draw) this.draw(true);
      } };
      await Promise.all([0, 1, 2, 3].map(one)); await this.look();
      if (stop === "full") { this.held = true; this.note = "This device has no room left for more. Save fewer places, or free some space."; }
      else if (!this.held && this.todo().length) this.note = navigator.onLine === false || stop ? "The connection dropped. It goes on by itself when there is one again." : "Some of it did not come. It tries again the next time the game opens.";
      if (stop === "off" || failed) { clearTimeout(this._t); this._t = setTimeout(() => this.go(), 60000); }
    } catch (e) { console.warn("Saving for offline play stopped", e); this.note = "Saving stopped. Try again in a moment."; } finally { this.busy = false; if (this.more) this.go(); if (this.draw) this.draw(); }
  }

  // ---- the sheet
  async sheet(back) {
    const a = this.app, state = el("p", "sub"), meter = el("div", "meter"), fill = el("i"), key = btn("", "key-amber", () => { if (this.busy && !this.held) return this.pause(); this.held = false; if (this.todo().length && (this.want.all || this.want.places.length)) this.save(this.want.all, []); else this.save(true, []); });
    const every = btn("", "", () => this.save(true, [])), list = el("div", "off-list"), room = el("p", "sub"), strip = el("div", "off-strip"), word = el("b"), box = a.openSheet(el("h2", null, "Play offline"), state, key, every, room, strip, list, btn(back ? "Back" : "Done", "", () => { this.draw = null; a.closeSheet(); if (back) back(); })); box.classList.add("off-box"); meter.append(fill); strip.append(word, meter); key.hidden = every.hidden = strip.hidden = true;
    state.setAttribute("role", "status"); state.textContent = "Looking at what is saved…";
    const ok = await this.look().catch(() => false); if (!box.isConnected) return; if (!ok) { state.textContent = "This needs a connection the first time. Connect, then open it again."; return; }
    const phone = /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1, icon = navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
    const rows = new Map(), mine = this.places();
    for (const [p, name] of PLACES) { const own = mine.filter(t => menuOf(t.id) === p).sort((x, y) => x.name.localeCompare(y.name)); if (!own.length) continue; list.append(el("h3", "set-head", name));
      for (const t of own) { const r = el("div", "off-row"), w = el("div"), s = el("span", "sub"), b = btn("", "key-small", () => { if (b.dataset.do === "drop") { if (b.dataset.sure) return this.drop([t.id]); b.dataset.sure = 1; b.textContent = "Sure?"; setTimeout(() => { delete b.dataset.sure; rows.get(t.id)(); }, 3000); return; } this.save(false, [t.id]); }); w.append(el("b", null, t.name), s); r.append(w, b); list.append(r);
        rows.set(t.id, () => { if (b.dataset.sure) return; const q = this.sum(t.id), asked = this.want.all || this.want.places.includes(t.id), on = asked && this.busy && !this.held, part = q.left < q.all; s.textContent = size(q.all) + (q.left ? on ? " · waiting its turn" : part ? " · partly saved" : "" : ""); r.classList.toggle("saved", !q.left); b.dataset.do = q.left ? "save" : "drop"; b.disabled = !!q.left && on; const word = !q.left ? "Remove" : on ? "Saving" : part ? "Finish" : "Save"; if (b.textContent !== word) b.textContent = word; b.setAttribute("aria-label", word + " " + t.name); }); } }
    let due = 0; const now = () => {
      if (!box.isConnected) { this.draw = null; return; } for (const f of rows.values()) f();
      const parts = this.parts(), left = this.left(parts), total = this.files.reduce((n, f) => n + (parts.includes(f.part) ? f.bytes : 0), 0), everything = this.left(this.parts(true)), saved = mine.filter(t => !this.sum(t.id).left).length, base = this.left(FIELDS.filter(p => p !== "high")), on = this.busy && !this.held && left > 0;
      strip.hidden = false; word.textContent = on ? "Saving · " + size(left) + " to go" : saved + " of " + mine.length + " places saved"; meter.hidden = !on; fill.style.width = (total ? 100 * (total - left) / total : 0).toFixed(1) + "%";
      state.textContent = on ? "Saving: " + size(left) + " to go. You can play meanwhile, but keep the game open." : this.note || (!everything ? "Everything is saved. The whole game plays with no connection, except online rooms with friends." : saved && !base ? saved + " of " + mine.length + " places are saved and play with no connection, and so does the garage. Online rooms with friends need a connection." : "Save the whole game or just some places on this device, then play them with no connection. Online rooms with friends still need one.");
      key.hidden = !everything; key.textContent = on ? "Pause" : left ? "Carry on · " + size(left) : "Save everything · " + size(everything); every.hidden = this.want.all || !left || !everything; every.textContent = "Save everything · " + size(everything);
      room.textContent = (base ? "The first place also saves the game and every rig, " + size(base) + ". Places you drive are kept by themselves. " : "") + (phone && !icon ? "On an iPhone or iPad, open the game from its Home Screen icon and save there: the icon and Safari keep separate copies, and Safari clears what is not used for a while. " : "") + (phone ? "Keep the screen on while it saves. " : "") + "Updates to saved places come by themselves when the game opens with a connection.";
    };
    this.draw = soon => { if (!soon) return now(); if (due) return; due = setTimeout(() => { due = 0; now(); }, 250); }; now(); this.go();
  }
  // A place picked with no connection that is not here: said at once, not after a long wait for the connection. True if it is up.
  async missing(id, name) {
    if (!canSave() || navigator.onLine !== false || await this.ready(id)) return false; const a = this.app;
    a.openSheet(el("h2", null, name + " isn't saved"), el("p", "sub", "There is no connection, and this place is not saved on this device. The ones that are still play."), btn("See what is saved", "key-amber", () => { a.closeSheet(); this.sheet(); }), btn("OK", "", () => a.closeSheet())); return true;
  }
}
