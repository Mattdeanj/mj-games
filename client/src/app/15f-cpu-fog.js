/**
 * Fog of war for the computer: in fog or storms a computer fleet decides from what its own team
 * can see, like a person at the board. chooseCpuAction gets a copy of the state without the enemy
 * units hidden from that fleet (and anything riding on them), so no level steers toward a carrier,
 * dodges a submarine or plans a strike it couldn't know about. The chosen action is then played on
 * the real state, where a move into a hidden enemy's square works as it does for a person.
 * Clear weather is untouched (every unit is in plain sight).
 */
function getCpuFogView(state, player) {
  if (!state || !isFogWeather(state) || !Array.isArray(state.units)) return state;
  // A carrier that slipped into the fog is remembered where this side last saw it.
  const side = getTeamMembersForOwner(state, player);
  const lastSeen = side.length ? updateCpuFogSightings(state, side) : [];
  const hiddenIds = new Set();
  state.units.forEach((unit) => {
    if (areOwnersAllied(state, unit.owner, player)) return;
    if (!isUnitVisibleToOwner(state, player, unit)) hiddenIds.add(unit.id);
  });
  if (hiddenIds.size === 0) return state;
  // A plane on a hidden carrier, or troops on a hidden transport, are hidden with it.
  state.units.forEach((unit) => {
    if ((unit.dockedOnCarrierId && hiddenIds.has(unit.dockedOnCarrierId))
      || (unit.transportedByUnitId && hiddenIds.has(unit.transportedByUnitId))) {
      hiddenIds.add(unit.id);
    }
  });
  // cpuFogView: a partial picture; the look-ahead must not read a hidden carrier as a sunk one.
  return {
    ...state,
    cpuFogView: true,
    // Out of sight now (hidden, or sunk where this side couldn't see it go).
    cpuLastSeenCarriers: lastSeen.filter((sighting) => !state.units.some((unit) => unit.id === sighting.id && !hiddenIds.has(unit.id))),
    units: state.units.filter((unit) => !hiddenIds.has(unit.id)),
  };
}

/* Last sightings: a person who watched an enemy carrier slip into the fog remembers where it went
 * under and heads there, rather than forgetting it the moment it is out of sight. Each side (a
 * computer seat and its allies) keeps the square and turn where it last saw each enemy carrier. A
 * sighting is renewed while the carrier is in view, and dropped once the side can see that square
 * again and the carrier isn't there, once it is CPU_FOG_SIGHTING_TURNS rounds old, or in a new game.
 * A carrier sunk out of sight stays remembered until then: nobody on that side saw it go. Only the
 * side's own view goes in, so this never tells a computer anything a person couldn't know.
 * (The board's faded "last seen" marks for people are the same idea: applyFogGhosts.) */
const CPU_FOG_SIGHTING_TURNS = 4;
const cpuFogSightingBooks = new Map();

function clearCpuFogSightings() {
  cpuFogSightingBooks.clear();
}

/** Update one side's carrier sightings from `state` and return them (oldest entries pruned). */
function updateCpuFogSightings(state, side) {
  const turn = Number(state.turn) || 1;
  const sideKey = side.slice().sort().join('+');
  let book = cpuFogSightingBooks.get(sideKey);
  // A turn number going backwards means another game: start over.
  if (!book || turn < book.turn) {
    book = { turn, seen: new Map() };
    cpuFogSightingBooks.set(sideKey, book);
  }
  book.turn = turn;
  const inSight = new Set();
  state.units.forEach((unit) => {
    if (unit.type !== 'carrier' || unit.hp <= 0 || side.some((player) => areOwnersAllied(state, player, unit.owner))) return;
    if (!isUnitVisibleToPlayers(state, unit, side)) return;
    inSight.add(unit.id);
    book.seen.set(unit.id, { id: unit.id, owner: unit.owner, row: unit.row, col: unit.col, turn });
  });
  let revealed = null;
  book.seen.forEach((sighting, id) => {
    if (inSight.has(id)) return;
    revealed = revealed || getFogRevealTileKeysForPlayers(state, side);
    if (turn - sighting.turn >= CPU_FOG_SIGHTING_TURNS || revealed.has(getTileKey(sighting.row, sighting.col))) {
      book.seen.delete(id);
    }
  });
  return [...book.seen.values()];
}

// No winner is ever called from a fog view (copies made from it keep the flag): with the enemy's
// carriers out of sight, the view alone would look like a won game.
const updateWinnerBeforeFog = updateWinner;
updateWinner = function updateWinnerUnlessFogView(state) {
  if (state?.cpuFogView) return;
  return updateWinnerBeforeFog(state);
};

/** Is this action still something the fleet can try on the real board? (Its target may not exist.) */
function isCpuActionPlayableOnState(state, action) {
  if (!action) return false;
  const ids = [action.unitId, action.actorId, action.attackerId, action.targetId].filter(Boolean);
  return ids.every((id) => state.units.some((unit) => unit.id === id));
}

/* A move planned from the fog view meets the real board the way a person's tap does
 * (17-selection-and-input.js): the path can run into a hidden enemy, so the destination is
 * resolved first (getResolvedMoveDestination: stop where the hidden ship blocks, or where a drone
 * spots a contact, on a square the mover may end on). Unresolved, the server refused the move
 * online ("Destination is not a valid move."), and a plane sent onto a hidden carrier's square was
 * refused offline too; either way the computer's whole phase ended early. Returns null when the
 * way is blocked with nowhere to stop (a person gets a toast and picks another square). */
function resolveCpuFogMove(state, action) {
  if (!action || (action.type !== 'move' && action.type !== 'move_convoy')) return action;
  const movers = action.type === 'move_convoy'
    ? (action.unitIds || []).map((id) => state.units.find((unit) => unit.id === id))
    : [state.units.find((unit) => unit.id === action.unitId)];
  if (!movers.length || movers.some((unit) => !unit)) return action;
  const mover = action.type === 'move_convoy' ? movers : movers[0];
  const stop = getResolvedMoveDestination(mover, state, action.toRow, action.toCol);
  if (stop.row === movers[0].row && stop.col === movers[0].col) return null;
  if (stop.row === action.toRow && stop.col === action.toCol) return action;
  return { ...action, toRow: stop.row, toCol: stop.col };
}

const chooseCpuActionBeforeFog = chooseCpuAction;
chooseCpuAction = function chooseCpuActionInFog(state, difficulty = localCpuDifficulty) {
  const view = getCpuFogView(state, state?.activePlayer);
  if (view === state) return chooseCpuActionBeforeFog(state, difficulty);
  const terminal = state.phase === 'build' ? { type: 'end_turn' } : { type: 'end_phase' };
  const action = chooseCpuActionBeforeFog(view, difficulty);
  if (!isCpuActionPlayableOnState(state, action)) return terminal;
  const resolved = resolveCpuFogMove(state, action);
  if (resolved) return resolved;
  // Blocked with nowhere to stop: plan again without that mover's move this time, as a person
  // would pick another square, rather than ending the phase on a refused move.
  const blockedIds = new Set(action.type === 'move_convoy' ? action.unitIds : [action.unitId]);
  const retryView = {
    ...view,
    units: view.units.map((unit) => (blockedIds.has(unit.id) ? { ...unit, remainingMove: 0, movedThisTurn: true } : unit)),
  };
  const retry = chooseCpuActionBeforeFog(retryView, difficulty);
  const retryResolved = isCpuActionPlayableOnState(state, retry) ? resolveCpuFogMove(state, retry) : null;
  return retryResolved || terminal;
};
