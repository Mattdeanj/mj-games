// Fingers on the glass: controls that are held (the pedals, the steering pad), keeping the browser's own gestures out of
// the game, and full screen.
//
// A held control must come on the moment it is touched and go off the moment the finger leaves, whatever else happens
// (the owner, 2026-12-27: "sometimes lifting my finger doesn't release the pedal", and "make sure that it does turn on
// once you're touching the screen"). So each control follows one finger by its own pointer id, and is let go by any of:
// that finger lifting or being cancelled, the capture being lost, the event arriving somewhere else on the page, every
// finger leaving the screen, the page losing focus or being hidden, or the control itself going out of sight. A new
// finger on a control always takes it over, so a finger the browser never reported as lifted cannot leave it dead.

const held = new Set(), listeners = new Set();
const stop = e => { if (e.cancelable) e.preventDefault(); };

// el: the control. on.down(e), on.move(e), on.up(e or undefined). Returns { press(e), drop(), id }.
export function hold(el, on) {
  let id = null, kind = "";
  const rec = {
    el,
    get id() { return id; }, get kind() { return kind; },
    drop(e) { if (id === null) return; const was = id; id = null; try { if (el.hasPointerCapture(was)) el.releasePointerCapture(was); } catch (_) {} on.up(e); },
    // e: a pointerdown, on the control or handed on from beside it
    press(e) {
      if (e.pointerType === "mouse" && e.button > 0) return;
      if (id !== null && id !== e.pointerId) rec.drop();
      id = e.pointerId; kind = e.pointerType;
      try { el.setPointerCapture(id); } catch (_) {}      // without the capture the moves still come while the finger is on the control, and the page-wide listeners below see it lift
      on.down(e); stop(e);
    },
  };
  el.addEventListener("pointerdown", e => rec.press(e));
  el.addEventListener("pointermove", e => { if (e.pointerId === id) on.move(e); });
  const end = e => { if (e.pointerId === id) rec.drop(e); };
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, end);
  quiet(el);
  held.add(rec);
  return rec;
}
// An element worked by pointer events alone: nothing the browser would do with a touch on it is wanted (double-tap zoom,
// the long-press menu, a scroll, a made-up mouse click).
export function quiet(el) {
  for (const ev of ["touchstart", "touchmove", "touchend"]) el.addEventListener(ev, stop, { passive: false });
  for (const ev of ["contextmenu", "dragstart", "selectstart"]) el.addEventListener(ev, stop);
}
// Tapped keys. A browser makes no click for a finger that lands while another is already on the glass, so with a thumb on the
// gas every tapped key was dead, and on a thumb that slid a little it gives up too (owner, 2026-12-28: "I have to click it
// multiple times and maybe it works"). So the buttons inside `root` are worked by the finger itself: down on the key, lifted
// on it or within SLOP px of it, is one press. A mouse and the keyboard keep the browser's click, and so
// does a button in a list that scrolls, except for a second finger, which gets none: there a tap must hold still.
const SLOP = 24;
export function taps(root, only = "button") {      // only: which of them
  const on = new Map(), ours = e => { const b = e.target && e.target.closest && e.target.closest(only); if (!b || !root.contains(b)) return null; for (const r of held) if (r.el === b) return null; return b; };
  const down = e => { if (e.pointerType === "mouse") return; const b = ours(e), list = b && scrolls(b); if (b && !(list && e.isPrimary)) on.set(e.pointerId, { b, r: b.getBoundingClientRect(), list, x: e.clientX, y: e.clientY }); };
  const up = e => {
    const p = on.get(e.pointerId); if (!p) return; on.delete(e.pointerId);
    const r = p.r, x = e.clientX, y = e.clientY; if (p.list && Math.hypot(x - p.x, y - p.y) > 10) return; if (x < r.left - SLOP || x > r.right + SLOP || y < r.top - SLOP || y > r.bottom + SLOP) return;
    if (p.b.isConnected && p.b.getClientRects().length) p.b.click();
  };
  const lost = e => { on.delete(e.pointerId); }, touch = e => { const b = ours(e); if (b && !scrolls(b)) stop(e); };      // (no click of the browser's own on top of it, nor the one guard() makes of a quick second tap)
  root.addEventListener("pointerdown", down); addEventListener("pointerup", up); addEventListener("pointercancel", lost); for (const ev of ["touchstart", "touchend"]) root.addEventListener(ev, touch, { passive: false });
  const off = onRelease(() => on.clear());
  return () => { off(); on.clear(); root.removeEventListener("pointerdown", down); removeEventListener("pointerup", up); removeEventListener("pointercancel", lost); for (const ev of ["touchstart", "touchend"]) root.removeEventListener(ev, touch); };
}
export function forget(rec) { rec.drop(); held.delete(rec); }
// Let go of everything that is held. `fn` in onRelease is told too (keys held down, fingers on the view).
export function releaseAll() { for (const r of held) r.drop(); for (const fn of listeners) fn(); }
export function onRelease(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// Once a frame while driving: a held control that has left the page or gone out of sight is let go.
export function sweep() { for (const r of held) { if (r.id === null) continue; if (!r.el.isConnected) { r.drop(); held.delete(r); } else if (!r.el.getClientRects().length) r.drop(); } for (const r of held) if (r.id === null && !r.el.isConnected) held.delete(r); }
export function anyHeld() { for (const r of held) if (r.id !== null) return true; return false; }

const field = t => !!(t && t.closest && t.closest("input, textarea, select, [contenteditable]"));
// May this touch scroll something? Only a list that really has more to show.
function scrolls(t) {
  for (let n = t; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/auto|scroll/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
    if (/auto|scroll/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) return true;
  }
  return false;
}
let guarded = false;
// The page as a whole: no pull-to-refresh or bounce, no pinch or double-tap zoom, no long-press menu or text selection.
// The style sheet asks for the same (touch-action, overscroll-behavior, user-select); this is for the browsers and
// in-app views that do not listen to it, an iPhone's above all.
export function guard() {
  if (guarded || typeof document === "undefined") return; guarded = true;
  const O = { passive: false }, C = { capture: true };
  // a finger that left the control's own listeners behind
  for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, e => { for (const r of held) if (r.id === e.pointerId) r.drop(e); }, C);
  // no finger on the screen: nothing can be held by one
  for (const ev of ["touchend", "touchcancel"]) addEventListener(ev, e => { if (!e.touches || e.touches.length) return; for (const r of held) if (r.kind === "touch") r.drop(); }, C);
  addEventListener("blur", releaseAll); addEventListener("pagehide", releaseAll);
  document.addEventListener("visibilitychange", () => { if (document.hidden) releaseAll(); });
  // a drag moves the page only where there is a list to scroll
  document.addEventListener("touchmove", e => { if (e.touches.length > 1 || !(field(e.target) || scrolls(e.target))) stop(e); }, O);
  // an iPhone's pinch and rotate
  for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, stop, O);
  // double-tap zoom: the second of two quick taps in one place is kept from the browser and handed to the key as a click
  let last = null, start = null;
  document.addEventListener("touchstart", e => { const t = e.touches.length === 1 && e.touches[0]; start = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true, capture: true });
  document.addEventListener("touchend", e => {
    const t = e.changedTouches[0], now = performance.now(); if (!t || e.touches.length) { last = null; return; }
    const still = start && Math.hypot(t.clientX - start.x, t.clientY - start.y) < 12, again = still && last && now - last.at < 400 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 40;
    last = still ? { x: t.clientX, y: t.clientY, at: now } : null;
    if (!again || e.defaultPrevented || !e.cancelable || field(e.target)) return;
    e.preventDefault(); if (e.target && e.target.click) e.target.click();
  }, O);
  document.addEventListener("dblclick", stop);
  document.addEventListener("wheel", e => { if (e.ctrlKey) stop(e); }, O);      // a trackpad pinch
  for (const ev of ["contextmenu", "selectstart", "dragstart"]) document.addEventListener(ev, e => { if (!field(e.target)) stop(e); });
}

// Full screen, where the browser has it (an iPad, Android, a desktop; not Safari on an iPhone, which fills the screen
// only from the home screen).
// (half a split screen fills the screen with both halves: the page round it goes full screen)
const D = () => { try { if (window.parent !== window && window.parent.__rhSplit) return window.parent.document; } catch (_) {} return document; }, E = () => D().documentElement;
export const full = {
  can: () => !!(D().fullscreenEnabled || D().webkitFullscreenEnabled),
  on: () => !!(D().fullscreenElement || D().webkitFullscreenElement),
  // opened from the home screen, there are no browser bars to hide
  app: () => !!(navigator.standalone || matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches),
  toggle() {
    try {
      const p = full.on() ? (D().exitFullscreen || D().webkitExitFullscreen).call(D()) : (E().requestFullscreen || E().webkitRequestFullscreen).call(E(), { navigationUI: "hide" });
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
  },
  watch(fn) { for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) D().addEventListener(ev, fn); return () => { for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) D().removeEventListener(ev, fn); }; },
};
