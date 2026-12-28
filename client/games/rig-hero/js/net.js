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
const TIMEOUT = 8000, WAKE = 90000, SLOW = 4000;
const FULL_AGAIN = 5000, FULL_TRIES = 14;      // coming back to a full room: how often, and how many times, to ask again
// the places a room can be on (TRAIL_ID in server/rigRooms.ts)
export const canHost = id => /^[tkp]\d/.test(id);
// where a driver stands among everyone in the room, 0 to 3, the same on every screen: the order the seats were taken
export function slotOf(you, ids) { const n = x => +String(x).replace(/\D/g, "") || 0; return ids.filter(i => i !== you && n(i) < n(you)).length; }
const away = base => { try { return new URL(base).origin !== location.origin; } catch (e) { return false; } };
// wake a sleeping room server ahead of the first Host or Join (asked as the "Drive with friends" sheet opens)
export function wake(base) { if (base && away(base)) fetch(new URL(base).origin + "/healthz", { mode: "no-cors", cache: "no-store" }).catch(() => {}); }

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
    this.drivers = []; this.base = base; this.sock = null; this.code = ""; this.you = ""; this.info = null; this.up = false;
    this.onJoined = this.onLeft = this.onState = this.onEvent = this.onLink = this.onRoster = null;
    // voice chat (voice.js) listens here, apart from the game: it goes on while a trail loads and in the pause menu
    this.onVoice = this.onSignal = this.onTalk = this.onTalkFull = this.onGone = this.onSeated = this.onClosed = null;
  }
  async open(onSlow) {
    if (this.sock) return;
    const { io } = await library();
    // A base with a path (the site's /api/rig function) is the socket's whole address: Vercel sends only that exact
    // path to the function, so nothing may be added after it. A bare host is the Node server, at /socket.io.
    const u = new URL(this.base), sub = u.pathname.replace(/\/+$/, "");
    const sock = this.sock = io(u.origin + "/rig", { path: sub || "/socket.io", addTrailingSlash: !sub, auth: cb => cb({ token: token() }), transports: ["websocket"] });
    sock.on("rig:joined", d => this.onJoined && this.onJoined(d));
    sock.on("rig:left", d => { if (this.onLeft) this.onLeft(d.id); if (this.onGone) this.onGone(d.id); });
    sock.on("rig:state", (id, a) => this.onState && this.onState(id, a));
    sock.on("rig:event", e => this.onEvent && this.onEvent(e));
    sock.on("rig:voice", d => this.onVoice && this.onVoice(d));
    sock.on("rig:signal", (id, d) => this.onSignal && this.onSignal(id, d));
    sock.on("rig:talk", (id, a) => this.onTalk && this.onTalk(id, a));
    sock.on("rig:talkfull", () => this.onTalkFull && this.onTalkFull());
    sock.on("disconnect", () => { this.up = false; if (this.onLink) this.onLink(false); });
    // after a dropped connection the server has forgotten this driver: take the seat again
    sock.on("connect", () => {
      const again = this.code && !this.up; if (!again) { this.up = true; return; }
      // (a full room is usually full of this driver's own old seat, until the server notices that connection has gone)
      const ask = left => { if (this.sock !== sock || !sock.connected || this.up) return; this._ask("join", Object.assign({ code: this.code, revive: true, trail: this.trail }, this.info)).then(r => {
        if (this.sock !== sock) return;
        if (r.error) { if (!sock.connected) return; if (left > 0 && /full/.test(r.error)) { setTimeout(ask, FULL_AGAIN, left - 1); return; } this.code = ""; if (this.onClosed) this.onClosed(); if (this.onLink) this.onLink(false, r.error); return; }      // (the room is lost for good: the microphone closes with it)
        this.up = true; this.you = r.you; this.drivers = r.drivers; if (this.onRoster) this.onRoster(r.drivers); if (this.onLink) this.onLink(true); if (this.onSeated) this.onSeated();
      }); };
      ask(FULL_TRIES);
    });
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
  _ask(ev, p) {
    return new Promise(res => {
      if (!this.sock || !this.sock.connected) return res({ error: "Not connected to the game server." });
      const t = setTimeout(() => res({ error: "The server didn't answer. Check your connection." }), TIMEOUT);
      this.sock.emit("rig:" + ev, p, r => { clearTimeout(t); res(r || { error: "The server didn't answer." }); });
    });
  }
  async _seat(ev, p, info) {
    const r = await this._ask(ev, Object.assign({}, p, info)); if (r.error) throw new Error(r.error);
    this.code = r.code; this.you = r.you; this.info = info; this.trail = r.trail; this.drivers = r.drivers; if (this.onSeated) this.onSeated(); return r;
  }
  get slot() { return slotOf(this.you, this.drivers.map(d => d.id)); }
  // info: { name, rig, gear }
  create(trail, info) { return this._seat("create", { trail }, info); }
  join(code, info) { return this._seat("join", { code }, info); }
  async peek(code) { const r = await this._ask("join", { code, peek: true }); if (r.error) throw new Error(r.error); return r; }
  state(a) { if (this.up && this.code) this.sock.volatile.emit("rig:state", a); }
  event(kind, more) { if (this.up && this.code) this.sock.emit("rig:event", Object.assign({ kind }, more)); }
  // voice chat: on, off or muted (answers who else has it on) · an introduction for one driver · sound for some of them
  voice(on, muted) { return this._ask("voice", { on, muted }); }
  signal(to, d) { if (this.up && this.code) this.sock.emit("rig:signal", { to, d }); }
  talk(to, a) { if (this.up && this.code) this.sock.volatile.emit("rig:talk", { to, a }); }
  close() { if (this.onClosed) this.onClosed(); const s = this.sock; this.sock = null; this.code = ""; this.up = false; if (s) { try { s.emit("rig:leave", {}); s.disconnect(); } catch (e) { /* already gone */ } } }
}
