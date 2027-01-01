// Work handed to the workers (js/decode-worker.js): unpacking a file of heights takes 10 to 20 ms, a photo of the ground 50 or
// more, each long enough to drop a frame. Two workers, so a place made of thirty files is not unpacked in single file. Where
// there is no worker (Node, or a page that may not start one), or it fails, the page does the work itself.
import { cutTile, decodePNG } from "./unpack.js";

let off = typeof Worker === "undefined", crew = null, turn = 0, lastId = 0;
const jobs = new Map();
// Lets the page draw a frame when a long job has held the thread for a few milliseconds.
export const pause = typeof MessageChannel === "undefined" ? () => new Promise(r => setTimeout(r, 0)) : () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
export const clock = () => (typeof performance === "undefined" ? Date.now() : performance.now());
export const SLICE_MS = 4;
const HERE = {
  async png(a) { return decodePNG(a.buf); },
  async pack(a) {      // the tiles are cut out a few at a time: a pack of them is too much work for one frame
    const img = decodePNG(a.h), simg = decodePNG(a.s), out = []; let t0 = clock();
    for (let k = 0; k < a.o.base.length; k++) { out.push(cutTile(img, simg, k, a.o)); if (clock() - t0 > SLICE_MS) { await pause(); t0 = clock(); } }
    return out;
  },
  async photo(a) {
    const b = await createImageBitmap(new Blob([a.buf], { type: a.type })), c = document.createElement("canvas"); c.width = b.width; c.height = b.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(b, 0, 0); return { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  },
};
const here = j => HERE[j.op](j.a).then(j.ok, j.no);
function fail() {
  off = true; for (const w of crew || []) { try { w.terminate(); } catch (e) { /* ignore */ } } crew = null;
  const left = [...jobs.values()]; jobs.clear(); for (const j of left) { clearTimeout(j.timer); here(j); }
}
function hire() {
  const w = new Worker(new URL("./decode-worker.js", import.meta.url), { type: "module" });
  w.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); clearTimeout(j.timer); if (e.data.r) j.ok(e.data.r); else here(j); };      // (one it could not do, such as a photo on an older iPhone, is done here)
  w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fail(); };
  return w;
}
function work(op, a) {
  return new Promise((ok, no) => {
    const j = { op, a, ok, no };
    if (!off && !crew) { try { crew = []; const n = (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1; for (let i = 0; i < n; i++) crew.push(hire()); } catch (e) { fail(); } }
    if (off) return void here(j);
    const id = ++lastId; jobs.set(id, j); j.timer = setTimeout(fail, 10000); crew[turn++ % crew.length].postMessage({ id, op, a });
  });
}
export const decode = buf => work("png", { buf });      // { w, h, ch, depth, data }
export const cutPack = (h, s, o) => work("pack", { h, s, o });      // [{ h: heights, s: surfaces }], a tile each
export const photo = async (data, type) => work("photo", { buf: await data, type });      // { w, h, data }
