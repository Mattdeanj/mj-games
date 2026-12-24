// Unpacks trail data (js/png.js) off the main thread, so a new stretch of trail arriving does not stall a frame.
// world.js sends { id, buf } and gets { id, img } back, or { id, err }.
import { decodePNG } from "./png.js";
self.onmessage = e => {
  const { id, buf } = e.data;
  try { const img = decodePNG(buf); self.postMessage({ id, img }, [img.data.buffer]); }
  catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); }
};
