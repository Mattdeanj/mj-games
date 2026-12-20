// Layout audit: no text runs out of its box during a turn. Scans every visible element that holds
// text (unit cards, the orders panel, action keys, the attack card, the More keys, the rules sheet,
// banners, the log, the end report) on a phone (393x852, 393x660), a sideways phone (852x393)
// and a desktop, with each of my unit types selected in turn.
// A box fails when its text is wider or taller than the box and the box clips it (overflow not
// visible, no ellipsis on purpose), or when it pokes out past the screen's sides.
// Run: node tests/e2e/text-fit.mjs   ("Text fit check passed.")   SHOTS=dir saves a screenshot per view.
import { mkdirSync } from 'node:fs';
import { startTestServer, launchBrowser } from './harness.mjs';

const VIEWS = [
  { name: 'phone 393x852', width: 393, height: 852, touch: true },
  { name: 'phone 393x660', width: 393, height: 660, touch: true },
  { name: 'landscape 852x393', width: 852, height: 393, touch: true },
  { name: 'desktop 1440x900', width: 1440, height: 900, touch: false },
];
const MINE = ['carrier', 'battleship', 'destroyer', 'cruiser', 'frigate', 'submarine', 'amphibious', 'swcc', 'plane', 'helicopter', 'drone', 'stealth_bomber', 'marine'];

const { server, url } = await startTestServer(Number(process.env.PORT || 3217));
const browser = await launchBrowser();
if (process.env.SHOTS) mkdirSync(process.env.SHOTS, { recursive: true });

const SCAN = `(() => {
  const out = [];
  const vw = innerWidth;
  for (const el of document.querySelectorAll('body *')) {
    if (!el.getClientRects().length) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) continue; // visually hidden text
    if (el.closest('[hidden], [aria-hidden="true"], .tile, .board-grid, svg')) continue;
    const clips = (v) => v !== 'visible';
    const ellipsis = cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' && cs.webkitLineClamp;
    const scrolls = (v) => v === 'auto' || v === 'scroll';
    const wide = el.scrollWidth - el.clientWidth;
    const tall = el.scrollHeight - el.clientHeight;
    const label = (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : ''))
      + ' "' + el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
    if (clips(cs.overflowX) && !scrolls(cs.overflowX) && !ellipsis && wide > 1) out.push(label + ' wide by ' + wide);
    if (clips(cs.overflowY) && !scrolls(cs.overflowY) && !ellipsis && tall > 2) out.push(label + ' tall by ' + tall);
    // A dock key's label must fit the key even where the key lets it show: "END PHASE" ran out over More.
    if (el.tagName === 'BUTTON' && el.closest('.actions-grid') && !ellipsis && wide > 1) out.push(label + ' spills out of its key by ' + wide);
    if (r.right > vw + 1 || r.left < -1) {
      // Off the screen is fine only inside something that scrolls sideways.
      let p = el.parentElement; let scroller = false;
      while (p) { const s = getComputedStyle(p); if (scrolls(s.overflowX)) { scroller = true; break; } p = p.parentElement; }
      if (!scroller) out.push(label + ' off screen (' + Math.round(r.left) + '..' + Math.round(r.right) + ')');
    }
  }
  return [...new Set(out)];
})()`;

const failures = [];
async function scan(page, view, step) {
  await page.waitForTimeout(350);
  const found = await page.evaluate((code) => window.__nw.run(code), SCAN);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${view.width}x${view.height}-${step.replace(/\W+/g, '-')}.png` });
  found.forEach((f) => failures.push(`${view.name}, ${step}: ${f}`));
}

for (const view of VIEWS) {
  const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, hasTouch: view.touch, isMobile: view.touch });
  const page = await context.newPage();
  page.on('pageerror', (error) => failures.push(`${view.name}: page error ${error.message}`));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', playerCount: 3, localPlayerCount: 3, seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
  await page.waitForTimeout(600);
  const ids = await page.evaluate((mine) => window.__nw.run(`(() => {
    const s = currentGameState;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const mid = Math.floor(s.grid.length / 2);
    for (let r = mid - 3; r <= mid + 3; r += 1) for (let c = 0; c < s.grid[0].length; c += 1) s.grid[r][c] = 0;
    const mineIds = {};
    ${JSON.stringify(mine)}.forEach((type, i) => {
      const u = createUnitFromRules(s, 1, type, mid - 2 + (i % 3), 1 + Math.floor(i / 3), false);
      u.kills = i % 4 === 0 ? 3 : 0; u.hp = Math.max(1, u.hp - (i % 2));
      s.units.push(u); mineIds[type] = u.id;
    });
    const foes = ['carrier', 'battleship', 'destroyer', 'submarine', 'cruiser'].map((type, i) => {
      const u = createUnitFromRules(s, 2 + (i % 2), type, mid - 2 + (i % 3), 6 + i, false);
      s.units.push(u); return u.id;
    });
    s.turn = 6; s.activePlayer = 1; s.phase = 'action';
    for (let i = 0; i < 12; i += 1) s.log.push('Player 1 destroyer attacked Player 2 battleship at (' + i + ', 4) and rolled a 0.73 for a hit.');
    renderGame(s);
    return { mine: mineIds, foes };
  })()`), MINE);

  await scan(page, view, 'turn view');
  for (const type of MINE) {
    const id = ids.mine[type];
    if (!id) continue;
    await page.evaluate((unitId) => window.__nw.run(`(() => { clearSelectionState(); renderGame(currentGameState); const u = currentGameState.units.find((x) => x.id === ${JSON.stringify(unitId)}); if (u) handleUnitClick(u); })()`), id);
    await scan(page, view, `${type} selected`);
  }
  // The attack card: a destroyer lines up on the nearest enemy it can hit.
  const armed = await page.evaluate((args) => window.__nw.run(`(() => {
    clearSelectionState(); renderGame(currentGameState);
    const s = currentGameState;
    const me = s.units.find((x) => x.id === ${JSON.stringify(args.d)});
    handleUnitClick(me);
    const foe = s.units.find((x) => x.owner !== 1 && canAttackTarget(me, x, s));
    if (!foe) return false;
    handleUnitClick(foe);
    return true;
  })()`), { d: ids.mine.battleship });
  if (armed) await scan(page, view, 'attack card');
  // An aircraft's attack card with enemy air defence in reach: the intercept warning and "sunk" odds.
  const airArmed = await page.evaluate(() => window.__nw.run(`(() => {
    clearSelectionState(); renderGame(currentGameState);
    const s = currentGameState;
    const cruiser = s.units.find((x) => x.owner !== 1 && x.type === 'cruiser');
    if (!cruiser) return false;
    const plane = createUnitFromRules(s, 1, 'plane', cruiser.row, cruiser.col - 1, false);
    plane.hp = 1; s.units.push(plane);
    renderGame(s);
    handleUnitClick(s.units.find((x) => x.id === plane.id));
    showCombatPreview(s.units.find((x) => x.id === cruiser.id), { confirm: true });
    return !combatPreviewCard.classList.contains('hidden');
  })()`));
  if (airArmed) await scan(page, view, 'aircraft attack card');
  else failures.push(`${view.name}: the aircraft attack card did not open`);
  if (view.touch) {
    await page.evaluate(() => window.__nw.run(`(() => { clearSelectionState(); renderGame(currentGameState); handleUnitClick(currentGameState.units.find((x) => x.owner === 1 && x.type === 'destroyer')); })()`));
    const more = page.locator('#more-actions-button');
    if (await more.isVisible()) { await more.click(); await scan(page, view, 'More keys'); }
  }
  // The shipyard in the build phase, with money for everything.
  await page.evaluate(() => window.__nw.run(`(() => {
    clearSelectionState();
    const s = currentGameState;
    s.phase = 'build'; s.players[1].bank = 240;
    renderGame(s);
  })()`));
  await scan(page, view, 'shipyard');
  // The match log (settings sheet) and the rules sheet.
  await page.evaluate(() => window.__nw.run(`(() => { currentGameState.phase = 'action'; renderGame(currentGameState); openSettingsModal(); })()`));
  await scan(page, view, 'match log');
  await page.evaluate(() => window.__nw.run(`(() => { closeSettingsModal?.(); openRulesModal(); })()`));
  await scan(page, view, 'rules sheet');
  await page.evaluate(() => window.__nw.run(`(() => { closeRulesModal?.(); })()`));
  // Capture the flag in a team game: a ship carrying the enemy flag, long fleet names.
  await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    s.objectiveMode = 'capture_flag'; s.teams = { 1: 'A', 3: 'A', 2: 'B' };
    const yard = (p) => s.shipyards.find((y) => y.player === p) || { row: 1, col: 1 };
    s.flags = [1, 2].map((owner) => ({ owner, homeRow: yard(owner).row, homeCol: yard(owner).col, row: yard(owner).row, col: yard(owner).col }));
    const runner = s.units.find((u) => u.owner === 1 && u.type === 'frigate');
    runner.carryingFlagOwner = 2; Object.assign(s.flags[1], { carriedByUnitId: runner.id, row: runner.row, col: runner.col });
    Object.values(s.players).forEach((p, i) => { if (p) p.name = ['Admiral Longname-Fairweather', 'Commodore Bartholomew', 'Captain Wilhelmina'][i] || p.name; });
    renderGame(s);
    handleUnitClick(runner);
  })()`));
  await scan(page, view, 'capture the flag, flag carrier selected');
  const flagNote = await page.evaluate(() => document.querySelector('#unit-sheet .sheet-flag-note')?.textContent || '');
  if (!/^Carrying \S+ flag$/.test(flagNote)) failures.push(`${view.name}: the flag carrier's card doesn't name the flag ("${flagNote}")`);
  // The goal line in the phase banner, opened, with long fleet names: king of the hill held by a fleet, pirate killer, zombies.
  for (const mode of ['king_of_hill', 'pirate_killer', 'zombie']) {
    await page.evaluate((m) => window.__nw.run(`(() => {
      clearSelectionState();
      const s = currentGameState;
      const m = ${JSON.stringify(m)}; s.objectiveMode = m; s.flags = []; s.units.forEach((u) => { delete u.carryingFlagOwner; });
      s.teams = m === 'zombie' ? undefined : s.teams;
      const mine = s.units.find((u) => u.owner === 1 && u.type === 'destroyer') || s.units.find((u) => u.owner === 1);
      s.hill = { row: mine.row, col: mine.col, pointsToWin: 5 };
      s.hillPoints = { 1: 4, 2: 3, 3: 2 }; s.piratePoints = { 1: 9, 2: 8, 3: 7 };
      s.zombiePlayers = m === 'zombie' ? [2, 3] : undefined;
      renderGame(s);
      phaseGoalOpen = true; phaseBannerKey = ''; renderGame(s);
    })()`), mode);
    await page.waitForTimeout(1800);
    await scan(page, view, `${mode} status`);
  }
  await page.evaluate(() => window.__nw.run(`(() => { phaseGoalOpen = false; const s = currentGameState; s.objectiveMode = 'capture_flag'; s.zombiePlayers = undefined; s.teams = { 1: 'A', 3: 'A', 2: 'B' }; s.hill = null; })()`));
  // The end report (a team game, long fleet names).
  await page.evaluate(() => window.__nw.run(`(() => {
    clearSelectionState();
    const s = currentGameState;
    s.units = s.units.filter((u) => u.owner === 1 || getUnitRule(u).isStructure);
    s.winner = 1; s.phase = 'action';
    renderGame(s);
  })()`));
  await page.waitForTimeout(1200);
  await scan(page, view, 'end report');
  // The world map's build phase: the Place Marines key, the army sheet for continent Marines and for bought
  // Marines (counts in two digits), and the Raiders' drop prompt.
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', localPlayerCount: 2, seatModes: { 1: 'host', 2: 'host' } }, {}));
  await page.waitForTimeout(600);
  const worldSteps = [
    ['world build, Place Marines key', `placingReinforcements = false; reinforcementToastTurnKey = s.turn + ':' + s.activePlayer;`],
    ['world build, continent Marines sheet', `placingReinforcements = true; reinforcementToastTurnKey = s.turn + ':' + s.activePlayer; const c = WorldMap.getReinforcementCells(s, 1, areOwnersAllied)[0]; handleWorldTerritoryTap(s, c.row, c.col, false);`],
    ['world build, buy Marines sheet', `s.players[1].reinforcements = 0; renderGame(s); buildUnit('marine'); const c = getWorldMarineDropCells(s)[0]; handleWorldTerritoryTap(s, c.row, c.col, false);`],
    ['world build, Raiders drop', `s.players[1].reinforcements = 0; renderGame(s); buildUnit('marine_raider');`],
  ];
  for (const [step, code] of worldSteps) {
    await page.evaluate((code) => window.__nw.run(`(() => {
      if (typeof closeArmySheet === 'function') closeArmySheet();
      pendingBuildPlacementUnitType = null; clearSelectionState();
      const s = currentGameState;
      s.turn = 4; s.activePlayer = 1; s.phase = 'build'; s.winner = null;
      s.players[1].bank = 48; s.players[1].reinforcements = 17;
      if (!WorldMap.getReinforcementCells(s, 1, areOwnersAllied).length) {
        const land = s.islands.find((i) => i.territoryId && !s.units.some((u) => u.owner !== 1 && WorldMap.getTerritoryAt(s, u.row, u.col) === i.territoryId));
        s.islands.filter((i) => i.territoryId === land.territoryId).forEach((i) => { i.owner = 1; });
      }
      renderGame(s);
      ${code}
    })()`), code);
    await scan(page, view, step);
  }
  // The world map's goal line, opened: King of the Hill on the territory with the longest name, held by a fleet
  // with a long name, domination counting the enemy units left, and the flag games (Engineer flag carried, flags at home).
  for (const mode of ['king_of_hill', 'domination', 'smear_engineer', 'capture_flag']) {
    await page.evaluate((m) => window.__nw.run(`(() => {
      if (typeof closeArmySheet === 'function') closeArmySheet();
      pendingBuildPlacementUnitType = null; clearSelectionState();
      const s = currentGameState;
      s.turn = 4; s.activePlayer = 1; s.phase = 'action'; s.winner = null;
      s.objectiveMode = ${JSON.stringify(m)};
      const hill = s.islands.filter((i) => i.territoryId).sort((a, b) => b.territoryName.length - a.territoryName.length)[0];
      hill.owner = 1;
      s.hill = ${JSON.stringify(m)} === 'king_of_hill' ? { row: hill.row, col: hill.col, pointsToWin: 5 } : null; s.hillPoints = { 1: 4, 2: 3 };
      const ship = s.units.find((u) => u.owner === 1 && !WorldMap.isFootTroop(u) && !u.isAircraft) || s.units.find((u) => u.owner === 1);
      s.units.forEach((u) => { delete u.carryingFlagOwner; });
      if (${JSON.stringify(m)} === 'smear_engineer') { ship.carryingFlagOwner = 'engineer'; s.flags = [{ owner: 'engineer', homeRow: ship.row, homeCol: ship.col, row: ship.row, col: ship.col, carriedByUnitId: ship.id }]; s.flagPoints = { 1: 4, 2: 3 }; }
      else if (${JSON.stringify(m)} === 'capture_flag') s.flags = (s.shipyards || []).slice(0, 2).map((y) => ({ owner: y.player, homeRow: y.row, homeCol: y.col, row: y.row, col: y.col }));
      else s.flags = [];
      Object.values(s.players).forEach((p, i) => { if (p) p.name = ['Admiral Longname-Fairweather', 'Commodore Bartholomew'][i] || p.name; });
      renderGame(s);
      phaseGoalOpen = true; phaseBannerKey = ''; renderGame(s);
    })()`), mode);
    await page.waitForTimeout(1800);
    await scan(page, view, `world map ${mode} status`);
  }
  await page.evaluate(() => window.__nw.run(`(() => { phaseGoalOpen = false; const s = currentGameState; s.objectiveMode = 'carrier_elimination'; s.hill = null; s.flags = []; s.units.forEach((u) => { delete u.carryingFlagOwner; }); renderGame(s); })()`));
  // The world map's action phase: the march sheet (two-digit counts) and the battle card (Roll once / Blitz) for a
  // territory with a long name, on a phone as a tap opens it.
  const actionSteps = [
    ['world action, march sheet', `tapTarget('move');`],
    ['world action, battle card', `const t = tapTarget('move', true); if (t) { renderGame(s); tapTarget('attack'); }`],
    // An F-35 over the enemy army: the strike card ("Attack with troops instead", the Army chip) with nothing picked,
    // and the battle card with "Fire ships/aircraft instead" with the army picked up.
    ['world action, strike card', `const t = tapTarget('move', true); if (t) { const e = s.units.find((u) => u.id === 'fit-enemy-0'); const air = createUnitFromRules(s, 1, 'f35', e.row, e.col, false); air.id = 'fit-air'; s.units.push(air); renderGame(s); clearSelectionState(); handleWorldTerritoryTap(currentGameState, e.row, e.col, false); }`],
    // Raiders and SEALs on both sides: the battle card's best-of-two note and starred dice counts.
    ['world action, battle card with Raiders and SEALs', `const t = tapTarget('move', true); if (t) { s.units.forEach((u) => { const m = /^fit-(marine|enemy)-(\\d+)$/.exec(u.id); if (m && Number(m[2]) < 4) u.type = Number(m[2]) % 2 ? 'seal' : 'marine_raider'; }); renderGame(s); tapTarget('attack'); }`],
    ['world action, battle card with aircraft', `const t = tapTarget('move', true); if (t) { const e = s.units.find((u) => u.id === 'fit-enemy-0'); const air = createUnitFromRules(s, 1, 'f35', e.row, e.col, false); air.id = 'fit-air'; s.units.push(air); renderGame(s); tapTarget('attack'); }`],
  ];
  for (const [step, code] of actionSteps) {
    await page.evaluate((code) => window.__nw.run(`(() => {
      if (typeof closeArmySheet === 'function') closeArmySheet();
      pendingBuildPlacementUnitType = null; clearSelectionState(); armedAttackTargetId = null; hideCombatPreview();
      const touch = isTouchInteraction; isTouchInteraction = () => true;
      const s = currentGameState;
      s.turn = 4; s.activePlayer = 1; s.phase = 'action'; s.winner = null; s.players[1].reinforcements = 0;
      s.units = s.units.filter((u) => !String(u.id).startsWith('fit-'));
      let home = s.units.find((u) => u.owner === 1 && WorldMap.isTroopOnLand(u, s));
      if (!home) {
        const c = WorldMap.getReinforcementCells(s, 1, areOwnersAllied)[0];
        home = createUnitFromRules(s, 1, 'marine', c.row, c.col, false);
        s.units.push(home);
      }
      const from = WorldMap.getTerritoryAt(s, home.row, home.col);
      for (let i = 0; i < 11; i += 1) s.units.push({ ...home, id: 'fit-marine-' + i, movedThisTurn: false, attackedThisTurn: false });
      s.units.forEach((u) => { if (u.owner === 1) { u.movedThisTurn = false; u.attackedThisTurn = false; } });
      renderGame(s);
      // Picks the army up and taps the first lit square of that kind; with enemy, first fills it with a long-named enemy army.
      function tapTarget(kind, enemy) {
        handleWorldTerritoryTap(currentGameState, home.row, home.col, true);
        getSelectionModel(currentGameState);
        const hit = [...getArmyTargets(currentGameState, { territoryId: from, owner: 1 }).entries()].find(([, t]) => t.kind === kind);
        if (!hit) return null;
        if (enemy) {
          const [r, c] = hit[0].split(',').map(Number);
          const cell = WorldMap.getTroopCell(s, hit[1].territoryId, 2, areOwnersAllied) || { row: r, col: c };
          for (let i = 0; i < 12; i += 1) s.units.push({ ...home, id: 'fit-enemy-' + i, owner: 2, row: cell.row, col: cell.col });
          s.players[2].name = 'Commodore Bartholomew';
          clearSelectionState(); closeArmySheet();
          return hit;
        }
        const [r, c] = hit[0].split(',').map(Number);
        handleWorldTerritoryTap(currentGameState, r, c, false);
        return hit;
      }
      ${code}
      isTouchInteraction = touch;
    })()`), code);
    const shown = await page.evaluate(() => { const c = document.querySelector('body > .combat-preview'); return c && !c.classList.contains('hidden') ? (c.querySelector('[data-risk-mode]') ? 'battle' : c.classList.contains('army-sheet') ? 'sheet' : 'card') : 'none'; });
    const want = /battle card/.test(step) ? 'battle' : /strike card/.test(step) ? 'card' : 'sheet';
    const keys = await page.evaluate(() => [...document.querySelectorAll('body > .combat-preview [data-risk-prefer], body > .combat-preview [data-risk-normal]')].map((b) => b.textContent));
    if (/strike card|with aircraft/.test(step) && !keys.length) failures.push(`${view.name}: ${step} has no switch key (troops instead / ships and aircraft instead)`);
    if (shown !== want) failures.push(`${view.name}: ${step} shows ${shown}`);
    if (/Raiders and SEALs/.test(step) && !(await page.evaluate(() => /keep the best/.test((document.querySelector('body > .combat-preview') || {}).textContent || '')))) failures.push(`${view.name}: ${step} has no best-of-two note`);
    await scan(page, view, step);
  }
  await context.close();
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`Text fit check FAILED (${failures.length} boxes).`);
  process.exit(1);
}
console.log(`Text fit check passed. (${VIEWS.length} screens, ${MINE.length + 7} views each)`);
