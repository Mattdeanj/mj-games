// Counts what a page holds, for the memory checks (memory.mjs, menu-memory.mjs): every buffer, picture and drawing surface handed to the
// graphics chip, on every canvas, and the canvases' own screens. Sizes are what was asked for; a real chip rounds up.
// Put it in with page.addInitScript(METER). It leaves window.__mem: { buf, tex, rb, peak (bytes), screens() (bytes), views() (open 3D
// pictures), made, held() (3D pictures not yet collected, call after a garbage collection), sounds() (bytes of decoded sound still held) }.
export const METER = () => {
  const M = window.__mem = { buf: 0, tex: 0, rb: 0, peak: 0, big: [], live: new Set() }, G = WebGL2RenderingContext.prototype, own = new WeakMap(), of = gl => own.get(gl) || (own.set(gl, { b: new Map(), t: new Map(), r: new Map(), vao: new Map() }), M.live.add(own.get(gl)), own.get(gl));
  const sum = () => { const t = M.buf + M.tex + M.rb; if (t > M.peak) M.peak = t; };
  const B = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x822f: 4, 0x8230: 8, 0x822e: 4, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x1908: 4, 0x1907: 4, 0x8051: 4, 0x8c41: 4 }, size = f => B[f] || 4;
  const wrap = (n, f) => { const o = G[n]; if (o) G[n] = function (...a) { const r = o.apply(this, a); try { f(this, a, r); } catch (e) { /* only counting */ } return r; }; };
  const put = (kind, map, key, n, note) => { const was = map.get(key); M[kind] += n - (was ? was.n : 0); map.set(key, { n, note }); sum(); };
  const drop = (kind, map, key) => { const was = map.get(key); if (was) { M[kind] -= was.n; map.delete(key); } };
  const bound = (gl, t) => gl.getParameter(t === gl.ARRAY_BUFFER ? gl.ARRAY_BUFFER_BINDING : t === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : t === gl.UNIFORM_BUFFER ? gl.UNIFORM_BUFFER_BINDING : gl.PIXEL_UNPACK_BUFFER_BINDING);
  const tex = (gl, t) => gl.getParameter(t === gl.TEXTURE_2D ? gl.TEXTURE_BINDING_2D : t === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : t === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : gl.TEXTURE_BINDING_CUBE_MAP);
  wrap("bufferData", (gl, a) => put("buf", of(gl).b, bound(gl, a[0]), typeof a[1] === "number" ? a[1] : a[1] ? a[1].byteLength : 0));
  wrap("deleteBuffer", (gl, a) => drop("buf", of(gl).b, a[0]));
  wrap("texStorage2D", (gl, a) => { let n = 0; for (let l = 0; l < a[1]; l++) n += Math.max(1, a[3] >> l) * Math.max(1, a[4] >> l); put("tex", of(gl).t, tex(gl, a[0]), n * size(a[2]) * (a[0] === gl.TEXTURE_CUBE_MAP ? 6 : 1), a[3] + "x" + a[4] + " " + a[2].toString(16) + " m" + a[1]); });
  wrap("texStorage3D", (gl, a) => { let n = 0; for (let l = 0; l < a[1]; l++) n += Math.max(1, a[3] >> l) * Math.max(1, a[4] >> l); put("tex", of(gl).t, tex(gl, a[0]), n * size(a[2]) * a[5], a[3] + "x" + a[4] + "x" + a[5]); });
  wrap("texImage2D", (gl, a) => { const cube = a[0] >= 0x8515 && a[0] <= 0x851a, k = tex(gl, cube ? gl.TEXTURE_CUBE_MAP : a[0]); let w, h; if (a.length >= 8) { w = a[3]; h = a[4]; } else { w = a[5].width; h = a[5].height; } if (a[1] === 0) put("tex", of(gl).t, k, w * h * size(a[2]) * (cube ? 6 : 1), w + "x" + h + " img " + a[2].toString(16)); });
  wrap("deleteTexture", (gl, a) => drop("tex", of(gl).t, a[0]));
  const rb = (gl, n, f, w, h) => put("rb", of(gl).r, gl.getParameter(gl.RENDERBUFFER_BINDING), Math.max(1, n) * w * h * size(f), w + "x" + h + " x" + n); wrap("renderbufferStorage", (gl, a) => rb(gl, 1, a[1], a[2], a[3])); wrap("renderbufferStorageMultisample", (gl, a) => rb(gl, a[1], a[2], a[3], a[4])); wrap("deleteRenderbuffer", (gl, a) => drop("rb", of(gl).r, a[0]));
  const lose = WebGL2RenderingContext.prototype.getExtension; G.getExtension = function (n) { const x = lose.call(this, n), gl = this; if (n === "WEBGL_lose_context" && x && !x._w) { const f = x.loseContext.bind(x); x._w = 1; x.loseContext = () => { const o = of(gl); for (const [k, m] of [["buf", o.b], ["tex", o.t], ["rb", o.r]]) { for (const v of m.values()) M[k] -= v.n; m.clear(); } f(); }; } return x; };
  // the canvases themselves. An antialiased one is counted as four samples of colour and depth, and the picture they are brought down to.
  const open = new Set(), refs = [], snd = []; M.made = 0;
  const getC = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { const had = this._gl, g = getC.call(this, kind, o); if (g && !had && /webgl/.test(kind)) { Object.defineProperty(this, "_gl", { value: 1 }); M.made++; const r = new WeakRef(g); refs.push(r); open.add(r); this.addEventListener("webglcontextlost", () => open.delete(r)); } return g; };
  const each = f => { let n = 0; for (const r of open) { const g = r.deref(); if (!g || g.isContextLost()) { open.delete(r); continue; } n += f(g); } return n; };
  M.views = () => each(() => 1); M.screens = () => each(g => g.drawingBufferWidth * g.drawingBufferHeight * 4 * (g.getContextAttributes().antialias ? 9 : 3)); M.held = () => refs.filter(r => r.deref()).length;
  for (const C of [window.BaseAudioContext]) if (C) { const d = C.prototype.decodeAudioData; C.prototype.decodeAudioData = function (b, yes, no) { const keep = a => { snd.push(new WeakRef(a)); return a; }; return d.call(this, b, a => { keep(a); if (yes) yes(a); }, no); }; }
  M.sounds = () => snd.reduce((n, r) => { const a = r.deref(); return n + (a ? a.length * a.numberOfChannels * 4 : 0); }, 0);
};
