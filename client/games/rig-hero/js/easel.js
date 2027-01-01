// The canvases the menus' 3D pictures are drawn on (the camp and the trail map, the other main menus, the garage), and the graphics
// contexts behind them. They are lent out and come back: a new menu is drawn on the canvas the last one left.
//
// Each picture used to bring a canvas and a context of its own (the owner, 2027-01-01: "I was just in the menu going between the
// different tabs listening to different theme music, and it crashed on me twice"). Two things went wrong with that. A phone is slow to
// take a context back, so quick taps piled them up. And three.js hangs a listener on every picture it uploads, which holds the
// renderer: a picture shared by every menu (the leaves of the trees) so held every camp there had ever been, about 15 MB a time, until
// the phone closed the page. A context that is used again can hold only itself.
//
// RULE: a menu picture never calls new THREE.WebGLRenderer. It takes `borrow(name)`, and in its dispose calls `sweep` first, lets go of its own
// things, and calls `giveBack` last. Check: tests/menu-memory.mjs.
import * as THREE from "../vendor/three.module.min.js";

const SPARE = 2, LEFT = 24;      // canvases kept for the next picture; how many things may be left on one before it is thrown away instead (three.js keeps about 16 for itself, for turning a sky into reflections)
const spare = [], KEEP = new Set(["width", "height", "data-engine"]);
let made = 0, thrown = 0;
const lost = r => { try { return r.getContext().isContextLost(); } catch (e) { return true; } };

// A renderer on a canvas of its own (`renderer.domElement`), of class `name`. Throws where there is no WebGL for it (tests/ turn it off by that name). What is listened for on the canvas ends with the loan.
export function borrow(name) {
  let r = null; while (spare.length && !r) { const q = spare.pop(); if (lost(q)) away(q); else r = q; }
  if (r) { r.domElement.className = name; if (!r.domElement.getContext("webgl2")) { away(r); throw new Error("No WebGL"); } }
  if (!r) { const c = document.createElement("canvas"); c.className = name; r = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: "low-power" }); made++; }
  const c = r.domElement, heard = []; c.addEventListener = (type, f, o) => { heard.push([type, f, o]); EventTarget.prototype.addEventListener.call(c, type, f, o); }; r._heard = heard;
  r.setRenderTarget(null); r.info.reset(); return r;
}
// Everything `scene` has put on the graphics chip, the pictures handed straight to a shader among them. They stay usable: another
// renderer that still wants one sends it again. Not a picture whose own copy has been let go (js/quality.js, letGo): that one could not.
export function sweep(renderer, scene) {
  const all = new Set(), take = t => { if (Array.isArray(t)) return t.forEach(take); if (!t || !t.isTexture) return; const im = t.image; if (t.isRenderTargetTexture || im && (im.width > 0 || Array.isArray(im)) && im.data !== null) all.add(t); };
  scene.traverse(o => {
    for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { for (const v of Object.values(m)) take(v); const U = renderer.properties.get(m).uniforms; if (U) for (const u of Object.values(U)) if (u) take(u.value); if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u) take(u.value); m.dispose(); }
    if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh || o.isLight && o.dispose) o.dispose(); if (o.skeleton) o.skeleton.dispose();
  });
  take(scene.background); take(scene.environment); for (const t of all) t.dispose();
}
function away(r) { thrown++; try { r.dispose(); r.forceContextLoss(); } catch (e) { /* already gone */ } r.domElement.width = r.domElement.height = 1; }
// A screen's worth of memory given up while a picture waits out of sight (45 MB on a phone). It has to be given a size again to be drawn.
export const shrink = r => { r.setPixelRatio(1); r.setSize(1, 1, false); };
export function giveBack(r) {
  if (!r._heard) return; const c = r.domElement; c.remove(); for (const [type, f, o] of r._heard) c.removeEventListener(type, f, o); delete c.addEventListener; r._heard = null; for (const a of [...c.attributes]) if (!KEEP.has(a.name)) c.removeAttribute(a.name);
  r.setRenderTarget(null); r.renderLists.dispose(); shrink(r); const M = r.info.memory, n = M.textures + M.geometries + r.info.programs.length;
 if (lost(r) || n > LEFT || spare.length >= SPARE) away(r); else spare.push(r);
}
// A drive begins: it needs all there is.
export function clearAway() { for (const r of spare.splice(0)) away(r); }
export const easel = () => ({ made, thrown, spare: spare.length });      // (for the checks)
