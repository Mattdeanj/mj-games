import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { updateWinner, applyResourcePhase } from '../gameEngine';
import { createInitialGameState, normalizeGameSetupSettings } from '../roomManager';
import type { GameState } from '../../shared/types';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const WorldMap = require('../../shared/world-map.js');

const start = (objectiveMode = 'carrier_elimination') =>
  createInitialGameState({ boardLayoutMode: 'three_isles', objectiveMode } as never) as GameState;

describe('Three Isles map', () => {
  it('is a normal-size board with 9 Risk territories on three islands', () => {
    const state = start();
    assert.equal(normalizeGameSetupSettings({ boardLayoutMode: 'three_isles' } as never).boardLayoutMode, 'three_isles');
    assert.equal(state.grid.length, 11);
    assert.equal(state.islands.length, 9);
    assert.ok(WorldMap.isWorldState(state));
    const byContinent: Record<string, number> = {};
    state.islands.forEach((island) => { byContinent[island.continent as string] = (byContinent[island.continent as string] || 0) + 1; });
    assert.deepEqual(byContinent, { 'isles-west': 2, 'isles-east': 2, 'isles-crown': 5 });
  });

  it('puts one small island near each shipyard', () => {
    const state = start();
    const yard = (player: number) => state.shipyards!.find((s) => s.player === player)!;
    const nearest = (continent: string, player: number) => Math.min(...state.islands
      .filter((island) => island.continent === continent)
      .flatMap((island) => island.cells!.map((cell) => Math.abs(cell.row - yard(player).row) + Math.abs(cell.col - yard(player).col))));
    assert.ok(nearest('isles-west', 1) < nearest('isles-west', 2));
    assert.ok(nearest('isles-east', 2) < nearest('isles-east', 1));
  });

  it('has a landlocked Citadel at the heart of the Crown Isle', () => {
    const state = start();
    const citadel = state.islands.find((island) => island.territoryId === 'isles_citadel')!;
    citadel.cells!.forEach((cell) => {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
        assert.equal(state.grid[cell.row + dr][cell.col + dc], 1, 'every side is land');
      });
    });
    assert.deepEqual(
      ['isles_north', 'isles_east', 'isles_south', 'isles_west'].map((id) => WorldMap.areTerritoriesAdjacent('isles_citadel', id)),
      [true, true, true, true],
    );
    assert.equal(WorldMap.areTerritoriesAdjacent('isles_drift', 'isles_north'), false, 'islands do not touch');
  });

  it('King of the Hill uses the Citadel', () => {
    const state = start('king_of_hill');
    assert.equal(WorldMap.getTerritoryAt(state, state.hill!.row, state.hill!.col), 'isles_citadel');
  });

  it('King of the Hill: holding the Citadel scores, no dock needed', () => {
    const state = start('king_of_hill');
    const citadel = state.islands.find((island) => island.territoryId === 'isles_citadel')!;
    citadel.owner = 1;
    citadel.hasDock = false;
    state.activePlayer = 1;
    const next = applyResourcePhase(state, 1);
    assert.equal(next.hillPoints?.[1], 1);
  });

  it('holding every territory wins, in any mode', () => {
    const state = start('capture_flag');
    state.islands.forEach((island) => { island.owner = 1; });
    state.islands[0].owner = 2;
    updateWinner(state);
    assert.equal(state.winner ?? null, null);
    state.islands[0].owner = 1;
    updateWinner(state);
    assert.equal(state.winner, 1);
  });
});
