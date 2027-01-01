// The black box: what the game was doing when it stopped (the owner, 2027-01-01: "it crashed on me twice").
//
// iOS closes a page that holds too much, with no word to the page, and opens it again at the start. So the game keeps a
// note of where it is, and marks it "out" when it is left the ordinary way (hidden, closed, another app). A note that is
// not marked out when the game opens means it was closed in the middle of something. What then happens (js/app.js):
//   - a plain drive can be carried on where it was: `Box.drive` is written every few seconds, and when the game is left;
//   - a phone or tablet runs lighter for a day: no menu picture kept in hand, a slightly smaller picture on the trail;
//   - Settings, Picture lists the last few, to read out or copy.
// A second tab of the game holds its own lock (navigator.locks), so that its note is not taken for a crash.
// No three.js in here, so tests/black-box.mjs can run it in Node.
const HERE = "rig-hero-here", LOG = "rig-hero-closed", DRIVE = "rig-hero-drive", DAY = 864e5, KEEP = 8, STALE = 2 * DAY;
const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };      // (private mode, or something else wrote there)
const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode, or full */ } };

export const Box = {
  now: null, last: null, lock: "",
  // At the start, before anything is noted: was the game closed in the middle of something? Resolves to that note or null.
  async open(info = {}) {
    const was = read(HERE), id = Math.random().toString(36).slice(2), L = typeof navigator !== "undefined" && navigator.locks; this.lock = "rig-hero-" + id; let other = false;
    if (L) try { L.request(this.lock, () => new Promise(() => {})).catch(() => {}); if (was && !was.out) { const q = await Promise.race([L.query(), new Promise(r => setTimeout(r, 1500, null))]); other = !q || q.held.some(l => l.name === "rig-hero-" + was.id); }      // (no answer in time: not known, so not called a crash)
    } catch (e) { /* not allowed here: then the note is all there is */ }
    this.now = { id, from: Date.now(), at: Date.now(), doing: "opening", what: "", turns: 0, out: false, ...info }; write(HERE, this.now);
    if (!was || was.out || other || !was.doing) return null;
    this.last = was; write(LOG, [...this.log(), was].slice(-KEEP)); return was;
  },
  // What the game is doing from here on: "menu", "loading" or "driving", and where.
  doing(doing, what = "", more) { const n = this.now; if (!n) return; if (n.doing === doing && n.what === what && !more) return; if (doing === "menu") n.turns++; Object.assign(n, { doing, what, at: Date.now(), error: undefined }, more); write(HERE, n); },
  error(text) { const n = this.now; if (!n || n.error) return; n.error = String(text).slice(0, 160); write(HERE, n); },
  out(out) { const n = this.now; if (!n || n.out === out) return; n.out = out; n.at = Date.now(); write(HERE, n); },
  log() { const l = read(LOG); return Array.isArray(l) ? l.filter(e => e && e.doing) : []; },
  // Closed within the last day: once, or in the same kind of moment twice or more.
  lately(doing) { const t = Date.now() - DAY; return this.log().filter(e => e.at > t && (!doing || (doing === "drive") === (e.doing !== "menu" && e.doing !== "opening"))).length; },
  clear() { write(LOG, null); this.last = null; },
  // The drive to carry on with: { trail, rig, gear, name, k }
  get drive() { const d = read(DRIVE); return d && d.trail && d.k && Date.now() - d.at < STALE ? d : null; },
  set drive(d) { write(DRIVE, d && { ...d, at: Date.now() }); },
};
const two = n => String(n).padStart(2, "0");
export function line(e) {
  const d = new Date(e.at), mins = Math.round((e.at - e.from) / 6e4), where = e.doing === "menu" ? "in the menus" + (e.what ? " (" + e.what + ")" : "") : e.doing === "opening" ? "while opening" : e.doing === "loading" ? "loading " + e.what : "driving " + e.what;
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours() % 12 || 12}:${two(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}, ${where}, ${e.quality || "?"} graphics, open ${mins < 1 ? "under a minute" : mins + " min"}${e.turns > 1 ? ", " + e.turns + " menu screens" : ""}${e.error ? ". " + e.error : ""}`;
}
// A drive as it is now, in plain values: js/game.js puts it back with `resume`, at the same spot on the trail. Null where
// it cannot be: a race, a heist, a room with friends, anything with somebody else in it.
export function driveNote(g) {
  if (!g || !g.running || g.net || g.jobs || g.arena || g.drag || !g.canRedraw) return null;
  const k = Object.assign(g.snapshot(), { s: g.s, back: false, again: false, jobs: null, harm: null }); return { trail: g.trailId, rig: g.rig.id, gear: [...g.gear], name: g.world.meta.name, k };
}
// (a list written down turns "nothing yet" into null)
export const undo = k => Object.assign(k, { obState: (k.obState || []).map(x => x === null ? undefined : x) });
