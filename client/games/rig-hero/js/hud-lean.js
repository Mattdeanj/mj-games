// The HUD writes its read-outs every frame (js/hud.js `frame`), and most frames they say what they said the frame
// before. A write to the page costs a relayout even when nothing changed, so these read-outs drop a write of the text,
// class or label they already hold. Only for elements nothing else writes to.
const text = Object.getOwnPropertyDescriptor(Node.prototype, "textContent"), cls = Object.getOwnPropertyDescriptor(Element.prototype, "className");
function lean(el) {
  if (!el || el._lean) return; el._lean = true;
  let t = text.get.call(el), c = cls.get.call(el); const attr = new Map();
  Object.defineProperty(el, "textContent", { configurable: true, get: () => text.get.call(el), set: v => { v = String(v); if (v !== t) { t = v; text.set.call(el, v); } } });
  Object.defineProperty(el, "className", { configurable: true, get: () => cls.get.call(el), set: v => { v = String(v); if (v !== c) { c = v; cls.set.call(el, v); } } });
  el.setAttribute = (k, v) => { v = String(v); if (attr.get(k) !== v) { attr.set(k, v); Element.prototype.setAttribute.call(el, k, v); } };
}
export function leanHud(hud) {
  for (const el of [hud.speed, hud.range, hud.time, hud.dist, hud.ground, hud.tires, hud.tilt && hud.tilt.firstChild, hud.tilt && hud.tilt.lastChild, ...(hud.tireEls || [])]) lean(el);
}
