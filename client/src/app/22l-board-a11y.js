/* ================================================================
 * Board accessibility: names for what VoiceOver (or a keyboard) lands on.
 * Runs after every board render (12d-engagement.js applyEngagementLayers).
 * - Each unit key says where it is and whose: "C4, Red (yours): USS Kidd (Destroyer) · HP 2 of 2 · Ready".
 *   Its hover tooltip (`title`) is unchanged; it never said the team.
 * - An empty square you can act on (move, attack, place, capture) becomes a key you can
 *   reach and press: "D5: move here". Enter or Space presses it, like a tap.
 * Display only: the tap handlers are the board's own.
 * ================================================================ */
boardGrid?.setAttribute('role', 'group');

function describeBoardTileAction(tile) {
  if (tile.classList.contains('reinforce-target')) return 'place here';
  if (tile.classList.contains('move-target')) return 'move here';
  if (tile.dataset.capturableIsland === 'true') return 'capture this island';
  if (tile.classList.contains('attack-target')) return 'target this square';
  return '';
}

function labelBoardUnitKey(button, unit, coord, tileAction) {
  // "yours" only when this device plays one fleet (not for pass and play).
  const controlled = getControlledPlayerNumbers();
  const mine = controlled.length === 1 ? controlled[0] === unit.owner : (controlled.length === 0 && isOwnUnit(unit));
  const typeLabel = UNIT_LABELS[unit.type] || unit.type;
  const name = unit.name ? `${NavalExtras.formatShipName(unit)} (${typeLabel})` : typeLabel;
  const parts = [`${coord}, ${getTeamName(unit.owner)}${mine ? ' (yours)' : ''}: ${name}`];
  if (shouldShowUnitHp(unit)) parts.push(`HP ${unit.hp} of ${unit.maxHp}`);
  if (unit.carryingFlagOwner) parts.push(`carrying ${getTeamName(unit.carryingFlagOwner)} flag`);
  if (mine) parts.push(getUnitStatusLabel(unit));
  if (button.classList.contains('selected')) parts.push('selected');
  if (button.classList.contains('attackable')) parts.push('in your range');
  else if (tileAction && !mine) parts.push(tileAction);
  button.setAttribute('aria-label', parts.join(' · '));
}

function applyBoardAccessibility(state) {
  if (!boardGrid || !state?.grid) return;
  const size = state.grid.length;
  boardGrid.setAttribute('aria-label', `Board, ${size} by ${size} squares`);
  const interactive = typeof canInteract === 'function' && canInteract(state);
  const unitsById = new Map(state.units.map((unit) => [String(unit.id), unit]));
  boardGrid.querySelectorAll('.tile').forEach((tile) => {
    const coord = tile.querySelector('.tile-top strong')?.textContent?.trim() || '';
    const action = interactive && tile.classList.contains('clickable') ? describeBoardTileAction(tile) : '';
    const unitKeys = tile.querySelectorAll('button[data-unit-id]');
    unitKeys.forEach((button) => {
      const unit = unitsById.get(button.dataset.unitId);
      if (unit) labelBoardUnitKey(button, unit, coord, action);
    });
    if (action && !unitKeys.length) {
      tile.setAttribute('role', 'button');
      tile.tabIndex = 0;
      tile.setAttribute('aria-label', `${coord}: ${action}`);
    } else if (tile.getAttribute('role') === 'button') {
      tile.removeAttribute('role');
      tile.removeAttribute('tabindex');
      tile.removeAttribute('aria-label');
    }
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const tile = event.target;
  if (!(tile instanceof HTMLElement) || !tile.matches('.board-grid .tile[role="button"]')) return;
  event.preventDefault();
  tile.click();
});
