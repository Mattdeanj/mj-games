// Split screen: two drivers on one screen, a controller each (the owner, 2026-12-27: "a split screen with true 2 drivers
// with a controller each").
//
// Each half is a whole game of its own: this page again, in a frame, told which seat it is (?seat=1 or 2). So each driver
// has their own rig, camera, dashboard, rig wheel, pause and Garage, the ground is brought in round each of them however far
// apart they are, and nothing in the one-driver game had to learn that there might be two. What joins the halves is here:
//  - SeatPads: which controller drives which half. A controller takes a half when a button on it is pressed, and keeps it.
//    One player can be on the keyboard instead, for a pair with a single controller: that seat is { keys: true }, and Split
//    hands every key pressed anywhere on the page to that player's half (see `keys`).
//  - LocalNet: the link between the two games. It stands where the online room's link stands (net.js), so everything two
//    friends can do online works here (seeing each other, the strap, Jump to, a race), but it hands over in memory: no
//    server, and no delay. Two rigs that touch are worked out once, on the two rigs themselves (`peerVeh`).
//  - Split: the join screen, the two frames, and the way back out.
// A half reaches all this through window.parent.__rhSplit (mySeat). Each half keeps its own Garage and controller settings
// (localStorage "rig-hero-split-1" and "-2"), so a guest changes nothing in the owner's own save.
//  - RoomNet: the same link with a room behind it, for two computers with a split screen each (or one with a friend who
//    drives alone). Each driver has a seat of their own in the room, so the server and the friends see nothing new; the two
//    on this computer still talk to each other directly.
import { mend } from "./save.js";
import { pull, padType, nameOf } from "./gamepad.js";
import { isLever } from "./rim.js";
import { Net, serverBase, slotOf, canHost, PIT, placeIn } from "./net.js";
import { serverLine } from "./friends.js";
import { GRAPHICS, HIGH_NOTE, highOpen, settle, chipOf } from "./quality.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const KEEP = 160;      // how many of a trail's files are held for the half that has not asked for them yet
const SHARED = ["quality", "time", "weather", "units", "sound", "ambience", "damage"];      // settings that are the screen's, not a driver's

// ---------------------------------------------------------------- which controller is whose
export class SeatPads {
  // list: () => the browser's controllers, as navigator.getGamepads gives them
  constructor(list) { this.list = list; this.seats = [null, null]; this.down = {}; }
  _all() { let l = []; try { l = this.list() || []; } catch (e) { /* a frame that is not allowed controllers */ } const o = []; for (const p of l) if (p && p.connected && p.buttons && p.buttons.length >= 4) o.push(p); return o; }
  // Once a frame. Returns true when a seat changed hands, dropped out or came back.
  poll() {
    const all = this._all(), at = i => all.find(p => p.index === i), was = JSON.stringify(this.seats);
    for (const s of this.seats) {
      if (!s || s.keys) continue; const p = at(s.index);
      if (!p || (s.lost && p.id !== s.id)) { s.lost = true; continue; }
      s.lost = false; if (s.wait && !this._any(p)) s.wait = false;      // the press that took the seat is not also a press in the game
    }
    const now = {};
    for (const p of all) {
      const any = now[p.index] = this._any(p), fresh = any && !this.down[p.index];      // (a controller the browser only shows once a button is down counts as just pressed)
      if (!fresh || this.seats.some(s => s && !s.lost && s.index === p.index)) continue;
      // the seat this very controller lost, else an empty one, else whichever has lost its controller
      let k = this.seats.findIndex(s => s && s.lost && s.id === p.id); if (k < 0) k = this.seats.findIndex(s => !s); if (k < 0) k = this.seats.findIndex(s => s.lost); if (k < 0) k = this.seats.findIndex(s => s.keys);      // (a second controller takes over from the keyboard)
      if (k >= 0) this.seats[k] = { index: p.index, id: p.id, lost: false, wait: true };
    }
    this.down = now; return JSON.stringify(this.seats) !== was;
  }
  _any(p) { for (let i = 0; i < p.buttons.length; i++) if (pull(p.buttons[i]) > 0.5 && !isLever(p, i)) return true; return false; }
  // The controller of seat n (1 or 2) as it is this moment; null when it has none.
  pad(n) { const s = this.seats[n - 1]; if (!s || s.keys || s.lost || s.wait) return null; return this._all().find(p => p.index === s.index) || null; }
  has(n) { const s = this.seats[n - 1]; return !!(s && !s.lost); }
  lost(n) { const s = this.seats[n - 1]; return !!(s && s.lost); }
  // The keyboard: one player's at a time. Taken again, it is given up.
  keys(n) { const s = this.seats[n - 1]; return !!(s && s.keys); }
  takeKeys(n) { const mine = this.keys(n); this.seats = this.seats.map(s => s && s.keys ? null : s); if (!mine) this.seats[n - 1] = { keys: true, index: -1, id: "", lost: false }; }
  swap() { this.seats.reverse(); }
  clear() { this.seats = [null, null]; }
}

// ---------------------------------------------------------------- the link between the halves
// The same face as Net in net.js. `you` is "p1" or "p2"; `first` works out what a touch does to both rigs.
export class LocalNet {
  constructor(n) { this.local = this.pair = true; this.on = false; this.first = n === 1; this.you = "p" + n; this.code = ""; this.up = false; this.trail = ""; this.info = null; this.joined = false; this.peer = null; this.game = null; this.leg = 0; this.lag = 0; this.goto = this.onHost = null; this._off(); }
  _off() { this.onJoined = this.onLeft = this.onState = this.onEvent = this.onLink = this.onRoster = this.onPit = this.onDig = this.onHunt = this.onRuin = null; }
  open(trail, info) { this.trail = trail; this.info = info; this.code = "SPLIT"; this.on = this.up = true; const p = this.peer; if (p && p.on && p.onJoined) p.onJoined(this._who()); return this; }
  _who() { return Object.assign({ id: this.you, near: true }, this.info); }
  // Either of two on one screen picks the next trail, and both go (Split.goto). In a room it is the host, as for anyone.
  get isHost() { return true; }
  get hostName() { return ""; }
  move(trail) { return this.goto(trail); }
  get slot() { return this.first ? 0 : 1; }
  get drivers() { return this.peer && this.peer.on ? [this.peer._who()] : []; }
  // a new rig mid-drive: the other half takes the old one away and brings the new one in
  async _seat(ev, p, info) { this.info = info; this._tell(this.you); return {}; }
  _tell(was) { const o = this.peer; if (!o || !o.on) return; if (o.onLeft) o.onLeft(was); if (o.onJoined) o.onJoined(this._who()); }
  state(a) { const p = this.peer; if (this.on && p && p.on && p.onState) p.onState(this.you, a); }
  // (after this turn of the script, as from a server: the sender finishes what it was doing first)
  event(kind, more) { if (!this.on) return; const e = Object.assign({ kind, from: this.you }, more); Promise.resolve().then(() => { const p = this.peer; if (p && p.on && p.onEvent) p.onEvent(e); }); }
  pit(a) { if (!this.on) return; a = a.slice(); Promise.resolve().then(() => { const p = this.peer; const on = p && p.on && (a[0] === -8 ? p.onDig : a[0] === -9 ? p.onHunt : a[0] === -11 ? p.onRuin : p.onPit); if (on) on(this.you, a); }); }
  async canPit() { return true; }
  get host() { return "p1"; }
  // The other driver's rig itself, while its game is running; null while it stands still (paused, in the Garage, loading).
  peerVeh() { const g = this.peer && this.peer.on && this.peer.game && this.peer.game(); return g && g.running && !g.paused && !g.gone ? g.veh : null; }
  close() { if (!this.on) return; this.on = this.up = false; this.code = ""; const p = this.peer; if (p && p.on && p.onLeft) p.onLeft(this.you); }
}

// A half's link when the pair is in an online room: `room` is its own seat there (Net). What comes from the room about the two
// drivers of this computer is dropped, because they have it from each other already; so is a seat one of them left behind when
// the connection fell out (known by its name: `names`, this computer's two, are like nobody else's in the room).
const ROOM_MS = 1000 / 15;
export class RoomNet extends LocalNet {
  constructor(n, room, names) {
    super(n); this.local = false; this.room = room; this.label = room.code; this.names = names; this.far = new Map(); this._sent = 0; this._roster(room.drivers);
    room.onJoined = d => { if (this.names.includes(d.name)) return; this.far.set(d.id, d); if (this.onJoined) this.onJoined(d); };
    room.onLeft = id => { if (this.far.delete(id) && this.onLeft) this.onLeft(id); };
    room.onState = (id, a) => { if (this.far.has(id) && this.onState) this.onState(id, a); };
    room.onEvent = e => { if (this.far.has(e.from) && this.onEvent) this.onEvent(e); };
    room.onHunt = (id, a) => { if (this.far.has(id) && this.onHunt) this.onHunt(id, a); };
    room.onRuin = (id, a) => { if (this.far.has(id) && this.onRuin) this.onRuin(id, a); };
    room.onDig = (id, a) => { if (this.far.has(id) && this.onDig) this.onDig(id, a); };
    room.onPit = (id, a) => { if (this.far.has(id) && this.onPit) this.onPit(id, a); };
    room.onRoster = list => { const was = this.you; this._roster(list); if (this.onRoster) this.onRoster(this.drivers); this._tell(was); };      // back after a dropped connection, in a new seat
    room.onHost = () => { if (this.onHost) this.onHost(); };
    room.onLink = (up, why) => { this.up = up; if (!up && !room.code) { for (const id of this.far.keys()) if (this.onLeft) this.onLeft(id); this.far.clear(); } if (this.onLink) this.onLink(up, why); };
  }
  get isHost() { return !this.room.code || this.room.isHost || !!(this.peer && this.peer.room.isHost); }
  get hostName() { return this.room.hostName; }
  get host() { return this.room.host; }
  pit(a, loose) { this.room.pit(a, loose); super.pit(a); }
  canPit() { return this.room.canPit(); }
  get lag() { return this.room.lag; } set lag(x) { /* measured on the room's own link */ }
  _roster(list) { this.you = this.room.you; this.far.clear(); for (const d of list) if (!this.names.includes(d.name)) this.far.set(d.id, d); }
  get ms() { return this.room.ms; }
  get slot() { return slotOf(this.you, [this.peer.you, ...this.far.keys()]); }
  get drivers() { return [...super.drivers, ...this.far.values()]; }
  open(trail, info) { super.open(trail, info); this.code = this.room.code || this.label; this.up = this.room.up; return this; }
  // The seat in the room taken with this rig. Before the drive, and again when the rig is changed on the trail.
  same(info) { const i = this.room.info; return !!i && i.rig === info.rig && i.gear.join() === info.gear.join(); }
  async sit(info) { const r = this.room, was = this.you; this.info = info; if (!r.code) return; await r._seat("join", { code: r.code, revive: true, trail: r.trail }, info); this._roster(r.drivers); this._tell(was); }
  async _seat(ev, p, info) { const c = this.room.code; if (!c) return super._seat(ev, p, info); await this.sit(info); return {}; }
  state(a) { const t = performance.now(); if (t - this._sent >= ROOM_MS) { this._sent = Math.max(this._sent + ROOM_MS, t - ROOM_MS); this.room.state(a.slice()); } super.state(a); }
  event(kind, more) { const to = more && more.to; if (to !== this.peer.you) this.room.event(kind, more); if (!to || to === this.peer.you) super.event(kind, more); }
}

// ---------------------------------------------------------------- one half, as its own game sees it
export function mySeat(params) {
  const n = +params.get("seat"); if (n !== 1 && n !== 2) return null;
  try { const s = window.parent !== window && window.parent.__rhSplit; return s ? s.seat(n, window) : null; } catch (e) { return null; }
}
class Seat {
  constructor(split, n) { const R = split.room; this.split = split; this.n = n; this.name = "Player " + n; this.other = "Player " + (3 - n); this.key = "rig-hero-split-" + n; this.net = R ? new RoomNet(n, R.nets[n - 1], R.names) : new LocalNet(n); this.callsign = R ? R.names[n - 1] : this.name; this.app = null; this.ready = false; this.loaded = false; this.onGo = null; this.net.game = () => this.app && this.app.game; }
  get mate() { return this.split.seats[2 - this.n]; }
  get trail() { return this.split.trail; }
  get room() { return this.split.room; }
  pad() { return this.split.pads.pad(this.n); }
  // This player is on the keyboard.
  get keys() { return this.split.pads.keys(this.n); }
  listen(win) { this.split._listen(win); }
  // What this half starts from: its own save; the first time, player 1 has a copy of the Garage this device already has.
  save() {
    const own = this.split.app.save; let s = null; try { s = JSON.parse(localStorage.getItem(this.key) || "null"); } catch (e) { /* private mode */ }
    if (s) s = mend(s);
    if (!s) { s = this.n === 1 ? JSON.parse(JSON.stringify({ rig: own.rig, gear: own.gear, kits: own.kits, fit: own.fit, stock: own.stock })) : { rig: "ford-bronco" }; s.gearMine = 1; s.settings = { hideActs: true, pad: this.n === 1 ? JSON.parse(JSON.stringify(this.split.app.settings.pad || {})) : {}, touchSteer: this.split.app.settings.touchSteer }; }
    s.settings = Object.assign({}, s.settings, this.split.shared(), { kid: !!this.split.cfg.kid[this.n - 1] }); return s;
  }
  // Kid controls belong to one player: set on the join screen, or in that half's own Settings, which is remembered here.
  // Units and sound are the screen's: changed in one half's pause menu, they change in the main Settings and in the other half.
  keep(settings) {
    const sp = this.split, own = sp.app, k = sp.cfg.kid, on = !!settings.kid; let save = false; if (k[this.n - 1] !== on) { k[this.n - 1] = on; save = true; }
    for (const key of ["units", "sound", "damage"]) {
      if (settings[key] === undefined || settings[key] === own.settings[key]) continue; own.settings[key] = settings[key]; save = true;
      const m = this.mate && this.mate.app; if (!m || m._shut) continue; m.settings[key] = settings[key];
      if (key === "sound") m.sound.setOn(settings.sound); else if (key === "damage") { if (m.game && m.game.hud) m.game.setDamage(settings.damage); } else if (m.game && m.game.hud && m.game.hud.unit) m.game.hud.unit.textContent = settings.units === "km" ? "km/h" : "mph";
    }
    if (save) own.persist();
  }
  // The two controllers (or a controller and the keyboard) trade halves (two of one make look the same to a browser: after both drop out they can come back the wrong way round).
  swap() { this.split.pads.swap(); this.split._changed(); for (const s of this.split.seats) if (s.app) s.app.padUI.say(this.keys || this.mate.keys ? "You swapped: " + this.split.seats[this.split.pads.keys(1) ? 0 : 1].name + " is on the keyboard." : "Controllers swapped."); }
  // Rig picked. When both are, both halves go.
  setReady(on, info) { this.ready = on; this.picked = info; if (on && this.mate.ready) { this.split.launch(); } }
  // The trail is in: wait for the other half, so neither gets a head start. Not when the other is already driving (a restart).
  async together(say) { this.loaded = true; const m = this.mate; if (m.loaded || !m.ready) return this.split.wake(); say(); await new Promise(r => this.split.waiting.push(r)); }
  // Ending it ends it for both: while the other is still driving that takes a second press.
  mayEnd() { const g = this.mate.app && this.mate.app.game; if (!g || g.done || g.paused) return true; const t = performance.now(); if (t - (this._asked || -1e9) < 5000) return true; this._asked = t; return false; }
  end() { this.split.end(); }
  // What the two are doing, picked on the join screen: "" a drive, "jobs" recovery jobs, "race" against the computer. In a room it is always a drive.
  get play() { return this.split.play; }
  // Both start over: a race, or a new set of recovery jobs. While the other is still at it that takes a second press.
  again() {
    if (!this.mayEnd()) return this.app.padUI.say(this.other + " is still driving. Press again to start over for both.");
    for (const s of this.split.seats) s.loaded = false; for (const s of this.split.seats) { s.app._swap = null; s.app.closeSheet(); s.app.drive(s.trail); }
  }
}

// ---------------------------------------------------------------- the join screen and the two frames
export class Split {
  constructor(app) { this.app = app; this._listen(window); this.pads = new SeatPads(() => navigator.getGamepads ? navigator.getGamepads() : []); this.on = false; this.trail = ""; this.crew = null; this.heat = null; this.seats = []; this.waiting = []; this.files = new Map(); this.root = null; this.online = ""; this.code = ""; this.room = null; }
  get cfg() { const s = this.app.save, c = s.split && typeof s.split === "object" ? s.split : (s.split = {}); if (c.layout !== "stack") c.layout = "side"; if (!["jobs", "race", "derby"].includes(c.play)) c.play = ""; if (!c.quality) c.quality = "medium"; settle(c, highOpen(this.app.params), c.look === undefined && this._small()); if (!Array.isArray(c.kid)) c.kid = [false, false]; return c; }
  get play() { const p = this.cfg.play; return this.online ? "" : p; }
  // The trail is drawn twice here, which is more than a computer's small chip can do at Medium: a split screen not set
  // since Medium became the full picture starts on Low there. Asked once a save.
  _small() { const r = this.app.renderer, k = r && chipOf(r.getContext()); return !!(k && k.weak); }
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
  // One player on the keyboard: a key reaches their half whichever part of the page the browser thinks is in use, and never the
  // other player's. `win`: the page itself, and each half as it opens, before anything of its own listens. A key held with
  // Ctrl, Alt or the Windows key, and the F keys, stay the browser's.
  _listen(win) {
    const on = down => e => {
      const s = this.root && e.isTrusted && this.seats.find(x => x.keys), a = s && s.app; if (!a || a._shut || down && (e.ctrlKey || e.metaKey || e.altKey) || /^F\d+$/.test(e.code)) return;
      e.preventDefault(); e.stopImmediatePropagation(); a.sound.unlock(); a.padUI.key(e.code, down, e.repeat, e.shiftKey);
    };
    win.addEventListener("keydown", on(true), true); win.addEventListener("keyup", on(false), true);
    win.addEventListener("blur", () => setTimeout(() => { if (this.root && !document.hasFocus()) for (const s of this.seats) if (s.keys && s.app) s.app.input.keys.clear(); }, 0));      // the whole page out of use: no key stays down
  }
  stop() { if (!this.on) return; this.on = false; this.pads.clear(); this.app.padUI.pads.source = null; }
  _changed() { if (this.draw) this.draw(); for (const s of this.seats) if (s.lostBox) s.lostBox.hidden = !this.pads.lost(s.n); }

  lobby() {
    const a = this.app, c = this.cfg; this.start();
    const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => { this.draw = null; a.home(); }), el("h2", null, "Split screen"));
    bar.append(Object.assign(el("p", "sub", "Two drivers on this screen, a rig each, on the same trail or in the derby pit. Each needs a controller; with only one, the other player can use the keyboard."), { style: "flex-basis:100%;margin:0" }));
    const seats = el("div", "split-seats"), cards = [1, 2].map(n => { const d = el("div", "panel split-seat"), b = el("b", null, ""), s = el("span", "sub", ""), kid = btn("", "key-small", () => { c.kid[n - 1] = !c.kid[n - 1]; a.persist(); this.draw(); }), board = btn("", "key-small", () => { this.pads.takeKeys(n); this.draw(); });
      b.setAttribute("role", "status"); kid.title = "For a small child: the rig drives itself along slowly, stays on the trail and gets itself unstuck."; d.append(el("p", "kicker", "Player " + n), b, s, board, kid); seats.append(d); return [d, b, s, kid, board]; });
    const go = btn("Pick a trail", "key-amber", () => { if (this.online === "join") return this._open(() => this._join(this.code)); if (c.play === "derby" && !this.online) return this.begin(PIT); this.draw = null; a.pickTrail(a.pickedState); }), swap = btn("Swap sides", "", () => { this.pads.swap(); this.draw(); }), pit = btn("Demolition derby", "", () => this.begin(PIT)); pit.title = "Open the room in the derby pit: friends join with the code, and you start it when everyone is there";
    const row = (label, key, opts, note) => { const r = el("div", "row"); r.append(el("span", "lab", label)); for (const [v, t] of opts) { const b = btn(t, "key-small", () => { c[key] = v; a.persist(); [...r.querySelectorAll("button")].forEach(x => x.setAttribute("aria-pressed", x === b)); }); b.setAttribute("aria-pressed", c[key] === v); r.append(b); } const box = el("div", "panel split-opt"); box.append(r, el("p", "sub", note)); return box; };
    const foot = el("div", "garage-foot"); foot.append(go, pit, swap);
    this.draw = () => {
      if (!seats.isConnected) { this.draw = null; return; }
      { const at = document.activeElement; if (at && at.disabled) at.blur(); } const full = this.pads.has(1) && this.pads.has(2), was = go.disabled;
      cards.forEach(([d, b, s, kid, board], i) => { kid.textContent = "Kid controls: " + (c.kid[i] ? "On" : "Off"); kid.setAttribute("aria-pressed", c.kid[i]); const n = i + 1, on = this.pads.has(n), q = this.pads.seats[i], K = this.pads.keys(n); board.textContent = K ? "Leave the keyboard" : "Play on the keyboard"; board.setAttribute("aria-pressed", K); board.hidden = on && !K; d.classList.toggle("in", on); b.textContent = K ? "Keyboard" : on ? nameOf({ type: padType(q.id), id: q.id }) : "Press any button"; s.textContent = on ? (c.layout === "stack" ? (n === 1 ? "Top half" : "Bottom half") : n === 1 ? "Left half" : "Right half") : this.pads.lost(n) ? "This controller dropped out. Press a button on it, or on another one." : this.pads.has(3 - n) && !this.pads.keys(3 - n) ? "on the other controller" : "on a controller"; });
      go.textContent = this.online === "join" ? "Join the room" : c.play === "derby" && !this.online ? "Into the pit" : "Pick a trail"; pit.hidden = this.online !== "host"; pit.disabled = !full; const can = full && (this.online !== "join" || this.code.length === 4);
      go.disabled = !can; swap.disabled = !full; if (can && was) go.focus({ preventScroll: true });
    };
    go.disabled = true;
    const layout = row("Screen", "layout", [["side", "Side by side"], ["stack", "One above the other"]], "Side by side suits most laptops. One above the other gives each driver a wider view with less height.");
    // what to do there: with friends in a room it is a drive (they can still call a race on the trail)
    const NOTE = { "": "Drive the trail together. You can bump and strap each other, and race on the trail with the Race key.", jobs: "Rigs are stuck beside the trail. Pull them out together for one score: a line each on the same rig pulls twice as hard.", race: "The two of you against one to three computer opponents, all in one race.", derby: "Last rig running wins, in one small pit. Against each other, with computer rigs too if you like. No trail to pick." };
    const what = this.what = row("What to do", "play", [["", "Just drive"], ["jobs", "Recovery jobs"], ["race", "Race the computer"], ["derby", "Demolition derby"]], ""), wn = what.lastChild, riv = btn("Opponents", "key-small", () => { this.draw = null; if (c.play === "derby") a.derbyScreen(true); else a.raceScreen(true); }), show = () => { const p = c.play || ""; wn.textContent = NOTE[p]; riv.hidden = p !== "race" && p !== "derby"; riv.textContent = p === "derby" ? "Set up" : "Opponents"; };
    what.firstChild.append(riv); what.addEventListener("click", () => { show(); if (this.draw) this.draw(); }); show();
    layout.addEventListener("click", () => this.draw && this.draw());
    const open = highOpen(a.params), graphics = row("Graphics", "quality", GRAPHICS, "The trail is drawn twice, so this is set apart from your own Graphics setting. Go to Low if it is not smooth." + (open ? "" : " " + HIGH_NOTE)); if (!open) graphics.querySelector("button:last-of-type").disabled = true;
    a.show(bar, seats, foot, what, ...this._friends(), layout, graphics);
    this.draw();
  }

  // Friends on another computer: host a room, or join one with its code. The code can be put in with a controller.
  _friends() {
    const a = this.app, base = serverBase(a.params); if (!base) { this.online = ""; return []; }
    const box = el("div", "panel split-opt"), r = el("div", "row"), note = el("p", "sub", ""), more = el("div", "split-join"); r.append(el("span", "lab", "Friends online"));
    const opts = [["", "Just us"], ["host", "Host a room"], ["join", "Join a room"]].map(([v, t]) => { const b = btn(t, "key-small", () => { this.online = v; set(); if (this.draw) this.draw(); }); r.append(b); return [v, b]; });
    const name = el("input", "net-in"); name.maxLength = 12; name.placeholder = "Your names start with"; name.value = (a.save.name || "").slice(0, 12); name.autocomplete = "nickname"; name.setAttribute("aria-label", "Name for the two of you"); name.oninput = () => { a.save.name = name.value.trim(); a.persist(); };
    const code = el("input", "net-in net-code"); code.maxLength = 4; code.placeholder = "CODE"; code.autocomplete = "off"; code.spellcheck = false; code.setAttribute("aria-label", "Room code");
    const put = t => { this.code = code.value = t.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); if (this.draw) this.draw(); }; code.oninput = () => put(code.value); code.value = this.code;
    const keys = el("div", "split-keys"); for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") keys.append(btn(c, "key-small", () => put(this.code + c))); keys.append(btn("Erase", "key-small", () => put(this.code.slice(0, -1))));
    const rn = el("div", "row"); rn.append(el("span", "lab", "Name"), name); const rc = el("div", "row"); rc.append(el("span", "lab", "Room code"), code); more.append(rn, rc, keys, ...a.voiceRows()); let line = null;
    const set = () => { if (this.online && !line) more.append(line = serverLine(base)); for (const [v, b] of opts) b.setAttribute("aria-pressed", this.online === v); more.hidden = !this.online; rc.hidden = keys.hidden = this.online !== "join";
      if (this.what) this.what.hidden = !!this.online;
      note.textContent = this.online === "host" ? "Pick a trail and the room's code shows. Your friends choose Split screen, Join a room, or Play with friends if they drive alone. Up to four drivers." : this.online === "join" ? "Two seats have to be free. The trail is the one the host picked." : "Another computer can join you, with a split screen of its own: four drivers on one trail."; };
    set(); box.append(r, note, more); return [box];
  }
  // Something with the room server, with a sheet up meanwhile and the reason if it does not work.
  async _open(fn) {
    if (this._busy) return; this._busy = true; const a = this.app, msg = this._msg = el("p", "net-msg", "Reaching the game server…"), key = btn("Cancel", "", () => { this._busy = null; this._leaveRoom(); a.closeSheet(); }), turn = this._turn = {}; msg.setAttribute("role", "status");
    a.openSheet(el("h2", null, this.online === "host" ? "Opening a room" : "Joining the room"), msg, key);
    try { const trail = await fn(turn); if (this._turn !== turn || !this._busy) return; this._busy = null; a.closeSheet(); this.begin(trail); }
    catch (e) { if (this._turn !== turn || !this._busy) return; this._busy = null; this._leaveRoom(); msg.textContent = String(e.message || e); key.textContent = "OK"; }
  }
  // Two links to the server, one a driver. `first` takes player 1's seat; player 2 joins that same room.
  async _seats(turn, host, first, taken) {
    const a = this.app, nets = this._nets = [0, 1].map(() => new Net(serverBase(a.params))), slow = t => { this._msg.textContent = t; };
    await Promise.all(nets.map(n => n.open(slow))); if (this._turn !== turn || !this._busy) { for (const n of nets) n.close(); throw new Error("Cancelled."); }
    const drivers = await taken(nets[0]), mine = (a.save.name || "").replace(/[^\p{L}\p{N} _.'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12).trim() || (host ? "Host" : "Guest");
    let names; for (const add of ["", "B", "C", "D"]) { names = [1, 2].map(n => mine + add + " P" + n); if (!drivers.some(d => names.includes(d.name))) break; }
    const info = n => ({ name: names[n - 1], rig: new Seat(this, n).save().rig, gear: [] }); this.room = null;
    await first(nets[0], info(1)); await nets[1].join(nets[0].code, info(2)); nets[0].drivers = nets[0].drivers.filter(d => !names.includes(d.name));
    if (this._turn !== turn || !this._busy) { for (const n of nets) n.close(); throw new Error("Cancelled."); }
    this.room = { code: nets[0].code, host, nets, names }; for (const n of nets) n.onTrail = (t, leg) => this._went(t, leg); a.joinVoice(nets[0]);      // one microphone and one set of speakers for the two of them, on player 1's seat
    return nets[0].trail;
  }
  async _host(trailId) { if (!canHost(trailId)) throw new Error("This place cannot be driven online. Pick another one, or choose Just us."); return this._seats(this._turn, true, (n, info) => n.create(trailId, info), async () => []); }
  _join(code) {
    return this._seats(this._turn, false, (n, info) => n.join(code, info), async n => {
      const r = await n.peek(code); if (!placeIn(this.app.catalog, r.trail)) throw new Error("That room is on a trail this copy of the game does not have.");
      if (r.drivers.length > 2) throw new Error(r.full ? "That room is full." : "That room has one seat left, and a split screen needs two."); return r.drivers;
    });
  }
  _leaveRoom() { for (const n of this._nets || []) n.close(); this._nets = null; this.room = null; }

  // A trail was picked: both halves open, each at its own Garage.
  begin(trailId) {
    if (this.root) return; if (this.online === "host" && !this.room) return this._open(() => this._host(trailId)); const a = this.app; this.trail = this.room ? this.room.nets[0].trail : trailId; this.leg = this.room ? this.room.nets[0].leg : 0; this.crew = null; this.heat = null; this.waiting = []; this.files.clear(); this.draw = null;
    this.seats = [new Seat(this, 1), new Seat(this, 2)]; this.seats[0].net.peer = this.seats[1].net; this.seats[1].net.peer = this.seats[0].net;
    for (const s of this.seats) { s.net.goto = t => this.goto(t); s.net.leg = this.leg; }
    window.__rhSplit = this; a.menu.hidden = true; a.padUI.asleep = a.padUI.pads.asleep = true;
    const root = this.root = el("div", "split " + this.cfg.layout);
    for (const s of this.seats) {
      const q = new URLSearchParams(); q.set("seat", s.n); for (const k of ["hook", "post", "photo", "reflect", "grass", "seed", "stuck"]) if (a.params.get(k)) q.set(k, a.params.get(k));
      const half = el("div", "split-half"), f = s.frame = el("iframe"); f.title = s.name; f.allow = "autoplay; gamepad; fullscreen"; f.src = location.pathname + "?" + q;
      const lost = s.lostBox = el("div", "split-lost"); lost.hidden = !this.pads.lost(s.n); lost.setAttribute("role", "alert"); lost.append(el("b", null, s.name + "'s controller dropped out"), el("span", null, "Press any button on it, or on another controller, to take over."), btn("Use the keyboard", "key-small", () => { this.pads.takeKeys(s.n); this._changed(); }));
      half.append(f, lost); root.append(half);
    }
    document.body.append(root);
  }
  // In a room both seats are taken again with the rigs just picked, one after the other, before either half places its rig by them.
  async launch() {
    const seats = this.seats; if (this.room && !seats.every(s => s.net.same(s.picked))) for (const s of seats) { try { await s.net.sit(s.picked); } catch (e) { s.app.padUI.say(String(e.message || e)); } }
    if (this.seats === seats && seats.every(s => s.ready)) for (const s of seats) if (s.onGo) s.onGo();
  }
  // The next trail, picked in either half: both go there in the rigs and seats they have, and in a room so does everyone else.
  async goto(trail) {
    const R = this.room, h = R && R.nets.find(n => n.code && n.isHost); if (!R || !R.nets.some(n => n.code)) return this._went(trail, this.leg + 1);
    if (!h) throw new Error("The host of the room picks the next trail."); await h.move(trail);
  }
  // (told twice in a room, once by each seat: gone to once)
  _went(trail, leg) {
    if (leg <= this.leg || !this.root || this.ending) { if (!this.root) { this.trail = trail; this.leg = leg; } return; }
    this.leg = leg; this.trail = trail; this.files.clear(); for (const s of this.seats) { s.loaded = false; s.net.trail = trail; s.net.leg = leg; }
    this.wake(); for (const s of this.seats) if (s.net.on && s.app && !s.app._shut) s.app.moved(s.net);
  }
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
      for (const s of this.seats) { try { if (s.app) s.app.shut(); } catch (e) { console.error(e); } s.net.on = s.net.up = false; s.net._off(); }
      const joined = this.room && !this.room.host; this._leaveRoom();
      this.root.remove(); this.root = null; this.seats = []; this.files.clear(); this.waiting = []; window.__rhSplit = null; this.ending = false;
      const a = this.app; a.padUI.wake(); if (joined || this.trail === PIT) this.lobby(); else a.pickTrail(a.pickedState);
    }, 0);
  }
}
