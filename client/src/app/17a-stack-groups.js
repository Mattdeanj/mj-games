/* ================================================================
 * Stacks and convoys in plain words.
 * The unit picker (tap a square with several units) and the orders panel for a
 * selected convoy both describe a group: what's in it, how far it can go
 * together (as far as its slowest member), and why a group order can't be given
 * right now. Phones have no hover, so reasons are written on the key itself.
 * ================================================================ */

const STACK_FOOT_TYPES = new Set(['marine', 'marine_raider', 'seal']);

function getStackGroupNoun(unit) {
  if (unit.isAircraft) return 'aircraft';
  return STACK_FOOT_TYPES.has(unit.type) ? 'troops' : 'ship';
}

/** "3 ships", "2 ships + 1 aircraft", "4 aircraft", "1 ship + 1 troop unit". */
function describeStackGroup(units) {
  const counts = { ship: 0, aircraft: 0, troops: 0 };
  (units || []).forEach((unit) => { counts[getStackGroupNoun(unit)] += 1; });
  const parts = [];
  if (counts.ship) parts.push(`${counts.ship} ship${counts.ship === 1 ? '' : 's'}`);
  if (counts.troops) parts.push(`${counts.troops} troop unit${counts.troops === 1 ? '' : 's'}`);
  if (counts.aircraft) parts.push(`${counts.aircraft} aircraft`);
  return parts.join(' + ') || `${(units || []).length} units`;
}

/** The group moves as far as its slowest member (the same rule `findReachableTiles` uses). */
function getStackGroupPace(units) {
  const list = units || [];
  if (!list.length) return { move: 0, slowest: null };
  const moves = list.map((unit) => getMovementAllowance(unit));
  const move = Math.min(...moves);
  const slowest = moves.some((value) => value !== move) ? list[moves.indexOf(move)] : null;
  return { move, slowest };
}

/** "moves 2 together (the carrier's pace)" or "moves 4 together". */
function describeStackGroupPace(units) {
  const { move, slowest } = getStackGroupPace(units);
  const squares = `${move} square${move === 1 ? '' : 's'}`;
  if (!slowest) return `moves ${squares} together`;
  return `moves ${squares} (the ${getShortUnitLabel(slowest.type)}'s pace)`;
}

/** A group order key in the unit picker: a label, a line under it, and (when it can't be given) why not. */
function createStackGroupButton({ label, detail, reason, onPick }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-button picker-group-button';
  const title = document.createElement('b');
  title.textContent = label;
  const sub = document.createElement('small');
  sub.textContent = reason || detail || '';
  if (reason) sub.className = 'picker-group-reason';
  button.append(title);
  if (sub.textContent) button.append(sub);
  button.disabled = Boolean(reason);
  if (reason) button.setAttribute('aria-description', reason);
  button.addEventListener('click', () => {
    if (button.disabled) return;
    onPick();
  });
  return button;
}

/** One row of the unit picker: icon, name, then type · HP · status (and the unit's weapon marks). */
function fillStackPickerUnitButton(button, unit, { inReach = false } = {}) {
  const label = UNIT_LABELS[unit.type] || unit.type;
  const row = document.createElement('div');
  row.className = 'picker-unit-row';

  const iconBox = document.createElement('span');
  iconBox.className = 'picker-unit-icon';
  const hideSubmarine = unit.type === 'submarine' && unit.submerged && !isOwnUnit(unit);
  const icon = createUnitIcon({ type: unit.type, owner: unit.owner, size: 'small', alt: label });
  const veteranClass = getVeteranIconClass(unit).trim();
  if (veteranClass && icon.classList) icon.classList.add(...veteranClass.split(' '));
  if (!hideSubmarine) iconBox.append(icon);

  const text = document.createElement('span');
  text.className = 'picker-unit-text';
  const name = document.createElement('strong');
  name.className = 'picker-unit-name';
  const stars = unit.kills ? ` ${unit.kills > 5 ? `★×${unit.kills}` : '★'.repeat(unit.kills)}` : '';
  name.textContent = `${unit.name ? NavalExtras.formatShipName(unit) : label}${stars}`;
  const meta = document.createElement('span');
  meta.className = 'picker-unit-meta';
  const owner = isOwnUnit(unit) ? '' : `${getTeamName(unit.owner)} · `;
  const kind = unit.name ? `${getShortUnitLabel(unit.type)} · ` : '';
  const hp = shouldShowUnitHp(unit) ? `HP ${unit.hp}/${unit.maxHp} · ` : '';
  meta.textContent = `${owner}${kind}${hp}${getUnitStatusLabel(unit)}`;
  text.append(name, meta);

  row.append(iconBox, text);
  const weapons = createWeaponMarkerIcons(unit, 'normal');
  if (weapons) {
    weapons.classList.add('picker-unit-weapons');
    row.append(weapons);
  }
  if (inReach) {
    const chip = document.createElement('span');
    chip.className = 'picker-unit-reach';
    chip.textContent = 'In reach';
    row.append(chip);
  }
  button.append(row);
  button.title = `${label}${shouldShowUnitHp(unit) ? ` • HP ${unit.hp}/${unit.maxHp}` : ''} • ${getUnitStatusLabel(unit)}`;
}

/* ---------- Orders panel for a selected convoy or flight ---------- */

/** Fills the command console with the convoy: its pace, what it can hit, and each member as a key. */
function renderConvoyConsole(units, state) {
  const host = captureActionList;
  if (!host || !units?.length) return false;
  const allAircraft = units.every((unit) => unit.isAircraft);
  const memberNoun = allAircraft ? 'Aircraft' : units.some((unit) => unit.isAircraft) ? 'Units' : 'Ships';
  const model = getSelectionModel(state);
  const canMove = model.validMoveKeys.size > 0;
  const { move, slowest } = getStackGroupPace(units);
  const reach = model.attackableTargetIds;
  let stuckReason = 'no open square in reach';
  if (!canInteract(state)) stuckReason = 'not your turn';
  else if (state.phase !== 'action') stuckReason = 'orders wait for the action phase';
  else if (units.some((unit) => unit.hasActed || (!unit.isAircraft && unit.movedThisTurn))) stuckReason = 'one of them has already moved';
  const paceLine = canMove
    ? `<b>Moves ${move}</b> ${slowest ? `· as far as the slowest, the ${escapeHtml(getShortUnitLabel(slowest.type))}` : '· all together'}`
    : `<b>Can't move</b> · ${stuckReason}`;
  const attackLine = reach.size
    ? `<b>${reach.size} ${reach.size === 1 ? 'enemy' : 'enemies'} in reach</b> · tap one: every ${allAircraft ? 'aircraft' : 'ship'} that reaches it fires`
    : 'No enemy in reach yet';
  const members = units.map((unit) => {
    const src = getUnitIconPath(unit.type, unit.owner);
    const label = UNIT_LABELS[unit.type] || unit.type;
    const name = unit.name ? NavalExtras.formatShipName(unit) : label;
    const sub = `${unit.name ? `${getShortUnitLabel(unit.type)} · ` : ''}HP ${unit.hp}/${unit.maxHp} · move ${getMovementAllowance(unit)}`;
    const isSlowest = slowest && slowest.id === unit.id;
    return `<button type="button" class="cmd-tile cmd-member${isSlowest ? ' cmd-member-slowest' : ''}" data-convoy-member="${escapeHtml(unit.id)}" aria-label="Command ${escapeHtml(name)} alone">
      <span class="cmd-member-icon" aria-hidden="true">${src ? `<img src="${src}" alt="" />` : ''}</span>
      <span class="cmd-text"><b>${escapeHtml(name)}</b><small>${escapeHtml(sub)}</small></span>
      <span class="cmd-status">${isSlowest ? 'Slowest' : escapeHtml(getUnitStatusLabel(unit))}</span>
    </button>`;
  }).join('');
  host.classList.remove('hidden', 'cmd-is-armed');
  host.classList.add('cmd-console', 'cmd-convoy');
  host.innerHTML = `
    <header class="cmd-head">
      <span class="cmd-led" aria-hidden="true"></span>
      <span class="cmd-title">${allAircraft ? 'Flight' : 'Convoy'} · <b>${escapeHtml(describeStackGroup(units))}</b></span>
    </header>
    <div class="cmd-convoy-notes" role="status">
      <span>${paceLine}</span>
      <span>${attackLine}</span>
    </div>
    <div class="cmd-body">
      <section class="cmd-group"><h4>${memberNoun} · tap one to command it alone</h4><div class="cmd-tiles">${members}</div></section>
    </div>`;
  host._cmdCommands = [];
  return true;
}

captureActionList?.addEventListener('click', (event) => {
  const member = event.target.closest?.('[data-convoy-member]');
  if (!member || !captureActionList.contains(member)) return;
  selectUnitFromConsole([member.dataset.convoyMember]);
});
