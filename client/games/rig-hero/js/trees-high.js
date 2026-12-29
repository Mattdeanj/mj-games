// High only. Paint twig sprays once, sharing the same alpha in colour and shadow passes.
import * as THREE from "../vendor/three.module.min.js";
const V = THREE.Vector3;
const random = seed => () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
const pause = () => new Promise(resolve => requestAnimationFrame(resolve));

function spray(ctx, id) {
  const r = random(700 + id), autumn = id < 4;
  const leaves = [], paths=[];
  function shoot(x,y,angle,len,width,level) {
    const bend = (r()-.5)*.46;
    const path = new Path2D(); path.moveTo(x,y);
    for (let j=1;j<=7;j++) {
      angle += bend/7;
      x += Math.sin(angle)*len/7;
      y -= Math.cos(angle)*len/7;
      path.lineTo(x,y);
      if (!level && j>1) leaves.push([x,y,angle+(j%2?1:-1)*(.48+r()),r()]);
    }
    paths.push([path,width]);
    if (level) for (let j=-1;j<=1;j++)
      shoot(x,y,angle+j*(.56+r()*.43),len*(.52+r()*.23),width*.57,level-1);
  }
  // Several fans off a single rachis. Keep the gaps between the fans open.
  for (let i=-3;i<=3;i++) {
    const a = i*.32+(r()-.5)*.22;
    shoot(256,492,a, (147+32*r())*(1-.14*Math.abs(i)),3,3);
  }
  // Fit the outermost tips inside the gutter.
  const sx = 221/Math.max(221,...leaves.map(l=>Math.abs(l[0]-256)));
  const sy = 452/Math.max(452,...leaves.map(l=>492-l[1]));
  ctx.save(); ctx.translate(256,492); ctx.scale(sx,sy); ctx.translate(-256,-492);
  ctx.strokeStyle="#674934";
  for(const [path,width] of paths) { ctx.lineWidth=width; ctx.stroke(path); }
  ctx.restore();
  for (const [x,y,a,t] of leaves) {
    const size = (autumn ? 8 : id<8 ? 10 : 8)*(1+t*.85);
    ctx.save(); ctx.translate(256+(x-256)*sx,492+(y-492)*sy);
    ctx.rotate(a); ctx.scale(size*(.32+r()*.58),size);
    const v = Math.round(116+r()*70);
    ctx.fillStyle = autumn ? 'rgb('+ (v+16)+','+v+','+(v-28)+')' : 'rgb('+(v-7)+','+(v+5)+','+(v-9)+')';
    ctx.beginPath(); ctx.moveTo(0,0);
    if (autumn) ctx.bezierCurveTo(-.76,-.12,-.46,-.67,0,-1);
    else {
      ctx.quadraticCurveTo(-.53,-.18,-.27,-.31);
      ctx.quadraticCurveTo(-.68,-.56,-.24,-.62);
      ctx.quadraticCurveTo(-.42,-.83,0,-1);
    }
    ctx.bezierCurveTo(.25,-.69,.79,-.06,0,0); ctx.fill();
    ctx.fillStyle="rgba(255,245,165,.23)";
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-1);
    ctx.bezierCurveTo(.25,-.69,.79,-.06,0,0); ctx.fill(); ctx.restore();
  }
}

function bark(c) {
  const r = random(911);
  c.fillStyle="#d8d6bd"; c.fillRect(0,0,1024,512);
  for(let i=0;i<19000;i++) {
    const x=r()*1024,y=r()*512;
    c.fillStyle = i%3 ? "rgba(85,103,82,.058)" : "rgba(255,253,233,.16)";
    c.fillRect(x,y,r()*23,r()**5*16+1);
    if(i%11===0) {
      c.fillStyle="rgba(56,48,39,"+(.12+r()*.47)+")";
      c.fillRect(x,y,2+26*r()**3,.4+r());
    }
  }
  for(let i=0;i<19;i++) {
    c.save(); c.translate(50+r()*924,25+r()*460); c.rotate((r()-.5)*.25);
    const w=10+26*r(); c.scale(w,w*(.32+r()*.45));
    for(let j=0;j<6;j++) {
      c.fillStyle=j===5?"#211e1a":"rgba(61,55,44,.27)";
      c.beginPath(); c.moveTo(-1.45,.41); c.quadraticCurveTo(-.1,-1.4+r()*.46,1.36,.35);
      c.quadraticCurveTo(0,-.21+r()*.86,-1.45,.41); c.fill();
    }
    c.fillStyle="#39332c"; c.beginPath(); c.ellipse(0,.06,.42,.57,0,0,7); c.fill();
    c.restore();
  }
}

export async function treeSheet(aniso) {
  const canvas=document.createElement("canvas"); canvas.width=canvas.height=2048;
  const c=canvas.getContext("2d");
  for(let i=0;i<11;i++) {
    c.save(); c.translate(i%4*512,(i>>2)*512);
    c.beginPath(); c.rect(4,4,504,504); c.clip();
    spray(c,i); c.restore(); await pause();
  }
  for (const id of [11,14,15]) {
    c.save(); c.translate(id%4*512,(id>>2)*512);
    undergrowth(c,id); c.restore(); await pause();
  }
  c.save(); c.translate(0,1536); bark(c); c.restore();
  const t=new THREE.CanvasTexture(canvas);
  t.flipY=false; t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=aniso;
  return t;
}

// Append indexed geometry without changing the attribute formats used by withThin.
function builder(g) {
  const extra={position:[],normal:[],color:[],luv:[],flex:[]}, indices=[];
  const start=g.attributes.position.count;
  function point(p,n,c,u=-1,v=0,f=0) {
    extra.position.push(p.x,p.y,p.z); extra.normal.push(n.x,n.y,n.z);
    extra.color.push(...c); extra.luv.push(u,v); extra.flex.push(f);
    return start+extra.flex.length-1;
  }
  function rod(a,b,w,end,color,sides=3) {
    const axis=b.clone().sub(a).normalize();
    const u=new V(0,0,1).cross(axis).normalize(), v=axis.clone().cross(u);
    const base=start+extra.flex.length;
    for(let i=0;i<sides;i++) {
      const t=i*2*Math.PI/sides, n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
      point(a.clone().addScaledVector(n,w),n,color);
      point(b.clone().addScaledVector(n,end),n,color);
      const j=base+i*2,k=base+(i+1)%sides*2;
      indices.push(j,k,j+1,k,k+1,j+1);
    }
  }
  function fan(a,b,side,color,id) {
    const n=b.clone().sub(a).normalize(); n.y+=.38; n.normalize();
    const start=point(a.clone().sub(side),n,color,2+(id%4+.006)/4,((id>>2)+.994)/4,.03);
    point(a.clone().add(side),n,color,2+(id%4+.994)/4,((id>>2)+.994)/4,.03);
    point(b.clone().add(side),n,color,2+(id%4+.994)/4,((id>>2)+.006)/4,.88);
    point(b.clone().sub(side),n,color,2+(id%4+.006)/4,((id>>2)+.006)/4,.88);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function frond(dir,side,end) {
    let previous;
    for(let j=0;j<=3;j++) {
      const t=j/3, mid=end.clone().multiplyScalar(t);
      mid.y+=.12*Math.sin(t*Math.PI);
      const normal=dir.clone().multiplyScalar(.85*t-.21); normal.y=.79; normal.normalize();
      const tint=[.72+.27*t,.79+.28*t,.62+.15*t];
      const a=point(mid.clone().sub(side),normal,tint,2.752,.748-.246*t,t*.53);
      point(mid.clone().add(side),normal,tint,2.998,.748-.246*t,t*.53);
      if(j) indices.push(previous,previous+1,a,a,previous+1,a+1);
      previous=a;
    }
  }
  function finish(keep) {
    for(const [key,data] of Object.entries(extra)) {
      const attr=g.attributes[key], arr=new attr.array.constructor(attr.array.length+data.length);
      arr.set(attr.array);
      const scale=attr.normalized?(arr instanceof Int8Array?127:255):1;
      for(let i=0;i<data.length;i++) arr[attr.array.length+i]=attr.normalized ? Math.round(data[i]*scale) : data[i];
      g.setAttribute(key,new THREE.BufferAttribute(arr,attr.itemSize,attr.normalized));
    }
    g.setIndex(keep.concat(indices)); g.computeBoundingBox(); g.boundingSphere=null;
    return g;
  }
  return {point,rod,fan,frond,finish};
}

// Keep every attachment to the scanned scaffold, including street-tree cuts.
// Cup the curved sprays and turn their normals around the central vein.
function broadleaf(g,v,bush) {
  const {position:p,normal:n,luv:u,color:c}=g.attributes;
  g.computeBoundingBox();
  const H=g.boundingBox.max.y, q=new V();
  // Quantized UVs at a tile edge may round into its neighbour. Resolve
  // each triangle from its centre before replacing any corner coordinates.
  const idx=g.index.array, cells=new Uint8Array(p.count);
  for(let j=0;j<idx.length;j+=3) {
    const a=idx[j],b=idx[j+1],d=idx[j+2];
    if(u.getX(a)<0) continue;
    const x=Math.min(3,Math.floor((u.getX(a)+u.getX(b)+u.getX(d))*4/3));
    const y=Math.min(3,Math.floor((u.getY(a)+u.getY(b)+u.getY(d))*4/3));
    cells[a]=cells[b]=cells[d]=x+4*y;
  }
  for(let i=0;i<p.count;i++) {
    if(u.getX(i)<0) continue;
    const a=cells[i]%4, b=cells[i]>>2;
    const x=THREE.MathUtils.clamp(u.getX(i)*4-a,0,1),y=THREE.MathUtils.clamp(u.getY(i)*4-b,0,1);
    const id=((a+b*3+v)%(bush?3:4))+(bush?8:4);
    u.setXY(i,2+(id%4+.006+.988*x)/4,((id>>2)+.006+.988*y)/4);
    const wing=x*2-1, roll=wing*(1-y);
    const dx=p.getX(i), dy=p.getY(i), dz=p.getZ(i);
    const curl=H*.026*roll;
    p.setXYZ(i,dx+curl*n.getX(i),Math.min(H,dy+curl*n.getY(i)),dz+curl*n.getZ(i));
    q.set(n.getX(i)+roll*.42,n.getY(i)+.27,n.getZ(i)-roll*.31).normalize();
    n.setXYZ(i,q.x,q.y,q.z);
    const value=.86+.26*(1-y)+.13*Math.abs(wing);
    c.setXYZ(i,c.getX(i)*value,c.getY(i)*value,c.getZ(i)*value);
  }
  g.computeBoundingBox();
  return g;
}

// Look only below the first live whorl. The median radius in a band
// around the centreline distinguishes the trunk wall from projecting fins.
function deadwood(g,v,low) {
  const {position:p,luv:u}=g.attributes, idx=g.index.array;
  g.computeBoundingBox();
  const H=g.boundingBox.max.y;
  let limit=H*.46;
  const radii=[];
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i), d=Math.hypot(p.getX(i),p.getZ(i));
    if(u.getX(i)>=0) limit=Math.min(limit,y);
    else if(u.getX(i)<-1.5 && y>.28 && y<H*.27 && d<.48) radii.push(d);
  }
  if(!radii.length || limit<.85) return g;
  radii.sort((a,b)=>a-b);
  const radius=Math.max(.07,radii[radii.length>>1]);
  const bins=new Map(), keep=[], b=builder(g);
  for(let j=0;j<idx.length;j+=3) {
    let tip=-1, reach=0;
    for(let k=j;k<j+3;k++) {
      const i=idx[k], y=p.getY(i);
      if(u.getX(i)>=0 || y>limit || y<.64) { tip=-1; break; }
      const d=Math.hypot(p.getX(i),p.getZ(i));
      if(d>reach) { reach=d; tip=i; }
    }
    if(tip<0 || reach<radius*1.65+.045) {
      keep.push(idx[j],idx[j+1],idx[j+2]); continue;
    }
    const a=Math.atan2(p.getZ(tip),p.getX(tip)), y=p.getY(tip);
    const key=Math.round(y*2)*16+Math.round(a*1.6);
    if(!bins.has(key) || bins.get(key).reach<reach) bins.set(key,{a,y,reach});
  }
  if(!bins.size) return g;
  const r=random(314+v), wood=[.135,.081,.042];
  if(!low) for(const {a,y,reach} of [...bins.values()].sort((a,b)=>b.reach-a.reach).slice(0,12)) {
    const dir=new V(Math.cos(a),0,Math.sin(a)), side=new V(-dir.z,0,dir.x);
    const base=new V(0,y+.04,0), broken=r()<.43;
    const length=broken ? radius+.08+r()*.17 : Math.min(reach,1.15);
    const bend=base.clone().addScaledVector(dir,length*.62);
    bend.y+=.035-r()*.08;
    const end=base.clone().addScaledVector(dir,length).addScaledVector(side,.08*r()-.04);
    end.y-=length*(.07+r()*.18);
    if(broken) b.rod(base,end,.047,.018,wood,4);
    else {
      b.rod(base,bend,.044,.021,wood);
      b.rod(bend,end,.022,.003,wood);
      const spur=bend.clone().lerp(end,.48).addScaledVector(side,.17);
      spur.y-=.083;
      b.rod(bend,spur,.013,.003,wood);
    }
  }
  return b.finish(keep);
}

function crown(g,type,v,low) {
  if(type==="fir" || type==="spruce" || type==="pine") return deadwood(g,v,low);
  if(type==="oak" || type==="bush") return broadleaf(g,v,type==="bush");
  if(type!=="aspen" && type!=="birch") return g;
  g.computeBoundingBox();
  const H=g.boundingBox.max.y, r=random(101+v), b=builder(g);
  const {position:p,luv:u,color:c}=g.attributes, keep=[];
  if(!g.index) g.setIndex(Array.from({length:p.count},(_,i)=>i));
  // Keep the actual stem down to its foot. Discard only the old leaf faces.
  for(let j=0;j<g.index.count;j+=3) {
    const i=g.index.array[j];
    if(u.getX(i)<0) keep.push(i,g.index.array[j+1],g.index.array[j+2]);
  }
  for(let j=0;j<p.count;j++) {
    if(u.getX(j)>=0) continue;
    if(u.getX(j)<-1.5 || Math.hypot(p.getX(j),p.getZ(j))<.27) {
      u.setXY(j,-6,0);
      c.setXYZ(j,.84,.86,.79);
    }
  }
  const gold=[[.85,.52,.047],[.62,.61,.065],[.91,.39,.036],[.82,.64,.075],[.51,.56,.062],[.92,.55,.04]][v%6];
  const twig=[.19,.127,.07];
  for(let i=0;i<22;i++) {
    const t=i/22, angle=i*2.4+r()*.48, dir=new V(Math.cos(angle),0,Math.sin(angle));
    const side=new V(-dir.z,0,dir.x);
    const y=H*(.35+.51*t), reach=H*(.115+.062*r())*(1-.72*t*t);
    const root=new V(0,y,0), elbow=root.clone().addScaledVector(dir,reach*.56);
    elbow.y+=H*(.035+.034*r());
    const tip=elbow.clone().addScaledVector(dir,.44*reach);
    tip.y=Math.min(H*.94,elbow.y+H*(.07+.057*r()));
    if(!low) { b.rod(root,elbow,.041-.021*t,.021,twig); b.rod(elbow,tip,.022,.005,twig); }
    for(let j=-1;j<=1;j++) {
      const fork=elbow.clone().lerp(tip,.72+.23*r()).addScaledVector(side,j*reach*.34);
      const a=fork.clone().lerp(elbow,.34);
      if(!low && j) b.rod(elbow,fork,.014,.004,twig);
      const d=H*(.125+.048*r())*(1-.3*t);
      const end=a.clone().addScaledVector(dir,d*(.25+.43*r())).addScaledVector(side,d*j*.43);
      end.y=Math.min(H,a.y+d*(.65+r()*.38));
      if(i===21 && !j) end.y=H;
      const across=side.clone().multiplyScalar(.55*d).addScaledVector(dir,-j*.29*d);
      across.y=(r()-.5)*Math.min(.44*d,2*(H-end.y));
      const color=gold.map(x=>x*(.76+.24*t+.09*j));
      if(!low || j || i===21) b.fan(a,end,across.multiplyScalar(low?1.19:1),color,(i+j+5)%4);
    }
  }
  return b.finish(keep);
}

// Both distance versions get the same habit. Leave extra clearance for
// the smallest instances and the vertical scale variation within a batch.
export function refine(g,type,v,low) {
  crown(g,type,v,low);
  if(!["oak","aspen","birch","juniper","pine","spruce","fir","pinyon"].includes(type)) return g;
  const p=g.attributes.position;
  g.computeBoundingBox();
  const H=g.boundingBox.max.y, start=4.25;
  if(H<=start) return g;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if(y<=start) continue;
    const t=(y-start)/(H-start), ramp=Math.min(1,t*4);
    let width=1,bend=0;
    switch(v%6) {
      case 0: width-=.21*ramp; break;
      case 1: width+=.16*ramp; break;
      case 2: width-=ramp*(.18-.18*Math.tanh(x)); break;
      case 3: bend=(y-start)*.113; break;
      case 4: bend=(y-start)*.086*Math.sin(t*4.1); break;
      case 5: bend=.075*H*Math.max(0,t*2-1)*Math.tanh(x*1.7); break;
    }
    p.setXYZ(i,x*width+bend,y,z*width);
  }
  g.computeBoundingBox();
  return g;
}

// Snags and logs come from buildPlant. Find the broken end on the
// existing wood instead of assuming all generators use the same length.
export function weather(g,type,v,low) {
  if(type!=="snag" && type!=="log") return g;
  const lying=type==="log", {position:p,color:c,normal:n}=g.attributes;
  g.computeBoundingBox();
  const box=g.boundingBox, axis=lying?"x":"y", center=box.getCenter(new V());
  const r=random(377+v), b=builder(g), end=center.clone(), foot=center.clone();
  end[axis]=box.max[axis]; foot[axis]=box.min[axis];
  const radius=lying ? Math.min(.19,(box.max.y-box.min.y)*.37) : .095;
  let best=Infinity;
  for(let i=0;i<p.count;i++) {
    const q=new V().fromBufferAttribute(p,i), dist=box.max[axis]-q[axis];
    if(dist<best) { best=dist; end.copy(q); }
    const patch=Math.sin(q[axis]*5+q.z*14)+.45*Math.sin(q[axis]*17);
    const moss=THREE.MathUtils.smoothstep(patch,.06,1.18)*
      (lying ? Math.max(0,n.getY(i)) : Math.max(0,1-q.y*.53));
    c.setXYZ(i,c.getX(i)*(1-.44*moss)+.042*moss,c.getY(i)+.082*moss,c.getZ(i)*(1-.46*moss));
  }
  if(low) return g;
  const along=lying?new V(1,0,0):new V(0,1,0);
  if(lying) {
    end.y=foot.y=center.y; end.z=foot.z=center.z;
  }
  for(let j=0;j<9;j++) {
    const a=j*2.4, rim=new V(lying?0:Math.cos(a),lying?Math.cos(a):0,Math.sin(a));
    const split=end.clone().addScaledVector(rim,radius*r()*.74).addScaledVector(along,-.14);
    const splinter=split.clone().addScaledVector(along,.15+r()*.24).addScaledVector(rim,.036);
    if(!lying) splinter.y=Math.min(box.max.y,splinter.y);
    b.rod(split,splinter,radius*.33,.003,[.43,.27,.12]);
    if(lying) {
      const torn=foot.clone().addScaledVector(rim,radius*(1.25+1.24*r()));
      torn.y=Math.max(box.min.y,torn.y);
      torn.x-=r()*.22;
      b.rod(foot,torn,.056,.013,[.103,.063,.033]);
    }
    const peel=end.clone().addScaledVector(along,-.18-r()*.54).addScaledVector(rim,.76*radius);
    b.rod(peel,peel.clone().addScaledVector(along,.15).addScaledVector(rim,.075),.037,.009,[.215,.121,.059]);
  }
  return b.finish(g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i));
}

function undergrowth(c,id) {
  const r=random(id*161);
  if(id===11) {
    c.strokeStyle="#bfca77"; c.lineWidth=3;
    c.beginPath(); c.moveTo(256,500); c.lineTo(256,14); c.stroke();
    for(let j=0;j<31;j++) for(const side of [-1,1]) {
      const t=j/31, y=480-t*454, len=(.81+.18*r())*215*Math.sin((.13+.87*t)*Math.PI)**.8;
      c.save(); c.translate(256,y); c.scale(side,1); c.rotate(-.15-t*.52);
      c.lineWidth=1.6; c.beginPath(); c.moveTo(0,0); c.lineTo(len,0); c.stroke();
      for(let k=0;k<len;k+=5) for(const sign of [-1,1]) {
        c.fillStyle=sign>0?"#a0b489":"#c4cc95";
        c.beginPath(); c.ellipse(k+3,sign*4,7,2.8,sign*.87,0,7); c.fill();
      }
      c.restore();
    }
    return;
  }
  for(let i=0;i<(id===14?128:510);i++) {
    const angle=r()*Math.PI*2, d=225*Math.sqrt(r());
    c.save(); c.translate(256+Math.cos(angle)*d,256+Math.sin(angle)*d);
    c.rotate(r()*6.28);
    const v=Math.floor(102+95*r());
    c.fillStyle='rgb('+v+','+(v-10)+','+(v-25)+')';
    if(id===15) c.fillRect(-11,0,23+r()*9,1.8);
    else {
      c.beginPath(); c.ellipse(0,0,7+5*r(),5+r()*3,0,0,7); c.fill();
      c.fillStyle="#805433"; c.fillRect(-13,0,21,1.3);
    }
    c.restore();
  }
}

// Shared low relief patches, tilted to the local grade by Forest.add.
export function groundShape(type,v) {
  const g=new THREE.BufferGeometry();
  for(const [k,n] of Object.entries({position:3,normal:3,color:3,luv:2,flex:1}))
    g.setAttribute(k,new THREE.Float32BufferAttribute([],n));
  const b=builder(g), r=random(442+v), fern=type==="fern", pine=type==="duff";
  if(fern) {
    for(let i=0;i<10;i++) {
      const a=i*2.4+r()*.42, length=.27+r()*.31;
      const dir=new V(Math.cos(a),0,Math.sin(a)), side=new V(-dir.z,0,dir.x);
      const end=dir.clone().multiplyScalar(length); end.y=.62-length*.84;
      b.frond(dir,side.multiplyScalar(.075+.066*r()),end);
    }
    return b.finish([]);
  }
  const color=[1,1,1], wood=[.46,.55,.65];
  b.fan(new V(0,.012,-.85),new V(0,.014,.85),new V(.85,0,0),color,pine?15:14);
  for(let i=0;i<3;i++) {
    const a=2.1*i+r(), dir=new V(Math.cos(a),0,Math.sin(a));
    const knee=dir.clone().multiplyScalar(.29); knee.y=.026;
    const tip=dir.multiplyScalar(.47+.23*r()); tip.z+=.068;
    b.rod(new V(0,.014,0),knee,.052,.031,wood);
    b.rod(knee,tip,.03,.004,wood);
  }
  const fork=new V(.39,.025,.33);
  b.rod(new V(.14,.022,.58),fork,.016,.01,wood);
  b.rod(fork,new V(.63,.02,.24),.01,.004,wood);
  b.rod(fork,new V(.47,.018,.19),.009,.002,wood);
  if(pine) for(let i=0;i<2;i++) {
    const x=-.36+i*.13, z=-.28-i*.16;
    b.rod(new V(x,.031,z),new V(x+.082,.035,z+.053),.037,.01,[1.4,1.1,.83],5);
  }
  b.finish([]);
  g.attributes.flex.array.fill(0);
  for(let i=0;i<4;i++) g.attributes.normal.setXYZ(i,0,1,0);
  return g;
}
