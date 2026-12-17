// Presentation only. Called after the game has picked the visible shots and
// wrecks. The existing animation timers still own resolution and input.
function installCombatArt(art) {
  const layer = document.createElement('canvas');
  layer.className = 'board-overlay cic-action';
  layer.setAttribute('aria-hidden','true');
  const c = layer.getContext('2d');
  if (!c) return;
  const images = new Map();
  const passages = new Map();
  const tau = Math.PI * 2;
  const clamp = n => Math.max(0,Math.min(1,n));
  let effects = [], frame = 0, width, height, ratio, badges = [];
  const allowed = () => !prefersReducedMotion() && !document.hidden &&
    document.body.dataset.screen === 'game' && boardGrid?.isConnected;
  const small = () => document.body.classList.contains('nw-busy-board');
  // Bake the board palette once per unit/team, including on WebKit where
  // the Canvas2D filter property isn't always available.
  function picture(unit) {
    const type=unit.type, team=getTeamClass(unit.owner);
    if (!art[type]) return null;
    const key=type+'/'+team;
    if (images.has(key)) return images.get(key);
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=160;
    const ink=sprite.getContext('2d');
    if (!ink) return null;
    const image=new Image();
    image.onload=()=>{
      const colored=team==='team-green'||team==='team-red';
      const light=team==='team-grey'?1.6:team==='team-black'?1.18:1;
      const sepia=team==='team-green' ? .75 : .85;
      const hue=team==='team-green'?87:306;
      const saturation=team==='team-green'?1.65:2.3;
      if ('filter' in ink) {
        ink.filter=colored ? 'sepia('+sepia+') hue-rotate('+hue+'deg) saturate('+saturation+')' : 'brightness('+light+')';
      }
      ink.drawImage(image,0,0,160,160);
      if (!('filter' in ink)) {
        const pixels=ink.getImageData(0,0,160,160), data=pixels.data;
        const a=hue*Math.PI/180, cos=Math.cos(a), sin=Math.sin(a);
        for(let i=0;i<data.length;i+=4) {
          if (!data[i+3]) continue;
          const r=data[i],g=data[i+1],b=data[i+2];
          if (!colored) {
            data[i]=r*light;data[i+1]=g*light;data[i+2]=b*light;
            continue;
          }
          const x=(1-sepia)*r+sepia*(.393*r+.769*g+.189*b);
          const y=(1-sepia)*g+sepia*(.349*r+.686*g+.168*b);
          const z=(1-sepia)*b+sepia*(.272*r+.534*g+.131*b);
          const l=.213*x+.715*y+.072*z;
          data[i]=l+saturation*((x-l)*cos+(z-l)*sin);
          data[i+1]=l+saturation*((y-l)*cos+(.143*x+.14*y-.283*z)*sin);
          data[i+2]=l+saturation*((z-l)*cos+(l-x)*sin);
        }
        ink.putImageData(pixels,0,0);
      }
      sprite.ready=true;
    };
    image.src=art[type];
    images.set(key,sprite);
    return sprite;
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    effects = [];
    passages.clear();
    layer.remove();
    layer.width = layer.height = 1;
  }
  const leave = resetGameSessionState;
  resetGameSessionState = function (...args) { reset(); return leave(...args); };
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) reset(); });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',reset);

  // Badge rectangles use board coordinates, including during a camera push.
  function measure() {
    const rect = boardGrid.getBoundingClientRect();
    const zoom = rect.width / boardGrid.offsetWidth || 1;
    badges = Array.from(boardGrid.querySelectorAll('.unit-chip-meta,.unit-chip-meta-mini,.stack-count-badge,.cic-squad span'), el=>{
      const box = el.getBoundingClientRect();
      return [(box.left-rect.left)/zoom-1,(box.top-rect.top)/zoom-1,box.width/zoom+2,box.height/zoom+2];
    });
  }
  const render = renderBoard;
  renderBoard = function (...args) {
    const result = render(...args);
    if (layer.isConnected) {
      if (boardGrid.clientWidth !== width || boardGrid.clientHeight !== height) reset();
      else measure();
    }
    return result;
  };
  // Replace only the generic flash for a square already being animated.
  const syncLayers = syncBoardEffectLayers;
  syncBoardEffectLayers = function (...args) {
    syncLayers(...args);
    if (!effects.length) return;
    for (const el of boardGrid.querySelectorAll('.tile-destroy-effect,.tile-hit-effect,.tile-miss-water-effect')) {
      const {tileRow,tileCol} = el.parentElement.dataset;
      const key = tileRow + ',' + tileCol;
      if (effects.some(f => f.key === key && f.start <= performance.now()+40)) el.hidden = true;
    }
  };
  function queue(kind, point, delay, life, paint, key) {
    if (!allowed() || !point || effects.length >= (small()?6:14)) return false;
    if (!layer.isConnected) {
      width = boardGrid.clientWidth;
      height = boardGrid.clientHeight;
      if (!width || !height) return false;
      ratio = Math.min(1.5,devicePixelRatio||1,1080/Math.max(width,height));
      layer.width = Math.round(width*ratio);
      layer.height = Math.round(height*ratio);
      boardGrid.append(layer);
      measure();
    }
    const start = performance.now()+delay;
    const scale = Math.max(18,currentBoardTileSize||48);
    effects.push({kind,point,start,life,paint,scale,key});
    if (!frame) frame = requestAnimationFrame(drawCombat);
    return true;
  }
  let lastDraw = -Infinity;
  function drawCombat(now) {
    if (!allowed() || !layer.isConnected) return reset();
    // Preserve the game clock. Skip redundant high-refresh frames and
    // avoid clearing the entire board while waiting for an impact.
    if (now-lastDraw<30 || effects.every(f=>now<f.start)) {
      frame=requestAnimationFrame(drawCombat);
      return;
    }
    lastDraw=now;
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,width,height);
    effects = effects.filter(fx=>now<fx.start+fx.life);
    for (const fx of effects) {
      if (now<fx.start) continue;
      c.save();
      c.translate(fx.point.left,fx.point.top);
      c.scale(fx.scale,fx.scale);
      fx.paint((now-fx.start)/fx.life);
      c.restore();
    }
    c.save();
    c.globalCompositeOperation='destination-out';
    c.fillStyle='rgba(0,0,0,.9)';
    for (const [x,y,w,h] of badges) {
      c.beginPath();
      if (c.roundRect) c.roundRect(x,y,w,h,3);
      else c.rect(x,y,w,h);
      c.fill();
    }
    c.restore();
    if (effects.length) frame=requestAnimationFrame(drawCombat);
    else reset();
  }

  // Prepaint soft particles once. Depth comes from a dark outer edge,
  // an offset lit core and overlapping plumes rising at different rates.
  function puff(colors) {
    const sheet = document.createElement('canvas');
    sheet.width=sheet.height=80;
    const ink=sheet.getContext('2d');
    const gradient=ink.createRadialGradient(34,33,0,40,40,40);
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    ink.fillStyle=gradient;
    ink.fillRect(0,0,80,80);
    return sheet;
  }
  const flame=puff(['#ffffef','#fff594','#ffad20','#fb440e','#bb1c0080','#73120000']);
  const soot=puff(['#aaa49b','#716962','#434043','#20222bc0','#16182700']);
  const mist=puff(['#ffffff','#e1fdffdc','#8bdcfba4','#55a4c900']);
  const light=puff(['#fffeda','#ffb43fa0','#ff610039','#ff480000']);
  function stamp(img,x,y,r,opacity) {
    c.globalAlpha=clamp(opacity);
    c.drawImage(img,x-r,y-r,2*r,2*r);
  }
  function ring(x,y,r,alpha,color='#b1f6ff') {
    c.globalAlpha=clamp(alpha);
    c.lineWidth=.018;
    c.strokeStyle=color;
    c.beginPath();
    c.ellipse(x,y,r,r*.56,0,0,tau);
    c.stroke();
  }
  function particles(n) {
    // Local deterministic distribution, independent of the game's dice.
    return Array.from({length:n},(_,i)=>({
      a:i*2.39996, k:(i*.75487766+.19)%1, s:(i*.438579+.26)%1,
    }));
  }
  const spray=particles(36), clouds=particles(16);
  function water(t,power) {
    const fade=1-t;
    ring(0,0,.12+t*.87,fade*.9);
    ring(0,0,.08+t*.66,fade*.64);
    for (const {a,k,s} of spray) {
      const u=clamp((t-s*.09)/(.47+.42*k));
      const lift=u*(1-u)*4;
      const x=Math.cos(a)*u*(.3+.72*s);
      const y=Math.sin(a)*u*.4-lift*(.24+.91*k)*power;
      if (u<=0 || u>=1) continue;
      if (s<.48) stamp(mist,x*.62,y*.86,.055+u*.22,(1-u)*.68);
      c.globalAlpha=1-u*u;
      c.strokeStyle=k>.4?'#f4ffff':'#8fdbff';
      c.lineWidth=.012+.022*s;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x*.94,y+.13*(1-2*u)); c.stroke();
    }
    for(const {a,k} of clouds) {
      const r=.08+t*.63;
      stamp(mist,r*Math.cos(a),r*.52*Math.sin(a),.045+.09*k,fade*fade);
    }
  }
  function blast(t,scale,drift=0) {
    c.save();
    c.scale(scale,scale);
    const heat=clamp(1-t*2.4);
    for (const {a,k,s} of clouds) {
      const u=clamp((t-s*.13)*1.15);
      if (!u) continue;
      const r=(.08+Math.sqrt(u)*.37)*k;
      stamp(soot,Math.cos(a)*r+u*u*.36+drift*Math.sqrt(u),Math.sin(a)*r*.65-u*(.36+.7*s),
        .085+Math.sqrt(u)*(.15+.23*s),Math.sin(Math.PI*Math.sqrt(u))*(drift ? .48 : .83));
    }
    c.globalCompositeOperation='lighter';
    if (heat) {
      stamp(light,0,0,.38+1.14*heat,heat*.7);
      for(const {a,k,s} of clouds) {
        const r=(1-heat)*(.26+.33*k);
        stamp(flame,r*Math.cos(a),r*Math.sin(a)*.85-t*s,.05+.19*s,heat*(.55+k));
      }
      stamp(flame,0,0,.45*heat,heat);
      ring(0,0,.22+(1-heat)*.84,heat*.62,'#ffe191');
    }
    for (const {a,k,s} of spray) {
      const u=t*(1.45+s);
      if (u>=1) continue;
      const r=(.42+k*.83)*Math.sqrt(u);
      const x=r*Math.cos(a), y=r*Math.sin(a)-u*.56+u*u*.96;
      c.globalAlpha=1-u;
      c.strokeStyle=k>.56?'#fff1a8':'#ff811b';
      c.lineWidth=.014+.019*s;
      c.beginPath();c.moveTo(x,y);c.lineTo(x*.9,y-.09*Math.sin(a));c.stroke();
    }
    c.restore();
  }

  function flyover(shot, delay) {
    if (!['agm','aam','glidebomb','bomb','hellfire'].includes(shot.type) || small()) return;
    const state=currentGameState, viewers=getVisibilityPerspectivePlayers(state);
    const planes=getTileUnits(state,shot.attackerRow,shot.attackerCol).filter(u=>
      u.owner===shot.attackerOwner && u.isAircraft && !u.dockedOnCarrierId &&
      !u.transportedByUnitId && isUnitVisibleToPlayers(state,u,viewers));
    // A mixed stack doesn't say which aircraft fired. Avoid guessing.
    if (planes.length!==1) return;
    const unit=planes[0], img=picture(unit);
    if (!img || performance.now() < (passages.get(unit.id)||0)) return;
    const from=getBoardTileCenter(unit.row,unit.col);
    const to=getBoardTileCenter(shot.targetRow,shot.targetCol);
    if (!from || !to) return;
    const heading=Math.atan2(to.top-from.top,to.left-from.left);
    const speed=Math.max(2.5,Math.min(5,Math.hypot(to.left-from.left,to.top-from.top)/currentBoardTileSize+2));
    const lead=Math.min(delay,820), length=lead+710;
    passages.set(unit.id,performance.now()+delay+710);
    const flying=queue('pass',to,delay-lead,length,t=>{
      if (!img.ready) return;
      const p=(t*length-lead)/1000;
      const offset=p*speed;
      const bank=Math.sin(p*3.1);
      const zoom=1.08+.44*Math.cos(p*2.4);
      const alpha=clamp(Math.min(t*6,(1-t)*5));
      c.rotate(heading);
      c.translate(offset,-p*p*1.25);
      c.rotate(Math.PI/2+Math.atan2(-2.5*p,speed));
      c.scale(zoom*(1-.29*Math.abs(bank)),zoom);
      c.save();
      c.globalAlpha=.42*alpha;
      c.filter='brightness(0) blur(1px)';
      c.drawImage(img,-.31,-.26,1,1);
      c.restore();
      c.globalAlpha=alpha;
      c.drawImage(img,-.5,-.5,1,1);
    });
    if (flying) {
      const icon=boardGrid.querySelector(':is(.unit-chip,.unit-chip-mini)[data-unit-id="'+CSS.escape(String(unit.id))+'"] .unit-icon');
      icon?.animate([{opacity:1},{opacity:.15,offset:.16},{opacity:.15,offset:.78},{opacity:1}],
        {duration:length,delay:delay-lead});
    }
  }

  function impact(shot,point,delay) {
    if (!allowed() || shot.intercepted) return false;
    if (!canViewerSeeProjectileAnimation(currentGameState,shot)) return false;
    flyover(shot,delay);
    if (shot.targetIsAircraft) return false;
    const key = shot.targetRow + ',' + shot.targetCol;
    const land=currentGameState.grid[shot.targetRow]?.[shot.targetCol]===1;
    if (shot.missed && land) return false;
    if (getProjectilesPerDie(shot.type)>1) return false;
    if (shot.missed) return queue('splash',point,delay,1270,t=>water(t,1),key);
    if (!['shell','rocket','bomb','glidebomb','agm','hellfire','harpoon','jassm'].includes(shot.type)) return false;
    return queue('blast',point,delay,1760,t=>blast(t,shot.type==='shell' ? .94 : 1.15),key);
  }
  const profile=spawnProfileImpact, special=spawnSpecialWeaponImpact;
  spawnProfileImpact=function(type,shot,point,delay) {
    if (impact(shot,point,delay)) return true;
    return profile(...arguments);
  };
  spawnSpecialWeaponImpact=function(shot,point,delay) {
    if (!impact(shot,point,delay)) return special(...arguments);
  };

  // Only the game's confirmed, visible destruction path can sink a hull.
  const wreck=spawnWreck;
  spawnWreck=function(unit,point) {
    if (!allowed() || !['ship','sub'].includes(getTravelKind(unit.type)) ||
        ['dock','tower','mine','flag_bridge','iceberg'].includes(unit.type)) return wreck(...arguments);
    const img=picture(unit);
    if (!img) return wreck(...arguments);
    const heading=getUnitFacingDegrees(unit)*Math.PI/180;
    const length=({carrier:1.05,battleship:.98,amphibious:.93,cruiser:.85,destroyer:.74,frigate:.61,submarine:.56,swcc:.46})[unit.type]||.73;
    // One burst at the bow. Clear the overlapping impact plume so the
    // waterline visibly travels down the hull before only bubbles remain.
    const key=unit.row+','+unit.col;
    effects=effects.filter(fx=>fx.kind!=='blast' || fx.key!==key);
    const added=queue('sink',point,0,3210,t=>{
      const submerge=clamp((t-.23)/.59);
      const line=(submerge-.5)*length;
      c.save();
      c.rotate(heading+t*.51);
      c.scale(1-submerge*.41,1-submerge*.16);
      if (img.ready && submerge<1) {
        c.save();
        c.beginPath();c.rect(-.6,line,1.2,length);c.clip();
        c.globalAlpha=1-submerge*.26;
        c.drawImage(img,-length/2,-length/2,length,length);
        c.restore();
      }
      if (t>.19 && t<.83) {
        for (const {a,k,s} of clouds) {
          const u=(t*3+k)%1;
          stamp(mist,Math.cos(a)*(.08+.23*u),line+u*.11*Math.sin(a),.03+s*.055,(1-u)*.94);
        }
      }
      c.restore();
      if (t<.55) {
        c.save();
        c.translate(Math.sin(heading)*length*.24,-Math.cos(heading)*length*.24);
        blast(t/.55,1.08,Math.sin(heading)>0 ? .86 : -.86);
        c.restore();
      }
      if (t>.46) {
        const u=(t-.46)/.54;
        ring(0,0,.13+.69*u,1-u);
        ring(0,0,.06+.45*u,.74*(1-u));
        for(const {a,k,s} of clouds) {
          const v=(u*2+k)%1;
          ring(Math.cos(a)*.3*s,Math.sin(a)*.18-v*.24,.013+v*.026,(1-u)*(1-v));
        }
      }
    },key);
    if (!added) return wreck(...arguments);
  };
}
