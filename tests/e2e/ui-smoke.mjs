#!/usr/bin/env node
/**
 * Browser regression checks for the game client. Each check starts a local
 * game, drives the UI like a player and asserts on the resulting state.
 *   node tests/e2e/ui-smoke.mjs            run everything
 *   SHOTS=/tmp/shots node tests/e2e/...    also save screenshots
 */
import { startTestServer, launchBrowser } from './harness.mjs';

const SHOTS = process.env.SHOTS || '';
const { server, url } = await startTestServer(Number(process.env.PORT || 3211));
const browser = await launchBrowser();
const failures = [];

async function withPage({ width = 1440, height = 1000, touch = false, before = null, consoleErrors = false, query = '' } = {}, fn) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (consoleErrors) {
    page.on('console', (message) => {
      // The test server has no socket.io client; that 404 is expected.
      if (message.type() === 'error' && !/Failed to load resource.*404/.test(message.text())) errors.push(`console: ${message.text()}`);
    });
  }
  if (before) await before(page, context);
  await page.goto(`${url}/?hook=1${query}`);
  await page.waitForFunction(() => window.__nw);
  try {
    await fn(page, context);
  } finally {
    if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
    await context.close();
  }
}

async function check(name, fn) {
  // ONLY=<text> runs just the checks whose name contains it.
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  const started = Date.now();
  try {
    await fn();
    console.log(`ok    ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Two-player local game with a hand-placed skirmish. */
async function setupSkirmish(page, units) {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  return page.evaluate((list) => window.__nw.run(`(() => {
    const s = currentGameState;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const mid = Math.floor(s.grid.length / 2);
    const ids = ${JSON.stringify(list)}.map(([owner, type, dr, dc, hp]) => {
      const u = createUnitFromRules(s, owner, type, mid + dr, dc, false);
      if (hp) u.hp = hp;
      s.units.push(u);
      return u.id;
    });
    s.activePlayer = 1; s.phase = 'action';
    renderGame(s);
    return ids;
  })()`), units);
}

await check('volley planner lists every unit in range and fires them in order', () => withPage({}, async (page) => {
  const [me, , , , foe] = await setupSkirmish(page, [
    [1, 'destroyer', 0, 3], [1, 'frigate', 1, 5], [1, 'battleship', -2, 5], [1, 'destroyer', 0, 7], [2, 'amphibious', 0, 5],
  ]);
  await page.locator(`[data-unit-id="${me}"]`).first().click();
  await page.locator(`[data-unit-id="${foe}"]`).first().click();
  await page.waitForTimeout(200);
  const rows = await page.locator('.combat-preview .cp-att').count();
  assert(rows === 4, `expected 4 units in range, saw ${rows}`);
  await page.locator('.combat-preview .cp-att').nth(2).click(); // hold the battleship back
  const firing = await page.locator('.combat-preview .cp-att.on').count();
  assert(firing === 3, `expected 3 units left in the volley, saw ${firing}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/smoke-volley.png` });
  await page.locator('.combat-preview .cp-fire').click();
  await page.waitForFunction(() => window.__nw.state.log.filter((line) => / attacked Player 2 /.test(line)).length >= 3
    || !window.__nw.state.units.some((unit) => unit.owner === 2 && unit.type === 'amphibious'), null, { timeout: 15000 });
  const battleshipFired = await page.evaluate(() => window.__nw.state.log.some((line) => /battleship attacked/.test(line)));
  assert(!battleshipFired, 'held-back battleship fired anyway');
}));

await check('phone: first tap previews, Fire button attacks', () => withPage({ width: 390, height: 844, touch: true }, async (page) => {
  const [me, foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [2, 'frigate', 0, 3]]);
  await page.locator(`[data-unit-id="${me}"]`).first().tap();
  await page.locator(`[data-unit-id="${foe}"]`).first().tap();
  await page.waitForTimeout(200);
  assert(await page.locator('.combat-preview.cp-armed').isVisible(), 'combat card did not open on first tap');
  const attacksBefore = await page.evaluate(() => window.__nw.state.log.filter((line) => / attacked /.test(line)).length);
  assert(attacksBefore === 0, 'first tap fired');
  await page.locator('.combat-preview .cp-fire').tap();
  await page.waitForFunction(() => window.__nw.state.log.some((line) => / attacked /.test(line)), null, { timeout: 8000 });
}));

await check('phone: tapping a stacked enemy with nothing selected closes the list and opens the attack card', () => withPage({ width: 390, height: 844, touch: true }, async (page) => {
  const [, , foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [1, 'destroyer', 1, 3], [2, 'frigate', 0, 4], [2, 'amphibious', 0, 4]]);
  await page.locator(`[data-unit-id="${foe}"]`).first().tap({ force: true });
  await page.locator('#stack-picker-modal button', { hasText: 'Frigate' }).first().tap();
  await page.waitForTimeout(200);
  const pickerOpen = await page.evaluate(() => document.getElementById('stack-picker-modal').classList.contains('visible'));
  assert(!pickerOpen, 'unit list stayed open');
  assert(await page.locator('.combat-preview.cp-armed').isVisible(), 'attack card did not open');
  const rows = await page.locator('.combat-preview .cp-att').count();
  assert(rows === 2, `expected both destroyers listed, saw ${rows}`);
}));

await check('phone: the unit list explains group orders and a convoy lists its ships', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const ids = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [1, 'carrier', 0, 2], [1, 'frigate', 0, 2], [2, 'frigate', 0, 9]]);
  const openList = async () => {
    await page.locator(`[data-unit-id="${ids[0]}"]`).first().tap({ force: true });
    await page.waitForTimeout(200);
  };
  await openList();
  const together = page.locator('#stack-picker-list .picker-group-button', { hasText: 'Move all 3 together' });
  assert(await together.isVisible(), 'no "Move all 3 together" key');
  const detail = await together.locator('small').innerText();
  assert(/3 ships: moves 2 squares \(the .*Carrier's pace\)/i.test(detail), `pace line reads "${detail}"`);
  const names = await page.locator('#stack-picker-list .picker-unit-name').count();
  assert(names === 3, `expected 3 unit rows, saw ${names}`);
  await together.tap();
  await page.waitForTimeout(250);
  const members = page.locator('#capture-action-list.cmd-convoy [data-convoy-member]');
  assert(await members.count() === 3, `convoy panel lists ${await members.count()} ships`);
  const notes = await page.locator('#capture-action-list .cmd-convoy-notes').innerText();
  assert(/Moves 2/.test(notes) && /Carrier/i.test(notes), `convoy notes read "${notes}"`);
  const board = await page.locator('#board-grid').boundingBox();
  const panel = await page.locator('#capture-action-list').boundingBox();
  assert(panel.y >= board.y + board.height - 1, 'convoy panel covers the board');
  await members.nth(0).tap();
  await page.waitForTimeout(250);
  const picked = await page.evaluate(() => window.__nw.run('({ id: selectedUnitId, convoy: selectedConvoyUnitIds })'));
  assert(picked.id === ids[0] && !picked.convoy, `tapping a member selected ${JSON.stringify(picked)}`);
  // One ship has acted: the group key stays visible but says why it can't be used.
  await page.evaluate((id) => window.__nw.run(`(() => { selectedUnitId = null; const u = currentGameState.units.find((x) => x.id === '${id}'); u.hasActed = true; renderGame(currentGameState); })()`), ids[2]);
  await openList();
  const blocked = page.locator('#stack-picker-list .picker-group-button', { hasText: 'Move all 3 together' });
  assert(await blocked.isDisabled(), 'group key should be disabled');
  const reason = await blocked.locator('.picker-group-reason').innerText();
  assert(/already acted/i.test(reason), `reason reads "${reason}"`);
}));

await check('phone: the unit list is a sheet that leaves the tapped square in view, and drags closed', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const ids = await setupSkirmish(page, [[1, 'destroyer', -4, 2], [1, 'carrier', -4, 2], [1, 'frigate', -4, 2], [1, 'destroyer', 4, 6], [1, 'frigate', 4, 6]]);
  const openOn = async (id) => {
    await page.locator(`[data-unit-id="${id}"]`).first().tap({ force: true });
    await page.waitForTimeout(400);
  };
  const measure = (id) => page.evaluate((unitId) => {
    const modal = document.getElementById('stack-picker-modal');
    const tile = document.querySelector(`[data-unit-id="${unitId}"]`).closest('[data-tile-row]');
    const t = tile.getBoundingClientRect();
    const c = modal.querySelector('.modal-card').getBoundingClientRect();
    const s = modal.querySelector('.pm-picker-spot').getBoundingClientRect();
    return { sheet: modal.classList.contains('pm-picker-sheet'), edge: modal.dataset.edge, tile: [t.top, t.bottom], card: [c.top, c.bottom],
      spot: Math.abs(s.top - t.top) < 6 && Math.abs(s.left - t.left) < 6, vh: innerHeight };
  }, id);
  // A square high on the board: the sheet rises from the bottom and stops below it.
  await openOn(ids[0]);
  let m = await measure(ids[0]);
  assert(m.sheet && m.edge === 'bottom', `high square: ${JSON.stringify(m)}`);
  assert(m.card[0] >= m.tile[1] && Math.abs(m.card[1] - m.vh) < 2 && m.spot, `sheet covers the square: ${JSON.stringify(m)}`);
  // Dragging the handle down closes it.
  const handle = await page.locator('#stack-picker-modal .pm-picker-handle').boundingBox();
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.evaluate(({ x, y }) => {
    const card = document.querySelector('#stack-picker-modal .modal-card');
    const fire = (type, cy) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: cy, isPrimary: true }));
    fire('pointerdown', y);
    for (let step = 1; step <= 5; step += 1) card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y + step * 25 }));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y + 125 }));
  }, { x, y });
  await page.waitForTimeout(200);
  assert(!(await page.evaluate(() => document.getElementById('stack-picker-modal').classList.contains('visible'))), 'drag did not close the list');
  // A square low on the board: the sheet drops from the top and stops above it.
  await openOn(ids[3]);
  m = await measure(ids[3]);
  assert(m.sheet && m.edge === 'top' && m.card[1] <= m.tile[0] && m.spot, `low square: ${JSON.stringify(m)}`);
  // Picking a ship still works from the sheet.
  await page.locator('#stack-picker-list .picker-unit-button', { hasText: 'Frigate' }).first().tap();
  await page.waitForTimeout(200);
  const picked = await page.evaluate(() => window.__nw.run('selectedUnitId'));
  assert(picked === ids[4], `picked ${picked}`);
  assert(!(await page.evaluate(() => document.getElementById('stack-picker-modal').classList.contains('pm-picker-sheet'))), 'sheet class left behind');
}));

await check('phone: selecting and deselecting a ship moves the board once, and toasts stay off it', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 3, 4], [2, 'frigate', 3, 6], [2, 'submarine', -2, 6]]);
  await page.waitForTimeout(1800);
  const watch = () => page.evaluate(() => {
    window.__boardMoves = [];
    const t0 = performance.now();
    const step = () => {
      const r = document.getElementById('board-grid').getBoundingClientRect();
      const key = `${Math.round(r.top)},${Math.round(r.width)}`;
      if (window.__boardMoves[window.__boardMoves.length - 1] !== key) window.__boardMoves.push(key);
      if (performance.now() - t0 < 1400) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await watch();
  await page.evaluate(() => window.__nw.run('showToast("Testing the toast slot.")'));
  await page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true });
  await page.waitForTimeout(1500);
  let moves = await page.evaluate(() => window.__boardMoves);
  assert(moves.length <= 2, `select: board moved ${moves.length - 1} times (${moves.join(' > ')})`);
  const overlap = await page.evaluate(() => {
    const board = document.getElementById('board-grid').getBoundingClientRect();
    const hits = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top < board.bottom - 1 && r.bottom > board.top + 1 && r.left < board.right && r.right > board.left;
    };
    return { dock: document.body.classList.contains('battle-dock'), toast: hits(document.querySelector('.banner-stack.nw-live')),
      callout: document.getElementById('nw-turn-callout')?.classList.contains('is-showing') };
  });
  assert(overlap.dock && !overlap.toast && !overlap.callout, `with a ship selected: ${JSON.stringify(overlap)}`);
  await watch();
  await page.locator('#deselect-unit-button').tap();
  await page.waitForTimeout(1500);
  moves = await page.evaluate(() => window.__boardMoves);
  assert(moves.length <= 2, `deselect: board moved ${moves.length - 1} times (${moves.join(' > ')})`);
}));

await check('phone: selecting a ship clears an old toast, and a new one leaves the unit card\'s stats in view', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 3, 4], [2, 'frigate', 3, 8]]);
  await page.waitForTimeout(1800);
  await page.evaluate(() => window.__nw.run('showToast("New battle: Testing the old toast.")'));
  await page.waitForTimeout(1800);
  await page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true });
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({ dock: document.body.classList.contains('battle-dock'),
    toast: document.getElementById('toast-banner').classList.contains('visible') }));
  assert(after.dock && !after.toast, `a toast read before the tap should go: ${JSON.stringify(after)}`);
  await page.evaluate(() => window.__nw.run('showToast("That square is out of range. Pick a highlighted square inside the ship\'s reach.")'));
  await page.waitForTimeout(500);
  const cover = await page.evaluate(() => {
    const stack = document.querySelector('.banner-stack.nw-live').getBoundingClientRect();
    const stats = document.querySelector('#unit-sheet-summary').getBoundingClientRect();
    const peek = document.getElementById('unit-sheet-peek').getBoundingClientRect();
    return { stackBottom: Math.round(stack.bottom), peekBottom: Math.round(peek.bottom), summaryBottom: Math.round(stats.bottom) };
  });
  assert(cover.stackBottom < cover.peekBottom - 20, `the toast covers the whole unit card: ${JSON.stringify(cover)}`);
}));

await check('phone: enemies in reach keep a red outline, with and without a ship selected', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 0, 3], [2, 'frigate', 0, 5], [2, 'destroyer', -1, 4]]);
  // setupSkirmish edits the state in place; hand the board a fresh copy as a real turn would.
  await page.evaluate(() => window.__nw.run('currentGameState = structuredClone(currentGameState); renderGame(currentGameState)'));
  await page.waitForTimeout(600);
  const ring = () => page.evaluate(() => [...document.querySelectorAll('.tile.enemy-in-range')].map((tile) => getComputedStyle(tile).boxShadow));
  const idle = await ring();
  assert(idle.length === 2 && idle.every((shadow) => /255, 107, 91/.test(shadow)), `no red outline before selecting: ${JSON.stringify(idle)}`);
  await page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true });
  await page.waitForTimeout(700);
  const picked = await ring();
  assert(picked.length === 2 && picked.every((shadow) => /255, 74, 58\) 0px 0px 0px 3px inset/.test(shadow)), `no bold red outline with a ship selected: ${JSON.stringify(picked)}`);
}));

await check('phone: with a ship selected the glowing squares and radar scope don\'t restyle the page every frame', () => withPage({ width: 393, height: 852, touch: true }, async (page, context) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 0, 3], [2, 'frigate', 0, 5], [2, 'destroyer', -2, 6], [1, 'frigate', 2, 2]]);
  // The optional living map (swell, wind, circling aircraft) animates on its own; switch it off to measure selection alone.
  await page.evaluate(() => window.__nw.run(`setPremiumPref('livingMap', false); document.dispatchEvent(new Event('visibilitychange'))`));
  await page.waitForTimeout(1500);
  await page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true });
  await page.waitForTimeout(1500);
  const lit = await page.evaluate(() => ({ move: document.querySelectorAll('.tile.move-target > .tile-pulse').length,
    attack: document.querySelectorAll('.tile.attack-target > .tile-pulse').length, scope: !!document.querySelector('.cic-scope .scope-sweep') }));
  assert(lit.move > 0 && lit.attack > 0 && lit.scope, `expected glowing squares and a radar sweep: ${JSON.stringify(lit)}`);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const count = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'RecalcStyleCount').value;
  const before = await count();
  await page.waitForTimeout(1000);
  const restyles = (await count()) - before;
  // The old box-shadow pulse and in-SVG sweep restyled (and laid out) the page ~60 times a second.
  assert(restyles < 15, `the page restyled ${restyles} times in a quiet second with a ship selected`);
}));

await check('phone: tapping a ship and letting it go restyle the page once each, with no unit card slide', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 0, 3], [2, 'frigate', 0, 5], [1, 'frigate', 2, 2]]);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__bodyWrites = 0;
    window.__bodyLog = [];
    // One callback per task that wrote (two properties set together restyle once).
    new MutationObserver((list) => { window.__bodyWrites += 1; window.__bodyLog.push(list[0].oldValue + ' -> ' + document.body.getAttribute('style')); })
      .observe(document.body, { attributes: true, attributeFilter: ['style'], attributeOldValue: true });
  });
  const tapAndWatch = async (tap) => {
    await page.evaluate(() => { window.__bodyWrites = 0; });
    await tap();
    await page.waitForTimeout(60);
    const sliding = await page.evaluate(() => document.getElementById('unit-sheet').getAnimations()
      .filter((a) => a.transitionProperty === 'max-height').length);
    await page.waitForTimeout(700);
    return { sliding, writes: await page.evaluate(() => window.__bodyWrites), log: await page.evaluate(() => window.__bodyLog.splice(0).join(' | ')),
      card: await page.evaluate(() => document.getElementById('unit-sheet').getBoundingClientRect().height) };
  };
  const select = await tapAndWatch(() => page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true }));
  assert(await page.evaluate(() => Boolean(window.__nw.run('selectedUnitId'))), 'the tap did not select the ship');
  const deselect = await tapAndWatch(() => page.evaluate(() => window.__nw.run('(() => { clearSelectionState(); renderGame(currentGameState); })()')));
  // Custom properties on <body> restyle the whole page; the card's height slide used to rewrite
  // them every frame (and twice more as the keys' and card's observers caught up).
  for (const [name, r] of [['tap', select], ['let go', deselect]]) {
    assert(r.sliding === 0, `${name}: the unit card still slides its height`);
    assert(r.writes <= 1, `${name}: <body> custom properties were written ${r.writes} times: ${r.log}`);
  }
  assert(select.card > deselect.card + 20, `the card didn't grow for the selected ship: ${select.card} vs ${deselect.card}`);
}));

await check('phone: an island the amphibious ship can build a harbor on is marked', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const marked = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const island = s.islands.find((i) => !i.isFrozen && !i.isRocky && !i.isHarborTown);
    island.owner = null;
    const cells = getIslandCells(island);
    const spot = cells.flatMap((cell) => [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dr, dc]) => [cell.row + dr, cell.col + dc]))
      .find(([r, c]) => r >= 0 && c >= 0 && r < s.grid.length && c < s.grid.length && !s.islands.some((i) => islandContainsCell(i, r, c)));
    const ship = createUnitFromRules(s, 1, 'amphibious', spot[0], spot[1], false);
    s.units.push(ship); s.players[1].bank = 6; s.activePlayer = 1; s.phase = 'action';
    renderGame(s); handleUnitClick(ship);
    const tile = boardGrid.querySelector('.tile[data-capturable-island] > .tile-pulse');
    return tile ? getComputedStyle(tile, '::before').boxShadow : null;
  })()`));
  assert(marked && marked !== 'none', `the island to claim has no ring: ${marked}`);
}));

await check('phone: redraws reuse the measured board size and ready list, and both stay right', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(900);
  const step = (code) => page.evaluate((c) => window.__nw.run('(() => { const s = currentGameState; ' +
    'const mine = s.units.filter((u) => u.owner === localPlayerNumber && u.hp > 0 && !u.dockedOnCarrierId && !u.transportedByUnitId); ' +
    c + ' })()'), code);
  const measure = () => page.evaluate(() => window.__nw.run(`(() => {
    const live = computeBoardMetrics(currentGameState.grid.length, false).tileSize;
    // A redraw with nothing changed must not measure the page before patching the board.
    let measured = 0;
    const real = computeBoardMetrics;
    computeBoardMetrics = function (...args) { measured += 1; return real.apply(this, args); };
    try { renderBoard(currentGameState); } finally { computeBoardMetrics = real; }
    const ready = getReadyUnits(currentGameState).map((u) => u.id).join();
    const fresh = currentGameState.phase === 'action' && canInteract(currentGameState) ? computeReadyUnits(currentGameState).map((u) => u.id).join() : ready;
    return { drawn: currentBoardTileSize, live, measured, ready: ready === fresh,
      bottom: boardGrid.getBoundingClientRect().bottom, dockTop: getPhoneDockTop({ worstCase: false }) };
  })()`));
  const steps = [
    ['select a ship', 'handleUnitClick(mine[0]);'],
    ['select another', 'handleUnitClick(mine[1] || mine[0]);'],
    ['move it', `const u = getSelectedUnit(s); const m = [...getSelectionModel(s).validMoveKeys].find((k) => k !== u.row + ',' + u.col);
      if (m) { const [r, c] = m.split(',').map(Number); handleTileClick(r, c); }`],
    ['deselect', 'clearSelectionState(); renderGame(s);'],
  ];
  for (const [name, code] of steps) {
    await step(code);
    await page.waitForTimeout(700);
    const r = await measure();
    assert(r.drawn === r.live, `${name}: board drawn at ${r.drawn} px squares, the page fits ${r.live}`);
    assert(r.bottom <= r.dockTop + 1, `${name}: board bottom ${r.bottom} under the dock at ${r.dockTop}`);
    assert(r.measured === 0, `${name}: a plain redraw measured the page ${r.measured} times`);
    assert(r.ready, `${name}: the kept ready list differs from a fresh one`);
  }
}));

await check('phone: shipyard keys show cost, stats and why a key is greyed out', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const keys = await page.evaluate(() => window.__nw.run(`(() => {
    currentGameState.phase = 'build'; currentGameState.players[1].bank = 3; renderGame(currentGameState);
    return [...document.querySelectorAll('#build-unit-list button.build-unit-key')].map((b) => ({
      name: b.querySelector('.build-key-name')?.textContent, cost: Number(b.querySelector('.build-key-cost')?.textContent),
      meta: b.querySelector('.build-key-meta')?.textContent, disabled: b.disabled, label: b.getAttribute('aria-label') }));
  })()`));
  assert(keys.length > 5, `only ${keys.length} shipyard keys`);
  const cheap = keys.find((k) => k.cost <= 3 && !k.disabled);
  assert(cheap && /Move \d/.test(cheap.meta) && /^Build /.test(cheap.label), `affordable key: ${JSON.stringify(cheap)}`);
  const dear = keys.find((k) => k.cost > 3 && !/Yard full/.test(k.meta));
  assert(dear && dear.disabled && dear.meta === `Need ${dear.cost - 3} more`, `unaffordable key: ${JSON.stringify(dear)}`);
  const hull = await page.evaluate(() => {
    const img = document.querySelector('#build-unit-list .build-key-icon.unit-card-icon-hull .unit-type-destroyer');
    return img && { lying: getComputedStyle(img).transform !== 'none', w: Math.round(img.getBoundingClientRect().width) };
  });
  assert(hull?.lying && hull.w >= 34, `shipyard destroyer picture should lie flat at a readable length: ${JSON.stringify(hull)}`);
}));

await check('desktop: the unit list stays a centred dialog', () => withPage({ width: 1280, height: 800 }, async (page) => {
  const ids = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [1, 'frigate', 0, 2]]);
  await page.locator(`[data-unit-id="${ids[0]}"]`).first().click({ force: true });
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => {
    const modal = document.getElementById('stack-picker-modal');
    return { open: modal.classList.contains('visible'), sheet: modal.classList.contains('pm-picker-sheet') };
  });
  assert(state.open && !state.sheet, JSON.stringify(state));
}));

await check('phone: pinch zooms the board',() => withPage({ width: 390, height: 844, touch: true }, async (page, context) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => window.__nw.run('currentBoardTileSize'));
  const box = await page.locator('#board-grid').boundingBox();
  const cdp = await context.newCDPSession(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const points = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(30) });
  for (let d = 35; d <= 70; d += 5) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => window.__nw.run('currentBoardTileSize'));
  assert(after > before * 1.5, `tile size ${before} -> ${after}`);
  const widths = await page.evaluate(() => {
    const grid = document.getElementById('board-grid');
    return { grid: grid.getBoundingClientRect().width, row: grid.querySelector('.board-row').getBoundingClientRect().width };
  });
  assert(widths.grid >= widths.row, `zoomed board spills out of its frame (${widths.grid}px frame, ${widths.row}px rows)`);
}));

await check('phone: unit sheet swipes open', () => withPage({ width: 390, height: 844, touch: true }, async (page, context) => {
  await setupSkirmish(page, [[1, 'destroyer', 0, 4]]);
  const peek = await page.locator('#unit-sheet-peek').boundingBox();
  const cdp = await context.newCDPSession(page);
  const x = peek.x + peek.width / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: peek.y + 20 }] });
  for (let i = 1; i <= 5; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: peek.y + 20 - i * 25 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  assert(await page.locator('#unit-sheet.sheet-expanded').count() === 1, 'sheet did not expand');
  // The zoom / threat keys don't float over the pulled-up guide.
  assert(!(await page.locator('.pm-zoom-controls button[data-zoom="in"]').isVisible()), 'zoom keys float over the open unit guide');
  // The guide reads each stat as one line, and says what kind of unit it is.
  const guide = await page.locator('#unit-reference-list').ariaSnapshot();
  assert(/heading "Submarine" \[level=4\]/.test(guide) && /Move: \d/.test(guide), `unit guide headings / stats: ${guide.slice(0, 300)}`);
  assert(!/Surface unit/.test(guide), 'the unit guide still calls a unit a "Surface unit"');
  // Hull pictures lie on their side at a readable length (they were ~5 px slivers), aircraft stay upright.
  const pictures = await page.evaluate(() => Object.fromEntries(['frigate', 'carrier', 'f35'].map((type) => {
    const img = document.querySelector(`#unit-reference-list .unit-reference-icon .unit-type-${type}`);
    const box = img?.getBoundingClientRect();
    return [type, img ? { lying: getComputedStyle(img).transform !== 'none', w: Math.round(box.width), h: Math.round(box.height) } : null];
  })));
  assert(pictures.frigate?.lying && pictures.carrier?.lying && !pictures.f35?.lying && pictures.frigate.w >= 34 && pictures.carrier.w > pictures.frigate.w,
    `guide pictures: ${JSON.stringify(pictures)}`);
  // The sticky peek bar hides cards scrolled under it, and folding keeps the cards until the slide ends.
  const peekBg = await page.evaluate(() => {
    document.getElementById('unit-sheet').scrollTop = 600;
    return getComputedStyle(document.getElementById('unit-sheet-peek')).backgroundImage;
  });
  assert(/gradient/.test(peekBg), `peek bar is see-through over scrolled cards: ${peekBg}`);
  await page.locator('#unit-sheet-peek').click();
  const folding = await page.evaluate(() => getComputedStyle(document.getElementById('unit-reference-list')).visibility);
  await page.waitForTimeout(450);
  const folded = await page.evaluate(() => getComputedStyle(document.getElementById('unit-reference-list')).visibility);
  assert(folding === 'visible' && folded === 'hidden', `guide cards while folding / folded: ${folding} / ${folded}`);
}));

await check('campaign missions start solo and co-op, tutorial coach appears', () => withPage({}, async (page) => {
  await page.evaluate(() => {
    localStorage.setItem('nw-scenarios-complete', JSON.stringify(['c1-shakedown', 'c2-wolfpack', 'c3-storm-front', 'c4-hold-the-line', 'c5-harbor-assault']));
    window.__nw.run('openScenarioModal()');
  });
  const cards = await page.locator('.scenario-card').count();
  assert(cards >= 7, `only ${cards} missions listed`);
  for (const id of ['c1-shakedown', 'c2-wolfpack', 'c3-storm-front', 'c4-hold-the-line', 'c5-harbor-assault', 'c6-trident']) {
    for (const mode of ['solo', 'coop-local']) {
      const result = await page.evaluate(([missionId, missionMode]) => window.__nw.run(`(() => {
        startScenario(${JSON.stringify(missionId)}, ${JSON.stringify(missionMode)});
        return { mission: currentGameState?.campaignMission, humans: localControlledPlayerNumbers.length };
      })()`), [id, mode]);
      assert(result.mission === id, `${id} (${mode}) did not start`);
      assert(result.humans === (mode === 'solo' ? 1 : 2), `${id} (${mode}) has ${result.humans} human seats`);
    }
  }
  const wolfpack = await page.evaluate(() => window.__nw.run(`(() => { startScenario('c2-wolfpack', 'solo'); return currentGameState.units.filter((u) => u.owner === 1 && u.type === 'submarine').length; })()`));
  assert(wolfpack === 3, `wolfpack gave ${wolfpack} submarines`);
  await page.evaluate(() => window.__nw.run(`startScenario('tutorial', 'solo')`));
  await page.waitForTimeout(200);
  assert(await page.locator('.tutorial-coach:not(.hidden)').isVisible(), 'tutorial coach missing');
}));

await check('threat zone paints when hovering an enemy', () => withPage({}, async (page) => {
  const [, foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 6]]);
  await page.locator(`[data-unit-id="${foe}"]`).first().hover();
  await page.waitForTimeout(200);
  const marks = await page.locator('.zone-threat').count();
  assert(marks > 10, `only ${marks} threat tiles`);
}));

await check('wake trails and hit flashes come and go without redrawing the board', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 6]]);
  const read = () => page.evaluate(() => window.__nw.run(`(() => {
    const mid = Math.floor(currentGameState.grid.length / 2);
    const tile = (c) => boardGrid.querySelector('.tile[data-tile-row="' + mid + '"][data-tile-col="' + c + '"]');
    return { renders: window.__fxRenders, sameBoard: tile(0) === window.__fxFirstTile,
      wake: Boolean(tile(2)?.querySelector(':scope > .tile-wake-effect')), hit: Boolean(tile(6)?.querySelector(':scope > .tile-hit-effect')),
      hitBeforeLabels: tile(6)?.querySelector(':scope > .tile-hit-effect')?.nextElementSibling?.classList.contains('tile-top') ?? null };
  })()`));
  await page.evaluate(() => window.__nw.run(`(() => {
    const mid = Math.floor(currentGameState.grid.length / 2);
    window.__fxRenders = 0;
    const base = renderGame; renderGame = function (...a) { window.__fxRenders += 1; return base.apply(this, a); };
    window.__fxFirstTile = boardGrid.querySelector('.tile[data-tile-row="' + mid + '"][data-tile-col="0"]');
    triggerMoveEffects([{ effectType: 'wake', unitId: 'fx-test', path: [[mid, 1], [mid, 2], [mid, 3]] }]);
    triggerHitEffects([{ tileKey: mid + ',6', effectType: 'hit' }]);
  })()`));
  await page.waitForTimeout(120);
  const during = await read();
  assert(during.wake && during.hit, `effects missing while playing: ${JSON.stringify(during)}`);
  assert(during.hitBeforeLabels, 'hit flash should sit under the square label');
  await page.waitForTimeout(1100);
  const after = await read();
  assert(!after.wake && !after.hit, `effects stayed after ending: ${JSON.stringify(after)}`);
  assert(after.renders === 0 && after.sameBoard, `board was redrawn for effects: ${JSON.stringify(after)}`);
  // A full redraw while an effect plays still draws it.
  await page.evaluate(() => window.__nw.run(`triggerHitEffects([{ tileKey: Math.floor(currentGameState.grid.length / 2) + ',6', effectType: 'hit' }]); renderGame(currentGameState)`));
  assert((await read()).hit, 'hit flash lost on a full redraw');
  // The centring offset is the board's own margin (not a custom property every square inherits),
  // and the board sits centred between the top of the game and the dock.
  const fit = await page.evaluate(() => window.__nw.run(`(() => {
    const wrap = boardGrid.closest('.board-wrap');
    const space = getPhoneDockTop({ worstCase: false }) - getBoardSpaceTop() - BOARD_FIT_MARGIN * 2;
    const rect = boardGrid.getBoundingClientRect();
    return { margin: boardGrid.style.marginTop, inherited: wrap.style.getPropertyValue('--board-fit-offset'),
      above: rect.top + scrollY - getBoardSpaceTop(), below: space - (rect.top + scrollY - getBoardSpaceTop()) - rect.height };
  })()`));
  assert(/px$/.test(fit.margin) && !fit.inherited, `board offset not on the board: ${JSON.stringify(fit)}`);
  assert(Math.abs(fit.above - fit.below) <= 2, `board not centred: ${JSON.stringify(fit)}`);
}));

await check('enemy reach overlay toggles from the board corner and survives a re-render',() => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await setupSkirmish(page, [[1, 'destroyer', 2, 1], [2, 'battleship', -2, 6]]);
  const toggle = page.locator('.pm-threat-toggle');
  assert(await toggle.isVisible(), 'threat key not visible');
  await toggle.click();
  await page.waitForTimeout(150);
  const tinted = await page.locator('.board-grid .threat-tint').count();
  assert(tinted > 10, `only ${tinted} tinted squares`);
  assert(await toggle.getAttribute('aria-pressed') === 'true', 'key not pressed');
  await page.evaluate(() => window.__nw.run('renderGame(currentGameState)'));
  assert(await page.locator('.board-grid .threat-tint').count() === tinted, 'tint lost on re-render');
  await toggle.click();
  await page.waitForTimeout(150);
  assert(await page.locator('.board-grid .threat-tint').count() === 0, 'tint stayed after turning off');
}));

await check('enemy reach overlay narrows to the selected ship (a cruiser cannot hit a submarine)', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await setupSkirmish(page, [[1, 'submarine', 2, 2], [1, 'destroyer', 3, 1], [2, 'cruiser', -1, 5]]);
  await page.locator('.pm-threat-toggle').click();
  await page.waitForTimeout(150);
  const all = await page.locator('.board-grid .threat-tint').count();
  assert(all > 10, `only ${all} tinted squares with nothing selected`);
  const pick = (type) => page.evaluate((t) => window.__nw.run(`selectedConvoyUnitIds = []; selectedUnitId = currentGameState.units.find((u) => u.owner === 1 && u.type === '${t}').id; renderGame(currentGameState); 1`), type);
  await pick('submarine');
  await page.waitForTimeout(150);
  const sub = await page.evaluate(() => ({
    tints: document.querySelectorAll('.board-grid .threat-tint').length,
    forUnit: document.getElementById('board-grid')?.classList.contains('threat-for-unit'),
    label: document.querySelector('.pm-threat-toggle')?.getAttribute('aria-label') || '',
  }));
  assert(sub.forUnit && sub.tints === 0, `the cruiser's reach still shows for a submarine: ${JSON.stringify(sub)}`);
  assert(/your Submarine/.test(sub.label), `key label does not name the ship: ${sub.label}`);
  await pick('destroyer');
  await page.waitForTimeout(150);
  const destroyer = await page.locator('.board-grid .threat-tint').count();
  assert(destroyer > 10, `a destroyer should see the cruiser's reach: ${destroyer}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/threat-for-destroyer-393.png` });
  await page.evaluate(() => window.__nw.run('selectedUnitId = null; renderGame(currentGameState); 1'));
  await page.waitForTimeout(150);
  assert(await page.locator('.board-grid .threat-tint').count() === all, 'deselecting did not bring back every enemy gun');
}));

await check('signed-in boot: lobby lists open rooms and saved games (no error card)', () => withPage({
  width: 393, height: 852, touch: true, consoleErrors: true,
  before: async (page, context) => {
    await context.addInitScript(() => localStorage.setItem('naval-warfare-auth', JSON.stringify({ token: 'test', username: 'ahab' })));
    const now = new Date().toISOString();
    await page.route('**/session', (route) => route.fulfill({ json: { username: 'ahab' } }));
    await page.route('**/rooms', (route) => route.fulfill({ json: [{ id: 'harbor-1', player1_username: 'ishmael', created_at: now }] }));
    await page.route('**/my-games', (route) => route.fulfill({ json: [{ id: 'my-game', updated_at: now, player1_username: 'ahab', player2_username: 'starbuck', status: 'active', objectiveMode: 'capture_flag' }] }));
  },
}, async (page) => {
  await page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  await page.waitForTimeout(300);
  const lists = await page.evaluate(() => ({
    rooms: document.querySelectorAll('#open-room-list .open-room').length,
    error: Boolean(document.querySelector('#open-room-list .lobby-load-error, #open-room-list [role="status"]')),
    games: document.querySelectorAll('#active-game-list .open-room').length,
    art: document.querySelectorAll('#active-game-list .pm-game-thumb svg').length,
    kind: document.querySelector('#active-game-list .pm-game-kind b')?.textContent,
  }));
  assert(lists.rooms === 1 && !lists.error, `open rooms: ${JSON.stringify(lists)}`);
  assert(lists.games === 1 && lists.art === 1, `saved games: ${JSON.stringify(lists)}`);
  assert(lists.kind === 'Capture the Flag', `mode name: ${lists.kind}`);
}));

await check('dialogs make the screen behind inert; board squares are named keys', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const [mine] = await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 8]]);
  await page.evaluate(() => window.__nw.run('openSettingsModal()'));
  await page.waitForTimeout(150);
  assert(await page.evaluate(() => document.getElementById('board-grid').closest('[inert]') !== null), 'board not inert behind the dialog');
  assert(await page.evaluate(() => !document.getElementById('toast-banner').closest('[inert]')), 'toast line went inert');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert(await page.evaluate(() => document.querySelectorAll('[inert]').length === 0), 'inert left behind after closing');
  await page.evaluate((id) => window.__nw.run(`handleUnitClick(currentGameState.units.find((u) => u.id === ${JSON.stringify(id)}))`), mine);
  await page.waitForTimeout(150);
  const label = await page.locator(`.board-grid button[data-unit-id="${mine}"]`).first().getAttribute('aria-label');
  assert(/^[A-Z]+\d+, \w+.*Destroyer.*HP 2 of 2.*selected/.test(label || ''), `unit label: ${label}`);
  const square = page.locator('.board-grid .tile[role="button"]').first();
  assert(/: move here$/.test(await square.getAttribute('aria-label') || ''), 'no "move here" square');
  const before = await page.evaluate((id) => window.__nw.run(`JSON.stringify(currentGameState.units.find((u) => u.id === ${JSON.stringify(id)}))`), mine);
  await square.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  const after = await page.evaluate((id) => window.__nw.run(`JSON.stringify(currentGameState.units.find((u) => u.id === ${JSON.stringify(id)}))`), mine);
  const [b, a] = [JSON.parse(before), JSON.parse(after)];
  assert(b.row !== a.row || b.col !== a.col, 'Enter on a "move here" square did not move the ship');
}));

await check('keyboard: arrow keys move between board keys, focus comes back after a move', () => withPage({ width: 1280, height: 800 }, async (page) => {
  const [mine, other, foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [1, 'cruiser', -2, 2], [2, 'battleship', 0, 8]]);
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    const tile = el?.closest?.('.board-grid .tile');
    return tile ? { unit: el.dataset.unitId || '', row: Number(tile.dataset.tileRow), col: Number(tile.dataset.tileCol), role: el.getAttribute('role') || '' } : null;
  });
  await page.locator(`.board-grid button[data-unit-id="${mine}"]`).first().focus();
  await page.keyboard.press('ArrowUp');
  let at = await focused();
  assert(at?.unit === other, `ArrowUp from the destroyer should reach the cruiser: ${JSON.stringify(at)}`);
  await page.keyboard.press('ArrowRight');
  at = await focused();
  assert(at?.unit === foe, `ArrowRight from the cruiser should reach the battleship: ${JSON.stringify(at)}`);
  await page.keyboard.press('ArrowRight');
  assert((await focused())?.unit === foe, 'ArrowRight at the edge should stay put');
  await page.keyboard.press('Home');
  assert(Boolean(await focused()), 'Home left the board');
  // Select the destroyer by keyboard, step onto a "move here" square, press it: focus follows.
  await page.locator(`.board-grid button[data-unit-id="${mine}"]`).first().focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const start = await focused();
  await page.keyboard.press('ArrowDown');
  at = await focused();
  assert(at?.role === 'button' && at.row > start.row, `ArrowDown should reach a "move here" square: ${JSON.stringify(at)}`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  const moved = await page.evaluate((id) => window.__nw.run(`(() => { const u = currentGameState.units.find((x) => x.id === ${JSON.stringify(id)}); return { row: u.row, col: u.col }; })()`), mine);
  assert(moved.row === at.row && moved.col === at.col, `the destroyer did not move to the pressed square: ${JSON.stringify(moved)}`);
  at = await focused();
  assert(at && at.row === moved.row && at.col === moved.col, `focus did not come back to the square after the redraw: ${JSON.stringify(at)}`);
}));

await check('phone portrait: a first-run tip never sits on the board', () => withPage({ width: 393, height: 660, touch: true, query: '&premium=1' }, async (page) => {
  await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 8]]);
  for (const id of ['undo', 'build']) {
    if (id === 'build') {
      // Build phase: the shipyard menu is up, so the tip has to go above the board.
      await page.evaluate(() => window.__nw.run(`(() => { currentGameState.phase = 'build'; renderGame(currentGameState); })()`));
      await page.waitForSelector('#build-units-panel:not(.hidden)');
    }
    const placed = await page.evaluate((tipId) => window.__nw.run(`(() => {
      premiumPrefs.tips = true;
      delete premiumProfile.tipsSeen[${JSON.stringify(tipId)}];
      tipQueue.length = 0;
      activeTipId = null;
      showNextTip();
      queueTip(${JSON.stringify(tipId)});
      return Boolean(document.querySelector('.pm-tip:not(.hidden)'));
    })()`), id);
    assert(placed, `tip "${id}" did not show`);
    await page.waitForTimeout(600);
    const overlap = await page.evaluate(() => {
      const tip = document.querySelector('.pm-tip').getBoundingClientRect();
      const board = document.getElementById('board-grid').getBoundingClientRect();
      return Math.max(0, Math.min(tip.bottom, board.bottom) - Math.max(tip.top, board.top));
    });
    assert(overlap === 0, `tip "${id}" covers ${overlap}px of the board`);
    await page.evaluate(() => document.querySelector('.pm-tip [data-tip=ok]')?.click());
  }
}));

await check('phone battle dock: five or more keys get two rows and whole labels', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const [mine] = await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 5]]);
  await page.evaluate((id) => window.__nw.run(`(() => {
    const s = currentGameState;
    const unit = s.units.find((u) => u.id === ${JSON.stringify(id)});
    handleUnitClick(unit);
    const [row, col] = [...getSelectionModel(s).validMoveKeys].map((k) => k.split(',').map(Number))
      .find(([r, c]) => (r !== unit.row || c !== unit.col) && !s.units.some((u) => u.row === r && u.col === c));
    applyLocalMove({ unitId: unit.id, toRow: row, toCol: col });
    handleUnitClick(currentGameState.units.find((u) => u.id === unit.id));
  })()`), mine);
  await page.waitForTimeout(700);
  const keys = await page.evaluate(() => ({
    dock: document.body.classList.contains('battle-dock'),
    rows: document.querySelector('.actions-grid').classList.contains('dock-two-rows'),
    list: [...document.querySelectorAll('.actions-grid > button')].filter((b) => b.getClientRects().length)
      .map((b) => ({ id: b.id, cut: b.scrollWidth - b.clientWidth, h: b.offsetHeight })),
  }));
  assert(keys.dock, 'battle dock did not open');
  assert(keys.list.length >= 5, `only ${keys.list.length} keys: ${JSON.stringify(keys.list)}`);
  assert(keys.rows, 'keys stayed on one row');
  const cut = keys.list.filter((k) => k.cut > 1 || k.h < 40);
  assert(!cut.length, `cut or short keys: ${JSON.stringify(cut)}`);
}));

for (const [width, height] of [[393, 660], [393, 852], [852, 393]]) {
  await check(`phone ${width}x${height}: More with a ship selected puts Main menu, Rules and End game on their own row, labels whole`, () => withPage({ width, height, touch: true }, async (page) => {
    const [mine] = await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 5]]);
    await page.evaluate((id) => window.__nw.run(`handleUnitClick(currentGameState.units.find((u) => u.id === ${JSON.stringify(id)}))`), mine);
    await page.waitForTimeout(500);
    await page.locator('#more-actions-button').tap();
    await page.waitForTimeout(400);
    const out = await page.evaluate(() => {
      const keys = [...document.querySelectorAll('.actions-grid > button')].filter((b) => b.getClientRects().length)
        .map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, cut: b.scrollWidth - b.clientWidth, top: Math.round(r.top), bottom: r.bottom }; });
      const panel = document.querySelector('.unit-reference-panel');
      return { keys, panelTop: panel && panel.getClientRects().length ? panel.getBoundingClientRect().top : 0, vh: innerHeight };
    });
    const ids = out.keys.map((k) => k.id);
    assert(ids.includes('return-lobby-button') && ids.includes('end-game-button'), `More row missing: ${ids}`);
    const cut = out.keys.filter((k) => k.cut > 1);
    assert(!cut.length, `cut labels: ${JSON.stringify(cut)}`);
    const menuTop = out.keys.find((k) => k.id === 'return-lobby-button').top;
    const shared = out.keys.filter((k) => k.top === menuTop).map((k) => k.id).sort();
    assert(JSON.stringify(shared) === JSON.stringify(['end-game-button', 'more-rules-button', 'return-lobby-button']), `More row shares with: ${shared}`);
    assert(out.keys.every((k) => k.bottom <= out.vh + 1), `keys below the screen: ${JSON.stringify(out.keys)}`);
    assert(out.panelTop >= -1, `unit card pushed off the top (${out.panelTop})`);
  }));
}

for (const [width, height] of [[393, 660], [393, 852]]) {
  await check(`phone ${width}x${height}: the custom board editor fits every column and keeps Save in reach`, () => withPage({ width, height, touch: true }, async (page) => {
    await page.evaluate(() => window.__nw.run('openCustomBoardModal()'));
    await page.waitForTimeout(400);
    for (const name of ['B3', 'E5']) await page.locator('#custom-board-grid .tile', { hasText: new RegExp(`^${name}$`) }).first().tap();
    await page.waitForTimeout(250);
    const out = await page.evaluate(() => {
      const card = document.querySelector('.custom-board-modal-card').getBoundingClientRect();
      const tiles = [...document.querySelectorAll('#custom-board-grid .tile')].map((t) => t.getBoundingClientRect());
      const save = document.getElementById('save-custom-board-button').getBoundingClientRect();
      const hint = document.querySelector('.custom-board-copy .hint');
      const yard = document.querySelector('#custom-board-grid .shipyard .marker');
      return {
        cardRight: card.right, vw: innerWidth, vh: innerHeight,
        maxRight: Math.max(...tiles.map((r) => r.right)), count: tiles.length,
        hintCut: hint.scrollWidth - hint.clientWidth, yardCut: yard.scrollWidth - yard.clientWidth,
        saveBottom: save.bottom, islands: document.querySelectorAll('#custom-board-grid .tile.island').length,
      };
    });
    assert(out.count === 121, `expected 121 squares, got ${out.count}`);
    assert(out.cardRight <= out.vw + 1 && out.maxRight <= out.cardRight, `board runs off the card: ${JSON.stringify(out)}`);
    assert(out.hintCut <= 1 && out.yardCut <= 1, `text cut: ${JSON.stringify(out)}`);
    assert(out.saveBottom <= out.vh, `Save is below the screen: ${JSON.stringify(out)}`);
    assert(out.islands === 2, `taps placed ${out.islands} islands`);
  }));
}

await check('toasts speak plainly: engine refusals are reworded, others pass through', () => withPage({}, async (page) => {
  const out = await page.evaluate(() => window.__nw.run(`[toPlayerVoice('Attack payload is invalid.'), toPlayerVoice('Shipyard not found for your player.'), toPlayerVoice('Not enough resources.')]`));
  assert(out[0] === "That attack can't be made." && out[1] === 'You have no shipyard to build at.' && out[2] === 'Not enough resources.', JSON.stringify(out));
}));

await check('settings sheet: grouped, sound turns on and plays shots, vibration respects reduced motion', () => withPage({
  width: 393, height: 660, touch: true, query: '&premium=1',
  before: (page) => page.addInitScript(() => {
    window.__buzzes = [];
    navigator.vibrate = (pattern) => { window.__buzzes.push(pattern); return true; };
  }),
}, async (page) => {
  await page.evaluate(() => window.__nw.run("setPremiumPref('tips', false); setPremiumPref('briefing', false)"));
  const [me, foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [2, 'frigate', 0, 3]]);
  await page.evaluate(() => window.__nw.run('openSettingsModal()'));
  await page.waitForTimeout(250);
  const order = await page.evaluate(() => [...document.querySelectorAll('#settings-modal .stack-picker-list > *')]
    .filter((el) => el.offsetParent).map((el) => el.querySelector('h3')?.textContent.trim() || el.textContent.trim()));
  assert(JSON.stringify(order) === JSON.stringify(['Game', 'Sound & feel', 'Play', 'Match log']), `group order ${JSON.stringify(order)}`);
  assert(await page.evaluate(() => !window.__nw.run('Boolean(premiumPrefs.sound)')), 'sound should start off');
  await page.locator('#settings-modal [data-feel="sound"]').tap();
  assert(await page.evaluate(() => window.__nw.run('Boolean(premiumPrefs.sound)')), 'sound switch did not turn sound on');
  assert(await page.locator('#settings-modal [data-feel-sample]').isVisible(), 'sample key hidden with sound on');
  await page.locator('#settings-modal [data-feel-sample]').tap();
  await page.locator('#close-settings-button').tap();
  await page.locator(`[data-unit-id="${me}"]`).first().tap();
  await page.locator(`[data-unit-id="${foe}"]`).first().tap();
  await page.waitForTimeout(200);
  await page.locator('.combat-preview .cp-fire').tap();
  await page.waitForFunction(() => window.__nw.state.log.some((line) => / attacked /.test(line)), null, { timeout: 8000 });
  await page.waitForTimeout(2500);
  const played = await page.evaluate(() => window.__nw.run('[...feedbackLastPlayed.keys()]'));
  assert(played.includes('sample') && played.includes('gun') && played.some((cue) => ['hit', 'splash', 'heavyHit'].includes(cue)),
    `cues played: ${JSON.stringify(played)}`);
  const buzzed = await page.evaluate(() => window.__buzzes.length);
  assert(buzzed > 0, 'no vibration on the shot');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const after = await page.evaluate(() => { window.__nw.run('buzz(40)'); return window.__buzzes.length; });
  assert(after === buzzed, 'vibrated with reduced motion on');
}));

await check('match log reads in plain words: fleet names, unit names, board squares', () => withPage({}, async (page) => {
  await page.evaluate(() => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(400);
  const raw = [
    'Player 2 destroyer moved from (3, 4) to (3, 6).',
    'Player 1 attacks Player 2 stealth_bomber with 1 die.',
    'Player 1 plane attacked Player 2 carrier for 0 damage.',
    'Counterattack: Player 2 carrier hit Player 1 plane for 1 damage.',
    'Escort rule: destroyer p1-destroyer-0 absorbed 2 missile damage.',
    'Player pirate pirate attacks Player 1 helicopter with 2 dice.',
    'Player 2 fired a Tomahawk missile from destroyer at Player 1 carrier.',
    'THE GAUNTLET: Round 4 enemy wave deployed.',
  ];
  const out = await page.evaluate((lines) => window.__nw.run(`formatLogEntries(${JSON.stringify(lines)})`), raw);
  const want = [
    "Gray's Destroyer moved from D5 to D7.",
    "Black attacked Gray's Northrop B-2 Spirit with 1 die.",
    "Black's F/A-18 Super Hornet fired on Gray's Ford-class Aircraft Carrier: no damage.",
    "Counterattack: Gray's Ford-class Aircraft Carrier hit Black's F/A-18 Super Hornet for 1 damage.",
    "Escort rule: Black's Destroyer absorbed 2 missile damage.",
    "The Pirate Raider attacked Black's MH-60R Seahawk with 2 dice.",
    "Gray fired a Tomahawk missile from a Destroyer at Black's Ford-class Aircraft Carrier.",
    'The Gauntlet: Round 4 enemy wave deployed.',
  ];
  want.forEach((line, index) => assert(out[index] === line, `line ${index}: ${JSON.stringify(out[index])}`));
}));

await check('phone: the game log shows one card per battle in order, turn dividers, filters on one row', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    s.log = [
      'Player 1 destroyer moved from (3, 4) to (3, 6).',
      'Player 1 attacks Player 2 frigate with 1 die.',
      'Attack roll 1: hit (0.81).',
      'Player 1 destroyer attacked Player 2 frigate for 1 damage.',
      'Player 2 frigate was destroyed.',
      'Counterattack: defender destroyed.',
      'Player 1 entered build phase.',
      'Player 1 ended their turn.',
      ...Array.from({ length: 12 }, (_, i) => 'Player 2 destroyer moved from (' + (i % 9) + ', 2) to (' + (i % 9) + ', 3).'),
    ];
    s.turn = 1; s.activePlayer = 2; s.firstPlayer = 1;
    formattedLogEntries = [];
    openSettingsModal('log');
    renderLog(s, { force: true });
  })()`));
  await page.waitForTimeout(250);
  const read = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('#log-list > li')].map((li) => li.className.includes('pm-log-turn') ? `# ${li.textContent.trim()}` : li.querySelector('.pm-log-text')?.textContent.trim() || ''),
    battle: [...document.querySelectorAll('#log-list .pm-log-battle .pm-log-details > *')].map((el) => el.textContent.trim()),
    filterTops: [...document.querySelectorAll('#pm-log-filters button')].map((b) => Math.round(b.getBoundingClientRect().top)),
    subtitle: getComputedStyle(document.getElementById('settings-subtitle')).display,
  }));
  assert(read.rows[0] === '# Turn 1 · Graynow', `first row: ${read.rows[0]}`);
  const black = read.rows.indexOf('# Turn 1 · Black');
  assert(black === 13, `Black's divider at ${black}: ${JSON.stringify(read.rows)}`);
  const battleRows = read.rows.filter((row) => /Frigate/.test(row));
  assert(battleRows.length === 1 && read.rows[black + 1].startsWith("Black's Destroyer hit Gray's Frigate for 1 damage."), `battle rows: ${JSON.stringify(battleRows)}`);
  assert(JSON.stringify(read.battle) === JSON.stringify(["Black attacked Gray's Frigate with 1 die.", 'Black rolled a 0.81 for a hit.', "Gray's Frigate was destroyed.", 'No return fire: the target went down.']),
    `battle details: ${JSON.stringify(read.battle)}`);
  assert(!read.rows.some((row) => /ended their turn|entered build phase/.test(row)), 'turn lines still listed as cards');
  assert(new Set(read.filterTops).size === 1, `filters wrap: ${read.filterTops}`);
  assert(read.subtitle === 'none', 'log sheet still shows the subtitle');
  // The filters stay in view while the list scrolls.
  await page.evaluate(() => { document.querySelector('#settings-modal .settings-modal-card').scrollTop = 400; });
  await page.waitForTimeout(100);
  const stuck = await page.evaluate(() => {
    const card = document.querySelector('#settings-modal .settings-modal-card').getBoundingClientRect();
    const bar = document.getElementById('pm-log-filters').getBoundingClientRect();
    return bar.top >= card.top - 1 && bar.bottom <= card.bottom;
  });
  assert(stuck, 'filters scrolled out of view');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log-sheet-393x660.png` });
  await page.locator('#pm-log-filters button[data-log-filter="battle"]').tap();
  const battleOnly = await page.evaluate(() => [...document.querySelectorAll('#log-list > li')].map((li) => li.className));
  assert(battleOnly.length === 2 && /pm-log-turn/.test(battleOnly[0]) && /pm-log-battle/.test(battleOnly[1]), `battle filter: ${JSON.stringify(battleOnly)}`);
}));

await check('online game: the board pauses (dimmed, taps nudge the status line) while reconnecting', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const [me] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [2, 'frigate', 0, 6]]);
  // Pose as seat 1 of an online room with a live socket.
  await page.evaluate(() => window.__nw.run(`gameMode = 'online'; currentRoomId = 'TEST01'; localPlayerNumber = 1;
    socket = { connected: true, emit() {}, on() {}, io: { on() {} }, disconnect() {} }; renderGame(currentGameState)`));
  assert(!(await page.evaluate(() => document.body.classList.contains('nw-link-down'))), 'paused before the link dropped');
  await page.evaluate(() => window.__nw.run(`socket.connected = false; noteSocketLost()`));
  await page.waitForTimeout(350);
  const down = await page.evaluate(() => ({
    paused: document.body.classList.contains('nw-link-down'),
    filter: getComputedStyle(document.getElementById('board-grid')).filter,
    banner: document.getElementById('connection-banner').textContent,
  }));
  assert(down.paused && down.filter !== 'none', `board not dimmed: ${JSON.stringify(down)}`);
  assert(/Connection lost/.test(down.banner) && /Moves are paused/.test(down.banner), `banner: ${down.banner}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/link-down-393.png` });
  await page.locator(`[data-unit-id="${me}"]`).first().tap({ force: true });
  await page.waitForTimeout(100);
  const tapped = await page.evaluate(() => ({ selected: window.__nw.run('selectedUnitId'), nudged: document.getElementById('connection-banner').classList.contains('nw-nudge') }));
  assert(!tapped.selected, 'a unit was selected while the link was down');
  assert(tapped.nudged, 'tapping the paused board did not point at the status line');
  await page.evaluate(() => window.__nw.run(`socket.connected = true; noteSocketConnected()`));
  await page.waitForTimeout(350);
  const up = await page.evaluate(() => ({ paused: document.body.classList.contains('nw-link-down'), banner: document.getElementById('connection-banner').textContent }));
  assert(!up.paused && /Reconnected/.test(up.banner), `after reconnect: ${JSON.stringify(up)}`);
  await page.locator(`[data-unit-id="${me}"]`).first().tap();
  assert(await page.evaluate(() => Boolean(window.__nw.run('selectedUnitId'))), 'could not select a unit after reconnecting');
  await page.evaluate(() => window.__nw.run(`gameMode = 'local'; currentRoomId = null; socket = null`));
}));

await check('online room on a phone: only the fleets in play get cards, an open seat says so, the banner names the room, a joiner is announced', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await setupSkirmish(page, [[1, 'destroyer', 0, 2], [2, 'frigate', 0, 6]]);
  // The server's state carries all four seats (Green and Red with a bank of 0) even in a two-fleet room.
  const read = () => page.evaluate(() => ({
    cards: [...document.querySelectorAll('.bank-slot')].filter((slot) => !slot.classList.contains('hidden')).map((slot) => slot.querySelector('.bank-card strong').textContent.trim()),
    open: [...document.querySelectorAll('.bank-card.seat-open')].length,
    banner: document.getElementById('pm-phase-banner').textContent.replace(/\s+/g, ' ').trim(),
    toast: document.getElementById('toast-banner').textContent.trim(),
    seats: window.__nw.run('getPlayerNumbersFromState(currentGameState)'),
  }));
  await page.evaluate(() => window.__nw.run(`(() => {
    gameMode = 'online'; currentRoomId = 'Seal Team Six'; localControlledPlayerNumbers = [1]; localCpuPlayerNumbers = []; localPlayerNumber = 1;
    socket = { connected: true, emit() {}, on() {}, io: { on() {} }, disconnect() {} };
    const s = JSON.parse(JSON.stringify(currentGameState));
    s.players = { 1: s.players[1], 2: s.players[2], 3: { bank: 0 }, 4: { bank: 0 } };
    s.seatModes = { 2: 'online' };
    s.setupSettings = { ...gameSetupSettings, localPlayerCount: 2, seatModes: { 1: 'host', 2: 'online' } };
    window.__serverState = s;
    currentPlayerNames = {};
    applyGameState(s, { 1: 'ishmael' }, { skipProjectileDelay: true });
  })()`));
  await page.waitForTimeout(300);
  const waiting = await read();
  assert(JSON.stringify(waiting.cards) === JSON.stringify(['ishmael', 'Open seat']), `cards: ${JSON.stringify(waiting)}`);
  assert(waiting.open === 1 && JSON.stringify(waiting.seats) === '[1,2]', `open seat / seats: ${JSON.stringify(waiting)}`);
  assert(/SEAL TEAM SIX: waiting for a friend/.test(waiting.banner), `banner: ${waiting.banner}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/online-waiting-393x660.png` });
  // Your turn passed to the open seat.
  await page.evaluate(() => window.__nw.run(`(() => { const s = JSON.parse(JSON.stringify(window.__serverState)); s.activePlayer = 2; applyGameState(s, { 1: 'ishmael' }, { skipProjectileDelay: true }); })()`));
  await page.waitForTimeout(300);
  const theirs = await read();
  assert(/Gray's seat is open/.test(theirs.banner) && /join SEAL TEAM SIX/.test(theirs.banner), `their-turn banner: ${theirs.banner}`);
  // A friend takes the seat.
  await page.evaluate(() => window.__nw.run(`(() => { const s = JSON.parse(JSON.stringify(window.__serverState)); s.activePlayer = 2; applyGameState(s, { 1: 'ishmael', 2: 'queequeg' }, { skipProjectileDelay: true }); })()`));
  await page.waitForTimeout(300);
  const joined = await read();
  assert(JSON.stringify(joined.cards) === JSON.stringify(['ishmael', 'queequeg']) && joined.open === 0, `after join: ${JSON.stringify(joined)}`);
  assert(/queequeg joined as Gray/.test(joined.toast), `join toast: ${joined.toast}`);
  assert(/queequeg is moving/i.test(joined.banner), `banner after join: ${joined.banner}`);
  await page.evaluate(() => window.__nw.run(`gameMode = 'local'; currentRoomId = null; socket = null`));
}));

/** Rects of the board and the side-column pieces, for overlap checks. */
async function readWideRects(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element || !element.getClientRects().length || getComputedStyle(element).display === 'none') return null;
      const r = element.getBoundingClientRect();
      return r.width && r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    };
    return {
      wide: document.body.classList.contains('wide-side'),
      board: rect('#board-grid'),
      actions: rect('body[data-screen="game"] .actions-grid'),
      guide: rect('#unit-sheet'),
      build: rect('#build-units-panel'),
      banner: rect('#pm-phase-banner'),
      p3: rect('.bank-slot.player-3 .bank-card'),
      p4: rect('.bank-slot.player-4 .bank-card'),
      scroll: document.scrollingElement.scrollHeight - window.innerHeight,
    };
  });
}
const overlaps = (a, b) => Boolean(a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1);

await check('online: a turn that passed while you were away replays by itself, then the briefing offers it again', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  const pose = `gameMode = 'online'; currentRoomId = 'REPLAY01'; localControlledPlayerNumbers = [1]; localCpuPlayerNumbers = []; localPlayerNumber = 1;
    socket = { connected: true, emit() {}, on() {}, io: { on() {} }, disconnect() {} };`;
  await setupSkirmish(page, [[1, 'destroyer', 0, 2], [1, 'frigate', 2, 2], [2, 'frigate', 0, 7], [2, 'submarine', -2, 7]]);
  // Your turn 2 ends (the board as you left it is kept on the device), then theirs is played while the app is closed.
  await page.evaluate((code) => window.__nw.run(`${code}
    const mine = cloneGameState(currentGameState); mine.turn = 2; mine.activePlayer = 1; mine.phase = 'action';
    applyGameState(mine);
    const theirs = cloneGameState(currentGameState); theirs.activePlayer = 2;
    applyGameState(theirs);
    const back = cloneGameState(theirs); back.turn = 3; back.activePlayer = 1;
    const foe = back.units.find((u) => u.owner === 2 && u.type === 'frigate'); foe.col -= 3;
    back.units.find((u) => u.owner === 1 && u.type === 'destroyer').hp -= 1;
    back.units = back.units.filter((u) => !(u.owner === 1 && u.type === 'frigate'));
    // The log says the order: the frigate fired before it moved, then sank yours.
    back.log = [...back.log,
      'Player 2 frigate attacked Player 1 destroyer for 1 damage.',
      'Player 2 frigate moved from (' + foe.row + ', ' + (foe.col + 3) + ') to (' + foe.row + ', ' + foe.col + ').',
      'Player 2 frigate attacked Player 1 frigate for 2 damage.',
      'Player 1 frigate was destroyed.'];
    localStorage.setItem('test-replay-state', JSON.stringify(back)); 1`), pose);
  await page.reload();
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(500);
  await page.evaluate((code) => window.__nw.run(`${code} currentGameState = null; applyGameState(JSON.parse(localStorage.getItem('test-replay-state'))); 1`), pose);
  await page.waitForTimeout(900);
  const auto = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
    return {
      running: window.__nw.run('isTurnReplayShowing()'),
      kicker: document.querySelector('.nw-replay-kicker')?.textContent || '',
      steps: window.__nw.run('(pendingTurnReplay?.steps || []).map((s) => s.text)'),
      marks: document.querySelectorAll('#board-grid .nw-replay-layer .nw-rp-mark').length,
      shots: document.querySelectorAll('#board-grid .nw-replay-layer .nw-rp-shot').length,
      briefing: !document.querySelector('.pm-briefing').classList.contains('hidden'),
      bar: r('#nw-replay-bar'),
      board: r('#board-grid'),
    };
  });
  assert(auto.running && /While you were away/.test(auto.kicker), `replay did not start by itself: ${JSON.stringify(auto)}`);
  assert(auto.steps.length === 3 && /hit your Destroyer/.test(auto.steps[0]) && /moved/.test(auto.steps[1]) && /sunk by/.test(auto.steps[2]),
    `replay steps not in the log's order, or no shooter: ${JSON.stringify(auto.steps)}`);
  assert(auto.shots === 1, `the first step should draw one tracer from the frigate: ${JSON.stringify(auto)}`);
  assert(auto.steps.some((t) => /Gray's Frigate moved/.test(t)) && auto.steps.some((t) => /hit your Destroyer at \w+: 1 damage/.test(t))
    && auto.steps.some((t) => /Your Frigate was sunk/.test(t)), `steps: ${JSON.stringify(auto.steps)}`);
  assert(auto.marks > 0, 'nothing drawn on the board');
  assert(!auto.briefing, 'the briefing opened on top of the replay');
  assert(auto.bar && auto.board && !overlaps(auto.bar, auto.board), `the replay bar covers the board: ${JSON.stringify(auto)}`);
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/turn-replay-auto-393.png` });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/turn-replay-sunk-393.png` });
  }
  await page.locator('#nw-replay-bar [data-replay=skip]').tap();
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({
    bar: !document.getElementById('nw-replay-bar').classList.contains('hidden'),
    marks: document.querySelectorAll('#board-grid .nw-replay-layer').length,
    briefingReplay: Boolean(document.querySelector('.pm-briefing:not(.hidden) [data-brief=replay]')),
  }));
  assert(!after.bar && !after.marks, `Skip left the replay up: ${JSON.stringify(after)}`);
  assert(after.briefingReplay, 'the briefing did not follow with a Replay key');
  await page.locator('.pm-briefing [data-brief=replay]').tap();
  await page.waitForTimeout(300);
  assert(/^Replay/.test(await page.locator('.nw-replay-kicker').textContent()), 'Replay key did not start the replay');
  await page.locator('#board-grid .tile').nth(5).tap({ force: true });
  await page.waitForTimeout(200);
  assert(!(await page.evaluate(() => window.__nw.run('isTurnReplayShowing()'))), 'tapping the board did not end the replay');
  await page.evaluate(() => window.__nw.run('openSettingsModal()'));
  await page.waitForTimeout(200);
  const logKey = await page.evaluate(() => { const k = document.querySelector('.nw-replay-log-key'); return k && !k.classList.contains('hidden') ? k.textContent : null; });
  assert(logKey && /Replay their turn · 3 events/.test(logKey), `log key: ${logKey}`);
  await page.evaluate(() => window.__nw.run(`closeSettingsModal(); gameMode = 'local'; currentRoomId = null; socket = null`));
}));

await check('wide screens: orders, keys, guide and shipyard sit beside the board; four-player cards in view', async () => {
  for (const [width, height, touch] of [[1180, 820, true], [1440, 1000, false]]) {
    await withPage({ width, height, touch, query: '&premium=1' }, async (page) => {
      await page.evaluate(() => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'cpu' } }));
      await page.waitForTimeout(900);
      await page.evaluate(() => window.__nw.run(`(() => {
        const unit = currentGameState.units.find((u) => u.owner === 1 && u.type === 'destroyer');
        selectedUnitId = unit.id;
        renderGame(currentGameState);
      })()`));
      await page.waitForTimeout(500);
      const picked = await readWideRects(page);
      assert(picked.wide, `${width}x${height}: no side column`);
      assert(picked.actions && picked.actions.bottom - picked.actions.top > 300, `${width}x${height}: orders panel missing`);
      assert(!overlaps(picked.board, picked.actions), `${width}x${height}: orders panel covers the board ${JSON.stringify(picked)}`);
      assert(picked.guide && !overlaps(picked.board, picked.guide) && !overlaps(picked.guide, picked.actions), `${width}x${height}: guide misplaced ${JSON.stringify(picked)}`);
      assert(picked.scroll <= 2, `${width}x${height}: the page scrolls ${picked.scroll}px`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/wide-orders-${width}.png` });
    });
  }
  await withPage({ width: 1180, height: 820, touch: true }, async (page) => {
    await page.evaluate(() => window.__nw.start({ playerCount: 4, localPlayerCount: 4, seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__nw.endHumanTurn());
    await page.waitForTimeout(900);
    const build = await readWideRects(page);
    assert(build.build && !overlaps(build.board, build.build), `shipyard menu covers the board ${JSON.stringify(build)}`);
    assert(build.p3 && build.p4, 'player 3 / 4 cards missing');
    for (const card of [build.p3, build.p4]) {
      assert(!overlaps(card, build.banner) && !overlaps(card, build.board) && !overlaps(card, build.build), `a player card is covered ${JSON.stringify(build)}`);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/wide-build-4p.png` });
  });
});

await check('portrait tablets: orders, guide, shipyard and coach sit in a band under the board; cards in view', async () => {
  await withPage({ width: 820, height: 1180, touch: true, query: '&premium=1' }, async (page) => {
    await page.evaluate(() => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'cpu' } }));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__nw.run(`(() => {
      const unit = currentGameState.units.find((u) => u.owner === 1 && u.type === 'destroyer');
      selectedUnitId = unit.id;
      renderGame(currentGameState);
    })()`));
    await page.waitForTimeout(500);
    const picked = await readWideRects(page);
    const extra = await page.evaluate(() => {
      const box = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
      return { band: document.body.classList.contains('tall-band'), log: box('#report-banner'), p1: box('.bank-slot.player-1') };
    });
    assert(extra.band, 'no band layout at 820x1180');
    assert(picked.actions && !overlaps(picked.board, picked.actions), `orders panel covers the board ${JSON.stringify(picked)}`);
    assert(picked.guide && !overlaps(picked.board, picked.guide) && !overlaps(picked.guide, picked.actions), `guide misplaced ${JSON.stringify(picked)}`);
    assert(!overlaps(picked.board, extra.log) && !overlaps(picked.board, extra.p1), `the first player's column runs into the board ${JSON.stringify(extra)}`);
    assert(picked.banner && picked.banner.bottom - picked.banner.top < 130, `turn banner too tall ${JSON.stringify(picked.banner)}`);
    assert(picked.scroll <= 2, `the page scrolls ${picked.scroll}px`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/tall-orders-820.png` });
  });
  await withPage({ width: 768, height: 1024, touch: true }, async (page) => {
    await page.evaluate(() => window.__nw.start({ playerCount: 4, localPlayerCount: 4, seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__nw.endHumanTurn());
    await page.waitForTimeout(900);
    const build = await readWideRects(page);
    const slots = await page.evaluate(() => [1, 2, 3, 4].map((n) => {
      const r = document.querySelector(`.bank-slot.player-${n} .bank-phase-row`).getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }));
    assert(build.build && !overlaps(build.board, build.build), `shipyard menu covers the board ${JSON.stringify(build)}`);
    assert(build.p3 && build.p4, 'player 3 / 4 cards missing');
    for (const card of [build.p3, build.p4]) {
      assert(!overlaps(card, build.banner) && !overlaps(card, build.board), `a player card is covered ${JSON.stringify(build)}`);
    }
    for (let i = 0; i < 4; i += 1) for (let j = i + 1; j < 4; j += 1) assert(!overlaps(slots[i], slots[j]), `phase chips overlap ${JSON.stringify(slots)}`);
    assert(!overlaps(build.banner, build.board), 'turn banner on the board');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/tall-build-4p.png` });
  });
});

await check('zoomed in on tablets and desktops: the turn banner stays a short line on screen', async () => {
  for (const [width, height, touch] of [[1180, 820, true], [820, 1180, true]]) {
    await withPage({ width, height, touch }, async (page) => {
      await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', seatModes: { 1: 'host', 2: 'host' } }, {}));
      await page.waitForTimeout(700);
      await page.evaluate(() => window.__nw.run(`zoomBoardAroundScreenCenter(2)`));
      await page.waitForTimeout(500);
      const zoomed = await page.evaluate(() => {
        const box = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
        return { banner: box('#pm-phase-banner'), map: box('.pm-minimap'), zoomed: Boolean(document.querySelector('.board-wrap.board-zoomed')) };
      });
      assert(zoomed.zoomed, `${width}x${height}: did not zoom`);
      const b = zoomed.banner;
      assert(b && b.left >= 0 && b.right <= width && b.bottom - b.top < 130, `${width}x${height}: banner ${JSON.stringify(b)}`);
      assert(!overlaps(b, zoomed.map), `${width}x${height}: the overview map sits on the banner ${JSON.stringify(zoomed)}`);
    });
  }
});

await check('landscape phone: the whole board fits the screen height',() => withPage({ width: 852, height: 393, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(700);
  const fit = await readWideRects(page);
  assert(!fit.wide, 'the side column should not apply to phones');
  assert(fit.board && fit.board.top >= 0 && fit.board.bottom <= 393 + 1, `board runs off the screen: ${JSON.stringify(fit.board)}`);
  assert(fit.scroll <= 1, `the page scrolls ${fit.scroll}px`);
}));

await check('landscape phone: a toast after the battle sits in the side rail, not on the board', () => withPage({ width: 852, height: 393, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__nw.run(`(() => { currentGameState.winner = 1; renderGame(currentGameState); showToast('New battle: Seal Team Six.'); })()`));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const st = document.querySelector('.banner-stack').getBoundingClientRect();
    const bo = document.getElementById('board-grid').getBoundingClientRect();
    return { overlap: !(st.right <= bo.left || st.left >= bo.right || st.bottom <= bo.top || st.top >= bo.bottom), onScreen: st.top >= 0 && st.bottom <= innerHeight && st.right <= innerWidth };
  });
  assert(!r.overlap, 'the toast covers the board');
  assert(r.onScreen, 'the toast runs off the screen');
}));

await check('landscape phone: a selected ship\'s card, orders and attack card stay on screen, keys clear the board', async () => {
  const readRail = (page) => page.evaluate(() => {
    const rect = (el) => { if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width }; };
    const stats = [...document.querySelectorAll('.unit-sheet-summary .sheet-stat b')];
    return {
      railDock: document.body.classList.contains('rail-dock'),
      board: rect(document.querySelector('.board-grid')),
      panel: rect(document.querySelector('.unit-reference-panel')),
      name: rect(document.querySelector('.unit-sheet-summary .sheet-name')),
      cards: rect(document.querySelector('.bank-row')),
      keys: [...document.querySelectorAll('.pm-zoom-controls button')].map(rect).filter(Boolean),
      actions: rect(document.querySelector('.actions-grid')),
      card: rect(document.querySelector('.combat-preview.cp-armed')),
      cutStats: stats.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
      cutKeys: [...document.querySelectorAll('.actions-grid > button')].filter((b) => b.getClientRects().length && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()),
      height: window.innerHeight,
    };
  });
  for (const [width, height] of [[852, 393], [667, 375], [932, 430]]) {
    await withPage({ width, height, touch: true }, async (page) => {
      const [me, foe] = await setupSkirmish(page, [[1, 'destroyer', 0, 2], [2, 'frigate', 0, 4]]);
      await page.waitForTimeout(300);
      const label = `${width}x${height}`;
      const idle = await readRail(page);
      assert(!idle.railDock && idle.cards, `${label}: player cards should show with nothing selected`);
      await page.locator(`[data-unit-id="${me}"]`).first().tap();
      await page.waitForTimeout(500);
      const sel = await readRail(page);
      assert(sel.railDock, `${label}: selecting a ship should fold the rail's player cards away`);
      assert(!sel.cards, `${label}: player cards still showing under the unit card`);
      assert(sel.panel && sel.panel.top >= 0 && sel.name && sel.name.top >= 0, `${label}: the unit card runs off the top: ${JSON.stringify(sel.panel)}`);
      const status = await page.evaluate(() => document.querySelector('.unit-sheet-summary .sheet-name span')?.textContent || '');
      const statusCut = await page.evaluate(() => { const el = document.querySelector('.unit-sheet-summary .sheet-name span'); return el ? el.scrollWidth > el.clientWidth + 1 : false; });
      assert(!statusCut, `${label}: the ship's status line is cut: ${status}`);
      assert(sel.panel.bottom <= sel.actions.top + 1, `${label}: the unit card overlaps the orders: ${JSON.stringify([sel.panel, sel.actions])}`);
      assert(!sel.cutStats.length, `${label}: stat values cut off: ${sel.cutStats.join(', ')}`);
      assert(!sel.cutKeys.length, `${label}: key labels cut off: ${sel.cutKeys.join(', ')}`);
      // 667x375 too: the board keeps to the left there so the margin beside the rail fits them.
      {
        assert(sel.keys.every((key) => key.left >= sel.board.right && key.right <= sel.actions.left), `${label}: zoom keys over the board: ${JSON.stringify(sel.keys)} / ${sel.board.right}`);
      }
      await page.locator(`[data-unit-id="${foe}"]`).first().tap();
      await page.waitForTimeout(400);
      const atk = await readRail(page);
      assert(atk.card && atk.card.top >= 0 && atk.card.bottom <= atk.height + 1, `${label}: attack card off screen: ${JSON.stringify(atk.card)}`);
      // The card fits without scrolling, so its weapon keys never slide under Cancel / Fire.
      const fit = await page.evaluate(() => {
        const card = document.querySelector('.combat-preview.cp-armed');
        const keys = [...card.querySelectorAll('.cp-weapon-opt')].map((key) => key.getBoundingClientRect().bottom);
        const fire = card.querySelector('.cp-actions').getBoundingClientRect().top;
        return { over: card.scrollHeight - card.clientHeight, keysBottom: Math.max(0, ...keys), fire };
      });
      assert(fit.over <= 1 && fit.keysBottom <= fit.fire + 1, `${label}: attack card scrolls / weapon keys under Fire: ${JSON.stringify(fit)}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/smoke-landscape-rail-${width}.png` });
    });
  }
});

await check('phone: a new battle\'s toast waits out the "Now acting" card and stays inside its panel', async () => {
  for (const [width, height] of [[393, 852], [667, 375]]) {
    await withPage({ width, height, touch: true }, async (page) => {
      await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
      await page.waitForFunction(() => document.getElementById('nw-turn-callout')?.classList.contains('is-showing')
        && document.getElementById('toast-banner').classList.contains('visible'), null, { timeout: 4000 });
      const label = `${width}x${height}`;
      const read = () => page.evaluate(() => {
        const stack = document.querySelector('.banner-stack').getBoundingClientRect();
        const lines = [...document.querySelectorAll('#toast-banner, #toast-banner .toast-earlier')].filter((el) => el.getClientRects().length);
        return {
          toast: document.getElementById('toast-banner').classList.contains('visible'),
          callout: document.getElementById('nw-turn-callout').classList.contains('is-showing'),
          spill: lines.filter((el) => el.getBoundingClientRect().right > stack.right + 1).map((el) => el.className || el.id),
        };
      });
      const first = await read();
      assert(!first.spill.length, `${label}: toast text runs past its panel: ${first.spill.join(', ')}`);
      await page.waitForFunction(() => !document.getElementById('nw-turn-callout').classList.contains('is-showing'), null, { timeout: 4000 });
      await page.waitForTimeout(2200);
      const after = await read();
      assert(after.toast, `${label}: the toast was gone ~2 s after the "Now acting" card left (it spent its time under it)`);
    });
  }
});

await check('phone 393x739 (the offline copy on an iPhone): the board fills the width at rest, the zoom keys stay off it', () => withPage({ width: 393, height: 739, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(1200);
  const view = await page.evaluate(() => {
    const board = document.querySelector('.board-grid').getBoundingClientRect();
    const keys = [...document.querySelectorAll('.pm-zoom-controls button')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
    const guide = document.querySelector('.unit-reference-panel').getBoundingClientRect();
    return { width: board.width, top: board.top, bottom: board.bottom, left: board.left, right: board.right, guideTop: guide.top,
      keys: keys.map((k) => ({ top: k.top, bottom: k.bottom, left: k.left, right: k.right })) };
  });
  assert(view.width >= 393 - 20, `board ${Math.round(view.width)} px wide, not the screen's width`);
  assert(view.bottom <= view.guideTop, `board runs under the unit guide: ${view.bottom} / ${view.guideTop}`);
  assert(view.keys.length && view.keys.every((k) => k.bottom <= view.top || k.top >= view.bottom || k.left >= view.right || k.right <= view.left),
    `zoom keys over the board: ${JSON.stringify(view)}`);
}));

await check('phone: board labels stay readable, four fleets share one row of cards, zoom keys clear the board', async () => {
  const readBoardPhone = (page) => page.evaluate(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; };
    const markers = [...document.querySelectorAll('.board-grid .tile .tile-markers .marker')].filter((m) => m.getClientRects().length);
    const slots = [...document.querySelectorAll('.bank-row > .bank-slot:not(.hidden)')];
    const keys = [...document.querySelectorAll('.pm-zoom-controls button')].filter((b) => b.getClientRects().length);
    return {
      tile: window.__nw.run('currentBoardTileSize'),
      board: rect(document.querySelector('.board-grid')),
      fonts: markers.map((m) => Number.parseFloat(getComputedStyle(m).fontSize)),
      clipped: markers.filter((m) => m.scrollWidth > m.clientWidth + 1).map((m) => m.textContent),
      yardTexts: markers.filter((m) => m.classList.contains('marker-yard')).map((m) => m.innerText.trim()),
      slotTops: slots.map((slot) => Math.round(slot.getBoundingClientRect().top)),
      cardHeights: slots.map((slot) => Math.round(slot.querySelector('.bank-card').getBoundingClientRect().height)),
      above: document.querySelector('.pm-zoom-controls').classList.contains('pm-zoom-above'),
      beside: document.querySelector('.pm-zoom-controls').classList.contains('pm-zoom-beside'),
      below: document.querySelector('.pm-zoom-controls').classList.contains('pm-zoom-below'),
      dockTop: window.__nw.run('getPhoneDockTop({ worstCase: false })'),
      budget: window.__nw.run('getPhoneBoardHeightBudget()'),
      width: window.innerWidth,
      keys: keys.map(rect),
    };
  });
  const four = { localPlayerCount: 4, seatModes: { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' } };
  let shortTile = 0;
  for (const [height, settings] of [[660, four], [852, four], [852, {}], [660, {}]]) {
    await withPage({ width: 393, height, touch: true }, async (page) => {
      await page.evaluate((s) => window.__nw.start(s), settings);
      await page.waitForTimeout(900);
      const view = await readBoardPhone(page);
      const label = `${height} px, ${view.slotTops.length} fleets`;
      assert(view.fonts.length >= 4 && Math.min(...view.fonts) >= 7, `${label}: square labels too small: ${view.fonts.join(', ')}`);
      assert(!view.clipped.length, `${label}: labels cut off: ${view.clipped.join(', ')}`);
      if (view.tile < 36) assert(view.yardTexts.every((text) => text === 'Yard'), `${label}: small squares should say just "Yard": ${view.yardTexts}`);
      if (view.slotTops.length === 4) {
        assert(new Set(view.slotTops).size === 1, `${label}: player cards not in one row: ${view.slotTops}`);
        assert(new Set(view.cardHeights).size === 1, `${label}: player cards differ in height: ${view.cardHeights}`);
        if (height === 660) shortTile = view.tile;
      }
      if (view.above) {
        assert(view.keys.every((key) => key.bottom <= view.board.top + 1), `${label}: zoom keys over the board: ${JSON.stringify(view.keys)} / ${view.board.top}`);
      }
      if (view.beside) {
        assert(view.keys.every((key) => key.left >= view.board.right && key.right <= view.width), `${label}: zoom keys not beside the board: ${JSON.stringify(view.keys)} / ${view.board.right}`);
      }
      if (view.below) {
        assert(view.keys.every((key) => key.top >= view.board.bottom && key.bottom <= view.dockTop), `${label}: zoom keys not in the gap below the board: ${JSON.stringify(view.keys)} / ${view.board.bottom}-${view.dockTop}`);
      }
      if (height === 852 && view.slotTops.length === 2) assert(view.above, `${label}: zoom keys should sit in the gap above the board`);
      // Short phone, two fleets: the board fills its height, and the keys sit in the band under it.
      if (height === 660 && view.slotTops.length === 2) assert(view.below, `${label}: zoom keys should sit below the board`);
      // The keys no longer cost the board width: it is as wide as the screen or as tall as its room.
      if (view.slotTops.length === 2) assert(view.board.height >= Math.min(view.width - 20, view.budget) - 12, `${label}: board smaller than its room: ${view.board.height}`);
    });
  }
  // Two rows of cards left 20 px squares at 393x660.
  assert(shortTile >= 23, `four fleets at 393x660: squares only ${shortTile} px`);
});

await check('phone: keys press under a finger, two quick toasts both show, the unit guide follows a drag', () => withPage({ width: 393, height: 660, touch: true }, async (page, context) => {
  await page.evaluate(() => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(900);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
  // Pressed look: on at the touch, held for a quick tap, gone after; a scroll-away lets go at once.
  const key = await page.locator('#end-turn-button').boundingBox();
  await touch('touchStart', key.x + 20, key.y + 10);
  assert(await page.evaluate(() => document.getElementById('end-turn-button').classList.contains('nw-pressed')), 'End Phase not pressed under the finger');
  await touch('touchCancel');
  await page.waitForTimeout(60);
  assert(await page.evaluate(() => !document.querySelector('.nw-pressed')), 'pressed look stuck after the touch was cancelled');
  const more = await page.locator('#more-actions-button').boundingBox();
  await touch('touchStart', more.x + 10, more.y + 10);
  await touch('touchEnd');
  assert(await page.evaluate(() => Boolean(document.querySelector('.nw-pressed'))), 'a quick tap should stay pressed for a moment');
  await page.waitForTimeout(250);
  assert(await page.evaluate(() => !document.querySelector('.nw-pressed')), 'pressed look stuck after a tap');
  // That tap opened the More keys; close them again.
  if (await page.evaluate(() => document.getElementById('more-actions-button').getAttribute('aria-expanded') === 'true')) {
    await page.locator('#more-actions-button').tap();
  }
  await page.waitForTimeout(200);
  // Toasts: a second message keeps the first as a dimmer line, inside the slot, off the board.
  await page.evaluate(() => window.__nw.run(`showToast('Destroyer hit the Gray frigate.'); showToast('Gray frigate sunk.')`));
  await page.waitForTimeout(700);
  const toast = await page.evaluate(() => {
    const stack = document.querySelector('.banner-stack.nw-live').getBoundingClientRect();
    const board = document.getElementById('board-grid').getBoundingClientRect();
    const earlier = document.querySelector('#toast-banner .toast-earlier');
    return { main: document.getElementById('toast-banner').dataset.message, earlier: earlier?.textContent, shown: earlier ? earlier.getBoundingClientRect().height > 0 : false, clear: stack.bottom <= board.top + 1 };
  });
  assert(toast.main === 'Gray frigate sunk.' && toast.earlier === 'Destroyer hit the Gray frigate.' && toast.shown, `toasts: ${JSON.stringify(toast)}`);
  assert(toast.clear, 'two toast lines reached the board');
  await page.evaluate(() => window.__nw.run('hideToast()'));
  // The unit guide follows the finger, then settles open after a long enough drag.
  const peek = await page.locator('#unit-sheet-peek').boundingBox();
  const folded = peek.height;
  const x = peek.x + peek.width / 2;
  const y = peek.y + 20;
  await touch('touchStart', x, y);
  for (let step = 1; step <= 8; step += 1) {
    await touch('touchMove', x, y - step * 20);
    await page.waitForTimeout(20);
  }
  const mid = await page.evaluate(() => {
    const sheet = document.getElementById('unit-sheet');
    return { height: sheet.getBoundingClientRect().height, dragging: sheet.classList.contains('sheet-dragging') };
  });
  assert(mid.dragging && mid.height > folded + 120, `guide should follow a 160 px drag: ${JSON.stringify(mid)}`);
  await page.waitForTimeout(150);
  await touch('touchEnd');
  await page.waitForTimeout(450);
  assert(await page.evaluate(() => document.getElementById('unit-sheet').classList.contains('sheet-expanded') && !document.getElementById('unit-sheet').style.maxHeight),
    'guide should settle open after a 160 px drag');
  // A fast flick down closes it.
  const open = await page.locator('#unit-sheet-peek').boundingBox();
  await touch('touchStart', x, open.y + 20);
  await touch('touchMove', x, open.y + 60);
  await touch('touchMove', x, open.y + 110);
  await touch('touchEnd');
  await page.waitForTimeout(450);
  assert(await page.evaluate(() => !document.getElementById('unit-sheet').classList.contains('sheet-expanded')), 'a flick down should fold the guide');
}));

await check('computer skill: each computer fleet has its own level, 1 to 5, and plays at it', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.run(`gameSetupSettings = normalizeGameSetupSettings({ ...gameSetupSettings, cpuDifficulty: 'hard', cpuLevels: {},
    localPlayerCount: 4, seatModes: { 1: 'host', 2: 'cpu', 3: 'host', 4: 'cpu' } }); showScreen('lobby'); syncLobbySettingsForm(); 1`));
  await page.waitForTimeout(300);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-cpu-level-row]')].map((row) => ({
    seat: Number(row.dataset.cpuLevelRow), shown: !row.hidden && row.getBoundingClientRect().height > 0,
    level: Number(row.querySelector('input:checked')?.value || 0), keys: row.querySelectorAll('input[type="radio"]').length,
    hint: row.querySelector('.pm-seg-hint')?.textContent || '',
  })));
  let state = await rows();
  assert(state.length === 3 && state.every((row) => row.keys === 5), `expected three rows of five keys: ${JSON.stringify(state)}`);
  assert(state.find((row) => row.seat === 2).shown && !state.find((row) => row.seat === 3).shown && state.find((row) => row.seat === 4).shown,
    `only computer fleets get a row: ${JSON.stringify(state)}`);
  // A seat without its own level starts from the old game-wide setting (Hard is level 3).
  assert(state.find((row) => row.seat === 2).level === 3 && state.find((row) => row.seat === 4).level === 3, `Hard should read as level 3: ${JSON.stringify(state)}`);
  await page.locator('label[for="cpu-level-2-1"]').tap();
  await page.locator('label[for="cpu-level-4-5"]').tap();
  await page.waitForTimeout(200);
  state = await rows();
  assert(state.find((row) => row.seat === 2).level === 1 && state.find((row) => row.seat === 4).level === 5, `taps did not set the levels: ${JSON.stringify(state)}`);
  assert(/^Easy\./.test(state.find((row) => row.seat === 2).hint) && /^Merciless\./.test(state.find((row) => row.seat === 4).hint), `hints: ${JSON.stringify(state)}`);
  assert(!/plays as Hard/.test(state.find((row) => row.seat === 4).hint), `no "plays as Hard" note off the world map: ${JSON.stringify(state)}`);
  // The world map's computers can't use the look-ahead: levels 4 and 5 say they play as Hard there.
  const worldHint = await page.evaluate(() => window.__nw.run(`(() => { const before = gameSetupSettings.boardLayoutMode;
    gameSetupSettings.boardLayoutMode = 'world_map'; syncCpuLevelControls();
    const hint = document.querySelector('[data-cpu-level-row="4"] .pm-seg-hint')?.textContent || '';
    const easy = document.querySelector('[data-cpu-level-row="2"] .pm-seg-hint')?.textContent || '';
    gameSetupSettings.boardLayoutMode = before; syncCpuLevelControls();
    const back = document.querySelector('[data-cpu-level-row="4"] .pm-seg-hint')?.textContent || '';
    return { hint, easy, back }; })()`));
  assert(/^Merciless\..*On the world map it plays as Hard\.$/.test(worldHint.hint) && !/plays as Hard/.test(worldHint.easy) &&
    !/plays as Hard/.test(worldHint.back), `world map skill note: ${JSON.stringify(worldHint)}`);
  const box = await page.locator('label[for="cpu-level-4-5"]').boundingBox();
  assert(box.height >= 40 && box.width >= 40, `level key too small to tap: ${JSON.stringify(box)}`);
  const summary = await page.locator('.pm-start-summary').innerText();
  assert(/levels 1 · 5/.test(summary), `start bar reads "${summary.replace(/\s+/g, ' ')}"`);
  if (SHOTS) {
    await page.locator('.pm-skill-divider').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/cpu-levels-393.png` });
  }
  await page.locator('#start-game-button').tap();
  await page.waitForFunction(() => document.body.dataset.screen === 'game' && window.__nw.state);
  const game = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    const turnOf = (seat) => ({ ...cloneGameState(s), activePlayer: seat, phase: 'action' });
    const before = localCpuDifficulty;
    const pick = (seat) => { const action = chooseCpuAction(turnOf(seat)); return Boolean(action && action.type); };
    return {
      levels: s.cpuLevels, names: currentPlayerNames,
      seat2: getCpuLevelForPlayer(2), seat4: getCpuLevelForPlayer(4),
      elite2: usesCpuElite(s, 2), elite4: usesCpuElite(s, 4),
      picks: pick(2) && pick(4), kept: localCpuDifficulty === before,
    };
  })()`));
  assert(game.seat2 === 1 && game.seat4 === 5, `game levels: ${JSON.stringify(game)}`);
  assert(!game.elite2 && game.elite4, `only level 4 and 5 look ahead: ${JSON.stringify(game)}`);
  assert(/CPU Easy/.test(game.names[2]) && /CPU Merciless/.test(game.names[4]), `names: ${JSON.stringify(game.names)}`);
  assert(game.picks && game.kept, `each level should choose an action: ${JSON.stringify(game)}`);
  // Games saved before levels existed: the game-wide difficulty still decides.
  const old = await page.evaluate(() => window.__nw.run(`[getCpuLevelForPlayer(2, { cpuDifficulty: 'easy' }), getCpuLevelForPlayer(2, { cpuDifficulty: 'medium' }), getCpuLevelForPlayer(2, { cpuDifficulty: 'hard' })]`));
  assert(old.join() === '1,2,3', `old games map to levels 1, 2, 3: ${old}`);
}));

await check('lobby: a Sound effects switch in step with Settings; the MJ Games tab no longer says Soon', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.getByText('Play locally').first().click();
  const row = page.locator('#lobby-screen .pm-lobby-sound');
  await row.scrollIntoViewIfNeeded();
  assert(await row.isVisible(), 'lobby sound switch missing');
  const signout = await page.locator('#lobby-screen .pm-signout').boundingBox();
  const box = await row.boundingBox();
  assert(box.y + box.height <= signout.y + 1, 'sound switch should sit above the sign-in link');
  const read = () => page.evaluate(() => window.__nw.run(`({ pref: Boolean(premiumPrefs.sound), feel: feelPanel.querySelector('[data-feel=sound]').checked, lobby: lobbySoundInput.checked })`));
  let r = await read();
  assert(!r.pref && !r.lobby && !r.feel, `sound should start off: ${JSON.stringify(r)}`);
  await row.locator('input').tap();
  r = await read();
  assert(r.pref && r.lobby && r.feel, `lobby switch should turn sound on everywhere: ${JSON.stringify(r)}`);
  await page.evaluate(() => window.__nw.run(`(() => { const input = feelPanel.querySelector('[data-feel=sound]'); input.checked = false; input.dispatchEvent(new Event('change', { bubbles: true })); })()`));
  r = await read();
  assert(!r.pref && !r.lobby, `Settings switch should turn the lobby one off: ${JSON.stringify(r)}`);
  const tabs = await page.locator('.mj-tab').allInnerTexts();
  assert(!tabs.some((text) => /soon/i.test(text)), `tab still says Soon: ${tabs.join(' | ')}`);
}));

await check('landscape phone: the profile keeps a Close key in view over a long battle history', () => withPage({ width: 852, height: 393, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.run(`for (let i = 0; i < 14; i++) premiumProfile.recordedGames.push({ at: Date.now() - i * 3600e3, won: i % 2 === 0, turns: 10 + i, kills: 3, losses: 2, mode: 'Carrier Hunt', map: 'Island Chain', minutes: 12, opponent: 'Gray (CPU Medium)' }); openProfile('career');`));
  await page.waitForTimeout(300);
  const barClose = page.locator('.pm-profile-tabbar .pm-tabbar-close');
  assert(!(await barClose.isVisible()), 'the tab bar Close should stay hidden while the header shows');
  await page.evaluate(() => { document.querySelector('.pm-profile-card').scrollTop = 99999; });
  await page.waitForTimeout(300);
  assert(await barClose.isVisible(), 'the tab bar Close should show once the header scrolls away');
  const geo = await page.evaluate(() => {
    const card = document.querySelector('.pm-profile-card').getBoundingClientRect();
    const bar = document.querySelector('.pm-profile-tabbar');
    const close = bar.querySelector('.pm-tabbar-close').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.pm-profile-body [data-history-index]')].map((row) => row.getBoundingClientRect());
    const barBox = bar.getBoundingClientRect();
    // A row scrolled under the bar must be hidden by it (the bar is on top there).
    const under = rows.find((row) => row.top < barBox.bottom && row.bottom > barBox.bottom);
    const onTop = under ? bar.contains(document.elementFromPoint(barBox.left + barBox.width / 2, barBox.bottom - 3)) : true;
    return { inCard: close.top >= card.top - 1 && close.bottom <= card.bottom, onTop, bg: getComputedStyle(bar).backgroundImage };
  });
  assert(geo.inCard, 'Close should be inside the card');
  assert(geo.onTop && /gradient/.test(geo.bg), 'the tab bar should be opaque over the rows');
  await barClose.tap();
  assert(!(await page.evaluate(() => document.querySelector('.pm-profile').classList.contains('visible'))), 'Close should close the profile');
}));

await check('phone: the zoom keys stand beside or above the board, never on its squares (mid-game and once it ends)', async () => {
  for (const height of [660, 700, 740, 780]) {
    await withPage({ width: 393, height, touch: true }, async (page) => {
      await page.evaluate(() => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'cpu' } }));
      await page.waitForTimeout(700);
      const overlap = () => page.evaluate(() => {
        const grid = document.querySelector('.board-grid').getBoundingClientRect();
        const keys = [...document.querySelectorAll('.pm-zoom-controls button')].filter((key) => key.offsetWidth).map((key) => key.getBoundingClientRect());
        if (!keys.length) return 'no zoom keys showing';
        const hit = keys.find((key) => key.left < grid.right - 1 && key.right > grid.left + 1 && key.top < grid.bottom - 1 && key.bottom > grid.top + 1);
        const off = keys.find((key) => key.left < 0 || key.right > window.innerWidth);
        return hit ? `a key at ${Math.round(hit.left)},${Math.round(hit.top)} covers the board (${Math.round(grid.left)}-${Math.round(grid.right)}, top ${Math.round(grid.top)})` : (off ? 'a key is off the screen' : '');
      });
      const live = await overlap();
      assert(!live, `393x${height} mid-game: ${live}`);
      // The finished board has more room (no action keys): it grows, and the keys must still fit.
      await page.evaluate(() => window.__nw.run('currentGameState = { ...currentGameState, winner: 2 }; renderGame(currentGameState)'));
      await page.waitForTimeout(700);
      const ended = await overlap();
      assert(!ended, `393x${height} after the battle: ${ended}`);
    });
  }
});

await check('enemy reach overlay on the world map: a red line round the reach, no fill or counts', () => withPage({ width: 393, height: 852, touch: true, before: (page) => page.addInitScript(() => localStorage.setItem('nw-threat-overlay', '1')) }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', opponentType: 'human', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(500);
  // Put an enemy destroyer next to one of ours, in the open sea, so something can reach.
  const placed = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    const mine = s.units.find((u) => u.owner === s.activePlayer && u.type === 'destroyer');
    const theirs = s.units.find((u) => u.owner !== s.activePlayer && u.type === 'destroyer');
    if (!mine || !theirs) return false;
    for (let dc = 2; dc <= 4; dc += 1) {
      const col = mine.col + dc;
      if (s.grid[mine.row]?.[col] === 0 && !s.units.some((u) => u.row === mine.row && u.col === col)) {
        theirs.row = mine.row; theirs.col = col; renderGame(s); return true;
      }
    }
    return false;
  })()`));
  assert(placed, 'could not place an enemy destroyer near ours on the world map');
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => ({
    key: !document.querySelector('.pm-threat-toggle').classList.contains('hidden'),
    tints: document.querySelectorAll('.world-map-board .threat-tint').length,
    edges: document.querySelectorAll('.world-map-board .threat-tint[class*="threat-edge-"]').length,
    fill: (() => { const tint = document.querySelector('.world-map-board .threat-tint'); return tint ? getComputedStyle(tint).backgroundImage + ' ' + getComputedStyle(tint).backgroundColor : ''; })(),
    counts: [...document.querySelectorAll('.world-map-board .threat-count')].filter((count) => count.offsetWidth).length,
  }));
  assert(info.key, 'the enemy reach key should show on the world map');
  assert(info.tints > 0 && info.edges > 0, `expected reach squares with edges, saw ${info.tints} squares, ${info.edges} with edges`);
  assert(/none/.test(info.fill) && /rgba\(0, 0, 0, 0\)/.test(info.fill), `world-map reach squares should have no fill (${info.fill})`);
  assert(info.counts === 0, 'no enemy counts on world-map squares');
  await page.locator('.pm-threat-toggle').tap();
  assert(await page.evaluate(() => !document.querySelector('.world-map-board .threat-tint')), 'the key should turn the outline off');
}));

await check('world map on a phone: ships side by side keep whole health badges; army counters leave docks\' health in view', async () => {
  for (const height of [852, 660]) {
    await withPage({ width: 393, height, touch: true }, async (page) => {
      await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', opponentType: 'human', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'host' } }));
      await page.waitForTimeout(400);
      // Two ships on neighbouring sea squares, and an army on a dock's square.
      const setup = await page.evaluate(() => window.__nw.run(`(() => {
        const s = currentGameState;
        const ships = s.units.filter((u) => u.owner === 1 && u.hp > 0 && !u.isAircraft && getShipBadgePrefix(u) && u.type !== 'dock').slice(0, 2);
        let spot = null;
        for (let r = 3; r < s.grid.length - 3 && !spot; r += 1) {
          for (let c = 2; c < s.grid[0].length - 3 && !spot; c += 1) {
            const clear = [-1, 0, 1].every((dr) => [-1, 0, 1, 2].every((dc) => s.grid[r + dr]?.[c + dc] === 0
              && !s.units.some((u) => u.hp > 0 && u.row === r + dr && u.col === c + dc)));
            if (clear) spot = [r, c];
          }
        }
        if (ships.length < 2 || !spot) return null;
        ships[0].row = spot[0]; ships[0].col = spot[1];
        ships[1].row = spot[0]; ships[1].col = spot[1] + 1;
        // A coastal island of ours with a dock, and a Marine army standing on it.
        const island = s.islands.find((isl) => !s.units.some((u) => u.hp > 0 && u.row === isl.row && u.col === isl.col)
          && [[0, -1], [0, 1], [1, 0], [-1, 0]].some(([dr, dc]) => s.grid[isl.row + dr]?.[isl.col + dc] === 0));
        if (!island) return null;
        island.owner = 1; island.hasDock = true;
        s.units.push(createUnitFromRules(s, 1, 'dock', island.row, island.col, true));
        s.units.push(createUnitFromRules(s, 1, 'marine', island.row, island.col, true));
        renderGame(s);
        return { ships: ships.map((u) => u.type), dock: Boolean(document.querySelector('.world-map-board .army-token')) };
      })()`));
      assert(setup && setup.dock, `could not set up ships and a dock army: ${JSON.stringify(setup)}`);
      await page.waitForTimeout(300);
      const crowded = await page.evaluate(() => {
        const board = document.querySelector('.world-map-board');
        const badges = [...board.querySelectorAll('.unit-chip-meta')].filter((badge) => badge.offsetWidth);
        const covers = [...board.querySelectorAll('.army-token, .stack-count-badge')].filter((el) => el.offsetWidth);
        const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) - 1) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) - 1);
        const out = [];
        badges.forEach((badge, i) => {
          const rect = badge.getBoundingClientRect();
          badges.slice(i + 1).forEach((other) => { if (area(rect, other.getBoundingClientRect()) > 4) out.push(`${badge.textContent} / ${other.textContent}`); });
          covers.forEach((cover) => { if (area(rect, cover.getBoundingClientRect()) > 4) out.push(`${badge.textContent} under ${cover.textContent}`); });
        });
        return { out, docks: board.querySelectorAll('.tile-dock-hp, .tile-structure-chip-dock .unit-chip-meta').length };
      });
      assert(crowded.docks > 0, 'expected a dock health badge on the world map');
      assert(crowded.out.length === 0, `393x${height}: badges covered: ${crowded.out.join(', ')}`);
    });
  }
});

await check('rules sheet on a phone: every section tab in view, the unit guide explains its shorthand, waiting phase chips readable', async () => {
  for (const width of [393, 320]) {
    await withPage({ width, height: 852, touch: true }, async (page) => {
      await page.getByText('Play locally').first().click();
      await page.getByText('How to play').first().click();
      await page.waitForSelector('.pm-rules .pm-rule-tabs [data-rule-tab]');
      const tabs = await page.evaluate(() => {
        const list = document.querySelector('.pm-rules');
        const box = list.getBoundingClientRect();
        return [...list.querySelectorAll('.pm-rule-tabs [data-rule-tab]')]
          .filter((tab) => { const r = tab.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1 || tab.scrollWidth > tab.clientWidth + 1; })
          .map((tab) => tab.textContent.trim());
      });
      assert(tabs.length === 0, `${width} px: rule tabs cut off or out of view: ${tabs.join(', ')}`);
      await page.locator('[data-rule-tab=units]').click();
      const notes = await page.evaluate(() => [...document.querySelectorAll('.pm-unit-card .pm-unit-note')].map((note) => note.textContent));
      assert(notes.some((note) => /railgun/.test(note)) && notes.some((note) => /^W: /.test(note)), `unit guide should explain 3* and W / L (${notes.join(' | ')})`);
      const filters = await page.evaluate(() => [...document.querySelectorAll('.pm-unit-filters button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
      assert(filters.length === 0, `${width} px: unit filters cut off: ${filters.join(', ')}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/rules-units-${width}.png` });
    });
  }
  await withPage({ width: 393, height: 852, touch: true }, async (page) => {
    await page.evaluate(() => window.__nw.start({ opponentType: 'cpu' }));
    await page.waitForTimeout(500);
    const color = await page.evaluate(() => getComputedStyle(document.querySelector('.phase-chip:not(.current)')).color);
    const alpha = Number((color.match(/rgba\([^)]*,\s*([\d.]+)\)/) || [0, 1])[1]);
    assert(alpha >= 0.55, `waiting phase chips too dim (${color})`);
  });
});

await check('phone: the goal line keeps every fleet\'s score whole; a finished battle says how it was won and no one is acting', async () => {
  for (const width of [393, 320]) {
    for (const [mode, players] of [['king_of_hill', 2], ['pirate_killer', 4], ['carrier_elimination', 2], ['zombie', 2]]) {
      await withPage({ width, height: 852, touch: true }, async (page) => {
        const seats = players === 4 ? { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' } : { 1: 'host', 2: 'cpu' };
        await page.evaluate(([m, n, s]) => window.__nw.start({ opponentType: 'cpu', cpuDifficulty: 'easy', playerCount: n, localPlayerCount: n, seatModes: s, objectiveMode: m, zombiePlayers: m === 'zombie' ? [2] : [] }), [mode, players, seats]);
        await page.waitForTimeout(400);
        await page.evaluate(() => window.__nw.run(`(() => { const s = currentGameState; for (const k of ['hillPoints', 'piratePoints']) if (s[k]) { s[k][1] = 3; s[k][2] = 1; } renderGame(s); })()`));
        await page.waitForTimeout(200);
        const goal = await page.evaluate(() => {
          const button = document.querySelector('.pm-pb-goal');
          const score = button?.querySelector('.pm-goal-score');
          if (!button) return null;
          const box = button.getBoundingClientRect();
          const r = score?.getBoundingClientRect();
          return { text: score?.textContent.replace(/\s+/g, ' ').trim() || '', label: score?.getAttribute('aria-label') || '', inside: !r || (r.left >= box.left - 1 && r.right <= box.right + 1), clipped: score ? score.scrollWidth > score.clientWidth + 1 : false };
        });
        if (mode !== 'zombie') {
          assert(goal && goal.inside && !goal.clipped && goal.text, `${mode} ${width} px: the goal's score is cut or missing (${JSON.stringify(goal)})`);
          if (mode === 'king_of_hill') assert(/3 ?1 ?\/5/.test(goal.text) && /Black 3, Gray 1, first to 5/.test(goal.label), `hill score reads "${goal.text}" / "${goal.label}"`);
          if (mode === 'pirate_killer') assert(/\/10$/.test(goal.text) && goal.label.split(',').length === 5, `pirate score reads "${goal.text}" / "${goal.label}"`);
          if (mode === 'carrier_elimination') assert(goal.text === '1 left', `carrier goal reads "${goal.text}"`);
        }
        await page.evaluate((winner) => window.__nw.run(`(() => { const s = currentGameState; s.winner = ${winner}; renderGame(s); })()`), mode === 'zombie' ? 2 : 1);
        await page.waitForTimeout(300);
        const end = await page.evaluate(() => ({
          title: document.getElementById('winner-text')?.textContent || document.querySelector('#winner-box')?.innerText || '',
          detail: document.getElementById('winner-detail')?.textContent || '',
          lit: [...document.querySelectorAll('.phase-chip.current, .bank-card.active')].filter((el) => el.getClientRects().length).length,
        }));
        const reasons = { king_of_hill: /First to 5 points on the Hill/, pirate_killer: /First to 10 pirate kills/, carrier_elimination: /Sank every enemy aircraft carrier/, zombie: /infected or sunk/ };
        assert(reasons[mode].test(end.detail), `${mode}: the finished card should say how it was won (${end.detail})`);
        assert(!/\([^()]*\(/.test(end.title), `winner line has brackets inside brackets: ${end.title}`);
        assert(end.lit === 0, `${mode}: ${end.lit} player card(s) or phase chip(s) still lit on the finished board`);
      });
    }
  }
});

await check('phone: a mission briefing folds off the board; a finished mission offers Next mission or Retry, and Play again restarts the coach', () => withPage({ width: 393, height: 660, touch: true, query: '&premium=1' }, async (page) => {
  await page.evaluate(() => window.__nw.run(`(() => { document.querySelectorAll('.modal-shell.visible').forEach((m) => m.classList.remove('visible')); localStorage.removeItem('nw-briefed-missions'); startScenario('c1-shakedown', 'solo'); })()`));
  await page.waitForTimeout(600);
  // Tap a ship: the board rises for its card, and the briefing must still leave it clear.
  await page.evaluate(() => window.__nw.run(`(() => { const u = currentGameState.units.find((x) => x.owner === 1 && x.type === 'destroyer'); handleUnitClick(u); })()`)).catch(() => {});
  await page.waitForTimeout(600);
  const fold = await page.evaluate(() => {
    const coach = document.querySelector('.tutorial-coach');
    const board = document.getElementById('board-grid') || document.querySelector('.board-grid');
    return { cls: coach.className, mode: coach.dataset.mode, coachBottom: coach.getBoundingClientRect().bottom, boardTop: board.getBoundingClientRect().top, primary: getComputedStyle(coach.querySelector('[data-coach="brief"]')).backgroundImage };
  });
  assert(fold.mode === 'briefing' && /coach-compact/.test(fold.cls), `briefing should fold to the strip on a 393x660 phone (${JSON.stringify(fold)})`);
  assert(fold.coachBottom <= fold.boardTop + 1, `briefing covers the board: card ends at ${fold.coachBottom}, board starts at ${fold.boardTop}`);
  assert(/gradient/.test(fold.primary), 'Begin mission should be the amber key');
  const finish = (seat) => page.evaluate((s) => window.__nw.run(`(() => { currentGameState.winner = ${s}; renderGame(currentGameState); gameTrack.finished = true; finishGameTrack(currentGameState); })()`), seat);
  const keys = () => page.evaluate(() => ({
    report: [...document.querySelectorAll('.pm-end-report.visible .pm-end-actions button')].map((b) => ({ text: b.textContent.trim(), primary: b.classList.contains('pm-end-primary'), cut: b.scrollWidth > b.clientWidth + 1 })),
    board: [...document.querySelectorAll('#winner-box .winner-actions button')].filter((b) => !b.classList.contains('hidden')).map((b) => b.textContent.trim()),
  }));
  // Lost: Retry mission leads, and no Next mission.
  await finish(await page.evaluate(() => window.__nw.debug.cpu[0]));
  await page.waitForTimeout(400);
  let k = await keys();
  assert(k.report[0]?.text === 'Retry mission' && k.report[0].primary && !k.report.some((b) => b.text === 'Next mission'), `lost mission keys: ${JSON.stringify(k)}`);
  assert(k.board[0] === 'Retry mission' && !k.board.includes('Next mission'), `lost mission board keys: ${JSON.stringify(k.board)}`);
  await page.locator('.pm-end-report.visible [data-end="board"]').click();
  await page.locator('#winner-rematch-button').click();
  await page.waitForTimeout(500);
  assert(await page.evaluate(() => window.__nw.state.campaignMission === 'c1-shakedown' && !window.__nw.state.winner), 'Retry mission should start Shakedown Cruise again');
  // Won: Next mission leads, the three smaller keys stay whole.
  await finish(1);
  await page.waitForTimeout(400);
  k = await keys();
  assert(k.report[0]?.text === 'Next mission' && k.report[0].primary && k.report.every((b) => !b.cut), `won mission keys: ${JSON.stringify(k)}`);
  assert(k.board[0] === 'Next mission', `won mission board keys: ${JSON.stringify(k.board)}`);
  await page.locator('.pm-end-report.visible [data-end="next"]').click();
  await page.waitForTimeout(500);
  assert(await page.evaluate(() => window.__nw.state.campaignMission === 'c2-wolfpack'), 'Next mission should start Wolfpack');
  // The training game: Play again brings its coach back.
  await page.evaluate(() => window.__nw.run(`startScenario('tutorial', 'solo')`));
  await page.waitForTimeout(400);
  await finish(1);
  await page.waitForTimeout(400);
  await page.locator('.pm-end-report.visible [data-end="again"]').click();
  await page.waitForTimeout(500);
  const coach = await page.evaluate(() => ({ mode: document.querySelector('.tutorial-coach').dataset.mode, hidden: document.querySelector('.tutorial-coach').classList.contains('hidden'), title: document.querySelector('.tutorial-coach strong')?.textContent }));
  assert(coach.mode === 'tutorial' && !coach.hidden && coach.title === 'Select a ship', `Play again on the training game should restart its coach (${JSON.stringify(coach)})`);
}));

for (const height of [660, 852]) {
  await check(`phone 393x${height}: a mission briefing and the guided game's coach sit under the player cards, not over them`, () => withPage({ width: 393, height, touch: true, query: '&premium=1' }, async (page) => {
    for (const id of ['c1-shakedown', 'tutorial']) {
      await page.evaluate((m) => window.__nw.run(`(() => { document.querySelectorAll('.modal-shell.visible').forEach((m) => m.classList.remove('visible')); localStorage.removeItem('nw-briefed-missions'); startScenario('${m}', 'solo'); })()`), id);
      await page.waitForTimeout(900);
      const read = await page.evaluate(() => {
        const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
        const coach = document.querySelector('.tutorial-coach');
        return { mode: coach.dataset.mode, hidden: coach.classList.contains('hidden'), coach: box('.tutorial-coach'), bank: box('body[data-screen="game"] .bank-row'), board: box('#board-grid') };
      });
      assert(!read.hidden && /briefing|tutorial/.test(read.mode), `${id}: no coach (${JSON.stringify(read)})`);
      assert(read.coach.top >= read.bank.bottom, `${id}: the coach (top ${read.coach.top}) covers the player cards (bottom ${read.bank.bottom})`);
      assert(read.coach.bottom <= read.board.top + 1, `${id}: the coach (bottom ${read.coach.bottom}) covers the board (top ${read.board.top})`);
    }
  }));
}

await check('phone: a short battle\'s report says what didn\'t happen in one line, with no empty boxes', () => withPage({ width: 393, height: 660, touch: true, query: '&premium=1' }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__nw.run(`(() => { currentGameState.winner = 1; renderGame(currentGameState); gameTrack.finished = true; finishGameTrack(currentGameState); })()`));
  await page.waitForSelector('.pm-end-report.visible');
  await page.waitForTimeout(600);
  const read = await page.evaluate(() => {
    const card = document.querySelector('.pm-end-card');
    const table = card.querySelector('.pm-end-table').getBoundingClientRect();
    const actions = card.querySelector('.pm-end-actions').getBoundingClientRect();
    return {
      quiet: card.querySelector('.pm-end-quiet')?.textContent.trim(),
      boxes: card.querySelectorAll('.pm-end-highlights div, .pm-chart-empty').length,
      dash: [...card.querySelectorAll('strong')].some((el) => el.textContent.trim() === '—'),
      tableBottom: table.bottom, actionsTop: actions.top,
    };
  });
  assert(read.quiet === 'The battle was too short to chart, no unit scored a kill and there were no large clashes.', `quiet line: ${read.quiet}`);
  assert(read.boxes === 0 && !read.dash, `empty boxes still shown (${JSON.stringify(read)})`);
  assert(read.tableBottom <= read.actionsTop, `the fleet table is pushed under the keys (${JSON.stringify(read)})`);
  // One highlight that did happen keeps its box, alone and full width.
  const one = await page.evaluate(() => window.__nw.run(`(() => { const html = renderEndReportCard({ headline: 'Victory', players: [], history: [{ turn: 1, values: { 1: 3 } }, { turn: 2, values: { 1: 4 } }], mvp: { label: 'Destroyer', owner: 'Black', kills: 2 }, biggest: null }); const d = document.createElement('div'); d.innerHTML = html; return { boxes: d.querySelectorAll('.pm-end-highlights.single div').length, quiet: d.querySelector('.pm-end-quiet')?.textContent }; })()`));
  assert(one.boxes === 1 && one.quiet === 'There were no large clashes.', `one highlight: ${JSON.stringify(one)}`);
}));

await check('phone: the game log folds torpedo, missile, ram, mine, intercept and world-map battles into one card each', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const read = async (lines, world) => {
    await page.evaluate(([l, w]) => window.__nw.run(`(() => {
      const s = currentGameState;
      s.log = ${JSON.stringify(l)};
      s.turn = 2; s.activePlayer = 2; s.firstPlayer = 1;
      formattedLogEntries = [];
      openSettingsModal('log');
      renderLog(s, { force: true });
    })()`), [lines, world]);
    await page.waitForTimeout(200);
    return page.evaluate(() => [...document.querySelectorAll('#log-list > li.pm-log-entry')].map((li) => ({
      head: li.querySelector('.pm-log-text').firstChild.textContent.trim(),
      cat: li.className.match(/pm-log-(battle|move|build|capture|other)/)?.[1],
      details: [...li.querySelectorAll('.pm-log-details > *')].map((d) => d.textContent.trim()),
    })).reverse());
  };
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const cards = await read([
    'Player 1 plane moved from (2, 2) to (4, 4).',
    'Intercept: Player 2 cruiser fired at the incoming Player 1 plane and missed.',
    'Player 1 attacks Player 2 frigate with 1 die.',
    'Attack roll 1: hit (0.81).',
    'Player 1 plane attacked Player 2 frigate for 1 damage.',
    'Counterattack: none (attacker out of range).',
    'Player 1 plane moved from (4, 4) to (6, 6).',
    'Intercept: Player 2 cruiser shot down Player 1 f35 before it could strike.',
    'Player 1 fired a torpedo from submarine at Player 2 destroyer.',
    'Player 1 submarine torpedoed Player 2 destroyer for 2 damage.',
    'Player 2 destroyer was destroyed.',
    'Counterattack: defender destroyed.',
    'Player 1 fired an SM-6 from cruiser at Player 2 plane.',
    'SM-6 roll 1: hit (0.77).',
    'Player 1 cruiser hit Player 2 plane for 1 damage.',
    'Counterattack: none (stand-off weapon).',
    'Player 1 swcc rammed Player 2 frigate for 2 damage.',
    'Player 1 swcc was destroyed.',
    'Player 1 ended their turn.',
    'Player 2 destroyer moved from (5, 4) to (5, 5).',
    'A mine at (5, 5) exploded under Player 2 destroyer for 3 damage.',
  ]);
  const heads = cards.map((c) => c.head);
  assert(cards.length === 6 && cards.every((c) => c.cat === 'battle'), `one battle card per action: ${JSON.stringify(cards)}`);
  assert(/Super Hornet hit Gray's Frigate/.test(heads[0]) && /moved from C3 to E5/.test(cards[0].details[0]) && /missed/.test(cards[0].details[1])
    && /moved from E5 to G7/.test(cards[0].details.at(-1)), `move-strike-move card: ${JSON.stringify(cards[0])}`);
  assert(/^Intercept: .*shot down/.test(heads[1]), `shot-down card: ${heads[1]}`);
  assert(/torpedoed Gray's Destroyer for 2 damage/.test(heads[2]) && cards[2].details.length === 3, `torpedo card: ${JSON.stringify(cards[2])}`);
  assert(cards[3].details.includes('Black rolled a 0.77 for a hit.') && cards[3].details.includes('No return fire: a stand-off weapon.'), `SM-6 card: ${JSON.stringify(cards[3])}`);
  assert(/rammed/.test(heads[4]) && cards[4].details.length === 1, `ram card: ${JSON.stringify(cards[4])}`);
  assert(/^A mine at F6 exploded/.test(heads[5]) && /moved from F5 to F6/.test(cards[5].details[0]), `mine card: ${JSON.stringify(cards[5])}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log-sheet-kinds-393x660.png` });
  const world = await read([
    'Battle for Venezuela: Player 1 rolled 6-4-2, Player 2 rolled 5-3 (attacker lost 0, defender lost 2).',
    'Battle for Venezuela: Player 1 rolled 5, Player 2 rolled 2 (attacker lost 0, defender lost 1).',
    "Player 1's troops took Venezuela.",
    'Player 1 won the battle for Venezuela (lost 0, destroyed 3); 2 moved in.',
  ]);
  assert(world.length === 1 && /won the battle for Venezuela/.test(world[0].head)
    && world[0].details[0] === 'Round 1: Black 6-4-2 vs Gray 5-3. Gray lost 2.' && world[0].details.length === 3, `world battle card: ${JSON.stringify(world)}`);
  await page.locator('#pm-log-filters button[data-log-filter="capture"]').tap();
  assert(await page.evaluate(() => document.querySelectorAll('#log-list > li.pm-log-entry').length === 1), 'a battle that took land should show under Captures');
}));

await check('phone: pirate and zombie battles fold into one card each, the pirates roll their own dice', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const cards = await page.evaluate((lines) => window.__nw.run(`(() => {
    const s = currentGameState;
    s.log = ${JSON.stringify(lines)};
    s.turn = 2; s.activePlayer = 2; s.firstPlayer = 1;
    formattedLogEntries = [];
    openSettingsModal('log');
    renderLog(s, { force: true });
    window.__dividers = [...document.querySelectorAll('#log-list > li.pm-log-turn')].map((li) => li.textContent.trim());
    return [...document.querySelectorAll('#log-list > li.pm-log-entry')].map((li) => ({
      head: li.querySelector('.pm-log-text').firstChild.textContent.trim(),
      cat: li.className.match(/pm-log-(battle|move|build|capture|other)/)?.[1],
      details: [...li.querySelectorAll('.pm-log-details > *')].map((d) => ({ text: d.textContent.trim(), key: d.classList.contains('pm-log-key') || /key/.test(d.className) })),
    })).reverse();
  })()`), [
    'Player pirate pirate attacks Player 1 drone with 2 dice.',
    'Attack roll 1: miss (0.10).',
    'Attack roll 2: hit (0.64).',
    'Player pirate pirate attacked Player 1 drone for 1 damage.',
    'Player 1 drone was destroyed.',
    'Counterattack: defender destroyed.',
    'Player 1 attacks Player pirate pirate with 2 dice.',
    'Attack roll 1: hit (0.62).',
    'Player 1 submarine attacked Player pirate pirate for 1 damage.',
    'Player pirate pirate was destroyed.',
    'Player 1 destroyed a pirate ship and earned 1 Pirate Point (3/10).',
    'Counterattack: defender destroyed.',
    'Player pirate pirate attacks Player 1 stealth_bomber with 2 dice.',
    'Attack roll 1: hit (0.87).',
    'Player 1 stealth_bomber deployed flares and avoided destruction.',
    'Player pirate pirate attacked Player 1 stealth_bomber for 0 damage.',
    'Counterattack: none.',
    'Player 1 ended their turn.',
    'Player 2 gained 1 shipyard income.',
    'Player 2 attacks Player 1 amphibious with 1 die.',
    'Attack roll 1: hit (0.73).',
    'Player 2 submarine attacked Player 1 amphibious for 2 damage.',
    'Player 1 amphibious was destroyed.',
    "Player 1's Marine Squad was lost at sea when its transport sank.",
    'Counterattack: defender destroyed.',
    'Player 2 attacks Player 1 submarine with 2 dice.',
    'Attack roll 1: hit (0.87).',
    'Player 2 submarine infected Player 1 submarine.',
    'Counterattack: none.',
  ]);
  assert(cards.length === 5 && cards.every((c) => c.cat === 'battle'), `one battle card per attack: ${JSON.stringify(cards)}`);
  assert(/^The Pirate Raider hit Black's .+ for 1 damage\.$/.test(cards[0].head) && cards[0].details.some((d) => d.text === 'The pirates rolled a 0.64 for a hit.'),
    `pirate attack card: ${JSON.stringify(cards[0])}`);
  assert(/Pirate Point/.test(cards[1].details.map((d) => d.text).join(' ')), `pirate points join the kill: ${JSON.stringify(cards[1])}`);
  assert(/no damage/.test(cards[2].head) && cards[2].details.some((d) => /flares/.test(d.text)), `flares card: ${JSON.stringify(cards[2])}`);
  assert(cards[3].details.some((d) => /lost at sea/.test(d.text)), `marines lost at sea join the sinking: ${JSON.stringify(cards[3])}`);
  assert(/infected Black's Submarine\.$/.test(cards[4].head), `infection is the zombie card's headline: ${JSON.stringify(cards[4])}`);
  // The pirates' moves get their own divider; shipyard income sits on the fleet's divider, not a card.
  const dividers = await page.evaluate(() => window.__dividers);
  assert(JSON.stringify(dividers) === JSON.stringify(['Turn 2 · Gray+1 incomenow', 'Turn 2 · Black', 'Pirates']), `dividers: ${JSON.stringify(dividers)}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log-sheet-factions-393x852.png` });
  // A log holding only a phase line has nothing to show under All: no "Show all" key that leads nowhere.
  const quiet = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    s.log = ['Player 1 entered build phase.'];
    formattedLogEntries = [];
    renderLog(s, { force: true });
    const empty = document.querySelector('#log-list .pm-log-empty');
    return { text: empty?.textContent || '', key: Boolean(empty?.querySelector('[data-log-show-all]')) };
  })()`));
  assert(/The log is quiet/.test(quiet.text) && !quiet.key, `quiet log under All: ${JSON.stringify(quiet)}`);
}));

await check('phone: a saved mission picked up again keeps its coach and its Next mission key', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  const resume = async () => {
    const id = await page.evaluate(() => window.__nw.run(`(() => { flushLocalGameSave(); persistLocalGameNow(); return currentRoomId; })()`));
    await page.reload();
    await page.waitForFunction(() => Boolean(window.__nw));
    await page.waitForTimeout(500);
    await page.evaluate((room) => window.__nw.run(`(() => { document.querySelectorAll('.modal-shell.visible').forEach((m) => m.classList.remove('visible')); restoreLocalGame(${JSON.stringify(room)}); })()`), id);
    await page.waitForTimeout(500);
  };
  await page.evaluate(() => window.__nw.run(`(() => { document.querySelectorAll('.modal-shell.visible').forEach((m) => m.classList.remove('visible')); startScenario('tutorial', 'solo'); })()`));
  await page.waitForTimeout(500);
  await resume();
  const coach = await page.evaluate(() => ({ mode: document.querySelector('.tutorial-coach').dataset.mode, hidden: document.querySelector('.tutorial-coach').classList.contains('hidden') }));
  assert(coach.mode === 'tutorial' && !coach.hidden, `the training coach should come back on resume (${JSON.stringify(coach)})`);
  await page.evaluate(() => window.__nw.run(`(() => { document.querySelectorAll('.modal-shell.visible').forEach((m) => m.classList.remove('visible')); startScenario('c1-shakedown', 'solo'); })()`));
  await page.waitForTimeout(500);
  await resume();
  await page.evaluate(() => window.__nw.run(`(() => { currentGameState.winner = 1; renderGame(currentGameState); })()`));
  await page.waitForTimeout(400);
  const keys = await page.evaluate(() => [...document.querySelectorAll('#winner-box .winner-actions button')].filter((b) => !b.classList.contains('hidden')).map((b) => b.textContent.trim()));
  assert(keys[0] === 'Next mission', `resumed mission board keys: ${JSON.stringify(keys)}`);
}));

await check('phone: the battle camera leaves the zoom keys, dice tray, board fit and phase chips where they were; no ICE tags', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'arctic', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(700);
  const tags = await page.evaluate(() => [...document.querySelectorAll('.board-grid .marker-island')].map((m) => m.textContent.trim()));
  assert(!tags.includes('ICE'), `ice floes should carry no ICE tag (${JSON.stringify(tags)})`);
  const measure = () => page.evaluate(() => window.__nw.run(`(() => {
    syncZoomControls();
    diceTray.classList.remove('hidden');
    positionDiceTray();
    syncBoardFit();
    const box = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; };
    const chip = document.querySelector('.bank-slot.player-1 .phase-chip');
    const c = chip.getBoundingClientRect();
    const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
    const layout = getBoardLayoutRect();
    return { keys: box(document.querySelector('.pm-zoom-controls')), tray: box(diceTray), margin: boardGrid.style.marginTop,
      layout: [Math.round(layout.left), Math.round(layout.top), Math.round(layout.width)], chipOnTop: Boolean(hit && hit.closest('.bank-row')),
      shown: Math.round(boardGrid.getBoundingClientRect().width) };
  })()`));
  const before = await measure();
  // The camera's push-in, held at its closest: a scale on the board towards a corner square.
  await page.evaluate(() => window.__nw.run(`(() => {
    document.body.classList.add('killcam-on');
    window.__cam = boardGrid.animate([{ transform: 'scale(1)', transformOrigin: '30px 40px' }, { transform: 'scale(2)', transformOrigin: '30px 40px' }], { duration: 1000, fill: 'forwards' });
    window.__cam.pause();
    window.__cam.currentTime = 1000;
  })()`));
  await page.waitForTimeout(100);
  const during = await measure();
  assert(during.shown > before.shown * 1.8, `the test camera should scale the board (${before.shown} -> ${during.shown})`);
  assert(JSON.stringify(during.layout) === JSON.stringify(before.layout), `the board's laid-out box moved under the camera: ${JSON.stringify(before.layout)} -> ${JSON.stringify(during.layout)}`);
  assert(JSON.stringify(during.keys) === JSON.stringify(before.keys), `the zoom keys moved under the camera: ${JSON.stringify(before.keys)} -> ${JSON.stringify(during.keys)}`);
  assert(JSON.stringify(during.tray) === JSON.stringify(before.tray), `the dice tray moved under the camera: ${JSON.stringify(before.tray)} -> ${JSON.stringify(during.tray)}`);
  assert(during.margin === before.margin, `the board re-centred under the camera: ${before.margin} -> ${during.margin}`);
  assert(during.chipOnTop, 'the phase chips should stay over the zoomed board');
  await page.evaluate(() => window.__nw.run(`(() => { window.__cam.cancel(); document.body.classList.remove('killcam-on'); diceTray.classList.add('hidden'); })()`));
}));

await check('phone portrait: the attack card takes the action keys\' place, so the volley list shows its ships', async () => {
  for (const height of [852, 660]) {
    await withPage({ width: 393, height, touch: true }, async (page) => {
      const ids = await setupSkirmish(page, [
        [1, 'destroyer', 0, 3], [1, 'frigate', 1, 5], [1, 'battleship', -2, 5], [1, 'submarine', 2, 4], [2, 'amphibious', 0, 5],
      ]);
      await page.locator(`[data-unit-id="${ids[0]}"]`).first().tap({ force: true });
      await page.waitForTimeout(500);
      await page.locator(`[data-unit-id="${ids[4]}"]`).first().tap({ force: true });
      await page.waitForSelector('.combat-preview.cp-armed:not(.hidden)');
      await page.waitForTimeout(500);
      const read = () => page.evaluate(() => {
        const card = document.querySelector('.combat-preview').getBoundingClientRect();
        const actions = document.querySelector('.combat-preview .cp-actions').getBoundingClientRect();
        const rows = [...document.querySelectorAll('.combat-preview .cp-att')].map((row) => row.getBoundingClientRect());
        const keys = [...document.querySelectorAll('.actions-grid > button')].filter((key) => key.getClientRects().length);
        const clipped = [...document.querySelectorAll('.combat-preview .cp-att-name small')].filter((line) => line.scrollWidth > line.clientWidth + 1 || line.scrollHeight > line.parentElement.parentElement.clientHeight);
        const stats = document.querySelector('.combat-preview .cp-stats').getBoundingClientRect();
        return {
          rowsInView: rows.filter((row) => row.top >= card.top && row.bottom <= actions.top + 1).length,
          rowsOverlap: rows.some((row, index) => index && row.top < rows[index - 1].bottom - 1),
          keysShown: keys.filter((key) => getComputedStyle(key).visibility !== 'hidden').length,
          keyCount: keys.length,
          cardBottom: Math.round(card.bottom), height: window.innerHeight,
          board: Math.round(document.getElementById('board-grid').getBoundingClientRect().bottom), cardTop: Math.round(card.top),
          clipped: clipped.length, stats: Math.round(stats.height),
        };
      });
      const open = await read();
      assert(open.rowsInView >= (height >= 800 ? 3 : 2), `${height}: only ${open.rowsInView} volley row(s) above Cancel / Fire`);
      assert(!open.rowsOverlap && !open.clipped, `${height}: a volley row's line is cut off or runs into the next row`);
      assert(open.keyCount && open.keysShown === 0, `${height}: ${open.keysShown} action key(s) still showing under the card`);
      assert(open.cardBottom <= open.height && open.cardTop >= open.board - 1, `${height}: the card leaves the screen or covers the board: ${JSON.stringify(open)}`);
      assert(open.stats <= 60, `${height}: the odds boxes are ${open.stats}px tall`);
      await page.locator('.combat-preview .cp-cancel').tap();
      await page.waitForTimeout(400);
      const closed = await read().catch(() => null);
      const keysBack = await page.evaluate(() => [...document.querySelectorAll('.actions-grid > button')].filter((key) => key.getClientRects().length && getComputedStyle(key).visibility !== 'hidden').length);
      assert(keysBack > 0 && !(await page.locator('.combat-preview.cp-armed:not(.hidden)').count()), `${height}: the keys did not come back after Cancel (${keysBack}, ${JSON.stringify(closed)})`);
    });
  }
});

await check('phone portrait: the Undo tip steps aside at End Phase for the Build phase tip', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  await setupSkirmish(page, [[1, 'destroyer', 0, 1], [2, 'battleship', 0, 8]]);
  await page.evaluate(() => window.__nw.run(`(() => {
    premiumPrefs.tips = true;
    delete premiumProfile.tipsSeen.undo; delete premiumProfile.tipsSeen.build;
    tipQueue.length = 0; activeTipId = null; showNextTip();
    queueTip('undo');
  })()`));
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => document.querySelector('.pm-tip:not(.hidden) strong')?.textContent);
  assert(before === 'Changed your mind?', `the Undo tip did not show (${before})`);
  await page.locator('#end-turn-button').tap();
  await page.waitForFunction(() => window.__nw.state.phase === 'build', null, { timeout: 8000 });
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => [...document.querySelectorAll('.pm-tip:not(.hidden) strong')].map((el) => el.textContent));
  assert(!after.includes('Changed your mind?'), 'the Undo tip stayed up in the build phase');
  assert(after.includes('Build phase'), `the Build phase tip did not take its place: ${JSON.stringify(after)}`);
}));

await check('landscape phone: small screens keep the zoom keys, the More row and the report chart clear', async () => {
  for (const [width, height] of [[667, 375], [640, 360], [852, 393]]) {
    await withPage({ width, height, touch: true }, async (page) => {
      const label = `${width}x${height}`;
      await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
      await page.waitForTimeout(700);
      const fit = await page.evaluate(() => {
        const board = document.querySelector('.board-grid').getBoundingClientRect();
        const rail = document.querySelector('.actions-grid').getBoundingClientRect();
        const keys = [...document.querySelectorAll('.pm-zoom-controls button')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
        return { board: { left: board.left, right: board.right }, rail: rail.left, keys: keys.map((k) => ({ left: k.left, right: k.right })) };
      });
      assert(fit.keys.length && fit.keys.every((k) => k.left >= fit.board.right && k.right <= fit.rail), `${label}: zoom keys over the board or the rail: ${JSON.stringify(fit)}`);
      // More open on the computer's turn (Next hidden): Main menu, Rules and End Game share the
      // second row, every label whole.
      await page.locator('#more-actions-button').tap();
      await page.evaluate(() => window.__nw.run(`document.getElementById('next-ready-button').classList.add('hidden')`));
      await page.waitForTimeout(150);
      const more = await page.evaluate(() => {
        const keys = [...document.querySelectorAll('.actions-grid > button')].filter((b) => b.getClientRects().length);
        const top = (id) => Math.round(document.getElementById(id).getBoundingClientRect().top);
        return {
          cut: keys.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()),
          endPhase: top('end-turn-button'), menu: top('return-lobby-button'), rules: top('more-rules-button'), endGame: top('end-game-button'),
        };
      });
      assert(!more.cut.length, `${label}: More row labels cut off: ${more.cut.join(', ')}`);
      assert(more.menu > more.endPhase && more.menu === more.rules && more.rules === more.endGame, `${label}: Main menu left the second row: ${JSON.stringify(more)}`);
      // The report's strength chart: its box follows the drawing instead of a wide empty panel.
      const chart = await page.evaluate(() => window.__nw.run(`(() => {
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:0;top:0;width:560px;';
        host.innerHTML = renderStrengthChart({ world: false, players: [{ seat: 1, name: 'Black', color: '#222222' }], history: [{ turn: 1, values: { 1: 40 } }, { turn: 5, values: { 1: 20 } }] });
        document.body.appendChild(host);
        const r = host.querySelector('.pm-chart').getBoundingClientRect();
        host.remove();
        return { width: r.width, height: r.height };
      })()`));
      assert(Math.abs(chart.width / chart.height - 320 / 140) < 0.05, `${label}: the chart box doesn't follow its drawing: ${JSON.stringify(chart)}`);
    });
  }
});

await check('phone: a trimmed game log does not open with a stray "No return fire."', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const heads = await page.evaluate((lines) => window.__nw.run(`(() => {
    const s = currentGameState;
    s.log = ${JSON.stringify(lines)};
    s.logTrimmed = 200;
    formattedLogEntries = [];
    openSettingsModal('log');
    renderLog(s, { force: true });
    return [...document.querySelectorAll('#log-list > li.pm-log-entry')].map((li) => li.querySelector('.pm-log-text').firstChild.textContent.trim()).reverse();
  })()`), [
    'Attack roll 2: miss (0.31).',
    'Counterattack: none.',
    'Player 1 destroyer moved from (2, 3) to (2, 5).',
    'Player 1 attacks Player 2 frigate with 1 die.',
    'Attack roll 1: miss (0.20).',
    'Counterattack: none.',
  ]);
  assert(!/return fire|roll/i.test(heads[0] || ''), `the log opens with a stray line: ${JSON.stringify(heads)}`);
  assert(heads.length === 2, `expected the move and the attack only: ${JSON.stringify(heads)}`);
}));

await check('phone: the mission picker opens on the next mission, with real keys and readable locked chapters', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const read = await page.evaluate(() => {
    localStorage.setItem('nw-scenarios-complete', JSON.stringify(['tutorial', 'c1-shakedown', 'c2-wolfpack']));
    return window.__nw.run(`(() => {
      openScenarioModal();
      const list = document.getElementById('scenario-list');
      const lr = list.getBoundingClientRect();
      const next = list.querySelector('.scenario-card.scenario-next');
      const nr = next?.getBoundingClientRect();
      const locked = [...list.querySelectorAll('.scenario-card.scenario-locked')];
      const keys = [...list.querySelectorAll('.scenario-card:not(.scenario-locked) button[data-scenario-id]')].map((b) => b.getBoundingClientRect().height);
      return {
        next: next?.dataset.missionCard,
        nextInView: Boolean(nr) && nr.top >= lr.top - 1 && nr.top < lr.bottom - 120,
        lockedKeys: locked.reduce((n, card) => n + card.querySelectorAll('button').length, 0),
        lockNote: locked[0]?.querySelector('.scenario-lock-note')?.textContent || '',
        lockedOpacity: locked.map((card) => Number(getComputedStyle(card).opacity)),
        minKey: Math.min(...keys),
        facts: list.querySelectorAll('.scenario-card[data-mission-card="c3-storm-front"] .scenario-facts li').length,
        tile: (refreshMissionsTile(), document.querySelector('#lobby-screen .pm-missions-tile .pm-tile-state')?.textContent || ''),
      };
    })()`);
  });
  assert(read.next === 'c3-storm-front', `next mission: ${read.next}`);
  assert(read.nextInView, 'the picker does not open on the next mission');
  assert(read.lockedKeys === 0, `locked chapters show ${read.lockedKeys} dead keys`);
  assert(/Storm Front/.test(read.lockNote), `chapter 4 doesn't say what unlocks it: ${read.lockNote}`);
  assert(read.lockedOpacity.every((o) => o === 1), `locked cards are faded: ${read.lockedOpacity}`);
  assert(read.minKey >= 44, `mission keys only ${read.minKey} px tall`);
  assert(read.facts === 3, `Storm Front lists ${read.facts} facts`);
  assert(read.tile === '2 / 6', `the lobby's Training tile reads "${read.tile}"`);
}));

await check('phone: the profile shows campaign progress and keeps the battle history in view', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const read = await page.evaluate(() => {
    localStorage.setItem('nw-scenarios-complete', JSON.stringify(['tutorial', 'c1-shakedown', 'c2-wolfpack']));
    return window.__nw.run(`(() => {
      // A played profile (a brand-new one shows a single welcome line instead of stats and history).
      premiumProfile.games = 3;
      openProfile('career');
      const card = document.querySelector('.pm-profile-card');
      const body = card.querySelector('.pm-profile-body');
      const campaign = body.querySelector('.pm-campaign');
      const key = campaign?.querySelector('[data-profile-campaign]');
      const tabs = card.querySelector('.pm-profile-tabbar > .pm-rule-tabs');
      const tab = tabs.querySelector('button');
      const history = [...body.querySelectorAll('h3')].find((h) => /Recent battles/i.test(h.textContent));
      const out = {
        text: campaign?.textContent.replace(/\\s+/g, ' ') || '',
        key: key?.textContent || '',
        keyHeight: key?.getBoundingClientRect().height || 0,
        tabStrip: tabs.getBoundingClientRect().height - tab.getBoundingClientRect().height,
        historyTop: history?.getBoundingClientRect().top ?? 9999,
        bodyBottom: body.getBoundingClientRect().bottom,
        finale: CAMPAIGN_MISSIONS[CAMPAIGN_MISSIONS.length - 1].tag,
      };
      key?.click();
      out.pickerOpen = document.getElementById('scenario-modal')?.classList.contains('visible') || false;
      out.profileOpen = card.closest('.pm-profile').classList.contains('visible');
      return out;
    })()`);
  });
  assert(/2 \/ 6/.test(read.text) && /Storm Front/.test(read.text), `campaign progress reads "${read.text}"`);
  assert(read.key === 'Continue' && read.keyHeight >= 44, `campaign key "${read.key}" ${read.keyHeight} px`);
  assert(read.tabStrip <= 1, `a ${read.tabStrip} px strip hangs under the profile tabs`);
  assert(read.historyTop < read.bodyBottom - 20, `"Recent battles" starts at ${read.historyTop}, below the list's foot ${read.bodyBottom}`);
  assert(!/CPU/.test(read.finale), `the finale's tag still says "${read.finale}"`);
  assert(read.pickerOpen && !read.profileOpen, 'the campaign key does not open the mission picker');
}));

await check('phone: the profile\'s medals are compact rows, cosmetics three to a row, a new profile has no zero stats', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  const read = await page.evaluate(() => window.__nw.run(`(() => {
    const out = {};
    openProfile('career');
    const body = () => document.querySelector('.pm-profile-body');
    out.freshStats = body().querySelectorAll('.pm-stat-grid').length;
    out.freshEmpty = body().querySelector('.pm-career-empty')?.textContent || '';
    Object.assign(premiumProfile, { games: 7, wins: 4, kills: 31, xp: 640, medals: { first_blood: Date.now() - 5e8, hat_trick: Date.now() - 1e8 } });
    openProfile('career');
    out.playedStats = body().querySelectorAll('.pm-stat-grid div').length;
    openProfile('medals');
    const groups = [...body().querySelectorAll('.pm-medal-group')].map((h) => h.textContent.replace(/\\s+/g, ' ').trim());
    out.groups = groups;
    const rows = [...body().querySelectorAll('.pm-medal')];
    out.rows = rows.length;
    out.firstEarned = rows[0]?.textContent.includes('Hat Trick');
    out.tallest = Math.max(...rows.map((row) => row.getBoundingClientRect().height));
    out.inView = rows.filter((row) => row.getBoundingClientRect().bottom <= body().getBoundingClientRect().bottom).length;
    const veteran = rows.find((row) => /Veteran/.test(row.textContent));
    out.veteran = veteran?.textContent.replace(/\\s+/g, ' ') || '';
    out.veteranBar = veteran?.querySelector('.pm-medal-progress .pm-bar')?.getBoundingClientRect().width || 0;
    openProfile('style');
    const row = body().querySelector('.pm-cosmetic-row');
    out.perRow = new Set([...row.querySelectorAll('.pm-cosmetic')].map((key) => Math.round(key.getBoundingClientRect().top))).size;
    out.cosmetics = row.querySelectorAll('.pm-cosmetic').length;
    out.gunmetal = [...row.querySelectorAll('.pm-cosmetic')].find((key) => /Gunmetal/.test(key.textContent))?.textContent.replace(/\\s+/g, ' ') || '';
    closeProfile();
    return out;
  })()`));
  assert(read.freshStats === 0 && /first battle/i.test(read.freshEmpty), `a new profile shows ${read.freshStats} stat grids ("${read.freshEmpty}")`);
  assert(read.playedStats === 9, `a played profile shows ${read.playedStats} stats`);
  assert(read.groups[0] === 'Earned 2' && read.groups[1] === 'Still to earn 16', `medal groups read ${JSON.stringify(read.groups)}`);
  assert(read.rows === 18 && read.firstEarned, `${read.rows} medal rows, newest earned first: ${read.firstEarned}`);
  assert(read.tallest <= 90, `a medal row is ${read.tallest} px tall`);
  assert(read.inView >= 5, `only ${read.inView} medals in view at 393x660`);
  assert(/7 \/ 10 battles/.test(read.veteran) && /Unlocks Gunmetal theme/.test(read.veteran) && read.veteranBar > 40, `Veteran row reads "${read.veteran}" (bar ${read.veteranBar} px)`);
  assert(read.cosmetics === 6 && read.perRow === 2, `six board themes take ${read.perRow} rows`);
  assert(/7 \/ 10 battles/.test(read.gunmetal), `Gunmetal's lock reads "${read.gunmetal}"`);
}));

await check('phone: a new mission opens on its briefing without a second "New battle" banner', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => { localStorage.setItem('nw-pinch-hint', '1'); window.__nw.run(`startScenario('c1-shakedown', 'solo')`); });
  await page.waitForTimeout(500);
  const read = await page.evaluate(() => ({
    coach: Boolean(document.querySelector('.tutorial-coach:not(.hidden)')),
    toast: document.querySelector('#toast-banner.visible')?.textContent || '',
  }));
  assert(read.coach, 'the mission briefing shows');
  assert(!/New battle/.test(read.toast), `a "New battle" toast stacks under the briefing: "${read.toast}"`);
  // A plain battle still names itself.
  await page.evaluate(() => window.__nw.start({ weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
  await page.waitForTimeout(300);
  const plain = await page.evaluate(() => document.querySelector('#toast-banner')?.textContent || '');
  assert(/New battle/.test(plain), `a plain battle's toast reads "${plain}"`);
}));

await check('phone: shipyard upgrades are compact keys with a reason, and a header key jumps to them and back', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    s.players[1].bank = 6;
    s.islands.filter((i) => !i.isRocky && !i.isHarborTown).slice(0, 2).forEach((i) => { i.owner = 1; });
    s.phase = 'build';
    renderGame(s);
  })()`));
  await page.waitForTimeout(500);
  const read = () => page.evaluate(() => {
    const list = document.getElementById('build-structure-list');
    const keys = [...list.querySelectorAll('button')];
    const jump = document.getElementById('build-panel-jump');
    const body = document.getElementById('build-panel-body');
    return {
      headings: [...list.querySelectorAll('.build-group-heading')].map((h) => h.textContent),
      keys: keys.length,
      plain: keys.filter((k) => k.classList.contains('build-unit-key')).length,
      tallest: Math.max(...keys.map((k) => k.getBoundingClientRect().height)),
      caps: keys.filter((k) => getComputedStyle(k.querySelector('.build-key-name') || k).textTransform === 'uppercase').length,
      flares: keys.filter((k) => k.querySelector('.build-key-name')?.textContent === 'Flares').map((k) => k.innerText.replace(/\n/g, ' / ')),
      admiral: keys.find((k) => k.querySelector('.build-key-name')?.textContent === 'Admiral')?.innerText.replace(/\n/g, ' / ') || '',
      jump: jump.classList.contains('hidden') ? '' : jump.textContent,
      scroll: body.scrollTop,
      labelTop: document.getElementById('build-structure-label').getBoundingClientRect().top - body.getBoundingClientRect().top,
    };
  });
  const first = await read();
  assert(first.keys >= 6 && first.plain === first.keys, `${first.plain} of ${first.keys} upgrade keys use the compact key`);
  assert(first.headings.join('|') === 'Weapons and repairs|Island works', `headings: ${first.headings.join('|')}`);
  assert(first.tallest <= 110 && first.caps === 0, `an upgrade key is ${first.tallest} px tall; ${first.caps} in capitals`);
  assert(first.flares.length >= 2 && /killing hit/.test(first.flares[0]) && !/killing hit/.test(first.flares[1]), `flares keys: ${JSON.stringify(first.flares)}`);
  // One key per kind of aircraft ("F/A-18 Super Hornet ×3"), not one per plane numbered 1, 2, 3.
  assert(first.flares.some((text) => /Super Hornet ×3/.test(text)) && !first.flares.some((text) => /\s\d+( \/|$)/.test(text.replace(/^2 \/ /, ''))),
    `flares keys group alike aircraft: ${JSON.stringify(first.flares)}`);
  assert(/Need 3 more/.test(first.admiral), `the Admiral key says why it's greyed out: "${first.admiral}"`);
  assert(/^Upgrades \d+$/.test(first.jump), `header key reads "${first.jump}"`);
  await page.locator('#build-panel-jump').tap();
  await page.waitForFunction(() => document.getElementById('build-panel-jump').textContent === 'Units', null, { timeout: 3000 });
  const there = await read();
  assert(there.scroll > 300 && Math.abs(there.labelTop) < 40, `the jump left the upgrades label ${there.labelTop} px from the menu top`);
  await page.locator('#build-panel-jump').tap();
  await page.waitForFunction(() => document.getElementById('build-panel-body').scrollTop < 2 && /^Upgrades/.test(document.getElementById('build-panel-jump').textContent), null, { timeout: 3000 });
  await page.locator('#build-panel-toggle').tap();
  assert(!(await read()).jump, 'the jump key stays on a folded menu');
}));

await check('phone: the first turn callout stands alone over the phase banner (no banner or toast reading through it)', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => document.getElementById('play-local-login-button')?.click());
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById('start-game-button')?.click());
  await page.waitForFunction(() => document.getElementById('nw-turn-callout')?.classList.contains('is-showing'), null, { timeout: 4000 });
  await page.waitForTimeout(300);
  const during = await page.evaluate(() => ({
    over: document.getElementById('nw-turn-callout').classList.contains('over-banner'),
    banner: Number(getComputedStyle(document.getElementById('pm-phase-banner')).opacity),
    stack: Number(getComputedStyle(document.querySelector('.banner-stack')).opacity),
    toast: document.getElementById('toast-banner').classList.contains('visible'),
  }));
  assert(during.over, 'the callout is not over the phase banner');
  assert(during.banner === 0 && (!during.toast || during.stack === 0), `under the callout: banner ${during.banner}, toast ${during.toast} at ${during.stack}`);
  await page.waitForFunction(() => !document.getElementById('nw-turn-callout').classList.contains('is-showing'), null, { timeout: 4000 });
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.banner-stack.nw-live') || document.getElementById('pm-phase-banner')).opacity));
  assert(after === 1, `the banner or toast stays faded (${after}) after the callout`);
}));

await check('finished board: a win gets a short show on the board and a Winner chip; a loss is not cheered', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }));
  await page.waitForTimeout(800);
  const finish = (winner) => page.evaluate((w) => window.__nw.run(`(() => { stopVictoryCelebration(); const s = currentGameState; s.winner = ${w}; renderGame(s); })()`), winner);
  const read = () => page.evaluate(() => {
    const b = document.getElementById('board-grid').getBoundingClientRect();
    const bursts = [...document.querySelectorAll('.victory-firework')].map((e) => e.getBoundingClientRect());
    return {
      bursts: bursts.length,
      outside: bursts.filter((r) => r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1).length,
      hooyah: document.querySelectorAll('.victory-unit-hooyah').length,
      chips: [1, 2].map((n) => [...document.querySelectorAll(`.bank-slot.player-${n} .bank-phase-row .phase-chip`)].filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.textContent).join('+')),
    };
  });
  await finish(2);
  await page.waitForTimeout(900);
  const lost = await read();
  assert(lost.bursts === 0 && lost.hooyah === 0, `the computer's win over the player was cheered: ${JSON.stringify(lost)}`);
  assert(lost.chips[0] === '' && lost.chips[1] === 'Winner', `cards after a loss: ${JSON.stringify(lost.chips)}`);
  await page.evaluate(() => window.__nw.run(`(() => { currentGameState.winner = null; renderGame(currentGameState); })()`));
  await finish(1);
  await page.waitForTimeout(900);
  const won = await read();
  assert(won.bursts > 0 && won.outside === 0, `fireworks on a win: ${JSON.stringify(won)}`);
  assert(won.chips[0] === 'Winner' && won.chips[1] === '', `cards after a win: ${JSON.stringify(won.chips)}`);
  await page.waitForTimeout(6500);
  const later = await read();
  assert(later.bursts === 0, `fireworks still going ${7.4} s after the win (${later.bursts})`);
}));

await check('phone: player cards say their number is materials; four fleets on a 320 px phone use the short form', async () => {
  for (const [width, fleets] of [[393, 2], [393, 4], [320, 4]]) {
    await withPage({ width, height: 660, touch: true }, async (page) => {
      const seats = fleets === 2 ? { 1: 'host', 2: 'cpu' } : { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' };
      await page.evaluate(([n, seatModes]) => window.__nw.start({ opponentType: 'cpu', playerCount: n, localPlayerCount: n, seatModes }), [fleets, seats]);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.__nw.run('currentGameState.players[1].bank = 30; renderGame(currentGameState)'));
      const cards = await page.evaluate(() => [...document.querySelectorAll('[id$="-bank-label"]')].filter((label) => label.offsetParent).map((label) => {
        const card = label.closest('.bank-card').getBoundingClientRect();
        const unit = [...label.querySelectorAll('.bank-unit-long, .bank-unit-short')].find((span) => span.getBoundingClientRect().width > 1);
        return { text: label.textContent, unit: unit?.textContent.trim() || '', overflow: unit ? Math.round(unit.getBoundingClientRect().right - card.right) : 99 };
      }));
      assert(cards.length === fleets, `${width}px ${fleets} fleets: ${cards.length} cards`);
      const want = width < 380 && fleets > 2 ? 'mat' : 'materials';
      cards.forEach((card) => {
        assert(card.text.includes('materials'), `${width}px: the label no longer reads "materials" to VoiceOver: ${card.text}`);
        assert(card.unit === want && card.overflow <= -2, `${width}px ${fleets} fleets: ${JSON.stringify(card)} (want "${want}" inside the card)`);
      });
    });
  }
});

await check('wave modes: the enemy waves\' card counts their units, not a bank they never spend; the goal line fits', async () => {
  for (const mode of ['gauntlet', 'harbor_town']) {
    await withPage({ width: 393, height: 852, touch: true }, async (page) => {
      await page.evaluate((objectiveMode) => window.__nw.start({ objectiveMode, cpuDifficulty: 'hard' }), mode);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.__nw.run('currentGameState.players[1].bank = 1; currentGameState.players[2].bank = 93; renderGame(currentGameState)'));
      const info = await page.evaluate(() => {
        const s = window.__nw.state;
        const enemy = s.gauntletEnemyPlayers[0];
        const count = s.units.filter((u) => u.owner === enemy && u.hp > 0 && !['flag_bridge', 'dock', 'tower', 'mine', 'iceberg'].includes(u.type)).length;
        const label = (n) => document.getElementById(`player${n}-bank-label`);
        const build = (n) => document.getElementById(`player${n}-build-phase`);
        const goal = document.querySelector('.pm-pb-goal');
        const text = goal?.querySelector('.pm-goal-text');
        return { count, own: label(1).textContent.trim(), enemy: label(enemy).textContent.trim(),
          ownBuild: Boolean(build(1)?.offsetParent), enemyBuild: Boolean(build(enemy)?.offsetParent),
          title: goal?.textContent || '', cut: text ? text.scrollWidth - text.clientWidth : 99,
          badge: goal?.querySelector('.pm-goal-score')?.textContent || '' };
      });
      assert(info.own.startsWith('1 material') && !info.own.includes('materials'), `${mode}: one material reads "${info.own}"`);
      assert(info.count > 0 && info.enemy.startsWith(`${info.count} unit`) && info.enemy.includes('left') && !info.enemy.includes('93'), `${mode}: the waves' card reads "${info.enemy}" (want ${info.count} units left)`);
      assert(info.ownBuild && !info.enemyBuild, `${mode}: build lights ${JSON.stringify(info)}`);
      assert(info.cut <= 1, `${mode}: goal line cut off by ${info.cut}px: "${info.title}"`);
      if (mode === 'gauntlet') assert(info.badge === `${info.count} left`, `gauntlet: the count beside the round reads "${info.badge}"`);
    });
  }
});

await check('living ocean: visible aircraft orbit in groups of up to four and keep team paint in transit', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const units = [1,2,3,4,5].flatMap(n=>Array.from({length:n},()=>[3,'plane',0,n+1]));
  await setupSkirmish(page,[...units,[4,'carrier',2,6]]);
  await page.waitForSelector('#board-grid .cic-weather canvas');
  await page.waitForSelector('#board-grid canvas.cic-seabed');
  await page.waitForTimeout(250);
  const counts=await page.evaluate(()=>Array.from(document.querySelectorAll('.tile:has(.unit-type-plane)'),tile=>{
    const planes=Array.from(tile.querySelectorAll('.unit-type-plane'));
    return planes.filter(icon=>[...icon.getAnimations(),...icon.parentElement.getAnimations()]
      .some(animation=>animation.effect.getTiming().iterations===Infinity)).length;
  }));
  assert(counts.join(',')==='1,2,3,4,0', 'orbit counts '+counts);
  const paint=await page.evaluate(()=>{
    window.__nw.run("triggerUnitTravelAnimations([{unitId:'flight',unitType:'plane',owner:3,path:[[5,2],[4,2]]},{unitId:'hull',unitType:'carrier',owner:4,path:[[7,6],[7,7]]}])");
    return ['.team-green.unit-type-plane','.team-red.unit-type-carrier'].map(selector=>
      ['.tile ','.travel-body '].map(parent=>getComputedStyle(document.querySelector(parent+selector)).filter));
  });
  for (const [idle,moving] of paint) assert(idle.includes('hue-rotate') && moving===idle,'travel paint '+moving);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('.cic-weather',{state:'detached'});
  assert(await page.locator('.cic-seabed').isVisible(),'reduced motion hid the static relief');
}));

await check('arctic: frozen islands are drawn as ice floes in the water, not flat white squares', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'arctic', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(500);
  await page.waitForSelector('canvas.cic-seabed');
  const tiles = await page.evaluate(() => {
    const canvas=document.querySelector('canvas.cic-seabed');
    const raster=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const step=canvas.width/window.__nw.state.grid.length;
    return [...document.querySelectorAll('.tile.frozen-island')].map(tile=>{
      const style=getComputedStyle(tile);
      const x=(Number(tile.dataset.tileCol)+.5)*step, y=(Number(tile.dataset.tileRow)+.5)*step;
      let bright=0,shade=0;
      for (let dx=-12;dx<12;dx++) for(let dy=-12;dy<12;dy++) {
        const blue=raster[4*(Math.floor(y+dy)*canvas.width+Math.floor(x+dx))+2];
        if (blue>160) bright++;
        if (blue<245) shade++;
      }
      return {bright,shade,color:style.backgroundColor,border:style.borderTopWidth};
    });
  });
  assert(tiles.length > 0, 'no frozen islands on the Arctic map');
  tiles.forEach(tile=>assert(tile.bright && tile.shade && tile.color==='rgba(0, 0, 0, 0)' && tile.border==='0px', 'frozen island '+JSON.stringify(tile)));
  // A tap on one (nothing selected) says what it is, instead of doing nothing.
  const empty = await page.evaluate(() => window.__nw.run(`(() => {
    const island = currentGameState.islands.find((entry) => entry.isFrozen && !isArcticHillIsland(currentGameState, entry)
      && !currentGameState.units.some((unit) => unit.row === entry.row && unit.col === entry.col));
    return island ? [island.row, island.col] : null;
  })()`));
  assert(empty, 'no empty frozen island to tap');
  await page.locator(`.tile[data-tile-row="${empty[0]}"][data-tile-col="${empty[1]}"]`).tap();
  await page.waitForTimeout(300);
  const toast = await page.locator('#toast-banner').textContent();
  assert(/Frozen field/.test(toast || ''), `tapping a frozen field: toast "${toast}"`);
}));

await check('turn 1: the opening stack glows until a unit is picked; the lobby draws Arctic ice as slabs', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ opponentType: 'cpu' }, {}));
  await page.waitForTimeout(600);
  const start = await page.evaluate(() => {
    const own = window.__nw.state.units.find((unit) => unit.owner === 1 && !unit.dockedOnCarrierId && !unit.transportedByUnitId);
    const lit = [...document.querySelectorAll('.tile.fleet-start')];
    return { own: [own.row, own.col], lit: lit.map((tile) => [Number(tile.dataset.tileRow), Number(tile.dataset.tileCol)]), pulse: lit.every((tile) => tile.querySelector(':scope > .tile-pulse')) };
  });
  assert(start.lit.length === 1 && start.lit[0].join() === start.own.join() && start.pulse, `opening stack ring: ${JSON.stringify(start)}`);
  await page.locator(`.tile[data-tile-row="${start.own[0]}"][data-tile-col="${start.own[1]}"]`).tap();
  await page.waitForTimeout(300);
  await page.locator('#stack-picker-modal.visible .picker-unit-button').first().tap();
  await page.waitForTimeout(300);
  const picked = await page.evaluate(() => document.querySelectorAll('.tile.fleet-start').length);
  assert(picked === 0, `ring still shown with a unit picked: ${picked}`);
  // The tip that names it (tips are quiet under test; check its wording is there).
  const tip = await page.evaluate(() => window.__nw.run('FIRST_TIPS.fleet && FIRST_TIPS.fleet.text'));
  assert(/glowing/.test(tip || ''), `fleet tip: ${tip}`);
  // Lobby art: frozen fields are grey-blue slabs, not the near-white of the icebergs.
  const ice = await page.evaluate(() => window.__nw.run(`(() => {
    const state = buildPreviewState('arctic');
    const canvas = renderFlatBoard('arctic', 300);
    const ctx = canvas.getContext('2d');
    const size = state.grid.length;
    const field = state.islands.find((island) => island.isFrozen && !state.units.some((unit) => unit.row === island.row && unit.col === island.col));
    if (!field) return null;
    const cell = 300 / size;
    const [r, g, b] = ctx.getImageData(Math.round((field.col + 0.8) * cell), Math.round((field.row + 0.25) * cell), 1, 1).data;
    return [r, g, b];
  })()`));
  assert(ice && ice[0] < 225 && ice[2] > ice[0], `lobby frozen field colour: ${JSON.stringify(ice)}`);
}));

await check('move squares: red danger counts sit clear of unit and marker tags, a tip explains them; the unit card leads with its status', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const result = await page.evaluate(() => window.__nw.run(`(() => {
    const state = currentGameState;
    const mine = state.units.filter((unit) => unit.owner === 1 && !unit.dockedOnCarrierId && !unit.transportedByUnitId);
    const ship = mine.find((unit) => unit.type === 'destroyer') || mine.find((unit) => unit.type === 'carrier');
    // Bring the enemy fleet within reach so the move squares carry counts.
    state.units.filter((unit) => unit.owner === 2 && !unit.dockedOnCarrierId && !unit.transportedByUnitId).forEach((unit) => {
      unit.row = Math.min(state.grid.length - 1, ship.row + 3); unit.col = ship.col;
    });
    // And a ship of ours on a square it can move to, so a count shares a square with a tag.
    const other = mine.find((unit) => unit !== ship && !unit.isAircraft && unit.type !== 'dock');
    if (other) { other.row = ship.row + (ship.row + 1 < state.grid.length ? 1 : -1); other.col = ship.col; }
    ship.damageDealt = 2;
    handleUnitClick(ship);
    renderGame(state);
    const overlaps = [];
    const badges = [...boardGrid.querySelectorAll('.danger-badge')];
    badges.forEach((badge) => {
      const b = badge.getBoundingClientRect();
      badge.parentElement.querySelectorAll('.unit-chip-meta, .unit-chip-meta-mini, .tile-markers .marker, .tile-top strong').forEach((tag) => {
        const t = tag.getBoundingClientRect();
        if (!t.width || getComputedStyle(tag).display === 'none' || getComputedStyle(tag).visibility === 'hidden') return;
        const x = Math.min(b.right, t.right) - Math.max(b.left, t.left);
        const y = Math.min(b.bottom, t.bottom) - Math.max(b.top, t.top);
        if (x > 2 && y > 2) overlaps.push(tag.className + ':' + tag.textContent.trim());
      });
    });
    const line = document.querySelector('.unit-sheet-summary .sheet-name > span')?.textContent || '';
    const shared = badges.filter((badge) => badge.parentElement.querySelector('.unit-chip-meta, .unit-chip-meta-mini')).length;
    return { badges: badges.length, shared, overlaps, fits: doesTipFit('danger', state), tip: FIRST_TIPS.danger && FIRST_TIPS.danger.text, line };
  })()`));
  assert(result.badges > 0, `no danger counts with the enemy in reach: ${JSON.stringify(result)}`);
  assert(result.shared > 0, `no count on a square with our units: ${JSON.stringify(result)}`);
  assert(!result.overlaps.length, `danger counts cover tags: ${result.overlaps.slice(0, 5).join(', ')}`);
  assert(result.fits && /enemy units that could hit you.*hold/.test(result.tip || ''), `danger tip: ${JSON.stringify(result)}`);
  assert(/^(Ready|Move|Moved|Landed)/.test(result.line) && /2 dmg dealt$/.test(result.line) && !result.line.includes('★'), `unit card line: "${result.line}"`);
}));

await check('move squares: holding a red number lights the enemies behind it and names them, without moving the ship', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const setup = await page.evaluate(() => window.__nw.run(`(() => {
    const state = currentGameState;
    const mine = state.units.filter((unit) => unit.owner === 1 && !unit.dockedOnCarrierId && !unit.transportedByUnitId);
    const ship = mine.find((unit) => unit.type === 'destroyer') || mine.find((unit) => unit.type === 'carrier');
    state.units.filter((unit) => unit.owner === 2 && !unit.dockedOnCarrierId && !unit.transportedByUnitId).forEach((unit) => {
      unit.row = Math.min(state.grid.length - 1, ship.row + 3); unit.col = ship.col;
    });
    handleUnitClick(ship);
    renderGame(state);
    const tile = [...boardGrid.querySelectorAll('.tile.move-danger')].find((t) => !t.querySelector('[data-unit-id]'));
    if (!tile) return null;
    const r = tile.getBoundingClientRect();
    return { id: ship.id, row: ship.row, col: ship.col, x: r.left + r.width / 2, y: r.top + r.height / 2, count: Number(tile.querySelector('.danger-badge').textContent) };
  })()`));
  assert(setup, 'no free danger square to hold');
  const press = (type) => page.evaluate(({ type, x, y }) => {
    const target = document.elementFromPoint(x, y);
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
    if (type === 'pointerup') target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  }, { type, x: setup.x, y: setup.y });
  await press('pointerdown');
  await page.waitForTimeout(600);
  await press('pointerup');
  await page.waitForTimeout(150);
  const after = await page.evaluate((id) => {
    const unit = window.__nw.state.units.find((u) => u.id === id);
    return { row: unit.row, col: unit.col, lit: new Set([...document.querySelectorAll('.board-grid .threat-source')].map((el) => el.dataset.unitId)).size,
      toast: document.querySelector('#toast-banner, .toast-banner')?.textContent || '' };
  }, setup.id);
  assert(after.row === setup.row && after.col === setup.col, `holding moved the ship: ${JSON.stringify({ setup, after })}`);
  assert(after.lit > 0 && after.lit <= setup.count, `enemies lit: ${after.lit} for a count of ${setup.count}`);
  assert(new RegExp(`^${setup.count} enem(y|ies) could hit you at [A-Z]+\\d+ next turn: .+\\.`).test(after.toast.trim()), `toast: "${after.toast}"`);
}));

await check('Arctic Pass: frozen fields side by side join into one sheet of ice', () => withPage({ width: 393, height: 852, touch: true }, async (page) => {
  const result = await page.evaluate(() => {
    for (let attempt = 0; attempt < 8; attempt++) {
      window.__nw.start({ boardLayoutMode: 'arctic', seatModes: { 1: 'host', 2: 'host' } }, {});
      const out = window.__nw.run(`(() => {
        const state = currentGameState;
        const frozen = new Set([...boardGrid.querySelectorAll('.tile.frozen-island')].map((t) => t.dataset.tileRow + ',' + t.dataset.tileCol));
        const wrong = [];
        let joins = 0;
        boardGrid.querySelectorAll('.tile.frozen-island').forEach((tile) => {
          const r = Number(tile.dataset.tileRow), c = Number(tile.dataset.tileCol);
          [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]].forEach(([edge, dr, dc]) => {
            const want = frozen.has((r + dr) + ',' + (c + dc));
            if (want !== tile.classList.contains('ice-join-' + edge)) wrong.push(r + ',' + c + edge);
            if (want) {
              joins++;
              const layers = (getComputedStyle(tile).backgroundImage.match(/url\\(/g) || []).length;
              if (!boardGrid.querySelector('.cic-seabed') && layers < 2) wrong.push(r + ',' + c + edge + ':no strip');
            }
          });
        });
        return { joins, wrong, frozen: frozen.size };
      })()`);
      if (out.joins) return out;
    }
    return null;
  });
  assert(result, 'no two frozen fields side by side in 8 Arctic layouts');
  await page.waitForSelector('canvas.cic-seabed');
  const seams=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas.cic-seabed');
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const step=canvas.width/window.__nw.state.grid.length;
    return [...document.querySelectorAll('.frozen-island:is(.ice-join-e,.ice-join-s)')].every(tile=>{
      const x=Number(tile.dataset.tileCol),y=Number(tile.dataset.tileRow);
      return [[1,.5,'e'],[.5,1,'s']].every(([dx,dy,edge])=>!tile.classList.contains('ice-join-'+edge) ||
        pixels[4*(Math.floor((y+dy)*step)*canvas.width+Math.floor((x+dx)*step))+2]>105);
    });
  });
  assert(seams,'water cuts through the middle of an ice join');
  assert(!result.wrong.length, `ice joins: ${result.wrong.join(' ')}`);
}));

await check('pass & play: a cover hides the board until the next player starts their turn; zoom keys stay on screen', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  const shown = () => page.evaluate(() => document.querySelector('.pm-handoff')?.classList.contains('visible'));
  await page.evaluate(() => { window.__nw.run(`premiumPrefs.tips = false; premiumPrefs.briefing = false; premiumPrefs.autoAdvance = true;`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'host' } }); });
  await page.waitForTimeout(500);
  assert(!(await shown()), 'cover showed for the first player of a new game');
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => window.__nw.state.activePlayer) === 2, 'turn did not pass to Gray');
  assert(await shown(), 'no cover when Gray\'s turn started');
  const cover = await page.evaluate(() => {
    const shell = document.querySelector('.pm-handoff');
    const r = shell.getBoundingClientRect();
    const key = shell.querySelector('[data-handoff="go"]').getBoundingClientRect();
    return { full: r.left <= 0 && r.top <= 0 && r.right >= innerWidth && r.bottom >= innerHeight, bg: getComputedStyle(shell).backgroundColor,
      title: shell.querySelector('h2').textContent, key: shell.querySelector('[data-handoff="go"]').textContent,
      keyInView: key.top >= 0 && key.bottom <= innerHeight && key.height >= 44, top: document.elementFromPoint(innerWidth / 2, 300)?.closest('.pm-handoff') !== null,
      boardInert: Boolean(document.querySelector('.board-grid')?.closest('[inert]')) };
  });
  assert(cover.full && cover.top, 'cover does not fill the screen over the board');
  assert(/rgb\(10, 18, 25\)/.test(cover.bg) || cover.bg === 'rgba(0, 0, 0, 0)', `cover background ${cover.bg}`);
  assert(/Pass to Gray/i.test(cover.title) && /Start Gray's turn/i.test(cover.key), `cover reads "${cover.title}" / "${cover.key}"`);
  assert(cover.keyInView, 'Start key not a full tap target in view');
  assert(cover.boardInert, 'board behind the cover is still reachable');
  // A tap beside the card and Escape leave it up; auto-advance waits.
  await page.mouse.click(10, 10);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2300);
  assert(await shown(), 'cover closed without its key');
  assert(await page.evaluate(() => window.__nw.state.activePlayer === 2 && window.__nw.state.phase === 'action'), 'the turn moved on behind the cover');
  await page.locator('[data-handoff="go"]').tap();
  await page.waitForTimeout(400);
  assert(!(await shown()), 'Start key did not lift the cover');
  const keys = await page.evaluate(() => { const r = document.querySelector('.pm-zoom-controls').getBoundingClientRect(); return { left: r.left, right: r.right, w: r.width }; });
  assert(keys.w > 0 && keys.left >= 0 && keys.right <= 393, `zoom keys off screen after the cover: ${JSON.stringify(keys)}`);
  // Clear weather with the Settings switch off: no cover.
  await page.evaluate(() => { window.__nw.run(`setPremiumPref('handoff', false)`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(300);
  assert(!(await shown()), 'cover showed in clear weather with the switch off');
  // Against the computer there is no one to pass to.
  await page.evaluate(() => { window.__nw.run(`setPremiumPref('handoff', true)`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(1500);
  assert(!(await shown()), 'cover showed in a game against the computer');
}));

await check('picking a battle up again: a fogged pass & play game reopens behind a cover; a game\'s toasts leave with it; online battles name their map', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  const shown = () => page.evaluate(() => document.querySelector('.pm-handoff')?.classList.contains('visible'));
  await page.evaluate(() => { window.__nw.run(`premiumPrefs.tips = false; premiumPrefs.briefing = false;`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'host' } }); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(300);
  await page.locator('[data-handoff="go"]').tap();
  const id = await page.evaluate(() => window.__nw.run('persistLocalGameNow(), currentRoomId'));
  // A toast raised in the game, then the player leaves for the lobby: it goes with the game.
  await page.evaluate(() => window.__nw.run(`showToast('Game toast for the test.')`));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__nw.run(`showScreen('lobby')`));
  await page.waitForTimeout(100);
  assert(!(await page.evaluate(() => window.__nw.run(`toastBanner.classList.contains('visible')`))), 'a game toast stayed up over the lobby');
  // One raised as the player leaves stays to be read.
  await page.evaluate(() => window.__nw.run(`showScreen('game'); showToast('Leaving toast.'); showScreen('lobby')`));
  assert(await page.evaluate(() => window.__nw.run(`toastBanner.classList.contains('visible') && /Leaving toast/.test(toastBanner.textContent)`)), 'a toast raised on the way out was dropped');
  await page.evaluate(() => window.__nw.run('hideToast()'));
  // Reopened: Gray's turn, in fog, so the board is covered until Gray starts it.
  await page.evaluate((room) => window.__nw.run(`restoreLocalGame(${JSON.stringify(room)})`), id);
  await page.waitForTimeout(400);
  assert(await shown(), 'reopened fogged pass & play game showed Gray\'s view without a cover');
  const text = await page.evaluate(() => ({ title: document.querySelector('#pm-handoff-title').textContent, key: document.querySelector('[data-handoff="go"]').textContent }));
  assert(/Gray's turn/i.test(text.title) && /Start Gray's turn/i.test(text.key), `resume cover reads ${JSON.stringify(text)}`);
  await page.locator('[data-handoff="go"]').tap();
  await page.waitForTimeout(200);
  assert(!(await shown()), 'Start key did not lift the resume cover');
  // Clear weather: nothing to hide, the game just opens.
  await page.evaluate(() => { window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }); window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('[data-handoff="go"]')?.click());
  const clearId = await page.evaluate(() => window.__nw.run('persistLocalGameNow(), currentRoomId'));
  await page.evaluate((room) => window.__nw.run(`showScreen('lobby'); restoreLocalGame(${JSON.stringify(room)})`), clearId);
  await page.waitForTimeout(300);
  assert(!(await shown()), 'a clear-weather game reopened behind a cover');
  // An online room's state carries its setup, so its battle names the map in the history.
  const map = await page.evaluate(() => window.__nw.run(`(() => { const was = isLocalMode; isLocalMode = () => false;
    try { return describeReportMap({ ...currentGameState, campaignMission: null, objectiveMode: 'carrier_elimination', setupSettings: { boardLayoutMode: 'open_ocean' } }); } finally { isLocalMode = was; } })()`));
  assert(/open ocean/i.test(map), `online battle's map reads "${map}"`);
}));

await check('fog: the log hides other fleets\' moves; pass & play keeps the last player\'s view during a computer turn', () => withPage({ width: 393, height: 852, touch: true, query: '&premium=1' }, async (page) => {
  const playTurns = async (turns) => {
    for (let t = 0; t < turns; t += 1) {
      await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
      await page.waitForFunction(() => window.__nw.state.activePlayer === 1 || window.__nw.state.winner, null, { timeout: 90000 });
      await page.waitForTimeout(200);
    }
  };
  const readLog = () => page.evaluate(() => {
    window.__nw.run(`openSettingsModal('log')`);
    return [...document.querySelectorAll('.pm-log-entry')].map((item) => ({ text: item.textContent, jump: item.classList.contains('pm-log-jump') }));
  });
  await page.evaluate(() => { window.__nw.run(`premiumPrefs.tips = false; premiumPrefs.briefing = false; premiumPrefs.quickCpu = true;`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' }, cpuDifficulty: 'hard' }); });
  await playTurns(2);
  const fogged = await readLog();
  assert(fogged.some((item) => /Hidden by the fog: Gray took \d+ actions? out of sight/.test(item.text)), 'no "Hidden by the fog" line for Gray\'s turn');
  const leaks = fogged.filter((item) => /Gray/.test(item.text) && !/Black/.test(item.text) && !/Hidden by the fog/.test(item.text));
  assert(!leaks.length, `log shows Gray's hidden actions in fog: ${leaks.map((item) => item.text).join(' | ')}`);
  assert(!fogged.some((item) => item.jump && /Hidden by the fog/.test(item.text)), 'a fogged line has a View key');
  // Clear weather: nothing hidden.
  await page.evaluate(() => { window.__nw.run(`closeSettingsModal()`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' }, cpuDifficulty: 'hard' }); });
  await playTurns(1);
  const clear = await readLog();
  assert(clear.some((item) => /^\W*Gray's .+ moved from/.test(item.text)) && !clear.some((item) => /Hidden by the fog/.test(item.text)), 'clear weather log lost Gray\'s moves');
  // Pass & play with a computer after Gray: the board keeps Gray's view while the computer plays.
  await page.evaluate(() => { window.__nw.run(`closeSettingsModal()`); window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', localPlayerCount: 3, seatModes: { 1: 'host', 2: 'host', 3: 'cpu' } }); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(300);
  await page.locator('[data-handoff="go"]').tap();
  await page.evaluate(() => { window.__nw.endHumanTurn(); window.__nw.endHumanTurn(); });
  await page.waitForTimeout(200);
  const during = await page.evaluate(() => window.__nw.run(`({ active: currentGameState.activePlayer, sight: getVisibilityPerspectivePlayers(currentGameState) })`));
  assert(during.active === 3 && during.sight.length === 1 && during.sight[0] === 2, `during the computer's turn the board shows ${JSON.stringify(during)}`);
}));

await check('lobby covers: map order, live layouts and saved map choice', () => withPage({width:393,height:852,touch:true}, async (page) => {
  await page.locator('#play-local-login-button').click();
  await page.waitForFunction(()=>document.querySelectorAll('#lobby-screen .fleet-cover').length===16,null,{timeout:5000});
  const maps = await page.locator('input[name="board-layout-mode"]').evaluateAll(nodes=>nodes.map(n=>n.value));
  assert(maps.join(',')==='open_ocean,arctic,random,three_isles,world_map,strait,custom','map order '+maps);
  assert(await page.locator('#board-layout-open-ocean').isChecked(),'new menu should start with Open Ocean');
  const toggle=page.locator('.fleet-layout-toggle');
  await toggle.click();
  const preview=page.locator('canvas[data-preview-layout="arctic"]');
  assert(await preview.isVisible(),'missing board layout');
  await toggle.click();
  assert(!await preview.isVisible(),'layout toggle did not return to artwork');
  await page.locator('label[for="board-layout-arctic"]').click();
  await page.locator('#arctic-density-controls').waitFor({state:'visible'});
  await page.reload();
  await page.locator('#play-local-login-button').click();
  assert(await page.locator('#board-layout-arctic').isChecked(),'lost saved Arctic selection');
}));

await check('lobby seats: every seat reads its player beside its starting materials on a phone', () => withPage({ width: 393, height: 660, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.run(`showScreen('lobby')`));
  await page.waitForTimeout(300);
  const rows = await page.evaluate(() => {
    const details = document.querySelector('details.pm-seats');
    if (!details) return null;
    details.open = true;
    return [...details.querySelectorAll('.layout-option')].filter((row) => row.getClientRects().length).map((row) => {
      const who = row.querySelector('.marker, select').getBoundingClientRect();
      const input = row.querySelector('input[type=number]').getBoundingClientRect();
      const box = row.getBoundingClientRect();
      return { sameLine: Math.abs((who.top + who.bottom) / 2 - (input.top + input.bottom) / 2) < 6, inside: input.right <= box.right + 1 && who.left >= box.left - 1,
        options: [...row.querySelectorAll('option')].map((o) => o.textContent) };
    });
  });
  assert(rows && rows.length >= 2, 'seat rows not found');
  rows.forEach((row, i) => {
    assert(row.sameLine && row.inside, `seat ${i + 1}: player and materials not on one line (${JSON.stringify(row)})`);
    if (row.options.length) assert(!row.options.includes('CPU') && row.options.includes('Computer'), `seat ${i + 1} options ${row.options.join(', ')}`);
  });
}));

await check('phone 375x667: a selected ship\'s status line wraps instead of ending in "…"; the scope reads the radar', () => withPage({ width: 375, height: 667, touch: true }, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'random', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => window.__nw.run(`(() => {
    const u = currentGameState.units.find((x) => x.owner === currentGameState.activePlayer && x.type === 'destroyer');
    u.damageDealt = 12; u.torpedoLoaded = true;
    handleUnitClick(u);
    const span = document.querySelector('.unit-sheet-summary .sheet-name > span');
    const words = span.querySelector('.sheet-radar-words');
    return { text: span.textContent, fits: span.scrollHeight <= span.clientHeight + 1 && span.scrollWidth <= span.clientWidth + 1, lines: Math.round(span.clientHeight / parseFloat(getComputedStyle(span).lineHeight)),
      wordsShown: words ? words.getBoundingClientRect().width > 2 : null, scope: Boolean(document.querySelector('.unit-sheet-summary .cic-scope')) };
  })()`));
  assert(r.text.includes('12 dmg dealt') && r.text.includes('torpedo loaded'), `status text ${r.text}`);
  assert(r.fits && r.lines <= 2, `status line overflows: ${JSON.stringify(r)}`);
  assert(r.scope && r.wordsShown === false, `radar words should be for screen readers beside the scope: ${JSON.stringify(r)}`);
}));

await check('computer (Hard) stops buying aircraft while three already sit with nothing in reach', () => withPage({}, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'random', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState; const player = s.activePlayer;
    s.phase = 'build'; s.players[player].bank = 40;
    // One enemy carrier in a far corner; the helicopters wait in the other.
    const n = s.grid.length;
    s.units = s.units.filter((u) => u.owner === player || getUnitRule(u).isStructure);
    s.units.push(createUnitFromRules(s, player === 1 ? 2 : 1, 'carrier', n - 1, n - 1, false));
    const score = () => evaluateBuildOption(s, { type: 'build_unit', unitType: 'helicopter' }, 'hard');
    const before = score();
    const idleBefore = getCpuIdleAircraftCount(s, player);
    for (let i = 0; i < 5; i += 1) s.units.push(createUnitFromRules(s, player, 'helicopter', 0, 0, false));
    return { before, after: score(), idleBefore, idle: getCpuIdleAircraftCount(s, player) };
  })()`));
  assert(r.idle - r.idleBefore === 5 && r.after <= r.before - 100 && r.after < 0, `idle helicopters should stop more being bought: ${JSON.stringify(r)}`);
}));

await check('computer (Hard) far ahead in a free-for-all sends spare escorts at the weakest fleet; one-on-one games keep the old caution', () => withPage({}, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'random', localPlayerCount: 3, localTeamMode: 'ffa', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState; const player = 1; s.activePlayer = 1; s.phase = 'action';
    const n = s.grid.length;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const add = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    add(1, 'carrier', 2, 2); const d1 = add(1, 'destroyer', 2, 2); add(1, 'destroyer', 2, 2);
    ['cruiser', 'cruiser', 'frigate', 'frigate'].forEach((type, i) => add(1, type, 3, 2 + i));
    const weak = add(2, 'carrier', n - 2, 2);
    add(3, 'carrier', 2, n - 2); add(3, 'destroyer', 2, n - 2);
    const target = getCpuPressTarget(s, player);
    const away = { type: 'move', unitId: d1.id, toRow: 4, toCol: 2 };
    const spare = evaluateAction(s, away, 'hard');
    s.units = s.units.filter((u) => !(u.owner === 1 && u.type === 'destroyer' && u.id !== d1.id));
    const last = evaluateAction(s, away, 'hard');
    s.setupSettings = { ...s.setupSettings, localPlayerCount: 2 };
    s.units = s.units.filter((u) => u.owner !== 3); delete s.players[3];
    return { target: target && { row: target.row, col: target.col, owner: target.owner, weakRow: weak.row, weakCol: weak.col }, spare, last, oneOnOne: getCpuPressTarget(s, player) };
  })()`));
  assert(r.target && r.target.owner === 2 && r.target.row === r.target.weakRow && r.target.col === r.target.weakCol, `press target should be the weakest fleet's carrier: ${JSON.stringify(r)}`);
  assert(r.spare > r.last + 200, `a carrier's spare destroyer should be free to go, its last one should stay: ${JSON.stringify(r)}`);
  assert(r.oneOnOne === null, `a one-on-one game should not press: ${JSON.stringify(r)}`);
}));

await check('computer in fog decides from what it can see: hidden ships are left out, no false win, shipyard as the heading', () => withPage({}, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState; s.activePlayer = 1; s.phase = 'action';
    const n = s.grid.length;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const add = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    add(1, 'carrier', 1, 1); add(1, 'destroyer', 1, 1);
    const far = add(2, 'carrier', n - 2, n - 2);
    const view = getCpuFogView(s, 1);
    const clear = getCpuFogView({ ...s, weatherMode: 'clear' }, 1);
    const next = cloneGameState(view); updateWinner(next);
    const heading = getCpuBestCarrierTarget(view, 1);
    const yard = getCpuHomeShipyard(s, 2);
    return {
      hiddenSeen: view.units.some((u) => u.id === far.id), real: s.units.length, viewCount: view.units.length,
      clearSame: clear.units.length === s.units.length, falseWin: next.winner || null,
      heading: heading && [heading.row, heading.col], yard: yard && [yard.row, yard.col],
      realWinner: s.winner || null,
    };
  })()`));
  assert(!r.hiddenSeen && r.viewCount === r.real - 1, `the hidden carrier should be left out of the computer's view: ${JSON.stringify(r)}`);
  assert(r.clearSame, `clear weather should keep every unit: ${JSON.stringify(r)}`);
  assert(!r.falseWin && !r.realWinner, `a fog view must never call a winner: ${JSON.stringify(r)}`);
  assert(r.yard && r.heading && r.heading[0] === r.yard[0] && r.heading[1] === r.yard[1], `with no carrier in sight, head for the enemy shipyard: ${JSON.stringify(r)}`);
}));

await check('computer in fog remembers where it last saw a carrier, until it can see the square again or the sighting is old', () => withPage({}, async (page) => {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'host' } }));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState; s.activePlayer = 1; s.phase = 'action'; s.turn = 5;
    const n = s.grid.length;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const add = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    add(1, 'carrier', 1, 1); const scout = add(1, 'destroyer', 4, 4);
    const enemy = add(2, 'carrier', 5, 5);
    clearCpuFogSightings();
    const seenView = getCpuFogView(s, 1);
    const seen = seenView === s || seenView.units.some((u) => u.id === enemy.id);
    enemy.row = n - 2; enemy.col = n - 2; scout.row = 1; scout.col = 2; // it slips into the fog as the scout turns back
    const view = getCpuFogView(s, 1);
    const heading = getCpuBestCarrierTarget(view, 1);
    s.turn = 7; const later = getCpuBestCarrierTarget(getCpuFogView(s, 1), 1);
    s.turn = 9; const old = getCpuBestCarrierTarget(getCpuFogView(s, 1), 1);
    clearCpuFogSightings(); s.turn = 5; enemy.row = 5; enemy.col = 5; scout.row = 4; scout.col = 4; getCpuFogView(s, 1);
    enemy.row = n - 2; enemy.col = n - 2; scout.row = 1; scout.col = 2; getCpuFogView(s, 1);
    scout.row = 5; scout.col = 6; // now looking at the old square
    const looked = getCpuBestCarrierTarget(getCpuFogView(s, 1), 1);
    scout.row = 1; scout.col = 2; const after = getCpuBestCarrierTarget(getCpuFogView(s, 1), 1);
    const yard = getCpuHomeShipyard(s, 2);
    return { seen, hidden: !view.units.some((u) => u.id === enemy.id), heading: heading && [heading.row, heading.col],
      later: later && [later.row, later.col], old: old && [old.row, old.col], looked: looked && [looked.row, looked.col],
      after: after && [after.row, after.col], yard: yard && [yard.row, yard.col] };
  })()`));
  const at = (a, row, col) => Array.isArray(a) && a[0] === row && a[1] === col;
  assert(r.seen && r.hidden, `set-up: the carrier should be seen, then hidden: ${JSON.stringify(r)}`);
  assert(at(r.heading, 5, 5) && at(r.later, 5, 5), `the computer should head for where it last saw the carrier: ${JSON.stringify(r)}`);
  assert(r.yard && at(r.old, ...r.yard), `an old sighting should give way to the enemy shipyard: ${JSON.stringify(r)}`);
  assert(r.yard && at(r.looked, ...r.yard) && at(r.after, ...r.yard), `once the square is in sight and empty, the sighting should be dropped: ${JSON.stringify(r)}`);
}));

for (const [width, height] of [[852, 393], [393, 660]]) {
  await check(`phone ${width}x${height}: an orders panel with more below reads "More orders" until a swipe reaches its end`, () => withPage({ width, height, touch: true }, async (page) => {
    const [me] = await setupSkirmish(page, [[1, 'battleship', 0, 2], [2, 'battleship', 0, 7]]);
    await page.evaluate((id) => window.__nw.run(`handleUnitClick(currentGameState.units.find((u) => u.id === ${JSON.stringify(id)}))`), me);
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => { const c = document.querySelector('#capture-action-list'); return { cue: c.classList.contains('cmd-more-below'), hidden: c.scrollHeight - c.clientHeight }; });
    // Deck Controls (99-cic) lay the radar and fire-pattern keys side by side, so on some
    // phones the whole panel now fits: then it must not claim there are more orders.
    if (before.hidden <= 6) { assert(!before.cue, `a panel that fits shows "More orders": ${JSON.stringify(before)}`); return; }
    assert(before.cue, `expected a cut panel with the cue: ${JSON.stringify(before)}`);
    const box = await page.locator('#capture-action-list').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const x = Math.round(box.x + box.width / 2);
    let y = Math.round(box.y + box.height - 15);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 0; i < 14; i += 1) { y -= 10; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => { const c = document.querySelector('#capture-action-list'); return { cue: c.classList.contains('cmd-more-below'), top: c.scrollTop }; });
    assert(after.top > 0 && !after.cue, `a swipe should scroll the panel to its end and drop the cue: ${JSON.stringify(after)}`);
  }));
}

await browser.close();
server.close();
if (failures.length) {
  console.log(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll UI checks passed.');
