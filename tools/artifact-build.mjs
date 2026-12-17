// Build the MJ Games "offline copy": one folder holding both games, for publishing as a
// claude.ai artifact (publish_files) when the live server can't be reached.
//   index.html                          Naval Warfare (local play: vs computer, pass & play)
//   client/games/mud-steel-glory/       Mud, Steel, and Glory (solo vs computer, pass & play)
// The MJ Games tabs switch between them. No server behind it: no sign-in, online rooms,
// server-saved games, turn reminders or service worker. Nothing here changes the live site.
// Usage: node tools/artifact-build.mjs [outDir]   (default ../mj-artifact beside the repo; publish_files won't attach files under /tmp)
// Naval Warfare is split into small files (nw/css, nw/js; see the Naval Warfare section) so a run
// only republishes, and so only reads, the files that changed. Needs npm ci (esbuild).
// Then publish the listed files (see docs/hourly-plan.md "Offline copy").
// The list holds only files that differ from docs/offline-copy-manifest.json (what was last
// published); --all lists every file. After a successful publish, run again with --record to
// update the manifest, and commit it.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const sendAll = flag("--all"), record = flag("--record");
const manifestPath = path.join(repo, "docs/offline-copy-manifest.json");
const out = path.resolve(args[0] || path.join(repo, "..", "mj-artifact"));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });


/* ---------- Naval Warfare ---------- */
// Split into small files so a run republishes only what changed (publish_files reads every file it
// sends in full): nw/css/<style>.css as stylesheets, nw/js/<part>.js fetched by a small loader in
// index.html and run as ONE module (the parts share one scope, as in client/index.html). Each part
// is minified on its own (whitespace and local names only; top-level names stay, other parts use them),
// with lines kept short (lineLimit) so a file can be read in parts.
const src = path.join(repo, "client/src");
const listDir = (d, ext) => fs.readdirSync(path.join(src, d)).filter((f) => f.endsWith(ext)).sort();
const parts = [{ name: "markup", kind: "html", text: fs.readFileSync(path.join(src, "index.html"), "utf8") },
  ...listDir("styles", ".css").map((f) => ({ name: f, kind: "css", text: fs.readFileSync(path.join(src, "styles", f), "utf8") })),
  ...listDir("app", ".js").map((f) => ({ name: f, kind: "js", text: fs.readFileSync(path.join(src, "app", f), "utf8") }))];
const markup = parts[0];
// Replace the first match in the first part that has one (all matches in every part with all: true).
function swap(from, to, what, { all = false, only } = {}) {
  let hit = false;
  for (const p of parts) {
    if (only && p.kind !== only) continue;
    if (hit && !all) break;
    const has = typeof from === "string" ? p.text.includes(from) : new RegExp(from.source, from.flags.replace("g", "")).test(p.text);
    if (!has) continue;
    hit = true;
    p.text = typeof from === "string" ? (all ? p.text.replaceAll(from, to) : p.text.replace(from, to)) : p.text.replace(from, to);
  }
  if (!hit) throw new Error("artifact-build: couldn't find " + what);
}
markup.text = markup.text.replace(/\s*<link rel="apple-touch-(icon|startup-image)"[^>]*>/g, "");
swap(/\s*<link rel="manifest"[^>]*>/, "", "manifest", { only: "html" });
swap('href="__APP_BASE_PATH__/client/games/mud-steel-glory/"', 'href="client/games/mud-steel-glory/index.html"', "Mud, Steel & Glory tab");
swap('class="mj-tab" href="__APP_BASE_PATH__/"', 'class="mj-tab" href="index.html"', "Naval Warfare tab");
// No Socket.IO server: a socket that never connects.
swap('<script src="__APP_BASE_PATH__/socket.io/socket.io.js"></script>', `<script>
      window.MJ_OFFLINE_COPY = true;
      window.io = function () {
        const s = { connected: false, auth: {}, io: { on() {}, off() {} },
          on() { return s; }, off() { return s; }, once() { return s; }, emit() { return s; },
          connect() { return s; }, disconnect() { return s; }, removeAllListeners() { return s; } };
        return s;
      };
    </script>`, "socket.io script");
for (const p of parts) p.text = p.text.replaceAll("__APP_BASE_PATH__", p.kind === "css" ? "../.." : ".");
// The page's stylesheets now sit in nw/css/, so a url() set from script must be absolute.
swap("url(\"${withBasePath('/client/assets/backgrounds/login-lobby-bg.jpg')}\")",
  "url(\"${new URL('client/assets/backgrounds/login-lobby-bg.jpg', document.baseURI).href}\")", "lobby background");
// The CIC art (ChatGPT's 99-cic.js) is also set from script as url() custom properties.
swap("'--cic-art', 'url(\"' + atlas + '\")'", "'--cic-art', 'url(\"' + new URL(atlas, document.baseURI).href + '\")'", "CIC atlas art");
swap("'--pilot-' + key, 'url(\"' + path + '\")'", "'--pilot-' + key, 'url(\"' + new URL(path, document.baseURI).href + '\")'", "CIC unit art");
// Open straight into the local lobby with the computer as the opponent (no online seats).
swap(/showScreen\('login'\);(\s*)rememberPendingInvite\(\);/,
  "playLocalLoginButton.click();$1if (!['cpu', 'host'].includes(getOpponentChoice())) setOpponentChoice('cpu');", "boot login step");
swap(/\n\s*<option value="online">(?:Remote Player|Online player)<\/option>/g, "", "online seat options", { all: true });
swap("(!signedIn && current !== 'online' ? ' Sign in to play online.' : '')", "''", "sign-in hint");
// Service workers are refused inside the artifact frame.
swap(/\n(\s*)registerOfflineWorker\(\);/, "\n$1/* no service worker in the offline copy */", "service worker registration");
swap("<p>Sign in or create an account to enter the multiplayer lobby.</p>",
  "<p>Offline copy: play against the computer or pass and play. Sign-in and online games are on the live site.</p>", "login copy");
swap("<p>Pick a mode and a map, choose your opponents, and set sail.</p>",
  "<p>Pick a mode and a map, choose your opponents, and set sail.</p>\n                <p class=\"offline-copy-note\">Offline copy: computer and pass &amp; play only. Online rooms, sign-in and turn reminders need the live site.</p>",
  "lobby intro");
swap('<div class="section-label" style="margin-top: 18px">Open Rooms</div>',
  '<div class="section-label offline-copy-online" style="margin-top: 18px">Open Rooms</div>', "Open Rooms label");
swap("<p>Waiting rooms are public and do not include full game state.</p>",
  '<p class="offline-copy-online">Waiting rooms are public and do not include full game state.</p>', "Open Rooms copy");
swap('<div id="open-room-list" class="open-room-list"></div>',
  '<div id="open-room-list" class="open-room-list offline-copy-online"></div>', "Open Rooms list");
swap("<title>Naval Warfare · MJ Games</title>",
  '<title>MJ Games (offline copy)</title>\n    <meta name="claude:search" content="MJ Games offline copy: two turn-based strategy board games in one page. Naval Warfare is a carrier strike group battle on a hex-style sea map; Mud, Steel, and Glory is an off-road trail dice game. Play against computer opponents or pass and play on one device." />',
  "title");
parts.push({ name: "zz-offline-copy.css", kind: "css", text: `/* Offline copy (tools/artifact-build.mjs): hide what needs the server. */
#username-input, #password-input, #auth-error, #login-button, #register-button, #logout-button,
.turn-reminders-button, #account-pill, #share-room-box,
.lobby-panel div:has(> .form-grid #join-room-input), .pm-rooms-panel, .pm-join,
.offline-copy-online, [data-opponent="online"] { display: none !important; }
.offline-copy-note { margin-top: 6px; font-size: 0.85rem; opacity: 0.85; }
` });

const require = createRequire(import.meta.url);
let esbuild;
try { esbuild = require("esbuild"); } catch { throw new Error("artifact-build: esbuild not found; run npm ci first"); }
const minify = (text, loader) => esbuild.transformSync(text, { loader, minifyWhitespace: true,
  minifyIdentifiers: loader === "js", supported: { "top-level-await": true }, legalComments: "none", lineLimit: 400 }).code;
const css = parts.filter((p) => p.kind === "css" && p.text.trim()).map((p) => ({ ...p, text: minify(p.text, "css") }));
const js = parts.filter((p) => p.kind === "js" && p.text.trim()).map((p) => ({ ...p, text: minify(p.text, "js") }));
for (const d of ["nw/css", "nw/js"]) fs.mkdirSync(path.join(out, d), { recursive: true });
for (const p of css) fs.writeFileSync(path.join(out, "nw/css", p.name), p.text);
for (const p of js) fs.writeFileSync(path.join(out, "nw/js", p.name), p.text);
let html = markup.text;
html = swap1(html, /\n\s*<style>\s*<!-- @styles -->\s*<\/style>/,
  "\n" + css.map((p) => `    <link rel="stylesheet" href="nw/css/${p.name}" />`).join("\n"), "styles slot");
html = swap1(html, /<script type="module">\s*<!-- @app -->\s*<\/script>/, `<script type="module">
      // The game's code is split over nw/js/ (tools/artifact-build.mjs); run it as one module, in order.
      const parts = ${JSON.stringify(js.map((p) => p.name))};
      try {
        const texts = await Promise.all(parts.map(async (f) => {
          const r = await fetch("nw/js/" + f, { cache: "no-cache" });
          if (!r.ok) throw new Error(f + " (" + r.status + ")");
          return r.text();
        }));
        const app = document.createElement("script");
        app.type = "module";
        app.textContent = texts.join("\\n;\\n");
        document.body.appendChild(app);
      } catch (error) {
        const note = document.createElement("p");
        note.style.cssText = "position:fixed;inset:auto 12px 12px;padding:12px;background:#222;color:#fff;z-index:99999";
        note.textContent = "Naval Warfare couldn't load: " + error.message + ". Reload to try again.";
        document.body.appendChild(note);
      }
    </script>`, "app slot");
function swap1(text, re, to, what) { if (!re.test(text)) throw new Error("artifact-build: couldn't find " + what); return text.replace(re, () => to); }
fs.writeFileSync(path.join(out, "index.html"), html);

const copy = (rel, filter) => fs.cpSync(path.join(repo, rel), path.join(out, rel), { recursive: true, filter });
copy("client/assets", (src) => !/app-icon[\\/]splash|apple-touch-icon|manifest\.webmanifest/.test(src));
for (const f of ["config.json", "map.json", "units.json"]) copy("rules/" + f);
for (const f of ["naval-extras.js", "world-map.js"]) copy("shared/" + f);

/* ---------- Mud, Steel, and Glory ---------- */
const msgOut = path.join(out, "client/games/mud-steel-glory");
execFileSync(process.execPath, [path.join(repo, "tools/msg-standalone.mjs"), msgOut],
  { cwd: repo, stdio: "ignore", env: { ...process.env, MSG_TABS_HOME: "../../../index.html" } });
for (const d of ["js", "css"]) for (const f of fs.readdirSync(path.join(msgOut, d))) {
  const p = path.join(msgOut, d, f);
  if (/\.(js|css)$/.test(f)) fs.writeFileSync(p, minify(fs.readFileSync(p, "utf8"), d === "js" ? "js" : "css"));
}

const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(out, p)); } })(out);
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(out, f))).digest("hex");
const built = Object.fromEntries(files.map((f) => [f, sha(f)]));
const live = !sendAll && fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")).files : {};
const send = files.filter((f) => live[f] !== built[f]);
const removed = Object.keys(live).filter((f) => !(f in built));
if (record) fs.writeFileSync(manifestPath, JSON.stringify({ note: "Files of the MJ Games offline copy as last published (tools/artifact-build.mjs --record).", published: new Date().toISOString(), files: built }, null, 1) + "\n");
const listFile = out + "-files.json";
fs.writeFileSync(listFile, JSON.stringify(send.map((f) => ({ as: f, path: path.join(out, f) }))));
console.log(`Offline copy: ${out} (${files.length} files). Changed since last publish: ${send.length}, listed in ${listFile}` +
  `\nRemoved since last publish (pass as remove): ${JSON.stringify(removed)}` + (record ? `\nRecorded ${manifestPath}` : ""));
