/* ---------- Special-weapon camera and effects ----------
 * Torpedoes, Tomahawks, battleship barrages and stealth-bomber strikes get the
 * cinematic treatment: the camera pushes in on the shooter, follows the shot
 * to the target and holds through the impact, with weapon-specific effects.
 * Ordinary gunfire is left alone so regular turns stay quick.
 */
const SPECIAL_PROJECTILES = new Set(['torpedo', 'tomahawk', 'sm6', 'agm']);

/** Which projectile batches deserve the camera. */
function isCinematicProjectileBatch(projectiles) {
  if (!projectiles.length) return false;
  if (projectiles.some((projectile) => ['torpedo', 'tomahawk', 'agm'].includes(projectile.type))) return true;
  // Battleship: only the area barrages (vertical / horizontal / convoy), not a plain shot at one unit.
  const sm6Tiles = new Set(projectiles.filter((projectile) => projectile.type === 'sm6')
    .map((projectile) => `${projectile.targetRow},${projectile.targetCol}`));
  return sm6Tiles.size > 1;
}

/**
 * Camera move: zoom in on the launcher, pan along with the shot, hold on the
 * impact, ease back out. Pans by sliding the transform origin while zoomed.
 */
function playWeaponCam(startPoint, endPoint, flightMs) {
  if (!boardGrid || killcamActive || prefersReducedMotion() || boardGrid.classList.contains('board-pinching')) return;
  const tileWidth = currentBoardTileSize || 64;
  const distance = Math.hypot(endPoint.left - startPoint.left, endPoint.top - startPoint.top);
  // Long shots get a wider frame so you can follow them.
  const zoom = Math.min(2.1, Math.max(1.35, 150 / Math.max(24, tileWidth) - distance / (tileWidth * 14)));
  const origin = (point) => `${point.left}px ${point.top}px`;
  const lead = 380;
  const hold = 1500;
  const total = lead + flightMs + hold;
  killcamActive = true;
  document.body.classList.add('killcam-on');
  const animation = boardGrid.animate([
    { transform: 'scale(1)', transformOrigin: origin(startPoint), offset: 0 },
    { transform: `scale(${zoom})`, transformOrigin: origin(startPoint), offset: lead / total },
    { transform: `scale(${zoom})`, transformOrigin: origin(endPoint), offset: (lead + flightMs * 0.92) / total },
    { transform: `scale(${zoom * 1.07})`, transformOrigin: origin(endPoint), offset: (lead + flightMs + hold * 0.55) / total },
    { transform: 'scale(1)', transformOrigin: origin(endPoint), offset: 1 },
  ], { duration: total, easing: 'cubic-bezier(0.35, 0, 0.25, 1)' });
  const finish = () => {
    killcamActive = false;
    document.body.classList.remove('killcam-on');
  };
  animation.addEventListener('finish', finish);
  animation.addEventListener('cancel', finish);
  return lead;
}

/** Drops trail particles behind a moving sprite (bubbles for torpedoes, exhaust for missiles). */
function startProjectileTrail(sprite, type, startDelay, duration) {
  if (!boardGrid || prefersReducedMotion()) return;
  const size = currentBoardTileSize || 64;
  const spacing = type === 'torpedo' ? Math.max(5, size * 0.09) : type === 'smoke' ? Math.max(8, size * 0.18) : Math.max(6, size * 0.12);
  let last = null;
  let begin = null;
  const step = (now) => {
    if (!sprite.isConnected) return;
    if (begin === null) begin = now;
    if (now - begin > startDelay + duration + 60) return;
    if (now - begin >= startDelay) {
      const style = getComputedStyle(sprite);
      const point = { x: parseFloat(style.left), y: parseFloat(style.top) };
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        window.requestAnimationFrame(step);
        return;
      }
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= spacing) {
        if (type === 'smoke') {
          spawnFx('fx-smoke fx-smoke-dark fx-smoke-trail', point.x, point.y, {
            life: 1700,
            vars: { '--dx': `${(Math.random() - 0.5) * size * 0.15}px`, '--dy': `${-size * 0.25}px`, '--s': `${0.45 + Math.random() * 0.25}` },
          });
        } else if (type === 'torpedo') {
          spawnFx('fx-torp-bubble', point.x + (Math.random() - 0.5) * 4, point.y + (Math.random() - 0.5) * 4, {
            life: 1500,
            vars: { '--b': `${2 + Math.random() * 3}px` },
          });
        } else {
          spawnFx(type === 'tomahawk' ? 'fx-exhaust' : 'fx-exhaust fx-exhaust-thin', point.x, point.y, {
            life: 1300,
            vars: { '--s': `${0.6 + Math.random() * 0.4}` },
          });
        }
        last = point;
      }
    }
    window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

function spawnSparkBurst(point, count, size, life = 700) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = size * (0.35 + Math.random() * 0.6);
    spawnFx('fx-ram-spark', point.left, point.top, {
      delay: Math.random() * 80,
      life,
      vars: {
        '--dx': `${Math.cos(angle) * distance}px`,
        '--dy': `${Math.sin(angle) * distance}px`,
        '--a': `${(angle * 180) / Math.PI}deg`,
      },
    });
  }
}

/** Weapon-specific impact, timed to land when the projectile does. */
function spawnSpecialWeaponImpact(projectile, point, delay) {
  if (!boardGrid || prefersReducedMotion()) return;
  const size = currentBoardTileSize || 64;
  window.setTimeout(() => {
    if (projectile.type === 'torpedo') {
      // Under-hull detonation: a column of white water and a ring of foam.
      spawnFx(projectile.missed ? 'fx-water-column fx-water-column-small' : 'fx-water-column', point.left, point.top, { life: 1700 });
      spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { life: 1000 });
      for (let index = 0; index < 8; index += 1) {
        const angle = (Math.PI * 2 * index) / 8;
        spawnFx('fx-ram-spray', point.left, point.top, {
          delay: 60 + Math.random() * 80,
          life: 1200,
          vars: { '--dx': `${Math.cos(angle) * size * 0.4}px`, '--dy': `${Math.sin(angle) * size * 0.4 - size * 0.15}px`, '--s': '1' },
        });
      }
      if (!projectile.missed) {
        spawnFx('fx-hit-fire', point.left, point.top, { delay: 120, life: 900 });
        spawnSmokePlume(point, 3, { spread: 0.3, delay: 300, dark: true, life: 2200 });
      }
      shakeBoard(projectile.missed ? 0.5 : 1.2);
      if (navigator.vibrate) navigator.vibrate([30, 30, 70]);
    } else if (projectile.type === 'tomahawk' || projectile.type === 'agm') {
      const big = projectile.type === 'tomahawk';
      if (projectile.missed) {
        spawnFx('fx-water-column fx-water-column-small', point.left, point.top, { life: 1700 });
      } else {
        spawnFx(big ? 'fx-big-blast' : 'fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1300 });
        spawnSparkBurst(point, big ? 16 : 9, size);
        spawnDebris(point, big ? 12 : 6);
        spawnSmokePlume(point, big ? 7 : 4, { spread: 0.35, delay: 250, dark: true, life: 3000 });
      }
      spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
      if (big) spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { delay: 110, life: 1000 });
      shakeBoard(big ? 1.5 : 0.8);
      if (navigator.vibrate) navigator.vibrate(big ? [50, 30, 110] : 40);
    } else if (projectile.type === 'sm6') {
      // Heavy shells: each lands with a burst (or a tall splash on a miss / empty water).
      spawnFx(projectile.missed ? 'fx-water-column fx-water-column-small' : 'fx-shell-burst', point.left, point.top, { life: 1300 });
      if (!projectile.missed) {
        spawnSparkBurst(point, 6, size * 0.8, 600);
        spawnSmokePlume(point, 2, { spread: 0.3, delay: 200, life: 2000 });
      }
      if ((projectile.sequenceIndex || 0) % 2 === 0) shakeBoard(0.7);
      if (navigator.vibrate && (projectile.sequenceIndex || 0) === 0) navigator.vibrate(35);
    }
  }, Math.max(0, delay));
}

/** Launch effects: smoke on the launcher for missiles, a hard muzzle blast for battleship guns. */
function spawnSpecialWeaponLaunch(projectile, point, angle, delay) {
  if (!boardGrid || prefersReducedMotion()) return;
  window.setTimeout(() => {
    if (projectile.type === 'tomahawk') {
      spawnFx('fx-launch-flare', point.left, point.top, { life: 900, vars: { '--heading': `${angle}deg` } });
      spawnSmokePlume(point, 5, { spread: 0.25, life: 2400 });
    } else if (projectile.type === 'sm6' && (projectile.sequenceIndex || 0) === 0) {
      spawnFx('fx-launch-flare fx-gun-blast', point.left, point.top, { life: 800, vars: { '--heading': `${angle}deg` } });
      spawnSmokePlume(point, 4, { spread: 0.4, life: 2000 });
      shakeBoard(0.5);
    } else if (projectile.type === 'torpedo') {
      spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { life: 800 });
    }
  }, Math.max(0, delay));
}
