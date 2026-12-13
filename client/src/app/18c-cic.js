/*
 * Combat information centre (CIC) touches for the battle controls:
 * - bearing and range readouts in navy notation (BRG 045 · 18 NM),
 * - a radar scope on the selected ship's card, sweeping and painting contacts,
 * - weapon status lights on the command console,
 * - kill markers painted on a unit's card for what it has sunk,
 * - the fire-control lock sequence (tracking, solution, fire) before a shot.
 */

/** One board square reads as 6 nautical miles on the readouts. */
const NM_PER_SQUARE = 6;

/** True bearing from one unit to another, 000 to 359, with north up the board. */
function getBearing(from, to) {
  const degrees = (Math.atan2(to.col - from.col, from.row - to.row) * 180) / Math.PI;
  return Math.round((degrees + 360) % 360) % 360;
}

function getRangeSquares(from, to) {
  return Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
}

function formatBearingRange(from, to) {
  if (!from || !to) return '';
  const squares = getRangeSquares(from, to);
  return `BRG ${String(getBearing(from, to)).padStart(3, '0')} · ${squares * NM_PER_SQUARE} NM`;
}

/** A stable four-digit track number for an enemy contact, as a CIC would assign. */
function getTrackNumber(unit) {
  let hash = 0;
  String(unit?.id || '').split('').forEach((char) => { hash = (hash * 31 + char.charCodeAt(0)) >>> 0; });
  return 4000 + (hash % 6000);
}

/** The ship to measure an enemy against: the selected unit, else your nearest unit. */
function getReferenceUnit(state, enemy) {
  const selected = getSelectedUnit(state);
  if (selected && selected.id !== enemy.id) return selected;
  const viewer = getViewerSeat?.(state) || state.activePlayer;
  let best = null;
  state.units.forEach((unit) => {
    if (unit.owner !== viewer || unit.hp <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    if (!best || getRangeSquares(unit, enemy) < getRangeSquares(best, enemy)) best = unit;
  });
  return best;
}

/* ---------- Radar scope ---------- */
const SCOPE_SWEEP_SECONDS = 3.2;

/**
 * A small PPI scope for a ship's card. Radar on: a sweeping beam over range rings,
 * hostile contacts in red and friends in blue, each blip flaring as the beam passes.
 * Radar silent (EMCON): the scope goes dark; only enemy ships radiating their own
 * radar show, as bearing strobes from passive receivers.
 */
function renderRadarScope(unit, state) {
  if (!unit || !NavalExtras.hasShipRadar(unit) || !state) return '';
  const radarOn = NavalExtras.isRadarOn(unit);
  const sight = getUnitRevealRadius(unit);
  const scopeRange = Math.max(4, sight + 2);
  const size = 48;
  const center = size / 2;
  const radius = center - 3;
  const plot = (other) => {
    const dx = other.col - unit.col;
    const dy = other.row - unit.row;
    const distance = Math.abs(dx) + Math.abs(dy);
    if (!distance || distance > scopeRange) return null;
    const angle = Math.atan2(dx, -dy);
    const r = (distance / scopeRange) * radius;
    return { x: center + Math.sin(angle) * r, y: center - Math.cos(angle) * r, bearing: (angle * 180 / Math.PI + 360) % 360 };
  };
  const viewer = unit.owner;
  const blips = [];
  const strobes = [];
  state.units.forEach((other) => {
    if (other.id === unit.id || other.hp <= 0 || other.dockedOnCarrierId || other.transportedByUnitId) return;
    if (other.type === 'mine' || other.type === 'flag_bridge') return;
    const friendly = areOwnersAllied(state, other.owner, viewer);
    if (!radarOn) {
      // Passive: enemy ships with radar on give away their bearing.
      if (friendly || !NavalExtras.isRadarOn(other)) return;
      const dx = other.col - unit.col;
      const dy = other.row - unit.row;
      const angle = Math.atan2(dx, -dy);
      strobes.push(`<line x1="${center}" y1="${center}" x2="${(center + Math.sin(angle) * radius).toFixed(1)}" y2="${(center - Math.cos(angle) * radius).toFixed(1)}" class="scope-strobe"/>`);
      return;
    }
    if (!friendly && !isUnitVisibleToOwner(state, viewer, other)) return;
    const at = plot(other);
    if (!at) return;
    const delay = ((at.bearing / 360) * SCOPE_SWEEP_SECONDS).toFixed(2);
    blips.push(`<i class="scope-blip ${friendly ? 'friend' : 'hostile'}" style="left:${((at.x / size) * 100).toFixed(1)}%;top:${((at.y / size) * 100).toFixed(1)}%;animation-delay:${delay}s"></i>`);
  });
  const rings = [1, 2 / 3, 1 / 3].map((k) => `<circle cx="${center}" cy="${center}" r="${(radius * k).toFixed(1)}" class="scope-ring"/>`).join('');
  const label = radarOn ? `${scopeRange * NM_PER_SQUARE} NM` : 'EMCON';
  // Layers, so every moving part is a whole element the compositor can turn or fade: the
  // face, the sweep (turns), the bearing strobes (fade together), the blips (each flares as
  // the beam passes) and your own ship's dot. Animating parts inside one SVG laid out and
  // repainted the scope 60 times a second while a ship was selected.
  return `<div class="cic-scope${radarOn ? '' : ' silent'}" title="${radarOn ? 'Radar picture' : 'Radar silent: passive bearings only'}" aria-hidden="true">
    <div class="scope-dial">
      <svg class="scope-base" viewBox="0 0 ${size} ${size}">
        <circle cx="${center}" cy="${center}" r="${radius}" class="scope-face"/>
        ${rings}
        <line x1="${center}" y1="3" x2="${center}" y2="${size - 3}" class="scope-ring"/><line x1="3" y1="${center}" x2="${size - 3}" y2="${center}" class="scope-ring"/>
      </svg>
      ${radarOn ? `<svg class="scope-sweep" viewBox="0 0 ${size} ${size}"><path d="M${center},${center} L${center},${center - radius} A${radius},${radius} 0 0,1 ${(center + Math.sin(0.55) * radius).toFixed(1)},${(center - Math.cos(0.55) * radius).toFixed(1)} Z" class="scope-beam"/><line x1="${center}" y1="${center}" x2="${center}" y2="${center - radius}" class="scope-beam-edge"/></svg>` : ''}
      ${strobes.length ? `<svg class="scope-strobes" viewBox="0 0 ${size} ${size}">${strobes.join('')}</svg>` : ''}
      ${blips.join('')}
      <i class="scope-own"></i>
    </div>
    <span>${label}</span>
  </div>`;
}

/* ---------- Kill markers ---------- */
const KILL_MARK_GLYPHS = {
  aircraft: '<path d="M6 0 L7 4 L12 6 L12 7 L7 6.5 L6.6 9.5 L8 11 L8 12 L6 11.4 L4 12 L4 11 L5.4 9.5 L5 6.5 L0 7 L0 6 L5 4 Z"/>',
  submarine: '<path d="M0 7 Q0 5 2 5 L10 5 Q12 5 12 6.5 Q12 8 10 8 L2 8 Q0 8 0 7 Z M5 3 L7.5 3 L7.5 5 L5 5 Z"/>',
  troops: '<circle cx="6" cy="3" r="2.2"/><path d="M2.5 12 L3.5 6.5 L8.5 6.5 L9.5 12 Z"/>',
  ship: '<path d="M0 6 L12 6 L10.5 9 L1.5 9 Z M4 3.5 L8 3.5 L8 6 L4 6 Z M6 1.5 L6.8 1.5 L6.8 3.5 L6 3.5 Z"/>',
};

function getKillMarkKind(type) {
  const rule = currentUnitRules?.[type] || {};
  if (rule.isAircraft) return 'aircraft';
  if (type === 'submarine') return 'submarine';
  if (['marine', 'marine_raider', 'seal', 'army'].includes(type) || rule.isTroop) return 'troops';
  return 'ship';
}

/** Silhouettes painted on a unit's card, one per kill, as crews paint on the bridge wing. */
function renderKillMarks(unit) {
  const marks = unit?.killMarks || [];
  const extra = Math.max(0, (unit?.kills || 0) - marks.length);
  if (!marks.length && !extra) return '';
  const icons = marks.map((type) => `<svg viewBox="0 0 12 12" class="kill-mark kill-${getKillMarkKind(type)}" role="img" aria-label="${UNIT_LABELS[type] || type}"><title>${UNIT_LABELS[type] || type}</title>${KILL_MARK_GLYPHS[getKillMarkKind(type)]}</svg>`).join('');
  return `<div class="kill-marks" title="${unit.kills || marks.length} kill${(unit.kills || marks.length) === 1 ? '' : 's'}">${icons}${extra ? `<b>+${extra}</b>` : ''}</div>`;
}

/* ---------- Weapon status lights ---------- */
/**
 * One status light per weapon system on the console: green ready or loaded, amber
 * fired or recharging this turn, red expended (reload at the shipyard). The railgun
 * also shows its capacitor bank, full when ready and draining once it has fired.
 */
function renderWeaponStatus(unit) {
  if (!unit) return '';
  const rule = getUnitRule(unit);
  const ship = !unit.isAircraft;
  const tubes = ['destroyer', 'submarine', 'frigate', 'battleship'].includes(unit.type);
  const fired = Boolean(unit.attackedThisTurn);
  const rows = [];
  const dice = rule.attackDice || 0;
  if (dice > 0) {
    if (unit.type === 'battleship') {
      rows.push({ name: 'Railgun', state: fired ? 'amber' : 'green', text: fired ? 'Recharging' : 'Charged', meter: fired ? 0.15 : 1 });
    } else {
      rows.push({ name: NavalExtras.getBasicAttackWeapon(unit, null).name, state: fired ? 'amber' : 'green', text: fired ? 'Fired' : 'Ready' });
    }
  }
  if (tubes) {
    rows.push({ name: 'Torpedo', state: unit.torpedoLoaded ? (fired ? 'amber' : 'green') : 'red', text: unit.torpedoLoaded ? 'Loaded' : 'Expended' });
    const tomahawks = unit.tomahawkCharges || 0;
    rows.push({ name: 'Tomahawk', state: tomahawks > 0 ? (fired ? 'amber' : 'green') : 'red', text: tomahawks > 0 ? `${tomahawks} ready` : 'Expended' });
    if (unit.type !== 'submarine' || unit.mineLoaded) {
      rows.push({ name: 'Mine', state: unit.mineLoaded ? 'green' : 'red', text: unit.mineLoaded ? 'Loaded' : 'Empty' });
    }
  }
  const special = NavalExtras.getSpecialWeapon(unit);
  if (special) {
    const left = unit.specialCharges || 0;
    rows.push({ name: special.label, state: left > 0 ? 'green' : 'red', text: left > 0 ? (special.charges > 1 ? `${left}/${special.charges} ready` : 'Loaded') : 'Expended' });
  }
  if (unit.isAircraft) {
    rows.push({ name: 'Flares', state: unit.flareLoaded ? 'green' : 'red', text: unit.flareLoaded ? 'Loaded' : 'Expended' });
  }
  if (ship && NavalExtras.hasShipRadar(unit)) {
    rows.push({ name: 'Radar', state: NavalExtras.isRadarOn(unit) ? 'green' : 'dark', text: NavalExtras.isRadarOn(unit) ? 'Active' : 'Silent' });
  }
  if (!rows.length) return '';
  return `<div class="wpn-status" role="list" aria-label="Weapon status">${rows.map((row) => `<span class="wpn-row ${row.state}" role="listitem">
      <i class="wpn-light" aria-hidden="true"></i><b>${row.name}</b><small>${row.text}</small>
      ${typeof row.meter === 'number' ? `<span class="wpn-meter" aria-hidden="true"><span style="width:${Math.round(row.meter * 100)}%"></span></span>` : ''}
    </span>`).join('')}</div>`;
}

/* ---------- Fire-control lock sequence ---------- */
let fireControlRunning = false;

/**
 * Plays a short lock-on before a shot: brackets close on the target while the card
 * reads Tracking, then Solution, then Fire (the railgun charges its capacitors on
 * the way). Then calls fire(). Quick by design, and near-instant with reduced motion.
 */
function runFireControl(target, fire) {
  if (fireControlRunning) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const stepMs = reduced ? 40 : 200;
  const card = combatPreviewCard;
  const fireButton = card?.querySelector('.cp-fire');
  const railgun = getSelectedUnit(currentGameState)?.type === 'battleship';
  if (!card || !fireButton) {
    fire();
    return;
  }
  fireControlRunning = true;
  card.classList.add('cp-locking');
  if (railgun) card.classList.add('cp-locking-rail');
  const bracket = spawnTargetBracket(target, stepMs * 3);
  const steps = [['Tracking', 'track'], ['Solution', 'solve'], [railgun ? 'Fire · rail' : 'Fire', 'fire']];
  steps.forEach(([label, stage], index) => {
    window.setTimeout(() => {
      fireButton.textContent = label;
      fireButton.dataset.stage = stage;
      bracket?.setAttribute('data-stage', stage);
    }, index * stepMs);
  });
  window.setTimeout(() => {
    fireControlRunning = false;
    card.classList.remove('cp-locking', 'cp-locking-rail');
    fire();
  }, steps.length * stepMs);
}

/** Corner brackets over the target's square that close in as the solution firms up. */
function spawnTargetBracket(target, lifeMs) {
  if (!boardGrid || !target) return null;
  const tile = boardGrid.querySelector(`.tile[data-tile-row="${target.row}"][data-tile-col="${target.col}"]`);
  if (!tile) return null;
  const bracket = document.createElement('div');
  bracket.className = 'board-fx board-overlay fc-bracket';
  // Measure on screen: the tile's offset parent is a row, not the board.
  const tileRect = tile.getBoundingClientRect();
  const gridRect = boardGrid.getBoundingClientRect();
  const zoom = gridRect.width / (boardGrid.offsetWidth || gridRect.width) || 1;
  bracket.style.left = `${(tileRect.left - gridRect.left) / zoom - boardGrid.clientLeft}px`;
  bracket.style.top = `${(tileRect.top - gridRect.top) / zoom - boardGrid.clientTop}px`;
  bracket.style.width = `${tileRect.width / zoom}px`;
  bracket.style.height = `${tileRect.height / zoom}px`;
  bracket.dataset.stage = 'track';
  bracket.innerHTML = '<i></i><i></i><i></i><i></i>';
  boardGrid.append(bracket);
  window.setTimeout(() => bracket.remove(), lifeMs + 450);
  return bracket;
}
