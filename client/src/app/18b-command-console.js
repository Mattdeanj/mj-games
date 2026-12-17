/* ================================================================
 * Command console: every special order for the selected unit in one
 * tactical panel above the action bar. Battleship fire patterns, torpedoes,
 * Tomahawks, mines, diving, flight ops (launch / take off / land), SEALs,
 * capture, boarding and ramming all live here.
 * ================================================================ */

/** Docked plane whose take-off was ordered: its flight squares are being shown. */
let flightOpsArmedId = null;

const BATTLESHIP_PATTERNS = [
  { mode: 'battleship_unit', label: 'Single', sub: 'all 3 dice', cells: [4] },
  { mode: 'battleship_vertical', label: 'Column', sub: '+ above / below', cells: [1, 4, 7] },
  { mode: 'battleship_horizontal', label: 'Row', sub: '+ left / right', cells: [3, 4, 5] },
  { mode: 'battleship_convoy', label: 'Convoy', sub: 'whole stack', cells: [0, 2, 4, 6, 8], stack: true },
];

const CMD_GLYPHS = {
  radarOn: '<path d="M12 20V12"/><path d="M12 12 18 6"/><path d="M5 19a10 10 0 0 1 14-14" opacity=".9"/><path d="M8.5 16.5a5 5 0 0 1 7-7" opacity=".9"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  radarOff: '<path d="M12 20V12"/><path d="M5 19a10 10 0 0 1 14-14" opacity=".35"/><path d="M8.5 16.5a5 5 0 0 1 7-7" opacity=".35"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M4 4l16 16"/>',
  torpedo: '<path d="M3 12h13l3-2v4l-3-2"/><path d="M16 9.5v5M5 10.5v3"/><path d="M2 16h3M7 16h2" opacity=".55"/>',
  tomahawk: '<path d="M5 19 17 7"/><path d="m15 5 4 0 0 4z" fill="currentColor"/><path d="m8 14-3-1M10 16l1 3"/><path d="M3 21l2-2" opacity=".6"/>',
  mine: '<circle cx="12" cy="12" r="5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  dive: '<path d="M3 9h14a3 3 0 0 1 0 6H3z"/><path d="M8 9V6h3v3"/><path d="M20 17v4m-2-2 2 2 2-2"/>',
  surface: '<path d="M3 11h14a3 3 0 0 1 0 6H3z"/><path d="M8 11V8h3v3"/><path d="M20 8V3m-2 2 2-2 2 2"/><path d="M2 20h20" opacity=".5"/>',
  takeoff: '<path d="M3 17h18" opacity=".5"/><path d="m4 13 6-1 6-6c1-1 3-1 3 0s-.3 1.6-1 2.3L12 14l-1 4-2 1 .2-4.2L5 15z"/>',
  land: '<path d="M3 20h18" opacity=".5"/><path d="m5 9 6 2 6 0c1.5 0 3 .7 3 1.5S18.5 14 17 14H9l-3 3H4l1.5-3.5L3 12z"/><path d="M12 3v4m-2-2 2 2 2-2"/>',
  launch: '<path d="M2 17h14l4-4" opacity=".55"/><path d="m6 12 5-.5 5-4.5c1-1 2.5-1 2.5 0 0 .6-.3 1.2-.9 1.8L13 13l-.8 3-1.6.8.2-3.4L7 14z"/>',
  launchAll: '<path d="m4 10 4-.4 4-3.6c.8-.8 2-.8 2 0 0 .5-.3 1-.8 1.5L10 11l-.6 2.4-1.3.6.2-2.7L5 12z"/><path d="m9 17 4-.4 4-3.6c.8-.8 2-.8 2 0 0 .5-.3 1-.8 1.5L15 18l-.6 2.4-1.3.6.2-2.7L10 19z"/>',
  seal: '<path d="M12 3v18M7 6v4a5 5 0 0 0 10 0V6"/><path d="m5 6 2-2 2 2M15 6l2-2 2 2M10 3l2-2 2 2"/>',
  load: '<path d="M12 3v10m-4-4 4 4 4-4"/><path d="M3 15h18l-2 5H5z"/>',
  capture: '<path d="M6 21V3"/><path d="M6 4h11l-3 4 3 4H6"/>',
  board: '<path d="M14 4a6 6 0 0 1 0 12"/><path d="M14 16l-4 4M14 4 4 14"/><path d="m4 14 0 4h4"/>',
  ram: '<path d="M3 12h9"/><path d="m9 7 5 5-5 5"/><path d="m16 5 2 3 3-1-1 3 3 2-3 2 1 3-3-1-2 3"/>',
};

function cmdGlyph(name) {
  return `<svg class="cmd-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CMD_GLYPHS[name] || ''}</svg>`;
}

function patternDiagram(pattern) {
  const cells = Array.from({ length: 9 }, (_, index) => {
    const lit = pattern.cells.includes(index);
    const centre = index === 4;
    return `<i class="${lit ? 'lit' : ''}${centre ? ' aim' : ''}"></i>`;
  }).join('');
  return `<span class="cmd-pattern${pattern.stack ? ' stack' : ''}" aria-hidden="true">${cells}</span>`;
}

const ARMABLE_ACTIONS = new Set(['fire_torpedo', 'fire_tomahawk', 'place_mine', 'fire_special']);

/** Which group, glyph and look each order gets. */
function describeCommand(action, unit) {
  switch (action.type) {
    case 'fire_torpedo': return { group: 'weapons', glyph: 'torpedo', label: 'Torpedo', range: '2', sub: 'any direction · 2 dmg' };
    case 'fire_tomahawk': return { group: 'weapons', glyph: 'tomahawk', label: 'Tomahawk', range: '5', sub: action.radarOff ? 'needs radar on' : 'over land · 2 dmg' };
    case 'fire_special': {
      const w = action.weapon;
      const ammo = w.charges > 1 ? ` · ${action.charges}/${w.charges}` : '';
      const sub = w.link ? '+1 die for all' : w.key === 'sm6' ? '1 dmg · 2 targets' : w.autoDamage ? `${w.autoDamage} dmg · sure hit` : `${w.dice}d vs ships`;
      return { group: 'weapons', glyph: w.link ? 'radar' : 'tomahawk', label: w.label, range: String(w.range), sub: `${sub}${ammo}` };
    }
    case 'place_mine': return { group: 'weapons', glyph: 'mine', label: 'Lay mine', range: '1', sub: 'next square · 3 dmg' };
    case 'submerge_submarine': return { group: 'maneuver', glyph: 'dive', label: 'Dive', sub: 'hidden from guns', status: 'Surfaced' };
    case 'resurface_submarine': return { group: 'maneuver', glyph: 'surface', label: 'Surface', sub: 'guns back online', status: 'Submerged' };
    case 'take_off_helicopter': return { group: 'flight', glyph: 'takeoff', label: 'Take off', sub: 'hover here' };
    case 'land_helicopter': return { group: 'flight', glyph: 'land', label: 'Land', sub: action.hostLabel || 'on this ship' };
    case 'plane_takeoff': return { group: 'flight', glyph: 'takeoff', label: 'Take off', sub: 'pick a square', rangeText: `Fly ${getMovementAllowance(unit)}` };
    case 'land_plane': return { group: 'flight', glyph: 'land', label: 'Land', sub: action.hostLabel, rangeText: `${Math.abs(unit.row - action.row) + Math.abs(unit.col - action.col)} away` };
    case 'launch_aircraft': return { group: 'flight', glyph: 'launch', label: 'Launch', sub: action.aircraftLabel, count: action.count, rangeText: action.flyRange ? `Fly ${action.flyRange}` : '' };
    case 'launch_all': return { group: 'flight', glyph: 'launchAll', label: 'Scramble', sub: `all ${action.unitIds.length} aircraft` };
    case 'board_seal': return { group: 'ops', glyph: 'seal', label: 'Embark', range: '0', sub: action.label.replace(/^Board on /, '') };
    case 'load_seal': return { group: 'ops', glyph: 'load', label: 'Load SEALs', range: '0', sub: 'same square' };
    case 'deploy_seal': return { group: 'ops', glyph: 'seal', label: 'SEAL raid', range: '1', sub: action.label.replace(/^Deploy SEAL on /, '') };
    case 'capture_island': return { group: 'ops', glyph: 'capture', label: 'Build harbor', range: '1', sub: action.disabled ? action.label.replace(/^Build harbor /, '') : `${action.label.replace(/^Build harbor /, '')} · 2` };
    case 'board_ship': return { group: 'ops', glyph: 'board', label: 'Board', range: '1', sub: action.label.replace(/^Board & capture /, '') };
    case 'ram_ship': return { group: 'ops', glyph: 'ram', label: 'Ram', range: '1', sub: action.label.replace(/^Ram /, ''), danger: true };
    default: return { group: 'ops', glyph: 'capture', label: action.label, sub: '' };
  }
}

const CMD_GROUPS = [
  { key: 'weapons', title: 'Weapons' },
  { key: 'flight', title: 'Flight ops' },
  { key: 'maneuver', title: 'Maneuver' },
  { key: 'ops', title: 'Special ops' },
];

/** Carrier launches and plane take-off / landing orders. */
function addFlightOpsOptions(unit, state, actionOptions) {
  if (!unit || !isOwnUnit(unit) || unit.owner !== state.activePlayer) return;
  if (flightOpsArmedId && flightOpsArmedId !== unit.id) flightOpsArmedId = null;

  // Carrier / amphibious deck: launch what is parked on it.
  if (getCarrierAircraftCapacity(unit) > 0) {
    const docked = getDockedAircraftForCarrier(state, unit.id).filter((aircraft) => !aircraft.hasActed);
    const byType = new Map();
    docked.forEach((aircraft) => {
      if (!byType.has(aircraft.type)) byType.set(aircraft.type, []);
      byType.get(aircraft.type).push(aircraft);
    });
    byType.forEach((group, type) => {
      actionOptions.push({
        type: 'launch_aircraft',
        actorId: group[0].id,
        aircraftLabel: getShortUnitLabel(type),
        flyRange: currentUnitRules?.[type]?.move || 0,
        count: group.length,
        label: `Launch ${UNIT_LABELS[type] || type}`,
      });
    });
    if (docked.length > 1 && docked.every((aircraft) => aircraft.type !== 'helicopter')) {
      actionOptions.push({ type: 'launch_all', unitIds: docked.map((aircraft) => aircraft.id), label: 'Launch all aircraft' });
    }
  }

  if (!unit.isAircraft || unit.type === 'helicopter' || unit.hasActed) return;
  if (unit.dockedOnCarrierId) {
    actionOptions.push({ type: 'plane_takeoff', actorId: unit.id, label: 'Take off' });
    return;
  }
  // Airborne: offer every friendly deck it can reach and land on this move.
  const model = getSelectionModel(state);
  const seen = new Set();
  state.units.forEach((host) => {
    if (host.owner !== unit.owner || getCarrierAircraftCapacity(host) <= 0 || host.hp <= 0) return;
    const key = getTileKey(host.row, host.col);
    if (seen.has(key) || !model.validMoveKeys.has(key)) return;
    const landing = getAvailableFriendlyCarrierForAircraft(state, unit, host.row, host.col);
    if (!landing) return;
    seen.add(key);
    actionOptions.push({
      type: 'land_plane',
      actorId: unit.id,
      row: landing.row,
      col: landing.col,
      hostLabel: landing.name ? NavalExtras.formatShipName(landing) : getShortUnitLabel(landing.type),
      label: `Land on ${UNIT_LABELS[landing.type] || landing.type}`,
    });
  });
}

function getShortUnitLabel(type) {
  const label = UNIT_LABELS[type] || type;
  return label.replace(/^.*?class /, '').replace(/^F\/A-18 Super Hornet$/, 'Super Hornet');
}

function selectUnitFromConsole(unitIds) {
  clearPendingSpecialWeaponAction();
  flightOpsArmedId = null;
  if (unitIds.length === 1) {
    selectedUnitId = unitIds[0];
    selectedConvoyUnitIds = null;
  } else {
    selectedUnitId = null;
    selectedConvoyUnitIds = unitIds;
  }
  hideCombatPreview?.();
  renderGame(currentGameState);
}

function runConsoleCommand(action) {
  switch (action.type) {
    case 'launch_aircraft':
      selectUnitFromConsole([action.actorId]);
      // A parked plane is ready to fly as soon as it is selected.
      flightOpsArmedId = action.actorId;
      renderGame(currentGameState);
      return;
    case 'launch_all':
      selectUnitFromConsole(action.unitIds);
      return;
    case 'plane_takeoff':
      flightOpsArmedId = flightOpsArmedId === action.actorId ? null : action.actorId;
      renderGame(currentGameState);
      return;
    case 'land_plane':
      flightOpsArmedId = null;
      handleTileClick(action.row, action.col);
      return;
    default:
      break;
  }
  if (ARMABLE_ACTIONS.has(action.type) || Object.values(BATTLESHIP_ATTACK_MODES).includes(action.type)) {
    const armed = pendingSpecialWeaponAction?.actorId === action.actorId && pendingSpecialWeaponAction.type === action.type;
    setPendingSpecialWeaponAction(armed ? null : action);
    return;
  }
  executeContextAction(action);
}

function getConsoleArmedText(unit) {
  if (pendingSpecialWeaponAction && unit && pendingSpecialWeaponAction.actorId === unit.id) {
    const type = pendingSpecialWeaponAction.type;
    if (type === 'fire_torpedo') return { label: 'Torpedo armed', hint: 'Tap an enemy ship within 2 squares' };
    if (type === 'fire_tomahawk') return { label: 'Tomahawk armed', hint: 'Tap an enemy ship or land target' };
    if (type === 'fire_special') {
      const w = NavalExtras.getSpecialWeapon(getSelectedUnit(currentGameState));
      if (w?.link) return { label: 'Sensor link armed', hint: 'Tap an enemy within 3 to mark it for the fleet' };
      if (w?.key === 'harpoon') return { label: 'Harpoon armed', hint: 'Tap an enemy ship within 2 for a sure hit' };
      if (w?.key === 'sm6') return { label: 'SM-6 armed', hint: 'Tap an enemy ship within 5 (two missiles, two targets)' };
      return { label: `${w?.label || 'Special'} armed`, hint: `Tap an enemy ship within ${w?.range || ''}` };
    }
    if (type === 'place_mine') return { label: 'Mine ready', hint: 'Tap a marked square next to you' };
    const pattern = BATTLESHIP_PATTERNS.find((entry) => entry.mode === type);
    if (pattern && pattern.mode !== BATTLESHIP_ATTACK_MODES.unit) {
      return { label: `${pattern.label} salvo`, hint: 'Tap a red target to aim the salvo' };
    }
  }
  if (unit && flightOpsArmedId === unit.id) {
    return { label: 'Cleared for take-off', hint: 'Tap a highlighted square to fly there' };
  }
  return null;
}

function renderCommandConsole(unit, actionOptions, state) {
  const host = captureActionList;
  if (!host) return;
  host.classList.remove('cmd-convoy');
  if (!unit) {
    // A selected convoy or flight gets its own panel: pace, reach, and each member.
    const convoy = state ? getSelectedConvoyUnits(state) : null;
    if (convoy && convoy.length > 1 && renderConvoyConsole(convoy, state)) { queueCommandConsoleScrollCue(); return; }
  }
  if (!unit || !actionOptions.length) {
    host.replaceChildren();
    host.classList.add('hidden');
    host.classList.remove('cmd-console');
    return;
  }

  const battleshipModes = new Set(Object.values(BATTLESHIP_ATTACK_MODES));
  const radarOption = actionOptions.find((action) => action.type === 'radar_switch');
  const patternOptions = actionOptions.filter((action) => battleshipModes.has(action.type));
  const others = actionOptions.filter((action) => !battleshipModes.has(action.type) && action.type !== 'radar_switch');
  const groups = new Map(CMD_GROUPS.map((group) => [group.key, []]));
  others.forEach((action) => {
    const look = describeCommand(action, unit);
    groups.get(look.group)?.push({ action, look });
  });

  const armedNow = (action) => {
    if (action.type === 'plane_takeoff') return flightOpsArmedId === action.actorId;
    return pendingSpecialWeaponAction?.actorId === action.actorId && pendingSpecialWeaponAction?.type === action.type;
  };

  const commands = [];
  const sections = [];
  if (radarOption) {
    const segs = [
      { on: true, label: 'Active', sub: 'guns +1 · seen +1', glyph: 'radarOn' },
      { on: false, label: 'Silent', sub: 'guns -1 · seen -1', glyph: 'radarOff' },
    ].map((choice) => {
      const current = radarOption.radarOn === choice.on;
      const index = commands.push({ type: choice.on ? 'radar_on' : 'radar_off', actorId: radarOption.actorId }) - 1;
      const disabled = !current && radarOption.locked;
      return `<button type="button" class="cmd-seg cmd-radar-seg${current ? ' on' : ''}${choice.on ? ' lit' : ' dark'}" data-cmd="${index}" ${disabled ? 'disabled' : ''} aria-pressed="${current}">
        ${cmdGlyph(choice.glyph)}<b>${choice.label}</b><small>${choice.sub}</small>
      </button>`;
    }).join('');
    const note = radarOption.locked ? '<span class="cmd-lock">Switched this turn</span>' : '';
    sections.push(`<section class="cmd-group cmd-group-radar"><h4>Sensors · radar ${note}</h4><div class="cmd-segs cmd-segs-2" role="group" aria-label="Radar">${segs}</div></section>`);
  }
  if (patternOptions.length) {
    const available = new Set(patternOptions.map((action) => action.type));
    const pendingMode = pendingSpecialWeaponAction?.actorId === unit.id && battleshipModes.has(pendingSpecialWeaponAction.type)
      ? pendingSpecialWeaponAction.type
      : BATTLESHIP_ATTACK_MODES.unit;
    const segs = BATTLESHIP_PATTERNS.map((pattern) => {
      const enabled = available.has(pattern.mode);
      const on = pendingMode === pattern.mode;
      const index = commands.push({ type: pattern.mode === BATTLESHIP_ATTACK_MODES.unit ? 'pattern_single' : pattern.mode, actorId: unit.id }) - 1;
      return `<button type="button" class="cmd-seg${on ? ' on' : ''}" data-cmd="${index}" ${enabled ? '' : 'disabled'} aria-pressed="${on}">
        ${patternDiagram(pattern)}<b>${pattern.label}</b><small>${enabled ? pattern.sub : 'no target'}</small>
      </button>`;
    }).join('');
    const batteryRange = `${getMaxAttackRange(unit, state)}`;
    sections.push(`<section class="cmd-group cmd-group-pattern"><h4>Railgun · fire pattern <span class="cmd-h-range">Rng ${batteryRange}</span></h4><div class="cmd-segs" role="group" aria-label="Fire pattern">${segs}</div></section>`);
  }

  CMD_GROUPS.forEach((group) => {
    const entries = groups.get(group.key);
    if (!entries?.length) return;
    const tiles = entries.map(({ action, look }) => {
      const index = commands.push(action) - 1;
      const on = armedNow(action);
      const rangeText = look.rangeText || (look.range === '0' ? 'Same sq' : look.range ? `Rng ${look.range}` : '');
      const sub = action.disabled ? (action.type === 'capture_island' ? look.sub : 'no target in reach') : look.sub;
      return `<button type="button" class="cmd-tile${on ? ' on' : ''}${look.danger ? ' danger' : ''}" data-cmd="${index}" ${action.disabled ? 'disabled' : ''} aria-pressed="${on}" title="${(action.description || action.label || '').replace(/"/g, '&quot;')}">
        ${cmdGlyph(look.glyph)}
        <span class="cmd-text"><b>${look.label}${look.count > 1 ? ` <em>×${look.count}</em>` : ''}</b>${sub ? `<small>${sub}</small>` : ''}</span>
        ${rangeText && !on ? `<span class="cmd-range">${rangeText}</span>` : ''}
        ${look.status ? `<span class="cmd-status">${look.status}</span>` : ''}
        ${on ? '<span class="cmd-armed-chip">Armed</span>' : ''}
      </button>`;
    }).join('');
    sections.push(`<section class="cmd-group"><h4>${group.title}</h4><div class="cmd-tiles">${tiles}</div></section>`);
  });

  const name = unit.name ? NavalExtras.formatShipName(unit) : (UNIT_LABELS[unit.type] || unit.type);
  const armed = getConsoleArmedText(unit);
  host.classList.remove('hidden');
  host.classList.add('cmd-console');
  host.classList.toggle('cmd-is-armed', Boolean(armed));
  host.innerHTML = `
    <header class="cmd-head">
      <span class="cmd-led" aria-hidden="true"></span>
      <span class="cmd-title">Command · <b>${name}</b></span>
      ${armed ? '<button type="button" class="cmd-standdown" data-standdown="1">Stand down</button>' : ''}
    </header>
    ${armed ? `<div class="cmd-armed-bar" role="status"><b>${armed.label}</b><span>${armed.hint}</span></div>` : ''}
    ${renderWeaponStatus(unit)}
    <div class="cmd-body">${sections.join('')}</div>
    <i class="cmd-scroll-cue" aria-hidden="true"></i>`;
  host._cmdCommands = commands;
  queueCommandConsoleScrollCue();
}

/**
 * When the orders panel holds more than its box shows (short phones, sideways phones), its foot
 * fades and reads "More orders" until it's scrolled to the end, so orders under the keys aren't missed.
 */
function updateCommandConsoleScrollCue() {
  const host = captureActionList;
  if (!host) return;
  if (!host.querySelector('.cmd-scroll-cue') && host.classList.contains('cmd-console')) {
    host.insertAdjacentHTML('beforeend', '<i class="cmd-scroll-cue" aria-hidden="true"></i>');
  }
  const hidden = host.scrollHeight - host.scrollTop - host.clientHeight;
  host.classList.toggle('cmd-more-below', host.classList.contains('cmd-console') && hidden > 6);
}

let commandConsoleCueFrame = 0;
function queueCommandConsoleScrollCue() {
  if (commandConsoleCueFrame) return;
  commandConsoleCueFrame = requestAnimationFrame(() => {
    commandConsoleCueFrame = 0;
    updateCommandConsoleScrollCue();
  });
}

captureActionList?.addEventListener('scroll', queueCommandConsoleScrollCue, { passive: true });
window.addEventListener('resize', queueCommandConsoleScrollCue);
// The panel's box also changes when the board fit or the unit card settles after a render.
if (captureActionList && typeof ResizeObserver === 'function') {
  new ResizeObserver(queueCommandConsoleScrollCue).observe(captureActionList);
}

captureActionList?.addEventListener('click', (event) => {
  const standDown = event.target.closest('[data-standdown]');
  if (standDown) {
    flightOpsArmedId = null;
    setPendingSpecialWeaponAction(null);
    return;
  }
  const button = event.target.closest('[data-cmd]');
  if (!button || button.disabled) return;
  const action = captureActionList._cmdCommands?.[Number(button.dataset.cmd)];
  if (!action) return;
  if (action.type === 'radar_on' || action.type === 'radar_off') {
    const unit = currentGameState?.units.find((candidate) => candidate.id === action.actorId);
    if (unit && NavalExtras.isRadarOn(unit) === (action.type === 'radar_on')) return;
    executeContextAction(action);
    return;
  }
  if (action.type === 'pattern_single') {
    // Single = the battleship's normal 3-dice attack: no special pattern armed.
    if (pendingSpecialWeaponAction?.actorId === action.actorId) setPendingSpecialWeaponAction(null);
    return;
  }
  runConsoleCommand(action);
});
