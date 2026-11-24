import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, updateWinner } from '../gameEngine';
import { normalizeGameSetupSettings, getRematchSettings } from '../roomManager';
import type { Unit, GameState, UnitType } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../../shared/world-map.js');

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 | 3 | 4 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeState(units: Unit[], extra: Partial<GameState> = {}, world = false): GameState {
  const size = world ? worldMap.GRID_SIZE : 12;
  const islands = world
    ? worldMap.getTerritories().map((t: any) => ({ ...t, owner: null, value: t.value ?? 1, storedResources: 0, hasDock: false }))
    : [{ row: 5, col: 5, value: 1, owner: null, hasDock: false, hasTower: false, storedResources: 0 }];
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands, hill: null, hillPoints: { 1: 0, 2: 0 }, flagPoints: { 1: 0, 2: 0 }, piratePoints: { 1: 0, 2: 0 },
    shipyards: [], droppedResources: [], flags: [],
    grid, log: [], winner: null,
    ...extra,
  } as unknown as GameState;
}

const holdAll = (state: GameState, owner: 1 | 2) => {
  state.islands.forEach((island) => { if (island.territoryId) island.owner = owner; });
};

describe('Win conditions: Domination and the world map', () => {
  it('Domination is a mode of its own and plays on any map', () => {
    for (const map of ['random', 'open_ocean', 'strait', 'arctic', 'world_map'] as const) {
      const settings = normalizeGameSetupSettings({ objectiveMode: 'domination', boardLayoutMode: map } as any);
      assert.equal(settings.objectiveMode, 'domination', map);
      assert.equal(settings.boardLayoutMode, map);
    }
  });

  it('every mode but Harbor Town keeps its own rules on the world map', () => {
    for (const mode of ['carrier_elimination', 'capture_flag', 'king_of_hill', 'smear_engineer', 'pirate_killer', 'zombie', 'gauntlet'] as const) {
      const settings = normalizeGameSetupSettings({ objectiveMode: mode, boardLayoutMode: 'world_map' } as any);
      assert.equal(settings.objectiveMode, mode);
      assert.equal(settings.boardLayoutMode, 'world_map');
    }
    const harbor = normalizeGameSetupSettings({ objectiveMode: 'harbor_town', boardLayoutMode: 'world_map' } as any);
    assert.equal(harbor.boardLayoutMode, 'random');
  });

  it('Domination: nobody wins while both sides have anything left, even just a dock', () => {
    const state = makeState([
      makeUnit({ id: 'a', type: 'destroyer', owner: 1, row: 1, col: 1 }),
      makeUnit({ id: 'b', type: 'dock', owner: 2, row: 5, col: 5 }),
    ], { objectiveMode: 'domination' });
    updateWinner(state);
    assert.equal(state.winner, null);
  });

  it('Domination: the last side standing wins, carriers or not', () => {
    const state = makeState([
      makeUnit({ id: 'a', type: 'submarine', owner: 1, row: 1, col: 1 }),
      makeUnit({ id: 'm', type: 'mine', owner: 2, row: 3, col: 3 }),
    ], { objectiveMode: 'domination' });
    updateWinner(state);
    assert.equal(state.winner, 1, 'a mine does not keep a side alive');
  });

  it('Domination: allies win together', () => {
    const state = makeState([
      makeUnit({ id: 'a', type: 'destroyer', owner: 1 }),
      makeUnit({ id: 'c', type: 'destroyer', owner: 3 }),
    ], {
      objectiveMode: 'domination',
      players: { 1: { bank: 0 }, 2: { bank: 0 }, 3: { bank: 0 }, 4: { bank: 0 } },
      teams: { 1: 1, 2: 2, 3: 1, 4: 2 },
    } as any);
    updateWinner(state);
    assert.ok(state.winner === 1 || state.winner === 3);
  });

  it('Carrier Hunt keeps its rule: losing every carrier loses, even with other ships left', () => {
    const state = makeState([
      makeUnit({ id: 'c1', type: 'carrier', owner: 1 }),
      makeUnit({ id: 'd2', type: 'destroyer', owner: 2 }),
    ], { objectiveMode: 'carrier_elimination' });
    updateWinner(state);
    assert.equal(state.winner, 1);
  });

  it('World map, any mode: holding every territory wins', () => {
    const state = makeState([
      makeUnit({ id: 'f1', type: 'destroyer', owner: 1 }),
      makeUnit({ id: 'c2', type: 'carrier', owner: 2 }),
      makeUnit({ id: 'c1', type: 'carrier', owner: 1 }),
    ], { objectiveMode: 'capture_flag', winRules: 2 }, true);
    updateWinner(state);
    assert.equal(state.winner, null, 'nothing held yet');
    holdAll(state, 2);
    updateWinner(state);
    assert.equal(state.winner, 2);
  });

  it('World map, Carrier Hunt: sinking every enemy carrier also wins', () => {
    const state = makeState([
      makeUnit({ id: 'c1', type: 'carrier', owner: 1 }),
      makeUnit({ id: 'm2', type: 'marine', owner: 2 }),
    ], { objectiveMode: 'carrier_elimination', winRules: 2 }, true);
    updateWinner(state);
    assert.equal(state.winner, 1);
  });

  it('World map, Domination: wipe-out or territories', () => {
    const state = makeState([
      makeUnit({ id: 'c1', type: 'carrier', owner: 1 }),
      makeUnit({ id: 'm2', type: 'marine', owner: 2 }),
    ], { objectiveMode: 'domination', winRules: 2 }, true);
    updateWinner(state);
    assert.equal(state.winner, null, 'a lone Marine keeps the enemy in the fight');
    state.units = state.units.filter((unit) => unit.owner === 1);
    updateWinner(state);
    assert.equal(state.winner, 1);
  });

  it('World map games from before keep "territories or wipe-out"', () => {
    const state = makeState([
      makeUnit({ id: 'c1', type: 'destroyer', owner: 1 }),
      makeUnit({ id: 'm2', type: 'marine', owner: 2 }),
    ], { objectiveMode: 'carrier_elimination' }, true);
    updateWinner(state);
    assert.equal(state.winner, null, 'no carriers anywhere, but the old rules ignore carriers');
    state.units = state.units.filter((unit) => unit.owner === 1);
    updateWinner(state);
    assert.equal(state.winner, 1);
  });
});

describe('Who moves first', () => {
  it('any seat can lead a lobby game; missions and wave modes always start with player 1', () => {
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 2 } as any).firstPlayer, 2);
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 3, localPlayerCount: 3 } as any).firstPlayer, 3);
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 3 } as any).firstPlayer, 1, 'no seat 3 in a 2-player game');
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 2, objectiveMode: 'gauntlet' } as any).firstPlayer, 1);
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 2, objectiveMode: 'harbor_town' } as any).firstPlayer, 1);
    assert.equal(normalizeGameSetupSettings({ firstPlayer: 2, scenarioSetup: { bonusResources: { 1: 5 } } } as any).firstPlayer, 1);
    assert.equal(normalizeGameSetupSettings({} as any).firstPlayer, 1);
  });

  it('a rematch passes the first move to the next seat', () => {
    const settings = normalizeGameSetupSettings({ localPlayerCount: 3, firstPlayer: 3 } as any);
    const state = makeState([], { firstPlayer: 3, setupSettings: settings, players: { 1: { bank: 0 }, 2: { bank: 0 }, 3: { bank: 0 } } } as any);
    assert.equal(getRematchSettings(state).firstPlayer, 1, 'after green comes black');
    const two = makeState([], { firstPlayer: 1, setupSettings: normalizeGameSetupSettings({}) } as any);
    assert.equal(getRematchSettings(two).firstPlayer, 2);
  });
});
