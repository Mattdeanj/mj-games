/**
 * Checks that a speed-up in the computer's scoring changed no decision: plays computer-only
 * games and, before every choice, scores each legal action twice, once with the current code
 * and once with a reference copy of the functions named below (the code before the change),
 * and fails on any score that differs.
 *
 *   node tests/e2e/cpu-same-scores.mjs          (GAMES=3 TURNS=12 by default)
 *
 * The reference copies live in REFERENCE: replace them with the old bodies when you change
 * one of the scoring helpers for speed.
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const GAMES = Number(process.env.GAMES || 3);
const TURNS = Number(process.env.TURNS || 12);

// The functions as they were before the speed-ups, swapped in to score every action a second time.
// Before 2026-12-11 06:05: targeting rules first, then dice, then range.
// Before 2026-12-11 08:00: canTargetUnit asked for drone coverage up front; getAttackableTargets
// ran the targeting rules before the range test.
const REFERENCE_NAMES = ['canCpuUnitHitTargetNow', 'canTargetUnit', 'getAttackableTargets'];
const REFERENCE = `
  canCpuUnitHitTargetNow = function (unit, target, state) {
    return canAttackTarget(unit, target, state) &&
      getUnitAttackDice(unit, target, state) > 0 &&
      getDistance(unit.row, unit.col, target.row, target.col) <= getUnitAttackRange(unit, target, state);
  };
canTargetUnit = function (attacker, target, state = currentGameState) {
  const rule = currentUnitRules?.[attacker.type];
  const targetRule = currentUnitRules?.[target.type];
  const targetDistance = Math.abs(attacker.row - target.row) + Math.abs(attacker.col - target.col);
  const droneCoverage = hasAlliedSeaGuardianCoverageAtTile(state, attacker.owner, target.row, target.col);

  if (isUnitEmbarkedOnSubmergedSubmarine(state, attacker)) {
    return false;
  }

  if (attacker.type === 'iceberg' || target.type === 'iceberg' || target.type === 'mine') {
    return false;
  }

  if (target.dockedOnCarrierId || target.transportedByUnitId) {
    return false;
  }

  if (target.type === 'submarine' && target.submerged) {
    if (!droneCoverage) {
      return false;
    }
    if (rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }

  if (areOwnersAllied(state, attacker.owner, target.owner)) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (target.isAircraft && rule?.canAttackAir === false) {
    return false;
  }

  if (target.type === 'submarine' && !target.submerged && rule?.canAttackSub === false) {
    return false;
  }

  const ignoreStealthRestriction =
    (droneCoverage &&
    ((target.type !== 'submarine') || !target.submerged)) ||
    isAircraftUnderCruiserRadar(state, attacker.owner, target);

  if (targetRule?.stealthAdjacentOnly && !ignoreStealthRestriction) {
    if (target.type !== 'flag_bridge' && rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }

  if (isZombieOwner(state, attacker.owner)) {
    if (targetDistance > 1) {
      return false;
    }
  }

  return true;
}
;
  getAttackableTargets = function (unit, state) {
    if (!canUnitInitiateManualAttack(unit)) {
      return [];
    }

  return state.units.filter((candidate) => {
    if (areOwnersAllied(state, candidate.owner, unit.owner)) {
      return false;
    }

      if (!canAttackTarget(unit, candidate, state)) {
        return false;
      }

      const distance = Math.abs(candidate.row - unit.row) + Math.abs(candidate.col - unit.col);
      return (
        getUnitAttackDice(unit, candidate, state) > 0 &&
        distance <= getUnitAttackRange(unit, candidate, state)
      );
    });
  };
`;

const { server, url } = await startTestServer(Number(process.env.PORT || 3221));
const browser = await launchBrowser();
let failed = false;
const setups = [
  { name: '4 fleets, levels 2-5', settings: { localPlayerCount: 4, opponentType: 'cpu', seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' }, cpuLevels: { 1: 2, 2: 3, 3: 4, 4: 5 } } },
  { name: 'open ocean, Hard vs level 5', settings: { boardLayoutMode: 'open_ocean', localPlayerCount: 2, opponentType: 'cpu', seatModes: { 1: 'cpu', 2: 'cpu' }, cpuLevels: { 1: 3, 2: 5 } } },
  { name: 'world map, 3 fleets', settings: { boardLayoutMode: 'world_map', localPlayerCount: 3, opponentType: 'cpu', seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu' }, cpuLevels: { 1: 3, 2: 4, 3: 2 } } },
].slice(0, GAMES);

for (const setup of setups) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(timeCompressionScript(50));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}/?hook=1&premium=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate((settings) => window.__nw.start(settings, { allCpu: true }), setup.settings);
  await page.evaluate(({ reference, names }) => window.__nw.run(`
    window.__cmp = { choices: 0, actions: 0, diffs: [] };
    const current = { ${names.map((name) => `${name}: ${name}`).join(', ')} };
    const scoreAll = (state, difficulty) => getLegalActions(state, state.activePlayer).map((action) => {
      try { return evaluateAction(state, action, difficulty); } catch (error) { return 'threw'; }
    });
    const realChoose = chooseCpuAction;
    chooseCpuAction = function (state, difficulty) {
      if (window.__cmp.choices < 4000) {
        const now = scoreAll(state, difficulty);
        ${reference}
        const before = scoreAll(state, difficulty);
        ${names.map((name) => `${name} = current.${name};`).join(' ')}
        window.__cmp.choices += 1;
        window.__cmp.actions += now.length;
        now.forEach((score, i) => {
          if (score !== before[i] && window.__cmp.diffs.length < 5) {
            window.__cmp.diffs.push({ turn: state.turnNumber, action: getLegalActions(state, state.activePlayer)[i], now: score, before: before[i] });
          }
        });
      }
      return realChoose.apply(this, arguments);
    };
    1`), { reference: REFERENCE, names: REFERENCE_NAMES });
  for (let i = 0; i < 600; i += 1) {
    await page.waitForTimeout(250);
    const done = await page.evaluate((turns) => {
      const state = window.__nw.state;
      return !state || Boolean(state.winner) || (state.turnNumber || state.turn || 0) >= turns;
    }, TURNS);
    if (done) break;
  }
  const result = await page.evaluate(() => ({ ...window.__cmp, turn: window.__nw.state?.turnNumber || window.__nw.state?.turn }));
  const ok = result.diffs.length === 0 && result.choices > 20 && errors.length === 0;
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${setup.name}: ${result.choices} choices, ${result.actions} actions scored, reached turn ${result.turn}`);
  if (result.diffs.length) console.log(JSON.stringify(result.diffs, null, 1));
  if (errors.length) console.log('page errors:', errors.slice(0, 3));
  await context.close();
}
await browser.close();
server.close();
console.log(failed ? 'CPU scores changed.' : 'Same scores for every action.');
process.exit(failed ? 1 : 0);
