// A place owns one print sheet. Fixtures are specified at the old face centre,
// in metres, with +Z facing the reader. All mounting hardware lives behind Z=0.
import * as T from "../vendor/three.module.min.js";
import { CITIES } from "./heist-cities.js";

const kits = new WeakMap();
const timber = "700 50px 'Barlow Condensed', sans-serif", highway = "600 50px Barlow, sans-serif";
const sample = "Transfăgărășan Sainte-Dévote";
const fonts = typeof document === "undefined" ? null :
  Promise.all([timber, highway].map(f => document.fonts.load(f, sample))).catch(() => {});
function random(seed) {
  let s = seed | 0;
  return () => ((s = Math.imul(1664525, s) + 1013904223 | 0) >>> 0) / 4294967296;
}
function sheet(w, h, k = 1) {
  const c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
  const x = c.getContext("2d"); x.scale(k, k);
  return x;
}
function texture(ctx) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.anisotropy = 4; t.minFilter = T.LinearMipmapLinearFilter;
  return t;
}
const palette = b => /forest|pine|boreal|jungle/.test(b) && b !== "alpine" ? ["#513b27","#625034","#485329"] :
  /alpine|sierra/.test(b) ? ["#867c70","#625346","#938e83"] : ["#987457","#865438","#b15b32"];

// Pack tall rows first. The inset and outer bleed belong to the same tile.
// Large spans yield resolution first so the small plates remain legible.
function pack(tiles, n) {
  for (let ppm = n / 10; ; ppm *= .94) {
    for (const t of tiles) {
      const scale = Math.min(ppm, (n - 12) / t.w, ppm * (t.w > 6 ? .72 : 1));
      t.W = Math.ceil(t.w * scale); t.H = Math.ceil(t.h * scale);
    }
    tiles.sort((a,b) => b.H - a.H);
    let x = 0, y = 0, row = 0;
    for (const t of tiles) {
      if (x + t.W + 10 > n) { y += row; x = row = 0; }
      t.X = x + 5; t.Y = y + 5; x += t.W + 10; row = Math.max(row, t.H + 10);
    }
    if (y + row <= n) {      // the sheet is only as tall as its signs need
      const tall = Math.ceil((y + row) / 64) * 64;
      for (const t of tiles) t.nh = tall;
      return tall;
    }
  }
}

// One large sheet of grain and knots, drawn once and kept: every board is cut from its own part of it.
let veins = null;
const VW = 1600, VH = 640;
function timberSheet() {
  if (veins) return veins;
  const c = sheet(VW, VH), r = random(77), knots = [];
  for (let i=0;i<5;i++) knots.push([VW*(.1+.2*i+.06*r()), VH*(.08+.84*r())]);
  c.globalAlpha = .4545;
  for (let i=0;i<VH*2;i++) {
    const y = r()*VH, x = r()*VW*1.1-VW*.1, len = 60+r()*620, n = Math.ceil(len/26);
    c.beginPath();
    for (let j=0;j<=n;j++) {
      const u = x+len*j/n; let v = y+1.7*Math.sin(u*.024+y*.08)+r();
      for (const [kx,ky] of knots) { const d=y-ky, e=(u-kx)**2/1900+d*d/330; if (e<7) v += d*.75*Math.exp(-e); }
      c.lineTo(u,v);
    }
    c.lineWidth = .3+r()*1.8; c.strokeStyle = r()<.55 ? "#30190b" : "#fff3d9"; c.stroke();
  }
  c.strokeStyle = "#351807";
  for (const [x,y] of knots) for (let i=0;i<6;i++) { c.beginPath(); c.ellipse(x,y,4+i*3,1+i,0,0,7); c.stroke(); }
  return veins = c.canvas;
}
function grain(c, w, h, r, strength) {
  c.save(); c.globalAlpha = strength*2.2;
  const W = Math.min(w,VW), H = Math.min(h,VH);
  c.drawImage(timberSheet(), r()*(VW-W), r()*(VH-H), W, H, 0, 0, w, h);
  for (let i=0;i<10;i++) {
    const x = i%2?w:0, y = r()*h, l = (.03+r()*.2)*(x?-w:w);
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+l*.42,y+2); c.lineTo(x+l,y+1); c.lineTo(x,y-1-r()*2);
    c.fillStyle="#321c10"; c.fill();
  }
  c.restore();
}
export function scuff(c,w,h,seed,amount=1) {
  const r=random(seed);
  c.save();
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,"#fff6ce26"); g.addColorStop(.22,"#ffffff00"); g.addColorStop(.72,"#4c302000"); g.addColorStop(1,"#713e2366");
  c.fillStyle=g; c.fillRect(0,0,w,h);
  for(let i=0;i<w*amount;i++) {
    c.fillStyle=i%4?"#44251036":"#fff3c553";
    const y=h*(1-r()**4);
    c.fillRect(r()*w,y,1+r()**5*12,1+r()*2);
  }
  c.restore();
}
function print(c, relief, t, kit) {
  const { W:w,H:h,kind:k,seed,text,sub,rating,dir }=t, r=random(seed);
  const vinyl=k==="banner", road=plate(k), dark=k==="drag", metal=road||dark;
  const plank=k==="name", cream="#fff1c3", black="#20180f", [wood,brown,dust]=kit.colors;
  const bg=t.bg || ({grain:"#c8bca9",steel:"#dddfe0",mile:"#09643e",grade:"#ffbc25",triangle:"#bd2622",bend:"#ffbe20",chevron:"#ffffff",parking:"#ffffff",oneway:"#ffffff",drag:"#16191c",name:rating>=4?"#f27929":"#e5cfa2",map:"#eddfbc",banner:"#edb33d"}[k] || brown);
  const ink=t.ink || (plank||k==="grade"||k==="map"||vinyl&&!t.bg ? black:cream);
  const contexts=[c,relief].filter(Boolean);
  for(const a of contexts) { a.save(); a.translate(t.X,t.Y); a.beginPath(); a.rect(-4,-4,w+8,h+8); a.clip(); a.fillStyle=a===c?bg:"#aaa"; a.fillRect(-4,-4,w+8,h+8); }
  if(!metal&&!vinyl&&k!=="steel"&&k!=="map") {
    grain(c,w,h,r,kit.fresh?.065:plank?.088:.13);
    if(relief) grain(relief,w,h,random(seed),.1);
    if(kit.rain) { c.fillStyle="#22180c43"; c.fillRect(0,0,w,h); }
    if(plank||k==="land"||k==="arch"||k==="endArch"){
      // Oxidised water below the washers, with a faded outer ring.
      for(const sd of [-1,1]){
        const x=w*(.5+sd*(plank?.455:k==="land"?.445:.455));
        const y=h*.5, radius=w*(plank?.01:k==="land"?.012:.008);
        const stain=c.createRadialGradient(x,y,radius*.6,x,y,radius*2.1);
        stain.addColorStop(0,"#70290488");stain.addColorStop(1,"#55200700");
        c.fillStyle=stain;c.fillRect(x-3*radius,y-3*radius,radius*6,radius*6);
        for(let i=0;i<9;i++){c.fillStyle="#57210614";c.fillRect(x+(r()-.5)*radius,y,1+r()*2,r()*h*.32);}
      }
    }
    c.fillStyle=dust+"88"; c.fillRect(0,0,w,Math.max(2,.026*h));
    c.fillStyle="#26140980"; c.fillRect(0,h-3,w,3);
    c.fillStyle="#fff7df88"; c.fillRect(0,3,w,1.5);
  }
  if(k==="steel") {
    for(let i=0;i<4000;i++){c.fillStyle=i%2?"#59616c14":"#ffffff1c";c.fillRect(r()*w,r()*h,2+r()*6,2);}
  }
  if(k==="end") for(let j=1;j<32;j++){c.strokeStyle="#35150466"; c.beginPath(); c.ellipse(w*.52,h*.61,j*w/38,j*h/40,.2,0,7); c.stroke();}
  if(vinyl) {
    for(let i=0;i<22;i++) {
      const x=w*r(), g=c.createLinearGradient(x,0,x+h*.28,h*.08);
      g.addColorStop(0,"#0000");g.addColorStop(.39,"#00000018");g.addColorStop(.56,"#ffffff14");g.addColorStop(1,"#fff0");
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }
    if(t.check) {
      const count=text?8:4, d=h/count, cols=text?count:Math.round(w/d);
      for(let j=0;j<count;j++)for(let i=0;i<cols;i++){
        c.fillStyle=(i+j)%2?"#17191a":"#f4f3e9";
        for(const x of text?[i*d,w-(i+1)*d]:[i*w/cols]) c.fillRect(x,j*d,(text?d:w/cols)+.5,d+.5);
      }
    }
    for(const y of [.065,.935]) {
      c.strokeStyle="#24212488";c.lineWidth=1;c.strokeRect(0,h*y,w,2);
      for(let i=0;i<=12;i++){
        const x=w*(.015+.97*i/12);
        for(const [radius,color] of [[.033,"#353231"],[.026,"#dedac7"],[.015,"#171617"]]){
          c.beginPath();c.arc(x,h*y,radius*h,0,7);c.fillStyle=color;c.fill();
        }
      }
    }
  }
  if(road&&t.local) symbol(c,k,w,h,t.turn);
  else if(metal||["land","park","distance"].includes(k)){
    const d=Math.min(w,h)*.058;
    c.beginPath();c.roundRect(d,d,w-2*d,h-2*d,d*.86);c.lineWidth=d*.45;
    c.strokeStyle=dark?"#ffb52b":k==="grade"?black:cream;c.stroke();
    if(road&&r()<.24) for(let i=0;i<2;i++){
      const x=w*(.1+r()*.065), y=h*(.2+.6*r());
      for(const [dy,color] of [[2,"#e4cead"],[0,"#4f3728"]]) {c.beginPath();c.arc(x,y+dy,2.5,0,7);c.fillStyle=color;c.fill();}
    }
  }
  if(k==="map") {
    c.fillStyle=brown;c.fillRect(0,0,w,.24*h);
    for(const [x,y] of [[.32,.49],[.68,.58],[.81,.39]]) for(let i=1;i<10;i++){
      c.beginPath();c.ellipse(x*w,y*h,w*.023*i,h*.021*i,.36,0,7);c.strokeStyle="#ac774c88";c.stroke();
    }
    c.beginPath();c.moveTo(.12*w,.72*h);c.bezierCurveTo(.4*w,.23*h,.54*w,.84*h,.87*w,.36*h);
    c.strokeStyle="#a73419";c.lineWidth=.023*h;c.setLineDash([.035*w,.015*w]);c.stroke();c.setLineDash([]);
  }
  scuff(c,w,h,seed+3,kit.fresh?.15:.38);
  t.lines=[];
  const faceFont=metal?highway:timber;
  function line(str,y,size,width,color=ink,x=.5,wrap=false) {
    if(!str)return;
    c.font=faceFont;
    const measure=s=>c.measureText(s).width/50, max=w*width;
    let px=Math.min(h*size,max/measure(str));
    if(wrap && px<h*size*.54 && str.includes(" ")){
      const cuts=str.split(" ").slice(1).map((_,i)=>[str.split(" ").slice(0,i+1).join(" "),str.split(" ").slice(i+1).join(" ")]);
      const score=p=>Math.max(...p.map(measure));
      const parts=cuts.sort((a,b)=>score(a)-score(b))[0];
      if(Math.min(max/score(parts),h*size*.55)>px*1.08){
        parts.forEach((s,i)=>line(s,y+(i-.5)*size*.52,size*.54,width,color,x));return;
      }
    }
    c.font=faceFont.replace("50px",px+"px");
    const m=c.measureText(str), baseline=y*h+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    t.lines.push({str,x:x*w,width:m.width,top:baseline-m.actualBoundingBoxAscent,bottom:baseline+m.actualBoundingBoxDescent});
    for(const a of contexts){
      a.font=c.font;a.textAlign="center";
      if(a===c&&!metal&&!vinyl){
        const d=Math.max(1,h*.012);
        a.fillStyle="#fff0c499";a.fillText(str,x*w,baseline+d);
        a.fillStyle="#1e100edd";a.fillText(str,x*w,baseline-d);
      }
      a.fillStyle=a===c?color:metal||vinyl?"#aaa":"#333";a.fillText(str,x*w,baseline);
    }
  }
  if(k==="parking"){ /* drawn above */ }else if(k==="rating"){
    const d=h*.37, count=Math.max(5,rating);      // the Playground goes past the trail scale: up to 7
    for(let i=0;i<count;i++){
      const x=w/2+(i-(count-1)/2)*d*2.65;
      c.beginPath();c.moveTo(x,h/2-d);c.lineTo(x+d,h/2);c.lineTo(x,h/2+d);c.lineTo(x-d,h/2);c.closePath();
      c.strokeStyle=c.fillStyle=rating>=4?"#ffac47":cream;c.lineWidth=d*.18;i<rating?c.fill():c.stroke();
    }
  }else if(dir){
    line(text,.5,.78,.58,ink,.5-dir*.065);
    c.save();c.translate(w*(.5+dir*.335),h/2);c.scale(dir*h,h);c.fillStyle=ink;c.beginPath();
    for(const p of [[-.45,-.08],[0,-.08],[0,-.27],[.38,0],[0,.27],[0,.08],[-.45,.08]])c.lineTo(...p);
    c.fill();c.restore();
  }else if(k==="mile"){line(text,.275,.24,.72);line(sub,.64,.49,.68);}
  else if(k==="map"){line(text,.12,.21,.86,cream);line(sub,.88,.14,.86);}
  else if(sub){line(text,.35,.55,t.check?.65:.83);line(sub,.77,.28,t.check?.67:.82,vinyl&&t.bg||dark?"#ffca66":ink);}
  else line(text,.5,k==="land"?.79:.9,.84,ink,.5,true);
  for(const a of contexts)a.restore();
}

// Opaque lit parts share one program. Only the front vertices of road plates
// return light to the driver. Work in view space to retain precision far from spawn.
function finish(kit) {
  const m=new T.MeshStandardMaterial({map:kit.map,vertexColors:true,roughness:.84,
    bumpMap:kit.bump,bumpScale:.012});
  m.name="Installed signs";
  const lamp={value:new T.Vector3()}, beam={value:new T.Vector3()}, night={value:0};
  m.onBeforeRender=(_,scene,camera)=>{
    const n=kit.game?.night, head=n?.lights?.head;
    night.value=n?.on?1:0;
    if(!kit.low&&head?.visible){
      lamp.value.copy(head.position).applyMatrix4(camera.matrixWorldInverse);
      beam.value.subVectors(head.target.position,head.position).transformDirection(camera.matrixWorldInverse);
    }else beam.value.setScalar(0);
  };
  m.customProgramCacheKey=()=>kit.low?"signLow":"sign";
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{lamp,beam,night});
    s.vertexShader="attribute float coating; varying float finishType;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nfinishType=coating;");
    s.fragmentShader="uniform vec3 lamp,beam; uniform float night; varying float finishType;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
      if(night>.5){
        outgoingLight *= .57;
        if(finishType>1.5) outgoingLight += diffuseColor.rgb*.31;
        ${kit.low?"":`else if(finishType>.5){
          vec3 ray=-vViewPosition-lamp;
          float d=max(length(ray),.01);
          float k=smoothstep(.878,.984,dot(ray/d,beam))*smoothstep(.18,.85,dot(normal,-ray/d));
          outgoingLight+=diffuseColor.rgb*k*(1.-smoothstep(8.,60.,d))*1.45;
        }`}
        outgoingLight=min(outgoingLight,diffuseColor.rgb*1.6+vec3(.025));
      }
      #include <opaque_fragment>`);
  };
  return m;
}

// One draw per kilometre cell. Change only the element list on crossing an
// LOD boundary. Both cameras select independently when rendering split screen.
class Cell extends T.LOD {
  constructor(x,y,z) {
    super(); this.position.set(x,y,z); this.parts=[];
    this.p=[];this.uv=[];this.col=[];this.coat=[];this.i=[];
  }
  addPart(g,t,color,coating=0,vertical=false){
    const base=this.p.length/3, uv=g.attributes.uv, c=new T.Color(color);
    for(let j=0;j<uv.count;j++){
      const u=uv.getX(j),v=uv.getY(j);
      this.uv.push((t.X+(vertical?v:u)*t.W)/t.n,1-(t.Y+(vertical?u:1-v)*t.H)/t.nh);
      this.col.push(c.r,c.g,c.b); this.coat.push(coating);
    }
    this.p.push(...g.attributes.position.array);
    for(let j=0;j<(g.index?.count??uv.count);j++) this.i.push(base+(g.index?g.index.getX(j):j));
    g.dispose();
  }
  build(mat,shade) {
    const g=this.geo=new T.BufferGeometry();
    for(const [name,data,d] of [["position",this.p,3],["uv",this.uv,2],["color",this.col,3],["coating",this.coat,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,d));
    g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere();
    this.indices=g.index.array.slice();this.p=this.uv=this.col=this.coat=this.i=null;
    const mesh=new T.Mesh(g,mat);mesh.customDepthMaterial=shade;mesh.castShadow=mesh.receiveShadow=true;this.add(mesh);
    this.autoUpdate=true;
  }
  // Distant signs initially stand on the coarse DEM. When the surveyed tile
  // arrives, move only the collar, stones and lower post vertices. A board
  // stays at its original elevation, even on a steep bank.
  settle(a){
    const pos=this.geo.attributes.position;
    for(let i=a.feet.length-1;i>=0;i--){
      const f=a.feet[i];
      if(!f.world.nearTile(f.x,f.z))continue;
      const dy=f.world.height(f.x,f.z)-f.base;
      const dx=-dy*Math.tan(a.lean);
      for(let j=f.first;j<f.end;j++){
        if(pos.getY(j)+this.position.y>f.base+.36)continue;
        pos.setXYZ(j,pos.getX(j)+dx*Math.cos(a.yaw),pos.getY(j)+dy,pos.getZ(j)-dx*Math.sin(a.yaw));
      }
      pos.needsUpdate=true;
      a.feet.splice(i,1);
    }
  }
  update(camera){
    const p=camera.matrixWorld.elements;
    let changed=false;
    for(const a of this.parts){
      const d=(a.x-p[12])**2+(a.z-p[14])**2;
      const lod=d<6400?0:d<(a.local?32400:640000)?1:2;
      if(lod===0 && a.feet.length)this.settle(a);
      if(a.lod!==lod){a.lod=lod;changed=true;}
    }
    if(!changed)return;
    let count=0;
    for(const a of this.parts)if(a.lod<2){
      const [start,end]=a.range[a.lod];
      this.geo.index.array.set(this.indices.subarray(start,end),count);count+=end-start;
    }
    this.geo.index.needsUpdate=true;this.geo.setDrawRange(0,count);this.children[0].visible=count>0;
  }
}

// A convex, clipped or round-cornered plank. The print replaces its front
// surface, so there is no coplanar overlay, including on the 3 mm sheets.
function outline(w,h,r,dir) {
  const a=w/2,b=h/2;
  if(dir){
    const p=[[-a,-b],[a-h*.58,-b],[a,0],[a-h*.58,b],[-a,b]];
    return dir>0?p:p.reverse().map(([x,y])=>[-x,y]);
  }
  if(!r)return [[-a,-b],[a,-b],[a,b],[-a,b]];
  const p=[];
  for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
    const q=(i+j/3)*Math.PI/2;
    p.push(([(i===0||i===3?1:-1)*(a-r)+r*Math.cos(q),(i<2?1:-1)*(b-r)+r*Math.sin(q)]));
  }
  return p;
}
function buildSign(kit,cell,a,far){
  const {x,y,z,yaw,w,h,kind:k,tiles}=a, r=random(a.seed), [wood,,dust]=kit.colors;
  const low=kit.low||far, road=plate(k), drag=k==="drag", banner=k==="banner", arch=k==="arch"||k==="endArch";
  const steel="#949797", iron="#423f3a", beam=arch?.38:banner?.21:road?.074:.17;
  const frame=new T.Matrix4().makeRotationY(yaw).multiply(new T.Matrix4().makeRotationZ(a.lean));
  frame.setPosition(x-cell.position.x,y-cell.position.y,z-cell.position.z);
  function put(g,t,color,coat,vertical){
    g.applyMatrix4(frame);cell.addPart(g,t,color,coat,vertical);
  }
  function box(X,Y,Z,W,H,D,color=wood,t=kit.grain,angle=0){
    put(new T.BoxGeometry(W,H,D).rotateZ(angle).translate(X,Y,Z),t,color,0,H>W);
  }
  const bar=(X,Y,Z,W,H,D,color=steel,angle=0)=>box(X,Y,Z,W,H,D,color,kit.steel,angle);
  function bolt(X,Y,Z,R){
    if(low)return;
    put(new T.RingGeometry(R*.55,R,8).translate(X,Y,Z+.003),kit.steel,iron);
    put(new T.CylinderGeometry(R*.43,R*.68,.021,6,1,true).rotateX(Math.PI/2).translate(X,Y,Z+.012),kit.steel,steel);
    put(new T.CircleGeometry(R*.43,6).translate(X,Y,Z+.0225),kit.steel,"#d0ccbc");
  }
  function panel(t,Y,D,Z,round=0){
    const W=t.w,H=t.h,dir=t.kind==="arrow"?a.dir:0;
    const points=k==="triangle"?[[-W/2,-H/2],[W/2,-H/2],[0,H/2]]:k==="bend"?[[0,-H/2],[W/2,0],[0,H/2],[-W/2,0]]:outline(W,H,low?0:round,dir), coat=road?1:drag?2:0;
    if(!low && (t.kind==="name"||t.kind==="rating")){
      // Break one corner along the grain. Both faces use the same outline.
      points.splice(0,round?4:1,[W/2,H/2-.029],[W/2-.035-r()*.052,H/2]);
    }
    const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(u,v)));
    const face=new T.ShapeGeometry(shape),uv=face.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/W,.5+uv.getY(i)/H);
    const back=face.clone().rotateY(Math.PI);
    if(dir||t.kind==="name"||t.kind==="rating"){back.scale(-1,1,1);back.index.array.reverse();}
    put(face.translate(0,Y,Z+D),t,"white",coat);
    put(back.translate(0,Y,Z),k==="park"?t:road||drag?kit.steel:kit.grain,k==="park"?"white":road?steel:drag?iron:wood);
    if(!far)for(let i=0;i<points.length;i++){
      const [u,v]=points[i],[U,V]=points[(i+1)%points.length],L=Math.hypot(U-u,V-v);
      put(new T.PlaneGeometry(L,D).rotateX(Math.PI/2).rotateZ(Math.atan2(V-v,U-u)).translate((u+U)/2,Y+(v+V)/2,Z+D/2),
        road||drag?kit.steel:Math.abs(U-u)<.01?kit.end:kit.grain,road||drag?steel:wood);
    }
  }
  const wide=arch||banner||drag||k==="park"||k==="map"||k==="land";
  const span=a.span??(drag?1:k==="park"?w*.54:wide?w*(k==="land"?.34:k==="map"?.485:.5):0);
  const zPost=-beam/2, top=h/2+(arch?.52:banner?.38:-.04);
  if(!a.mounted)for(const X of span?[-span,span]:[0]){
    const first=cell.p.length/3;
    const footX=x+Math.cos(yaw)*X, footZ=z-Math.sin(yaw)*X;
    const ground=kit.world.height(footX,footZ), base=ground-y-X*a.lean;
    const H=top-base+.29, Y=top-H/2;
    if(k==="park"&&!low){
      box(X,Y,0,.73,H,.79,"#a18e77",kit.steel);
      for(let i=0;i<8;i++)for(const side of [-1,1]){
        const shift=(i%2?1:-1)*.078;
        box(X+side*.21+shift/2,base+(i+.5)*(top-base)/8,0,.405-side*shift,(top-base)/8-.024,.87+r()*.04,
          ["#af815f","#c19572","#966c50","#be9174"][Math.floor(r()*4)],kit.steel);
      }
      box(X,top+.09,0,1,.18,1.04,"#ddd0b3",kit.steel);
      continue;
    }
    if(road||drag||banner){
      bar(X,Y,zPost,beam,H,road?.012:beam);
      if(road&&!low)for(const sd of [-1,1])bar(X+sd*.033,Y,zPost-.023,.008,H,.049);
    }else{
      box(X,Y,zPost,beam,H,beam);
      if(!low)box(X,top,zPost,beam,.007,beam,"#c6a582",kit.end);
    }
    if(!low){
      bar(X,base-.04,zPost,beam+.19,.27,beam+.19,"#978776");
      if(!road&&!banner&&!drag)for(let i=0;i<5;i++){
        const q=i*1.257,R=beam*.65+.12;
        put(new T.IcosahedronGeometry(.075+r()*.1).scale(1,.64,.92).rotateY(q).translate(X+R*Math.cos(q),base+.04,zPost+R*Math.sin(q)),kit.steel,i%2?dust:"#897460");
      }
    }
    if(!far && !kit.world.nearTile(footX,footZ)){
      a.feet.push({world:kit.world,x:footX,z:footZ,base:ground,first,end:cell.p.length/3});
    }
  }
  if((arch||banner)&&!a.mounted){
    if(arch){
      box(0,top-.16,zPost,span*2+.86,.34,.42);
      if(!low)for(const sd of [-1,1]){
        bar(sd*span,top-.23,.035,.29,.5,.042,iron);
        bolt(sd*span,top-.14,.056,.069);
        bar(sd*w*.455,h/2+.05,.03,.13,.62,.05,iron);
        bolt(sd*w*.455,h/2+.25,.055,.044);
        box(sd*(span-.64),top-.77,-.38,.22,1.78,.22,wood,kit.grain,sd*.79);
      }
    }else{
      bar(0,top,0,span*2+.35,.12,.17);
      if(!low){
        bar(0,top+.42,0,span*2+.35,.095,.13);
        for(let i=0;i<24;i++){
          const l=span/12;
          bar(-span+(i+.5)*l,top+.21,0,.052,Math.hypot(l,.42),.065,steel,(i%2?1:-1)*Math.atan2(l,.42));
        }
      }
    }
  }
  if(arch&&a.mounted&&!low)for(const side of [-1,1])bar(side*w*.455,h/2,-.01,.13,.55,.06,iron);
  if(banner){
    const Z=a.offset??.17;
    for(const side of [1,-1]){
      const g=new T.PlaneGeometry(w,h,low?1:24,low?1:4),p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)/w,v=p.getY(i)/h;
        p.setXYZ(i,p.getX(i),p.getY(i)+.085*4*u*u,Z+side*.006+.017*Math.sin(34*u+v)*Math.cos(8*u-v));
      }
      if(side<0){      // printed on both sides, as a banner over a road is: it reads the right way round coming back
        g.index.array.reverse();
        const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
      }
      put(g,tiles[0],"white");
    }
    if(!low)for(let i=0;i<=12;i++){
      const X=w*(.97*i/12-.485),Y=h*.435+.34*(X/w)**2;
      const end=a.tie??top;
      bar(X,(end+Y)/2,Z+.018,.022,Math.abs(end-Y)+.05,.025,iron);
      bar(X,end,Z/2,.025,.025,Z+.05,iron);
    }
    return;
  }
  const D=road?.003:drag?.21:k==="park"?.31:arch?.19:.109;
  const Z=a.offset??(road?zPost+.006:arch?.06:k==="park"?-D/2:0);
  a.front=Z+D;
  const split=tiles[1]?.kind==="rating";
  const Y=split?h*.149:0;
  panel(tiles[0],Y,D,Z,road?h*.07:k==="land"?.067:k==="park"?.12:.016);
  if(split) panel(tiles[1],-h*.36,D*.94,Z,.011);
  const extra=tiles.find(t=>t.dir);
  if(extra){
    panel(extra,-h/2-extra.h*.78,D*.85,Z,.018);
    // The short distance board fits between the two uprights.
    if(k==="land")for(const side of [-1,1])bar(side*.68,-h/2-.12,Z-.02,.065,.57,.04,iron);
  }
  if(low)return;
  if(k==="map"||drag){
    for(const sd of [-1,1]){
      box(sd*w*.5,0,Z+D/2,.095,h+.1,D+.068,drag?steel:wood);
      box(0,sd*h*.5,Z+D/2,w,.09,D+.068,drag?steel:wood);
    }
    if(k==="map")box(0,h/2+.18,0,w+.6,.145,1.2,wood);
  }
  if(road){
    for(const sd of [-1,1])bolt(0,sd*h*.399,Z+D,.016);
  }else{
    for(const sd of [-1,1]){
      const bx=sd*w*(arch?.455:k==="land"?.445:.455);
      if(split||arch||k==="land")box(bx,0,Z-.035,.09,h*.96,.07);
      bolt(bx,Y,Z+D,arch?.071:.034);
      if(split)bolt(bx,-h*.36,Z+D*.94,.029);
      if(extra){
        const hanger=k==="land";
        bolt(hanger?sd*.68:0,-h/2-extra.h*.78+(hanger?0:sd*.154),Z+D*.85,.019);
      }
    }
  }
  if(kit.snow)box(0,h/2+.026,Z+D*.5,w*.98,.062,D+.06,"#ffffff",kit.steel);
  if(kit.snow&&arch&&!a.mounted)box(0,top+.036,zPost,span*2+.84,.07,.44,"#ffffff",kit.steel);
}

export function sign(world,kind,x,y,z,yaw,w,h,text,options={}) {
  const kit=kits.get(world);
  if(!kit)return;
  const seed=Math.round(137*x+997*z);
  const a={kind,x,y,z,yaw,w,h,text,seed,lean:["obstacle","land","grade"].includes(kind)?(random(seed)()-.5)*.052:0,...options};
  kit.items.push(a);kit.dirty=true;
  return ()=>{kit.items=kit.items.filter(s=>s!==a);kit.dirty=true;};
}

export class Signs {
  constructor(scene,world){
    kits.set(world,this);
    this.scene=scene;this.world=world;this.items=[];this.colors=palette(world.meta.biome);
    this.fresh=!!world.meta.play;
    this.root=new T.Group();scene.add(this.root);
    bends(world);
    this.previous=scene.onBeforeRender;
    // Registration also covers the late Playground and multiplayer race gates.
    scene.onBeforeRender=(...args)=>{
      this.previous.apply(scene,args);
      if(this.dirty)this.build();
    };
  }
  configure(game){
    this.game=game;this.low=game.settings.quality==="low";
    this.rain=game.rain;this.snow=!!game.sky.weather.snow;
  }
  build(){
    this.release();this.dirty=false;
    if(!this.items.length)return;
    const n=this.low?1024:2048,tiles=this.tiles=[];
    const tile=(kind,w,h,opt={})=>{
      const t={...opt,kind,w,h,n};tiles.push(t);return t;
    };
    this.grain=tile("grain",2.6,.63,{seed:12});this.end=tile("end",.43,.43,{seed:54});this.steel=tile("steel",.59,.54,{seed:19});
    for(const a of this.items){
      const {kind:k,w,h,rating,dir,seed}=a,split=k==="obstacle"&&rating;
      a.tiles=[tile(k==="obstacle"?"name":k,w,split?h*.702:h,{...a,tiles:undefined,dir:0})];
      if(split)a.tiles.push(tile("rating",w-.033,h*.276,{rating,seed:seed+7}));
      if(dir)a.tiles.push(tile(k==="land"?"distance":"arrow",k==="land"?1.58:2.15,.365,{text:a.distance||"EASIER LINE",dir,seed:seed+11}));
    }
    const tall=pack(tiles,n);
    this.map=texture(sheet(n,tall));this.map.colorSpace=T.SRGBColorSpace;
    this.bump=this.low?null:texture(sheet(n,tall,.5));      // relief at half the size: a quarter of the memory, and the letters stay cut
    this.material=finish(this);
    // Their own shadow material, thrown away with them. Three's shared one keeps the last picture it was given, and hands a
    // sheet freed with the last place to the graphics chip again in the next one, where nothing frees it (18 MB a drive).
    this.shade=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    const draw=()=>{
      for(const t of tiles)print(this.map.image.getContext("2d"),this.bump?.image.getContext("2d"),t,this);
      this.map.needsUpdate=true;if(this.bump)this.bump.needsUpdate=true;
    };
    draw();
    if(![timber,highway].every(f=>document.fonts.check(f,sample)))fonts.then(()=>{if(this.tiles===tiles)draw();});
    const cells=new Map();
    for(const a of this.items){
      const key=Math.round(a.x/1000)+":"+Math.round(a.z/1000);
      if(!cells.has(key))cells.set(key,new Cell(a.x,a.y,a.z));
      const c=cells.get(key);a.range=[];a.feet=[];a.lod=-1;
      for(const far of [false,true]){
        const start=c.i.length;buildSign(this,c,a,far);a.range.push([start,c.i.length]);
      }
      c.parts.push(a);
    }
    for(const c of cells.values()){c.build(this.material,this.shade);this.root.add(c);c.updateMatrixWorld(true);}
  }
  release(){
    for(const c of this.root.children)c.geo.dispose();
    this.root.clear();this.tiles=null;
    for(const k of ["map","bump","material","shade"]){this[k]?.dispose();this[k]=null;}
  }
  dispose(){
    this.scene.onBeforeRender=this.previous;this.root.removeFromParent();this.release();kits.delete(this.world);
  }
}

// Look for the sharpest reversals over 50 m, suppressing neighbouring samples
// of the same corner. Test against both legs of the hairpin before planting. Which way it goes comes from where
// the far leg lies: the two headings alone cross to nothing on a true 180 and flip past it.
function bends(world) {
  const {id,paved} = world.meta;
  if (id !== "k6" && id !== "k7") return;
  const eu = id === "k6", turns = [], used = [];
  for (let s=60; s<world.length-40; s+=4) {
    const a = world.pathAt(s-25,{}), b = world.pathAt(s+25,{});
    const dot = a.hx*b.hx+a.hz*b.hz;
    if (dot < -.48) turns.push({s,dot,turn:Math.sign(a.hx*(b.z-a.z)-a.hz*(b.x-a.x))||1});
  }
  function place(s,side,kind,turn,w,h) {
    const o=world.pathAt(s,{}), d=side*(paved.width/2+1.65), road=world.height(o.x,o.z);
    const x=o.x-o.hz*d, z=o.z+o.hx*d, ground=world.height(x,z);
    // Not on a leg of the bend, not down a retaining wall, not up in the bank.
    if(ground<road-3.2||ground>road+2) return false;
    for(let i=0;i<world.px.length;i++) {
      if ((world.px[i]-x)**2+(world.pz[i]-z)**2 < (paved.width/2+1.2)**2) return false;
    }
    // Hung from the road's level, so a parapet beside a drop does not hide it.
    sign(world,kind,x,Math.max(ground,road)+1.86,z,Math.atan2(-o.hx,-o.hz),w,h,"",{turn,local:true});
    return true;
  }
  for(const {s,turn} of turns.sort((a,b)=>a.dot-b.dot)) {
    if(used.some(v=>Math.abs(s-v)<180)) continue;
    used.push(s);
    for(const [back,side] of [[46,1],[46,-1],[58,1],[58,-1],[36,1],[36,-1]]) if(place(s-back,side,eu?"triangle":"bend",turn,1.02,eu?.9:1.02)) break;
    if(eu) place(s-6,-turn,"chevron",turn,.86,.72);
    if(used.length===6) break;
  }
}

// Only sample actual pavement triangles. No additions to the city's contact grid.
export function streetSigns(city,Line) {
  const {world,data}=city;
  if(!CITIES[world.meta.id]) return;
  const spots=[], installed=[];
  for(const st of data.streets) {
    if(st.x) continue;
    const line=new Line(st.p);
    for(let s=st.a+5;s<line.len-st.b-4;s+=6) for(const side of [-1,1])
      spots.push({...line.at(s,side*(st.w/2+1.12),{}),side,one:st.o});
  }
  // Looking a pavement up is the slow part: ask only for the spots that are wanted.
  const paved=p=>{
    if(p.ok===undefined){p.y=city.walkY(p.x,p.z);p.ok=Number.isFinite(p.y)&&!city._onRoute(p.x,p.z);}
    return p.ok;
  };
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function install(p,kind,text,w,h){
    const yaw=Math.atan2(p.tz*p.side,-p.tx*p.side);
    sign(world,kind,p.x,p.y+2.14,p.z,yaw,w,h,text,{turn:-p.side,local:true});
    installed.push(p);
  }
  for(const [name,x,z] of data.sights){
    const q={x,z};
    let p=null, best=Infinity;
    for(const c of spots){
      const d=distance(q,c);
      if(d<best&&installed.every(a=>distance(a,c)>4)&&paved(c)){best=d;p=c;}
    }
    if(p)install(p,"land",name,2.26,.58);
  }
  let count=0;
  for(const p of spots){
    if(!p.one||installed.some(a=>distance(a,p)<65)||!paved(p))continue;
    if(count%3===2)install(p,"parking","P",.46,.58);
    else install(p,"oneway","",1,.38);
    if(++count===12)break;
  }
}

function symbol(c,k,w,h,turn) {
  c.save();c.translate(w/2,h/2);c.scale(w*turn,h);
  const poly=(fill,...points)=>{
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=fill;c.fill();
  };
  const dark="#151515",red="#bd2622";
  if(k==="triangle")poly("#fffdf2",[-.36,.415],[0,-.31],[.36,.415]);
  if(k==="chevron")poly(red,[-.43,-.41],[-.03,-.41],[.41,0],[-.03,.41],[-.43,.41],[.01,0]);
  if(k==="oneway")poly(dark,[-.41,-.13],[.14,-.13],[.14,-.35],[.42,0],[.14,.35],[.14,.13],[-.41,.13]);
  if(k==="parking"){
    c.scale(turn,1);c.fillStyle=dark;c.textAlign="center";c.font="bold .52px sans-serif";
    c.fillText("P",0,.18);c.strokeStyle=red;c.lineWidth=.067;
    c.beginPath();c.arc(0,0,.37,0,7);c.moveTo(-.27,-.26);c.lineTo(.27,.26);c.stroke();
  }
  if(k==="bend"){
    c.beginPath();for(const [x,y] of [[0,-.455],[.455,0],[0,.455],[-.455,0]])c.lineTo(x,y);
    c.closePath();c.strokeStyle=dark;c.lineWidth=.022;c.stroke();
  }
  if(k==="triangle"||k==="bend"){
    if(k==="triangle"){c.translate(0,.16);c.scale(.61,.71);}
    c.strokeStyle=dark;c.lineWidth=.09;c.beginPath();c.moveTo(-.115,.26);c.lineTo(-.115,.08);
    c.quadraticCurveTo(-.115,-.12,.085,-.12);c.stroke();
    poly(dark,[.055,-.25],[.25,-.12],[.055,.01]);
  }
  c.restore();
}
const plate = k => ["mile","grade","triangle","bend","chevron","oneway","parking"].includes(k);
