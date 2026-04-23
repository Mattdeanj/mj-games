import { readFileSync } from 'node:fs';
import type { Unit, GameState, UnitRule, GameConfig, MapData, UnitType } from '../shared/types';
import { resolveProjectPath } from './paths';

type MovementApi = {
  getUnitMovementAllowance: (unit: Unit, unitRules: Record<string, UnitRule>) => number;
  getGroupMovementAllowance: (
    unitOrGroup: Unit | Unit[],
    unitRules: Record<string, UnitRule>,
  ) => number;
  canUnitInitiateMovement: (unitOrGroup: Unit | Unit[]) => boolean;
  canUnitEndOnTile: (
    unitOrGroup: Unit | Unit[],
    row: number,
    col: number,
    state: GameState,
    options: { unitRules: Record<string, UnitRule>; config: GameConfig },
  ) => boolean;
  getValidMoves: (
    unitOrGroup: Unit | Unit[],
    state: GameState,
    options: { unitRules: Record<string, UnitRule>; config: GameConfig },
  ) => [number, number][];
  applyPostMoveEffects: (
    state: GameState,
    unitOrGroup: Unit | Unit[],
    mapData: MapData,
  ) => GameState;
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const movement: MovementApi = require('../shared/movement.js');

// ---------------------------------------------------------------------------
// Rules loaded at module level — all game functions read from these.
// ---------------------------------------------------------------------------
const unitRules: Record<string, UnitRule> = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'units.json'), 'utf-8'),
);
const config: GameConfig = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'config.json'), 'utf-8'),
);
const mapData: MapData = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'map.json'), 'utf-8'),
);

export { unitRules, config, mapData };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    players: {
      1: { ...state.players[1] },
      2: { ...state.players[2] },
    },
    units: state.units.map((unit) => ({ ...unit })),
    islands: state.islands.map((island) => ({ ...island })),
    droppedResources: state.droppedResources.map((pile) => ({ ...pile })),
    grid: state.grid.map((row) => [...row]),
    log: [...state.log],
  };
}

export function getTileUnits(state: GameState, row: number, col: number): Unit[] {
  return state.units.filter((unit) => unit.row === row && unit.col === col);
}

export function getMovementAllowance(unit: Unit): number {
  return movement.getUnitMovementAllowance(unit, unitRules);
}

function getAttackRange(unit: Unit): number {
  return unitRules[unit.type]?.range ?? 0;
}

export function canTargetUnit(attacker: Unit, target: Unit): boolean {
  if (target.type === 'submarine') {
    const rule = unitRules[attacker.type];
    if (rule?.canAttackSub === false) {
      return false;
    }
    if (manhattanDistance(attacker.row, attacker.col, target.row, target.col) > 1) {
      return false;
    }
  }
  return true;
}

function getAttackDice(unit: Unit): number {
  return unitRules[unit.type]?.attackDice ?? 0;
}

function getCounterattackDice(unit: Unit): number {
  return unitRules[unit.type]?.counterattackDice ?? 0;
}

export function manhattanDistance(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): number {
  return Math.abs(rowA - rowB) + Math.abs(colA - colB);
}

export function isOrthogonallyAdjacent(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): boolean {
  return manhattanDistance(rowA, colA, rowB, colB) === 1;
}

// ---------------------------------------------------------------------------
// Movement — BFS
// ---------------------------------------------------------------------------

export function canUnitEndOnTile(
  unitOrGroup: Unit | Unit[],
  row: number,
  col: number,
  state: GameState,
): boolean {
  return movement.canUnitEndOnTile(unitOrGroup, row, col, state, { unitRules, config });
}

export function getValidMoves(unitOrGroup: Unit | Unit[], state: GameState): [number, number][] {
  return movement.getValidMoves(unitOrGroup, state, { unitRules, config });
}

export function applyMove(
  unitOrGroup: Unit | Unit[],
  row: number,
  col: number,
  state: GameState,
): GameState {
  const group = Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];
  const nextState = cloneGameState(state);
  const originRow = group[0]?.row;
  const originCol = group[0]?.col;
  const units = group
    .map((unit) => nextState.units.find((candidate) => candidate.id === unit.id))
    .filter((unit): unit is Unit => Boolean(unit));

  if (
    units.length !== group.length ||
    !movement.canUnitInitiateMovement(units) ||
    !canUnitEndOnTile(units, row, col, nextState) ||
    !getValidMoves(units, nextState).some(([moveRow, moveCol]) => moveRow === row && moveCol === col)
  ) {
    nextState.log.push(`Illegal move rejected at (${row}, ${col}).`);
    return nextState;
  }

  const sameTile = units.every((unit) => unit.row === row && unit.col === col);
  if (sameTile) {
    return nextState;
  }

  const movementAllowance =
    units.length === 1
      ? movement.getUnitMovementAllowance(units[0], unitRules)
      : movement.getGroupMovementAllowance(units, unitRules);
  const distance = manhattanDistance(units[0].row, units[0].col, row, col);

  units.forEach((unit) => {
    unit.row = row;
    unit.col = col;

    if (units.length === 1 && unit.isAircraft) {
      if (unit.aircraftActionStage === 'attacked') {
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else {
        unit.hasActed = false;
        unit.remainingMove = Math.max(movementAllowance - distance, 0);
        unit.aircraftActionStage = 'moved';
      }
    } else {
      unit.hasActed = true;
    }
  });

  if (units.length === 1 && typeof originRow === 'number' && typeof originCol === 'number') {
    nextState.log.push(
      `Player ${units[0].owner} ${units[0].type} moved from (${originRow}, ${originCol}) to (${row}, ${col}).`,
    );
  } else if (typeof originRow === 'number' && typeof originCol === 'number') {
    nextState.log.push(
      `Player ${units[0]?.owner ?? state.activePlayer} moved ${units.length} units from (${originRow}, ${originCol}) to (${row}, ${col}).`,
    );
  }

  return movement.applyPostMoveEffects(nextState, units, mapData);
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

function removeDestroyedUnits(state: GameState): void {
  state.units
    .filter((unit) => unit.hp <= 0 && unit.cargo > 0)
    .forEach((unit) => {
      const existingPile = state.droppedResources.find(
        (pile) => pile.row === unit.row && pile.col === unit.col,
      );

      if (existingPile) {
        existingPile.amount += unit.cargo;
      } else {
        state.droppedResources.push({
          row: unit.row,
          col: unit.col,
          amount: unit.cargo,
        });
      }

      state.log.push(`${unit.cargo} resources dropped at (${unit.row}, ${unit.col}).`);
    });

  state.units = state.units.filter((unit) => unit.hp > 0);
}

function updateWinner(state: GameState): void {
  const player1CarrierAlive = state.units.some(
    (unit) => unit.owner === 1 && unit.type === 'carrier',
  );
  const player2CarrierAlive = state.units.some(
    (unit) => unit.owner === 2 && unit.type === 'carrier',
  );

  if (!player1CarrierAlive && player2CarrierAlive) {
    state.winner = 2;
  } else if (!player2CarrierAlive && player1CarrierAlive) {
    state.winner = 1;
  } else if (!player1CarrierAlive && !player2CarrierAlive) {
    state.winner = null;
  }
}

export { updateWinner };

export function resolveAttack(
  attackerIds: string[],
  targetId: string,
  state: GameState,
): GameState {
  const nextState = cloneGameState(state);
  const attackers = attackerIds
    .map((id) => nextState.units.find((u) => u.id === id))
    .filter((u): u is Unit => u !== undefined);
  const target = nextState.units.find((u) => u.id === targetId);

  if (attackers.length === 0 || !target || nextState.winner) {
    return nextState;
  }

  const primaryAttacker = attackers[0];
  const totalAttackDice = attackers.reduce((sum, a) => sum + getAttackDice(a), 0);
  let totalDamage = 0;

  nextState.log.push(
    `Player ${primaryAttacker.owner} attacks Player ${target.owner} ${target.type} with ${totalAttackDice} die${totalAttackDice === 1 ? '' : 's'}.`,
  );

  // Roll attack dice
  for (let i = 0; i < totalAttackDice; i++) {
    const roll = Math.random();
    const isHit = roll >= config.diceHitChance;
    if (isHit) {
      totalDamage += 1;
    }
    nextState.log.push(`Attack roll ${i + 1}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);
  }

  // Escort rule — destroyers absorb ALL incoming damage, no overflow
  let damageForTarget = totalDamage;
  const escortDestroyers = getTileUnits(nextState, target.row, target.col).filter(
    (u) => u.owner === target.owner && u.type === 'destroyer',
  );

  if (escortDestroyers.length > 0 && totalDamage > 0) {
    let remainingDamage = totalDamage;
    escortDestroyers.forEach((destroyer, index) => {
      const remainingDestroyers = escortDestroyers.length - index;
      const assignedDamage = Math.ceil(remainingDamage / remainingDestroyers);
      const appliedDamage = Math.min(assignedDamage, destroyer.hp);
      destroyer.hp -= appliedDamage;
      remainingDamage -= assignedDamage;

      nextState.log.push(
        `Escort rule: destroyer ${destroyer.id} absorbed ${appliedDamage} damage.`,
      );
    });

    // Escorts consume all assigned damage — nothing overflows to the target
    damageForTarget = 0;
  }

  if (target.hp > 0 && damageForTarget > 0) {
    target.hp -= damageForTarget;
  }

  nextState.log.push(
    `Player ${primaryAttacker.owner} ${primaryAttacker.type} attacked Player ${target.owner} ${target.type} for ${damageForTarget} damage.`,
  );

  if (target.hp <= 0) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  // Counterattack
  const survivingTarget = nextState.units.find((u) => u.id === targetId);
  const canCounterattack = isOrthogonallyAdjacent(
    primaryAttacker.row,
    primaryAttacker.col,
    target.row,
    target.col,
  );
  const noCounterattack =
    !survivingTarget ||
    (primaryAttacker.isAircraft && target.type === 'submarine') ||
    getCounterattackDice(target) === 0 ||
    !canCounterattack;

  if (noCounterattack) {
    if (survivingTarget) {
      if (!canCounterattack) {
        nextState.log.push('Counterattack: none (attacker out of range).');
      } else {
        nextState.log.push('Counterattack: none.');
      }
    } else {
      nextState.log.push('Counterattack: defender destroyed.');
    }
  } else {
    const counterRoll = Math.random();
    const counterHit = counterRoll >= config.diceHitChance;
    const updatedPrimaryAttacker = nextState.units.find((u) => u.id === primaryAttacker.id);

    nextState.log.push(
      `Counterattack roll: ${counterHit ? 'hit' : 'miss'} (${counterRoll.toFixed(2)}).`,
    );

    if (counterHit && updatedPrimaryAttacker) {
      updatedPrimaryAttacker.hp -= 1;
      nextState.log.push(
        `Counterattack: Player ${target.owner} ${target.type} hit Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} for 1 damage.`,
      );

      if (updatedPrimaryAttacker.hp <= 0) {
        nextState.log.push(
          `Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} was destroyed by counterattack.`,
        );
      }
    } else {
      nextState.log.push('Counterattack: miss.');
    }

    removeDestroyedUnits(nextState);
  }

  // Mark attackers as having acted
  attackerIds.forEach((id) => {
    const attacker = nextState.units.find((u) => u.id === id);
    if (attacker) {
      if (attacker.isAircraft) {
        attacker.hasActed = false;
        attacker.remainingMove = typeof attacker.remainingMove === 'number'
          ? attacker.remainingMove
          : getMovementAllowance(attacker);
        attacker.aircraftActionStage = 'attacked';
      } else {
        attacker.hasActed = true;
      }
    }
  });

  updateWinner(nextState);
  return nextState;
}

// ---------------------------------------------------------------------------
// Resource phase
// ---------------------------------------------------------------------------

function getShipyardNode(player: 1 | 2): { row: number; col: number } {
  const shipyard = mapData.shipyards.find((candidate) => candidate.player === player);

  if (!shipyard) {
    throw new Error(`Shipyard not found for player ${player}`);
  }

  return { row: shipyard.row, col: shipyard.col };
}

function getOrthogonalNeighbors(row: number, col: number, state: GameState): Array<{ row: number; col: number }> {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ].filter(
    (candidate) =>
      candidate.row >= 0 &&
      candidate.col >= 0 &&
      candidate.row < state.grid.length &&
      candidate.col < state.grid[0].length,
  );
}

function areTilesAlignedForSupplyChain(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): boolean {
  const rowDelta = rowB - rowA;
  const colDelta = colB - colA;

  return rowDelta === 0 || colDelta === 0 || Math.abs(rowDelta) === Math.abs(colDelta);
}

function hasIslandBetweenTiles(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
  state: GameState,
): boolean {
  if (!areTilesAlignedForSupplyChain(rowA, colA, rowB, colB)) {
    return true;
  }

  const rowStep = Math.sign(rowB - rowA);
  const colStep = Math.sign(colB - colA);
  let currentRow = rowA + rowStep;
  let currentCol = colA + colStep;

  while (currentRow !== rowB || currentCol !== colB) {
    if (state.grid[currentRow]?.[currentCol] === 1) {
      return true;
    }

    currentRow += rowStep;
    currentCol += colStep;
  }

  return false;
}

function canConnectSupplyChainNodes(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
  state: GameState,
): boolean {
  return (
    areTilesAlignedForSupplyChain(rowA, colA, rowB, colB) &&
    !hasIslandBetweenTiles(rowA, colA, rowB, colB, state)
  );
}

function findShortestGridDistanceToShipyard(
  startRow: number,
  startCol: number,
  shipyard: { row: number; col: number },
  state: GameState,
): number {
  const queue: Array<{ row: number; col: number; distance: number }> = [
    { row: startRow, col: startCol, distance: 0 },
  ];
  const visited = new Set<string>([`${startRow},${startCol}`]);

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current) {
      continue;
    }

    if (current.row === shipyard.row && current.col === shipyard.col) {
      return current.distance;
    }

    for (const neighbor of getOrthogonalNeighbors(current.row, current.col, state)) {
      const key = `${neighbor.row},${neighbor.col}`;
      if (visited.has(key)) {
        continue;
      }

      visited.add(key);
      queue.push({
        row: neighbor.row,
        col: neighbor.col,
        distance: current.distance + 1,
      });
    }
  }

  return Number.POSITIVE_INFINITY;
}

export function resolveSupplyChain(playerNumber: 1 | 2, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const shipyard = getShipyardNode(playerNumber);
  const dockedIslands = nextState.islands.filter(
    (island) => island.owner === playerNumber && island.hasDock,
  );
  const islandByKey = new Map<string, (typeof dockedIslands)[number]>(
    dockedIslands.map((island) => [`${island.row},${island.col}`, island] as const),
  );
  const adjacency = new Map<string, string[]>();
  const shipyardKey = `${shipyard.row},${shipyard.col}`;

  adjacency.set(shipyardKey, []);

  for (const island of dockedIslands) {
    const islandKey = `${island.row},${island.col}`;
    adjacency.set(islandKey, []);
  }

  for (const island of dockedIslands) {
    const islandKey = `${island.row},${island.col}`;
    if (
      canConnectSupplyChainNodes(
        island.row,
        island.col,
        shipyard.row,
        shipyard.col,
        nextState,
      )
    ) {
      adjacency.get(shipyardKey)?.push(islandKey);
      adjacency.get(islandKey)?.push(shipyardKey);
    }

    for (const neighborIsland of dockedIslands) {
      if (neighborIsland === island) {
        continue;
      }

      const neighborKey = `${neighborIsland.row},${neighborIsland.col}`;
      if (
        !islandByKey.has(neighborKey) ||
        !canConnectSupplyChainNodes(
          island.row,
          island.col,
          neighborIsland.row,
          neighborIsland.col,
          nextState,
        )
      ) {
        continue;
      }

      adjacency.get(islandKey)?.push(neighborKey);
    }
  }

  const connected = new Set<string>();
  const bfsQueue = [shipyardKey];
  connected.add(shipyardKey);

  while (bfsQueue.length > 0) {
    const currentKey = bfsQueue.shift();
    if (!currentKey) {
      continue;
    }

    for (const neighborKey of adjacency.get(currentKey) ?? []) {
      if (connected.has(neighborKey)) {
        continue;
      }

      connected.add(neighborKey);
      bfsQueue.push(neighborKey);
    }
  }

  for (const island of dockedIslands) {
    const islandKey = `${island.row},${island.col}`;
    if (!connected.has(islandKey)) {
      continue;
    }

    if (island.storedResources > 0) {
      nextState.players[playerNumber].bank += island.storedResources;
      island.storedResources = 0;
    }
  }

  const disconnectedKeys = new Set(
    dockedIslands
      .map((island) => `${island.row},${island.col}`)
      .filter((islandKey) => !connected.has(islandKey)),
  );
  const visitedDisconnected = new Set<string>();

  for (const islandKey of disconnectedKeys) {
    if (visitedDisconnected.has(islandKey)) {
      continue;
    }

    const clusterKeys: string[] = [];
    const clusterQueue = [islandKey];
    visitedDisconnected.add(islandKey);

    while (clusterQueue.length > 0) {
      const currentKey = clusterQueue.shift();
      if (!currentKey) {
        continue;
      }

      clusterKeys.push(currentKey);

      for (const neighborKey of adjacency.get(currentKey) ?? []) {
        if (
          neighborKey === shipyardKey ||
          !disconnectedKeys.has(neighborKey) ||
          visitedDisconnected.has(neighborKey)
        ) {
          continue;
        }

        visitedDisconnected.add(neighborKey);
        clusterQueue.push(neighborKey);
      }
    }

    const clusterIslands = clusterKeys
      .map((key) => islandByKey.get(key))
      .filter((island): island is NonNullable<typeof island> => Boolean(island));

    if (clusterIslands.length === 0) {
      continue;
    }

    let stockpileIsland = clusterIslands[0];
    let bestDistance = findShortestGridDistanceToShipyard(
      stockpileIsland.row,
      stockpileIsland.col,
      shipyard,
      nextState,
    );

    for (const island of clusterIslands.slice(1)) {
      const distance = findShortestGridDistanceToShipyard(
        island.row,
        island.col,
        shipyard,
        nextState,
      );

      if (distance < bestDistance) {
        stockpileIsland = island;
        bestDistance = distance;
      }
    }

    const clusterResources = clusterIslands.reduce(
      (sum, island) => sum + island.storedResources,
      0,
    );

    clusterIslands.forEach((island) => {
      island.storedResources = island === stockpileIsland ? clusterResources : 0;
    });

    nextState.log.push(
      `Supply chain broken. Stockpile at (${stockpileIsland.row}, ${stockpileIsland.col}): ${clusterResources} resources.`,
    );
  }

  return nextState;
}

export function applyResourcePhase(state: GameState, player: 1 | 2): GameState {
  let nextState = cloneGameState(state);
  nextState.players[player].bank += config.shipyardIncomePerTurn;
  nextState.log.push(
    `Player ${player} gained ${config.shipyardIncomePerTurn} shipyard income.`,
  );

  nextState.islands.forEach((island) => {
    if (island.owner === player && island.hasDock) {
      island.storedResources += island.value;
    }
  });

  nextState = resolveSupplyChain(player, nextState);

  return nextState;
}

// ---------------------------------------------------------------------------
// Tower auto-attacks
// ---------------------------------------------------------------------------

export function processTowerAttacks(state: GameState): GameState {
  const nextState = cloneGameState(state);
  const towers = nextState.units.filter(u => u.type === 'tower');

  for (const tower of towers) {
    const towerRule = unitRules.tower;
    const towerRange = towerRule.range ?? 0;
    const towerDice = towerRule.attackDice ?? 0;
    const canAttackSub = towerRule.canAttackSub ?? true;

    const enemies = nextState.units.filter(u => {
      if (u.owner === tower.owner) return false;
      if (!canTargetUnit(tower, u)) return false;
      return manhattanDistance(tower.row, tower.col, u.row, u.col) <= towerRange;
    });

    if (enemies.length === 0) continue;

    const target = enemies[0];
    let totalDamage = 0;

    nextState.log.push(
      `Tower ${tower.id} attacks Player ${target.owner} ${target.type} with ${towerDice} die${towerDice === 1 ? '' : 's'}.`,
    );

    for (let i = 0; i < towerDice; i++) {
      const roll = Math.random();
      const isHit = roll >= config.diceHitChance;
      if (isHit) totalDamage += 1;
      nextState.log.push(
        `Tower attack roll ${i + 1}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`,
      );
    }

    if (totalDamage > 0) {
      target.hp -= totalDamage;
      nextState.log.push(
        `Tower ${tower.id} dealt ${totalDamage} damage to Player ${target.owner} ${target.type}.`,
      );
      if (target.hp <= 0) {
        nextState.log.push(
          `Player ${target.owner} ${target.type} was destroyed by tower.`,
        );
      }
    } else {
      nextState.log.push(`Tower ${tower.id} attack missed.`);
    }

    removeDestroyedUnits(nextState);
  }

  return nextState;
}

// ---------------------------------------------------------------------------
// Island capture
// ---------------------------------------------------------------------------

export function captureIsland(
  state: GameState,
  islandRow: number,
  islandCol: number,
): GameState {
  const nextState = cloneGameState(state);
  const player = nextState.activePlayer;
  const island = nextState.islands.find(
    (i) => i.row === islandRow && i.col === islandCol,
  );

  if (!island) {
    nextState.log.push(
      `Cannot capture: no island at (${islandRow}, ${islandCol}).`,
    );
    return nextState;
  }

  // Step 1: Tower must be destroyed first via normal combat
  const towerOnIsland = nextState.units.some(
    (u) => u.type === 'tower' && u.row === islandRow && u.col === islandCol,
  );

  if (towerOnIsland || island.hasTower) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): tower must be destroyed first.`,
    );
    return nextState;
  }

  // Step 2: Enemy dock must be destroyed first
  if (island.owner !== null && island.owner !== player && island.hasDock) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): enemy dock must be destroyed first.`,
    );
    return nextState;
  }

  // Step 3: Amphibious must be on an adjacent tile
  const hasAdjacentAmphibious = nextState.units.some(
    (u) =>
      u.owner === player &&
      u.type === 'amphibious' &&
      manhattanDistance(u.row, u.col, islandRow, islandCol) === 1,
  );

  if (!hasAdjacentAmphibious) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): no adjacent amphibious unit.`,
    );
    return nextState;
  }

  // Step 4: Pay 2 resources to build a dock
  const dockCost = 2;
  if (nextState.players[player].bank < dockCost) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): insufficient resources (need ${dockCost}, have ${nextState.players[player].bank}).`,
    );
    return nextState;
  }

  nextState.players[player].bank -= dockCost;

  // Step 5: Set owner
  island.owner = player;

  // Build dock
  island.hasDock = true;

  // Step 6: Raid — gain stored resources
  const raided = island.storedResources;
  nextState.players[player].bank += raided;

  nextState.log.push(
    `Player ${player} captured island (${islandRow}, ${islandCol}). Built dock for ${dockCost}. Gained ${raided} stored resources.`,
  );

  island.storedResources = 0;

  return nextState;
}
