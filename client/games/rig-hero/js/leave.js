// Leaving the game (owner, 2026-12-28: "once you leave the game, the audio and everything stops"): another tab or app, a
// locked phone, a closed page. The browser says so in one of three ways, and all of them count: the page is hidden, the
// page goes away (pagehide), the page is frozen. A copy that runs inside another app may be told nothing at all, but it is
// given no more frames to draw. STILL seconds of that, with the page's timers still running, shuts the sound's gate; a phone
// busy with a heavy scene can do the same, so only after LOST seconds is it taken as gone.
// (The sound has one more guard of its own, for a page stopped so dead that no script runs: `gate` in audio.js.)
const STILL = 4, LOST = 20;
export class Leave {
  // gone(sure): stop everything. sure: the browser said so; not sure: only the frames stopped, a moment ago. back(): the player is here again.
  constructor(gone, back, frame) {
    this.gone = gone; this.back = back; this.away = ""; this.still = 0; this.drew = true;
    document.addEventListener("visibilitychange", () => document.hidden ? this._go("told") : this._come());
    addEventListener("pagehide", () => this._go("told")); document.addEventListener("freeze", () => this._go("told"));
    addEventListener("pageshow", () => this._come()); document.addEventListener("resume", () => this._come());
    for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => this._come(), { capture: true, passive: true });      // whoever touches the page is here, whatever it was told
    const loop = () => { requestAnimationFrame(loop); this.drew = true; if (this.away && this.away !== "told") this._come(); if (!this.away) frame(); }; requestAnimationFrame(loop);
    // counted in ticks, not by the clock: a page busy loading runs no ticks either, and is not gone
    setInterval(() => { this.still = this.drew ? 0 : this.still + 1; this.drew = false; if (this.still >= LOST * 2) this._go("lost"); else if (this.still >= STILL * 2) this._go("still"); }, 500);
    if (document.hidden) this._go("told");
  }
  _go(how) { const was = this.away; if (was === "told" || was === how || was === "lost" && how === "still") return; this.away = how; if (was !== "lost") this.gone(how !== "still"); }
  _come() { if (!this.away || document.hidden) return; this.away = ""; this.still = 0; this.drew = true; this.back(); }
}
