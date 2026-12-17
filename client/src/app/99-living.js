// Ambient map layer. No changes to the model, facing, hit areas or fog.
(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const enabled = () => !motion.matches && premiumPrefs.livingMap !== false;
  const baseFeel = renderFeelPanel;
  renderFeelPanel = function () {
    baseFeel();
    const label = document.createElement('label');
    label.className = 'pm-pref-row';
    label.innerHTML = '<span><strong>Living map</strong><small></small></span><input type="checkbox" role="switch" data-living-map>';
    label.querySelector('small').textContent = motion.matches
      ? 'Off while your device requests reduced motion.'
      : 'Waves, wind and moving pieces on every map.';
    const input = label.querySelector('input');
    input.checked = enabled();
    input.disabled = motion.matches;
    input.onchange = () => {
      setPremiumPref('livingMap', input.checked);
      sync();
    };
    feelPanel.append(label);
  };
  renderFeelPanel();

  const size = 768;
  const turn = 2 * Math.PI;
  const period = 4.8;
  const swell = (x, y) => y / 86 + x / 296;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  const ctx = canvas.getContext('2d');
  const isles = {ocean:[], foam:[], trees:[]};
  let field = isles;
  const {ocean, foam, trees} = isles;
  let seed = 87;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  let prepared = false, source;
  // Sample the baked terrain once. Blue water, turquoise surf and each forest
  // palette occupy different regions of the texture, independently of ownership.
  function prepare() {
    if (!ctx || source) return;
    source = new Image();
    source.onload = () => {
      const sample = document.createElement('canvas');
      sample.width = sample.height = size;
      const c = sample.getContext('2d');
      c.drawImage(source,0,0,size,size);
      let pixels;
      try { pixels = c.getImageData(0,0,size,size).data; } catch { return; }
      for (let y=2;y<size-2;y+=3) for (let x=2;x<size-2;x+=3) {
        const i = (y*size+x)*4;
        const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
        const phase = random()*turn;
        if (b>g && g>r+13 && b<146) {
          if (random()<.065) ocean.push({x,y,phase,span:3+random()*12});
        } else if (b>163 && g>155 && b>r+48 && g>r+47) {
          if (random()<.23) foam.push({x,y,phase});
        } else if ((g>r*1.1 && g>b*1.8 && g>70) ||
            (x<300 && y<220 && r>130 && g>65 && r>b*2) ||
            (x>480 && y>520 && b>68 && r>g*1.4 && b>g*1.4)) {
          if (random()<.31) trees.push({x,y,phase,
            color:'rgb('+[r*1.27,g*1.24,b*1.15].map(Math.round).join(',')+')'});
        }
      }
      prepared = true;
      sync();
    };
    source.src = withBasePath('/client/assets/cic/three-isles.webp');
  }

  // The world atlas paints opaque land over the sea. On tiled maps build
  // a water-only clip once per layout, including custom boards and pack ice.
  function makeField(grid, world, arctic) {
    const cell = size/grid.length;
    const water = world ? null : new Path2D();
    const ocean = [], foam = [];
    if (water) {
      grid.forEach((row,r)=>row.forEach((v,c)=>{
        if (v === 1) return;
        water.rect(c*cell+1,r*cell+1,cell-2,cell-2);
        for (const [dr,dc] of [[0,1],[0,-1],[1,0],[-1,0]]) {
          if (grid[r+dr]?.[c+dc] !== 1) continue;
          for (let k=0;k<9;k++) {
            const edge = cell*.5 - 3 - random()*4;
            const along = (random()-.5)*cell*.8;
            foam.push({x:(c+.5)*cell+dc*edge+dr*along,
              y:(r+.5)*cell+dr*edge+dc*along, phase:random()*turn});
          }
        }
      }));
    }
    for (let i=0;i<3200;i++) {
      const x = random()*size, y = random()*size;
      if (!world && grid[Math.floor(y/cell)][Math.floor(x/cell)]===1) continue;
      ocean.push({x,y,phase:random()*turn,span:3+random()*(world?8:12)});
    }
    return {ocean,foam,trees:[],water,world,arctic};
  }

  // Wave crests travel along the same phase field as the ships' heave.
  function paint(time) {
    const {ocean, foam, trees, water, world, arctic} = field;
    ctx.clearRect(0,0,size,size);
    ctx.save();
    if (water) ctx.clip(water);
    ctx.lineCap = 'round';
    ctx.strokeStyle = world ? '#faffff' : arctic ? '#cfedff' : '#88e4fe';
    for (const {x,y,phase,span} of ocean) {
      const theta = turn*(swell(x,y)-time/period);
      const crest = Math.max(0,Math.cos(theta + .65*Math.sin(x*.04+y*.07) + phase*.26));
      if (!crest) continue;
      const d = span*(.56+.44*crest);
      const h = y - 5*Math.sin(theta) + 1.8*Math.sin(time*1.6+phase);
      ctx.globalAlpha = (world ? 1.75 : 1)*crest*crest*(.16+.12*Math.sin(phase+time*2));
      ctx.lineWidth = .8 + crest*.78;
      ctx.beginPath();
      ctx.moveTo(x-d,h+d*.24);
      ctx.bezierCurveTo(x-d*.32,h-3.5,x+d*.38,h+1.5*Math.sin(phase+time),x+d,h-d*.24);
      ctx.stroke();
    }
    ctx.fillStyle = '#e4ffff';
    for (const {x,y,phase} of foam) {
      const a = Math.sin(time*2.25+x*.06+y*.04+phase*.55);
      ctx.globalAlpha = .28+.26*a;
      ctx.beginPath();
      ctx.ellipse(x+1.7*a,y+2.6*a,2.65+a,1.15,phase,0,turn);
      ctx.fill();
    }
    // Each crown bends about a fixed base. A shared gust travels west to east.
    for (const {x,y,phase,color} of trees) {
      const gust = Math.sin(2.05*time-x*.036+y*.019);
      const lean = gust*2.4+.8*Math.sin(phase+time*4);
      ctx.globalAlpha = .38;
      ctx.fillStyle = '#06150e';
      ctx.beginPath();
      ctx.ellipse(x+lean*.4,y+1,2.6,3.6,lean*.16,0,turn);
      ctx.fill();
      ctx.globalAlpha = .58+.17*gust;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x+lean,y-2+Math.abs(lean)*.26,2.2,3.2,lean*.22,0,turn);
      ctx.fill();
    }
    ctx.restore();
  }

  const boats = ['carrier','amphibious','battleship','cruiser','destroyer','frigate','submarine','swcc','pirate'];
  const selectors = boats.map(t=>'.unit-type-'+t).join(',');
  const moving = new Map();
  function animatePieces(gridSize) {
    const visible = new Set(boardGrid.querySelectorAll('.tile:not(.shipyard) .unit-chip:not(.in-transit) .unit-icon'));
    for (const [icon,animation] of moving) {
      if (!visible.has(icon)) { animation.cancel(); moving.delete(icon); }
    }
    for (const icon of visible) {
      if (moving.has(icon)) continue;
      const tile = icon.closest('.tile');
      const x = (+tile.dataset.tileCol+.5)*size/gridSize;
      const y = (+tile.dataset.tileRow+.5)*size/gridSize;
      let animation;
      if (icon.matches(selectors)) {
        const angle = parseFloat(icon.parentElement.style.getPropertyValue('--unit-facing-angle'))||0;
        const a = angle*Math.PI/180;
        const heavy = icon.matches('.unit-type-carrier,.unit-type-amphibious,.unit-type-battleship');
        const roll = heavy ? 2.3 : 3.6;
        const frames = Array.from({length:25},(_,i)=>{
          const phase = turn*i/24;
          const h = -3.8*Math.cos(phase);
          return {translate:(h*Math.sin(a))+'% '+(h*Math.cos(a))+'%',
            rotate:roll*Math.sin(phase)+'deg',scale:(1+.035*Math.sin(phase))+' 1'};
        });
        animation = icon.animate(frames,{duration:period*1000,iterations:Infinity});
        animation.startTime = (swell(x,y)%1)*period*1000 - period*1000;
      } else if (icon.matches('[class*="unit-icon-aircraft-"]')) {
        // The nose follows the tangent. Keep even the broad flying wing in its slot.
        const speed = icon.matches('.unit-type-helicopter,.unit-type-drone') ? 16400 : 12400;
        const wide = icon.matches('.unit-type-stealth_bomber');
        const radius = wide ? 15 : 18;
        const frames = Array.from({length:49},(_,i)=>{
          const a = turn*i/48;
          return {translate:radius*Math.cos(a)+'% '+radius*Math.sin(a)+'%',
            rotate:(180+i*7.5)+'deg',scale:String((wide ? .57 : .602)+.021*Math.cos(a*2))};
        });
        animation = icon.animate(frames,{duration:speed,iterations:Infinity});
        animation.startTime = -((x*19+y*43)%speed);
      }
      if (animation) moving.set(icon,animation);
    }
  }

  let frame = 0, last = -Infinity, layer, active, layout;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = -Infinity;
    active = null;
    layout = null;
    layer?.remove();
    layer = null;
    for (const a of moving.values()) a.cancel();
    moving.clear();
  }
  function draw(now) {
    if (!active?.isConnected || document.hidden) { frame = 0; sync(); return; }
    if (now-last>=40) { paint(now/1000); last=now; }
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    document.body.classList.toggle('cic-still', !enabled());
    const grid = currentGameState?.grid;
    const svg = boardGrid.querySelector('.world-map-terrain');
    const relief = svg?.classList.contains('cic-isles');
    const anchor = svg || boardGrid.querySelector('.water-shimmer:not(.hidden)');
    if (!ctx || !anchor || !grid?.length || !enabled() || document.hidden ||
        document.body.dataset.screen !== 'game' || document.body.classList.contains('nw-busy-board') ||
        currentGameState.winner || (relief && !svg.classList.contains('cic-relief'))) {
      stop();
      return;
    }
    if (relief && !prepared) { stop(); prepare(); return; }
    const arctic = currentGameState.islands.some(island => island.isFrozen);
    const key = svg ? 'atlas' : (arctic ? 'ice' : 'sea') + grid.map(row=>row.join('')).join('/');
    if (active !== anchor || layout !== key || !layer?.isConnected) {
      stop();
      active = anchor;
      layout = key;
      field = relief ? isles : makeField(grid, Boolean(svg), arctic);
      if (svg) {
        layer = createSvgElement('foreignObject',{width:size,height:size,
          transform:'scale('+(svg.viewBox.baseVal.width/size)+')',
          'aria-hidden':'true','pointer-events':'none',class:'cic-weather'});
        if (relief) svg.querySelector('image').after(layer);
        else svg.querySelector('.wm-routes').before(layer);
      } else {
        layer = document.createElement('div');
        layer.className = 'board-overlay cic-weather';
        layer.setAttribute('aria-hidden','true');
        boardGrid.append(layer);
      }
      layer.append(canvas);
    }
    if (!svg) layer.style.inset = boardGrid.style.padding;
    animatePieces(grid.length);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  const observer = new MutationObserver(sync);
  observer.observe(boardGrid,{childList:true,subtree:true});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{renderFeelPanel();sync();});
  sync();
})();
