// The three Graphics settings, and what an older save's choice becomes.
//
// Low is the bare minimum for a device that cannot keep up. Medium is everything the game drew up to the end of 2026
// (what was then called High; the lighter Medium of that time is gone). High is for a computer with a real graphics
// chip (open since 2026-12-28, on the owner's word). Nobody is moved to it: it has to be picked. The test copy
// (`HIGH=1 node tools/rig-hero/artifact.mjs`) sets window.RH_HIGH, and a computer starts on it there.
// No three.js in here, so tests/quality.mjs can run it in Node.
export const HIGH_READY = true;
export const GRAPHICS = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
// A phone or tablet has names of its own (owner, 2027-01-02: Medium "was running really slow ... make medium the new high
// for phones"). Its High is a computer's Medium, and its Medium is "lite": the same picture without what costs the most
// and shows the least. In code "lite" is anything but Low (`!== "low"`), less what is asked for by name (`=== "lite"`).
export const PHONE_GRAPHICS = [["low", "Low"], ["lite", "Medium"], ["medium", "High"]];
// `?high=1` opens a computer's High there, for trying out.
export const phoneLevels = params => POCKET && !(params && params.get("high") === "1");
export const graphicsFor = phone => phone ? PHONE_GRAPHICS : GRAPHICS;
export const graphicsName = (q, phone) => (graphicsFor(phone).find(l => l[0] === q) || ["", "?"])[1];
export const HIGH_NOTE = "High is being built for gaming computers and is not ready yet.";
const LOOK = 3;      // which meaning of the three names a save was written under
const STRUGGLED = 0.6;      // the old Medium was already down to about its smallest picture on this device (js/pace.js)

// A phone or tablet on High. It has a computer's look but not its memory: iOS closes a page that holds too much (High held
// 1.5 GB on the Amazon road), so there the shadow, ground, leaf and cloud pictures are half as wide, and the page's own copy
// of a picture is let go once the graphics chip has it. `?pocket=1` or `0` tries either on any device.
export const POCKET = typeof window !== "undefined" && (p => p === "1" || (p !== "0" && matchMedia("(pointer: coarse)").matches))(new URLSearchParams(location.search).get("pocket"));
export function letGo(t) {
  if (POCKET) t.onUpdate = () => { const im = t.image; t.onUpdate = null; if (!im) return; if (im.close) im.close(); else if (im.getContext) im.width = im.height = 0; else if (im.data) im.data = null; };
  return t;
}
// A phone that High closes comes back to the start with no word of why, and would close again on the next drive. So a drive
// on High there leaves a note until it has run for a while; a note still lying there when the game opens means it was closed.
const NOTE = "rig-hero-high-try", HELD = 25000;
export const Trial = {
  t: 0,
  begin() { clearTimeout(this.t); try { localStorage.setItem(NOTE, "1"); } catch (e) { /* private mode */ } if (!this.on) { this.on = true; addEventListener("pagehide", () => this.end()); document.addEventListener("visibilitychange", () => { if (document.hidden) this.end(); }); } },
  running() { clearTimeout(this.t); this.t = setTimeout(() => this.end(), HELD); },
  end() { clearTimeout(this.t); try { localStorage.removeItem(NOTE); } catch (e) { /* private mode */ } },
  closed() { let n = null; try { n = localStorage.getItem(NOTE); } catch (e) { /* private mode */ } this.end(); return n === "1"; },
};
export const CALMED = "High was too much for this device last time, so Graphics is back on Medium.";
// Fills texture `t` with a picture brought down to `size`, its see-through part kept apart from its colours (a canvas would mix them).
export function fetchSmall(t, url, size) {
  fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then(b => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none", imageOrientation: "flipY", resizeWidth: size, resizeHeight: size, resizeQuality: "high" }))
    .then(im => { if (t.image) t.dispose(); t.flipY = false; t.image = im; t.needsUpdate = true; letGo(t); }).catch(() => {});
  return t;
}

const TEST = typeof window !== "undefined" && !!window.RH_HIGH;
export const highOpen = params => HIGH_READY || TEST || !!(params && params.get("high") === "1");

// Put a saved { quality, pace } right, in place. The old High is the new Medium, with the sharpness it had settled at.
// The old Medium becomes the new one too, except where that is too much: on a device that could not hold even the old
// one, or when the caller says so (`small`: a tablet, or split screen on a computer's small chip). Those go to Low.
// 3 (2027-01-02): on a phone (`phone`) Medium is the lighter one, and both the old Medium's picture and a computer's High are High.
export function settle(o, open = HIGH_READY, small = false, phone = false) {
  if (!(o.look >= 2)) {
    const p = o.pace || {};
    if (o.quality === "high") { o.quality = "medium"; if (o.pace) { o.pace = Object.assign({}, p, { medium: p.high || 1 }); delete o.pace.high; } }
    else if (o.quality === "medium" && (small || (p.medium > 0 && p.medium <= STRUGGLED))) o.quality = "low";
  }
  if (phone && o.look !== LOOK) { if (o.quality === "medium") o.quality = "lite"; else if (o.quality === "high") o.quality = "medium"; }
  o.look = LOOK;
  if (!phone && o.quality === "lite") o.quality = "medium";      // (a computer has no such level)
  if (phone) { if (o.quality === "high") o.quality = "medium"; if (o.quality !== undefined && !PHONE_GRAPHICS.some(l => l[0] === o.quality)) o.quality = "lite"; return o; }
  if (o.quality !== undefined && (!GRAPHICS.some(l => l[0] === o.quality) || (o.quality === "high" && !open))) o.quality = "medium";
  return o;
}
// What a first-time player starts on. A tablet has a phone's chip and four times its pixels, so it starts on Low.
export const isTablet = (coarse, shortSide) => coarse && shortSide >= 700;
export const firstQuality = (coarse, shortSide) => isTablet(coarse, shortSide) ? "low" : coarse ? "lite" : TEST ? "high" : "medium";

// Which graphics chip is drawing the game. A gaming laptop has two, and Windows decides which one a browser gets: a page
// can only ask (js/app.js asks for the strong one), so Settings shows the answer. Returns { name, weak } or null.
export function chipOf(gl) {
  let s = ""; try { const x = gl.getExtension("WEBGL_debug_renderer_info"); s = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ""); } catch (e) { /* the browser will not say */ }
  return chipName(s);
}
export function chipName(s) {
  const a = /^ANGLE \([^,]*, (.*), [^,]*\)$/.exec(s); let n = a ? a[1] : s;
  n = n.replace(/^ANGLE Metal Renderer: /, "").replace(/ \(0x[0-9a-f]+\)/i, "").replace(/ Direct3D.*$/, "").replace(/\((TM|R)\)/gi, "").replace(/\/PCIe.*$/, "").replace(/\s+/g, " ").trim();
  if (!n || /^webkit webgl$|^mozilla$/i.test(n)) return null;
  // the small chip built into the processor, or no chip at all: Intel's other than Arc cards, AMD's with no model or a number ending in M under the RX name
  const weak = /swiftshader|llvmpipe|basic render/i.test(n) || (/intel/i.test(n) && !/arc a?\s?[ab]?\d{3}/i.test(n)) || (/radeon/i.test(n) && !/\b(rx|pro|r9|vii)\b/i.test(n));
  return { name: n, weak };
}
export const WEAK_NOTE = "That is the small chip built into the processor. If this computer also has a gaming card, open Windows Settings, then System, Display, Graphics, add your browser, choose High performance, then close every browser window and start it again.";
// What a computer starts on the first time, from the chip that draws: an older built-in chip, or none, starts on Low. Newer ones
// (Radeon 640M and up, Iris Xe, Arc) and every card of its own hold Medium, and js/pace.js does the fine part. Nobody is put on
// High, and what a player has picked is never changed. A chip the browser won't name is taken for a good one.
export function startOn(chip) {
  if (!chip || !chip.weak) return "medium";
  return /radeon.*\b(6[4-9]|[7-9]\d)0M\b|iris.* xe|\barc\b/i.test(chip.name) ? "medium" : "low";
}
// What the game is open in. A game installed from a browser (its own window and icon) is still that browser: the same program,
// graphics chip and settings. So what makes one faster does the same for the other, and Windows wants the browser's name for both.
export function shellOf(ua, brands = [], app = false) {
  const has = re => brands.some(b => re.test(b.brand)) || re.test(ua), name = has(/Electron\//) && !has(/Claude/) ? "Rig Hero" : has(/Claude/) ? "Claude" : has(/Edg\/|Microsoft Edge/) ? "Microsoft Edge" : has(/OPR\/|Opera/) ? "Opera" : has(/Brave/) ? "Brave" : has(/Firefox\//) ? "Firefox" : has(/Chrome\/|Google Chrome/) ? "Google Chrome" : has(/Safari\//) ? "Safari" : "";
  if (name === "Rig Hero") return { name, app: false, own: true, text: "the Rig Hero app for Windows" };      // (a program of its own: desktop/rig-hero)
  return { name, app, text: (name || "This browser") + (app ? ", as an installed app" : "") };
}
