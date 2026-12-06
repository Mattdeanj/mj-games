/* ================================================================
 * Threat overlay: a key in the board's corner (under the zoom keys) that
 * tints every square an enemy you can see could hit on its next turn, darker
 * where more enemy units reach. Display only: it reuses the same next-turn
 * reach + gun range the per-square danger badges use (12d-engagement.js
 * getEnemyThreatZones), so a player on a phone can see danger without
 * tapping every enemy ship. The on/off choice is remembered per device.
 * Not shown on the world map (aircraft ranges there cover half the map).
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
  return Boolean(state && document.body.dataset.screen === 'game' && !state.winner && !isWorldMapState(state) &&
    getVisibilityPerspectivePlayers(state).length);
}

function syncThreatOverlayButton() {
  const available = isThreatOverlayAvailable();
  threatOverlayButton.classList.toggle('hidden', !available);
  threatOverlayButton.classList.toggle('on', threatOverlayOn);
  threatOverlayButton.setAttribute('aria-pressed', threatOverlayOn ? 'true' : 'false');
  const label = threatOverlayOn ? 'Hide enemy reach' : 'Show where enemies can hit next turn';
  threatOverlayButton.setAttribute('aria-label', label);
  threatOverlayButton.title = label;
}

/** Number of visible enemy units that could hit each square next turn (key -> count). */
function getThreatOverlayCounts(state) {
  const counts = new Map();
  const { zones } = getEnemyThreatZones(state, null);
  zones.forEach(({ threat }) => {
    threat.forEach((key) => counts.set(key, (counts.get(key) || 0) + 1));
  });
  return counts;
}

function clearThreatOverlay() {
  boardGrid?.querySelectorAll('.threat-tint').forEach((element) => element.remove());
  boardGrid?.classList.remove('threat-overlay-on');
}

/** Called after each board render (12d-engagement.js applyEngagementLayers). */
function applyThreatOverlay(state) {
  clearThreatOverlay();
  syncThreatOverlayButton();
  if (!threatOverlayOn || !boardGrid || !isThreatOverlayAvailable(state)) return;
  const counts = getThreatOverlayCounts(state);
  if (!counts.size) return;
  boardGrid.classList.add('threat-overlay-on');
  boardGrid.querySelectorAll('.tile[data-tile-row]').forEach((tile) => {
    const count = counts.get(getTileKey(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol)));
    if (!count) return;
    const tint = document.createElement('span');
    tint.className = `threat-tint threat-${Math.min(3, count)}`;
    tint.setAttribute('aria-hidden', 'true');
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
  if (!threatOverlayOn) {
    showToast('Enemy reach hidden.');
  } else if (!countVisibleThreats(state)) {
    showToast('Enemy reach on · no enemy in sight can fire next turn.');
  } else {
    showToast('Enemy reach on · red squares can be hit next turn; darker = more enemy guns.');
  }
});

onPremiumRender(() => syncThreatOverlayButton());
