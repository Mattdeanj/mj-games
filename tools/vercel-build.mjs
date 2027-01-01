// Build the MJ Games static site for Vercel (vercel.json runs this).
// Starts from the offline copy (tools/artifact-build.mjs: both games, vs computer and pass & play,
// no server) and turns it into an installable site that plays with no connection, as the old server did:
//   - home-screen install: the web app manifest, icons and iPhone launch screens come back;
//   - offline play: a service worker (offline-worker.js) keeps the games on the device. It uses a saved file only
//     while it is the one the site has now, so an update shows the first time a game is opened after it.
// Usage: node tools/vercel-build.mjs [outDir]   (default vercel-site)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeOfflineWorker } from "./offline-worker.mjs";
import { pack } from "./rig-hero/pack.mjs";
import { addReader, grid } from "./rig-hero/grid.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(repo, process.argv[2] || "vercel-site");
execFileSync(process.execPath, [path.join(repo, "tools/artifact-build.mjs"), out], { stdio: "inherit" });
fs.rmSync(out + "-files.json", { force: true });

function edit(rel, fn) {
  const file = path.join(out, rel);
  const before = fs.readFileSync(file, "utf8");
  const after = fn(before);
  if (after === before) throw new Error("vercel-build: nothing changed in " + rel);
  fs.writeFileSync(file, after);
}
function swap(text, from, to, what) {
  if (!text.includes(from)) throw new Error("vercel-build: couldn't find " + what);
  return text.replace(from, to);
}

// Home-screen icons and launch screens (the offline copy leaves them out).
fs.cpSync(path.join(repo, "client/assets/app-icon"), path.join(out, "client/assets/app-icon"), { recursive: true });

const register = `<script>
      if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.register(new URL('/offline-sw.js', location.href), { scope: '/' })
          .catch((error) => console.warn('Offline play unavailable:', error));
        const fill = () => navigator.serviceWorker.ready.then((r) => r.active.postMessage('fill')).catch(() => {});
        navigator.serviceWorker.addEventListener('controllerchange', fill); fill();
      }
    </script>`;

// Naval Warfare page: put back the manifest and apple-touch links, and word it as a site.
const srcHead = fs.readFileSync(path.join(repo, "client/src/index.html"), "utf8");
const iconLinks = srcHead.match(/^\s*<link rel="(?:apple-touch-icon|apple-touch-startup-image|manifest)"[^>]*>$/gm) || [];
if (!iconLinks.length) throw new Error("vercel-build: no icon links in client/src/index.html");
edit("index.html", (t) => {
  t = swap(t, "<title>MJ Games (offline copy)</title>", "<title>MJ Games</title>", "title");
  t = t.replace(/\s*<meta name="claude:search"[^>]*>/, "");
  t = swap(t, '<meta name="theme-color"', iconLinks.map((l) => l.trim().replaceAll("__APP_BASE_PATH__", ".")).join("\n    ") + '\n    <meta name="theme-color"', "theme-color meta");
  t = t.replace("<p>Offline copy: play against the computer or pass and play. Sign-in and online games are on the live site.</p>",
    "<p>Play against the computer or pass and play. Works with no connection once opened.</p>");
  t = t.replace('<p class="offline-copy-note">Offline copy: computer and pass &amp; play only. Online rooms, sign-in and turn reminders need the live site.</p>',
    '<p class="offline-copy-note">Computer and pass &amp; play. Plays offline once opened.</p>');
  return swap(t, "</body>", "  " + register + "\n  </body>", "Naval Warfare </body>");
});
edit("client/games/mud-steel-glory/index.html", (t) => swap(t, "</body>", "  " + register + "\n  </body>", "Mud, Steel & Glory </body>"));

// Rig Hero: the driving game, a standalone page that borrows Mud, Steel & Glory's art from next door. It gets a tab
// in the other two games' switcher, and its online convoy talks to the rooms function (api/rig.ts) on this same site.
// Where the online convoy rooms run: the one small server on Render (render.yaml, server/rigServer.ts). RIG_SERVER=/api/rig
// goes back to the rooms function on this site, where friends can land on different copies and miss each other's room.
const RIG_SERVER = (process.env.RIG_SERVER || "").trim() || "https://rig-hero-rooms.onrender.com";
const rhSrc = path.join(repo, "client/games/rig-hero"), rhOut = path.join(out, "client/games/rig-hero");
for (const part of ["index.html", "manifest.webmanifest", "css", "js", "vendor", "textures", "models", "data", "icons", "art", "sounds"]) fs.cpSync(path.join(rhSrc, part), path.join(rhOut, part), { recursive: true });
// The trails' heights and grounds go out packed tighter than PNG can, to the bit the same (grid.mjs checks each one as it is made).
{
  const png = path.join(rhOut, "js/png.js"); fs.writeFileSync(png, addReader(fs.readFileSync(png, "utf8")));
  // (the game's own reader, run from a folder that says its scripts are modules, which the site's does not)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rh-grid-")); for (const d of ["js", "vendor"]) fs.mkdirSync(path.join(tmp, d));
  fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}'); fs.copyFileSync(png, path.join(tmp, "js/png.js")); fs.copyFileSync(path.join(rhOut, "vendor/fflate.min.js"), path.join(tmp, "vendor/fflate.min.js"));
  const { decodePNG } = await import(pathToFileURL(path.join(tmp, "js/png.js")).href), data = path.join(rhOut, "data"); let was = 0, now = 0;
  const pics = fs.readdirSync(data, { recursive: true }).map(String).filter((f) => f.endsWith(".png"));
  for (let i = 0; i < pics.length; i += 8) await Promise.all(pics.slice(i, i + 8).map(async (f) => { const file = path.join(data, f), b = fs.readFileSync(file), z = await grid(b, decodePNG); was += b.length; now += z.length; if (z !== b) fs.writeFileSync(file, z); }));
  console.log(`Rig Hero trails: ${pics.length} files, ${(was / 1e6).toFixed(0)} MB packed to ${(now / 1e6).toFixed(0)} MB`); fs.rmSync(tmp, { recursive: true, force: true });
}
await pack(rhOut);
edit("client/games/rig-hero/index.html", (t) => {
  t = swap(t, '<link rel="manifest"', '<meta name="rh-server" content="' + RIG_SERVER + '" />\n    <meta name="rh-offline" content="/offline-files.json" />\n    <link rel="manifest"', "Rig Hero manifest link");
  return swap(t, "</body>", "  " + register + "\n  </body>", "Rig Hero </body>");
});
const rigTab = (t, href, what) => {
  const m = t.match(/^(\s*)<a class="mj-tab" href="[^"]*"[^>]*>Mud, Steel &amp; Glory<\/a>$/m);
  if (!m) throw new Error("vercel-build: couldn't find the game tabs in " + what);
  return t.replace(m[0], m[0] + "\n" + m[1] + '<a class="mj-tab" href="' + href + '">Rig Hero</a>');
};
edit("index.html", (t) => rigTab(t, "client/games/rig-hero/", "Naval Warfare"));
edit("client/games/mud-steel-glory/index.html", (t) => rigTab(t, "../rig-hero/", "Mud, Steel & Glory"));
// Rig Hero's trails, rig models and High graphics' ground photos are big (over 100 MB together): the worker does not fetch them up front. It keeps
// each one the first time a player loads it, so a trail already driven still opens with no connection.
const tooBigToPrefetch = (f) => /^\/client\/games\/rig-hero\/(data|models|textures\/high|textures\/city)\//.test(f) && !/\/data\/(catalog|index)\.json$/.test(f);

// iOS reads the launch screens itself, once.
const made = writeOfflineWorker(out, { skip: (f) => f.startsWith("/client/assets/app-icon/splash/"), later: tooBigToPrefetch });
console.log(`Vercel site: ${out} (${made.count} files, ${made.kept} saved ahead of time, version ${made.version})`);
