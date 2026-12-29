// High only. Paint twig sprays once, sharing the same alpha in colour and shadow passes.
import * as THREE from "../vendor/three.module.min.js";
const V = THREE.Vector3;
const random = seed => () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
const pause = () => new Promise(resolve => requestAnimationFrame(resolve));

// In the spray tiles green carries brightness. Red and blue encode
// the two slopes of each leaf, linearized on upload by the sRGB texture.
const encode = Array.from({length:257},(_,i)=>Math.round(255*(1.055*(i/256)**(1/2.4)-.055)));
function pigment(x,z,light) {
  const channel=s=>encode[Math.max(1,Math.min(256,Math.round(128+112*s)))];
  return 'rgb('+channel(x)+','+light+','+channel(z)+')';
}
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
  ctx.strokeStyle=pigment(0,0,76);
  for(const [path,width] of paths) { ctx.lineWidth=width; ctx.stroke(path); }
  ctx.restore();
  for (const [x,y,a,t] of leaves) {
    const size = (autumn ? 8.6 : id<8 ? 10.8 : 8.8)*(1+t*.79);
    ctx.save(); ctx.translate(256+(x-256)*sx,492+(y-492)*sy);
    ctx.rotate(a); ctx.scale(size*(.32+r()*.58),size);
    const v = Math.round(117+r()*62);
    // Opposite halves of the blade catch light at different angles.
    const tilt=(t-.5)*1.13, twist=(r()-.5)*.82;
    const dx=Math.sin(a)*tilt+Math.cos(a)*twist;
    const dz=Math.cos(a)*tilt-Math.sin(a)*twist;
    const fold=.19+r()*.14;
    ctx.fillStyle=pigment(dx-fold*Math.cos(a),dz+fold*Math.sin(a),v);
    ctx.beginPath(); ctx.moveTo(0,0);
    if (autumn) ctx.bezierCurveTo(-.76,-.12,-.46,-.67,0,-1);
    else {
      ctx.quadraticCurveTo(-.53,-.18,-.27,-.31);
      ctx.quadraticCurveTo(-.68,-.56,-.24,-.62);
      ctx.quadraticCurveTo(-.42,-.83,0,-1);
    }
    ctx.bezierCurveTo(.25,-.69,.79,-.06,0,0); ctx.fill();
    ctx.fillStyle=pigment(dx+fold*Math.cos(a),dz-fold*Math.sin(a),v+11);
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

// Downsample the actual painted alpha. At each mip choose the quantile
// giving the same area as the full-size cutout, leaving open sky open.
// Work on one tile each frame alongside its painting.
function coverage(c,id,cuts) {
  const rgba=c.getImageData(id%4*512,(id>>2)*512,512,512).data;
  const alpha=new Uint8Array(512*512);
  let solid=0;
  for(let i=0;i<alpha.length;i++) {
    alpha[i]=rgba[4*i+3];
    if(alpha[i]>=128) solid++;
  }
  const target=solid/alpha.length;
  cuts[id*8]=.5;
  for(let m=1,n=512;m<=7;m++,n>>=1) {
    const hist=new Uint32Array(256);
    let dst=0;
    for(let y=0;y<n;y+=2) for(let x=0;x<n;x+=2) {
      const i=y*n+x;
      const a=(alpha[i]+alpha[i+1]+alpha[i+n]+alpha[i+n+1]+2)>>2;
      hist[a]++; alpha[dst++]=a;
    }
    let k=255,count=0;
    while(k>0 && count+hist[k]<target*dst) count+=hist[k--];
    cuts[id*8+m]=Math.max(.075,Math.min(.57,k/255));
  }
}

export async function treeSheet(aniso,cuts) {
  const canvas=document.createElement("canvas"); canvas.width=canvas.height=2048;
  const c=canvas.getContext("2d",{willReadFrequently:true});
  for(let i=0;i<11;i++) {
    c.save(); c.translate(i%4*512,(i>>2)*512);
    c.beginPath(); c.rect(4,4,504,504); c.clip();
    spray(c,i); c.restore(); coverage(c,i,cuts); await pause();
  }
  for (const id of [11,14,15]) {
    c.save(); c.translate(id%4*512,(id>>2)*512);
    c.beginPath(); c.rect(5,5,502,502); c.clip();
    undergrowth(c,id); c.restore(); coverage(c,id,cuts); await pause();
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
    const u=(Math.abs(axis.z)>.95 ? new V(1,0,0) : new V(0,0,1)).cross(axis).normalize(), v=axis.clone().cross(u);
    const base=start+extra.flex.length;
    for(let i=0;i<sides;i++) {
      const t=i*2*Math.PI/sides, n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
      point(a.clone().addScaledVector(n,w),n,color);
      point(b.clone().addScaledVector(n,end),n,color);
      const j=base+i*2,k=base+(i+1)%sides*2;
      indices.push(j,k,j+1,k,k+1,j+1);
    }
  }
  function fan(a,b,side,color,id,fold=0) {
    const axis=b.clone().sub(a).normalize();
    const n=axis.clone(); n.y+=.38; n.normalize();
    const along=side.clone().normalize();
    const depth=axis.clone().cross(along).normalize().multiplyScalar(fold);
    const base=start+extra.flex.length, sections=fold?2:1;
    for(let i=0;i<=sections;i++) {
      const t=i/sections, x=2+(id%4+.006+.988*t)/4, y=(id>>2)/4;
      const offset=side.clone().multiplyScalar(t*2-1);
      const normal=n.clone().addScaledVector(along,(t-.5)*.93).normalize();
      const tip=b.clone().add(offset);
      if(i===1 && fold) tip.add(depth);
      point(a.clone().add(offset),normal,color,x,y+.2485,.02);
      point(tip,normal,color,x,y+.0015,.88);
      const j=base+2*i;
      if(i) indices.push(j-2,j,j+1,j-2,j+1,j-1);
    }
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
  // A lifted sheet of bark with a lighter inner edge.
  function peel(origin,axis,rim,w,len) {
    const side=axis.clone().cross(rim).multiplyScalar(w);
    const base=start+extra.flex.length;
    for(let j=0;j<3;j++) {
      const t=j*.5, at=origin.clone().addScaledVector(axis,t*len)
        .addScaledVector(rim,t*t*.069);
      const n=rim.clone().addScaledVector(axis,-t*.62).normalize();
      const tint=j===2?[.34,.204,.102]:[.137,.078,.043];
      point(at.clone().addScaledVector(side,-1+t*.67),n,tint);
      point(at.clone().addScaledVector(side,.86-t*.19).addScaledVector(axis,-.029*t),n,tint);
      const k=base+j*2;
      if(j) indices.push(k-2,k-1,k,k,k-1,k+1);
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
  return {point,rod,fan,frond,peel,finish};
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
    // Pin the apex and attachment, even on cards whose normals lean down.
    const curl=Math.min(H*.026,Math.max(0,H-dy))*roll;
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
  const fold=new Set(), protect=new Uint8Array(p.count);
  for(let j=0;j<idx.length;j+=3) {
    let tip=-1, reach=0;
    for(let k=j;k<j+3;k++) {
      const i=idx[k], y=p.getY(i);
      if(u.getX(i)>=0 || y>limit || y<.64) { tip=-1; break; }
      const d=Math.hypot(p.getX(i),p.getZ(i));
      if(d>reach) { reach=d; tip=i; }
    }
    if(tip<0) {
      // Keep every vertex touching the foot or the live crown in place.
      for(let k=j;k<j+3;k++) protect[idx[k]]=1;
    }
    if(tip<0 || reach<radius*1.65+.045) {
      keep.push(idx[j],idx[j+1],idx[j+2]); continue;
    }
    // Preserve the collar triangles where a fin is part of the trunk
    // mesh. Fold them onto the stem instead of cutting holes through it.
    let attached=false;
    for(let k=j;k<j+3;k++) {
      const i=idx[k];
      if(Math.hypot(p.getX(i),p.getZ(i))<=radius*1.3+.02) attached=true;
      else fold.add(i);
    }
    if(attached) keep.push(idx[j],idx[j+1],idx[j+2]);
    const a=Math.atan2(p.getZ(tip),p.getX(tip)), y=p.getY(tip);
    const key=Math.round(y*2)*16+Math.round(a*1.6);
    if(!bins.has(key) || bins.get(key).reach<reach) bins.set(key,{a,y,reach});
  }
  if(!bins.size) return g;
  for(const i of fold) if(!protect[i]) {
    const x=p.getX(i),z=p.getZ(i), f=radius/Math.hypot(x,z);
    p.setXYZ(i,x*f,p.getY(i),z*f);
  }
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

// Drop the obsolete crown vertices too. Three uses every position for
// bounds, even when the index buffer references only the surviving wood.
function keepWood(g) {
  const {position:p,luv:u}=g.attributes;
  const remap=new Int32Array(p.count).fill(-1), source=[], keep=[];
  const count=g.index?g.index.count:p.count;
  for(let j=0;j<count;j+=3) {
    const first=g.index?g.index.array[j]:j;
    if(u.getX(first)>=0) continue;
    for(let k=j;k<j+3;k++) {
      const i=g.index?g.index.array[k]:k;
      if(remap[i]<0) { remap[i]=source.length; source.push(i); }
      keep.push(remap[i]);
    }
  }
  for(const [key,attr] of Object.entries(g.attributes)) {
    const n=attr.itemSize, data=new attr.array.constructor(n*source.length);
    for(let j=0;j<source.length;j++) for(let k=0;k<n;k++)
      data[j*n+k]=attr.array[source[j]*n+k];
    g.setAttribute(key,new THREE.BufferAttribute(data,n,attr.normalized));
  }
  g.setIndex(keep);
  return keep;
}

// Intersect the wood with a horizontal plane at the branch collar.
// Follow the closest continuous stem, even when the scanned trunk bends.
function stemAt(p,idx,y,last) {
  let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
  for(let j=0;j<idx.length;j+=3) for(let k=0;k<3;k++) {
    const a=idx[j+k], b=idx[j+(k+1)%3], ay=p.getY(a), by=p.getY(b);
    if((ay<=y)===(by<=y)) continue;
    const t=(y-ay)/(by-ay);
    const x=p.getX(a)+(p.getX(b)-p.getX(a))*t;
    const z=p.getZ(a)+(p.getZ(b)-p.getZ(a))*t;
    if((x-last.x)**2+(z-last.z)**2>.32**2) continue;
    left=Math.min(left,x); right=Math.max(right,x);
    front=Math.min(front,z); back=Math.max(back,z);
  }
  return right<left ? null : new V((left+right)*.5,y,(front+back)*.5);
}

function crown(g,type,v,low) {
  if(type==="fir" || type==="spruce" || type==="pine") return deadwood(g,v,low);
  if(type==="oak" || type==="bush") return broadleaf(g,v,type==="bush");
  if(type!=="aspen" && type!=="birch") return g;
  g.computeBoundingBox();
  const H=g.boundingBox.max.y, r=random(101+v), keep=keepWood(g);
  const b=builder(g), {position:p,luv:u,color:c}=g.attributes;
  for(let j=0;j<p.count;j++) {
    // Keep the material tag constant across each original face.
    if(u.getX(j)<-1.5 || type==="birch") {
      u.setXY(j,-6,0);
      c.setXYZ(j,.84,.86,.79);
    }
  }
  const twig=[.19,.127,.07];
  let last=new V();
  for(let i=0;i<22;i++) {
    const t=i/21, angle=i*2.4+r()*.58, dir=new V(Math.cos(angle),0,Math.sin(angle));
    const side=new V(-dir.z,0,dir.x);
    const y=H*(.345+.535*t), reach=H*(.097+.074*r())*(1-.77*t*t);
    const collar=stemAt(p,keep,y,last);
    const root=collar || new V(last.x,y,last.z);
    if(!collar && !low) b.rod(last,root,.033,.022,twig);
    last=root;
    const elbow=root.clone().addScaledVector(dir,reach*.55);
    elbow.y+=H*(.022+.032*r());
    if(!low) b.rod(root,elbow,.042-.022*t,.017,twig);
    // The same sprays at both distances. Near leaves fold along their
    // central vein. At distance the flat chord keeps exactly the same tips.
    for(let j=-1;j<=1;j++) {
      if(!j && i%4!==1) continue;
      const fork=elbow.clone().addScaledVector(dir,reach*(.27+.25*r()))
        .addScaledVector(side,j*reach*(.16+.19*r()));
      fork.y=Math.min(.939*H,elbow.y+H*(.03+.049*r()));
      if(!low) b.rod(elbow,fork,.017,.0035,twig);
      const d=H*(.14+.048*r())*(1-.32*t);
      const end=fork.clone().addScaledVector(dir,d*(.27+.48*r())).addScaledVector(side,d*j*.42);
      end.y=Math.min(H,fork.y+d*(.61+r()*.31));
      if(i===21 && !j) end.y=H;
      const across=side.clone().multiplyScalar(.54*d).addScaledVector(dir,-j*.29*d);
      across.y=(r()-.5)*Math.min(.51*d,2*(H-end.y));
      const light=.76+.21*t+.12*r();
      const color=[light,light,light];
      const fold=Math.min(d*(.09+.08*r()),H-end.y);
      b.fan(fork,end,across,color,(i+j+5)%4,low?0:fold);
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
  const tipCenter=new V();
  let tipCount=0;
  for(let i=0;i<p.count;i++) {
    const q=new V().fromBufferAttribute(p,i), dist=box.max[axis]-q[axis];
    if(dist<best) { best=dist; end.copy(q); }
    if(!lying && dist<.065) { tipCenter.add(q); tipCount++; }
    const patch=Math.sin(q[axis]*5+q.z*14)+.45*Math.sin(q[axis]*17);
    const moss=THREE.MathUtils.smoothstep(patch,.06,1.18)*
      (lying ? Math.max(0,n.getY(i)) : Math.max(0,1-q.y*.53));
    c.setXYZ(i,c.getX(i)*(1-.44*moss)+.042*moss,c.getY(i)+.082*moss,c.getZ(i)*(1-.46*moss));
  }
  if(low) return g;
  if(tipCount) {
    end.copy(tipCenter).multiplyScalar(1/tipCount);
    end.y=box.max.y;
    // Recess the end grain unevenly so pale shards actually break the
    // outline. Leave one high point and keep everything below it.
    let high=false;
    for(let i=0;i<p.count;i++) if(p.getY(i)>Math.max(4.25,box.max.y-.065)) {
      if(!high && p.getY(i)===box.max.y) { high=true; continue; }
      const a=Math.atan2(p.getZ(i)-end.z,p.getX(i)-end.x);
      p.setY(i,p.getY(i)-.075-.045*Math.cos(a*5));
    }
  }
  const along=lying?new V(1,0,0):new V(0,1,0);
  if(lying) {
    end.y=foot.y=center.y; end.z=foot.z=center.z;
  }
  for(let j=0;j<9;j++) {
    const a=j*2.4, rim=new V(lying?0:Math.cos(a),lying?Math.cos(a):0,Math.sin(a));
    const split=end.clone().addScaledVector(rim,radius*r()*.74).addScaledVector(along,-.14);
    const splinter=split.clone().addScaledVector(along,lying ? .15+r()*.24 : .055+r()*.092).addScaledVector(rim,.036);
    if(!lying) splinter.y=Math.min(box.max.y,splinter.y);
    b.rod(split,splinter,radius*.33,.003,[.43,.27,.12]);
    if(lying) {
      const torn=foot.clone().addScaledVector(rim,radius*(1.25+1.24*r()));
      torn.y=Math.max(box.min.y,torn.y);
      torn.x-=r()*.22;
      b.rod(foot,torn,.056,.013,[.103,.063,.033]);
    }
    if(j%2===0) {
      const edge=end.clone().addScaledVector(along,-.29-r()*.54).addScaledVector(rim,.86*radius);
      b.peel(edge,along,rim,.019+.027*r(),.12+.115*r());
    }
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
  // Small groups in the lee of the roots, broken up by bare ground.
  const drift=Array.from({length:7},(_,i)=>{
    const a=i*2.4+r()*.53, d=72+93*r();
    return [Math.cos(a)*d,Math.sin(a)*d];
  });
  for(let i=0;i<(id===14?122:544);i++) {
    const angle=r()*Math.PI*2, clump=i%4!==0, d=(clump?67:221)*Math.sqrt(r());
    const [x,y]=clump?drift[i%7]:[0,0];
    c.save(); c.translate(256+x+Math.cos(angle)*d,256+y+Math.sin(angle)*d);
    c.rotate(r()*6.28);
    const v=Math.floor(102+95*r());
    c.fillStyle='rgb('+v+','+(v-10)+','+(v-25)+')';
    if(id===15) c.fillRect(-11,0,23+r()*9,1.8);
    else {
      c.scale(.63+.48*r(),.38+.67*r());
      c.beginPath(); c.moveTo(-10,0);
      c.bezierCurveTo(-14,-9,2,-10,13,0);
      c.bezierCurveTo(1,6,-8,11,-10,0); c.fill();
      c.fillStyle="rgba(71,42,19,.44)";
      c.beginPath(); c.moveTo(-10,0); c.lineTo(10,0);
      c.bezierCurveTo(1,6,-8,11,-10,0); c.fill();
      c.fillStyle="#967358"; c.fillRect(-15,0,24,1.1);
    }
    c.restore();
  }
  // Overlapping woody cone scales, with a narrow contact shadow.
  if(id===15) for(const [x,y] of [[122,205],[310,384],[389,147]]) {
    c.save(); c.translate(x,y); c.rotate(6.28*r());
    c.fillStyle="#473529"; c.beginPath(); c.ellipse(1,2,17,8,0,0,7); c.fill();
    for(let j=0;j<7;j++) {
      const w=6*Math.sin((j+1)*Math.PI/8)**.5;
      for(let k=-1;k<=1;k++) {
        c.fillStyle=k===0?"#cfac82":"#997353";
        c.beginPath(); c.ellipse(13-j*4,k*w*.82,4.1,2.2,k*.48,0,7); c.fill();
        c.fillStyle="#58391e"; c.fillRect(10-j*4,k*w*.82+1,4,1);
      }
    }
    c.restore();
  }
}

// Shared low relief patches, tilted to the local grade by Forest.add.
export function groundShape(type,v) {
  const g=new THREE.BufferGeometry();
  for(const [k,n] of Object.entries({position:3,normal:3,color:3,luv:2,flex:1}))
    g.setAttribute(k,new THREE.Float32BufferAttribute([],n));
  const b=builder(g), r=random(442+v), fern=type==="fern";
  if(fern) {
    for(let i=0;i<10;i++) {
      const a=i*2.4+r()*.42, length=.27+r()*.31;
      const dir=new V(Math.cos(a),0,Math.sin(a)), side=new V(-dir.z,0,dir.x);
      const end=dir.clone().multiplyScalar(length); end.y=.62-length*.84;
      b.frond(dir,side.multiplyScalar(.075+.066*r()),end);
    }
    return b.finish([]);
  }
  const color=[1,1,1], wood=[.61,.71,.69];
  b.fan(new V(0,.012,-.85),new V(0,.014,.85),new V(-.85,0,0),color,14);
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

  b.finish([]);
  g.attributes.flex.array.fill(0);
  for(let i=0;i<4;i++) g.attributes.normal.setXYZ(i,0,1,0);
  return g;
}
