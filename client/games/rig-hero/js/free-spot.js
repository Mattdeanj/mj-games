// A free place on the driving screen for something that opens over it: the inside job's panel, "Look inside", the crew's calls.
// Every rig has controls of its own (pedals, sticks, a web slinger's keys, weapons, a gate, rows of gadgets), at a size that goes with the screen, so a
// place fixed in the style sheet always lay on somebody's. This looks at what is there and takes the nearest place to where the thing would like
// to be that touches none of it. (owner, 2027-01-01: "The drive controls are overlapping the interactive part ... make sure no controls overlap")
// `node tests/heist-touch.mjs` looks at it with every kind of controls on every screen.
const GAP = 6, INTO = /^(hud-(top|l|r|feet|msg)|pedals|actions|fires|squad|chop)$/, NOT = /^(web-aim|timeflash|gun-want|gun-lay|crewcalls|arenacall)$/;
// what you drive with, and the top row: never put away for a menu
const KEEP = ".pedal, .wstick, .steer, .climb, .sling-keys, .hud-top > *, .crewk";

// The boxes of everything that shows on the HUD (the rig controls hang out of theirs when it is squeezed)
export function taken(root) {
  const out = [], walk = box => { for (const e of box.children) { const c = e.classList[0] || ""; if (NOT.test(c)) continue; if (INTO.test(c)) { walk(e); continue; } const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; const s = getComputedStyle(e); if (s.visibility === "hidden" || +s.opacity < 0.05) continue; out.push({ e, l: r.left, t: r.top, r: r.right, b: c === "dash" ? Math.max(r.bottom, r.top + e.scrollHeight) : r.bottom }); } };
  walk(root); return out;
}
// The best left and top for w by h among the boxes, or null. near(x, y): how far that is from where it would like to be
export function spot(w, h, boxes, room, near) {
  const X = [room.l, room.r - w, (room.l + room.r - w) / 2], Y = [room.t, room.b - h]; for (const q of boxes) { X.push(q.r + GAP, q.l - GAP - w); Y.push(q.b + GAP, q.t - GAP - h); } let best = null, min = Infinity;
  for (const y of Y) if (y >= room.t - 0.5 && y + h <= room.b + 0.5) for (const x of X) if (x >= room.l - 0.5 && x + w <= room.r + 0.5) { const d = near(x, y); if (d < min && !boxes.some(q => x < q.r + GAP - 1 && x + w > q.l - GAP + 1 && y < q.b + GAP - 1 && y + h > q.t - GAP + 1)) { min = d; best = [x, y]; } }
  return best;
}

// Keeps one thing in such a place. near(w, h, room) gives the place it would like: [left, top, how much more up and down counts].
export class Spot {
  constructor(el, root, near) { this.el = el; this.root = root; this.near = near; this.key = ""; this.n = 0; this.away = []; }
  // once a frame while it shows (it looks again when something changed, and four times a second). `say`: what it shows, so that a new page of it is placed anew
  keep(say) {
    const R = this.root, k = say + innerWidth + "x" + innerHeight + R.className + (R.dataset.tight || ""); if (k === this.key && ++this.n % 15) return; const anew = k !== this.key; this.key = k; this.n = 0; this.back();
    const s = this.el.style, w = this.el.offsetWidth, h = this.el.offsetHeight; if (!w || !h) return; const p = getComputedStyle(R), f = v => parseFloat(v) || 0, room = { l: f(p.paddingLeft), t: f(p.paddingTop), r: innerWidth - f(p.paddingRight), b: innerHeight - f(p.paddingBottom) };
    const all = taken(R), [nx, ny, up = 1] = this.near(w, h, room), far = (x, y) => Math.abs(x - nx) + up * Math.abs(y - ny); let at = !anew && this.at && this.size === w + "x" + h && !this._on(all, w, h).length && this.at[1] + h <= room.b + 1 ? this.at : spot(w, h, all, room, far);
    // no room anywhere: what is not for driving makes way while this is open
    if (!at) at = spot(w, h, all.filter(q => q.e.matches(KEEP) || q.e.closest(".hud-top")), room, far) || [Math.max(room.l, Math.min(room.r - w, nx)), Math.max(room.t, Math.min(room.b - h, ny))]; this.at = at; this.size = w + "x" + h;
    for (const q of this._on(all, w, h)) if (!q.e.matches(KEEP)) { q.e.classList.add("under"); this.away.push(q.e); } s.left = at[0] + "px"; s.top = at[1] + "px"; s.right = s.bottom = "auto"; s.transform = "none";
  }
  _on(all, w, h) { const [x, y] = this.at; return all.filter(q => x < q.r - 1 && x + w > q.l + 1 && y < q.b - 1 && y + h > q.t + 1); }
  back() { for (const e of this.away) e.classList.remove("under"); this.away.length = 0; }
  done() { this.back(); this.key = ""; }
}
