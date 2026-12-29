// High only. Paint twig sprays once, sharing the same alpha in colour and shadow passes.
import * as THREE from "../vendor/three.module.min.js";
import { letGo } from "./quality.js";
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
      if ((!level && j>1) || (level===1 && j>4 && r()<(autumn?.45:.8))) leaves.push([x,y,angle+(j%2?1:-1)*(.48+r()),r()]);
    }
    paths.push([path,width]);
    if (level) for (let j=-1;j<=1;j++)
      shoot(x,y,angle+j*(.42+r()*.4),len*(.46+r()*.3),width*.57,level-1);
  }
  // Several fans off a single rachis. Keep the gaps between the fans open.
  for (let i=-3;i<=3;i++) {
    const a = i*.235+(r()-.5)*.2;
    shoot(256,492,a, (105+74*r())*(1-.1*Math.abs(i)),3,3);
  }
  // Fit the outermost tips inside the gutter.
  const sx = 221/Math.max(221,...leaves.map(l=>Math.abs(l[0]-256)));
  const sy = 452/Math.max(452,...leaves.map(l=>492-l[1]));
  ctx.save(); ctx.translate(256,492); ctx.scale(sx,sy); ctx.translate(-256,-492);
  ctx.strokeStyle=pigment(0,0,76);
  for(const [path,width] of paths) { ctx.lineWidth=width; ctx.stroke(path); }
  ctx.restore();
  for (const [x,y,a,t] of leaves) {
    const size = (autumn ? 8.8 : id<8 ? 12 : 9.6)*(1+t*.79);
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
  const t=letGo(new THREE.CanvasTexture(canvas));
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
      const tint=[.34+.2*t,.38+.2*t,.3+.1*t];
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
  const face=(a,b,c)=>indices.push(a,b,c);
  return {point,face,rod,fan,frond,peel,finish};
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

// The trunk's own middle and thickness at a height: branches only ever stick out, so in each direction the nearest wood is the wall.
function stem(p,idx,y,from) {
  const cut=[]; for(let j=0;j<idx.length;j+=3) for(let k=0;k<3;k++) {
    const a=idx[j+k], b=idx[j+(k+1)%3], ay=p.getY(a), by=p.getY(b); if((ay<=y)===(by<=y)) continue;
    const t=(y-ay)/(by-ay); cut.push([p.getX(a)+(p.getX(b)-p.getX(a))*t,p.getZ(a)+(p.getZ(b)-p.getZ(a))*t]);
  }
  let x=from.x, z=from.z, r=0;
  // high in the crown the scan is a thin stick of three or four sides
  if(cut.length<14) { const near=cut.filter(q=>Math.hypot(q[0]-x,q[1]-z)<.9); if(near.length<3) return null; x=near.reduce((a,q)=>a+q[0],0)/near.length; z=near.reduce((a,q)=>a+q[1],0)/near.length; return {x,y,z,r:near.map(q=>Math.hypot(q[0]-x,q[1]-z)).sort((a,b)=>a-b)[near.length>>1]}; }
  for(let pass=0;pass<5;pass++) {
    const wall=new Array(12).fill(Infinity);
    for(const [cx,cz] of cut) { const d=Math.hypot(cx-x,cz-z), k=Math.floor((Math.atan2(cz-z,cx-x)/Math.PI+1)*6)%12; if(d>.02) wall[k]=Math.min(wall[k],d); }
    const seen=wall.filter(d=>d<Infinity).sort((a,b)=>a-b); if(seen.length<6) return null;
    r=seen[seen.length>>1]; let dx=0,dz=0,n=0;
    for(let k=0;k<6;k++) if(wall[k]<r*1.6 && wall[k+6]<r*1.6) { const a=((k+.5)/6-1)*Math.PI, d=(wall[k]-wall[k+6])/2; dx+=Math.cos(a)*d; dz+=Math.sin(a)*d; n++; }
    if(n) { x+=dx/n; z+=dz/n; }
  }
  return {x,y,z,r};
}
// The scans' bare lower branches were simplified into flat slabs. Such a trunk is built again, round and tapering, along the
// middle of the scanned one, with thin dead branches where the slabs were. Needles stay. (The far shape has no slabs.)
function deadwood(g,v,low) {
  if(low) return g;
  const {position:p,luv:u,color:c}=g.attributes, idx=g.index.array, wood=[];
  for(let j=0;j<idx.length;j+=3) if(u.getX(idx[j])<-1.5) wood.push(idx[j],idx[j+1],idx[j+2]);
  g.computeBoundingBox(); const H=g.boundingBox.max.y; let top=0, leaf=H; const tint=[0,0,0]; let tag=null;
  for(let i=0;i<p.count;i++) { const x=u.getX(i); if(x>=0) leaf=Math.min(leaf,p.getY(i)); else if(x<-1.5) { tag ||= [x,u.getY(i)]; top=Math.max(top,p.getY(i)); } }
  if(!tag) return g;
  const line=[]; let at={x:0,z:0};
  for(let k=0;k<=26;k++) { const s=stem(p,wood,Math.max(.12,top*.985*k/26),at); if(s) line.push(at=s); }
  if(line.length && line[line.length-1].y<top*.9) return g;
  if(line.length<8) return g;
  // never thicker higher up, and no jumps where a slab hid the wall
  for(let k=1;k<line.length;k++) line[k].r=Math.min(line[k].r,line[k-1].r);
  for(let k=1;k<line.length-1;k++) { const a=line[k-1],b=line[k],d=line[k+1]; b.x=(a.x+2*b.x+d.x)/4; b.z=(a.z+2*b.z+d.z)/4; b.r=(a.r+2*b.r+d.r)/4; }
  const spot=y=>{ let k=1; while(k<line.length-1 && line[k].y<y) k++; const a=line[k-1],b=line[k],t=Math.max(0,Math.min(1,(y-a.y)/(b.y-a.y))); return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,r:a.r+(b.r-a.r)*t}; };
  const bins=new Map(); let slabs=0, n=0;
  for(let j=0;j<wood.length;j++) {
    const i=wood[j], y=p.getY(i), s=spot(y), x=p.getX(i)-s.x, z=p.getZ(i)-s.z, reach=Math.hypot(x,z);
    for(let k=0;k<3;k++) tint[k]+=c.array[i*3+k]; n++;
    if(y<.9 || y>H*.62 || reach<s.r*1.7+.05) continue;
    slabs++; const a=Math.atan2(z,x), key=Math.round(y*2.2)*16+Math.round(a*1.6); if(!bins.has(key) || bins.get(key).reach<reach) bins.set(key,{a,y,reach});
  }
  if(slabs<30) return g;      // (a young tree: nothing to mend)
  for(let k=0;k<3;k++) tint[k]/=n;
  const keep=keepOnly(g,x=>x>=0), b=builder(g), r=random(314+v), S=11, normal=new V(), up=new V();
  const rings=[{...line[0],y:-.25},...line]; let first=0;
  rings.forEach((s,k)=>{ for(let j=0;j<S;j++) {
    const a=j/S*6.2832, knob=1+.05*Math.sin(a*3+s.y*1.7+v)+.035*Math.sin(a*5-s.y*2.9), w=s.r*knob; normal.set(Math.cos(a),.04,Math.sin(a)).normalize();
    const i=b.point(up.set(s.x+Math.cos(a)*w,s.y,s.z+Math.sin(a)*w),normal,tint,tag[0],tag[1]); if(!k && !j) first=i;
    if(k) { const o=first+(k-1)*S, q=(j+1)%S; b.face(o+j,o+S+j,o+S+q); b.face(o+j,o+S+q,o+q); }
  } });
  const dead=[.105,.078,.056];
  for(const {a,y,reach} of [...bins.values()].sort((a,b)=>b.reach-a.reach).slice(0,26)) {
    const s=spot(y), dir=new V(Math.cos(a),0,Math.sin(a)), side=new V(-dir.z,0,dir.x), base=new V(s.x,y,s.z).addScaledVector(dir,s.r*.7);
    const long=r()<.35 ? .1+r()*.2 : Math.min(1.5,reach*(.8+r()*.75)), w=.011+.013*Math.min(1,long)+r()*.006;
    if(long<.32) { const end=base.clone().addScaledVector(dir,s.r*.3+long); end.y+=long*(r()*.6-.2); b.rod(base,end,w*1.25,w*.7,dead,4); continue; }
    const mid=base.clone().addScaledVector(dir,long*.55).addScaledVector(side,(r()-.5)*.16*long); mid.y-=long*(.02+r()*.12);
    const end=mid.clone().addScaledVector(dir,long*.5).addScaledVector(side,(r()-.5)*.34*long); end.y-=long*(.06+r()*.2);
    b.rod(base,mid,w,w*.62,dead,4); b.rod(mid,end,w*.62,.003,dead);
    for(let k=0;k<2;k++) { const o=(k?mid.clone().lerp(end,.4):base.clone().lerp(mid,.62+r()*.3)), q=o.clone().addScaledVector(dir,long*(.14+r()*.16)).addScaledVector(side,(k?1:-1)*long*(.13+r()*.18)); q.y-=long*r()*.14; b.rod(o,q,w*.42,.002,dead); }
  }
  return b.finish(keep);
}

// Drop the obsolete crown vertices too. Three uses every position for
// bounds, even when the index buffer references only the surviving wood.
const keepWood = g => keepOnly(g,x=>x<0);
function keepOnly(g,wanted) {
  const {position:p,luv:u}=g.attributes;
  const remap=new Int32Array(p.count).fill(-1), source=[], keep=[];
  const count=g.index?g.index.count:p.count;
  for(let j=0;j<count;j+=3) {
    const first=g.index?g.index.array[j]:j;
    if(!wanted(u.getX(first),j)) continue;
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
      const color=type==="birch"?[.085*light,.15*light,.03*light]:[light,light,light];      // (birches are in summer leaf; an aspen's gold is worked out by place, js/plants-high.js)
      const fold=Math.min(d*(.09+.08*r()),H-end.y);
      b.fan(fork,end,across,color,(i+j+5)%4+(type==="birch"?4:0),low?0:fold);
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
    c.strokeStyle="#8f8f5c"; c.lineWidth=7; c.beginPath(); c.moveTo(256,508); c.lineTo(256,10); c.stroke();
    for(let j=0;j<21;j++) for(const side of [-1,1]) {
      const t=j/20, y=452-t*436, len=236*Math.min(1,.42+t*2.6)*Math.pow(1-t,.72)+5, thick=11.5*(1-.55*t);
      c.save(); c.translate(256,y+side*3); c.scale(side,1); c.rotate(-.2-t*.45);
      const v=126+r()*44; c.fillStyle='rgb('+Math.round(v*.86)+','+Math.round(v)+','+Math.round(v*.66)+')';
      c.beginPath(); c.moveTo(0,-thick*.6);
      for(let k=1;k<=7;k++) c.quadraticCurveTo(len*(k-.35)/7,-thick*(1.15-k*.13),len*k/7,-thick*(.72-k*.1));
      for(let k=7;k>=1;k--) c.quadraticCurveTo(len*(k-.35)/7,thick*(1.15-k*.13),len*(k-1)/7,thick*(.72-(k-1)*.1));
      c.fill(); c.strokeStyle="rgba(214,222,160,.5)"; c.lineWidth=1.6; c.beginPath(); c.moveTo(0,0); c.lineTo(len*.9,0); c.stroke(); c.restore();
    }
    return;
  }
  // Small groups in the lee of the roots, broken up by bare ground.
  const drift=Array.from({length:7},(_,i)=>{
    const a=i*2.4+r()*.53, d=39+124*r();
    return [Math.cos(a)*d,Math.sin(a)*d];
  });
  for(let i=0;i<(id===15?1250:id===16?620:1250);i++) {
    const angle=r()*Math.PI*2, clump=i%3!==0, d=clump?88*Math.sqrt(r()):228*Math.pow(r(),.69);
    const [x,y]=clump?drift[i%7]:[0,0];
    const X=x+Math.cos(angle)*d, Y=y+Math.sin(angle)*d;
    const rim=Math.hypot(X,Y*1.12)+13*Math.sin(X*.047+Y*.03);
    if(rim>237) continue;
    c.save(); c.translate(256+X,256+Y);
    c.globalAlpha=Math.min(1,(237-rim)/63);
    c.rotate(r()*6.28);
    const v=Math.floor(84+118*r());
    c.fillStyle='rgb('+v+','+(v-10)+','+(v-25)+')';
    if(id===15) c.fillRect(-11,0,23+r()*9,1.8);
    else {
      const wet=id===16, age=r();
      c.scale((wet?1.3:.62)*(.72+.68*r()),(wet?.95:.62)*(.5+.71*r()));
      c.fillStyle=age<.18?(wet?"#758644":"#8a7358"):age<.33?(wet?"#a87f52":"#a8927a"):age<.6?"#6d5d50":c.fillStyle;
      if(wet) {
        const shine=c.createLinearGradient(0,-7,0,5);
        shine.addColorStop(0,c.fillStyle); shine.addColorStop(.35,age<.2?"#a5ab67":"#bc9876");
        shine.addColorStop(.55,c.fillStyle); shine.addColorStop(1,"#45362a");
        c.fillStyle=shine;
      }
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
  for(let i=0;i<13;i++) {
    c.save(); c.translate(128+256*r(),128+256*r()); c.rotate(6.28*r());
    c.beginPath(); c.moveTo(-29,-5); c.lineTo(0,0); c.lineTo(37,-8);
    c.moveTo(2,0); c.lineTo(18,11);
    c.lineWidth=4; c.strokeStyle="#4d392b"; c.stroke();
    c.translate(0,-1); c.lineWidth=1.45; c.strokeStyle="#bf9975"; c.stroke(); c.restore();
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
    for(let i=0;i<11;i++) {
      const a=i*2.4+r()*.42, length=.24+i*.026+r()*.12;
      const dir=new V(Math.cos(a),0,Math.sin(a)), side=new V(-dir.z,0,dir.x);
      const end=dir.clone().multiplyScalar(length); end.y=.62-length*.84;
      b.frond(dir,side.multiplyScalar(.085+.04*r()),end);
    }
    return b.finish([]);
  }
  const color=[1,1,1], wood=[.61,.71,.69];
  b.fan(new V(0,.055,-.85),new V(0,.055,.85),new V(-.8,0,0),color,v===2?28:14);
  if(!v) for(let i=0;i<3;i++) {
    const a=2.1*i+r(), dir=new V(Math.cos(a),0,Math.sin(a));
    const knee=dir.clone().multiplyScalar(.29); knee.y=.026;
    const tip=dir.multiplyScalar(.47+.23*r()); tip.z+=.068;
    b.rod(new V(0,.014,0),knee,.052,.031,wood);
    b.rod(knee,tip,.03,.004,wood);
  }
  if(v!==2) {
    const fork=new V(.39,.053,.33);
    b.rod(new V(.14,.049,.58),fork,.016,.01,wood);
    b.rod(fork,new V(.63,.051,.24),.01,.004,wood);
    b.rod(fork,new V(.47,.048,.19),.009,.002,wood);
  }
  b.finish([]);
  g.attributes.flex.array.fill(0);
  for(let i=0;i<4;i++) g.attributes.normal.setXYZ(i,0,1,0);
  return g;
}

// The second sheet occupies luv.y 1..2. Its red and blue carry the slope
// on each side of the vein, as on the original broadleaf sprays.
export async function wildSheet(aniso,cuts) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=2048;
  const c=canvas.getContext("2d",{willReadFrequently:true});
  for(const id of [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]) {
    c.save(); c.translate(id%4*512,(id>>2)*512);
    c.beginPath(); c.rect(5,5,502,502); c.clip();
    wildPaint(c,id); c.restore();
    coverage(c,id,cuts);
    await pause();
  }
  const tex=letGo(new THREE.CanvasTexture(canvas));
  tex.flipY=false; tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=aniso;
  return tex;
}
function wildPaint(c,id) {
  const r=random(1837+id*751);
  function line(x,y,X,Y,w,l=104) {
    c.strokeStyle=pigment(0,0,l); c.lineWidth=w;
    c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.stroke();
  }
  function blade(x,y,a,L,w,light) {
    c.save(); c.translate(x,y); c.rotate(a);
    const tip=(r()-.5)*w;
    for(const s of [-1,1]) {
      const g=c.createLinearGradient(0,0,w*s,0);
      for(const [t,d,k] of [[0,.13,.85],[.34,.38,1.09],[1,.64,.81]])
        g.addColorStop(t,pigment(s*d*Math.cos(a),s*d*Math.sin(a),Math.round(light*k+s*6)));
      c.fillStyle=g; c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(s*w*1.33,-L*.2,s*w*1.16,-L*.58,tip*.8+s*w*.23,-L*.83);
      c.lineTo(tip,-L); c.closePath(); c.fill();
    }
    line(0,0,tip*.87,-L*.87,Math.max(1,w*.063),174);
    if(w>13) for(let j=1;j<=6;j++) for(const s of [-1,1]) {
      const t=j*.112;
      line(tip*t,-L*t,tip*t+s*w*.76*Math.sin(3.6*t+.36),-L*(t+.13),.8,150);
    }
    c.restore();
  }
  if(id===13 || id===14) {
    // Broken courses with common corners and inset plates. The upper
    // copper scales run across the grain, the older grey plates along it.
    const red=id===14, dx=red?83:43, dy=red?28:94;
    c.fillStyle=red?"#70391f":"#362e29"; c.fillRect(0,0,512,512);
    const rows=[];
    for(let j=-1;j<=512/dy+1;j++) {
      const row=[];
      for(let k=-1;k<=512/dx+1;k++) row.push([(k+r()*.64)*dx,(j+r()*.53)*dy]);
      rows.push(row);
      if(rows.length===1) continue;
      const prev=rows[rows.length-2];
      for(let i=1;i<row.length;i++) {
        const pts=[prev[i-1],prev[i],row[i],row[i-1]];
        const l=92+Math.floor(r()*63);
        c.fillStyle=red?"rgb("+(l+55)+","+Math.round(l*.84)+","+Math.round(l*.49)+")":
          "rgb("+(l+6)+","+l+","+(l-13)+")";
        c.beginPath();
        for(let k=0;k<4;k++) {
          const [x,y]=pts[k], [u,v]=pts[(k+1)%4];
          c.lineTo(x,y); c.lineTo((x+u)*.5+4*r(),(y+v)*.5+4*r());
        }
        c.closePath(); c.fill();
        c.strokeStyle=red?"#713e28":"#3d322d"; c.lineWidth=red?1.9:4; c.stroke();
        const [x,y]=prev[i-1], [u,v]=prev[i];
        c.strokeStyle=red?"#f3bf86":"#b7af99"; c.lineWidth=1.6;
        c.beginPath(); c.moveTo(x+4,y+4); c.lineTo(u-6,v+4); c.stroke();
        for(let k=0;k<7;k++) {
          const X=x+r()*dx,Y=y+r()*dy;
          c.strokeStyle=k%2?"#251a154f":"#ffebba44"; c.lineWidth=.8+r();
          c.beginPath(); c.moveTo(X,Y); c.lineTo(X+dx*r()*.19,Y+dy*r()*.48); c.stroke();
        }
      }
    }
    return;
  }
  if(id===10 || id===11) {
    // Short pairs of needles radiating from the last growth on each twig.
    line(256,505,252,99,9,91);
    for(let j=0;j<(id===10?9:14);j++) {
      const y=450-j*(id===10?40:26), s=j%2?1:-1;
      const x=256+s*(89+79*r()), Y=y-64-54*r();
      line(256,y,x,Y,5,105);
      for(let i=0;i<49;i++) {
        const t=.45+.55*r(), X=256+(x-256)*t,h=y+(Y-y)*t;
        const a=s*(.52+3.6*(r()-.5)), L=24+54*r();
        for(const f of [a,a+.14]) line(X,h,X+Math.sin(f)*L,h-Math.cos(f)*L,2.3+r()*1.6,97+Math.floor(69*r()));
      }
    }
    return;
  }
  if(id===12) return undergrowth(c,16);
  if(id===8 || id===9) {
    // A banana tears from the margin to the rib, along a lateral vein.
    for(const s of [-1,1]) {
      c.save(); c.translate(256,0); c.scale(s,1);
      const edge=t=>Math.pow(Math.max(0,Math.sin(Math.PI*t)),.48)*(209+14*Math.sin(t*12));
      for(let i=0;i<68;i++) {
        const t=i/68, y=481-445*t, w=edge(t), next=edge(t+1/68);
        const split=r()<(id===8?.085:.19);
        const shade=Math.round(126+17*r()+s*9);
        const grad=c.createLinearGradient(0,0,218,0);
        grad.addColorStop(0,pigment(.31*s,0,shade-24));
        grad.addColorStop(.47,pigment(.14*s,-.12,shade+12));
        grad.addColorStop(1,pigment(-.39*s,.17,shade-8));
        c.fillStyle=grad; c.beginPath(); c.moveTo(0,y+1);
        c.quadraticCurveTo(w*.64,y-17,w,y-w*.28+2);
        if(split) c.lineTo(w*(.07+.46*r()),y-7);
        c.lineTo(next,y-next*.28-7);
        c.quadraticCurveTo(next*.64,y-25,0,y-7); c.fill();
      }
      c.restore();
    }
    line(256,508,256,43,8,169); line(254,505,254,126,3,189);
  } else if(id===4) { // cecropia, deeply divided with a silvery star of veins
    line(256,507,256,284,8,165);
    for(let i=-4;i<=4;i++) blade(256,284,i*.605,259-26*Math.abs(i)+r()*12,42+r()*10,129+22*r());
  } else if(id===5) {
    line(256,508,256,20,7,143);
    for(let j=0;j<23;j++) for(const s of [-1,1]) {
      if(r()<.07) continue;
      const t=j/23, L=(147+82*Math.sin(t*4))*(.89+.14*r());
      blade(256,458-t*399,s*(1.31-.5*t+r()*.13),L,5+r()*3,117+r()*43);
    }
    blade(256,114,0,100,9,151);
  } else if(id===6) blade(256,506,.01,495,193,148);
  else if(id===7) {
    // Tiny overlapping leaves of a runner
    for(let j=0;j<9;j++) blade(256,485-j*44,(j%2?1:-1)*1.01,105+110*r(),43,104+39*r());
  } else {
    const dense=id>=2;
    line(256,505,249,87,dense?7:10);
    for(let j=0;j<(dense?11:6);j++) {
      const s=j%2?1:-1, t=j/(dense?11:6);
      const x=256-7*t,y=471-324*t,X=x+s*(137-68*t+42*r()),Y=y-62-r()*40;
      line(x,y,X,Y,4);
      for(let i=0;i<(dense?9:5);i++) {
        const f=(i+1)/(dense?9:5), a=s*(.66+(i%2?.81:-.64)+r()*.42);
        blade(x+(X-x)*f,y+(Y-y)*f,a,(dense?53:94)*(1.24-.46*r()),dense?12:21,107+r()*56);
      }
    }
    blade(249,128,0,112,21,152);
  }
}

const radial=(a,d,y=0)=>new V(Math.cos(a)*d,y,Math.sin(a)*d);
const move=(p,a,d,y)=>p.clone().add(radial(a,d,y));
const dye=(rgb,k)=>rgb.map(x=>x*k);

// At distance use a narrow base and retain the high point of the arch.
// A single straight card from hub to tip loses most of a palm's height.
function palmArc(b,hub,a,len,rise,drop,width,color) {
  const side=radial(a+1.57,width), middle=move(hub,a,len*.5,rise*.5-drop*.25);
  const tip=move(hub,a,len,rise-drop);
  const n=radial(a,(drop-rise)/len,1).normalize();
  const k=b.point(hub,n,color,2.375,1.498);
  b.point(middle.clone().sub(side),n,color,2.252,1.375,.39);
  b.point(middle.clone().add(side),n,color,2.498,1.375,.39);
  const down=radial(a,(2*drop-rise)/len,1).normalize();
  b.point(tip.clone().sub(side),down,color,2.252,1.252,.78);
  b.point(tip.clone().add(side),down,color,2.498,1.252,.78);
  b.face(k,k+2,k+1); b.face(k+1,k+2,k+3); b.face(k+3,k+2,k+4);
}

// A curved central rib with two independently shaded, drooping halves.
function plume(b,base,a,len,rise,drop,width,col,id,steps,fold) {
  const across=radial(a+Math.PI/2,1);
  let last;
  for(let j=0;j<=steps;j++) {
    const t=j/steps, p=move(base,a,len*t,rise*t-drop*t*t);
    const n=radial(a,(2*drop*t-rise)/len,1).normalize();
    const first=b.point(p.clone().addScaledVector(across,-width).addScaledVector(n,-fold),n.clone().addScaledVector(across,-.45).normalize(),col,2+(id%4+.006)/4,1+((id>>2)+.994-.988*t)/4,t*.78);
    if(fold) b.point(p,n,col,2+(id%4+.5)/4,1+((id>>2)+.994-.988*t)/4,t*.78);
    b.point(p.clone().addScaledVector(across,width).addScaledVector(n,-fold),n.clone().addScaledVector(across,.45).normalize(),col,2+(id%4+.994)/4,1+((id>>2)+.994-.988*t)/4,t*.78);
    if(j) for(let i=0;i<(fold?2:1);i++) {
      b.face(last+i,last+i+1,first+i); b.face(first+i,last+i+1,first+i+1);
    }
    last=first;
  }
}

export function rainTree(g,type,v,low) {
  const palm=type==="acai", giant=type==="kapok", hand=type==="cecropia";
  g.computeBoundingBox();
  const H=g.boundingBox.max.y, p=g.attributes.position, idx=g.index?.array;
  if(type==="banana") {
    keepOnly(g,()=>false);
    const b=builder(g), r=random(712+v);
    const hub=new V(0,H*.34,0);
    b.rod(new V(0,-.06,0),hub,.067,.046,[.104,.122,.031],low?3:6);
    for(let i=0;i<7;i++) {
      const a=i*2.4+.42*r(), t=i/6, len=H*(.59-.43*t*t)*(.84+.2*r());
      const root=move(hub,a,.09,H*(t*.13-.06));
      const tint=dye([.062,.13,.023],.67+.39*t+.13*r());
      if(!low) b.rod(hub,root,.024,.014,[.128,.163,.044]);
      plume(b,low?hub:root,a,len,H*(.58+.17*t),H*(.72-.54*t),H*.136,tint,i<3?9:8,low?2:4,low?0:H*.038);
    }
    b.finish([]);
    g.scale(1,H/g.boundingBox.max.y,1);
    return g;
  }
  // Keep the actual lower stem faces, including the leaning palm clump.
  const Y=i=>p.getY(idx?idx[i]:i);
  const keep=keepOnly(g,(u,j)=>u<0 && Math.min(Y(j),Y(j+1),Y(j+2))<=2.51);
  const b=builder(g), {position:P,luv:uv,color:C}=g.attributes;
  const r=random(7743+v*53), detail=random(319+v);
  const wood=giant?[.35,.32,.255]:hand?[.42,.4,.31]:palm?[.24,.21,.15]:[.16,.12,.077];
  const green=giant?[.077,.139,.035]:hand?[.1,.166,.047]:palm?[.061,.132,.034]:[.054,.119,.028];
  const tops=[];
  for(let i=0;i<P.count;i++) {
    const y=P.getY(i);
    if(y>2.51) {
      const q=new V().fromBufferAttribute(P,i);
      let ring=tops.find(box=>box.distanceToPoint(q)<(palm?.24:1.3));
      if(!ring) tops.push(ring=new THREE.Box3());
      ring.expandByPoint(q);
    }
    if(type==="scots") {
      uv.setXY(i,-11,0); C.setXYZ(i,.87,.84,.8);
      continue;
    }
    uv.setXY(i,palm||hand?-8:giant?-9:-10,0);
    C.setXYZ(i,...wood);
  }
  const ends=tops.map(box=>box.getCenter(new V())).sort((a,b)=>b.y-a.y);
  const base=ends[0]||new V(0,2.5,0);
  if(type==="scots") {
    scotsCrown(b,base,H,v,low);
  } else if(palm) {
    const stems=ends.slice(0,3);
    const fronds=low ? Math.min(9,Math.floor((150-keep.length/3-6*stems.length)/(3*stems.length))) : 9;
    for(const end of stems) {
      const hub=end.clone(); hub.y+=.55;
      b.rod(end,hub,.072,.044,[.126,.16,.031]);
      for(let j=0;j<9;j++) {
        const a=j*2.4+.32*r(), l=1.86+.7*r(), rise=2.25+1.18*r();
        const drop=rise+1.27-.21*j, width=.43+.12*r(), tint=dye(green,.72+j*.063);
        if(!low) plume(b,hub,a,l,rise,drop,width,tint,5,4,.24);
        else if(Math.floor((j+1)*fronds/9)>Math.floor(j*fronds/9))
          palmArc(b,hub,a,l,rise,drop,width,tint);
      }
    }
  } else {
    const radius=giant?.46:hand?.12:.25;
    const center=move(base,v*2.4,.21,H*(giant?.78:hand?.81:.79)-base.y);
    b.rod(base,center,radius*.77,radius*.23,wood,low?3:7);
    const count=hand?5:8;
    for(let i=0;i<count;i++) {
      const t=i/(count-1), a=i*2.4+r()*.62;
      const start=base.clone().lerp(center,t);
      const reach=(giant?5.1:hand?1.46:3.13)*(.82+.27*r())*(1-.91*t*t*t);
      const size=(giant?2.28:hand?.92:1.63)*(.86+.24*r());
      const y=H*(giant?.84+.088*t:hand?.87+.077*t:.6+.29*t)+size*(r()-.5)*.26;
      const elbow=move(start,a+(r()-.5)*.8,reach*.49,(y-start.y)*(hand?.22:.56));
      const tip=move(start,a,reach,y-start.y), w=radius*(hand?.43:.49)*(1-.55*t);
      const tint=dye(green,(.76+.37*t)*(.91+.17*r()));
      if(low) {
        const side=radial(a+1.57,w);
        const n=radial(a,1,.26).normalize();
        const k=b.point(start.clone().sub(side),n,wood);
        b.point(start.clone().add(side),n,wood); b.point(tip,n,wood); b.face(k,k+1,k+2);
      } else {
        b.rod(start,elbow,w,w*.72,wood,5);
        b.rod(elbow,tip,w*.75,w*.27,wood,4);
      }
      // Give every limb its own stream. Adding a stalk or skipping a
      // liana must never rotate the next limb's far silhouette.
      const crownSeed=random(49217+v*977+i*7919);
      if(hand) {
        for(let j=0;j<(low?5:9);j++) {
          const yaw=a+2.4*j, rise=.22+.63*crownSeed();
          const stalk=move(tip,yaw,.33,rise*.53);
          if(!low) b.rod(tip,stalk,.014,.008,[.19,.17,.068]);
          plume(b,low?tip:stalk,yaw,low?1.27:.94,low?rise*1.53:rise,.54,low?.56:.46,tint,4,low?1:2,low?0:.102);
        }
      } else {
        for(let j=0;j<3;j++) {
          const yaw=a+j*2.1+.36*crownSeed();
          const fork=move(tip,yaw,size*.48,size*(crownSeed()-.31)*.47);
          if(!low) b.rod(tip,fork,w*.33,.011,wood);
          // The same outer sprays define both silhouettes. Nest smaller
          // sprays below them up close instead of rescaling the entire tree.
          const lift=(giant?.39:.64)+crownSeed()*.32;
          const outer=move(fork,yaw,size*(.85+.28*crownSeed()),size*lift);
          const side=radial(yaw+1.57,size*(.78+.21*crownSeed()),size*(crownSeed()-.5)*.72);
          b.fan(move(tip,yaw,-size*.11,-size*.19),outer,side,tint,18+j%2);
          if(!low) for(let k=0;k<3;k++) {
            const angle=yaw+(k-1)*1.91+(detail()-.5)*.74, l=size*(.52+.36*detail());
            const end=move(fork,angle,l,l*(lift+detail()*.54-.67));
            const young=detail()<.035;
            b.fan(fork,end,radial(angle+1.57,l*.64,(detail()-.5)*l),
              young?[.19,.079,.032]:dye(tint,.82+.4*detail()),(k===1?16:18)+j%2,k===1?.12:0);
          }
        }
      }
      if(giant && !low && i%3===0) {
        let q=elbow;
        const length=2.4+detail()*3.2;
        for(let j=1;j<=6;j++) {
          const next=move(elbow,a+j*.89,.17,-length*j/6);
          b.rod(q,next,.022,.018,[.064,.058,.018]);
          if(j<5) b.fan(next,q,radial(a+j,.19),green,23);
          q=next;
        }
      }
    }
    if(giant && !low) for(let j=0;j<6;j++) {
      const a=j*1.047+detail()*.32, foot=radial(a,.65,-.065);
      const ridge=radial(a,.39,.35);
      for(const s of [-1,1]) {
        const n=radial(a+s*1.1,1,.26).normalize();
        const k=b.point(ridge,n,wood);
        b.point(foot,n,dye(wood,.49)); b.point(radial(a+s*.37,.38,-.09),n,dye(wood,.66));
        b.face(k,k+1,k+2);
      }
    }
    if(!low && v%3!==1) {
      let last=radial(v,radius,.06);
      for(let j=1;j<=14;j++) {
        const a=v+j*.27, at=radial(a,radius*(1.03-.19*j/14),j*.28);
        b.rod(last,at,.017,.014,[.06,.056,.019]);
        b.fan(last,move(at,a,.21,.19),radial(a+1.57,.24),green,23);
        last=at;
      }
    }
  }
  // Soft saplings and climbing shoots share the tree batch. Keep the
  // outer leaves tucked against the bole and below the driver's eye.
  if(!low && !palm && type!=="scots" && v%4!==2) {
    const shoots=random(529+v*319);
    for(let j=0;j<(giant?3:2);j++) {
      const a=v+j*2.76+shoots(), d=giant?.43:hand?.14:.26;
      let root=radial(a,d,.015);
      const height=.42+shoots()*.81;
      for(let i=1;i<=4;i++) {
        const joint=radial(a+.19*Math.sin(i),d+.065*i*.25,height*i/4);
        b.rod(root,joint,.009,.005,[.045,.074,.015]);
        const yaw=a+(i%2?1:-1)*(.75+shoots()*.7);
        plume(b,joint,yaw,.23+.134*shoots(),.37,.28,.105,dye(green,.83+.32*shoots()),6,2,.034);
        root=joint;
      }
    }
  }
  b.finish(keep);
  // Match the original crown height without stretching the collision zone.
  const pos=g.attributes.position, anchor=Math.max(2.51,base.y);
  const scale=(H-anchor)/Math.max(.001,g.boundingBox.max.y-anchor);
  for(let i=P.count;i<pos.count;i++) if(pos.getY(i)>anchor)
    pos.setY(i,anchor+(pos.getY(i)-anchor)*scale);
  g.computeBoundingBox();
  return g;
}

// Both distances follow the same bent leader and branch tips. The twig
// stream is separate so omitting the finer wood cannot move the outline.
function scotsCrown(b,base,H,v,low) {
  const r=random(319*v+289), twig=random(131*v+159);
  const copper=[.318,.133,.054], dark=[.114,.073,.046];
  let last=base, collar=base;
  for(let i=0;i<9;i++) {
    const t=i/8, a=i*2.4+.72*r(), w=.112-.093*t;
    const next=move(base,v+.72*i,.37*t,(H*.949-base.y)*(i+1)/9);
    if(!low) b.rod(last,next,w,w-.009,copper,5);
    else if(i%3===2) {
      b.rod(collar,next,w+.024,w-.009,copper);
      collar=next;
    }
    const reach=(1.45+.55*r())*(1-.87*t*t);
    const knee=move(last,a+.71*(i%2?1:-1),reach*.45,-.21+.22*r());
    const end=move(last,a,reach,.26+.52*r());
    const col=dye([.055,.112,.055],.73+.39*t+.17*r());
    if(low) {
      const n=radial(a,1,.24).normalize(), side=radial(a+1.57,.048);
      const k=b.point(last.clone().sub(side),n,copper);
      b.point(last.clone().add(side),n,copper); b.point(end,n,copper); b.face(k,k+1,k+2);
      for(let j=0;j<2;j++) b.fan(move(end,a,-.63,-.29),move(end,a,.66,.84),
        radial(a+1.57+j*1.23,.64,j*.4),dye(col,1.07),27);
    } else {
      const bend=knee.clone().lerp(end,.56); bend.y+=.21;
      b.rod(last,knee,.051,.036,copper,4);
      b.rod(knee,bend,.036,.025,dark);
      b.rod(bend,end,.026,.013,dark);
      for(let j=0;j<6;j++) {
        const yaw=a+j*2.4, origin=j===0?knee:j===1?bend:end;
        const shoot=move(origin,yaw,.23+.35*twig(),.09+.32*twig());
        b.rod(origin,shoot,.015,.005,dark);
        for(let k=0;k<3;k++) {
          const dir=yaw+k*2.1+.3*twig();
          b.fan(shoot,move(shoot,dir,.28+.21*twig(),.22+.4*twig()),
            radial(dir+1.57,.34,.25*(twig()-.5)),dye(col,.84+.3*twig()),26+k%2,.069);
        }
      }
    }
    last=next;
  }
}
