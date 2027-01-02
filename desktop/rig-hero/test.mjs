// node test.mjs [program] : opens the app (or the built program named) on the site at RIG_HERO_URL, or the live one, and checks that
// the menu comes up, the page knows it is in the app, a save is there the next time, other sites stay out, the
// microphone is allowed and the camera is not, and F11 fills the screen. On Windows also: the fast chip has been asked for, once.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createRequire } from "node:module";
const pw = await import("playwright-core").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { _electron } = pw.default || pw;
const exe = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "rig-hero-")), env = { ...process.env }; delete env.NODE_OPTIONS;
const soft = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--user-data-dir=" + data, ...(process.platform === "linux" ? ["--no-sandbox"] : [])];
const start = async () => {
  const a = await _electron.launch({ executablePath: exe || createRequire(import.meta.url)("electron"), args: [...(exe ? [] : ["."]), ...soft], env, timeout: 120000 }), p = await a.firstWindow({ timeout: 120000 });
  await p.waitForSelector(".spot", { state: "attached", timeout: 240000 }); return { a, p };
};
const card = () => execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences"]).toString();
let { a, p } = await start();
const errs = []; p.on("pageerror", e => errs.push(String(e)));
const on = await a.evaluate(({ app }) => ({ exe: process.execPath, chrome: process.versions.chrome, v: app.getVersion() })); console.log("menu up", on);
const info = await p.evaluate(() => window.rigHeroApp); assert.equal(info.version, exe ? on.v : info.version); assert.equal(typeof info.chips, "number"); console.log("page knows the app", info);
if (process.platform === "win32") { const t = card(); assert.ok(t.includes(on.exe) && t.includes("GpuPreference=2;"), t); console.log("fast chip asked for"); execFileSync("reg", ["add", "HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences", "/v", on.exe, "/t", "REG_SZ", "/d", "GpuPreference=1;", "/f"]); }
assert.deepEqual(await p.evaluate(async () => { const t = async c => { try { (await navigator.mediaDevices.getUserMedia(c)).getTracks().forEach(t => t.stop()); return "yes"; } catch (e) { return e.name; } }; return [await t({ audio: true }), await t({ video: true })]; }), ["yes", "NotAllowedError"]); console.log("microphone yes, camera no");
await a.evaluate(({ shell }) => { globalThis.sent = []; shell.openExternal = u => { globalThis.sent.push(u); return Promise.resolve(); }; }); const at = p.url();
await p.evaluate(() => { window.open("https://example.com/a"); location.href = "https://example.com/b"; }); await p.waitForTimeout(1500); assert.equal(p.url(), at); assert.deepEqual((await a.evaluate(() => globalThis.sent)).sort(), ["https://example.com/a", "https://example.com/b"]); console.log("other sites open in the browser");
const full = () => a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), key = () => a.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0].webContents; w.focus(); w.sendInputEvent({ type: "keyDown", keyCode: "F11" }); w.sendInputEvent({ type: "keyUp", keyCode: "F11" }); });
if (process.platform === "win32") { await key(); await p.waitForTimeout(1500); assert.equal(await full(), true); await key(); await p.waitForTimeout(1500); assert.equal(await full(), false); console.log("F11 fills the screen and back"); }
await p.evaluate(() => { const k = "rig-hero-v1", s = JSON.parse(localStorage.getItem(k) || "{}"); s.rig = "jeep-wrangler-jl"; s.testMark = 7; localStorage.setItem(k, JSON.stringify(s)); });
await p.waitForTimeout(6000);      // (Chromium writes it to disk a few seconds later)
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
assert.deepEqual(errs, []); await a.close();
({ a, p } = await start()); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("rig-hero-v1")).testMark), 7); console.log("the save is there the next time");
if (process.platform === "win32") { assert.ok(/GpuPreference=1;/.test(card()), "a choice made by hand is left alone"); console.log("a choice made by hand is left alone"); }
await a.close(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 }); console.log("Windows app check passed.");
