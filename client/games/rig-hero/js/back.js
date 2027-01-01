// One Back for the whole game (the owner, 2026-12-29: "The back button doesn't work very well or very consistently while
// navigating through the menus"). The Back key on the screen, B on a controller, Esc on a keyboard and the phone's or the
// browser's own back all do the same thing: they press the way back that is on the screen.
//
// The phone's own back walks the browser's history, so there is one entry in it for each step in from the home screen
// (`level`), added as the player goes in. One entry put back after every press would be simpler, but a browser skips an entry
// that was added without a touch, and the second press in a row would leave the game. On the home screen there is
// none, and back leaves the game as on any page.
const shown = e => !!(e && e.getClientRects().length) && getComputedStyle(e).visibility !== "hidden";
const WORDS = [/^back$/i, /^(cancel|close|not now|ok|done|resume|drive on|keep watching)$/i];
const JUST = 700;      // ms a result is up before Back leaves it: B is also nitrous, and may be going down at the finish line

export class Back {
  constructor(app) {
    this.app = app; this.at = 0; this.wait = 0;
    addEventListener("keydown", e => {
      if (e.code !== "Escape" || e.ctrlKey || e.metaKey || e.altKey || !this.scope()) return;      // (driving, Esc is the game's own: pause)
      e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.press();
    }, true);
    // not in half a split screen, nor in a page inside another one: that history is somebody else's
    let own = false; try { own = !app.seat && window.top === window && typeof history.pushState === "function"; } catch (e) { /* framed by another site */ }
    if (!own) return;
    this.at = this._mark();      // (a page loaded again keeps the entries it had)
    addEventListener("popstate", () => {
      const was = this.at; this.at = this._mark(); if (this.wait) { this.wait = 0; return; }
      if (this.at < was) this._system();
      this.sync();
    });
    // In the tap itself, once the key has done its work: a phone busy with the next screen may draw no frame for a while, and a
    // quick back before the entry was there left the game. The frames see to whatever opens by itself.
    addEventListener("click", () => this.sync());
    const loop = () => { requestAnimationFrame(loop); this.sync(); }; requestAnimationFrame(loop);
  }
  _mark() { const s = history.state; return s && s.rh > 0 ? s.rh : 0; }

  // The menu Back would act on, if any.
  scope() { const a = this.app; return !a.sheet.hidden ? a.sheet : !a.menu.hidden ? a.menu : null; }
  key(scope) {
    const all = [...scope.querySelectorAll("button")].filter(b => !b.disabled && !b.closest("[data-set]") && shown(b));
    let b = all.find(b => b.dataset.back); for (const w of WORDS) b = b || all.find(x => w.test(x.textContent.trim()));
    return b || null;
  }
  // One press. True if it did something.
  press(scope = this.scope()) {
    const a = this.app, g = a.game; if (!scope || window.RH_OPENING) return false;
    if (scope === a.sheet && g && g.done && performance.now() - (a.sheetAt || 0) < JUST) return false;
    const b = this.key(scope); if (b) { b.click(); return true; }
    // a sheet with no such key: a result among friends, or the wait before a derby, stays, as leaving the room is asked for by name
    if (scope !== a.sheet || a._dwait || g && g.done) return false;
    if (g && g.paused) g.togglePause(); else a.closeSheet(); return true;
  }

  // ---- the phone's or the browser's own back
  _system() {
    if (this.scope()) return this.press();
    for (const a of this.app._apps()) if (a.game && a.game.running && !a.game.paused && !a.game.done) a.game.togglePause();
  }
  // How many steps in from the home screen the player is. Driving is one more than its pause menu, so that back from the drive has
  // the pause menu's entry left under it.
  level() {
    const a = this.app, sheet = a.sheet.hidden ? 0 : 1; if (!a.state && !a._loading) return 0;      // still opening
    if (a.split && a.split.root || a._loading) return 2;
    if (a.game && a.menu.hidden) return a.game.paused && sheet && !a.game.done ? 1 : 2;
    const m = a.menu, d = +m.dataset.depth || 0;
    return d + (a._raceFrom && !m.classList.contains("camp") && !m.querySelector(".event-screen") ? 1 : 0) + (a.place !== "crawl" ? 1 : 0) + (a._gate ? 3 : 0) + (m.classList.contains("at-shop") ? 1 : 0) + ({ land: 1, board: 2 }[m.dataset.step] || 0) + sheet;
  }
  sync() {
    // (a step taken twice would leave the game, so a slow one is waited for: by frames, as a page busy with a 3D menu runs none)
    if (this.wait) { if (++this.wait < 600) return; this.wait = 0; this.at = this._mark(); }
    const to = this.level(); if (to === this.at) return;
    try {
      if (to < this.at) { this.wait = 1; history.go(to - this.at); }
      else while (this.at < to) history.pushState({ rh: this.at + 1 }, ""), this.at++;
    } catch (e) { this.sync = () => {}; }      // this browser does not allow it here
  }
}
