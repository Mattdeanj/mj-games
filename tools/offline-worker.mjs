// Write the offline worker and the list of files it goes by into a built site (tools/vercel-build.mjs).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// `skip`: files left out altogether. `later`: files saved the first time they are used, not ahead of time.
export function writeOfflineWorker(out, { skip = () => false, later = () => false } = {}) {
  const files = {}, sizes = [];      // (sizes: in the order of `files`, for a page that says how much there is to save)
  (function walk(d) {
    for (const f of fs.readdirSync(d).sort()) {
      const p = path.join(d, f), rel = "/" + path.relative(out, p).split(path.sep).join("/");
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (!skip(rel) && !["/offline-sw.js", "/offline-files.json"].includes(rel)) { const b = fs.readFileSync(p); files[rel] = crypto.createHash("sha1").update(b).digest("hex").slice(0, 12); sizes.push(b.length); }
    }
  })(out);
  const list = JSON.stringify({ files, keep: Object.keys(files).filter((f) => !later(f)), sizes });
  const version = crypto.createHash("sha1").update(list).digest("hex").slice(0, 12);
  fs.writeFileSync(path.join(out, "offline-files.json"), list);
  fs.writeFileSync(path.join(out, "offline-sw.js"), fs.readFileSync(new URL("./offline-worker.js", import.meta.url), "utf8").replace("__VERSION__", version));
  return { count: Object.keys(files).length, kept: JSON.parse(list).keep.length, version };
}
