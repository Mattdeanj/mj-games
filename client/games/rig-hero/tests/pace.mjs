// The frame-rate keeper (js/pace.js) against made-up devices: each has a fixed cost per frame plus a cost for the
// pixels it fills, and a screen that shows a frame on the next 60 Hz tick (or the next 30 Hz one, capped).
//   node tests/pace.mjs
import { Pace } from "../js/pace.js";
function device(fixed, fill, { tick = 1000 / 60, quality = "medium", saved, seconds = 120, change } = {}) {
  const app = { settings: saved ? { pace: { [quality]: saved } } : {}, persist() { this.saved = true; } };
  const p = new Pace(app, quality); let now = 0, low = 1, sizes = 0, lastScale = p.scale; const tail = [];
  while (now < seconds * 1000) {
    if (change && now > change.at) { fixed = change.fixed; fill = change.fill; }
    const cost = fixed + fill * p.scale * p.scale, dt = Math.max(1, Math.ceil(cost / tick - 1e-9)) * tick;
    now += dt; p.frame(now, false);
    if (p.scale !== lastScale) { sizes++; lastScale = p.scale; }
    low = Math.min(low, p.scale);
    if (now > (seconds - 20) * 1000) tail.push(dt);
  }
  p.dispose();
  return { scale: p.scale, low, sizes, fps: 1000 / (tail.reduce((a, b) => a + b, 0) / tail.length), app, used: app.resScale };
}
let bad = 0;
const check = (name, ok, note) => { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + note + ")"); if (!ok) bad++; };
{ const r = device(4, 8); check("a device with room to spare keeps the full picture", r.scale === 1 && r.sizes === 0, "scale " + r.scale + ", " + r.sizes + " changes"); }
{ const r = device(5, 20); check("a device that is slow at full size gets a smaller picture and 60 a second", r.scale < 1 && r.scale >= 0.55 && r.fps > 57, "scale " + r.scale.toFixed(2) + ", " + r.fps.toFixed(0) + " fps, " + r.sizes + " changes in two minutes"); }
{ const r = device(5, 20); check("it does not keep changing size once settled", r.sizes <= 12, r.sizes + " changes in two minutes"); }
{ const r = device(6, 60); check("a very slow device goes to the smallest picture and stays", Math.abs(r.scale - 0.55) < 0.07, "scale " + r.scale.toFixed(2) + ", " + r.fps.toFixed(0) + " fps"); }
{ const r = device(4, 8, { tick: 1000 / 30 }); check("a screen capped at 30 a second keeps the full picture", r.scale === 1, "scale " + r.scale + ", lowest tried " + r.low.toFixed(2)); }
{ const r = device(24, 6); check("a device held back by something other than pixels keeps the full picture", r.scale === 1, "scale " + r.scale + ", lowest tried " + r.low.toFixed(2)); }
{ const r = device(5, 20, { change: { at: 40000, fixed: 4, fill: 8 }, seconds: 180 }); check("the full picture comes back when the load goes away", r.scale === 1, "scale " + r.scale.toFixed(2)); }
{ const r = device(5, 20); const k = r.app.settings.pace && r.app.settings.pace.medium; const again = device(5, 20, { saved: k, seconds: 5 }); check("the next drive starts where this one settled", k < 1 && again.low <= k + 1e-6 && again.fps > 50, "saved " + k + ", next drive from " + again.scale.toFixed(2)); }
{ const r = device(5, 20, { quality: "low" }); check("on Low the picture goes no lower than half its size", r.used === r.scale && r.low >= 0.5 - 1e-9, "scale " + r.scale.toFixed(2)); }
// High's dial: each step up costs more; it goes up while there is room, and goes before any sharpness does
{ const dial = (cost, saved) => { const app = { settings: saved === undefined ? {} : { rich: saved }, persist() {} }, p = new Pace(app, "high"); let now = 0, low = 1, moves = 0, was = p.rich, top = p.rich; for (; now < 180000;) { now += Math.max(1, Math.ceil(cost(p) * 60 / 1000 - 1e-9)) * 1000 / 60; p.frame(now, false, 25); low = Math.min(low, p.scale); top = Math.max(top, p.rich); if (p.rich !== was) { moves++; was = p.rich; } } p.dispose(); return { rich: p.rich, low, moves, top, kept: app.settings.rich }; };
  const a = dial(() => 6), b = dial(p => 11 + p.rich * 3), c = dial(p => 6 + p.rich * 4 + 16 * p.scale * p.scale), d = new Pace({ settings: {} }, "medium");
  check("High turns everything on where there is room, and remembers it", a.rich === 3 && a.low === 1 && a.kept === 3, JSON.stringify(a));
  check("High keeps what fits, without losing sharpness or flickering", b.low === 1 && b.moves <= 12, JSON.stringify(b));
  check("High gives up the extras before sharpness", c.rich === 0 && c.low < 1, JSON.stringify(c));
  check("no other setting has the dial", d.rich === 0, "" + d.rich); }
// the extra sharpness for a slow rig on a device with room
function crawl(fixed, fill, speedAt, seconds = 60) {
  const app = { settings: {}, persist() {} }, p = new Pace(app, "medium"), tick = 1000 / 60; let now = 0, top = 0, slowFrames = 0, n = 0, sizes = 0, last = 0;
  while (now < seconds * 1000) { const cap = 1.5 + 0.5 * (app.resExtra || 0), cost = fixed + fill * (cap / 1.5) ** 2 * p.scale * p.scale, dt = Math.max(1, Math.ceil(cost / tick - 1e-9)) * tick; now += dt; p.frame(now, false, speedAt(now / 1000)); top = Math.max(top, p.extra); if (p.extra !== last) { sizes++; last = p.extra; } if (now > (seconds - 20) * 1000) { n++; if (dt > tick * 1.01) slowFrames++; } }
  return { extra: p.extra, top, scale: p.scale, slow: slowFrames / n, sizes };
}
{ const r = crawl(4, 5, () => 3); check("a slow rig on a device with room gets the sharpest picture", r.extra === 1 && r.scale === 1 && r.slow === 0, "extra " + r.extra + ", " + r.sizes + " changes"); }
{ const r = crawl(4, 5, () => 30); check("a fast rig gets none of it", r.top === 0, "most extra " + r.top); }
{ const r = crawl(4, 5, t => t < 30 ? 3 : 30); check("it goes as soon as the rig speeds up", r.top === 1 && r.extra === 0, "most " + r.top + ", then " + r.extra); }
{ const r = crawl(4, 9.5, () => 3, 120); check("a device with only a little room keeps what it can hold, at 60 a second", r.extra < 1 && r.extra > 0 && r.scale === 1 && r.slow < 0.08, "extra " + r.extra + " (tried " + r.top + "), " + (r.slow * 100).toFixed(1) + "% slow frames, " + r.sizes + " changes in two minutes"); }
{ const r = crawl(5, 20, () => 3); check("a device already short of room gets none", r.top === 0 && r.scale < 1, "extra " + r.top + ", scale " + r.scale.toFixed(2)); }
console.log(bad ? bad + " failed" : "Pace checks passed.");
process.exit(bad ? 1 : 0);
