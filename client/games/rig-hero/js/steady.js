// Files over a phone's connection. What the game cannot do without (the trail list, the ground, the rigs) is asked for again when the connection
// drops it, and when it hangs: nothing heard for QUIET ms. A file that is not there (404) is not asked for twice. The scripts need
// none of this: the website and the phone copy have them all in one file. No three.js in here.
const WAITS = [400, 1200, 3000], QUIET = 15000, nap = ms => new Promise(r => setTimeout(r, ms));
// with the phone saying it has no connection at all, a wait ends as soon as it has one again
const breath = ms => navigator.onLine === false ? new Promise(r => { const done = () => { clearTimeout(t); removeEventListener("online", done); r(); }, t = setTimeout(done, ms + 2500); addEventListener("online", done); }) : nap(ms);
let told = null;
export const onWeak = f => { told = f; };      // called when something has to be asked for again
export const LOST = "The connection dropped. Check it, then try again.";
async function once(url, quiet) {
  const stop = new AbortController(); let t = setTimeout(() => stop.abort(), quiet); const more = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), quiet); };
  try {
    const r = await fetch(url, { signal: stop.signal }); if (!r.ok) { const e = new Error("Couldn't load " + String(url).split("/").pop().split("?")[0] + " (" + r.status + ")"); e.gone = r.status < 500 && r.status !== 408 && r.status !== 429; throw e; }
    if (!r.body || !r.body.getReader) return await r.arrayBuffer();
    const read = r.body.getReader(), parts = []; let n = 0; for (;;) { more(); const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length; }
    if (parts.length === 1 && parts[0].byteLength === parts[0].buffer.byteLength) return parts[0].buffer;
    const all = new Uint8Array(n); n = 0; for (const p of parts) { all.set(p, n); n += p.length; } return all.buffer;
  } finally { clearTimeout(t); }
}
export async function steady(url, quiet = QUIET) {
  for (let k = 0; ; k++) try { return await once(url, quiet); }
  catch (e) { if (e.gone) throw e; if (k >= WAITS.length) { const err = new Error(LOST); err.lost = true; err.cause = e; throw err; } if (told) told(k + 1); await breath(WAITS[k]); }
}
export const steadyJson = async (url, quiet) => JSON.parse(new TextDecoder().decode(await steady(url, quiet)));
