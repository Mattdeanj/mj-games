import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Unit, GameState, UnitRule, GameConfig, MapData, UnitType } from '../shared/types';

// ---------------------------------------------------------------------------
// Rules loaded at module level — all game functions read from these.
// ---------------------------------------------------------------------------
const unitRules: Record<string, UnitRule> = JSON.parse(
  readFileSync(join(__dirname, '..', 'rules', 'units.json'), 'utf-8'),
);
const config: GameConfig = JSON.parse(
  readFileSync(join(__dirname, '..', 'rules', 'config.json'), 'utf-8'),
);
const mapData: MapData = JSON.parse(
  readFileSync(join(__dirname, '..', 'rules', 'map.json'), 'utf-8'),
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
    grid: state.grid.map((row) => [...row]),
    log: [...state.log],
  };
}

export function getTileUnits(state: GameState, row: number, col: number): Unit[] {
  return state.units.filter((unit) => unit.row === row && unit.col === col);
}

function isEnemyOccupied(state: GameState, unit: Unit, row: number, col: number): boolean {
  return getTileUnits(state, row, col).some((occupant) => occupant.owner !== unit.owner);
}

function hasFriendlyCapacity(state: GameState, unit: Unit, row: number, col: number): boolean {
  const friendlyCount = getTileUnits(state, row, col).filter(
    (occupant) => occupant.owner === unit.owner && occupant.id !== unit.id,
  ).length;
  return friendlyCount < config.maxUnitsPerTile;
}

export function getMovementAllowance(unit: Unit): number {
  if (unit.isAircraft && typeof unit.remainingMove === 'number') {
    return unit.remainingMove;
  }
  return unitRules[unit.type]?.move ?? 0;
}

function getAttackRange(unit: Unit): number {
  return unitRules[unit.type]?.range ?? 0;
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

// ---------------------------------------------------------------------------
// Movement — BFS
// ---------------------------------------------------------------------------

export function getValidMoves(unit: Unit, state: GameState): [number, number][] {
  const maxDistance = getMovementAllowance(unit);
  const queue: Array<{ row: number; col: number; distance: number }> = [
    { row: unit.row, col: unit.col, distance: 0 },
  ];
  const visited = new Set<string>([`${unit.row},${unit.col}`]);
  const validMoves: [number, number][] = [];
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current || current.distance >= maxDistance) {
      continue;
    }

    for (const [rowDelta, colDelta] of directions) {
      const nextRow = current.row + rowDelta;
      const nextCol = current.col + colDelta;
      const key = `${nextRow},${nextCol}`;

      if (
        nextRow < 0 ||
        nextCol < 0 ||
        nextRow >= state.grid.length ||
        nextCol >= state.grid[0].length ||
        visited.has(key)
      ) {
        continue;
      }

      visited.add(key);

      if (isEnemyOccupied(state, unit, nextRow, nextCol)) {
        continue;
      }

      if (!hasFriendlyCapacity(state, unit, nextRow, nextCol)) {
        continue;
      }

      validMoves.push([nextRow, nextCol]);
      queue.push({ row: nextRow, col: nextCol, distance: current.distance + 1 });
    }
  }

  return validMoves;
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

function removeDestroyedUnits(state: GameState): void {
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
  const noCounterattack =
    !survivingTarget ||
    (primaryAttacker.isAircraft && target.type === 'submarine') ||
    getCounterattackDice(target) === 0;

  if (noCounterattack) {
    if (survivingTarget) {
      nextState.log.push('Counterattack: none.');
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
      attacker.hasActed = true;
    }
  });

  updateWinner(nextState);
  return nextState;
}

// ---------------------------------------------------------------------------
// Resource phase
// ---------------------------------------------------------------------------

export function applyResourcePhase(state: GameState, player: 1 | 2): GameState {
  const nextState = cloneGameState(state);
  nextState.players[player].bank += config.shipyardIncomePerTurn;
  nextState.log.push(
    `Player ${player} gained ${config.shipyardIncomePerTurn} shipyard income.`,
  );

  nextState.islands.forEach((island) => {
    if (island.owner === player && island.hasDock) {
      island.storedResources += island.value;
      nextState.players[player].bank += island.storedResources;
      nextState.log.push(
        `Player ${player} collected ${island.storedResources} resources from island (${island.row}, ${island.col}).`,
      );
      island.storedResources = 0;
    }
  });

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
      if (u.type === 'submarine' && !canAttackSub) return false;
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
