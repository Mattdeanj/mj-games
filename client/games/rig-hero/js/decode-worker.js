// Unpacks trail data and photos off the main thread, so a new stretch of trail arriving does not stall a frame.
// js/work.js sends { id, op, a } and gets { id, r } back, or { id, err }.
import { cutTile, decodePNG } from "./unpack.js";
const OPS = {
  png(a) { const r = decodePNG(a.buf); return [r, [r.data.buffer]]; },
  // a pack of near ground: its two pictures read and cut into tiles
  pack(a) { const img = decodePNG(a.h), simg = decodePNG(a.s), r = a.o.base.map((b, k) => cutTile(img, simg, k, a.o)); return [r, r.flatMap(t => [t.h.buffer, t.s.buffer])]; },
  // a photo's pixels
  async photo(a) {
    const b = await createImageBitmap(new Blob([a.buf], { type: a.type })), c = new OffscreenCanvas(b.width, b.height), g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(b, 0, 0); b.close(); const r = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; return [r, [r.data.buffer]];
  },
};
self.onmessage = async e => {
  const { id, op, a } = e.data;
  try { const [r, move] = await OPS[op](a); self.postMessage({ id, r }, move); }
  catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); }
};
