#!/usr/bin/env node
/**
 * Stale-square check for the square-by-square board updates (patchBoardRows in
 * client/src/app/19-board-render.js). Plays games across modes, maps and weather
 * on a phone; after every natural redraw it rebuilds the board from scratch with
 * the same state and compares the two, square by square, after every decorator
 * has run. Any difference is a square left stale by the patching (or a decorator
 * that only adds and never cleans up after itself).
 * A human seat in some games selects units, moves and deselects, so highlights,
 * the threat overlay and the orders panel are covered too.
 *   node tests/e2e/board-patch.mjs            (all scenarios)
 *   ONLY='fog|harbor' RUN_MS=20000 node tests/e2e/board-patch.mjs
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const RUN_MS = Number(process.env.RUN_MS || 14000);
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const cpuSeats = (n, humans = []) => Object.fromEntries([1, 2, 3, 4].slice(0, n).map((p) => [p, humans.includes(p) ? 'host' : 'cpu']));
const scenarios = [
  ['carrier-2p-human', { objectiveMode: 'carrier_elimination' }, { human: true }],
  ['ffa-4p-fog-human', { localPlayerCount: 4, seatModes: cpuSeats(4, [1]), weatherMode: 'foggy' }, { human: true }],
  ['ffa-4p-hard', { localPlayerCount: 4, seatModes: cpuSeats(4), cpuDifficulty: 'hard' }, { allCpu: true }],
  ['storm-2p', { weatherMode: 'stormy' }, { allCpu: true }],
  ['flag-2p-human', { objectiveMode: 'capture_flag' }, { human: true }],
  ['hill-2p', { objectiveMode: 'king_of_hill' }, { allCpu: true }],
  ['world-2p (whole-board redraws)', { boardLayoutMode: 'world_map' }, { allCpu: true, world: true }],
  ['arctic-2p-human', { boardLayoutMode: 'arctic' }, { human: true }],
  ['harbor-solo', { objectiveMode: 'harbor_town', gauntletStyle: 'solo' }, { allCpu: true }],
  ['zombie-3p', { objectiveMode: 'zombie', localPlayerCount: 3, seatModes: cpuSeats(3) }, { allCpu: true }],
  ['gauntlet-solo-human', { objectiveMode: 'gauntlet', gauntletStyle: 'solo' }, { human: true }],
  ['domination-strait-2p', { objectiveMode: 'domination', boardLayoutMode: 'strait' }, { allCpu: true }],
].filter(([name]) => !ONLY || ONLY.test(name));

/** Runs inside the app closure: wraps renderGame with the compare. */
const INSTALL = `(() => {
  if (window.__patchCheck) return;
  const check = window.__patchCheck = { renders: 0, patched: 0, compared: 0, kept: 0, mismatches: [], nondeterministic: 0 };
  const snap = () => Array.from(boardGrid.children).filter((row) => row.classList.contains('board-row'))
    .map((row) => Array.from(row.children).map(normalize));
  // Class order doesn't matter, and 'just-arrived' is a 0.4 s landing pop that removes itself.
  const normalize = (tile) => {
    const copy = tile.cloneNode(true);
    [copy, ...copy.querySelectorAll('[class]')].forEach((element) => {
      const classes = [...element.classList].filter((name) => name !== 'just-arrived').sort();
      element.setAttribute('class', classes.join(' '));
    });
    // 99-living.js relabels strait banks from a MutationObserver (before the next paint),
    // hiding the island badge on all but one square of each bank: not part of the render.
    if (currentGameState?.islands?.[0]?.territoryId?.startsWith('strait-')) {
      copy.querySelectorAll('.marker-island').forEach((badge) => badge.replaceWith('[bank badge]'));
    }
    return copy.outerHTML;
  };
  const keptBefore = () => Array.from(boardGrid.querySelectorAll('.board-row > .tile'));
  const inner = renderGame;
  let busy = false;
  renderGame = function patchCheckedRenderGame(state) {
    if (busy) return inner.apply(this, arguments);
    const before = new Set(keptBefore());
    const result = inner.apply(this, arguments);
    check.renders += 1;
    if (!state || boardGrid.dataset.boardKind !== 'naval' || !boardPatchingEnabled) return result;
    busy = true;
    try {
      const after = keptBefore();
      const kept = after.filter((tile) => before.has(tile)).length;
      if (before.size && kept) check.patched += 1;
      check.kept += kept;
      const patched = snap();
      boardPatchingEnabled = false;
      inner.call(this, state);
      const full = snap();
      check.compared += 1;
      const diff = [];
      patched.forEach((row, r) => row.forEach((html, c) => { if (html !== full[r]?.[c]) diff.push([r, c]); }));
      if (diff.length) {
        inner.call(this, state);
        const again = snap();
        const unstable = diff.some(([r, c]) => again[r]?.[c] !== full[r][c]);
        if (unstable) check.nondeterministic += 1;
        else if (check.mismatches.length < 6) {
          const [r, c] = diff[0];
          const a = patched[r][c];
          const b = full[r][c];
          let at = 0;
          while (at < a.length && a[at] === b[at]) at += 1;
          const from = Math.max(0, at - 300);
          check.mismatches.push({ turn: state.turn, phase: state.phase, squares: diff.length, at: formatBoardCoordinateLabel(r, c), patched: a.slice(from, at + 300), full: b.slice(from, at + 300) });
        }
      }
    } finally {
      boardPatchingEnabled = true;
      busy = false;
    }
    return result;
  };
})()`;

/** A human turn: select a few units, move some, deselect, end the turn. */
const HUMAN_STEP = `(() => {
  const s = currentGameState;
  if (!s || s.winner || combatResolutionAnimationActive || !localControlledPlayerNumbers.includes(s.activePlayer)) return 'wait';
  const mine = s.units.filter((u) => u.owner === s.activePlayer && u.hp > 0 && !u.dockedOnCarrierId && !u.transportedByUnitId);
  window.__humanSteps = (window.__humanSteps || 0) + 1;
  if (s.phase === 'action' && window.__humanSteps % 5 !== 0 && mine.length) {
    const unit = mine[window.__humanSteps % mine.length];
    // Every other step taps the real elements, so a kept square must run the new click handler.
    const tap = window.__humanSteps % 2 === 0;
    const tileAt = (row, col) => boardGrid.querySelector('.tile[data-tile-row="' + row + '"][data-tile-col="' + col + '"]');
    if (tap) { clearSelectionState(); renderGame(currentGameState); }
    const alone = getTilePickerUnits(currentGameState, unit.row, unit.col).length <= 1;
    const chip = tap && alone && tileAt(unit.row, unit.col)?.querySelector('[data-unit-id="' + unit.id + '"][data-board-click]');
    if (chip) chip.click(); else handleUnitClick(unit);
    if (tap && chip && getSelectedUnit(currentGameState)?.id !== unit.id) {
      window.__tapMisses = (window.__tapMisses || 0) + 1;
    }
    const model = getSelectionModel(currentGameState);
    const moves = [...(model.validMoveKeys || [])];
    if (moves.length && window.__humanSteps % 3 !== 0 && getSelectedUnit(currentGameState)) {
      const [row, col] = moves[window.__humanSteps % moves.length].split(',').map(Number);
      const target = tap && tileAt(row, col);
      if (target) target.click(); else handleTileClick(row, col);
      return 'moved';
    }
    if (typeof clearSelectionState === 'function') { clearSelectionState(); renderGame(currentGameState); }
    return 'selected';
  }
  if (typeof clearSelectionState === 'function') clearSelectionState();
  window.__nw.endHumanTurn();
  return 'ended';
})()`;

const { server, url } = await startTestServer(Number(process.env.PORT || 3214));
const browser = await launchBrowser();
let failed = false;
for (const [name, settings, opts] of scenarios) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(timeCompressionScript(20));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push((e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  await page.goto(`${url}/?hook=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(([s, o]) => window.__nw.start({ cpuDifficulty: 'medium', ...s }, { allCpu: Boolean(o.allCpu) }), [settings, opts]);
  await page.evaluate((code) => window.__nw.run(code), INSTALL);
  const t0 = Date.now();
  while (Date.now() - t0 < RUN_MS) {
    await page.waitForTimeout(opts.human ? 120 : 250);
    if (opts.human) await page.evaluate((code) => window.__nw.run(code), HUMAN_STEP).catch((e) => errors.push(String(e.message).slice(0, 300)));
    if (await page.evaluate(() => Boolean(window.__nw.state?.winner))) break;
  }
  const result = await page.evaluate(() => ({ ...window.__patchCheck, turn: window.__nw.state?.turn, tapMisses: window.__tapMisses || 0 }));
  const ok = result.mismatches.length === 0 && errors.length === 0 && (opts.world ? result.compared === 0 && result.renders > 5 : result.compared > 5 && result.kept > 0) && !result.tapMisses;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: turn ${result.turn}, ${result.renders} redraws, ${result.compared} compared, ${result.patched} patched (${result.kept} squares kept), ${result.nondeterministic} nondeterministic${result.tapMisses ? `, ${result.tapMisses} taps on a unit didn't select it` : ''}`);
  result.mismatches.forEach((m) => console.log(`  stale square ${m.at} (turn ${m.turn} ${m.phase}, ${m.squares} squares)\n    patched: ${m.patched}\n    full:    ${m.full}`));
  errors.slice(0, 5).forEach((e) => console.log(`  error: ${e}`));
  await ctx.close();
}
await browser.close();
server.close();
if (failed) {
  console.log('Board patch check FAILED.');
  process.exit(1);
}
console.log('Board patch check passed.');
