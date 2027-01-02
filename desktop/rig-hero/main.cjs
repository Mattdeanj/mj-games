// Rig Hero for Windows. The game is the one on the website, always the newest: this is a window for it that is a program of
// its own. That is the point of it. Windows picks a graphics chip for each program, and gives a browser the small one in the
// processor on a laptop that has two; a page cannot change that, in a tab or installed from the browser. A program can.
// docs/rig-hero.md, "The Windows app".
const { app, BrowserWindow, Menu, ipcMain, session, shell, dialog } = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"), path = require("node:path");

const HOME = process.env.RIG_HERO_URL || "https://mj-games.vercel.app/client/games/rig-hero/", ORIGIN = new URL(HOME).origin;
const ours = url => { try { return new URL(url).origin === ORIGIN; } catch { return false; } };

// The fastest chip this computer has: the same note that Windows Settings (System, Display, Graphics, High performance) writes for a program. It is
// read as a program's drawing process starts, so it is written before that one does. A choice made there by hand is left alone.
// It names no card: with a gaming card that is the one, and with a single chip it changes nothing.
const KEY = "HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences";
function askForFastChip() {
  if (process.platform !== "win32") return;
  const reg = (...a) => execFileSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), a, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).toString();
  try { if (/GpuPreference=/.test(reg("query", KEY, "/v", process.execPath))) return; } catch { /* nothing noted yet */ }
  try { reg("add", KEY, "/v", process.execPath, "/t", "REG_SZ", "/d", "GpuPreference=2;", "/f"); } catch (e) { console.warn("The graphics card could not be asked for", e.message); }
}
askForFastChip();
app.commandLine.appendSwitch("ignore-gpu-blocklist");      // an older driver is still far faster than drawing on the processor
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

// Window size and full screen, kept from one time to the next.
const noteFile = () => path.join(app.getPath("userData"), "window.json");
const readNote = () => { try { return JSON.parse(fs.readFileSync(noteFile(), "utf8")) || {}; } catch { return {}; } };
let win = null;

// How many graphics chips there are, without Windows' own stand-in (Microsoft, 0x1414), which is there on every computer.
async function chips() {
  try { const g = await Promise.race([app.getGPUInfo("basic"), new Promise(r => setTimeout(r, 3000, null))]); return new Set(g.gpuDevice.filter(d => d.vendorId && d.vendorId !== 0x1414).map(d => d.vendorId + ":" + d.deviceId)).size; } catch { return 0; }      // 0: not known
}

async function open() {
  const n = readNote(), info = { version: app.getVersion(), chips: await chips() };
  ipcMain.removeAllListeners("rig-hero"); ipcMain.on("rig-hero", e => { e.returnValue = info; });      // (preload.cjs asks before the page runs)
  win = new BrowserWindow({ width: 1280, height: 800, minWidth: 640, minHeight: 400, show: false, backgroundColor: "#14110d", title: "Rig Hero", fullscreen: !!n.full, autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  if (!n.full && n.max !== false) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => { try { fs.writeFileSync(noteFile(), JSON.stringify({ full: win.isFullScreen(), max: win.isMaximized() })); } catch { /* next time as it was */ } });
  win.on("closed", () => { win = null; });
  const w = win.webContents;
  w.on("before-input-event", (e, k) => {
    if (k.type !== "keyDown") return;
    if (k.key === "F11" || (k.alt && k.key === "Enter")) { e.preventDefault(); if (!k.isAutoRepeat) win.setFullScreen(!win.isFullScreen()); }
    else if (k.key === "F5" || (k.control && k.key.toLowerCase() === "r")) { e.preventDefault(); if (!k.isAutoRepeat) w.reload(); }
  });
  // Only the games live in here. Anything else opens in the browser.
  const out = url => { if (/^https?:/.test(url)) shell.openExternal(url); };
  w.setWindowOpenHandler(({ url }) => { if (ours(url)) w.loadURL(url); else out(url); return { action: "deny" }; });
  w.on("will-navigate", (e, url) => { if (!ours(url)) { e.preventDefault(); out(url); } });
  w.on("did-fail-load", (e, code, why, url, main) => { if (main && code !== -3 && ours(url)) win.loadFile(path.join(__dirname, "offline.html"), { query: { to: url } }); });
  w.on("render-process-gone", (e, d) => {
    if (d.reason === "clean-exit" || !win) return;
    const pick = dialog.showMessageBoxSync(win, { type: "warning", title: "Rig Hero", message: "The game stopped.", detail: "Open it again to carry on.", buttons: ["Open again", "Close"], defaultId: 0, cancelId: 1 });
    if (pick === 0) w.reload(); else win.close();
  });
  w.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    // What the game asks a browser for, and nothing else, and only for the game.
    const MAY = new Set(["media", "fullscreen", "pointerLock", "keyboardLock", "clipboard-sanitized-write", "hid", "screen-wake-lock", "persistent-storage"]), s = session.defaultSession, sound = d => !d || !d.mediaTypes || !d.mediaTypes.includes("video");
    s.setPermissionRequestHandler((w, what, done, d) => done(MAY.has(what) && ours(d.requestingUrl) && sound(d)));
    s.setPermissionCheckHandler((w, what, origin, d) => MAY.has(what) && ours(origin) && d.mediaType !== "video");
    s.setDevicePermissionHandler(d => d.deviceType === "hid" && ours(d.origin));
    s.on("select-hid-device", (e, d, done) => { e.preventDefault(); done(d.deviceList[0] && d.deviceList[0].deviceId); });      // the game asks for its steering wheel by name (js/rim.js), so the first is it
    open();
  });
}
