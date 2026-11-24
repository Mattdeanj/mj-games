import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove, applyResourcePhase, autoPlaceReinforcements, fortifyTroops, getValidMoves, isWorldMarineDropTile,
  placeReinforcement, unitRules, updateWinner, worldMapRules, canAttackTarget, resolveAttack,
} from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../../shared/world-map.js');

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeWorldState(units: Unit[]): GameState {
  const islands = worldMap.getTerritories().map((t: any) => ({ ...t, owner: null, value: t.value ?? 1, storedResources: 0, hasDock: false }));
  const size = worldMap.GRID_SIZE;
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  islands.forEach((island: any) => island.cells.forEach((c: any) => { grid[c.row][c.col] = 1; }));
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands, hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
}

const cellOf = (id: string, k = 0) => {
  const t = worldMap.getTerritories().find((x: any) => x.territoryId === id);
  return t.cells[k % t.cells.length];
};
const marine = (id: string, owner: 1 | 2, territory: string, k = 0) =>
  makeUnit({ id, type: 'marine', owner, ...cellOf(territory, k) });
const territoriesReached = (state: GameState, units: Unit | Unit[]) =>
  new Set(getValidMoves(units, state).map(([r, c]) => worldMap.getTerritoryAt(state, r, c) || 'WATER'));

describe('World map Risk rules', () => {
  it('troops cross water only on sea lanes and never wade in', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1)]);
    const reached = territoriesReached(state, state.units[0]);
    assert.ok(reached.has('north_africa'), 'Brazil-North Africa sea lane');
    assert.ok(reached.has('peru'));
    assert.ok(!reached.has('WATER'));
    assert.ok(!reached.has('congo'), 'one territory per turn');
  });

  it('a lone troop has to hold its territory', () => {
    const state = makeWorldState([marine('a', 1, 'peru')]);
    assert.deepEqual([...territoriesReached(state, state.units[0])], ['peru']);
  });

  it('troops in one territory march together, leaving one behind', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), marine('c', 1, 'brazil')]);
    const dest = cellOf('north_africa');
    assert.ok(!territoriesReached(state, state.units).has('north_africa'), 'all three cannot leave');
    const next = applyMove([state.units[0], state.units[1]], dest.row, dest.col, state);
    const moved = next.units.filter((u) => u.row === dest.row && u.col === dest.col);
    assert.equal(moved.length, 2);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, 1, 'troops took the territory');
  });

  it('cannot take a territory while enemy units are in it', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), marine('e', 2, 'north_africa', 2)]);
    const dest = cellOf('north_africa');
    const next = applyMove(state.units[0], dest.row, dest.col, state);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, null);
  });

  it('holding a continent gives its Risk bonus to place on your land', () => {
    const state = makeWorldState([]);
    state.islands.filter((i: any) => i.continent === 'australia').forEach((i) => { i.owner = 1; });
    const next = applyResourcePhase(state, 1);
    assert.equal(next.players[1].reinforcements, 2);
    const own = cellOf('eastern_australia');
    const enemy = cellOf('brazil');
    assert.ok(placeReinforcement(next, 1, enemy.row, enemy.col).error);
    const placed = placeReinforcement(next, 1, own.row, own.col).state;
    assert.equal(placed.players[1].reinforcements, 1);
    assert.equal(placed.units.filter((u) => u.type === 'marine').length, 1);
    autoPlaceReinforcements(placed, 1);
    assert.equal(placed.players[1].reinforcements, 0);
    assert.equal(placed.units.filter((u) => u.type === 'marine').length, 2);
    assert.ok(worldMapRules.isWorldState(placed));
  });

  it('computer players mass their continent Marines on one attack front', () => {
    const state = makeWorldState([]);
    // Black holds North America; Gray sits thinly in Venezuela and Kamchatka.
    state.islands.filter((i: any) => i.continent === 'north-america').forEach((i) => { i.owner = 1; });
    (state.islands.find((i: any) => i.territoryId === 'venezuela') as any).owner = 2;
    (state.islands.find((i: any) => i.territoryId === 'kamchatka') as any).owner = 2;
    const v = cellOf('venezuela');
    state.units.push({ id: 'g1', type: 'marine', owner: 2, row: v.row, col: v.col, hp: 1, maxHp: 1 } as any);
    const k = cellOf('kamchatka');
    for (let i = 0; i < 6; i += 1) state.units.push({ id: `g-k${i}`, type: 'marine', owner: 2, row: k.row, col: k.col, hp: 1, maxHp: 1 } as any);
    state.players[1].reinforcements = 6;
    const rules: any = worldMapRules;
    const staging = rules.pickStagingTerritory(state, 1, (_s: any, a: any, b: any) => a === b);
    assert.ok(staging && staging.defenders <= 1, `stage against a weak or empty neighbour, not the Kamchatka stack: ${JSON.stringify(staging)}`);
    autoPlaceReinforcements(state, 1, true);
    const where = state.units.filter((u) => u.owner === 1).map((u) => rules.getTerritoryAt(state, u.row, u.col));
    assert.equal(where.length, 6);
    assert.ok(where.filter((id: string) => id === staging.from).length >= 4, `most go to the front: ${where.join(',')}`);
  });

  it('teammates share a continent they hold together', () => {
    const state = makeWorldState([]);
    (state as any).players[3] = { bank: 0 };
    (state as any).teams = { 1: 1, 2: 2, 3: 1 };
    const europe = state.islands.filter((i: any) => i.continent === 'europe');
    europe.forEach((i: any, index: number) => { i.owner = index < 4 ? 1 : 3; });
    const p1 = applyResourcePhase(state, 1);
    const p3 = applyResourcePhase(state, 3 as any);
    // Europe is worth 5 over 7 territories: 4/7 and 3/7 of it, rounded up.
    assert.equal(p1.players[1].reinforcements, 3);
    assert.equal((p3.players as any)[3].reinforcements, 3);
    (state as any).teams = { 1: 1, 2: 2, 3: 3 };
    assert.equal(applyResourcePhase(state, 1).players[1].reinforcements || 0, 0, 'no share without a team');
  });

  it('regroups once per turn, through territory you hold, leaving one behind', () => {
    const state = makeWorldState([marine('a', 1, 'argentina'), marine('b', 1, 'argentina'), marine('c', 1, 'argentina')]);
    state.islands.filter((i: any) => i.continent === 'south-america').forEach((i) => { i.owner = 1; });
    const ve = cellOf('venezuela');
    assert.ok(fortifyTroops(state, 1, ['a', 'b'], ve.row, ve.col).error, 'only in the build phase');
    state.phase = 'build';
    assert.ok(fortifyTroops(state, 1, ['a', 'b', 'c'], ve.row, ve.col).error, 'one has to stay');
    const done = fortifyTroops(state, 1, ['a', 'b'], ve.row, ve.col);
    assert.equal(done.error, undefined);
    assert.equal(done.state.units.filter((u) => worldMap.getTerritoryAt(done.state, u.row, u.col) === 'venezuela').length, 2);
    const squares = new Set(done.state.units.filter((u) => worldMap.getTerritoryAt(done.state, u.row, u.col) === 'venezuela').map((u) => u.row + ',' + u.col));
    assert.equal(squares.size, 1, 'one army, one square');
    const na = cellOf('north_africa');
    assert.ok(fortifyTroops(done.state, 1, ['a'], ve.row, ve.col).error, 'once per turn');
    state.islands.find((i: any) => i.territoryId === 'north_africa')!.owner = 2;
    assert.ok(fortifyTroops(state, 1, ['a'], na.row, na.col).error, 'not into land you do not hold');
  });

  it('bought Marines can be raised on land you hold', () => {
    const state = makeWorldState([]);
    state.islands.find((i: any) => i.territoryId === 'peru')!.owner = 1;
    const pe = cellOf('peru');
    const br = cellOf('brazil');
    assert.ok(isWorldMarineDropTile(state, 1, pe.row, pe.col));
    assert.ok(!isWorldMarineDropTile(state, 1, br.row, br.col));
  });

  it('wins by holding every territory or by destroying the enemy', () => {
    const base = () => makeWorldState([marine('a', 1, 'peru'), marine('e', 2, 'japan')]);
    const held = base();
    held.islands.forEach((i: any) => { i.owner = 1; });
    updateWinner(held);
    assert.equal(held.winner, 1);
    const most = base();
    most.islands.forEach((i: any, k: number) => { i.owner = k === 0 ? 2 : 1; });
    updateWinner(most);
    assert.equal(most.winner, null);
    const wiped = base();
    wiped.units = wiped.units.filter((u) => u.owner !== 2);
    updateWinner(wiped);
    assert.equal(wiped.winner, 1);
  });

  it('territories you hold support aircraft within 4 squares', () => {
    const br = cellOf('brazil');
    const plane = makeUnit({ id: 'p', type: 'plane', owner: 1, row: br.row, col: br.col });
    const unheld = makeWorldState([plane]);
    const stuck = getValidMoves(plane, unheld).filter(([r, c]) => r !== br.row || c !== br.col);
    assert.equal(stuck.length, 0, 'no carrier, no territory: nowhere to fly');
    const held = makeWorldState([{ ...plane }]);
    held.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
    const moves = getValidMoves(held.units[0], held);
    assert.ok(moves.length > 5, 'can fly around its own territory');
    const brazilCells = worldMap.getTerritories().find((t: any) => t.territoryId === 'brazil').cells;
    assert.ok(moves.every(([r, c]) => brazilCells.some((cell: any) => Math.abs(cell.row - r) + Math.abs(cell.col - c) <= 4)));
  });

  it('enemy aircraft block a capture but do not occupy: boots on the ground are needed', () => {
    const na = cellOf('north_africa', 0);
    const na2 = cellOf('north_africa', 1);
    const plane = makeUnit({ id: 'ep', type: 'plane', owner: 2, row: na2.row, col: na2.col });
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), plane]);
    let next = applyMove(state.units[0], na.row, na.col, state);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, null, 'plane overhead blocks the capture');

    // Our own aircraft never take ground.
    const own = makeWorldState([makeUnit({ id: 'mp', type: 'plane', owner: 1, ...cellOf('brazil') })]);
    own.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
    next = applyMove(own.units[0], na.row, na.col, own);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, null, 'aircraft do not capture');

    // An enemy plane over land we hold does not stop reinforcements (except on its own square).
    const held = makeWorldState([{ ...plane }]);
    held.islands.find((i: any) => i.territoryId === 'north_africa')!.owner = 1;
    assert.ok(isWorldMarineDropTile(held, 1, na.row, na.col));
    assert.ok(!isWorldMarineDropTile(held, 1, na2.row, na2.col));
  });

  it('troops that take enemy territory keep attacking until they take unheld land', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), marine('c', 1, 'brazil'), marine('d', 1, 'brazil')]);
    ['north_africa', 'egypt'].forEach((id) => { state.islands.find((i: any) => i.territoryId === id)!.owner = 2; });
    state.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
    const na = cellOf('north_africa');
    let next = applyMove([state.units[0], state.units[1], state.units[2]], na.row, na.col, state);
    const fresh = next.units.filter((u) => ['a', 'b', 'c'].includes(u.id));
    assert.ok(fresh.every((u) => !u.movedThisTurn && !u.hasActed), 'took enemy North Africa: fresh again');
    const eg = cellOf('egypt');
    next = applyMove(fresh.slice(0, 2), eg.row, eg.col, next);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'egypt')!.owner, 1, 'chain continued into Egypt');
    // Only one can go on (one stays in Egypt), into unheld East Africa: that ends the run.
    const runner = next.units.find((u) => u.id === 'a')!;
    const ea = cellOf('east_africa');
    next = applyMove(runner, ea.row, ea.col, next);
    const after = next.units.find((u) => u.id === 'a')!;
    assert.equal(next.islands.find((i: any) => i.territoryId === 'east_africa')!.owner, 1);
    assert.ok(after.movedThisTurn, 'unheld land ends the run');
    // Ships and aircraft never get this.
    const ship = makeWorldState([makeUnit({ id: 'p', type: 'plane', owner: 1, ...cellOf('brazil') })]);
    ship.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
    ship.islands.find((i: any) => i.territoryId === 'north_africa')!.owner = 2;
    const flown = applyMove(ship.units[0], na.row, na.col, ship);
    assert.equal(flown.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, 2);
  });

  describe('Risk battles', () => {
    const allied = (state: GameState, a: any, b: any) => a === b;
    // Dice faces from a list: value 6 -> rng 0.99, value 1 -> rng 0.
    const dice = (faces: number[]) => { let i = 0; return () => (faces[i++ % faces.length] - 1) / 6 + 0.01; };
    const battle = (attackers: number, defenders: number) => {
      const units: Unit[] = [];
      for (let i = 0; i < attackers; i += 1) units.push(marine('a' + i, 1, 'brazil', i));
      for (let i = 0; i < defenders; i += 1) units.push(marine('d' + i, 2, 'north_africa', i));
      const state = makeWorldState(units);
      state.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
      state.islands.find((i: any) => i.territoryId === 'north_africa')!.owner = 2;
      return state;
    };
    const count = (state: GameState, owner: number, id: string) =>
      state.units.filter((u) => u.owner === owner && worldMap.getTerritoryAt(state, u.row, u.col) === id).length;

    it('a lone troop cannot attack across a border', () => {
      const state = battle(1, 1);
      assert.equal(canAttackTarget(state.units[0], state.units[1], state), false);
      const two = battle(2, 1);
      assert.equal(canAttackTarget(two.units[0], two.units[2], two), true);
    });

    it('3 dice against 2, highest pairs, attacker wins and moves all but one in', () => {
      const state = battle(4, 2);
      // Attacker rolls 6-6-6, defender 1-1: defender loses 2.
      const result = worldMap.resolveRiskBattle(state, 'a0', 'd0', 'blitz', allied, null, dice([6, 6, 6, 1, 1]));
      assert.equal(result.won, true);
      assert.equal(result.rounds.length, 1);
      assert.deepEqual(result.rounds[0].attack, [6, 6, 6]);
      assert.deepEqual(result.rounds[0].defend, [1, 1]);
      assert.equal(count(state, 2, 'north_africa'), 0);
      assert.equal(count(state, 1, 'north_africa'), 3);
      assert.equal(count(state, 1, 'brazil'), 1);
      assert.equal(state.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, 1);
    });

    it('ties go to the defender; blitz stops when only one troop is left at home', () => {
      const state = battle(4, 2);
      const result = worldMap.resolveRiskBattle(state, 'a0', 'd0', 'blitz', allied, null, dice([3]));
      assert.equal(result.won, false);
      assert.equal(count(state, 1, 'brazil'), 1, 'the troop at home survives');
      assert.equal(count(state, 2, 'north_africa'), 2, 'defenders untouched');
      assert.equal(result.attackLost, 3);
    });

    it('roll once fights a single round', () => {
      const state = battle(4, 3);
      const result = worldMap.resolveRiskBattle(state, 'a0', 'd0', 'round', allied, null, dice([6, 2, 2, 5, 1]));
      // 6-2-2 vs 5-1: 6>5 defender loses, 2>1 defender loses.
      assert.equal(result.rounds.length, 1);
      assert.equal(result.defendLost, 2);
      assert.equal(result.attackLost, 0);
      assert.equal(count(state, 2, 'north_africa'), 1);
    });

    it('goes through the engine attack, and aircraft against troops still use normal dice', () => {
      const state = battle(3, 1);
      const next = resolveAttack(['a0'], 'd0', state, 'risk_blitz');
      assert.ok(next.lastRiskBattle, 'troop battle recorded');
      const plane = makeUnit({ id: 'p', type: 'plane', owner: 1, ...cellOf('brazil', 2) });
      const air = battle(2, 1);
      air.units.push(plane);
      const shot = resolveAttack(['p'], 'd0', air);
      assert.equal(shot.lastRiskBattle, undefined, 'plane attack is not a Risk battle');
    });
  });

  it('armies gather on one square, and deploying several at once works', () => {
    const state = makeWorldState([marine('a', 1, 'brazil', 0), marine('b', 1, 'brazil', 1)]);
    state.islands.find((i: any) => i.territoryId === 'brazil')!.owner = 1;
    state.players[1].reinforcements = 5;
    const cell = cellOf('brazil', 1);
    const placed = placeReinforcement(state, 1, cell.row, cell.col, 4).state;
    assert.equal(placed.players[1].reinforcements, 1);
    const troops = placed.units.filter((u) => worldMap.getTerritoryAt(placed, u.row, u.col) === 'brazil');
    assert.equal(troops.length, 6);
    assert.equal(new Set(troops.map((u) => u.row + ',' + u.col)).size, 1, 'one army, one square');
  });

  describe('elite troops', () => {
    it('Raider dice roll two and keep the best; Raiders fall first', () => {
      const allied = (_state: GameState, a: any, b: any) => a === b;
      const dice = (faces: number[]) => { let i = 0; return () => (faces[i++ % faces.length] - 1) / 6 + 0.01; };
      const units: Unit[] = [marine('a0', 1, 'brazil'), marine('a1', 1, 'brazil'), marine('a2', 1, 'brazil')];
      units.push(makeUnit({ id: 'r', type: 'marine_raider', owner: 2, ...cellOf('north_africa') }));
      units.push(marine('d1', 2, 'north_africa', 1));
      const state = makeWorldState(units);
      // Attack 2 dice: 5,4. Defence: Raider slot rolls 2 and 6 (keeps 6), Marine rolls 1.
      const result = worldMap.resolveRiskBattle(state, 'a0', 'r', 'round', allied, null, dice([5, 4, 2, 6, 1]));
      assert.deepEqual(result.rounds[0].defend, [6, 1]);
      assert.equal(result.attackLost, 1, '5 loses to the Raider 6');
      assert.equal(result.defendLost, 1, '4 beats the Marine 1');
      assert.ok(!state.units.some((u) => u.id === 'r'), 'the Raider fell first');
      assert.ok(state.units.some((u) => u.id === 'd1'), 'the Marine is still there');
    });

    it('SEALs ashore fight like Raiders and still swim', () => {
      const allied = (_state: GameState, a: any, b: any) => a === b;
      const seal = makeUnit({ id: 's', type: 'seal', owner: 2, ...cellOf('north_africa') });
      const state = makeWorldState([marine('a0', 1, 'brazil'), marine('a1', 1, 'brazil'), seal]);
      assert.ok(worldMap.isRiskBattle(state.units[0], seal, state), 'Marines vs a SEAL ashore is a Risk battle');
      const armies = worldMap.getRiskArmies(state, state.units[0], seal, allied);
      assert.equal(worldMap.getRiskArmyMakeup(armies).defendRaiderDice, 1, 'the SEAL rolls best-of-two');
      const lone = makeWorldState([makeUnit({ id: 's2', type: 'seal', owner: 1, ...cellOf('brazil') })]);
      const reached = new Set(getValidMoves(lone.units[0], lone).map(([r, c]) => worldMap.getTerritoryAt(lone, r, c) || 'WATER'));
      assert.ok(reached.has('WATER'), 'a SEAL can slip back into the sea');
      assert.ok(!reached.has('argentina') && !reached.has('congo'), 'a lone SEAL holds its territory');
    });

    it('losses: Raiders first, then Marines, SEALs last', () => {
      const allied = (_state: GameState, a: any, b: any) => a === b;
      const dice = (faces: number[]) => { let i = 0; return () => (faces[i++ % faces.length] - 1) / 6 + 0.01; };
      const state = makeWorldState([
        makeUnit({ id: 's', type: 'seal', owner: 1, ...cellOf('brazil') }),
        makeUnit({ id: 'r', type: 'marine_raider', owner: 1, ...cellOf('brazil') }),
        marine('m', 1, 'brazil'), marine('m2', 1, 'brazil'),
        marine('d0', 2, 'north_africa'), marine('d1', 2, 'north_africa'),
      ]);
      // Every die a 1: the attacker loses both compared pairs.
      worldMap.resolveRiskBattle(state, 'm', 'd0', 'round', allied, null, dice([1]));
      const left = state.units.filter((u) => u.owner === 1).map((u) => u.id).sort();
      assert.equal(left.length, 2, 'two lost (one Raider, one Marine)');
      assert.ok(!left.includes('r'), 'the Raider fell first');
      assert.ok(left.includes('s'), 'the SEAL is the last to fall');
    });

    it('odds count SEALs and Raiders', () => {
      const plain = worldMap.getRiskBattleOdds({ marines: 4 }, { marines: 2 }, true).win;
      assert.ok(Math.abs(plain - worldMap.getRiskOdds(3, 2).win) < 1e-9, 'Marines-only matches classic Risk');
      const withSeal = worldMap.getRiskBattleOdds({ marines: 3, seals: 1 }, { marines: 2 }, true).win;
      assert.ok(withSeal > plain, 'a SEAL makes the army stronger');
    });
  });

  it('taking a territory takes its dock and income; only aircraft and ships can destroy it', () => {
    const na = cellOf('north_africa');
    const dock = makeUnit({ id: 'dk', type: 'dock', owner: 2, row: na.row, col: na.col });
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), dock]);
    const island = state.islands.find((i: any) => i.territoryId === 'north_africa')!;
    island.owner = 2;
    island.hasDock = true;
    island.row = na.row;
    island.col = na.col;
    assert.equal(canAttackTarget(state.units[0], dock, state), false, 'troops cannot attack a dock');
    const into = cellOf('north_africa', 1);
    const next = applyMove(state.units[0], into.row, into.col, state);
    const taken = next.islands.find((i: any) => i.territoryId === 'north_africa')!;
    assert.equal(taken.owner, 1, 'the dock did not stop the capture');
    assert.equal(taken.hasDock, true);
    assert.equal(next.units.find((u) => u.id === 'dk')!.owner, 1, 'the dock changed hands');
    const income = applyResourcePhase(next, 1);
    assert.ok((income.islands.find((i: any) => i.territoryId === 'north_africa')!.storedResources || 0) > 0 ||
      income.players[1].bank > next.players[1].bank, 'the new owner earns from it');
  });
  it('a one-square territory with only an enemy dock can be marched into and taken', () => {
    const jp = cellOf('japan');
    const dock = makeUnit({ id: 'dk', type: 'dock', owner: 2, row: jp.row, col: jp.col });
    const state = makeWorldState([marine('a', 1, 'kamchatka'), marine('b', 1, 'kamchatka', 1), dock]);
    const island = state.islands.find((i: any) => i.territoryId === 'japan')!;
    island.owner = 2;
    island.hasDock = true;
    const moves = getValidMoves(state.units[0], state).map(([r, c]) => `${r},${c}`);
    assert.ok(moves.includes(`${jp.row},${jp.col}`), 'Japan is reachable despite the dock');
    const next = applyMove(state.units[0], jp.row, jp.col, state);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'japan')!.owner, 1);
    assert.equal(next.units.find((u) => u.id === 'dk')!.owner, 1, 'the dock changed hands');
  });

  it('winning the battle for a one-square territory with an enemy dock moves the army in', () => {
    const realRandom = Math.random;
    // Attackers roll three sixes, the defender a one.
    const faces = [6, 6, 6, 1];
    let roll = 0;
    Math.random = () => (faces[roll++ % faces.length] - 1) / 6 + 0.01;
    try {
      const jp = cellOf('japan');
      const units = [
        ...[0, 1, 2, 3, 4].map((k) => marine(`a${k}`, 1, 'kamchatka', k)),
        makeUnit({ id: 'd0', type: 'marine', owner: 2, row: jp.row, col: jp.col }),
        makeUnit({ id: 'dk', type: 'dock', owner: 2, row: jp.row, col: jp.col }),
      ];
      const state = makeWorldState(units);
      const island = state.islands.find((i: any) => i.territoryId === 'japan')!;
      island.owner = 2;
      island.hasDock = true;
      const next = resolveAttack(['a0'], 'd0', state, 'risk_blitz');
      assert.equal(next.islands.find((i: any) => i.territoryId === 'japan')!.owner, 1, 'Japan taken');
      assert.ok(next.units.some((u) => u.owner === 1 && u.row === jp.row && u.col === jp.col && u.type === 'marine'), 'the army moved in');
      assert.equal(next.units.find((u) => u.id === 'dk')!.owner, 1, 'the dock changed hands');
    } finally {
      Math.random = realRandom;
    }
  });

  it('troops aboard a ship storm the shore with Risk dice and land when they win', () => {
    const allied = (_state: GameState, a: any, b: any) => a === b;
    const dice = (faces: number[]) => { let i = 0; return () => (faces[i++ % faces.length] - 1) / 6 + 0.01; };
    const ship = makeUnit({ id: 'sh', type: 'amphibious', owner: 1, row: 12, col: 7 });
    const aboard = ['m1', 'm2', 'm3'].map((id) => makeUnit({ id, type: 'marine', owner: 1, row: 12, col: 7, transportedByUnitId: 'sh' } as any));
    const build = () => {
      const state = makeWorldState([ship, ...aboard, marine('d0', 2, 'north_africa'), marine('d1', 2, 'north_africa')].map((u) => ({ ...u })));
      state.islands.find((i: any) => i.territoryId === 'north_africa')!.owner = 2;
      return state;
    };
    const state = build();
    const lead = state.units.find((u) => u.id === 'm1')!;
    const defender = state.units.find((u) => u.id === 'd0')!;
    assert.ok(worldMap.isRiskBattle(lead, defender, state), 'an assault from the sea is a Risk battle');
    assert.ok(canAttackTarget(lead, defender, state));
    const armies = worldMap.getRiskArmies(state, lead, defender, allied);
    assert.equal(armies.attackDice, 3, 'everyone aboard rolls (nobody stays home)');
    // 6-6-6 vs 1-1: both defenders fall in one round, all three storm ashore.
    const result = worldMap.resolveRiskBattle(state, 'm1', 'd0', 'blitz', allied, null, dice([6, 6, 6, 1, 1]));
    assert.equal(result.won, true);
    const ashore = state.units.filter((u) => u.owner === 1 && worldMap.getTerritoryAt(state, u.row, u.col) === 'north_africa');
    assert.equal(ashore.length, 3);
    assert.ok(ashore.every((u) => !u.transportedByUnitId));
    assert.equal(state.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, 1);
    // A failed assault: the troops die, the ship is untouched.
    const lost = build();
    const failed = worldMap.resolveRiskBattle(lost, 'm1', 'd0', 'blitz', allied, null, dice([1]));
    assert.equal(failed.won, false);
    assert.equal(lost.units.filter((u) => u.transportedByUnitId === 'sh').length, 0, 'all aboard fell');
    assert.ok(lost.units.some((u) => u.id === 'sh'), 'the ship survives');
    // Through the engine too.
    const viaEngine = resolveAttack(['m1'], 'd0', build(), 'risk_blitz');
    assert.ok(viaEngine.lastRiskBattle);
  });
  it('aircraft count territories over land: move and strike a territory at a time', () => {
    const v = cellOf('venezuela');
    const plane = makeUnit({ id: 'p', type: 'plane', owner: 1, row: v.row, col: v.col });
    const enemy = marine('e', 2, 'central_america');
    const state = makeWorldState([plane, enemy]);
    ['venezuela', 'brazil', 'peru', 'argentina'].forEach((id) => { state.islands.find((i: any) => i.territoryId === id)!.owner = 1; });
    assert.ok(canAttackTarget(state.units[0], state.units[1], state), 'plane over Venezuela hits the army in neighbouring Central America');
    const reached = new Set(getValidMoves(state.units[0], state).map(([r, c]) => worldMap.getTerritoryAt(state, r, c)).filter(Boolean));
    assert.ok(reached.has('argentina'), 'crosses land a territory at a time');
    // Troops hit aircraft over a neighbouring territory.
    const troops = makeWorldState([marine('a', 1, 'brazil'), makeUnit({ id: 'ep', type: 'plane', owner: 2, ...cellOf('venezuela') })]);
    assert.ok(canAttackTarget(troops.units[0], troops.units[1], troops), 'troops shoot at a plane over a bordering territory');
  });
  it('troops counterattack a plane striking them from a bordering territory', () => {
    const v = cellOf('venezuela');
    const state = makeWorldState([makeUnit({ id: 'p', type: 'plane', owner: 1, row: v.row, col: v.col }), marine('e', 2, 'central_america')]);
    state.islands.find((i: any) => i.territoryId === 'venezuela')!.owner = 1;
    const realRandom = Math.random;
    try {
      // Attack misses (low roll), counterattack hits (high roll).
      const rolls = [0.01, 0.99];
      Math.random = () => rolls.shift() ?? 0.99;
      const next = resolveAttack(['p'], 'e', state);
      assert.ok(next.log.some((line) => /Counterattack roll/.test(line)), 'a counterattack was rolled');
      assert.ok(!next.log.some((line) => /attacker out of range/.test(line)));
    } finally {
      Math.random = realRandom;
    }
  });
  it('a comrade avenges a troop killed by aircraft; stealth aircraft without a drone are spared', () => {
    const v = cellOf('venezuela');
    const setup = (type: any) => {
      const state = makeWorldState([makeUnit({ id: 'p', type, owner: 1, row: v.row, col: v.col }), marine('e1', 2, 'central_america'), marine('e2', 2, 'central_america')]);
      state.islands.find((i: any) => i.territoryId === 'venezuela')!.owner = 1;
      return state;
    };
    const realRandom = Math.random;
    try {
      Math.random = () => 0.99; // every roll hits
      const next = resolveAttack(['p'], 'e1', setup('plane'));
      assert.ok(!next.units.some((u) => u.id === 'e1'), 'the Marine fell');
      assert.ok(next.log.some((line) => /avenge the fallen/.test(line)), 'its comrade fired back');
      assert.ok(!next.units.some((u) => u.id === 'p'), 'and shot the plane down');
      const stealth = resolveAttack(['p'], 'e1', setup('f35'));
      assert.ok(!stealth.log.some((line) => /avenge the fallen|Counterattack roll/.test(line)), 'stealth: no counterattack');
      // Alone: nobody left to avenge.
      const alone = makeWorldState([makeUnit({ id: 'p', type: 'plane', owner: 1, row: v.row, col: v.col }), marine('e1', 2, 'central_america')]);
      const lone = resolveAttack(['p'], 'e1', alone);
      assert.ok(lone.units.some((u) => u.id === 'p'), 'no comrades, no counterattack');
    } finally {
      Math.random = realRandom;
    }
  });
});
