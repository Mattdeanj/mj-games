// The phone copy's own packing for the trail data (tools/rig-hero/artifact.mjs): the same numbers as the PNGs, to the bit, in a third
// less room. Each number is guessed from its neighbours (left + above - above left), and what the guess missed goes in with its low
// bytes together and its high bytes together, which squeezes far better than PNG's own way of it.
// "RHG1", channels, bits, width, height, a byte a channel for how it was guessed (0: not, 1: from above, 2: from all three), then zlib.
import { deflate } from "node:zlib";
import { promisify } from "node:util";
const squeeze = promisify(deflate);

// Added to js/png.js in the copy: PNGs are still read as before (the little landscapes have some).
export const OPEN = `
function openGrid(b) {
  const ch = b[4], depth = b[5], w = b[6] | b[7] << 8, h = b[8] | b[9] << 8, n = w * h, wide = depth === 16, raw = unzlibSync(b.subarray(10 + ch), { out: new Uint8Array(n * ch * (wide ? 2 : 1)) }), data = wide ? new Uint16Array(n * ch) : new Uint8Array(n * ch), row = w * ch;
  for (let c = 0, p = 0; c < ch; c++, p += wide ? 2 * n : n) {
    const how = b[10 + c];
    for (let y = 0, i = 0, o = c; y < h; y++) for (let x = 0; x < w; x++, i++, o += ch) {
      let v = wide ? raw[p + i] | raw[p + n + i] << 8 : raw[p + i];
      if (how) { v = (v >>> 1) ^ -(v & 1); if (y) v += data[o - row]; if (how === 2 && x) { v += data[o - ch]; if (y) v -= data[o - row - ch]; } }
      data[o] = v;
    }
  }
  return { w, h, ch, depth, data };
}
`;
export function addReader(was) {
  const at = "  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);\n"; if (was.split(at).length !== 2 || !was.includes("unzlibSync")) throw new Error("js/png.js no longer reads as it did: look at how the packed trail data is opened");
  return was.replace(at, () => at + "  if (b[0] === 82 && b[1] === 72 && b[2] === 71 && b[3] === 49) return openGrid(b);\n") + OPEN;
}
// png: the file. read: decodePNG with the reader above added. The packed file, or the PNG itself where that is no smaller.
export async function grid(png, read) {
  const { w, h, ch, depth, data } = read(png), n = w * h, wide = depth === 16, mask = wide ? 65535 : 255, row = w * ch;
  const plane = (c, how) => {
    const out = Buffer.alloc(wide ? 2 * n : n);
    for (let y = 0, i = 0, o = c; y < h; y++) for (let x = 0; x < w; x++, i++, o += ch) {
      let v = data[o]; if (how) { let g = y ? data[o - row] : 0; if (how === 2 && x) { g += data[o - ch]; if (y) g -= data[o - row - ch]; } const d = (v - g) << (32 - depth) >> (32 - depth); v = (d >= 0 ? 2 * d : -2 * d - 1) & mask; }
      out[i] = v; if (wide) out[n + i] = v >> 8;
    }
    return out;
  };
  const hows = [], planes = [];
  for (let c = 0; c < ch; c++) {
    if (wide) { hows.push(2); planes.push(plane(c, 2)); continue; }
    const all = [0, 1, 2].map(k => plane(c, k)), size = (await Promise.all(all.map(p => squeeze(p, { level: 6 })))).map(z => z.length), k = size.indexOf(Math.min(...size)); hows.push(k); planes.push(all[k]);
  }
  const out = Buffer.concat([Buffer.from("RHG1"), Buffer.from([ch, depth, w & 255, w >> 8, h & 255, h >> 8, ...hows]), await squeeze(Buffer.concat(planes), { level: 9, memLevel: 9 })]);
  const back = read(out); if (back.w !== w || back.h !== h || back.ch !== ch || back.depth !== depth || Buffer.compare(Buffer.from(back.data.buffer, back.data.byteOffset, back.data.byteLength), Buffer.from(data.buffer, data.byteOffset, data.byteLength))) throw new Error("a packed picture does not come back the same");
  return out.length < png.length ? out : png;
}
