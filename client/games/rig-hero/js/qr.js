// A QR code of a short text, such as the link into a room (js/friends.js): byte mode, error correction M (a code still reads
// with about 15% of it hidden), versions 1 to 10, up to 213 bytes. Made here, so no other site ever sees a room's code.
// Check: node tests/qr.mjs.
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];      // for each version: check bytes in a block, and blocks
const ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y >> 1)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
// bytes a version holds, data and check bytes together
const whole = v => { let n = (16 * v + 128) * v + 64; if (v > 1) { const a = (v / 7 | 0) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; } return n >> 3; };
const room = v => whole(v) - EC[v] * BLOCKS[v], head = v => v < 10 ? 12 : 20;      // head: bits for the mode and the length
const mul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >> 7) * 0x11D; z ^= (b >> i & 1) * a; } return z; };
function check(data, n) {      // Reed-Solomon check bytes of one block
  const g = new Uint8Array(n), out = new Uint8Array(n); g[n - 1] = 1; let r = 1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], r); if (j + 1 < n) g[j] ^= g[j + 1]; } r = mul(r, 2); }
  for (const b of data) { const f = b ^ out[0]; out.copyWithin(0, 1); out[n - 1] = 0; for (let i = 0; i < n; i++) out[i] ^= mul(g[i], f); }
  return out;
}
function bytes(text, v) {      // everything the code holds, in the order it is drawn
  const t = new TextEncoder().encode(text), bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }, cap = room(v) * 8;
  put(4, 4); put(t.length, head(v) - 4); for (const b of t) put(b, 8); put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
  const d = new Uint8Array(cap / 8); bits.forEach((b, i) => { d[i >> 3] |= b << 7 - (i & 7); });
  const n = BLOCKS[v], short = d.length / n | 0, longs = d.length % n, A = [], B = []; let at = 0;
  for (let i = 0; i < n; i++) { const p = d.subarray(at, at += short + (i >= n - longs ? 1 : 0)); A.push(p); B.push(check(p, EC[v])); }
  const out = []; for (let i = 0; i <= short; i++) for (const p of A) if (i < p.length) out.push(p[i]); for (let i = 0; i < EC[v]; i++) for (const p of B) out.push(p[i]);
  return out;
}
// Rows of 0 and 1 (1 is dark), without the light border a reader needs round it. null when the text is too long.
export function qr(text) {
  const len = new TextEncoder().encode(text).length; let v = 1; while (v <= 10 && len * 8 + head(v) > room(v) * 8) v++; if (v > 10) return null;
  const N = v * 4 + 17, M = Array.from({ length: N }, () => new Uint8Array(N)), F = Array.from({ length: N }, () => new Uint8Array(N));      // F: squares that belong to the pattern, not the text
  const set = (x, y, on) => { if (x < 0 || y < 0 || x >= N || y >= N) return; M[y][x] = on ? 1 : 0; F[y][x] = 1; };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  const P = ALIGN[v], last = P.length - 1;
  P.forEach((cx, i) => P.forEach((cy, j) => { if (!i && !j || !i && j === last || i === last && !j) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = mask => {
    let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const b = (mask << 10 | r) ^ 0x5412, bit = i => b >> i & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, bit(i)); set(8, N - 8, 1);
  };
  format(0);
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1F25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = N - 11 + i % 3, c = i / 3 | 0; set(a, c, b >> i & 1); set(c, a, b >> i & 1); } }
  const B = bytes(text, v); let k = 0;
  for (let right = N - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let n = 0; n < N; n++) for (let j = 0; j < 2; j++) { const x = right - j, y = right + 1 & 2 ? n : N - 1 - n; if (!F[y][x] && k < B.length * 8) { M[y][x] = B[k >> 3] >> 7 - (k & 7) & 1; k++; } } }
  const flip = m => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && MASKS[m](x, y) === 0) M[y][x] ^= 1; };
  let best = 0, low = Infinity; for (let m = 0; m < 8; m++) { flip(m); format(m); const p = penalty(M, N); if (p < low) { low = p; best = m; } flip(m); }
  flip(best); format(best); return M;
}
// How hard a pattern is to read: long runs, blocks, false corners, too dark or too light. The mask with the least is used.
function penalty(M, N) {
  let p = 0, dark = 0; const T = M[0].length, col = Array.from({ length: T }, (_, x) => M.map(r => r[x]));
  for (const L of [...M, ...col]) { const s = Array.from(L).join(""); for (const r of s.match(/0{5,}|1{5,}/g) || []) p += r.length - 2; for (let i = 0; i + 11 <= N; i++) { const w = s.substr(i, 11); if (w === "10111010000" || w === "00001011101") p += 40; } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = M[y][x]; dark += c; if (x && y && c === M[y][x - 1] && c === M[y - 1][x] && c === M[y - 1][x - 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
}
// The same as a picture: dark on white whatever the page looks like, with the four squares of white round it that readers need.
export function qrPicture(text, label) {
  const m = qr(text); if (!m) return null; const n = m.length + 8, S = "http://www.w3.org/2000/svg", s = document.createElementNS(S, "svg"), bg = document.createElementNS(S, "rect"), p = document.createElementNS(S, "path"); let d = "";
  m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += "M" + (x + 4) + " " + (y + 4) + "h" + w + "v1h-" + w + "z"; x += w; } });
  s.setAttribute("viewBox", "0 0 " + n + " " + n); s.setAttribute("class", "qr"); s.setAttribute("role", "img"); s.setAttribute("aria-label", label); s.setAttribute("shape-rendering", "crispEdges");
  bg.setAttribute("width", n); bg.setAttribute("height", n); bg.setAttribute("fill", "#fff"); p.setAttribute("d", d); p.setAttribute("fill", "#14110d"); s.append(bg, p); return s;
}
