// Split screen: two drivers on one screen, a controller each (the owner, 2026-12-27: "a split screen with true 2 drivers
// with a controller each").
//
// Each half is a whole game of its own: this page again, in a frame, told which seat it is (?seat=1 or 2). So each driver
// has their own rig, camera, dashboard, rig wheel, pause and Garage, the ground is brought in round each of them however far
// apart they are, and nothing in the one-driver game had to learn that there might be two. What joins the halves is here:
//  - SeatPads: which controller drives which half. A controller takes a half when a button on it is pressed, and keeps it.
//  - LocalNet: the link between the two games. It stands where the online room's link stands (net.js), so everything two
//    friends can do online works here (seeing each other, the strap, Jump to, a race), but it hands over in memory: no
//    server, and no delay. Two rigs that touch are worked out once, on the two rigs themselves (`peerVeh`).
//  - Split: the join screen, the two frames, and the way back out.
// A half reaches all this through window.parent.__rhSplit (mySeat). Each half keeps its own Garage and controller settings
// (localStorage "rig-hero-split-1" and "-2"), so a guest changes nothing in the owner's own save.
import { pull, padType, TYPE_NAME } from "./gamepad.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const KEEP = 160;      // how many of a trail's files are held for the half that has not asked for them yet
const SHARED = ["quality", "time", "weather", "units", "sound"];      // settings that are the screen's, not a driver's

// ---------------------------------------------------------------- which controller is whose
export class SeatPads {
  // list: () => the browser's controllers, as navigator.getGamepads gives them
  constructor(list) { this.list = list; this.seats = [null, null]; this.down = {}; }
  _all() { let l = []; try { l = this.list() || []; } catch (e) { /* a frame that is not allowed controllers */ } const o = []; for (const p of l) if (p && p.connected && p.buttons && p.buttons.length >= 4) o.push(p); return o; }
  // Once a frame. Returns true when a seat changed hands, dropped out or came back.
  poll() {
    const all = this._all(), at = i => all.find(p => p.index === i), was = JSON.stringify(this.seats);
    for (const s of this.seats) {
      if (!s) continue; const p = at(s.index);
      if (!p || (s.lost && p.id !== s.id)) { s.lost = true; continue; }
      s.lost = false; if (s.wait && !this._any(p)) s.wait = false;      // the press that took the seat is not also a press in the game
    }
    const now = {};
    for (const p of all) {
      const any = now[p.index] = this._any(p), fresh = any && !this.down[p.index];      // (a controller the browser only shows once a button is down counts as just pressed)
      if (!fresh || this.seats.some(s => s && !s.lost && s.index === p.index)) continue;
      // the seat this very controller lost, else an empty one, else whichever has lost its controller
      let k = this.seats.findIndex(s => s && s.lost && s.id === p.id); if (k < 0) k = this.seats.findIndex(s => !s); if (k < 0) k = this.seats.findIndex(s => s.lost);
      if (k >= 0) this.seats[k] = { index: p.index, id: p.id, lost: false, wait: true };
    }
    this.down = now; return JSON.stringify(this.seats) !== was;
  }
  _any(p) { for (const b of p.buttons) if (pull(b) > 0.5) return true; return false; }
  // The controller of seat n (1 or 2) as it is this moment; null when it has none.
  pad(n) { const s = this.seats[n - 1]; if (!s || s.lost || s.wait) return null; return this._all().find(p => p.index === s.index) || null; }
  has(n) { const s = this.seats[n - 1]; return !!(s && !s.lost); }
  lost(n) { const s = this.seats[n - 1]; return !!(s && s.lost); }
  swap() { this.seats.reverse(); }
  clear() { this.seats = [null, null]; }
}

// ---------------------------------------------------------------- the link between the halves
// The same face as Net in net.js. `you` is "p1" or "p2"; `first` works out what a touch does to both rigs.
export class LocalNet {
  constructor(n) { this.local = true; this.first = n === 1; this.you = "p" + n; this.code = ""; this.up = false; this.trail = ""; this.info = null; this.joined = false; this.peer = null; this.game = null; this._off(); }
  _off() { this.onJoined = this.onLeft = this.onState = this.onEvent = this.onLink = this.onRoster = null; }
  open(trail, info) { this.trail = trail; this.info = info; this.code = "SPLIT"; this.up = true; const p = this.peer; if (p && p.up && p.onJoined) p.onJoined(this._who()); return this; }
  _who() { return Object.assign({ id: this.you }, this.info); }
  get drivers() { return this.peer && this.peer.up ? [this.peer._who()] : []; }
  // a new rig mid-drive: the other half takes the old one away and brings the new one in
  async _seat(ev, p, info) { this.info = info; const o = this.peer; if (o && o.up) { if (o.onLeft) o.onLeft(this.you); if (o.onJoined) o.onJoined(this._who()); } return {}; }
  state(a) { const p = this.peer; if (this.up && p && p.up && p.onState) p.onState(this.you, a); }
  // (after this turn of the script, as from a server: the sender finishes what it was doing first)
  event(kind, more) { if (!this.up) return; const e = Object.assign({ kind, from: this.you }, more); Promise.resolve().then(() => { const p = this.peer; if (p && p.up && p.onEvent) p.onEvent(e); }); }
  // The other driver's rig itself, while its game is running; null while it stands still (paused, in the Garage, loading).
  peerVeh() { const g = this.peer && this.peer.up && this.peer.game && this.peer.game(); return g && g.running && !g.paused && !g.gone ? g.veh : null; }
  close() { if (!this.up) return; this.up = false; this.code = ""; const p = this.peer; if (p && p.up && p.onLeft) p.onLeft(this.you); }
}

// ---------------------------------------------------------------- one half, as its own game sees it
export function mySeat(params) {
  const n = +params.get("seat"); if (n !== 1 && n !== 2) return null;
  try { const s = window.parent !== window && window.parent.__rhSplit; return s ? s.seat(n, window) : null; } catch (e) { return null; }
}
class Seat {
  constructor(split, n) { this.split = split; this.n = n; this.name = "Player " + n; this.other = "Player " + (3 - n); this.key = "rig-hero-split-" + n; this.net = new LocalNet(n); this.app = null; this.ready = false; this.loaded = false; this.onGo = null; this.net.game = () => this.app && this.app.game; }
  get mate() { return this.split.seats[2 - this.n]; }
  get trail() { return this.split.trail; }
  pad() { return this.split.pads.pad(this.n); }
  // What this half starts from: its own save; the first time, player 1 has a copy of the Garage this device already has.
  save() {
    const own = this.split.app.save; let s = null; try { s = JSON.parse(localStorage.getItem(this.key) || "null"); } catch (e) { /* private mode */ }
    if (!s) { s = this.n === 1 ? JSON.parse(JSON.stringify({ rig: own.rig, gear: own.gear, fit: own.fit, stock: own.stock })) : { rig: "ford-bronco" }; s.gearMine = 1; s.settings = { hideActs: true, pad: this.n === 1 ? JSON.parse(JSON.stringify(this.split.app.settings.pad || {})) : {}, touchSteer: this.split.app.settings.touchSteer }; }
    s.settings = Object.assign({}, s.settings, this.split.shared(), { kid: !!this.split.cfg.kid[this.n - 1] }); return s;
  }
  // Kid controls belong to one player: set on the join screen, or in that half's own Settings, which is remembered here.
  // Units and sound are the screen's: changed in one half's pause menu, they change in the main Settings and in the other half.
  keep(settings) {
    const sp = this.split, own = sp.app, k = sp.cfg.kid, on = !!settings.kid; let save = false; if (k[this.n - 1] !== on) { k[this.n - 1] = on; save = true; }
    for (const key of ["units", "sound"]) {
      if (settings[key] === undefined || settings[key] === own.settings[key]) continue; own.settings[key] = settings[key]; save = true;
      const m = this.mate && this.mate.app; if (!m || m._shut) continue; m.settings[key] = settings[key];
      if (key === "sound") m.sound.setOn(settings.sound); else if (m.game && m.game.hud && m.game.hud.unit) m.game.hud.unit.textContent = settings.units === "km" ? "km/h" : "mph";
    }
    if (save) own.persist();
  }
  // The two controllers trade halves (two of one make look the same to a browser: after both drop out they can come back the wrong way round).
  swap() { this.split.pads.swap(); this.split._changed(); for (const s of this.split.seats) if (s.app) s.app.padUI.say("Controllers swapped."); }
  // Rig picked. When both are, both halves go.
  setReady(on) { this.ready = on; if (on && this.mate.ready) { this.split.launch(); } }
  // The trail is in: wait for the other half, so neither gets a head start. Not when the other is already driving (a restart).
  async together(say) { this.loaded = true; const m = this.mate; if (m.loaded || !m.ready) return this.split.wake(); say(); await new Promise(r => this.split.waiting.push(r)); }
  // Ending it ends it for both: while the other is still driving that takes a second press.
  mayEnd() { const g = this.mate.app && this.mate.app.game; if (!g || g.done || g.paused) return true; const t = performance.now(); if (t - (this._asked || -1e9) < 5000) return true; this._asked = t; return false; }
  end() { this.split.end(); }
}

// ---------------------------------------------------------------- the join screen and the two frames
export class Split {
  constructor(app) { this.app = app; this.pads = new SeatPads(() => navigator.getGamepads ? navigator.getGamepads() : []); this.on = false; this.trail = ""; this.seats = []; this.waiting = []; this.files = new Map(); this.root = null; }
  get cfg() { const s = this.app.save, c = s.split && typeof s.split === "object" ? s.split : (s.split = {}); if (c.layout !== "stack") c.layout = "side"; if (!["low", "medium", "high"].includes(c.quality)) c.quality = "medium"; if (!Array.isArray(c.kid)) c.kid = [false, false]; return c; }
  shared() { const s = this.app.settings, o = {}; for (const k of SHARED) o[k] = s[k]; o.quality = this.cfg.quality; return o; }
  seat(n, win) { const s = this.seats[n - 1]; if (s) s.win = win; return s || null; }

  // Before a trail is picked: each controller takes a seat with a press. While this is on, the menus listen only to
  // controllers that have a seat, so a joining press works no key.
  start() {
    if (this.on) return; this.on = true; const P = this.app.padUI.pads;
    P.source = () => [1, 2].map(n => this.pads.pad(n)).filter(Boolean); P.edges = [];
    const loop = () => { if (!this.on) return; requestAnimationFrame(loop); this.tick(); }; loop();
  }
  tick() { if (this.pads.poll()) this._changed(); this._hear(); }
  // A browser lets a page make sound only once it has had a click or a key, and a click in one half does not reach the other:
  // its sound would stay off for the whole drive. Once any part of the page has had one, both halves are let go.
  _hear() {
    if (!this.root || (this._ear = (this._ear || 0) + 1) % 30) return; const ua = navigator.userActivation; if (ua && !ua.hasBeenActive) return;
    for (const s of this.seats) { const snd = s.app && !s.app._shut && s.app.sound; if (snd && snd.ctx && snd.ctx.state === "suspended") snd.unlock(); }
  }
  stop() { if (!this.on) return; this.on = false; this.pads.clear(); this.app.padUI.pads.source = null; }
  _changed() { if (this.draw) this.draw(); for (const s of this.seats) if (s.lostBox) s.lostBox.hidden = !this.pads.lost(s.n); }

  lobby() {
    const a = this.app, c = this.cfg; this.start();
    const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => { this.draw = null; a.home(); }), el("h2", null, "Split screen"));
    bar.append(Object.assign(el("p", "sub", "Two drivers on this screen, a controller and a rig each, on the same trail. You can bump, strap and race each other."), { style: "flex-basis:100%;margin:0" }));
    const seats = el("div", "split-seats"), cards = [1, 2].map(n => { const d = el("div", "panel split-seat"), b = el("b", null, ""), s = el("span", "sub", ""), kid = btn("", "key-small", () => { c.kid[n - 1] = !c.kid[n - 1]; a.persist(); this.draw(); });
      b.setAttribute("role", "status"); kid.title = "For a small child: the rig drives itself along slowly, stays on the trail and gets itself unstuck."; d.append(el("p", "kicker", "Player " + n), b, s, kid); seats.append(d); return [d, b, s, kid]; });
    const go = btn("Pick a trail", "key-amber", () => { this.draw = null; a.trails(a.pickedState); }), swap = btn("Swap sides", "", () => { this.pads.swap(); this.draw(); });
    const row = (label, key, opts, note) => { const r = el("div", "row"); r.append(el("span", "lab", label)); for (const [v, t] of opts) { const b = btn(t, "key-small", () => { c[key] = v; a.persist(); [...r.querySelectorAll("button")].forEach(x => x.setAttribute("aria-pressed", x === b)); }); b.setAttribute("aria-pressed", c[key] === v); r.append(b); } const box = el("div", "panel split-opt"); box.append(r, el("p", "sub", note)); return box; };
    const foot = el("div", "garage-foot"); foot.append(go, swap);
    this.draw = () => {
      if (!seats.isConnected) { this.draw = null; return; }
      { const at = document.activeElement; if (at && at.disabled) at.blur(); } const full = this.pads.has(1) && this.pads.has(2), was = go.disabled;
      cards.forEach(([d, b, s, kid], i) => { kid.textContent = "Kid controls: " + (c.kid[i] ? "On" : "Off"); kid.setAttribute("aria-pressed", c.kid[i]); const n = i + 1, on = this.pads.has(n), q = this.pads.seats[i]; d.classList.toggle("in", on); b.textContent = on ? TYPE_NAME[padType(q.id)] : "Press any button"; s.textContent = on ? (c.layout === "stack" ? (n === 1 ? "Top half" : "Bottom half") : n === 1 ? "Left half" : "Right half") : this.pads.lost(n) ? "This controller dropped out. Press a button on it, or on another one." : this.pads.has(3 - n) ? "on the other controller" : "on a controller"; });
      go.disabled = swap.disabled = !full; if (full && was) go.focus({ preventScroll: true });
    };
    go.disabled = true;
    const layout = row("Screen", "layout", [["side", "Side by side"], ["stack", "One above the other"]], "Side by side suits most laptops. One above the other gives each driver a wider view with less height.");
    layout.addEventListener("click", () => this.draw && this.draw());
    a.show(bar, seats, foot, layout, row("Graphics", "quality", [["low", "Low"], ["medium", "Medium"], ["high", "High"]], "The trail is drawn twice, so this is set apart from your own Graphics setting. Go to Low if it is not smooth."));
    this.draw();
  }

  // A trail was picked: both halves open, each at its own Garage.
  begin(trailId) {
    if (this.root) return; const a = this.app; this.trail = trailId; this.waiting = []; this.files.clear(); this.draw = null;
    this.seats = [new Seat(this, 1), new Seat(this, 2)]; this.seats[0].net.peer = this.seats[1].net; this.seats[1].net.peer = this.seats[0].net;
    window.__rhSplit = this; a.menu.hidden = true; a.padUI.asleep = a.padUI.pads.asleep = true;
    const root = this.root = el("div", "split " + this.cfg.layout);
    for (const s of this.seats) {
      const q = new URLSearchParams(); q.set("seat", s.n); for (const k of ["hook", "post", "photo", "reflect", "grass"]) if (a.params.get(k)) q.set(k, a.params.get(k));
      const half = el("div", "split-half"), f = s.frame = el("iframe"); f.title = s.name; f.allow = "autoplay; gamepad; fullscreen"; f.src = location.pathname + "?" + q;
      const lost = s.lostBox = el("div", "split-lost"); lost.hidden = !this.pads.lost(s.n); lost.setAttribute("role", "alert"); lost.append(el("b", null, s.name + "'s controller dropped out"), el("span", null, "Press any button on it, or on another controller, to take over."));
      half.append(f, lost); root.append(half);
    }
    document.body.append(root);
  }
  launch() { for (const s of this.seats) if (s.onGo) s.onGo(); }
  wake() { const w = this.waiting; this.waiting = []; for (const r of w) r(); }
  // A trail's files are fetched once for the two halves. (Each half copies what it is given: one may hand it to a worker.)
  file(url, get) {
    const F = this.files, e = F.get(url); if (e) { F.delete(url); return e; }
    const p = get(); F.set(url, p); p.catch(() => F.delete(url)); if (F.size > KEEP) F.delete(F.keys().next().value); return p;
  }
  // Both halves close, and the pair is back at the list of trails. (Not at once: the key that asked for it is in one of them.)
  end() {
    if (this.ending || !this.root) return; this.ending = true;
    setTimeout(() => {
      for (const s of this.seats) { try { if (s.app) s.app.shut(); } catch (e) { console.error(e); } s.net.up = false; s.net._off(); }
      this.root.remove(); this.root = null; this.seats = []; this.files.clear(); this.waiting = []; window.__rhSplit = null; this.ending = false;
      const a = this.app; a.padUI.wake(); a.trails(a.pickedState);
    }, 0);
  }
}
