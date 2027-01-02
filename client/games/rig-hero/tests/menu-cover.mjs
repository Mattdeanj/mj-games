// node tests/menu-cover.mjs [filter]      (part of a screen's name, or views by name: side,side-short)
// Every key of every menu, settings sheet and result must be in reach and take a tap: on phones upright and on their side, short ones,
// with a notch, with a controller in hand, and on an iPad and a desktop. It opens each screen, scrolls each key into view as a thumb
// would, and asks the page what a tap on it would hit. It fails a key that something else lies over, one that hangs off the screen
// where nothing scrolls to it, one too small to hit, and two keys on top of each other. SHOTS=dir keeps a picture of each failing screen,
// SHOTS_ALL=1 of every one. WORDS=1 looks at the words instead of the keys: none cut off, under 11 px, too faint to read against what is
// behind them (4.5 to 1, 3 to 1 for big letters and for keys that are switched off), or nonsense such as "undefined". Prints "Menu cover check passed."
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;

// [name, width, height, touch, safe areas: top right bottom left, a controller in hand]
const VIEWS = [
  ["phone", 393, 852, true, [0, 0, 0, 0]],
  ["phone-app", 393, 852, true, [59, 0, 34, 0]],
  ["phone-short", 375, 553, true, [0, 0, 0, 0]],          // a small iPhone in Safari, its bars up
  ["side", 852, 393, true, [0, 59, 21, 59]],
  ["side-short", 750, 331, true, [0, 47, 21, 47]],          // Safari on its side, its bars up
  ["side-small", 667, 320, true, [0, 0, 0, 0]],
  ["side-pad", 852, 393, true, [0, 59, 21, 59], true],
  ["side-short-pad", 750, 331, true, [0, 47, 21, 47], true],
  ["half-stack-small", 1366, 326, true, [0, 0, 0, 0]],          // the lower half of a split screen on a laptop
  ["ipad", 820, 1180, true, [24, 0, 20, 0]],
  ["ipad-side", 1180, 820, true, [24, 0, 20, 0]],
  ["desktop", 1280, 720, false, [0, 0, 0, 0]],
  ["desktop-small", 1024, 560, false, [0, 0, 0, 0]],
];
const POSTERS = "a.save.arenaList = false; a.goTo('derby'); tap('Arena'); await until(() => a.eventView && a.eventView.stage && a.eventView.stage.up && a.eventView.stage.settled);", DRUM = "document.querySelector('.bill-post').click(); await until(() => a.menu.dataset.step === 'land' && a.eventView.stage.settled);", GATE = "tap('To the gate');";
// name -> what opens it, run in the page with a = the game, tap(words) = press the key that says so
// a made-up Logitech G920: its page is another one than a controller's
const RIM = "const G = { id: 'Logitech G920 Driving Force Racing Wheel USB (Vendor: 046d Product: c262)', index: 0, connected: true, mapping: '', axes: [0, 1, 1, 0, 0, 1, 0, 0, 0, 1.2857], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }, was = navigator.getGamepads.bind(navigator); window.padsBack = () => { navigator.getGamepads = was; window.padsBack = null; }; navigator.getGamepads = () => [G]; ";
const MENU = {
  "camp": "a.goTo('crawl')", "racing": "a.goTo('race')", "demolition": "a.goTo('derby')",
  "ways to play": "a.goTo('crawl'); tap('Ways to play')",
  "how to drive": "a.how()", "settings": "a.home(); a.settingsSheet()", "controller": "a.home(); a.settingsSheet(); a.padUI.sheet()", "friends": "a.home(); a.onlineSheet()", "friends online": "a.home(); a.params.set('server', 'http://127.0.0.1:9'); a.onlineSheet(); a.params.delete('server')", "logbook": "a.home(); a.logbook()",
  "steering wheel": RIM + "a.home(); a.settingsSheet(); await until(() => a.padUI.pads.poll() && a.padUI.pads.rim); a.padUI.sheet(); await until(() => document.querySelector('.pad-test') && /Clutch/.test(a.sheet.textContent))",
  "garage lot": "a.garage()", "garage lot, long name": "a.save.rig = 'ford-bronco-raptor' in RIG ? 'ford-bronco-raptor' : a.save.rig; a.save.fav = ['jeep-wrangler-jl', 'kestrel', 'm1-abrams']; a.garage()",
  "garage lot, heavy": "a.save.rig = 'm1-abrams'; a.garage(false, null, null, null, 'heavy')", "garage shop": "a.garage(); tap('Mods')", "garage shop, gear": "a.garage(); tap('Gear')", "garage shop, reset": "a.garage(); tap('Mods'); tap('Reset to factory')",
  "garage from racing": "a.goTo('race'); tap('Garage')", "garage from demolition": "a.goTo('derby'); tap('Garage')",
  "a rival's garage": "a.raceScreen(); tap('Change rig and setup')", "a rival's shop": "a.raceScreen(); tap('Change rig and setup'); tap('Mods')",
  "events": "a.goTo('race'); a.save.pitList = true; a.home(); tap('Tracks')", "race": "a.raceScreen()", "records": "a.goTo('race'); tap('Records')", "records, full": "a.save.best.k6 = { time: 1265, rig: 'jeep-wrangler-jl' }; a.save.raceBest = { k12: { pos: 2, of: 8, level: 'medium', rig: 'toyota-trd-pro', time: 512 } }; a.save.best.t1 = { time: 900, rig: 'jeep-wrangler-jl' }; a.goTo('race'); if (!/2 best times/.test(a.menu.textContent)) throw new Error('the Records place counts the times'); tap('Records'); const T = a.sheet.textContent; if (!/Best time/.test(T) || /Revenge/.test(T)) throw new Error('Records lists the tracks and no trail: ' + T)", "derby": "a.derbyScreen()", "arenas": "a.save.arenaList = true; a.goTo('derby'); tap('Arena')", "fight posters": POSTERS, "arena on the drum": POSTERS + DRUM, "fight card": POSTERS + DRUM + GATE, "fight card, waves": "a._derbySave().game = 'waves';" + POSTERS + DRUM + GATE, "ways to win": "a.goTo('derby'); tap('Ways to win')",
  "hunted": "a.huntScreen()", "the hideout": "a.goTo('heist')", "heist jobs": "a.goTo('heist'); a.save.heist.list = true; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'board').click()", "heist plan": "a.goTo('heist'); a.save.heist.list = true; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click()",
  "heist model": "a.goTo('heist'); a.save.heist.list = false; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'board').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ", "heist model, one job": "a.goTo('heist'); a.save.heist.list = false; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'board').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); document.querySelector('.job-tile').click()",
  "heist big score, pieces": "a.goTo('heist'); a.save.heist.list = false; a.save.heist.prep = {}; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'board').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); document.querySelector('.job-tile.big').click()", "heist big score, ready": "a.goTo('heist'); a.save.heist.list = false; a.save.heist.prep = { [a.save.heist.city]: { truck: 1, tram: 1, prison: 1 } }; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'board').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); document.querySelector('.job-tile.big').click()",
  "heist model, door": "a.goTo('heist'); a.save.heist.list = false; a._planAt = 'door'; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ", "heist model, exit": "a.goTo('heist'); a.save.heist.list = false; a._planAt = 'exit'; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ", "heist model, swap": "a.goTo('heist'); a.save.heist.list = false; a._planAt = 'swap'; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ", "heist model, crew": "a.goTo('heist'); a.save.heist.list = false; a._planAt = 'crew'; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ", "heist model, gadget": "a.goTo('heist'); a.save.heist.list = false; a._planAt = 'gadget'; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'plan').click(); await until(() => a.tableView && a.tableView.jobsKey && a.tableView.seen); ",
  "heist shop": "a.goTo('heist'); a.save.heist.total = 6e6; [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'spend').click()",
  "heist friends": "a.goTo('heist'); [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'friends').click()", "heist posters": "a.goTo('heist'); [...document.querySelectorAll('.spot')].find(b => b.dataset.id === 'wanted').click()", "trail list": "a.goTo('crawl'); a.save.tripList = true; a.pickTrail()", "rally car": "a.home(); a._rallyAsk('k50')",
  "trail map": "a.goTo('crawl'); a.save.tripList = false; a.pickTrail()", "trail land": "a.goTo('crawl'); a.save.tripList = false; a.pickTrail(); await wait('.trip-card'); document.querySelector('.trip-card[data-id=\"t34\"]').click(); await until(() => a.menu.dataset.step === 'land')",
  "trailhead board": "a.goTo('crawl'); a.save.tripList = false; a.pickTrail(); await wait('.trip-card'); document.querySelector('.trip-card[data-id=\"t34\"]').click(); await until(() => a.menu.dataset.step === 'land'); tap('To the trailhead'); await until(() => a.menu.dataset.step === 'board')",
};
const R = "trail: 't34', length: 9000, time: 1843, clean: 4, total: 6, names: ['Hell\\'s Gate', 'Tip Over Challenge'], rig: g.rig.id, gear: [], resets: 2, ci: 61, skipped: false";
// these are on the 3D picture itself, so they get a real one
const PIT = {
  "pit wall": "a.goTo('race'); a.save.pitList = false; a.home(); tap('Tracks'); await until(() => a.menu.dataset.step === 'map' && document.querySelector('.pit-sheet'))", "pit wall track": "a.goTo('race'); a.save.pitList = false; a.home(); tap('Tracks'); await wait('.pit-sheet'); document.querySelector('.pit-sheet[data-id=\"k1\"]').click(); await until(() => a.menu.dataset.step === 'land')", "pit wall grid": "a.goTo('race'); a.save.pitList = false; a.home(); tap('Tracks'); await wait('.pit-sheet'); document.querySelector('.pit-sheet[data-id=\"k1\"]').click(); await until(() => a.menu.dataset.step === 'land'); tap('To the grid'); await until(() => !document.querySelector('.pit-board').hidden)"
};
const DRIVE = {
  "paused": "g.togglePause()", "paused, settings below": "g.togglePause(); a.sheet.querySelector('.sheet-box').scrollTop = 1e4", "controller from a drive": "g.togglePause(); a.padUI.sheet()",
  "change rig": "g.togglePause(); tap('Change rig')", "change gear": "g.togglePause(); tap('Change rig'); tap('Mods')",
  "trail result": "g.done = true; a.finished({ " + R + ", score: { got: 41, of: 60, plus: 3 } })",
  "race result": "g.done = true; a.raceDone({ " + R + ", race: { level: 'medium', pos: 2, of: 4, fin: 9000, rows: [1, 2, 3, 4].map(k => ({ name: 'Montgomery ' + k, rig: 'ford-bronco', me: k === 2, done: k < 4, time: 1800 + k * 9, behind: 900, resets: k, wrecked: 0 })) } })",
  "jobs result": "g.done = true; a.jobsDone({ " + R + ", jobs: { total: 2400, jobs: [1, 2, 3, 4].map(k => ({ rig: 'ford-bronco', done: k < 4, what: 'Nose down in a wash', how: 'strap', t: 90, score: { total: 800, quick: 200, heavy: 100, first: 50 } })) } })",
};
const args = (process.argv[2] || "").split(",").filter(Boolean), views = VIEWS.filter(v => args.includes(v[0])), names = args.filter(x => !VIEWS.some(v => v[0] === x)), SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const want = n => !names.length || names.some(x => n.includes(x)), s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

// in the page: what is wrong with the keys of the screen that is up
const measure = async () => {
  const sheet = document.getElementById("sheet"), menu = document.getElementById("menu"), scope = sheet.hidden ? menu : sheet, out = [], W = innerWidth, H = innerHeight, settle = () => new Promise(r => requestAnimationFrame(() => r()));
  const shown = e => { const c = getComputedStyle(e); return e.getClientRects().length && c.visibility !== "hidden" && +c.opacity > 0.05; }, name = e => (e.getAttribute("aria-label") || e.textContent || e.className).trim().replace(/\s+/g, " ").slice(0, 32), what = e => !e ? "nothing" : e === document.body || e === document.documentElement ? "the page" : (e.closest("button") && name(e.closest("button")) ? "key " + name(e.closest("button")) : "." + String(e.className.baseVal ?? e.className).split(" ")[0] + " " + e.tagName.toLowerCase());
  const all = [...scope.querySelectorAll("button, select, input, a[href], summary")].filter(e => shown(e) && getComputedStyle(e).pointerEvents !== "none"), slides = e => { for (let p = e.parentElement; p && p !== scope.parentElement; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll/.test(c.overflowY + c.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; } return null; };
  for (const e of all) {
    if (slides(e)) { e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); let r = e.getBoundingClientRect(), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (!(t && e.contains(t))) e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); }
    const r = e.getBoundingClientRect(), lab = e.closest("label") || e; if (r.width < 2) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) { if (r.height < H) out.push(name(e) + ": off the screen " + [r.left, r.top, r.right, r.bottom].map(Math.round)); continue; }
    const at = [[0.5, 0.5], [0.15, 0.25], [0.85, 0.25], [0.15, 0.75], [0.85, 0.75]].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)), over = at.filter(t => !(t && (e.contains(t) || lab.contains(t) || e.tagName === "INPUT" && t.contains(e))));
    if (over.length) out.push(name(e) + ": " + (over.length > 2 ? "covered" : "partly covered") + " by " + what(over[0]));
    if (e.tagName === "BUTTON" && !e.closest(".lot-mine") && Math.min(r.height, r.width) < 28) out.push(name(e) + ": only " + Math.round(r.width) + " x " + Math.round(r.height));
    if (e.tagName === "BUTTON" && !e.matches(".card-pick, .spot") && e.scrollWidth > e.clientWidth + 2) out.push(name(e) + ": its words run out of it");
  }
  // text under something: the headings and figures that do not scroll
  for (const e of scope.querySelectorAll("h1, h2, h3, .lot-figs b, .lot-info .sub, .seat-room")) { if (!shown(e) || !e.textContent.trim() || slides(e)) continue; const r = e.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < -1) { out.push("words " + name(e) + ": off the screen"); continue; } const t = document.elementFromPoint(r.left + Math.min(r.width / 2, 40), (r.top + r.bottom) / 2); if (t && !e.contains(t) && !t.contains(e) && t.closest("button, .lot-rail, .lot-info") && !(t.closest("button") || { contains: () => false }).contains(e)) out.push("words " + name(e) + ": covered by " + what(t)); }
  for (const e of scope.querySelectorAll(".places, .camp-row, .lot-info, .set-jump, .lot-acts, .bar")) if (shown(e) && (e.scrollWidth > e.clientWidth + 1 || e.matches(".lot-info") && e.scrollHeight > e.clientHeight + 1)) out.push("." + e.className.split(" ")[0] + ": too small for what is in it, " + [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]);
  await settle(); return [...new Set(out)];
};
// in the page: what is wrong with the words of it
const words = async () => {
  const sheet = document.getElementById("sheet"), menu = document.getElementById("menu"), scope = sheet.hidden ? menu : sheet, out = [], rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, mix = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])), ratio = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
  const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT); for (let n; (n = walk.nextNode());) {
    const e = n.parentElement, t = n.data.trim().replace(/\s+/g, " "), c = getComputedStyle(e); if (!t || !e.getClientRects().length || c.visibility === "hidden" || /SCRIPT|STYLE|OPTION/.test(e.tagName) || e.closest("svg, .sr, .pin, [aria-hidden=true]")) continue; const say = w => out.push("\"" + t.slice(0, 40) + "\" " + w + " ." + String(e.className).split(" ")[0] + " " + e.tagName.toLowerCase()), px = parseFloat(c.fontSize);
    if (/\bundefined\b|\bNaN\b|\[object|\bnull\b|Infinity/.test(t)) say("is nonsense");
    if (px < 11) say("is only " + px + " px");
    for (let p = e, k = 0; p && p !== scope && k < 3; p = p.parentElement, k++) { const q = getComputedStyle(p); if (/hidden|clip/.test(q.overflowX) && p.clientWidth && p.scrollWidth > p.clientWidth + 1) { const r = document.createRange(); r.selectNodeContents(n); if (r.getBoundingClientRect().right > p.getBoundingClientRect().right + 1) say("is cut off"); break; } if (/auto|scroll/.test(q.overflowX)) break; }
    let see = 1; const back = []; let pic = false; for (let p = e; p; p = p.parentElement) { const q = getComputedStyle(p); see *= +q.opacity; if (q.backgroundImage !== "none" || p.tagName === "CANVAS") { pic = true; break; } const b = rgb(q.backgroundColor); if (b[3] > 0) back.push(b); if (b[3] >= 0.99) break; } if (pic || !back.length || back[back.length - 1][3] < 0.99) continue;      // (over a picture there is no one colour to measure against)
    const bg = back.reduceRight((u, b) => mix(b, u), [0, 0, 0]), f = rgb(c.color); f[3] *= see; const k = ratio(mix(f, bg), bg), off = e.closest("button:disabled, .off, [aria-disabled=true]"), need = off || px >= 24 || px >= 18.6 && +c.fontWeight >= 700 ? 3 : 4.5; if (k < need) say("is faint, " + k.toFixed(1) + " to 1");
  }
  return [...new Set(out)];
};
const helpers = () => {
  window.until = async (f, ms = 60000) => { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) throw new Error("waited for " + f); await new Promise(r => setTimeout(r, 30)); } }; window.wait = q => window.until(() => document.querySelector(q));
  window.tap = t => { const S = document.getElementById("sheet"), b = [...(S.hidden ? document.getElementById("menu") : S).querySelectorAll("button")].find(b => b.getClientRects().length && ([b, ...b.querySelectorAll("b")].some(x => x.textContent.trim() === t))); if (!b) throw new Error("no key says " + t); b.click(); };
};
let bad = 0, seen = new Map(), screens = 0;
const start = { rig: "jeep-wrangler-jl", gearMine: 1, gear: ["winch", "nitrous", "thrusters"], last: "t34", recent: ["ford-bronco", "tumbler", "tesla-roadster"], best: { k5: { time: 101, rig: "red-bull-rb1" } }, settings: { quality: "low", sound: false, music: "off" } };
const open = async (touch, q, live) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: touch, hasTouch: touch, reducedMotion: "reduce" }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(process.env.STACK ? e.stack : e.message));
  await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify(v)); }, start); await page.addInitScript(helpers);
  // the pictures behind the menus take seconds a frame without a graphics chip, and this is about the keys
  if (!live) await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) && this.className === "rig-live" ? null : g.call(this, t, ...a); }; });
  await page.goto(s.url + "?hook=1" + q); await page.waitForFunction(q => window.__rh && (q ? __rh.game && __rh.game.running : __rh.state === "menu"), !!q, { timeout: 120000 }); await page.evaluate(() => { if (window.RH_OPENING) RH_OPENING.end(); window.__rh.persist = () => {}; }); return page;
};
const check = async (page, touch, list, before) => {
  await page.evaluate(async () => { window.__RIG = (await import("./js/rigs.js")).RIG; window.__save = JSON.stringify(window.__rh.save); });
  for (const [view, w, h, t, safe, pad] of VIEWS) {
    if (t !== touch || views.length && !views.some(v => v[0] === view)) continue;
    await page.setViewportSize({ width: w, height: h }); await page.evaluate(([sa, pad]) => { const r = document.documentElement.style; ["t", "r", "b", "l"].forEach((k, i) => r.setProperty("--safe-" + k, sa[i] + "px")); window.__rh.padUI.show && 0; document.body.classList.toggle("pad", !!pad); }, [safe, pad]);
    for (const [name, code] of Object.entries(list)) {
      if (!want(name)) continue; let out; screens++;
      try { await page.evaluate(() => window.padsBack && window.padsBack()); await page.evaluate(before); await page.evaluate(([c, pad]) => new (Object.getPrototypeOf(async function () {}).constructor)("a", "g", "RIG", c + "; await new Promise(r => setTimeout(r, 60)); document.body.classList.toggle('pad', " + !!pad + ");")(window.__rh, window.__rh.game, window.__RIG), [code, pad]); await page.waitForTimeout(80); out = await page.evaluate(process.env.WORDS ? words : measure); } catch (e) { out = ["did not open: " + String(e.message).split("\n")[0]]; }
      if (SHOTS && (out.length || process.env.SHOTS_ALL)) await page.screenshot({ path: SHOTS + "/" + (name + "_" + view).replace(/[^a-z0-9_-]+/gi, "-") + ".png" });
      if (out.length) bad++; for (const o of out) { const k = name + " | " + o; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(view); }
    }
  }
  if (page.errs.length) { bad++; console.log("page errors: " + [...new Set(page.errs)].slice(0, 4).join("; ")); } await page.context().close();
};
const MENU_BACK = () => { const a = window.__rh, S = JSON.parse(window.__save); a.closeSheet(); a._editOff(); for (const k of Object.keys(a.save)) if (!(k in S)) delete a.save[k]; Object.assign(a.save, S); a.place = "crawl"; a.mode = ""; };
const DRIVE_BACK = () => { const a = window.__rh, g = a.game, S = JSON.parse(window.__save); a._swap = null; a._picking = null; a.clearDrive(); Object.assign(a.save, S); g.done = false; g.running = false; };
await Promise.all([true, false].flatMap(touch => { const any = VIEWS.some(v => v[3] === touch && (!views.length || views.includes(v))); if (!any) return [];
  return [Object.keys(MENU).some(want) && open(touch, "").then(p => check(p, touch, MENU, MENU_BACK)), Object.keys(PIT).some(want) && open(touch, "", true).then(p => check(p, touch, PIT, MENU_BACK)), Object.keys(DRIVE).some(want) && open(touch, "&trail=t34&rig=jeep-wrangler-jl&gear=winch,nitrous").then(p => check(p, touch, DRIVE, DRIVE_BACK))]; }));
await browser.close(); s.close?.();
for (const [k, v] of seen) console.log(k + "   (" + v.join(", ") + ")");
console.log(screens + " screens looked at, " + bad + " with something wrong."); if (bad) process.exit(1); console.log("Menu cover check passed."); process.exit(0);
