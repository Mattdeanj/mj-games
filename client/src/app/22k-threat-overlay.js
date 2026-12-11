/* ================================================================
 * Threat overlay: a key in the board's corner (under the zoom keys) that
 * tints every square an enemy you can see could hit on its next turn, darker
 * where more enemy units reach. Display only: it reuses the same next-turn
 * reach + gun range the per-square danger badges use (12d-engagement.js
 * getEnemyThreatZones), so a player on a phone can see danger without
 * tapping every enemy ship. The on/off choice is remembered per device.
 * On the world map it's only a red line round the reach, with no counts (aircraft ranges
 * there cover whole oceans, and the squares are a few pixels wide until you zoom in).
 * With one of your ships selected it narrows to the enemies that could hurt that ship.
 * ================================================================ */
const THREAT_OVERLAY_STORAGE_KEY = 'nw-threat-overlay';
let threatOverlayOn = false;
try {
  threatOverlayOn = window.localStorage.getItem(THREAT_OVERLAY_STORAGE_KEY) === '1';
} catch (error) {
  threatOverlayOn = false;
}

const threatOverlayButton = document.createElement('button');
threatOverlayButton.type = 'button';
threatOverlayButton.className = 'pm-threat-toggle';
threatOverlayButton.dataset.threat = 'toggle';
threatOverlayButton.innerHTML = `
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
    <path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
zoomControls.append(threatOverlayButton);

function isThreatOverlayAvailable(state = currentGameState) {
  return Boolean(state && document.body.dataset.screen === 'game' && !state.winner &&
    getVisibilityPerspectivePlayers(state).length);
}

function syncThreatOverlayButton(movers = null) {
  const available = isThreatOverlayAvailable();
  threatOverlayButton.classList.toggle('hidden', !available);
  threatOverlayButton.classList.toggle('on', threatOverlayOn);
  threatOverlayButton.setAttribute('aria-pressed', threatOverlayOn ? 'true' : 'false');
  const subject = available && currentGameState ? getThreatOverlaySubject(movers || getThreatOverlayMovers(currentGameState)) : '';
  const label = threatOverlayOn
    ? (subject ? `Hide enemy reach (showing where ${subject} could be hit)` : 'Hide enemy reach')
    : (subject ? `Show where ${subject} could be hit next turn` : 'Show where enemies can hit next turn');
  threatOverlayButton.setAttribute('aria-label', label);
  threatOverlayButton.title = label;
}

/** Your selected ship (or convoy), when there is one: the overlay then shows its danger only. */
function getThreatOverlayMovers(state) {
  if (typeof getDangerMovers !== 'function') return [];
  const movers = getDangerMovers(state).filter((unit) => unit && !isEnemyOfViewer(state, unit) && unit.hp > 0);
  return movers.length ? movers : [];
}

/**
 * Number of visible enemy units that could hit each square next turn (key -> count).
 * With one of your ships selected, only the enemies that could hurt that ship there
 * count (a sub isn't threatened by an anti-air gun; a stealthy ship only where it can
 * be found), the same rule as the danger badges on its move squares.
 */
function getThreatOverlayCounts(state, movers = getThreatOverlayMovers(state)) {
  const counts = new Map();
  if (!movers.length) {
    const { zones } = getEnemyThreatZones(state, null);
    zones.forEach(({ threat }) => {
      threat.forEach((key) => counts.set(key, (counts.get(key) || 0) + 1));
    });
    return counts;
  }
  const candidates = new Set();
  movers.forEach((mover) => getEnemyThreatZones(state, mover).zones.forEach(({ threat }) => threat.forEach((key) => candidates.add(key))));
  candidates.forEach((key) => {
    const [row, col] = key.split(',').map(Number);
    const count = getMostExposedThreats(state, movers, row, col).length;
    if (count) counts.set(key, count);
  });
  return counts;
}

function getThreatOverlaySubject(movers) {
  if (!movers.length) return '';
  if (movers.length > 1) return 'this convoy';
  return `your ${UNIT_LABELS[movers[0].type] || 'ship'}`;
}

function clearThreatOverlay() {
  boardGrid?.querySelectorAll('.threat-tint').forEach((element) => element.remove());
  boardGrid?.classList.remove('threat-overlay-on', 'threat-for-unit');
}

/** Called after each board render (12d-engagement.js applyEngagementLayers). */
function applyThreatOverlay(state) {
  clearThreatOverlay();
  syncThreatOverlayButton();
  if (!threatOverlayOn || !boardGrid || !isThreatOverlayAvailable(state)) return;
  const movers = getThreatOverlayMovers(state);
  const counts = getThreatOverlayCounts(state, movers);
  boardGrid.classList.toggle('threat-for-unit', movers.length > 0);
  syncThreatOverlayButton(movers);
  if (!counts.size) return;
  boardGrid.classList.add('threat-overlay-on');
  const ownSquares = new Set(state.units
    .filter((unit) => unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId && !isEnemyOfViewer(state, unit) &&
      getVisibilityPerspectivePlayers(state).includes(unit.owner) && !getUnitRule(unit)?.isStructure)
    .map((unit) => `${unit.row},${unit.col}`));
  const isWorld = isWorldMapState(state);
  boardGrid.querySelectorAll('.tile[data-tile-row]').forEach((tile) => {
    const count = counts.get(getTileKey(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol)));
    if (!count) return;
    const tint = document.createElement('span');
    tint.className = `threat-tint threat-${Math.min(3, count)}`;
    // World map: only a red line round the reach (a tint there was a pink half-map).
    if (isWorld) {
      const row = Number(tile.dataset.tileRow);
      const col = Number(tile.dataset.tileCol);
      [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]].forEach(([side, dr, dc]) => {
        if (!counts.has(getTileKey(row + dr, col + dc))) tint.classList.add(`threat-edge-${side}`);
      });
    }
    tint.setAttribute('aria-hidden', 'true');
    // Squares your own ships sit on say how many enemies reach them (a number on
    // every red square was a wall of digits). Move squares carry it on their badge.
    if (ownSquares.has(tile.dataset.tileRow + ',' + tile.dataset.tileCol) && !tile.querySelector('.danger-badge')) {
      const number = document.createElement('span');
      number.className = 'threat-count';
      number.textContent = String(count);
      tint.append(number);
    }
    tile.append(tint);
  });
}

function countVisibleThreats(state) {
  return getEnemyThreatZones(state, null).zones.length;
}

threatOverlayButton.addEventListener('click', (event) => {
  event.stopPropagation();
  const state = currentGameState;
  if (!state) return;
  threatOverlayOn = !threatOverlayOn;
  try {
    window.localStorage.setItem(THREAT_OVERLAY_STORAGE_KEY, threatOverlayOn ? '1' : '0');
  } catch (error) {
    // Remembering the choice is a convenience only.
  }
  applyThreatOverlay(state);
  const subject = getThreatOverlaySubject(getThreatOverlayMovers(state));
  if (!threatOverlayOn) {
    showToast('Enemy reach hidden.');
  } else if (!countVisibleThreats(state)) {
    showToast('Enemy reach on · no enemy in sight can fire next turn.');
  } else if (subject) {
    showToast(`Enemy reach on · for ${subject}: red squares are where it could be hit next turn. Deselect to see every enemy gun.`);
  } else {
    showToast('Enemy reach on · red squares can be hit next turn; darker = more enemy guns. Select a ship to see its own danger.');
  }
});

onPremiumRender(() => syncThreatOverlayButton());
