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
  return { ...state, cpuFogView: true, units: state.units.filter((unit) => !hiddenIds.has(unit.id)) };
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

const chooseCpuActionBeforeFog = chooseCpuAction;
chooseCpuAction = function chooseCpuActionInFog(state, difficulty = localCpuDifficulty) {
  const view = getCpuFogView(state, state?.activePlayer);
  if (view === state) return chooseCpuActionBeforeFog(state, difficulty);
  const action = chooseCpuActionBeforeFog(view, difficulty);
  if (isCpuActionPlayableOnState(state, action)) return action;
  return state.phase === 'build' ? { type: 'end_turn' } : { type: 'end_phase' };
};
