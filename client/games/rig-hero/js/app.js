// Rig Hero: menus, saved progress, and starting a run.
import { onWeak, steadyJson } from "./steady.js";
import { AIR } from "./ranger.js";
import { tilt } from "./kid-ui.js";
import * as THREE from "../vendor/three.module.min.js";
import { clearAway } from "./easel.js";
import { Box, driveNote, line as boxLine, undo } from "./black-box.js";
import { GarageView } from "./garage-view.js";
import { BEASTS } from "./beast-data.js";
import { aboard, alive, aboutHurt, called } from "./character.js";
import { RIGS, RIG, GEAR, GEAR_BY_ID, GEAR_IN, gearArt, DEFAULT_GEAR, GEAR_SLOTS, engineOf, tireChoices, fitIds, LIFTS, engineChoices, TREADS, TREAD_BY_ID, stockTread, TUNES, INDUCTIONS, IND_BY_ID, stockInd, fitsRig, TABS } from "./rigs.js";
import { TERRAIN_NAMES } from "./surfaces.js";
import { AID_MODES } from "./road.js";
import { curveOf } from "./powertrain.js";
import { boxOf } from "./gearbox.js";
import { Input } from "./input.js";
import { PadUI } from "./pad-ui.js";
import { Back } from "./back.js";
import { Sound } from "./audio.js";
import { Leave } from "./leave.js";
import { Game } from "./game.js";
import { warmRig } from "./rig-model.js";
import { Music } from "./music.js";
import { fmtTime } from "./hud.js";
import { feet, metric, miles, setUnits } from "./units.js";
import { RALLY_CARS, fmtStage } from "./rally.js";
import { Net, serverBase, wake, canHost, PIT, HUNT, placeIn } from "./net.js";
import { roomSheet, serverLine } from "./friends.js";
import { Voice } from "./voice.js";
import { rigStats, AXLE_NAMES } from "./stats.js";
import { INDEX, along } from "./indexes.js";
import { bestFirst } from "./rig-ranks.js";
const scoreOf = id => menuOf(id) === "heist" ? "race" : menuOf(id);      // whose index a finished drive is kept by. (A city driven end to end with no police is a street race; a heist keeps its own book: js/heist-menu.js)
const flexOf = id => ["race", "heist"].includes(menuOf(id)) ? "flexR" : "flex";      // where the logbook keeps the lowest index that finished a trail: Crawl, or Race on racing's maps
import { stockSummary, isStock, STOCK_NAME, KIT_NAME } from "./stock.js";
import { AXLE, axleChoices, axleOf, matchedAxle, crawlRatio, gearTire, tireOf, setupOf, SETUPS, SETUP_BY_ID } from "./tuning.js";
const ANY_AXLE = AXLE["ford-f150-raptor-r"];      // the keys shown, greyed, where there is nothing to regear
import { Feel } from "./feel.js";
import { LEVELS, raceEnds, RESET_HOLD } from "./race.js";
import { MAX_RIVALS, POCKET_RIVALS, SPLIT_RIVALS, place } from "./race-core.js";
import { DRIVERS, DRIVER, history } from "./rivals.js";
import { DERBY_LEVELS, armorOf, armsOf, TEAMS, split } from "./derby-core.js";
import { ARENAS, GAMES, arenaOf, gameOf, fits as playable, tidyPicks, CLASSES, classOf, rigsIn, threat } from "./derby-picks.js";
import { sides, seatKeys, setMode, move as moveSide, modes, noteFor, roster, tidy as tidyTeams, MODES, LEAST } from "./teams.js";
import { guard, releaseAll, full, taps } from "./touch.js";
import { Split, mySeat } from "./split.js";
import { mend } from "./save.js";
import { graphicsFor, graphicsName, phoneLevels, HIGH_NOTE, highOpen, settle, isTablet, firstQuality, chipOf, WEAK_NOTE, shellOf, startOn, POCKET, Trial, CALMED } from "./quality.js";
import { drivable, openTrip } from "./trip.js";
import { CITIES, HEISTS } from "./heist-cities.js";
import { forgetTowns, heistDone, heistSave, heistSetup, heistSwap, jobs, planned } from "./heist-menu.js";
import { HUNT_LEVELS } from "./hunted.js";
import { openHome } from "./home.js";
import { arenaSheet, gameSheet, openEvent } from "./menus.js";
import { openBill } from "./bill.js";
import { eventScreen } from "./events.js";
import { keepLap } from "./laps.js";
import { mapsOf, menuOf, tile } from "./menu-parts.js";
import { Offline, canSave } from "./offline.js";

// which part of the rig each row of mods is about (the bays of js/garage-view.js)
const BAY_OF = { Tires: "tires", Lift: "lift", Regear: "axle", Suspension: "susp", Engine: "engine", Upgrades: "engine", Induction: "engine", "Tire type": "tires" };
const KITS = Object.keys(GEAR_IN).filter(p => p !== "crawl"), placeFor = id => id === PIT ? "derby" : id === HUNT ? "crawl" : menuOf(id);      // the menus with gear picks of their own, and the menu whose picks a map is driven with
const ART = window.RH_ART || "../mud-steel-glory/assets/";
const SAVE = "rig-hero-v1";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const wayBack = (b, on = true) => { if (on) b.dataset.back = 1; return b; };      // the key any Back presses, where none says so (js/back.js)
const kickOf = (app, t) => t.name + (t.state === "TRK" ? "" : " \u00b7 " + app.stateName(t.state));      // over an end screen: a trail and its state, a place by its name alone

// Who you meet in a demolition derby: drawn at random each time from this list or from a class (js/derby-picks.js), or the ones you picked.
const CLASS = Object.fromEntries(CLASSES.map(c => [c.id, c])), WAVERS = 5;      // (WAVERS: how many computers take turns in the waves)
const DERBY_WHO = {
  mix: { name: "Mixed", small: "a bit of all", note: "A new mix of trucks and cars every time.", rigs: ["toyota-older", "chevy-k5", "ford-bronco", "defender-classic", "jeep-wrangler-jl", "toyota-fj40", "ford-f150-raptor-r", "rivian-r1t", "ineos-grenadier", "audi-quattro-s1", "porsche-gt3-rs", "dune-buggy", "suzuki-jimny", "delorean"] },
  ...Object.fromEntries(CLASSES.map(c => [c.id, { name: c.name, small: c.small, note: c.note }])),
  pick: { name: "Your pick", small: "choose each", note: "Choose for each of them, below: an exact rig, or any rig of a class." }
};

const PLACES = { crawl: "crawling", race: "racing", derby: "demolition", heist: "heists" };
const FAST = ["porsche-gt3-rs", "corvette-zr1x", "toyota-supra-mk4", "audi-quattro-s1", "lancia-delta-s4", "aston-db5", "delorean", "red-bull-rb1"];      // the race screen's "Sports cars"
class App {
  constructor() {
    this.place = "crawl"; this.eventView = null; this.kept = { camp: null, shop: null, race: null, derby: null };      // see _putAway
    this.canvas = document.getElementById("view"); this.menu = document.getElementById("menu"); this.hudEl = document.getElementById("hud");
    this.loading = document.getElementById("loading"); this.sheet = document.getElementById("sheet");
    this.params = new URLSearchParams(location.search);
    this.seat = mySeat(this.params); if (this.seat) this.seat.listen(window); this.saveKey = this.seat ? this.seat.key : SAVE;      // half of a split screen (js/split.js), with a save of its own; null in the game as it always was
    let s = {}; try { s = this.seat ? this.seat.save() : JSON.parse(localStorage.getItem(SAVE) || "{}"); } catch (e) { /* private mode: play without saving */ }
    s = mend(s);      // whatever was in it (js/save.js)
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.save = Object.assign({ rig: "jeep-wrangler-jl", gear: [], best: {}, last: null, log: {} }, s);      // no gear is picked for you
    // Stock capability became what every rig starts on (2026-12-28). Your own pick is kept: `stock` is only in a save when you pressed it.
    // A computer rig's was written as false whenever its setup was opened, picked or not, so those start on stock, once.
    if (!this.save.kitMine) { for (const b of [].concat((this.save.race || {}).cars, (this.save.derby || {}).cars, this.save.convoyBuild)) if (b && b.stock === false) delete b.stock; this.save.kitMine = 1; }
    if (!Array.isArray(this.save.gear)) this.save.gear = [];
    if (!this.save.gearMine) { if (this.save.gear.join() === DEFAULT_GEAR.join()) this.save.gear = []; this.save.gearMine = 1; }      // once: a save still holding the six cards the game used to hand out, untouched, starts empty too
    if (s.settings && !this.seat) settle(s.settings, highOpen(this.params), isTablet(coarse, Math.min(screen.width, screen.height)), phoneLevels(this.params));      // a save from when High was what Medium is now
    this.settings = Object.assign({ units: "mi", quality: firstQuality(coarse, Math.min(screen.width, screen.height)), look: 3, sound: true, music: "on", ambience: "on", vibrate: true, touchSteer: "normal", brakeLine: true, brakeHelp: false, coDriver: "voice", score: false, damage: false, tips: true, news: true, voice: false, kid: false, kidSteer: "sides", time: "trail", weather: "clear" }, s.settings || {}); setUnits(this.settings.units);
    if (!RIG[this.save.rig] || RIG[this.save.rig].off) this.save.rig = "jeep-wrangler-jl";
    if (this.save.convoy && (!RIG[this.save.convoy] || RIG[this.save.convoy].off)) this.save.convoy = "";
    if (!RIG[this.save.convoy]) this.save.convoy = "";
    if (!this.save.fit || typeof this.save.fit !== "object") this.save.fit = {};
    if (this.save.gear.includes("40s-with-a-lift")) this.save.fit[this.save.rig] = Object.assign({}, this.save.fit[this.save.rig], { tire: 40 });      // the old card, now the tyre scale
    for (const [card, tread] of [["mud-tires", "mt"], ["studded-tires", "snow"]]) if (this.save.gear.includes(card)) this.save.fit[this.save.rig] = Object.assign({ tread }, this.save.fit[this.save.rig]);      // the old tyre cards, now the tyre type row
    if (this.save.gear.includes("v8-swap")) this.save.fit[this.save.rig] = Object.assign({ ind: "sc" }, this.save.fit[this.save.rig]);      // the old Supercharger card, now on the induction row
    for (const k in this.save.fit) { const f = this.save.fit[k]; if (f && f.tune >= 4) { f.tune = 3; if (!f.ind) f.ind = "sc"; } }      // the blower was briefly a fourth stage
    this.save.gear = this.save.gear.filter(g => GEAR_BY_ID[g] && !GEAR_BY_ID[g].off && GEAR_IN.crawl.includes(g)).slice(0, GEAR_SLOTS);
    // each menu keeps its own gear cards (owner, 2027-01-01: "unique to the menu"): `gear` is crawling's, `kits` the others'. The first time, each has those of the old picks it offers
    { const K = this.save.kits && typeof this.save.kits === "object" ? this.save.kits : (this.save.kits = Object.fromEntries(KITS.map(p => [p, this.save.gear.slice()]))); for (const p of KITS) K[p] = (Array.isArray(K[p]) ? K[p] : []).filter(g => GEAR_IN[p].includes(g)).slice(0, GEAR_SLOTS); }
    if (POCKET && !this.seat && Trial.closed() && this.settings.quality === "high") { this.settings.quality = "medium"; this.calmed = true; this.persist(); }
    this._raceSave();
    guard();      // the browser keeps its hands off: no page drag, zoom, text selection or long-press menu (touch.js)
    this.input = new Input(); this.input.feel = this.settings.touchSteer; this.back = new Back(this); this.padUI = new PadUI(this); taps(this.menu, ".bar .key"); this.sound = new Sound(); this.sound.on = this.settings.sound;
    this.here = new Leave(sure => this._gone(sure), () => this._back(), () => this.sound.hold());      // before unlock: a touch says the player is here, then it lets the sound go
    for (const ev of ["pointerdown", "touchend", "pointerup", "click", "keydown"]) window.addEventListener(ev, () => this.sound.unlock(), { capture: true, passive: true });
    // voice chat in an online room (voice.js). In a split screen there is one for the computer: the halves use the page's (main)
    const each = fn => { for (const a of this._apps()) fn(a); };
    this.voice = this.seat ? this.seat.split.app.voice : new Voice({ change: () => each(a => a._voiceShow()), say: t => each(a => a.game && a.game.running && !a.game.paused ? a.game.hud.say(t, 6) : a.padUI.say(t)), mic: on => { this.sound.setMic(on); each(a => a.sound.setMic(on)); }, duck: on => each(a => a.sound.duck(on)),
      loud: n => { const v = (this.save.vol || {})[n]; return typeof v === "number" ? Math.max(0, Math.min(2, v)) : 1; }, keep: (n, v) => { const o = Object.assign({}, this.save.vol); delete o[n]; if (v !== 1) o[n] = v; for (const k of Object.keys(o).slice(0, -30)) delete o[k]; this.save.vol = o; this.persist(); } });
    this.hooks = null; this.game = null; this.state = null;
    if (!this.seat) { if (window.RH_CARD) this.sound.open(); if (window.RH_OPENING) window.RH_OPENING.sound = this.sound; this.music = new Music(this); }      // the menu's tune (js/music.js); a sound card the opening made is this game's from here on
    if (this.seat) { const st = this.seat; st.app = this; this.padUI.pads.source = () => { const p = st.pad(); return p ? [p] : []; }; this.sound.vol = 0.36; this.sound.pan = st.split.cfg.layout === "side" ? (st.n === 1 ? -0.55 : 0.55) : 0; document.body.classList.add("seat"); this.padUI._mode(!st.keys); }
    this.mode = ["jobs", "race", "derby", "chase", "hunted"].includes(this.params.get("mode")) ? this.params.get("mode") : ""; if (!this.seat && (this.mode === "race" || this.mode === "derby")) this.place = this.mode; else if (!this.seat && this.mode === "chase") this.place = "heist";      // "jobs": recovery jobs (js/recovery-jobs.js); "race": racing (js/race.js); "": a plain run
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !coarse, powerPreference: "high-performance" });
      if (!this.params.has("hook")) this.renderer.debug.checkShaderErrors = false;      // asking makes the browser wait for each one (the checks still ask)
      this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.82;
    } catch (e) { this.noGL = true; }
    this.canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this._dark(); }); this.canvas.addEventListener("webglcontextrestored", () => this._light());
    if (this.renderer && !coarse && !this.seat && !navigator.webdriver && (!(s.settings && s.settings.quality) && this.settings.quality === "medium" || this.settings.lowFor)) {      // a computer's first time: what its chip can run. Low put there for one chip (`lowFor`) is looked at again on another, or a gaming card switched on later would stay on Low.
      const c = chipOf(this.renderer.getContext()), o = this.settings; if (c && o.lowFor !== c.name) { o.quality = startOn(c); if (o.quality === "low") o.lowFor = c.name; else delete o.lowFor; }
    }
    const refit = () => { this._fitKey = ""; scrollTo(0, 0); };
    addEventListener("pagehide", () => this._keepMud()); addEventListener("resize", refit); addEventListener("orientationchange", () => { refit(); setTimeout(refit, 350); });
    if (window.visualViewport) visualViewport.addEventListener("resize", refit);
    if (!this.seat) {      // the black box (js/black-box.js)
      setInterval(() => this._note(), 5000); addEventListener("pagehide", () => this._note()); addEventListener("error", e => Box.error(e.message));
    }
    this.boot();
  }
  // The player went to another tab or app, locked the phone or closed the page (leave.js): the drive is paused, and nothing is
  // heard, said, felt or listened to until they are back. They come back to the pause menu.
  _gone(sure) {
    if (!this.seat) { this._note(); Box.out(true); }
    if (!sure) return this.sound.leave(false);
    const g = this.game; if (g && g.running && !g.paused && !g.done && !this._shut) g.togglePause();
    if (!this.seat) this.voice.leave(); this.sound.leave();
    try { if (window.speechSynthesis) speechSynthesis.cancel(); if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(0); } catch (e) { /* not on this browser */ }
  }
  _back() { if (this._shut) return; if (!this.seat) Box.out(false); this.sound.back(); if (!this.seat) this.voice.back(); if (this.game) this.game.last = performance.now(); }
  // The drive, written down to carry on with. Only a plain one: nothing else is overwritten or thrown away by it.
  _note() { const g = this.game; if (!g || this._loading) return; if (g.done) { Box.drive = null; return; } try { const d = driveNote(g); if (d) Box.drive = d; } catch (e) { console.warn("The drive was not written down", e); } }
  // Closed in the middle of something a moment ago: a phone runs lighter for a day (`light`, set in boot), and a drive can be picked up again.
  _closedBefore(was) {
    const d = Box.drive, drive = was.doing === "driving" || was.doing === "loading"; if (!drive) return;
    const calm = this.settings.quality !== "low" && Box.lately("drive") > 1, go = low => () => { this.closeSheet(); if (low) { this.settings.quality = "low"; this.persist(); } if (d) this.carryOn(); else this.home(); };
    if (!d && !calm) return;
    this.openSheet(el("h2", null, "Your drive was cut short"), el("p", "sub", "The game closed by itself " + (was.doing === "loading" ? "while loading " : "on ") + was.what + "." + (d ? " You can carry on from where you were." : "") + (calm ? " It has happened more than once today. Low graphics asks much less of this device." : "")),
      ...(d ? [btn("Carry on", "key-amber", go(false))] : []), ...(calm ? [btn(d ? "Carry on with Low graphics" : "Use Low graphics", "", go(true))] : []), btn("Not now", "", () => this.closeSheet()));
  }
  carryOn() { const d = Box.drive; if (!d || !RIG[d.rig] || RIG[d.rig].off || !this.catalog.trails.some(t => t.built && t.id === d.trail)) { Box.drive = null; return this.home(); } this.mode = ""; return this.drive(d.trail, d.rig, d.gear, undefined, false, { ...undo(d.k), carry: true }); }
  // The device took the drive's graphics away: phones do it to a game left in the background, a computer when its graphics chip starts
  // over. The drive waits in the pause menu. Given back, three.js sends everything again that the page still holds, but not what was
  // only ever drawn on the chip: the sky as paint, glass and shade see it, without which a drive stayed dark to its end.
  _dark() {
    if (this._shut) return; this._blind = true; if (this._loading) this._cut = true; const g = this.game; if (this.seat && g && g.running && !g.paused && !g.done) g.togglePause();
    if (!this.seat && g && !this._loading) return this._lostPicture();      // (what is left here: half a split screen, and a load)
    const ask = () => { if (!this._blind || this._shut) return; if (document.hidden || !this.game && !this._once) { this._darkT = setTimeout(ask, 4000); return; }      // (away: nobody to tell yet)
      this._told = true; this.openSheet(el("h2", null, "The picture is gone"), el("p", "sub", "This device took the game's graphics away and has not given them back. Load the game again to carry on. This drive starts over."), btn("Load again", "key-amber", () => location.reload())); };
    clearTimeout(this._darkT); this._darkT = setTimeout(ask, 6000);
  }
  _light() {
    clearTimeout(this._darkT); if (this._shut) return; this._blind = false; const g = this.game, told = this._told, once = this._once; this._told = false; if (once) { this._once = null; if (told) this.closeSheet(); return once(); } if (!this.seat) return this._foundPicture(); if (this._loading) { this._mend = true; return; } if (!g) return;
    if (told) { this.closeSheet(); if (g.paused) this.paused(true); }
    if (POCKET && g.drawn === "high") { if (g.canRedraw) return this.redraw(true); g.hud.say("Some of the picture was lost. Start over from the menu to get it back.", 8); }      // (there the page has let its own copies go: js/quality.js)
    g.setHour(); this._fitKey = "";
  }
  // The graphics chip let go of the drive's picture (a phone short of memory does this before it closes the page). The drive
  // stands still until it is back, and is then built again where it was. If it does not come back, the page is opened again.
  _lostPicture() {
    const g = this.game; Box.error("The picture was lost"); if (!g || this._loading || g.stopped) return; g.stopped = true; clearTimeout(this._darkT); if (g.running && !g.paused && !g.done && !g.net) g.togglePause(); this._note(); this.closeSheet();
    document.getElementById("load-title").textContent = "One moment"; document.getElementById("load-text").textContent = "Bringing the picture back"; this.loading.hidden = false; clearTimeout(this._lostT);
    const ask = () => { if (!g.stopped || this.game !== g) return; if (document.hidden) { this._lostT = setTimeout(ask, 2000); return; } this.loading.hidden = true; const d = Box.drive; this.openSheet(el("h2", null, "The picture stopped"), el("p", "sub", "This device ran short of graphics memory. Open the game again" + (d && d.trail === g.trailId ? " and you can carry on from where you were." : " to go on.")), btn("Open again", "key-amber", () => location.reload())); }; this._lostT = setTimeout(ask, 6000);
  }
  // Before a drive: is there a picture to draw it in? The chip can let go of it in the menus too (a graphics driver that starts
  // again), and then no trail loads. It is usually back in a moment; if not, only the browser can get it back.
  async _seen() {
    const gone = () => this.renderer && this.renderer.getContext().isContextLost(); if (!gone()) return true; if (this._seeing) return false; this._seeing = true; for (let i = 0; i < 30 && gone(); i++) await new Promise(r => setTimeout(r, 100)); this._seeing = false; if (!gone()) return true;
    this.openSheet(el("h2", null, "No 3D picture"), el("p", "sub", "This browser has lost its graphics chip, so trails can't load. Open the game again. If that doesn't help, close every browser window and start the browser again, and check that graphics acceleration is on in its settings."), btn("Open again", "key-amber", () => location.reload()), btn("Not now", "", () => this.closeSheet())); return false;
  }
  // Graphics acceleration is off in the browser: the processor draws, and a menu takes the better part of a minute. Said once an opening.
  // (A browser run by a check is always like that: navigator.webdriver.)
  _noChip() {
    const c = !navigator.webdriver && chipOf(this.renderer.getContext()); if (!c) return; if (!/swiftshader|llvmpipe|basic render/i.test(c.name)) return this._smallChip(c);
    this.openSheet(el("h2", null, "Graphics acceleration is off"), el("p", "sub", "This browser draws the game without the graphics chip, so menus and trails take very long to load. Open the browser's settings, go to System, turn on graphics acceleration, then close every browser window and start it again. If it is on already, restarting the browser is often enough."), btn("OK", "key-amber", () => this.closeSheet()));
  }
  // A gaming laptop has two chips, and Windows gives browsers the small one unless it is told otherwise; a page can't change that.
  // Said once for each chip, on Windows only (a Mac's or a tablet's own chip is all it has).
  _smallChip(c) {
    const own = window.rigHeroApp; if (!c.weak || this.seat || own && own.chips < 2 || this.settings.chipTold === c.name || !/Windows/.test(navigator.userAgent)) return;      // (the Windows app knows when this is the only chip there is)
    this.settings.chipTold = c.name; this.persist(); const s = this._shell(), who = s.name || "your browser";
    this.openSheet(el("h2", null, "Two graphics chips?"), el("p", "sub", "The game is running on " + c.name + ", the chip built into the processor. If that is the only one in this computer, you are all set. If it also has a gaming card, the game runs much faster on that."),
      el("p", "sub", "To switch, open Windows Settings, then System, Display, Graphics. Add " + who + ", choose High performance, then close every " + (s.name || "browser") + " window and open the game again." + (s.app ? " The Rig Hero app runs inside " + who + ", so " + who + " is the one to add." : "")), el("p", "sub", "These steps are also in Settings, Picture."), btn("OK", "key-amber", () => this.closeSheet()));
  }
  _shell() { const u = navigator.userAgentData; return shellOf(navigator.userAgent, u && u.brands || [], full.app()); }
  async _foundPicture() {
    clearTimeout(this._lostT); const g = this.game; if (this._loading) { this._again = true; return; } if (!g || !g.stopped) return;      // (while a trail loads: once it is in)
    g.stopped = false; g.last = performance.now(); this.loading.hidden = true; this.closeSheet();
    if (g.canRedraw) return this.redraw(true);      // what was drawn on the chip itself (reflections, baked light) is gone: built again
    g.setHour(); this._fitKey = ""; if (g.paused && !g.net) this.paused(true);      // (the sky as paint, glass and shade see it was only ever on the chip: without it the drive stays dark to its end)
  }
  // A drive that fails at every picture would stand frozen for good.
  stuck() {
    const g = this.game; if (!g || this.seat) return; g.running = false; const d = Box.drive, mine = d && d.trail === g.trailId;
    this.openSheet(el("h2", null, "The game got stuck"), el("p", "sub", mine ? "Load the trail again and you carry on from where you were." : "This drive can't go on. Sorry about that."), ...(mine ? [btn("Carry on", "key-amber", () => { this.closeSheet(); this.carryOn(); })] : []), btn("Back to the menu", mine ? "" : "key-amber", () => { this.closeSheet(); this.quit(); }));
  }
  get main() { return this.seat ? this.seat.split.app : this; }
  // Every game this page runs: itself, or the two halves of its split screen.
  _apps() { const s = this.split && this.split.root ? this.split.seats.map(x => x.app).filter(a => a && !a._shut) : []; return s.length ? s : [this]; }
  // Voice chat with this room, if the driver has it on. Turning it on or off is remembered for the next room.
  joinVoice(net) { this.voice.attach(net); if (this.settings.voice) this.voice.start(); }
  setVoice(on) { const m = this.main; m.settings.voice = on; m.persist(); if (this.voice.can) this.voice.set(on); }
  // Who is in the room, how well each is heard and seen, and the QR code to join it (js/friends.js). On the trail it stops the rig first.
  roomSheet(o) { const g = this.game; if (g) { if (g.done || this._swap) return; if (!g.paused) { g.togglePause(); if (!g.paused) return; } } roomSheet(this, o); }
  _voiceShow() { if (this._voiceDraw) this._voiceDraw(); if (this.game && this.game.hud && this.game.net) this.game.hud.voice(); }
  // The lines for it in a menu. In a room they work at once; before one they say what will happen in it.
  voiceRows() {
    const V = this.voice, r = el("div", "row"), off = btn("Off", "key-small", () => this.setVoice(false)), on = btn("On", "key-small", () => this.setVoice(true)), mute = btn("Mute", "key-small", () => V.mute(!V.muted)), note = el("p", "sub voice-note"); note.setAttribute("role", "status"); r.dataset.set = "voice";
    r.append(el("span", "lab", "Voice chat"), off, on, mute);
    const draw = this._voiceDraw = () => {
      if (!r.isConnected && r._was) { if (this._voiceDraw === draw) this._voiceDraw = null; return; } r._was = r.isConnected;
      const live = V.can, is = live ? V.state !== "off" : !!this.main.settings.voice; off.setAttribute("aria-pressed", !is); on.setAttribute("aria-pressed", is);
      mute.hidden = !live || !["on", "muted"].includes(V.state); mute.setAttribute("aria-pressed", V.muted); const t = live ? V.line : is ? "On: your browser asks for the microphone when you are in the room. Friends with voice chat on can talk with you." : "Talk with your friends while you drive. Turn it on and your browser asks for the microphone.";
      if (note.textContent !== t) note.textContent = t;
    };
    for (const b of [off, on]) b.addEventListener("click", draw); draw(); return [r, note];
  }
  // The gear cards picked plus this rig's own tyre size and lift (see fitIds in rigs.js).
  // "stock" rides along too, unless you picked the full off-road kit: the rig keeps only the controls the real one has (js/stock.js).
  build(rigId, place) { const r = RIG[rigId || this.save.rig]; return this.gearOf(place).filter(g => fitsRig(r, g)).concat(fitIds(r, this.save.fit[r.id]), isStock(this.save) ? ["stock"] : []); }
  // The cards picked in one menu's garage: the one you are in, or on a drive the one that has the map. While a computer's rig is being fitted, that rig's.
  gearOf(place = this._gearPlace()) { return this._edit || place === "crawl" ? this.save.gear : this.save.kits[place]; }
  _gearPlace() { const t = this.game ? this.game.trailId : this.seat ? this.seat.trail : ""; return t ? placeFor(t) : this.mode === "hunted" ? "crawl" : this.main.place; }      // (Hunted is in the heist menu, but it is a mud road by night: it takes the trail gear)
  // The same for a rig the computer drives (a race rival, the convoy rig): b = { rig, gear: [cards], fit: { rigId: {...} }, stock }.
  buildOf(b) { const r = RIG[b.rig]; return b.gear.filter(g => fitsRig(r, g)).concat(fitIds(r, b.fit[r.id]), isStock(b) ? ["stock"] : []); }
  // Racing: how many rivals, how good, how far, and each rival's vehicle and setup. Kept with the rest of the save.
  _raceSave() {
    const ok = id => RIG[id] && !RIG[id].off, R = this.save.race = Object.assign({ n: 1, level: "medium", end: "short", cars: [] }, this.save.race);
    const first = ["ford-bronco", "toyota-4runner", "land-rover-defender"].filter(ok).concat(RIGS.filter(r => !r.off && r.tab === "offroad").map(r => r.id));
    if (!R.grid) { R.grid = 1; R.n = this.maxRivals(); }      // (the owner, 2026-12-31: a full grid "instead of 4": everybody starts from one, once)
    R.n = Math.max(1, Math.min(this.maxRivals(), R.n | 0)); if (!LEVELS[R.level]) R.level = "medium"; if (!Array.isArray(R.cars)) R.cars = [];
    for (let k = 0; k < MAX_RIVALS; k++) { const c = R.cars[k] = Object.assign({ rig: first[k % first.length], gear: ["air-lockers"], fit: {} }, R.cars[k]); if (!ok(c.rig)) c.rig = first[k % first.length]; if (!DRIVER[c.who] || R.cars.slice(0, k).some(q => q.who === c.who)) c.who = ""; if (!c.fit || typeof c.fit !== "object") c.fit = {}; c.gear = (Array.isArray(c.gear) ? c.gear : []).filter(g => GEAR_BY_ID[g] && !GEAR_BY_ID[g].off).slice(0, GEAR_SLOTS); }
    for (const c of R.cars) if (!c.who) c.who = DRIVERS.find(d => !R.cars.some(q => q.who === d.id)).id;      // one seat each
    const cb = this.save.convoyBuild; if (cb && (!cb.fit || !Array.isArray(cb.gear))) delete this.save.convoyBuild;
    return R;
  }
  // How many rivals this screen can hold: eleven on a computer, seven on a phone or tablet, five with two drivers on one screen.
  maxRivals(split) { return split ? SPLIT_RIVALS : POCKET ? POCKET_RIVALS : MAX_RIVALS; }
  raceSetup(split) { const R = this._raceSave(); return { level: R.level, end: R.end, laps: R.laps, mem: this.save.rivals, cars: R.cars.slice(0, Math.min(R.n, this.maxRivals(split))).map(c => ({ rig: c.rig, who: c.who, gear: this.buildOf(c) })) }; }
  // The race screen's rows about the rivals: how many, and a card for each with its driver, its rig and what is between you.
  _rivalsPick(R, pick, split) {
    const top = this.maxRivals(split), n = Math.min(R.n, top), opts = Array.from({ length: top }, (_, k) => k + 1);
    return pick("Computer opponents", n + (split ? 2 : 1) + " on the grid" + (n > 3 ? ", and you start in the middle of it." : ", and you start at the front."), opts.map(k => [k, String(k), k === top ? "full" : k > 1 ? "opponents" : "opponent"]), n, v => { R.n = v; });
  }
  // Eleven rigs are a lot to pick one by one: all of them at once, and each can still be changed.
  _rivalsDeal(split) {
    const R = this.save.race, row = el("div", "row"), mix = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const deal = (ids, like) => { ids = ids.filter(id => RIG[id] && !RIG[id].off); R.cars.forEach((c, k) => { c.rig = ids[k % ids.length]; c.gear = like ? this.gearOf("race").slice() : ["air-lockers"]; c.fit = like && this.save.fit[c.rig] ? { [c.rig]: JSON.parse(JSON.stringify(this.save.fit[c.rig])) } : {}; if (like && this.save.stock === false) c.stock = false; else delete c.stock; }); this.persist(); this.raceScreen(split); };
    row.append(btn("Off-road mix", "key-small", () => deal(mix(RIGS.filter(r => r.tab === "offroad" && !r.tracks).map(r => r.id)))), btn("Sports cars", "key-small", () => deal(mix(FAST))), ...(split ? [] : [btn("All like mine", "key-small", () => deal([this.save.rig], true))]));
    const box = el("div", "race-deal"); box.append(el("span", "sub", "Put every opponent in:"), row); return box;
  }
  _rivalCard(c, k, split) {
    const r = RIG[c.rig], D = DRIVER[c.who], R = this.save.race, card = el("article", "panel race-car"), img = el("img"); img.src = this.rigArt(r); img.alt = ""; img.loading = "lazy"; card.dataset.who = D.id; card.style.setProperty("--who", D.color);
    const past = history(this.save.rivals, D.id), body = el("div", "body"), row = el("div", "row"); body.append(el("h3", "who", D.name), el("div", "sub", D.about)); if (past) body.append(el("div", "sub past", past));
    body.append(el("div", "sub", (alive(r) ? "Races as " : "Drives ") + called(r) + " · " + this.setupLine(c)), this._indexLine("race", r, this.buildOf(c)));
    const again = () => { this.persist(); const y = this.menu.scrollTop; this.raceScreen(split); this.menu.scrollTop = y; };
    row.append(btn("Change rig and setup", "key-small", () => this.garage(false, { build: c, title: D.name, note: "What " + D.name + " drives: pick the rig, then its tires, lift, engine and gear cards. The computer uses lockers, low range, tire pressure and nitrous by itself; it does not use the winch, boards or shovel.", back: this._backTo(() => this.raceScreen(split)) })),
      Object.assign(btn("Swap driver", "key-small", () => { const out = DRIVERS.map(d => d.id), at = out.indexOf(c.who), to = out[(at + 1) % out.length], other = R.cars.find(q => q.who === to); if (other) other.who = c.who; c.who = to; again(); }), { title: "Somebody else in this rig" }));
    body.append(row); card.append(img, body); return card;
  }
  // The demolition derby (js/derby.js): how many rivals, how good, whether weapons work, and who they are.
  _derbySave() {
    const ok = id => RIG[id] && !RIG[id].off, D = this.save.derby && typeof this.save.derby === "object" ? this.save.derby : (this.save.derby = {}), first = ["toyota-older", "chevy-k5", "ford-bronco", "defender-classic", "jeep-wrangler-jl"].filter(ok);
    const fresh = { n: 4, mates: 2, level: "medium", weapons: true, who: "mix", cars: [], best: {}, teams: null }; for (const k in fresh) if (!(k in D)) D[k] = fresh[k];      // (in place: a screen that is open holds on to it)
    D.n = Math.max(1, Math.min(5, D.n | 0)); D.mates = Math.max(0, Math.min(4, D.mates | 0)); if (!DERBY_LEVELS[D.level]) D.level = "medium"; if (D.who !== "heavy" && !DERBY_WHO[D.who]) D.who = "mix"; if (!Array.isArray(D.cars)) D.cars = []; if (!D.best || typeof D.best !== "object") D.best = {}; D.teams = tidyTeams(D.teams); if (D.who === "heavy") D.who = "giant"; if (!D.waves || typeof D.waves !== "object") D.waves = {}; if (!D.mine || typeof D.mine !== "object") D.mine = {}; tidyPicks(D);      // (waves: the best wave at each level; mine: the rig you last had of each class)
    for (let k = 0; k < 5; k++) { const c = D.cars[k] && typeof D.cars[k] === "object" ? D.cars[k] : (D.cars[k] = { rig: first[k] }); if (!ok(c.rig)) c.rig = first[k]; if (!CLASS[c.cls]) c.cls = ""; if (!c.fit || typeof c.fit !== "object") c.fit = {}; c.gear = (Array.isArray(c.gear) ? c.gear : []).filter(g => GEAR_BY_ID[g] && !GEAR_BY_ID[g].off).slice(0, GEAR_SLOTS); }
    return D;
  }
  // men: with other people in the pit, their seats in the room. Six rigs is the most there is room for. teams: the side of each, people first (js/teams.js).
  // Who is on which side: as picked, but always two sides for the flag, and people against computers in waves.
  derbySides(D, keys, men, game = gameOf(D).id) {
    if (game === "waves") return keys.map((_, k) => k < men ? 1 : 2); const t = sides(D.teams, keys, men); return game === "flag" && !t.some(x => x) ? split("even", men, keys.length) : t;
  }
  // The picks as they count: the address bar can name an arena and a way to win, for a test.
  _derbyPick(D = this._derbySave()) { const P = { arena: this.params.get("arena") || D.arena, game: this.params.get("way") || D.game }; return { arena: arenaOf(P).id, game: gameOf(P).id }; }
  // How many computers there are with so many people: waves always bring all there is room for, a few at a time.
  derbyBots(D, men, solo = false) { return Math.min(6 - men, gameOf(this._derbyPick(D)).id === "waves" ? WAVERS : solo ? D.n : D.mates); }
  derbySetup(men = null) {
    if (!men && this.bout) { const b = this.bout; this.bout = null; return b; }      // as it stood on the fight card (js/bill.js)
    const D = this._derbySave(), ids = this._derbyPick(D), who = men || [1], N = this.derbyBots(D, who.length, !men), deck = {}, waves = ids.game === "waves";
    // one at random of a class, or of the mixed list: not yours, and none twice until all have been
    const draw = key => { if (!deck[key] || !deck[key].length) { const all = key === "mix" ? DERBY_WHO.mix.rigs.filter(id => RIG[id] && !RIG[id].off) : rigsIn(key, RIGS).map(r => r.id), not = all.filter(id => id !== this.save.rig), p = deck[key] = not.length ? not : all; for (let i = p.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } } return { rig: deck[key].pop(), gear: ["stock"] }; };
    const ladder = ["small", "truck", "armed", "giant", "truck"];      // mixed waves go up through the classes
    let cars = Array.from({ length: N }, (_, k) => { const c = D.cars[k]; return D.who !== "pick" ? draw(waves && D.who === "mix" ? ladder[k] : D.who) : c.cls ? draw(c.cls) : { rig: c.rig, gear: this.buildOf(c) }; }); if (waves) cars = cars.sort((a, b) => threat(RIG[a.rig]) - threat(RIG[b.rig]));
    return { ...ids, level: D.level, weapons: D.weapons, teams: this.derbySides(D, seatKeys(who, N), who.length, ids.game), seed: (Math.random() * 1e6) | 0, cars };
  }
  // n ordinary rigs for the computers in a demolition on the spot (js/brawl.js), none of them yours.
  mixRigs(n) { const p = DERBY_WHO.mix.rigs.filter(id => RIG[id] && !RIG[id].off && id !== this.save.rig); for (let i = p.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, n); }
  // The convoy rig's own cards and mods, once it has been given any in the Garage; until then it carries what you carry.
  convoyGear() { const b = this.save.convoyBuild; if (!b || !this.save.convoy) return null; b.rig = this.save.convoy; return this.buildOf(b); }
  setupLine(b) { if (RIG[b.rig]?.ranger) return "Jetpack wings · Wrist laser · Runs"; if(RIG[b.rig]?.slinger)return "Twin webs · Wall crawl · Slingshot"; const r = RIG[b.rig], f = b.fit[r.id] || {}, e = engineOf(r, this.buildOf(b)), bits = [r.tracks ? r.beast ? BEASTS[r.id].words.setup : r.tracks.rotor ? "four blades" : r.tracks.legs ? "two legs" : "tracks" : (f.tire || r.tire) + "\u2033 tires"]; if (f.lift) bits.push("+" + f.lift + "\u2033 lift"); if (!r.beast) bits.push(e.hp.toLocaleString("en-US") + " hp"); bits.push(b.gear.length ? b.gear.map(g => GEAR_BY_ID[g].name).join(", ") : "no gear cards"); return bits.join(" · "); }
  persist() { const e = this._edit; if (e) { e.b.rig = this.save.rig; e.b.stock = this.save.stock; } try { localStorage.setItem(this.saveKey, JSON.stringify(Object.assign({}, e ? e.real : this.save, { settings: this.settings }))); } catch (e) { /* ignore */ } if (this.seat) this.seat.keep(this.settings); }
  // The Garage can be pointed at a rig the computer drives (a race rival, the convoy rig) instead of yours. While it is,
  // `this.save` reads and writes that build's rig, cards, mods and Stock or full kit choice, and everything else is your own save.
  _editOn(b) { this._editOff(); const real = this.save, p = Object.create(real); p.rig = b.rig; p.gear = b.gear; p.fit = b.fit; p.stock = b.stock; this._edit = { real, b }; this.save = p; }
  _editOff() { const e = this._edit; if (!e) return; e.b.rig = this.save.rig; e.b.stock = this.save.stock; this.save = e.real; this._edit = null; this.persist(); }
  _level() { return graphicsName(this.settings.quality, phoneLevels(this.params)).toLowerCase(); }      // the Graphics setting by the name it has on this device
  fit() {
    // The canvas is measured when something has changed, not every frame: asking the page for a size makes it lay itself
    // out again on the spot, and the HUD has just been written to.
    if (!this._box || !this._fitKey || !window.ResizeObserver) {
      this._box = [this.canvas.clientWidth, this.canvas.clientHeight];
      if (!this._boxWatch && window.ResizeObserver) (this._boxWatch = new ResizeObserver(() => { this._box = null; })).observe(this.canvas);
    }
    // The sharpest the picture is drawn on each setting, and how much sharper it gets when the rig is going slowly and
    // the device has shown it has room (resExtra, 0 to 1, from js/pace.js)
    const w = this._box[0], h = this._box[1], q = this.settings.quality, cap = (q === "low" ? 1 : this.light ? 1.5 : q === "lite" ? 1.6 : 2) + (q === "low" ? 0.25 : 0.5) * (this.resExtra || 0);
    if (!w || !h) this._box = null;
    // resScale: js/pace.js draws fewer pixels on a device that cannot keep up
    const pr = Math.min(window.devicePixelRatio || 1, cap) * (this.resScale || 1), key = w + "x" + h + "@" + pr;
    if (key !== this._fitKey && w && h) { this._fitKey = key; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); }
  }
  stateName(id) { return this.catalog.states[id] || id; }

  _bare() { if (window.RH_OPENING) window.RH_OPENING.end(); if (window.RH_EARLY) window.RH_EARLY.done(); this.menu.classList.remove("camp"); this.loading.hidden = true; this.menu.innerHTML = ""; }      // clear away the picture of the home screen shown while opening
  async boot() {
    const closed = this.seat ? null : await Box.open({ quality: this._level() }); this.light = POCKET && !this.seat && Box.lately() > 0;
    this.offline = !this.seat && canSave() ? new Offline(this) : null;      // (js/offline.js)
    try { this.catalog = await steadyJson(new URL("../data/catalog.json", import.meta.url)); }
    catch (e) { this._bare(); this.menu.append(el("p", "lede", "Couldn't load the trail list. Check your connection, then try again."), btn("Try again", "key-amber", () => location.reload())); return; }
    if (this.noGL) { this._bare(); this.menu.append(el("p", "lede", "This browser can't show 3D graphics (WebGL is off), so the game can't run here.")); return; }
    if (this.params.get("hook")) window.__rh = this;
    if ((this.seat || this.params.get("trail")) && window.RH_EARLY) window.RH_EARLY.done();      // straight past the home screen
    if (this.seat) return this.seatGarage();
    const t = this.params.get("trail");
    // a link with ?room=CODE joins that room; ?trail=..&host=1 hosts one (both use the saved rig and gear)
    if (this.params.get("room") && !(this.save.name || "").trim()) { this.home(); return this.onlineSheet("", this.params.get("room"), true); }      // someone new: a name first, then one tap
    if (this.params.get("room")) { this.home(); this.onlineSheet("Joining room " + this.params.get("room").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) + "…"); return this.joinRoom(this.params.get("room")).catch(e => this.onlineSheet(e.message, this.params.get("room"))); }
    if (t && this.params.get("host") && placeIn(this.catalog, t)) { this.home(); this.onlineSheet("Opening a room…"); return this.hostRoom(t).catch(e => this.onlineSheet(e.message)); }
    if (t && placeIn(this.catalog, t)) return this.drive(t, RIG[this.params.get("rig")] ? this.params.get("rig") : this.save.rig, (this.params.get("gear") || this.build(null, placeFor(t)).join(",")).split(",").filter(Boolean));
    this.home(); if (closed) this._closedBefore(closed); if (this.sheet.hidden) this._noChip();
    setTimeout(() => this.offline && this.offline.go(), 8000);      // what was picked to be saved goes on, once the menu is up
  }
  show(...nodes) { if (!this.seat) Box.doing("menu", PLACES[this.place], { quality: this._level() }); this._putAway(); this.menu.hidden = false; this.menu.innerHTML = ""; this.menu.classList.remove("shop", "shop-still", "at-lot", "at-shop", "trip", "pit", "bill", "flat", "going", "tabletop", "camp", "event", "riding", "placed", "rode", "back"); this.menu.removeAttribute("data-step"); this.menu.dataset.depth = 1; const s = el("section", "screen"); s.append(...nodes); this.menu.append(s); this.menu.scrollTop = 0; this._stickBack(s); return s; }
  // A long screen scrolled down: its Back key and its name come along, on a slim bar at the top. They went off with the heading, and
  // on a phone held sideways that was a dozen swipes back up to leave (there is no browser back in the home-screen app).
  _stickBack(s) {
    const bar = s.firstElementChild; if (!bar || !bar.classList.contains("bar") || !window.IntersectionObserver) return; const back = bar.querySelector("button"), name = bar.querySelector("h2"); if (!back || !name) return;
    const top = el("div", "top-bar"), k = btn("\u2039", "key-small", () => back.click()); k.setAttribute("aria-label", "Back"); top.append(k, el("b", null, name.textContent)); top.hidden = true; s.append(top);
    const io = new IntersectionObserver(q => { if (!top.isConnected) return io.disconnect(); top.hidden = q[q.length - 1].isIntersecting; }, { root: this.menu }); io.observe(back);
  }
  // The menus' 3D pictures: the camp (js/camp.js), which is also the trail menu's map, and the garage (js/garage-view.js). Building
  // one takes seconds, so between the menus one of each is kept, still and off the page, and the next screen that wants it has it at
  // once. A drive lets both go (`_letGo`), and Low, which is for a device short of everything, keeps none.
  keeps() { return this.settings.quality !== "low" && !this.light && !this.game && !this.seat && !this._loading && !(navigator.deviceMemory < 4) && !navigator.connection?.saveData; }
  _keep(name, v) { const was = this.kept[name]; this.kept[name] = null; if (was && was !== v) was.dispose(); if (this.keeps() && v.q === this.settings.quality && v.put()) this.kept[name] = v; else v.dispose(); }
  _take(name) { const v = this.kept[name]; this.kept[name] = null; if (v && (v.dead || v.lost || v.q !== this.settings.quality)) { v.dispose(); return null; } return v; }
  _putAway() {
    const e = this.eventView, m = this.tableView; this.eventView = this.tableView = null; if (e) this._keep(e.place, e); if (m) this._keep("model", m);      // (model: the heists' city on the table, js/model-city.js)
    const c = this.campView, t = this.tripView, s = this.shopView; this.campView = null; if (c) this._keep("camp", c);
    if (t && t.put && !t.dead && t.canvas.isConnected) { this.tripView = null; this._keep("camp", t); } if (s && !s.dead && s.canvas.isConnected) { this.shopView = null; this._keep("shop", s); }
  }
  _letGo() { this._leaveCamp(); for (const k of Object.keys(this.kept)) { const v = this.kept[k]; this.kept[k] = null; if (v) v.dispose(); } if (this.tripView) { this.tripView.dispose(); this.tripView = null; } if (this.tableView) { this.tableView.dispose(); this.tableView = null; } clearAway(); forgetTowns(); }
  // The garage made ready out of sight, while the camp stands on the home screen.
  _shopReady() {
    if (!this.keeps() || document.hidden) return; const here = this.main.place, k = this.kept.shop, sized = (w, h) => ({ quality: this.settings.quality, clear: () => [0, 0, w, h], place: here }); if (k && k.place === here) return; try { const w = this.menu.clientWidth, h = this.menu.clientHeight, v = k || (this.kept.shop = new GarageView(null, sized(w, h))); v.dress(here); v.q = this.settings.quality; v.ahead(RIG[this.save.rig], this.build(), w, h).catch(e => console.warn("The garage was not made ready", e)); } catch (e) { this.kept.shop = null; }
  }
  // The camp behind the home screen, taken over by the trail map as it stands, or the one kept.
  _leaveCamp() { for (const k of ["campView", "eventView"]) { const v = this[k]; this[k] = null; if (v) v.dispose(); } }
  takeCamp() {
    const v = this.campView, t = this.tripView; if (v && !v.dead && !v.lost && v.at === "camp" && !(v.move && v.move.garage) && v.settled()) { this.campView = null; return v; }
    if (v) this._leaveCamp(); else if (t && t.put && !t.dead) { this.tripView = null; this._keep("camp", t); }
    const k = this._take("camp"); if (k && !k.mappable()) { k.dispose(); return null; } return k;
  }
  // What the drive left on the rig, for the camp: how much mud and dust, and the colours of that ground.
  _keepMud() { const g = this.game, q = g && g.grime; if (!q || this._edit) return; const r3 = c => [c.value.r, c.value.g, c.value.b].map(x => Math.round(x * 1000) / 1000), all = Object.assign({}, this.save.mud); delete all[g.rig.id]; for (const k of Object.keys(all).slice(0, -7)) delete all[k]; if (q.mud + q.dust > 0.02) all[g.rig.id] = { m: Math.round(q.mud * 100) / 100, d: Math.round(q.dust * 100) / 100, c: [r3(q.u.mud), r3(q.u.dust)] }; this.save.mud = all; this.persist(); }
  trailSrc(t) { return (t.paved ? "art/trails/" : ART + "trails/") + t.id + ".webp"; }      // the circuits' pictures are this game's own
  trailArt(t) { return "url(" + this.trailSrc(t) + ")"; }
  rigArt(r) { return "art/rigs/" + r.id + ".webp"; }      // every one taken in the same studio: tools/rig-hero/cards.mjs

  // ---------------------------------------------------------------- home
  home() {
    if (this.seat) return this.seatGarage();
    if (this.split) this.split.stop();
    const soon = warmRig(RIG[this.save.rig]);      // the chosen rig's model starts coming down now, so a trail does not wait for it
    if (this.save.name) wake(serverBase(this.params));      // someone who drives with friends: the room server is up by the time they get there
    this._editOff();
    if (this.state) this.mode = ""; this.state = "menu";      // back at the home screen: a plain run again (a link with ?mode=jobs keeps it)
    this._viaGarage = this._viaRivals = this.cruise = this._gate = false; this._raceFrom = this.bout = null; document.body.dataset.place = this.place; if (this.place === "crawl") openHome(this, soon); else openEvent(this, this.place, soon);      // js/home.js, over the camp in js/camp.js; or js/menus.js, for racing and demolition
    if (POCKET) for (const k of ["camp", "race", "derby", "heist", "model"]) if (k !== (this.place === "crawl" ? "camp" : this.place) && !(k === "model" && this.place === "heist") && this.kept[k]) { this.kept[k].dispose(); this.kept[k] = null; }      // a phone has room for one of these and the garage
    this.menu.dataset.depth = 0;
    const early = window.RH_EARLY; if (early) { early.done(); this.loading.hidden = true; const b = early.tap && [...this.menu.querySelectorAll("button")].find(b => early.key(b) === early.tap); if (b) b.click(); }
  }

  // From one main menu to another: "crawl" (the camp), "race", "derby" or "heist". Home is the one you are in; opened, the game is always at the camp (the owner, 2027-01-01: "I still want that to be the menu that opens up first"). The window hears "rh-place" when a tab is changed, for the music.
  goTo(place) { const from = this.place; this.place = place; dispatchEvent(new CustomEvent("rh-place", { detail: { from, to: place } })); if (this.state) this.mode = ""; this.home(); const b = document.body.classList.contains("pad") && this.menu.querySelector('.place[aria-current]'); if (b) b.focus({ preventScroll: true }); }
  _in(place) { this.place = document.body.dataset.place = place; }
  arenaSheet(after, posters) { arenaSheet(this, after, posters); }
  gameSheet(after) { gameSheet(this, after); }

  // An event's screen sends you to the Garage for your own rig, or a rival's, and has you back as you left it.
  _backTo(show) { const y = this.menu.scrollTop, w = scrollY; return () => { show(); scrollTo(0, w); this.menu.scrollTop = y; }; }
  _myRig(name, show) { this.garage(false, null, null, { name, back: this._backTo(show) }); }

  // ---------------------------------------------------------------- the heists (js/heist.js; their menu and its screens: js/heist-menu.js)
  heistSetup() { return heistSetup(this); }
  heistShare(n) { const H = heistSave(this); H.total += Math.round(n); H.jobs++; this.persist(); }      // your part of what a crew of friends got away with
  heistSwap(rig, back) { heistSwap(this, rig, back); }
  heistScreen() { if (this.mode === "chase") jobs(this); else this.goTo("heist"); }

  // ---------------------------------------------------------------- Hunted (js/hunted.js): how sharp the T-Rex is, and a friend to play it
  _huntSave() { const H = this.save.hunted = Object.assign({ level: "medium" }, this.save.hunted); if (!HUNT_LEVELS[H.level]) H.level = "medium"; if (!H.best || typeof H.best !== "object") H.best = {}; return H; }
  huntSetup() { return { level: this._huntSave().level }; }
  huntScreen() {
    this._editOff(); this.state = "menu"; this.mode = "hunted"; this._in("heist"); const H = this._huntSave(), back = () => { this.mode = ""; this.home(); }, bar = el("div", "bar"); bar.append(btn("Back", "key-small", back), el("h2", null, "Hunted"), Object.assign(el("p", "sub", "Night on the Amazon mud road, and a T-Rex is after you. Reach the ferry before it reaches you. It hears your engine and sees your lights: duck down the logging tracks, drive up the creek to drown your noise, or go dark among the fireflies and let it pass."), { style: "flex-basis:100%;margin:0" }));
    const LV = { easy: "It loses you quickly and gives you time between bites.", medium: "It finds its way round you through the trees, and looks for you properly.", hard: "Fast, sharp-eyed and stubborn. Three bites and you are done." }, box = el("div", "panel fit race-row"), row = el("div", "fit-row"), keys = el("div", "fit-keys"), head = el("div", "fit-head"); keys.setAttribute("role", "radiogroup"); keys.setAttribute("aria-label", "The T-Rex");
    for (const [v, L] of Object.entries(HUNT_LEVELS)) { const k = el("button", "fit-key"); k.type = "button"; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", v === H.level ? "true" : "false"); k.append(el("b", null, L.name), el("small", null, { easy: "a warm-up", medium: "a fair fright", hard: "no mercy" }[v])); k.onclick = () => { H.level = v; this.persist(); this.huntScreen(); }; keys.append(k); } head.append(el("h3", null, "The T-Rex"), el("span", "sub", LV[H.level])); row.append(head, keys); box.append(row);
    const r = RIG[this.save.rig], b = H.best[H.level], list = el("div", "race-cars"), card = el("article", "panel race-car"), img = el("img"), body = el("div", "body"); img.src = this.rigArt(r); img.alt = ""; body.append(el("p", "kicker", "You"), el("h3", null, r.name), el("div", "sub", this.setupLine(Object.assign({}, this.save, { gear: this.gearOf() }))), btn("Change your rig", "key-small", () => this._myRig("hunt", () => this.huntScreen()))); card.append(img, body); list.append(card);
    const pal = el("article", "panel race-car"), tell = el("div", "body"), art = el("img"); art.src = this.rigArt(RIG["t-rex"]); art.alt = ""; tell.append(el("p", "kicker", "With a friend"), el("h3", null, "Be the T-Rex"), el("div", "sub", "Whoever picks the T-Rex in the Garage hunts everyone else in the room."), btn("With friends online", "key-small", () => { this.hostPick = HUNT; this.onlineSheet(); })); pal.append(art, tell); list.append(pal);
    const foot = el("div", "garage-foot"); foot.append(btn("Start the hunt", "key-amber", () => { this.mode = "hunted"; this.drive(HUNT); }));
    this.show(bar, box, el("p", "sub", b ? "Your best escape on " + HUNT_LEVELS[H.level].name + ": " + b.health + (RIG[b.rig] && alive(RIG[b.rig]) ? "% healthy " + aboard(RIG[b.rig]) : "% of the " + this.rigName(b.rig) + " left") + ", in " + fmtTime(b.time) + "." : "Nobody has got away from it on " + HUNT_LEVELS[H.level].name + " yet."), el("h3", null, "Any rig goes"), list, foot);
  }
  // How it ended. The best escape is the one with the most left of the rig.
  huntDone(r) {
    const R = r.hunted, H = this._huntSave(), was = H.best[R.level], top = R.won && !r.kid && (!was || R.health > was.health || R.health === was.health && r.time < was.time); if (top) H.best[R.level] = { health: R.health, time: Math.round(r.time), rig: r.rig }; this.persist(); const km = metric(), m = x => km ? Math.round(x) + " m" : Math.round(x * 3.281) + " ft", far = x => km ? (x / 1000).toFixed(1) + " km" : (x / 1609.34).toFixed(1) + " miles";
    const dl = el("dl", "result"), row = (a, b) => dl.append(el("dt", null, a), el("dd", null, b)); if (R.won) row("Left of your rig", R.health + "%"); else row("Still to go", far(R.left)); row("Time", fmtTime(r.time)); row("Bites", String(R.bites)); row("You lost it", R.lost + (R.lost === 1 ? " time" : " times")); if (R.won && !R.bites) row("Closest it came", m(R.closest)); if (was && !top) row("Your best here", was.health + "%, " + fmtTime(was.time));
    this.openSheet(el("p", "kicker", "Hunted · " + HUNT_LEVELS[R.level].name), el("h2", null, R.won ? "You got away" : "It got you"), el("p", "sub", R.won ? top ? "Your best escape yet, " + this._in_(r.rig) + "." : "Across the river " + this._in_(r.rig) + "." : R.lost ? "You lost it " + (R.lost === 1 ? "once" : R.lost + " times") + ". Stay dark a little longer next time." : "Break its sight down a side track, then stop with your lights out. It cannot chase what it cannot find."), dl, (() => { const k = el("div", "row"); k.append(btn(R.won ? "Go again" : "Try again", "key-amber", () => { this.closeSheet(); this.drive(HUNT); }), wayBack(btn("Change the hunt", "", () => { this.closeSheet(); this.quit(); }), true)); return k; })());
  }

  // ---------------------------------------------------------------- racing: who you are up against
  // split: opened from the split screen's join screen, for the rivals the two drivers race against together.
  // from: what Back goes to, when that is not the racing menu (js/events.js)
  raceScreen(split, from = this._raceFrom) {
    this._editOff(); this.state = "menu"; this._raceOnce = false; if (!split) { this.mode = "race"; this._in("race"); this._viaRivals = true; } this._raceFrom = from || null; const back = split ? () => this.split.lobby() : () => { this.mode = ""; this._raceFrom = null; if (from) from(); else this.home(); };
    const R = this._raceSave(), bar = el("div", "bar"); bar.append(btn("Back", "key-small", back), el("h2", null, split ? "Split screen: computer opponents" : "Race"));
    bar.append(Object.assign(el("p", "sub", (split ? "The two of you line up at the trailhead with up to " + this.maxRivals(true) + " opponents, each driven by the computer." : "Line up against up to " + this.maxRivals() + " other rigs, each driven by the computer. Pick how many, what they drive and how good they are.") + " Three lights, then first to the finish wins. They drive every foot of it; you keep all your usual keys."), { style: "flex-basis:100%;margin:0" }));
    const pick = (title, note, opts, cur, set) => { const box = el("div", "panel fit race-row"), row = el("div", "fit-row"), keys = el("div", "fit-keys"); keys.setAttribute("role", "radiogroup"); keys.setAttribute("aria-label", title);
      for (const [v, big, small] of opts) { const k = el("button", "fit-key"); k.type = "button"; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", v === cur ? "true" : "false"); k.append(el("b", null, big), el("small", null, small)); k.onclick = () => { set(v); this.persist(); this.raceScreen(split); }; keys.append(k); }
      const head = el("div", "fit-head"); head.append(el("h3", null, title), el("span", "sub", note)); row.append(head, keys); box.append(row); return box; };
    const LV = { easy: "Beginners. Slow off the lights, careful in the bends, late back on the gas, and slow to sort themselves out when stuck.", medium: "Ordinary drivers. They misread a bend, fluff a gear change or forget to set the rig up now and then. A steady run should beat them.", hard: "Experts, as quick as each rig will go. You will need the better build or a perfect run." };
    const ENDS = { short: ["Short", "past the first obstacle, or a mile where there are none"], medium: ["Medium", "past the third obstacle, or three miles"], full: ["Full", "the whole trail or lap"] };
    const nodes = [bar,
      this._rivalsPick(R, pick, split),
      pick("Difficulty", LV[R.level], Object.values(LEVELS).map(l => [l.id, l.name, "all of them"]), R.level, v => { R.level = v; }),
      pick("Length", "Ends " + ENDS[R.end][1] + ". A trail too short for this runs to its end.", Object.keys(ENDS).map(k => [k, ENDS[k][0], k === "full" ? "all of it" : "race"]), R.end, v => { R.end = v; }),
      ...(R.end === "full" && !split ? [pick("Laps", "How often round, on a circuit. A long one takes fewer.", [1, 2, 3, 5, 10].map(n => [n, String(n), n === 1 ? "lap" : "laps"]), R.laps || 1, v => { R.laps = v; })] : [])];
    const list = el("div", "race-cars");
    if (!split) {
      const r = RIG[this.save.rig], card = el("article", "panel race-car"), img = el("img"); img.src = this.rigArt(r); img.alt = ""; img.loading = "lazy";
      const body = el("div", "body"); body.append(el("p", "kicker", "You"), el("h3", null, r.name), el("div", "sub", this.setupLine(Object.assign({}, this.save, { gear: this.gearOf() }))), this._indexLine("race", r, this.build(), (isStock(this.save) ? STOCK_NAME : KIT_NAME).toLowerCase()), btn("Change your rig", "key-small", () => this._myRig("race", () => this.raceScreen())));
      card.append(img, body); list.append(card);
    }
    R.cars.slice(0, Math.min(R.n, this.maxRivals(split))).forEach((c, k) => list.append(this._rivalCard(c, k, split)));
    const foot = el("div", "garage-foot"); foot.append(...(split ? [btn("Done", "key-amber", back)] : [btn("Pick a track", "key-amber", () => eventScreen(this, this.save.race.event === "hill" ? "hill" : "circuit")), btn("Race friends online", "", () => this.onlineSheet())]));
    nodes.push(el("h3", null, split ? R.n > 1 ? "Who you race" : "Who you race" : "On the grid"), this._rivalsDeal(split), list, ...(split ? [] : [el("p", "sub", "With friends, host or join a room and press the Race key on the trail.")]), foot);
    this.show(...nodes); if (split) this.menu.dataset.depth = 2;
  }

  // ---------------------------------------------------------------- the demolition derby
  // A rig as the derby sees it: its weight, its armor and what it can shoot.
  _derbyLine(r, weapons) { const a = armorOf(r), arms = armsOf(r); return (Math.round(r.mass * 2.2046 / 10) * 10).toLocaleString("en-US") + " lb · " + (a >= 0.6 ? "heavily armored" : a >= 0.25 ? "armored" : a >= 0.08 ? "tough" : a < 0 ? "fragile" : "no armor") + (arms.length ? weapons ? " · armed" : " · weapons off" : ""); }
  // The rows that pick the sides. who: [{ key, name, you }], the first `men` of them people. again(): something was picked.
  _sidesBox(real, who, men, again, must = false) {
    const cfg = must && real.mode === "off" ? { mode: "even", own: {} } : real, keys = who.map(q => q.key), T = sides(cfg, keys, men); if (!T.some(t => t)) return null; const box = roster(who, T, key => { if (moveSide(cfg, keys, men, key)) { Object.assign(real, cfg); return again(key); } say.textContent = "Each side needs at least one rig."; }), say = el("p", "sub", "Tap a name to move it to the other side."); say.setAttribute("role", "status"); box.append(say); return box;
  }
  derbyScreen(split) {
    if (this.seat) return this.seatGarage(); this._editOff(); this.state = "menu"; if (!split) { this.mode = "derby"; this._in("derby"); } warmRig(RIG[this.save.rig]); const back = split ? () => this.split.lobby() : () => { this.mode = ""; if (this._gate) openBill(this, "gate"); else this.home(); }, D = this._derbySave(), ids = this._derbyPick(D), A = arenaOf(ids), W = gameOf(ids), waves = W.id === "waves", flag = W.teams === "always", me = RIG[this.save.rig], bar = el("div", "bar"); bar.append(btn("Back", "key-small", back), el("h2", null, split ? "Split screen: the derby" : "Demolition derby"));
    bar.append(Object.assign(el("p", "sub", (this.arenaSheet ? A.name + ": " + A.note + " " + W.name + ": " + W.note : "Bodies crumple, panels and wheels come off, tires pop, and engines, radiators, steering and gearboxes fail. Damage counts only here.") + " Hitting with your tail keeps your engine out of it."), { style: "flex-basis:100%;margin:0" }));
    const pick = (title, note, opts, cur, set) => { const box = el("div", "panel fit race-row"), row = el("div", "fit-row"), keys = el("div", "fit-keys" + (opts.length > 5 ? " fit-many" : opts.length > 3 && opts.some(o => String(o[1]).length > 9) ? " fit-pairs" : "")); keys.setAttribute("role", "radiogroup"); keys.setAttribute("aria-label", title);
      for (const [v, big, small] of opts) { const k = el("button", "fit-key"); k.type = "button"; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", v === cur ? "true" : "false"); k.append(el("b", null, big), el("small", null, small)); k.onclick = () => { const y = scrollY, m = this.menu.scrollTop; set(v); this.persist(); this.derbyScreen(split); scrollTo(0, y); this.menu.scrollTop = m; }; keys.append(k); }
      const head = el("div", "fit-head"); head.append(el("h3", null, title), el("span", "sub", note)); row.append(head, keys); box.append(row); return box; };
    const LV = { easy: "Beginners. They mostly go for each other, aim badly, run into the wall and lose their nerve.", medium: "Ordinary drivers. They hit hard but react late and don't always pick the right spot. One at a time comes for you.", hard: "Flat out, aimed at your weak side, and several may come for you at once." }, best = D.best[D.level];
    const men = split ? 2 : 1, bots = this.derbyBots(D, men, !split), who = [...(split ? [{ key: "p1", name: "Player 1" }, { key: "p2", name: "Player 2" }] : [{ key: "p1", name: "You", you: true }]), ...Array.from({ length: bots }, (_, k) => ({ key: "c" + (k + 1), name: D.who === "pick" && !D.cars[k].cls ? RIG[D.cars[k].rig].name : "Computer " + (k + 1) }))], keys = who.map(q => q.key), T = D.teams, few = who.length < LEAST;
    const way = flag && T.mode === "off" ? "even" : T.mode, teams = pick("Teams", flag ? few ? "One on one: Red against Blue." : "Red against Blue, shared out as you like." : noteFor(T, who.length), modes(men, bots).filter(m => !flag || m[0] !== "off"), few ? flag ? "even" : "off" : men < 2 && T.mode === "both" ? "even" : way, v => setMode(T, v, keys, men)), sideBox = this._sidesBox(T, who, men, key => { const y = scrollY, m = this.menu.scrollTop; this.persist(); this.derbyScreen(split); scrollTo(0, y); this.menu.scrollTop = m; const b = this.menu.querySelector('[data-seat="' + key + '"]'); if (b) b.focus({ preventScroll: true }); }, flag); if (few) for (const b of teams.querySelectorAll("button")) b.disabled = true; if (sideBox) teams.append(sideBox);
    // Your own class: a short cut to a rig of it, never a limit. The Garage has every rig, whatever its class.
    const mine = classOf(me), toClass = c => { D.mine[mine] = me.id; const l = RIGS.filter(r => !r.off && classOf(r) === c), was = l.find(r => r.id === D.mine[c]); if (l.length && c !== mine) this.save.rig = (was || l[0]).id; };
    // Where and how: on the demolition menu (js/menus.js) where there is one, and on a split screen's own page either way.
    const places = this.arenaSheet ? split ? [el("div", "panel race-row two-keys")] : [] : [pick("Arena", A.note, ARENAS.map(a => [a.id, a.name, a.small]), A.id, v => { D.arena = v; tidyPicks(D); }), pick("Ways to win", W.note, GAMES.filter(g => playable(g, A)).map(g => [g.id, g.name, g.small]), W.id, v => { D.game = v; tidyPicks(D); })]; if (this.arenaSheet && split) places[0].append(btn("Arena: " + A.name, "", () => this.arenaSheet(() => this.derbyScreen(split))), btn(W.name, "", () => this.gameSheet(() => this.derbyScreen(split))));
    const nodes = [bar, ...places, ...(split ? [] : [pick("Your class", CLASS[mine].note + " You are " + aboard(me) + ". Any rig goes in any demolition.", CLASSES.map(c => [c.id, c.name, c.small]), mine, toClass)]),
      waves ? null : split ? pick("Computer rigs", D.mates ? "The two of you and " + D.mates + " more in the pit." : "Just the two of you.", [0, 1, 2, 3, 4].map(n => [n, n ? String(n) : "None", n === 1 ? "opponent" : "opponents"]), D.mates, v => { D.mates = v; }) : pick("Computer opponents", D.n === 1 ? "One on one." : D.n + " other rigs in the pit.", [1, 2, 3, 4, 5].map(n => [n, String(n), n > 1 ? "opponents" : "opponent"]), D.n, v => { D.n = v; }),
      waves ? null : teams,
      pick("Difficulty", (waves ? { easy: "The first waves are beginners.", medium: "The first waves are beginners, and they get better sooner.", hard: "Ordinary drivers to begin with, and flat out before long." }[D.level] + (D.waves[D.level] ? " Your best here: wave " + D.waves[D.level] + "." : "") : LV[D.level]) + (best && !split && W.id === "last" ? " Your best here: " + place(best.pos) + " of " + best.of + ", " + best.score.toLocaleString("en-US") + " points." : ""), Object.values(DERBY_LEVELS).map(l => [l.id, l.name, "all of them"]), D.level, v => { D.level = v; }),
      pick("Weapons", D.weapons ? "Rigs that carry guns, cannons, rockets, mines or tire slashers can use them, yours and theirs." : "Bumpers only.", [[true, "On", "for all"], [false, "Off", "for all"]], D.weapons, v => { D.weapons = v; }),
      pick("Who you face", DERBY_WHO[D.who].note, Object.keys(DERBY_WHO).map(k => [k, DERBY_WHO[k].name, DERBY_WHO[k].small]), D.who, v => { D.who = v; })].filter(Boolean);
    const list = el("div", "race-cars"), card = (kick, r, line, go, label, cls) => { const c = el("article", "panel race-car"), img = el("img"); img.src = this.rigArt(r); img.alt = ""; img.loading = "lazy"; const b = el("div", "body"), any = cls && CLASS[cls.cls]; b.append(el("p", "kicker", kick), el("h3", null, any ? "Any " + any.one : r.name), el("div", "sub", any ? any.note : line)); if (!any) b.append(this._indexLine("derby", r, cls ? this.buildOf(cls) : this.build()));
      if (cls) { const q = el("select"); q.setAttribute("aria-label", kick + ": an exact rig or a class"); for (const [v, t] of [["", "This exact rig"], ...CLASSES.map(c => [c.id, "Any " + c.one])]) { const o = el("option", null, t); o.value = v; q.append(o); } q.value = cls.cls; q.onchange = () => { const y = scrollY, m = this.menu.scrollTop; cls.cls = q.value; this.persist(); this.derbyScreen(split); scrollTo(0, y); this.menu.scrollTop = m; }; b.append(q); } if (!any) b.append(btn(label, "key-small", go)); c.append(img, b); list.append(c); };
    if (!split) card("You", me, this._derbyLine(me, D.weapons), () => this._myRig("derby", () => this.derbyScreen()), "Change your rig");
    if (D.who === "pick") D.cars.slice(0, bots).forEach((c, k) => card("Opponent " + (k + 1), c.cls ? rigsIn(c.cls, RIGS)[k % rigsIn(c.cls, RIGS).length] : RIG[c.rig], this._derbyLine(RIG[c.rig], D.weapons), () => this.garage(false, { build: c, title: "Opponent " + (k + 1), note: "What this computer opponent drives in the derby.", back: this._backTo(() => this.derbyScreen(split)) }), "Change rig and setup", c));
    const foot = el("div", "garage-foot"); foot.append(...(split ? [btn("Done", "key-amber", back)] : [btn(A.id === "pit" ? "Into the pit" : "Into the arena", "key-amber", () => { this.mode = "derby"; this.drive("k4"); }), btn("With friends online", "", () => { this.hostPick = PIT; this.onlineSheet(); })])); nodes.push(list, foot); this.show(...nodes); if (split) this.menu.dataset.depth = 2;
  }
  // A demolition right here: computers, how good, teams, and the key that starts it. B: js/brawl.js. Everything is as it was the last time.
  spotSheet(B) {
    const g = B.g, main = this.main, c = B.cfg, solo = !g.net, hold = el("div", "spot"), shut = () => { this.closeSheet(); if (g.paused) g.togglePause(); };
    const row = (label, name, opts, cur, set, off) => { const r = el("div", "row"); r.append(el("span", "lab", label)); r.setAttribute("role", "group"); r.setAttribute("aria-label", label); for (const [v, t] of opts) { const b = btn(t, "key-small", () => { set(v); draw(name + v); }); b.dataset.k = name + v; b.setAttribute("aria-pressed", String(v === cur)); b.disabled = !!off; r.append(b); } return r; };
    const draw = at => {
      if (at) main.persist(); const all = B.who(), men = all.filter(q => q.key[0] === "p").length, bots = all.length - men, keys = all.map(q => q.key), few = all.length < LEAST, T = c.teams, room = Math.min(4, 6 - men), friends = men > 1, box = this._sidesBox(T, all, men, key => { draw(); const b = hold.querySelector('[data-seat="' + key + '"]'); main.persist(); if (b) b.focus({ preventScroll: true }); });
      hold.replaceChildren(row("Computer rigs", "n", Array.from({ length: room + (solo ? 0 : 1) }, (_, k) => k + (solo ? 1 : 0)).map(n => [n, n ? String(n) : "None"]), bots, v => { c[solo ? "solo" : "bots"] = v; }), ...(bots ? [row("How good", "l", Object.values(DERBY_LEVELS).map(l => [l.id, l.name]), c.level, v => { c.level = v; })] : []),
        row("Teams", "t", modes(men, bots).map(([v, t]) => [v, t]), few ? "off" : T.mode === "both" && !(friends && bots) ? "even" : T.mode, v => setMode(T, v, keys, men), few), el("p", "sub", noteFor(T, all.length)), ...(box ? [box] : []));
      const go = btn(friends ? g.net.local ? "Ask the other driver" : "Ask everyone" : "Start", "key-amber", () => { shut(); B.ask(); }); go.disabled = all.length < 2; const keysRow = el("div", "row"); keysRow.append(go, btn("Cancel", "", shut)); if (all.length < 2) hold.append(el("p", "sub", "Nobody else is on the trail yet. Pick a computer rig, or wait for a friend.")); hold.append(keysRow); if (at) { const b = hold.querySelector('[data-k="' + at + '"]'); if (b) b.focus({ preventScroll: true }); }
    };
    draw(); this.openSheet(el("p", "kicker", "Right here"), el("h2", null, "Demolition"), el("p", "sub", "Damage is on while it lasts, inside a ring nobody can leave. Afterwards every rig is whole again and back where it was."), hold);
  }
  // Before a derby with friends in a room: who is here, what the host has set up, and the key that starts it. link: js/derby-link.js,
  // or null when there is nothing to wait for. Called every frame: it draws when nothing else is open, and keeps itself up to date.
  derbyWait(link) {
    const W = this._dwait; if (!link || link.auto && (link.net.drivers.length || link.t < 2)) { if (W) { this._dwait = null; if (W.box.isConnected) this.closeSheet(); } if (link && link.missing.length && link.t - (link.saidT ?? -9) > 5) { link.saidT = link.t; if (link.t > 2) this.game.hud.say("Waiting for " + link.missing.map(d => d.name).join(" and ") + ".", 4.5); } return; }
    if (W && W.box.isConnected) { if (link.t - W.t > 0.4) { W.t = link.t; W.draw(); } return; }
    if (this.sheet.firstChild || this._picking || this._swap || link.g.paused) return;
    const net = link.net, D = this.main._derbySave(), names = el("ul", "derby-in"), say = el("p", "sub"), start = btn("Start the derby", "key-amber", () => link.press()), row = el("div", "row"), rows = [];
    say.setAttribute("role", "status"); const save = () => this.main.persist(), put = (label, opts, get, set) => { const r = el("div", "row"); r.append(el("span", "lab", label)); const ks = opts.map(([v, t]) => { const b = btn(t, "key-small", () => { set(v); save(); draw(); }); r.append(b); return [v, b]; }); rows.push(() => ks.forEach(([v, b]) => b.setAttribute("aria-pressed", get() === v))); return r; };
    const list = (label, L, get, set) => { const r = el("div", "row cls-pick"), q = el("select"); q.setAttribute("aria-label", label); for (const a of L) { const o = el("option", null, a.name); o.value = a.id; q.append(o); } q.onchange = () => { set(q.value); tidyPicks(D); save(); draw(); }; r.append(el("span", "lab", label), q); rows.push(() => { q.value = get(); }); return r; }, way = () => gameOf(this.main._derbyPick(D));
    const own = [put("Computer rigs", [0, 1, 2, 3, 4].map(n => [n, n ? String(n) : "None"]), () => D.mates, v => { D.mates = v; }), put("Teams", MODES.map(([v, t]) => [v, t]), () => sideMode(), v => setMode(D.teams, v, inIt().map(q => q.key), men())), put("How good", Object.values(DERBY_LEVELS).map(l => [l.id, l.name]), () => D.level, v => { D.level = v; }), put("Weapons", [[true, "On"], [false, "Off"]], () => D.weapons, v => { D.weapons = v; }), list("Arena", ARENAS, () => this.main._derbyPick(D).arena, v => { D.arena = v; }), list("Way to win", GAMES, () => way().id, v => { D.game = v; })];
    const inIt = () => { const here = [[net.you, net.info && net.info.name || "You", true], ...net.drivers.filter(d => link.here.has(d.id)).map(d => [d.id, d.name])].sort((a, b) => +a[0].slice(1) - +b[0].slice(1)); return [...here.map(([id, name, you]) => ({ key: "p" + +id.slice(1), name, you })), ...Array.from({ length: this.main.derbyBots(D, here.length) }, (_, k) => ({ key: "c" + (k + 1), name: "Computer " + (k + 1) }))]; };
    const men = () => inIt().filter(q => q.key[0] === "p").length, sideMode = () => { const all = inIt(), n = men(); return way().teams === "always" && (all.length < LEAST || D.teams.mode === "off") ? "even" : all.length < LEAST ? "off" : D.teams.mode === "both" && (n < 2 || n === all.length) ? "even" : D.teams.mode; }, sideBox = el("div"), teamRow = own[1];
    const drawSides = host => {      // the host's choice, and what the others are shown of it
      let all = inIt(), T, n = men(); if (host) { T = this.main.derbySides(D, all.map(q => q.key), n, way().id); link.tell(all.slice(0, n).map(q => +q.key.slice(1)), T); for (const b of teamRow.querySelectorAll("button")) b.disabled = all.length < LEAST || way().teams === "always" && b.textContent === "Off" || b.textContent === "Together" && (n < 2 || n === all.length); }
      else { all = all.filter(q => q.key[0] === "p"); const S = link.sides || new Map(); T = all.map(q => S.get(+q.key.slice(1)) || 0); for (let k = 0; k < (link.bots || 0); k++) { all.push({ key: "c" + (k + 1), name: "Computer " + (k + 1) }); T.push(S.get(-1 - k) || 0); } }
      const sig = JSON.stringify([host, all, T, way().id]); if (sig === sideBox._sig) return; sideBox._sig = sig; const on = T.some(t => t), had = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.seat, again = () => { save(); draw(); };
      const b = !on ? null : host ? way().teams === "never" || all.length < LEAST ? null : this._sidesBox(D.teams, all, n, again, way().teams === "always") : roster(all, T); sideBox.replaceChildren(...(b ? [b] : [])); if (had && b) { const k = b.querySelector('[data-seat="' + had + '"]'); if (k) k.focus({ preventScroll: true }); }
    };
    const draw = () => {
      const host = net.isHost, seen = [[net.info && net.info.name || "You", this.save.rig, true], ...net.drivers.map(d => [d.name, d.rig, link.here.has(d.id)])], n = seen.filter(x => x[2]).length; for (const f of rows) f();
      names.replaceChildren(...seen.map(([name, rig, here], i) => { const li = el("li"); li.append(el("b", null, name + (i ? "" : " (you)")), " ", el("span", "sub", here ? this.rigName(rig) : "loading")); return li; }));
      for (const r of own) r.hidden = !host || way().teams === "never" && (r === own[0] || r === own[1]); drawSides(host); start.hidden = !host; const enough = n + this.main.derbyBots(D, n) > 1; start.disabled = !enough || link.old || !link.checked;
      say.textContent = link.old ? "The game server is still on the version from before the derby, so nobody can play it online yet." : !host ? (net.hostName || "The host") + " starts it when everyone is here." : !enough ? "Waiting for a friend to join. Or pick a computer rig or two." : link.missing.length ? "You can start now. Whoever is still loading watches this one and is in the next." : "Everyone who has joined is here.";
    };
    row.append(start, btn("Show QR code", "", () => { this._dwait = null; this.closeSheet(); this.roomSheet({ fresh: true }); }), btn(this.seat ? "End split screen" : "Leave", "", () => this.leave()));
    const box = this.openSheet(el("p", "kicker", "Demolition derby"), el("h2", null, "Room " + (net.code || net.label || "")), el("p", "sub", "Your friends join with this code: Play with friends, or Split screen, then Join a room."), names, ...own.slice(0, 2), sideBox, ...own.slice(2), say, row);
    this._dwait = { box, draw, t: link.t }; draw();
  }
  // How a derby went. watch: you are out and the others are still at it.
  derbyDone(r, o = {}) {
    const D = this._derbySave(), me = r.me || { pos: 0 }, L = r.link, dl = el("dl", "result"), row = (a, b, cls) => { dl.append(el("dt", cls, a), el("dd", cls, b)); }, num = x => x.toLocaleString("en-US"); let top = false;
    const G = gameOf(r), plain = G.id === "last", waves = G.id === "waves", wave = Math.max(1, r.wave); if (r.done && !r.kid && !L && waves) { const was = D.waves[r.level] | 0; if (wave > was) { top = was > 0; D.waves[r.level] = wave; } this.persist(); } if (r.done && !r.kid && !L && !r.teams && plain) { const was = D.best[r.level]; if (!was || me.score > was.score) { top = !!was; D.best[r.level] = { pos: me.pos, of: r.of, score: me.score, rig: me.rig }; } this.persist(); }
    const one = (n, a, b = a + "s") => n + " " + (n === 1 ? a : b), tell = q => G.id === "hill" ? one(q.pts, "second") + " on the hill" : one(q.caps, "flag") + " brought home", list = waves ? r.rows.filter(q => q.man) : r.rows;      // (of the waves, only the people are listed)
    const wonSide = r.teams && r.done && r.winner === r.side, first = r.done ? r.winner : r.side || 1; let side = 0;
    for (const q of r.teams && !waves ? [...r.rows.filter(q => q.team === first), ...r.rows.filter(q => q.team !== first)] : list) { if (q.team && !waves && q.team !== side) { side = q.team; dl.append(el("dt", "side-head t" + side, TEAMS[side].name + " team" + (side === r.side ? ", yours" : "")), el("dd", "side-head t" + side, (r.done ? side === r.winner ? "Won" : "Beaten" : "") + (r.scores ? (r.done ? " · " : "") + Math.floor(r.scores[side]) : ""))); } row((q.pos && !r.teams && !waves ? place(q.pos) + " · " : "") + q.name, waves ? q.why === "Still running" ? q.why : q.why + " in wave " + wave : !plain ? tell(q) : r.teams ? q.why === "Still running" ? q.why : q.why + " · " + fmtTime(q.t) : q.pos === 1 ? "Last one running" : q.pos ? q.why + " · " + fmtTime(q.t) : "Still running", q.me ? "total" : ""); dl.append(el("dd", "why", "Damage dealt " + num(q.dealt) + (q.wrecks ? " · " + q.wrecks + (q.wrecks === 1 ? " rig wrecked" : " rigs wrecked") : "") + (r.done && plain ? " · " + num(q.score) + " points" : ""))); }
    const close = f => () => { this.closeSheet(); f && f(); }, row2 = el("div", "row"); row2.append(...(L ? [r.done ? L.net.isHost ? btn("Again", "key-amber", close(() => this.goNext(PIT))) : null : btn("Keep watching", "key-amber", close(o.watch || null))].filter(Boolean) : [btn("Again", "key-amber", close(() => this.drive("k4"))), ...(o.watch ? [btn("Keep watching", "", close(o.watch))] : [])]), wayBack(btn(L ? this.seat ? "End split screen" : "Leave the room" : "Change the derby", "", L ? () => this.leave() : close(() => this.quit())), !L && !o.watch));
    if (L) { if (r.done && !L.net.local) row2.prepend(...(L.net.isHost ? [] : [el("p", "sub", (L.net.hostName || "The host") + " starts the next one, and you go with everyone.")])); if (!L.net.local && r.done && L.net.isHost) row2.append(btn("Next trail", "", () => this.pickNext())); }
    this.openSheet(el("p", "kicker", (plain && r.arena === "pit" ? "Demolition derby" : arenaOf(r).name + " · " + G.name) + " · " + DERBY_LEVELS[r.level].name), el("h2", null, waves ? r.done ? "You made it to wave " + wave : "You're out. Your friends fight on" : G.id === "hill" && r.done && !r.teams ? (me.pos === 1 ? "You are" : r.rows[0].name + " is") + " king of the hill" : r.teams && r.done ? r.side ? wonSide ? "Your team won" : "Your team lost" : TEAMS[r.winner].name + " team won" : r.teams && !r.watched ? "You're out. Your team fights on" : r.watched ? r.done ? r.rows[0].name + " won" : "Watching" : me.pos === 1 && r.done ? "You won" : "You're out" + (me.pos ? ", " + place(me.pos) + " of " + r.of : "")), el("p", "sub", (top ? waves ? "Your best yet at this level. " : "A new best at this level. " : "") + (r.done && waves && !top && D.waves[r.level] > wave && !L ? "Your best at this level is wave " + D.waves[r.level] + ". " : "") + (r.done && r.teams && r.scores && !waves && Math.floor(r.scores[1]) === Math.floor(r.scores[2]) ? "Level when time ran out, so the side that dealt more damage has it. " : "") + (r.watched ? "You are in the next one." : r.best ? "Your biggest hit did " + r.best + " damage." : "You did not land a hit.")), dl, row2);
  }

  // From the menu, in the middle of a derby with other people: whoever hosts starts it over for everybody.
  derbyAgain() {
    const n = this.net; if (!n.isHost) return this.padUI.say((n.hostName || "The host") + " starts the next one."); const t = performance.now(), H = this.game.derby.heat;
    if (!H.done && H.left.some(c => c.man && !c.you) && t - (this._againT || -1e9) > 5000) { this._againT = t; return this.padUI.say("The others are still at it. Press again to start over for everyone."); }
    this.closeSheet(); this.goNext(PIT);
  }

  // ---------------------------------------------------------------- state and trail picker
  // Choosing where to drive: the map on the hood (js/trip.js), or the plain list for whoever chose that last time.
  // places: only the circuits, cities and other places (the home screen's More).
  pickTrail(stateId, places) { if (this.seat) return this.seatGarage(); if (this.save.tripList) return this.trails(stateId); warmRig(RIG[this.save.rig]); this._editOff(); openTrip(this, stateId, places); }
  // Back from the trails: to the garage when that is where they were opened from, else home.
  trailsBack() { const g = this._viaGarage; this._viaGarage = false; return g ? this.garage(false, null, null, null, this._lotTab) : this.home(); }
  trails(stateId) {
    const move = this._picking;      // the next trail for a room, picked over the drive (pickNext)
    if (this.seat && !move) return this.seatGarage();
    warmRig(RIG[this.save.rig]);
    this._editOff();
    const cat = this.catalog, by = {};
    // Only trails that are built for driving are listed (Matt, 2026-12-23: hide the rest until they can be built), so a
    // state with none does not show either. The catalog keeps them all.
    const plain = !!move, jobs = !plain && this.mode === "jobs", race = !plain && this.mode === "race", split = !plain && this.mode === "split", what = split ? this.split.play : move && this.seat ? this.seat.play : "", noTrk = jobs || what === "jobs", noRace = race || what === "race";      // recovery jobs are on the real trails only; a race needs a start and a finish
    const all = [], race0 = race || this.place === "race" && !plain && !split; cat.trails.forEach(t => { if (t.built && !(plain && !this.net.local && !canHost(t.id)) && !(noTrk && t.state === "TRK") && !(noRace && (t.drag || t.arena || t.free || t.rally || t.ferry || t.id === "p1" || what && t.id === "k30"))) all.push(t); }); for (const t of plain ? all : mapsOf(this, all)) (by[t.state] = by[t.state] || []).push(t);
    const ids = Object.keys(cat.states).filter(s => by[s]).sort((a, b) => (a === "TRK") - (b === "TRK") || cat.states[a].localeCompare(cat.states[b]));      // Tracks come after the states
    const last = this.save.last && cat.trails.find(t => t.id === this.save.last);
    stateId = [stateId, move && move.state, this.pickedState, last && last.state, ids[0]].find(s => s && by[s]);
    if (move) move.state = stateId; else this.pickedState = stateId;
    const go = move ? t => this.goNext(t.id) : t => this.drive(t.id), goText = move ? "Go here" : "Drive";
    const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => move ? this.pickDone() : race && this._viaRivals ? this.raceScreen() : split ? this.split.lobby() : this.trailsBack()), el("h2", null, move ? "Pick the next trail for everyone" : split ? "Split screen: pick a trail" + (what === "jobs" ? " for the jobs" : what === "race" ? " to race" : "") : jobs ? "Recovery jobs: pick a trail" : race0 ? "Pick a track" : "Pick a state, then a trail"), ...(move ? [btn("Demolition derby", "key-small", () => this.goNext(PIT))] : [btn("Map", "key-small", () => { this.save.tripList = false; this.persist(); this.pickTrail(stateId); })]));
    if (noRace) { const R = this.main._raceSave(); bar.append(Object.assign(el("p", "sub", LEVELS[R.level].name + " · " + (R.n > 3 ? R.n + " opponents" : R.cars.slice(0, R.n).map(c => DRIVER[c.who].name + " " + aboard(RIG[c.rig])).join(", ")) + ". Lights at the trailhead, first to the finish wins."), { style: "flex-basis:100%;margin:0" })); }
    if (noTrk) bar.append(Object.assign(el("p", "sub", "Rigs are stuck beside the trail. Find each one, hook up your strap or winch, and pull it clear. Bring the Winch card for the heavy ones."), { style: "flex-basis:100%;margin:0" }));
    const grid = el("div", "states"); grid.setAttribute("role", "group"); grid.setAttribute("aria-label", "States");
    ids.forEach(s => {
      const n = by[s].length, c = el("button", "chipbtn"); c.type = "button";
      c.append(cat.states[s], el("small", null, n + (s === "TRK" ? (n > 1 ? " places" : " place") : n > 1 ? " trails" : " trail")));
      c.setAttribute("aria-pressed", s === stateId); c.onclick = () => this.trails(s); grid.append(c);
    });
    const list = el("div", "trail-list");
    (by[stateId] || []).forEach(t => {
      const c = el("article", "panel trail"), art = el("div", "art"); art.style.backgroundImage = this.trailArt(t); art.append(el("span", "diff", "Difficulty " + t.difficulty));
      const body = el("div", "body"); body.append(el("h3", null, t.name));
      const foot = el("div", "foot");
      if (t.built && t.arena) {
        // the arena is not a trail: what is in it, and the best freestyle score in any rig
        body.append(el("div", "sub", "A stadium floor with ramps, a backflip wall, rows of cars to crush, a container deck and a bus jump. Free driving, or a 90 second freestyle run for points. Built for Grave Digger (Garage, More); any rig can drive it."));
        const fs = this.save.freestyle || {}, top = Object.keys(fs).sort((x, y) => fs[y].score - fs[x].score)[0];
        if (!race) foot.append(el("span", "sub", top ? "Best freestyle " + fs[top].score.toLocaleString("en-US") + (RIG[top] ? " · " + RIG[top].name : "") : "Not driven yet"), btn(goText, "key-amber key-small", () => go(t)));
      } else if (t.built) {
        const f = el("div", "facts"); f.innerHTML = "<span><b>" + miles(t.built.length) + "</b></span><span><b>" + feet(t.built.gain) + "</b> of climbing</span>"; body.append(f);
        body.append(el("div", "sub", t.blurb ? t.blurb : t.built.lidar > 0.85 ? "Ground from 1-metre lidar." : t.built.lidar > 0.2 ? "Ground from 1-metre lidar for " + Math.round(t.built.lidar * 100) + "% of the trail, 10-metre data for the rest." : "Ground from 10-metre elevation data (no lidar here yet)."));
        if (t.built.approx) body.append(el("div", "sub", "This trail isn't named on the open map, so you drive a run of the park's mapped tracks."));
        const best = this.save.best[t.id];
        const lg = this.save.log[t.id], nClean = lg ? (lg.names || []).filter(n => lg.clean[n]).length : 0;
        const jb = jobs && this.save.jobs && this.save.jobs[t.id];
        if (jobs) foot.append(el("span", "sub", jb ? "Best " + jb.score.toLocaleString("en-US") + " points" : "No jobs done here yet"), btn("Take the call", "key-amber key-small", () => this.drive(t.id)));
        else if (race) { const rb = this.save.raceBest && this.save.raceBest[t.id]; foot.append(el("span", "sub", rb ? "Best: " + place(rb.pos) + " of " + rb.of + " on " + LEVELS[rb.level].name : "Not raced yet"), btn("Race", "key-amber key-small", () => this.drive(t.id))); }
        else if (race0 && drivable({ mode: "race" }, t)) { const rb = this.save.raceBest && this.save.raceBest[t.id]; foot.append(el("span", "sub", rb ? "Best: " + place(rb.pos) + " of " + rb.of + " on " + LEVELS[rb.level].name : "Not raced yet"), btn("Drive", "key-small", () => go(t)), btn("Race", "key-amber key-small", () => { this.mode = "race"; this._raceOnce = true; go(t); })); }
        else foot.append(el("span", "sub", (best && best.time ? "Best run " + fmtTime(best.time) : "Not driven yet") + (lg && lg.names && lg.names.length ? " · " + nClean + " of " + lg.names.length + " obstacles clean" : "")), btn(goText, "key-amber key-small", () => go(t)));
      } else { body.append(el("div", "sub", "Not mapped yet.")); }
      body.append(foot); c.append(art, body); list.append(c);
    });
    this.show(bar, grid, el("h3", null, cat.states[stateId]), list); this.menu.dataset.depth = move || race && this._viaRivals || split || this._viaGarage ? 2 : 1;
  }

  // ---------------------------------------------------------------- garage
  // Which of the three menus this belongs to: on a drive, the one that has the map.
  _menuHere(onTrail) { const g = onTrail && this.game; return g ? g.derby ? "derby" : menuOf(g.trailId) : this.seat ? this._gearPlace() : this.main.place; }
  // Whose index counts here: the menu's, but for what the heist menu has besides heists. Hunted is a jungle road, and a race through a city is a race.
  _scoreHere(onTrail, name = this.mode) { const m = this._menuHere(onTrail), g = onTrail && this.game; return m !== "heist" ? m : (g ? g.hunted : /^hunt/.test(name)) ? "crawl" : (g ? g.race && g.raceSetup : name === "race") ? "race" : m; }
  // A line with a rig's score in it, for the cards of a race or a derby. It is worked out after the cards are up, one rig at a time.
  _indexLine(kind, r, build, more = "") {
    const X = INDEX[kind], n = el("b", null, "\u2026"), d = el("div", "sub rig-index"); d.append(X.name + " ", n, more ? " · " + more : "");
    const turn = () => new Promise(ok => setTimeout(ok, 8)), on = () => turn().then(() => d.isConnected);
    this._scoring = (this._scoring || Promise.resolve()).then(on).then(async go => { if (go && await X.ahead(r, build, on)) n.textContent = String(X.stats(r, build).score); }).catch(e => console.error(e)); return d;
  }
  // onTrail: opened from the rig controls in the middle of a trail. "Drive on" sets the chosen build down where the old one stood.
  // edit: { build, title, note, back } points it at a rig the computer drives (see _editOn); Done goes back to where it was opened from.
  // event: { name, back, tab }: opened from an event's own screen (the derby, a race). Every way out goes back there, not on to the trails.
  // The lot opens on the tab that fits where you came from: `tab` if it is given (coming back to it), the event's (its own, or by its
  // name), the off-road rigs from the camp; and the tab of the rig in hand in the middle of a drive, on a split screen, or for a rival.
  garage(onTrail, edit, from, event, tab) {      // from: the end of the camp's ride to the door (CampView.ride), which this picture carries on from
    const seat = !onTrail && this.seat, go = seat && (() => this.seatReady());      // split screen: Ready in the place of the way back and the way on
    if (edit) this._editOn(edit.build); else if (!onTrail) this._editOff();
    const done = edit && (() => { this._editOff(); edit.back(); });
    // Two places on one screen: the lot out front, where a rig is picked, and the shop behind it, where it is fitted. Mods
    // takes the rig in; Back brings it out again.
    const onward = () => edit ? btn("Done", "key-amber", done) : onTrail ? btn("Drive on", "key-amber", () => this.swapDone()) : seat ? btn("Ready", "key-amber", go) : event ? btn("Back to the " + event.name, "key-amber", event.back) : btn("Continue to trails", "key-amber", () => { this._viaGarage = true; this.pickTrail(); });
    const bar = el("div", "bar"), title = el("h2"), titleText = edit ? edit.title : onTrail ? "Change rig or gear" : seat ? seat.name + ": pick your rig" : "Garage", inBack = btn("Back", "key-small in-shop", () => place("lot"));
    if (!edit && !onTrail && !seat) bar.append(btn("Back", "key-small in-lot", event ? event.back : () => this.home())); bar.append(inBack, title);
    const quick = onward(); { const k = quick; k.textContent = edit || event ? "Done" : onTrail ? "Drive on" : seat ? "Ready" : "To trails"; k.className = "key key-amber shop-on"; }      // and from the shop, without going to the end of its list for it
    const notes = []; bar.classList.add("shop-bar"); if (!edit && !onTrail && !seat) bar.classList.add("signed");      // the sign over the door is the title
    if (seat) notes.push(...this._roomLine());
    if (edit) notes.push(Object.assign(el("p", "sub", edit.note), { style: "margin:0" }));
    if (onTrail) notes.push(Object.assign(el("p", "sub", this.net && !this.seat ? "Pick a rig and its gear, then Drive on. Your friends see the new rig." : "Pick a rig and its gear, then Drive on. You are set back down where you were, or at the start of the obstacle you are on."), { style: "margin:0" }));
    const left = el("div"); left.style.display = "flex"; left.style.flexDirection = "column"; left.style.gap = "10px";
    const mine = this._scoreHere(onTrail, event ? event.name : undefined), IX = INDEX[mine];      // the score of the menu you are in, and what it is made of (js/indexes.js)
    const grid = el("div", "rig-grid"), detail = el("div", "panel rig-detail");
    const fmt = (x, d) => d ? x.toFixed(d).replace(/\.0+$/, "") : Math.round(x).toLocaleString("en-US");
    let at = "lot"; const pic = el("div", "rig-pic"), img = el("img"); pic.append(img); let view; const arrived = () => { if (from) { const q = from.still; from = null; q.classList.add("off"); setTimeout(() => q.remove(), 600); } }; if (from) { from.still.className = "ride-still"; pic.append(from.still); setTimeout(arrived, 5000); }
    // The picture fills the screen and the menu lies over part of it: the lower part on an upright screen, the right side on a
    // wide one. `free` is what is left for the rig, measured again when the screen or the place changes.
    let room = null; const lot = el("div", "lot in-lot"), info = el("div", "lot-info"), rail = el("div", "lot-rail");
    const free = () => { if (!room) { const m = this.menu.getBoundingClientRect(), b = bar.getBoundingClientRect(), top = Math.max(0, b.bottom - m.top - 6), out = at === "lot", s = (out ? info : sheet).getBoundingClientRect(), low = out ? rail.getBoundingClientRect().top - m.top : m.height; room = s.left - m.left > 40 ? [0, top, s.left - m.left, Math.max(60, low - top)] : [0, top, m.width, Math.max(60, s.top - m.top - top - (out ? 0 : strip.offsetHeight))]; } return room; };
    const draw = () => {
      const r = RIG[this.save.rig]; detail.innerHTML = "";
      // the picture is the model itself, as built (garage-view.js); the print shows until it is ready, or stays if there is no WebGL
      img.src = this.rigArt(r); img.alt = r.name;
      if (view === undefined) { try { const was = onTrail || seat ? null : this._take("shop"), place = this._menuHere(onTrail); if (was) { was.dress(place); was.open(pic, free); } view = this.shopView = was || new GarageView(pic, { quality: this.settings.quality, clear: free, place }); view.q = this.settings.quality; if (from) view.enter(from, arrived); } catch (e) { console.error(e); view = this.shopView = null; this.menu.classList.add("shop-still"); arrived(); } }
      if (view) view.show(r, this.build()).then(ahead);
      const lim = r.limit ? rigStats(r, this.build()).limit : 0, paceOf = v => metric() ? Math.round(v * 3.6) + " km/h" : Math.round(v / 0.44704) + " mph", held = lim ? paceOf(lim) : "";      // a truck its maker holds to a top speed says so
      detail.append(el("h3", null, r.name), el("div", "sub", r.trim + (r.tracks?.legs || r.tracks?.rotor || alive(r) ? "" : " · " + AXLE_NAMES[r.ax])));
      // every number as the rig left the factory, then what the gear on it adds: the bar carries on in red past where
      // stock ended, and the new total is written in red. Gear the rig comes with (rig.comes) is part of stock
      const st = IX.stats(r, fitIds(r).concat(isStock(this.save) ? ["stock"] : [])), now = IX.stats(r, this.build()), up = now.score - st.score;      // "stock" is the rig with only its real controls, unless the full kit is picked
      const ci = el("div", "ci"), big = el("b", up ? "new" : "", String(now.score)); ci.append(el("span", "ci-lab", IX.name), big);
      ci.append(el("span", "sub", up ? "stock " + st.score + ", " + (up > 0 ? "+" : "") + up + " from gear" : alive(r) ? "" : "stock build"));
      ci.title = alive(r) && IX.alive || IX.tip;
      detail.append(ci, el("div", "sub", alive(r) && IX.alive || IX.tip));
      for (const R of IX.rows) { const [k, label, , , unit, d] = R; if (now[k] === undefined || IX === INDEX.crawl && (r.slinger || r.beast && !/^(lb|gc|float)$/.test(k))) continue;      // (a tank has no tires, and nothing to cross up)
        const b = now[k], a = st[k] === undefined ? b : st[k], fa = Math.max(0.02, Math.min(1, along(R, a))), fb = Math.max(0.02, Math.min(1, along(R, b))), ch = fmt(a, d) !== fmt(b, d);
        const row = el("div", "stat" + (ch ? " changed" : "")), m = el("div", "meter"), base = el("i"); base.style.width = (Math.min(fa, fb) * 100).toFixed(1) + "%"; m.append(base);
        if (ch) { const g = el("i", fb > fa ? "gain" : "loss"); g.style.left = (Math.min(fa, fb) * 100).toFixed(1) + "%"; g.style.width = Math.max(1.5, Math.abs(fb - fa) * 100).toFixed(1) + "%"; m.append(g); }
        const val = el("b"); if (ch) val.append(el("s", null, fmt(a, d)), " ", el("em", null, fmt(b, d) + unit)); else val.textContent = fmt(a, d) + unit;
        row.append(el("span", null, label), m, val); detail.append(row);
      }
      if(!r.slinger && !r.beast)detail.append(el("div", "sub stat-note", "Engine: " + engineOf(r, this.build()).name + "." + (held ? " Its speed limiter holds it at " + held + (Math.abs(lim - r.limit) > 0.3 ? " with this engine, and at " + paceOf(r.limit) + " as it comes" : ", like the real one") + "." : "")));
      if (r.ranger) detail.append(el("div", "sub stat-note", "Buzz runs, jumps and flies. Press Jump again in midair to open his wings. Aim the ring to fire his wrist laser. In a demolition the jetpack runs hot after " + AIR + " seconds and has to cool on the ground.")); else if(r.slinger) detail.append(el("div","sub stat-note",r.name + " · Run, climb and swing. Hold both webs to charge, release together to launch. Try Downtown Salt Lake City or Boston.")); else if (r.beast) detail.append(el("div", "sub stat-note", BEASTS[r.id].words.note)); else if (r.tracks && r.tracks.rotor) detail.append(el("div", "sub stat-note", "It flies. Down low it keeps its height over the ground by itself, let go and it hovers, and there is no ceiling. A 30 mm gun under the nose turns to where you look, and 76 rockets go where the nose points. It is thin-skinned: in a derby it stays above the bumpers only while its guns are loaded."));
      else if (r.morph) detail.append(el("div", "sub stat-note", "It is two machines. As a truck it is the quicker one, and a hard thing to be hit by. Tap Transform, even while it rolls, and in two seconds it is a 24 ft robot made of the same pieces: two sticks to walk and aim, a cannon on the right arm, a punch, and hands that pick a rig up and throw it. A hit in the middle of the change does more harm, and what is broken stays broken in both."));
      else if (r.tracks && r.tracks.legs) detail.append(el("div", "sub stat-note", "It picks its footholds: a ledge up to its knees is a step, its claws hold on ice, and gyros put it back on its feet when it is knocked over. Standing still, the wheel turns it on the spot. In the driving seat, drag the view to aim both lasers."));
      else if (r.blade) detail.append(el("div", "sub stat-note", "It moves the ground: lower the blade and drive, and it cuts, carries and heaps the dirt. Soft ground digs, rock and pavement do not. Tap Raise or Lower for the next height, or hold. In a demolition the blade stops cannon shells from the front, so hit it from behind."));
      else if (r.arm) detail.append(el("div", "sub stat-note", "It digs holes and piles up what comes out. One stick drives any way you push it, the other aims the arm, and Dig scoops, dumps, grabs a rig and throws it. Soft ground digs, rock and pavement do not. In a demolition it has no gun, but nobody wants to be within 30 feet of it."));
      else if (r.tracks) detail.append(el("div", "sub stat-note", "It weighs as much as a dozen Wranglers and presses on the ground half as hard: flotation is footprint against weight. In the driving seat, drag the view to aim, and Fire is the round key, F on a keyboard."));
      else if (IX === INDEX.crawl) detail.append(el("div", "sub stat-note", "Articulation is a ramp test (RTI) run in the game's own suspension with the sway bar disconnected: " + now.rti + ". Connected it is " + now.rtiOn + ", so the Sway key is worth " + Math.round((now.rti / now.rtiOn - 1) * 100) + "% on this rig. Flotation is footprint against weight: higher rides on top of sand, mud and snow."));
      if (IX.note) detail.append(el("div", "sub stat-note", IX.note));
      for (const c of [...cards, ...row.querySelectorAll("button")]) c.setAttribute("aria-pressed", c.dataset.id === r.id);
      // the same rig at a glance, out front
      const mods = fitIds(r, this.save.fit[r.id]).length - (r.comes || []).length, kit = this.gearOf().filter(g => fitsRig(r, g) && !(r.comes || []).includes(g)).length, on = [mods > 0 && mods + (mods === 1 ? " mod" : " mods"), kit > 0 && kit + (kit === 1 ? " gear card" : " gear cards")].filter(Boolean), liked = own.fav.includes(r.id);
      name.textContent = r.name; trim.textContent = r.trim; worn.textContent = on.length ? "Fitted: " + on.join(", ") : r.beast ? "Just as nature made it" : alive(r) ? "Everything needed is in the suit" : "As it left the factory"; if (held) worn.textContent += " · limited to " + held;
      star.textContent = liked ? "\u2605" : "\u2606"; star.setAttribute("aria-pressed", liked); star.setAttribute("aria-label", liked ? "Take " + r.name + " off your favorites" : "Make " + r.name + " a favorite");
      figs.replaceChildren(...(r.ranger?[["Sprint",metric()?"43 km/h":"27 mph"],["Flies at",metric()?"166 km/h":"103 mph"],[IX.name,String(now.score)]]:r.slinger?[["Sprint",metric()?"43 km/h":"27 mph"],["Web reach",feet(90,5)],[IX.name,String(now.score)]]:r.beast ? [...BEASTS[r.id].words.figs, [IX.name, String(now.score)]] : [["Power", Math.round(rigStats(r, this.build()).hp).toLocaleString("en-US") + " hp"], r.tracks && r.tracks.rotor ? ["Rotor", "48 ft"] : r.tracks && r.tracks.legs ? ["Legs", "2"] : r.blade ? ["Blade", Math.round(r.blade.w * 3.281) + " ft"] : r.arm ? ["Bucket", (r.arm.cap * 1.308).toFixed(1) + " yd³"] : r.cannon ? ["Gun", "120 mm"] : ["Tires", String(tireOf(r, this.build())).replace(/\.0$/, "") + "\u2033"], [IX.name, String(now.score)]]).map(([a, b]) => { const d = el("div"); d.append(el("b", null, b), el("span", null, a)); return d; }));
      title.textContent = at === "lot" ? titleText : r.name;
    };
    // Out front: five tabs of rigs (TABS in js/rigs.js), a card for each rig of the one that is open, and above them your own row:
    // favorites, then the rigs driven last, whatever tab they are in.
    // (picking a rig redraws the picture, the numbers, the mods, the gear and the Stock line in the same tap)
    const own = this._edit ? this._edit.real : this.save; for (const k of ["fav", "recent"]) own[k] = (Array.isArray(own[k]) ? own[k] : []).filter(id => RIG[id] && !RIG[id].off);
    const name = el("h3", "lot-name"), trim = el("div", "sub"), worn = el("div", "sub lot-worn"), figs = el("div", "lot-figs"), star = btn("\u2606", "key-small lot-star", () => { const id = this.save.rig, k = own.fav.indexOf(id); if (k >= 0) own.fav.splice(k, 1); else own.fav.push(id); this.persist(); yours(); draw(); });
    const cards = RIGS.map(r => { const c = el("button", "card-pick"); c.type = "button"; c.dataset.id = r.id; const i = el("img"); i.src = this.rigArt(r); i.alt = ""; i.loading = "lazy"; c.append(i, el("span", null, r.name)); if (r.off) { c.disabled = true; c.classList.add("off"); c.title = "Model not finished yet"; }
      c.onclick = () => pick(r.id, c); return c; });
    const pick = (id, c) => { this.save.rig = id; asking = false; this.persist(); draw(); drawFit(); drawGear(); drawStock(); c.scrollIntoView({ block: "nearest", inline: "nearest" }); };
    // The rigs whose cards are in view are made ready one at a time while the player looks: the model comes down, and the ramp
    // test behind the numbers is run (and kept, in stats.js), a piece at a time. A tap then waits for neither.
    let run = 0, pause = 0; const ahead = async () => {
      const mine = ++run; if (!view || at !== "lot" || navigator.connection?.saveData) return;
      const b = grid.getBoundingClientRect(), mid = (b.left + b.right) / 2, off = c => { const q = c.getBoundingClientRect(); return Math.abs((q.left + q.right) / 2 - mid); };
      const near = cards.filter(c => !c.hidden && !c.disabled && off(c) < b.width / 2 + 40).sort((x, y) => off(x) - off(y)).slice(0, 7).concat([...row.querySelectorAll("button")].slice(0, 3));
      const on = () => mine === run && grid.isConnected && at === "lot", breath = async () => { do await new Promise(done => setTimeout(done, 8)); while (on() && view.moving()); return on(); };      // (not while the rig is rolling out: that is what is being looked at)
      for (const c of near) {
        const q = RIG[c.dataset.id]; if (!on()) return; await warmRig(q);
        for (const ids of [fitIds(q).concat(isStock(this.save) ? ["stock"] : []), this.build(q.id)]) if (!await IX.ahead(q, ids, breath)) return;
      }
    };
    // your row: stars first, then the last driven, and the rig in hand if it would otherwise be in neither this row nor the open tab
    const row = el("div", "lot-mine"), held = this.save.rig; row.setAttribute("role", "group"); row.setAttribute("aria-label", "Favorites and recent rigs");
    const yours = () => {
      const ids = [...new Set([...own.fav, ...own.recent, ...(RIG[held].tab === open0 ? [] : [held])])];
      row.replaceChildren(...ids.flatMap((id, n) => { const r = RIG[id], c = el("button", "mini-pick"), i = el("img"), liked = own.fav.includes(id); c.type = "button"; c.dataset.id = id; c.title = r.name; c.setAttribute("aria-label", r.name + (liked ? ", favorite" : ", recent")); i.src = this.rigArt(r); i.alt = ""; c.append(i); if (liked) c.append(el("b", null, "\u2605")); c.onclick = () => pick(id, c); return n === ids.findIndex(q => !own.fav.includes(q)) ? [el("span", "lot-lab", "Recent"), c] : [c]; }));
      row.hidden = !ids.length; room = null;
    };
    const isTab = t => TABS.some(q => q.id === t), open0 = isTab(tab) ? tab : edit || onTrail || seat ? RIG[this.save.rig].tab : event ? (isTab(event.tab) ? event.tab : { race: "street", derby: "heavy" }[event.name] || RIG[this.save.rig].tab) : "offroad";
    let filter = open0; const keys = el("div", "lot-tabs"); keys.setAttribute("role", "group"); keys.setAttribute("aria-label", "Kinds of rig");
    const sift = () => { if (!edit) this._lotTab = filter; for (const c of cards) c.hidden = RIG[c.dataset.id].tab !== filter; for (const k of keys.children) k.setAttribute("aria-pressed", k.dataset.show === filter); room = null; };
    for (const t of TABS) { const k = btn(t.name, "lot-tab", () => { filter = t.id; sift(); const c = cards.find(c => c.dataset.id === this.save.rig && !c.hidden); grid.scrollLeft = 0; if (c) c.scrollIntoView({ block: "nearest", inline: "center" }); ahead(); }); k.classList.remove("key"); k.dataset.show = t.id; k.style.setProperty("--tone", t.tone); keys.append(k); }
    // in every tab the most capable first, by the score of the menu you are in (owner, 2027-01-01): as the rigs come, so a mod moves nothing
    const arrange = () => grid.append(...bestFirst(RIGS, mine, isStock(this.save)).map(r => cards.find(c => c.dataset.id === r.id)));
    arrange(); yours(); sift();
    grid.addEventListener("scroll", () => { clearTimeout(pause); pause = setTimeout(ahead, 250); }, { passive: true });
    grid.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { grid.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });      // a mouse wheel runs along the row
    const headRow = el("div", "lot-head"), names = el("div"), acts = el("div", "lot-acts"); names.append(name, trim); headRow.append(names, star);
    acts.append(btn("Mods", "lot-go", () => place("shop")), btn("Gear", "lot-go", () => place("gear")), onward()); if (notes.length) { const say = el("div", "lot-notes"); say.append(...notes); info.append(say); } info.append(headRow, figs, worn, acts); const top = el("div", "lot-top"); top.append(row, keys); rail.append(top, grid); lot.append(info, rail);
        // Tyres and lift: a scale each for the rig picked, stock marked, one step either way at a tap.
    const fitBox = el("div", "panel fit"); let asking = false;
    const drawFit = () => {
      const r = RIG[this.save.rig], f = this.save.fit[r.id] || {}, tire = f.tire || r.tire, lift = f.lift || 0; fitBox.innerHTML = "";
      // Reset to factory, at the head of the mods: one tap asks, a second takes every mod off this rig (tires, lift,
      // gears, suspension, engine, upgrades, induction, tire type) and every gear card with them (owner, 2026-12-26):
      // this menu's cards, the other menus keep theirs.
      // Gear a rig comes with is part of the factory rig and stays.
      { const n = fitIds(r, f).length - (r.comes || []).length, mine = this.gearOf(), cards = mine.filter(g => fitsRig(r, g) && !(r.comes || []).includes(g)).length, any = Object.keys(f).length > 0 || mine.length > 0,
        count = (k, one) => k + " " + one + (k === 1 ? "" : "s"), what = [n > 0 && count(n, "mod"), cards > 0 && count(cards, "gear card")].filter(Boolean).join(" and "), row = el("div", "fit-reset"), again = () => { drawFit(); const k = fitBox.querySelector(".fit-reset button"); if (k && !k.disabled) k.focus(); };
        if (asking && any) {
          row.classList.add("ask"); row.setAttribute("role", "group"); row.setAttribute("aria-label", "Reset to factory");
          row.append(el("span", null, "Take " + (what || "every mod") + " off " + called(r) + "?"),
            btn("Reset", "key-small fit-reset-yes", () => { asking = false; delete this.save.fit[r.id]; mine.splice(0); this.persist(); drawFit(); draw(); drawGear(); drawStock(); }),
            btn("Keep", "key-small", () => { asking = false; again(); }));
        } else {
          asking = false; const k = btn("Reset to factory", "key-small", () => { asking = true; again(); }); k.disabled = !any;
          row.append(el("span", "sub", what ? what + " on this rig" : "As it left the factory"), k);
        }
        if (any || !alive(r)) fitBox.append(row); }      // (an animal, a rider or a hero came from no factory)
      // a tank: no tires, axles or engine to swap
      if (r.tracks) { const q = el("p", "sub", r.ranger ? "Buzz Lightyear carries a twin-thruster pack with folding wings and a laser on his right wrist. Nothing here to swap." : r.slinger ? "Twin web launchers. Hold a web to reel in. Jump to leave a wall." : r.beast ? BEASTS[r.id].words.fit : r.tracks.rotor ? "Four blades and two 1,890 hp turbines, all as the Army has them. Nothing here to swap, but the gear cards that fit a helicopter are under Gear." : r.tracks.legs ? "Two hydraulic legs and a 1,050 hp gas turbine. Nothing here to swap, but the gear cards that fit a walker are under Gear." : r.blade || r.arm ? "Steel tracks and a turbo diesel, built for work. Nothing here to swap, but the gear cards that fit it are under Gear." : "Tracks, torsion bars and a 1,500 hp gas turbine, all as the Army has them. Nothing here to swap, but the gear cards that fit a tank are under Gear."); q.dataset.bay = "engine"; fitBox.append(q); return; }
      const scale = (title, note, opts, cur, label, pick, cls) => { const row = el("div", "fit-row"), keys = el("div", "fit-keys" + (cls ? " " + cls : "")); keys.setAttribute("role", "radiogroup"); keys.setAttribute("aria-label", title);
        for (const o of opts) { const k = el("button", "fit-key"); k.type = "button"; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", o === cur ? "true" : "false"); const [big, small] = label(o); k.append(el("b", null, big), el("small", null, small)); k.onclick = () => { pick(o); this.persist(); drawFit(); draw(); }; keys.append(k); }
        const head = el("div", "fit-head"); head.append(el("h3", null, title), el("span", "sub", note)); row.append(head, keys); row.dataset.bay = BAY_OF[title]; fitBox.append(row); };
      const set = (k, v) => { const n = Object.assign({}, this.save.fit[r.id]); if (v) n[k] = v; else delete n[k]; this.save.fit[r.id] = n; };
      scale("Tires", tire === r.tire ? "Stock size" : (tire > r.tire ? "+" : "") + (tire - r.tire).toFixed(1).replace(/\.0$/, "") + " in over stock: " + (tire > r.tire ? "more clearance and float, less pull at the tyre, more weight" : "less clearance and float, more pull at the tyre, less weight"),
        tireChoices(r), tire, o => [String(o).replace(/\.0$/, "") + "\u2033", o === r.tire ? "stock" : o > r.tire ? "bigger" : "smaller"], o => set("tire", o === r.tire ? 0 : o));
      scale("Lift", lift ? "+" + lift + " in: more clearance and better angles, and it sits higher so it tips sooner" : "Stock height",
        LIFTS, lift, o => [o ? "+" + o + "\u2033" : "0", o ? "lift" : "stock"], o => set("lift", o));
      // Regear and suspension (js/tuning.js): a row of the real axle ratios for this rig with the one that suits the
      // tyres marked "matched", and one pick of three suspension setups. Stock capability leaves both alone, like every other mod.
      { const ids = this.build(), ax = axleChoices(r, ids), num = n => Math.round(n).toLocaleString("en-US"), rat = o => o >= 10 ? o.toFixed(1) : o.toFixed(2);
        const off = () => { const keys = fitBox.lastChild.querySelector(".fit-keys"); keys.classList.add("off"); keys.setAttribute("aria-disabled", "true"); for (const k of keys.children) k.disabled = true; };
        if (!r.pod) {
          if (!ax) { scale("Regear", "Not for electric motors: they have one fixed reduction and nothing to swap.", ANY_AXLE.opts, 0, o => [rat(o), ""], () => {}, "fit-axle"); off(); for (const k of fitBox.lastChild.querySelectorAll(".fit-key")) k.setAttribute("aria-checked", "false"); }
          else { const cur = axleOf(r, ids), match = matchedAxle(r, ids), cr = crawlRatio(r, ids), box = boxOf(r, engineOf(r, ids)), tin = gearTire(r, tireOf(r, ids)), rpm = 60 * cur * box.r[box.r.length - 1] * 336 / tin, red = engineOf(r, ids).red || 6000;
            const facts = "Crawl ratio " + cr.toFixed(1) + ":1. " + (rpm > red ? "Top gear runs out of revs at " + Math.floor(60 * red / rpm) + " mph." : "60 mph is " + num(Math.round(rpm / 50) * 50) + " rpm in top gear.");
            const fits = Math.abs(cur - match) < 1e-6, tyres = String(tire).replace(/\.0$/, "") + "\u2033 tires";
            const what = fits ? (cur === ax.stock ? "Factory gears, right for " : "Matched to ") + tyres + ". " + facts
              : cur > match ? "Deeper than " + tyres + " need: more punch and crawl, higher revs, less top speed. " + facts
              : "Tall for " + tyres + ": lazy off the line and on climbs. " + rat(match) + " is the match. " + facts;
            scale("Regear", what, ax.opts, cur, o => [rat(o), o === ax.stock ? "stock" : Math.abs(o - match) < 1e-6 ? "matched" : o > ax.stock ? "deeper" : "taller"], o => set("axle", o === ax.stock ? 0 : o), "fit-axle");
            // the matched ratio is ringed when it is not the one fitted, so it can be found at a glance
            if (!fits) { const k = fitBox.lastChild.querySelectorAll(".fit-key")[ax.opts.indexOf(match)]; if (k) k.classList.add("match"); } }
          const su = setupOf(r, ids);
          scale("Suspension", su.note, SETUPS.map(x => x.id), su.id, o => [SETUP_BY_ID[o].short, SETUP_BY_ID[o].tag], o => set("susp", o), "fit-susp"); } }
      // Engine: the rig's own, where its horsepower puts it among the swaps
      if (!r.pod) {
        const engs = engineChoices(r), cur = engs.find(e => e.id === (f.engine || "")) || engs.find(e => e.stock), was = !!r.ev;
        const what = cur.stock ? "Stock: " + cur.name : cur.name + ": " + cur.hp.toLocaleString("en-US") + " hp, " + cur.lbft.toLocaleString("en-US") + " lb-ft" + (cur.lay === "ev" ? (was ? "" : ". Electric now: no gears, instant torque, motor whine") : was ? ". It burns fuel now: gears, revs and an exhaust note" : "");
        scale("Engine", what, engs.map(e => e.id), cur.id, o => { const e = engs.find(x => x.id === o); return [e.stock ? "Stock" : e.short, e.hp.toLocaleString("en-US") + " hp"]; }, o => { set("engine", o); set("ind", 0); }, "fit-eng");      // a new engine comes with its own induction
        // Upgrades, under the engine: one stage at a time on whatever engine is in. Greyed out for electric motors.
        // Upgrades and induction, under the engine, on whatever engine is in. Each key shows the power the engine would
        // make with it, the rest of the build as it is. Greyed out for electric motors.
        { const ev = cur.lay === "ev", ids = this.build(), e2 = engineOf(r, ids), tn = e2.tune, T = TUNES[tn], s0 = e2.ind0, B = IND_BY_ID[e2.ind], num = n => n.toLocaleString("en-US");
          const hpWith = (pre, id) => engineOf(r, ids.filter(x => !String(x).startsWith(pre) && x !== "v8-swap").concat(id ? [id] : [])).hp;
          const off = () => { const keys = fitBox.lastChild.querySelector(".fit-keys"); keys.classList.add("off"); keys.setAttribute("aria-disabled", "true"); for (const k of keys.children) { k.disabled = true; k.setAttribute("aria-checked", "false"); } };
          const now = e2.hp ? num(e2.hp) + " hp and " + num(e2.lbft) + " lb-ft now. " : "";
          scale("Upgrades", ev ? "Not for electric motors." : tn ? T.name + ": " + now + T.note : "No engine upgrades. Each stage adds power and torque and changes the sound.",
            TUNES.map(t => t.n), tn, o => [TUNES[o].short, ev ? "" : o ? num(hpWith("tune-", "tune-" + o)) + " hp" : "as built"], o => set("tune", o), "fit-tune");
          if (ev) off();
          scale("Induction", ev ? "Not for electric motors." : e2.ind === s0 ? "As built: " + B.name.toLowerCase() + "." : B.name + ": " + now + B.note,
            INDUCTIONS.map(x => x.id), ev ? "" : e2.ind, o => [IND_BY_ID[o].short, ev ? "" : o === s0 ? "stock" : num(hpWith("ind-", "ind-" + o)) + " hp"], o => set("ind", o === s0 ? 0 : o), "fit-tune fit-ind");
          if (ev) off(); }
        fitBox.append(this.dyno(r));
      }
      // Tyre type, under the engine: what the tread is for, with the rig's own marked stock
      { const st = stockTread(r), cur = TREAD_BY_ID[f.tread] ? f.tread : st, t = TREAD_BY_ID[cur];
        scale("Tire type", (cur === st ? "Stock: " : "") + t.name + ". " + t.note, TREADS.map(x => x.id), cur, o => [TREAD_BY_ID[o].short, o === st ? "stock" : TREAD_BY_ID[o].name.split(" ")[0].toLowerCase()], o => set("tread", o === st ? "" : o), "fit-tread");
        fitBox.append(this.treadChart(t)); }
    };
    // Stock capability or the full off-road kit: one pick at the head of the gear, stock until you say otherwise. On stock the
    // rig drives with only the drivetrain controls the real one has, and the line under it says which stay and which go.
    const stockBox = el("div", "panel stock-row");
    const drawStock = () => {
      const r = RIG[this.save.rig], on = isStock(this.save), s = stockSummary(r, this.gearOf()); stockBox.innerHTML = ""; stockBox.hidden = alive(r); if (stockBox.hidden) return;      // no lockers and no 4 Low in a dinosaur
      const pick = el("div", "stock-pick"); pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Off-road controls");
      for (const [name, st] of [[STOCK_NAME, true], [KIT_NAME, false]]) { const b = btn(name, "key-small", () => { if (isStock(this.save) === st) return; this.save.stock = st; this.persist(); drawStock(); drawFit(); draw(); stockBox.querySelector('[aria-pressed="true"]').focus(); }); b.setAttribute("aria-pressed", on === st); pick.append(b); }
      stockBox.append(el("h3", null, "Off-road controls"), pick);
      stockBox.append(el("p", "sub", on || r.tracks ? r.name + ": " + s.has : "Every rig has every control: 2H, 4H and 4L, both lockers, sway bar disconnect, turn assist, trail control and terrain modes."));
      if (on && (s.keeps.length || s.loses.length)) stockBox.append(el("p", "sub stock-lost", (s.keeps.length ? "Keeps " + s.keeps.join(", ") + ". " : s.drive === "RWD" ? "Rear-wheel drive only. " : "") + (s.loses.length ? "No " + s.loses.join(", ") + "." : "")));
    };
    // Gear has a page of its own in the shop: this menu's cards (GEAR_IN), and above them the six slots, where a tap takes one off.
    // A card a computer's rig already carries is there too, whatever menu it is from.
    const kitHere = this._gearPlace(), carried = this.gearOf().slice(), order = [...GEAR_IN[kitHere], ...GEAR.map(g => g.id).filter(id => !GEAR_IN[kitHere].includes(id))];
    const gearBox = el("div", "gear-page"), gh = el("h3", null, { crawl: "Trail gear", race: "Racing gear", derby: "Demolition gear", heist: "Heist gear" }[kitHere]), gn = el("span", "sub"), gs = el("div", "gear-slots"), gg = el("div", "gear-grid"), none = el("p", "sub gear-none"), tally = el("i", "bay-n");
    { const head = el("div", "gear-head"); head.append(gh, gn); gn.setAttribute("aria-live", "polite"); gs.setAttribute("role", "group"); gs.setAttribute("aria-label", "Gear slots"); gearBox.append(head, gs, none, gg); }
    const art = g => { const d = el("div", "gear-art"), a = gearArt(g); d.style.backgroundImage = "url(" + a.sheet + ")"; d.style.backgroundPosition = a.x * 100 + "% " + a.y * 100 + "%"; return d; };
    // gear a rig comes with (rig.comes) shows as fitted, takes no slot and cannot be taken off
    const comes = id => (RIG[this.save.rig].comes || []).includes(id), slotted = () => this.gearOf().filter(g => !comes(g) && fitsRig(RIG[this.save.rig], g));
    const drawGear = () => {
      const r = RIG[this.save.rig], mine = this.gearOf(), on = slotted(); gn.textContent = on.length + " of " + GEAR_SLOTS + " slots"; tally.textContent = on.length || ""; tally.hidden = !on.length; let any = false;
      for (const c of gg.children) { const id = c.dataset.id, std = comes(id), has = std || mine.includes(id); c.hidden = !(fitsRig(r, id) && (std || GEAR_IN[kitHere].includes(id) || carried.includes(id))); if (!c.hidden) any = true; c.setAttribute("aria-pressed", has); c.classList.toggle("fitted", std); c.querySelector("small").textContent = (std ? "Comes with this rig. " : "") + GEAR_BY_ID[id].drive; }
      none.hidden = any; none.textContent = r.beast ? "Nothing to strap a card to. It goes as nature made it." : r.slinger ? "No cards here: everything " + (r.ranger ? "he" : r.name) + " needs is already worn." : "None of these cards fits " + called(r) + "."; gs.hidden = !any; gn.hidden = !any;
      gs.replaceChildren(...Array.from({ length: GEAR_SLOTS }, (_, k) => { const g = GEAR_BY_ID[on[k]], b = el("button", "gear-slot"); b.type = "button"; b.disabled = !g; if (g) { b.append(art(g)); b.dataset.id = g.id; b.title = b.ariaLabel = "Take off " + g.name; b.onclick = () => { swapCard(g.id); const k2 = gs.querySelector("button:not(:disabled)"); if (k2) k2.focus({ preventScroll: true }); }; } else b.ariaLabel = "Empty slot"; return b; }));
    };
    const swapCard = id => {
      if (comes(id)) { gn.textContent = GEAR_BY_ID[id].name + " comes with this rig."; return; } const mine = this.gearOf(), k = mine.indexOf(id);
      if (k >= 0) mine.splice(k, 1); else if (slotted().length < GEAR_SLOTS) mine.push(id); else { gn.textContent = "All " + GEAR_SLOTS + " slots are full. Take one off first."; gn.scrollIntoView({ block: "nearest" }); return; }
      this.persist(); drawGear(); drawFit(); draw(); drawStock(); if (view) view.bay("gear", k < 0 ? id : null);
    };
    for (const id of order) {
      const g = GEAR_BY_ID[id], c = el("button", "card-pick gear-pick"), d = el("div", "gear-say"); c.type = "button"; c.dataset.id = id; if (g.off) { c.disabled = true; c.classList.add("off"); }
      d.append(el("b", null, g.name), el("small", null, g.drive)); c.append(art(g), d); c.onclick = () => swapCard(id); gg.append(c);
    }
    // the convoy rig: a second rig the computer drives along with you
    const ch = el("h3", null, "Convoy rig"), cr = el("div", "convoy-pick"), sel = el("select");
    sel.setAttribute("aria-label", "Convoy rig"); sel.append(new Option("None: drive alone", ""));
    for (const t of TABS) { const g = el("optgroup"); g.label = t.name; for (const r of bestFirst(RIGS, mine, isStock(this.save))) if (r.tab === t.id) { const o = new Option(r.off ? r.name + " (not ready)" : r.name, r.id); o.disabled = !!r.off; g.append(o); } sel.append(g); } sel.value = this.save.convoy || "";
    sel.onchange = () => { this.save.convoy = sel.value; this.persist(); };
    // its own gear cards and mods: the same Garage, pointed at the convoy rig
    const setUp = btn("Gear and mods", "key-small", () => {
      const b = this.save.convoyBuild || (this.save.convoyBuild = { rig: this.save.convoy, gear: this.gearOf().slice(), fit: {}, stock: this.save.stock }); b.rig = this.save.convoy;
      this.garage(false, { build: b, title: "Convoy rig", note: "The rig the computer drives with you. Pick it, its gear cards, tires, lift and engine, then Done.", back: () => { this.save.convoy = b.rig; this.persist(); this.garage(onTrail, null, null, event, filter); this.garagePlace("shop"); cr2(); } }); this.menu.dataset.depth = event ? 4 : 3;
    });
    const cr2 = () => { const e = document.querySelector(".convoy-pick"); if (e) e.scrollIntoView({ block: "center" }); };      // back at the line it was set up from
    const cnote = el("small"), drawConvoy = () => { const b = this.save.convoyBuild, on = !!this.save.convoy; setUp.hidden = !on; cnote.textContent = !on ? "The computer drives it behind you, or ahead when you send it. A tow strap lets either rig pull the other." : b ? "Its setup: " + this.setupLine(Object.assign({}, b, { rig: this.save.convoy })) + "." : "It carries the same gear cards as you until you give it its own."; };
    sel.onchange = () => { this.save.convoy = sel.value; this.persist(); drawConvoy(); };
    cr.append(sel, setUp, cnote); drawConvoy();
    if (!edit && !this.seat) left.append(ch, cr);
    // one list: the numbers, tyres, lift, engine, gear and the convoy rig, scrolling in a sheet beside the rig in its bay, so
    // every change is seen as it is made; and at its foot the way on
    const foot = el("div", "garage-foot"); foot.append(onward());
    // the stops along the menu: each key goes to its part of the list, and the camera goes to the part of the rig in view
    const strip = el("nav", "bays"); strip.setAttribute("aria-label", "Parts of the garage"); detail.dataset.bay = "rig"; left.dataset.bay = "rig"; stockBox.dataset.bay = "engine"; gearBox.dataset.bay = "gear";
    const sheet = this.show(detail, fitBox, stockBox, left, gearBox, foot); sheet.classList.add("shop-sheet", "in-shop"); strip.classList.add("in-shop"); this.menu.classList.add("shop"); this.menu.dataset.depth = edit || onTrail || event ? 2 : 1; this.menu.prepend(pic, bar, lot, strip); if (view && view.coming) this.menu.classList.add("rode");
    let hold = 0; const stops = [["rig", "Stats"], ["tires", "Tires"], ["lift", "Suspension"], ["engine", "Engine"], ["gear", "Gear"]], stopOf = { axle: "lift", susp: "lift" }, part = id => [...sheet.querySelectorAll("[data-bay]")].find(e => (stopOf[e.dataset.bay] || e.dataset.bay) === id);
    const go2 = bay => { if (view) view.bay(bay); if (bay === at) return; at = bay; if (sheet.classList.contains("on-gear") !== (bay === "gear")) { sheet.classList.toggle("on-gear", bay === "gear"); sheet.scrollTop = 0; } for (const k of strip.children) k.setAttribute("aria-current", k.dataset.bay === (stopOf[bay] || bay) ? "true" : "false"); };
    for (const [id, name] of stops) { const k = el("button", "bay-key", name); k.type = "button"; k.dataset.bay = id; k.onclick = () => { hold = Date.now() + 1200; go2(id); if (id === "gear") { sheet.scrollTop = 0; return; } const to = part(id); if (to) sheet.scrollTo({ top: id === "rig" ? 0 : sheet.scrollTop + to.getBoundingClientRect().top - sheet.getBoundingClientRect().top - 10, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }; if (id === "gear") k.append(tally); strip.append(k); }
    // a tank, a walker, an animal or a hero has no tires or suspension to change: no key for what is not there (picking a rig draws the list anew)
    const here = () => { for (const k of strip.children) { k.hidden = !part(k.dataset.bay); if (k.dataset.bay === "engine") { const n = alive(RIG[this.save.rig]) ? "Body" : "Engine"; if (k.textContent !== n) k.textContent = n; } } }; here(); new MutationObserver(here).observe(fitBox, { childList: true });
    // scrolled by hand: the part whose heading was last to pass a third of the way down the sheet
    let due = 0; sheet.addEventListener("scroll", () => { if (due) return; due = requestAnimationFrame(() => { due = 0; if (Date.now() < hold || at === "gear") return; const b = sheet.getBoundingClientRect(), line = sheet.scrollTop + b.height > sheet.scrollHeight - 4 ? b.bottom : b.top + b.height * 0.34; let now = "rig"; for (const e of sheet.querySelectorAll("[data-bay]")) if (e !== gearBox && e.getBoundingClientRect().top <= line) now = e.dataset.bay; if (at !== "lot") go2(now); }); }, { passive: true });
    for (const ev of ["wheel", "touchmove"]) sheet.addEventListener(ev, () => { hold = 0; }, { passive: true });      // a hand on the list takes over at once
    // a part picked, or reached with a controller, is the part to look at, wherever the list stands (seen on the way down, as picking one draws its row again)
    const near = e => { const b = e.target.closest && e.target.closest("[data-bay]"); if (b && sheet.contains(b)) { hold = Date.now() + 700; go2(b.dataset.bay); } };
    sheet.addEventListener("click", near, true); sheet.addEventListener("focusin", e => { if (document.body.classList.contains("pad") || e.target.matches(":focus-visible")) near(e); });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!sheet.isConnected) return ro.disconnect(); room = null; }); ro.observe(this.menu); ro.observe(info); ro.observe(rail); ro.observe(bar); }
    // out front or in the shop. The camera and the rig go with it (garage-view.js)
    const place = where => { const inside = where !== "lot"; at = inside ? "" : "lot"; this.menu.classList.toggle("at-shop", inside); this.menu.classList.toggle("at-lot", !inside); if (inside) bar.append(quick); else quick.remove(); room = null; if (inside) { sheet.scrollTop = 0; go2(where === "gear" ? "gear" : "rig"); } else { if (view) view.bay("lot"); arrange(); const c = cards.find(c => c.dataset.id === this.save.rig && !c.hidden); if (c) c.scrollIntoView({ block: "nearest", inline: "center" }); }
      title.textContent = inside ? RIG[this.save.rig].name : titleText; if (document.body.classList.contains("pad")) { const f = inside ? where === "gear" ? strip.lastChild : strip.firstChild : cards.find(c => c.dataset.id === this.save.rig && !c.hidden) || acts.firstChild; if (f) f.focus({ preventScroll: true }); } };
    place("lot"); draw(); drawFit(); drawGear(); drawStock(); this.garagePlace = place;
  }

  // The engine's dyno sheet for the build as it stands: torque and horsepower against revs, from the same curve the
  // driving model pulls with (powertrain.js), with both peaks marked.
  // How the chosen tyre type grips each ground, as bars against an all-terrain (the tick at 100%).
  treadChart(t) {
    const box = el("div", "tread-chart"); box.setAttribute("role", "img");
    const rows = [["Pavement", t.pave / 0.8], ["Dirt", t.g[0]], ["Gravel", t.g[6]], ["Rock", t.g[1]], ["Sand", t.g[2]], ["Mud", t.g[3]], ["Snow", t.g[4]]];
    box.setAttribute("aria-label", t.name + " grip against an all-terrain: " + rows.map(([n, k]) => n + " " + Math.round(k * 100) + "%").join(", "));
    for (const [n, k] of rows) { const r = el("div", "tread-row"), bar = el("div", "tread-bar"), fill = el("i"); fill.style.width = Math.min(100, k / 2 * 100).toFixed(1) + "%"; fill.className = k > 1.04 ? "up" : k < 0.96 ? "down" : ""; bar.append(fill); r.append(el("span", null, n), bar, el("b", null, Math.round(k * 100) + "%")); box.append(r); }
    return box;
  }

  dyno(r) {
    const e = engineOf(r, this.build()), c = curveOf(e), st = rigStats(r, this.build()), box = boxOf(r, e), W = 320, H = 150, L = 8, R = 8, T = 6, B = 18, wrap = el("div", "dyno");
    const n = x => Math.round(x).toLocaleString("en-US");
    if (c.ev) { wrap.append(el("div", "sub", "Electric: all " + n(st.lbft) + " lb-ft from a standstill, then a steady " + n(st.hp) + " hp. One gear, no curve to climb.")); return wrap; }
    const x0 = e.idle / e.red, X = x => L + (x - x0) / (1 - x0) * (W - L - R), pk = Math.max(st.hp, st.lbft), top = pk > 1500 ? 2000 : pk > 1000 ? 1500 : 1000,      // (2,000 only for the few builds past 1,500: a boosted swap with every stage)
      Y = v => H - B - v / top * (H - T - B);
    const line = f => { let d = ""; for (let i = 0; i <= 60; i++) { const x = x0 + (1 - x0) * i / 60; d += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(f(x)).toFixed(1); } return d; };
    const dot = (x, v, cls) => '<circle class="' + cls + '" cx="' + X(x).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.2"/>';
    const ticks = [0, 0.25, 0.5, 0.75, 1].map(k => { const rpm = e.idle + (e.red - e.idle) * k, x = X(x0 + (1 - x0) * k); return '<line class="g" x1="' + x.toFixed(1) + '" y1="' + T + '" x2="' + x.toFixed(1) + '" y2="' + (H - B) + '"/><text x="' + x.toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (k === 0 ? "start" : k === 1 ? "end" : "middle") + '">' + (rpm >= 10000 ? (rpm / 1000).toFixed(0) + "k" : n(Math.round(rpm / 100) * 100)) + "</text>"; }).join("");
    // One scale for every engine (Matt: "have it as 1,000, and then for anything above 1,000, it expands to 1,500"), so a
    // 100 hp engine sits low on the chart and a 900 hp one near the top. The same numbers count hp and lb-ft.
    const rows = (top > 1500 ? [500, 1000, 1500, 2000] : top > 1000 ? [500, 1000, 1500] : [250, 500, 750, 1000]).map(v => '<line class="g" x1="' + L + '" y1="' + Y(v).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(v).toFixed(1) + '"/><text class="yl" x="' + (L + 2) + '" y="' + (Y(v) + 9).toFixed(1) + '">' + n(v) + "</text>").join("");
    const svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Torque and horsepower against engine speed, on a scale to ' + n(top) + '">' + ticks + rows +
      '<path class="tq" d="' + line(x => c.tn(x) * st.lbft) + '"/><path class="hp" d="' + line(x => c.pn(x) * st.hp) + '"/>' + dot(c.xT, st.lbft, "tq") + dot(c.xP, st.hp, "hp") + "</svg>";
    const key = el("div", "dyno-key"); key.innerHTML = '<span class="hp"><i></i>' + n(st.hp) + " hp at " + n(Math.round(c.xP * e.red / 100) * 100) + ' rpm</span><span class="tq"><i></i>' + n(st.lbft) + " lb-ft at " + n(Math.round(c.xT * e.red / 100) * 100) + " rpm</span>";
    const pic = el("div"); pic.innerHTML = svg;
    const names = { auto: "automatic", manual: "manual", dct: "twin-clutch", seq: "race sequential" };
    wrap.append(key, pic.firstChild, el("div", "sub", box.n + "-speed " + (names[box.kind] || "") + ". The rig pulls with this curve: hardest near the power peak, and each change up drops the revs back down it."));
    return wrap;
  }

  // Change rig or gear without leaving the trail: the run holds still behind the Garage, then carries on in the new build.
  swap() {
    const g = this.game; if (!g || g.done || g.busy > 0 || this._swap) return;
    // (it can be another than the one you chose last: a rally stage's car, or the drive a link or a reload opened. The Garage shows the one under you)
    const usual = this.save.rig; g.paused = true; this.sound.update(g.veh, true); this.save.rig = g.rig.id;
    this._swap = { usual, rig: this.save.rig, gear: this.build().join(), convoy: (this.save.convoy || "") + "|" + (this.convoyGear() || []).join() };
    this.hudEl.hidden = true; this.garage(true);
  }
  async swapDone() {
    this._editOff();
    const g = this.game, was = this._swap; if (!g || !was || this._swapBusy) return;
    const same = was.rig === this.save.rig && was.gear === this.build().join() && (this.net || was.convoy === (this.save.convoy || "") + "|" + (this.convoyGear() || []).join());
    if (same) { this.save.rig = was.usual; this.persist(); this._swap = null; this.menu.hidden = true; this.menu.innerHTML = ""; this.hudEl.hidden = false; g.paused = false; g.last = performance.now(); return; }
    this._swapBusy = true;
    try {
      const n = this.net, leg = n ? n.leg : 0;
      // in a room the seat is taken again with the new rig, so everyone else's game swaps the model
      if (n && n.code) { try { await n._seat("join", { code: n.code, revive: true, trail: n.trail }, this._me()); } catch (e) { this.openSheet(el("h2", null, "Couldn't change rig"), el("p", "sub", String(e.message || e)), btn("OK", "key-amber", () => this.closeSheet())); return; } }
      if (this.game !== g || this._loading || (n && n.leg !== leg) || !this._swap) return;      // the room moved on meanwhile, or a race began: that has put the Garage away
      const snap = g.snapshot(); this._swap = null;
      await this.drive(g.trailId, n ? undefined : this.save.rig);      // (named, so a rally stage does not ask again which car)
      if (this.game && this.game !== g && !(n && n.leg !== leg)) { this.game.resume(snap); const r = this.game.rig; this.game.hud.say("Now " + aboard(r) + ". Your progress is kept" + (this.game.skipped && !snap.skipped ? "; with two builds in one run the time will not count as a record." : "."), 6); }
    } finally { this._swapBusy = false; }
  }

  // ---------------------------------------------------------------- the next trail, for everyone in the room or on this screen
  // The key for it (or who picks) in the pause menu and on the result sheets. It is drawn again when the host changes.
  _nextRow(main) {
    const row = el("div", "row next-row"), n = this.net, draw = () => { row.innerHTML = ""; if (n.isHost) { const b = btn("Next trail", main ? "key-amber" : "", () => this.pickNext()); b.title = this.seat && n.local ? "Pick another trail: both of you go there" : "Pick another trail: everyone in the room goes there, and voice chat stays on"; row.append(b); } else row.append(el("p", "sub", (n.hostName || "The host") + " picks the next trail, and you go there with everyone.")); };
    this._nextDraw = draw; draw(); return row;
  }
  _hostNew() {
    clearTimeout(this._hostT); this._hostT = setTimeout(() => { const n = this.net, on = !!(n && n.isHost), g = this.game; if (on && this._wasHost === false && g && g.net === n && !n.local) g.hud.say("You are the host now: Next trail, in the menu, takes everyone there.", 6); this._wasHost = on; }, 700);      // (a change of rig hands it over and back at once)
    if (this._nextDraw) this._nextDraw(); if (this._picking && !this.net.isHost) this.pickDone(); }
  // The list of trails over the drive, which waits. Back returns to the sheet it was opened from.
  pickNext() {
    const g = this.game; if (!g || !this.net || this._picking) return; if (!g.paused && !g.done) g.paused = true;
    this._picking = { state: g.world.meta.state }; this.sheet.hidden = true; this.hudEl.hidden = true; this.trails();
  }
  pickDone() { if (!this._picking) return; this._picking = null; this.menu.hidden = true; this.menu.innerHTML = ""; this.hudEl.hidden = false; if (this.sheet.firstChild) { this.sheet.hidden = false; const b = this.sheet.querySelector("button"); if (b) b.focus(); } else if (this.game && this.game.paused) this.paused(true); }
  async goNext(id) { if (this._going) return; this._going = true; try { await this.net.move(id); } catch (e) { this.padUI.say(String(e.message || e)); } finally { this._going = false; } }
  // Whatever menu is over the drive goes, and the drive runs.
  clearDrive() {
    this._editOff(); this._swap = this._picking = null; this.closeSheet(); this.menu.hidden = true; this.menu.innerHTML = ""; this.hudEl.hidden = false; releaseAll();
    const g = this.game; if (g) { g.paused = false; g.last = performance.now(); }
  }
  // The room has moved. Everyone keeps their seat and their link, so voice chat goes on through the loading.
  async moved(n) {
    if (this.net !== n || this._loading || this._shut) return;      // (still loading the last one: drive looks again when it is in)
    const t = placeIn(this.catalog, n.trail);
    if (!t) { this.clearDrive(); this.quit(); return this.openSheet(el("h2", null, "The room has moved on"), el("p", "sub", "Your friends are on a trail this copy of the game does not have. Reload the page to get the newest one."), btn("OK", "key-amber", () => this.closeSheet())); }
    // a rig being picked in the Garage at that moment comes along
    // and on a map of another menu, that menu's gear cards go on
    const to = placeFor(n.trail), kit = this.game && n.info && placeFor(this.game.trailId) !== to && this.build(null, to).join() !== (n.info.gear || []).join(); if (kit && n.local) n.info = this._me(n.trail);
    const sw = this._swap && !this._swapBusy && (this._swap.rig !== this.save.rig || this._swap.gear !== this.build().join()) || kit && !n.local; this.clearDrive();
    if (sw) { const leg = n.leg; try { await n._seat("join", { code: n.code, revive: true, trail: n.trail }, this._me(n.trail)); } catch (e) { this.padUI.say(String(e.message || e)); } if (this.net !== n || n.leg !== leg || this._loading) return; }
    return this.drive(n.trail, null, null, n, true);
  }

  how() {
    const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => this.home()), el("h2", null, "How to drive"));
    const g = el("div", "how");
    [["Drive", "W A S D or the arrow keys; Space is the handbrake. Off the pavement, and in a fast paved bend, the gas builds while you hold its key. Hold the brake at a stop to reverse. On a phone, steer with the pad on the left and use the pedals on the right. The gas is a real pedal: a plain press holds about 5 mph in low range and 10 mph in high range, sliding your thumb forward adds throttle, and sliding back eases you down to that pace again. On a keyboard, hold Shift for the base pace. A gamepad works too. The walker has no pedals: its left stick walks it any way you push it and its right stick aims; on a keyboard W A S D walks and the arrow keys aim. The helicopter is the same with Up and Down beside the right stick (the triggers on a controller, E and Q on a keyboard): the left stick flies it any way you push it, the right one turns it and aims, and with everything let go it hovers."],
      ["Transfer case", "2H drives the rear wheels. 4H drives all four. 4L is low range: walking pace, with two to three times the pulling force and strong engine braking downhill. Stop to shift in or out of 4L."],
      ["Lockers", "An open axle can only pull as hard as its tyre with the least grip. Lift a wheel and that axle is done. A locker makes both wheels turn together, so the one on the ground keeps pulling. Locked axles fight you in turns."],
      ["Trail control", "Called Crawl Control on the Toyotas and the Lexus. In low range it holds a walking pace with your feet off the pedals, up hill and down, and brakes any wheel that slips so the others can pull. Tap the dial for on and off and slide across it for low, medium or high (1.5, 3 or 5 mph). Good for rock gardens and for working a dug-in rig out of sand."],
      ["Obstacles", "Every trail has a handful of named obstacles, about a mile apart, with easier driving between them. The bar at the top shows each one, the next one's name and how far off it is. Each is rated 1 to 5 for difficulty, shown as diamonds beside its name. The hardest ones have an easier line down one side, marked by a sign; taking it gets you through but does not count as conquered. Get past the obstacle itself without being put back on the trail and it is ticked off as conquered. The winch, boards and shovel all count as fair."],
      ["Sway bar", "Disconnected, the front axle can droop and stuff further, which keeps tyres on the ground over ledges. It reconnects by itself above 45 mph."],
      ["Turn assist", "For very tight turns. With both lockers open, in 4H or 4L and under 12 mph, turning to full lock brakes the inside rear wheel, so the rig pivots round it instead of pushing wide."],
      ["Tire pressure", "Lower pressure means a longer footprint: more grip on rock and far less digging in sand, mud and snow."],
      ["Terrain mode", "Matches throttle and traction control to the ground. The right mode sends more drive across an open axle, and in mud, sand and snow it holds the wheelspin so full throttle does not dig a hole."],
      ["Recovery", "Dug in? Lay traction boards or dig. Out of grip on a climb? Press Winch, then tap the spot to hook it to, ahead or behind, inside the ring (100 feet of rope on the winch, 150 with the extension, which goes on by itself when it is needed; doubled with 2x line, half that). While you pick, drag the ground to look around, pinch to zoom and twist two fingers to turn. It takes up line while you give it throttle, or press Pull in and it pulls on its own. Rolled it? Back to trail sets the rig upright for 30 seconds."],
      ["Night", "Night, in the pause menu (or 0 on a keyboard), turns the trail to night, and Off brings the day back. It never gets dark by itself. Every rig has headlights; the Trail Lights gear card adds a roof light bar, ditch lights and rock lights that show far more of the trail."],
      ["Recovery jobs", "A game mode from the home screen. A few rigs are stuck beside the trail and the bar at the top shows where. Pull up within 40 feet and press Strap, then drive away gently until the strap is tight and pull the rig out of its hole. Low range and lockers give you the pull; a gentle run at the strap helps when grip runs out. With the Winch card, press Winch and tap the stuck rig instead, then hold your brake while it reels in. You score more for a quick job, for a first hook-up that works, and for pulling out a rig heavier than yours. Skip sets you down beside the next one."],
      ["Police chase", "In the racing menu: pick Salt Lake City or Boston, how sharp the police are, and any rig. Drive to the gold and stop inside the ring while it is loaded. Then lose the police: out of their sight a bar starts to fill, faster if you stand still, and when it is full you are away with the gold. There are more bars about the city, and each one you stop for makes them angrier: first patrol cars, then roadblocks, spike strips, heavy SUVs and a helicopter that has to go home for fuel. Spikes flatten your tires for a while. Stand still with them round you and you are busted. Back to street puts you on your wheels on the nearest street, and they do not wait."],
      ["Race", "In the racing menu. Pick how many computer opponents, who they are, what each drives and how it is set up (rig, tires, lift, engine and gear cards), and how good they all are: Easy, Medium or Hard. The drivers have habits: some block, some dive in late on the brakes, some crack if you sit on their bumper, and one you wreck will remember it in the next race. Everyone lines up at the trailhead, you in the middle of a big field; three lights, then go. The clock box shows your place and the coloured dots on the bar are the others. First through the finish gate wins. The computer's rigs drive every foot of it and cannot skip. You keep all your keys, but a skip ahead means the result is not counted, and Back to trail costs only the ground you lose" + (RESET_HOLD ? " and " + RESET_HOLD + " seconds standing still" : "") + "; a third one at the same spot sets you down past it and holds you 25 seconds. With friends, online or on a split screen, the Race key asks everyone first; the lights start when all are ready."],
      ["Arenas and ways to win", "There are twelve arenas, from the plain pit to a frozen lake that breaks up, a rooftop and a carrier deck with open edges, a volcano, a coliseum and a flooded quarry. Each can be played four ways. Last rig running is the classic. King of the hill: have the most rigs in the ring in the middle, first to 30 seconds. Capture the flag: Red against Blue, bring theirs to your base while yours is at home, first to three. Waves of rivals: you, and any friends, against one tougher wave after another. In the hill and the flag a wrecked rig is back after a few seconds. The classes (small cars, trucks, armed, giants) are short cuts: any rig goes in any demolition, yours and theirs."],
      ["Demolition derby", "A game mode from the home screen. One to five computer opponents, and the last rig running wins, unless you pick another way to win. The picture at the top is your rig from above: each side, each tire and the engine go from green to red as they are beaten in. A side soaks up hits until it is flat, and then what is behind it fails: the engine and radiator in front, the gearbox behind, the steering at the front wheels. Hit with your tail to save your engine, aim at the other rig's engine and wheels, and do not sit still: a rig that hits nobody for most of a minute is counted out. Weapons need a few seconds between uses. On your roof, Flip upright or a short wait puts you back on your wheels. A Tumbler that breaks is not out yet: the Batpod launches by itself, or whenever you press Eject Batpod. It has the light guns only and takes far less, and when it breaks its rider comes off, unhurt, and that rig is out."],
      ["Teams", "Any demolition can be Red against Blue, in the derby or right on a trail, with friends, with computers or both. Under Teams pick Even to share everyone out, Together for all the people against the computers, or Custom, then tap a name to move it to the other side: any split goes, as long as each side has a rig. Teammates can shove each other but do no damage, their names have your colour, and the computers on your side leave you alone. The last team with a rig running wins, and everyone on it has won, wrecked or not."],
      ["Demolition right here", "On any trail, city or track. Alone: open the menu and pick Demolition here, against one to four computers. In a room or on a split screen: press Demolition, add computers or teams if you like, and everyone is asked. Those who are in are set down facing each other, damage and weapons are on for all of them, and the last rig running wins. The amber ring is a wall: nobody is let out until one rig, or one team, is left. Back to trail sets you upright, or back on a clear spot, at a small cost. When it is over the rigs are whole, everyone is back where they were on the trail, and each driver's own Damage setting is as it was. Kid controls sit it out."],
      ["Damage and repairs", "Off until you turn on Damage in Settings or in the pause menu. Then crashes, rocks, hard landings and weapons break things on every trail, city and track, on the computer's rigs too. A tire goes flat, a wheel comes off, the steering bends, the radiator leaks, the gearbox slips, the engine dies. To fix it, stop and hold Repair (8 on a keyboard; on a controller pick it from the rig wheel). You get out and work through it, the worst first and the body panels last, and you are told when it can be driven again. Let go early and the rest stays broken. The Zip Ties card makes repairs twice as fast. Damage stays with you until you repair it: Back to trail, Retry, Skip and new gear cards do not mend the rig. Another rig, a new drive or turning Damage off starts whole. The demolition derby always has damage, and Kid controls never do."],
      ["Friends together", "Regroup brings everyone to the rig in front; when you are all together the same key takes everyone to the next obstacle. Next trail, in the pause menu and at the finish, takes the whole room to another trail: the host picks, and on a split screen either of you."],
      ["Convoy", "Pick a convoy rig on the rig screen and the computer drives it behind you. Gear and mods beside it gives it its own gear cards, tires, lift and engine. The Convoy key sends it ahead or calls it back. With both rigs stopped within 40 feet, the Strap key joins them: the rig in front pulls the one behind, so get in front to pull it out, or send it ahead to pull you."]
    ].forEach(([t, p]) => { const c = el("div", "panel"); c.append(el("h3", null, t), el("p", null, p)); g.append(c); });
    const cr = el("p", "credits"); cr.innerHTML = "Trail lines © OpenStreetMap contributors, via Overture Maps (ODbL). Elevation: USGS 3D Elevation Program lidar and Mapzen terrain tiles on AWS. Antarctica: Reference Elevation Model of Antarctica, Polar Geospatial Center (CC BY 4.0). Ground colour: Copernicus Sentinel-2. Paper map: Natural Earth. The ground is the surveyed ground: nothing is added to it. Rock scrapes and hits: <a href=\"sounds/CREDITS.txt\" target=\"_blank\" rel=\"noopener\">recordings</a> by Halleck (freesound.org, <a href=\"https://creativecommons.org/licenses/by-sa/3.0/\" target=\"_blank\" rel=\"noopener\">CC BY-SA 3.0</a>, changed) and by sagetyrtle and AntumDeluge (CC0). Guns: shots recorded by Tabasco and others (CC0, same list).";
    this.show(bar, g, cr);
  }

  // ---------------------------------------------------------------- sheets
  openSheet(...nodes) { releaseAll(); this.sheet.hidden = false; this.sheet.innerHTML = ""; const b = el("div", "panel sheet-box"); b.append(...nodes); this.sheet.append(b); this._shutKey(b); this.sheetAt = performance.now(); const f = b.querySelector("button"); if (f) f.focus(); return b; }
  // A sheet too long for the screen can be left from anywhere in it: a key in its corner does what its own Close, Done or Resume does.
  // (last in the page and first to the eye, so the focus still starts on the sheet's own first key)
  _shutKey(b) {
    const own = () => [...b.querySelectorAll("button")].filter(k => k !== x && !k.closest("[data-set]")).find(k => /^(close|done|cancel|back|resume|ok|not now)$/i.test(k.textContent.trim())), x = btn("\u2715", "sheet-x", () => { const k = own(); if (k) k.click(); });
    x.setAttribute("aria-label", "Close"); x.hidden = true; b.append(x); if (!window.ResizeObserver) return;
    const look = () => { const on = b.scrollHeight > b.clientHeight + 24 && !!own(); x.hidden = !on; b.classList.toggle("long", on); }; look(); const ro = new ResizeObserver(() => { if (!b.isConnected) return ro.disconnect(); look(); }); ro.observe(b);
  }
  closeSheet() { this.sheet.hidden = true; this.sheet.innerHTML = ""; }
  settingsRows(onChange) {
    // Five groups, and a row of keys at the top that goes to each (it stays in sight while the list moves)
    const parts = { Driving: [], Picture: [], Help: [], Sound: [], Controls: [] }; let rows = parts.Driving; const say = t => rows.push(el("p", "sub kid-note", t));
    const opt = (label, key, opts) => { if (this.seat && ["quality", "time", "weather", "touchSteer"].includes(key)) return; const r = el("div", "row"); r.dataset.set = key; r.append(el("span", "lab", label)); opts.forEach(([v, n]) => { const b = btn(n, "key-small", () => { this.settings[key] = v; if (key === "units") setUnits(v); if (key === "quality") delete this.settings.lowFor; this.persist(); this._fitKey = ""; this.sound.setOn(this.settings.sound); this.input.feel = this.settings.touchSteer; [...r.querySelectorAll("button")].forEach(x => x.setAttribute("aria-pressed", x === b)); if (onChange) onChange(key); }); b.setAttribute("aria-pressed", this.settings[key] === v); r.append(b); }); rows.push(r); };
    // Kid controls (js/kid.js): the first line, so a grown-up finds the way out of it as well as in. How it steers is only asked while it is on.
    opt("Kid controls", "kid", [[false, "Off"], [true, "On"]]);
    { const note = el("p", "sub kid-note"), lab = () => { const on = this.settings.kid; note.textContent = on ? this.settings.kidSteer === "tilt" ? "Turn the phone or tablet like a steering wheel. Touching a side steers too." : "Touch the left or right side of the screen to steer." + (this.padUI && this.padUI.pads.connected ? " On a controller, either stick steers." : "") : "For small children: it " + (this.game && !this.game.done && alive(this.game.rig) ? "goes by" : "drives") + " itself at about 10 mph, stays on the trail and gets itself unstuck."; if (this._kidRow) this._kidRow.hidden = !on; };
      this._kidRow = null; if (tilt.can()) { opt("Kid steering", "kidSteer", [["sides", "Touch a side"], ["tilt", "Tilt"]]); this._kidRow = rows[rows.length - 1]; }
      rows.push(note); lab();
      const was = onChange; onChange = k => {
        if (k === "kid" || k === "kidSteer") { if (this.settings.kid && this.settings.kidSteer === "tilt") tilt.ask().then(ok => { if (!ok && this.settings.kidSteer === "tilt") { this.settings.kidSteer = "sides"; this.persist(); lab(); note.textContent = "This device did not allow tilt, so touch the left or right side to steer."; if (this._kidRow) this._kidRow.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", i === 0)); } }); else tilt.stop(); lab(); if (this.game && !this.game.done) this.game.setKid(this.settings.kid); }
        if (was) was(k); }; }
    // Traction and launch control: how the rig drives, kept between runs and rigs. In a drive they act at once.
    const g = this.game, pick = (label, key, opts, now, set) => { const r = el("div", "row"); r.dataset.set = key; r.append(el("span", "lab", label)); opts.forEach(([v, n]) => { const b = btn(n, "key-small", () => { set(v); [...r.querySelectorAll("button")].forEach(x => x.setAttribute("aria-pressed", x === b)); }); b.setAttribute("aria-pressed", now === v); r.append(b); }); rows.push(r); };
    const aids = () => { this.persist(); if (g && !g.done) g.useAids(); };
    const one = g && !g.done && alive(g.rig);      // in a drive as somebody with no wheels: no question that is only about a car
    if (!one) {
    pick("Traction control", "aids", AID_MODES.map((m, i) => [i, m.name]), Math.max(0, Math.min(2, this.settings.aids | 0)), v => { this.settings.aids = v; aids(); tip(); });
    const tcNote = el("p", "sub kid-note"), tip = () => { tcNote.textContent = AID_MODES[Math.max(0, Math.min(2, this.settings.aids | 0))].tip; }; tip(); rows.push(tcNote);
    pick("Launch control", "launch", [[true, "On"], [false, "Off"]], !this.settings.launchOff, v => { this.settings.launchOff = !v; aids(); });
    say("For fast starts: hold the brake and the gas, then let go of the brake.");
    opt("Braking line", "brakeLine", [[true, "On"], [false, "Off"]]);      // the line on the road turns red where the rig is too fast for the bend
    opt("Brake help", "brakeHelp", [[false, "Off"], [true, "On"]]);
    say("Both are for paved roads. The line turns red where you are too fast for the bend, and the help slows the rig for it.");
    }
    opt("Damage", "damage", [[false, "Off"], [true, "On"]]);
    { const note = el("p", "sub kid-note"); note.textContent = one ? aboutHurt(g.rig) : "Crashes, rocks, hard landings and weapons break things, on every trail, city and track: tires, wheels, steering, radiator, gearbox, engine and body panels. Stop and hold Repair to get out and fix it, the worst first. Damage stays until you repair it, also after Back to trail or a skip. The derby always has damage, and Kid controls never do."; rows.push(note); }
    opt("Speed", "units", [["mi", "mph"], ["km", "km/h"]]);
    rows = parts.Picture;
    opt("Graphics", "quality", graphicsFor(phoneLevels(this.params))); { const r = rows[rows.length - 1]; if (!this.seat && !highOpen(this.params)) { r.lastChild.disabled = true; r.append(el("span", "sub", HIGH_NOTE)); }
      if (this.calmed && this.settings.quality === "medium") rows.push(el("p", "sub kid-note", CALMED));
      if (this.game && !this.game.done && !this.seat) rows.push(el("p", "sub kid-note", this.game.canRedraw ? "A change loads the trail again, with you right where you are." : "A change shows on your next drive: this one can't stop to load it."));
      const chip = !this.seat && !matchMedia("(pointer: coarse)").matches && this.renderer ? chipOf(this.renderer.getContext()) : null;
      if (chip) { const c = el("div", "row"); c.append(el("span", "lab", "Graphics chip"), el("span", null, chip.name)); if (chip.weak && !(window.rigHeroApp && window.rigHeroApp.chips < 2)) c.append(el("span", "sub", window.rigHeroApp ? WEAK_NOTE.replace("your browser", "Rig Hero").replace("every browser window and start it", "the game and open it") : WEAK_NOTE)); rows.push(c); 
        const o = el("div", "row"), s = this._shell(); o.append(el("span", "lab", "Opened in"), el("span", null, s.text)); if (s.app) o.append(el("span", "sub", "The installed app runs inside " + (s.name || "your browser") + ", with the same graphics chip and settings. Close the game's browser tab while you play in the app.")); rows.push(o); }
      // how it has been running, so a device trying High out can be told apart from one that is struggling (phones too)
      const g = this.game; if (!this.seat && this.renderer && highOpen(this.params)) { const c = el("div", "row"), n = this.renderer.domElement, P = g && g.pace;
        c.append(el("span", "lab", "Frame rate"), el("span", null, P ? Math.round(P.fps) + " a second at " + n.width + " x " + n.height : "Drive first"), el("span", "sub", P ? "Measured while you were last driving. Sharpness is at " + Math.round(P.scale * 100) + "%" + (P.quality === "high" ? ", extra effects at " + P.rich + " of 3" : "") + ". Both come down by themselves when a device can't keep up." : "Open Settings from the pause menu after a minute of driving.")); rows.push(c); } }
    opt("Time of day", "time", [["trail", "Trail default"], ["morning", "Morning"], ["noon", "Noon"], ["golden", "Golden hour"], ["dusk", "Dusk"]]);
    // night is something the driver switches on, never something that happens by itself; the arena picks its own hour
    if (g && !g.done && !g.arena && !g.hunted) pick("Night", "night", [[false, "Off"], [true, "On"]], !!g.night.on, v => g.setNight(v));
    opt("Weather", "weather", [["clear", "Clear"], ["overcast", "Overcast"], ["rain", "Rain"], ["snow", "Snow"]]);
    rows = parts.Help;
    opt("Co-driver", "coDriver", [["voice", "Voice"], ["notes", "Notes only"], ["off", "Off"]]);
    say("On the rally stage, calls out the bends before you reach them.");
    opt("Trail score", "score", [[false, "Off"], [true, "On"]]);
    { const note = el("p", "sub kid-note"); note.textContent = one ? "Each named obstacle is scored out of 10 as you clear it, with a total at the end. Touching with anything but the feet costs points, and so do falls and retries." : "Each named obstacle is scored out of 10 as you clear it, with a total at the end. Touching with anything but the tires costs points, and so do rollovers, retries, the winch, traction boards and a strap pull. Bonus points: lockers off or smaller tires where the obstacle calls for more, and nothing added to the rig. Gear it came with does not count as added, and tire pressure, terrain modes, 4L and the sway bar are always free to use."; rows.push(note); }
    opt("Tips", "tips", [[true, "On"], [false, "Off"]]);
    opt("Announcements", "news", [[true, "On"], [false, "Off"]]);
    { const note = el("p", "sub kid-note"); note.textContent = "Tips say how to drive an obstacle and what to try when you are stuck. Announcements are place and obstacle names, what you conquered and what other drivers are doing. Answers to a key you press, start signals, your times and connection problems always show."; rows.push(note); }
    rows = parts.Sound;
    opt("Sound", "sound", [[true, "On"], [false, "Off"]]);
    if (!this.seat) opt("Birds, wind, city", "ambience", [["on", "On"], ["quiet", "Quiet"], ["off", "Off"]]);      // birds, wind, traffic: js/ambience.js
    if (!this.seat) opt("Menu music", "music", [["on", "On"], ["quiet", "Quiet"], ["off", "Off"]]);
    rows = parts.Controls;
    opt("Touch steering", "touchSteer", [["calm", "Calm"], ["normal", "Normal"], ["quick", "Quick"]]);
    if (Feel.can() && matchMedia("(pointer: coarse)").matches) opt("Vibration", "vibrate", [[true, "On"], [false, "Off"]]);
    { const r = el("div", "row"), p = this.padUI.pads; r.append(el("span", "lab", "Controller"), btn(p.connected ? "Feel and buttons" : "Set up", "key-small", () => this.padUI.sheet())); rows.push(r); }
    rows = parts.Picture;
    // Full screen: a key where the browser can do it; where it cannot (Safari on an iPhone), how to get it from the home screen
    if (!full.app()) {
      if (full.can()) { const r = el("div", "row"), b = btn(full.on() ? "On" : "Off", "key-small", () => { full.toggle(); setTimeout(() => { b.textContent = full.on() ? "On" : "Off"; b.setAttribute("aria-pressed", full.on()); }, 300); }); b.setAttribute("aria-pressed", full.on()); r.append(el("span", "lab", "Full screen"), b); rows.push(r); }
      else if (!window.RH_STANDALONE && matchMedia("(pointer: coarse)").matches) { const r = el("div", "row"); r.append(el("span", "lab", "Full screen"), el("span", "sub", "In Safari tap Share, then Add to Home Screen. Opened from there, the game fills the screen with no browser bars.")); rows.push(r); }
    }
    { const log = this.seat ? [] : Box.log(); if (log.length) {      // (js/black-box.js)
      const all = log.map(boxLine).reverse(), r = el("div", "row"); r.append(el("span", "lab", "Closed by itself"), btn("Copy", "key-small", e => { const k = e.currentTarget; Promise.resolve().then(() => navigator.clipboard.writeText(all.join("\n"))).then(() => { k.textContent = "Copied"; }, () => { k.textContent = "Can't copy here"; }); }), btn("Forget", "key-small", e => { Box.clear(); for (const n of [...list, r]) n.remove(); })); const list = all.slice(0, 3).map(t => el("p", "sub kid-note", t)); rows.push(r, ...list);
    } }
    const jump = el("nav", "set-jump"), out = [jump]; jump.setAttribute("aria-label", "Parts of the settings");
    for (const [name, list] of Object.entries(parts)) { if (!list.length) continue; const h = el("h3", "set-head", name), k = el("button", "set-to", name); k.type = "button"; k.onclick = () => h.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); jump.append(k); out.push(h, ...list); }
    return out;
  }
  settingsSheet() {
    const camp = this.menu.classList.contains("camp"), was = this._campQ = camp && this._campQ || this.settings.quality;      // (kept over a visit to the Controller sheet)
    this.openSheet(el("h2", null, "Settings"), ...(camp ? [btn("How to drive", "", () => { this.closeSheet(); this.how(); })] : []), ...(this.offline ? [btn("Play offline", "", () => this.offline.sheet(() => this.settingsSheet()))] : []), ...this.settingsRows(), el("p", "sub", "Graphics changes apply to the next run."), btn("Done", "key-amber", () => { this._campQ = ""; this.closeSheet(); if (camp && was !== this.settings.quality) this.home(); }));      // the camp is drawn again as picked
  }
  paused(on) {
    releaseAll();      // no pedal carries over a pause
    if (!on) return this.closeSheet();
    const g = this.game, help = el("div", "keys-help");
    // what F, R, B and G do comes from the weapon keys on the screen (js/crosshair.js) where a rig has them: they win over the lockers, the sway bar and the rig controls
    const arms = g.sight ? g.sight.list.map((w, i) => [g.sight.codes[i].slice(3), w.name]) : null, tookG = g.gear.has("nitrous") || !!arms && arms.some(a => a[0] === "G");
    (g.rig.ranger ? [["W A S D", "Run, or fly any way the view looks"], ["Shift", "Sprint; in the air, boost"], ["Space", "Jump; again in the air, fly. Hold it to climb"], ["E  Q", "Up, down; down at the bottom lands"], ["F", "Laser, for as long as it is held (or hold the mouse button on what you want to hit)"], ["\u2190 \u2191 \u2193 \u2192", "Look and aim (or drag the view)"], ["C", "Recenter"], ["\u232b", "Back to trail"]] : g.sling?[["W A S D","Move or climb"],["Shift","Sprint"],["Q E","Left and right webs: take turns to swing, look up to climb; hold both to launch"],["Space","Jump, leave a wall, or leap out of a swing; hold it in the air to dive, then web to pull up"],["Nothing","Let go by a ledge or a pole to perch; Space launches"],["B","Flip; on a roof, rip a part off"],["X","Punch; hold to brace against a charge"],["Y","Web strike"],["F","Snare; hold close by to swing the car"],["G","Web bomb"],["Arrows","Aim"],["C","Recenter"],["⌫","Back to trail"]]:[...(g.veh.rig.arm ? [["W A S D", "Drive, any direction; Shift for slow"], ["\u2190 \u2191 \u2193 \u2192", "Aim the arm"]] : g.flies ? [["W A S D", "Fly, any direction"], ["E  Q", "Up, down; down at the bottom lands"], ["\u2190 \u2191 \u2193 \u2192", "Turn and aim"]] : g.walks ? [["W A S D", "Walk, any direction; Shift for slow"], ["\u2190 \u2191 \u2193 \u2192", "Aim"]] : [["W A S D", "Drive"]]), ...(g.rig.tracks && g.rig.tracks.wings ? [["Space  E", "Held: take off, and fly up"], ["Z", "Held: down, and land"]] : []), ...(g.rig.tracks && g.rig.tracks.wings ? [] : [["Space", g.flies ? "Stop and hover" : g.walks ? "Stand still" : "Handbrake"]]), ["1 2 3", "2H, 4H, 4L"], ["4  5", "Traction control (On, Sport, Off), launch control"], ["0", "Night and day"], ...(g.veh.rig.arm ? [["F", "Dig, dump, grab, throw"], ["R", "Smash"]] : g.veh.rig.blade ? [["R  F", "Raise and lower the blade"]] : g.flies ? [["F  R", "Rockets, chin gun"]] : g.rig.beast ? g.veh.tool.moves.map(m => [m.code.slice(3), m.name]) : g.rig.bot ? [["F  R  B", "Cannon, punch, grab and throw"]] : g.walks ? [["F  R  B", "Heavy laser, green lasers, grenades"]] : arms || [["F  R", "Front and rear lockers"], ["B", "Sway bar"]]), ...(g.toggleRearSteer ? [["Q", "Rear steering on and off"]] : []), ...(g.rig.jet && !g.pod ? [["E", "Eject the Batpod"]] : []), ...(g.rig.morph ? [["E", g.rig.bot ? "Be the truck again" : "Stand up as a robot"]] : []), ["N", "Turn assist"], ["K  [  ]", "Trail control, slower, faster"], ["T", "Tire pressure"], ["M", "Terrain mode"], ["X  V  H", "Winch, boards, dig"], ...(g.rig.beast ? [] : [["Z", "Winch pull in"]]), ...(g.net ? [["U", "Tow strap"]] : [["J  U", "Convoy ahead or behind, tow strap"]]), ["Y", "Retry the obstacle"], ["O", "Skip to the next obstacle (or past the one you are in)"], ["L", g.heist ? "Cancel the plan, or follow it again" : "Jump to the convoy rig"], ["C", "Camera"], ["I  .  ,", "Shift by hand, up, down"], ...(g.gear.has("nitrous") ? [["G", "Nitrous"]] : []), [tookG ? "7" : "G", "Hide or show the rig controls"], ...(this.settings.damage ? [["8", alive(g.rig) ? "Hold to get over what hurts" : "Hold to get out and repair the rig"]] : []), ...(g.net && !g.net.local ? [["J", "Voice chat: on, then mute and unmute"]] : []), ...(g.net ? [["6", "Regroup: everyone to the rig in front"], ["Enter", "Ready, when a race is called. On the drag strip: Start, or Line up"]] : []), ["⌫", "Back to trail"]]).concat(g.mapKey ? [[g.mapKey, "Map: see the place from above, and go anywhere on it"]] : []).filter(q => !(g.mapKey === "M" && q[1] === "Terrain mode")).filter(q => !g.rig.beast || !["1 2 3", "4  5", "N", "K  [  ]", "T", "M", "X  V  H", "I  .  ,"].includes(q[0])).forEach(([k, t]) => { const kb = el("kbd", null, k); help.append(kb, el("span", null, t)); });
    // with a controller in the hand, its layout comes first
    if (this.padUI.pads.connected) { const ph = el("div", "keys-help pad-help"); this.padUI.helpRows().forEach(([k, t]) => ph.append(el("kbd", null, k), el("span", null, t))); this._padHelp = ph; } else this._padHelp = null;
    // a new rig or its gear right here, without leaving the trail; not in a race or a derby, where it would be a new one
    const rig = btn("Change rig", "", () => { if (g.busy > 0) return this.padUI.say("Your rig is being set down. Resume, then try again."); g.togglePause(); this.swap(); }); rig.title = "Change your rig or its gear right here, without leaving the trail";
    const fight = !!(g.brawl && g.brawl.on);
    this.openSheet(el("h2", null, "Paused"), el("p", "sub", g.world.meta.name + " · " + fmtTime(g.clock)),
      btn("Resume", "key-amber", () => g.togglePause()),
      (() => { const r = el("div", "row"); r.append(btn(g.heist ? "Back to street" : g.hunted ? "Back to track" : g.derby ? "Flip upright" : fight ? "Back in the ring" : "Last checkpoint", "", () => { g.togglePause(); g.reset(true); }), ...(fight && !g.brawl.out ? [btn("Drop out", "", () => { g.togglePause(); g.brawl.drop(); })] : []), btn(g.rally ? "Restart stage" : g.derby || g.heist || g.hunted ? "Start over" : g.race && g.race.setup ? "Restart race" : g.world.meta.state === "TRK" ? "Start over" : "Restart trail", "", () => { if (this.seat && g.raceSetup) return this.seat.again(); if (g.derby && g.net) return this.derbyAgain(); this.closeSheet(); this.drive(g.trailId, g.rally && !this.net ? g.rig.id : undefined); }), ...(g.race && g.race.setup || g.derby || g.heist || g.hunted && !g.net || fight ? [] : [rig]), ...(this.seat ? [btn(this.seat.keys || this.seat.mate.keys ? "Swap controls" : "Swap controllers", "", () => this.seat.swap())] : []), btn(this.seat ? "End split screen" : g.derby ? g.net ? "Leave the room" : "Change the derby" : g.heist ? g.net ? "Leave the room" : "Back to the hideout" : g.hunted ? g.net ? "Leave the room" : "Change the hunt" : "Quit to " + ({ race: "racing", derby: "demolition", heist: "heists" }[this.place] || "trails"), "", () => this.leave())); return r; })(),
      ...(g.canSpot ? [(() => { const r = el("div", "row"); r.append(btn("Demolition here", "", () => this.spotSheet(g.spot()))); return r; })()] : []),
      ...(g.net ? [this._nextRow()] : []),
      ...(g.net && !g.net.local ? [btn("Friends and room code", "", () => this.roomSheet({ menu: true })), ...this.voiceRows()] : []), ...this.settingsRows(k => { if (k === "units") g.hud.unit.textContent = this.settings.units === "km" ? "km/h" : "mph"; if (k === "damage") g.setDamage(this.settings.damage); if (k === "time" || k === "weather") { this.params.delete(k); g.setHour(); } if (k === "quality") this.redraw(); }), ...(this._padHelp ? [this._padHelp] : []), help);
  }
  // ---------------------------------------------------------------- online convoy: host a room or join one with its code
  _me(trail) { const gear = this.build(null, trail && placeFor(trail)); return this.seat ? { name: this.seat.callsign, rig: this.save.rig, gear } : { name: (this.save.name || "").trim().slice(0, 16), rig: this.save.rig, gear }; }
  async _link() { const base = serverBase(this.params); if (!base) throw new Error("This copy has no game server."); const n = new Net(base); await n.open(t => { if (this._netMsg && this._netMsg.isConnected) this._netMsg.textContent = t; }); return n; }
  // Was the sheet that asked for a room put away (Cancel, or any Back) while the server was being reached? Then nobody is taken there.
  _called() { const m = this._netMsg && this._netMsg.isConnected ? this._netMsg : null; return () => !!m && !m.isConnected; }
  async hostRoom(trailId, invite) {
    const off = this._called(), n = await this._link(); if (off()) return n.close();
    try { await n.create(trailId, this._me(trailId)); if (off()) return n.close(); this.joinVoice(n); } catch (e) { n.close(); throw e; }
    this.closeSheet(); await this.drive(trailId, null, null, n);
    if (this.game && this.game.net === n) this.game.hud.say("Room " + n.code + ". Give your friends the code: they tap Play with friends and type it in.", 9);
    if (invite && trailId !== PIT && this.game && this.game.net === n && n.code) this.roomSheet({ fresh: true });      // the code to scan, before the host drives off
  }
  async joinRoom(code) {
    const off = this._called(), n = await this._link(); if (off()) return n.close();
    try {
      const room = await n.peek(code); if (off()) return n.close();
      if (!placeIn(this.catalog, room.trail)) throw new Error("That room is on a trail this copy of the game does not have.");
      if (room.full) throw new Error("That room is full.");
      await n.join(code, this._me(room.trail)); if (off()) return n.close(); n.joined = true; this.joinVoice(n);
    } catch (e) { n.close(); throw e; }
    this.closeSheet(); await this.drive(n.trail, null, null, n);
  }
  // room: a code already in hand (a scanned QR code or a link). invited: that is all this sheet is for.
  onlineSheet(problem, room, invited) {
    const base = serverBase(this.params), built = mapsOf(this, this.catalog.trails.filter(t => t.built));
    const here = [el("h3", "sheet-part", "Two players, one screen"), this._splitTile()], far = el("h3", "sheet-part", "Online, a screen each"), can = this.canSplit();      // (what works here comes first)
    if (!base) return this.openSheet(el("h2", null, "Play with friends"), ...here, far, el("p", "sub", "Online convoys run on the MJ Games site, where the game server is. This copy has no server, so it drives offline only: the computer can still drive a convoy rig for you (pick one in the Garage)."), btn("OK", "key-amber", () => this.closeSheet()));
    const msg = this._netMsg = el("p", "net-msg", problem || ""); msg.setAttribute("role", "status");
    const name = el("input", "net-in"); name.maxLength = 16; name.placeholder = "Your name"; name.value = this.save.name || ""; name.autocomplete = "nickname"; name.setAttribute("aria-label", "Your name");
    const code = el("input", "net-in net-code"); code.maxLength = 4; code.placeholder = "CODE"; code.autocapitalize = "characters"; code.autocomplete = "off"; code.spellcheck = false; code.setAttribute("aria-label", "Room code");
    code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ""); };
    const sel = el("select", "net-in"); sel.setAttribute("aria-label", "Trail to host"); if (this.place === "derby") sel.append(new Option("Demolition derby", PIT)); if (this.place === "heist") for (const [id, h] of Object.entries(HEISTS)) sel.append(new Option(h[1], id)); built.forEach(t => sel.append(new Option(t.name + " · " + (this.place === "heist" ? "just driving" : this.stateName(t.state)), t.id))); if (this.place === "heist") sel.append(new Option("Hunted · one of you is the T-Rex", HUNT)); sel.value = this.place === "heist" && (HEISTS[this.hostPick] || this.hostPick === HUNT) ? this.hostPick : this.place === "derby" && (this.hostPick || PIT) === PIT ? PIT : (built.find(t => t.id === this.hostPick) || built.find(t => t.id === this.save.last) || built[0]).id; this.hostPick = null;      // (hostPick: picked on a trailhead's board)
    let busy = false;
    const go = async (what, fn) => {
      if (busy) return; const nm = name.value.trim();
      if (!nm) { msg.textContent = "Type a name first, so your friends know which rig is you."; name.focus(); return; }
      this.save.name = nm; this.persist(); busy = true; msg.textContent = what;
      try { await fn(); } catch (e) { busy = false; msg.textContent = e.message || String(e); }
    };
    const join = btn("Join", "key-amber", () => { if (code.value.length !== 4) { msg.textContent = "The room code is four letters."; code.focus(); return; } go("Joining room " + code.value + "…", () => this.joinRoom(code.value)); });
    const host = btn("Host", "", () => go("Opening a room…", () => this.hostRoom(sel.value, true)));
    if (room) code.value = String(room).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    name.onkeydown = e => { if (e.key === "Enter" && code.value.length === 4) join.click(); }; code.onkeydown = e => { if (e.key === "Enter") join.click(); };
    const r1 = el("div", "row"); r1.append(el("span", "lab", "Name"), name);
    const r2 = el("div", "row"); r2.append(el("span", "lab", "Join a room"), code, join);
    const r3 = el("div", "row"); r3.append(el("span", "lab", "Host a room"), sel, host);
    if (invited && code.value.length === 4) {
      const r = el("div", "row"); r.append(name, join); this.openSheet(el("h2", null, "Join room " + code.value), el("p", "sub", "Type a name, so your friends know which rig is you. You " + (alive(RIG[this.save.rig]) ? "play as " : "drive ") + called(RIG[this.save.rig]) + ": Change rig, in the pause menu, swaps it for another."), r, ...this.voiceRows(), serverLine(base), msg, btn("Not now", "", () => this.closeSheet()));
      name.focus(); return;
    }
    this.openSheet(el("h2", null, "Play with friends"), ...(can ? here : []), far, el("p", "sub", "Up to four drivers on the same trail or in the derby pit, each in their own rig (yours is " + called(RIG[this.save.rig]) + " with the gear from your Garage). Hook a strap to pull each other, or jump to whoever is ahead."),
      r1, r2, r3, ...this.voiceRows(), serverLine(base), msg, ...(can ? [] : here), btn("Cancel", "", () => this.closeSheet()));
  }
  // ---------------------------------------------------------------- the logbook: what you have done, in which rig
  // save.log[trail] = { names: [obstacle names], clean: { name: { rig, n } }, runs, rigs: { rig: best seconds } }
  _log(tid) { const l = this.save.log; return l[tid] || (l[tid] = { names: [], clean: {}, runs: 0, rigs: {} }); }
  logStart(tid, names) { this._log(tid).names = names; this.persist(); }
  // an obstacle driven clean: kept the moment it happens, so it counts even if the run is not finished
  conquer(tid, name, rig, ci) { const c = this._log(tid).clean, e = c[name] || (c[name] = { rig, n: 0, rigs: [] }); e.n++; if (!e.rigs.includes(rig)) e.rigs.push(rig); if (ci && !(e.ci <= ci)) { e.ci = ci; e.ciRig = rig; } this.persist(); }
  rigName(id) { const r = RIG[id]; return r ? r.name : "old rig"; }
  _in_(id) { return RIG[id] ? aboard(RIG[id]) : "in the old rig"; }      // "in the Jeep Wrangler", "as SpiderMan"
  logbook() {
    const cat = this.catalog, log = this.save.log, built = cat.trails.filter(t => t.built);
    const driven = built.filter(t => this.save.best[t.id] || (log[t.id] && (log[t.id].runs || Object.keys(log[t.id].clean).length)));
    const fin = built.filter(t => this.save.best[t.id] && this.save.best[t.id].time).length;
    let clean = 0, known = 0; const rigs = new Set();
    for (const t of built) { const l = log[t.id]; if (!l) continue; known += l.names.length; clean += l.names.filter(n => l.clean[n]).length; Object.keys(l.rigs).forEach(r => rigs.add(r)); Object.values(l.clean).forEach(c => (c.rigs || [c.rig]).forEach(r => rigs.add(r))); }
    const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => this.home()), el("h2", null, "Logbook"));
    const stats = el("div", "log-stats"), stat = (n, lab) => { const d = el("div", "panel log-stat"); d.append(el("b", null, n), el("span", "sub", lab)); stats.append(d); };
    stat(fin + " / " + built.length, "trails finished"); stat(clean + (known ? " / " + known : ""), "obstacles conquered clean"); stat(String(rigs.size), rigs.size === 1 ? "rig driven" : "rigs driven");
    const nodes = [bar, stats];
    if (!driven.length) nodes.push(el("p", "lede", "Nothing here yet. Finish a trail, or drive an obstacle clean (no lift back to the trail), and it is written down here with the rig you did it in."));
    const list = el("div", "log-list");
    driven.forEach(t => {
      const l = log[t.id] || { names: [], clean: {}, runs: 0, rigs: {} }, best = this.save.best[t.id];
      const c = el("article", "panel log-trail"), head = el("div", "log-head");
      const title = el("div"); title.append(el("h3", null, t.name), el("div", "sub", this.stateName(t.state) + " · difficulty " + t.difficulty + (l.runs ? " · finished " + l.runs + (l.runs === 1 ? " time" : " times") : "")));
      const bt = el("div", "log-best"); bt.append(el("b", null, best && best.time ? fmtTime(best.time) : "–"), el("span", "sub", best && best.time ? "best, " + this.rigName(best.rig) : "not finished yet"));
      head.append(title, bt); c.append(head);
      const times = Object.entries(l.rigs).sort((a, b) => a[1] - b[1]);
      if (times.length > 1) c.append(el("div", "sub", "By rig: " + times.map(([r, s]) => this.rigName(r) + " " + fmtTime(s)).join(" · ")));
      { const k = flexOf(t.id), f = l[k]; if (f) c.append(el("div", "sub log-flex", "Biggest flex: finished " + this._in_(f.rig) + " at " + INDEX[scoreOf(t.id)].name + " " + f.ci)); }
      if (l.score) c.append(el("div", "sub", "Best trail score: " + l.score.got + " out of " + l.score.of + (l.score.plus ? ", plus " + l.score.plus + " bonus" : "") + ", " + this.rigName(l.score.rig)));
      if (l.names.length) {
        const ul = el("ul", "log-obs");
        l.names.forEach(n => { const e = l.clean[n], li = el("li", e ? "done" : ""); li.append(el("span", "mark", e ? "✓" : "○"), el("span", null, n), el("span", "sub", e ? (e.rigs || [e.rig]).map(r => this.rigName(r)).join(", ") + (e.ci ? " · CI " + e.ci : "") : "not yet")); ul.append(li); });
        c.append(ul);
      }
      const f = el("div", "foot"); f.append(btn("Drive", "key-amber key-small", () => this.drive(t.id))); c.append(f);
      list.append(c);
    });
    nodes.push(list); this.show(...nodes);
  }
  // Recovery jobs: what each pull paid, and the best total on this trail.
  jobsDone(r) {
    const t = this.catalog.trails.find(x => x.id === r.trail), J = r.jobs, all = this.save.jobs || (this.save.jobs = {}), was = all[r.trail], n = J.jobs.filter(j => j.done).length;
    const isBest = J.total > 0 && (!was || J.total > was.score); if (isBest) { all[r.trail] = { score: J.total, rig: r.rig, n }; this.persist(); }
    const num = x => x.toLocaleString("en-US"), dl = el("dl", "result"), row = (a, b, cls) => { dl.append(el("dt", cls, a), el("dd", cls, b)); };
    J.jobs.forEach(j => { const s = j.score; row(this.rigName(j.rig), j.done ? num(s.total) : "Left on the trail");
      if (j.done) dl.append(el("dd", "why", [j.what, (j.how === "winch" ? "winched" : "strapped") + " out " + (j.by ? j.by + " " : "") + "in " + fmtTime(j.t), s.quick ? "quick +" + s.quick : "", s.heavy ? "heavier than you +" + s.heavy : "", s.first ? "first hook-up +" + s.first : "", s.lost ? "put back on the trail -" + s.lost : ""].filter(Boolean).join(" · "))); });
    if (!J.pair) row("Rig", this.rigName(r.rig)); row("Score", num(J.total) + (isBest && was ? " · new best, was " + num(was.score) : isBest ? " · first score here" : was ? " · best " + num(was.score) : ""), "total");
    this.openSheet(el("p", "kicker", kickOf(this, t)), el("h2", null, n === J.jobs.length ? "Every rig is out" : n + " of " + J.jobs.length + " rigs out"), dl,
      (() => { const row2 = el("div", "row"); row2.append(...(this.seat ? [btn("New calls here", "key-amber", () => this.seat.again()), btn("End split screen", "", () => this.leave())] : [wayBack(btn("More jobs", "key-amber", () => { this.closeSheet(); this.quit(); })), btn("New calls here", "", () => { this.closeSheet(); this.drive(r.trail); })])); return row2; })(), ...(this.net ? [this._nextRow()] : []));
  }
  // A race: the finishing order, and your best place on this trail at each level.
  raceDone(r) {
    if (this.game && this.game.race && this.game.race.setup) { const m = this.main, L = this.game.race.lead ? this.game.race : this.game.race.mate; if (L) { L.memory(m.save.rivals || (m.save.rivals = {})); m.persist(); } }
    const t = this.catalog.trails.find(x => x.id === r.trail), R = r.race, counts = !r.skipped, key = r.trail;
    if (counts && !R.online && !R.pair) { const all = this.save.raceBest || (this.save.raceBest = {}), was = all[key], lv = ["easy", "medium", "hard"]; if (!was || lv.indexOf(R.level) > lv.indexOf(was.level) && R.pos === 1 || (R.level === was.level && R.pos < was.pos)) all[key] = { pos: R.pos, of: R.of, level: R.level, rig: r.rig, time: Math.round(r.time) }; this.persist(); }
    const dl = el("dl", "result"), row = (a, b, cls) => { dl.append(el("dt", cls, a), el("dd", cls, b)); };
    R.rows.forEach((q, k) => { row(place(k + 1) + " · " + q.name + (q.me || !q.rig ? "" : ""), q.done ? fmtTime(q.time) : miles(q.behind, { short: true }) + " to go", q.me ? "total" : "");
      const why = [q.me || q.who ? this.rigName(q.rig) : "", q.wrecked ? "you wrecked them" + (q.wrecked > 1 ? " " + q.wrecked + " times" : "") + ", and they will remember" : "", q.resets ? "put back on the " + (r.road ? "road " : "trail ") + q.resets + (q.resets === 1 ? " time" : " times") : "", q.spotted ? "spotted through " + q.spotted : ""].filter(Boolean).join(" · "); if (why) dl.append(el("dd", "why", why)); });
    if (counts && !R.online && !R.pair && R.fin >= r.length - 12 && !r.kid) { if (!(R.laps > 1)) keepLap(this.save, key, r.rig, r.time, r.splits); this.persist(); }      // the whole of it, against rivals: as good a time as one alone
    const head = r.skipped ? "Over the line" : R.pos === 1 ? "You won" : "You finished " + place(R.pos);
    const sub = (R.pair ? LEVELS[R.level].name + " · you, " + this.seat.other + " and " + R.rivals + (R.rivals > 1 ? " opponents" : " opponent") : this.seat ? "Race against " + this.seat.other : R.online ? "Race with friends" : LEVELS[R.level].name + " · " + (R.of - 1) + (R.of > 2 ? " opponents" : " opponent")) + " · " + (R.laps > 1 ? R.laps + " laps, " : "") + miles(R.fin, { long: true }) + (R.laps > 1 ? " · best lap " + fmtTime(R.best) : "") + (r.skipped ? " · " + (r.kid ? "Kid controls were on" : "you skipped ahead") + ", so this one is not counted" : "");
    this.openSheet(el("p", "kicker", kickOf(this, t)), el("h2", null, head), el("p", "sub", sub), dl,
      (() => { const row2 = el("div", "row"); row2.append(btn("Race again", "key-amber", () => { if (R.pair) return this.seat.again(); if (R.online) return this.game.race.press(); this.closeSheet(); this.drive(r.trail); }), wayBack(btn(this.seat ? "End split screen" : R.online ? "Leave the room" : "Change the race", "", () => { if (this.seat) return this.leave(); this.closeSheet(); const on = R.online; const menu = this.place !== "crawl"; this.quit(); if (!on && !menu) this.raceScreen(); }), !this.seat && !R.online)); return row2; })(), ...(this.net ? [this._nextRow()] : []));
  }
  finished(r) {
    if (r.heist) return heistDone(this, r, wayBack);
    if (r.hunted) return this.huntDone(r);
    if (r.jobs) return this.jobsDone(r);
    if (r.race) return this.raceDone(r);
    if (r.rally) return this.rallyDone(r);
    const t = this.catalog.trails.find(x => x.id === r.trail), best = this.save.best[r.trail], l = this._log(r.trail), fx = flexOf(r.trail);
    // a run with a skip in it is not a time: the obstacles driven clean still count
    const isBest = !r.skipped && (!best || !best.time || r.time < best.time);
    // a circuit lap keeps its splits: the best lap's own (to race against next time) and the fastest ever through each part
    const parts = r.skipped ? null : keepLap(this.save, r.trail, r.rig, r.time, r.splits).parts;
    if (!r.skipped) { l.runs++; if (!(l.rigs[r.rig] <= r.time)) l.rigs[r.rig] = Math.round(r.time); if (r.ci && !(l[fx] && l[fx].ci <= r.ci)) l[fx] = { ci: r.ci, rig: r.rig }; }
    const said = q => q.got + " out of " + q.of + (q.plus ? ", plus " + q.plus + " bonus" : ""), was = r.score && l.score, isTop = r.score && !r.kid && !(was && was.got + was.plus >= r.score.got + r.score.plus); if (isTop) l.score = { ...r.score, rig: r.rig };
    this.persist();
    const road = !!r.road, dl = el("dl", "result"), row = (a, b, cls) => { const dt = el("dt", cls, a), dd = el("dd", cls, b); dl.append(dt, dd); };
    row("Distance", miles(r.length, { long: true })); if (r.ci) row("Rig", this.rigName(r.rig) + " · " + INDEX[scoreOf(r.trail)].name + " " + r.ci + (!r.skipped && l[fx] && l[fx].ci === r.ci && l.runs > 1 ? " · your lowest yet " + (t.state === "TRK" ? "here" : "on this trail") : "")); row("Time", fmtTime(r.time) + (r.skipped ? " (not counted: " + (r.kid ? "Kid controls" : "you skipped ahead") + ")" : isBest && best && best.time ? " · new best, was " + fmtTime(best.time) : isBest ? " · first time on record" : best && best.time ? " · best " + fmtTime(best.time) : ""), "total"); if (parts) row(r.lap ? "Parts of the lap" : "Parts of the road", (parts.fast < 0 ? parts.n + " timed, yours to beat next " + (r.lap ? "lap" : "time") : parts.fast + " of " + parts.n + " your fastest yet") + " · ideal " + (r.lap ? "lap " : "run ") + fmtTime(parts.ideal)); if (r.score) row("Trail score", said(r.score) + (was ? isTop ? " · new best, was " + said(was) : " · best " + said(was) : ""), "total"); if (r.obstacles) row("Obstacles conquered", r.conquered + " of " + r.obstacles + (r.bypassed ? " (" + r.bypassed + " by the easier line)" : "")); row("Put back on the " + (road ? "road" : "trail"), r.resets + (r.resets === 1 ? " time" : " times"));
    this.openSheet(el("p", "kicker", kickOf(this, t)), el("h2", null, r.lap ? "Lap complete" : t.drag ? "End of the strip" : road ? "You reached the end" : "Trail complete"), dl,
      (() => { const row2 = el("div", "row"); row2.append(...(this.net ? [btn("Drive it again", "", () => { this.closeSheet(); this.drive(r.trail); }), btn(this.seat ? "End split screen" : "Leave the room", "", () => this.leave())] : [wayBack(btn(this.place === "crawl" ? "Pick another trail" : this.place === "race" ? "Back to racing" : this.place === "heist" ? "Back to the hideout" : "Back to demolition", "key-amber", () => { this.closeSheet(); this.quit(); })), btn("Drive it again", "", () => { this.closeSheet(); this.drive(r.trail); }), btn("Logbook", "", () => { this.closeSheet(); this.quit(); this.logbook(); })])); return row2; })(), ...(this.net ? [this._nextRow(true)] : []));
  }

  // A rally stage is over: the time to a tenth, each split against the best run, the longest jump, and the real winner's time.
  rallyDone(r) {
    const t = this.catalog.trails.find(x => x.id === r.trail), q = r.rally, old = q.old, l = this._log(r.trail), best = this.save.best[r.trail];
    if (!r.skipped) { l.runs++; if (!(l.rigs[r.rig] <= r.time)) l.rigs[r.rig] = Math.round(r.time); if (!best || !best.time || r.time < best.time) this.save.best[r.trail] = { time: Math.round(r.time), rig: r.rig }; }
    this.persist();
    const dl = el("dl", "result"), row = (a, b, cls) => dl.append(el("dt", cls, a), el("dd", cls, b)), by = d => fmtStage(Math.abs(d)).replace(/^0:0?/, "") + (Math.abs(d) < 60 ? " s" : ""), km = r.length / 1000, metric = this.settings.units === "km";
    row("Stage time", fmtStage(r.time) + (r.skipped ? " (not counted: " + (r.kid ? "Kid controls" : "you skipped ahead") + ")" : old ? q.best ? " · new best, by " + by(old.time - r.time) : " · best " + fmtStage(old.time) : " · first time on record"), "total");
    (q.splits || []).forEach((s, k) => { const was = old && old.splits && old.splits[k]; row("Split " + (k + 1), fmtStage(s) + (was ? " (" + (s < was ? "\u2212" : "+") + Math.abs(s - was).toFixed(1) + ")" : "")); });
    { const v = km / (r.time / 3600); row("Average speed", metric ? v.toFixed(1) + " km/h" : (v / 1.609).toFixed(1) + " mph"); }
    if (q.jump) row("Longest jump", metric ? Math.round(q.jump) + " m" : Math.round(q.jump * 3.281) + " ft");
    { const d = r.time - q.record.time; row("Real winner", fmtStage(q.record.time) + ", " + q.record.who + (r.skipped ? "" : d > 0 ? " · " + by(d) + " quicker than you" : " · you beat it by " + by(d))); }
    row("Put back on the road", r.resets + (r.resets === 1 ? " time" : " times")); row("Car", this.rigName(r.rig));
    const again = this.net ? undefined : r.rig, foot = el("div", "row");
    foot.append(...(this.net ? [btn("Drive it again", "", () => { this.closeSheet(); this.drive(r.trail); }), btn(this.seat ? "End split screen" : "Leave the room", "", () => this.leave())] : [btn("Drive it again", "key-amber", () => { this.closeSheet(); this.drive(r.trail, again); }), wayBack(btn(this.place === "crawl" ? "Pick another trail" : this.place === "race" ? "Back to racing" : this.place === "heist" ? "Back to the hideout" : "Back to demolition", "", () => { this.closeSheet(); this.quit(); })), btn("Logbook", "", () => { this.closeSheet(); this.quit(); this.logbook(); })]));
    this.openSheet(el("p", "kicker", t.name), el("h2", null, "Stage complete"), dl, foot, ...(this.net ? [this._nextRow(true)] : []));
  }

  // ---------------------------------------------------------------- running a trail
  // net: the online room to drive in. Left out, a room already open on this same trail is kept (restart, drive again).
  // together: the whole room has just moved here, so everyone starts in line by their seats.
  // A rally stage offers its own cars first, as the arena is built round Grave Digger. The car is for this drive: your own
  // rig stays yours, and any rig may run the stage. True if the question is up (the answer starts the drive).
  _rallyAsk(id) {
    const t = this.catalog.trails.find(x => x.id === id); if (!t || !t.rally || RALLY_CARS.includes(this.save.rig) || this.net) return false;
    const go = rig => { this.closeSheet(); this.drive(id, rig); }, row = el("div", "rally-cars");
    for (const r of RALLY_CARS.map(k => RIG[k]).filter(r => r && !r.off)) { const b = el("button", "rally-car"), im = el("img"); b.type = "button"; im.src = this.rigArt(r); im.alt = ""; b.append(im, el("b", null, r.name), el("span", null, r.trim)); b.onclick = () => go(r.id); row.append(b); }
    const own = RIG[this.save.rig], foot = el("div", "row"); foot.append(btn("Drive my " + own.name, "", () => go(own.id)), btn("Back", "", () => this.closeSheet()));
    this.openSheet(el("p", "kicker", t.name), el("h2", null, "Pick your rally car"), el("p", "sub", "Both are all-wheel drive Group B cars, made for gravel. Your own rig can run the stage too."), row, foot); return true;
  }
  // Another Graphics setting, picked in the pause menu: the trail is loaded again as it is drawn now and the drive put back as it
  // was, still paused, with the menu open where it was (js/same-spot.js).
  async redraw(again) {
    const g = this.game; if (!g || this._loading || g.drawn === this.settings.quality && !again || !g.canRedraw) return;
    const kept = g.snapshot(true); this.closeSheet(); await this.drive(g.trailId, g.rig.id, kept.gear, undefined, false, kept);
  }
  // kept: a drive to carry on (redraw).
  async drive(trailId, rigId, gear, net, together, kept) {
    if (!this.seat && !await this._seen()) return;
    if (this.mode === "split" && !this.seat) this._letGo(); if (this.mode === "split" && !this.seat) return this.split.begin(trailId);      // each half drives it for itself
    if (this.offline && !kept && !net && navigator.onLine === false && await this.offline.missing(trailId, (placeIn(this.catalog, trailId) || {}).name || "That place")) return;
    if (!rigId && !net && !this.seat && this._rallyAsk(trailId)) return;
    this._editOff(); if (net === undefined && !this.seat && !(this.net && this.net.code) && trailId !== PIT && this.mode !== "derby") this._in(menuOf(trailId));      // (a link, or the logbook: back to the menu that has this map)
    { const id = this.save.rig, was = Array.isArray(this.save.recent) ? this.save.recent : []; this.save.recent = [id, ...was.filter(x => x !== id)].slice(0, 4); }      // the lot shows the rigs driven last near the front
    this._viaGarage = false; if (this.game) { this._keepMud(); this.game.dispose(); this.game = null; }
    if (net === undefined && this.net && this.net.code && this.net.trail === trailId) net = this.net;
    if (this.net && this.net !== net) this.net.close();
    this.net = net || null; const leg = net ? net.leg : 0; if (net) { if (!net.pair) net.onTrail = () => this.moved(net); net.onHost = () => this._hostNew(); this._wasHost = net.isHost; rigId = net.info.rig; gear = net.info.gear; }
    const t = placeIn(this.catalog, trailId) || this.catalog.trails.find(x => x.id === trailId);
    this._letGo();      // two pictures at once would be too much for a phone
    this.menu.hidden = true; this.loading.hidden = false;
    document.getElementById("load-title").textContent = this.mode === "derby" && trailId === "k4" ? "Demolition derby" : trailId === HUNT ? "Hunted" : this.mode === "chase" && CITIES[trailId] ? planned(heistSave(this)).name + " · " + CITIES[trailId].name : t.name;
    const bar = document.getElementById("load-bar"), text = document.getElementById("load-text");
    if (this.place === "crawl" && this.mode !== "jobs" && this.mode !== "derby" && this.mode !== "chase" && trailId !== PIT && trailId !== HUNT) this.save.last = trailId; else if (this.place === "race" && this.mode === "race") this._raceSave().trail = trailId; this.persist();      // what the big key of that menu offers next time
    this.fit(); this._loading = true; this._cut = this._blind; let made = null; const joined = !!(net && net.joined), trial = POCKET && !this.seat && this.settings.quality === "high"; if (trial) Trial.begin();
    if (!this.seat) { if (!kept) Box.drive = null; Box.doing("loading", t.name, { quality: this._level(), rig: rigId || this.save.rig }); }
    onWeak(n => { text.textContent = n > 1 ? "Still waiting for the connection" : "Weak connection, asking again"; });
    try {
      const g = new Game(this, trailId, rigId || this.save.rig, gear || this.build(rigId, placeFor(trailId)), this.params.has("convoy") ? this.params.get("convoy") : this.save.convoy, this.net);
      made = g; g.joinAt = !!(net && net.joined && !together); g.inLine = !!together; g.kept = kept || null; if (net) net.joined = !!net.pair;      // (split screen: a half that starts over at the trailhead is set down clear of the other)
      await g.load((f, msg) => { bar.style.width = Math.round(f * 100) + "%"; text.textContent = msg; });
      onWeak(null); const gone = () => net && net.leg !== leg;      // the room went on to another trail while this one loaded
      if (this.seat && !gone()) await this.seat.together(() => { text.textContent = "Waiting for " + this.seat.other; });
      if (this._shut) return;
      this._loading = false; if (gone()) { g.dispose(); return this.moved(net); }
      this._cuts = 0; this.game = g; this.loading.hidden = true; if (trial) Trial.running(); if (!this.seat) { Box.doing("driving", t.name); if (this._again || this.renderer.getContext().isContextLost()) setTimeout(() => { if (this.game !== g) return; const back = this._again; this._again = false; if (back) this.redraw(true); else this._lostPicture(); }, 0); } if (this._mend) { this._mend = false; setTimeout(() => { if (this.game === g) this._light(); }, 0); }
      this.sound.start(engineOf(g.rig, g.gear));
      if (kept && kept.carry) { g.start(true); g.resume(kept); g.kept = null; this.state = "drive"; g.hud.flash("Carrying on", t.name); return; }
      if (kept) { g.paused = true; g.start(true); g.resume(kept); g.kept = null; kept.at = null; this.state = "drive"; this.sound.update(g.veh, true); this.paused(true); const b = this.sheet.querySelector('[data-set="quality"] [aria-pressed="true"]'); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: "center" }); } return; }
      g.start(); this.state = "drive"; if (this.calmed && !this._toldCalm) { this._toldCalm = true; setTimeout(() => { if (this.game === g) g.hud.say(CALMED, 8); }, 6000); } if (this.trip && this.trip.id === trailId && this.trip.night) g.setNight(true);      // night, chosen on the trailhead's board
    } catch (e) {
      onWeak(null); if (trial) Trial.end();
      // the graphics went away while it loaded (the phone was locked, or another app opened): not the trail's fault. Once more, as soon as they are back
      const off = !!this.renderer && this.renderer.getContext().isContextLost();      // (the load can fail before the browser has said so)
      if ((this._cut || off) && !e.lost && !this._shut && (this._cuts = (this._cuts || 0) + 1) < 4) {
        this._cut = this._mend = this._again = false; if (made) try { made.dispose(); } catch (q) { /* half built */ } text.textContent = "Loading again"; const go = () => { if (net) net.joined = joined; this.drive(trailId, rigId, gear, net, together, kept); };
        if (this._blind || off) { this._loading = false; this._once = go; } else go(); return;
      }
      console.error(e); const was = this.net, mode = this.mode, broke = e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError;      // (the game's own mistake: its words mean nothing to a player)
      this._loading = false; this.loading.hidden = true; this.hudEl.hidden = true;
      if (this.net) { this.net.close(); this.net = null; }
      if (this.mode === "derby" && (trailId === "k4" || trailId === PIT) && !this.seat) this.derbyScreen(); else if (this.mode === "chase") this.heistScreen(); else if (trailId === HUNT) this.huntScreen(); else if (this.place !== "crawl") this.home(); else this.pickTrail(t.state);
      this.openSheet(el("h2", null, (t.state === "TRK" ? "That place" : "That trail") + " didn't load"), el("p", "sub", broke ? "Something went wrong in the game while it loaded. Try it once more. If it happens again, close the game and open it again." : String(e.message || e)), ...((e.lost || broke) && !was && !this.seat ? [btn("Try again", "key-amber", () => { this.closeSheet(); this.mode = mode; this.drive(trailId, rigId, gear); })] : []), ...(e.lost && this.offline ? [btn("See what is saved", "", () => { this.closeSheet(); this.offline.sheet(); })] : []), btn("OK", e.lost || broke && !was && !this.seat ? "" : "key-amber", () => this.closeSheet()));
    }
  }
  // ---------------------------------------------------------------- half of a split screen (js/split.js)
  canSplit() { return !this.seat && !window.RH_STANDALONE && !!navigator.getGamepads && Math.min(screen.width, screen.height) >= 600; }      // not on a phone, and not in the offline copy (one file, which cannot open itself twice)
  // Split screen lives under Friends, in all three menus (the owner, 2027-01-01: "Have it under Play with Friends"). Where it cannot run
  // the key is there all the same and says why.
  _splitTile() {
    const no = window.RH_STANDALONE ? "Not in this offline copy. It works on the website, on a computer or a tablet." : !navigator.getGamepads ? "This browser cannot read controllers. Try another one." : !this.canSplit() ? "Needs a computer or a tablet: a phone is too small for two." : "", b = tile("split", "Split screen", no || "A rig each, side by side, with two controllers, or one and the keyboard", () => { this.closeSheet(); this.splitScreen(); }, "split-key"); b.disabled = !!no; return b;
  }
  splitScreen() { this.mode = "split"; (this.split || (this.split = new Split(this))).lobby(); }
  _pads2() { let n = 0; try { for (const p of navigator.getGamepads()) if (p && p.connected && p.buttons.length >= 4) n++; } catch (e) { /* a frame without controllers */ } if (this._two) this._two.hidden = n < 2; }
  seatGarage() { this.hudEl.hidden = true; this.state = "menu"; this.seat.setReady(false); this.seat.onGo = () => { this.menu.hidden = true; this.seat.net.joined = this.seat.n === 2 || !!this.seat.room; this.drive(this.seat.trail, null, null, this.seat.net.open(this.seat.trail, this._me())); }; this.garage(); }
  _roomLine() { const r = this.seat && this.seat.room; if (!r) return []; const p = el("p", "seat-room", "Room "); p.append(el("b", null, r.code)); if (r.host) p.append(" Friends join with this code. ", btn("Show QR code", "key-small", () => this.roomSheet())); return [p]; }
  seatReady() {
    const s = this.seat, r = RIG[this.save.rig]; this._editOff(); this.persist();
    const b = btn("Change rig", "", () => this.seatGarage());
    this.show(el("p", "kicker", s.name), el("h2", null, "Ready " + aboard(r)), el("p", "lede", "Waiting for " + s.other + " to pick a rig."), ...this._roomLine(), b, btn("End split screen", "", () => this.leave()));
    s.setReady(true, this._me());
  }
  // Out of the drive. In a split screen that is the end of it for both, so it is asked twice while the other is driving.
  leave() { if (this.seat && !this.seat.mayEnd()) return this.padUI.say(this.seat.other + " is still driving. Press again to end it for both."); this.closeSheet(); this.quit(); }
  // This half is closing: give the graphics memory and the sound back at once, not when the browser gets round to it.
  shut() { this._shut = true; this._letGo(); if (this.game) { this.game.dispose(); this.game = null; } if (this.sound.card) this.sound.card.close().catch(() => {}); if (this.sound.keep) this.sound.keep.pause(); this.persist(); if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); } }
  // No drive: its picture is off the page, and a sheet of a phone's screen in there is 45 MB for nothing.
  _smallView() { this.renderer.clear(); this._fitKey = ""; this.renderer.setPixelRatio(1); this.renderer.setSize(1, 1, false); }
  quit() { if (this.seat) return this.seat.end(); if (this.net) { this.net.close(); this.net = null; } if (this.game) { const s = this.game.world.meta.state; const pit = !!this.game.derby, chase = !!this.game.heist, hunt = !!this.game.hunted; this._keepMud(); this.game.dispose(); this.game = null; Box.drive = null; this._smallView(); if (pit) this._in("derby"); if (chase) { this._in("heist"); return this.home(); } if (hunt) return this.huntScreen(); if (this.place !== "crawl") return this.home(); this.pickTrail(s); } this.state = "menu"; }
}
new App();
