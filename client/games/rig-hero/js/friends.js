// Getting friends into a room, and seeing how they are doing in it (owner, 2026-12-27, from a list he said yes to: wake the
// room server early, scan to join, a connection meter and a voice volume for each friend).
//  - serverLine: whether the room server is up, for the sheets about friends. While one is open the server is kept awake.
//  - roomSheet: the room's code as a QR code, and everyone in it: their connection (js/link.js) and how loud they are.
import { joinLink, offline, wake } from "./net.js";
import { qrPicture } from "./qr.js";
import { RIG } from "./rigs.js";
import { WORDS, tripLevel } from "./link.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
// Runs draw() now and every ms while `at` is on the page.
function live(at, ms, draw) { draw(); let was = false; const t = setInterval(() => { if (!at.isConnected) { if (was) clearInterval(t); return; } was = true; draw(); }, ms); }

const SAYS = { "": "", off: "No internet connection. Driving with friends needs one; driving alone does not.", waking: "Waking the game server. After a quiet spell this takes up to a minute. You can carry on here meanwhile.", ready: "The game server is ready.", down: "The game server does not answer. Check your internet connection. Trying again…" };
export function serverLine(base) {
  const p = el("p", "sub server-line"); p.setAttribute("role", "status"); const t0 = performance.now();
  live(p, 500, () => { const is = offline(base) ? "off" : wake(base); if (is === "waking" && performance.now() - t0 < 1200) return; put(p, SAYS[is]); p.dataset.is = is; });      // (awake, it answers before there is anything to say)
  return p;
}

function bars() { const b = el("span", "bars"); b.setAttribute("aria-hidden", "true"); b.append(el("i"), el("i"), el("i")); return b; }
const MOST = 4, STEP = 0.25;
// o.fresh: the host has just opened the room. o.menu: opened from the pause menu, and goes back there.
export function roomSheet(app, o = {}) {
  const g = app.game, net = g ? g.net : app.seat && app.seat.room ? app.seat.net : null; if (!net || net.local) return;
  const code = net.code || net.label, V = app.voice, url = joinLink(code, app.params), pic = qrPicture(url, "QR code to join room " + code), list = el("div", "friends"), rows = new Map();
  // ---- the code
  const card = el("div", "invite"), side = el("div"), say = el("p", "sub"), share = btn(navigator.share ? "Send the link" : "Copy the link", "key-small", async () => {
    try { if (navigator.share) await navigator.share({ title: "Rig Hero", text: "Join my room in Rig Hero: " + code, url }); else { await navigator.clipboard.writeText(url); share.textContent = "Copied"; setTimeout(() => { share.textContent = "Copy the link"; }, 2000); } }
    catch (e) { if (e.name !== "AbortError") say.textContent = "The link could not be copied. Read out the code instead."; }
  });
  side.append(el("p", "kicker", "Room code"), el("b", "invite-code", code), el("p", "sub", "Point a phone or tablet's camera at the square to join. Or open Play with friends and type the code."), share); if (pic) card.append(pic); card.append(side);
  // ---- one line a driver: name and rig, connection, loudness
  const row = id => {
    const r = el("div", "friend"), name = el("b"), rig = el("span", "sub"), who = el("div", "friend-who"), link = el("div", "friend-link"), b = bars(), t = el("span"), loud = el("div", "friend-loud"), pct = el("span");
    const turn = d => { const v = V.volume(id); if (v == null) return; V.setVolume(id, Math.round((v + d) / STEP) * STEP); draw(); }, less = btn("−", "key-small", () => turn(-STEP)), more = btn("+", "key-small", () => turn(STEP));
    who.append(name, rig); link.append(b, t); loud.append(el("span", "sub", "Voice"), less, pct, more); r.append(who, link, loud); return { r, name, rig, link, b, t, loud, pct, less, more };
  };
  const line = (id, d) => {
    let x = rows.get(id); if (!x) rows.set(id, x = row(id)); put(x.name, d.name); put(x.rig, d.rig); x.link.dataset.level = d.level == null ? "" : d.level; put(x.t, d.text); x.b.hidden = d.level == null;
    const v = id === "me" ? null : V.volume(id); x.loud.hidden = v == null; x.r.classList.toggle("talks", id === "me" ? !!V.me : V.talking(id));
    if (v != null) { put(x.pct, v ? Math.round(v * 100) + "%" : "Silent"); x.less.setAttribute("aria-label", "Turn " + d.name + " down"); x.more.setAttribute("aria-label", "Turn " + d.name + " up"); }
    return x.r;
  };
  const rigName = id => RIG[id] ? RIG[id].name : "", draw = () => {
    const now = performance.now() / 1000, seen = ["me"], own = g ? net : net.room, info = own.info || {}, up = own.up, ms = own.ms || 0, here = new Map(); for (const d of net.drivers || []) here.set(d.id, { name: d.name, rig: d.rig });
    if (!g && !here.has(net.peer.you)) here.set(net.peer.you, net.peer.room.info || { name: app.seat.other, rig: "" });      // (in the Garage the two halves are not linked yet)
    if (g) { for (const id of [...here.keys()]) if (!g.remotes.has(id)) here.delete(id); for (const [id, r] of g.remotes) if (r) here.set(id, { name: r.name, rig: r.rig.id, r }); else if (!here.has(id)) here.set(id, { name: "A friend", rig: "" }); }
    const want = [line("me", { name: (info.name || "You") + (info.name ? " (you)" : ""), rig: rigName(info.rig), level: !up ? 0 : ms ? tripLevel(ms) : null, text: !up ? "Offline" : ms ? WORDS[tripLevel(ms)] + " · " + ms + " ms" : "" })];
    for (const [id, d] of here) {
      const near = d.r ? d.r.near : !!net.peer && id === net.peer.you, n = d.r && !near ? d.r.link.level(now, g.stood) : null, trip = d.r ? d.r.link.ms : 0; seen.push(id);
      want.push(line(id, { name: d.name, rig: rigName(d.rig), level: n, text: near ? "On this screen" : n == null ? g ? "Getting ready" : "In the room" : WORDS[n] + (!n ? "" : tripLevel(trip) > n ? " · uneven" : trip ? " · " + trip + " ms" : "") }));
    }
    for (const [id, x] of rows) if (!seen.includes(id)) { x.r.remove(); rows.delete(id); }
    want.forEach((r, i) => { if (list.children[i] !== r) list.insertBefore(r, list.children[i] || null); });
    const n = want.length, full = n >= MOST; card.hidden = full || !own.code; if (!own.code) put(say, "The room is closed."); else if (full) put(say, "The room is full: four drivers."); else if (n < (net.pair ? 3 : 2)) put(say, "Waiting for a friend…"); else if (!/could not/.test(say.textContent)) put(say, n + " drivers in the room. There is space for " + (MOST - n) + " more.");
  };
  say.setAttribute("role", "status");
  const go = o.menu ? btn("Back", "key-amber", () => app.paused(true)) : g ? btn("Drive", "key-amber", () => g.togglePause()) : btn("Done", "key-amber", () => app.closeSheet());
  app.openSheet(el("h2", null, o.fresh ? "Your room is open" : "Friends"), card, say, list, el("p", "sub", "The bars show how good each connection is. ms is the time to the game server and back. Uneven: it comes in bursts."), ...app.voiceRows(), go);
  go.classList.add("stay"); go.focus({ preventScroll: true }); live(list, 400, draw);
}
