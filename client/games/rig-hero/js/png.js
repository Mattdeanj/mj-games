// Minimal PNG reader for the trail data: 8-bit RGB / grey and 16-bit grey, non-interlaced.
// The browser's own decoder drops 16-bit samples to 8, and heights need all 16.
import { unzlibSync } from "../vendor/fflate.min.js";

export function decodePNG(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8, w = 0, h = 0, depth = 8, ctype = 0;
  const idat = []; let total = 0;
  while (p < b.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (type === "IHDR") { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = b[p + 16]; ctype = b[p + 17]; }
    else if (type === "IDAT") { idat.push(b.subarray(p + 8, p + 8 + len)); total += len; }
    else if (type === "IEND") break;
    p += len + 12;
  }
  const ch = ctype === 2 ? 3 : ctype === 6 ? 4 : ctype === 4 ? 2 : 1;
  const z = new Uint8Array(total); let o = 0;
  for (const c of idat) { z.set(c, o); o += c.length; }
  const bps = depth / 8, bpp = ch * bps, stride = w * bpp;
  const raw = unzlibSync(z, { out: new Uint8Array((stride + 1) * h) });
  const out = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], ri = y * (stride + 1) + 1, oi = y * stride, up = oi - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[oi + x - bpp] : 0, bb = y ? out[up + x] : 0, c = (y && x >= bpp) ? out[up + x - bpp] : 0;
      let v = raw[ri + x];
      if (f === 1) v += a; else if (f === 2) v += bb; else if (f === 3) v += (a + bb) >> 1;
      else if (f === 4) { const pa = Math.abs(bb - c), pb = Math.abs(a - c), pc = Math.abs(a + bb - 2 * c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? bb : c); }
      out[oi + x] = v;
    }
  }
  if (depth === 16) {
    const d = new Uint16Array(w * h * ch);
    for (let i = 0, j = 0; i < d.length; i++, j += 2) d[i] = (out[j] << 8) | out[j + 1];
    return { w, h, ch, depth, data: d };
  }
  return { w, h, ch, depth, data: out };
}
