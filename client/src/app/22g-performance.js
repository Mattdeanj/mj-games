/* ================================================================
 * Busy-board mode: with lots of units on screen, idle animations
 * (ships bobbing, aircraft hovering) are switched off. Each one keeps
 * its own animated layer in memory, and on a phone dozens of them,
 * plus combat effects, is what pushed the page over its memory limit.
 * ================================================================ */
const BUSY_BOARD_UNIT_COUNT = 28;

function syncBusyBoard(state) {
  if (!state?.units) return;
  let visible = 0;
  for (const unit of state.units) {
    if (unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId && unit.type !== 'iceberg') visible += 1;
  }
  document.body.classList.toggle('nw-busy-board', visible > BUSY_BOARD_UNIT_COUNT);
}

onPremiumRender(syncBusyBoard);
