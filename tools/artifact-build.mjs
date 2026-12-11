// Build the MJ Games "offline copy": one folder holding both games, for publishing as a
// claude.ai artifact (publish_files) when the live server can't be reached.
//   index.html                          Naval Warfare (local play: vs computer, pass & play)
//   client/games/mud-steel-glory/       Mud, Steel, and Glory (solo vs computer, pass & play)
// The MJ Games tabs switch between them. No server behind it: no sign-in, online rooms,
// server-saved games, turn reminders or service worker. Nothing here changes the live site.
// Usage: node tools/artifact-build.mjs [outDir]   (default ../mj-artifact beside the repo; publish_files won't attach files under /tmp)
// Then publish the listed files (see docs/hourly-plan.md "Offline copy").
// The list holds only files that differ from docs/offline-copy-manifest.json (what was last
// published); --all lists every file. After a successful publish, run again with --record to
// update the manifest, and commit it.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const sendAll = flag("--all"), record = flag("--record");
const manifestPath = path.join(repo, "docs/offline-copy-manifest.json");
const out = path.resolve(args[0] || path.join(repo, "..", "mj-artifact"));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

function swap(text, from, to, what) {
  const hit = typeof from === "string" ? text.includes(from) : from.test(text);
  if (!hit) throw new Error("artifact-build: couldn't find " + what);
  return text.replace(from, to);
}

/* ---------- Naval Warfare ---------- */
execFileSync(process.execPath, [path.join(repo, "tools/build_client.mjs")], { cwd: repo, stdio: "ignore" });
let html = fs.readFileSync(path.join(repo, "client/index.html"), "utf8");
html = html.replace(/\s*<link rel="apple-touch-(icon|startup-image)"[^>]*>/g, "");
html = swap(html, /\s*<link rel="manifest"[^>]*>/, "", "manifest");
html = swap(html, 'href="__APP_BASE_PATH__/client/games/mud-steel-glory/"',
  'href="client/games/mud-steel-glory/index.html"', "Mud, Steel & Glory tab");
html = swap(html, 'class="mj-tab" href="__APP_BASE_PATH__/"', 'class="mj-tab" href="index.html"', "Naval Warfare tab");
html = html.replace(/Mud, Steel &amp; Glory<small>Soon<\/small>/, "Mud, Steel &amp; Glory");
html = html.replaceAll("__APP_BASE_PATH__", ".");
// No Socket.IO server: a socket that never connects.
html = swap(html, '<script src="./socket.io/socket.io.js"></script>', `<script>
      window.MJ_OFFLINE_COPY = true;
      window.io = function () {
        const s = { connected: false, auth: {}, io: { on() {}, off() {} },
          on() { return s; }, off() { return s; }, once() { return s; }, emit() { return s; },
          connect() { return s; }, disconnect() { return s; }, removeAllListeners() { return s; } };
        return s;
      };
    </script>`, "socket.io script");
// Open straight into the local lobby with the computer as the opponent (no online seats).
html = swap(html, /showScreen\('login'\);(\s*)rememberPendingInvite\(\);/,
  "playLocalLoginButton.click();$1if (!['cpu', 'host'].includes(getOpponentChoice())) setOpponentChoice('cpu');", "boot login step");
html = swap(html, /\n\s*<option value="online">Remote Player<\/option>/g, "", "Remote Player seat options");
html = swap(html, "(!signedIn && current !== 'online' ? ' Sign in to play online.' : '')", "''", "sign-in hint");
// Service workers are refused inside the artifact frame.
html = swap(html, /\n(\s*)registerOfflineWorker\(\);/, "\n$1/* no service worker in the offline copy */", "service worker registration");
html = swap(html, "<p>Sign in or create an account to enter the multiplayer lobby.</p>",
  "<p>Offline copy: play against the computer or pass and play. Sign-in and online games are on the live site.</p>",
  "login copy");
html = swap(html, "<p>Pick a mode and a map, choose your opponents, and set sail.</p>",
  "<p>Pick a mode and a map, choose your opponents, and set sail.</p>\n                <p class=\"offline-copy-note\">Offline copy: computer and pass &amp; play only. Online rooms, sign-in and turn reminders need the live site.</p>",
  "lobby intro");
html = swap(html, "</style>", `
/* Offline copy (tools/artifact-build.mjs): hide what needs the server. */
#username-input, #password-input, #auth-error, #login-button, #register-button, #logout-button,
.turn-reminders-button, #account-pill, #share-room-box,
.lobby-panel div:has(> .form-grid #join-room-input), .pm-rooms-panel, .pm-join,
.offline-copy-online, [data-opponent="online"] { display: none !important; }
.offline-copy-note { margin-top: 6px; font-size: 0.85rem; opacity: 0.85; }
    </style>`, "end of styles");
html = swap(html, '<div class="section-label" style="margin-top: 18px">Open Rooms</div>',
  '<div class="section-label offline-copy-online" style="margin-top: 18px">Open Rooms</div>', "Open Rooms label");
html = swap(html, "<p>Waiting rooms are public and do not include full game state.</p>",
  '<p class="offline-copy-online">Waiting rooms are public and do not include full game state.</p>', "Open Rooms copy");
html = swap(html, '<div id="open-room-list" class="open-room-list"></div>',
  '<div id="open-room-list" class="open-room-list offline-copy-online"></div>', "Open Rooms list");
html = swap(html, "<title>Naval Warfare · MJ Games</title>",
  '<title>MJ Games (offline copy)</title>\n    <meta name="claude:search" content="MJ Games offline copy: two turn-based strategy board games in one page. Naval Warfare is a carrier strike group battle on a hex-style sea map; Mud, Steel, and Glory is an off-road trail dice game. Play against computer opponents or pass and play on one device." />',
  "title");
fs.writeFileSync(path.join(out, "index.html"), html);

const copy = (rel, filter) => fs.cpSync(path.join(repo, rel), path.join(out, rel), { recursive: true, filter });
copy("client/assets", (src) => !/app-icon[\\/]splash|apple-touch-icon|manifest\.webmanifest/.test(src));
for (const f of ["config.json", "map.json", "units.json"]) copy("rules/" + f);
for (const f of ["naval-extras.js", "world-map.js"]) copy("shared/" + f);

/* ---------- Mud, Steel, and Glory ---------- */
const msgOut = path.join(out, "client/games/mud-steel-glory");
execFileSync(process.execPath, [path.join(repo, "tools/msg-standalone.mjs"), msgOut],
  { cwd: repo, stdio: "ignore", env: { ...process.env, MSG_TABS_HOME: "../../../index.html" } });

const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(out, p)); } })(out);
if (files.length > 256) throw new Error(`artifact-build: ${files.length} files; publish_files takes 256 per call`);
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
