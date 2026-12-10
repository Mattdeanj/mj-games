/* Shipyard menu unit keys (renderBuildButtons in 17-selection-and-input.js).
 * The keys used to be a dim, small icon beside an uppercase name and "COST: 4", with no
 * stats (you had to open the unit guide to compare a Frigate with a Destroyer) and, when
 * greyed out, no reason. Each key now shows a brightly backed icon, the name in mixed case,
 * the cost as an amber figure, the unit's move / range / HP from the rules, and when it
 * can't be bought, why ("Need 2 more", "Yard full"). */

function describeBuildKeyStats(rule) {
  if (!rule) return '';
  const parts = [];
  if (Number.isFinite(rule.move)) parts.push(`Move ${rule.move}`);
  if (Number.isFinite(rule.range) && rule.range > 0) parts.push(`Range ${rule.range}`);
  if (Number.isFinite(rule.hp)) parts.push(`HP ${rule.hp}`);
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
  const detail = document.createElement('span');
  detail.className = reason ? 'build-key-reason' : 'build-key-stats';
  detail.textContent = reason || describeBuildKeyStats(rule);
  meta.append(detail);
  text.append(name, meta);

  // The cost sits on the icon's corner, so name and stats get the key's full width.
  iconBox.append(costChip);
  button.append(iconBox, text);
  const stats = describeBuildKeyStats(rule);
  button.setAttribute('aria-label', `Build ${label}, costs ${cost}${stats ? `. ${stats}` : ''}${reason ? `. ${reason}` : ''}`);
  button.title = `${label} · cost ${cost}${stats ? ` · ${stats}` : ''}`;
}
