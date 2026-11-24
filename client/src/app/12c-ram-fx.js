/* ---------- Ram cinematic ----------
 * The rammer winds back, surges across the gap throwing up a bow wave, and
 * slams into the target: white-hot flash, shock rings, sparks raking sideways,
 * spray, debris and a board shake. The target is knocked sideways (or goes
 * down), then the rammer, crushed, settles and sinks in its own smoke.
 * Driven by state.lastRam so every player sees it, local or online.
 */
const RAM_DURATION = 1500;
const RAM_IMPACT_AT = 0.52;

function getNewRam(previousState, nextState) {
  const ram = nextState?.lastRam;
  if (!ram || ram.seq === previousState?.lastRam?.seq) return null;
  return ram;
}

function shakeBoard(strength = 1) {
  // Shake the board itself, not its frame: the frame holds fixed-position controls
  // (player cards, phase banner) that a transform there would knock out of place.
  const shell = boardGrid;
  if (!shell || prefersReducedMotion()) return;
  const amp = 6 * strength;
  shell.animate([
    { transform: 'translate(0, 0)' },
    { transform: `translate(${amp}px, ${-amp * 0.6}px)` },
    { transform: `translate(${-amp * 0.8}px, ${amp * 0.5}px)` },
    { transform: `translate(${amp * 0.5}px, ${amp * 0.4}px)` },
    { transform: `translate(${-amp * 0.3}px, ${-amp * 0.2}px)` },
    { transform: 'translate(0, 0)' },
  ], { duration: 420, easing: 'ease-out', composite: 'add' });
}

function spawnRamImpact(point, headingDeg, size) {
  const rad = ((headingDeg - 90) * Math.PI) / 180; // travel direction in screen space
  const dir = { x: Math.cos(rad), y: Math.sin(rad) };
  const side = { x: -dir.y, y: dir.x };

  spawnFx('fx-ram-flash', point.left, point.top, { life: 700 });
  spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
  spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { delay: 120, life: 1000 });

  // Sparks rake out sideways and forward from the point of contact.
  for (let index = 0; index < 18; index += 1) {
    const sign = index % 2 === 0 ? 1 : -1;
    const spread = Math.random();
    const vx = side.x * sign * (0.6 + spread) + dir.x * (0.2 + Math.random() * 0.6);
    const vy = side.y * sign * (0.6 + spread) + dir.y * (0.2 + Math.random() * 0.6);
    const distance = size * (0.35 + Math.random() * 0.55);
    const length = Math.hypot(vx, vy) || 1;
    spawnFx('fx-ram-spark', point.left, point.top, {
      delay: Math.random() * 90,
      life: 700,
      vars: {
        '--dx': `${(vx / length) * distance}px`,
        '--dy': `${(vy / length) * distance}px`,
        '--a': `${(Math.atan2(vy, vx) * 180) / Math.PI}deg`,
      },
    });
  }

  // Walls of spray thrown up on both beams.
  [-1, 1].forEach((sign) => {
    for (let index = 0; index < 4; index += 1) {
      spawnFx('fx-ram-spray', point.left + side.x * sign * size * 0.08, point.top + side.y * sign * size * 0.08, {
        delay: index * 60,
        life: 1200,
        vars: {
          '--dx': `${side.x * sign * size * (0.25 + index * 0.1)}px`,
          '--dy': `${side.y * sign * size * (0.25 + index * 0.1) - size * 0.12}px`,
          '--s': `${0.7 + Math.random() * 0.5}`,
        },
      });
    }
  });
  spawnDebris(point, 12);
  spawnSmokePlume(point, 4, { spread: 0.3, delay: 150, dark: true, life: 2200 });
}

/** Pushes the camera in on the clash for the whole ram, letterboxed like the killcam. */
function ramCamera(point) {
  if (!boardGrid || killcamActive || prefersReducedMotion() || boardGrid.classList.contains('board-pinching')) return;
  const tileWidth = currentBoardTileSize || 64;
  const zoom = Math.min(2.3, Math.max(1.5, 160 / Math.max(24, tileWidth)));
  const origin = `${point.left}px ${point.top}px`;
  killcamActive = true;
  document.body.classList.add('killcam-on');
  const animation = boardGrid.animate([
    { transform: 'scale(1)', transformOrigin: origin },
    { transform: `scale(${zoom})`, transformOrigin: origin, offset: 0.16 },
    { transform: `scale(${zoom * 1.06})`, transformOrigin: origin, offset: 0.34 },
    { transform: `scale(${zoom * 1.06})`, transformOrigin: origin, offset: 0.8 },
    { transform: 'scale(1)', transformOrigin: origin },
  ], { duration: RAM_DURATION + 1500, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
  const finish = () => {
    killcamActive = false;
    document.body.classList.remove('killcam-on');
  };
  animation.addEventListener('finish', finish);
  animation.addEventListener('cancel', finish);
}

/** Knocks the (surviving) target's sprite back along the ram's line. */
function jolt(unitId, headingDeg, size) {
  const element = boardGrid?.querySelector(`[data-unit-id="${CSS.escape(unitId)}"]`);
  if (!element) return;
  const rad = ((headingDeg - 90) * Math.PI) / 180;
  const push = size * 0.14;
  element.animate([
    { translate: '0 0', rotate: '0deg' },
    { translate: `${Math.cos(rad) * push}px ${Math.sin(rad) * push}px`, rotate: '9deg', offset: 0.18 },
    { translate: `${-Math.cos(rad) * push * 0.25}px ${-Math.sin(rad) * push * 0.25}px`, rotate: '-4deg', offset: 0.5 },
    { translate: '0 0', rotate: '0deg' },
  ], { duration: 650, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
}

/**
 * Plays the ram. Returns the unit ids it takes care of, so the generic combat
 * aftermath doesn't also blow them up at the wrong moment.
 */
function playRamCinematic(previousState, nextState, ram) {
  const handled = new Set([ram.rammerId, ram.targetId, ram.escortId].filter(Boolean));
  const rammer = previousState.units.find((unit) => unit.id === ram.rammerId);
  const from = getBoardTileCenter(ram.from.row, ram.from.col);
  const to = getBoardTileCenter(ram.to.row, ram.to.col);
  if (!rammer || !from || !to || !boardGrid) return new Set();

  const size = currentBoardTileSize || 64;
  const heading = getMovementFacingDegrees(ram.from.row, ram.from.col, ram.to.row, ram.to.col);
  const at = (t) => ({ left: from.left + (to.left - from.left) * t, top: from.top + (to.top - from.top) * t });
  const windUp = at(-0.14);
  const contact = at(0.6);
  const recoil = at(0.4);

  scrollTileIntoView(ram.to.row, ram.to.col);
  ramCamera(at(0.5));

  const sprite = document.createElement('div');
  sprite.className = 'traveling-unit travel-ship ram-sprite board-overlay';
  const body = document.createElement('div');
  body.className = 'travel-body';
  body.append(createUnitIcon({ type: rammer.type, owner: rammer.owner, size: 'normal', alt: '' }));
  const bowWave = document.createElement('div');
  bowWave.className = 'ram-bow-wave';
  sprite.append(bowWave, body);
  boardGrid.append(sprite);

  const frame = (point, extra = {}) => ({
    left: `${point.left}px`,
    top: `${point.top}px`,
    transform: `translate(-50%, -50%) rotate(${heading + (extra.tilt || 0)}deg) scale(${extra.scale ?? 1})`,
    opacity: extra.opacity ?? 1,
    filter: extra.filter || 'none',
    offset: extra.offset,
  });
  const animation = sprite.animate([
    frame(from, { offset: 0 }),
    frame(windUp, { offset: 0.24, scale: 0.97 }),
    frame(contact, { offset: RAM_IMPACT_AT, scale: 1.04 }),
    frame(recoil, { offset: 0.62, tilt: -10, filter: 'brightness(0.75) sepia(0.35)' }),
    frame(recoil, { offset: 0.8, tilt: -16, scale: 0.94, filter: 'brightness(0.55) sepia(0.5)' }),
    frame(recoil, { offset: 1, tilt: -24, scale: 0.62, opacity: 0, filter: 'brightness(0.4) sepia(0.6) blur(1px)' }),
  ], { duration: RAM_DURATION, easing: 'linear', fill: 'forwards' });
  // Surge segment eases in hard so it reads as full speed at contact.
  bowWave.animate([{ opacity: 0 }, { opacity: 0, offset: 0.26 }, { opacity: 1, offset: 0.48 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }],
    { duration: RAM_DURATION, fill: 'forwards' });
  window.setTimeout(() => startWakeTrail(sprite, 'ship', RAM_DURATION * (RAM_IMPACT_AT - 0.24)), RAM_DURATION * 0.24);
  animation.addEventListener('finish', () => sprite.remove());
  animation.addEventListener('cancel', () => sprite.remove());

  window.setTimeout(() => {
    const impact = at(0.5);
    spawnRamImpact(impact, heading, size);
    shakeBoard(ram.targetSunk || ram.escortId ? 1.4 : 1);
    if (navigator.vibrate) navigator.vibrate([40, 30, 90]);

    const sunkId = ram.escortId || (ram.targetSunk ? ram.targetId : null);
    if (sunkId) {
      const sunk = previousState.units.find((unit) => unit.id === sunkId);
      if (sunk) spawnWreck(sunk, to);
      recordOilSlick(nextState, ram.to.row, ram.to.col);
      applyOilSlicks(nextState);
      if (ram.escortId) jolt(ram.targetId, heading, size);
    } else {
      jolt(ram.targetId, heading, size);
      spawnFx('fx-hit-fire', to.left, to.top, { life: 900 });
      spawnSmokePlume(to, 3 + ram.damage, { spread: 0.4, life: 2400 });
    }
  }, RAM_DURATION * RAM_IMPACT_AT);

  // The rammer, holed and burning, goes down where it stopped.
  window.setTimeout(() => {
    spawnSmokePlume(recoil, 6, { spread: 0.4, dark: true, life: 2800 });
    spawnFx('fx-oil-slick', recoil.left, recoil.top, { delay: 300, life: 2600, vars: { '--heading': `${heading}deg` } });
    spawnSinkingBubbles(recoil, size);
    recordOilSlick(nextState, ram.from.row, ram.from.col);
    applyOilSlicks(nextState);
  }, RAM_DURATION * 0.68);

  return handled;
}
