// The Garage's workshop: a two-post lift in the middle of a working bay, an engine on a hoist by the rig's nose, and the
// room round them (benches, tool chests, tire rack, compressor), and the lot out front, seen through the open door ahead of
// the rig's nose: that is where a rig is picked, and the shop is where it is fitted. Drawn in code, with no downloads: every
// part is a coloured shape, and a whole wall of them is merged into at most four meshes, so the room costs little to draw.
//
// Metres. The rig stands at the origin with its nose toward -Z. js/garage-view.js owns the rig, the camera and the clock;
// this file owns the room. What it offers:
//   new Workshop({ lite, look })      lite: Low graphics; look: another garage than the off-road one (js/garage-looks.js), which
//                                     brings its own walls, floor, things along them, street face and what is out front
//   .group                            add it to the scene
//   .look(cam, out)                   hides the walls (and what stands on them) that are between the camera and the bay;
//                                     out: the rig is out front, so the front of the building is what is looked at
//   .back(on)                         the back lot: night, strings of bulbs (the vehicles under More)
//   .fitRig({ halfW, nose, belly, points })   the size of the rig on the lift, so posts, arms and hoist stand clear of it
//   .lift(h, arm)                     the arms at height h above the rig's ride height; arm 0 folded back, 1 under the frame
//   .engine(e)                        the engine on the hoist, from engineOf() in rigs.js
//   .hang(dy, swing)                  the hoist's chain: dy above its resting height, swing in radians
//   .engineAt                         where the engine hangs (Vector3)
//   .dispose()
import * as THREE from "../vendor/three.module.min.js";

export const ROOM = { x: 6.4, z: 7.6, h: 4.7 };      // half width, half length, height of the ceiling
export const YARD = { z: -ROOM.z - 12.5, r: 9 };      // the work yard: how far out its middle is, and how much ground round that is clear, m
export const DOOR = { x: 2.35, h: 3.85 };      // the open door in the front wall (-Z): half width, height
const NIGHT = new THREE.Color("#4d5478"), TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------- shapes
// A box with its edges rounded off by b: the edges are what catch the light on painted steel.
function soft(w, h, d, b = 0.02) {
  const g = blankBox(true), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2]; b = Math.min(b, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9);
  for (let i = 0; i < p.count; i++) {
    const s = [p.getX(i), p.getY(i), p.getZ(i)], o = [0, 0, 0], c = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const v = s[k]; c[k] = Math.sign(v) * (H[k] - b); o[k] = Math.abs(v) > 1 ? Math.sign(v) : 0; }
    const L = Math.hypot(...o) || 1; for (let k = 0; k < 3; k++) { o[k] /= L; c[k] += o[k] * b; } p.setXYZ(i, ...c); n.setXYZ(i, ...o);
  }
  return g;
}
// Only immutable source arrays are shared. Each part owns the attributes Kit transforms.
const corners = [1,3].map(n=>{
  const g=new THREE.BoxGeometry(n,n,n,n,n,n);
  const data=[g.attributes.position.array,g.attributes.normal.array,g.index.array];
  g.dispose(); return data;
});
function blankBox(rounded) {
  const [p,n,index]=corners[rounded?1:0];
  return new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(p.slice(),3))
    .setAttribute("normal",new THREE.BufferAttribute(n.slice(),3)).setIndex(new THREE.BufferAttribute(index,1));
}
function box(w,h,d) {
  const g=blankBox(false), p=g.attributes.position.array;
  for(let i=0;i<p.length;i+=3){p[i]*=w;p[i+1]*=h;p[i+2]*=d;}
  return g;
}
const cyl = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
const rodX = (r, l, n = 14, r2 = r) => cyl(r, l, n, r2).rotateZ(Math.PI / 2), rodZ = (r, l, n = 14, r2 = r) => cyl(r, l, n, r2).rotateX(Math.PI / 2);
const ring = (R, r, n = 20, m = 8) => new THREE.TorusGeometry(R, r, m, n);
// A round bar from a to b.
function bar(a, b, r, n = 8) { const d = b.clone().sub(a), g = cyl(r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
const hose = (pts, r, n = 16, m = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, m);

const indexed = g => { const n = g.attributes.position.count; return g.setIndex(Array.from({ length: n }, (_, i) => i)); };
// Shapes gathered by finish, then merged: one mesh for each finish.
class Kit {
  constructor(mats) { this.detail = !!mats.alloy; this.mats = mats; this.lists = {}; this.at = new THREE.Matrix4(); }
  // Everything added inside fn stands at x, y, z, turned by yaw.
  in(x, y, z, yaw, fn) { const was = this.at.clone(); this.at.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)); fn(); this.at.copy(was); return this; }
  add(finish, color, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z); geo.applyMatrix4(m.premultiply(this.at));
    (this.lists[finish] || (this.lists[finish] = [])).push([geo, new THREE.Color(color)]); return this;
  }
  bake(shadow = true) {
    const out = new THREE.Group();
    for (const f in this.lists) {
      let n = 0, ni = 0; for (const [g] of this.lists[f]) { n += g.attributes.position.count; ni += g.index.count; }
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), I = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, q = 0;
      for (const [g, c] of this.lists[f]) {
        const p = g.attributes.position; P.set(p.array, o * 3); N.set(g.attributes.normal.array, o * 3);
        if (g.attributes.color) C.set(g.attributes.color.array,o*3);
        else for (let i=0;i<p.count;i++) {
          C[(o+i)*3]=c.r; C[(o+i)*3+1]=c.g; C[(o+i)*3+2]=c.b;
        }
        for (let i = 0; i < g.index.count; i++) I[q++] = g.index.array[i] + o; o += p.count; g.dispose();
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
      const m = new THREE.Mesh(g, this.mats[f]); m.castShadow = shadow && f !== "glow"; m.receiveShadow = f !== "glow"; out.add(m);
    }
    this.lists = {}; return out;
  }
}
function sheet(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// ---------------------------------------------------------------- surfaces
const PX = 80;      // pixels a metre on the walls
// Soft baked light and contact shadows in canvas coordinates.
function pool(c,x,y,w,h,color) {
  c.save(); c.translate(x,y); c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+"00");
  c.fillStyle=g; c.fillRect(-1,-1,2,2); c.restore();
}
// The same staggered joints as the colour pass. A repeating two-course tile fits
// both wall lengths. Fine aggregate breaks up the specular lobe on the slab.
function relief(wall) {
  const size=wall?64:256, R=rnd(894);
  const t=sheet(size,size,(c,w,h)=>{
    const im=c.createImageData(w,h), d=im.data;
    for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++) {
      const a=(x+((y>>5)&1)*32)%64,b=y%32;
      const edge=n=>n===0?-48:n===1?-18:n===30?18:n===31?48:0;
      d[i++]=128+(wall?edge(a>>1):0)+(R()-.5)*(wall?10:23);
      d[i++]=128-(wall?edge(b):0)+(R()-.5)*(wall?10:23);
      d[i++]=250; d[i++]=255;
    }
    c.putImageData(im,0,0);
  });
  t.colorSpace=THREE.NoColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}
// A block wall: painted dark to shoulder height with an amber line over it, bare block above, lit by the tubes.
export const FACE = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
function wallArt(x, w, h, seed) {
  const R = rnd(seed), unit = h / ROOM.h, dado = h - 1.25 * unit; x.fillStyle = "#8d8474"; x.fillRect(0, 0, w, h); x.fillStyle = "#2b3336"; x.fillRect(0, dado, w, h - dado); x.fillStyle = "#c98f2c"; x.fillRect(0, dado - 6, w, 7);
  const bh = 0.2 * unit, bw = w / Math.round(w / (0.4 * unit));
  for (let j = 0, y = h; y > 0; j++, y -= bh) for (let i = -1; i * bw < w; i++) {
    const bx = i * bw + (j % 2 ? bw / 2 : 0), v = R(); x.fillStyle = v < 0.5 ? "rgba(0,0,0," + (0.02 + v * 0.13).toFixed(3) + ")" : "rgba(255,240,215," + ((v - 0.5) * 0.11).toFixed(3) + ")"; x.fillRect(bx, y - bh, bw - 1, bh - 1);
    x.fillStyle = "rgba(0,0,0,.26)"; x.fillRect(bx, y - 1, bw, 1); x.fillRect(bx + bw - 1, y - bh, 1, bh); x.fillStyle = "rgba(255,245,225,.07)"; x.fillRect(bx, y - bh, bw, 1);
  }
  for (let i = 0; i < 26; i++) { const px = R() * w, len = 20 + R() * 90, g = x.createLinearGradient(0, dado + 4, 0, dado + 4 + len); g.addColorStop(0, "rgba(10,8,5,.28)"); g.addColorStop(1, "rgba(10,8,5,0)"); x.fillStyle = g; x.fillRect(px, dado + 2, 1 + R() * 4, len); }
  let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(8,6,4,.72)"); g.addColorStop(0.3, "rgba(8,6,4,.12)"); g.addColorStop(0.72, "rgba(8,6,4,.1)"); g.addColorStop(1, "rgba(8,6,4,.62)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "rgba(8,6,4,.6)"); g.addColorStop(0.14, "rgba(8,6,4,0)"); g.addColorStop(0.86, "rgba(8,6,4,0)"); g.addColorStop(1, "rgba(8,6,4,.6)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (const t of [.19,.48,.79]) pool(x,w*t,h*.34,w*.22,h*.5,"#fff1c633");
  pool(x,w*.5,h,w,.21*h,"#0a0c10bd");
  if(seed===3) pool(x,w*.58,h*.51,w*.17,h*.34,"#ffca773f");
}
function floorArt(x, w, h) {
  const R = rnd(11), k = w / (ROOM.x * 2), X = m => (m + ROOM.x) * k, Z = m => (m + ROOM.z) * k; x.fillStyle = "#5d5850"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const r = 20 + R() * 120, cx = R() * w, cy = R() * h, g = x.createRadialGradient(cx, cy, 0, cx, cy, r), d = R() < 0.55; g.addColorStop(0, d ? "rgba(20,17,13,.11)" : "rgba(255,246,228,.055)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
  for (let i = 0; i < 2600; i++) { const v = R() < .5 ? 0 : 255; x.fillStyle = "rgba(" + v + "," + v + "," + v + ",.05)"; x.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
  x.fillStyle = "rgba(12,10,8,.6)"; for (const m of [-3.8, 0, 3.8]) x.fillRect(X(m) - 1, 0, 2, h); for (const m of [-3.8, 0, 3.8]) x.fillRect(0, Z(m) - 1, w, 2);      // saw cuts
  // the bay: a painted outline, hatched at the posts, and a drain across the door end
  x.strokeStyle = "rgba(214,154,48,.72)"; x.lineWidth = 0.1 * k; x.strokeRect(X(-2.75), Z(-3.6), 5.5 * k, 7.2 * k);
  x.save(); x.beginPath(); for (const s of [-1, 1]) x.rect(X(s * 2.35 - 0.4), Z(-0.62), 0.8 * k, 1.24 * k); x.clip(); x.fillStyle = "rgba(26,22,16,.75)"; x.fillRect(0, 0, w, h); x.strokeStyle = "rgba(222,162,52,.85)"; x.lineWidth = 0.11 * k; for (let i = -10; i < 90; i++) { x.beginPath(); x.moveTo(X(-3.4) + i * 0.24 * k, Z(-0.9)); x.lineTo(X(-3.4) + i * 0.24 * k - 1.8 * k, Z(0.9)); x.stroke(); } x.restore();
  x.fillStyle = "#23211d"; x.fillRect(X(-2.2), Z(-5.6), 4.4 * k, 0.22 * k); x.fillStyle = "#514d46"; for (let i = 0; i < 74; i++) x.fillRect(X(-2.18) + i * 0.06 * k, Z(-5.58), 0.03 * k, 0.18 * k);
  // tire marks in from the door, and what has been spilled
  for (const s of [-0.82, 0.82]) for (let j = 0; j < 5; j++) { x.strokeStyle = "rgba(14,12,10,.13)"; x.lineWidth = (0.12 + R() * 0.12) * k; x.beginPath(); x.moveTo(X(s + (R() - 0.5) * 0.3), Z(-7.6)); x.bezierCurveTo(X(s + (R() - 0.5) * 0.4), Z(-4), X(s), Z(-2), X(s + (R() - 0.5) * 0.1), Z(1.8)); x.stroke(); }
  for (let i = 0; i < 26; i++) { const cx = X((R() - 0.5) * 9), cy = Z((R() - 0.5) * 12), r = (0.05 + R() * 0.34) * k, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, "rgba(16,13,9,.62)"); g.addColorStop(0.7, "rgba(16,13,9,.4)"); g.addColorStop(1, "rgba(16,13,9,0)"); x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, r, r * (0.5 + R() * 0.5), R() * 3, 0, TAU); x.fill(); }
  const g = x.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, h * 0.6); g.addColorStop(0, "rgba(8,6,4,0)"); g.addColorStop(1, "rgba(8,6,4,.62)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for(const sign of [-1,1]){
    for(const z of [-3.2,.9,5]) {
      pool(x,X(sign*3.4),Z(z),2.65*k,3.1*k,"#fff1d82a");
      pool(x,X(sign*3.4),Z(z),.51*k,2.2*k,"#f8efdc17");
    }
    // Worn line paint and rubber left by the tread shoulders.
    x.fillStyle="#514c4499";
    for(let i=0;i<280;i++){
      const z=(R()-.5)*7.26;
      x.fillRect(X(sign*(2.7+.1*R())),Z(z),R()*5,R()*5);
      x.fillRect(X((R()-.5)*5.55),Z(sign*(3.55+.1*R())),R()*6,R()*4);
    }
    for(let i=0;i<67;i++) {
      const z=-7.6+i*.145, a=sign*(.85+.075*Math.sin(z));
      x.fillStyle=R()<.6?"#17181c38":"#19171821";
      for(const b of [-1,1]) x.fillRect(X(a+.115*b),Z(z+.028*b),.065*k,.073*k);
    }
    pool(x,X(sign*6.05),h*.5,1.6*k,h*.68,"#101114e6");
    for(const z of [-5,-3,-1,1,3,5]) pool(x,X(sign*5.96),Z(z),.92*k,1.84*k,"#080808e8");
    for(const a of [-4.4,4.4]) pool(x,X(a),Z(sign*7.18),2.9*k,1.15*k,"#08090bff");
  }
  for(const [a,z,r] of [[3.6,2.2,.7],[-3.7,3.4,.62],[-3.9,5.1,.78]]) pool(x,X(a),Z(z),r*k,r*k,"#100e0acc");
  for(let i=0;i<11;i++) {
    const a=X(R()*6-3), b=Z(R()*7-3.5);
    for(let j=0;j<21;j++){
      x.fillStyle=j<6?"#211b1860":"#211b183b";
      x.beginPath(); x.arc(a+(R()-.5)*k*.38,b+(R()-.5)*k*.31,k*(j<6?.06:.015)*R(),0,TAU); x.fill();
    }
  }
}
// The front of the building: ribbed steel, a dark skirt, and the light of the lamps and the door on it.
function frontArt(x, w, h) {
  const k = w / (ROOM.x * 2), R = rnd(9); x.fillStyle = "#5c3a2a"; x.fillRect(0, 0, w, h); const rib = 0.16 * k; for (let i = 0; i * rib < w; i++) { const g = x.createLinearGradient(i * rib, 0, (i + 1) * rib, 0); g.addColorStop(0, "rgba(0,0,0,.34)"); g.addColorStop(0.3, "rgba(255,225,190,.12)"); g.addColorStop(0.75, "rgba(255,225,190,.03)"); g.addColorStop(1, "rgba(0,0,0,.3)"); x.fillStyle = g; x.fillRect(i * rib, 0, rib + 1, h); }
  for (let i = 0; i < 46; i++) { const px = R() * w, y = R() * h * 0.7, L = (0.3 + R() * 1.4) * k, g = x.createLinearGradient(0, y, 0, y + L); g.addColorStop(0, "rgba(30,14,6,.34)"); g.addColorStop(1, "rgba(30,14,6,0)"); x.fillStyle = g; x.fillRect(px, y, 2 + R() * 7, L); }
  x.fillStyle = "#23211e"; x.fillRect(0, h - 0.55 * k, w, 0.55 * k); x.fillStyle = "#c98f2c"; x.fillRect(0, h - 0.62 * k, w, 0.07 * k);
  for(let i=0;i<80;i++) {
    const a=(i+.47)*rib;
    for(const y of [.48,2.61,4.78]) {
      const b=y*k;
      x.fillStyle="#2b211d"; x.fillRect(a,b,2,2);
      x.fillStyle="#d2a36b8a"; x.fillRect(a,b,1,1);
      if(R()<.31){
        const len=k*(.1+R()*.66), stain=x.createLinearGradient(a,b,a,b+len);
        stain.addColorStop(0,"#36190794"); stain.addColorStop(1,"#481d0600");
        x.fillStyle=stain; x.fillRect(a-1,b+2,2+R()*3,len);
      }
    }
  }
  x.globalCompositeOperation = "lighter"; for (const m of [-4.45, 4.45, 0]) { const cx = (m + ROOM.x) * k, cy = h - (m ? 3.6 : 4.7) * k, r = (m ? 2.3 : 3) * k, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, "rgba(255,196,110,.42)"); g.addColorStop(1, "rgba(255,196,110,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); } x.globalCompositeOperation = "source-over";
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(10,8,12,.4)"); g.addColorStop(0.3, "rgba(10,8,12,0)"); g.addColorStop(0.8, "rgba(10,8,6,0)"); g.addColorStop(1, "rgba(10,8,6,.4)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
}
// The lot: a poured apron at the door, then packed dirt and gravel, with tracks. Its lower edge is at the building.
function lotArt(x, w, h) {
  const R=rnd(31), k=w/20, X=m=>w/2+m*k, Z=m=>h-m*k;
  x.fillStyle="#493125"; x.fillRect(0,0,w,h);
  for(let i=0;i<165;i++) pool(x,R()*w,R()*h,k*(.3+R()*3),k*(.25+R()),i%2?"#a5704836":"#23181945");
  x.fillStyle="#534a41"; x.fillRect(X(-3.25),Z(1.6),6.5*k,1.6*k);
  // A small seamless scatter tile keeps creation independent of the apron size.
  const grain=document.createElement("canvas"); grain.width=grain.height=224;
  const chips=grain.getContext("2d");
  for(let i=0;i<1310;i++){
    const a=R()*224,b=R()*224,d=.5+R()**3*3.3;
    chips.fillStyle=i%2?"#eace9f31":"#18131866"; chips.fillRect(a,b,d,d*.63);
    if(d>2.4){chips.fillStyle="#100c1066";chips.fillRect(a,b+d*.6,d,.8);}
  }
  x.fillStyle=x.createPattern(grain,"repeat"); x.fillRect(0,0,w,h);
  for(const side of [-1,1]) {
    for(const bend of [-.042,.013,.042]){
      const path=z=>X(.88*side+bend*z*z+.05*Math.sin(z));
      for(const [shift,size,col] of [[.2,.11,"#d7a67329"],[0,.36,"#23171448"],[0,.22,"#1f171430"]]){
        x.beginPath(); x.strokeStyle=col; x.lineWidth=k*size;
        for(let j=0;j<=100;j++) x.lineTo(path(j*.17)+k*shift,Z(j*.17));
        x.stroke();
      }
      for(let z=.03;z<16;z+=.158) for(const a of [-1,1]) {
        x.fillStyle=R()<.5?"#140f105a":"#1f191931";
        x.save(); x.translate(path(z)+k*.094*a,Z(z)); x.rotate(.42*a+Math.atan(2*bend*z));
        x.fillRect(-k*.068,-k*.037,k*.14,k*.074); x.restore();
      }
    }
    pool(x,X(side*4.4),Z(.18),k*2.42,k*1.48,"#0e0a0cde");
    for(let j=0;j<8;j++) pool(x,X(side*8.2),Z(.6+j*2.4),.65*k,.28*k,"#0f0b0dbf");
  }
  pool(x,X(0),h,5.6*k,6.4*k,"#e69a5245");
  for(const a of [-5.6,-4.95,3.35,4.15]) pool(x,X(a),Z(.8),.72*k,.76*k,"#100b0bf9");
  for(const a of [-2.67,2.67]) pool(x,X(a),Z(.7),.36*k,.32*k,"#100b0bd7");
  for(const a of [0,w]){
    const edge=x.createLinearGradient(a,0,a? w*.85:w*.15,0);
    edge.addColorStop(0,"#39271f"); edge.addColorStop(1,"#39271f00");
    x.fillStyle=edge; x.fillRect(a?w*.85:0,0,w*.15,h);
  }
  const g=x.createLinearGradient(0,0,0,h);
  g.addColorStop(0,"#39271f"); g.addColorStop(.76,"#1a101200"); x.fillStyle=g; x.fillRect(0,0,w,h);
}
// The work yard's dirt, 148 m across: pale where it is dry, dark where it is damp, and crossed by the prints of tracks a hand wide.
function yardArt(x, w, h) {
  const R = rnd(58), k = w / 148, C = w / 2; x.fillStyle = "#6d4a35"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) pool(x, R() * w, R() * h, k * (1.5 + R() * 8), k * (1 + R() * 4), i % 2 ? "#a5765244" : "#2d1c1444");
  for (let i = 0; i < 9000; i++) { x.fillStyle = i % 2 ? "#e2b68a2e" : "#1a100c3c"; const d = 0.6 + R() ** 3 * 2.4; x.fillRect(R() * w, R() * h, d, d); }
  for (let i = 0; i < 13; i++) {      // a machine has been across: two bands of cleat marks, bending
    const a = i ? R() * TAU : Math.PI / 2, off = i ? (R() - 0.5) * 26 : 0, bend = i ? (R() - 0.5) * 0.02 : 0.002;
    x.save(); x.translate(C, C); x.rotate(a); x.translate(0, off * k); for (const s of [-1.25, 1.25]) for (let d = i ? -34 : 2; d < 34; d += 0.55) { x.save(); x.translate(d * k, (s + bend * d * d) * k); x.rotate(Math.atan(2 * bend * d)); x.fillStyle = "#20130d55"; x.fillRect(-0.12 * k, -0.33 * k, 0.24 * k, 0.66 * k); x.fillStyle = "#d9a87c24"; x.fillRect(0.12 * k, -0.33 * k, 0.12 * k, 0.66 * k); x.restore(); } x.restore();
  }
  pool(x, C, C, 5 * k, 7 * k, "#2a1a1230");
}
function skyArt(x, w, h, night) {
  const g = x.createLinearGradient(0, 0, 0, h); (night ? [[0, "#070a14"], [0.5, "#121a30"], [0.86, "#2c2b48"], [1, "#3c3350"]] : [[0, "#2b3a55"], [0.45, "#6d6a80"], [0.72, "#d08a5e"], [0.9, "#f2b765"], [1, "#f6cf8c"]]).forEach(([a, c]) => g.addColorStop(a, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); const R = rnd(17);
  if (!night) for (let i = 0; i < 26; i++) { const cx = R() * w, cy = h * (0.3 + R() * 0.42), r = 30 + R() * 110, q = x.createRadialGradient(cx, cy * 9, 0, cx, cy * 9, r); q.addColorStop(0, "rgba(255,206,150,.32)"); q.addColorStop(1, "rgba(255,206,150,0)"); x.save(); x.scale(1, 1 / 9); x.fillStyle = q; x.fillRect(cx - r, cy * 9 - r, r * 2, r * 2); x.restore(); }
  if(!night) for(let i=0;i<38;i++){
    const a=R()*w,b=h*(.31+.4*R());
    for(let j=0;j<9;j++) pool(x,a+R()*74,b+R()*10,16+R()*57,1+R()*4,j%3?"#ffce9021":"#5e506429");
  }
  // mesas far off, hills nearer (both ends meet)
  const land = (c, y, a, f, flat) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 1024; i++) { const t = i / 1024 * TAU; let v = Math.sin(t * f) + 0.6 * Math.sin(t * (f * 2 + 1) + 1.3) + 0.35 * Math.sin(t * (f * 5 + 2) + 0.4); if (flat) v = Math.max(-0.4, Math.min(0.75, v * 1.9)); x.lineTo(i / 1024 * w, h * y - v * a * h); } x.lineTo(w, h); x.fill(); };
  land(night ? "#1a1a2d" : "#8a5a52", 0.775, 0.083, 8, true); land(night ? "#131322" : "#5f3c33", 0.858, 0.055, 13, false); land(night ? "#0c0c15" : "#38271d", 0.93, 0.018, 11, false);
}
function signArt(x, w, h) {
  x.fillStyle = "#1c1712"; x.fillRect(0, 0, w, h); x.strokeStyle = "#e0a33a"; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); x.textAlign = "center"; x.textBaseline = "middle";
  x.shadowColor = "rgba(240,170,60,.9)"; x.shadowBlur = 26; x.fillStyle = "#ffd894"; x.font = "700 " + h * 0.5 + "px " + FACE; x.fillText("RIG HERO", w / 2, h * 0.4, w * 0.86); x.shadowBlur = 0; x.fillStyle = "#f1e8d6"; x.font = "600 " + h * 0.17 + "px " + FACE; x.fillText("O F F - R O A D   G A R A G E", w / 2, h * 0.76, w * 0.8);
}
function posterArt(sky, hill, near, a, b) { return (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky); g.addColorStop(1, "#f0c37a"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#f8e2b0"; x.beginPath(); x.arc(w * 0.68, h * 0.3, w * 0.12, 0, TAU); x.fill();
  const ridge = (c, y, k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 12; i++) x.lineTo(i / 12 * w, y * h - Math.abs(Math.sin(i * k)) * h * 0.16); x.lineTo(w, h); x.fill(); }; ridge(hill, 0.6, 1.7); ridge(near, 0.76, 0.9);
  x.fillStyle = "#17120c"; x.fillRect(0, h * 0.8, w, h * 0.2); x.fillStyle = "#f1e8d6"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 " + h * 0.085 + "px " + FACE; x.fillText(a, w / 2, h * 0.865, w * 0.9); x.fillStyle = "#e0a33a"; x.font = "600 " + h * 0.05 + "px " + FACE; x.fillText(b, w / 2, h * 0.945, w * 0.9);
}; }
// A steel roll-up door with a row of windows on the evening outside.
function doorArt(x, w, h) {
  const n = 17; for (let i = 0; i < n; i++) { const y = i * h / n, g = x.createLinearGradient(0, y, 0, y + h / n); g.addColorStop(0, "#5d5f5c"); g.addColorStop(0.5, "#7d7f7a"); g.addColorStop(0.9, "#454745"); g.addColorStop(1, "#1d1e1d"); x.fillStyle = g; x.fillRect(0, y, w, h / n + 1); }
  for (let i = 0; i < 4; i++) { const px = w * (0.07 + i * 0.225), pw = w * 0.185, py = h * 0.3, ph = h * 0.115, g = x.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, "#5b7393"); g.addColorStop(0.6, "#d79a62"); g.addColorStop(1, "#f0bf74"); x.fillStyle = "#1b1b19"; x.fillRect(px - 6, py - 6, pw + 12, ph + 12); x.fillStyle = g; x.fillRect(px, py, pw, ph); x.fillStyle = "rgba(60,38,28,.9)"; x.beginPath(); x.moveTo(px, py + ph); for (let k = 0; k <= 8; k++) x.lineTo(px + k / 8 * pw, py + ph * (0.78 - 0.24 * Math.abs(Math.sin(k * 1.3 + i * 2)))); x.lineTo(px + pw, py + ph); x.fill(); }
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(8,6,4,.45)"); g.addColorStop(0.4, "rgba(8,6,4,0)"); g.addColorStop(1, "rgba(8,6,4,.4)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- things that stand in the room
const RED = "#a8281c", AMBER = "#cf8f25", LIFT = AMBER, DARK = "#1b1b1b", STEEL = "#9ba0a3", BLUE = "#26506f", GREEN = "#3e5f43";
// A tire on its rim, standing on its tread, facing +X.
// Populate a tire's staggered tread in one indexed buffer. This avoids building
// and transforming a thousand individual BoxGeometry instances on every visit.
function tread(r,w) {
  const unit=box(w*.4,.024,r*.17), {position:p,normal:n}=unit.attributes;
  const pos=new Float32Array(p.count*3*40), norm=new Float32Array(pos.length);
  const idx=new Uint16Array(unit.index.count*40);
  for(let j=0;j<40;j++){
    const a=TAU*j/40, c=Math.cos(a), s=Math.sin(a), offset=j*p.count;
    for(let i=0;i<p.count;i++){
      const q=(i+offset)*3, y=p.getY(i)+r+.004,z=p.getZ(i);
      pos[q]=p.getX(i)+(j%2?1:-1)*w*.25;
      pos[q+1]=y*c-z*s; pos[q+2]=y*s+z*c;
      norm[q]=n.getX(i);
      norm[q+1]=n.getY(i)*c-n.getZ(i)*s; norm[q+2]=n.getY(i)*s+n.getZ(i)*c;
    }
    for(let i=0;i<unit.index.count;i++) idx[j*unit.index.count+i]=offset+unit.index.array[i];
  }
  unit.dispose();
  return new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(pos,3))
    .setAttribute("normal",new THREE.BufferAttribute(norm,3)).setIndex(new THREE.BufferAttribute(idx,1));
}
function tire(k, x, y, z, r = 0.42, w = 0.28, rim = "#a9acad", yaw = 0, flat = false) {
  const g = (geo) => { if (flat) geo.rotateZ(Math.PI / 2); return geo.rotateY(yaw); };
  const prof = [[r * 0.56, -w / 2], [r * 0.72, -w * 0.54], [r * 0.93, -w * 0.5], [r, -w * 0.38], [r, w * 0.38], [r * 0.93, w * 0.5], [r * 0.72, w * 0.54], [r * 0.56, w / 2]].map(p => new THREE.Vector2(...p));
  k.add("matte", "#17181a", g(new THREE.LatheGeometry(prof, 26).rotateZ(Math.PI / 2)), x, y, z);
  k.add("matte","#101112",g(tread(r,w)),x,y,z);
  if (!rim) return;
  k.add("steel", rim, g(rodX(r * 0.56, w * 0.9, 22)), x, y, z).add("matte", "#0b0b0c", g(rodX(r * 0.47, w * 0.92, 20)), x, y, z);
  for (let i = 0; i < 6; i++) k.add("steel", rim, g(box(w * 0.98, r * 0.46, r * 0.12).translate(0, r * 0.28, 0).rotateX(i / 6 * TAU)), x, y, z);
  k.add("steel", rim, g(rodX(r * 0.13, w * 1.04, 12)), x, y, z);
}
// A roller cabinet, its drawers facing +X.
function chest(k, h, w, color, rows) {
  k.add("paint", color, soft(0.52, h, w, 0.018), 0, h / 2 + 0.12, 0).add("matte", DARK, box(0.46, 0.05, w - 0.06), 0, 0.1, 0).add("matte", "#26221d", soft(0.5, 0.02, w - 0.03, 0.008), 0, h + 0.13, 0);
  if(k.detail) k.add("matte","#131313",box(.014,h-.04,w-.05),.261,.12+h/2,0);
  for (let i = 0, y = h + 0.09; i < rows.length; i++) { const dh = rows[i] * (h - 0.06); y -= dh;
    if(k.detail) k.add("matte","#161719",box(.024,.046,w-.115),.278,y+dh-.038,0)
      .add("steel","#c0c1bf",box(.041,.017,w-.12),.296,y+dh-.021,0)
      .add("paint","#dfd4bb",box(.011,.034,.105),.276,y+.037,w*.31);
    k.add("paint", color, soft(0.02, dh - 0.016, w - 0.07, 0.008), 0.265, y + dh / 2, 0).add("steel", STEEL, box(0.022, 0.014, w - 0.12), 0.284, y + dh - 0.028, 0); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add("matte", "#0f0f0f", rodX(0.05, 0.035, 12), a * 0.2, 0.05, b * (w / 2 - 0.08));
}
function bench(k, len) {
  if(k.detail) {
    k.add("steel",STEEL,box(.012,.062,len),.36,.922,0);
    for(const s of [-1,1]){
      k.add("steel",STEEL,cyl(.013,.034,8),-.05,1.203,-len*.05+.088*s)
        .add("matte",s>0?RED:DARK,hose([[-.05,1.22,-len*.05+.088*s],[.07,1.24,.1*s],[.14,1.01,.22*s],[.19,.963,.35*s]],.009,10,5));
      k.add("steel",STEEL,box(.049,.025,.18),.315+s*.046,1.15,len*.33);
    }
  }
  k.add("matte", "#6d4b2b", soft(0.72, 0.07, len, 0.012), 0, 0.92, 0);
  for (const s of [-1, 1]) for (const a of [-0.3, 0.3]) k.add("paint", BLUE, box(0.06, 0.88, 0.06), a, 0.44, s * (len / 2 - 0.08));
  k.add("paint", BLUE, box(0.56, 0.04, len - 0.1), 0, 0.26, 0);
  // vise, a battery on charge, tins, a crate of parts below
  k.add("steel", "#54616b", soft(0.2, 0.1, 0.13, 0.02), 0.2, 1.0, len * 0.33).add("steel", "#54616b", soft(0.06, 0.12, 0.17, 0.015), 0.27, 1.09, len * 0.33).add("steel", "#54616b", soft(0.06, 0.12, 0.17, 0.015), 0.36, 1.09, len * 0.33).add("steel", STEEL, rodX(0.014, 0.34, 8), 0.34, 1.05, len * 0.33).add("steel", STEEL, cyl(0.009, 0.24, 6), 0.5, 1.05, len * 0.33);
  k.add("matte", "#16181a", soft(0.18, 0.2, 0.26, 0.015), -0.05, 1.05, -len * 0.05).add("paint", RED, soft(0.17, 0.04, 0.25, 0.01), -0.05, 1.17, -len * 0.05);
  [["#b7472a", 0.055, 0.15, -0.36], ["#d6d0c0", 0.05, 0.2, -0.32], [AMBER, 0.045, 0.22, -0.28], ["#2f6b4d", 0.06, 0.13, -0.23]].forEach(([c, r, h, z], i) => k.add("paint", c, cyl(r, h, 14), -0.18 + (i % 2) * 0.12, 0.955 + h / 2, len * z));
  k.add("matte", "#4b3b26", soft(0.4, 0.26, 0.5, 0.01), 0, 0.41, len * 0.2).add("paint", GREEN, soft(0.36, 0.3, 0.42, 0.02), 0, 0.43, -len * 0.18); tire(k, 0.02, 0.41, -len * 0.37, 0.2, 0.13, STEEL);
}
// Tools on their board, facing +X, drawn round 0, 0.
function pegboard(k, len) {
  if(k.detail){
    // Socket rails, pliers, a long breaker bar.
    for(const y of [-.14,-.34]){
      k.add("matte",DARK,box(.05,.05,.83),.046,y,.235);
      for(let i=0;i<11;i++) k.add("steel","#c1c3c0",cyl(.015+i*.0017,.062+.005*i,8),.071,y+.046,-.13+.071*i);
    }
    for(const z of [-.43,-.25,-.07]) for(const s of [-1,1]){
      k.add("paint",z===-.25?RED:AMBER,bar(V(.05,.06,z+s*.055),V(.05,.245,z),.016,6))
        .add("steel",STEEL,bar(V(.05,.245,z),V(.05,.335,z-s*.022),.012,6));
    }
    k.add("steel",STEEL,box(.023,.03,.83),.055,-.04,.995).add("paint",RED,box(.05,.056,.23),.053,-.04,1.304);
  }
  k.add("matte", "#3a3227", soft(0.03, 1.05, len, 0.008), 0, 0, 0); const R = rnd(5);
  for (let i = 0; i < 9; i++) { const z = -len / 2 + 0.16 + i * 0.1, L = 0.2 + i * 0.022; k.add("steel", STEEL, box(0.012, L, 0.02), 0.028, 0.4 - L / 2, z).add("steel", STEEL, ring(0.02, 0.009, 10, 5).rotateY(Math.PI / 2), 0.028, 0.4, z).add("steel", STEEL, ring(0.022, 0.009, 10, 5).rotateY(Math.PI / 2), 0.028, 0.4 - L, z); }
  for (let i = 0; i < 7; i++) { const z = 0.02 + i * 0.095, c = [RED, AMBER, "#1f4b7a"][i % 3]; k.add("paint", c, cyl(0.016, 0.1, 8), 0.035, 0.36, z).add("steel", STEEL, cyl(0.005, 0.16, 6), 0.035, 0.23, z); }
  for (let i = 0; i < 3; i++) { const z = len / 2 - 0.62 + i * 0.2; k.add("matte", "#8a5a2c", cyl(0.014, 0.3, 8), 0.035, 0.27, z).add("steel", "#5d6367", soft(0.045, 0.05, 0.13, 0.01), 0.035, 0.42, z); }
  for (let i = 0; i < 4; i++) k.add("matte", ["#1a1a1a", "#a33a1f", "#1a1a1a", "#c9972e"][i], ring(0.1 + R() * 0.03, 0.014, 20, 6).rotateY(Math.PI / 2), 0.04, -0.25, -len / 2 + 0.24 + i * 0.29);
  k.add("steel", STEEL, ring(0.13, 0.012, 22, 6).rotateY(Math.PI / 2), 0.03, -0.27, len / 2 - 0.55).add("steel", "#6e7478", box(0.02, 0.05, 0.62), 0.035, -0.46, len / 2 - 0.45);
}
function drum(k, x, z, color) {
  if(k.detail){
    for(const y of [.283,.57,.854]) k.add("matte","#383431",cyl(.293,.022,18),x,y-.014,z);
    k.add("paint","#c0b59c",cyl(.292,.128,22),x,.43,z).add("steel",STEEL,cyl(.025,.018,6),x-.14,.873,z);
  }
  k.add("paint", color, cyl(0.29, 0.86, 22), x, 0.43, z); for (const y of [0.02, 0.29, 0.57, 0.86]) k.add("paint", color, ring(0.29, 0.013, 22, 6).rotateX(Math.PI / 2), x, y, z); k.add("steel", "#4d5052", cyl(0.27, 0.01, 22), x, 0.855, z).add("steel", STEEL, cyl(0.035, 0.03, 10), x + 0.14, 0.87, z); }
function compressor(k) {
  if(k.detail) {
    k.add("paint","#eee7d5",rodX(.043,.012),.332,1.2,0)
      .add("matte",DARK,bar(V(.34,1.2,0),V(.34,1.224,.022),.004,5))
      .add("steel","#b27f45",rodX(.027,.093,8),.327,1.06,0)
      .add("matte","#1b2224",hose([[.364,1.06,0],[.46,1,-.18],[.43,.27,-.32],[.36,.13,.14],[.32,.73,.28]],.016,21,6));
    for(let i=0;i<3;i++) k.add("paint","#99542c",ring(.186,.012,18,5),.35+i*.025,.71,.13,0,Math.PI/2);
  }
  k.add("paint", RED, cyl(0.3, 1.25, 22), 0, 0.86, 0).add("paint", RED, new THREE.SphereGeometry(0.3, 22, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), 0, 1.485, 0).add("matte", DARK, box(0.55, 0.03, 0.42), 0, 1.66, 0);
  for (let i = 0; i < 3; i++) k.add("matte", DARK, box(0.05, 0.3, 0.05), Math.cos(i * 2.1) * 0.26, 0.13, Math.sin(i * 2.1) * 0.26);
  k.add("steel", "#4a4e51", soft(0.2, 0.2, 0.2, 0.03), 0.13, 1.78, 0); for (let i = 0; i < 5; i++) k.add("steel", "#6b7073", box(0.22, 0.012, 0.24), 0.13, 1.74 + i * 0.035, 0);
  k.add("paint", "#2c3b44", rodZ(0.1, 0.3, 16), -0.15, 1.78, 0).add("matte", DARK, rodZ(0.17, 0.03, 22), 0.13, 1.8, 0.2).add("matte", DARK, rodZ(0.07, 0.03, 14), -0.15, 1.78, 0.2).add("steel", STEEL, rodX(0.05, 0.03, 14), 0.31, 1.2, 0);
}
function shelves(k, len) {
  for (const s of [-1, 1]) for (const a of [-0.24, 0.24]) k.add("paint", "#3c4246", box(0.045, 2.2, 0.045), a, 1.1, s * (len / 2 - 0.02));
  if(k.detail) {
    for(const y of [.18,.78,1.38,1.98]) k.add("paint","#555a5e",box(.54,.044,len),0,y,0);
    for(let j=0;j<2;j++){
      const z=(j-.5)*.91;
      // Half shafts on the bottom, flanged differentials and paired dampers.
      k.add("steel",STEEL,rodZ(.033,.83,10),.08,.306,z);
      for(const side of [-1,1]){
        k.add("matte",DARK,rodZ(.091,.152,10),.08,.3,z+side*.32);
        for(let a=0;a<4;a++) k.add("steel","#515355",rodZ(.1,.017,10),.08,.3,z+side*(.265+a*.038));
        const dz=z+.287+side*.083;
        k.add("paint",j?RED:AMBER,cyl(.052,.28,10),.12,.956,dz)
          .add("steel","#bfc3c3",cyl(.019,.147,8),.12,1.17,dz)
          .add("matte",DARK,ring(.032,.014,9,4),.12,1.262,dz,0,Math.PI/2);
      }
      k.add("steel","#72767a",rodX(.203,.142,12),.04,1.012,z-.091)
        .add("steel","#303740",rodX(.173,.19,12,.12),.11,1.012,z-.091);
      for(let i=0;i<10;i++) k.add("steel","#bfc3c3",rodX(.012,.028,6),.119,1.012+.184*Math.sin(i*TAU/10),z-.091+.184*Math.cos(i*TAU/10));
      const pts=Array.from({length:57},(_,i)=>[.09+.113*Math.cos(i*.74),1.426+i*.008,z-.22+.113*Math.sin(i*.74)]);
      k.add("paint",j?AMBER:RED,hose(pts,.018,62,5));
      for(const dz of [.054,.29]){
        k.add("matte",j?BLUE:"#c7bea8",soft(.24,.31,.204,.035),.05,1.559,z+dz)
          .add("paint",RED,cyl(.039,.059,8),.05,1.734,z+dz-.052)
          .add("matte","#292c2f",box(.016,.125,.16),.169,1.55,z+dz)
          .add("matte",j?BLUE:"#c7bea8",box(.035,.08,.095),.04,1.737,z+dz+.05);
      }
      k.add("matte","#896744",box(.39,.32,.76),0,2.162,z)
        .add("matte","#b29667",box(.4,.325,.085),0,2.162,z)
        .add("matte","#d1c3a8",box(.012,.102,.136),.199,2.15,z+.2);
    }
    return;
  }
  const R = rnd(23), C = ["#8a6a3f", "#94764a", "#2c4257", "#7a2a1e", "#b98a2c", "#4a4d4b", "#d2c8b2"];
  for (const y of [0.18, 0.78, 1.38, 1.98]) { k.add("paint", "#3c4246", box(0.54, 0.035, len), 0, y, 0); for (let z = -len / 2 + 0.05; z < len / 2 - 0.22;) { const w = 0.16 + R() * 0.26, h = 0.12 + R() * 0.32; if (z + w > len / 2 - 0.04) break; if (R() > 0.12) k.add("matte", C[R() * C.length | 0], soft(0.3 + R() * 0.14, h, w, 0.01), 0.02, y + 0.018 + h / 2, z + w / 2); z += w + 0.03; } }
}
function cart(k) {
  if(k.detail) {
    k.add("steel",STEEL,hose([[.33,.89,-.18],[.46,.91,-.16],[.46,.91,.16],[.33,.89,.18]],.015,10,6));
    for(let i=0;i<6;i++) k.add("matte",DARK,cyl(.012+.002*i,.012,6),.08+.045*i,.932,-.12);
  }
  for (const y of [0.28, 0.86]) { k.add("paint", RED, soft(0.72, 0.05, 0.44, 0.012), 0, y, 0); for (const s of [-1, 1]) k.add("paint", RED, box(0.72, 0.08, 0.015), 0, y + 0.05, s * 0.215); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add("steel", STEEL, cyl(0.014, 0.86, 8), a * 0.34, 0.5, b * 0.2).add("matte", "#0f0f0f", rodX(0.045, 0.03, 12), a * 0.32, 0.045, b * 0.18);
  k.add("matte", "#1d1e1f", soft(0.2, 0.07, 0.08, 0.02), -0.05, 0.94, 0.04).add("paint", AMBER, soft(0.07, 0.16, 0.06, 0.02), 0.03, 0.98, 0.04, 0, 0, 0.25).add("steel", STEEL, rodX(0.018, 0.08, 8), -0.18, 0.94, 0.04);      // an impact gun
  for (let i = 0; i < 6; i++) k.add("steel", "#b9bec0", cyl(0.016 + i * 0.003, 0.05, 10), 0.14 + i * 0.045 - 0.06, 0.91, -0.12); k.add("matte", "#2c4257", soft(0.34, 0.16, 0.26, 0.015), 0.1, 0.39, 0).add("paint", "#d2c8b2", cyl(0.05, 0.2, 12), -0.22, 0.4, 0.05);
}
function floorJack(k) {
  if(k.detail) for(const s of [-1,1]){
    k.add("paint","#5a5e65",box(.036,.094,.37),.059*s,.14,-.074,.22)
      .add("steel",STEEL,rodX(.033,.034,6),.17*s,.125,.088);
    if(s>0) k.add("matte",DARK,cyl(.066,.017,10),0,.195,-.26);
  }
  k.add("paint", AMBER, soft(0.1, 0.1, 0.62, 0.02), -0.12, 0.11, 0).add("paint", AMBER, soft(0.1, 0.1, 0.62, 0.02), 0.12, 0.11, 0).add("steel", STEEL, cyl(0.06, 0.03, 14), 0, 0.17, -0.26).add("paint", DARK, box(0.1, 0.05, 0.4), 0, 0.13, -0.1); for (const x of [-0.19, 0.19]) for (const z of [-0.27, 0.27]) k.add("steel", "#54585a", rodX(0.055, 0.05, 14), x, 0.055, z);
  k.add("steel", STEEL, bar(V(0, 0.14, 0.26), V(0, 0.95, 0.72), 0.016)).add("matte", DARK, bar(V(0, 0.82, 0.645), V(0, 0.96, 0.725), 0.022));
}

const HOIST = Math.PI + 0.95;      // which way the hoist stands: its mast behind the engine, seen from ahead of the rig
// Return folds and services on the street face, in front-wall coordinates.
function facade(k) {
  const zinc="#797570", R=rnd(143);
  k.add("steel",zinc,rodX(.098,13.14,10),0,5.61,-.498)
    .add("paint","#4a4139",box(13.14,.093,.86),0,5.838,-.26);
  for(let j=-9;j<=9;j++) k.add("steel","#433933",box(.044,.209,.21),j*.7,5.61,-.499);
  for(const s of [-1,1]) {
    const x=s*6.16;
    k.add("steel",zinc,hose([[x,5.61,-.49],[x,5.34,-.465],[x,.4,-.46],[x,.19,-.51],[x,.1,-.74]],.068,21,8))
      .add("paint",DARK,rodZ(.058,.018,10),x,.1,-.74)
      .add("steel",zinc,box(.072,3.86,.06),s*2.46,1.93,-.385)
      .add("steel",zinc,box(2.53,.074,.2),s*4.45,1.86,-.391)
      .add("paint",DARK,box(2.46,.061,.18),s*4.45,3.15,-.397);
    for(let j=0;j<5;j++){
      k.add("steel",zinc,box(.172,.049,.16),x,.43+j*1.13,-.454)
        .add("steel",STEEL,rodZ(.025,.031,6),s*2.46,.3+j*.807,-.42);
    }
    for(let j=-1;j<=1;j++) k.add("paint","#211f1e",box(.032,1.19,.042),s*4.45+j*.56,2.5,-.373);
    for(let j=0;j<40;j++){
      const a=.08+.16*j;
      const rib=(lo,hi)=>k.add("paint",R()<.5?"#613d2e":"#583629",box(.029,hi-lo,.036),s*a,(hi+lo)/2,-.311);
      if(a<2.4) rib(3.95,5.68);
      else if(a>3.25&&a<5.65) { rib(.62,1.89); rib(3.12,5.68); }
      else rib(.62,5.68);
    }
  }
  k.add("steel",zinc,soft(.384,.51,.17),-2.99,1.49,-.431)
    .add("paint",DARK,rodZ(.126,.092,16),-2.99,1.55,-.544)
    .add("paint","#bfbdae",rodZ(.094,.018,16),-2.99,1.55,-.596)
    .add("matte",DARK,box(.09,.03,.016),-2.99,1.566,-.608)
    .add("steel",STEEL,cyl(.019,4.93,7),-2.99,2.58,-.373);
}
// An inward-facing sandstone escarpment. Wind-cut ledges step in at different
// heights, with warm caps above cool vertical fissures and a fan of scree below.
function escarpment(Z) {
  const R=rnd(816), N=512;
  // height fraction, radius offset, rock colour
  const bands=[
    [1,0,"#aa5d43"],[.962,-.18,"#cd7950"],[.942,-.12,"#884334"],
    [.83,.05,"#854638"],[.818,-.14,"#9e513c"],[.8,-.16,"#64333a"],
    [.53,-.47,"#753932"],[.49,-.97,"#9d5440"],[.39,-1.4,"#673635"],
    [.28,-3.4,"#794033"],[.15,-5.6,"#56302d"],[.06,-8,"#442723"],[0,-11,"#32201c"]
  ];
  const g=new THREE.PlaneGeometry(1,1,N,bands.length-1), p=g.attributes.position;
  const tint=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  const profile=bands.map(b=>new THREE.Color(b[2]));
  for(let i=0;i<N;i++) {
    const a=i*TAU/N, s=Math.sin(a), c=Math.cos(a);
    const crest=Math.sin(9*a+.7)+.59*Math.sin(17*a)+.24*Math.sin(33*a+.26)+.12*Math.cos(61*a);
    const height=1.4+Math.min(1,Math.max(0,.4+crest*3.6))*(3.2+1.46*Math.sin(5*a))+.24*R()+.19*Math.cos(25*a);
    const r=26+1.9*Math.cos(6*a)+.58*Math.sin(14*a)+R()*.44;
    const face=(.62+.49*R())*(.85+.25*Math.sin(a*47))*(i%7===0 ? .68:1);
    for(let j=0;j<bands.length;j++){
      const [y,offset]=bands[j], q=i+j*(N+1), d=r+offset+(j<8 ? .08:.9)*R();
      // The softer foot slopes toward the yard. Bedding planes stay roughly
      // level through the towers instead of tracing the silhouette.
      const bed=j<3 ? y*height : Math.min(height*(.92-.015*j),y*4.3+.09*Math.cos(7*a)*y);
      p.setXYZ(q,-s*d,bed-.105,Z+c*d);
      const m=face*(.86+R()*.27), color=profile[j];
      tint.setXYZ(q,color.r*m,color.g*m,color.b*m);
      if(!i) {p.copyAt(q+N,p,q); tint.copyAt(q+N,tint,q);}
    }
  }
  g.setAttribute("color",tint); g.computeVertexNormals(); return g;
}
function desert(k,rail,Z) {
  const R=rnd(891);
  k.add("mesa","#ffffff",escarpment(Z));
  for(const s of [-1,1]) {
    for(let i=0;i<8;i++){
      const z=Z-.6-i*2.4;
      rail.add("matte","#866342",box(.15,.045,.151),s*8.2,1.15,z);
      for(const y of [.48,.95]) rail.add("matte","#242222",rodX(.021,.027,6),s*8.13,y,z);
      if(i%3===0) rail.add("matte","#674629",bar(V(s*8.19,.41,z),V(s*8.19,1,z-2.38),.049,5));
    }
  }
  // Low fans of sage and split rocks. One buffer for the entire verge.
  const points=[],colors=[],indices=[];
  const tuft=(x,z,r,h,dx,dz,n,c)=>{
    const base=points.length/3;
    for(let j=0;j<n;j++){
      const a=TAU*j/n, u=Math.cos(a)*r,v=Math.sin(a)*r*.77;
      points.push(x+u,-.056,z+v,x+dx+u*.46,h*(.68+.32*R()),z+dz+v*.45);
      colors.push(c.r*.2,c.g*.2,c.b*.2,c.r,c.g,c.b);
      const q=base+2*j,t=base+2*((j+1)%n);
      indices.push(q,q+1,t,t,q+1,t+1);
      if(j>0&&j<n-1) indices.push(base+1,t+1,q+1);
    }
  };
  const stone=["#503025","#38241c","#473128"].map(c=>new THREE.Color(c));
  const sage=["#675130","#414226","#59442b"].map(c=>new THREE.Color(c));
  for(const s of [-1,1]) for(let i=0;i<110;i++){
    const x=s*(7.54+R()**2*10),z=Z+5-R()*25,r=.047+R()**3*.48;
    tuft(x,z,r,r*.76,.06,.03,6,stone[i%3]);
    if(i%3===0) for(let j=0;j<10;j++){
      const t=j*2.4+i, reach=.12+R()*.39;
      tuft(x,z,.059,.13+R()*.41,reach*Math.sin(t),reach*Math.cos(t),3,sage[j%3]);
    }
  }
  const verge=new THREE.BufferGeometry().setIndex(indices);
  verge.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  verge.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  verge.computeVertexNormals(); rail.add("matte","#ffffff",verge);
}
function nightShift(k,Z) {
  k.in(-10.8,0,Z+.2,.36,()=>{
    k.add("matte","#19212c",box(5.86,2.56,2.42),0,1.28,0);
    for(let i=-13;i<=13;i++) k.add("paint","#323644",box(.104,2.53,.09),i*.212,1.28,-1.21);
    for(const y of [.1,2.46]) k.add("paint","#46444b",box(6,.12,2.58),0,y,0);
    for(const z of [-.96,-.27,.27,.96]) k.add("steel","#777677",cyl(.027,2.34,6),2.97,1.27,z);
  });
  for(const s of [-1,1]) k.in(s*5.84,0,Z-1.96,-s*.36,()=>{
    k.add("paint",DARK,cyl(.028,1.88,8),0,.96,0)
      .add("paint","#b37728",box(.54,.316,.123),0,1.89,0)
      .add("glow","#ffdfaf",box(.484,.252,.02),0,1.89,-.071);
    for(let j=0;j<3;j++) k.add("paint","#675538",bar(V(0,.56,0),V(.46*Math.cos(j*2.094),.02,.46*Math.sin(j*2.094)),.02,6));
  });
}

// ---------------------------------------------------------------- the engine on the hoist
// Its front (pulleys) faces -Z, its middle is the origin. e: engineOf() in rigs.js: its layout, its boost, its stage.
const COVERS = ["#2b2d30", "#a8281c", "#cf8f25", "#2a5f9a"];      // rocker covers by upgrade stage
function buildEngine(k, e) {
  const full = k.detail, stage = e.tune || 0, diesel = e.fuel === "diesel";
  const cast = "#676e72", bright = "#c4c9cc", rubber = "#181a1d", brass = "#ba8445";
  if (e.lay === "ev") {
    if (full) {
      // Inverter lid, sealed flange, liquid cooling fins and the shaft bearing housings.
      k.add("matte", rubber, box(.455,.009,.353), -.04,.307,.03)
        .add("alloy", cast, soft(.45,.03,.35,.012), -.04,.331,.03);
      for (let i=-5;i<=5;i++) k.add("alloy", bright, box(.34,.012,.009), -.04,.35,.03+i*.025);
      for (const side of [-1,1]) {
        const x = side*.32 + .03;
        k.add("alloy",cast,rodX(.08,.12),x,-.05,.14).add("matte",rubber,rodX(.055,.16),x,-.05,.14);
        for (let i=0;i<12;i++) k.add("alloy",bright,rodX(.011,.014,6),side*.256-.06,.187*Math.cos(i*TAU/12),.187*Math.sin(i*TAU/12));
        for(let i=-2;i<=2;i++) k.add("alloy",bright,cyl(.008,.012,6),-.04+i*.099,.348,.03+side*.152);
      }
      for (const z of [-.06,.02,.1]) k.add("matte",rubber,rodX(.027,.06,8),-.28,.269,z).add("alloy",brass,rodX(.025,.025,8),-.32,.269,z);
      for(const z of [-.1,-.04]) k.add("matte",rubber,hose([[.13,.26,z],[.32,.24,z],[.38,.12,z],[.34,.05,z]],.013,9));
    }
    k.add("steel", "#8f9598", rodX(0.2, 0.42, 30), -0.06, 0, 0).add("steel", "#74797c", rodX(0.215, 0.06, 30), -0.28, 0, 0).add("steel", "#74797c", rodX(0.215, 0.06, 30), 0.16, 0, 0); for (let i = 0; i < 16; i++) k.add("steel", "#a7acae", box(0.36, 0.02, 0.014).translate(0, 0.205, 0).rotateX(i / 16 * TAU), -0.06, 0, 0);
    k.add("steel", "#7d8285", soft(0.17, 0.36, 0.42, 0.06), 0.27, -0.03, 0.05).add("paint", "#d7d9d6", soft(0.46, 0.13, 0.36, 0.03), -0.04, 0.27, 0.03).add("steel", STEEL, rodX(0.035, 0.98, 14), 0, -0.05, 0.14);
    for (const z of [-0.06, 0.02, 0.1]) k.add("matte", "#e2660f", hose([[-0.25, 0.27, z], [-0.38, 0.26, z], [-0.4, 0.1, z], [-0.3, 0.02, z]], 0.017)); return 0.36;
  }
  const n = { i4: 4, i5: 5, i6: 6, v6: 6, v8: 8, v8f: 8, v10: 10, f6: 6 }[e.lay] || 8, inline = e.lay[0] === "i", flat = e.lay[0] === "f", per = inline ? n : n / 2, P = inline ? 0.115 : 0.128, L = per * P + 0.1, z0 = -(per - 1) * P / 2, cover = COVERS[e.tune || 0], iron = e.fuel === "diesel" ? "#4c5356" : "#777c7f";
  const front = -L / 2;
  k.add("steel", iron, soft(inline ? 0.28 : 0.34, 0.3, L, 0.03), 0, -0.04, 0).add("matte", "#1a1b1c", soft(0.27, 0.15, L * 0.92, 0.05), 0, -0.25, 0.01);
  k.add("steel", "#8b9093", rodZ(0.2, 0.12, 24, 0.17), 0, -0.05, L / 2 + 0.05).add("steel", "#7b8083", rodZ(0.13, 0.34, 18, 0.09), 0, -0.08, L / 2 + 0.27);      // bell housing and the front of the gearbox
  if (full) {
    // Sump flange and core plugs. The starter sits against the ring gear.
    k.add("matte",rubber,box(.307,.022,L*.96),0,-.19,0)
      .add("alloy",cast,box(.31,.012,L*.965),0,-.203,0)
      .add("alloy",cast,rodZ(.209,.032,28),0,-.05,-front)
      .add("matte",rubber,rodZ(.176,.014,24),0,-.05,-front+.108);
    for(let j=0;j<9;j++){
      const z=-front+.132+.034*j;
      k.add("alloy",j%3 ? cast : bright,rodZ(.14-.004*j,.012,16),0,-.08,z);
    }
    for(const a of [-1,1]){
      for(let i=0;i<per;i++){
        const z=z0+i*P, x=a*(inline ? .14:.17);
        k.add("alloy",cast,box(.025,.25,.016),x,-.055,z-P*.42)
          .add("alloy","#4b4c48",rodX(.028,.014,10),x,-.06,z)
          .add("alloy",bright,cyl(.009,.016,6),a*.14,-.215,z);
      }
      k.add("matte",rubber,rodZ(.013,L*.84,7),a*.16,-.14,0);
    }
    k.add("matte",rubber,rodZ(.056,.19),-.189,-.092,-front-.085)
      .add("alloy",cast,rodZ(.062,.042),-.189,-.092,-front-.012)
      .add("alloy",bright,rodZ(.026,.123),-.215,-.033,-front-.085)
      .add("alloy",cast,rodX(.046,.12),-.146,-.136,front+.14)
      .add("alloy",bright,cyl(.044,.014),-.18,-.14,front+.14)
      .add("matte","#ddd6be",cyl(.041,.036),-.18,-.195,front+.14)
      .add("alloy",cast,cyl(.04,.008),-.18,-.249,front+.14);
    for(let i=0;i<10;i++) k.add("alloy",cast,box(.007,.021,.006).translate(.038,0,0).rotateY(i*TAU/10),-.18,-.232,front+.14);
    const dx=inline?-.19:-.296;
    k.add("alloy",bright,hose([[-.13,-.21,front+.06],[dx,-.025,front-.01],[dx,.22,front]],.007,9,5))
      .add("paint","#ffc134",ring(.022,.007,12,5),dx,.24,front);
    // The in-game camera looks nearly square at the timing cover. Give the casting a
    // stepped perimeter, water passages and a recessed bolt pattern around the drive.
    k.add("matte",rubber,soft(.29,.323,.021,.01),0,-.038,front-.003)
      .add("alloy",cast,soft(.278,.309,.024,.011),0,-.038,front-.008);
    for(const side of [-1,1]){
      k.add("alloy",bright,bar(V(side*.09,-.164,front-.02),V(side*.121,.075,front-.02),.009,6));
      for(let i=0;i<5;i++){
        const y=-.166+i*.061;
        k.add("matte",rubber,rodZ(.014,.012,8),side*.116,y,front-.019)
          .add("alloy",bright,rodZ(.009,.014,6),side*.116,y,front-.026);
      }
    }
    k.add("alloy",bright,rodZ(.033,.04,12),-.084,.134,front-.02)
      .add("matte",rubber,hose([[-.084,.134,front-.04],[-.157,.19,front-.072],[-.233,.164,front-.06],[-.245,.07,front],[-.15,.039,front+.061]],.02,15,7))
      .add("alloy",bright,rodZ(.024,.014,10),-.09,.14,front-.051);
    for(const [x,y,r] of [[0,-.12,.085],[0,.06,.06],[.17,.12,.045],[-.17,.02,.05]]) {
      k.add("alloy",bright,ring(r*.76,.005,16,4),x,y,front-.054)
        .add("alloy",cast,rodZ(.014,.018,6),x,y,front-.062);
      for(let i=0;i<5;i++) k.add("matte",rubber,rodZ(.006,.006,6),x+r*.395*Math.cos(TAU*i/5),y+r*.395*Math.sin(TAU*i/5),front-.058);
    }
  }
  // one bank of cylinders: its head, its cover, its exhaust. `out` is the exhaust side.
  const bank = (ang, out) => k.in(0, 0, 0, 0, () => {
    const q = (g, x, y, z) => g.translate(x, y, z).rotateZ(ang);
    k.add("steel", iron, q(soft(0.2, 0.2, L * 0.96, 0.02), 0, 0.17, 0)).add("steel", "#9a9fa2", q(soft(0.21, 0.09, L * 0.95, 0.015), 0, 0.3, 0)).add("paint", cover, q(soft(0.16, 0.085, L * 0.9, 0.03), 0, 0.385, 0)); for (let i = 0; i < 3; i++) k.add("paint", cover, q(box(0.02, 0.012, L * 0.8), -0.04 + i * 0.04, 0.43, 0));
    k.add("steel", "#c9ccce", q(cyl(0.028, 0.03, 12), -0.03, 0.44, front * 0.62));
    const v = (x, y) => [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)], a = v(out * 0.1, 0.29), b = v(out * 0.21, 0.27), cx = flat ? b[0] * 0.86 : out * (inline ? 0.27 : 0.33);
    if (full) {
      for(const f of [-1,1]){
        const z=f*L*.48;
        k.add("alloy",cast,q(soft(.18,.18,.024,.011),0,.198,z))
          .add("alloy",bright,q(rodZ(.05,.026,14),0,.205,z))
          .add("matte",rubber,q(rodZ(.037,.028,14),0,.205,z))
          .add("alloy",cast,q(rodZ(.022,.032,6),0,.205,z))
          .add("paint",cover,q(box(.129,.039,.015),0,.392,f*L*.45));
        for(const a of [-1,1]){
          k.add("alloy",bright,q(box(.012,.154,.018),a*.065,.196,z))
            .add("alloy",bright,q(rodZ(.011,.029,6),a*.065,.27,z))
            .add("alloy",bright,q(rodZ(.011,.029,6),a*.065,.324,z));
        }
      }
      // Head gasket, cover lip, fuel rail and harness. Work in bank coordinates until the exhaust bends away.
      k.add("matte",rubber,q(box(.214,.009,L*.96),0,.255,0))
        .add("alloy",bright,q(box(.194,.012,L*.928),0,.346,0))
        .add("matte",rubber,q(box(.187,.009,L*.92),0,.356,0))
        .add("alloy",diesel?brass:cast,q(rodZ(diesel ? .016:.01,L*.86,8),out*.104,.372,0))
        .add("matte",rubber,q(rodZ(.01,L*.84,7),-out*.078,.414,0));
      for(let i=0;i<per;i++) {
        const z=z0+i*P;
        for(const side of [-1,1]) k.add("alloy",bright,q(cyl(.011,.014,6),side*.081,.366,z))
          .add("alloy",cast,q(box(.016,.154,.016),side*.101,.185,z-.04));
        k.add("matte",rubber,q(box(.042,.025,.05),.016,.438,z))
          .add("alloy",diesel?brass:bright,q(cyl(.012,.022,6),.016,.452,z))
          .add("matte",rubber,q(box(.032,.045,.064),out*.112,.294,z))
          .add(diesel?"alloy":"matte",diesel?bright:"#602d22",hose([[.016,.455,z],[out*.084,.451,z+.016],[out*.128,.38,z],[out*.098,.365,z]],.006,7,5).rotateZ(ang));
      }
      // The feed line follows the rail. Two opposed winds catch highlights on tuned braided hose.
      if (stage>=2) {
        for(const hand of [-1,1]){
          const pts = Array.from({length:73},(_,i)=>{
            const t=i/72, a=TAU*12*t*hand;
            return [out*.104+.011*Math.cos(a),.372+.011*Math.sin(a),(t-.5)*L*.76];
          });
          k.add("alloy",hand>0?bright:cast,hose(pts,.0026,72,3).rotateZ(ang));
        }
      }
      const line = stage>1?bright:rubber;
      k.add(stage>1?"alloy":"matte",line,hose([[out*.104,.37,-front*.86],[out*.14,.36,-front],[out*.135,.18,-front-.025],[out*.1,.1,-front]],.012,12,6).rotateZ(ang));
      for(const t of [-1,1]) k.add("alloy",stage>1?"#3268ae":bright,q(rodZ(.018,.036,6),out*.104,.372,t*L*.4));
    }
    const metal = ["#806554","#a08061","#b8aca0","#d4d6d9"][stage];
    for (let i=0;i<per;i++) {
      const z=z0+i*P, end=.105+z*.29;
      if (!full) {
        k.add("steel","#a5927a",hose([[...a,z],[...b,z],[cx+out*.02,flat?-.12:.03,z*.8+.03],[cx,-.2,z*.35+.1]],.02,9,7));
        k.add("matte","#b43a1e",bar(V(...v(0,.43),z),V(...v(out*.115,.32),z),.006,5));
        continue;
      }
      const r=.023+stage*.0015;
      k.add("alloy",metal,hose([[...a,z],[...b,z],[cx+out*(.041+.018*(i%2)),flat?-.14:.022,z*.89+.022],[cx+out*.03,-.143,end-.018],[cx,-.202,end]],r,13,8))
        .add("alloy",stage>1?"#8b7161":cast,q(rodX(r+.006,.027,9),out*.143,.284,z));
    }
    k.add(full?"alloy":"steel", full?metal:"#a5927a",bar(V(cx,-.2,full?-.015:.02),V(cx,-.24,L/2+.24),full ? .048:.036,12));
    if(full) k.add("alloy",bright,rodZ(.056,.024,12),cx,-.24,L/2+.23)
      .add("matte",rubber,rodZ(.04,.01,12),cx,-.24,L/2+.245);
  });
  let top;
  if (inline) { bank(0, 1); top = 0.43; k.add("steel", "#9a9fa2", soft(0.12, 0.12, L * 0.8, 0.04), -0.24, 0.26, 0); for (let i = 0; i < per; i++) k.add("steel", "#9a9fa2", rodX(0.026, 0.12, 10), -0.15, 0.27, z0 + i * P); }
  else if (flat) { bank(Math.PI / 2 - 0.08, -1); bank(-Math.PI / 2 + 0.08, 1); top = 0.3; k.add("steel", "#9a9fa2", soft(0.3, 0.13, L * 0.7, 0.05), 0, 0.23, 0); }
  else { const A = n === 8 || n === 10 ? 0.78 : 0.6; bank(A, -1); bank(-A, 1); top = 0.36; }
  // what feeds it: a carburettor or a plenum, or the blower in its place
  const ty = inline ? 0.43 : flat ? 0.3 : 0.27;
  if (e.blower || e.ind === "sc") {
    const y = ty + 0.12; k.add("steel", "#dfe3e5", soft(0.24, 0.17, L * 0.68, 0.05), 0, y, 0.01); for (let i = 0; i < 6; i++) k.add("steel", "#b4b9bb", box(0.255, 0.012, L * 0.66), 0, y - 0.06 + i * 0.023, 0.01);
    k.add("paint", cover, soft(0.24, 0.12, 0.26, 0.03), 0, y + 0.15, 0.02).add("matte", "#0b0b0b", box(0.2, 0.075, 0.02), 0, y + 0.155, -0.112).add("steel", STEEL, rodZ(0.075, 0.07, 22), 0, y, front - 0.07).add("matte", "#121212", box(0.018, y + 0.14, 0.05), 0.072, y / 2 - 0.07, front - 0.07).add("matte", "#121212", box(0.018, y + 0.14, 0.05), -0.072, y / 2 - 0.07, front - 0.07); top = y + 0.22;
  } else if (!inline && !flat) {
    k.add("steel", "#8f9497", soft(0.2, 0.09, L * 0.78, 0.03), 0, ty, 0);
    if (e.fuel === "carb") { k.add("steel", "#b9a878", soft(0.14, 0.09, 0.16, 0.02), 0, ty + 0.09, 0).add("steel", "#d5d8da", cyl(0.17, 0.07, 28), 0, ty + 0.17, 0).add("matte", "#26221b", cyl(0.172, 0.04, 28), 0, ty + 0.17, 0); top = ty + 0.22; }
    else { k.add("matte", "#1d1f21", soft(0.27, 0.11, L * 0.72, 0.045), 0, ty + 0.09, 0); for (let i = 0; i < per; i++) for (const s of [-1, 1]) k.add("matte", "#2a2d30", bar(V(s * 0.06, ty + 0.1, z0 + i * P), V(s * 0.19, ty + 0.02, z0 + i * P), 0.024, 9)); k.add("steel", STEEL, rodZ(0.045, 0.1, 16), 0, ty + 0.09, front + 0.02); top = ty + 0.15; }
  }
  if(full) {
    const blower=e.blower || e.ind==="sc";
    if(blower){
      k.add("alloy",cast,rodZ(.048,-front*.52),0,ty+.12,front*.82)
        .add("alloy",rubber,rodZ(.045,.015),0,ty+.12,front-.108);
      for(let i=-2;i<=2;i++) k.add("alloy",bright,box(.006,.07,.009),i*.036,ty+.275,-.124);
    } else if(e.fuel==="carb"){
      for(let i=0;i<40;i++) k.add("matte","#b89666",box(.007,.042,.012).translate(0,0,.172).rotateY(i*TAU/40),0,ty+.17,0);
      k.add("alloy",brass,cyl(.018,.022,6),0,ty+.21,0);
    } else {
      const x=inline?-.24:0,y=inline ? .265:flat ? .235:ty+.09,r=.048+.007*stage;
      k.add("alloy",cast,rodZ(r,.15,18),x,y,front+.038).add("alloy",bright,rodZ(r+.006,.014,18),x,y,front-.036)
        .add("matte",rubber,rodZ(r-.008,.01,18),x,y,front-.042);
      if(!inline&&!flat) k.add("alloy",brass,rodZ(r-.014,.005,16),x,y,front-.048)
        .add("alloy",cast,box(r*1.75,.009,.009),x,y,front-.054);
      if(e.lay==="v8f"||e.lay==="v10"){
        for(const side of [-1,1]) for(let i=0;i<per;i++){
          const z=z0+i*P;
          k.add("alloy",e.lay==="v8f"?"#bb7146":bright,cyl(.028,.102,12,.047),side*.084,.446,z)
            .add("matte",rubber,cyl(.04,.006,12),side*.084,.497,z);
        }
        top=.505;
      } else if(!inline&&!flat) for(let i=0;i<per;i++)
        k.add("paint",stage?cover:"#444748",soft(.285,.095,.061+.008*stage,.029),0,.383,z0+i*P);
    }
    top=Math.max(top,inline ? .468:flat ? .305:.445);
  }
  // turbos: the snail, its two pipes and the wastegate
  const snail = (s, z) => { const x = s * (flat ? 0.4 : 0.37), y = flat ? -0.12 : 0.02; k.add("steel", "#c3c8ca", ring(0.075, 0.04, 22, 10), x, y, z).add("steel", "#c3c8ca", rodZ(0.05, 0.1, 18), x, y, z - 0.07).add("matte", "#0c0c0c", rodZ(0.038, 0.105, 16), x, y, z - 0.072).add("steel", "#8a6a4d", ring(0.07, 0.042, 22, 10), x, y, z + 0.11).add("steel", "#74583f", rodZ(0.045, 0.12, 16), x, y, z + 0.2).add("steel", "#d9a13a", cyl(0.022, 0.07, 12), x + s * 0.1, y + 0.05, z + 0.1);
    if(full) {
      const radius=.035+.004*stage;
      k.add("matte",stage>1?"#264477":rubber,cyl(radius+.002,.072,12),x*.978,y+.178,z-.03,-.32,0,s*.11);
      for(const a of [-1,1]) k.add("alloy",bright,cyl(radius+.004,.01,12),x*.978-a*s*.003,y+.178+a*.026,z-.03-a*.009,-.32,0,s*.11);
      k.add("alloy",bright,ring(.047,.007,16,5),x,y,z-.12).add("alloy",bright,rodZ(.012,.018,8),x,y,z-.13);
      for(let i=0;i<8;i++) k.add("alloy",cast,box(.009,.027,.006).translate(.005,.022,0).rotateZ(TAU*i/8),x,y,z-.127);
      k.add("alloy",brass,bar(V(x+s*.1,y+.05,z+.1),V(x+s*.065,y+.013,z+.18),.006,5));
    }
    // the charge pipe: up from the turbo, then across the front of the head to where the engine breathes in, never over the top
    const up = [[x, y + .08, z], [x * .95, y + .26, z - .06]], to = inline ? s > 0 ? [[.2, .365, front - .09], [-.04, .35, front - .1], [-.2, .29, front - .06], [-.24, .265, front + .04]] : [[-.29, .285, front - .04], [-.24, .265, front + .04]]
      : flat ? [[x * .6, .25, front - .06], [x * .25, .25, front - .05], [0, .235, front + .04]] : [[x * .5, ty + .12, front - .02], [0, ty + .09, front + .04]];
    k.add("steel", "#b9bec1", hose(up.concat(to), full ? .034 + .004*stage : .03, full ? 22 : 16, 10)); };
  const boost = e.ind === "twin" ? 2 : e.ind === "turbo" ? 1 : e.ind ? 0 : e.air === "twin" ? 2 : e.air === "turbo" ? 1 : 0;
  if (boost) snail(1, front + 0.13); if (boost > 1) snail(-1, front + 0.13);
  // the front: crank, water pump and alternator on one belt
  const w = [[0, -0.12, 0.085], [0, 0.06, 0.06], [0.17, 0.12, 0.045], [-0.17, 0.02, 0.05]]; for (const [x, y, r] of w) k.add("matte", "#202224", rodZ(r, 0.045, 22), x, y, front - 0.03).add("steel", STEEL, rodZ(r * 0.6, 0.05, 16), x, y, front - 0.032);
  const belt = (a, b) => k.add("matte", "#0e0e0e", box(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.008, 0.03).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, front - 0.032); belt([0.07, -0.17], [0.215, 0.11]); belt([0.16, 0.165], [-0.15, 0.065]); belt([-0.215, 0.0], [-0.07, -0.17]);
  k.add("steel", "#9ba0a3", rodZ(0.065, 0.13, 18), 0.17, 0.12, front + 0.05).add("paint", e.fuel === "diesel" ? "#d2c8b2" : "#c2541f", cyl(0.04, 0.12, 14), -0.18, -0.19, front + 0.14);
  // The compressor outlet can be taller than the cover on the straight engines.
  if(full) for(const group of Object.values(k.lists)) for(const [geometry] of group) {
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++) top=Math.max(top,p.getY(i));
  }
  return top;
}

// ---------------------------------------------------------------- the room
export class Workshop {
  constructor({ lite = false, look: L = null } = {}) {
    this.lite = lite; this.own = L; const g = this.group = new THREE.Group(), S = o => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)); this.tex = []; this.flatMats = [];
    this.mats = { paint: S({ roughness: 0.42, metalness: 0.12 }), steel: S({ roughness: 0.34, metalness: 0.82 }), matte: S({ roughness: 0.88, metalness: 0 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
    if (!lite) this.mats.mesa = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    if (!lite) this.mats.alloy = S({ roughness: 0.27, metalness: 0.58 });
    const X = ROOM.x, Z = ROOM.z, H = ROOM.h, add = (parent, w, h, draw, pw, ph, o = {}) => { const t = sheet(pw, ph, draw); this.tex.push(t); const m = o.lit ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.92, metalness: 0 }); this.flatMats.push(m); const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.receiveShadow = !o.lit; parent.add(q); return q; };
    const floor = add(g, X * 2, Z * 2, L ? L.floor : floorArt, lite ? 512 : 862, lite ? 608 : 1024, { rough: L ? L.rough : .48 }); floor.rotation.x = -Math.PI / 2;
    const tiles=new Map();
    const masonry = (m,len) => {
      if(lite || L && !L.bricks) return;
      if (!tiles.has(len)) {
        const map=relief(true); const n=L?L.bricks:1; map.repeat.set(len/.4*n,H/.4*n);
        tiles.set(len,map); this.tex.push(map);
      }
      m.normalMap=tiles.get(len);
    };
    if(!lite){
      const t=relief(false); t.repeat.set(7,8);
      floor.material.normalMap=t; this.tex.push(t);
      const polish=sheet(256,256,(c,w,h)=>{
        c.fillStyle="#f3f3f3"; c.fillRect(0,0,w,h);
        for(const x of [-3.4,3.4]) for(const z of [-3.2,.9,5])
          pool(c,w*(.5+x/(2*X)),h*(.5+z/(2*Z)),36,47,"#999999ee");
      });
      polish.colorSpace=THREE.NoColorSpace; this.tex.push(polish); floor.material.roughnessMap=polish;
    }
    // each wall is a group with its face toward +X in its own frame, so it is dressed as if it were always the left wall
    this.walls = []; const wall = (len, at, x, z, yaw, axis, sign, dress) => { const w = new THREE.Group(), k = new Kit(this.mats), face = add(w, len, H, (c, a, b) => (L ? L.wall : wallArt)(c, a, b, 3 + at * 7), Math.min(1024,Math.round(len * PX * (lite ? 0.5 : 1))), Math.round(H * PX * (lite ? 0.5 : 1))); masonry(face.material,len); face.rotation.y = Math.PI / 2; face.position.y = H / 2; if (lite) face.material.map.repeat.set(1, 1); if (L) L.dress[at](k, tools(w)); else dress(k, w, len); w.add(k.bake()); w.position.set(x, 0, z); w.rotation.y = yaw; g.add(w); this.walls.push({ w, axis, sign, at: axis === "x" ? X : Z }); };
    const pic = (w, z, y, pw, ph, draw, px, py, lit) => { const q = add(w, pw, ph, draw, px, py, { lit }); q.rotation.y = Math.PI / 2; q.position.set(0.05, y, z); return q; };
    const frame = (k, z, y, w, h, c = DARK) => k.add("paint", c, soft(0.05, h + 0.08, w + 0.08, 0.012), 0.015, y, z);
    const tools = w => ({ w, lite, add, frame, pic: (...a) => pic(w, ...a) });      // what a look dresses a wall with
    // left wall: the bench under its tool board, chests, the compressor. (In a wall's frame +Z is the rig's tail on this one.)
    wall(Z * 2, 0, -X, 0, 0, "x", -1, (k, w) => {
      k.in(0.46, 0, -1.2, 0, () => bench(k, 3.3)); k.in(0.03, 1.95, -1.2, 0, () => pegboard(k, 3.1)); k.in(0.36, 0, 1.45, 0, () => chest(k, 0.95, 1.35, RED, [0.13, 0.13, 0.18, 0.24, 0.32])); k.in(0.36, 0.97, 1.45, 0, () => { k.add("paint", RED, soft(0.42, 0.42, 1.2, 0.018), 0, 0.33, 0); for (let i = 0; i < 3; i++) k.add("steel", STEEL, box(0.012, 0.012, 1.06), 0.216, 0.22 + i * 0.12, 0); });
      k.in(0.62, 0, 3.0, 0, () => compressor(k)); k.in(0.36, 0, -3.9, 0, () => chest(k, 0.86, 0.72, "#23282b", [0.2, 0.2, 0.28, 0.32])); drum(k, 0.45, -5.0, BLUE); drum(k, 0.48, -5.68, AMBER);
      k.add("glow", "#fff0d0", box(0.05, 0.04, 2.6), 0.42, 2.72, -1.2).add("matte", DARK, soft(0.16, 0.07, 2.75, 0.02), 0.42, 2.77, -1.2);      // the lamp over the bench
      frame(k, 3.1, 2.75, 0.9, 1.25); pic(w, 3.1, 2.75, 0.9, 1.25, posterArt("#4d7ea8", "#a9502d", "#6f2f1c", "HELL'S REVENGE", "MOAB, UTAH"), 180, 250); frame(k, 4.4, 2.75, 0.9, 1.25); pic(w, 4.4, 2.75, 0.9, 1.25, posterArt("#5d6f97", "#5e6f86", "#2e4733", "BLACK BEAR PASS", "TELLURIDE, COLORADO"), 180, 250);
    });
    // right wall: shelves of parts, the sign, lockers
    wall(Z * 2, 1, X, 0, Math.PI, "x", 1, (k, w) => {
      k.in(0.34, 0, -2.6, 0, () => shelves(k, 2.6)); k.in(0.34, 0, 0.2, 0, () => shelves(k, 2.2)); for (let i = 0; i < 4; i++) { const z = 2.1 + i * 0.44; k.add("paint", i % 2 ? "#33454f" : "#2d3d46", soft(0.42, 1.95, 0.42, 0.012), 0.24, 1.0, z).add("steel", STEEL, box(0.02, 0.09, 0.02), 0.46, 1.05, z + 0.13); for (let j = 0; j < 4; j++) k.add("matte", "#12181b", box(0.012, 0.012, 0.2), 0.45, 1.68 + j * 0.04, z); }
      drum(k, 0.45, 4.6, RED); frame(k, 0.2, 3.35, 3.6, 0.98, "#3a2c17"); pic(w, 0.2, 3.35, 3.6, 0.98, signArt, 720, 196, true);
      tire(k, 0.3, 0.44, 5.4, 0.44, 0.3, "#c59a4a", 0.25); k.in(0.75, 0, -5.2, 0.5, () => floorJack(k));
    });
    // the back, behind the rig: the roll-up door, tires racked on one side
    wall(X * 2, 2, 0, Z, Math.PI / 2, "z", 1, (k, w) => {
      frame(k, 0, 1.75, 4.1, 3.5, "#26292a"); pic(w, 0, 1.75, 4.1, 3.5, doorArt, 512, 436, true).material.color.set("#b8b0a4"); k.add("matte", "#2a2d2e", rodZ(0.26, 4.3, 18), 0.24, 3.75, 0); for (const s of [-1, 1]) k.add("paint", AMBER, cyl(0.07, 1.0, 14), 0.35, 0.5, s * 2.4).add("matte", DARK, cyl(0.072, 0.14, 14), 0.35, 0.72, s * 2.4);
      for (const y of [0.35, 1.32, 2.29]) for (const a of [0.12, 0.56]) k.add("paint", "#3c4246", rodZ(0.022, 2.7, 8), a, y, 4.35); for (const s of [-1, 1]) for (const a of [0.12, 0.56]) k.add("paint", "#3c4246", box(0.05, 3.0, 0.05), a, 1.5, 4.35 + s * 1.36);
      const rims = ["#a9acad", "#c59a4a", "#2a2c2e", "#a9acad"]; for (const [j, y] of [0.35, 1.32, 2.29].entries()) for (let i = 0; i < 6; i++) { const r = [0.44, 0.41, 0.38][j]; tire(k, 0.34, y + r * 0.86, 3.2 + i * 0.46, r, 0.29, rims[(i >> 1) + j & 3], Math.PI / 2); }
      k.in(0.36, 0, -4.5, 0, () => chest(k, 1.1, 1.5, "#23282b", [0.12, 0.12, 0.16, 0.25, 0.35])); frame(k, -4.5, 2.35, 1.5, 0.95); pic(w, -4.5, 2.35, 1.5, 0.95, (c, a, b) => { c.fillStyle = "#11100e"; c.fillRect(0, 0, a, b); c.fillStyle = "#e0a33a"; c.textAlign = "center"; c.font = "700 " + b * 0.2 + "px " + FACE; c.fillText("AIR DOWN. LOCK UP.", a / 2, b * 0.42, a * 0.88); c.fillStyle = "#f1e8d6"; c.font = "600 " + b * 0.13 + "px " + FACE; c.fillText("TREAD LIGHTLY.", a / 2, b * 0.7, a * 0.88); }, 300, 190);
    });
    // the front, ahead of the nose: the open door, windows either side, a second bench. The wall is laid in pieces round the
    // door, inside and out, and what is outside belongs to it.
    { const w = new THREE.Group(), k = new Kit(this.mats), D = DOOR.x, T = 0.3, top = 5.7, half = lite ? 0.5 : 1, trim = L ? L.trim : "#26292a", post = L ? L.post : AMBER;
      if(!lite && !L) facade(k);
      const skin = (h, draw, out, x0, x1, y0, y1, m) => { const g2 = new THREE.PlaneGeometry(x1 - x0, y1 - y0), uv = g2.attributes.uv, u = x => (out ? X - x : x + X) / (X * 2); for (let i = 0; i < 4; i++) { const px = i & 1 ? 1 : 0, py = i < 2 ? 1 : 0; uv.setXY(i, u(out ? (px ? x0 : x1) : (px ? x0 : x1)), (py ? y1 : y0) / h); } const q = new THREE.Mesh(g2, m); q.receiveShadow = true; q.position.set((x0 + x1) / 2, (y0 + y1) / 2, out ? -T : 0); if (out) q.rotation.y = Math.PI; w.add(q); };
      for (const [h, draw, out] of [[H, (c, a, b) => (L ? L.wall : wallArt)(c, a, b, 24), false], [top, L ? L.face : frontArt, true]]) {
        const t = sheet(Math.round(X * 2 * PX * half), Math.round(h * PX * half), draw), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); this.tex.push(t); this.flatMats.push(m);
        if(!out) masonry(m,X*2);
        skin(h, draw, out, -X, -D, 0, h, m); skin(h, draw, out, D, X, 0, h, m); skin(h, draw, out, -D, D, DOOR.h, h, m);
      }
      for (const s of [-1, 1]) k.add("paint", trim, soft(0.14, DOOR.h, T + 0.12, 0.015), s * (D + 0.02), DOOR.h / 2, -T / 2).add("paint", post, cyl(0.08, 1.05, 14), s * (D + 0.32), 0.52, -T - 0.4).add("matte", DARK, cyl(0.082, 0.16, 14), s * (D + 0.32), 0.75, -T - 0.4); k.add("paint", trim, soft(D * 2 + 0.2, 0.14, T + 0.12, 0.015), 0, DOOR.h + 0.03, -T / 2).add("steel", "#6a6d6a", rodX(0.27, D * 2 + 0.1, 18), 0, DOOR.h + 0.34, 0.3).add("steel", "#6a6d6a", box(D * 2, 0.34, 0.04), 0, DOOR.h - 0.13, -0.06);
      k.add("paint", L ? trim : "#2a2621", soft(X * 2 + 0.3, 0.16, 0.5, 0.02), 0, top + 0.05, -T / 2);
      if (L) L.front(k, { ...tools(w), T, top }); else {
      const glass = (c, a, b) => { const q = c.createLinearGradient(0, 0, 0, b); q.addColorStop(0, "#f3cf8e"); q.addColorStop(1, "#b9803d"); c.fillStyle = q; c.fillRect(0, 0, a, b); pool(c,a*.65,b*.39,a*.49,b*.56,"#fff1c580");
        c.fillStyle="#fff0c6"; c.fillRect(.16*a,.21*b,.55*a,4);
        c.fillStyle="#503726ac"; c.fillRect(0,b*.74,a,5); c.fillRect(a*.82,0,6,b);
        for(let j=0;j<9;j++) c.fillRect(j*26,b*.61,13,j%2?17:12);
        c.fillStyle = "rgba(60,38,18,.55)"; for (let i = 0; i < 5; i++) c.fillRect(a * (0.06 + i * 0.2), b * (0.55 + 0.13 * Math.sin(i * 3)), a * 0.11, b); c.fillStyle = "#1a1a18"; for (let i = 1; i < 4; i++) c.fillRect(i * a / 4 - 3, 0, 6, b); c.fillRect(0, b / 2 - 3, a, 6); };
      const dusk = (c, a, b) => { const q = c.createLinearGradient(0, 0, 0, b); q.addColorStop(0, "#46607f"); q.addColorStop(0.62, "#c98a5c"); q.addColorStop(1, "#edb86c"); c.fillStyle = q; c.fillRect(0, 0, a, b); c.fillStyle = "#1a1a18"; for (let i = 1; i < 4; i++) c.fillRect(i * a / 4 - 3, 0, 6, b); c.fillRect(0, b / 2 - 3, a, 6); };
      for (const x of [-4.45, 4.45]) { for (const [draw, z, yaw, tone] of [[glass, -T - 0.05, Math.PI, "#d8cfc2"], [dusk, 0.05, 0, "#b0a698"]]) { k.add("paint", DARK, soft(2.36, 1.28, 0.05, 0.012), x, 2.5, z < 0 ? -T : 0); const q = add(w, 2.24, 1.16, draw, 240, 124, { lit: true }); q.material.color.set(tone); q.rotation.y = yaw; q.position.set(x, 2.5, z); }
        // a lamp on a bent arm over each window
        k.add("paint", DARK, hose([[x, 3.75, -T], [x, 4.05, -T - 0.2], [x, 4.0, -T - 0.55], [x, 3.8, -T - 0.62]], 0.022, 12, 7)).add("paint", GREEN, cyl(0.24, 0.17, 20, 0.07), x, 3.74, -T - 0.62).add("glow", "#ffe2ac", new THREE.SphereGeometry(0.07, 10, 8), x, 3.66, -T - 0.62); }
      { const q = add(w, 4.5, 1.16, signArt, 720, 186, { lit: true }); q.rotation.y = Math.PI; q.position.set(0, 4.86, -T - 0.09); k.add("paint", "#3a2c17", soft(4.62, 1.28, 0.09, 0.02), 0, 4.86, -T - 0.03); }
      // inside: along the wall. Outside: what has been left by it
      k.in(4.4, 0, 0.46, -Math.PI / 2, () => bench(k, 2.8)); k.in(-3.7, 0, 0.36, -Math.PI / 2, () => chest(k, 0.9, 1.2, BLUE, [0.15, 0.15, 0.3, 0.4])); drum(k, -5.2, 0.45, GREEN);
      const o = -T; for (let i = 0; i < 4; i++) tire(k, 3.35, 0.16 + i * 0.3, o - 0.55, 0.45, 0.29, i === 3 ? "#c59a4a" : "", i * 0.4, true); tire(k, 4.15, 0.47, o - 0.28, 0.47, 0.3, "#a9acad", Math.PI / 2 - 0.12); drum(k, -5.6, o - 0.5, RED); drum(k, -4.95, o - 0.45, BLUE); k.add("matte", "#6d4b2b", soft(1.5, 0.06, 0.4, 0.01), -3.75, 0.46, o - 0.4); for (const s of [-0.6, 0.6]) k.add("matte", "#4d3520", box(0.07, 0.44, 0.34), -3.75 + s, 0.22, o - 0.4);
      }
      w.add(k.bake()); w.position.set(0, 0, -Z); g.add(w); this.walls.push(this.front = { w, axis: "z", sign: -1, at: Z }); }
    if (L) this._outside(L, add); else this._lot();
    // the ceiling: a dark deck on steel joists, four runs of tubes, a hose reel over the bay
    { const w = new THREE.Group(), k = new Kit(this.mats); if (L) L.ceiling(k, lite); else { k.add("matte", "#2a2620", box(X * 2, 0.05, Z * 2), 0, H + 0.03, 0); for (let i = -4; i <= 4; i++) { const z = i * 1.7; k.add("matte", "#3b3832", box(X * 2, 0.05, 0.12), 0, H - 0.05, z).add("matte", "#3b3832", box(X * 2, 0.04, 0.1), 0, H - 0.34, z); if (!lite) for (let j = -8; j < 8; j++) k.add("matte", "#3b3832", bar(V(j * 0.8, H - (j & 1 ? 0.05 : 0.33), z), V(j * 0.8 + 0.8, H - (j & 1 ? 0.33 : 0.05), z), 0.014, 5)); }
      for (const x of [-3.4, 3.4]) for (const z of [-3.2, 0.9, 5]) k.add("matte", "#cfc8b8", soft(0.34, 0.07, 2.9, 0.02), x, H - 0.46, z).add("glow", "#fff3dc", box(0.05, 0.03, 2.7), x - 0.08, H - 0.51, z).add("glow", "#fff3dc", box(0.05, 0.03, 2.7), x + 0.08, H - 0.51, z);
      if(!lite) {
        for(const x of [-3.4,3.4]){
          k.add("matte","#626567",box(.038,.038,14.8),x,H-.374,0);
          for(const z of [-3.2,.9,5]) for(const end of [-1,1])
            k.add("matte",DARK,box(.36,.103,.052),x,H-.47,z+end*1.37);
        }
        k.add("matte",RED,rodX(.216,.196,18),4.55,H-.606,-1.5)
          .add("matte",DARK,hose([[4.55,H-.6,-1.3],[4.55,3.5,-1.3],[4.55,3.35,-1.53],[4.55,3.91,-1.69]],.023,14,6));
      } }
      w.add(k.bake(false)); g.add(w); this.walls.push({ w, axis: "y", sign: 1, at: H + 0.4 }); }
    // about the bay: loose, so nothing hides them
    { const k = new Kit(this.mats); if (L) L.loose(k); else { k.in(3.6, 0, 2.2, 0.5, () => cart(k)); k.in(-3.7, 0, 3.4, -0.7, () => floorJack(k)); for (let i = 0; i < 3; i++) tire(k, -3.9, 0.15 + i * 0.29, 5.1, 0.42, 0.28, i === 2 ? "#a9acad" : "", 0.3 * i, true); } g.add(k.bake()); this.loose = g.children[g.children.length - 1]; }
    this._lift(); this._hoist();
    this.fitRig({ halfW: 1.1, nose: -2.2, belly: 0.3, points: [-0.8, 0.8], frame: 0.6 }); this.lift(0, 0);
  }
  // Out front of a look: its own ground, its sky, and what stands round it. `rail` holds all that goes when a rig needs the work yard.
  _outside(L, add) {
    const lot = this.lot = new THREE.Group(), lite = this.lite, tex = (w, h, draw) => { const t = sheet(w, h, draw); this.tex.push(t); return t; }, mat = m => { this.flatMats.push(m); return m; }, Z = -ROOM.z, O = L.out;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 16).rotateX(-Math.PI / 2), mat(new THREE.MeshStandardMaterial({ map: tex(lite ? 512 : 1024, lite ? 410 : 819, O.ground), roughness: O.rough, metalness: 0 }))); ground.position.set(0, -0.015, Z - 8); ground.receiveShadow = true;
    const outer = new THREE.Mesh(new THREE.CircleGeometry(60, 40).rotateX(-Math.PI / 2), mat(new THREE.MeshStandardMaterial({ color: O.color, roughness: O.rough }))); outer.position.set(0, -0.06, Z); this.gravel = ground.material;
    if (!lite) { const grit = relief(false); grit.repeat.set(16, 13); this.tex.push(grit); ground.material.normalMap = grit; ground.material.normalScale.setScalar(O.grit); }
    this.sky = new THREE.Mesh(new THREE.CylinderGeometry(39, 39, 19.5, 48, 1, true), mat(new THREE.MeshBasicMaterial({ map: tex(lite ? 1024 : 2048, lite ? 256 : 512, (c, w, h) => { c.scale(w / 1024, h / 256); O.sky(c, 1024, 256); }), side: THREE.BackSide }))); this.sky.position.set(0, 8.7, Z);
    this.zenith = new THREE.Mesh(new THREE.CircleGeometry(39.4, 40).rotateX(Math.PI / 2), mat(new THREE.MeshBasicMaterial({ color: O.zenith }))); this.zenith.position.set(0, 18.4, Z); this.stars = null;
    // a soft round light about a lamp, or on the ground under one; they share one picture
    let spot = null; const halo = o => { spot ||= tex(64, 64, (c, w) => { c.clearRect(0, 0, w, w); pool(c, 32, 32, 32, 32, "#ffffff66"); pool(c, 32, 32, 14, 14, "#ffffffdd"); }); return Object.assign({ map: spot, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }, o); };
    const g = this.rail = new THREE.Group(), k = new Kit(this.mats), glowAt = (x, y, z, size, color, opacity = 0.7) => { const q = new THREE.Sprite(mat(new THREE.SpriteMaterial(halo({ color, opacity })))); q.position.set(x, y, z); q.scale.set(size, size, 1); g.add(q); }, lightOn = (x, z, w, d, color, opacity) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat(new THREE.MeshBasicMaterial(halo({ color, opacity })))); q.position.set(x, 0.004, z); g.add(q); };
    O.round(k, { g, add, lite, Z, glowAt, lightOn, mat }); g.add(k.bake(false)); this.ground = [ground, outer]; lot.add(ground, outer, this.sky, this.zenith, g); this.group.add(lot);
  }
  // Out front: the lot, the hills round it, and the evening over them.
  _lot() {
    const lot = this.lot = new THREE.Group(), tex = (w, h, draw) => { const t = sheet(w, h, draw); this.tex.push(t); return t; }, mat = m => { this.flatMats.push(m); return m; };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 16).rotateX(-Math.PI / 2), mat(new THREE.MeshStandardMaterial({ map: tex(this.lite ? 512 : 1024, this.lite ? 410 : 819, lotArt), roughness: 0.94, metalness: 0 }))); ground.position.set(0, -0.015, -ROOM.z - 8); ground.receiveShadow = true; lot.add(ground); this.dirt = [ground.material];
    this.gravel=ground.material;
    this.gravel.color.set("#cfc7c1");
    this.dayMap=this.gravel.map;
    if(!this.lite) {
      const grit=relief(false); grit.repeat.set(16,13); this.tex.push(grit);
      this.gravel.normalMap=grit; this.gravel.normalScale.set(2.4,2.4);
    }
    if(!this.lite) {
      this.nightMap=tex(1024,819,(c,w,h)=>{
        c.drawImage(this.dayMap.image,0,0);
        c.fillStyle="#050d2cbf"; c.fillRect(0,0,w,h);
        for(const x of [-5.84,5.84]) {
          pool(c,w*(.5+x/20),h*.81,w*.176,h*.235,"#ff9950a8");
          pool(c,w*(.5+x/20),h*.84,w*.08,h*.112,"#ffe4a671");
        }
        pool(c,w*.5,h,w*.29,h*.29,"#df80424e");
      });
    }
    const outer = new THREE.Mesh(new THREE.CircleGeometry(60, 40).rotateX(-Math.PI / 2), mat(new THREE.MeshStandardMaterial({ color: "#2d1e17", roughness: 1 }))); outer.position.set(0, -0.06, -ROOM.z); lot.add(outer); this.dirt.push(outer.material); this.dirt0 = this.dirt.map(m => m.color.clone());
    this.skies = [false, true].map(n => tex(this.lite ? 1024 : 2048, this.lite ? 256 : 512, (c, w, h) => { c.scale(w / 1024, h / 256); skyArt(c, 1024, 256, n); })); this.sky = new THREE.Mesh(new THREE.CylinderGeometry(39, 39, 19.5, 48, 1, true), mat(new THREE.MeshBasicMaterial({ map: this.skies[0], side: THREE.BackSide, fog: false }))); this.sky.position.set(0, 8.7, -ROOM.z); lot.add(this.sky);
    this.zenith = new THREE.Mesh(new THREE.CircleGeometry(39.4, 40).rotateX(Math.PI / 2), mat(new THREE.MeshBasicMaterial({ color: "#2b3a55" }))); this.zenith.position.set(0, 18.4, -ROOM.z); lot.add(this.zenith);
    // a rail fence down each side, and a lamp post
    const k = new Kit(this.mats), rail = new Kit(this.mats), Z = -ROOM.z; for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) rail.add("matte", "#5b4027", box(0.13, 1.15, 0.13), s * 8.2, 0.57, Z - 0.6 - i * 2.4); for (const y of [0.48, 0.95]) rail.add("matte", "#6b4c2e", box(0.05, 0.13, 17), s * 8.2, y, Z - 9); }
    if(!this.lite) desert(k,rail,Z);
    const land = k.bake(false); this.mesa = land.children.find(m => m.material === this.mats.mesa); lot.add(land, this.rail = rail.bake(false)); this.ground = [ground, outer];
    // the back lot's strings of bulbs, from the building out to two poles
    const b = new Kit(this.mats), C = ["#ffcf7a", "#ff8a5c", "#ffe9b8", "#7fd0c8"]; for (const s of [-1, 1]) { b.add("paint", DARK, cyl(0.05, 4.6, 10), s * 8.1, 2.3, Z - 8.5); for (const [x0, y0, x1, y1] of [[s * 3.1, 5.2, s * 8.1, 4.5], [s * 6.2, 5.2, s * 8.1, 4.5]]) { const at = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 1.25 * Math.sin(Math.PI * t), Z - 0.4 - 8.1 * t]; b.add("matte", "#0f0f0f", hose([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), 0.012, 24, 5)); for (let i = 1; i < 16; i++) { const p = at(i / 16); b.add("glow", C[i % 4], new THREE.SphereGeometry(0.055, 8, 6), p[0], p[1] - 0.07, p[2]); } } }
    if(!this.lite) nightShift(b,Z);
    this.bulbs = b.bake(false); this.bulbs.add(this.stars = this._stars(mat)); this.bulbs.visible = false; lot.add(this.bulbs); this.group.add(lot);
  }
  // The work yard in front of the garage, for a rig that is too big to go in (`yard: true` on its row in js/rigs.js; the owner,
  // 2026-12-28: "Think about how you're going to display those in the garage too"). The lot's fence goes, the hills and the sky stand
  // further back, and there is dirt that machines have worked: YARD.r metres round YARD.z are clear of anything. Made the first time it is wanted.
  // pad: the rig flies, and stands on a landing pad in the middle of it
  yard(on, pad = false) {
    if (on && pad && !this.pad) { if (!this.site) this._yard(); this._pad(); } if (this.pad) this.pad.visible = !!(on && pad);
    if (!!on === !!this.inYard) return; this.inYard = !!on; if (on && !this.site) this._yard();
    if (this.site) this.site.visible = this.inYard; this.rail.visible = !on; for (const g of this.ground) g.visible = !on;
    const far = on ? 2.1 : 1; for (const m of [this.mesa, this.sky, this.zenith, this.stars]) if (m) { const y0 = m === this.sky ? 8.7 : m === this.zenith ? 18.4 : 0, own = m === this.mesa || m === this.stars, h = m === this.mesa && on ? 1.7 : far; m.scale.set(far, own || m === this.sky ? h : 1, far); m.position.y = y0 * far; if (own) m.position.z = -ROOM.z * (1 - far); if (m === this.sky) m.rotation.y = on ? Math.PI : 0; m.updateMatrix(); }
  }
  _yard() {
    const g = this.site = new THREE.Group(), k = new Kit(this.mats), Z = YARD.z, R = rnd(77), t = sheet(this.lite ? 512 : 1024, this.lite ? 512 : 1024, this.own?.yard?.art || yardArt), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.96, metalness: 0 }); this.tex.push(t); this.flatMats.push(m);
    if (!this.lite) { m.normalMap = this.gravel.normalMap.clone(); m.normalMap.repeat.set(46, 46); m.normalScale.setScalar(this.own?.yard ? 0.8 : 2); this.tex.push(m.normalMap); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(74, 48).rotateX(-Math.PI / 2), m); floor.position.set(0, -0.015, Z); floor.receiveShadow = true; g.add(floor);
    if (this.own?.yard) this.own.yard.round(k, Z, this.lite); else {
    // heaps of dug earth round the edge, lumpy and at the slope loose earth lies at
    const heap = (x, z, r, h, c) => { const n = 26, rows = 7, P = [], C = [], I = [], base = new THREE.Color(c), s = R() * 9; for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) { const a = i / n * TAU, q = j / rows, w = 1 + 0.12 * Math.sin(a * 3 + s) + 0.07 * Math.sin(a * 7 + s * 2), d = r * q * w, y = h * Math.pow(1 - q, 1.05) * (1 - 0.35 * Math.exp(-q * 9)) + (j && j < rows ? (R() - 0.5) * 0.13 * h : 0), f = 0.75 + R() * 0.45; P.push(x + Math.cos(a) * d, j === rows ? -0.05 : y, z + Math.sin(a) * d); C.push(base.r * f, base.g * f, base.b * f); if (j < rows) { const b = (i + 1) % n; I.push(j * n + i, j * n + b, (j + 1) * n + i, j * n + b, (j + 1) * n + b, (j + 1) * n + i); } } const q = new THREE.BufferGeometry().setIndex(I); q.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); q.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); q.computeVertexNormals(); k.add("matte", "#ffffff", q); };
    for (const [x, z, r, h] of [[-15, 5, 4.6, 2.5], [-18.5, -1, 5.2, 3.1], [16.5, 3, 5, 2.7], [21, -5, 6, 3.4], [-23, -10, 6, 2.9], [14, 12, 3.4, 1.7], [-30, 6, 8, 4], [31, 4, 8, 4.2]]) heap(x, Z + z, r, h, "#6b4630");
    // clods and stones, thicker toward the heaps
    for (let i = 0; i < (this.lite ? 40 : 150); i++) { const a = R() * TAU, d = YARD.r + 0.6 + R() * 17, r = 0.05 + R() ** 3 * 0.42; k.add("matte", ["#50372a", "#6a4a38", "#7a5c48"][i % 3], new THREE.IcosahedronGeometry(r, 0).index ? new THREE.IcosahedronGeometry(r, 0) : indexed(new THREE.IcosahedronGeometry(r, 0)), Math.cos(a) * d, r * 0.35, Z + Math.sin(a) * d, R() * 3, R() * 3, R() * 3); }
    }
    // a site office in a container, a stack of pipe, concrete barriers and cones
    k.in(-12.6, 0, Z + 11.4, 0.5, () => { k.add("paint", "#2f5a6b", box(6, 2.55, 2.44), 0, 1.4, 0); for (let i = -14; i <= 14; i++) k.add("paint", "#376a7e", box(0.1, 2.3, 0.05), i * 0.2, 1.4, -1.23); k.add("paint", "#1d2325", box(1.1, 0.95, 0.06), 1.5, 1.7, -1.25).add("glow", "#ffd894", box(0.98, 0.83, 0.03), 1.5, 1.7, -1.285).add("paint", "#e6ddca", box(0.9, 2.0, 0.07), -1.3, 1.15, -1.26); for (const x of [-2.6, 2.6]) k.add("matte", "#4d4a45", box(0.4, 0.14, 2.3), x, 0.06, 0); });
    k.in(12.4, 0, Z + 9.4, -0.35, () => { for (const [n, y] of [[4, 0], [3, 1], [2, 2]]) for (let i = 0; i < n; i++) { k.add("matte", "#8d8a83", rodX(0.4, 4.4, 18), 0, 0.4 + y * 0.7, (i - (n - 1) / 2) * 0.82); for (const s of [-1, 1]) k.add("matte", "#1b1917", rodX(0.31, 0.02, 16), s * 2.2, 0.4 + y * 0.7, (i - (n - 1) / 2) * 0.82); } });
    for (const [x, z, a] of [[-10.8, -4.5, 1.35], [-10.5, -1.2, 1.55], [11, -5.4, 1.75], [10.8, -2, 1.5]]) k.in(x, 0, Z + z, a, () => { k.add("matte", "#a29d93", box(2.9, 0.25, 0.62), 0, 0.12, 0).add("matte", "#aca79c", box(2.9, 0.62, 0.24), 0, 0.5, 0); for (const s of [-0.9, 0, 0.9]) k.add("paint", s ? AMBER : DARK, box(0.45, 0.2, 0.255), s, 0.6, 0); });
    for (const [x, z] of [[-9.6, 3.6], [9.7, 2.2], [-9.4, -7.8], [9.3, -8.6]]) k.add("paint", "#d2551c", cyl(0.17, 0.62, 14, 0.03), x, 0.34, Z + z).add("paint", "#f0ece2", cyl(0.125, 0.12, 14, 0.1), x, 0.4, Z + z).add("matte", "#2a211c", box(0.42, 0.04, 0.42), x, 0.02, Z + z);
    // work lights on masts
    for (const s of [-1, 1]) k.in(s * 10.6, 0, Z + 6.6, s * -0.7, () => { k.add("paint", "#3a3d3e", cyl(0.06, 6.4, 10), 0, 3.2, 0).add("paint", "#3a3d3e", box(1.5, 0.08, 0.08), 0, 6.35, 0).add("paint", AMBER, box(0.9, 0.7, 0.6), 0, 0.42, 0); for (const x of [-0.5, 0, 0.5]) k.add("paint", DARK, box(0.42, 0.34, 0.14), x, 6.15, -0.08, 0.35).add("glow", "#fff2d0", box(0.34, 0.26, 0.02), x, 6.12, -0.165, 0.35); });
    g.add(k.bake()); this.group.add(g);
  }
  // A landing pad for the helicopter: a round slab with the H and a ring on it, lamps let into its edge, and a windsock.
  _pad() {
    const g = this.pad = new THREE.Group(), k = new Kit(this.mats), Z = YARD.z, r = YARD.r - 0.2, n = this.lite ? 512 : 1024;
    const t = sheet(n, n, (c, w) => {
      const q = w / 2, R = rnd(5); c.fillStyle = "#4b4a47"; c.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { c.fillStyle = R() < 0.5 ? "rgba(40,38,34,.10)" : "rgba(190,186,174,.07)"; c.beginPath(); c.arc(R() * w, R() * w, w * (0.001 + R() * 0.012), 0, 7); c.fill(); }
      c.strokeStyle = "rgba(30,28,25,.55)"; c.lineWidth = w * 0.0025; for (const s of [0.25, 0.5, 0.75]) { c.beginPath(); c.moveTo(w * s, 0); c.lineTo(w * s, w); c.moveTo(0, w * s); c.lineTo(w, w * s); c.stroke(); }
      c.strokeStyle = "#a87d1c"; c.lineWidth = w * 0.022; c.beginPath(); c.arc(q, q, w * 0.462, 0, 7); c.stroke(); c.strokeStyle = "#b3afa3"; c.lineWidth = w * 0.016; c.beginPath(); c.arc(q, q, w * 0.3, 0, 7); c.stroke();
      c.fillStyle = "#b3afa3"; const u = w * 0.036; c.fillRect(q - u * 3.2, q - u * 4, u * 1.5, u * 8); c.fillRect(q + u * 1.7, q - u * 4, u * 1.5, u * 8); c.fillRect(q - u * 2, q - u * 0.75, u * 4, u * 1.5);
      for (let i = 0; i < 260; i++) { const a = R() * 6.283, d = R() * q; c.fillStyle = "rgba(70,66,60,.16)"; c.beginPath(); c.ellipse(q + Math.cos(a) * d, q + Math.sin(a) * d, w * (0.004 + R() * 0.02), w * (0.002 + R() * 0.006), a, 0, 7); c.fill(); }      // worn paint
    }); this.tex.push(t); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0 }); this.flatMats.push(m);
    const top = new THREE.Mesh(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), m); top.position.set(0, 0, Z); top.receiveShadow = true; g.add(top);
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, x = Math.cos(a) * (r + 0.02), z = Z + Math.sin(a) * (r + 0.02); k.add("paint", DARK, cyl(0.09, 0.09, 12), x, 0.045, z).add("glow", i % 4 ? "#6dffb0" : "#ffd27a", new THREE.SphereGeometry(0.062, 10, 6), x, 0.1, z); }
    k.in(-11.6, 0, Z - 6.8, 0, () => { k.add("paint", "#c9c6bd", cyl(0.05, 5.4, 10), 0, 2.7, 0); for (let i = 0; i < 5; i++) k.add("paint", i & 1 ? "#efe9dc" : "#e0571c", cyl(0.3 - i * 0.032, 0.42, 14, 0.268 - i * 0.032).rotateZ(-Math.PI / 2 - 0.16 - i * 0.05), 0.35 + i * 0.41, 5.2 - i * 0.09 - i * i * 0.012, 0); });
    g.add(k.bake()); this.group.add(g);
  }
  // Stars, as points: painted on the sky they came out as dashes, because it is stretched a long way round.
  _stars(mat) {
    const n = 420, R = rnd(17), P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = R() * TAU, b = .12 + .88 * R() ** 2; P.set([Math.sin(a) * 38.4, 4.5 + R() * 13.4, Math.cos(a) * 38.4 - ROOM.z], i * 3); C.set([b * .86, b * .9, b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    return new THREE.Points(g, mat(new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, toneMapped: false, transparent: true, depthWrite: false })));
  }
  back(on) {
    if (this.own || !!on === !!this.night) return false;      // (the other garages have one time of day)
    this.night = !!on;
    if (this.mats.mesa) this.mats.mesa.color.set(on ? "#333a68" : "#ffffff");
    this.gravel.map=(on && this.nightMap) || this.dayMap;
    this.sky.material.map = this.skies[on ? 1 : 0];
    this.zenith.material.color.set(on ? "#070a14" : "#2b3a55");
    this.bulbs.visible = this.night;
    this.dirt.forEach((m, i) => { m.color.copy(this.dirt0[i]); if (on && (i || !this.nightMap)) m.color.multiply(NIGHT); });
    return true;
  }
  _column(k,s) {
    const R=rnd(41+s), lip=this.own ? this.own.lip : "#ecb452";
    k.add("matte","#171a1c",box(.015,3.64,.25),s*.05,1.87,0)
      .add("steel",STEEL,cyl(.013,3.66,7),-s*.015,1.88,.076)
      .add("matte",DARK,hose([[s*.28,1.31,.17],[s*.35,1.02,.2],[s*.31,.87,.18],[s*.21,1.36,.16],[s*.21,3.62,.16],[s*.07,3.8,.05]],.013,23,6))
      .add("paint","#656968",box(.124,.238,.015),s*.25,1.35,-.006)
      .add("paint",GREEN,rodZ(.018,.02,10),s*.25,1.325,-.019);
    for(const f of [-1,1]) {
      k.add("paint",lip,box(.027,3.74,.048),-s*.066,1.9,f*.145)
        .add("steel","#656866",box(.014,3.66,.023),-s*.074,1.89,f*.115)
        .add("steel",STEEL,cyl(.034,.025,6),-s*.142,.05,f*.28)
        .add("paint",DARK,box(.151,.286,.007),s*.028,1.74,f*.172)
        .add("paint","#d4c7a8",box(.131,.27,.006),s*.028,1.74,f*.178)
        .add("paint",RED,box(.131,.059,.005),s*.028,1.844,f*.182);
      for(let i=0;i<5;i++) k.add("paint",DARK,box(i%2?.074:.109,.011,.005),s*.028,1.78-i*.03,f*.183);
      for(let i=0;i<28;i++){
        const y=.084+R()**2*3.52;
        k.add("paint",i%3?"#694a2a":"#b9aca0",box(.006+R()*.016,.008+R()*.056,.005),s*(i%2?-.054:.114),y,f*.171,0,0,R()-.5);
      }
      for(const y of [.15,3.64]) k.add("steel",STEEL,rodZ(.023,.022,6),s*.046,y,f*.178);
    }
    for(let i=0;i<36;i++) k.add("steel","#545759",box(.032,.045,.03),s*.003,.166+i*.097,-.065);
  }
  // Two posts that stand clear of the rig, a carriage on each, and two arms on each carriage.
  _lift() {
    const AMBER = this.own ? this.own.lift : LIFT;
    this.posts = [-1, 1].map(s => {
      const k = new Kit(this.mats), p = new THREE.Group(); k.add("paint", AMBER, soft(0.12, 3.75, 0.34, 0.012), s * 0.12, 1.9, 0); for (const z of [-0.15, 0.15]) k.add("paint", AMBER, box(0.2, 3.75, 0.035), s * 0.03, 1.9, z); k.add("steel", "#5a5f62", soft(0.62, 0.03, 0.7, 0.008), s * 0.1, 0.015, 0).add("steel", STEEL, cyl(0.03, 3.4, 10), s * 0.03, 1.85, 0);
      for (const a of [-0.28, 0.28]) k.add("steel", STEEL, cyl(0.02, 0.05, 8), s * 0.32, 0.05, a); k.add("paint", DARK, soft(0.16, 0.3, 0.2, 0.02), s * 0.25, 1.35, 0.1).add("paint", RED, cyl(0.028, 0.03, 12).rotateX(Math.PI / 2), s * 0.25, 1.42, -0.01).add("matte", DARK, box(0.125, 0.26, 0.345), s * 0.12, 0.5, 0); k.add("matte", DARK, box(0.125, 0.26, 0.345), s * 0.12, 3.3, 0); if(!this.lite) this._column(k,s); p.add(k.bake()); this.group.add(p);
      const c = new THREE.Group(); { const q = new Kit(this.mats); q.add("paint", "#33383a", soft(0.16, 0.5, 0.25, 0.015), 0, 0.2, 0).add("paint", "#33383a", soft(0.2, 0.09, 0.4, 0.015), -s * 0.03, -0.02, 0); if(!this.lite) for(const f of [-1,1]){
        q.add("paint","#71787d",box(.027,.4,.027),-s*.079,.21,f*.114);
        for(const y of [.074,.346]) q.add("paint",STEEL,rodZ(.031,.018,6),0,y,f*.13);
      }
      c.add(q.bake()); } p.add(c);
      const arms = [-1, 1].map(f => { const a = new THREE.Group(), outer = new Kit(this.mats), inner = new Kit(this.mats); outer.add("paint", "#33383a", soft(0.6, 0.075, 0.11, 0.012), 0.3, 0, 0); inner.add("steel", "#83888b", soft(0.6, 0.055, 0.085, 0.01), 0.3, 0, 0).add("steel", "#5b6063", cyl(0.03, 0.09, 12), 0.6, 0.04, 0).add("matte", "#141414", cyl(0.062, 0.03, 16), 0.6, 0.095, 0); if(!this.lite){
          outer.add("paint","#797c79",cyl(.041,.019,8),.036,.047,0)
            .add("paint","#17191c",box(.038,.084,.122),.581,0,0);
          inner.add("steel",STEEL,cyl(.064,.014,12),.6,.078,0);
          for(let i=-2;i<=2;i++) inner.add("matte","#272827",box(.018,.005,.108-.008*i*i),.6+i*.021,.11,0);
        }
        const o = outer.bake(), i = inner.bake(); a.add(o, i); a.position.set(-s * 0.06, -0.02, f * 0.13); c.add(a); return { a, i, f }; });
      return { p, c, arms, s };
    });
    const k = new Kit(this.mats); this.beam = new THREE.Group(); k.add("paint", AMBER, soft(1, 0.12, 0.2, 0.012), 0, 3.83, 0); this.beam.add(k.bake()); this.group.add(this.beam);
  }
  _hoist() {
    const h = this.hoist = new THREE.Group(), k = new Kit(this.mats), c = this.own ? this.own.hoist : "#a8281c";      // its own frame: the engine hangs over the origin, the mast stands at +X... the legs run back under it
    for (const s of [-1, 1]) k.add("paint", c, bar(V(1.05, 0.12, s * 0.24), V(-0.55, 0.12, s * 0.52), 0.04, 6)).add("matte", "#111", rodZ(0.055, 0.04, 12), 1.05, 0.055, s * 0.26).add("matte", "#111", rodZ(0.045, 0.04, 12), -0.53, 0.045, s * 0.52);
    k.add("paint", c, soft(0.12, 0.09, 0.62, 0.015), 1.05, 0.13, 0).add("paint", c, soft(0.1, 1.75, 0.1, 0.012), 1.05, 1.0, 0).add("paint", c, bar(V(1.05, 1.86, 0), V(-0.05, 2.12, 0), 0.05, 6)).add("steel", STEEL, bar(V(0.98, 0.85, 0), V(0.55, 1.95, 0), 0.022, 10)).add("paint", DARK, bar(V(0.98, 0.85, 0), V(0.78, 1.36, 0), 0.042, 12)).add("steel", STEEL, bar(V(1.05, 0.95, 0), V(1.3, 1.25, 0), 0.014, 6)); if(!this.lite){
      for(const s of [-1,1]) {
        k.add("paint",c,bar(V(1.05,.62,0),V(.78,.12,s*.272),.023,6))
          .add("steel",STEEL,rodZ(.021,.076,6),-.53,.05,s*.52)
          .add("steel",STEEL,rodZ(.024,.074,6),1.05,.055,s*.26);
      }
      for(const [x,y] of [[1.05,1.86],[.55,1.97],[.979,.85]]) k.add("steel",STEEL,rodZ(.029,.134,6),x,y,0);
      for(let i=0;i<5;i++) k.add("paint",DARK,rodZ(.012,.111,7),.14+i*.07,2.076-i*.0165,0);
      k.add("matte",DARK,bar(V(1.22,1.154,0),V(1.31,1.262,0),.021));
    }
    h.add(k.bake()); this.group.add(h);
    this.sling = new THREE.Group(); this.sling.position.y = 2.1; h.add(this.sling); this.engineAt = V(0, 1.0, 0); this.motor = null; this.key = "";
  }
  // The posts, the arms and the hoist, for this rig. halfW: its half width over the tires; nose: how far forward it
  // reaches (negative); belly: the height of its frame; points: where along it the pads go; frame: how far out.
  fitRig(r) {
    this.rig = r; const x = this.postX = r.halfW + 0.3; for (const P of this.posts) P.p.position.x = P.s * x; this.beam.scale.x = x * 2 + 0.36; this.lift(this.h || 0, this.arm || 0);
    this.hoist.position.set(-(r.halfW + 1.15), 0, Math.max(-ROOM.z + 2.1, r.nose - 0.15)); this.hoist.rotation.y = HOIST; this.engineAt.set(this.hoist.position.x, 1.02, this.hoist.position.z);
    this.loose.visible = true;
  }
  lift(h, arm) {
    this.h = h; this.arm = arm; const r = this.rig, k = arm * arm * (3 - 2 * arm), y = 0.1 + (Math.max(0.1, r.belly - 0.11) - 0.1) * k + h;
    for (const P of this.posts) { P.c.position.y = y + 0.02; for (const A of P.arms) {
      // to its pad: from the carriage to a point under the frame; folded, it lies along the rig's side
      const tx = this.postX - 0.06 - r.frame, tz = Math.abs(r.points[A.f < 0 ? 0 : 1]) - 0.13, long = Math.max(0.66, Math.min(1.16, Math.hypot(tx, tz))), swing = Math.atan2(tz, tx), a = swing * k + (Math.PI / 2 + 0.06) * (1 - k);
      A.a.rotation.y = P.s < 0 ? -A.f * a : Math.PI + A.f * a; A.i.position.x = 0.02 + (long - 0.62) * (0.15 + 0.85 * k); } }
  }
  engine(e) {
    const key = [e.lay, e.ind, e.air, e.blower ? 1 : 0, e.fuel, e.tune].join(); if (key === this.key) return false; const kind = this.lay === e.lay ? "part" : "engine"; this.key = key; this.lay = e.lay;
    if (this.motor) { this.sling.remove(this.motor); this.motor.traverse(o => o.geometry && o.geometry.dispose()); }
    const k = new Kit(this.mats), top = buildEngine(k, e), drop = -1.08; const m = this.motor = new THREE.Group(), body = k.bake(); body.position.y = drop; body.rotation.y = 0.55 - HOIST; m.add(body);
    // the chain: down from the boom to a ring, then to the engine's two ends
    const c = new Kit(this.mats), ry = Math.max(drop + top + 0.18, -0.52); c.add("steel", STEEL, bar(V(0, 0.02, 0), V(0, ry, 0), this.lite ? .012 : .003, 6)).add("steel", STEEL, ring(0.035, 0.01, 14, 6), 0, ry, 0); for (const s of [-1, 1]) c.add("steel", "#c0c4c6", bar(V(0, ry, 0), V(0.0, drop + Math.min(0.3, top - 0.04), s * 0.2), 0.008, 5)); if (!this.lite) {
      const count=Math.ceil(-ry/.041);
      for(let i=0;i<count;i++) c.add("steel",i%2?"#c8c9c4":STEEL,ring(.016,.005,8,4).scale(1,1.6,1),0,ry*(i+.5)/count,0,0,i%2?1.26:-.3);
    }
    m.add(c.bake()); this.sling.add(m); return kind;
  }
  hang(dy, swing) { this.sling.position.y = 2.1; this.motor && (this.motor.position.y = dy); this.sling.rotation.z = swing; }
  look(cam, out = false) {
    const p = cam.position; for (const w of this.walls) w.w.visible = p[w.axis] * w.sign < w.at - (w.axis === "y" ? 0.5 : 0.95); if (out) { this.front.w.visible = true; if (p.z < -ROOM.z) for (const w of this.walls) w.w.visible = true; }
    const open = out || p.y < ROOM.h - .1; this.sky.visible = this.zenith.visible = open; if (this.stars) this.stars.visible = open; if (this.mats.mesa) this.mats.mesa.visible = open;      // looking in over the walls, there is no evening above them
    const L = this.loose.children[0]; if (L) this.loose.visible = Math.hypot(p.x - 3.6, p.z - 2.2) > 1.6;
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m in this.mats) this.mats[m].dispose(); for (const m of this.flatMats) m.dispose(); for (const t of this.tex) t.dispose(); }
}

// what js/garage-looks.js builds with
export { AMBER, BLUE, DARK, GREEN, Kit, RED, STEEL, TAU, V, bar, bench, box, cart, chest, compressor, cyl, drum, floorJack, hose, pegboard, pool, ring, rnd, rodX, rodZ, shelves, soft, tire };
