// Optional GPU smoke test. Set PLAYWRIGHT_MODULE to an installed entry point
// and CHROMIUM_PATH if the Playwright browser isn't installed.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await (pw.default || pw).chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const server = await serve();
try {
  for (const id of ["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class"])
    for (const mobile of [false, true]) {
      const page = await browser.newPage({
        viewport: mobile ? { width: 393, height: 852 } : { width: 960, height: 620 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      const failures = [];
      page.on("pageerror", (err) => failures.push(err.message));
      page.on("console", (m) => {
        if (/Shader Error|GL_INVALID|WebGL: INVALID|VALIDATE_STATUS false|Rig detail unavailable|CONTEXT_LOST/i.test(m.text()))
          failures.push(m.text());
      });
      const gear = mobile ? "40s-with-a-lift,air-lockers,beadlock-wheels" : "air-lockers";
      await page.goto(server.url + "?trail=t34&hook=1&rig=" + id + "&gear=" + gear, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 90000 });
      const result = await page.evaluate(async () => {
        const g = window.__rh.game;
        g.running = false;
        const counts = [];
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4 && g.cam !== i; j++) g.nextCamera();
          if (g.cam !== i) throw Error("Camera unavailable");
          g._camera(0.016, true);
          g.render();
          counts.push(g.renderer.info.render.calls);
        }
        // Make the shader sample the live reflection cube after a complete refresh.
        g.camera.position.copy(g.model.body.position);
        g.camera.position.z += 4;
        g.camera.lookAt(g.model.body.position);
        for (let i = 0; i < 26; i++) g.model.view(g.renderer, g.scene, g.camera, "high");
        for (let i = 0; i < 300 && g.model.root.userData.level !== "close"; i++) await new Promise((r) => setTimeout(r, 25));
        g.renderer.render(g.scene, g.camera);
        const gl = g.renderer.getContext();
        return { counts, level: g.model.root.userData.level, glError: gl.getError(), lost: gl.isContextLost() };
      });
      await page.evaluate(() => window.__rh.quit());
      await page.close();
      assert.deepEqual(failures, []);
      assert.ok(result.counts.every((n) => n > 0));
      assert.equal(result.level, "close");
      assert.equal(result.glError, 0);
      assert.equal(result.lost, false);
      console.log(id, mobile ? "lifted portrait" : "stock desktop", result);
    }
} finally {
  await browser.close();
  server.close();
}
