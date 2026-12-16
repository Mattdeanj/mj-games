/* Shipyard menu unit keys (renderBuildButtons in 17-selection-and-input.js).
 * The keys used to be a dim, small icon beside an uppercase name and "COST: 4", with no
 * stats (you had to open the unit guide to compare a Frigate with a Destroyer) and, when
 * greyed out, no reason. Each key now shows a brightly backed icon, the name in mixed case,
 * the cost as an amber figure, the unit's move / range / HP / attack dice from the rules, and when it
 * can't be bought, why ("Need 2 more", "Yard full"). */

// Shop values come from the base rules. The selected unit uses its live bonuses.
function buildAttackText(rule, spoken = false) {
  const dice = n => spoken ? n + (n === 1 ? ' die' : ' dice') : n + 'd';
  if (Number.isFinite(rule.waterAttackDice)) {
    return 'Water ' + dice(rule.waterAttackDice) + ' / Land ' + dice(rule.landAttackDice ?? 0);
  }
  const base = dice(rule.attackDice ?? 0);
  return rule.antiAirDice ? base + ' / Air ' + dice(rule.antiAirDice) : base;
}

function describeBuildKeyStats(rule) {
  if (!rule) return '';
  const parts = [];
  if (Number.isFinite(rule.move)) parts.push(`Move ${rule.move}`);
  if (Number.isFinite(rule.range) && rule.range > 0) parts.push(`Range ${rule.range}`);
  if (Number.isFinite(rule.hp)) parts.push(`HP ${rule.hp}`);
  parts.push('Attack ' + buildAttackText(rule,true));
  return parts.join(' · ');
}

function fillBuildUnitKey(button, unitType, { cost, bank, yardFull, ownerNumber }) {
  const label = UNIT_LABELS[unitType] || unitType;
  const rule = currentUnitRules?.[unitType];
  button.classList.add('build-unit-key');

  const iconBox = document.createElement('span');
  iconBox.className = `build-key-icon${LONG_HULL_TYPES.has(unitType) ? ' unit-card-icon-hull' : ''}`;
  iconBox.append(createUnitIcon({ type: unitType, owner: ownerNumber || 1, size: 'small', alt: '' }));

  const text = document.createElement('span');
  text.className = 'build-key-text';
  const name = document.createElement('span');
  name.className = 'build-key-name';
  name.textContent = label;
  const meta = document.createElement('span');
  meta.className = 'build-key-meta';
  const costChip = document.createElement('b');
  costChip.className = 'build-key-cost';
  costChip.textContent = String(cost);
  const short = Math.max(0, cost - (Number(bank) || 0));
  let reason = '';
  if (yardFull) reason = 'Yard full';
  else if (short > 0) reason = `Need ${short} more`;
  const numbers = document.createElement('span');
  numbers.className = 'build-key-stats';
  if (rule) {
    const core = document.createElement('span');
    core.textContent = 'HP ' + rule.hp + ' · Move ' + (rule.move ?? 0);
    const attack = document.createElement('strong');
    attack.textContent = 'ATK ' + buildAttackText(rule);
    numbers.append(core,attack);
    if (rule.range > 0) {
      const range = document.createElement('span');
      range.textContent = 'Range ' + rule.range;
      numbers.append(range);
    }
  }
  text.append(name);
  if (reason) {
    const message = document.createElement('span');
    message.className = 'build-key-reason';
    message.textContent = reason;
    meta.append(message);
    text.append(numbers);
  } else {
    meta.append(numbers);
  }
  text.append(meta);

  // The cost sits on the icon's corner, so name and stats get the key's full width.
  iconBox.append(costChip);
  button.append(iconBox, text);
  const stats = describeBuildKeyStats(rule);
  button.setAttribute('aria-label', `Build ${label}, costs ${cost}${stats ? `. ${stats}` : ''}${reason ? `. ${reason}` : ''}`);
  button.title = `${label} · cost ${cost}${stats ? ` · ${stats}` : ''}`;
}

/* The shipyard's second list (weapons, repairs and island works) used to be tall cards of
 * stencil capitals ("LOAD FLARES ON F/A-18 SUPER HORNET 1 / COST: 2 • ONE LETHAL HIT
 * BECOMES ...", 160-210 px each on a phone) that said nothing when you couldn't afford
 * them. They now share the unit keys' look: an icon with the cost on its corner, a short
 * name ("Flares"), what it goes on ("F/A-18 Super Hornet 2"), and what it does or, when
 * greyed out, why ("Need 3 more", "Already repaired this turn"). */
function fillBuildExtraKey(button, { icon, name, target = '', spokenTarget = '', effect = '', cost, bank, blockedReason = '' }) {
  button.classList.add('build-unit-key', 'build-extra-key');
  const iconBox = document.createElement('span');
  iconBox.className = 'build-key-icon';
  // A ship's picture lies on its side as on the unit keys (an upright carrier was a dark
  // sliver a few pixels wide on "Repair carrier").
  const hull = [...LONG_HULL_TYPES].find((type) => icon?.classList?.contains(`unit-type-${type}`));
  if (hull) iconBox.classList.add('unit-card-icon-hull');
  iconBox.append(icon);
  const costChip = document.createElement('b');
  costChip.className = 'build-key-cost';
  costChip.textContent = String(cost);
  iconBox.append(costChip);

  const text = document.createElement('span');
  text.className = 'build-key-text';
  const nameEl = document.createElement('span');
  nameEl.className = 'build-key-name';
  nameEl.textContent = name;
  text.append(nameEl);
  if (target) {
    const targetEl = document.createElement('span');
    targetEl.className = 'build-key-target';
    targetEl.textContent = target;
    text.append(targetEl);
  }
  const short = Math.max(0, cost - (Number(bank) || 0));
  const reason = blockedReason || (short > 0 ? `Need ${short} more` : '');
  if (reason || effect) {
    const meta = document.createElement('span');
    meta.className = 'build-key-meta';
    const detail = document.createElement('span');
    detail.className = reason ? 'build-key-reason' : 'build-key-stats';
    detail.textContent = reason || effect;
    meta.append(detail);
    text.append(meta);
  }
  button.append(iconBox, text);
  const spoken = [`${name}${(spokenTarget || target) ? ` for ${spokenTarget || target}` : ''}, costs ${cost}`, effect, reason].filter(Boolean).join('. ');
  button.setAttribute('aria-label', spoken);
  button.title = [`${name}${target ? ` · ${target}` : ''} · cost ${cost}`, effect].filter(Boolean).join(' · ');
}

/** A heading inside the shipyard's lists (Infantry, Weapons and repairs, Structures...). */
function createBuildGroupHeading(label) {
  const heading = document.createElement('div');
  heading.className = 'build-group-heading';
  heading.setAttribute('role', 'heading');
  heading.setAttribute('aria-level', '3');
  heading.textContent = label;
  return heading;
}

/* The upgrades list sits under all eighteen unit keys, ~1600 px down the shipyard menu on a
 * phone, so loading flares meant a long blind scroll. A key in the menu's header jumps
 * there ("Upgrades 6") and back ("Units") whenever the menu scrolls and has upgrades. */
function getBuildUpgradesOffset(body) {
  const label = document.getElementById('build-structure-label');
  if (!label) return 0;
  return Math.max(0, Math.round(label.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop));
}

function isBuildMenuAtUpgrades(body) {
  const offset = getBuildUpgradesOffset(body);
  return body.scrollTop >= offset - 12 || body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
}

function syncBuildPanelJump() {
  const jump = document.getElementById('build-panel-jump');
  const body = document.getElementById('build-panel-body');
  if (!jump || !body) return;
  const upgrades = buildStructureList ? buildStructureList.querySelectorAll('button.build-unit-key').length : 0;
  const show = upgrades > 0 && isBuildPanelShown() && !buildPanelCollapsed && body.scrollHeight > body.clientHeight + 4;
  jump.classList.toggle('hidden', !show);
  if (!show) return;
  const back = isBuildMenuAtUpgrades(body);
  const text = back ? 'Units' : `Upgrades ${upgrades}`;
  if (jump.textContent !== text) jump.textContent = text;
  jump.setAttribute('aria-label', back ? 'Back to the units' : `Jump to upgrades and structures, ${upgrades}`);
}

document.getElementById('build-panel-jump')?.addEventListener('click', () => {
  const body = document.getElementById('build-panel-body');
  if (!body) return;
  const top = isBuildMenuAtUpgrades(body) ? 0 : getBuildUpgradesOffset(body);
  const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  body.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  // A smooth scroll ends a moment later; the scroll listener relabels the key as it goes.
  if (!smooth) syncBuildPanelJump();
});
document.getElementById('build-panel-body')?.addEventListener('scroll', () => syncBuildPanelJump(), { passive: true });
