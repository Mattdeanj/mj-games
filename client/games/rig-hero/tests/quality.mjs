// node tests/quality.mjs — the Graphics setting: what older saves turn into, and that High waits (no browser).
import assert from "node:assert/strict";
import { graphicsName, settle, highOpen, firstQuality, chipName, shellOf, startOn } from "../js/quality.js";
const go = (o, open) => settle(structuredClone(o), open);
assert.deepEqual(go({ quality: "high", pace: { high: 0.8, medium: 0.6 } }), { quality: "medium", pace: { medium: 0.8 }, look: 3 }, "the old High is the new Medium, as sharp as it had settled");
assert.deepEqual(go({ quality: "high", pace: { medium: 0.6 } }).pace, { medium: 1 }, "what the old Medium settled at is not the new one's");
assert.equal(go({ quality: "medium" }).quality, "medium");
assert.equal(go({ quality: "medium", pace: { medium: 0.8 } }).quality, "medium");
assert.equal(go({ quality: "medium", pace: { medium: 0.55 } }).quality, "low", "a device that could not hold the old Medium goes to Low");
assert.equal(settle({ quality: "medium" }, false, true).quality, "low", "a tablet's old Medium, and split screen's on a small chip, goes to Low");
assert.equal(settle({ quality: "high" }, false, true).quality, "medium", "a picked High is kept there: it is the same picture");
assert.equal(settle({ quality: "medium", look: 2 }, false, true).quality, "medium", "and a Medium picked since is left alone");
assert.equal(go({ quality: "low", pace: { low: 0.5 } }).quality, "low");
assert.equal(go({ units: "km" }).quality, undefined, "a save with no choice gets the starting one");
assert.equal(go({ quality: "medium", pace: { medium: 0.55 }, look: 2 }).quality, "medium", "only once: a Medium picked since is left alone");
assert.equal(go({ quality: "high", look: 2 }, false).quality, "medium", "High is not to be had until it is ready");
assert.equal(go({ quality: "high", look: 2 }, true).quality, "high");
assert.equal(go({ quality: "junk", look: 2 }).quality, "medium");
// a phone: Medium is the lighter picture, and its High is what Medium was (owner, 2027-01-02)
const phone = o => settle(structuredClone(o), true, false, true);
assert.deepEqual(phone({ quality: "medium", look: 2, pace: { medium: 0.6 } }), { quality: "lite", look: 3, pace: { medium: 0.6 } }, "a phone on Medium stays on Medium, starting at full sharpness");
assert.equal(phone({ quality: "high", look: 2 }).quality, "medium", "a phone on a computer's High goes to its own High");
assert.equal(phone({ quality: "low", look: 2 }).quality, "low"); assert.equal(phone({ quality: "medium", look: 3 }).quality, "medium", "only once: a phone's picked High is kept");
assert.equal(phone({ quality: "high", look: 3 }).quality, "medium"); assert.equal(phone({ quality: "junk", look: 3 }).quality, "lite"); assert.equal(phone({ units: "km" }).quality, undefined);
assert.equal(go({ quality: "lite", look: 3 }, true).quality, "medium", "a computer has no lighter Medium");
assert.deepEqual(["low", "lite", "medium"].map(q => graphicsName(q, true)), ["Low", "Medium", "High"]); assert.equal(graphicsName("medium", false), "Medium");
assert.equal(highOpen(new URLSearchParams("high=1")), true);
assert.equal(firstQuality(true, 393), "lite"); assert.equal(firstQuality(true, 1024), "low"); assert.equal(firstQuality(false, 1080), "medium");
const W = " Direct3D11 vs_5_0 ps_5_0, D3D11)";
for (const [raw, name, weak] of [
  ["ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820)" + W, "NVIDIA GeForce RTX 4070 Laptop GPU", false],
  ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6)" + W, "Intel Iris Xe Graphics", true],
  ["ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55)" + W, "Intel Arc Graphics", true],
  ["ANGLE (Intel, Intel(R) Arc(TM) A770M Graphics (0x00005690)" + W, "Intel Arc A770M Graphics", false],
  ["ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638)" + W, "AMD Radeon Graphics", true],
  ["ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF)" + W, "AMD Radeon 780M Graphics", true],
  ["ANGLE (AMD, AMD Radeon RX 6800S (0x000073EF)" + W, "AMD Radeon RX 6800S", false],
  ["ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)", "Apple M3", false],
]) assert.deepEqual(chipName(raw), { name, weak }, raw);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
assert.equal(shellOf(UA, [{ brand: "Google Chrome" }], true).text, "Google Chrome, as an installed app"); assert.equal(shellOf(UA + " Edg/150.0.0.0", [], false).text, "Microsoft Edge"); assert.equal(shellOf("", [], false).text, "This browser");
assert.ok(shellOf(UA + " Electron/45.0.0", [], false).own); assert.equal(startOn(null), "medium");
for (const [name, weak, is] of [["Intel UHD Graphics 620", true, "low"], ["AMD Radeon Vega 8 Graphics", true, "low"], ["AMD Radeon Graphics", true, "low"], ["Google SwiftShader", true, "low"], ["AMD Radeon 610M", true, "low"], ["AMD Radeon 680M", true, "medium"], ["AMD Radeon 780M Graphics", true, "medium"], ["Intel Iris Xe Graphics", true, "medium"], ["NVIDIA GeForce GTX 1050", false, "medium"]]) assert.equal(startOn({ name, weak }), is, name);
assert.equal(chipName(""), null); assert.equal(chipName("WebKit WebGL"), null);
console.log("Graphics setting check passed.");
