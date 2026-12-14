/*
 * Hit flashes, move trails and jet flares come and go on a few squares at a time.
 * They used to redraw the whole board when they started and again when they ended
 * (about half of all board redraws during a computer turn, each one rebuilding
 * every square). Now the next frame adds or removes just those effect layers in
 * place, and an effect that's still playing keeps its animation running.
 */
let effectRenderFrame = 0;
function requestEffectRender() {
  if (effectRenderFrame) return;
  effectRenderFrame = window.requestAnimationFrame(() => {
    effectRenderFrame = 0;
    if (currentGameState) syncBoardEffectLayers();
  });
}

function createTileMoveEffect(effect) {
  const element = document.createElement('div');
  element.className = effect.type === 'smoke' ? 'tile-smoke-effect' : 'tile-wake-effect';
  element.style.setProperty('--unit-facing-angle', `${effect.facingDegrees}deg`);
  element.dataset.boardFx = 'move';
  element.dataset.boardFxKind = `${effect.type}:${effect.facingDegrees}`;
  return element;
}

function createTileHitEffect(effectType, onLand) {
  const element = document.createElement('div');
  if (effectType === 'destroy') {
    element.className = 'tile-destroy-effect';
    const flames = document.createElement('div');
    flames.className = 'tile-destroy-flames';
    element.append(flames);
  } else if (effectType === 'hooyah') {
    element.className = 'tile-hooyah-effect';
  } else if (effectType === 'flare') {
    element.className = 'tile-flare-effect';
    ['left', 'center', 'right'].forEach((position) => {
      const burst = document.createElement('div');
      burst.className = `tile-flare-burst ${position}`;
      element.append(burst);
    });
  } else if (effectType === 'miss') {
    element.className = onLand ? 'tile-miss-land-effect' : 'tile-miss-water-effect';
  } else {
    element.className = 'tile-hit-effect';
  }
  element.dataset.boardFx = 'hit';
  element.dataset.boardFxKind = effectType;
  return element;
}

function createJetFlare(unitId) {
  const element = document.createElement('div');
  element.className = 'jet-engine-flare';
  element.dataset.boardFx = 'flare';
  element.dataset.boardFxUnit = String(unitId);
  return element;
}

/** Bring the board's effect layers in line with the active effects, touching only those squares. */
function syncBoardEffectLayers() {
  if (!boardGrid?.isConnected) return;
  const state = currentGameState;
  const tileAt = (tileKey) => {
    const [row, col] = tileKey.split(',');
    return boardGrid.querySelector(`.tile[data-tile-row="${row}"][data-tile-col="${col}"]`);
  };
  // Remove layers whose effect has ended (or changed kind).
  boardGrid.querySelectorAll('[data-board-fx]').forEach((element) => {
    const kind = element.dataset.boardFx;
    if (kind === 'flare') {
      if (!activeJetFlareUnitIds.has(Number(element.dataset.boardFxUnit)) && !activeJetFlareUnitIds.has(element.dataset.boardFxUnit)) element.remove();
      return;
    }
    const tile = element.parentElement;
    const tileKey = tile ? `${tile.dataset.tileRow},${tile.dataset.tileCol}` : '';
    if (kind === 'move') {
      const effect = activeMoveTrailEffects.get(tileKey);
      if (!effect || element.dataset.boardFxKind !== `${effect.type}:${effect.facingDegrees}`) element.remove();
    } else if (kind === 'hit') {
      if (activeHitEffects.get(tileKey) !== element.dataset.boardFxKind) element.remove();
    }
  });
  // Add the ones that have started. Same order as a full redraw: wake first, the hit flash
  // after the fort and harbour details, both under the square's labels and units.
  activeMoveTrailEffects.forEach((effect, tileKey) => {
    const tile = tileAt(tileKey);
    if (!tile || tile.querySelector(':scope > [data-board-fx="move"]')) return;
    tile.prepend(createTileMoveEffect(effect));
  });
  activeHitEffects.forEach((effectType, tileKey) => {
    const tile = tileAt(tileKey);
    if (!tile || tile.querySelector(':scope > [data-board-fx="hit"]')) return;
    const [row, col] = tileKey.split(',').map(Number);
    const anchor = [...tile.children].find((child) => !child.matches('[data-board-fx="move"], .harbor-fort-detail, .harbor-town-detail'));
    tile.insertBefore(createTileHitEffect(effectType, state?.grid?.[row]?.[col] === 1), anchor || null);
  });
  activeJetFlareUnitIds.forEach((unitId) => {
    const button = boardGrid.querySelector(`[data-unit-id="${unitId}"]`);
    const icon = button?.querySelector('.unit-icon');
    const wrap = icon?.parentElement;
    if (!wrap || wrap.querySelector(':scope > [data-board-fx="flare"]')) return;
    wrap.append(createJetFlare(unitId));
  });
}

function triggerHitEffects(tileEffects) {
  if (!tileEffects?.length) {
    return;
  }

  let shouldRerenderImmediately = false;
  if (boardGrid && !prefersReducedMotion() && tileEffects.some(({ effectType }) => effectType === 'destroy')) {
    boardGrid.classList.remove('board-shake');
    void boardGrid.offsetWidth;
    boardGrid.classList.add('board-shake');
    window.setTimeout(() => boardGrid?.classList.remove('board-shake'), 520);
  }
  if (tileEffects.some(({ effectType }) => effectType === 'destroy')) playSound('sink');
  tileEffects.forEach(({ tileKey, effectType }) => {
    const nextEffectType = effectType === 'destroy'
      ? 'destroy'
      : effectType === 'miss'
        ? 'miss'
        : effectType === 'flare'
          ? 'flare'
        : effectType === 'hooyah'
          ? 'hooyah'
          : 'hit';
    const currentEffectType = activeHitEffects.get(tileKey);
    if (!currentEffectType || currentEffectType !== nextEffectType) {
      shouldRerenderImmediately = true;
    }
    activeHitEffects.set(tileKey, nextEffectType);
    const existingTimer = hitEffectTimers.get(tileKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = window.setTimeout(() => {
      hitEffectTimers.delete(tileKey);
      if (activeHitEffects.delete(tileKey) && currentGameState) {
        requestEffectRender();
      }
    }, nextEffectType === 'destroy' ? 1320 : nextEffectType === 'hooyah' ? 1860 : nextEffectType === 'flare' ? 1420 : 560);
    hitEffectTimers.set(tileKey, timer);
  });

  if (shouldRerenderImmediately && currentGameState) {
    requestEffectRender();
  }
}

function stopVictoryCelebration() {
  if (victoryFireworksTimer) {
    window.clearInterval(victoryFireworksTimer);
    victoryFireworksTimer = null;
  }
  victoryCelebrationWinnerKey = '';
  victoryCelebrationLayer?.replaceChildren();
  victoryCelebrationLayer?.classList.add('hidden');
}

function launchVictoryFirework() {
  if (!victoryCelebrationLayer || !currentGameState?.winner) {
    return;
  }

  const burst = document.createElement('div');
  burst.className = 'victory-firework';
  // Inside the board's frame: the layer reaches up over the player cards and the phase
  // banner, where a burst read as a stray glowing dot over the finished board.
  const layerRect = victoryCelebrationLayer.getBoundingClientRect();
  const boardRect = boardGrid?.getBoundingClientRect();
  if (boardRect && boardRect.width > 0 && boardRect.height > 0 && layerRect.width > 0) {
    burst.style.left = `${boardRect.left - layerRect.left + boardRect.width * (0.12 + Math.random() * 0.76)}px`;
    burst.style.top = `${boardRect.top - layerRect.top + boardRect.height * (0.12 + Math.random() * 0.76)}px`;
  } else {
    burst.style.left = `${10 + (Math.random() * 80)}%`;
    burst.style.top = `${8 + (Math.random() * 72)}%`;
  }

  const core = document.createElement('div');
  core.className = 'victory-firework-core';
  burst.append(core);

  const colors = ['#e32636', '#ffffff', '#1d5fd1'];
  const sparkCount = 24;
  for (let index = 0; index < sparkCount; index += 1) {
    const spark = document.createElement('span');
    spark.className = 'victory-firework-spark';
    spark.style.setProperty('--firework-angle', `${(360 / sparkCount) * index}deg`);
    spark.style.setProperty('--firework-distance', `${48 + (Math.random() * 54)}px`);
    spark.style.setProperty('--firework-color', colors[index % colors.length]);
    burst.append(spark);
  }

  victoryCelebrationLayer.append(burst);
  window.setTimeout(() => burst.remove(), 1400);
}

function triggerWinningUnitHooyahs(state, winningPlayers) {
  if (!victoryCelebrationLayer) {
    return;
  }

  const layerRect = victoryCelebrationLayer.getBoundingClientRect();
  const celebratedUnits = state.units.filter(
    (unit) =>
      winningPlayers.includes(unit.owner) &&
      unit.hp > 0 &&
      unit.type !== 'mine' &&
      unit.type !== 'iceberg' &&
      unit.type !== 'flag_bridge' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );

  celebratedUnits.forEach((unit, index) => {
    const unitElement = boardGrid.querySelector(`[data-unit-id="${unit.id}"]`);
    const tileElement = boardGrid.querySelector(`[data-tile-row="${unit.row}"][data-tile-col="${unit.col}"]`);
    const targetRect = (unitElement || tileElement)?.getBoundingClientRect();
    if (!targetRect) {
      return;
    }

    const callout = document.createElement('div');
    callout.className = 'tile-hooyah-effect victory-unit-hooyah';
    callout.style.left = `${targetRect.left - layerRect.left + (targetRect.width / 2)}px`;
    callout.style.top = `${targetRect.top - layerRect.top + (targetRect.height / 2)}px`;
    callout.style.animationDelay = `${Math.min(index * 70, 700)}ms`;
    victoryCelebrationLayer.append(callout);
    window.setTimeout(() => callout.remove(), 2800);
  });
}

function startVictoryCelebration(state) {
  if (!state?.winner || !victoryCelebrationLayer) {
    return;
  }

  const winningPlayers = getTeamMembersForOwner(state, state.winner);
  const winnerKey = `${state.winner}:${winningPlayers.join(',')}`;
  if (victoryCelebrationWinnerKey === winnerKey) {
    return;
  }

  stopVictoryCelebration();
  victoryCelebrationWinnerKey = winnerKey;
  // A battle this device lost isn't cheered: the computer's (or the other room's) fleet used
  // to get fireworks and a "HOOYAH!" on every ship over the player's defeat.
  if (!shouldCelebrateVictory(state)) return;
  victoryCelebrationLayer.classList.remove('hidden');
  triggerWinningUnitHooyahs(state, winningPlayers);
  // Bursts are pure motion: none when motion is reduced (the result card says who won).
  if (prefersReducedMotion()) return;
  launchVictoryFirework();
  window.setTimeout(launchVictoryFirework, 240);
  window.setTimeout(launchVictoryFirework, 520);
  // A short show, not a loop: bursts kept going for as long as the finished board was open,
  // over the units the player taps to look over.
  let bursts = 3;
  victoryFireworksTimer = window.setInterval(() => {
    bursts += 1;
    if (bursts > VICTORY_FIREWORK_BURSTS) {
      window.clearInterval(victoryFireworksTimer);
      victoryFireworksTimer = null;
      return;
    }
    launchVictoryFirework();
  }, 680);
}

// About five seconds of fireworks when a battle is won.
const VICTORY_FIREWORK_BURSTS = 9;

/**
 * Cheer the win when one of this device's fleets (or an ally) won, and when nobody here
 * plays (an all-computer battle being watched). A loss gets the result card only.
 */
function shouldCelebrateVictory(state) {
  if (!state?.winner) return false;
  const viewers = typeof getViewerPlayers === 'function' ? getViewerPlayers(state) : [];
  if (!viewers.length) return true;
  return viewers.some((player) => state.winner === player || areOwnersAllied(state, state.winner, player));
}

function getMoveEffectKindForUnit(unit) {
  if (!unit) {
    return null;
  }

  if (unit.isAircraft) {
    return unit.type === 'helicopter' ? null : 'smoke';
  }

  if (unit.type === 'submarine') {
    return null;
  }

  if (
    unit.type === 'carrier' ||
    unit.type === 'battleship' ||
    unit.type === 'destroyer' ||
    unit.type === 'cruiser' ||
    unit.type === 'frigate' ||
    unit.type === 'amphibious' ||
    unit.type === 'swcc' ||
    unit.type === 'pirate'
  ) {
    return 'wake';
  }

  return null;
}

function shouldShowJetFlareForUnit(unit) {
  return Boolean(unit?.isAircraft && unit.type !== 'helicopter');
}

function shouldAnimateTravelForUnit(unit) {
  if (!unit) {
    return false;
  }

  if (unit.type === 'submarine' || unit.type === 'helicopter') {
    return true;
  }

  return Boolean(getMoveEffectKindForUnit(unit));
}

function canViewerSeeMoveAnimation(state, moveEffect) {
  if (!moveEffect) {
    return false;
  }

  if (!isFogWeather(state)) {
    return true;
  }

  const viewerPlayers = getVisibilityPerspectivePlayers(state);
  return viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, moveEffect.owner));
}

function getMoveAnimationDescriptors(previousState, nextState) {
  if (!previousState || !nextState) {
    return [];
  }

  const previousUnitsById = new Map(previousState.units.map((unit) => [unit.id, unit]));
  const descriptors = [];

  nextState.units.forEach((nextUnit) => {
    const previousUnit = previousUnitsById.get(nextUnit.id);
    if (!previousUnit) {
      return;
    }

    if (previousUnit.row === nextUnit.row && previousUnit.col === nextUnit.col) {
      return;
    }

    if (previousUnit.transportedByUnitId || nextUnit.transportedByUnitId) {
      return;
    }

    if (previousUnit.dockedOnCarrierId && nextUnit.dockedOnCarrierId) {
      return;
    }

    const effectType = getMoveEffectKindForUnit(nextUnit);
    if (!shouldAnimateTravelForUnit(nextUnit)) {
      return;
    }

    const previousStateUnit = { ...previousUnit, hasActed: false };
    const path = getShortestMovePathForUnit(previousStateUnit, previousState, nextUnit.row, nextUnit.col);
    if (path.length <= 1) {
      return;
    }

    descriptors.push({
      unitId: nextUnit.id,
      effectType,
      path,
      showJetFlare: shouldShowJetFlareForUnit(nextUnit),
      unitType: nextUnit.type,
      owner: nextUnit.owner,
      facingDegrees: getUnitFacingDegrees(nextUnit),
    });
  });

  return descriptors;
}

function triggerMoveEffects(moveEffects) {
  if (!moveEffects?.length) {
    return;
  }

  let shouldRerenderImmediately = false;
  moveEffects.forEach((moveEffect) => {
    if (!canViewerSeeMoveAnimation(currentGameState, moveEffect)) {
      return;
    }

    if (moveEffect.effectType) {
      moveEffect.path.slice(1).forEach(([row, col], index) => {
        const [fromRow, fromCol] = moveEffect.path[index];
        const facingDegrees = getMovementFacingDegrees(fromRow, fromCol, row, col);
        const tileKey = getTileKey(row, col);
        const previousEffect = activeMoveTrailEffects.get(tileKey);
        if (previousEffect?.type !== moveEffect.effectType || previousEffect?.facingDegrees !== facingDegrees) {
          shouldRerenderImmediately = true;
        }
        activeMoveTrailEffects.set(tileKey, {
          type: moveEffect.effectType,
          facingDegrees,
        });
        const existingTimer = moveTrailTimers.get(tileKey);
        if (existingTimer) {
          clearTimeout(existingTimer);
        }
        const timer = window.setTimeout(() => {
          moveTrailTimers.delete(tileKey);
          if (activeMoveTrailEffects.delete(tileKey) && currentGameState) {
            requestEffectRender();
          }
        }, 660);
        moveTrailTimers.set(tileKey, timer);
      });
    }

    if (moveEffect.showJetFlare) {
      activeJetFlareUnitIds.add(moveEffect.unitId);
      const existingFlareTimer = jetFlareTimers.get(moveEffect.unitId);
      if (existingFlareTimer) {
        clearTimeout(existingFlareTimer);
      }
      const flareTimer = window.setTimeout(() => {
        jetFlareTimers.delete(moveEffect.unitId);
        if (activeJetFlareUnitIds.delete(moveEffect.unitId) && currentGameState) {
          requestEffectRender();
        }
      }, 660);
      jetFlareTimers.set(moveEffect.unitId, flareTimer);
      shouldRerenderImmediately = true;
    }
  });

  if (shouldRerenderImmediately && currentGameState) {
    requestEffectRender();
  }
}

/* Tile centres in board coordinates, kept until the next frame or board redraw. Effects
 * look up many squares in a row and add their sprites in between, so each lookup used to
 * force a fresh layout (a volley, an explosion and its debris, a convoy's travel). The
 * answer can't change within a frame unless the board is redrawn, and a camera zoom or
 * pan doesn't move it (the board's own scale is taken out). */
const boardTileCenterCache = new Map();
let boardTileCenterCacheFrame = 0;

function clearBoardTileCenterCache() {
  boardTileCenterCache.clear();
  if (boardTileCenterCacheFrame) {
    window.cancelAnimationFrame(boardTileCenterCacheFrame);
    boardTileCenterCacheFrame = 0;
  }
}

function getBoardTileCenter(row, col) {
  const key = `${row},${col}`;
  const cached = boardTileCenterCache.get(key);
  if (cached) return { ...cached };
  const tile = boardGrid?.querySelector(`[data-tile-row="${row}"][data-tile-col="${col}"]`);
  if (!tile || !boardGrid) {
    return null;
  }
  const tileRect = tile.getBoundingClientRect();
  const gridRect = boardGrid.getBoundingClientRect();
  // Undo any camera zoom on the board so effects land in board coordinates.
  const scale = boardGrid.offsetWidth ? gridRect.width / boardGrid.offsetWidth : 1;
  const center = {
    left: ((tileRect.left - gridRect.left) + (tileRect.width / 2)) / scale,
    top: ((tileRect.top - gridRect.top) + (tileRect.height / 2)) / scale,
  };
  if (!tileRect.width) return center;
  boardTileCenterCache.set(key, center);
  if (!boardTileCenterCacheFrame) {
    boardTileCenterCacheFrame = window.requestAnimationFrame(() => {
      boardTileCenterCacheFrame = 0;
      boardTileCenterCache.clear();
    });
  }
  return { ...center };
}

// Units whose travel sprite is still moving; their destination icon stays hidden
// until the sprite arrives so the unit is never drawn twice.
const unitsInTransit = new Map();

function setUnitInTransit(unitId, inTransit) {
  if (!unitId) {
    return;
  }
  const count = unitsInTransit.get(unitId) || 0;
  if (inTransit) {
    unitsInTransit.set(unitId, count + 1);
  } else if (count <= 1) {
    unitsInTransit.delete(unitId);
  } else {
    unitsInTransit.set(unitId, count - 1);
  }
  const stillMoving = unitsInTransit.has(unitId);
  boardGrid?.querySelectorAll(`[data-unit-id="${CSS.escape(unitId)}"]`).forEach((element) => {
    element.classList.toggle('in-transit', stillMoving);
    if (!stillMoving) {
      element.classList.add('just-arrived');
      window.setTimeout(() => element.classList.remove('just-arrived'), 420);
    }
  });
}

function unwrapHeadings(angles) {
  const unwrapped = [];
  angles.forEach((angle, index) => {
    let next = angle;
    if (index > 0) {
      const previous = unwrapped[index - 1];
      while (next - previous > 180) next -= 360;
      while (next - previous < -180) next += 360;
    }
    unwrapped.push(next);
  });
  return unwrapped;
}

function getTravelKind(unitType) {
  if (['plane', 'f35', 'f22', 'helicopter', 'drone', 'stealth_bomber'].includes(unitType)) {
    return 'air';
  }
  if (['marine', 'marine_raider', 'seal'].includes(unitType)) {
    return 'infantry';
  }
  return unitType === 'submarine' ? 'sub' : 'ship';
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Short-lived effect element on the board (muzzle flash, impact, splash). */
let liveBoardFxCount = 0;
const MAX_LIVE_BOARD_FX = 48;
function spawnBoardFx(className, left, top, delayMs = 0, angleDegrees = 0, lifetimeMs = 1100) {
  if (!boardGrid) {
    return;
  }
  // A big salvo can ask for hundreds of flashes at once; past this many the
  // extra ones add nothing you can see, only memory and frame time.
  if (liveBoardFxCount >= MAX_LIVE_BOARD_FX) {
    return;
  }
  liveBoardFxCount += 1;
  const fx = document.createElement('div');
  fx.className = `board-fx board-overlay ${className}`;
  fx.style.left = `${left}px`;
  fx.style.top = `${top}px`;
  fx.style.setProperty('--fx-angle', `${angleDegrees}deg`);
  fx.style.animationDelay = `${Math.max(0, delayMs)}ms`;
  boardGrid.append(fx);
  window.setTimeout(() => {
    fx.remove();
    liveBoardFxCount = Math.max(0, liveBoardFxCount - 1);
  }, Math.max(0, delayMs) + lifetimeMs);
}

function triggerUnitTravelAnimations(moveEffects) {
  if (!moveEffects?.length || !boardGrid) {
    return;
  }

  const layer = document.createElement('div');
  layer.className = 'board-travel-layer board-overlay';
  boardGrid.append(layer);

  let activeAnimations = 0;
  const cleanup = () => {
    if (layer.isConnected) {
      layer.remove();
    }
  };
  const reduceMotion = prefersReducedMotion();

  moveEffects.forEach((moveEffect) => {
    if (!canViewerSeeMoveAnimation(currentGameState, moveEffect)) {
      return;
    }

    const path = moveEffect.path || [];
    const points = path.map(([row, col]) => getBoardTileCenter(row, col));
    if (points.length < 2 || points.some((point) => !point)) {
      return;
    }

    const kind = getTravelKind(moveEffect.unitType);
    const canTurn = canUnitReorient(moveEffect.unitType);
    // Heading of each leg, unwrapped so turns take the short way round.
    const legHeadings = unwrapHeadings(path.slice(1).map(([row, col], index) =>
      getMovementFacingDegrees(path[index][0], path[index][1], row, col)));
    // At each waypoint face the average of the legs on either side, so the unit
    // banks through corners instead of snapping.
    const waypointHeadings = points.map((_, index) => {
      if (!canTurn) return 0;
      if (index === 0) return legHeadings[0];
      if (index === points.length - 1) return legHeadings[legHeadings.length - 1];
      return (legHeadings[index - 1] + legHeadings[index]) / 2;
    });

    const legLengths = points.slice(1).map((point, index) =>
      Math.hypot(point.left - points[index].left, point.top - points[index].top));
    const totalLength = legLengths.reduce((sum, length) => sum + length, 0) || 1;
    let travelled = 0;
    const keyframes = points.map((point, index) => {
      if (index > 0) travelled += legLengths[index - 1];
      return {
        left: `${point.left}px`,
        top: `${point.top}px`,
        transform: `translate(-50%, -50%) rotate(${waypointHeadings[index]}deg)`,
        offset: index === points.length - 1 ? 1 : travelled / totalLength,
      };
    });

    const steps = path.length - 1;
    const perStep = kind === 'air' ? 150 : kind === 'infantry' ? 300 : 250;
    const duration = reduceMotion ? 200 : Math.max(480, Math.min(1700, 260 + steps * perStep));

    const travelSprite = document.createElement('div');
    travelSprite.className = `traveling-unit travel-${kind}`;
    const body = document.createElement('div');
    body.className = 'travel-body';
    body.append(createUnitIcon({
      type: moveEffect.unitType,
      owner: moveEffect.owner,
      size: 'normal',
      alt: UNIT_LABELS[moveEffect.unitType] || moveEffect.unitType,
    }));

    if (kind === 'ship' || kind === 'sub') {
      const wake = document.createElement('div');
      wake.className = 'travel-wake';
      travelSprite.append(wake);
    }

    let shadow = null;
    if (kind === 'air') {
      shadow = document.createElement('div');
      shadow.className = 'travel-shadow';
      shadow.append(createUnitIcon({ type: moveEffect.unitType, owner: moveEffect.owner, size: 'normal' }));
      travelSprite.append(shadow);
    }

    travelSprite.append(body);
    if (moveEffect.showJetFlare) {
      const jetFlare = document.createElement('div');
      jetFlare.className = 'jet-engine-flare';
      body.append(jetFlare);
    }

    layer.append(travelSprite);
    activeAnimations += 1;
    setUnitInTransit(moveEffect.unitId, true);

    const easing = 'cubic-bezier(0.42, 0, 0.3, 1)';
    const animation = travelSprite.animate(keyframes, { duration, easing, fill: 'forwards' });
    if (!reduceMotion) {
      drawTravelTrail(points, kind, duration, easing);
      startWakeTrail(travelSprite, kind, duration);
      if (isLastStandUnit(currentGameState?.units.find((unit) => unit.id === moveEffect.unitId))) {
        // Crippled: it limps along burning, trailing black smoke.
        travelSprite.classList.add('travel-last-stand');
        startProjectileTrail(travelSprite, 'smoke', 0, duration);
      }
      const start = points[0];
      const end = points[points.length - 1];
      if (kind === 'ship' || kind === 'sub') {
        spawnBoardFx('fx-depart-spray', start.left, start.top, 0, waypointHeadings[0], 900);
        spawnBoardFx('fx-arrive-ripple', end.left, end.top, duration - 120, 0, 1400);
      } else if (kind === 'air') {
        spawnBoardFx('fx-air-touchdown', end.left, end.top, duration - 80, 0, 900);
      }
    }
    if (!reduceMotion && kind === 'air') {
      body.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.45 }, { transform: 'scale(1)' }],
        { duration, easing: 'ease-in-out' },
      );
      shadow?.animate(
        [
          { transform: 'translate(0px, 0px) scale(0.95)', opacity: 0.18 },
          { transform: 'translate(9px, 13px) scale(0.9)', opacity: 0.32, offset: 0.45 },
          { transform: 'translate(0px, 0px) scale(0.95)', opacity: 0.18 },
        ],
        { duration, easing: 'ease-in-out', fill: 'forwards' },
      );
    } else if (!reduceMotion && kind === 'infantry') {
      body.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(0)' }],
        { duration: 260, iterations: Math.max(1, Math.round(duration / 260)), easing: 'ease-in-out' },
      );
    }

    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      travelSprite.remove();
      setUnitInTransit(moveEffect.unitId, false);
      activeAnimations -= 1;
      if (activeAnimations <= 0) {
        cleanup();
      }
    };
    animation.addEventListener('finish', settle);
    animation.addEventListener('cancel', settle);
    // Safety net in case the browser drops the finish event (e.g. hidden tab).
    window.setTimeout(settle, duration + 1500);
  });

  if (activeAnimations <= 0) {
    cleanup();
  }
}

/**
 * A wake (ships), contrails (aircraft) or bubble line (submarines) that is drawn
 * along the route as the unit travels, then fades away.
 */
function drawTravelTrail(points, kind, duration, easing) {
  if (!boardGrid || points.length < 2 || kind === 'infantry') {
    return;
  }
  const svgNs = 'http://www.w3.org/2000/svg';
  const trail = document.createElementNS(svgNs, 'svg');
  trail.setAttribute('class', `travel-trail board-overlay trail-${kind}`);
  trail.setAttribute('width', String(boardGrid.scrollWidth));
  trail.setAttribute('height', String(boardGrid.scrollHeight));
  const d = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.left.toFixed(1)},${point.top.toFixed(1)}`).join(' ');
  const lines = kind === 'air'
    ? [{ cls: 'contrail', offset: -3 }, { cls: 'contrail', offset: 3 }]
    : kind === 'sub'
      ? [{ cls: 'bubbles', offset: 0 }]
      : [{ cls: 'wake-foam', offset: 0 }, { cls: 'wake-core', offset: 0 }];
  const paths = lines.map(({ cls, offset }) => {
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', cls);
    if (offset) {
      path.setAttribute('transform', `translate(${offset} ${offset})`);
    }
    trail.append(path);
    return path;
  });
  boardGrid.append(trail);
  paths.forEach((path) => {
    const length = path.getTotalLength();
    if (path.getAttribute('class') !== 'bubbles') {
      path.style.strokeDasharray = `${length}`;
      path.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration, easing, fill: 'forwards' });
    } else {
      path.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration * 0.6, fill: 'forwards' });
    }
  });
  trail.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1300, delay: duration + 250, fill: 'forwards' });
  window.setTimeout(() => trail.remove(), duration + 1700);
}

/** Dashed route preview from the selected unit to the hovered move target. */
function clearMovePathPreview() {
  boardGrid?.querySelectorAll('.move-path-preview').forEach((element) => element.remove());
}

function showMovePathPreview(row, col) {
  clearMovePathPreview();
  if (!currentGameState || !boardGrid) return;
  const mover = getSelectedConvoyUnits(currentGameState) ?? getSelectedUnit(currentGameState);
  if (!mover) return;
  const path = Array.isArray(mover)
    ? getShortestMovePathForGroup(mover, currentGameState, row, col)
    : getShortestMovePathForUnit(mover, currentGameState, row, col);
  if (!path || path.length < 2) return;
  const points = path.map(([pathRow, pathCol]) => getBoardTileCenter(pathRow, pathCol));
  if (points.some((point) => !point)) return;
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'move-path-preview board-overlay');
  svg.setAttribute('width', String(boardGrid.scrollWidth));
  svg.setAttribute('height', String(boardGrid.scrollHeight));
  const line = document.createElementNS(svgNs, 'path');
  line.setAttribute('d', points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.left.toFixed(1)},${point.top.toFixed(1)}`).join(' '));
  line.setAttribute('class', 'preview-line');
  svg.append(line);
  points.slice(1, -1).forEach((point) => {
    const dot = document.createElementNS(svgNs, 'circle');
    dot.setAttribute('cx', point.left.toFixed(1));
    dot.setAttribute('cy', point.top.toFixed(1));
    dot.setAttribute('r', '3');
    dot.setAttribute('class', 'preview-dot');
    svg.append(dot);
  });
  const end = points[points.length - 1];
  const ring = document.createElementNS(svgNs, 'circle');
  ring.setAttribute('cx', end.left.toFixed(1));
  ring.setAttribute('cy', end.top.toFixed(1));
  ring.setAttribute('r', String(Math.max(8, currentBoardTileSize * 0.3)));
  ring.setAttribute('class', 'preview-end');
  svg.append(ring);
  boardGrid.append(svg);
}

boardGrid?.addEventListener('pointerover', (event) => {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  const tile = event.target instanceof Element ? event.target.closest('.tile') : null;
  if (!tile || !tile.classList.contains('move-target')) {
    clearMovePathPreview();
    return;
  }
  showMovePathPreview(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol));
});
boardGrid?.addEventListener('pointerleave', clearMovePathPreview);
boardGrid?.addEventListener('click', clearMovePathPreview, true);

/** Floating "-2", "+1" or "SUNK" over units whose health changed. */
function showHealthChangeFloaters(previousState, nextState) {
  if (!previousState || !nextState || !boardGrid || prefersReducedMotion()) return;
  const viewerPlayers = getVisibilityPerspectivePlayers(nextState);
  const nextById = new Map(nextState.units.map((unit) => [unit.id, unit]));
  const newLogText = (nextState.log || []).slice((previousState.log || []).length).join('\n').toLowerCase();
  previousState.units.forEach((before) => {
    if (before.dockedOnCarrierId || before.transportedByUnitId) return;
    if (!isUnitVisibleToPlayers(previousState, before, viewerPlayers)) return;
    const after = nextById.get(before.id);
    let text = null;
    let variant = 'damage';
    if (!after) {
      const typeLabel = String(before.type || '').toLowerCase();
      const wasDestroyed = newLogText.includes(`${typeLabel} was destroyed`);
      if (wasDestroyed && !['mine', 'flag_bridge'].includes(before.type)) {
        text = before.isAircraft ? 'DOWN' : (['dock', 'tower'].includes(before.type) ? 'DESTROYED' : 'SUNK');
        variant = 'sunk';
      }
    } else if (after.owner === before.owner && after.hp !== before.hp) {
      const delta = after.hp - before.hp;
      text = delta > 0 ? `+${delta}` : `${delta}`;
      variant = delta > 0 ? 'heal' : 'damage';
    }
    if (!text) return;
    const center = getBoardTileCenter(before.row, before.col);
    if (!center) return;
    const floater = document.createElement('div');
    floater.className = `board-floater board-overlay floater-${variant}`;
    floater.textContent = text;
    floater.style.left = `${center.left}px`;
    floater.style.top = `${center.top}px`;
    boardGrid.append(floater);
    window.setTimeout(() => floater.remove(), 1600);
  });
}

