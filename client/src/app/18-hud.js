function renderCaptureActions(state) {
  const selectedUnit = getSelectedUnit(state);
  const capturableIslands = getCapturableIslandsForUnit(selectedUnit, state);
  const loadableSeal = getLoadableSealForUnit(selectedUnit, state);
  const boardableTransports = getBoardableTransportsForSeal(selectedUnit, state);
  const sealTargets = getSealDeploymentTargetsForUnit(selectedUnit, state);
  const torpedoTargets = getTorpedoTargetsForUnit(selectedUnit, state);
  const tomahawkTargets = getTomahawkTargetsForUnit(selectedUnit, state);
  const mineTargets = getMinePlacementTilesForUnit(selectedUnit, state);
  const battleshipUnitTargets = getBattleshipUnitTargetsForMode(selectedUnit, state, BATTLESHIP_ATTACK_MODES.unit);
  const battleshipVerticalTargets = getBattleshipUnitTargetsForMode(selectedUnit, state, BATTLESHIP_ATTACK_MODES.vertical);
  const battleshipHorizontalTargets = getBattleshipUnitTargetsForMode(selectedUnit, state, BATTLESHIP_ATTACK_MODES.horizontal);
  const battleshipConvoyTargets = getBattleshipUnitTargetsForMode(selectedUnit, state, BATTLESHIP_ATTACK_MODES.convoy);
  const focusedCapturableIsland = focusedTile
    ? capturableIslands.find((island) => islandContainsCell(island, focusedTile.row, focusedTile.col))
    : null;
  currentCaptureTarget = focusedCapturableIsland || capturableIslands[0] || null;
  currentContextAction = null;

  if (!canInteract(state) || state.phase !== 'action') {
    captureActionList.replaceChildren();
    captureActionList.classList.add('hidden');
    currentCaptureTarget = null;
    currentContextAction = null;
    captureActionButton.disabled = true;
    captureActionButton.textContent = 'Action';
    captureActionButton.classList.add('hidden');
    captureInlineTarget.textContent = 'Select an amphibious unit to capture an island or a transport carrying a SEAL Team to load or deploy it.';
    captureInlinePanel.classList.remove('visible');
    return;
  }

  captureActionList.replaceChildren();
  captureActionList.classList.add('hidden');

  const actionOptions = [];

  if (boardableTransports.length > 0) {
    boardableTransports.forEach((transport) => {
      actionOptions.push({
        type: 'board_seal',
        transportId: transport.id,
        label: `Board on ${UNIT_LABELS[transport.type] || transport.type}`,
        description: 'This SEAL Team can board a friendly transport on the same tile right now.',
      });
    });
  }

  if (loadableSeal) {
    actionOptions.push({
      type: 'load_seal',
      actorId: selectedUnit.id,
      label: 'Load SEAL Team',
      description: 'This transport is on the same tile as a friendly SEAL Team and can pick it up now.',
    });
  }

  sealTargets.forEach((target) => {
    actionOptions.push({
      type: 'deploy_seal',
      actorId: selectedUnit.id,
      row: target.row,
      col: target.col,
      label: `Deploy SEAL on ${getSealTargetLabel(target, state)}`,
      description: 'This SEAL Team can take over an adjacent destroyer, amphibious assault ship, tower, harbor, or enemy island and is consumed when it succeeds.',
    });
  });

  if (selectedUnit?.type === 'submarine' && !selectedUnit.attackedThisTurn && !selectedUnit.carryingFlagOwner) {
    actionOptions.push({
      type: selectedUnit.submerged ? 'resurface_submarine' : 'submerge_submarine',
      actorId: selectedUnit.id,
      label: selectedUnit.submerged ? 'Resurface' : 'Submerge',
      description: selectedUnit.submerged
        ? 'Resurface this submarine. It gives up its normal attack this turn but can still move and use torpedoes on later turns.'
        : 'Submerge this submarine. It gives up its normal attack this turn but becomes untargetable except by torpedoes until it resurfaces.',
    });
  }

  // Emissions control: every surface ship gets the radar switch.
  if (selectedUnit && NavalExtras.hasShipRadar(selectedUnit) && selectedUnit.owner === state.activePlayer && state.phase === 'action') {
    actionOptions.push({
      type: 'radar_switch',
      actorId: selectedUnit.id,
      radarOn: NavalExtras.isRadarOn(selectedUnit),
      locked: !NavalExtras.canSwitchRadar(state, selectedUnit),
      label: 'Radar',
    });
  }

  if (selectedUnit?.type === 'helicopter' && getAircraftActionsUsed(selectedUnit) < 2) {
    if (selectedUnit.dockedOnCarrierId) {
      actionOptions.push({
        type: 'take_off_helicopter',
        actorId: selectedUnit.id,
        label: 'Take Off',
        description: 'Launch this helicopter from its ship and hover on the same tile with its movement still available.',
      });
    } else {
      const helicopterLandingHost = getAvailableFriendlyCarrierForAircraft(
        state,
        selectedUnit,
        selectedUnit.row,
        selectedUnit.col,
      );
      if (helicopterLandingHost) {
        actionOptions.push({
          type: 'land_helicopter',
          actorId: selectedUnit.id,
          label: `Land on ${UNIT_LABELS[helicopterLandingHost.type] || helicopterLandingHost.type}`,
          description: 'Land this hovering helicopter on the compatible friendly ship sharing its tile.',
        });
      }
    }
  }

  // Last-ditch ram: a damaged ship sinks itself into an adjacent enemy ship.
  if (selectedUnit && selectedUnit.owner === state.activePlayer && state.phase === 'action' && canInteract(state)) {
    const isEnemy = (a, b) => !areOwnersAllied(state, a, b);
    NavalExtras.getRamTargets(selectedUnit, state, isEnemy).forEach((target) => {
      const preview = NavalExtras.previewRam(selectedUnit, target, state);
      actionOptions.push({
        type: 'ram_ship',
        actorId: selectedUnit.id,
        targetId: target.id,
        label: `Ram ${UNIT_LABELS[target.type] || target.type}${preview.escort ? ' (escorted)' : ''}`,
        description: preview.escort
          ? 'An escort destroyer will throw itself in the way and sink. Your ship sinks too.'
          : `Deals ${preview.damage} damage (your ship's remaining HP). Your ship sinks.`,
      });
    });

    // Prize crew: marines (aboard this ship, or selected directly) capture a 1-HP enemy ship.
    const boarders = ['marine', 'marine_raider'].includes(selectedUnit.type)
      ? [selectedUnit]
      : state.units.filter((unit) => unit.transportedByUnitId === selectedUnit.id && ['marine', 'marine_raider'].includes(unit.type));
    boarders.forEach((marine) => {
      NavalExtras.getBoardTargets(marine, state, isEnemy).forEach((target) => {
        actionOptions.push({
          type: 'board_ship',
          actorId: marine.id,
          targetId: target.id,
          label: `Board & capture ${UNIT_LABELS[target.type] || target.type}`,
          description: 'Your marines take the crippled ship: it joins your fleet with 1 HP. The marines become its crew.',
        });
      });
    });
  }

  // Loaded weapons with nothing in reach still show, greyed, so their range is always visible.
  const canOrder = selectedUnit && selectedUnit.owner === state.activePlayer && state.phase === 'action' && !selectedUnit.dockedOnCarrierId;
  if (canOrder && torpedoTargets.length === 0 && canUnitUseTorpedo(selectedUnit)) {
    actionOptions.push({ type: 'fire_torpedo', actorId: selectedUnit.id, label: 'Use Torpedo', disabled: true });
  }
  if (canOrder && tomahawkTargets.length === 0 && canUnitUseTomahawk(selectedUnit)) {
    const radarOff = !isTomahawkRadarReady(selectedUnit);
    actionOptions.push({
      type: 'fire_tomahawk',
      actorId: selectedUnit.id,
      label: radarOff ? 'Tomahawk: radar off' : 'Use Tomahawk',
      disabled: true,
      radarOff,
      description: radarOff ? 'Turn radar on to guide a Tomahawk.' : undefined,
    });
  }
  if (canOrder && selectedUnit.type === 'amphibious' && capturableIslands.length === 0) {
    const bank = state.players?.[selectedUnit.owner]?.bank ?? 0;
    actionOptions.push({
      type: 'capture_island',
      actorId: selectedUnit.id,
      label: bank < 2 ? 'Build harbor need 2' : 'Build harbor next to an island',
      disabled: true,
    });
  }
  // Special weapon: cruiser SM-6s, F/A-18 Harpoon, B-2 JASSM, F-35 sensor link.
  const specialWeapon = selectedUnit && NavalExtras.getSpecialWeapon(selectedUnit);
  if (specialWeapon && selectedUnit.owner === state.activePlayer && state.phase === 'action' && (selectedUnit.specialCharges || 0) > 0) {
    const specialTargets = NavalExtras.getSpecialTargets(state, selectedUnit, getSpecialWeaponContext(state));
    actionOptions.push({
      type: 'fire_special',
      actorId: selectedUnit.id,
      label: specialWeapon.label,
      weapon: specialWeapon,
      charges: selectedUnit.specialCharges || 0,
      disabled: specialTargets.length === 0,
      description: specialWeapon.summary,
    });
  }
  if (canOrder && mineTargets.length === 0 && canUnitUseMine(selectedUnit)) {
    actionOptions.push({ type: 'place_mine', actorId: selectedUnit.id, label: 'Place Mine', disabled: true });
  }

  if (torpedoTargets.length > 0) {
    actionOptions.push({
      type: 'fire_torpedo',
      actorId: selectedUnit.id,
      label: 'Use Torpedo',
      description: 'Select torpedo targeting, then click an enemy ship within 2 squares (diagonals too) for a 2-damage shot. Only land or an iceberg in between blocks it.',
    });
  }

  if (tomahawkTargets.length > 0) {
    actionOptions.push({
      type: 'fire_tomahawk',
      actorId: selectedUnit.id,
      label: 'Use Tomahawk',
      description: 'Select Tomahawk targeting, then click an enemy ship or land target to fire a 2-damage strike.',
    });
  }

  if (mineTargets.length > 0) {
    actionOptions.push({
      type: 'place_mine',
      actorId: selectedUnit.id,
      label: 'Place Mine',
      description: 'Select mine placement, then click an adjacent water tile to drop it.',
    });
  }

  if (battleshipUnitTargets.length > 0) {
    actionOptions.push({
      type: BATTLESHIP_ATTACK_MODES.unit,
      actorId: selectedUnit.id,
      label: 'Unit Target',
      description: 'Select one enemy unit to take all 3 battleship attack dice.',
    });
  }

  if (battleshipVerticalTargets.length > 0) {
    actionOptions.push({
      type: BATTLESHIP_ATTACK_MODES.vertical,
      actorId: selectedUnit.id,
      label: 'Vertical Target',
      description: 'Select a target to roll 1 die on it and 1 die on a random eligible unit directly above and below.',
    });
  }

  if (battleshipHorizontalTargets.length > 0) {
    actionOptions.push({
      type: BATTLESHIP_ATTACK_MODES.horizontal,
      actorId: selectedUnit.id,
      label: 'Horizontal Target',
      description: 'Select a target to roll 1 die on it and 1 die on a random eligible unit directly left and right.',
    });
  }

  if (battleshipConvoyTargets.length > 0) {
    actionOptions.push({
      type: BATTLESHIP_ATTACK_MODES.convoy,
      actorId: selectedUnit.id,
      label: 'Convoy Target',
      description: 'Select a stacked enemy tile to spread 1 die across up to 3 eligible units on that tile.',
    });
  }

  if (capturableIslands.length > 0 && currentCaptureTarget) {
    const islandLabel = currentCaptureTarget.territoryName || formatBoardCoordinateLabel(currentCaptureTarget.row, currentCaptureTarget.col);
    actionOptions.push({
      type: 'capture_island',
      row: currentCaptureTarget.row,
      col: currentCaptureTarget.col,
      label: `Build harbor ${islandLabel}`,
      description: capturableIslands.length > 1
        ? 'Multiple islands are in range. The focused island is used first, otherwise the first available target is captured.'
        : 'Your assault ship builds a harbor here now, claiming the island. Costs 2.',
    });
  }

  addFlightOpsOptions(selectedUnit, state, actionOptions);

  currentContextAction = null;
  captureActionButton.disabled = true;
  captureActionButton.classList.add('hidden');
  captureInlinePanel.classList.remove('visible');
  captureInlineTarget.textContent = pendingSpecialWeaponAction ? getSpecialWeaponPrompt(pendingSpecialWeaponAction) : '';
  if (actionOptions.length === 0) {
    currentCaptureTarget = null;
    renderCommandConsole(null, [], state);
    return;
  }
  renderCommandConsole(selectedUnit, actionOptions, state);
}

let currentBoardTileSize = 72;
let boardZoomLevel = 1; // phones: 1 = whole board fits the screen; pinch to raise
const BOARD_MAX_TILE_SIZE = 96;
/** Biggest tile zooming in reaches: phones 96 px; tablets and desktops (a bigger board to start from) 176 px. */
function getBoardMaxTileSize() {
  return isPhoneLayout() ? BOARD_MAX_TILE_SIZE : 176;
}

const PHONE_LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 500px)';

/** A phone held sideways: short and wide. The board sits left, controls in a rail on the right. */
function isPhoneLandscape() {
  return Boolean(window.matchMedia?.(PHONE_LANDSCAPE_QUERY).matches);
}

// Cached: reading innerWidth right after a DOM change forces a full layout, and
// this is asked hundreds of times per render (the biggest single cost in busy games).
let phoneLayoutCache = null;
function isPhoneLayout() {
  if (phoneLayoutCache === null) phoneLayoutCache = window.innerWidth <= 720 || isPhoneLandscape();
  return phoneLayoutCache;
}
window.addEventListener('resize', () => { phoneLayoutCache = null; });
window.addEventListener('orientationchange', () => { phoneLayoutCache = null; });

/** Notch/rounded-corner insets (env() is not readable from JS, so measure a probe). */
const safeAreaProbe = document.createElement('div');
safeAreaProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
document.body.appendChild(safeAreaProbe);
function getSafeAreaInsets() {
  const style = getComputedStyle(safeAreaProbe);
  return {
    left: parseFloat(style.paddingLeft) || 0,
    right: parseFloat(style.paddingRight) || 0,
    top: parseFloat(style.paddingTop) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
  };
}

/** The zoom keys' size on phones (22a-premium-map.js), kept clear of the board in landscape. */
const LANDSCAPE_ZOOM_KEY_SIZE = 28;

/** Width of the landscape control rail: whatever the square board leaves over, within limits. */
function getLandscapeRailWidth() {
  const insets = getSafeAreaInsets();
  const width = document.documentElement.clientWidth || window.innerWidth;
  // The board is fitted to the screen height, so on most phones it leaves width over: the
  // rail used to stay 250-280 px regardless, squeezing a selected ship's card and orders
  // ("RET F… 1…", the Tomahawk key's caption over its range) while ~200 px sat empty
  // beside the board. It now takes what the board leaves, less a margin each side of the
  // board for the zoom keys (see getZoomKeysGapBeside), within 250-400 px.
  const boardSide = window.innerHeight - 16 - insets.top - insets.bottom;
  const keysRoom = 2 * (LANDSCAPE_ZOOM_KEY_SIZE + 8);
  const spare = width - insets.left - insets.right - boardSide - 22 - keysRoom;
  return Math.round(Math.min(400, Math.max(250, spare)));
}

/* The smallest sideways phones (667x375) leave less than the keys' room each side of the
 * centred board once the rail is at its 250 px floor, so the zoom keys sat on the board's
 * top-right squares. There the board moves to the left edge instead, which puts all the
 * slack in one margin beside the rail, wide enough for the keys. */
function isLandscapeRailTight() {
  const insets = getSafeAreaInsets();
  const width = document.documentElement.clientWidth || window.innerWidth;
  const boardSide = window.innerHeight - 16 - insets.top - insets.bottom;
  const spare = width - insets.left - insets.right - boardSide - 22 - 250;
  // Centred, each side gets half the slack; the keys need their own size plus 8 px.
  return spare / 2 < LANDSCAPE_ZOOM_KEY_SIZE + 8;
}

function updateLandscapeRail() {
  const root = document.documentElement;
  if (isPhoneLandscape()) {
    root.style.setProperty('--landscape-rail', `${getLandscapeRailWidth()}px`);
    root.classList.toggle('pm-rail-tight', isLandscapeRailTight());
  } else {
    root.style.removeProperty('--landscape-rail');
    root.classList.remove('pm-rail-tight');
  }
}
updateLandscapeRail();

/* Upright phones: the board's size depends on where the dock starts, and reading that
 * needs a fresh layout. Every redraw used to force one before the board was patched (on
 * a page whose board was about to change anyway), and syncBoardFit (22h-board-fit.js)
 * forced the real one after. Now the size syncBoardFit measured after the last redraw
 * is reused while nothing that moves the dock or the board's top has changed: class
 * names and the orders list's length, none of which need a layout (reading the window's
 * size would force one, so a resize clears the memo instead).
 * If the guess still turns out wrong, syncBoardFit re-fits before the next paint. */
let boardMetricsMemo = null;

/* Body classes that only paint (no box moves), so they don't change the board's fit:
 * the battle letterbox (fixed bars) comes and goes with every kill shot. */
const BOARD_FIT_PAINT_ONLY_BODY_CLASSES = ['killcam-on'];

function getBoardFitBodyClassKey() {
  const list = document.body.classList;
  if (!BOARD_FIT_PAINT_ONLY_BODY_CLASSES.some((name) => list.contains(name))) return document.body.className;
  return Array.from(list).filter((name) => !BOARD_FIT_PAINT_ONLY_BODY_CLASSES.includes(name)).join(' ');
}

function getBoardMetricsMemoKey(gridSize, isWorldMap) {
  if (typeof isPortraitPhoneGame !== 'function' || !isPortraitPhoneGame() || boardZoomLevel > 1) return null;
  const className = (selector) => document.querySelector(selector)?.className ?? '-';
  return [
    gridSize, isWorldMap ? 'w' : 'n',
    getBoardFitBodyClassKey(),
    className('body[data-screen="game"] .actions-grid'),
    document.getElementById('capture-action-list')?.childElementCount ?? '-',
    className('#build-units-panel'),
    className('body[data-screen="game"] .unit-reference-panel'),
    className('.bank-row'),
    typeof tutorialCoach === 'object' ? tutorialCoach.className : '-',
    typeof tutorialCoachReserveBottom === 'number' ? tutorialCoachReserveBottom : 0,
  ].join('|');
}

/** Called by syncBoardFit with the size it just measured from the settled page. */
function rememberBoardMetrics(gridSize, isWorldMap, metrics) {
  const key = getBoardMetricsMemoKey(gridSize, isWorldMap);
  boardMetricsMemo = key ? { key, metrics: { ...metrics } } : null;
}

/** computeBoardMetrics for a redraw: the remembered size when it still holds. */
function getRenderBoardMetrics(gridSize, isWorldMap) {
  const key = boardMetricsMemo && getBoardMetricsMemoKey(gridSize, isWorldMap);
  if (key && key === boardMetricsMemo.key) {
    return { ...boardMetricsMemo.metrics };
  }
  return computeBoardMetrics(gridSize, isWorldMap);
}
window.addEventListener('resize', () => { boardMetricsMemo = null; });
window.addEventListener('orientationchange', () => { boardMetricsMemo = null; });

/** Tile size, gap and padding that fit the board to the screen. */
function computeBoardMetrics(gridSize, isWorldMap) {
  const phone = isPhoneLayout();
  const gap = isWorldMap ? 0 : 1;
  const padding = isWorldMap ? 6 : (phone ? 6 : 14);
  const sideMargin = phone ? 8 : 24;
  let available = Math.max(200, (document.documentElement.clientWidth || window.innerWidth) - (sideMargin * 2));
  if (isPhoneLandscape()) {
    // Use the width beside the control rail and fit the screen height, so every row
    // shows without scrolling (tiles end up about the size they are in portrait;
    // the + key zooms in for bigger ones).
    const insets = getSafeAreaInsets();
    const width = (document.documentElement.clientWidth || window.innerWidth) - getLandscapeRailWidth() - insets.left - insets.right - 20;
    // The world map's wooden frame adds a border around the grid.
    const height = window.innerHeight - (isWorldMap ? 34 : 16) - insets.top - insets.bottom;
    available = Math.max(160, Math.min(width, height));
  }
  if (!phone) {
    // Tablets and desktops: the whole board fits the window under the player cards
    // and turn banner, so no row hides below the fold (zoom in for bigger tiles).
    // Desktops (22n-wide-layout.js) put the player cards and banner in the side column, so
    // the board takes the window's full height.
    const deskLayout = typeof isDeskLayout === 'function' && isDeskLayout();
    available = Math.min(available, Math.max(320, window.innerHeight - (deskLayout ? 32 : (isWorldMap ? 108 : 112))));
    // Wide screens keep a column free on the right for the orders panel and unit guide
    // (22n-wide-layout.js), so the board narrows rather than slide under them.
    if (typeof getWideBoardWidthCap === 'function') {
      const cap = getWideBoardWidthCap();
      if (cap) available = Math.min(available, Math.max(320, cap));
    }
    // Upright tablets keep a band under the board for the orders panel and unit guide
    // (22o-tall-layout.js).
    if (typeof getTallBoardHeightCap === 'function') {
      const cap = getTallBoardHeightCap();
      if (cap) available = Math.min(available, Math.max(320, cap));
    }
  }
  if (phone && !isPhoneLandscape()) {
    // Portrait phone: also fit the height between the top of the game and the bottom dock.
    const budget = typeof getPhoneBoardHeightBudget === 'function' ? getPhoneBoardHeightBudget() : null;
    if (budget) available = typeof fitBoardForZoomKeys === 'function' ? fitBoardForZoomKeys(available, budget) : Math.min(available, budget);
  }
  const fitted = Math.floor((available - (padding * 2) - (gap * (gridSize - 1))) / gridSize);
  // The world map fits the whole board on a phone (pinch to zoom in on a theatre).
  // Desktops let tiles grow past 72 px to fill a big window.
  const deskTiles = !phone && typeof isDeskLayout === 'function' && isDeskLayout();
  let tileSize = Math.max(isWorldMap && phone ? 9 : 20, Math.min(deskTiles ? 136 : 72, fitted));
  if (boardZoomLevel > 1) {
    tileSize = Math.min(getBoardMaxTileSize(), Math.round(tileSize * boardZoomLevel));
  }
  return { tileSize, gap, padding };
}

let boardResizeTimer = null;
window.addEventListener('resize', () => {
  updateLandscapeRail();
  window.clearTimeout(boardResizeTimer);
  boardResizeTimer = window.setTimeout(() => {
    if (currentGameState && document.body.dataset.screen === 'game') {
      renderGame(currentGameState);
    }
  }, 150);
});

