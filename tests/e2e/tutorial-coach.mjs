// Rules audit: the First Command tutorial (07a-scenarios.js TUTORIAL_STEPS) played through a person's real taps,
// started as the Training list starts it (startScenario('tutorial')). Each coach step must ask only for what the game
// lets the person do with the taps it names, and the coach must move on when they do it:
//  1. "Select a ship": the glowing stack is the person's own, at their shipyard, and holds a Destroyer; tapping it
//     opens the piece list and picking the Destroyer selects it.
//  2. "Move": the outlined tiles are where the Destroyer may sail; tapping the one nearest the frigate moves it.
//  3. "Read the threat": with nothing selected, a tap on the enemy frigate shows its red striped zone (it used to open
//     the attack card instead whenever a ship could reach it, so a phone could never do this step).
//  4. "Open fire": select a ship in range, tap the frigate, press Fire: the attack is logged.
//  5-6. End Phase, then a build key and Build at the yard (bank goes down by the cost), then End Turn.
//  7. "You have the conn": Got it ends the tutorial and marks it done.
// Other ways through: firing before reading the threat (the coach used to stay on "Read the threat" for good once
// the frigate was sunk), ending the phase before firing (the Build step shows, then "Open fire" comes back next
// turn), and the Skip key. On every step: the coach's text stays in its box, the glowing things are on screen, the
// coach doesn't cover the board in portrait, no refusal toast, no page error. Sizes: 393x852 and 393x660 phones,
// landscape phone, desktop. The tutorial's board online: MISSIONS=tutorial node tests/e2e/mission-fog-people-parity.mjs
// Run: node tests/e2e/tutorial-coach.mjs   ("Tutorial coach check passed.")
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const SIZES = [
  { name: '393x852', width: 393, height: 852, mobile: true },
  { name: '393x660', width: 393, height: 660, mobile: true },
  { name: 'landscape', width: 852, height: 393, mobile: true },
  { name: 'desktop', width: 1280, height: 800, mobile: false },
];
const PATHS = (process.env.PATHS || 'book,fire-first,close-in-later,skip').split(',');

const { server, url } = await startTestServer(Number(process.env.PORT || 3276));
const browser = await launchBrowser();
const failures = [];
let stepsChecked = 0;

async function runPath(size, path) {
  const where = `${size.name} ${path}`;
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile });
  await context.addInitScript(timeCompressionScript(10));
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(() => window.__nw.run(`(() => {
    window.__toasts = [];
    const real = showToast;
    showToast = (message, ...rest) => { window.__toasts.push(String(message)); return real(message, ...rest); };
    startScenario('tutorial');
  })()`));
  await page.waitForTimeout(400);
  const run = (code) => page.evaluate((code) => window.__nw.run(code), code);
  const fail = (message) => failures.push(`${where}: ${message}`);
  const settle = () => page.waitForTimeout(350);
  const tap = async (handle, label) => {
    if (!handle) { fail(`nothing to tap for ${label}`); return false; }
    await handle.scrollIntoViewIfNeeded().catch(() => {});
    const box = await handle.boundingBox();
    if (!box) { fail(`${label} is not on screen`); return false; }
    if (size.mobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await settle();
    return true;
  };
  // The coach's keys (Skip, Got it) sit behind More when it is folded.
  const coachKey = async (name) => {
    const sel = `.tutorial-coach [data-coach="${name}"]`;
    if (!(await page.$(sel).then((h) => h && h.isVisible()))) await tap(await page.$('.tutorial-coach [data-coach="toggle"]'), 'More on the coach');
    return page.$(sel);
  };
  const tile = (row, col) => page.$(`#board-grid .tile[data-tile-row="${row}"][data-tile-col="${col}"]`);
  const unitAt = (owner, type) => run(`(() => { const u = currentGameState.units.find((x) => x.owner === ${owner} && x.type === '${type}' && x.hp > 0); return u ? { id: u.id, row: u.row, col: u.col } : null; })()`);
  const coach = () => run(`(() => ({ step: activeScenario?.step, tutorial: Boolean(activeScenario?.tutorial), hidden: tutorialCoach.classList.contains('hidden'),
    title: tutorialCoach.querySelector('.coach-title strong')?.textContent || '', progress: tutorialCoach.querySelector('.coach-progress')?.textContent || '',
    phase: currentGameState.phase, active: currentGameState.activePlayer, turn: currentGameState.turn, winner: currentGameState.winner || null }))()`);

  // The checks every step gets.
  const checkStep = async (expectTitle) => {
    stepsChecked += 1;
    const c = await coach();
    if (expectTitle && c.title !== expectTitle) fail(`coach shows "${c.title}" (${c.progress}), expected "${expectTitle}"`);
    // Measured twice: the board refits a frame or two after a phase change, so only what lasts counts.
    const measure = () => page.evaluate(() => {
      const out = [];
      const box = document.querySelector('.tutorial-coach');
      if (!box || box.classList.contains('hidden')) return out;
      for (const el of box.querySelectorAll('*')) {
        if (!el.offsetParent || !el.textContent.trim() || el.children.length > 3) continue;
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto') out.push(`coach text runs out of its box: ${el.className || el.tagName} "${el.textContent.trim().slice(0, 40)}"`);
      }
      const coachRect = box.getBoundingClientRect();
      if (coachRect.right > innerWidth + 1 || coachRect.left < -1) out.push('the coach runs off the screen');
      const grid = document.getElementById('board-grid');
      if (grid && innerHeight > innerWidth && !box.classList.contains('coach-open')) {
        const g = grid.getBoundingClientRect();
        const visibleTop = Math.max(g.top, 0);
        const overlap = Math.min(coachRect.bottom, g.bottom) - Math.max(coachRect.top, visibleTop);
        const across = Math.min(coachRect.right, g.right) - Math.max(coachRect.left, g.left);
        const buildOpen = document.body.dataset.buildOpen === 'true' || document.querySelector('#build-panel:not(.hidden) .yard-order');
        if (overlap > 4 && across > 4 && !buildOpen) out.push(`the coach covers ${Math.round(overlap)}px of the board (${box.querySelector('.coach-title strong')?.textContent}; page scrolled ${Math.round(scrollY)}px, board scrolled ${Math.round(grid.closest('.board-scroll, .board-wrap, .board-frame')?.scrollTop || 0)}px; coach ${box.className})`);
      }
      for (const el of document.querySelectorAll('.tutorial-pulse')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) out.push(`a glowing ${el.id || el.className.split(' ')[0]} is off screen`);
      }
      return out;
    });
    let layout = await measure();
    if (layout.length) { await page.waitForTimeout(700); layout = await measure(); }
    layout.forEach(fail);
    const toasts = await page.evaluate(() => window.__toasts.splice(0));
    toasts.filter((t) => /can't|cannot|not allowed|refused|invalid|no longer|out of range/i.test(t)).forEach((t) => fail(`refused: "${t}"`));
    return c;
  };
  const waitForMyTurn = async () => {
    await page.waitForFunction(() => window.__nw.run('currentGameState.activePlayer === 1 && currentGameState.phase === "action" && !cpuTurnInProgress'), null, { timeout: 60000 })
      .catch(async () => page.waitForFunction(() => window.__nw.run('currentGameState.activePlayer === 1 && currentGameState.phase === "action"'), null, { timeout: 60000 }));
    await settle();
  };
  const endPhaseKey = () => page.$('#end-turn-button');

  // 1. Select a ship.
  await checkStep('Select a ship');
  const stack = await run(`(() => {
    const pulse = [...document.querySelectorAll('#board-grid .tutorial-pulse')];
    const ids = pulse.map((el) => el.dataset.unitId);
    const units = currentGameState.units.filter((u) => ids.includes(u.id));
    const tileEl = pulse[0]?.closest('.tile');
    const row = Number(tileEl?.dataset.tileRow); const col = Number(tileEl?.dataset.tileCol);
    const here = currentGameState.units.filter((u) => u.row === row && u.col === col && u.hp > 0);
    const yard = (currentGameState.shipyards || []).find((y) => y.owner === 1) || null;
    return { count: pulse.length, own: units.every((u) => u.owner === 1), destroyer: here.some((u) => u.owner === 1 && u.type === 'destroyer'), row, col, yard: yard && [yard.row, yard.col], stackSize: here.length };
  })()`);
  if (!stack.count) fail('no glowing stack on step 1');
  if (!stack.own) fail('the glowing stack is not the person\'s own');
  if (!stack.destroyer) fail('the glowing stack has no Destroyer');
  if (stack.yard && (stack.yard[0] !== stack.row || stack.yard[1] !== stack.col)) fail(`the glowing stack (${stack.row},${stack.col}) is not at the shipyard (${stack.yard})`);
  await tap(await page.$('#board-grid .tutorial-pulse'), 'the glowing stack');
  if (stack.stackSize > 1) {
    const option = page.locator('#stack-picker-list button, #stack-picker-list [role=button], #stack-picker-list li').filter({ hasText: /destroyer/i }).first();
    if (!(await option.count())) fail('the piece list has no Destroyer');
    else await tap(await option.elementHandle(), 'the Destroyer in the piece list');
  }
  const selected = await run('getSelectedUnit(currentGameState)?.type || null');
  if (selected !== 'destroyer') fail(`picking the Destroyer selected ${selected}`);

  // 2. Move toward the frigate.
  await checkStep('Move');
  const frigate = await unitAt(2, 'frigate');
  const destroyer = await unitAt(1, 'destroyer');
  const targets = await page.evaluate(() => [...document.querySelectorAll('#board-grid .tile.move-target')].map((t) => [Number(t.dataset.tileRow), Number(t.dataset.tileCol)]));
  if (!targets.length) fail('no outlined tiles to move to');
  const reach = await run(`(() => { const d = getSelectedUnit(currentGameState); return d ? Number(getUnitStats(d).move ?? d.move ?? 0) : 0; })()`).catch(() => 0);
  targets.forEach(([r, c]) => { if (reach && Math.max(Math.abs(r - destroyer.row), Math.abs(c - destroyer.col)) > reach) fail(`outlined tile ${r},${c} is further than the Destroyer sails (${reach})`); });
  const dist = ([r, c]) => Math.abs(r - frigate.row) + Math.abs(c - frigate.col);
  const goal = targets.sort((a, b) => dist(a) - dist(b))[0];
  if (goal) await tap(await tile(goal[0], goal[1]), `outlined tile ${goal}`);
  const moved = await unitAt(1, 'destroyer');
  if (goal && (moved.row !== goal[0] || moved.col !== goal[1])) fail(`the Destroyer didn't sail to the tapped tile ${goal} (at ${moved.row},${moved.col})`);

  // 3. Read the threat (or the other ways through).
  let c = await checkStep('Read the threat');
  await page.keyboard.press('Escape').catch(() => {});
  if (await run('Boolean(getSelectedUnit(currentGameState))')) await tap(await page.$('#deselect-unit-button'), 'Deselect');
  if (path === 'skip') {
    await tap(await coachKey('next'), 'Skip');
    c = await checkStep('Open fire');
  } else if (path === 'fire-first') {
    const d = await unitAt(1, 'destroyer');
    await tap(await tile(d.row, d.col), 'the Destroyer');
    await tap(await tile(frigate.row, frigate.col), 'the frigate');
    await tap(await page.$('.cp-fire'), 'Fire');
    await page.waitForTimeout(1500);
    const attacked = await run(`(currentGameState.log || []).some((l) => /^Player 1 [a-z_]+ attacked/.test(l))`);
    if (!attacked) fail('firing at the frigate logged no attack');
    c = await checkStep('End the action phase');
  } else {
    await tap(await tile(frigate.row, frigate.col), 'the enemy frigate');
    const shown = await run('threatPreviewUnitId');
    const card = await page.$('.cp-fire');
    if (shown !== frigate.id) fail(`tapping the frigate with nothing selected didn't show its threat zone${card && (await card.isVisible()) ? ' (the attack card opened)' : ''}`);
    const striped = await page.evaluate(() => document.querySelectorAll('#board-grid .threat-zone, #board-grid [class*="threat"]').length);
    if (!striped) fail('no red striped zone on the board after tapping the frigate');
    c = await checkStep('Open fire');
  }

  // 4. Open fire (or end the phase first and come back to it).
  if (path === 'close-in-later') {
    await tap(await endPhaseKey(), 'End Phase');
    c = await checkStep('Build');
    if (!/Build phase/.test(c.progress)) fail(`the early build step reads "${c.progress}"`);
    await tap(await endPhaseKey(), 'End Turn');
    await waitForMyTurn();
    c = await coach();
    const alive = await unitAt(2, 'frigate');
    if (!c.winner && alive) await checkStep('Open fire');
  } else if (path !== 'fire-first') {
    const ready = await run(`(() => { const f = currentGameState.units.find((u) => u.id === '${frigate.id}'); return currentGameState.units.filter((u) => u.owner === 1 && u.hp > 0 && f && !u.dockedOnCarrierId && canAttackTarget(u, f, currentGameState)).map((u) => ({ row: u.row, col: u.col, type: u.type })); })()`);
    if (!ready.length) fail('no ship is in range of the frigate after the Move step');
    const shooter = ready.find((u) => u.type === 'destroyer') || ready[0];
    if (shooter) {
      await tap(await tile(shooter.row, shooter.col), `the ${shooter.type}`);
      const picked = await page.locator('#stack-picker-list button, #stack-picker-list li').filter({ hasText: new RegExp(shooter.type, 'i') }).first();
      if (await picked.count() && await picked.isVisible()) await tap(await picked.elementHandle(), `the ${shooter.type} in the piece list`);
      await tap(await tile(frigate.row, frigate.col), 'the frigate');
      await tap(await page.$('.cp-fire'), 'Fire');
      await page.waitForTimeout(1500);
      if (!(await run(`(currentGameState.log || []).some((l) => /^Player 1 [a-z_]+ attacked/.test(l))`))) fail('Fire logged no attack');
    }
    c = await checkStep('End the action phase');
  }

  // 5-6. End the phase, build at the yard, end the turn.
  c = await coach();
  if (c.title === 'End the action phase') {
    await tap(await endPhaseKey(), 'End Phase');
    c = await checkStep('Build');
    const before = await run('currentGameState.players[1].bank');
    const key = page.locator('.build-unit-key').filter({ hasText: /frigate/i }).first();
    if (!(await key.count())) fail('no Frigate key in the build menu');
    else {
      await tap(await key.elementHandle(), 'the Frigate key');
      const order = await page.$('.yard-order button');
      if (order && await order.isVisible()) await tap(order, 'Build');
      await page.waitForTimeout(600);
      const after = await run('currentGameState.players[1].bank');
      const cost = await run(`getUnitCost ? getUnitCost('frigate', currentGameState, 1) : null`).catch(() => null);
      if (after >= before) fail(`building a Frigate left the bank at ${after} (was ${before})`);
      if (cost && before - after !== cost) fail(`a Frigate cost ${before - after}, its key says ${cost}`);
      await checkStep('Build');
    }
    await tap(await endPhaseKey(), 'End Turn');
    c = await checkStep('You have the conn');
    if (process.env.SHOTS) await page.screenshot({ path: `/tmp/tutorial-${size.name}-${path}-conn.png` });
    await waitForMyTurn();
    await checkStep('You have the conn');
    await tap(await coachKey('close'), 'Got it');
    c = await coach();
    if (!c.hidden) fail('the coach is still up after Got it');
    if (!(await run(`getScenarioProgress().has('tutorial')`))) fail('Got it didn\'t mark the tutorial done');
  }
  pageErrors.forEach((e) => fail(`page error: ${e}`));
  if (process.env.SHOTS) await page.screenshot({ path: `/tmp/tutorial-${size.name}-${path}.png` });
  await context.close();
}

for (const size of SIZES.filter((s) => !process.env.SIZES || process.env.SIZES.split(',').includes(s.name))) {
  for (const path of size.name === '393x852' ? PATHS : ['book']) {
    try { await runPath(size, path); } catch (error) { failures.push(`${size.name} ${path}: threw ${error.message.split('\n')[0]}`); }
  }
}

await browser.close();
server.close();
console.log(`Coach steps checked ${stepsChecked} (${SIZES.length} sizes; at 393x852 also ${PATHS.slice(1).join(', ')}).`);
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  [...new Set(failures)].slice(0, 40).forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
console.log('Tutorial coach check passed.');
process.exit(0);
