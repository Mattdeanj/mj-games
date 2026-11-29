/** Keyframes for a missile that climbs, cruises, and dives onto its target. */
function buildMissileArcKeyframes(x0, y0, x1, y1, arcHeight) {
  const frames = [];
  const steps = 10;
  let previousAngle = null;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const lift = Math.sin(Math.PI * t) * arcHeight;
    const dx = x1 - x0;
    const dy = (y1 - y0) - Math.cos(Math.PI * t) * Math.PI * arcHeight;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (previousAngle !== null) {
      while (angle - previousAngle > 180) angle -= 360;
      while (angle - previousAngle < -180) angle += 360;
    }
    previousAngle = angle;
    const scale = 1 + Math.sin(Math.PI * t) * 0.3;
    frames.push({
      left: `${x0 + dx * t}px`,
      top: `${y0 + (y1 - y0) * t - lift}px`,
      transform: `translate(-50%, -50%) rotate(${angle}deg) scale(${scale})`,
      offset: t,
    });
  }
  return frames;
}

function canViewerSeeProjectileAnimation(state, projectile) {
  if (!projectile || !state) {
    return false;
  }

  if (!isFogWeather(state)) {
    return true;
  }

  const viewerPlayers = getVisibilityPerspectivePlayers(state);
  if (!viewerPlayers.length) {
    return false;
  }

  return viewerPlayers.some((playerNumber) =>
    areOwnersAllied(state, playerNumber, projectile.attackerOwner) ||
    areOwnersAllied(state, playerNumber, projectile.targetOwner),
  );
}

function getProjectileSvgDataUri(type) {
  const svgMarkupByType = {
    sm6: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32">
        <defs>
          <linearGradient id="sm6Body" x1="0" x2="1">
            <stop offset="0%" stop-color="#495563"/>
            <stop offset="58%" stop-color="#d6dde3"/>
            <stop offset="100%" stop-color="#ffffff"/>
          </linearGradient>
        </defs>
        <g>
          <rect x="14" y="11" width="78" height="10" rx="5" fill="url(#sm6Body)"/>
          <polygon points="92,11 114,16 92,21" fill="#f8fbff"/>
          <polygon points="8,16 16,10 16,22" fill="#7f8a96"/>
          <polygon points="39,10 28,4 28,10" fill="#8e99a5"/>
          <polygon points="39,22 28,28 28,22" fill="#8e99a5"/>
          <polygon points="82,9 70,3 70,10" fill="#bac3cb"/>
          <polygon points="82,23 70,29 70,22" fill="#bac3cb"/>
          <rect x="42" y="12.5" width="8" height="7" rx="1.5" fill="#9aa5af" opacity="0.85"/>
        </g>
      </svg>`,
    agm: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 38">
        <defs>
          <linearGradient id="agmBody" x1="0" x2="1">
            <stop offset="0%" stop-color="#444f5c"/>
            <stop offset="62%" stop-color="#d9e0e6"/>
            <stop offset="100%" stop-color="#ffffff"/>
          </linearGradient>
        </defs>
        <g>
          <rect x="16" y="14" width="52" height="10" rx="5" fill="url(#agmBody)"/>
          <polygon points="68,14 88,19 68,24" fill="#f8fbff"/>
          <polygon points="11,19 18,13 18,25" fill="#7e8995"/>
          <polygon points="48,14 32,4 32,14" fill="#8f9aa6"/>
          <polygon points="48,24 32,34 32,24" fill="#8f9aa6"/>
          <polygon points="68,13 58,8 58,14" fill="#bcc4cc"/>
          <polygon points="68,25 58,30 58,24" fill="#bcc4cc"/>
        </g>
      </svg>`,
  };

  const markup = svgMarkupByType[type];
  if (!markup) {
    return '';
  }

  return `data:image/svg+xml;utf8,${encodeURIComponent(markup.trim())}`;
}

const RAILGUN_CHARGE_MS = 280;

/** The railgun's ionised streak: a line from muzzle to impact that flares and fades. */
function spawnRailgunStreak(fromLeft, fromTop, toLeft, toTop, delayMs, flightMs) {
  if (!boardGrid) return;
  const length = Math.hypot(toLeft - fromLeft, toTop - fromTop);
  const streak = document.createElement('div');
  streak.className = 'board-fx board-overlay fx-railgun-streak';
  streak.style.left = `${fromLeft}px`;
  streak.style.top = `${fromTop}px`;
  streak.style.width = `${length}px`;
  streak.style.transform = `rotate(${(Math.atan2(toTop - fromTop, toLeft - fromLeft) * 180) / Math.PI}deg)`;
  streak.style.setProperty('--rail-flight', `${Math.max(80, flightMs)}ms`);
  streak.style.animationDelay = `${Math.max(0, delayMs)}ms`;
  boardGrid.append(streak);
  window.setTimeout(() => streak.remove(), Math.max(0, delayMs) + flightMs + 900);
}

function createProjectileSprite(type, angleDegrees) {
  const sprite = document.createElement('div');
  sprite.className = `projectile-sprite projectile-sprite-${type}`;
  sprite.style.setProperty('--projectile-angle', `${angleDegrees}deg`);

  if (type === 'torpedo' || type === 'tomahawk' || type === 'sm6' || type === 'agm') {
    const icon = document.createElement('img');
    icon.className = 'projectile-icon';
    if (type === 'torpedo') {
      icon.src = SPECIAL_WEAPON_ICON_PATHS.torpedo;
      icon.alt = 'Torpedo';
    } else if (type === 'tomahawk') {
      icon.src = SPECIAL_WEAPON_ICON_PATHS.tomahawk;
      icon.alt = 'Tomahawk missile';
    } else if (type === 'sm6') {
      icon.src = getProjectileSvgDataUri('sm6');
      icon.alt = 'SM-6 missile';
    } else {
      icon.src = getProjectileSvgDataUri('agm');
      icon.alt = 'AGM-65 missile';
    }
    sprite.append(icon);
  } else if (type === 'link') {
    const pulse = document.createElement('div');
    pulse.className = 'projectile-link-pulse';
    sprite.append(pulse);
  } else if (type === 'railgun') {
    // A white-hot slug with a short glowing tail; the long streak is drawn separately.
    const slug = document.createElement('div');
    slug.className = 'projectile-railgun-slug';
    sprite.append(slug);
  } else if (type === 'bullets') {
    const burst = document.createElement('div');
    burst.className = 'projectile-bullet-burst';
    const tracer = document.createElement('span');
    tracer.className = 'projectile-bullet-tracer';
    burst.append(tracer);
    sprite.append(burst);
  }

  if (type === 'torpedo') {
    const bubbles = document.createElement('div');
    bubbles.className = 'projectile-bubble-trail';
    sprite.append(bubbles);
  } else if (type === 'tomahawk' || type === 'sm6' || type === 'agm') {
    const smoke = document.createElement('div');
    smoke.className = 'projectile-smoke-trail';
    const flame = document.createElement('div');
    flame.className = 'projectile-flame-trail';
    sprite.append(smoke, flame);
  }

  return sprite;
}

function triggerProjectileAnimations(projectiles, delayedHitEffects = [], onImpact = null) {
  if (!boardGrid) {
    onImpact?.();
    triggerHitEffects(delayedHitEffects);
    return;
  }

  const visibleProjectiles = (projectiles || []).filter((projectile) => canViewerSeeProjectileAnimation(currentGameState, projectile));
  if (visibleProjectiles.length === 0) {
    onImpact?.();
    triggerHitEffects(delayedHitEffects);
    return;
  }

  const layer = document.createElement('div');
  layer.className = 'board-travel-layer board-overlay';
  boardGrid.append(layer);

  let activeAnimations = 0;
  let longestDuration = 0;
  // Special weapons: give the camera a moment to push in before the shot leaves.
  const cinematic = isCinematicProjectileBatch(visibleProjectiles) && !prefersReducedMotion() && !killcamActive;
  const camLead = cinematic ? 380 : 0;
  const cleanup = () => {
    if (layer.isConnected) {
      layer.remove();
    }
  };

  visibleProjectiles.forEach((projectile) => {
    const startCenter = getBoardTileCenter(projectile.attackerRow, projectile.attackerCol);
    const endCenter = getBoardTileCenter(projectile.targetRow, projectile.targetCol);
    if (!startCenter || !endCenter) {
      return;
    }

    const deltaX = endCenter.left - startCenter.left;
    const deltaY = endCenter.top - startCenter.top;
    const angleDegrees = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;
    const sequenceIndex = Number.isFinite(projectile.sequenceIndex) ? projectile.sequenceIndex : 0;
    const sequenceCount = Number.isFinite(projectile.sequenceCount) ? projectile.sequenceCount : 1;
    const spreadScale = 11;
    const lateralOffset = projectile.type === 'bullets'
      ? 0
      : sequenceCount > 1
        ? (sequenceIndex - ((sequenceCount - 1) / 2)) * spreadScale
        : 0;
    const pathLength = Math.hypot(deltaX, deltaY) || 1;
    const normalX = -deltaY / pathLength;
    const normalY = deltaX / pathLength;
    const startLeft = startCenter.left + (normalX * lateralOffset);
    const startTop = startCenter.top + (normalY * lateralOffset);
    const missOffset = projectile.missed && !projectile.intercepted
      ? (sequenceIndex % 2 === 0 ? 30 : -30)
      : 0;
    // Intercepted missiles die short of the target, where the defender's shot meets them.
    const interceptFraction = projectile.intercepted ? 0.68 - (sequenceIndex % 3) * 0.06 : 1;
    const aimLeft = endCenter.left + (normalX * (lateralOffset + missOffset));
    const aimTop = endCenter.top + (normalY * (lateralOffset + missOffset));
    const endLeft = startLeft + (aimLeft - startLeft) * interceptFraction;
    const endTop = startTop + (aimTop - startTop) * interceptFraction;
    const travelDistance = Math.abs(projectile.attackerRow - projectile.targetRow) + Math.abs(projectile.attackerCol - projectile.targetCol);
    const duration = projectile.type === 'torpedo'
      ? Math.max(900, travelDistance * 380)
      : projectile.type === 'tomahawk'
        ? Math.max(980, travelDistance * 340)
        : projectile.type === 'sm6'
          ? Math.max(820, travelDistance * 300)
          : projectile.type === 'agm'
            ? Math.max(740, travelDistance * 270)
            : projectile.type === 'railgun'
              ? Math.max(130, travelDistance * 45)
              : Math.max(420, travelDistance * 180);
    // Railgun: a beat to charge the capacitors, then shots one after another.
    const delay = camLead + (projectile.type === 'railgun'
      ? RAILGUN_CHARGE_MS + sequenceIndex * 150
      : projectile.type === 'bullets'
      ? sequenceIndex * 75
      : projectile.type === 'sm6' && cinematic
        ? sequenceIndex * 130
        : Math.min(180, sequenceIndex * 70));
    const flightDuration = Math.round(duration * (projectile.intercepted ? Math.max(0.55, interceptFraction) : 1));
    longestDuration = Math.max(longestDuration, flightDuration + delay + (projectile.intercepted ? 500 : 0));

    const sprite = createProjectileSprite(projectile.type, angleDegrees);
    layer.append(sprite);
    activeAnimations += 1;

    const isMissile = projectile.type === 'tomahawk' || projectile.type === 'sm6' || projectile.type === 'agm';
    const arcHeight = projectile.type === 'agm'
      ? Math.min(34, 10 + pathLength * 0.12)
      : Math.min(76, 18 + pathLength * 0.22);
    const keyframes = isMissile && !prefersReducedMotion()
      ? buildMissileArcKeyframes(startLeft, startTop, endLeft, endTop, arcHeight)
      : [
        { left: `${startLeft}px`, top: `${startTop}px`, transform: `translate(-50%, -50%) rotate(${angleDegrees}deg)`, offset: 0 },
        { left: `${endLeft}px`, top: `${endTop}px`, transform: `translate(-50%, -50%) rotate(${angleDegrees}deg)`, offset: 1 },
      ];
    sprite.style.opacity = '0';
    const animation = sprite.animate(keyframes, {
      duration: flightDuration,
      delay,
      easing: isMissile ? 'cubic-bezier(0.45, 0, 0.7, 1)' : projectile.type === 'torpedo' ? 'cubic-bezier(0.3, 0, 0.6, 1)' : 'linear',
      fill: 'both',
    });
    sprite.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay, fill: 'forwards' });

    // Recoil on the shooter and a jolt on the target when the shot connects.
    if (!prefersReducedMotion() && (sequenceIndex === 0 || projectile.type !== 'bullets')) {
      const unitDistance = Math.hypot(deltaX, deltaY) || 1;
      const recoilX = (-deltaX / unitDistance) * 4;
      const recoilY = (-deltaY / unitDistance) * 4;
      boardGrid.querySelector(`.tile[data-tile-row="${projectile.attackerRow}"][data-tile-col="${projectile.attackerCol}"] .tile-unit-area`)?.animate(
        [{ transform: 'translate(0, 0)' }, { transform: `translate(${recoilX}px, ${recoilY}px)`, offset: 0.2 }, { transform: 'translate(0, 0)' }],
        { duration: 320, delay, easing: 'ease-out' },
      );
      if (!projectile.missed) {
        boardGrid.querySelector(`.tile[data-tile-row="${projectile.targetRow}"][data-tile-col="${projectile.targetCol}"] .tile-unit-area`)?.animate(
          [
            { transform: 'translate(0, 0)', filter: 'none' },
            { transform: 'translate(-3px, 1px)', filter: 'brightness(1.8) sepia(1) saturate(4) hue-rotate(-30deg)', offset: 0.15 },
            { transform: 'translate(3px, -1px)', offset: 0.35 },
            { transform: 'translate(-2px, 0)', offset: 0.6 },
            { transform: 'translate(0, 0)', filter: 'none' },
          ],
          { duration: 420, delay: delay + flightDuration - 20, easing: 'ease-out' },
        );
      }
    }

    // Launch flash at the shooter, impact flash or splash where the shot lands.
    const launchClass = projectile.type === 'torpedo' ? 'fx-torpedo-launch' : projectile.type === 'bullets' ? 'fx-muzzle-small' : projectile.type === 'railgun' ? 'fx-railgun-muzzle' : 'fx-muzzle';
    if (projectile.type === 'railgun') {
      if (sequenceIndex === 0) spawnBoardFx('fx-railgun-charge', startCenter.left, startCenter.top, Math.max(0, delay - RAILGUN_CHARGE_MS), angleDegrees, RAILGUN_CHARGE_MS + 200);
      spawnRailgunStreak(startLeft, startTop, endLeft, endTop, delay, flightDuration);
      if (!projectile.missed) spawnBoardFx('fx-railgun-impact', endLeft, endTop, delay + flightDuration - 10, angleDegrees, 900);
    }
    if ((sequenceIndex === 0 || projectile.type !== 'bullets') && projectile.type !== 'link') {
      spawnBoardFx(launchClass, startCenter.left, startCenter.top, delay, angleDegrees, 700);
    }
    if (SPECIAL_PROJECTILES.has(projectile.type)) {
      spawnSpecialWeaponLaunch(projectile, startCenter, angleDegrees, delay);
      if (!projectile.intercepted) spawnSpecialWeaponImpact(projectile, { left: endLeft, top: endTop }, delay + flightDuration - 20);
      if (projectile.type !== 'sm6') startProjectileTrail(sprite, projectile.type, delay, flightDuration);
    }
    if (projectile.intercepted) {
      // The defending ship fires an interceptor that meets the missile mid-air.
      const interceptor = createProjectileSprite('sm6', angleDegrees + 180);
      interceptor.classList.add('projectile-interceptor');
      layer.append(interceptor);
      activeAnimations += 1;
      const interceptorFlight = Math.min(flightDuration - 60, Math.max(320, flightDuration * 0.45));
      const interceptorDelay = delay + flightDuration - interceptorFlight;
      const interceptorStart = { left: endCenter.left, top: endCenter.top };
      const interceptorRun = interceptor.animate(
        buildMissileArcKeyframes(interceptorStart.left, interceptorStart.top, endLeft, endTop, Math.min(26, 8 + pathLength * 0.06)),
        { duration: interceptorFlight, delay: interceptorDelay, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'both' },
      );
      interceptor.style.opacity = '0';
      interceptor.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: interceptorDelay, fill: 'forwards' });
      spawnBoardFx('fx-muzzle fx-interceptor-launch', interceptorStart.left, interceptorStart.top, interceptorDelay, angleDegrees + 180, 700);
      startProjectileTrail(interceptor, 'agm', interceptorDelay, interceptorFlight);
      spawnInterceptBlast({ left: endLeft, top: endTop }, delay + flightDuration - 10);
      const finishInterceptor = () => {
        interceptor.remove();
        activeAnimations -= 1;
        if (activeAnimations <= 0) cleanup();
      };
      interceptorRun.addEventListener('finish', finishInterceptor, { once: true });
      interceptorRun.addEventListener('cancel', finishInterceptor, { once: true });
    } else if (projectile.type === 'link') {
      // Sensor link: a lock ring on the target instead of an explosion.
      spawnBoardFx('fx-link-lock', endLeft, endTop, delay + flightDuration - 20, angleDegrees, 1400);
    } else if (projectile.type !== 'bullets' || sequenceIndex % 3 === 2 || sequenceCount === 1) {
      const impactClass = projectile.missed
        ? 'fx-splash'
        : projectile.type === 'bullets' ? 'fx-impact-small' : 'fx-impact';
      spawnBoardFx(impactClass, endLeft, endTop, delay + flightDuration - 20, angleDegrees, 1200);
    }

    const finish = () => {
      sprite.remove();
      activeAnimations -= 1;
      if (activeAnimations <= 0) {
        cleanup();
      }
    };

    animation.addEventListener('finish', finish, { once: true });
    animation.addEventListener('cancel', finish, { once: true });
  });

  if (cinematic && activeAnimations > 0) {
    const first = visibleProjectiles[0];
    const start = getBoardTileCenter(first.attackerRow, first.attackerCol);
    const targets = visibleProjectiles.map((projectile) => getBoardTileCenter(projectile.targetRow, projectile.targetCol)).filter(Boolean);
    if (start && targets.length) {
      const end = {
        left: targets.reduce((sum, point) => sum + point.left, 0) / targets.length,
        top: targets.reduce((sum, point) => sum + point.top, 0) / targets.length,
      };
      scrollTileIntoView(first.targetRow, first.targetCol);
      playWeaponCam(start, end, longestDuration - camLead);
    }
  }

  if (activeAnimations <= 0) {
    cleanup();
    onImpact?.();
    triggerHitEffects(delayedHitEffects);
    return;
  }

  const impactTimer = window.setTimeout(() => {
    projectileImpactTimers.delete(impactTimer);
    onImpact?.();
    triggerHitEffects(delayedHitEffects);
  }, longestDuration + 40);
  projectileImpactTimers.add(impactTimer);
}


/** A grand mid-air explosion where an interceptor kills an incoming missile. */
function spawnInterceptBlast(point, delay) {
  if (prefersReducedMotion()) {
    spawnBoardFx('fx-impact', point.left, point.top, delay, 0, 900);
    return;
  }
  const size = currentBoardTileSize || 64;
  window.setTimeout(() => {
    if (!boardGrid) return;
    spawnFx('fx-intercept-flash', point.left, point.top, { life: 700 });
    spawnFx('fx-big-blast', point.left, point.top, { life: 1300 });
    spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
    spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { delay: 120, life: 1000 });
    spawnSparkBurst(point, 18, size * 1.1, 900);
    spawnSmokePlume(point, 4, { spread: 0.3, delay: 200, life: 2400 });
    shakeBoard(0.6);
    if (navigator.vibrate) navigator.vibrate([20, 20, 40]);
  }, Math.max(0, delay));
}
