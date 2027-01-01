// What a controller does on the page: the buttons while driving, the rig wheel (hold a button, point, let go), getting
// round the menus without a touch, the button prompts on the keys, and the Controller sheet (feel, live test, layout).
// Reading the controller itself, and the pedal and steering feel, are in gamepad.js.
import * as THREE from "../vendor/three.module.min.js";
import { Pads, ACTIONS, DEFAULT_MAP, TYPE_NAME, labelsFor, spoken } from "./gamepad.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const shown = e => !!(e && e.getClientRects().length) && getComputedStyle(e).visibility !== "hidden";
const FOCUS = "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

export class PadUI {
  constructor(app) {
    this.app = app; const pads = this.pads = new Pads(app.settings); app.input.pads = pads;
    this.wheel = null; this.rep = { dir: "", t: 0 }; this.on = false; this._tagKey = ""; this.learn = null; this.sheetOpen = false;
    this.toast = el("div", "pad-toast"); this.toast.setAttribute("role", "status"); document.body.append(this.toast);
    pads.onchange = what => { if (what === "on") this.say(TYPE_NAME[pads.type] + " connected. " + (pads.kid ? "Hold " + labelsFor(pads.type)[9] + " for the menu." : "Pause for the layout.")); else if (!pads.connected) { if (app.seat && app.seat.keys) return; if (!app.seat) { this.say("Controller disconnected."); this._mode(false); } const g = app.game; if (g && this._driving() && !g.done) g.togglePause(); } };
    // a touch or a key hands the screen back to the touch controls
    addEventListener("pointerdown", e => { if (e.pointerType === "touch" && e.isTrusted) this._mode(false); }, { capture: true, passive: true });
    addEventListener("keydown", e => { if (e.isTrusted) this._mode(false); }, { capture: true, passive: true });
    const loop = now => { requestAnimationFrame(loop); this.frame(now); };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(loop);
  }
  say(text) { const t = this.toast; t.textContent = text; t.classList.add("show"); clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove("show"), 3200); }
  _driving() { const a = this.app, g = a.game; return !!(g && a.menu.hidden && a.sheet.hidden && a.loading.hidden && !g.paused); }
  _mode(on) {
    if (this.on === on) return; this.on = on; document.body.classList.toggle("pad", on); this._tagKey = "";
    if (!on) { this._closeWheel(false); this._tags(); }
  }

  // Once a frame (and from the tests): read the controller and send each button press where it belongs.
  frame(now = performance.now()) {
    if (this.asleep) return;      // split screen: the two halves have the controllers
    const p = this.pads, dt = Math.max(0, Math.min(0.1, (now - (this._now || now)) / 1000)); this._now = now;
    if (this.app.seat) this._board(this.app.seat.keys);
    const had = p.used; p.poll(now); const edges = p.take();
    if (p.connected && (p.used !== had || edges.length)) this._mode(true);
    if (!p.connected) { if (this.sheetOpen) this._meters(); return; }
    const driving = this._driving();
    if (this.learn) { if (edges.length) this._learned(edges[0]); }
    else if (this.wheel) this._wheelFrame(edges, driving);
    else if (driving) { for (const i of edges) if(!this.app.game.sling || i===9 || i>=12) this._drive(p.actionOf(i)); }
    else this._menu(edges, dt);
    if (!driving || this.app.game.done) p.quiet();
    if (this.on) this._tags();
    if (this.sheetOpen) this._meters();
    if (this.app.seat) this._ring();
  }
  // Split screen, this half's player on the keyboard: the page says so (css), so the thumb controls step aside and the keys
  // show their letters; and the marker shows where the arrow keys are in a menu.
  _board(on) {
    if (on !== !!this.board) { this.board = on; document.body.classList.toggle("keys", on); this.app.input.keys.clear(); this._mode(!on); }
    if (on) this._ring();
  }
  // A key for this half, handed over by split.js: to the driving, or round the menus as a controller goes round them.
  key(code, down, repeat, shift) {
    const I = this.app.input, scope = this._scope(); if (!down) return I.keys.delete(code);
    if (!scope) {
      const g = this.app.game; if (!repeat) { if (g && g.aim && code === "Space") return this._aimAhead(); if (!I.keys.has(code)) I.pressed.push(code); }
      return I.keys.add(code);
    }
    const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" }[code] || (code === "Tab" ? shift ? "up" : "down" : ""), f = this._at();
    if (dir) this._move(scope, dir);
    else if (repeat) return;
    else if (/^(Enter|NumpadEnter|Space)$/.test(code)) { if (f && scope.contains(f)) f.click(); else this._move(scope, "down"); }
    else if (code === "Escape" || code === "Backspace") this._back(scope);
    else if (code === "PageUp" || code === "PageDown") this._scroller(scope).scrollBy({ top: (code === "PageDown" ? 0.7 : -0.7) * innerHeight });
  }
  // Back from split screen: a button still held down from in there is not a press out here.
  wake() { const p = this.pads; this.asleep = p.asleep = false; p.poll(); p.edges = []; p._down = Array(20).fill(true); }
  // What a menu press acts on. A browser keeps one focus for the whole page: a move in one half takes it from the other, so each
  // half remembers where its own player was.
  _at() {
    const f = document.activeElement; if (f && f !== document.body) return this._was = f; const w = this._was;
    return this.app.seat && w && w.isConnected && !w.disabled && shown(w) ? w : null;
  }
  // In half a split screen the browser lights the focus of one half only, so the marker is put on by hand.
  _ring() { const on = this._at(); if (on === this._rung && (!on || on.classList.contains("pad-at"))) return; if (this._rung) this._rung.classList.remove("pad-at"); this._rung = on; if (on) on.classList.add("pad-at"); }

  // ---------------------------------------------------------------- driving
  _drive(action) {
    const g = this.app.game, hud = g.hud; if (!action || g.done) return;
    if (g.kid) return;      // Kid controls read the controller themselves (kid-ui.js), and no button does anything else
    const S = g.sight, slot = S ? S.buttons()[action] : undefined; if (slot !== undefined) return slot === "nos" ? g.useGear("nitrous") : slot === "psi" ? g.cyclePressure() : slot === "low" ? this._low() : S.press(slot);      // a rig with weapons: a button each (js/crosshair.js)
    switch (action) {
      case "pause": return g.togglePause();
      case "handbrake": if (g.aim) this._aimAhead(); return;
      case "up": case "down": {
        const d = action === "up" ? 1 : -1;
        if (hud.shifter && hud.shifter.on) return hud.shifter.by(d);
        return d < 0 ? this._low() : g.cyclePressure();      // (in manual both are on the rig wheel)
      }
      case "front": return g.toggleLock("front");
      case "rear": return g.toggleLock("rear");
      case "sway": return g.toggleSway();
      case "terrain": return g.cycleMode();
      case "turn": return g.toggleTurnAssist();
      case "camera": return g.nextCamera();
      case "winch": return g.gear.has("winch") ? g.useGear("winch") : hud.say("No winch on this rig.", 2);
      case "special": return this._special();
      case "rig": return this._openWheel();
    }
  }
  // 4 Low on and off in one press. Off goes back to the range it came from.
  _low() {
    const g = this.app.game, v = g.veh, R = v.kit.ranges;
    if (v.tc !== "4L") { const from = v.tc; g.setTC("4L"); if (v.tc === "4L") this._high = { g, tc: from }; return; }
    const was = this._high && this._high.g === g ? this._high.tc : "4H"; g.setTC(R.indexOf(was) >= 0 ? was : R[0]);
  }
  // The rig's own party piece: the nitrous bottle if it has one, else the first key of its gadget panel.
  _special() {
    const g = this.app.game;
    if (g.rig.morph) return g.forms.press();
    if (g.gear.has("nitrous")) return g.useGear("nitrous");
    const armed = g.sight ? g.sight.list.map(w => w.id) : [], k = g.gadgets && g.gadgets.keys && Object.entries(g.gadgets.keys).filter(q => !armed.includes(q[0])).map(q => q[1])[0];
    if (k) return k.click();
    g.hud.say("Nothing special fitted. Nitrous goes on this button.", 2.5);
  }
  // The winch with no finger to point it: the right stick slides the view, and the line goes to the middle of it.
  _aimAhead() { this.app.game._hookAhead(); }

  // ---------------------------------------------------------------- the rig wheel
  // Every rig and gear control that has no button of its own, in a ring. Hold the button, point the right stick at one
  // and let go. A short tap leaves the ring open instead: the D-pad steps round it, then yes picks and no closes.
  _items() {
    const g = this.app.game, v = g.veh, hud = g.hud, out = [];
    const add = (label, name, run, on) => out.push({ label, name, run, on: !!on });
    for (const b of hud.root.querySelectorAll(".readycard .key")) add(b.textContent, b.title, () => b.click());      // a race has been called: the answers come first
    if (g.drag && !(g.check && g.check.open)) for (const b of hud.root.querySelectorAll(".dragbar .key")) if (!b.disabled) b === g.drag.go ? out.unshift({ label: b.textContent, name: b.title, run: () => b.click(), on: false }) : add(b.textContent, b.title, () => b.click(), b.getAttribute("aria-pressed") === "true");
    // only what this rig can switch (Stock capability, js/stock.js): no lever, no range keys; no selector, no Terrain
    if (v.kit.ranges.length > 1) for (const tc of v.kit.ranges) add(tc, tc === "2H" ? "Two-wheel drive" : tc === "4H" ? "Four high" : "Four low", () => g.setTC(tc), v.tc === tc);
    if (!v.tracks) add("Tires", "Tire pressure: next setting", () => g.cyclePressure());
    if (v.kit.crawl) add(g.crawlName(), v.crawl ? "Switch it off" : v.crawlOK() ? "Holds a walking pace, no pedals" : "Needs 4 Low", () => g.toggleCrawl(), v.crawl);
    if (v.crawl) { add("Pace \u2212", "Trail control slower", () => g.setCrawlSpeed(v.crawlSpeed - 1)); add("Pace +", "Trail control faster", () => g.setCrawlSpeed(v.crawlSpeed + 1)); }
    if (g.sight) { const B = Object.values(g.sight.buttons()); g.sight.list.forEach((w, i) => { if (!B.includes(i)) add(w.name, w.title, () => g.sight.press(i)); }); if (g.gear.has("nitrous") && !B.includes("nos")) add("Nitrous", "Nitrous", () => g.useGear("nitrous")); }      // a weapon no button was left for
    // the gear keys on screen now, and the gadget panel's
    const keys = [...hud.root.querySelectorAll(".actions .key"), ...(g.gadgets && g.gadgets.panel ? g.gadgets.panel.querySelectorAll(".key") : [])];
    for (const b of keys) {
      if (b.hidden || b.disabled || b.classList.contains("acts-fold") || b === (g.gadgets && g.gadgets.open)) continue;
      const t = (b.firstChild && b.firstChild.textContent || b.textContent || "").trim(); if (!t || t === "Camera") continue;
      add(t, b.title || t, () => b.click(), b.getAttribute("aria-pressed") === "true");
    }
    return out;
  }
  _openWheel() {
    if (this.wheel) return; const items = this._items(), n = items.length, root = el("div", "pad-wheel"); root.setAttribute("role", "menu"); root.setAttribute("aria-label", "Rig and gear controls");
    const mid = el("div", "pw-mid"); mid.append(el("b", "", "Rig and gear"), el("span", "", "")); root.append(mid);
    items.forEach((it, i) => {
      const a = i / n * Math.PI * 2, b = it.el = el("div", "pw-item" + (it.on ? " on" : ""), it.label); b.setAttribute("role", "menuitem");
      b.style.setProperty("--x", Math.sin(a).toFixed(4)); b.style.setProperty("--y", (-Math.cos(a)).toFixed(4)); b.style.setProperty("--k", i % 2 && n > 10 ? "0.78" : "1"); root.append(b);
    });
    document.body.append(root);
    this.pads.wheelOpen = true;
    this.wheel = { root, mid, items, pick: -1, t0: this._now, sticky: false, moved: false };
    this._wheelHelp();
  }
  _wheelHelp() { const w = this.wheel, p = this.pads, L = labelsFor(p.type), it = w.items[w.pick]; w.mid.lastChild.textContent = it ? it.name : w.sticky ? "D-pad to choose, " + L[p.yes] + " to pick, " + L[p.no] + " to close" : "Point the right stick and let go"; w.mid.firstChild.textContent = it ? it.label : "Rig and gear"; }
  _wheelPick(i) { const w = this.wheel; if (i === w.pick) return; if (w.items[w.pick]) w.items[w.pick].el.classList.remove("pick"); w.pick = i; if (w.items[i]) w.items[i].el.classList.add("pick"); this._wheelHelp(); }
  _wheelFrame(edges, driving) {
    const w = this.wheel, p = this.pads, n = w.items.length;
    if (!driving) return this._closeWheel(false);
    // the right stick as it is, pedals or not
    const a = p.pad.axes, rx = a[2] || 0, ry = a[3] || 0, m = Math.hypot(rx, ry);
    if (m > 0.55) { let k = Math.round(Math.atan2(rx, -ry) / (Math.PI * 2) * n); k = ((k % n) + n) % n; this._wheelPick(k); w.moved = true; }
    else if (!w.sticky && w.moved && m < 0.25 && p.held.rig) { /* stick let go with the button still down: keep the last one pointed at */ }
    for (const i of edges) {
      if (i === 15 || i === 13) { this._wheelPick(((w.pick < 0 ? -1 : w.pick) + 1) % n); w.sticky = true; }
      else if (i === 14 || i === 12) { this._wheelPick(((w.pick < 0 ? 0 : w.pick) - 1 + n) % n); w.sticky = true; }
      else if (i === p.yes && w.sticky) return this._closeWheel(true);
      else if (i === p.no || (w.sticky && i === p.button("rig")) || i === p.button("pause")) return this._closeWheel(false);
    }
    if (!w.sticky && !p.held.rig) {
      if (w.pick >= 0) return this._closeWheel(true);
      if (this._now - w.t0 < 400) { w.sticky = true; this._wheelPick(0); } else this._closeWheel(false);
    }
  }
  _closeWheel(run) { const w = this.wheel; if (!w) return; this.wheel = null; this.pads.wheelOpen = false; w.root.remove(); const it = run && w.items[w.pick]; if (it) it.run(); }
  // True while the wheel is open: the right stick is pointing at it, not working the pedals or the camera.
  get busy() { return !!this.wheel; }

  // ---------------------------------------------------------------- menus
  _scope() { const a = this.app; return !a.sheet.hidden ? a.sheet : !a.menu.hidden ? a.menu : null; }
  _menu(edges, dt) {
    if (window.RH_OPENING) { if (edges.length) window.RH_OPENING.skip(); return; }      // the opening is up: any button ends it, and presses nothing behind it
    const p = this.pads, scope = this._scope(); if (!scope) return;
    for (const i of edges) {
      if (i === p.yes) { const f = this._at(); if (f && scope.contains(f)) f.click(); else this._move(scope, "down"); }
      else if (i === p.no || i === 9) this._back(scope);
      else if ((i === 4 || i === 5) && scope === this.app.menu && scope.querySelector(".places")) { const P = [...scope.querySelectorAll(".place")], at = P.findIndex(b => b.hasAttribute("aria-current")), b = P[at + (i === 5 ? 1 : -1)]; if (b) b.click(); return; }      // from one main menu to the next
      else if ((i === 4 || i === 5) && scope.classList.contains("at-lot")) { const t = [...scope.querySelectorAll(".lot-tab")], k = t.findIndex(e => e.getAttribute("aria-pressed") === "true"); if (t.length) t[(k + (i === 5 ? 1 : -1) + t.length) % t.length].click(); }      // the garage's tabs
      else if (i === 4 || i === 5) this._scroller(scope).scrollBy({ top: (i === 5 ? 0.7 : -0.7) * innerHeight });
    }
    // the D-pad or the left stick, with a repeat while it is held
    const d = p._down, dir = d[12] || p.navY < -0.5 ? "up" : d[13] || p.navY > 0.5 ? "down" : d[14] || p.navX < -0.5 ? "left" : d[15] || p.navX > 0.5 ? "right" : "";
    const r = this.rep;
    if (dir !== r.dir) { r.dir = dir; r.t = 0.4; if (dir) this._move(scope, dir); }
    else if (dir && (r.t -= dt) <= 0) { r.t = 0.13; this._move(scope, dir); }
    const T = this.app.campView || this.app.eventView || this.app.tripView, rx = p.pad.axes[2] || 0; if (T && !T.dead && scope === this.app.menu && T.canvas.isConnected && T.at !== "board") { const y = p.pad.axes[3] || 0; if (Math.hypot(rx, y) > 0.2) { const k = T.at === "map" ? -420 : 260; T.drag(rx * k * dt, y * k * dt); } return; }      // the trail map and the land on it (trip-view.js) are moved with the right stick
    const ry = p.pad.axes[3] || 0; if (Math.abs(ry) > 0.2) this._scroller(scope).scrollTop += ry * 1100 * dt;
  }
  _scroller(scope) { const at = this._at(); let e = at && scope.contains(at) ? at : scope.firstElementChild; for (; e && e !== document.body; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; const l = scope.querySelector(".shop-sheet"); return l && l.getClientRects().length ? l : scope; }
  _back(scope) { this.app.back.press(scope); }      // the same Back as everywhere (js/back.js)
  _move(scope, dir) {
    const at = this._at(), cur = at && scope.contains(at) && shown(at) ? at : null;
    // a slider or a list takes left and right itself
    if (cur && (dir === "left" || dir === "right")) {
      if (cur.tagName === "INPUT" && cur.type === "range") { dir === "right" ? cur.stepUp() : cur.stepDown(); cur.dispatchEvent(new Event("input", { bubbles: true })); cur.dispatchEvent(new Event("change", { bubbles: true })); return; }
      if (cur.tagName === "SELECT") { const i = cur.selectedIndex + (dir === "right" ? 1 : -1); if (i >= 0 && i < cur.options.length) { cur.selectedIndex = i; cur.dispatchEvent(new Event("change", { bubbles: true })); } return; }
    }
    const all = [...scope.querySelectorAll(FOCUS)].filter(e => !e.disabled && shown(e));
    if (!all.length) return;
    let best = null;
    if (!cur) { best = all.find(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }) || all[0]; }
    else {
      const c = cur.getBoundingClientRect(), cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2, hz = dir === "left" || dir === "right", sg = dir === "left" || dir === "up" ? -1 : 1; let bs = Infinity;
      for (const e of all) {
        if (e === cur) continue; const r = e.getBoundingClientRect(), ex = (r.left + r.right) / 2, ey = (r.top + r.bottom) / 2;
        const along = hz ? (ex - cx) * sg : (ey - cy) * sg; if (along < 3) continue;
        // how far to the side it is, forgiven where the two overlap on that side
        const lap = hz ? Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top) : Math.min(c.right, r.right) - Math.max(c.left, r.left);
        const off = lap > 2 ? 0 : hz ? Math.abs(ey - cy) : Math.abs(ex - cx);
        const edge = hz ? (sg > 0 ? r.left - c.right : c.left - r.right) : (sg > 0 ? r.top - c.bottom : c.top - r.bottom);
        const s = Math.max(0, edge) + off * 3 + along * 0.05; if (s < bs) { bs = s; best = e; }
      }
    }
    if (!best) { if (dir === "up" || dir === "down") this._scroller(scope).scrollBy({ top: dir === "down" ? 140 : -140 }); return; }
    best.focus({ preventScroll: true }); best.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // ---------------------------------------------------------------- prompts
  // The button for each control, written on the key it works (and taken off again when the touch controls come back).
  _tags() {
    const g = this.app.game, hud = g && g.hud && g.hud.root; if (!hud || hud.hidden) return;
    const p = this.pads, key = (this.on ? p.type + JSON.stringify(p.cfg.map) : "off") + hud.childElementCount + (g.hud.shifter && g.hud.shifter.on ? "m" : "a") + g.veh.mode;
    if (key === this._tagKey && hud._padTagged === g) return; this._tagKey = key; hud._padTagged = g;
    for (const t of hud.querySelectorAll(".pad-tag")) t.remove();
    for (const k of hud.querySelectorAll("kbd[data-k]")) { k.textContent = k.dataset.k; k.hidden = false; }
    if (!this.on) return;
    const tag = (target, action, text) => { if (!target) return; const t = el("kbd", "pad-tag", text || p.label(action)); t.setAttribute("aria-label", spoken(text || p.label(action))); target.append(t); };
    const KEYS = { X: "winch", C: "camera", Esc: "pause" };
    for (const k of hud.querySelectorAll(".key kbd:not(.pad-tag)")) { if (k.dataset.k == null) k.dataset.k = k.textContent; const a = KEYS[k.dataset.k]; if (a) k.textContent = p.label(a); else k.hidden = true; }
    const by = s => hud.querySelector(s);
    tag(by('.d-hero[aria-label="Front locker"]'), "front"); tag(by('.d-hero[aria-label="Rear locker"]'), "rear"); tag(by('.d-hero[aria-label="Sway bar disconnect"]'), "sway");
    tag(by('.d-hero[aria-label="Trail turn assist"]'), "turn"); tag(by('.d-mode[aria-checked="true"]'), "terrain"); if (g.rig.morph) tag(by(".formb"), "special"); if (g.sight) { const B = g.sight.buttons(); for (const a in B) tag(B[a] === "nos" ? hud.querySelector(".nosb:not(.fireb)") : B[a] === "psi" ? by(".d-psi") : B[a] === "low" ? by(".d-tc") : g.sight.list[B[a]].key, a); } else if (!g.rig.morph) tag(by(".nosb"), "special");
    const sh = by(".shifter"); if (sh && g.hud.shifter.on) tag(sh, "up", p.label("down") + " " + p.label("up"));
    else if (!g.sight) { if (g.veh.kit.ranges.indexOf("4L") >= 0) tag(by(".d-tc"), "down"); tag(by(".d-psi"), "up"); }
    tag(by(".acts-fold"), "rig");
  }
  // The layout as lines for the pause sheet.
  helpRows() {
    const p = this.pads, out = [], L = a => p.label(a);
    if (p.kid) {
      const N = labelsFor(p.type), k = this.app.game && this.app.game.kid, all = l => l.map(i => N[i]).join("  "); out.push(["Either stick, or \u2190 \u2192", "Steer"], [all(k ? k.goes : [0, 6, 7]), "Go"]); if (k && k.flies) out.push([N[3], "Hold to fly, let go to float down"]);
      if (k) k.moves.forEach((m, i) => { if (k.on[i].length) out.push([all(k.on[i]), m.word]); }); if (!k || k.keys.horn && k.toots.length) out.push([all(k ? k.toots : [1, 2, 4, 5]), "Horn"]); out.push(["Hold " + N[9], "This menu"]); return out;
    }
    // a rig with weapons: what its buttons do instead
    const g = this.app.game, B = g && !g.kid && g.sight ? g.sight.buttons() : null, NAME = { nos: "Nitrous", psi: "Tire pressure", low: "4 Low on and off" }, slots = B ? Object.keys(B) : [], guns = B && slots.map(q => [L(q), NAME[B[q]] || g.sight.list[B[q]].name + (g.sight.list[B[q]].mag ? ": hold to keep firing" : "")]);
    if (guns) { const got = Object.values(B), left = [!got.includes("psi") && !g.veh.tracks && "tire pressure", !got.includes("low") && g.veh.kit.ranges.indexOf("4L") >= 0 && "4 Low"].filter(Boolean).join(" and "); if (left) guns.push([L("rig"), "Rig wheel: " + left]); }
    if (guns && g.rig.beast) g.veh.tool.moves.slice(2).forEach((m, i) => guns.push([L(i ? "brake" : "gas"), m.name]));
    const arm = !!(g && g.sticks && g.veh.rig.arm), flies = !!(g && g.flies), legs = !!(g && (g.walks || arm)) || flies; if (arm) out.push(["Left stick", "Drive, any way you push it"], ["Right stick", "Aim the arm, and turn the view"], [L("gas"), "Dig, grab or throw"], [L("brake"), "Dump, or let go"], ...(guns || []));
    else if (flies) out.push(["Left stick", "Fly, any way you push it"], ["Right stick", "Turn and aim"], [L("gas"), "Up"], [L("brake"), "Down; at the bottom, land"], ...(guns || [])); else if (legs) out.push(["Left stick", "Walk, any way you push it: a little is a walk, all the way a run"], ["Right stick", "Aim, and turn the view"], ...(guns || []));
    else out.push(["Left stick", "Steer"], [L("gas"), "Gas: a light pull holds a walking pace, more adds power"], [L("brake"), "Brake; hold it at a stop to reverse"]);
    if (p.stickPedals) out.push(["Right stick \u2191 \u2193", "Gas and brake, as far as you push it"]);
    const rest = [...(legs ? [[L("handbrake"), flies ? "Stop and hover" : "Stand still"]] : [[p.stickPedals ? "Right stick \u2190 \u2192" : "Right stick", "Look around"], [L("handbrake"), "Handbrake"]]), ...(legs ? [] : guns ? guns : [[L("down"), "4 Low on and off"], [L("up"), "Tire pressure"]]), ...(legs ? [] : [[L("down") + "  " + L("up"), "In manual: gear down and up (" + (guns ? "the weapons move, see their keys" : "4 Low and tires move to the rig wheel") + ")"]]),
      ["front", "Front locker"], ["rear", "Rear locker"], ["sway", "Sway bar"], [L("terrain"), "Terrain mode: next"], ["turn", "Turn assist"], ["special", g && g.rig.morph ? "Transform: truck or robot" : "Nitrous or the rig's special gear"],
      ["winch", "Winch (then " + L("handbrake") + " hooks it ahead, or where the right stick puts the view)"], [L("camera"), "Camera"], [L("lookback"), "Look behind"], [L("rig"), "Hold: every other rig and gear control"], [L("pause"), "Pause"]];
    for (const [k, t] of rest) if (["front", "rear", "sway", "turn", "special", "winch"].includes(k)) { if (!slots.includes(k) && !(legs && ["front", "rear", "sway", "turn"].includes(k))) out.push([L(k), t]); } else out.push([k, t]);
    return out;
  }

  // ---------------------------------------------------------------- the Controller sheet
  sheet() {
    const a = this.app, p = this.pads, c = p.cfg, save = () => { a.persist(); this._tagKey = ""; };
    const opt = (label, key, opts, note) => { const r = el("div", "row"); r.append(el("span", "lab", label)); opts.forEach(([v, n]) => { const b = btn(n, "key-small", () => { c[key] = v; save(); [...r.querySelectorAll("button")].forEach(x => x.setAttribute("aria-pressed", x === b)); if (key === "rumble" && v) { p.pulse(1, 250); } }); b.setAttribute("aria-pressed", c[key] === v); r.append(b); }); if (note) { const s = el("span", "sub pad-note", note); r.append(s); } return r; };
    const status = this.status = el("p", "sub pad-status"); status.setAttribute("role", "status");
    const meter = (name, cls) => { const m = el("div", "pad-meter " + cls), i = el("i"); m.append(el("span", "", name), el("u"), el("b", "", "0%")); m.children[1].append(i); return m; };
    const test = el("div", "pad-test"); this.mS = meter("Steering", "steer"); this.mG = meter("Gas", "gas"); this.mB = meter("Brake", "brake"); test.append(this.mS, this.mG, this.mB);
    const list = this.bindList = el("div", "pad-binds");
    const done = btn("Done", "key-amber", () => { this.sheetOpen = false; this.learn = null; if (a.game && a.game.paused) a.paused(true); else a.settingsSheet(); });
    const reset = btn("Standard layout", "key-small", () => { c.map = {}; save(); this._binds(); });
    a.openSheet(el("h2", null, "Controller"), status, test,
      opt("Throttle", "thr", [["soft", "Gentle"], ["std", "Standard"], ["direct", "Direct"]]),
      opt("Steering", "steer", [["soft", "Calm"], ["std", "Standard"], ["quick", "Quick"]]),
      opt("Stick centre", "dead", [[0.04, "Tight"], [0.08, "Standard"], [0.16, "Loose"]]),
      opt("Right stick", "sticks", [["auto", "Auto"], ["on", "Pedals"], ["off", "Camera"]]),
      el("p", "sub", "Auto puts gas and brake on the right stick only when the triggers are on or off with no travel, as on a Switch Pro controller."),
      opt("Look up/down", "invert", [[false, "Normal"], [true, "Inverted"]]),
      opt("Rumble", "rumble", [[0, "Off"], [0.5, "Light"], [1, "Full"]]),
      el("h3", null, "Buttons"), el("p", "sub", "Pick a line, then press the button you want for it."), list, reset, done);
    this.sheetOpen = true; this._binds(); this._meters();
  }
  _binds() {
    const p = this.pads, list = this.bindList; if (!list) return; list.innerHTML = "";
    for (const [id, name] of ACTIONS) {
      const b = el("button", "pad-bind"); b.type = "button"; const k = el("kbd", "", p.label(id)); b.append(el("span", "", name), k); b.setAttribute("aria-label", name + ": " + spoken(p.label(id)) + ". Change");
      if (p.button(id) !== DEFAULT_MAP[id]) b.classList.add("changed");
      b.onclick = () => { if (!p.connected) return this.say("Press a button on the controller first."); this.learn = { id, b, t: this._now }; k.textContent = "Press\u2026"; b.classList.add("learn"); };
      list.append(b);
    }
  }
  _learned(i) {
    const L = this.learn, p = this.pads; if (this._now - L.t < 180) return;      // the press that picked the line
    this.learn = null; p.bind(L.id, i); this.app.persist(); this._tagKey = ""; this._binds();
    const again = [...this.bindList.children][ACTIONS.findIndex(a => a[0] === L.id)]; if (again) again.focus({ preventScroll: true });
  }
  _meters() {
    const p = this.pads, s = this.status; if (!s || !s.isConnected) { this.sheetOpen = false; return; }
    const text = p.blocked ? "This window does not pass controllers through to the game. Open the game in Safari or Chrome instead."
      : !(typeof navigator !== "undefined" && navigator.getGamepads) ? "This browser has no controller support."
      : !p.connected ? "No controller yet. Pair it in Bluetooth settings, then press any button on it."
      : TYPE_NAME[p.type] + (p.pad.mapping === "standard" ? "" : " (unusual layout: check the buttons below)") + ". " + (p.digital ? "Its triggers are on or off, so the right stick is the pedal." : "Triggers read over their whole travel.") + (p.canRumble ? "" : " No rumble in this browser.");
    if (s.textContent !== text) { s.textContent = text; this._binds(); }
    const set = (m, v, signed) => { const i = m.children[1].firstChild; if (signed) { i.style.left = (v < 0 ? 50 + v * 50 : 50) + "%"; i.style.width = Math.abs(v) * 50 + "%"; } else i.style.width = v * 100 + "%"; m.lastChild.textContent = Math.round(Math.abs(v) * 100) + "%"; };
    set(this.mS, p.steer, true); set(this.mG, p.gas); set(this.mB, p.brake);
  }
}
