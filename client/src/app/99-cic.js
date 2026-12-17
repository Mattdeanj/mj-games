// Combat Information Center. Only alter presentation, after the existing visibility checks.
(() => {
  const atlas = withBasePath('/client/assets/cic/atlas.webp');
  const font = withBasePath('/client/assets/cic/titles.woff2');
  document.documentElement.style.setProperty('--cic-art', 'url("' + atlas + '")');
  if (window.FontFace) {
    const face = new FontFace('Fleet', 'url("' + font + '")', { weight: '700', display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => {});
  }

  // Render each pilot from its own transparent layer. Keep the existing fleet SVGs
  // as fallback until decoding succeeds. The game owns orientation and visibility.
  const pilotArt = {
    destroyer: withBasePath('/client/assets/cic/pilot/destroyer.webp'),
    carrier: withBasePath('/client/assets/cic/pilot/carrier.webp'),
    amphibious: withBasePath('/client/assets/cic/series02/amphibious.webp'),
    submarine: withBasePath('/client/assets/cic/series02/submarine.webp'),
    helicopter: withBasePath('/client/assets/cic/series02/helicopter.webp'),
    marine_raider: withBasePath('/client/assets/cic/series02/marine_raider.webp'),
    second: withBasePath('/client/assets/cic/series02/cards.webp'),
    cruiser: withBasePath('/client/assets/cic/series03/cruiser.webp'),
    frigate: withBasePath('/client/assets/cic/series03/frigate.webp'),
    f35: withBasePath('/client/assets/cic/series03/f35.webp'),
    seal: withBasePath('/client/assets/cic/series03/seal.webp'),
    third: withBasePath('/client/assets/cic/series03/cards.webp'),
    battleship: withBasePath('/client/assets/cic/series04/battleship.webp'),
    swcc: withBasePath('/client/assets/cic/series04/swcc.webp'),
    f22: withBasePath('/client/assets/cic/series04/f22.webp'),
    drone: withBasePath('/client/assets/cic/series04/drone.webp'),
    fourth: withBasePath('/client/assets/cic/series04/cards.webp'),
    stealth_bomber: withBasePath('/client/assets/cic/series05/stealth_bomber.webp'),
    pirate: withBasePath('/client/assets/cic/series05/pirate.webp'),
    tower: withBasePath('/client/assets/cic/series05/tower.webp'),
    dock: withBasePath('/client/assets/cic/series05/dock.webp'),
    fifth: withBasePath('/client/assets/cic/series05/cards.webp'),
    admiral: withBasePath('/client/assets/cic/series06/admiral.webp'),
    flag_bridge: withBasePath('/client/assets/cic/series06/flag_bridge.webp'),
    iceberg: withBasePath('/client/assets/cic/series06/iceberg.webp'),
    mine: withBasePath('/client/assets/cic/series06/mine.webp'),
    sixth: withBasePath('/client/assets/cic/series06/cards.webp'),
    plane: withBasePath('/client/assets/cic/pilot/plane.webp'),
    marine: withBasePath('/client/assets/cic/pilot/marine.webp'),
    cards: withBasePath('/client/assets/cic/pilot/cards.webp'),
  };
  installCombatArt(pilotArt);
  for (const [key,path] of Object.entries(pilotArt)) {
    const image = new Image();
    image.onload = () => document.documentElement.style.setProperty('--pilot-' + key, 'url("' + path + '")');
    image.src = path;
  }

  // The guide, store and status badges use different icon builders.
  function markUpgrade(element, path) {
    if (path === ADMIRAL_ICON_PATH) element.classList.add('cic-admiral');
    if (path === SPECIAL_WEAPON_ICON_PATHS.mine) element.classList.add('cic-mine');
    return element;
  }
  const referenceIcon = createWeaponReferenceIcon;
  createWeaponReferenceIcon = (path, ...args) => markUpgrade(referenceIcon(path, ...args), path);
  const upgradeIcon = createSpecialWeaponButtonIcon;
  createSpecialWeaponButtonIcon = (path, ...args) => markUpgrade(upgradeIcon(path, ...args), path);

  // These two pieces have no shop key of their own.
  const baseReference = renderUnitReference;
  renderUnitReference = function () {
    baseReference();
    if (!currentUnitRules || !unitReferenceList || unitReferenceList.querySelector('.cic-specials')) return;
    const group = document.createElement('section');
    group.className = 'unit-reference-group cic-specials';
    group.innerHTML = '<h3 class="unit-reference-group-title">Flagships &amp; terrain</h3>';
    for (const [type, subtitle, description] of [
      ['flag_bridge', 'Included with the Admiral', '1 HP · Moves with the flagship. Losing the bridge also removes the Admiral.'],
      ['iceberg', 'Arctic Pass', 'Drifts one square when there is room. Blocks movement and lines of fire.'],
    ]) {
      if (!currentUnitRules[type]) continue;
      const card = document.createElement('div');
      card.className = 'unit-reference-card';
      card.dataset.portrait = type;
      card.innerHTML = '<div class="unit-reference-top"><div class="unit-reference-title"><strong role="heading" aria-level="4"></strong><span></span></div></div><div class="unit-reference-special"><span></span></div>';
      card.querySelector('strong').textContent = UNIT_LABELS[type];
      card.querySelector('.unit-reference-title span').textContent = subtitle;
      card.querySelector('.unit-reference-special span').textContent = description;
      const icon = createCardUnitIcon(type, 1, '');
      icon.classList.add('unit-reference-icon');
      card.firstChild.prepend(icon);
      group.append(card);
    }
    unitReferenceList.append(group);
  };

  // Use the existing territory paths, hit targets, ownership marks and overlay cache.
  const baseMap = buildWorldMapOverlay;
  buildWorldMapOverlay = function (state) {
    const svg = baseMap(state);
    const map = WorldMap.getAtlasForState(state);
    if (map.id !== 'isles') return svg;
    svg.classList.add('cic-isles');
    // Bake the high-poly scene once, keeping pieces, zones, names and hit tests live.
    // The original map stays visible if the artwork isn't in the offline cache yet.
    const ownership = svg.querySelector('.wm-ownership');
    const relief = createSvgElement('image', {
      width: map.gridSize, height: map.gridSize, preserveAspectRatio: 'none',
      'pointer-events': 'none', 'aria-hidden': 'true',
    });
    const details = createSvgElement('g', { 'pointer-events':'none' });
    const cells = new Map();
    for (const island of state.islands) {
      if (!island.territoryId) continue;
      const area = WorldMap.getTerritoryArt(island.territoryId);
      for (const {row,col} of area?.cells || []) cells.set(row * map.gridSize + col, island.territoryId);
    }
    // Only draw shared borders. A line around every tile would flatten the cliff edges.
    let seams = '';
    for (const [index,id] of cells) {
      const x = index % map.gridSize;
      const y = Math.floor(index / map.gridSize);
      const right = cells.get(index+1), below = cells.get(index+map.gridSize);
      if (right && right !== id) seams += 'M'+(x+1)+' '+y+'v1';
      if (below && below !== id) seams += 'M'+x+' '+(y+1)+'h1';
    }
    details.append(createSvgElement('path', {d:seams, stroke:'#121e1d', 'stroke-width':.042, opacity:.9}));
    const beacon = createSvgElement('g', {class:'cic-beacon',transform:'translate(5.50 3.11)'});
    beacon.append(createSvgElement('circle', {r:.095,fill:'#ffb740',opacity:.65}));
    details.append(beacon);
    relief.addEventListener('load', () => {
      svg.classList.add('cic-relief');
      ownership.before(details);
      for (const label of svg.querySelectorAll('.wm-name')) {
        if (label.textContent === 'EASTREACH') label.setAttribute('transform', 'translate(-.33 -.18)');
        if (label.textContent === 'WESTREACH') label.setAttribute('transform', 'translate(.33 .18)');
        if (label.textContent !== 'THECITADEL') continue;
        label.classList.add('cic-fort-name');
        label.setAttribute('y','5.074');
        label.lastElementChild.setAttribute('dy','.3');
      }
    }, {once:true});
    ownership.before(relief);
    relief.setAttribute('href',withBasePath('/client/assets/cic/three-isles.webp'));
    return svg;
  };

  // A land counter may represent several troop types. Decorate only visible,
  // single-type infantry groups on the pilot board. Keep the original button and count.
  const baseArmies = renderArmyTokens;
  renderArmyTokens = function (state, tile, row, col, units, viewers, model) {
    baseArmies(state, tile, row, col, units, viewers, model);
    if (!units.length || !tile.querySelector('.army-token') || WorldMap.getAtlasForState(state).id !== 'isles') return;
    const tokens = tile.querySelectorAll('.army-token');
    const shared = tokens.length > 1 || Boolean(tile.querySelector('.unit-chip, .unit-chip-mini, .tile-structure-chip'));
    for (const button of tokens) {
      const troops = units.filter(u => WorldMap.isTroopOnLand(u,state) &&
        isUnitVisibleToPlayers(state,u,viewers) && button.classList.contains(getTeamClass(u.owner)));
      const kind = troops[0]?.type;
      if (!['marine', 'marine_raider', 'seal'].includes(kind) || !troops.every(u => u.type === kind)) continue;
      if (kind === 'marine_raider') button.classList.add('cic-raiders');
      if (kind === 'seal') button.classList.add('cic-seals');
      const count = document.createElement('span');
      count.textContent = button.textContent;
      button.replaceChildren(count);
      button.classList.add('cic-squad');
      if (shared) button.classList.add('cic-shared');
    }
  };

  const baseSheet = renderUnitSheet;
  renderUnitSheet = function (state) {
    baseSheet(state);
    if (!state || !unitSheetSummary) return;
    const subject = getUnitSheetSubject(state);
    unitSheetSummary.classList.toggle('cic-destroyer',subject?.kind === 'selected' && subject.unit.type === 'destroyer');
    const portrait = subject?.kind === 'selected' ? subject.unit.type : null;
    if (portrait && Object.hasOwn(pilotArt,portrait)) unitSheetSummary.dataset.portrait = portrait;
    else delete unitSheetSummary.dataset.portrait;
    const stats = unitSheetSummary.querySelector('.sheet-stats');
    if (unitSheetSummary.dataset.portrait && stats && !stats.querySelector('.deck-hp')) {
      const unit = subject.unit;
      const stamp = document.createElement('div');
      stamp.className = 'deck-stamp';
      stamp.textContent = ['Turn ' + state.turn, getTeamName(unit.owner), formatBoardCoordinateLabel(unit.row,unit.col)].join('   /   ');
      unitSheetSummary.querySelector('.sheet-name').prepend(stamp);
      const hp = unit.hp + '/' + (unit.maxHp || unit.hp);
      stats.insertAdjacentHTML('afterbegin',renderUnitSheetStat('HP',hp,'deck-hp'));
      const cost = getUnitRule(unit).cost;
      stats.insertAdjacentHTML('beforeend',renderUnitSheetStat('Cost',Number.isFinite(cost) ? cost : '—','deck-cost'));
    }
    const empty = unitSheetSummary.querySelector('.sheet-empty');
    if (!empty || !state.islands?.some(island => island.continent === 'isles-crown') || state.winner || state.phase !== 'action' || !canInteract(state)) return;
    const count = getReadyUnits(state).length;
    if (!count) return;
    const label = document.createElement('div');
    label.className = 'cic-fleet';
    const title = document.createElement('strong');
    title.textContent = getTeamName(state.activePlayer) + ' fleet';
    const ready = document.createElement('span');
    ready.textContent = count + ' ready';
    label.append(title,ready);
    empty.prepend(label);
    const hint = empty.querySelector('.sheet-empty-long');
    if (hint) hint.textContent = 'Tap a piece or choose Next ready';
  };

  const baseConsole = renderCommandConsole;
  renderCommandConsole = function (unit, options, state) {
    baseConsole(unit, options, state);
    if (!unit || !state || !captureActionList) return;
    const radar = captureActionList.querySelector('.cmd-group-radar h4');
    const pattern = captureActionList.querySelector('.cmd-group-pattern h4');
    if (radar) {
      radar.firstChild.nodeValue = 'Radar ';
      const lock = radar.querySelector('.cmd-lock');
      if (lock && pattern) {
        lock.title = lock.textContent;
        lock.setAttribute('aria-label',lock.title);
        lock.textContent = 'Locked';
      }
      if (pattern) pattern.firstChild.nodeValue = 'Fire pattern ';
      const indicator = captureActionList.querySelector('.wpn-row:last-child');
      if (indicator?.querySelector('b')?.textContent === 'Radar') indicator.classList.add('deck-radar');
    }
    if (unit.type !== 'destroyer') return;
    const header = captureActionList.querySelector('.cmd-head');
    if (!header) return;
    const phase = document.createElement('span');
    phase.className = 'cic-command-phase';
    phase.textContent = getTeamName(state.activePlayer) + ' fleet / ' + state.phase + ' phase / Turn ' + state.turn;
    header.prepend(phase);
  };

  const basePhase = renderPhaseBanner;
  renderPhaseBanner = function (state) {
    basePhase(state);
    if (!state) return;
    const home = state.phase === 'action' && canInteract(state) && !state.winner;
    const seat = home ? String(state.activePlayer) : '';
    if (boardGrid.dataset.cicSeat !== seat) boardGrid.dataset.cicSeat = seat;
  };
})();

// The catalog is a view of the live build keys. The original build handler
// remains the only path to a purchase, including placement and capacity checks.
(() => {
  const portrait = matchMedia('(max-width:720px) and (orientation:portrait)');
  const panel = buildUnitsPanel;
  const body = document.getElementById('build-panel-body');
  const tabs = document.createElement('div');
  tabs.className = 'yard-tabs';
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','Unit category');
  const status = document.createElement('small');
  status.className = 'yard-status';
  panel.querySelector('.build-panel-title').prepend(status);
  const order = document.createElement('div');
  order.className = 'yard-order';
  order.innerHTML = '<div aria-live="polite"><strong></strong><small></small></div><button type="button">Build</button>';
  body.before(tabs);
  body.after(order);
  const confirm = order.querySelector('button');
  const fill = fillBuildUnitKey;
  fillBuildUnitKey = function (button,type,options) {
    fill(...arguments);
    button.dataset.portrait = type;
    button.dataset.category = getBuildMenuGroup(type).label;
  };
  let category, selection, phase;
  const keys = () => Array.from(buildUnitList.querySelectorAll('.build-unit-key'));
  function choose(button) {
    selection = button?.dataset.portrait;
    for (const key of keys()) key.setAttribute('aria-pressed',String(key === button));
    const cost = Number(button?.dataset.sortCost);
    const bank = currentGameState.players[localPlayerNumber].bank;
    order.querySelector('strong').textContent = button?.dataset.sortLabel || 'Select a unit';
    order.querySelector('small').textContent = button?.disabled
      ? button.querySelector('.build-key-reason')?.textContent || 'Unavailable'
      : button ? (bank-cost) + ' materials after purchase' : '';
    order.querySelector('img')?.remove();
    const icon = button?.querySelector('img')?.cloneNode();
    if (icon) {
      icon.alt = '';
      order.prepend(icon);
    }
    confirm.disabled = !button || button.disabled;
    confirm.textContent = button ? 'Build  ⬡ ' + cost : 'Build';
  }
  function filter(reset) {
    const shown = [];
    for (const key of keys()) {
      const match = key.dataset.category === category;
      key.classList.toggle('yard-away',!match);
      if (match) shown.push(key);
    }
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.textContent === category));
    choose(shown.find(key=>key.dataset.portrait===selection) || shown.find(key=>!key.disabled) || shown[0]);
    if (reset) body.scrollTop = 0;
    syncBuildPanelJump();
  }
  for (const name of ['Ships','Aircraft','Infantry']) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = name;
    tab.onclick = () => { category = name; filter(true); };
    tabs.append(tab);
  }
  buildUnitList.addEventListener('click',event=>{
    const key = event.target.closest('.build-unit-key');
    if (!key || !portrait.matches || key.disabled) return;
    event.stopPropagation();
    choose(key);
  },true);
  confirm.onclick = () => {
    const key = keys().find(el=>el.dataset.portrait===selection && el.dataset.category===category);
    if (!key || key.disabled || !portrait.matches || !isBuildPanelOpen()) return;
    buildUnit(selection);
  };
  const render = renderBuildButtons;
  renderBuildButtons = function (state) {
    render(state);
    if (state.phase !== 'build') phase = null;
    if (!portrait.matches || panel.classList.contains('hidden')) return;
    const anchor = getBuildAnchorForPlayer(localPlayerNumber);
    const count = anchor ? countFriendlyShipsAtShipyard(state,localPlayerNumber,anchor.row,anchor.col) : 0;
    status.textContent = getTeamName(localPlayerNumber) + ' fleet   /   ' + count + ' of 3 berths filled';
    const fresh = phase !== buildPanelPhaseKey;
    if (fresh || !category) {
      phase = buildPanelPhaseKey;
      category = 'Ships';
      selection = null;
    }
    filter(fresh);
  };

  portrait.addEventListener('change',()=>{
    if (currentGameState?.phase === 'build') renderBuildButtons(currentGameState);
  });

  // The game resolves the track and validates visibility before populating
  // this card. The backdrop only appears on the standard targeting header.
  const preview = showCombatPreview;
  showCombatPreview = function (target,options) {
    const result = preview(...arguments);
    const head = combatPreviewCard.querySelector('.cp-head:has(.cp-track)');
    if (head && target?.type) {
      head.dataset.portrait = target.type;
      const arrow = head.querySelector('.cp-arrow');
      if (arrow && !head.querySelector('br')) {
        const line = document.createElement('br');
        line.className = 'track-break';
        arrow.before(line);
      }
    }
    return result;
  };
  const rolls = renderDiceRow;
  renderDiceRow = function (results,offset) {
    const hits = results.filter(Boolean).length;
    return '<span class="visually-hidden">' + hits + (hits === 1 ? ' hit from ' : ' hits from ') +
      results.length + (results.length === 1 ? ' die' : ' dice') + '</span>' + rolls(results,offset);
  };
})();
