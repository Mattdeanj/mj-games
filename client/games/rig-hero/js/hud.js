// The driving screen's controls and readouts: the rig's dashboard (dash.js), gear keys, gauges, touch pedals.
import { AID_MODES } from "./road.js";
import { SURFACES } from "./surfaces.js";
import { GEAR_BY_ID } from "./rigs.js";
import { buildDash } from "./dash.js";
import { Shifter } from "./shifter.js";
import { landing, slideFrom } from "./input.js";
import { hold, quiet, forget, sweep, taps, anyHeld, full } from "./touch.js";

const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const key = (label, title, kbd) => { const b = $("button", "key"); b.type = "button"; b.innerHTML = "<span></span>" + (kbd ? "<kbd>" + kbd + "</kbd>" : ""); b.firstChild.textContent = label; if (title) b.title = title; return b; };
export const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + String(s).padStart(2, "0"); };

// gear you can use from the driver's seat: [id, label, key]
const ACTIONS = [["winch", "Winch", "X"], ["traction-boards", "Boards", "V"], ["shovel", "Dig", "H"], ["rooftop-tent", "Camp", ""], ["drone-survey", "Drone", ""]];

// A message cut into what can be read in one go: whole sentences, as many as fit in PAGE characters. One that is short enough stays as it is.
const PAGE = 74;
export function pages(text) {
  if (text.length <= PAGE + 8) return [text];
  const list = text.split(" · ").length > 2, sep = list ? " · " : " ", parts = list ? text.split(" · ") : [];      // (a row of keys has no full stops)
  if (!list) for (const w of text.split(" ")) { const k = parts.length - 1; if (k < 0 || /[.!?]$/.test(parts[k])) parts.push(w); else parts[k] += " " + w; }
  return parts.reduce((fit, q) => { const k = fit.length - 1; if (k >= 0 && fit[k].length + sep.length + q.length <= PAGE) fit[k] += sep + q; else fit.push(q); return fit; }, []);
}
export class Hud {
  constructor(root, game) {
    this.root = root; this.g = game; root.innerHTML = ""; root.hidden = false;
    this._taps = taps(root);      // every key on the driving screen takes a tap, also with a thumb on the gas (touch.js)
    const touch = matchMedia("(pointer: coarse)").matches || !!(game.app && game.app.seat);      // half a split screen is a small screen: the layout made for those
    root.classList.toggle("touch", touch); root.classList.toggle("snowy", !!game.polar);
    // --- top: trail, stage, progress, time, damage
    const top = $("div", "hud-top");
    const tb = $("div", "panel trailbox");
    this.name = $("div", "t-name", game.world.meta.name);
    this.stage = $("div", "t-stage");
    this.bar = $("div", "t-bar"); this.fill = $("i"); this.bar.append(this.fill);
    const L = game.world.length;
    // the named obstacles: a marker each on the bar, ticked off as they are conquered
    this.obMarks = game.jobs ? [] : game.world.obstacles.map((o, i) => { const m = $("b", "ob"); m.style.left = ((o.s0 + o.s1) / 2 / L * 100).toFixed(2) + "%"; m.title = o.name; if (o.rating >= 4) m.classList.add("hard"); m._hard = o.rating >= 4; this.bar.append(m); return m; });
    // touch the bar to be set down at an obstacle: the marker nearest the finger, so the small diamonds need no aim. While the
    // finger is down the hint names the obstacle and the finger can slide to another; lifting it goes there, sliding well off the bar calls it off.
    if (this.obMarks.length && !game.world.sections) {
      this.bar.classList.add("tap"); this.bar.setAttribute("role", "group"); this.bar.setAttribute("aria-label", "Obstacles: tap one to skip to it");
      let aim = -1, down = false;
      const pick = e => { const r = this.bar.getBoundingClientRect(); let best = -1, bd = 1e9; if (r.width && e.clientY > r.top - 44 && e.clientY < r.bottom + 44) { const f = (e.clientX - r.left) / r.width;
          game.world.obstacles.forEach((o, k) => { const d = Math.abs((o.s0 + o.s1) / 2 / L - f) * r.width; if (d < bd) { bd = d; best = k; } }); if (bd > 28) best = -1; }
        if (best !== aim) { if (aim >= 0) this.obMarks[aim].classList.remove("aim"); aim = best; if (aim >= 0) { this.obMarks[aim].classList.add("aim"); const o = game.world.obstacles[aim]; this.say("Skip to " + (aim + 1) + " of " + this.obMarks.length + ": " + o.name + (o.rating ? " ◆" + o.rating : "") + ". Lift to go.", 4); } else if (down) this.say("Let go here to stay put.", 2); } };
      const end = go => { const k = aim; down = false; if (aim >= 0) this.obMarks[aim].classList.remove("aim"); aim = -1; if (go && k >= 0) game.skipTo(k); };
      // (a touch above the line, under Skip, is a low tap on Skip: a phone's browser hands it to the nearest marker, which may be the last obstacle)
      const low = e => { const k = this.skip.getBoundingClientRect(); return !this.skip.disabled && e.clientX > k.left - 3 && e.clientX < k.right + 9 && e.clientY < this.bar.getBoundingClientRect().top; };
      let under = false;
      this.bar.addEventListener("pointerdown", e => { if (e.button > 0) return; under = low(e); if (under) { e.preventDefault(); return; } down = true; try { this.bar.setPointerCapture(e.pointerId); } catch (_) {} pick(e); e.preventDefault(); });
      this.bar.addEventListener("pointermove", e => { if (down) pick(e); });
      this.bar.addEventListener("pointerup", e => { if (under) { under = false; this.skip.click(); return; } if (down) { pick(e); end(true); } });
      this.bar.addEventListener("pointercancel", () => { under = false; end(false); });
      this.obMarks.forEach((m, k) => { m.tabIndex = 0; m.setAttribute("role", "button"); m.setAttribute("aria-label", "Skip to " + game.world.obstacles[k].name); m.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); game.skipTo(k); } }); });
    }
    // one line and a thin bar, so it stays out of the view; the button skips the plain driving to the next obstacle
    // recovery jobs: the bar marks the stuck rigs instead
    if (game.jobs) { this.jobMarks = game.jobs.list.map(j => { const m = $("b", "ob job"); m.style.left = (j.s / L * 100).toFixed(2) + "%"; m.title = j.rig.name; this.bar.append(m); return m; }); }
    this.skip = $("button", "t-skip", "Skip ▸▸"); if (game.jobs) { this.skip.title = "Skip ahead to the next recovery job (O)"; } this.skip.type = "button"; this.skip.title = "Skip ahead to the next obstacle (O)"; this.skip.setAttribute("aria-label", "Skip ahead to the next obstacle"); this.skip.onclick = () => game.skipAhead();
    this.again = $("button", "t-skip t-again", "↺ Retry"); this.again.type = "button"; this.again.hidden = true; this.again.title = "Try the obstacle again from its start (Y)"; this.again.onclick = () => game.retry();
    const row = $("div", "t-row"); row.append(this.stage, this.again, this.skip);
    tb.append(row, this.bar);
    if (game.net) { this.room = $(game.net.local ? "div" : "button", "t-room"); if (game.net.local) this.room.setAttribute("role", "status"); else { this.room.type = "button"; this.room.title = "Friends in the room, and the code to join it"; this.room.onclick = () => game.app.roomSheet(); } tb.append(this.room); }
    const stats = $("div", "panel stats");
    this.time = $("div", "s-time", "0:00"); this.time.setAttribute("aria-label", "Time");
    this.dist = $("div", "s-pts", "");
    stats.append(this.time, this.dist);
    this.pause = key("Menu", "Pause", "Esc"); this.pause.classList.add("key-small", "pause"); this.pause.onclick = () => game.togglePause();
    top.append(tb, stats, this.pause); this.top = top; root.append(top);
    // Full screen, where the browser can do it and the game was not opened from the home screen (which already is)
    if (full.can() && !full.app()) { const f = this.fullKey = key("\u26F6", "Full screen"); f.classList.add("key-small", "fullk"); f.setAttribute("aria-label", "Full screen"); const show = () => f.setAttribute("aria-pressed", full.on()); f.onclick = () => full.toggle(); this._fullOff = full.watch(show); show(); top.append(f); }
    // --- announcements and hints: one column under the top row, so the two never sit on each other
    const msg = this.msg = $("div", "hud-msg");
    this.banner = $("div", "banner"); this.banner.addEventListener("animationend", () => this.banner.classList.remove("show"));
    this.hint = $("div", "hint"); this.hint.setAttribute("role", "status"); msg.append(this.banner, this.hint); top.insertBefore(msg, stats);      // in the top row's box: on an upright phone it shares the second line with the gauges
    // --- everything at the bottom lives in two stacks (css/app.css, "the driving screen's layout"): the left one holds the
    // shifter, the rig controls and the steering pad, the right one the gadget keys, the gear keys, Nitrous and the pedals.
    // Each control takes the room it needs and pushes the next one along, so none can sit on another.
    const left = this.left = $("div", "hud-l"), right = this.right = $("div", "hud-r"), feet = this.feet = $("div", "hud-feet");
    // --- gauges, with the rev readout (shifter.js) along the bottom
    const tele = this.tele = $("div", "panel tele");
    this.speed = $("div", "speed", "0"); this.unit = $("div", "unit", game.settings.units === "km" ? "km/h" : "mph");
    this.range = $("div", "range", "4H");
    this.tilt = $("div", "tilt"); this.tilt.innerHTML = "<span class='pitch'></span><span class='roll'></span>";
    this.tires = $("div", "tires"); this.tires.setAttribute("role", "img");
    this.tireEls = [0, 1, 2, 3].map(() => { const t = $("i"); this.tires.append(t); return t; });
    this.axF = $("u", "ax f"); this.axR = $("u", "ax r"); this.tires.append(this.axF, this.axR);
    // the anti-lock lamp: it lights in the middle of the tyre readout while the brakes are being let off a sliding tyre
    this.abs = $("b", "abs", "ABS"); this.abs.setAttribute("aria-hidden", "true"); this.tires.append(this.abs);
    this.ground = $("div", "ground");
    const sp = $("div", "spd"); sp.append(this.speed, this.unit);
    // what the engine is making right now, left of the speed (the owner, 2026-12-27)
    const pw = this.pow = $("div", "pow"); pw.title = "Horsepower and torque the engine is making right now"; pw.setAttribute("role", "img"); pw.setAttribute("aria-label", "Engine output");
    pw.innerHTML = "<b>0</b><small>hp</small><b>0</b><small>lb-ft</small>"; this.powHp = pw.children[0]; this.powTq = pw.children[2]; this._out = [0, 0]; this._pw = [0, 0]; this._pwT = 0;
    tele.append(pw, sp, this.range, this.tires, this.tilt, this.ground);
    if (game.rig.tracks && game.rig.tracks.rotor || game.rig.beast) this.tires.style.display = "none"; if (game.rig.beast) { pw.innerHTML = "<b>100</b><small>health</small><b></b><small></small>"; this.powHp = pw.children[0]; this.powTq = pw.children[2]; pw.title = "How much it can still take, out of 100"; pw.setAttribute("aria-label", "Health"); }      // nothing drives its wheels
    if (touch) top.insertBefore(tele, stats); else feet.append(tele);      // a phone or tablet has it in the top row; a desktop at the bottom right
    // --- the rig's controls, always on screen above the steering pad
    this.dash = buildDash(game); left.append(this.dash.el);
    // a handle on the dashboard hides it; a small key brings it back. The choice is remembered.
    const hide = $("button", "d-hide", "▾"); hide.type = "button"; const dk = game.gear.has("nitrous") ? "7" : "G"; hide.title = "Hide the rig controls (" + dk + ")"; hide.setAttribute("aria-label", "Hide the rig controls"); hide.onclick = () => this.showDash(false);
    this.dash.el.append(hide);
    this.dashShow = key("Rig controls ▴", "Show the rig controls", dk); this.dashShow.classList.add("dash-show"); this.dashShow.onclick = () => this.showDash(true); left.append(this.dashShow);
    root.classList.toggle("dash-off", !!game.settings.hideDash);
    // --- gear keys
    const acts = this.acts = $("div", "actions"); this.act = {};
    ACTIONS.forEach(([id, label, k]) => {
      if (!game.gear.has(id)) return; const b = key(label, GEAR_BY_ID[id].drive, k); b.onclick = () => game.useGear(id); acts.append(b); this.act[id] = b;
      // with the line out, a second key lets the winch pull on its own
      if (id === "winch") { const p = this.act.pull = key("Pull in", "Let the winch pull with no throttle", "Z"); p.onclick = () => game.useGear("winch-pull"); p.hidden = true; acts.append(p);
        const d = this.act.dbl = key("2x line", "Snatch block: run the line back to the rig for twice the pull at half the speed", ""); d.onclick = () => game.useGear("winch-double"); d.hidden = true; acts.append(d); }
    });
    // the convoy rig: send it ahead or call it back, and the tow strap between the two
    if (game.convoy || game.net && !game.derby || game.jobs) {
      if (!game.net && !game.jobs) { const c = this.act.convoy = key("Convoy", "Send the convoy rig ahead of you, or call it back behind", "J"); c.onclick = () => game.toggleConvoy(); acts.append(c); }
      const jc = this.act.jump = key("Jump to convoy", "Set your rig down right behind the convoy rig, wherever it is", "L"); jc.onclick = () => game.jumpToConvoy(); acts.append(jc); if (game.jobs) jc.hidden = true;
      const st = this.act.strap = key("Strap", "Hook or unhook the tow strap between the two rigs", "U"); st.onclick = () => game.toggleStrap(); acts.append(st);
    }
    if (game.rig.jet) { const ej = this.act.eject = key("Eject Batpod", "Self-destruct the Tumbler and ride on with its front wheels. The Batpod cannot roll over. In a demolition it goes by itself when the Tumbler is finished: guns only, and it breaks far sooner", "E"); ej.onclick = () => game.ejectPod(); acts.append(ej);
      const rt = this.act.untumble = key("Reset Tumbler", "Trade the Batpod back for a whole Tumbler, right here", ""); rt.onclick = () => game.resetTumbler(); rt.hidden = true; acts.append(rt); }
    const rt = this.act.retry = key("Retry obstacle", "Start this obstacle again from its beginning. No time added.", "Y"); rt.onclick = () => game.retry(); rt.hidden = true; acts.append(rt);
    const rst = key("Back to " + game.wayWord, "Put the rig back on the " + game.wayWord + ". Costs 30 seconds.", "⌫"); rst.onclick = () => game.reset(); acts.append(rst); this.act.reset = rst;
    // manual shifting (shifter.js, the sound and gearbox thread's): the key puts the shifter on screen and takes it off
    const man = this.act.manual = game.veh.ev || game.veh.tracks ? null : key("Manual", "Shift the gears yourself: the shifter comes on screen. The clutch works itself.", "I"); if (man) { man.onclick = () => this.shifter.toggle(); acts.prepend(man); }      // first in the row, so it is always in reach on a phone
    // Traction control, launch control, Night and Change rig are in the pause menu (App.settingsRows, App.paused), to keep
    // this row short (the owner, 2026-12-28). On the drag strip and the circuits, where they are changed often, traction
    // control (On, Sport, Off; stability control goes with it, anti-lock brakes do not) and launch control are keys here too.
    if (game.onTrack && !game.veh.tracks) {      // (a tank has neither, and shifts for itself)
      const tcs = this.act.aids = key("TC · On", "", "4"); tcs.onclick = () => game.cycleAids(); acts.append(tcs);
      const lc = this.act.launch = key("Launch", "", "5"); lc.onclick = () => game.toggleLaunch(); acts.append(lc);
    }
    // Camera sits right after Manual: on a phone the row slides, and a key at its far end goes out of sight whenever
    // another appears (Retry obstacle, at an obstacle: just when the driver wants to look at the rig behind)
    const cam = this.act.camera = key("Camera", "Change the view", "C"); cam.onclick = () => game.nextCamera(); if (man) man.after(cam); else acts.prepend(cam);
    // voice chat with the room, next to the keys that are always in reach
    if (game.net && !game.net.local) { const vk = this.act.voice = key("Voice", "", "J"); vk.onclick = () => game.pressVoice(); cam.after(vk); }
    // the gear keys fold away too, behind one small key, and the choice is remembered
    const fold = this.actsFold = key("▾", "Hide these keys"); fold.classList.add("acts-fold"); fold.onclick = () => this.showActs(); acts.append(fold);
    right.append(acts, feet); root.append(left, right); this.showActs(!game.settings.hideActs, true);
    // --- touch: a steering pad on the left, pedals on the right
    const pad = $("div", "steer"); pad.innerHTML = "<b class='up'>▲</b><b class='dn'>▼</b><i></i>"; const knob = pad.lastChild;
    // The knob runs the whole track: at the end of it the steering is at full lock. A locked axle shortens the run
    // (the hatched stops at the ends, see sync), so the player sees how much turning the locker costs.
    this.pad = pad;
    // On a rig that can fly (class `air`, set in frame) the pad is tall and the knob also slides up and down: up takes
    // off and climbs, down descends and lands (down only once it is flying). Up and down are measured from where the
    // thumb landed, with a wide dead band, so steering across the pad does not climb.
    let landed = 0, y0 = 0;       // what this thumb's landing was forgiven (landing in input.js), and how high it landed
    const FLY_DEAD = 0.3, FLY_RUN = 40;      // the still band in the middle, and the least slide (px) that is full up or down, however low the pad is on a small screen
    const steerTo = (e, down) => { const r = pad.getBoundingClientRect(), run = (r.width - knob.offsetWidth) / 2 - 4, lim = game.veh.steerLimit(); const at = (e.clientX - r.left - r.width / 2) / Math.max(1, run); if (down) { landed = landing(at); y0 = e.clientY; } const x = Math.max(-lim, Math.min(lim, slideFrom(at, landed)));
      let y = 0; if (pad.classList.contains("air")) { const runY = Math.max(1, (r.height - knob.offsetHeight) / 2 - 4), u = (y0 - e.clientY) / Math.max(FLY_RUN, runY), a = Math.abs(u); y = a <= FLY_DEAD ? 0 : Math.sign(u) * Math.min(1, (a - FLY_DEAD) / (1 - FLY_DEAD)); if (y < 0 && !pad.classList.contains("flying")) y = 0; game.input.touch.climb = y; y *= runY; }
      game.input.touch.steer = Math.abs(x) < 0.05 ? 0 : x; knob.style.transform = "translate(" + (x * run) + "px," + (-y) + "px)"; };
    // one thumb steers, by its own pointer id (touch.js): another finger brushing the pad and lifting does not centre the wheel
    const end = () => { game.input.touch.steer = 0; game.input.touch.climb = 0; knob.style.transform = ""; };
    this.holds = [hold(pad, { down: e => steerTo(e, true), move: e => steerTo(e), up: end })];
    // The brake is on or off. The gas is a real pedal: a touch gives the least throttle, and sliding the thumb
    // forward (up the screen) from where it landed opens it the rest of the way.
    const MIN_GAS = 0.18, TRAVEL = 110;
    // the brake works the same way: a plain press is a firm stop, sliding up brakes harder, and past the top is the handbrake
    const MIN_BRAKE = 0.4, TRAVEL_B = 70, HAND_AT = 96, OFF = 48;
    const pedal = (cls, label, prop) => {
      const b = $("button", "pedal " + cls); b.type = "button"; b.setAttribute("aria-label", label);
      const fill = $("i", "pedal-fill"), cap = $("span", "", label); b.append(fill, cap);
      let y0 = 0, away = false;
      const set = v => { game.input.touch[prop] = v; b.classList.toggle("down", v > 0); fill.style.height = (v * 100) + "%"; };
      const hand = on => { if (prop !== "brake" || game.input.touch.hand === on) return; game.input.touch.hand = on; b.classList.toggle("hand", on); cap.textContent = on ? "E-brake" : label; };
      // Sliding up the screen is the pedal's travel, so a thumb may run on past the top of the key. One that wanders well off
      // to the side, or off the bottom, has left the pedal: it lets go, and takes it up again if it comes back onto the key.
      const slide = e => { const r = b.getBoundingClientRect(), x = e.clientX, y = e.clientY;
        if (x < r.left - OFF || x > r.right + OFF || y > r.bottom + OFF) { away = true; hand(false); return set(0); }
        if (away) { if (x < r.left || x > r.right || y > r.bottom) return; away = false; }
        const up = Math.max(0, y0 - y);
        if (prop === "gas") return set(Math.min(1, MIN_GAS + up / TRAVEL * (1 - MIN_GAS)));
        hand(up >= HAND_AT || (game.input.touch.hand && up >= HAND_AT - 14)); set(Math.min(1, MIN_BRAKE + up / TRAVEL_B * (1 - MIN_BRAKE))); };
      // a pedal follows one finger, by its pointer id: a second finger landing on it takes it over, and a finger lifting
      // from the other pedal, the steering or the view cannot let this one go or leave it on
      b._hold = hold(b, { down: e => { away = false; y0 = Math.min(e.clientY, b.getBoundingClientRect().bottom); slide(e); }, move: slide, up: () => { away = false; hand(false); set(0); } });
      this.holds.push(b._hold);
      return b;
    };
    const peds = $("div", "pedals"), brakeB = pedal("brake", "Brake", "brake"), gasB = pedal("gas", "Gas", "gas"); peds.append(brakeB, gasB);
    // a thumb that comes down in the gap between the pedals, or just beside one, still gets the nearer pedal
    quiet(peds); peds.addEventListener("pointerdown", e => { if (e.target !== peds) return; const g = gasB.getBoundingClientRect(), k = brakeB.getBoundingClientRect(); (Math.abs(e.clientX - (g.left + g.right) / 2) <= Math.abs(e.clientX - (k.left + k.right) / 2) ? gasB : brakeB)._hold.press(e); });
    // A rig on legs has neither: one round stick walks it, whichever way it is pushed, and where the pedals were is a second one that aims (the owner,
    // 2026-12-28: "He's going to have an actual thing to drag"). The view can be dragged as well. (Kid controls have a pad of their own.)
    this.touchEls = game.rig.sticks || game.rig.tracks && game.rig.tracks.legs ? this._sticks() : [pad, peds]; left.append(this.touchEls[0]); feet.append(this.touchEls[1]); if (this.touchEls[0] !== pad) this.pad = null;
    // (the Coppersmith has both sets, and the one on screen goes with its form: js/coppersmith.js)
    if (game.rig.morph) { this.sets = [[pad, peds], game.rig.bot ? this.touchEls : this._sticks(true)]; this.padOf = pad; left.append(this.sets[1][0]); feet.append(this.sets[1][1]); for (const e of this.sets[1]) e.style.display = "none"; }
    // Nitrous has its own small round key at the right, always in reach and outside the gear menu (Matt: "its own
    // dedicated button ... off to the right side and reasonably sized"). The ring around it is the gauge.
    this.nos = null;
    if (game.gear.has("nitrous")) { const b = this.nos = $("button", "nosb"); b.type = "button"; b.title = "Nitrous (G)"; b.append($("b", "", "N\u2082O"), $("i", "", "ready")); b.onclick = () => game.useGear("nitrous"); feet.prepend(b); }
    // the truck that stands up (js/coppersmith.js): its key is round and always there, not one of the keys that fold away (the owner, 2027-01-01: "a ready-to-use button, not in the menu"). It sits with the nitrous, and in the row of weapons once it is a robot.
    this.rounds = null; if (game.rig.morph) { const f = this.act.form = $("button", "nosb formb"), r = this.rounds = $("div", "fires rounds"); f.type = "button"; f.append($("b", "", "Transform"), $("i", "", ""), $("kbd", "", "E")); f.onclick = () => game.forms.press(); this._formSays(!!game.rig.bot); if (this.nos) r.append(this.nos); r.append(f); feet.prepend(r); }
    this.hintT = 0; this.lastHint = ""; this.more = [];
    this.shifter = new Shifter(root, game, this.act.manual, left, tele);
    // The altimeter: height above sea level, which the ground's own heights are. It ends the rev line on a phone or
    // tablet, where the gauges are one short strip, and starts the bottom line on a desktop.
    const al = this.alti = $("div", "alti"); al.title = "Altitude above sea level"; al.setAttribute("role", "img");
    al.innerHTML = '<svg viewBox="0 0 16 11" aria-hidden="true"><path d="M0 11 5.4 2l2.5 4.1L10 3.2 16 11z"/></svg><span></span><small></small>';
    this.altN = al.children[1]; this.altU = al.children[2]; this._alt = null; this._altT = ""; (touch ? this.shifter.revs : tele).append(al);
    this.sync();
  }
  // Light the keys from the rig's state.
  sync() {
    if (this.pad) { const lim = this.g.veh.steerLimit(); this.pad.style.setProperty("--lim", lim.toFixed(3)); this.pad.classList.toggle("bound", lim < 0.999); }
    const v = this.g.veh, g = this.g;
    this.dash.sync();
    const uses = g.uses;
    for (const id of ["traction-boards", "shovel", "rooftop-tent"]) if (this.act[id]) { this.act[id].firstChild.textContent = ACTIONS.find(a => a[0] === id)[1] ; this.act[id].disabled = uses[id] <= 0; }
    if (this.act.winch) {
      this.act.winch.setAttribute("aria-pressed", !!v.winch || g.aim); this.act.winch.firstChild.textContent = v.winch ? "Unhook" : g.aim ? "Cancel" : "Winch";
      this.act.pull.hidden = this.act.dbl.hidden = !v.winch; this.act.dbl.setAttribute("aria-pressed", !!(v.winch && v.winch.double)); this.act.pull.setAttribute("aria-pressed", !!(v.winch && v.winch.auto));
    }
    if (this.act.aids) { const m = AID_MODES[v.aidMode] || AID_MODES[0], b = this.act.aids; b.firstChild.textContent = "TC · " + m.name; b.title = "Traction control: " + m.name + ". " + m.tip + " (4)"; b.setAttribute("aria-label", "Traction control, " + m.name + ". Press to change."); b.setAttribute("aria-pressed", v.aidMode !== 2); b.classList.toggle("half", v.aidMode === 1);
      const l = this.act.launch; l.setAttribute("aria-pressed", !!v.launchOn); l.title = (v.launchOn ? "Launch control is on: hold the brake and the gas, then let go of the brake." : "Launch control is off: the brake and the gas together is a burnout.") + " (5)"; }
    // recovery jobs: the Strap key is there while the stuck rig is in reach
    if (g.jobs) { const c = g.jobs.c, on = !!(c && (c.strap || (g.jobs.reach && !c.free))); this.act.strap.hidden = !on; this.act.strap.firstChild.textContent = c && c.strap ? "Strap off" : "Strap"; this.act.strap.setAttribute("aria-pressed", !!(c && c.strap)); }
    if (this.act.convoy) {
      const c = g.convoy || { mode: "", strap: false }; for (const k of ["convoy", "strap", "jump"]) if (this.act[k]) this.act[k].hidden = !g.convoy;      // (none while it sits out a demolition: js/brawl.js)
      this.act.convoy.firstChild.textContent = c.mode === "lead" ? "Convoy · ahead" : "Convoy · behind"; this.act.convoy.setAttribute("aria-pressed", c.mode === "lead");
      this.act.strap.firstChild.textContent = c.strap ? "Strap off" : "Strap"; this.act.strap.setAttribute("aria-pressed", c.strap);
    }
    // online: the Jump and Strap keys act on the nearest other driver, and the room chip says who is here
    if (g.net) {
      const c = g.convoy, stuck = !!(c && c.isJob), to = g.jumpT || (stuck ? null : c), on = !!(c && c.seen);
      if (!this.act.jump) { /* a derby: neither key is there */ } else { this.act.jump.hidden = !(to && to.seen); if (to) this.act.jump.firstChild.textContent = "Jump to " + to.name;
      if (!stuck) this.act.strap.hidden = !on;      // (with the stuck rig in reach the Strap key is for that: above)
      if (on) { this.act.strap.firstChild.textContent = c.strap ? "Strap off" : "Strap"; this.act.strap.setAttribute("aria-pressed", c.strap); } }
      if (g.tied()) { this.act.strap.hidden = false; this.act.strap.firstChild.textContent = "Line off"; this.act.strap.setAttribute("aria-pressed", true); }      // a friend's winch line on this rig: the same key lets go of it
      let n = 1; for (const r of g.remotes.values()) if (r) n++;
      if (g.net.local) this.gap(); else this.room.textContent = g.net.up ? "Room " + g.net.code + (g.weak && n > 1 ? "" : { on: " · mic on", muted: " · muted" }[this._vs] || "") + " · " + (n > (g.net.pair ? 2 : 1) ? g.weak || n + " drivers" : "waiting for a friend") : "Room " + g.net.code + " · offline";
      this.room.classList.toggle("alone", n < (g.net.pair ? 3 : 2) && !g.net.local); this.room.classList.toggle("down", !g.net.up);
    }
    this.voice();
    if (this.act.reset && !this.g.arena && !this.g.heist && !this.g.hunted) this.act.reset.firstChild.textContent = uses["tow-strap"] > 0 ? "Tow to " + this.g.wayWord : "Back to " + this.g.wayWord;
  }
  // The Voice key says what the microphone is doing: lit while it is open.
  voice() {
    const b = this.act.voice, V = this.g.app.voice; if (!b || !V) return; const s = V.state; if (s !== this._vs) { this._vs = s; return this.sync(); }      // (the room line says it too, for when the keys are folded away)
    const t = { off: "Voice", wait: "Voice …", on: "Mic on", muted: "Muted", listen: "No mic" }[s];
    if (b.firstChild.textContent !== t) b.firstChild.textContent = t; b.setAttribute("aria-pressed", s === "on"); b.classList.toggle("mine", s === "on" && !!V.me); b.classList.toggle("shut", s === "muted");
    const tip = { off: "Voice chat is off. Press to talk with your friends", wait: "Your browser is asking for the microphone", on: "Your friends can hear you. Press to mute", muted: "You are muted. Press to talk", listen: "Listening only: no microphone" }[s]; if (b._tip !== tip) { b._tip = tip; b.title = tip + " (J)"; b.setAttribute("aria-label", tip); }
  }
  // Driven by touch or a controller: hints leave the letter keys out.
  form(bot) {
    const S = this.sets; if (!S) return; for (const h of this.holds) h.drop(); const was = S[bot ? 0 : 1], now = S[bot ? 1 : 0]; this.aimAt = [0, 0]; for (const e of was) e.style.display = "none"; for (const e of now) e.style.display = ""; this.touchEls = now; this.pad = bot ? null : this.padOf;
    const T = this.g.input.touch; T.gas = T.brake = T.steer = T.climb = T.wayX = T.wayY = 0; T.hand = false; this._formSays(bot); if (this.nos) this.nos.style.display = bot ? "none" : ""; const m = this.act.manual; if (m) { if (bot && this.shifter.on) this.shifter.toggle(); m.hidden = bot; } for (const e of [this.dash.el, this.dashShow]) e.style.setProperty("display", bot ? "none" : "", "important"); this.fit();
  }
  // What the Transform key makes of it next.
  _formSays(bot) { const f = this.act.form, t = bot ? "truck" : "robot"; f.children[1].textContent = t; f.title = "Transform into the " + t + ". It takes two seconds, and a hit in the middle of it does more harm (E)"; f.setAttribute("aria-label", "Transform into the " + t); }
  _sticks(walks = this.g.walks) {
    const g = this.g, T = g.input.touch, make = (cls, inner, label, on) => {
      const e = $("div", "wstick " + cls); e.innerHTML = inner + "<i></i>"; e.setAttribute("aria-label", label); const knob = e.lastChild; let x0 = 0, y0 = 0;
      // the thumb's landing near the middle is the middle; from there the knob goes with it, and stops at the rim
      const to = (ev, down) => { const r = e.getBoundingClientRect(), run = Math.max(1, (r.width - knob.offsetWidth) / 2 - 2); let x = (ev.clientX - r.left - r.width / 2) / run, y = (ev.clientY - r.top - r.height / 2) / run; if (down) { const m = Math.hypot(x, y), k = m < 0.45 ? 1 : 0; x0 = x * k; y0 = y * k; } x -= x0; y -= y0; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } knob.style.transform = "translate(" + (x * run).toFixed(1) + "px," + (y * run).toFixed(1) + "px)"; on(x, -y, true); };
      this.holds.push(hold(e, { down: ev => { e.classList.add("down"); to(ev, true); }, move: ev => to(ev), up: () => { e.classList.remove("down"); knob.style.transform = ""; on(0, 0, false); } })); return e;
    }, bent = (x, y, dead, exp) => { const m = Math.hypot(x, y); if (m < dead) return [0, 0]; const k = Math.pow(Math.min(1, (m - dead) / (0.94 - dead)), exp) / m; return [x * k, y * k]; };
    const arrows = "<b class='n'>\u25B2</b><b class='e'>\u25B6</b><b class='s'>\u25BC</b><b class='w'>\u25C0</b>";
    this.aimAt = [0, 0]; const flies = g.rig.tracks && g.rig.tracks.rotor, two = [make("go", arrows, flies ? "Fly" : walks ? "Walk" : "Drive", (x, y) => { [T.wayX, T.wayY] = bent(x, y, 0.1, 1.35); }),
      make("sights", "<svg viewBox='0 0 100 100' aria-hidden='true'><circle cx='50' cy='50' r='33'/><path d='M50 4v20M50 76v20M4 50h20M76 50h20'/></svg>", "Aim", (x, y, on) => { this.aimAt = bent(x, y, 0.06, 1.7); const S = g.sight; if (S && S.swipes) if (on) S.swipes.add(this); else S.swipes.delete(this); })];
    // A helicopter goes up and down as well: a pair of keys beside the stick that aims, held for as long as it should climb or sink. Either thumb reaches them.
    if (flies) {
      const box = $("div", "chop"), pair = $("div", "climb"), up = $("button"), down = $("button"); up.innerHTML = "<b>\u25B2</b>Up"; down.innerHTML = "Down<b>\u25BC</b>"; [[up, 1, "Go up"], [down, -1, "Go down, and land at the bottom"]].forEach(([b, k, label]) => { b.type = "button"; b.setAttribute("aria-label", label);
        this.holds.push(hold(b, { down: () => { b.classList.add("down"); T.climb = k; }, move: () => {}, up: () => { b.classList.remove("down"); if (T.climb === k) T.climb = 0; } })); pair.append(b); }); box.append(pair, two[1]); two[1] = box; }
    return two;
  }
  // The aiming stick, once a frame: the view turns as far as it is pushed, slower with the ring on a rig, so that it stays on it.
  aimBy(dt) { const A = this.aimAt, g = this.g; if (!A || !A[0] && !A[1] || g.paused || g.done) return; if (g.canTurn === false) g.setCamera(0); const k = (g.sight && g.sight.locked ? 0.6 : 1) * dt; g._look_by(A[0] * 2.7 * k, -A[1] * 1.15 * k); }
  get fingers() { return this.root.classList.contains("touch") && !document.body.classList.contains("keys"); }
  // Split screen: where the other driver is along the trail, in the place of the room's code.
  gap() {
    const g = this.g, c = g.convoy && g.convoy.isJob ? [...g.remotes.values()].find(r => r && r.near) : g.convoy; if (!this.room) return; let t = g.net.drivers.length ? "Other driver loading" : "On your own";
    if (c && c.seen && !g.derby) { const d = c.s - g.s, m = Math.abs(d), km = g.settings.units === "km"; t = c.name + (g.play || g.arena || m < 15 ? (g.play || g.arena ? " is here" : " is with you") : " · " + (km ? (m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 10) * 10 + " m") : m >= 320 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft") + (d > 0 ? " ahead" : " behind")); }
    if (t !== this._gapT) { this._gapT = t; this.room.textContent = t; }
  }
  showActs(on, quiet) {
    const g = this.g; if (on == null) on = this.root.classList.contains("acts-off");
    this.root.classList.toggle("acts-off", !on); this.actsFold.firstChild.textContent = on ? "▾" : "Gear ▴";
    this.actsFold.title = on ? "Hide these keys" : "Show the gear keys"; this.actsFold.setAttribute("aria-expanded", on);
    if (!quiet) { g.settings.hideActs = !on; if (g.app && g.app.persist) g.app.persist(); }
  }
  showDash(on) {
    const g = this.g; if (on == null) on = this.root.classList.contains("dash-off");
    this.root.classList.toggle("dash-off", !on); g.settings.hideDash = !on; if (g.app && g.app.persist) g.app.persist();
  }
  frame(dt) {
    if (anyHeld()) sweep();      // a pedal or the pad that went out of sight under a finger lets go
    // a rig that can fly has a steering pad that also goes up and down; its down half lights once the rig is in the air
    { const G = this.g.gadgets, air = !!(G && G.canFly), fl = air && G.flying; if (this.pad && air !== this._air) { this._air = air; this.pad.classList.toggle("air", air); if (!air) this.g.input.touch.climb = 0; } if (this.pad && fl !== this._fl) { this._fl = fl; this.pad.classList.toggle("flying", fl); } const cut = fl && !!this.g.veh.man.cut; if (this.pad && cut !== this._cut) { this._cut = cut; this.pad.classList.toggle("cut", cut); } }
    if ((this._fitN = (this._fitN || 0) + 1) % 6 === 0) this.fit();
    { const v = this.g.veh; const a = v.kit.swayAuto || v.kit.rlAuto ? (v.sway ? 1 : 0) + (v.rearLock ? 2 : 0) : 0; if (a !== (this._autoLamps || 0)) { this._autoLamps = a; this.dash.sync(); } }      // the AUTO sway lamp follows the suspension
    this.shifter.frame();
    // Nitrous key: the ring drains while the shot burns, then fills over the minute's wait with the seconds left under
    // the name, and glows when the bottle is ready again.
    if (this.nos) { const b = this.nos, on = this.g.veh.nitro > 0, wait = !on && this.g.nosCool > 0, t = on ? Math.ceil(this.g.veh.nitro) + "s" : wait ? Math.ceil(this.g.nosCool) + "s" : "ready";
      if (b.children[1].textContent !== t) { b.children[1].textContent = t; b.setAttribute("aria-label", "Nitrous, " + (on ? "burning, " + t + " left" : wait ? "ready in " + t : "ready")); }
      const f = on ? this.g.veh.nitro / 6 : wait ? 1 - Math.min(60, this.g.nosCool) / 60 : 1, pc = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + "%"; if (b._pc !== pc) { b._pc = pc; b.style.setProperty("--fill", pc); }
      b.classList.toggle("burn", on); b.classList.toggle("wait", wait); b.setAttribute("aria-disabled", on || wait ? "true" : "false"); }
    if (this.rounds) { const b = this.act.form, F = this.g.veh.form, on = !!F && F.k !== F.to, pc = (on ? (F.to ? F.k : 1 - F.k) * 100 : 100).toFixed(0) + "%"; if (b._pc !== pc) { b._pc = pc; b.style.setProperty("--fill", pc); b.classList.toggle("wait", on); } }      // its ring fills as it changes
    { const ob = this.g.retryOb(), on = !!ob; if (this.act.retry.hidden === on) this.act.retry.hidden = !on; if (this.again.hidden === on) this.again.hidden = !on;
      if (on && this.again._ob !== ob) { this.again._ob = ob; this.again.setAttribute("aria-label", "Retry " + ob.name); } }
    const g = this.g, v = g.veh, km = g.settings.units === "km";
    this.speed.textContent = Math.round((g.flies ? Math.hypot(v.v[0], v.v[2]) : Math.abs(v.fwdSpeed)) * (km ? 3.6 : 2.237));
    { const r = g.rig.beast ? this._gait(v) : g.flies ? Math.round(Math.max(0, v.tracks.clear) * (km ? 1 : 3.281) / (v.tracks.clear > 30 ? 10 : 1)) * (v.tracks.clear > 30 ? 10 : 1) + (km ? " m up" : " ft up") : (v.kit.ranges.length > 1 ? v.tc : v.tc === "2H" ? "RWD" : "AWD") + (v.stalled > 0 ? " · stalled" : ""); if (r !== this._range) { this._range = r; this.range.textContent = r; } }      // the gear is on the rev readout under it
    if (g.cruise) this.time.hidden = true; else this.time.textContent = fmtTime(g.clock);
    const left = Math.max(0, g.world.length - g.s) / (km ? 1000 : 1609.34); if (!g.jobs && !g.heist && !g.hunted) this.dist.textContent = g.cruise ? "Free drive" : g.race && g.race.state !== "idle" ? g.race.line(km) : g.rally ? g.rally.line(km) : (left >= 10 ? left.toFixed(0) : left.toFixed(1)) + (km ? " km" : " mi") + " to go";
    this.fill.style.width = Math.min(100, g.s / g.world.length * 100).toFixed(1) + "%";
    const secs = g.world.sections, obs = secs || g.world.obstacles;
    if (g.heist || g.hunted) { /* their own bars (js/heist.js, js/hunted.js) */ }
    else if (g.jobs) {
      const J = g.jobs, line = J.line(km), j = J.job; if (line !== this._obLine) { this._obLine = line; this.stage.textContent = line; }
      { const can = !!j; if (this.skip.disabled === can) this.skip.disabled = !can; }
      this.jobMarks.forEach((m, k) => { const q = J.list[k], st = q.state === "done" ? "done" : k === J.i && (q.state === "there" || q.state === "pull") ? "on" : k < J.i ? "skip" : ""; if (m._st !== st) { m._st = st; m.className = "ob job " + st; } });
      this.dist.textContent = J.total.toLocaleString("en-US") + " pts";
    } else if (obs.length) {
      const i = secs ? g.secNext || 0 : g.obNext, o = obs[i]; let line;
      const pips = o && o.rating ? " ◆" + o.rating : "";
      if (!o) line = secs ? obs[obs.length - 1].name + " · last part of the lap" : "All " + obs.length + " obstacles behind you";
      else if (g.s >= o.s0 - 5) line = "▶ " + o.name + pips;
      else { const d = o.s0 - g.s; line = o.name + pips + " · " + (km ? (d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.round(d / 10) * 10 + " m") : (d >= 320 ? (d / 1609.34).toFixed(1) + " mi" : Math.round(d * 3.281 / 50) * 50 + " ft")); }
      { const can = !secs && !!o; if (this.skip.disabled === can) this.skip.disabled = !can; }      // at an obstacle it skips that one
      { const at = !secs && !!o && g.s >= o.s0 - 14, lab = at ? (obs[i + 1] ? "Skip past " + o.name + " to " + obs[i + 1].name : "Skip past " + o.name) : "Skip ahead to the next obstacle"; if (lab !== this._skipLab) { this._skipLab = lab; this.skip.setAttribute("aria-label", lab); this.skip.title = lab + " (O)"; } }
      if (line !== this._obLine) { this._obLine = line; this.stage.textContent = line; }
      this.obMarks.forEach((m, k) => { const st = g.obState[k] || (k === i && g.s >= o.s0 - 5 ? "on" : ""); if (m._st !== st) { m._st = st; m.className = "ob " + st + (m._hard ? " hard" : ""); } });
    }
    const pt = this.tilt.firstChild, rl = this.tilt.lastChild, pd = Math.round(v.pitch * 57.3), rd = Math.round(v.roll * 57.3);
    pt.textContent = (pd > 0 ? "▲ " : pd < 0 ? "▼ " : "") + Math.abs(pd) + "°"; rl.textContent = "tilt " + Math.abs(rd) + "°";
    pt.classList.toggle("hot", Math.abs(pd) > 28); rl.classList.toggle("hot", Math.abs(rd) > 24);
    this.altitude(dt, v, km); this.output(dt, v);
    let label = "";
    for (let i = 0; i < 4; i++) {
      const w = v.wheels[i], e = this.tireEls[i];
      const load = w.contact ? Math.min(1, w.N / (w.nStatic * 2)) : 0;
      e.style.setProperty("--load", load.toFixed(2));
      e.className = !w.contact ? "airb" : w.spin > 0.8 ? "spin" : w.sink + (w.rut || 0) > 0.1 ? "sunk" : w.flat ? "flat" : "";
      label += ["Front left", "Front right", "Rear left", "Rear right"][i] + (e.className === "airb" ? " in the air" : e.className === "spin" ? " spinning" : e.className === "sunk" ? " dug in" : " gripping") + ". ";
    }
    this.tires.setAttribute("aria-label", label);
    this.axF.classList.toggle("on", v.frontLock); this.axR.classList.toggle("on", v.rearLock);
    { const on = !!v.absOn; if (on !== this._absOn) { this._absOn = on; this.abs.classList.toggle("on", on); } }
    const sf = v.wheels.find(w => w.contact); this.ground.textContent = sf ? (sf.surf === 8 && this.g.play && this.g.play.paved || SURFACES[sf.surf].name) + (v.wade > 0.15 ? " · water " + Math.round(v.wade * (km ? 100 : 39.4)) + (km ? " cm" : " in") : "") : v.man && v.man.hover ? (v.man.cut ? "Free fall · " : "Flying · ") + (km ? Math.round(v.man.alt) + " m" : Math.round(v.man.alt * 3.281) + " ft") : v.tracks && v.tracks.swims ? "Deep water" : "Airborne";
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) { if (this.more.length) this._line(this.more.shift(), 3.5); else this.hint.classList.remove("show"); } }
  }
  // What an animal is doing, in a word (where a rig has its drive).
  _gait(v) { const s = Math.hypot(v.v[0], v.v[2]), L = v.tracks; return v.tool.out ? "Down" : L.swims ? "Swimming" : L.deep > v.rig.roof ? "On the bottom" : v.tool.act ? v.tool.act.name : s < 0.4 ? "Standing" : s < v.rig.vmax * 0.5 ? "Walking" : "Running"; }
  // The engine's horsepower and torque: eased a little and written ten times a second, so the figures can be read.
  output(dt, v) {
    if (v.rig.beast) { const h = String(Math.ceil((1 - v.tool.hurt) * 100)); if (this.powHp.textContent !== h) this.powHp.textContent = h; return; }
    v.output(this._out); const k = dt > 0 ? Math.min(1, dt * 10) : 1; for (let i = 0; i < 2; i++) this._pw[i] += (this._out[i] - this._pw[i]) * k;
    if (dt > 0 && (this._pwT -= dt) > 0) return; this._pwT = 0.1;
    const a = Math.round(this._pw[0]).toLocaleString("en-US"), b = Math.round(this._pw[1]).toLocaleString("en-US");
    if (this.powHp.textContent !== a) this.powHp.textContent = a; if (this.powTq.textContent !== b) this.powTq.textContent = b;
  }
  // Altitude of the ground under the rig (or of the rig, in the air). Eased over a third of a second so the springs do not
  // make the last figure flicker; being set down somewhere else goes straight to the new height.
  altitude(dt, v, km) {
    const y = v.p[1] - v.cgH; if (!Number.isFinite(y)) return;
    this._alt = this._alt == null || Math.abs(y - this._alt) > 25 ? y : this._alt + (y - this._alt) * Math.min(1, dt * 3);
    const a = this._alt * (km ? 1 : 3.281);
    if (this._altV == null || this._altKm !== km || Math.abs(a - this._altV) > 0.7) { this._altV = Math.round(a); this._altKm = km; }
    const n = (this._altV < 0 ? "\u2212" : "") + Math.abs(this._altV).toLocaleString("en-US"), t = n + (km ? " m" : " ft");
    if (t === this._altT) return; this._altT = t;
    this.altN.textContent = n; this.altU.textContent = km ? "m" : "ft"; this.alti.setAttribute("aria-label", "Altitude " + n + (km ? " metres" : " feet"));
  }
  // Keep the controls off each other when there is not the room for all of them at full size. Every gear and gadget key
  // is shown, in as many rows as it takes, so a short screen with everything open can ask for more height than it has.
  // This tries the driving screen at full size, then tightened one step at a time (css/app.css, "when the controls do not
  // fit"), and keeps the first that fits. It runs again only when something that changes the layout has changed.
  fit(force) {
    const r = this.root; if (r.hidden || !this.msg || this.g.kid) return;      // (Kid controls puts all of it away)
    let open = 0; for (const m of this.msg.children) if (!m.hidden && (m === this.hint ? m.classList.contains("show") && m.textContent.length : m.offsetWidth)) open += m === this.hint ? m.textContent.length : 1000;
    const pan = this.right.querySelector(".gadgets"), sig = innerWidth + "x" + innerHeight + r.className + this.acts.querySelectorAll(".key:not([hidden])").length + (pan && !pan.hidden ? "g" : "") + open;
    if (!force && sig === this._sig) return; this._sig = sig;
    for (let t = 0; t <= 3; t++) { if (t) r.dataset.tight = t; else delete r.dataset.tight; if (this._fits()) break; }
  }
  _fits() {
    const r = this.root, hit = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    // an upright phone: full rows under the top row, with a row of free view between them. No free row, no fit.
    if (getComputedStyle(this.left).display === "contents") return parseFloat(getComputedStyle(r).gridTemplateRows.split(" ")[1]) >= 1;
    // otherwise two stacks: neither may reach the top row or the other, and no message may lie on one
    const top = this.top.getBoundingClientRect(), l = this.left.getBoundingClientRect(), rt = this.right.getBoundingClientRect();
    if ((l.height > 0 && l.top < top.bottom + 2) || (rt.height > 0 && rt.top < top.bottom + 2) || hit(l, rt)) return false;
    for (const m of this.msg.children) { if (m.hidden || (m === this.hint && !m.classList.contains("show"))) continue; const b = m.getBoundingClientRect(); if (hit(b, l) || hit(b, rt)) return false; }
    return true;
  }
  // Settings can turn off two kinds of line (the owner, 2026-12-28): Tips (`tip`: how to drive, what to try) and
  // Announcements (`news` for a line, `flash` for a banner: names of places, what was conquered, what the others are doing).
  // `say` and `call` always show, for what the driver would be lost without: the answer to a key, why the rig will not go, a start signal, a result asked for.
  tip(text, secs) { if (this.g.settings.tips !== false) this.say(text, secs); }
  news(text, secs) { if (this.g.settings.news !== false) this.say(text, secs); }
  flash(...a) { if (this.g.settings.news !== false) this.call(...a); }
  // whole: for as long as was asked, to go with a banner that stays as long
  say(text, secs = 4, whole = false) {
    if (!text) return;
    if (text === this.lastHint && (this.hintT > 0 || this.more.length)) return;
    this.lastHint = text; this.more = whole ? [] : pages(text); if (whole) this._line(text, secs, true); else this._line(this.more.shift(), this.more.length ? 3.5 : secs);
  }
  // a line stays long enough to read and no longer: 3.5 s at the very most. What takes longer to read comes a sentence or two at a time (`pages`).
  _line(text, secs, whole) { this.hint.textContent = text; this.hint.classList.add("show"); this.hintT = whole ? secs : Math.min(secs, 3.5, 1.2 + text.length / 28); }
  // secs: how long it stays, for a line that takes longer to read than a name; quip: the line is a sentence, so it is set as one
  call(title, sub, secs, quip = false) {
    this.banner.innerHTML = ""; this.banner.append($("b", null, title), $("span", quip ? "quip" : null, sub || ""));
    this.banner.style.animationDuration = secs ? secs + "s" : ""; this.banner.classList.remove("show"); void this.banner.offsetWidth; this.banner.classList.add("show");
  }
  dispose() { this._taps(); if (this.holds) for (const h of this.holds) forget(h); if (this._fullOff) this._fullOff(); if (this.shifter) this.shifter.dispose(); this.root.innerHTML = ""; this.root.hidden = true; this.root.className = ""; }
}
