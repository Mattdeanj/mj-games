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

  // Bake relief once per grid, below the original cells and combat overlays.
  // Never key the texture by fleet positions, ownership or fog visibility.
  const materials = new Image();
  const base = document.createElement('canvas');
  base.className = 'board-overlay cic-seabed';
  base.setAttribute('aria-hidden','true');
  base.width = base.height = size;
  const bed = base.getContext('2d');
  let baked = '', glitter = [], spray = [], canopy = [];
  function terrain(grid,ice) {
    const key = currentGameState.boardLayoutMode + (ice?'ice':'ocean') + grid.map(row=>row.join(',')).join('/');
    if (key===baked) return;
    const step = size/grid.length;
    const half = materials.naturalWidth/2;
    const surface = (x,y)=>bed.drawImage(materials,x*half+4,y*half+4,half-8,half-8,0,0,size,size);
    let state = 197;
    const noise = ()=> (state=state*16807%2147483647)/2147483647;
    surface(0,0);
    const islands=grid.some(row=>row.includes(1));
    if (ice || islands) {
      bed.globalAlpha=ice ? .23:.27;
      surface(1,1);
      bed.globalAlpha=1;
    }
    bed.fillStyle=ice?'#16385366':islands?'#00233d54':'#00162f53';
    bed.fillRect(0,0,size,size);
    const land = new Path2D();
    glitter = []; spray = []; canopy = [];
    const linked = (r,c)=>grid[r]?.[c]===1;
    // Shared edges run all the way into their neighbour. Free coasts recede
    // from the grid and use a different headland profile on each side.
    grid.forEach((row,r)=>row.forEach((v,c)=>{
      const x = (c+.5)*step, y = (r+.5)*step;
      if (v!==1) return;
      const sides = ice?24:56;
      const offset = noise()*turn;
      for (let i=0;i<sides;i++) {
        const a = turn*i/sides, dx=Math.cos(a), dy=Math.sin(a);
        const sx = Math.sign(dx), sy = Math.sign(dy);
        const side = Math.max(Math.abs(dx),Math.abs(dy));
        const across = linked(r,c+sx), down = linked(r+sy,c);
        const joint = across && down && linked(r+sy,c+sx);
        const joins = Math.abs(dx)>Math.abs(dy) ? across : down;
        const raw = .386 + .034*Math.sin(a*3+offset)+.022*Math.sin(a*7-offset)+.068*(noise()-.5);
        const edge = joint || (joins && side>.80);
        const radius = step*(edge ? .513/side : raw + (across && down ? .077 : 0));
        const u=x+dx*radius,w=y+dy*radius;
        if (i===0) land.moveTo(u,w); else land.lineTo(u,w);
        if (!edge && !joins) spray.push({x:u+dx*5,y:w+dy*5,phase:a+offset});
      }
      land.closePath();
      if (!ice) for(let i=0;i<17;i++) {
        const a=noise()*turn, d=step*.31*Math.sqrt(noise());
        canopy.push({x:x+Math.cos(a)*d,y:y+Math.sin(a)*d,phase:a,tint:noise()>.77?1:0});
      }
    }));
    if (spray.length) {
      bed.save();
      bed.lineJoin='round';
      // Reef shelf, surf line, then the shaded rock or ice wall.
      const stroke=(width,color)=>{bed.lineWidth=width*step;bed.strokeStyle=color;bed.stroke(land);};
      stroke(.48,ice?'#5194bd42':'#007c9955');
      stroke(.31,ice?'#92bdd058':'#00b6be78');
      if (!ice) {
        const reef = document.createElement('canvas');
        reef.width=reef.height=size;
        const rc=reef.getContext('2d');
        rc.drawImage(materials,half+4,half+4,half-8,half-8,0,0,size,size);
        stroke(.215,bed.createPattern(reef,'no-repeat'));
      }
      stroke(.126,ice?'#d9f9ffd9':'#c0ffffd4');
      stroke(.085,ice?'#1c6692':'#6e563e');
      stroke(.049,ice?'#68d2fa':'#e6c68b');
      bed.clip(land);
      if (ice) {
        // More than one ridge per floe at phone scale.
        for(let r=0;r<3;r++) for(let c=0;c<3;c++) {
          bed.drawImage(materials,4,half+4,half-8,half-8,c*size/3,r*size/3,size/3,size/3);
        }
      } else surface(1,0);
      bed.restore();
    }
    const banks = currentGameState.islands.filter(i=>i.territoryId?.startsWith('strait-'));
    if (banks.length) {
      bed.save();
      bed.clip(land);
      for (const island of banks) {
        const cells=new Set(island.cells.map(p=>p.row*grid.length+p.col));
        bed.beginPath();
        for (const {row,col} of island.cells) {
          const x=(col+1)*step,y=(row+1)*step;
          if (linked(row,col+1) && !cells.has(row*grid.length+col+1)) {
            bed.moveTo(x,y-step);bed.lineTo(x,y);
          }
          if (linked(row+1,col) && !cells.has((row+1)*grid.length+col)) {
            bed.moveTo(x-step,y);bed.lineTo(x,y);
          }
        }
        bed.lineWidth=5;bed.strokeStyle='#14231b';bed.stroke();
        bed.lineWidth=2;bed.strokeStyle='#ffe4a0';bed.setLineDash([6,4]);bed.stroke();bed.setLineDash([]);
      }
      bed.restore();
    }
    if (ice) {
      // Brash ice borders the pack, confined to the immediate shoreline.
      bed.fillStyle='#d7f7ffbd';
      for (const {x,y,phase} of spray) {
        if (noise()>.56) continue;
        const px=x+Math.cos(phase)*10,py=y+Math.sin(phase)*9;
        const d=1+noise()*3;
        bed.beginPath();bed.moveTo(px-d,py);bed.lineTo(px,py-d*.73);
        bed.lineTo(px+d,py);bed.lineTo(px+d*.42,py+d*.8);bed.fill();
      }
    }
    // Catch the light on the same wave faces as the underlying image.
    try {
      const pixels=bed.getImageData(0,0,size,size).data;
      for(let y=3;y<size;y+=5) for(let x=3;x<size;x+=5) {
        const k=(y*size+x)*4;
        if (pixels[k+1]<118 || pixels[k+2]<135 || linked(Math.floor(y/step),Math.floor(x/step))) continue;
        glitter.push({x,y,phase:noise()*turn});
      }
    } catch { /* A cross-origin image can still be displayed without highlights. */ }
    baked=key;
  }
  // Retain the World Map's continent tints, routes and ownership paths.
  function atlasTexture(svg) {
    if (!materials.naturalWidth || svg.querySelector('.cic-hydrography')) return;
    const n=svg.viewBox.baseVal.width;
    const sheet=(x,opacity)=>{
      const frame=createSvgElement('svg',{class:'cic-hydrography',width:n,height:n,
        viewBox:x+' 0 100 100',overflow:'hidden',opacity,'pointer-events':'none'});
      frame.append(createSvgElement('image',{href:materials.src,width:200,height:200}));
      return frame;
    };
    svg.querySelector('.wm-shore')?.before(sheet(0,.82));
    const veil=createSvgElement('g',{'clip-path':'url(#wm-land-clip)'});
    veil.append(sheet(100,.34));
    svg.querySelector('.wm-ownership')?.before(veil);
  }
  function labelBanks() {
    const tiles=getBoardTileLookup();
    for (const island of currentGameState.islands) {
      if (!island.territoryId?.startsWith('strait-')) continue;
      for (const {row,col} of island.cells) {
        const tile=tiles.get(getTileKey(row,col));
        const badge=tile?.querySelector('.marker-island');
        if (!badge || badge.classList.contains('cic-bank')) continue;
        if (row!==island.row || col!==island.col) {
          badge.hidden=true;
          continue;
        }
        badge.classList.add('cic-bank');
        badge.textContent=island.territoryAbbr+'  +'+island.value;
        badge.title=island.territoryName;
      }
    }
  }
  function syncTerrain(grid,svg) {
    if (svg && !svg.classList.contains('cic-isles')) atlasTexture(svg);
    if (grid && !svg && currentGameState.islands[0]?.territoryId?.startsWith('strait-')) labelBanks();
    if (!grid || svg || !bed || !materials.naturalWidth || boardGrid.dataset.boardKind!=='naval') {
      base.remove();
      return;
    }
    terrain(grid,currentGameState.boardLayoutMode==='arctic'||currentGameState.islands.some(i=>i.isFrozen));
    const pad = boardGrid.style.padding || '0px';
    base.style.inset=pad;
    base.style.width=base.style.height='calc(100% - 2 * '+pad+')';
    if (base.parentElement!==boardGrid) boardGrid.append(base);
  }
  materials.onload=()=>{layout=null;sync();};
  materials.src=withBasePath('/client/assets/cic/seas.webp');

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
    if (!world && base.isConnected) {
      return {ocean,foam:spray,trees:canopy,glitter,world,arctic};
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
      if (field.glitter) {
        const run = d*(.42+.45*crest);
        path.moveTo(x-run,h+run*.52);
        path.quadraticCurveTo(x,h-2,x+run,h-run*.52);
        continue;
      }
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
    if (field.glitter?.length) {
      ctx.beginPath();
      for (let i=0;i<field.glitter.length;i+=stride) {
        const {x,y,phase}=field.glitter[i];
        const flash=Math.cos(time*3.5+phase+x*.09-y*.11);
        if (flash<.72) continue;
        const d=(flash-.72)*15;
        ctx.moveTo(x-d,y+d*.53);
        ctx.lineTo(x+d,y-d*.53);
      }
      ctx.lineWidth=1.8;
      ctx.globalAlpha=.85;
      ctx.strokeStyle='#e9fbff';
      ctx.stroke();
    }
    if (field.glitter && !field.foam.length) {
      // Open-water swell bands under the short, wind-driven crests.
      ctx.beginPath();
      for(let i=0;i<ocean.length;i+=stride) {
        const {x,y,phase,span}=ocean[i];
        const wave=Math.cos(turn*swell(x,y)-phaseTime+.35*Math.sin(x*.023+phase));
        if (wave<.77) continue;
        const d=(wave-.77)*span*6, h=y+Math.sin(time+phase)*4;
        ctx.moveTo(x-d,h+d*.4);
        ctx.quadraticCurveTo(x,h-2,x+d,h-d*.4);
      }
      ctx.globalAlpha=.19;
      ctx.strokeStyle='#6ed5e8';
      ctx.lineWidth=3;
      ctx.stroke();
    }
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
  // Only animate rendered aircraft, never hidden cargo, fog contacts or
  // the stack count. Move the inner artwork, leaving each hit target intact.
  const formations = new Map();
  const airIcon = '.unit-icon[class*="unit-icon-aircraft-"]';
  function syncFlights() {
    const groups = new Map();
    for (const icon of boardGrid.querySelectorAll('.tile .unit-chip-mini '+airIcon)) {
      const tile=icon.closest('.tile');
      if (!groups.has(tile)) groups.set(tile,[]);
      groups.get(tile).push(icon);
    }
    for (const [tile,old] of formations) {
      const icons=groups.get(tile);
      if (icons && old.size===currentBoardTileSize && old.icons.length===icons.length &&
          icons.every((icon,i)=>icon===old.icons[i])) {
        groups.delete(tile);
      } else {
        old.animations.forEach(anim=>anim.cancel());
        formations.delete(tile);
      }
    }
    for (const [tile,icons] of groups) {
      const count=icons.length;
      if (count>4) continue;
      const mixed=tile.querySelectorAll('.unit-chip-mini').length>count;
      const box=tile.getBoundingClientRect();
      if (!box.width) continue;
      const span=Math.min(box.width,box.height);
      const radius=span*(mixed ? .236:count===1 ? .17:.256);
      const diameter=span*(mixed ? .235:count===1 ? .43:count===2 ? .347:.302);
      const duration=12400;
      const origin=(Number(tile.dataset.tileRow)*781+Number(tile.dataset.tileCol)*419)%duration;
      const animations=icons.map((icon,i)=>{
        const button=icon.closest('.unit-chip-mini');
        const bounds=button.getBoundingClientRect();
        const factor=button.offsetWidth/(bounds.width||1);
        const cx=(box.left+box.width/2-bounds.left-bounds.width/2)*factor;
        const cy=(box.top+box.height*(mixed ? .44:.5)-bounds.top-bounds.height/2)*factor;
        const scale=diameter*factor/(parseFloat(icon.style.width)||button.offsetWidth);
        const frames=Array.from({length:49},(_,k)=>{
          const a=turn*(k/48+i/count);
          const x=cx+radius*factor*Math.cos(a),y=cy+radius*factor*Math.sin(a);
          return {transform:'translate('+x+'px,'+y+'px) rotate('+(a+Math.PI)+'rad) scale('+scale+')'};
        });
        const animation=icon.parentElement.animate(frames,{duration,iterations:Infinity});
        animation.startTime=-origin;
        return animation;
      });
      formations.set(tile,{size:currentBoardTileSize,icons,animations});
    }
  }
  function stopFlights() {
    for (const group of formations.values()) group.animations.forEach(anim=>anim.cancel());
    formations.clear();
  }
  function animatePieces(gridSize,airOnly=false) {
    syncFlights();
    const visible = new Set(boardGrid.querySelectorAll(airOnly
      ? '.tile .unit-chip:not(.in-transit) '+airIcon
      : '.tile:not(.shipyard) .unit-chip:not(.in-transit) .unit-icon, .shipyard .unit-chip:not(.in-transit) '+airIcon));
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
  function stop(keepPieces=false) {
    cancelAnimationFrame(frame);
    frame = 0;
    last = -Infinity;
    active = null;
    layout = null;
    layer?.remove();
    layer = null;
    if (keepPieces) return;
    for (const a of moving.values()) a.cancel();
    moving.clear();
    stopFlights();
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
    syncTerrain(grid,svg);
    const anchor = svg || boardGrid.querySelector('.water-shimmer:not(.hidden)');
    const shopping = buildUnitsPanel && !buildUnitsPanel.classList.contains('hidden') &&
      !buildUnitsPanel.classList.contains('build-collapsed') && isPortraitPhoneGame();
    if (shopping || !ctx || !anchor || !grid?.length || !enabled() || document.hidden ||
        document.body.dataset.screen !== 'game' ||
        currentGameState.winner || (relief && !svg.classList.contains('cic-relief'))) {
      stop();
      return;
    }
    // Keep scarce compositor layers for aircraft during large surface
    // battles. Retain the low-memory fallback for very large air fleets.
    if (document.body.classList.contains('nw-busy-board')) {
      const withinBudget=boardGrid.querySelectorAll('.tile '+airIcon).length<=BUSY_BOARD_UNIT_COUNT;
      stop(withinBudget);
      if (withinBudget) animatePieces(grid.length,true);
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
