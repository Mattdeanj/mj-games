// The dice tray's verdict on a pass by 0 or 1 ("Dead on · 2 dmg", "By 1 · 1 dmg") must say the damage the
// engine will really take (passStage / takeDamage): none with Spotter working, and no more than Skid
// Plates still lets through this turn. It used to say 2 or 1 damage whatever gear was working.
// Run: node client/games/mud-steel-glory/tests/close-call-text.mjs   ("Close call text check passed.")
//      SHOTS=/tmp/dir also saves the tray at 393x852 with Spotter working, and after a bump.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-close-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  await page.locator('[data-st="NH"]').press("Enter");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
  await page.evaluate(() => {
    const { E, g, act } = __msg, p = E.current(g);
    p.at = "UT"; p.tc = "4H"; p.tire = "H"; p.front = false; p.rear = false; p.mustClear = false; p.damage = 0;
    g.t.used = 0;
    act({ type: "attemptTrail", trail: "t34" });
  });
  // Sets the roll to pass by `margin` with the given gear working and this turn's damage so far, and reads the verdict.
  const verdict = (margin, fx, dmgTaken, bump) => page.evaluate(({ margin, fx, dmgTaken, bump }) => {
    const { E, g, refresh } = __msg, p = E.current(g), a = g.attempt;
    g.t.fx = Object.assign({}, fx); g.t.dmgTaken = dmgTaken;
    // A bump die (d8) showing `bump`, or none.
    a.dice = a.dice.filter((d) => d.src !== "bump"); a.bumped = !!bump;
    if (bump) a.dice.push({ id: 900, src: "bump", sides: 8, value: bump });
    const tot = a.dice.reduce((s, d) => s + E.dieValue(p, d), 0) + (g.t.fx.coilovers ? 4 : 0) - (g.t.fx["zip-ties"] ? 0 : p.damage);
    a.target = tot - margin;
    refresh();
    // What the engine takes on that pass (on a copy).
    const copy = JSON.parse(JSON.stringify(g)), before = copy.players[copy.turn].damage;
    E.apply(copy, { type: "commit", player: copy.turn });
    return { text: document.querySelector(".tray .m-state").textContent, took: copy.players[g.turn].damage - before };
  }, { margin, fx, dmgTaken, bump });
  if (process.env.SHOTS) {
    await verdict(0, { spotter: true }, 0);
    await page.screenshot({ path: join(process.env.SHOTS, "close-call-spotter.png") });
    await verdict(3, {}, 0, 5);
    await page.screenshot({ path: join(process.env.SHOTS, "bump-clear.png") });
  }
  const cases = [
    [0, {}, 0, /^Dead on · 2 dmg$/], [1, {}, 0, /^By 1 · 1 dmg$/],
    [0, { spotter: true }, 0, /^Dead on$/], [1, { spotter: true }, 0, /^By 1$/],
    [0, { "skid-plates": true }, 2, /^Dead on · 1 dmg$/], [0, { "skid-plates": true }, 3, /^Dead on$/], [1, { "skid-plates": true }, 1, /^By 1 · 1 dmg$/],
    [3, {}, 0, /^Clear by 3$/],
    // After a bump the d8 is taken as damage on a pass too (2026-12-20: the verdict left it out).
    [3, {}, 0, /^Clear by 3 · 5 dmg$/, 5], [0, {}, 0, /^Dead on · 6 dmg$/, 4], [1, {}, 0, /^By 1 · 3 dmg$/, 2],
    [2, { spotter: true }, 0, /^Clear by 2$/, 7], [4, { "skid-plates": true }, 1, /^Clear by 4 · 2 dmg$/, 6],
  ];
  for (const [margin, fx, dmgTaken, want, bump] of cases) {
    const r = await verdict(margin, fx, dmgTaken, bump);
    const label = `pass by ${margin} with ${Object.keys(fx).join(", ") || "no gear"}${bump ? `, a bump of ${bump}` : ""}, ${dmgTaken} damage taken this turn`;
    assert.match(r.text, want, `${label}: the tray says "${r.text}"`);
    const said = Number((r.text.match(/(\d+) dmg/) || [0, 0])[1]);
    assert.equal(said, r.took, `${label}: the tray says ${said} damage, the engine takes ${r.took}`);
    console.log(`ok - ${label}: "${r.text}"`);
  }
  assert.deepEqual(errors, []);
  console.log("Close call text check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
