// The heavy part of bringing ground in, with no page or three.js in it: the worker (js/decode-worker.js) runs it, and so does
// the page itself where there is no worker (js/work.js).
import { decodePNG } from "./png.js";
export { decodePNG };

const EVEN_PASSES = 12;                  // how many times over the stored steps are evened out on pavement
// Heights are stored in steps of q (2 cm), 1 m apart. On pavement those steps are a washboard: at 40 mph a stiff tyre
// meeting one loses a third of its load, and the grip with it. This finds the evenest ground that would have been stored
// as the same numbers: each height is drawn toward its neighbours, never more than half a step from what was stored. Kerbs,
// crests and dips are larger than that and stay. The outermost row is evened along itself only, so that two tiles that
// share it agree on it. Not used on the trails, whose obstacles are rated on the ground as stored.
export function evenTile(h, q, n) {
  const was = h.slice(), lim = q / 2, m = n - 1, next = new Float32Array(h.length);
  for (let pass = 0; pass < EVEN_PASSES; pass++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, ei = i === 0 || i === m, ej = j === 0 || j === m;
      const a = ei && ej ? h[o] : ei ? (h[o - n] + h[o + n]) / 2 : ej ? (h[o - 1] + h[o + 1]) / 2 : (h[o - 1] + h[o + 1] + h[o - n] + h[o + n]) / 4;
      const d = h[o] + (a - h[o]) * 0.8 - was[o]; next[o] = was[o] + (d > lim ? lim : d < -lim ? -lim : d);
    }
    h.set(next);
  }
}
// One tile out of a pack's two pictures. o: { n, q, cols, base: each tile's lowest height, even: how many times to even it }
export function cutTile(img, simg, k, o) {
  const n = o.n, r = Math.floor(k / o.cols), c = k % o.cols, h = new Float32Array(n * n), s = new Uint8Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    const at = (r * n + j) * img.w + c * n;
    for (let i = 0; i < n; i++) h[j * n + i] = o.base[k] + img.data[at + i] * o.q;
    s.set(simg.data.subarray(at * 3, (at + n) * 3), j * n * 3);
  }
  for (let i = 0; i < o.even; i++) evenTile(h, o.q, n);
  return { h, s };
}
