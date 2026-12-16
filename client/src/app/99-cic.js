// Combat Information Center. Only alter presentation, after the existing visibility checks.
(() => {
  const atlas = withBasePath('/client/assets/cic/atlas.webp');
  const font = withBasePath('/client/assets/cic/titles.woff2');
  const badges = withBasePath('/client/assets/cic/infantry.webp');
  document.documentElement.style.setProperty('--cic-art', 'url("' + atlas + '")');
  document.documentElement.style.setProperty('--cic-infantry', 'url("' + badges + '")');
  if (window.FontFace) {
    const face = new FontFace('Fleet', 'url("' + font + '")', { weight: '700', display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => {});
  }

  // Use the existing territory paths, hit targets, ownership marks and overlay cache.
  const baseMap = buildWorldMapOverlay;
  buildWorldMapOverlay = function (state) {
    const svg = baseMap(state);
    const map = WorldMap.getAtlasForState(state);
    if (map.id !== 'isles') return svg;
    svg.classList.add('cic-isles');
    const defs = svg.querySelector('defs');
    const n = state.grid.length;
    const make = createSvgElement;
    for (const [id, strip] of [['sea', 2], ['hills', 3]]) {
      const pattern = make('pattern', { id: 'cic-' + id, width: n, height: n/2, patternUnits: 'userSpaceOnUse' });
      // Mirror adjoining strips to keep water continuous at tile boundaries.
      const height = n/4;
      const cut = make('svg', {width:n, height, overflow:'hidden'});
      cut.append(make('image', { href: atlas, width: n, height: height*4.1, y: -(strip*1.025+.012)*height, preserveAspectRatio: 'none' }));
      const mirror = make('g',{transform:'translate(0 '+(2*height)+') scale(1 -1)'});
      mirror.append(cut.cloneNode(true));
      pattern.append(cut, mirror);
      defs.append(pattern);
    }
    const water = svg.querySelector('rect[fill="url(#wm-ocean)"]');
    water.setAttribute('fill', '#062035');
    water.after(make('rect', {width:n,height:n,fill:'url(#cic-sea)',opacity:.68}));
    const shore = svg.querySelector('.wm-shore');
    shore.replaceChildren();
    for (const [width,color,opacity] of [[.92,'#007692',.23],[.55,'#08a7b2',.31],[.3,'#14ccd1',.55],[.16,'#91f4ea',.94],[.095,'#fff',1]]) {
      shore.append(make('path',{d:map.coastPath,stroke:color,'stroke-width':width,opacity}));
    }
    const land = svg.querySelector('.wm-land');
    land.removeAttribute('filter');
    for (const path of Array.from(land.children)) {
      const shade = path.cloneNode(false);
      shade.setAttribute('fill','url(#cic-hills)');
      shade.style.mixBlendMode = 'luminosity';
      shade.style.opacity = '.77';
      path.after(shade);
    }
    const beacon = make('g', {transform:'translate(5.5 3.4)',class:'cic-beacon'});
    beacon.innerHTML = '<path d="M-.11 .24 L-.06 -.08 H.06 L.11 .24Z" fill="#fff" stroke="#152531" stroke-width=".04"/><path d="M-.08 .04h.16M-.09 -.07h.18" stroke="#c73825" stroke-width=".06"/><circle cy="-.14" r=".08" fill="#ffdf86"/><circle cy="-.14" r=".18" fill="#ffcf52" opacity=".35"/>';
    land.after(beacon);
    return svg;
  };

  const baseSheet = renderUnitSheet;
  renderUnitSheet = function (state) {
    baseSheet(state);
    if (!state || !unitSheetSummary) return;
    const subject = getUnitSheetSubject(state);
    unitSheetSummary.classList.toggle('cic-destroyer',subject?.kind === 'selected' && subject.unit.type === 'destroyer');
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
    if (unit?.type !== 'destroyer' || !state || !captureActionList) return;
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
