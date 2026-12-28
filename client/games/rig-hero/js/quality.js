// The three Graphics settings, and what an older save's choice becomes.
//
// Low is the bare minimum for a device that cannot keep up. Medium is everything the game drew up to the end of 2026
// (what was then called High; the lighter Medium of that time is gone). High is for a computer with a real graphics
// chip and is still being built: its key shows but cannot be pressed until HIGH_READY is true. `?high=1` opens it for
// trying out, and so does the test copy (`HIGH=1 node tools/rig-hero/artifact.mjs`), whose page sets window.RH_HIGH.
// No three.js in here, so tests/quality.mjs can run it in Node.
export const HIGH_READY = false;
export const GRAPHICS = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
export const HIGH_NOTE = "High is being built for gaming computers and is not ready yet.";
const LOOK = 2;      // which meaning of the three names a save was written under
const STRUGGLED = 0.6;      // the old Medium was already down to about its smallest picture on this device (js/pace.js)

const TEST = typeof window !== "undefined" && !!window.RH_HIGH;
export const highOpen = params => HIGH_READY || TEST || !!(params && params.get("high") === "1");

// Put a saved { quality, pace } right, in place. The old High is the new Medium, with the sharpness it had settled at.
// The old Medium becomes the new one too, except where that is too much: on a device that could not hold even the old
// one, or when the caller says so (`small`: a tablet, or split screen on a computer's small chip). Those go to Low.
export function settle(o, open = HIGH_READY, small = false) {
  if (o.look !== LOOK) {
    const p = o.pace || {};
    if (o.quality === "high") { o.quality = "medium"; if (o.pace) { o.pace = Object.assign({}, p, { medium: p.high || 1 }); delete o.pace.high; } }
    else if (o.quality === "medium" && (small || (p.medium > 0 && p.medium <= STRUGGLED))) o.quality = "low";
    o.look = LOOK;
  }
  if (o.quality !== undefined && (!GRAPHICS.some(l => l[0] === o.quality) || (o.quality === "high" && !open))) o.quality = "medium";
  return o;
}
// What a first-time player starts on. A tablet has a phone's chip and four times its pixels, so it starts on Low.
export const isTablet = (coarse, shortSide) => coarse && shortSide >= 700;
export const firstQuality = (coarse, shortSide) => isTablet(coarse, shortSide) ? "low" : TEST && !coarse ? "high" : "medium";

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
export const WEAK_NOTE = "That is the small chip built into the processor. If this computer also has a gaming card, open Windows Settings, then System, Display, Graphics, add your browser, choose High performance, and restart the browser.";
