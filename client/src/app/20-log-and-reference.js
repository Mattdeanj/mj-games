function renderLog(state) {
  const entries = formattedLogEntries.length > 0 ? formattedLogEntries : formatLogEntries(state.log);

  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'The log is quiet. Moves, shots, builds and captures are recorded here as the battle unfolds.';
    logList.replaceChildren(empty);
    return;
  }

  const items = entries.map((entry) => {
    const item = document.createElement('li');
    item.textContent = entry;
    return item;
  });

  logList.replaceChildren(...items);
}

function getRemainingGauntletEnemyUnitCount(state) {
  if (!isGauntletMode(state)) {
    return 0;
  }
  const enemyPlayers = new Set(state.gauntletEnemyPlayers || []);
  return state.units.filter(
    (unit) =>
      enemyPlayers.has(unit.owner) &&
      unit.hp > 0 &&
      !['flag_bridge', 'dock', 'tower', 'mine', 'iceberg'].includes(unit.type),
  ).length;
}

/** A wave enemy's units still on the board (its player card's number), or null for any other fleet. */
function getWaveEnemyCardCount(state, playerNumber) {
  if (!isGauntletMode(state) || !(state.gauntletEnemyPlayers || []).includes(playerNumber)) return null;
  return state.units.filter(
    (unit) =>
      unit.owner === playerNumber &&
      unit.hp > 0 &&
      !['flag_bridge', 'dock', 'tower', 'mine', 'iceberg'].includes(unit.type),
  ).length;
}

function formatUnitRange(unitType, rule) {
  if (unitType === 'amphibious') {
    const waterRange = rule.waterAttackRange ?? 0;
    const landRange = rule.landAttackRange ?? 0;
    return `W${waterRange} / L${landRange}`;
  }

  return `${rule.range ?? 0}`;
}

function formatUnitAttack(unitType, rule) {
  if (unitType === 'amphibious') {
    const waterAttack = rule.waterAttackDice ?? 0;
    const landAttack = rule.landAttackDice ?? 0;
    return `W${waterAttack} / L${landAttack}`;
  }

  if (unitType === 'battleship') {
    return `${rule.attackDice ?? 0}*`;
  }

  if (rule.antiAirDice) {
    return `${rule.attackDice ?? 0} / Air ${rule.antiAirDice}`;
  }

  return `${rule.attackDice ?? 0}`;
}

function formatBoardCoordinateLabel(row, col) {
  let rowNumber = row + 1;
  let rowLabel = '';

  while (rowNumber > 0) {
    const remainder = (rowNumber - 1) % 26;
    rowLabel = `${String.fromCharCode(65 + remainder)}${rowLabel}`;
    rowNumber = Math.floor((rowNumber - 1) / 26);
  }

  return `${rowLabel}${col + 1}`;
}

function getUnitSpecialRuleText(unitType, rule) {
  const specialRules = [];
  const specialWeapon = NavalExtras.SPECIAL_WEAPONS[unitType];
  if (specialWeapon) {
    specialRules.push(`Special weapon, ${specialWeapon.label}: ${specialWeapon.summary} Comes loaded; reload at the shipyard for ${specialWeapon.reloadCost}.`);
  }

  if (unitType === 'carrier') {
    specialRules.push('Comes from the shipyard with three F/A-18 Super Hornets aboard.');
    specialRules.push(`Carries up to ${rule.aircraftCapacity ?? 0} F-18s, F-35s, or helicopters, plus 1 Marine Squad or 1 SEAL Team.`);
    specialRules.push('Can take an Admiral at the shipyard for stronger flagship support. See the Special Weapons tab for the full flagship rules.');
  }

  if (unitType === 'battleship') {
    specialRules.push('Heavy ship that carries up to 2 helicopters, 1 Marine Squad, 1 SEAL Team, and all special weapons.');
    specialRules.push('Built already loaded with 2 Tomahawk missiles, and it is the only ship that can hold 2 at once.');
    specialRules.push('Can also take an Admiral at the shipyard for stronger flagship support, convoy attack bonuses, and longer-range helicopter support.');
    specialRules.push('Its main battery is a railgun: magnetically fired slugs, too fast to intercept, cheap enough to be its everyday weapon.');
    specialRules.push('Before attacking, choose Unit Target, Vertical Target, Horizontal Target, or Convoy Target to decide how its 3 railgun dice spread across enemy targets.');
  }

  if (unitType === 'swcc') {
    specialRules.push('Built as 3 separate fast stealth boats from a single purchase, and each boat moves and fights on its own or in convoys.');
    specialRules.push('Can split move around its attack, is only targetable from adjacent tiles, cannot be counterattacked, and can carry exactly 1 infantry unit total.');
    specialRules.push('Carries no radar, so it has no active/silent switch and always fights at its own range.');
    specialRules.push('Embarked infantry auto-loads whenever it shares a tile with the boat, and the same stealth protection effectively applies while embarked because transported infantry cannot be targeted separately.');
    specialRules.push('It is the one exception to the usual SEAL convoy rule, so an SWCC boat carrying a SEAL Team can still move in a convoy.');
  }

  if (unitType === 'destroyer') {
    specialRules.push('Comes off the ways with one Tomahawk loaded; reload more at the shipyard.');
    specialRules.push('Can convoy with friendly ships, transport one SEAL Team or one Marine Squad, land one helicopter, support helicopters within range, and absorbs incoming hits first for friendly units on its tile, one at a time, until it sinks; hits it can no longer take go through to the ship it was guarding.');
    specialRules.push('Can buy one-use torpedoes, Tomahawk missiles, and mines at the shipyard. See the Special Weapons tab for their full rules.');
  }

  if (unitType === 'cruiser') {
    specialRules.push('Radar sees enemy aircraft within 2 squares, stealth aircraft included: your side can target them from range, and they take return fire like any other unit.');
    specialRules.push('Before an enemy aircraft strikes from within 2 squares, the cruiser fires at it first (50% to hit), every time, all turn long. A plane shot down never delivers its strike.');
    specialRules.push('Rolls 2 dice against aircraft and 1 against ships, cannot attack submarines, and carries 1 Marine Squad and 1 SEAL Team.');
  }

  if (unitType === 'frigate') {
    specialRules.push('Comes off the ways with one mine loaded; reload more at the shipyard.');
    specialRules.push('Carries 1 Marine Squad and 1 SEAL Team, and can buy one-use torpedoes, Tomahawk missiles, and mines at the shipyard.');
    specialRules.push('Any friendly unit on its tile, including the frigate itself, gets +1 attack range and much more accurate counterattacks while the frigate survives there.');
  }

  if (unitType === 'submarine') {
    specialRules.push('Only adjacent enemies can target it, cannot attack aircraft, and can carry 1 Marine Squad or 1 SEAL Team.');
    specialRules.push('Comes off the ways with one torpedo already loaded; reload more at the shipyard.');
    specialRules.push('Can submerge or resurface instead of using its normal attack for the turn. While submerged, the hull disappears from the tile, it cannot be targeted by normal attacks, and it cannot make normal attacks of its own.');
    specialRules.push('Torpedoes are the exception: submerged submarines can still fire torpedoes on later turns, and other ships can still hit them with torpedoes.');
    specialRules.push('Can buy one-use torpedoes, Tomahawk missiles, and mines at the shipyard. See the Special Weapons tab for their full rules.');
  }

  if (unitType === 'amphibious') {
    specialRules.push('Comes from the shipyard with an MH-60R Seahawk and three Marine squads aboard.');
    specialRules.push('Captures islands, hits land harder than water, and carries up to 2 helicopters, 1 SEAL Team, and 3 Marine Squads.');
  }

  if (unitType === 'marine') {
    specialRules.push('Can move and fight on land, can step through or remain on water only while that water tile touches land, can ride friendly transports, can attack while embarked, and is lost at sea if stranded in open water.');
  }

  if (unitType === 'marine_raider') {
    specialRules.push('Rapid assault infantry bought during build and dropped directly onto any land or coastal water tile outside enemy shipyard approach lanes.');
    specialRules.push('Cannot drop onto enemy-occupied tiles, can act immediately after deployment, and follows the same coastal-water survival rule as Marine Squads.');
  }

  if (unitType === 'plane') {
    specialRules.push('Can split move around its attack and must stay within support range (4 squares) of a carrier or shipyard — or, on the world map, of any territory you hold.');
  }

  if (unitType === 'drone') {
    specialRules.push('Unarmed surveillance aircraft that works independently like the B-2 and does not dock on carriers.');
    specialRules.push('Enemy stealth units within 2 tiles lose their normal stealth for your team, and submerged submarines within 2 tiles can be attacked from adjacent range.');
    specialRules.push('In fog, it reveals enemies out to 2 tiles away instead of only adjacent tiles.');
  }

  if (unitType === 'f35') {
    specialRules.push('Can split move around its attack, must stay within support range of a carrier or shipyard (or, on the world map, a territory you hold), attacks from 2 tiles away, is only targetable from adjacent tiles, and cannot be counterattacked.');
  }

  if (unitType === 'f22') {
    specialRules.push('Air superiority fighter: 1 attack die against ships and land, 2 against aircraft. Attacks from 2 tiles away, is only targetable from adjacent tiles, and cannot be counterattacked.');
    specialRules.push('Starts without flares (load them at the shipyard) and has no special weapon. Fires back (1 die) only at aircraft. Like the stealth bomber, it ignores the aircraft support-range limit and does not fly from carriers.');
    specialRules.push('Combat air patrol: before an enemy aircraft strikes the F-22\'s square or a square next to it, the F-22 fires on it first (50% to hit), every time, stealth or not. Stand-off weapons (Harpoon, JASSM) fly past.');
  }

  if (unitType === 'helicopter') {
    specialRules.push('Can split move around its attack, must stay within support range of a carrier, destroyer, or amphibious ship (or, on the world map, a territory you hold), can land on those ships, and can carry one Marine Squad.');
  }

  if (unitType === 'stealth_bomber') {
    specialRules.push('Ignores the normal aircraft support-range limit, is only targetable from adjacent tiles, cannot attack aircraft, and cannot be counterattacked.');
    specialRules.push('Attacks only once per turn, but rolls 3 dice split across the whole target convoy tile: 3 on one ship, 2 and 1 across two ships, or 1 each across three ships.');
    specialRules.push('Comes with one set of flares loaded; reload more at the shipyard.');
  }

  if (unitType === 'pirate') {
    specialRules.push('Neutral raider used only in Pirate Killer. It appears at turn start, hunts the nearest player unit, and awards points when destroyed.');
  }

  if (unitType === 'seal') {
    specialRules.push('Can move on water or land, can attack while embarked on a friendly transport, cannot be counterattacked, is only targetable from adjacent tiles, and can still capture enemy destroyers, amphibious ships, or islands with its special action.');
  }

  if (unitType === 'tower') {
    specialRules.push('Protects its harbor from direct attack and cannot counterattack.');
  }

  if (unitType === 'dock') {
    specialRules.push('Controls an island, enables its income, and must be destroyed before the island resets.');
  }

  if (specialRules.length === 0) {
    if (rule.isAircraft) {
      specialRules.push('Aircraft unit.');
    } else if (rule.isStructure) {
      specialRules.push('Structure unit.');
    } else {
      specialRules.push('Surface combat unit.');
    }
  }

  return specialRules.join(' ');
}

function setReferenceTab(tab) {
  activeReferenceTab = tab === 'weapons' ? 'weapons' : 'units';
  const showingUnits = activeReferenceTab === 'units';
  unitReferenceTabButton?.classList.toggle('active', showingUnits);
  weaponReferenceTabButton?.classList.toggle('active', !showingUnits);
  unitReferenceTabButton?.setAttribute('aria-selected', showingUnits ? 'true' : 'false');
  weaponReferenceTabButton?.setAttribute('aria-selected', showingUnits ? 'false' : 'true');
  unitReferenceTabPanel?.classList.toggle('hidden', !showingUnits);
  weaponReferenceTabPanel?.classList.toggle('hidden', showingUnits);
}

function createWeaponReferenceIcon(src, fallbackText, alt) {
  const wrap = document.createElement('div');
  wrap.className = 'weapon-reference-icon';

  if (src) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = alt;
    wrap.append(img);
    return wrap;
  }

  const fallback = document.createElement('span');
  fallback.className = 'weapon-reference-icon-fallback';
  fallback.textContent = fallbackText;
  wrap.append(fallback);
  return wrap;
}

function createSpecialWeaponButtonIcon(src, fallbackText, alt) {
  const wrap = document.createElement('div');
  wrap.className = 'weapon-reference-icon';

  if (src) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = alt;
    wrap.append(img);
    return wrap;
  }

  const fallback = document.createElement('span');
  fallback.className = 'weapon-reference-icon-fallback';
  fallback.textContent = fallbackText;
  wrap.append(fallback);
  return wrap;
}

function renderWeaponReference() {
  if (!weaponReferenceList) {
    return;
  }

  const weaponCards = [
    {
      key: 'torpedo',
      label: 'Torpedo',
      subtitle: 'Destroyer / Frigate / Submarine',
      iconPath: SPECIAL_WEAPON_ICON_PATHS.torpedo,
      fallbackText: 'T',
      stats: [
        ['Cost', '2'],
        ['Range', '2'],
        ['Damage', '2'],
      ],
      rules: [
        'Buy it at the shipyard onto a destroyer, frigate, or submarine already sitting there.',
        'Fires in any direction, diagonals included, up to 2 squares away.',
        'Only naval targets on water can be hit. Aircraft and infantry are never valid targets.',
        'Only land or an iceberg between you and the target blocks the shot. Ships in between do not.',
        'Can hit submarines from the full 2-tile range and never triggers a counterattack.',
      ],
    },
    {
      key: 'tomahawk',
      label: 'Tomahawk Missile',
      subtitle: 'Destroyer / Frigate / Submarine',
      iconPath: SPECIAL_WEAPON_ICON_PATHS.tomahawk,
      fallbackText: 'M',
      stats: [
        ['Cost', '5'],
        ['Range', '5'],
        ['Damage', '2'],
      ],
      rules: [
        'Buy it at the shipyard onto a destroyer, frigate, or submarine already sitting there.',
        'Can fly over land and water, and deals automatic damage without using attack dice.',
        'A surface ship needs its radar on to guide one; submarines fire without radar.',
        'Can hit ships, harbors, and towers, but cannot hit aircraft, submarines, or infantry.',
        'Still follows normal protection on the target tile, like destroyers absorbing damage first.',
        'Does not trigger a counterattack and is consumed after one shot.',
      ],
    },
    {
      key: 'mine',
      label: 'Mine',
      subtitle: 'Destroyer / Frigate / Submarine',
      iconPath: SPECIAL_WEAPON_ICON_PATHS.mine,
      fallbackText: 'N',
      stats: [
        ['Cost', '3'],
        ['Range', '1'],
        ['Damage', '3'],
      ],
      rules: [
        'Buy it at the shipyard onto a destroyer, frigate, or submarine already sitting there.',
        'Place it onto an adjacent water tile instead of firing it directly at a target.',
        'It stays there until a non-sub ship enters that tile, then it explodes for 3 automatic damage.',
        'Aircraft can pass over it safely, submarines ignore it completely, and diagonal movement around it still works normally.',
        'Mines cannot be attacked, disarmed, or reused once they detonate.',
      ],
    },
    {
      key: 'flare',
      label: 'Flares',
      subtitle: 'Any aircraft at the shipyard',
      iconPath: SPECIAL_WEAPON_ICON_PATHS.flare,
      fallbackText: 'F',
      stats: [
        ['Cost', '2'],
        ['Use', '1'],
        ['Effect', 'Ignore a lethal hit'],
      ],
      rules: [
        'Buy it at the shipyard onto any aircraft already sitting there.',
        'Flares are not fired manually like a torpedo or Tomahawk.',
        'If that aircraft would be destroyed by a hit, it instead ejects three flares and survives.',
        'The flares are consumed immediately after saving the aircraft once.',
        'Non-lethal hits still damage the aircraft normally.',
      ],
    },
    {
      key: 'admiral',
      label: 'Admiral',
      subtitle: 'Carrier / Battleship flagship upgrade',
      iconPath: ADMIRAL_ICON_PATH,
      fallbackText: 'A',
      stats: [
        ['Cost', '9'],
        ['Flagship Move', '+1'],
        ['Support Radius', '6'],
      ],
      rules: [
        'Buy it at the shipyard onto a Ford-class Aircraft Carrier or Trump-class Battleship already sitting there.',
        'While aboard, that flagship gets +1 movement.',
        'On a carrier, aircraft support radius increases from 4 to 6. On a battleship, helicopter support radius increases from 4 to 6.',
        'Ships that move in a convoy with the Admiral flagship gain +1 attack for that turn.',
        'An adjacent-only 1 HP Flag Bridge target appears on the flagship while the Admiral is aboard.',
        'Same-tile destroyers still intercept first, and if the Flag Bridge or flagship is destroyed, the Admiral is lost immediately.',
      ],
    },
    {
      key: 'ram',
      label: 'Ram',
      subtitle: 'Last-ditch move for a damaged ship',
      iconPath: null,
      fallbackText: 'R',
      stats: [
        ['Damage', 'Ship\'s HP left'],
        ['Range', 'Adjacent'],
        ['Per turn', '1'],
      ],
      rules: [
        'A damaged Destroyer, Amphibious Assault Ship or Battleship that has not acted can ram an enemy ship next to it.',
        'It deals damage equal to the HP it has left, then sinks.',
        'If the target is not a destroyer and an enemy destroyer shares its tile, that destroyer takes the blow and sinks instead.',
        'Submerged submarines cannot be rammed. Each player can ram once per turn.',
      ],
    },
    {
      key: 'radar',
      label: 'Radar (emissions control)',
      subtitle: 'See further, or stay hidden',
      iconPath: null,
      fallbackText: '◉',
      stats: [
        ['Active', 'Guns +1 · enemy guns +1'],
        ['Silent', 'Guns -1 · enemy guns -1'],
        ['Switch', 'Once per ship per turn'],
      ],
      rules: [
        'Every surface ship has radar except SWCC stealth boats. Submarines, aircraft and troops have none. Ships start with radar active.',
        'Active radar adds 1 to the ship\'s gun range. Silent radar takes 1 away, but never below 1.',
        'The target counts too: enemy ship guns reach 1 further against an active ship and 1 less against a silent one. Both effects add up.',
        'In fog, an active ship sees 1 square further and is spotted from 1 further away. A silent ship is only spotted from 1 closer, and always when right next to an enemy.',
        'A silent Air-Defense Cruiser has no air radar: it cannot see aircraft from range or intercept them.',
        'Each ship can switch once per turn, and the setting holds through the enemy turn. Missiles, torpedoes, aircraft and shore guns are not affected.',
      ],
    },
    {
      key: 'veteran',
      label: 'Veterans',
      subtitle: 'Experience pays off',
      iconPath: null,
      fallbackText: '★',
      stats: [
        ['3 kills', '+1 attack die'],
        ['6 kills', '+2 attack dice'],
        ['Return fire', 'Unchanged'],
      ],
      rules: [
        'Any unit that rolls attack dice earns a gold pennant at 3 kills and an ace pennant at 6.',
        'Veterans roll one extra attack die; aces roll two. Battleships fire the extra dice at their main target.',
        'Kills count toward the unit that made them; its stars show in the unit summary.',
      ],
    },
    {
      key: 'prize',
      label: 'Prize Crew',
      subtitle: 'Marines capture a crippled ship',
      iconPath: null,
      fallbackText: 'P',
      stats: [
        ['Target HP', '1'],
        ['Range', 'Adjacent'],
        ['Cost', 'The marines'],
      ],
      rules: [
        'Marines or Raiders next to an enemy ship with 1 HP left can board it, even from aboard their transport.',
        'The ship joins your fleet with 1 HP and can act from your next turn. The marine unit becomes its crew.',
        'Carriers cannot be boarded, nor can a ship sharing its tile with other units or carrying its own marines or SEALs.',
        'Anything the enemy had aboard is lost, and a carried flag is dropped where the ship lies.',
      ],
    },
  ];

  const cards = weaponCards.map((weapon) => {
    const card = document.createElement('div');
    card.className = 'unit-reference-card';

    const top = document.createElement('div');
    top.className = 'unit-reference-top';
    top.append(createWeaponReferenceIcon(weapon.iconPath, weapon.fallbackText, weapon.label));

    const titleWrap = document.createElement('div');
    titleWrap.className = 'unit-reference-title';

    const title = document.createElement('strong');
    title.textContent = weapon.label;

    const subtitle = document.createElement('span');
    subtitle.textContent = weapon.subtitle;

    titleWrap.append(title, subtitle);
    top.append(titleWrap);

    const stats = document.createElement('div');
    stats.className = 'unit-reference-stats';
    weapon.stats.forEach(([label, value]) => {
      const stat = document.createElement('div');
      stat.className = 'unit-reference-stat';

      const statLabel = document.createElement('strong');
      statLabel.textContent = label;

      const statValue = document.createElement('span');
      statValue.textContent = value;

      stat.append(statLabel, statValue);
      stats.append(stat);
    });

    const special = document.createElement('div');
    special.className = 'unit-reference-special';

    const specialTitle = document.createElement('strong');
    specialTitle.textContent = 'How To Use';

    const list = document.createElement('ul');
    list.className = 'weapon-reference-rules';
    weapon.rules.forEach((ruleText) => {
      const item = document.createElement('li');
      item.textContent = ruleText;
      list.append(item);
    });

    special.append(specialTitle, list);
    card.append(top, stats, special);
    return card;
  });

  weaponReferenceList.replaceChildren(...cards);
}

let unitReferenceRenderedFor = null;
/** "5-inch gun (ships) · ASROC torpedo (subs)": what the unit's basic attack actually is. */
function getUnitArmamentText(unitType, rule) {
  if (!rule || !((rule.attackDice || rule.waterAttackDice || rule.landAttackDice) > 0)) return '';
  const near = { row: 0, col: 1 };
  const probes = [
    ['ships', { type: 'destroyer', ...near }, {}],
    ...(rule.canAttackAir === false ? [] : [['aircraft', { type: 'plane', isAircraft: true, ...near }, {}]]),
    ['subs', { type: 'submarine', ...near }, {}],
  ];
  if (rule.landAttackDice > 0) probes.push(['ashore', { type: 'marine', ...near }, { targetOnLand: true }]);
  if (unitType === 'submarine') {
    probes[0][0] = 'within 2';
    probes.push(['beyond 2', { type: 'destroyer', row: 0, col: 5 }, {}]);
  }
  const byName = new Map();
  probes.forEach(([label, target, options]) => {
    const { name } = NavalExtras.getBasicAttackWeapon({ type: unitType, row: 0, col: 0 }, target, options);
    byName.set(name, [...(byName.get(name) || []), label]);
  });
  const named = Array.from(byName.entries());
  if (named.length === 1) return named[0][0];
  return named.map(([name, labels]) => `${name} (${labels.join(', ')})`).join(' · ');
}

function renderUnitReference() {
  if (!unitReferenceList) {
    return;
  }
  // The guide depends only on the unit rules: rebuilding ~2,000 nodes on every
  // board render was a big share of the DOM churn in busy games.
  const referenceKey = currentUnitRules ? `${Object.keys(currentUnitRules).length}|${document.body.dataset.skin || ''}` : '';
  if (currentUnitRules && unitReferenceRenderedFor?.rules === currentUnitRules && unitReferenceRenderedFor.key === referenceKey &&
    unitReferenceList.childElementCount > 0) {
    return;
  }
  unitReferenceRenderedFor = currentUnitRules ? { rules: currentUnitRules, key: referenceKey } : null;

  if (!currentUnitRules) {
    unitReferenceList.replaceChildren();
    weaponReferenceList?.replaceChildren();
    return;
  }

  const createUnitReferenceCard = (unitType) => {
      const rule = currentUnitRules[unitType];
      const card = document.createElement('div');
      card.className = 'unit-reference-card';

      const top = document.createElement('div');
      top.className = 'unit-reference-top';

      const icon = createCardUnitIcon(unitType, unitType === 'pirate' ? 3 : 1, `${UNIT_LABELS[unitType] || unitType}`);
      icon.classList.add('unit-reference-icon');

      const titleWrap = document.createElement('div');
      titleWrap.className = 'unit-reference-title';

      // A heading per unit, so VoiceOver's rotor (and screen-reader heading keys) can jump between them.
      const title = document.createElement('strong');
      title.setAttribute('role', 'heading');
      title.setAttribute('aria-level', '4');
      title.textContent = UNIT_LABELS[unitType] || unitType;

      // What kind of unit it is. Submarines and the infantry used to say "Surface unit".
      const subtitle = document.createElement('span');
      subtitle.textContent = unitType === 'amphibious'
        ? 'Water/Land split'
        : unitType === 'tower' || unitType === 'dock'
          ? 'Structure'
          : rule.isAircraft
            ? 'Aircraft'
            : unitType === 'submarine'
              ? 'Submarine'
              : ['marine', 'marine_raider', 'seal'].includes(unitType)
                ? 'Infantry'
                : 'Surface ship';

      titleWrap.append(title, subtitle);
      top.append(icon, titleWrap);

      const stats = document.createElement('div');
      stats.className = 'unit-reference-stats';

      const statEntries = [
        ['HP', String(rule.hp ?? 0)],
        ['Move', `${rule.move ?? 0}`],
        ['Range', formatUnitRange(unitType, rule)],
        ['Attack', formatUnitAttack(unitType, rule)],
        ['Cost', String(rule.cost ?? 0)],
      ];

      statEntries.forEach(([label, value]) => {
        const stat = document.createElement('div');
        stat.className = 'unit-reference-stat';

        const statLabel = document.createElement('strong');
        statLabel.textContent = label;

        const statValue = document.createElement('span');
        statValue.textContent = value;

        // Read as one line ("Move: 4"), not two stops ("Move", then "4").
        statLabel.setAttribute('aria-hidden', 'true');
        statValue.setAttribute('aria-hidden', 'true');
        const spoken = document.createElement('span');
        spoken.className = 'visually-hidden';
        spoken.textContent = `${label}: ${value}`;

        stat.append(statLabel, statValue, spoken);
        stats.append(stat);
      });

      const special = document.createElement('div');
      special.className = 'unit-reference-special';

      const specialTitle = document.createElement('strong');
      specialTitle.textContent = 'Special';

      const specialText = document.createElement('span');
      specialText.textContent = getUnitSpecialRuleText(unitType, rule);

      special.append(specialTitle, specialText);

      const armamentText = getUnitArmamentText(unitType, rule);
      if (armamentText) {
        const armament = document.createElement('div');
        armament.className = 'unit-reference-special unit-reference-armament';
        const armamentTitle = document.createElement('strong');
        armamentTitle.textContent = 'Armament';
        const armamentValue = document.createElement('span');
        armamentValue.textContent = armamentText;
        armament.append(armamentTitle, armamentValue);
        card.append(top, stats, armament, special);
      } else {
        card.append(top, stats, special);
      }
      return card;
    };

  const byCostThenName = (leftType, rightType) => {
    const leftRule = currentUnitRules[leftType];
    const rightRule = currentUnitRules[rightType];
    const leftCost = leftRule?.cost ?? Number.MAX_SAFE_INTEGER;
    const rightCost = rightRule?.cost ?? Number.MAX_SAFE_INTEGER;
    if (leftCost !== rightCost) {
      return leftCost - rightCost;
    }
    return (UNIT_LABELS[leftType] || leftType).localeCompare(UNIT_LABELS[rightType] || rightType);
  };

  const unitGroups = [
    {
      title: 'Ships',
      units: ['destroyer', 'cruiser', 'frigate', 'swcc', 'amphibious', 'carrier', 'submarine', 'battleship'],
    },
    {
      title: 'Aircraft',
      units: ['drone', 'plane', 'helicopter', 'f35', 'f22', 'stealth_bomber'],
    },
    {
      title: 'Infantry',
      units: ['marine', 'marine_raider', 'seal'],
    },
  ];

  const sections = unitGroups
    .map(({ title, units }) => {
      const availableUnits = units
        .filter((unitType) => Boolean(currentUnitRules[unitType]))
        .sort(byCostThenName);

      if (!availableUnits.length) {
        return null;
      }

      const section = document.createElement('section');
      section.className = 'unit-reference-group';

      const heading = document.createElement('h3');
      heading.className = 'unit-reference-group-title';
      heading.textContent = title;

      section.append(heading, ...availableUnits.map(createUnitReferenceCard));
      return section;
    })
    .filter(Boolean);

  unitReferenceList.replaceChildren(...sections);
  renderWeaponReference();
}

