/* ================================================================
 * Unit sheet: a summary of the selected (or inspected) unit. On phones it
 * is a bottom sheet that peeks above the action bar and swipes up to show
 * the full unit guide.
 * ================================================================ */
const unitSheetElement = document.getElementById('unit-sheet');
const unitSheetPeek = document.getElementById('unit-sheet-peek');
const unitSheetSummary = document.getElementById('unit-sheet-summary');
let unitSheetExpanded = false;

function setUnitSheetExpanded(expanded) {
  unitSheetExpanded = Boolean(expanded);
  unitSheetElement?.classList.toggle('sheet-expanded', unitSheetExpanded);
  unitSheetPeek?.setAttribute('aria-expanded', String(unitSheetExpanded));
  document.body.classList.toggle('unit-sheet-open', unitSheetExpanded);
}

function getUnitSheetSubject(state) {
  const selected = getSelectedUnit(state);
  if (selected) return { unit: selected, kind: 'selected' };
  const convoy = getSelectedConvoyUnits(state);
  if (convoy?.length) return { convoy, kind: 'convoy' };
  const inspectedId = threatPreviewUnitId || hoverThreatUnitId;
  const inspected = inspectedId ? state.units.find((unit) => unit.id === inspectedId) : null;
  // After the battle any ship can be looked over (17-selection-and-input.js, inspectFinishedBoardUnit).
  if (inspected) return { unit: inspected, kind: state.winner ? 'final' : 'enemy' };
  return null;
}

// Narrow phones (320 px) showed "RET FI… 1…": the value was cut off with the label. The
// value never shrinks now (07c-cic.css), and a two-word label drops its second word there
// ("Ret", "In"), keeping the whole label for screen readers.
function renderUnitSheetStat(label, value, extraClass = '') {
  const space = label.indexOf(' ');
  const shown = space > 0
    ? `<span aria-hidden="true">${label.slice(0, space)}<span class="sheet-stat-more">${label.slice(space)}</span></span><span class="visually-hidden">${label}</span>`
    : label;
  return `<span class="sheet-stat ${extraClass}"><small>${shown}</small><b>${value}</b></span>`;
}

/*
 * Tapping a unit (or letting it go) used to slide the folded strip between 68 and 102 px over
 * 260 ms: a layout and repaint of the blurred panel every frame, ~150 ms of main thread a tap
 * at 4x slowdown. The strip now takes its new height at once and the card's contents fade in
 * (opacity only, so it runs off the main thread); swiping the guide open still slides.
 */
let unitSheetSubjectKey = '';
function noteUnitSheetSubject(subject) {
  const key = !subject ? '' : subject.unit ? `${subject.kind}:${subject.unit.id}` : `${subject.kind}:${subject.convoy.map((unit) => unit.id).join(',')}`;
  const hadSubject = unitSheetElement?.classList.contains('sheet-has-subject');
  if (unitSheetElement && Boolean(subject) !== Boolean(hadSubject)) {
    unitSheetElement.classList.add('sheet-subject-swap');
    unitSheetElement.classList.toggle('sheet-has-subject', Boolean(subject));
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => unitSheetElement.classList.remove('sheet-subject-swap')));
  }
  if (key !== unitSheetSubjectKey && key && unitSheetSummary?.animate && !prefersReducedMotion()) {
    unitSheetSummary.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  }
  unitSheetSubjectKey = key;
}

function renderUnitSheet(state) {
  if (!unitSheetSummary || !state) return;
  const subject = getUnitSheetSubject(state);
  noteUnitSheetSubject(subject);
  if (!subject) {
    unitSheetSummary.innerHTML = `<div class="sheet-empty"><strong>Unit guide</strong><span class="sheet-empty-long">Tap a unit for details · swipe up for every unit's stats</span><span class="sheet-empty-short">Tap a unit · swipe up for all units</span></div>`;
    return;
  }
  if (subject.kind === 'convoy') {
    const units = subject.convoy;
    const totalHp = units.reduce((sum, unit) => sum + unit.hp, 0);
    const icons = units.slice(0, 5).map((unit) => {
      const src = getUnitIconPath(unit.type, unit.owner);
      return src ? `<img class="${getVeteranIconClass(unit).trim()}" src="${src}" alt="" />` : '';
    }).join('');
    const maxHp = units.reduce((sum, unit) => sum + (unit.maxHp || unit.hp), 0);
    const allAircraft = units.every((unit) => unit.isAircraft);
    const { move, slowest } = getStackGroupPace(units);
    const inReach = getSelectionModel(state).attackableTargetIds.size;
    // "Move 7" on a flight that could only go 4 squares: aircraft stay within support range of
    // a carrier (4, or 6 with an admiral aboard), and only the unit guide said so.
    const tethered = allAircraft && !WorldMap.isWorldState(state) && units.some((unit) => !getUnitRule(unit)?.supportRangeExempt);
    const admiral = tethered && state.units.some((unit) => unit.owner === units[0].owner && unit.type === 'carrier' && unit.admiralLoaded);
    const tether = tethered ? ` · stays within ${admiral ? 6 : 4} of a carrier` : '';
    unitSheetSummary.innerHTML = `<div class="sheet-row">
      <div class="sheet-icons">${icons}</div>
      <div class="sheet-name"><strong>${allAircraft ? 'Flight' : 'Convoy'} <em>${describeStackGroup(units)}</em></strong><span>Moves and fires together${slowest ? ' · slowest sets the pace' : ''}${tether}</span></div>
    </div>
    <div class="sheet-stats">
      ${renderUnitSheetStat('Move', move)}
      ${renderUnitSheetStat('HP', `${totalHp}/${maxHp}`)}
      ${renderUnitSheetStat('In reach', inReach || '—')}
      ${renderUnitSheetStat(allAircraft ? 'Aircraft' : 'Units', units.length)}
    </div>`;
    return;
  }
  const { unit, kind } = subject;
  const rule = currentUnitRules?.[unit.type] || {};
  const label = UNIT_LABELS[unit.type] || unit.type;
  const src = getUnitIconPath(unit.type, unit.owner);
  const maxHp = unit.maxHp || unit.hp;
  const pips = Array.from({ length: Math.min(maxHp, 12) }, (_, index) => `<i class="${index < unit.hp ? 'on' : ''}"></i>`).join('');
  const allowance = getMovementAllowance(unit);
  const moveLeft = typeof unit.remainingMove === 'number' ? unit.remainingMove : (unit.movedThisTurn ? 0 : allowance);
  const range = getMaxAttackRange(unit, state);
  const dice = getUnitAttackDice(unit, null, state);
  // Units with extra dice against aircraft (cruiser, F-22) show both.
  const airRule = getUnitRule(unit).antiAirDice;
  const airDice = airRule ? airRule + (dice - (rule.attackDice ?? 0)) : 0;
  // The reach right now, with this ship's own radar as it is set (on: +1, silent: -1).
  const rangeText = range || '—';
  const weapons = getWeaponStatusText(unit).replace(/^ carrying /, '');
  // The selected ship's radar scope already reads "EMCON" or its reach, so there the words are
  // only shown when a narrow card hides the scope (08-landscape.css).
  const radarWords = NavalExtras.hasShipRadar(unit) ? (NavalExtras.isRadarOn(unit) ? 'radar on' : 'radar silent') : '';
  const radarText = radarWords ? (kind === 'selected' ? `<i class="sheet-radar-words"> · ${radarWords}</i>` : ` · ${radarWords}`) : '';
  // Enemies read as a CIC track: number, bearing and range from your ship.
  const reference = kind === 'enemy' ? getReferenceUnit(state, unit) : null;
  const track = kind === 'enemy' ? `Track ${getTrackNumber(unit)} · hostile${reference ? ` · ${formatBearingRange(reference, unit)}` : ''}` : '';
  // Capture the flag: who has which flag leads the line (it's what the match turns on).
  const flagNote = unit.carryingFlagOwner && kind !== 'final' ? getUnitSheetFlagNote(unit, state, kind) : '';
  const status = flagNote + (kind === 'enemy' ? `${getTeamName(unit.owner)} · ${track}` : kind === 'final' ? `${getTeamName(unit.owner)} · ${unit.hp > 0 ? 'afloat' : 'sunk'}` : getUnitStatusLabel(unit)) + radarText;
  const bonusDice = NavalExtras.getVeteranDiceBonus(unit);
  const liveDice = n => n > 0 ? n + bonusDice : 0;
  const split = unit.type === 'amphibious';
  const attackText = split
    ? 'W' + liveDice(rule.waterAttackDice) + ' / L' + liveDice(rule.landAttackDice)
    : (dice ? dice + 'd' + (airDice ? '/' + airDice + 'd✈' : '') : '—');
  const costText = kind === 'selected' && Number.isFinite(rule.cost)
    ? '<small class="sheet-cost">Cost ' + rule.cost + '</small>' : '';
  const scope = kind === 'selected' ? renderRadarScope(unit, state) : '';
  unitSheetSummary.innerHTML = `<div class="sheet-row">
    ${src ? `<img class="sheet-icon${getVeteranIconClass(unit)}" src="${src}" alt="" />` : ''}
    <div class="sheet-name">
      <strong>${unit.name ? `${NavalExtras.formatShipName(unit)} <em>${label}</em>` : label}</strong>
      <span>${status}${weapons ? ` · ${weapons}` : ''}${unit.capturedFrom ? ' · captured' : ''}${renderServiceRecordTail(unit)}</span>
      ${renderKillMarks(unit)}
    </div>
    ${scope}
    <div class="sheet-hp"><small>HP ${unit.hp}/${maxHp}</small><div class="sheet-pips">${pips}</div>${costText}</div>
  </div>
  <div class="sheet-stats">
    ${renderUnitSheetStat('Move', kind === 'selected' ? `${moveLeft}/${allowance}` : allowance)}
    ${renderUnitSheetStat('Range', rangeText)}
    ${renderUnitSheetStat('Atk', attackText + (bonusDice ? ` <small class="vet-bonus">+${bonusDice} veteran</small>` : ''))}
    ${renderUnitSheetStat('Ret fire', getCounterattackDice(unit) > 0 ? `${getCounterattackDice(unit)}d${getUnitRule(unit).counterattackAircraftOnly ? ' vs air' : ''}` : '—')}
  </div>`;
}

// Swipe (or tap) the peek bar to open and close the sheet. The sheet follows the finger,
// then settles open or folded: a flick decides by its direction, a slow drag once it has
// gone a fifth of the way (at most 80 px).
const UNIT_SHEET_FLICK = 0.35; // px per ms
let unitSheetDrag = null;

/** The sheet's folded and open heights, measured without the slide. */
function measureUnitSheetHeights() {
  const sheet = unitSheetElement;
  const wasOpen = sheet.classList.contains('sheet-expanded');
  sheet.style.transition = 'none';
  sheet.classList.add('sheet-expanded');
  const open = sheet.getBoundingClientRect().height;
  sheet.classList.remove('sheet-expanded');
  const folded = sheet.getBoundingClientRect().height;
  sheet.classList.toggle('sheet-expanded', wasOpen);
  void sheet.offsetHeight;
  sheet.style.transition = '';
  return { open: Math.max(open, folded), folded };
}

function startUnitSheetFollow(drag) {
  const { open, folded } = measureUnitSheetHeights();
  Object.assign(drag, { open, folded, from: unitSheetElement.getBoundingClientRect().height, following: true });
  unitSheetElement.classList.add('sheet-dragging');
}

function followUnitSheet(drag, clientY) {
  const wanted = drag.from - (clientY - drag.y);
  // Past either end it only gives a little.
  const height = wanted > drag.open ? drag.open + (wanted - drag.open) / 4
    : wanted < drag.folded ? drag.folded - (drag.folded - wanted) / 4 : wanted;
  drag.height = height;
  unitSheetElement.style.maxHeight = `${Math.round(height)}px`;
}

function settleUnitSheet(drag) {
  const travel = Math.max(1, drag.open - drag.folded);
  const moved = drag.height - drag.from; // + up (opening), - down
  const velocity = drag.velocity || 0; // px per ms, + down
  const threshold = Math.min(80, travel * 0.2);
  let open = unitSheetExpanded;
  if (velocity <= -UNIT_SHEET_FLICK) open = true;
  else if (velocity >= UNIT_SHEET_FLICK) open = false;
  else if (moved > threshold) open = true;
  else if (moved < -threshold) open = false;
  // Same frame: the slide (re-enabled) runs from where the finger left it.
  unitSheetElement.classList.remove('sheet-dragging');
  unitSheetElement.style.maxHeight = '';
  setUnitSheetExpanded(open);
}

unitSheetPeek?.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  unitSheetDrag = { y: event.clientY, moved: false, id: event.pointerId, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
  try { unitSheetPeek.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
});
unitSheetPeek?.addEventListener('pointermove', (event) => {
  const drag = unitSheetDrag;
  if (!drag || drag.id !== event.pointerId) return;
  if (!drag.moved && Math.abs(event.clientY - drag.y) > 8) {
    drag.moved = true;
    startUnitSheetFollow(drag);
  }
  const dt = event.timeStamp - drag.lastT;
  if (dt > 0) {
    // Smoothed, so one jittery sample doesn't decide a flick.
    const instant = (event.clientY - drag.lastY) / dt;
    drag.velocity = drag.velocity * 0.35 + instant * 0.65;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
  }
  if (drag.following) followUnitSheet(drag, event.clientY);
});
unitSheetPeek?.addEventListener('pointerup', (event) => {
  const drag = unitSheetDrag;
  if (!drag || drag.id !== event.pointerId) return;
  unitSheetDrag = null;
  if (!drag.moved) {
    setUnitSheetExpanded(!unitSheetExpanded);
    return;
  }
  // A finger that stopped before lifting isn't a flick.
  if (event.timeStamp - drag.lastT > 90) drag.velocity = 0;
  if (drag.following) settleUnitSheet(drag);
});
unitSheetPeek?.addEventListener('pointercancel', () => {
  const drag = unitSheetDrag;
  unitSheetDrag = null;
  if (drag?.following) {
    unitSheetElement.classList.remove('sheet-dragging');
    unitSheetElement.style.maxHeight = '';
  }
});
unitSheetPeek?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    setUnitSheetExpanded(!unitSheetExpanded);
  }
});
// Touching the board closes an open sheet so it never hides the action.
boardGrid?.addEventListener('pointerdown', () => {
  if (unitSheetExpanded) setUnitSheetExpanded(false);
});

// The folded strip's height with a unit tapped (07c-cic.css caps it at 102 px; 112 matches the
// board's fit, 22h-board-fit.js), and how far the scroll room under the board may lag.
const UNIT_SHEET_CARD_BUDGET = 112;
const DOCK_CLEARANCE_SLACK = 2;

// Keep the sheet sitting right on top of the action bar, whatever its height.
const unitSheetActionBar = document.querySelector('.actions-grid');
if (unitSheetActionBar && 'ResizeObserver' in window) {
  new ResizeObserver(() => syncBoardDockClearance()).observe(unitSheetActionBar);
  const sheetElement = document.getElementById('unit-sheet');
  if (sheetElement) {
    // The sheet eases its height as the guide is swiped open or shut (06-phone.css).
    // Following it frame by frame rewrote --dock-clearance on <body> every frame, and a custom
    // property there restyles the whole page (~1600 elements): ~400 ms of main thread a tap at
    // 4x slowdown when tapping a unit still slid it. The clearance is only scroll room under
    // the board, so it waits for the slide to end and then catches up once.
    let sliding = 0;
    const isHeightSlide = (event) => event.target === sheetElement && event.propertyName === 'max-height';
    sheetElement.addEventListener('transitionrun', (event) => { if (isHeightSlide(event)) sliding += 1; });
    const settle = (event) => {
      if (!isHeightSlide(event)) return;
      sliding = Math.max(0, sliding - 1);
      if (!sliding) syncBoardDockClearance();
    };
    sheetElement.addEventListener('transitionend', settle);
    sheetElement.addEventListener('transitioncancel', settle);
    new ResizeObserver(() => { if (!sliding) syncBoardDockClearance(); }).observe(sheetElement);
  }
}

/**
 * Phones held upright: the unit card, command console and buttons are docked over
 * the bottom of the screen. Reserve exactly that much room under the board, so the
 * page can always scroll the board's bottom rows clear of the dock.
 */
function getBoardDockTop({ budgetUnitCard = false, sheetShift = 0 } = {}) {
  const tops = [unitSheetActionBar, document.getElementById('unit-sheet')]
    .filter((element) => element && element.getClientRects().length > 0 && getComputedStyle(element).position === 'fixed')
    .map((element) => {
      if (element.id !== 'unit-sheet') return element.getBoundingClientRect().top;
      const open = unitSheetExpanded || element.classList.contains('sheet-dragging');
      const box = element.getBoundingClientRect();
      const rect = { top: box.top - sheetShift, bottom: box.bottom - sheetShift };
      // Budgeting room: count the folded strip at the height it takes once a unit is tapped
      // (as the board's fit does, 22h-board-fit.js), so neither tapping a unit nor opening
      // the guide changes it.
      if (budgetUnitCard) return Math.min(open ? Infinity : rect.top, rect.bottom - UNIT_SHEET_CARD_BUDGET);
      // An expanded sheet is a temporary overlay; count only its folded height.
      if (open) return unitSheetActionBar.getBoundingClientRect().top - 72;
      return rect.top;
    });
  return tops.length ? Math.min(...tops) : window.innerHeight;
}

function syncBoardDockClearance() {
  // Everything is measured before either custom property is written: writing one on <body>
  // and then measuring restyles the whole page (~1600 elements) a second time.
  const barHeight = unitSheetActionBar ? unitSheetActionBar.offsetHeight : 0;
  const phone = document.body.dataset.screen === 'game' && isPhoneLayout() && !isPhoneLandscape();
  let clearance = null;
  if (phone) {
    // The unit card sits on the keys (bottom: --action-bar-height + 14px, 06-phone.css). When
    // the keys just grew (a unit tapped; this runs before their ResizeObserver would), it will
    // move up by as much once the new height is written.
    const written = parseFloat(document.body.style.getPropertyValue('--action-bar-height'));
    const sheetShift = barHeight - (Number.isFinite(written) ? written : 64);
    // Room for the dock plus a little more, so a bottom-row unit's squares also clear it.
    clearance = Math.max(0, Math.round(window.innerHeight - getBoardDockTop({ budgetUnitCard: true, sheetShift })
      + Math.max(40, currentBoardTileSize * 1.7)));
  }
  if (unitSheetActionBar) setBodyStyleVar('--action-bar-height', `${barHeight}px`);
  if (clearance === null) {
    if (document.body.style.getPropertyValue('--dock-clearance')) document.body.style.removeProperty('--dock-clearance');
    return;
  }
  // A pixel or two either way (the board's squares rounding differently after a refit)
  // isn't worth a restyle of the page.
  const current = parseFloat(document.body.style.getPropertyValue('--dock-clearance'));
  if (Number.isFinite(current) && Math.abs(current - clearance) <= DOCK_CLEARANCE_SLACK) return;
  setBodyStyleVar('--dock-clearance', `${clearance}px`);
}

/** Custom properties on <body> reach every element: write one only when its value changes. */
function setBodyStyleVar(name, value) {
  if (document.body.style.getPropertyValue(name) !== value) document.body.style.setProperty(name, value);
}

/** Scroll the page so a tile (and a row of room around it) sits clear of the dock. */
let lastRevealedSelection = null;
function revealSelectedUnitAboveDock(state) {
  if (!state || document.body.dataset.screen !== 'game' || !isPhoneLayout() || isPhoneLandscape()) return;
  const unitId = selectedUnitId;
  if (!unitId || unitId === lastRevealedSelection) {
    if (!unitId) lastRevealedSelection = null;
    return;
  }
  lastRevealedSelection = unitId;
  const unit = state.units?.find((entry) => entry.id === unitId);
  if (!unit) return;
  const tile = boardGrid.querySelector(`.tile[data-tile-row="${unit.row}"][data-tile-col="${unit.col}"]`);
  if (!tile) return;
  const rect = tile.getBoundingClientRect();
  const dockTop = getBoardDockTop();
  const room = rect.height * 1.6;
  const overflow = rect.bottom + room - dockTop;
  if (overflow > 0) window.scrollBy({ top: Math.ceil(overflow), behavior: 'smooth' });
}

function getUnitSheetFlagNote(unit, state, kind) {
  const flagOwner = unit.carryingFlagOwner;
  const flagName = flagOwner === 'engineer' ? 'Engineer flag' : `${escapeHtml(getTeamName(flagOwner))} flag`;
  let where = '';
  if (kind !== 'enemy' && flagOwner !== 'engineer' && !isSmearEngineerMode(state)) {
    where = areOwnersAllied(state, flagOwner, unit.owner) ? ' · take it home' : ' · to a friendly Yard';
  }
  return `<b class="sheet-flag-note">${kind === 'enemy' ? 'Has ' : 'Carrying '}${flagName}</b>${where} · `;
}
