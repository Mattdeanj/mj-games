// Exercise the offline file and the real strip renderer at fixed points in a crossing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-trails-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(() => localStorage.setItem("msg-profile", JSON.stringify({
    games: 1, wins: 1, points: 10, badges: ["t35", "t9"], recorded: []
  })));
  await page.goto(pathToFileURL(file).href);
  await page.click("#btn-garage");
  assert.equal(await page.locator("#sheet .badge-svg image").count(), 40);
  assert.equal(await page.locator(".patch-open").count(), 2);
  for (const [width, height] of [[393,852], [393,660], [852,393], [1280,800]]) {
    await page.setViewportSize({ width, height });
    const open = page.locator(".patch-open").first();
    await open.click();
    const close = page.locator(".patch-view .key");
    const rect = await close.boundingBox();
    assert.ok(rect.height >= 44 && rect.y + rect.height <= height);
    await page.keyboard.press("Escape");
    await page.waitForSelector(".patch-view", { state: "detached" });
    assert.ok(await open.isVisible());
  }
  const counts = await page.evaluate(() => {
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    host.style.width = "375px";
    let queue = [], positions = 0, animations = 0;
    window.requestAnimationFrame = cb => queue.push(cb);
    const frame = t => { const tasks = queue; queue = []; tasks.forEach(cb => cb(t)); };
    const terrain = new Set();
    for (const tr of MSGData.trails) {
      const patch = MSGBadges.svg(tr.id, 320);
      if (!patch.includes(tr.art)) throw Error("Missing patch " + tr.id);
      for (const rig of MSGData.rigs) {
        for (let i = 0; i < tr.stages.length; i++) {
          const strip = MSGTray.strip(tr, i, { rig: rig.id });
          host.replaceChildren(strip);
          const scene = strip.querySelector(".run-scene").getBoundingClientRect();
          const truck = strip.querySelector(".rs-rig").getBoundingClientRect();
          const expected = (i + .5) * scene.width / tr.stages.length;
          if (Math.abs(truck.left + truck.width / 2 - scene.left - expected) > 1) throw Error("Misaligned " + tr.id);
          positions++;
          queue = [];
        }
      }
    }
    for (const rig of MSGData.rigs) {
      for (const id of ["t1", "t3", "t8", "t9", "t23"]) {
        const tr = MSGEngine.trailById(id);
        for (const failed of [false,true]) {
          const strip = MSGTray.strip(tr, 1, { rig: rig.id, start: 0, from: 0, failed });
          host.replaceChildren(strip);
          const vehicle = strip.querySelector(".rs-rig");
          const end = vehicle.getBoundingClientRect().left;
          frame(100);
          const tire = strip.querySelector(".trail-wheel");
          const initial = tire.getAttribute("transform");
          frame(550);
          if (strip.querySelectorAll(".trail-wheel").length !== 2 || tire.getAttribute("transform") === initial ||
              !strip.querySelector(".trail-body").hasAttribute("transform")) throw Error("Static rig " + rig.id);
          const canvas = strip.querySelector(".trail-spray");
          const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
          if (!pixels.data.some(v => v > 0)) throw Error("No spray on " + id);
          terrain.add(tr.stages[1].terrain);
          frame(1800);
          if (canvas.isConnected || tire.hasAttribute("transform") || Math.abs(vehicle.getBoundingClientRect().left - end) > .5)
            throw Error("Motion did not settle " + id);
          animations++;
        }
      }
    }
    window.MSG_REDUCED = true;
    window.dispatchEvent(new Event("msg-motion"));
    host.replaceChildren(MSGTray.strip(MSGData.trails[0], 1, { rig: "ford-bronco", from: 0, start: 0 }));
    frame(400);
    if (host.querySelector("canvas,.trail-wheel")) throw Error("Reduced motion was ignored");
    return [positions, animations, terrain.size];
  });
  assert.deepEqual(counts, [2032, 160, 5]);
  assert.deepEqual(errors, []);
  console.log("40 patches, 2032 positions, 160 crossings and failures, all five terrain types and reduced motion passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
