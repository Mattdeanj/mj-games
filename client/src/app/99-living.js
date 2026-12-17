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
  const resolution = matchMedia('(max-width: 720px)').matches ? 512 : size;
  canvas.width = canvas.height = resolution;
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  const ctx = canvas.getContext('2d');
  ctx?.scale(resolution/size,resolution/size);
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
            tint:b>g?3:r>g?2:g>138?1:0});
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

  // Bucket paths by brightness. The number of canvas submissions stays
  // bounded even on a densely forested map. Use the same clock as the hulls.
  const greens = ['#82af46','#bbe879','#f4a85a','#b885ce'];
  function paint(time, stride) {
    const {ocean, foam, trees, water, world, arctic} = field;
    ctx.clearRect(0,0,size,size);
    ctx.save();
    if (water) ctx.clip(water);
    ctx.lineCap = 'round';
    const waves = [new Path2D(),new Path2D(),new Path2D()];
    const phaseTime = turn*time/period;
    for (let i=0;i<ocean.length;i+=stride) {
      const {x,y,phase,span} = ocean[i];
      const theta = turn*swell(x,y)-phaseTime;
      const crest = Math.cos(theta + .65*Math.sin(x*.04+y*.07) + phase*.26);
      if (crest<.22) continue;
      const d = span*(.65+.5*crest);
      const h = y-5*Math.sin(theta)+1.8*Math.sin(time*1.6+phase);
      const light = crest*crest*(.17+.12*Math.sin(phase+time*2));
      const path = waves[light>.18?2:light>.075?1:0];
      path.moveTo(x-d,h+d*.24);
      path.quadraticCurveTo(x,h-3,x+d,h-d*.24);
    }
    ctx.strokeStyle = world ? '#faffff' : arctic ? '#cfedff' : '#88e4fe';
    waves.forEach((path,i)=>{
      ctx.globalAlpha = (world?1.4:1)*[.065,.16,.32][i];
      ctx.lineWidth = 1.2+i*.4;
      ctx.stroke(path);
    });
    ctx.strokeStyle = '#e4ffff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = .54;
    ctx.beginPath();
    for (let i=0;i<foam.length;i+=stride) {
      const {x,y,phase} = foam[i];
      const a = Math.sin(time*2.25+x*.06+y*.04+phase*.55);
      if (a<-.2) continue;
      ctx.moveTo(x-1,y+2.6*a);
      ctx.lineTo(x+3+3*a,y+2.6*a-1);
    }
    ctx.stroke();
    if (trees.length) {
      const crowns = greens.map(()=>new Path2D());
      ctx.beginPath();
      for (let i=0;i<trees.length;i+=stride) {
        const {x,y,phase,tint} = trees[i];
        const lean = Math.sin(2.05*time-x*.036+y*.019)*3+.8*Math.sin(phase+time*4);
        ctx.moveTo(x,y+2);
        ctx.lineTo(x+lean*.5,y);
        crowns[tint].moveTo(x+lean*.4,y-1);
        crowns[tint].lineTo(x+lean,y-4);
      }
      ctx.strokeStyle = '#06150e';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.lineWidth = 4;
      crowns.forEach((path,i)=>{ctx.strokeStyle=greens[i];ctx.stroke(path);});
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
  // Count missed display frames, not elapsed game time. Recover gradually
  // after a slow spell. Do not compete with a salvo or a foreground gesture.
  let previous = 0, pressure = 0, quietUntil = 0;
  const defer = () => { quietUntil = performance.now()+320; };
  boardGrid.addEventListener('pointerdown',defer,{passive:true});
  boardGrid.addEventListener('pointermove',event=>{ if (event.buttons) defer(); },{passive:true});
  function draw(now) {
    if (!active?.isConnected || document.hidden) { frame = 0; sync(); return; }
    const gap = now-previous;
    previous = now;
    pressure = Math.min(24,Math.max(0,pressure+(gap>39?4:-.18)));
    const limited = pressure>8;
    if (now>=quietUntil && now-last >= (limited?125:60) && !boardGrid.querySelector('.cic-action,.fc-bracket')) {
      paint(now/1000,limited?6:2);
      last=now;
    }
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    document.body.classList.toggle('cic-still', !enabled());
    const grid = currentGameState?.grid;
    const svg = boardGrid.querySelector('.world-map-terrain');
    const relief = svg?.classList.contains('cic-isles');
    const anchor = svg || boardGrid.querySelector('.water-shimmer:not(.hidden)');
    const shopping = buildUnitsPanel && !buildUnitsPanel.classList.contains('hidden') &&
      !buildUnitsPanel.classList.contains('build-collapsed') && isPortraitPhoneGame();
    if (shopping || !ctx || !anchor || !grid?.length || !enabled() || document.hidden ||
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
  // Coalesce board mutations. Overlay and counter changes do not require
  // rebuilding a roster of animated units.
  let pending = 0;
  const schedule = () => {
    if (!pending) pending = requestAnimationFrame(()=>{pending=0;sync();});
  };
  const observer = new MutationObserver(records=>{
    for (const r of records) {
      if (r.type==='attributes' || r.target===boardGrid || r.target.closest?.('.tile,.board-row,.world-map-terrain')) {
        schedule();
        break;
      }
    }
  });
  observer.observe(buildUnitsPanel,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',schedule);
  observer.observe(boardGrid,{childList:true,subtree:true});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{renderFeelPanel();sync();});
  sync();
})();
