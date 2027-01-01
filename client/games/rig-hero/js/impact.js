// What a very hard hit does to the picture (the owner, 2026-12-31: "a brief slow-down on a huge hit"): the whole pit runs slow for about half a second.
// For your own hits only, dealt or taken, in a derby or a demolition on the spot. The camera stays as steady as ever: the owner had every shake taken out of it.
//  - Time is slowed for everything in this game at once, so nothing about the driving or the damage is different afterwards.
//  - Two on one screen slow down together (both halves are on one page and read the same clock). With friends in a room it does not slow: their game would run on.
export const HUGE = 15, WAIT = 5;              // damage a hit does, to either, before anything slows; seconds between two
const SLOW = 0.2, HOLD = 0.3, EASE = 0.35;     // how fast time runs at the slowest; how long it stays there, and how long it takes to come back, s
const now = () => Date.now() / 1000;           // (the halves of a split screen count performance.now() from different moments)

export class Impact {
  constructor(g) { this.g = g; }
  get shared() { let w = null; try { w = this.g.app.seat ? window.parent : window; } catch (e) { /* framed by another site */ } w = w || {}; return w.__rhSlow || (w.__rhSlow = { at: -99 }); }
  get together() { const n = this.g.net; return !n || !!n.local; }
  // A hit of yours. d: what it did, to whichever of you it did most; ko: it finished somebody.
  hit(d, ko = false) { const S = this.shared, t = now(); if ((d < HUGE && !(ko && d > 6)) || !this.together || t - S.at < WAIT) return false; S.at = t; return true; }
  // How fast time runs just now, 0.2 to 1.
  get rate() { if (!this.together) return 1; const t = now() - this.shared.at; if (t < 0 || t > HOLD + EASE) return 1; if (t < HOLD) return SLOW; const x = (t - HOLD) / EASE; return SLOW + (1 - SLOW) * x * x; }
}
