#!/usr/bin/env node
/**
 * Full-game regression test: a phone player goes from the login screen to the
 * end-of-game report and back to the lobby, tapping the real UI the whole way.
 *   node tests/e2e/full-game.mjs              393x852 (isMobile, touch)
 *   SIZE=393x660 node tests/e2e/full-game.mjs another phone size
 *   SHOTS=/tmp/shots node tests/e2e/...      also save a screenshot per step
 *
 * The first-run pop-ups are on (?premium=1), so this also covers the welcome
 * card, first-run tips and the end-of-game report. The player plays their first
 * turn by hand (move a ship, end the phase, buy a unit in the shipyard, end the
 * turn), then ends each phase until the easy computer wins on Open Ocean.
 * Time is compressed, so a game takes about a minute.
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const SHOTS = process.env.SHOTS || '';
const [WIDTH, HEIGHT] = (process.env.SIZE || '393x852').split('x').map(Number);
const GAME_TIMEOUT_MS = Number(process.env.GAME_TIMEOUT_MS || 150000);

const { server, url } = await startTestServer(Number(process.env.PORT || 3213));
const browser = await launchBrowser();
const steps = [];
let failed = false;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await context.addInitScript(timeCompressionScript(20));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() !== 'error') return;
  // The test server has no socket.io client (no game server); that 404 is expected.
  if (/Failed to load resource.*404/.test(message.text())) return;
  errors.push(`console: ${message.text()}`);
});

async function step(name, fn) {
  if (failed) return;
  const started = Date.now();
  try {
    await fn();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 1, `page scrolls sideways by ${overflow}px`);
    assert(!errors.length, `page errors: ${errors.join(' | ')}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/full-game-${steps.length + 1}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png` });
    steps.push(name);
    console.log(`ok    ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    failed = true;
    console.log(`FAIL  ${name}: ${error.message}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/full-game-failed.png` }).catch(() => {});
  }
}

const gameInfo = () => page.evaluate(() => {
  const s = window.__nw.state;
  return s ? { phase: s.phase, active: s.activePlayer, turn: s.turn, winner: s.winner, bank: s.players?.[1]?.bank, mine: s.units.filter((u) => u.owner === 1).length } : null;
});

/** Taps the element if it is showing and not covered; false if the tap didn't happen. */
async function tapIfShown(selector) {
  const target = page.locator(selector).first();
  if (!(await target.isVisible())) return false;
  return target.tap({ timeout: 1500 }).then(() => true, () => false);
}

/** True if the element's box lies inside the viewport. */
const inView = (selector) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
}, selector);

await page.goto(`${url}/?hook=1&premium=1`);
await page.waitForFunction(() => window.__nw);

await step('first visit shows the welcome card on the start screen; "I know the ropes" closes it', async () => {
  await page.waitForSelector('.pm-welcome.visible', { timeout: 5000 });
  assert(await page.evaluate(() => document.body.dataset.screen === 'login'), 'welcome did not open on the start screen');
  assert(await inView('.pm-welcome [data-welcome=skip]'), 'skip key is off screen');
  await page.locator('.pm-welcome [data-welcome=skip]').tap();
  await page.waitForFunction(() => !document.querySelector('.pm-welcome.visible'));
});

await step('login screen offers Play Locally (no second welcome in the lobby)', async () => {
  assert(await page.locator('#login-screen').isVisible(), 'login screen not shown');
  await page.locator('#play-local-login-button').tap();
  await page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  await page.waitForTimeout(600);
  assert(!(await page.locator('.pm-welcome.visible').count()), 'welcome card showed again in the lobby');
});

await step('lobby: pick Open Ocean and a level 1 computer, then Start', async () => {
  await page.locator('label[for=board-layout-open-ocean]').tap();
  await page.locator('label[for=cpu-level-2-1]').tap();
  const summary = await page.locator('.pm-start-summary').innerText();
  assert(/Open Ocean/.test(summary) && /Computer \(level 1\)/.test(summary), `start bar reads "${summary.replace(/\s+/g, ' ')}"`);
  assert(await inView('#start-game-button'), 'Start key is off screen');
  await page.locator('#start-game-button').tap();
  await page.waitForFunction(() => document.body.dataset.screen === 'game' && window.__nw.state);
  const info = await gameInfo();
  assert(info.active === 1 && info.phase === 'action', `expected my action phase, got ${JSON.stringify(info)}`);
});

await step('turn 1: Next ready picks a ship, tapping a square in reach moves it', async () => {
  // The yard tile holds a stack, so a first tap on it only previews; Next ready selects one ship.
  await page.locator('#next-ready-button').tap();
  const plan = await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    const unit = getSelectedUnit(s);
    if (!unit) return null;
    const moves = [...getSelectionModel(s).validMoveKeys].map((key) => key.split(',').map(Number))
      .filter(([row, col]) => row !== unit.row || col !== unit.col)
      .sort((a, b) => Math.abs(b[1] - unit.col) - Math.abs(a[1] - unit.col));
    return moves.length ? { id: unit.id, from: [unit.row, unit.col], to: moves[0] } : null;
  })()`));
  assert(plan, 'Next ready selected nothing that can move');
  // First-run tip about moving: read it and tap Got it, like a new player would.
  const tip = page.locator('[data-tip=ok]');
  if (await tip.isVisible()) await tip.tap();
  const moved = () => page.waitForFunction(({ id, from }) => {
    const unit = window.__nw.state.units.find((u) => u.id === id);
    return unit && (unit.row !== from[0] || unit.col !== from[1]);
  }, plan, { timeout: 2500 }).then(() => true, () => false);
  const square = page.locator(`.tile[data-tile-row="${plan.to[0]}"][data-tile-col="${plan.to[1]}"]`);
  await square.tap({ force: true });
  // A long move may show its path first and take a second tap to confirm.
  if (!(await moved())) {
    await square.tap({ force: true });
    assert(await moved(), `ship ${plan.id} did not leave ${plan.from} for ${plan.to}`);
  }
});

await step('End Phase opens the build phase with the shipyard menu', async () => {
  await page.locator('#end-turn-button').tap();
  await page.waitForFunction(() => window.__nw.state.phase === 'build', null, { timeout: 8000 });
  await page.waitForSelector('#build-units-panel:not(.hidden)', { timeout: 5000 });
  // The menu fades in (160 ms); wait it out so the screenshot shows the keys as they settle.
  await page.waitForFunction(() => !document.getElementById('build-panel-body')?.getAnimations().length, null, { timeout: 2000 });
  assert(await page.locator('#build-unit-list button:not([disabled])').count() > 0, 'nothing affordable in the shipyard');
});

await step('shipyard: buying a unit spends money and adds it to the fleet', async () => {
  const before = await gameInfo();
  const available = page.locator('#build-unit-list button:visible:not([disabled])');
  if (!await available.count()) await page.locator('.yard-tabs button', { hasText:'Infantry' }).tap();
  await available.first().tap();
  const confirm = page.locator('.yard-order button');
  if (await confirm.isVisible()) {
    assert((await gameInfo()).bank === before.bank, 'selecting a unit charged the bank before confirmation');
    await confirm.tap();
  }
  await page.waitForFunction((bank) => window.__nw.state.players[1].bank < bank, before.bank, { timeout: 5000 });
  const after = await gameInfo();
  assert(after.mine > before.mine, `fleet ${before.mine} -> ${after.mine}`);
  // The menu stays put while you shop (its fade-in is for opening it, not every purchase).
  const replayed = await page.evaluate(() => document.getElementById('build-panel-body')?.getAnimations().length || 0);
  assert(!replayed, 'the shipyard menu faded in again after a purchase');
});

await step('End Turn passes play to the computer and back', async () => {
  await page.locator('#end-turn-button').tap();
  await page.waitForFunction(() => window.__nw.state.activePlayer === 2, null, { timeout: 8000 });
  await page.waitForFunction(() => window.__nw.state.activePlayer === 1 || window.__nw.state.winner, null, { timeout: 60000 });
});

await step('the battle plays out to the end-of-game report', async () => {
  // From here the player just ends each of their phases (tapping Got it on any tip) until the
  // computer finishes them off; the computer's turns run on their own.
  const deadline = Date.now() + GAME_TIMEOUT_MS;
  let myPhases = 0;
  let briefings = 0;
  while (Date.now() < deadline) {
    const info = await gameInfo();
    if (info.winner) break;
    // Cards come and go as the computer plays, so each tap is a short try: a card that is
    // covered or gone by the time of the tap is simply handled on the next pass.
    await tapIfShown('.pm-tip:not(.hidden) [data-tip=ok]');
    // "Since your last turn" briefing: read, then To battle.
    if (await tapIfShown('.pm-briefing:not(.hidden):not(.out) [data-brief=go]')) briefings += 1;
    if (info.active === 1 && await page.locator('#end-turn-button').isEnabled() && await tapIfShown('#end-turn-button')) myPhases += 1;
    await page.waitForTimeout(250);
  }
  assert((await gameInfo()).winner, `no winner after ${GAME_TIMEOUT_MS / 1000}s (${myPhases} phases ended)`);
  assert(briefings > 0, 'no turn briefing was shown');
  await page.waitForSelector('.pm-end-report.visible', { timeout: 15000 });
  const report = await page.evaluate(() => {
    const card = document.querySelector('.pm-end-card');
    const r = card.getBoundingClientRect();
    return {
      title: document.getElementById('pm-end-title')?.textContent.trim(),
      fleets: card.querySelectorAll('.pm-end-table tbody tr').length,
      chart: Boolean(card.querySelector('.pm-chart, .pm-end-quiet')),
      left: r.left, right: r.right,
      result: card.classList.contains('won') ? 'won' : card.classList.contains('lost') ? 'lost' : 'neutral',
      tipShowing: Boolean(document.querySelector('.pm-tip:not(.hidden)')),
    };
  });
  // A game against the computer counts for the player: Victory (gold) or Defeat (red).
  assert(/^(Victory|Defeat)$/.test(report.title), `headline "${report.title}"`);
  assert(report.result === (report.title === 'Victory' ? 'won' : 'lost'), `card style ${report.result} for ${report.title}`);
  assert(!report.tipShowing, 'a first-run tip is still showing over the report');
  assert(report.fleets === 2, `expected 2 fleet rows, saw ${report.fleets}`);
  assert(report.chart, 'no strength chart');
  assert(report.left >= 0 && report.right <= WIDTH, `report card ${report.left}-${report.right} wider than the screen`);
});

await step('report keys are reachable; View board closes it over the finished board', async () => {
  const keys = page.locator('.pm-end-actions button');
  assert(await keys.count() === 3, 'expected Play again, View board and Main menu');
  const exitLabel = (await page.locator('[data-end=lobby]').innerText()).trim().toLowerCase();
  assert(exitLabel === 'main menu', `report's exit key reads "${exitLabel}" but leads to the main menu`);
  await page.locator('[data-end=board]').scrollIntoViewIfNeeded();
  assert(await inView('[data-end=board]'), 'View board key cannot be scrolled into view');
  await page.locator('[data-end=board]').tap();
  await page.waitForFunction(() => !document.querySelector('.pm-end-report.visible'));
  assert(await page.locator('#board-grid').isVisible(), 'board hidden after View board');
});

await step('finished board: the result card replaces the action keys and covers nothing', async () => {
  await page.waitForTimeout(400);
  const layout = await page.evaluate(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r && r.height > 0 ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
    const shown = (sel) => { const el = document.querySelector(sel); return Boolean(el && el.getClientRects().length && getComputedStyle(el).display !== 'none'); };
    const cards = [...document.querySelectorAll('.bank-slot')].map(box).filter(Boolean);
    return {
      inDock: Boolean(document.querySelector('.actions-grid > #winner-box.visible')),
      card: box(document.getElementById('winner-box')),
      board: box(document.getElementById('board-grid')),
      cards,
      endPhase: shown('#end-turn-button'),
      more: shown('#more-actions-button'),
      report: shown('#winner-report-button'),
      text: document.getElementById('winner-text')?.textContent || '',
    };
  });
  assert(layout.inDock && layout.card, 'result card is not in the dock');
  assert(/wins? the battle/.test(layout.text), `result card reads "${layout.text}"`);
  assert(!layout.endPhase && !layout.more, 'End Phase / More still showing after the game ended');
  assert(layout.report, 'no Report key on the finished board');
  const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  assert(!overlaps(layout.card, layout.board), `result card ${JSON.stringify(layout.card)} covers the board ${JSON.stringify(layout.board)}`);
  layout.cards.forEach((card) => assert(!overlaps(layout.card, card), 'result card covers a player card'));
  // Report opens the same report again; View board comes back here.
  await page.locator('#winner-report-button').tap();
  await page.waitForSelector('.pm-end-report.visible', { timeout: 3000 });
  assert(/^(Victory|Defeat)$/.test(await page.evaluate(() => document.getElementById('pm-end-title')?.textContent.trim())), 'Report did not reopen the report');
  await page.locator('[data-end=board]').scrollIntoViewIfNeeded();
  await page.locator('[data-end=board]').tap();
  await page.waitForFunction(() => !document.querySelector('.pm-end-report.visible'));
});

await step('finished board: tapping a unit shows its card, open water puts it away', async () => {
  const target = await page.evaluate(() => {
    const s = window.__nw.state;
    const unit = s.units.find((u) => u.hp > 0 && !u.dockedOnCarrierId && !u.transportedByUnitId
      && document.querySelector(`.board-grid .tile[data-tile-row="${u.row}"][data-tile-col="${u.col}"] [data-unit-id="${u.id}"]`));
    return unit && { id: unit.id, label: unit.name || '' };
  });
  assert(target, 'no unit left on the finished board');
  // After "View board" the board fits above the unit guide (it sometimes kept its pre-result
  // size, bottom rows under the guide, until something redrew it).
  const fit = await page.evaluate(() => {
    const guide = document.getElementById('unit-sheet')?.getBoundingClientRect();
    return { board: document.getElementById('board-grid').getBoundingClientRect().bottom, guide: guide && guide.height ? guide.top : Infinity };
  });
  if (HEIGHT > WIDTH) assert(fit.board <= fit.guide + 1, `the finished board runs under the unit guide (${Math.round(fit.board)} > ${Math.round(fit.guide)})`);
  const boardBefore = await page.evaluate(() => JSON.stringify(document.getElementById('board-grid').getBoundingClientRect()));
  await page.locator(`.board-grid [data-unit-id="${target.id}"]`).first().tap({ force: true });
  await page.waitForTimeout(400);
  const shown = await page.evaluate(() => ({
    subject: document.getElementById('unit-sheet')?.classList.contains('sheet-has-subject'),
    text: document.getElementById('unit-sheet-summary')?.textContent || '',
    board: JSON.stringify(document.getElementById('board-grid').getBoundingClientRect()),
    card: Boolean(document.querySelector('.actions-grid > #winner-box.visible')),
    sheet: (() => { const r = document.getElementById('unit-sheet')?.getBoundingClientRect(); return r && r.height ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; })(),
  }));
  assert(shown.subject, 'tapping a unit on the finished board showed no card');
  assert(/· afloat/.test(shown.text), `unit card reads "${shown.text.slice(0, 120)}"`);
  assert(shown.card, 'result card went away when a unit was tapped');
  const before = JSON.parse(boardBefore);
  const after = JSON.parse(shown.board);
  // Like selecting a ship mid-game, the board may make room for the card once (393x660), but never sits under it.
  assert(after.width >= before.width * 0.8, `the board shrank too far for the unit card: ${before.width} -> ${after.width}`);
  const sheet = shown.sheet;
  assert(!sheet || !(sheet.left < after.right - 1 && after.left < sheet.right - 1 && sheet.top < after.bottom - 1 && after.top < sheet.bottom - 1),
    `the unit card ${JSON.stringify(sheet)} covers the board ${JSON.stringify(after)}`);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/finished-unit-${HEIGHT}.png` });
  const water = await page.evaluate(() => {
    const s = window.__nw.state;
    const tile = [...document.querySelectorAll('.board-grid .tile.water')].find((el) => !el.querySelector('[data-unit-id]'));
    return tile && [tile.dataset.tileRow, tile.dataset.tileCol];
  });
  await page.locator(`.board-grid .tile[data-tile-row="${water[0]}"][data-tile-col="${water[1]}"]`).tap({ force: true });
  await page.waitForTimeout(300);
  assert(!await page.evaluate(() => document.getElementById('unit-sheet')?.classList.contains('sheet-has-subject')), 'open water did not put the unit card away');
});

await step('Main menu leads back to the start screen, and Play Locally to the lobby', async () => {
  // Signed out, leaving a local game lands on the start screen; the keys say "Main menu".
  const back = page.locator('#winner-return-button');
  await back.waitFor({ state: 'visible', timeout: 5000 });
  assert((await back.innerText()).trim().toLowerCase() === 'main menu', `winner key reads "${await back.innerText()}"`);
  await back.tap();
  await page.waitForFunction(() => document.body.dataset.screen === 'login');
  await page.locator('#play-local-login-button').tap();
  await page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  assert(await page.locator('#start-game-button').isVisible(), 'Start key missing in the lobby');
  assert(!(await page.locator('.pm-welcome.visible').count()), 'welcome card came back');
  const recorded = await page.evaluate(() => window.__nw.run('premiumProfile.games'));
  assert(recorded === 1, `profile recorded ${recorded} battles`);
});

await step('the profile history lists the battle and opens its report again', async () => {
  const endTitle = await page.evaluate(() => window.__nw.run('premiumProfile.recordedGames[0].report.headline'));
  assert(/^(Victory|Defeat)$/.test(endTitle || ''), `stored report headline "${endTitle}"`);
  await page.locator('.pm-profile-button').first().tap();
  await page.waitForSelector('.pm-profile.visible');
  const row = page.locator('.pm-recent [data-history-index]').first();
  await row.scrollIntoViewIfNeeded();
  const text = (await row.innerText()).replace(/\s+/g, ' ');
  assert(/Open Ocean/.test(text), `history row has no map: "${text}"`);
  assert(/^(Won|Lost) /i.test(text) && /vs /.test(text) && /turns? · \d+ min/.test(text), `history row reads "${text}"`);
  await row.tap();
  await page.waitForSelector('.pm-end-report.visible.archived');
  const report = await page.evaluate(() => {
    const card = document.querySelector('.pm-end-card');
    const r = card.getBoundingClientRect();
    return {
      title: document.getElementById('pm-end-title')?.textContent.trim(),
      fleets: card.querySelectorAll('.pm-end-table tbody tr').length,
      chart: Boolean(card.querySelector('.pm-chart, .pm-end-quiet')),
      keys: [...card.querySelectorAll('.pm-end-actions button')].map((b) => b.textContent.trim()),
      left: r.left, right: r.right,
    };
  });
  assert(report.title === endTitle, `archived report says "${report.title}", the battle ended "${endTitle}"`);
  assert(report.fleets === 2 && report.chart, 'archived report is missing the chart or the fleet table');
  assert(report.keys.join('|') === '‹ History|Close', `archived report keys: ${report.keys.join(', ')}`);
  assert(report.left >= 0 && report.right <= WIDTH, `archived report ${report.left}-${report.right} wider than the screen`);
  await page.locator('[data-end=profile]').tap();
  await page.waitForSelector('.pm-profile.visible');
  await page.waitForFunction(() => document.activeElement?.matches?.('[data-history-index]'));
  assert(!(await page.locator('.pm-end-report.visible').count()), 'report still open after History');
  await page.locator('[data-profile-close]').tap();
});

await context.close();
await browser.close();
server.close();
console.log(failed ? `\nFull game test failed after ${steps.length} step(s).` : `\nFull game test passed (${steps.length} steps, ${WIDTH}x${HEIGHT}).`);
process.exit(failed ? 1 : 0);
