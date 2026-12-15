/*
 * Enemies in range: during your action phase, every enemy that at least one of
 * your units could still attack (guns, torpedo, Tomahawk or a special weapon)
 * gets a red outline, without selecting anything. When those units have used
 * their attacks, the outline goes away, so you can see at a glance whether any
 * attacks are left this turn.
 */
/*
 * The opening stack: every fleet starts as one "Yard ×3" square (its ships, with their
 * planes and Marines aboard), which a first-time player can read as just a shipyard.
 * On turn 1, until a unit is picked, squares where two or more of your units are still
 * waiting for orders get a soft amber ring (the "fleet start" pulse, 03-theme.css).
 */
function getFleetStartTileKeys(state, selectionModel) {
  const keys = new Set();
  if (!state || state.winner || state.phase !== 'action' || (state.turn || 1) > 1 || !canInteract(state)) return keys;
  if (WorldMap.isWorldState(state) || selectionModel?.selectedUnit || selectionModel?.selectedConvoyUnits) return keys;
  const counts = new Map();
  let anyActed = false;
  state.units.forEach((unit) => {
    if (unit.owner !== state.activePlayer || unit.hp <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    if (unit.type === 'flag_bridge' || unit.type === 'iceberg' || unit.type === 'mine') return;
    if (unit.hasActed || unit.movedThisTurn || unit.attackedThisTurn) {
      anyActed = true;
      return;
    }
    const key = getTileKey(unit.row, unit.col);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  // Once the fleet has started moving the player has found it: the ring has done its job.
  if (anyActed) return keys;
  counts.forEach((count, key) => { if (count >= 2) keys.add(key); });
  return keys;
}

const enemiesInRangeCache = new WeakMap();
function getEnemiesInRangeTileKeys(state) {
  const keys = new Set();
  if (!state || state.phase !== 'action' || state.winner || !canInteract(state) || WorldMap.isWorldState(state)) return keys;
  if (enemiesInRangeCache.has(state)) return enemiesInRangeCache.get(state);
  const add = (target) => {
    if (target && !isOwnUnit(target) && !areOwnersAllied(state, target.owner, state.activePlayer)) keys.add(getTileKey(target.row, target.col));
  };
  state.units.forEach((unit) => {
    if (unit.owner !== state.activePlayer || !isOwnUnit(unit) || unit.hp <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    try {
      if (canUnitInitiateManualAttack(unit)) getAttackableTargets(unit, state).forEach(add);
      if (canUnitUseTorpedo(unit)) getTorpedoTargetsForUnit(unit, state).forEach(add);
      if (canUnitUseTomahawk(unit)) getTomahawkTargetsForUnit(unit, state).forEach(add);
      const weapon = NavalExtras.getSpecialWeapon(unit);
      if (weapon && !weapon.link) NavalExtras.getSpecialTargets(state, unit, getSpecialWeaponContext(state)).forEach(add);
    } catch (error) {
      // A rule edge case shouldn't stop the board drawing.
    }
  });
  enemiesInRangeCache.set(state, keys);
  return keys;
}

/** "Silent · out of range" / "Lit · in range" tag on enemy ships whose radar changes your reach. */
function appendRadarReachTag(button, unit, state) {
  if (!state || isOwnUnit(unit)) return;
  const shooter = getSelectedUnit(state);
  if (!shooter || !isOwnUnit(shooter) || shooter.isAircraft) return;
  const note = getRadarReachNote(shooter, unit, state);
  if (!note) return;
  const tag = document.createElement('span');
  tag.className = `radar-reach-tag ${note.kind}`;
  tag.textContent = note.kind === 'silent' ? 'Silent' : 'Lit +1';
  tag.title = note.kind === 'silent'
    ? `Radar silent: your guns reach ${note.reach} against it, it is ${note.distance} away`
    : `Radar on: your guns reach ${note.reach} against it`;
  button.classList.add(`radar-reach-${note.kind}`);
  button.append(tag);
}

/**
 * Where each unit of a crowded small tile sits. Ships are long and thin, so
 * they line up side by side across the tile (or one above another when they
 * point east-west) with clear water between them; aircraft and troops sit
 * over them, offset diagonally.
 */
function getStackSlots(units, tileSize, buttonSize) {
  const slots = new Map();
  const ships = units.filter((unit) => !unit.isAircraft && getShipBadgePrefix(unit));
  const others = units.filter((unit) => !ships.includes(unit));
  const free = Math.max(0, tileSize - 2 - buttonSize);
  const centre = Math.round(free / 2);
  if (ships.length) {
    const angles = ships.map((unit) => (canUnitReorient(unit) ? getUnitFacingDegrees(unit) : 0));
    const sideways = angles.filter((angle) => Math.abs(Math.sin((angle * Math.PI) / 180)) > 0.7).length > ships.length / 2;
    // Spread the ship centres evenly over most of the tile.
    const span = tileSize * (ships.length === 2 ? 0.5 : 0.66);
    ships.forEach((unit, index) => {
      const offset = ships.length === 1 ? 0 : Math.round(-span / 2 + (span * index) / (ships.length - 1));
      slots.set(unit.id, sideways
        ? { left: centre, top: centre + offset, z: 1 + index }
        : { left: centre + offset, top: centre, z: 1 + index });
    });
  }
  // Everything else (aircraft above all) flies in formation so each one shows:
  // a pair in echelon, three in a V, four in a diamond, more in a grid. Over
  // ships they fly as a smaller formation across the top of the tile.
  const area = Math.max(1, tileSize - 2);
  const place = (unit, cx, cy, scale, z) => {
    slots.set(unit.id, {
      left: Math.round(cx * area - buttonSize / 2),
      top: Math.round(cy * area - buttonSize / 2),
      z,
      scale,
    });
  };
  if (ships.length) {
    const n = others.length;
    const scale = n <= 2 ? 0.52 : 0.42;
    others.forEach((unit, index) => {
      const cx = n === 1 ? 0.7 : 0.22 + (0.56 * index) / (n - 1);
      const cy = n === 1 ? 0.26 : (index % 2 ? 0.32 : 0.2);
      place(unit, cx, cy, scale, 20 + index);
    });
  } else {
    const formations = {
      1: { scale: 1, at: [[0.5, 0.5]] },
      2: { scale: 0.62, at: [[0.28, 0.44], [0.72, 0.32]] },
      3: { scale: 0.54, at: [[0.5, 0.24], [0.22, 0.6], [0.78, 0.54]] },
      4: { scale: 0.46, at: [[0.5, 0.2], [0.2, 0.46], [0.8, 0.42], [0.42, 0.72]] },
    };
    const formation = formations[others.length];
    others.forEach((unit, index) => {
      if (formation) {
        const [cx, cy] = formation.at[index];
        place(unit, cx, cy, formation.scale, 1 + index);
        return;
      }
      const cols = 3;
      const rows = Math.ceil(others.length / cols);
      const col = index % cols;
      const row = Math.floor(index / cols);
      place(unit, 0.2 + col * 0.3, rows === 1 ? 0.5 : 0.22 + (row * 0.56) / (rows - 1), 0.4, 1 + index);
    });
  }
  return slots;
}

/*
 * Square-by-square board updates. Every redraw still builds each square off-screen
 * (cheap), but a square whose markup is the same as last time keeps the element
 * that's already on the board: the page then lays out and paints only the squares
 * that changed, focus stays put, and running effects aren't restarted. The board's
 * other layers (threat overlay, names, damage, fog ghosts...) redecorate every
 * square after each redraw, as before. tests/e2e/board-patch.mjs checks, over whole
 * games, that the patched board matches a full rebuild.
 */
let boardPatchingEnabled = true;
const boardSquareMarkup = new WeakMap();

/** Click handlers on squares and unit keys live on the element, so a kept square can take the new ones. */
function bindBoardClick(element, handler) {
  element.boardClickHandler = handler;
  element.dataset.boardClick = '';
  element.addEventListener('click', runBoardClick);
}

function runBoardClick(event) {
  const handler = event.currentTarget?.boardClickHandler;
  if (typeof handler === 'function') handler(event);
}

function getBoardClickTargets(tile) {
  return [tile, ...tile.querySelectorAll('[data-board-click]')].filter((element) => element.boardClickHandler);
}

function rememberBoardSquare(tile) {
  boardSquareMarkup.set(tile, tile.outerHTML);
}

/** Swaps only changed squares into the board; false when the board must be rebuilt whole. */
function patchBoardRows(rows) {
  if (!boardPatchingEnabled || boardGrid.dataset.boardKind !== 'naval') return false;
  const oldRows = Array.from(boardGrid.children).filter((child) => child.classList.contains('board-row'));
  if (oldRows.length !== rows.length) return false;
  if (rows.some((row, index) => row.children.length !== oldRows[index].children.length)) return false;
  rows.forEach((row, rowIndex) => {
    const oldRow = oldRows[rowIndex];
    if (oldRow.className !== row.className) oldRow.className = row.className;
    if (oldRow.style.cssText !== row.style.cssText) oldRow.style.cssText = row.style.cssText;
    const oldTiles = Array.from(oldRow.children);
    Array.from(row.children).forEach((tile, colIndex) => {
      const oldTile = oldTiles[colIndex];
      const markup = tile.outerHTML;
      if (boardSquareMarkup.get(oldTile) === markup) {
        const from = getBoardClickTargets(tile);
        const to = getBoardClickTargets(oldTile);
        if (from.length === to.length) {
          from.forEach((element, index) => { to[index].boardClickHandler = element.boardClickHandler; });
          return;
        }
      }
      oldTile.replaceWith(tile);
      boardSquareMarkup.set(tile, markup);
    });
  });
  return true;
}

/**
 * Square markers ("Black Yard", "Gray Flag Onboard"): on small squares (board-tiny) the
 * team name and the extra word are hidden by CSS, leaving a readable "Yard" / "Flag" in the
 * team's colour. The whole text stays in the marker's title for a long press / hover.
 */
function appendMarkerText(marker, team, word, extra = '') {
  const teamPart = document.createElement('span');
  teamPart.className = 'marker-team';
  teamPart.textContent = `${team} `;
  marker.append(teamPart, word);
  if (extra) {
    const extraPart = document.createElement('span');
    extraPart.className = 'marker-extra';
    extraPart.textContent = ` ${extra}`;
    marker.append(extraPart);
  }
  marker.title = marker.textContent;
}

function renderBoard(state) {
  clearBoardTileCenterCache();
  if (!currentMapData || !currentConfig) {
    boardGrid.replaceChildren();
    closeStackPicker();
    return;
  }

  const gridSize = state.grid.length;
  const isWorldMap = isWorldMapState(state);
  const selectionModel = getSelectionModel(state);
  const enemiesInRangeKeys = getEnemiesInRangeTileKeys(state);
  const fleetStartKeys = getFleetStartTileKeys(state, selectionModel);
  const viewerPlayers = getVisibilityPerspectivePlayers(state);
  const fogRevealedTileKeys = getFogRevealTileKeysForPlayers(state, viewerPlayers);
  const capturableIslandKeys = new Set(
    getCapturableIslandsForUnit(selectionModel.selectedUnit, state).flatMap((island) =>
      getIslandCells(island).map((cell) => getTileKey(cell.row, cell.col)),
    ),
  );
  const sealTargetKeys = new Set(
    getSealDeploymentTargetsForUnit(selectionModel.selectedUnit, state).map((target) =>
      getTileKey(target.row, target.col),
    ),
  );
  const targetedEnemyIds = pruneAutoAttackTargets(state, localPlayerNumber);
  const focusedTileKey = focusedTile ? getTileKey(focusedTile.row, focusedTile.col) : null;
  const visibleShipyards = (state.shipyards || []).filter(
    (shipyard) => !(state.objectiveMode === 'gauntlet' && (state.gauntletEnemyPlayers || []).includes(shipyard.player)),
  );
  const shipyardLookup = new Map(
    visibleShipyards.map((shipyard) => [`${shipyard.row},${shipyard.col}`, shipyard.player]),
  );
  const flagLookup = new Map((state.flags || []).map((flag) => [`${flag.row},${flag.col}`, flag]));
  const hillKey = isKingOfTheHillMode(state) && state.hill
    ? getTileKey(state.hill.row, state.hill.col)
    : null;
  const harborSailboatWaterKeys = new Set(
    getHarborTownSailboatWaterTiles(state).map((tile) => getTileKey(tile.row, tile.col)),
  );
  const decorativeSailboats = state.objectiveMode === 'harbor_town'
    ? ((state.decorativeSailboats && state.decorativeSailboats.length > 0)
        ? state.decorativeSailboats
        : createHarborTownSailboats(state))
    : [];
  const decorativeSailboatsByTile = decorativeSailboats.reduce((lookup, sailboat) => {
    const key = getTileKey(sailboat.row, sailboat.col);
    const list = lookup.get(key) || [];
    list.push(sailboat);
    lookup.set(key, list);
    return lookup;
  }, new Map());

  // Size tiles to the screen: full size on desktop, fitted (or zoomed) on phones.
  const boardMetrics = getRenderBoardMetrics(gridSize, isWorldMap);
  currentBoardTileSize = boardMetrics.tileSize;
  boardGrid.style.setProperty('--tile-size', `${boardMetrics.tileSize}px`);
  boardGrid.style.setProperty('--board-gap', `${boardMetrics.gap}px`);
  boardGrid.classList.toggle('board-compact', boardMetrics.tileSize < 46);
  boardGrid.classList.toggle('board-tiny', boardMetrics.tileSize < 36);
  boardGrid.classList.toggle('board-micro', boardMetrics.tileSize < 26);
  boardGrid.style.gap = `${boardMetrics.gap}px`;
  boardGrid.style.padding = `${boardMetrics.padding}px`;
  boardGrid.style.background = isWorldMap ? '#6ea6c9' : 'rgba(255, 255, 255, 0.32)';
  boardGrid.classList.toggle('world-map-board', isWorldMap);

  const rows = Array.from({ length: gridSize }, (_, rowIndex) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'board-row';
    rowElement.style.gridTemplateColumns = `repeat(${gridSize}, var(--tile-size))`;
    rowElement.style.gap = `${boardMetrics.gap}px`;

    const cells = Array.from({ length: gridSize }, (_, colIndex) => {
      const tile = document.createElement('div');
      const tileUnits = getTileUnits(state, rowIndex, colIndex);
      const tilePickerUnits = getTilePickerUnits(state, rowIndex, colIndex);
      const island = getIslandAtCell(state, rowIndex, colIndex);
      const tileKey = `${rowIndex},${colIndex}`;
      const tileRevealed = !isFogWeather(state) || fogRevealedTileKeys.has(tileKey);
      const shipyardOwner = shipyardLookup.get(tileKey);
      const flag = flagLookup.get(tileKey);
      const tileSelected =
        (
          selectionModel.selectedConvoyUnits?.[0] &&
          selectionModel.selectedConvoyUnits[0].row === rowIndex &&
          selectionModel.selectedConvoyUnits[0].col === colIndex
        ) || (
          selectionModel.selectedUnit &&
          selectionModel.selectedUnit.row === rowIndex &&
          selectionModel.selectedUnit.col === colIndex
        );
      const isMoveTarget = selectionModel.validMoveKeys.has(tileKey);
      const isAttackTarget = selectionModel.attackableTileKeys.has(tileKey);
      const isSpecialTileTarget = selectionModel.specialActionTileKeys.has(tileKey);
      const isCapturableTarget = capturableIslandKeys.has(tileKey);
      const isSealTarget = sealTargetKeys.has(tileKey);

      tile.className = `tile ${state.grid[rowIndex][colIndex] === 1 ? 'island' : 'water'}`;
      if (isFogWeather(state)) {
        tile.classList.add('weather-foggy');
        if (!tileRevealed) {
          tile.classList.add('weather-fog-hidden');
          // Soften the fog bank where it meets what you can see.
          const fogEdges = [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]]
            .filter(([, dr, dc]) => fogRevealedTileKeys.has(getTileKey(rowIndex + dr, colIndex + dc)))
            .map(([edge]) => edge);
          if (fogEdges.length > 0) {
            tile.classList.add('fog-edge', ...fogEdges.map((edge) => `fog-edge-${edge}`));
          }
        }
      }
      if (island?.isFrozen && !isArcticHillIsland(state, island)) {
        tile.classList.add('frozen-island');
        // Frozen fields side by side join into one sheet of pack ice (04-board-motion.css).
        [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]].forEach(([edge, dr, dc]) => {
          const next = state.grid[rowIndex + dr]?.[colIndex + dc] === 1 ? getIslandAtCell(state, rowIndex + dr, colIndex + dc) : null;
          if (next?.isFrozen && !isArcticHillIsland(state, next)) tile.classList.add(`ice-join-${edge}`);
        });
      }
      if (island?.isFortified) {
        tile.classList.add('harbor-fort-island');
      }
      if (island?.isHarborTown) {
        tile.classList.add('harbor-town-island');
        const harborTownTileClassByKey = {
          '4,4': 'harbor-town-e5',
          '4,5': 'harbor-town-e6',
          '4,6': 'harbor-town-e7',
          '5,4': 'harbor-town-f5',
          '5,6': 'harbor-town-f7',
        };
        const harborTownTileClass = harborTownTileClassByKey[tileKey];
        if (harborTownTileClass) {
          tile.classList.add(harborTownTileClass);
        }
      }
      if (island?.isRocky) {
        tile.classList.add('rocky-island');
      }
      if (island) {
        const islandVariant = ((rowIndex * 7) + (colIndex * 13)) % 4;
        if (islandVariant > 0) {
          tile.classList.add(`island-v${islandVariant}`);
        }
      }
      if (state.objectiveMode === 'harbor_town' && harborSailboatWaterKeys.has(tileKey)) {
        tile.classList.add('harbor-town-water');
      }
      if (isWorldMap) {
        tile.classList.add(state.grid[rowIndex][colIndex] === 1 ? 'world-map-land' : 'world-map-water');
        tile.style.setProperty('--tile-base-background', 'transparent');
      } else {
        tile.classList.remove('world-map-land', 'world-map-water');
        tile.style.removeProperty('--tile-base-background');
      }
      if (shipyardOwner) {
        tile.classList.add('shipyard');
      }
      if (island?.owner) {
        tile.classList.add(`owned-player-${island.owner}`);
        // The ownership styles are keyed by team colour (owned-team-black, ...).
        const ownerTeamClass = getTeamClass(island.owner);
        if (ownerTeamClass) {
          tile.classList.add(`owned-${ownerTeamClass}`);
        }
      }
      if (isWorldMap && island) {
        tile.style.background = 'transparent';
        tile.style.borderRadius = '0px';
        tile.style.borderTopColor = 'transparent';
        tile.style.borderBottomColor = 'transparent';
        tile.style.borderLeftColor = 'transparent';
        tile.style.borderRightColor = 'transparent';
        tile.style.boxShadow = 'none';
      } else {
        tile.style.background = '';
        tile.style.borderRadius = '';
        tile.style.borderTopColor = '';
        tile.style.borderBottomColor = '';
        tile.style.borderLeftColor = '';
        tile.style.borderRightColor = '';
        tile.style.boxShadow = '';
      }
      if (hillKey && tileKey === hillKey) {
        tile.classList.add('focused');
      }
      if (tileSelected) {
        tile.classList.add('selected');
      }
      if (tileKey === focusedTileKey) {
        tile.classList.add('focused');
      }
      if (isMoveTarget) {
        tile.classList.add('move-target');
      }
      if (isAttackTarget || isSpecialTileTarget) {
        tile.classList.add('attack-target');
      }
      if (enemiesInRangeKeys.has(tileKey)) {
        tile.classList.add('enemy-in-range');
      }
      if (isSpecialTileTarget && (isPlacingReinforcements(state) || pendingBuildPlacementUnitType === 'marine')) {
        tile.classList.add('reinforce-target');
      }
      if (isSealTarget) {
        tile.classList.add('attack-target');
      }
      if (isCapturableTarget && localPlayerNumber) {
        tile.classList.add(`capturable-player-${localPlayerNumber}`);
      }
      tile.dataset.tileRow = String(rowIndex);
      tile.dataset.tileCol = String(colIndex);
      if (isCapturableTarget) {
        tile.dataset.capturableIsland = 'true';
      } else {
        delete tile.dataset.capturableIsland;
      }
      if (canInteract(state) && (isMoveTarget || isAttackTarget || isSpecialTileTarget || isCapturableTarget || isSealTarget || tilePickerUnits.length > 0)) {
        tile.classList.add('clickable');
      }
      const activeMoveTrailEffect = activeMoveTrailEffects.get(tileKey);
      if (activeMoveTrailEffect) {
        tile.append(createTileMoveEffect(activeMoveTrailEffect));
      }
      if (island?.isFortified) {
        const fortDetail = document.createElement('div');
        fortDetail.className = 'harbor-fort-detail';
        tile.append(fortDetail);
      }
      if (island?.isHarborTown) {
        const harborTownDetail = document.createElement('div');
        harborTownDetail.className = 'harbor-town-detail';
        tile.append(harborTownDetail);
      }
      const activeHitEffect = activeHitEffects.get(tileKey);
      if (activeHitEffect) {
        tile.append(createTileHitEffect(activeHitEffect, state.grid[rowIndex][colIndex] === 1));
      }
      const tileSailboats = decorativeSailboatsByTile.get(tileKey) || [];
      tileSailboats.forEach((sailboat, index) => {
        const sailboatElement = document.createElement('div');
        sailboatElement.className = 'decorative-sailboat';
        sailboatElement.setAttribute('aria-hidden', 'true');
        sailboatElement.style.setProperty('--sailboat-angle', `${sailboat.facingDegrees ?? 90}deg`);
        sailboatElement.style.setProperty('--sailboat-x', `${42 + (index % 2) * 18}%`);
        sailboatElement.style.setProperty('--sailboat-y', `${54 + (index % 3) * 9}%`);
        const hull = document.createElement('div');
        hull.className = 'decorative-sailboat-hull';
        sailboatElement.append(hull);
        tile.append(sailboatElement);
      });
      bindBoardClick(tile, (event) => {
        event.stopPropagation();
        if (state.winner) {
          // Finished board: look a unit over (a stack shows each unit in turn, then closes),
          // or tap open water to put its card away.
          const looked = tilePickerUnits.length ? tilePickerUnits : tileUnits;
          if (looked.length > 1) {
            const next = looked.findIndex((unit) => unit.id === threatPreviewUnitId) + 1;
            if (next < looked.length) inspectFinishedBoardUnit(looked[next]);
            else inspectFinishedBoardUnit(looked[next - 1]);
          } else if (looked[0]) handleUnitClick(looked[0]);
          else if (threatPreviewUnitId) {
            threatPreviewUnitId = null;
            focusedTile = null;
            renderGame(currentGameState);
          }
          return;
        }
        if (!isMoveTarget && confirmArmedTargetAt(rowIndex, colIndex)) return;
        if (isSealTarget && selectionModel.selectedUnit && sealTargetKeys.size > 0) {
          if (isLocalMode()) {
            applyLocalDeploySealTeam(selectionModel.selectedUnit.id, rowIndex, colIndex);
          } else {
            ensureSocket().emit('deploy_seal_team', {
              transportId: selectionModel.selectedUnit.id,
              targetRow: rowIndex,
              targetCol: colIndex,
            });
          }
        } else if (isMoveTarget) {
          handleTileClick(rowIndex, colIndex);
        } else if (isAttackTarget) {
          if (tilePickerUnits.length > 1) {
            openStackPicker(rowIndex, colIndex, tilePickerUnits, selectionModel);
          } else if (tileUnits.length === 1) {
            handleUnitClick(tileUnits[0]);
          } else if (tilePickerUnits.length === 1) {
            handleUnitClick(tilePickerUnits[0]);
          }
        } else if (isSpecialTileTarget) {
          handleTileClick(rowIndex, colIndex);
        } else if (isCapturableTarget) {
          captureSelectedIsland(rowIndex, colIndex);
        } else if (tilePickerUnits.length > 1) {
          openStackPicker(rowIndex, colIndex, tilePickerUnits, selectionModel);
        } else if (tileUnits.length === 1) {
          handleUnitClick(tileUnits[0]);
        } else if (tilePickerUnits.length === 1) {
          handleUnitClick(tilePickerUnits[0]);
        } else if (!tileUnits.length) {
          explainTerrainTap(rowIndex, colIndex);
        }
      });

      const top = document.createElement('div');
      top.className = 'tile-top';

      const coords = document.createElement('strong');
      coords.textContent = formatBoardCoordinateLabel(rowIndex, colIndex);
      top.append(coords);

      const markers = document.createElement('div');
      markers.className = 'tile-markers';

      if (shipyardOwner) {
        const marker = document.createElement('span');
        marker.className = 'marker marker-yard';
        // Small squares drop the team name (the marker is already in the team's colour).
        appendMarkerText(marker, getTeamName(shipyardOwner), 'Yard');
        marker.classList.add(getTeamClass(shipyardOwner));
        markers.append(marker);
      }

      const canShowFlagMarker =
        flag &&
        (
          !isFogWeather(state) ||
          !flag.carriedByUnitId ||
          tileRevealed ||
          viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, flag.owner))
        );
      if (canShowFlagMarker) {
        const flagMarker = document.createElement('span');
        flagMarker.className = 'marker marker-flag';
        appendMarkerText(flagMarker, getTeamName(flag.owner), 'Flag', flag.carriedByUnitId ? 'Onboard' : '');
        flagMarker.classList.add(getTeamClass(flag.owner));
        markers.append(flagMarker);
      }

      if (hillKey && tileKey === hillKey) {
        const hillMarker = document.createElement('span');
        hillMarker.className = 'marker marker-hill';
        hillMarker.textContent = 'Hill';
        const controller = getHillController(state);
        if (controller) {
          hillMarker.classList.add(getTeamClass(controller));
        }
        markers.append(hillMarker);
      }

      if (island) {
        const shouldShowTerritoryMarker =
          // The world map draws its own territory names.
          !isWorldMap &&
          !island.isRocky &&
          !island.isFortified &&
          !island.isHarborTown &&
          // Ice floes can't be taken and their white art already says ice: an "ICE" tag on
          // every one (a dozen on an Arctic board) only crowded the unit labels sitting on them.
          !(island.isFrozen && !isArcticHillIsland(state, island));
        if (shouldShowTerritoryMarker) {
          const islandMarker = document.createElement('span');
          islandMarker.className = isWorldMap ? 'marker marker-world-territory' : 'marker marker-island';
          islandMarker.textContent = isWorldMap
            ? (island.territoryAbbr || island.territoryName || `I${island.value}`)
            : island.isRocky
              ? 'ROCK'
              : island.isHarborTown
                ? 'HARBOR'
                : island.isFortified
                  ? 'FORT'
                : `I${island.value}`;
          if (island.owner) {
            islandMarker.classList.add(getTeamClass(island.owner));
          }
          markers.append(islandMarker);
        }
      }

      top.append(markers);

      if (island && (island.hasDock || island.hasTower)) {
        const structureArea = document.createElement('div');
        structureArea.className = 'tile-structure-area';
        const dockUnit = state.units.find(
          (unit) => unit.type === 'dock' && unit.row === rowIndex && unit.col === colIndex && unit.hp > 0,
        ) || null;
        const towerUnit = state.units.find(
          (unit) => unit.type === 'tower' && unit.row === rowIndex && unit.col === colIndex && unit.hp > 0,
        ) || null;
        const dockVisible = dockUnit && isUnitVisibleToPlayers(state, dockUnit, viewerPlayers);
        const towerVisible = towerUnit && isUnitVisibleToPlayers(state, towerUnit, viewerPlayers);

        // Face the dock toward adjacent water so its pier hangs over the tile edge.
        const dockDirection = [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]]
          .find(([, dr, dc]) => state.grid[rowIndex + dr]?.[colIndex + dc] === 0)?.[0] || null;
        if (island.hasDock && dockVisible) {
          const dockChip = document.createElement('div');
          dockChip.className = dockDirection
            ? `tile-structure-chip tile-structure-chip-dock tile-dock-overhang dock-${dockDirection}`
            : 'tile-structure-chip tile-structure-chip-dock';
          const dockIcon = createUnitIcon({
            type: 'dock',
            owner: island.owner || 1,
            size: 'normal',
            alt: 'Dock',
          });
          dockChip.append(dockIcon);
          if (dockUnit && shouldShowUnitHp(dockUnit)) {
            const hpBadge = document.createElement('div');
            hpBadge.className = dockDirection ? 'unit-chip-meta tile-dock-hp' : 'unit-chip-meta';
            hpBadge.textContent = `${dockUnit.hp}/${dockUnit.maxHp}`;
            (dockDirection ? tile : dockChip).append(hpBadge);
          }
          if (dockDirection) {
            tile.append(dockChip);
          } else {
            structureArea.append(dockChip);
          }
        }

        if (island.hasTower && towerVisible) {
          const towerChip = document.createElement('div');
          towerChip.className = 'tile-structure-chip tile-structure-chip-tower';
          const towerIcon = createUnitIcon({
            type: 'tower',
            owner: island.owner || 1,
            size: 'normal',
            alt: 'Tower',
          });
          towerChip.append(towerIcon);
          if (towerUnit && shouldShowUnitHp(towerUnit)) {
            const hpBadge = document.createElement('div');
            hpBadge.className = 'unit-chip-meta';
            hpBadge.textContent = `${towerUnit.hp}/${towerUnit.maxHp}`;
            towerChip.append(hpBadge);
          }
          structureArea.append(towerChip);
        }

        if (structureArea.childElementCount > 0) {
          tile.append(structureArea);
        }
      }

      const mineUnit = tileUnits.find(
        (unit) => unit.type === 'mine' && isUnitVisibleToPlayers(state, unit, viewerPlayers),
      );
      if (mineUnit) {
        const mineArea = document.createElement('div');
        mineArea.className = 'tile-mine-area';

        const mineChip = document.createElement('div');
        mineChip.className = 'tile-mine-chip';
        const mineIcon = createUnitIcon({
          type: 'mine',
          owner: mineUnit.owner || 1,
          size: 'small',
          alt: 'Mine',
        });
        mineChip.append(mineIcon);
        mineArea.append(mineChip);
        tile.append(mineArea);
      }

      const unitArea = document.createElement('div');
      unitArea.className = 'tile-unit-area';
      const displayUnits = tileUnits.filter(
        (unit) =>
          !getUnitRule(unit).isStructure &&
          unit.type !== 'mine' &&
          // World map troops show as one army counter per territory instead.
          !(isWorldMap && WorldMap.isTroopOnLand(unit, state)) &&
          isUnitVisibleToPlayers(state, unit, viewerPlayers),
      );

      if (displayUnits.length === 1) {
        const [unit] = displayUnits;
        const hideSubmarineIcon = unit.type === 'submarine' && unit.submerged;
        const unitButton = document.createElement('button');
        unitButton.type = 'button';
        unitButton.className = `unit-chip ${getTeamClass(unit.owner)}`;
        if (NavalExtras.hasShipRadar(unit) && !NavalExtras.isRadarOn(unit)) unitButton.classList.add('radar-silent');
        if (NavalExtras.isSensorLinked(state, unit)) unitButton.classList.add('sensor-linked');
        appendRadarReachTag(unitButton, unit, state);
        unitButton.dataset.unitId = unit.id;
        if (unitsInTransit.has(unit.id)) {
          unitButton.classList.add('in-transit');
        }
        if (shouldShowZombieMistForUnit(state, unit)) {
          unitButton.classList.add('zombie-aura');
        }
        if (isUnitFullySpent(unit)) {
          unitButton.classList.add('acted');
        }
        if (selectedUnitId === unit.id) {
          unitButton.classList.add('selected');
        }
        if (selectionModel.attackableTargetIds.has(unit.id)) {
          unitButton.classList.add('attackable');
        }
        if (targetedEnemyIds.has(unit.id)) {
          unitButton.classList.add('auto-attack-targeted');
        }

        // Create icon wrapper
        const iconWrap = document.createElement('div');
        iconWrap.className = 'unit-chip-icon-wrap';
        applyUnitFacing(iconWrap, unit);

        // Add unit icon
          if (!hideSubmarineIcon) {
            const unitIcon = createUnitIcon({
              type: unit.type,
              owner: unit.owner,
              size: 'normal',
              alt: `${UNIT_LABELS[unit.type] || unit.type}`
            });
            iconWrap.append(unitIcon);
            if (targetedEnemyIds.has(unit.id)) {
              iconWrap.append(createTargetCrosshairIcon());
            }
            if (activeJetFlareUnitIds.has(unit.id)) {
              iconWrap.append(createJetFlare(unit.id));
            }
          }

        if (shouldShowUnitHp(unit)) {
          const hpBadge = document.createElement('div');
          hpBadge.className = `unit-chip-meta${hideSubmarineIcon ? ' submerged-badge' : ''}`;
          hpBadge.style.display = 'inline-flex';
          hpBadge.style.alignItems = 'center';
          hpBadge.style.gap = '2px';
          hpBadge.textContent = formatUnitHpBadgeText(unit, false);
          const weaponIcons = createWeaponMarkerIcons(unit, 'normal', { forDarkBackground: true });
          if (weaponIcons) {
            hpBadge.append(weaponIcons);
          }
          unitButton.append(iconWrap, hpBadge);
        } else {
          unitButton.append(iconWrap);
        }
        unitButton.title = shouldShowUnitHp(unit)
          ? `${UNIT_LABELS[unit.type] || unit.type}${unit.carryingFlagOwner ? ` carrying ${getTeamName(unit.carryingFlagOwner)} flag` : ''}${hasSealMarker(unit, state) ? ' carrying a SEAL Team' : ''}${getWeaponStatusText(unit)} • HP ${unit.hp}/${unit.maxHp} • ${getUnitStatusLabel(unit)}`
          : `${UNIT_LABELS[unit.type] || unit.type}${unit.carryingFlagOwner ? ` carrying ${getTeamName(unit.carryingFlagOwner)} flag` : ''}${hasSealMarker(unit, state) ? ' carrying a SEAL Team' : ''}${getWeaponStatusText(unit)} • ${getUnitStatusLabel(unit)}`;
        bindBoardClick(unitButton, (event) => {
          event.stopPropagation();
          if (state.winner) {
            tile.boardClickHandler?.(event);
            return;
          }
          if (isMoveTarget) {
            handleTileClick(rowIndex, colIndex);
            return;
          }
          if (confirmArmedTargetAt(rowIndex, colIndex)) return;
          if (tilePickerUnits.length > 1) {
            openStackPicker(rowIndex, colIndex, tilePickerUnits, selectionModel);
            return;
          }
          handleUnitClick(unit);
        });
        unitArea.append(unitButton);
      } else if (displayUnits.length > 1) {
        // Show each unit individually in the tile
        const convoyShips = displayUnits.filter((unit) => !unit.isAircraft && getShipBadgePrefix(unit));
        const isThreeShipConvoy = convoyShips.length >= 3;
        const isThreeUnitStack = displayUnits.length >= 3;
        // Units use the whole tile (the coordinate label is an overlay), so stacks
        // are laid out two-up and kept as large as the tile allows.
        // Small tiles (phones) overlap the stack diagonally at a readable size
        // and show a count instead of per-unit badges.
        const overlapStack = currentBoardTileSize < 46;
        const stackCell = overlapStack
          ? Math.max(14, Math.round(currentBoardTileSize * 0.84))
          : Math.max(12, Math.floor((currentBoardTileSize - 10) / 2));
        const buttonSize = stackCell;
        const iconSize = Math.max(10, stackCell - 2);
        const unitsContainer = document.createElement('div');
        unitsContainer.style.display = 'grid';
        unitsContainer.style.gridTemplateColumns = 'repeat(2, 1fr)';
        unitsContainer.style.gridTemplateRows = isThreeUnitStack ? 'repeat(2, minmax(0, 1fr))' : '1fr';
        unitsContainer.style.gap = '2px';
        unitsContainer.style.width = '100%';
        unitsContainer.style.height = '100%';
        unitsContainer.style.padding = '1px';
        unitsContainer.style.alignContent = 'center';
        unitsContainer.style.justifyItems = 'center';
        unitsContainer.style.alignItems = 'center';

        const stackSlots = overlapStack ? getStackSlots(displayUnits, currentBoardTileSize, buttonSize) : null;

        displayUnits.forEach((unit) => {
          const hideSubmarineIcon = unit.type === 'submarine' && unit.submerged;
          const unitButton = document.createElement('button');
          unitButton.type = 'button';
          unitButton.className = `unit-chip-mini ${getTeamClass(unit.owner)}`;
          if (NavalExtras.hasShipRadar(unit) && !NavalExtras.isRadarOn(unit)) unitButton.classList.add('radar-silent');
          appendRadarReachTag(unitButton, unit, state);
          unitButton.dataset.unitId = unit.id;
          if (unitsInTransit.has(unit.id)) {
            unitButton.classList.add('in-transit');
          }
          if (shouldShowZombieMistForUnit(state, unit)) {
            unitButton.classList.add('zombie-aura');
          }
          unitButton.style.background = 'transparent';
          unitButton.style.border = 'none';
          unitButton.style.padding = '0';
          unitButton.style.position = 'relative';
          unitButton.style.display = 'flex';
          unitButton.style.alignItems = 'center';
          unitButton.style.justifyContent = 'center';
          unitButton.style.cursor = 'pointer';

          if (isUnitFullySpent(unit)) {
            unitButton.classList.add('acted');
            unitButton.style.opacity = '0.6';
          }
          if (selectedUnitId === unit.id) {
            unitButton.classList.add('selected');
            unitButton.style.filter = 'drop-shadow(0 0 2px rgba(240, 200, 76, 0.9))';
          }
          if (selectionModel.attackableTargetIds.has(unit.id)) {
            unitButton.classList.add('attackable');
            unitButton.style.filter = 'drop-shadow(0 0 2px rgba(255, 255, 255, 0.8))';
          }
          if (targetedEnemyIds.has(unit.id)) {
            unitButton.classList.add('auto-attack-targeted');
            unitButton.style.filter = 'drop-shadow(0 0 3px rgba(239, 43, 45, 0.95))';
          }

          unitButton.style.width = `${buttonSize}px`;
          unitButton.style.height = `${buttonSize}px`;
          let unitIcon = null;
          const unitVisualWrap = document.createElement('div');
          unitVisualWrap.style.width = '100%';
          unitVisualWrap.style.height = '100%';
          unitVisualWrap.style.display = 'flex';
          unitVisualWrap.style.alignItems = 'center';
          unitVisualWrap.style.justifyContent = 'center';
          unitVisualWrap.style.position = 'relative';
          applyUnitFacing(unitVisualWrap, unit);
          if (!hideSubmarineIcon) {
            unitIcon = createUnitIcon({
              type: unit.type,
              owner: unit.owner,
              size: 'tiny',
              alt: `${UNIT_LABELS[unit.type] || unit.type}`
            });
            unitIcon.style.width = `${iconSize}px`;
            unitIcon.style.height = `${iconSize}px`;
            if (targetedEnemyIds.has(unit.id)) {
              unitVisualWrap.append(createTargetCrosshairIcon());
            }
          }

          if (shouldShowUnitHp(unit)) {
            const hpBadge = document.createElement('div');
            hpBadge.className = `unit-chip-meta-mini${hideSubmarineIcon ? ' submerged-badge' : ''}`;
            hpBadge.style.position = 'absolute';
            hpBadge.style.bottom = '0';
            hpBadge.style.right = '0';
            if (!hideSubmarineIcon) {
              hpBadge.style.background = 'rgba(0, 0, 0, 0.7)';
              hpBadge.style.color = '#fff';
            }
            hpBadge.style.fontSize = isThreeShipConvoy ? '0.38rem' : (isThreeUnitStack ? '0.42rem' : '0.5rem');
            hpBadge.style.fontWeight = '700';
            hpBadge.style.padding = isThreeShipConvoy ? '1px 1px' : (isThreeUnitStack ? '1px 1px' : '1px 2px');
            hpBadge.style.borderRadius = '3px';
            hpBadge.style.lineHeight = '1';
            hpBadge.style.display = 'inline-flex';
            hpBadge.style.alignItems = 'center';
            hpBadge.style.gap = '1px';
            hpBadge.textContent = `${unit.hp}`;
            const weaponIcons = createWeaponMarkerIcons(unit, 'mini', { forDarkBackground: true });
            if (weaponIcons) {
              hpBadge.append(weaponIcons);
            }
            if (unitIcon) {
              unitVisualWrap.append(unitIcon);
              if (activeJetFlareUnitIds.has(unit.id)) {
                unitVisualWrap.append(createJetFlare(unit.id));
              }
              unitButton.append(unitVisualWrap, hpBadge);
            } else {
              unitButton.append(hpBadge);
            }
          } else {
            if (unitIcon) {
              unitVisualWrap.append(unitIcon);
              if (activeJetFlareUnitIds.has(unit.id)) {
                unitVisualWrap.append(createJetFlare(unit.id));
              }
              unitButton.append(unitVisualWrap);
            }
          }
          unitButton.title = shouldShowUnitHp(unit)
            ? `${UNIT_LABELS[unit.type] || unit.type}${unit.carryingFlagOwner ? ` carrying ${getTeamName(unit.carryingFlagOwner)} flag` : ''}${hasSealMarker(unit, state) ? ' carrying a SEAL Team' : ''}${getWeaponStatusText(unit)} • HP ${unit.hp}/${unit.maxHp} • ${getUnitStatusLabel(unit)}`
            : `${UNIT_LABELS[unit.type] || unit.type}${unit.carryingFlagOwner ? ` carrying ${getTeamName(unit.carryingFlagOwner)} flag` : ''}${hasSealMarker(unit, state) ? ' carrying a SEAL Team' : ''}${getWeaponStatusText(unit)} • ${getUnitStatusLabel(unit)}`;
          bindBoardClick(unitButton, (event) => {
            event.stopPropagation();
            if (state.winner) {
              tile.boardClickHandler?.(event);
              return;
            }
            if (isMoveTarget) {
              handleTileClick(rowIndex, colIndex);
              return;
            }
            if (confirmArmedTargetAt(rowIndex, colIndex)) return;
            openStackPicker(rowIndex, colIndex, tilePickerUnits, selectionModel);
          });

          if (overlapStack) {
            const slot = stackSlots.get(unit.id) || { left: 0, top: 0, z: 1 };
            unitButton.style.position = 'absolute';
            unitButton.style.left = `${slot.left}px`;
            unitButton.style.top = `${slot.top}px`;
            unitButton.style.zIndex = String(slot.z);
            if (slot.scale && slot.scale !== 1) unitButton.style.transform = `scale(${slot.scale})`;
            unitButton.classList.add('stack-overlap');
          }
          unitsContainer.append(unitButton);
        });

        if (overlapStack) {
          unitsContainer.style.display = 'block';
          unitsContainer.style.position = 'relative';
          unitsContainer.style.padding = '0';
          const countBadge = document.createElement('span');
          countBadge.className = 'stack-count-badge';
          countBadge.textContent = `×${displayUnits.length}`;
          unitsContainer.append(countBadge);
        }

        unitArea.append(unitsContainer);
      }

      tile.append(top, unitArea);
      // The glow that pulses on squares you can move to, strike or claim (an island the
      // amphibious ship can build a harbor on had no mark at all). Its own element, so the
      // pulse is an opacity change the compositor runs: animating the square's box-shadow
      // restyled and repainted every lit square 60 times a second while a ship was selected
      // (about 60% of a phone's main thread at 4x slowdown in a 40-unit battle).
      const isFleetStart = fleetStartKeys.has(tileKey);
      if (isFleetStart) tile.classList.add('fleet-start');
      if (tile.classList.contains('move-target') || tile.classList.contains('attack-target') || isCapturableTarget || isFleetStart) {
        const pulse = document.createElement('span');
        pulse.className = 'tile-pulse';
        pulse.setAttribute('aria-hidden', 'true');
        tile.append(pulse);
      }
      if (isWorldMap) renderArmyTokens(state, tile, rowIndex, colIndex, tileUnits, viewerPlayers, selectionModel);
      return tile;
    });

    rowElement.append(...cells);
    return rowElement;
  });

  if (!isWorldMap && patchBoardRows(rows)) {
    // Only the squares that changed were swapped in (see patchBoardRows).
  } else {
    const nextChildren = isWorldMap
      ? [createWorldMapTerrainOverlay(state, boardMetrics), createWorldHighlightLayer(state, boardMetrics, selectionModel), ...rows]
      : rows;
    // Animation overlays (moving units, shots, trails, effects) live inside the
    // board; keep them attached so a re-render never cuts an animation short.
    Array.from(boardGrid.children).forEach((child) => {
      if (!child.classList?.contains('board-overlay')) {
        child.remove();
      }
    });
    boardGrid.prepend(...nextChildren);
    rows.forEach((row) => Array.from(row.children).forEach(rememberBoardSquare));
  }
  boardGrid.dataset.boardKind = isWorldMap ? 'world' : 'naval';
  // A kept square may still hold a wake or hit flash that has since ended.
  syncBoardEffectLayers();
  if (!isWorldMap && !boardGrid.querySelector('.water-shimmer')) {
    // One board-wide layer of drifting light on the water (GPU-animated).
    const shimmer = document.createElement('div');
    shimmer.className = 'water-shimmer board-overlay';
    shimmer.append(document.createElement('div'));
    boardGrid.append(shimmer);
  }
  boardGrid.querySelector('.water-shimmer')?.classList.toggle('hidden', isWorldMap);
  applyFogGhosts(state, viewerPlayers, fogRevealedTileKeys);
  decorateDamagedUnits(state);
  applyWeatherLayer(state);
  applyTacticalOverlays(state);
  renderUnitSheet(state);
  updateScenarioOverlay(state);
  updateTurnTitleAlert(state);
  syncInviteButton(state);
  syncNextReadyButton(state);
  syncReinforcementButton(state);
  syncRegroupButton(state);
  applyTeamPings(state);
  applyOilSlicks(state);
  decorateUnitNames(state);
  spreadCrowdedHealthBadges();
  applyEngagementLayers(state);
  if (!isWorldMap) maybeShowPinchHint();
  if (armedAttackTargetId) {
    refreshArmedAttackPreview(state);
  } else if (combatPreviewTargetId && !selectionModel.attackableTargetIds.has(combatPreviewTargetId)) {
    hideCombatPreview();
  }
}


/**
 * Small squares (phones, the world map): a ship's health badge ("C 5/5") is wider than its
 * square, so two ships side by side covered each other's badges ("C 5/" under "A 3/3"), and a
 * badge could hide under an army counter or a stack's count. Badges that would collide move
 * to their square's top edge instead of the bottom one, or (both edges taken) slide right
 * just past the badge they'd cover. Recomputed on every redraw (a kept
 * square's badge may have moved last time), and only on small squares.
 */
function spreadCrowdedHealthBadges() {
  if (!boardGrid) return;
  boardGrid.querySelectorAll('.unit-chip-meta.badge-flip').forEach((badge) => badge.classList.remove('badge-flip'));
  boardGrid.querySelectorAll('.unit-chip > .unit-chip-meta[style*="--badge-dx"]').forEach((badge) => badge.style.removeProperty('--badge-dx'));
  if (!boardGrid.classList.contains('board-micro') && !boardGrid.classList.contains('world-map-board')) return;
  // World map: an army counter (bigger than its square) used to cover a dock's health
  // ("2/2" read as "2"); such a dock's health drops to just under the counter.
  const dockBadges = Array.from(boardGrid.querySelectorAll('.tile-dock-hp, .tile-structure-chip-dock .unit-chip-meta'));
  dockBadges.forEach((badge) => {
    if (!badge.classList.contains('dock-hp-clear')) return;
    badge.classList.remove('dock-hp-clear');
    badge.style.removeProperty('--dock-dy');
  });
  const tokens = Array.from(boardGrid.querySelectorAll('.army-token')).map((token) => token.getBoundingClientRect());
  if (tokens.length) {
    const moves = dockBadges.map((badge) => {
      const rect = badge.getBoundingClientRect();
      const token = rect.width && tokens.find((box) => rect.left < box.right && box.left < rect.right && rect.top < box.bottom && box.top < rect.bottom);
      return token ? [badge, Math.ceil(token.bottom - rect.top + 1)] : null;
    }).filter(Boolean);
    moves.forEach(([badge, dy]) => {
      badge.classList.add('dock-hp-clear');
      badge.style.setProperty('--dock-dy', `${dy}px`);
    });
  }
  const badges = Array.from(boardGrid.querySelectorAll('.unit-chip > .unit-chip-meta'))
    .filter((badge) => badge.offsetWidth);
  if (badges.length < 1) return;
  const boxes = Array.from(boardGrid.querySelectorAll('.army-token, .tile-dock-hp, .tile-structure-chip .unit-chip-meta, .stack-count-badge'))
    .filter((element) => element.offsetWidth)
    .map((element) => element.getBoundingClientRect());
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) - 1)
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) - 1);
  // Measure every badge before moving any (one layout pass), then place them in reading order.
  const entries = badges.map((badge) => {
    const rect = badge.getBoundingClientRect();
    const tile = badge.closest('.tile');
    // The flipped badge straddles the square's top edge, as the normal one straddles its bottom.
    const shift = (tile ? tile.getBoundingClientRect().height : rect.height) + 2;
    return { badge, down: rect, up: { left: rect.left, right: rect.right, top: rect.top - shift, bottom: rect.bottom - shift }, flipped: false };
  });
  const placed = [];
  const rectOf = (entry) => (entry.flipped ? entry.up : entry.down);
  const crowding = (rect, skip = null) => boxes.reduce((sum, box) => sum + overlap(rect, box), 0)
    + placed.reduce((sum, other) => (other === skip ? sum : sum + overlap(rect, rectOf(other))), 0);
  entries.forEach((entry) => {
    if (crowding(entry.down) > 0) {
      // Clear if a badge already placed can step up out of the way (keeps reading order: the
      // left / upper ship moves up, this one stays under its ship).
      const blockers = placed.filter((other) => !other.flipped && overlap(entry.down, other.down) > 0);
      const canMoveBlockers = blockers.length && boxes.every((box) => overlap(entry.down, box) === 0)
        && blockers.every((other) => crowding(other.up, other) === 0 && overlap(other.up, entry.down) === 0);
      if (canMoveBlockers) {
        blockers.forEach((other) => { other.flipped = true; });
      } else if (crowding(entry.up) === 0) {
        entry.flipped = true;
      } else {
        // Both edges are taken (a crowded strait): slide right just past the badge it covers.
        const left = placed.reduce((edge, other) => {
          const rect = rectOf(other);
          return overlap(entry.down, rect) > 0 ? Math.max(edge, rect.right) : edge;
        }, entry.down.left);
        const dx = Math.ceil(left - entry.down.left);
        const slid = { left: entry.down.left + dx, right: entry.down.right + dx, top: entry.down.top, bottom: entry.down.bottom, width: entry.down.width };
        // Otherwise take whichever spot hides the least.
        const options = [[crowding(entry.down), 'down'], [crowding(entry.up), 'up']];
        if (dx > 0 && dx <= entry.down.width) options.push([crowding(slid), 'slid']);
        const [, best] = options.reduce((a, b) => (b[0] < a[0] ? b : a));
        if (best === 'up') entry.flipped = true;
        if (best === 'slid') {
          entry.dx = dx;
          entry.down = slid;
        }
      }
    }
    placed.push(entry);
  });
  entries.forEach((entry) => {
    entry.badge.classList.toggle('badge-flip', entry.flipped);
    if (entry.dx) entry.badge.style.setProperty('--badge-dx', `${entry.dx}px`);
  });
}
