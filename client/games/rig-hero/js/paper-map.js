// The paper trail map: where a place falls on the sheet, and the drawing of it. The lines and the hill shade come from
// art/map (tools/rig-hero/paper-map.py); the sheet is WIDE by TALL units, whatever size it is drawn at. The lower 48 fill
// it, Europe is an inset, and the arena, which is nowhere, has a box of its own.
export const WIDE = 1600, TALL = 1000;
const NOWHERE = { x: 1424, y: 884 };      // the arena
const INK = "#3c3021", FONT = "'Barlow Condensed', 'Arial Narrow', sans-serif";

let files = null;
// The files, fetched once however many times the map is opened. A failure is not kept, so the next try starts again.
export function loadPaper(base = new URL("../art/map/", import.meta.url)) {
  if (files) return files;
  const p = files = Promise.all([
    fetch(new URL("paper.json", base)).then(r => { if (!r.ok) throw new Error("map " + r.status); return r.json(); }),
    new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("map picture")); i.src = new URL("relief.webp", base).href; })
  ]).then(([geo, relief]) => ({ geo, relief }));
  p.catch(() => { files = null; }); return p;
}
// Latitude and longitude to a spot on the sheet: [x, y], or null where no frame covers it.
const RAD = Math.PI / 180;
function albers(f, lat, lon) {
  const a = f.p1 * RAD, b = f.p2 * RAD, n = (Math.sin(a) + Math.sin(b)) / 2, C = Math.cos(a) ** 2 + 2 * n * Math.sin(a), rho = v => Math.sqrt(C - 2 * n * Math.sin(v * RAD)) / n, r = rho(lat), t = n * (lon - f.lon0) * RAD, k = 6371 * f.k;
  return [f.cx + k * r * Math.sin(t), f.cy - k * (rho(f.lat0) - r * Math.cos(t))];
}
export function spotOf(geo, trail) {
  if (trail.arena) return [NOWHERE.x, NOWHERE.y];
  const { lat, lon } = trail.built, F = geo.frames, f = lon > -30 ? F.eu : F.us, p = albers(f, lat, lon), b = f.box;
  return p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] ? p : null;
}

const trace = (g, list) => { g.beginPath(); for (const d of list) { let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i) g.lineTo(x / 10, y / 10); else g.moveTo(x / 10, y / 10); } } };
const seeded = s => () => ((s = Math.imul(s, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;

// Draws the part of the sheet from (x, y), w units wide, over the whole of canvas `c`. Lines and letters keep the size
// they have on the whole sheet until it is drawn closer than that, then thin out so a close view is not all ink.
export function drawPaper(c, { geo, relief }, { x = 0, y = 0, w = WIDE } = {}) {
  const g = c.getContext("2d"), k = c.width / w, h = c.height / k, z = Math.max(1, WIDE / w), thin = 1 / Math.pow(z, 0.72), near = z > 2.2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.fillStyle = "#c3d2ca"; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, -x * k, -y * k); g.lineJoin = g.lineCap = "round";
  const line = (list, color, width, dash) => { if (!list.length) return; trace(g, list); g.strokeStyle = color; g.lineWidth = width * thin; g.setLineDash(dash ? dash.map(v => v * thin) : []); g.stroke(); g.setLineDash([]); };
  const text = (s, px, py, size, color, o = {}) => { g.font = (o.weight || 600) + " " + size * thin + "px " + FONT; g.textAlign = o.align || "center"; g.textBaseline = "middle"; if ("letterSpacing" in g) g.letterSpacing = (o.space || 0) * thin + "px"; if (o.halo) { g.strokeStyle = o.halo; g.lineWidth = size * 0.26 * thin; g.strokeText(s, px, py); } g.fillStyle = color; g.fillText(s, px, py); };
  const frame = (f, us) => {
    const [x0, y0, x1, y1] = f.box; g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    g.fillStyle = "#c3d2ca"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    trace(g, f.land); for (const [wd, a] of [[13, 0.13], [7, 0.18], [3, 0.3]]) { g.strokeStyle = "rgba(92, 128, 130, " + a + ")"; g.lineWidth = wd * thin; g.stroke(); }
    g.fillStyle = "#efe3c4"; g.fill();
    // the hills, on the land alone
    g.save(); trace(g, f.land); g.clip(); g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.92; const q = relief.width / WIDE; g.drawImage(relief, x0 * q, y0 * q, (x1 - x0) * q, (y1 - y0) * q, x0, y0, x1 - x0, y1 - y0); g.restore();
    g.globalCompositeOperation = "source-over"; line(f.land, "#64807d", 1.5);
    trace(g, f.lakes); g.fillStyle = "#b4cbc7"; g.fill(); line(f.lakes, "#64807d", 1); line(f.rivers, "#7fa3a4", us ? 1.3 : 1);
    line(f.roads, "#fff3d2", near ? 4.6 : 3); line(f.roads, "#b0603a", near ? 2.6 : 1.5);
    line(f.states, "rgba(74, 56, 36, .75)", 1.5, [7, 3, 1.5, 3]); line(f.borders, "#6a4b32", 2.4, us ? [11, 4, 2, 4] : [6, 3]);
    if (us && !near) for (const [abbr, , nx, ny] of f.names) { if (["RI", "DE", "CT", "NJ", "DC", "MD", "MA", "NH", "VT"].includes(abbr)) continue; text(abbr, nx, ny, 27, "rgba(70, 52, 32, .5)", { weight: 700, space: 2 }); }
    if (us && near) for (const [, name, nx, ny] of f.names) text(name.toUpperCase(), nx, ny, 26, "rgba(70, 52, 32, .42)", { weight: 700, space: 7 });
    if (us) { text("PACIFIC", 78, 560, 19, "#5b7f80", { space: 5 }); text("ATLANTIC", 1520, 560, 19, "#5b7f80", { space: 5 }); text("GULF", 1010, 890, 19, "#5b7f80", { space: 6 }); text("CANADA", 640, 42, 25, "rgba(70, 52, 32, .5)", { space: 12 }); text("MEXICO", 640, 920, 25, "rgba(70, 52, 32, .5)", { space: 10 }); }
    if (near) for (const [name, tx, ty, rank] of f.towns) { if (rank > (z > 4 ? 6 : 4)) continue; if (tx < x || tx > x + w || ty < y || ty > y + h) continue; g.beginPath(); g.arc(tx, ty, 4 * thin, 0, 7); g.fillStyle = "#fffaf0"; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6 * thin; g.stroke(); text(name, tx + 8 * thin, ty, rank < 4 ? 21 : 18, INK, { align: "left", weight: 600, halo: "rgba(243, 233, 206, .8)" }); }
    g.restore();
  };
  const F = geo.frames; frame(F.us, true);
  const box = (x0, y0, x1, y1, title) => { g.fillStyle = "#f0e5c8"; g.fillRect(x0 - 7, y0 - 32, x1 - x0 + 14, y1 - y0 + 39); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x0 - 7, y0 - 32, x1 - x0 + 14, y1 - y0 + 39); const t = thin; g.save(); g.font = "700 22px " + FONT; g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = INK; if ("letterSpacing" in g) g.letterSpacing = "2px"; g.fillText(title, x0, y0 - 15); g.restore(); return t; };
  { const b = F.eu.box; box(...b, "EUROPE"); frame(F.eu, false); g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); }
  // the arena's box: a stadium from above
  { const { x: ax, y: ay } = NOWHERE; box(ax - 108, ay - 62, ax + 108, ay + 68, "THE STADIUM"); g.save(); g.translate(ax, ay + 4); for (const [rx, ry, col] of [[92, 52, "#cbb488"], [74, 39, "#b3965f"], [56, 27, "#d9c295"]]) { g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = "rgba(60, 48, 33, .6)"; g.lineWidth = 1.4; g.stroke(); } g.restore(); }
  // the compass, over the Atlantic
  g.save(); g.translate(1500, 700); g.strokeStyle = g.fillStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 36, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 41, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); const L = i % 2 ? 24 : 48; g.beginPath(); g.moveTo(0, -L); g.lineTo(6, -6); g.lineTo(0, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, -L); g.lineTo(-6, -6); g.lineTo(0, 0); g.closePath(); g.fillStyle = "#f0e5c8"; g.fill(); g.stroke(); g.fillStyle = INK; g.restore(); }
  g.font = "700 25px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("N", 0, -64); g.restore();
  // the printed edge, and what folding and carrying have done to the paper
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(12, 12, WIDE - 24, TALL - 24); g.lineWidth = 1.2; g.strokeRect(19, 19, WIDE - 38, TALL - 38);
  const r = seeded(77); g.fillStyle = "rgba(90, 60, 26, .05)"; for (let i = 0; i < 240; i++) { g.beginPath(); g.arc(r() * WIDE, r() * TALL, 1 + r() * 7, 0, 7); g.fill(); }
  for (let i = 1; i < 6; i++) { const fx = WIDE * i / 6, gr = g.createLinearGradient(fx - 13, 0, fx + 13, 0); gr.addColorStop(0, "rgba(70, 45, 18, 0)"); gr.addColorStop(0.46, i % 2 ? "rgba(70, 45, 18, .16)" : "rgba(255, 250, 232, .4)"); gr.addColorStop(0.54, i % 2 ? "rgba(255, 250, 232, .4)" : "rgba(70, 45, 18, .16)"); gr.addColorStop(1, "rgba(70, 45, 18, 0)"); g.fillStyle = gr; g.fillRect(fx - 13, 0, 26, TALL); }
  { const gr = g.createLinearGradient(0, TALL / 2 - 13, 0, TALL / 2 + 13); gr.addColorStop(0, "rgba(70, 45, 18, 0)"); gr.addColorStop(0.46, "rgba(70, 45, 18, .16)"); gr.addColorStop(0.54, "rgba(255, 250, 232, .4)"); gr.addColorStop(1, "rgba(70, 45, 18, 0)"); g.fillStyle = gr; g.fillRect(0, TALL / 2 - 13, WIDE, 26); }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
