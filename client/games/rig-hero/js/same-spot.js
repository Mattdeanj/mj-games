// Another Graphics setting in the middle of a drive (the owner, 2026-12-29: "I don't think settings are adjusting in game like
// graphics and daytime"). What Low, Medium and High draw is built when a trail loads, so the trail is loaded again and the drive
// put back exactly as it was: the rig where it stood and moving as it moved, its switches, the ground it has dug or rutted, the
// view. Game.snapshot and Game.resume carry the run itself (clock, obstacles, gear uses, damage), as for a change of rig.
// Time of day and weather need none of this: Game.setHour.
// No three.js in here, so tests/same-spot.mjs can run it in Node.

// Lines and straps end at somebody else, and what the rig is made of is made again.
const NOT = new Set(["rig", "world", "gear", "kit", "eng", "harm", "events", "winch", "strap", "strap2", "mire", "push", "rain", "fine"]), SELF = new Set(["g", "veh", "v", "w"]);      // SELF: a part's way back to its rig (the rig's own `v` and `w` are lists)
const list = a => Array.isArray(a) || ArrayBuffer.isView(a), plain = o => !!o && (Object.getPrototypeOf(o) === Object.prototype);
const fresh = o => { const n = {}; for (const k of Object.keys(o)) { const q = o[k]; if (q === null || typeof q !== "object" && typeof q !== "function") n[k] = q; else if (list(q)) n[k] = q.slice(); else if (plain(q)) n[k] = fresh(q); } return n; };
// Another rig held by this one, or a list of them (everybody near it, in a room or a race): theirs, and they point back at this one.
const other = a => !!a && typeof a === "object" && (Array.isArray(a) ? a.some(other) : !!(a.rig && a.wheels && a.p));
const skip = (k, a) => NOT.has(k) || other(a) || typeof a === "function" || SELF.has(k) && a && typeof a === "object" && !list(a);
// leave, on a part: what it holds of the place it is in (Kestrel's buildings and webs). Each place builds its own, and they point round in circles.
// A rig as it is at this moment, apart from the one that is driven: putting the old drive away lands a rig that flies and mends one that is broken.
export function still(o) {
  if (!o || typeof o !== "object" || o instanceof Map || o instanceof Set) return o; if (ArrayBuffer.isView(o)) return o.slice(); if (Array.isArray(o)) return o.map(still);
  const n = Object.create(Object.getPrototypeOf(o)); for (const k of Object.keys(o)) if (!skip(k, o[k]) && !(o.leave && o.leave.has(k))) n[k] = still(o[k]); return n;
}
// Everything that changes as `from` is driven, put into `to`: the same rig with the same gear, just built.
export function copyState(from, to) {
  if (from === to) return;
  for (const k of Object.keys(from)) {
    const a = from[k], b = to[k]; if (skip(k, a) || from.leave && from.leave.has(k)) continue;
    if (a === null || typeof a !== "object") { if (a !== undefined && (b === null || typeof b !== "object")) to[k] = a; else if (a === null) to[k] = null; continue; }
    if (list(a)) { if (!b) { if (!a.some(q => q && typeof q === "object")) to[k] = a.slice(); continue; } if (!list(b)) continue; if (!ArrayBuffer.isView(a) && a.some(q => q && typeof q === "object")) { if (a.length === b.length) a.forEach((q, i) => { if (q && b[i]) copyState(q, b[i]); }); } else { if (!ArrayBuffer.isView(b) && b.length !== a.length) b.length = a.length; for (let i = 0; i < a.length; i++) if (b[i] !== a[i]) b[i] = a[i]; } continue; }      // (only what differs is written: many of these are tables every rig shares)
    if (plain(a) && !b) { to[k] = fresh(a); continue; }      // (a rig in the air: how it is flying)
    if (b && typeof b === "object" && Object.getPrototypeOf(a) === Object.getPrototypeOf(b) && !(a instanceof Map) && !(a instanceof Set)) copyState(a, b);
  }
}
// The ground as the drive has left it: ruts, loose rocks, what was dug or heaped up. Before anything of the new trail is drawn.
export function copyGround(from, to) {
  to.ruts = from.ruts; to.rutN = from.rutN; to._rb = null; to._rbk = -1;
  if (from.works) { const W = to.works = from.works; W.w = to; for (const k of W.sq.keys()) W.touched.add(k); W.version++; }
  from.rocks.forEach((r, i) => { const q = to.rocks[i]; if (!q || !r.home || !q.home || r[0] === q[0] && r[1] === q[1]) return; to._gridRock(q, false); q[0] = r[0]; q[1] = r[1]; to._gridRock(q, true); if (!q.dirty) { q.dirty = true; to.moved.push(q); } });
}
