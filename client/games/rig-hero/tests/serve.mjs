// Tiny static server for the browser checks: serves client/games/ so the game finds the shared art next door.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./harness.mjs";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
export function serve(port = 0) {
  const base = path.dirname(ROOT);
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = path.join(base, p);
    if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(port, "127.0.0.1", () => r({ url: "http://127.0.0.1:" + srv.address().port + "/rig-hero/", close: () => srv.close() })));
}
if (process.argv[1] && process.argv[1].endsWith("serve.mjs")) serve(+process.argv[2] || 8765).then(s => console.log(s.url));
