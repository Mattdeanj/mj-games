// Online convoy: the link to the MJ Games server (Socket.IO namespace "/rig").
// Each browser drives its own rig and tells the room where it is; this file only connects, asks and passes on.
// Where the server is: ?server=https://host[/base], else <meta name="rh-server" content="...">, else the site
// the page came from when that site is the game server (the page lives under /client/games/rig-hero/).
// The meta tag may hold a path on the same site ("/api/rig": the MJ Games site, where the rooms run as a function).
// A copy with no server (the offline copy, a plain file host) has no online convoy: serverBase() is "".
// Only a WebSocket is used: on a host that runs several copies of the server, each long-poll request could reach a
// different copy, while a socket stays on one.
// The rooms may run on their own small server (Render's free plan), which sleeps after 15 quiet minutes and takes about
// a minute to wake: the first connection is given that long, and the sheet says what is going on meanwhile.
import { HEISTS } from "./heist-cities.js";

const TIMEOUT = 8000, WAKE = 90000, SLOW = 4000, TRIP_MS = 3000;
const FULL_AGAIN = 5000, FULL_TRIES = 14;      // coming back to a full room: how often, and how many times, to ask again
// the places a room can be on (TRAIL_ID in server/rigRooms.ts)
export const canHost = id => /^[tkp]\d/.test(id);
// The demolition derby as a place for a room (js/derby.js): the pit is on the freestyle arena's ground (k4), but the two are not the same place.
// Hunted (js/hunted.js) is the Amazon mud road (k10) in the same way, and the heists with friends (js/heist-net.js) the two cities.
export const PIT = "k99", HUNT = "k98", groundOf = id => id === PIT ? "k4" : id === HUNT ? "k10" : HEISTS[id] ? HEISTS[id][0] : id;
export const placeIn = (catalog, id) => { const t = catalog.trails.find(x => x.id === groundOf(id) && x.built); return t && id === PIT ? Object.assign({}, t, { id: PIT, name: "Demolition derby" }) : t && id === HUNT ? Object.assign({}, t, { id: HUNT, name: "Hunted" }) : t && HEISTS[id] ? Object.assign({}, t, { id, name: HEISTS[id][1] }) : t; };
// where a driver stands among everyone in the room, 0 to 3, the same on every screen: the order the seats were taken
export function slotOf(you, ids) { const n = x => +String(x).replace(/\D/g, "") || 0; return ids.filter(i => i !== you && n(i) < n(you)).length; }
const GAP = 180;      // the server turns away a driver's messages that come closer together than 150 ms: they wait their turn here
const away = base => { try { return new URL(base).origin !== location.origin; } catch (e) { return false; } };
// The device itself knows it has no connection: said at once, not after a minute and a half of waiting for a server to wake.
export const offline = base => away(base) && navigator.onLine === false;
// Wake a sleeping room server ahead of the first Host or Join: as the menu opens for a driver who has been online before, and
// as anything about friends opens. Asked again until it answers, and again after a while, so it does not fall asleep under a
// driver who is still picking. Answers with what is known: "" (a server on this site, never asleep), "waking", "ready" or "down".
const FRESH = 5 * 60000, SLEEPS = 14 * 60000, KNOCK = 40000, REST = 3000, GIVE_UP = 150000;      // ms: an answer holds good, the server may have gone back to sleep, one request may take, between two, and in all
const servers = new Map();
export function wake(base) {
  if (!base || !away(base)) return ""; const at = new URL(base).origin, now = Date.now(); let s = servers.get(at); if (!s) servers.set(at, s = { is: "", t: 0 });
  if (s.is === "waking" || s.is === "ready" && now - s.t < FRESH || s.is === "down" && now - s.t < 4 * REST) return s.is;
  if (s.is !== "ready" || now - s.t > SLEEPS) s.is = "waking"; s.t = now;      // (a server that answered minutes ago is still up: nothing to report)
  (async () => {
    for (const t0 = now; ;) {
      try { const c = new AbortController(), k = setTimeout(() => c.abort(), KNOCK), r = await fetch(at + "/healthz", { cache: "no-store", signal: c.signal }), ok = r.ok && (await r.text()).trim() === "ok"; clearTimeout(k); if (ok) { s.is = "ready"; break; } } catch (e) { /* asleep, or no connection */ }
      if (Date.now() - t0 > GIVE_UP) { s.is = "down"; break; } s.is = "waking"; await new Promise(r => setTimeout(r, REST));
    }
    s.t = Date.now();
  })();
  return s.is;
}
// the link that lands a friend in a room: it is what the QR code says
export function joinLink(code, params) { const u = new URL(location.origin + location.pathname), s = params && params.get("server"); u.searchParams.set("room", code); if (s) u.searchParams.set("server", s); return u.href; }

export function serverBase(params) {
  const clean = s => String(s || "").trim().replace(/\/+$/, "");
  const q = params && params.get("server"); if (q) return /^https?:\/\//.test(q) ? clean(q) : "";
  const m = document.querySelector('meta[name="rh-server"]'); if (m && m.content) return clean(new URL(m.content, location.href).href);
  const i = location.pathname.indexOf("/client/games/rig-hero");
  return i >= 0 && /^https?:$/.test(location.protocol) ? location.origin + location.pathname.slice(0, i) : "";
}
// a signed-in MJ Games player keeps their name; everyone else drives as a guest
function token() { try { const s = JSON.parse(localStorage.getItem("naval-warfare-auth") || "null"); return s && s.token ? s.token : ""; } catch (e) { return ""; } }

let lib = null;
function library() { return lib || (lib = import("../vendor/socket.io.esm.min.js").catch(e => { lib = null; throw new Error("Can't load the online part of the game."); })); }

export class Net {
  constructor(base) {
    this.drivers = []; this.base = base; this.sock = null; this.code = ""; this.you = ""; this.info = null; this.up = false; this.ms = 0; this._trips = [];      // ms: the round trip to the server, 0 while it is not known
    this.onJoined = this.onLeft = this.onState = this.onEvent = this.onLink = this.onRoster = this.onPit = this.onDig = this.onRuin = null;
    // the host picks the next trail and everyone goes there in the seat they have. onTrail: the room has moved (leg counts the moves)
    this.trail = ""; this.leg = 0; this.host = this.key = ""; this.onTrail = this.onHost = null;
    this._q = []; this.lag = 0;      // messages waiting their turn; seconds a message takes to the server, measured on their answers
    // voice chat (voice.js) listens here, apart from the game: it goes on while a trail loads and in the pause menu
    this.onVoice = this.onSignal = this.onTalk = this.onTalkFull = this.onGone = this.onSeated = this.onClosed = null;
  }
  async open(onSlow) {
    if (this.sock) return;
    if (offline(this.base)) throw new Error("Connect to the internet, then try again.");
    const { io } = await library();
    // A base with a path (the site's /api/rig function) is the socket's whole address: Vercel sends only that exact
    // path to the function, so nothing may be added after it. A bare host is the Node server, at /socket.io.
    const u = new URL(this.base), sub = u.pathname.replace(/\/+$/, "");
    const sock = this.sock = io(u.origin + "/rig", { path: sub || "/socket.io", addTrailingSlash: !sub, auth: cb => cb({ token: token() }), transports: ["websocket"] });
    sock.on("rig:joined", d => { this.drivers = this.drivers.filter(x => x.id !== d.id).concat(d); if (this.onJoined) this.onJoined(d); });
    sock.on("rig:trail", r => this._moved(r)); sock.on("rig:host", d => { this.host = d.id; if (this.onHost) this.onHost(); });
    sock.on("rig:left", d => { this.drivers = this.drivers.filter(x => x.id !== d.id); if (this.onLeft) this.onLeft(d.id); if (this.onGone) this.onGone(d.id); });
    sock.on("rig:state", (id, a) => this.onState && this.onState(id, a));
    sock.on("rig:event", e => this.onEvent && this.onEvent(e));
    sock.on("rig:pit", (id, a) => { const on = a[0] === -8 ? this.onDig : a[0] === -9 ? this.onHunt : a[0] === -10 ? this.onHeist : a[0] === -11 ? this.onRuin : this.onPit; if (on) on(id, a); });      // (-8: ground that has been dug, js/earth-link.js; -9: Hunted, js/hunted.js; -10: a heist, js/heist-net.js; -11: what weapons have broken, js/ruin-link.js)
    sock.on("rig:voice", d => this.onVoice && this.onVoice(d));
    sock.on("rig:signal", (id, d) => this.onSignal && this.onSignal(id, d));
    sock.on("rig:talk", (id, a) => this.onTalk && this.onTalk(id, a));
    sock.on("rig:talkfull", () => this.onTalkFull && this.onTalkFull());
    sock.on("disconnect", () => { this.up = false; if (this.onLink) this.onLink(false); });
    // after a dropped connection the server has forgotten this driver: take the seat again
    sock.on("connect", () => {
      const again = this.code && !this.up; if (!again) { this.up = true; return; }
      // (a full room is usually full of this driver's own old seat, until the server notices that connection has gone)
      const ask = left => { if (this.sock !== sock || !sock.connected || this.up) return; this._ask("join", Object.assign({ code: this.code, revive: true, trail: this.trail, leg: this.leg, key: this.key }, this.info)).then(r => {
        if (this.sock !== sock) return;
        if (r.error) { if (!sock.connected) return; if (left > 0 && /full/.test(r.error)) { setTimeout(ask, FULL_AGAIN, left - 1); return; } this.code = ""; if (this.onClosed) this.onClosed(); if (this.onLink) this.onLink(false, r.error); return; }      // (the room is lost for good: the microphone closes with it)
        this.up = true; this.you = r.you; this.host = r.host; this.drivers = r.drivers; if (this.onRoster) this.onRoster(r.drivers); if (this.onLink) this.onLink(true); if (this.onSeated) this.onSeated(); if (this.onHost) this.onHost(); this._moved(r);      // (the room may have gone to another trail meanwhile)
      }); };
      ask(FULL_TRIES);
    });
    this.beat = setInterval(() => this._time(), TRIP_MS);
    // a server on this site answers at once or not at all; one of its own may be asleep, so the socket keeps trying
    const far = away(this.base);
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("Can't reach the game server.")), far ? WAKE : TIMEOUT);
      const slow = far && onSlow ? setTimeout(() => onSlow("Waking the game server. After a quiet spell this takes up to a minute…"), SLOW) : 0;
      const done = () => { clearTimeout(t); clearTimeout(slow); sock.off("connect_error", bad); };
      const bad = e => { const no = /Unauthorized/.test(e && e.message); if (far && !no) return; done(); rej(new Error(no ? "Sign in on the MJ Games site to drive online." : "Can't reach the game server.")); };
      sock.once("connect", () => { done(); res(); }); sock.on("connect_error", bad);
    }).catch(e => { this.close(); throw e; });
  }
  // How long the server takes to answer: the quickest of the last three (a device busy loading a trail reads an answer late). A server from before this never does: ms stays 0.
  _time() {
    const s = this.sock; if (!s || !s.connected || !this.code) return; const t = performance.now(), T = this._trips;
    s.timeout(5000).emit("rig:ping", e => { if (e && !T.length || this.sock !== s) return; T.push(e ? 5000 : Math.max(1, performance.now() - t)); if (T.length > 3) T.shift(); this.ms = Math.round(Math.min(...T)); });
  }
  _ask(ev, p) {
    return new Promise(res => {
      if (!this.sock || !this.sock.connected) return res({ error: "Not connected to the game server." });
      const t = setTimeout(() => res({ error: "The server didn't answer. Check your connection." }), TIMEOUT);
      this.sock.emit("rig:" + ev, p, r => { clearTimeout(t); res(r || { error: "The server didn't answer." }); });
    });
  }
  async _seat(ev, p, info) {
    const r = await this._ask(ev, Object.assign({ leg: this.leg, key: this.key }, p, info)); if (r.error) throw new Error(r.error);
    this.code = r.code; this.you = r.you; this.info = info; this.trail = r.trail; this.leg = r.leg || 0; this.host = r.host || ""; if (r.key) this.key = r.key; this.drivers = r.drivers; if (this.onSeated) this.onSeated(); if (this.onHost) this.onHost(); return r;
  }
  get isHost() { return !!this.host && this.host === this.you; }
  get hostName() { const d = this.drivers.find(x => x.id === this.host); return d ? d.name : ""; }
  // The host's pick: everyone in the room goes to this trail. Throws the reason when it does not work.
  async move(trail) { let r; for (let k = 0; k < 4; k++) { r = await this._ask("trail", { trail }); if (!/fast/.test(r.error || "")) break; await new Promise(f => setTimeout(f, GAP)); } if (r.error) throw new Error(r.error); this._moved(r); }
  _moved(r) { const leg = r.leg || 0; if (!r.trail || (leg === this.leg && r.trail === this.trail)) return; this.leg = leg; this.trail = r.trail; if (this.onTrail) this.onTrail(r.trail, leg); }
  get slot() { return slotOf(this.you, this.drivers.map(d => d.id)); }
  // info: { name, rig, gear }
  create(trail, info) { return this._seat("create", { trail }, info); }
  join(code, info) { return this._seat("join", { code }, info); }
  async peek(code) { const r = await this._ask("join", { code, peek: true }); if (r.error) throw new Error(r.error); return r; }
  state(a) { if (this.up && this.code) this.sock.volatile.emit("rig:state", a); }
  event(kind, more) { if (!this.up || !this.code) return; this._q.push(Object.assign({ kind }, more)); if (!this._sending) this._send(); }
  // The demolition derby's own messages (js/derby-link.js): numbers only. loose: one that may be lost. canPit: does this server carry them?
  pit(a, loose) { if (this.up && this.code) (loose ? this.sock.volatile : this.sock).emit("rig:pit", { a, v: loose ? 1 : 0 }); }
  async canPit() { const r = await this._ask("pit", { a: [] }); return !!r.ok || /fast/.test(r.error || ""); }
  // One message at a time, each when the one before has been answered: two in a row (over the line, and the trail finished) both arrive.
  _send() {
    const m = this._q[0], sock = this.sock, t0 = performance.now(); this._sending = !!m && !!sock && this.up; if (!this._sending) { this._q = []; return; }
    let over = false; const next = again => { if (over) return; over = true; clearTimeout(t); if (!again) this._q.shift(); setTimeout(() => this._send(), Math.max(0, GAP - (performance.now() - t0))); }, t = setTimeout(next, 1500);
    sock.emit("rig:event", m, r => { if (over) return; const ms = performance.now() - t0; this.lag = this.lag ? this.lag * 0.7 + ms / 2000 * 0.3 : ms / 2000; next(r && /fast/.test(r.error || "")); });
  }
  // voice chat: on, off or muted (answers who else has it on) · an introduction for one driver · sound for some of them
  voice(on, muted) { return this._ask("voice", { on, muted }); }
  signal(to, d) { if (this.up && this.code) this.sock.emit("rig:signal", { to, d }); }
  talk(to, a) { if (this.up && this.code) this.sock.volatile.emit("rig:talk", { to, a }); }
  close() { if (this.onClosed) this.onClosed(); const s = this.sock; clearInterval(this.beat); this.sock = null; this.code = ""; this.up = false; this.ms = 0; this._trips = []; if (s) { try { s.emit("rig:leave", {}); s.disconnect(); } catch (e) { /* already gone */ } } }
}
