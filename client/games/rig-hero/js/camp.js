// The home screen's picture (the owner, 2026-12-28): your own rig at camp in the country of the last trail you drove, under
// the light there really is outside, with a campfire after dark. The camera drifts round it. The things in it are the menu:
// the map on the hood, the garage up the road, a friend's rig pulling in, the logbook and the radio on the camp table.
// App.home (js/app.js) lays a labelled key over each; this file says where they are (`marks`).
//
// It is the trail menu's own picture (TripView, js/trip-view.js: the rig, the cloth on its hood, the sky) standing somewhere
// else, so picking a trail is one move of the camera, in to the map (`lean`), and the trail menu carries on with this very
// picture. The ground, plants and hills are js/trailhead.js, used only through what it offers.
//
// Metres, as in trip-view.js: the rig at the origin, nose toward -Z. The camera stands off its left front corner (+X, -Z).
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { TripView } from "./trip-view.js";
import { shrink } from "./easel.js";
import { Vehicle } from "./physics.js";
import { inPieces, shaders } from "./ready.js";
import { Grime } from "./grime.js";
import { RIG } from "./rigs.js";
import { WIDE, TALL } from "./paper-map.js";

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = t => t * t * (3 - 2 * t);
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const FLOOR = { waters: [], boards: [], meta: {}, height() { return 0; }, normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; }, surface() { return 1; }, waterDepth() { return 0; }, board() { return null; } };
const YAW = 0.62, FOV = 38;      // how far round from dead ahead the camera stands
const FIRE = [3.0, -3.3], SHOP = [-13.5, 33], PARK = [-5.3, 2.7], TENT = [2.6, 7.6];
const ASIDE = { apache: [-9.6, 0.4, -9.6, -3], bulldozer: [-9, 4, -11.5, 2], excavator: [-9.6, 2.2, -9.6, -3], "grave-digger": [-8.2, 6, -12.5, 5], unimog: [-7, 4.6, -13, 6.5], "m1-abrams": [...PARK, -11.5, 2.5], "ibex-walker": [...PARK, -8, 1], "t-rex": [-9.6, 2.2, -10.4, -3], tamarack: [-5.2, -4.8, -9.5, -5], undertow: [-5.4, -6.6, -6, -4.5] }, ANY = [...PARK, -8, 3.5];      // where the friend parks, so that your rig does not hide the Wrangler: x, z in a tall window, x, z in a wide one, whose camera is lower
const LEAN = 0.75, BACK = 0.65, RIDE = 1.5, PULL = 2.8;      // seconds: in to the map, back out of it, up the road to the garage, the friend's drive in
const PAL = "jeep-wrangler-jl", PAL_GEAR = ["40s-with-a-lift"];      // who drives up: the Wrangler of the start screen, always, on its big tires and with its light bar on (owner, 2026-12-28: "the thing that starts it is always in the next scene")

// Shapes with a colour each, gathered into one mesh.
export class Bits {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = new THREE.Matrix4(); this.at = new THREE.Matrix4(); }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, k = new THREE.Color(color); g.applyMatrix4(this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z).premultiply(this.at)); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { this.p.push(p[i], p[i + 1], p[i + 2]); this.n.push(n[i], n[i + 1], n[i + 2]); this.c.push(k.r, k.g, k.b); }
    if (g !== geo) g.dispose(); geo.dispose(); return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  rod(a, b, r, color, n = 7) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return this.add(g, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
  flat(pts, color) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3)); return this.add(g, color); }      // triangles, three corners each
  mesh(mat) { const g = new THREE.BufferGeometry(); for (const [k, a] of [["position", this.p], ["normal", this.n], ["color", this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return new THREE.Mesh(g, mat); }
}
export const drawn = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

const skyOf = set => ({ biome: set.biome, dunes: false, time: set.light === "night" ? "dusk" : set.light, weather: "clear", night: set.light === "night" });
let boot = null;      // the camp's country and light, for the picture's first look at them: they are asked for before this class has had its turn

export class CampView extends TripView {
  // set: { biome, light } (lightNow); none when it begins as the trail menu's map, and the camp is pitched if home is where it goes next.
  // mud and onmarks as in `wake`.
  // set: { biome, light } (lightNow). mud: what the last drive left on the rig (App keeps it). onmarks(): after each picture, with `marks` moved.
  constructor(host, { quality, clear, set, mud = null, onmarks = () => {}, ontap, ...trip } = {}) {
    if (set) boot = skyOf(set); super(host, { quality, clear, ontap, ...trip }); this.sway = 0; this.t = 0; this.reachNow = null; this.own = []; this.mud = mud;
    this.marks = { trails: V(0, 1.4, -1.4), garage: V(0, 0, 0), friends: V(0, 0, 0), logbook: V(0, 0, 0), settings: V(0, 0, 0), hunted: V(0, 0, 0) }; if (!set) { this.light = "trail"; this.dark = false; this.onmarks = onmarks; return; } this.light = set.light; this.dark = set.light === "night"; this.onmarks = onmarks; this.at = "camp"; this.canvas.setAttribute("aria-label", "Your rig at camp"); this.canvas.classList.add("camp-live");
    this._moon();
  }
  // ---- between screens it is kept, still and off the page (App.show). False when there is nothing worth keeping.
  put() {
    if (this.dead || this.lost || !this.model || this.at === "camp" && !this.stood || this.move && this.move.garage && !this.move.over) return false; const from = this.at === "map" && this.camp && this.now && !this.move && this.canvas.isConnected ? { pos: this.cam.position.clone(), look: this.now.look.clone(), fov: this.cam.fov } : null;
    this.left = from && { from, at: performance.now() }; this.away = true; cancelAnimationFrame(this.raf); clearTimeout(this._ct); clearTimeout(this._rt); this.canvas.remove(); this.w = this.h = 0; shrink(this.renderer); this.canvas.classList.remove("dark"); this.move = null; this.landFor = this.lit = null; this._dropLand(); this._settle = 0; this._board = null;
    this.onmarks = this.onpins = this.onframe = this.ontap = () => {}; if (this.at === "gone" || this.at === "land") this.at = this.camp ? "camp" : "map"; return true;
  }
  _up(host, clear) { this.away = false; this.host = host; this.clear = clear; host.append(this.canvas); this._free = ""; this.dirty = this.shade = true; this.last = performance.now(); this._was = 0; this.idle = 0; this.turn = this.tilt = 0; this.zoom = 1; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this._frame); }
  // Home again. The camp as it stands, if it is the one wanted (`same`); from the map the camera draws back to it. Otherwise it is pitched
  // anew, and shows when it is: with this rig, in this country, under this light.
  wake(host, { clear, onmarks, ontap, same, set, mud, rig, ids }) {
    const c = this.canvas; this.onmarks = onmarks; this.ontap = ontap; c.classList.add("camp-live"); c.setAttribute("aria-label", "Your rig at camp"); same = same && !!this.camp && this.stood; c.classList.toggle("up", same); this.at = "camp"; Object.assign(this.view, { x: WIDE / 2, y: TALL / 2, w: WIDE }); this.mapU.uSharp.value = 0; this.now = null; this._up(host, clear);
    const back = same && !still() && this.left && performance.now() - this.left.at < 400 ? this.left.from : null; this.left = null; if (this.reading) this.reading.intensity = this.dark ? 1.6 : 0;
    if (same) { this._shadowBox(); if (back) this.move = { k: 0, T: BACK, from: back, back: true }; else if (still() && this.pal) this.pull = 1; return !!back; }
    this._strike(); this.pose = null; this.mud = mud; this.light = set.light; this.dark = set.light === "night"; this._setKey = ""; this.setting(skyOf(set)); this._moon(); return this.setRig(rig, ids);
  }
  _shadowBox(r = 7.5) { const sh = this.sky.sun.shadow.camera; Object.assign(sh, { left: -r, right: r, top: r, bottom: -r }); sh.updateProjectionMatrix(); }
  // Another place's country is a board or the map's own daylight: the camp is packed up first.
  setting(o) { if (boot) { o = boot; boot = null; } else if (this.camp && o.biome && this.at !== "camp") this._strike(); const was = this.sky; super.setting(o); if (this.camp && this.sky !== was) this._moon(); }
  // The camp's own light on a sky just built: at the start, and again when the browser has taken the picture away and given it back.
  _moon() {
    const skyRGB=(uniform,...rgb)=>{
      const v=uniform.value;
      if(v.isColor)v.setRGB(...rgb);else v.set(...rgb);
    };
    if (this.dark) {
      this.sunDir.set(-0.60, 0.106, 0.81).normalize();
      this.sky.sun.color.set("#a5caff"); this.sky.sun.intensity = 1.35;
      this.hemi.color.set("#adcaff"); this.hemi.groundColor.set("#746888"); this.hemi.intensity = 0.62;
      const U = this.sky.dome.material.uniforms;
      skyRGB(U.uZ,0.005, 0.012, 0.036); skyRGB(U.uH,0.045, 0.075, 0.13);
    }
    else {
      const noon=this.light==="trail", gold=this.light==="golden";
      const sun=this.sky.sun, U=this.sky.dome.material.uniforms;
      // Keep the key across the visible flank, with enough blue bounce into the grille.
      this.sunDir.set(.81,noon?1.12:gold?.32:.23,noon?-.34:.42).normalize();
      sun.color.set(noon?"#fff6e5":gold?"#ffbf78":"#ffb9a5");
      sun.intensity=noon?2.48:gold?2.04:1.24;
      this.hemi.color.set(noon?"#dceeff":gold?"#ffead5":"#ffdee4");
      this.hemi.groundColor.set(noon?"#b6a99a":"#a58179");
      this.hemi.intensity=noon?1.17:gold?.98:.88;
      skyRGB(U.uZ,...(noon?[.085,.34,.76]:gold?[.115,.245,.43]:[.19,.21,.38]));
      skyRGB(U.uH,...(noon?[.7,.85,.98]:gold?[1,.615,.29]:[.94,.54,.55]));
      sun.shadow.radius=noon?1:gold?1.65:2.4;
    }
    this._shadowBox();
  }
  ground(x, z) { try { return this.place._rise ? this.place._rise(x, z) : 0; } catch (e) { return 0; } }

  async setRig(rig, gearIds) {
    const key = this.rigKey = rig.id + "|" + gearIds.join(), pitch = this.at === "camp" || !!this.camp; if (!pitch) return super.setRig(rig, gearIds);
    const biome=this.sets.biome;
    const range=/slickrock|desert/.test(biome)?"canyon":/alpine|pine|sierra/.test(biome)?"divide":"foothills";
    const load=name=>new Promise(resolve=>{
      const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);
      img.src=new URL("../textures/camp/"+name+".webp",import.meta.url).href;
    });
    const [,view,trees,scrub,soil]=await Promise.all([super.setRig(rig,gearIds),load(range),load("timber"),load("scrub"),load("soil")]); if (this.dead || !this.model || key !== this.rigKey || biome !== this.sets.biome || this.at !== "camp" && !this.camp) return; const b = new THREE.Box3().setFromObject(this.model.root); this.rigBox = b;
    if (this.mud) { const g = new Grime(this.model, { wheels: [] }, this.mud.c[0], this.mud.c[1]); g.mud = this.mud.m; g.dust = this.mud.d; this.model.root.updateMatrixWorld(true); g.update(0, false); }
    if (this.camp) this._strike(); this._pitch3(b,[view,trees,scrub,soil]);
    const G = this.camp, gone = () => this.dead || this.camp !== G; if (!this.warm) { await shaders(this.renderer, this.scene, this.cam, this.scene, gone); if (!gone()) await inPieces(this.renderer, this.scene, this.cam, gone); if (gone()) return; this.warm = true; }      // the first picture: the kept one stands until its shaders are built
    this.dirty = this.shade = true; this.stood = true;
  }
  // ---- the camp: one mesh for the things, one for the garage's lit parts, the fire, the stars
  _pitch3(rig,images) {
    this._parked();
    const G = this.camp = new THREE.Group(), K = new Bits(), r = seeded(77), tail = rig.max.z, side = rig.max.x, dry = /slickrock|desert/.test(this.sets.biome); this.scene.add(G); this.own = [];
    const mat = m => { this.own.push(m); return m; };
    // the table by its tail, with the logbook and the radio on it
    const T = [side + 1.35, tail - 1.9], ty = 0.78, turn = -0.5; K.at.makeRotationY(turn).setPosition(T[0], 0, T[1]);
    const steel=new Bits(), fabric=new Bits(), bulbs=new Bits(), enamel=new Bits();
    const place=()=>{ for(const batch of [steel,fabric,bulbs,enamel]) batch.at.copy(K.at); };
    const shade=(color,k)=>new THREE.Color(color).multiplyScalar(k);
    // Sample draped cloth along its warp and weft. Keep shading continuous across the folds.
    const panel=(batch,n,m,point,tint)=>{
      const grid=new THREE.PlaneGeometry(1,1,n,m), p=grid.attributes.position;
      for(let j=0;j<=m;j++) for(let i=0;i<=n;i++){
        const q=point(i/n,j/m); p.setXYZ(j*(n+1)+i,q.x,q.y,q.z);
      }
      grid.computeVertexNormals();
      const normal=grid.attributes.normal, rot=new THREE.Matrix3().getNormalMatrix(batch.at);
      for(const i of grid.index.array){
        const q=V().fromBufferAttribute(p,i).applyMatrix4(batch.at);
        const a=V().fromBufferAttribute(normal,i).applyMatrix3(rot);
        const c=tint((i%(n+1))/n,Math.floor(i/(n+1))/m);
        batch.p.push(q.x,q.y,q.z);batch.n.push(a.x,a.y,a.z);batch.c.push(c.r,c.g,c.b);
      }
    };
    const hem=(fn,n,width,color,batch=K)=>{
      let p=fn(0);
      for(let i=1;i<=n;i++){const q=fn(i/n);batch.rod(p,q,width,color,5);p=q;}
    };
    place();
    for(let i=0;i<7;i++){
      const z=(i-3)*.093;
      K.box(1.5,.03,.088,["#a36c3f","#bd8952","#ae7846"][i%3],0,ty,z);
      for(let j=0;j<8;j++) K.box(.12+.58*r(),.001,.001+r()*.003,j%2?"#895b37":"#d9a769",(r()-.5)*.76,ty+.015,z+.072*(r()-.5),0,.014*r());
      for(const s of [-1,1]) steel.rod(V(.66*s,ty+.015,z),V(.66*s,ty+.018,z),.006,"#cec8b3");
    }
    for(const s of [-1,1]){
      const x=.66*s;
      steel.box(.036,.042,.62,"#788281",x,.746,0);
      for(const e of [-1,1]){
        steel.rod(V(x+.014*e,.75,e*.25),V(x+.014*e,.015,-e*.25),.016,"#bfcbca");
        K.box(.045,.03,.054,"#292b26",x+.014*e,.015,-e*.25);
      }
      steel.rod(V(x,.39,0),V(x*.55,.74,0),.009,"#858e8e");
    }
    steel.rod(V(-.7,.39,0),V(.7,.39,0),.012,"#bcc4bd");
    const table=K.at.clone();
    K.at.multiply(new THREE.Matrix4().makeRotationY(.16).setPosition(.36,.796,-.03));
    K.box(.34,.014,.44,"#572413",0,.007,0).box(.326,.031,.422,"#dcc79d",0,.029,0)
      .box(.34,.013,.44,"#843c22",0,.05,0).rod(V(.16,.029,-.22),V(.16,.029,.22),.029,"#66301e",12);
    for(const s of [-1,1]){
      K.box(.301,.002,.003,"#c99757",0,.057,.20*s).box(.003,.002,.4,"#c99757",.15*s,.057,0);
      K.box(.024,.002,.16,"#542015",.115,.058,.125*s);
    }
    K.box(.158,.002,.073,"#c8954d",0,.057,-.035).box(.14,.002,.06,"#582919",0,.058,-.035);
    for(let i=0;i<3;i++)K.box(.096-i*.02,.002,.005,"#f0c477",0,.059,-.05+i*.016);
    K.box(.018,.003,.065,"#9d2418",-.077,.026,-.235);
    K.at.copy(table);
    // Bakelite radio, stamped speaker slots and backlit tuning scale.
    enamel.box(.45,.265,.16,"#a53020",-.36,.933,.04);
    for(const s of [-1,1]){
      enamel.rod(V(-.36+s*.17,.83,.04),V(-.36+s*.222,1.04,.04),.078,"#91291e",12);
      steel.rod(V(-.36+s*.193,1.03,.04),V(-.36+s*.193,1.136,.04),.009,"#cbc0a5");
      K.box(.055,.014,.11,"#2c211b",-.36+s*.17,.802,.04);
    }
    K.rod(V(-.56,1.136,.04),V(-.16,1.136,.04),.017,"#392822");
    steel.rod(V(-.17,1.05,.09),V(-.02,1.5,.1),.005,"#eee8df");
    steel.box(.44,.224,.013,"#d6ac66",-.36,.933,-.044);
    K.box(.425,.209,.01,"#291e19",-.36,.933,-.055);
    for(let i=0;i<13;i++) steel.box(.231,.007,.01,"#d7b88b",-.44,.843+.014*i,-.063);
    bulbs.box(.143,.064,.006,"#ffbb55",-.231,.987,-.063);
    for(let i=0;i<12;i++) K.box(.003,i%3?.014:.025,.003,"#4e331d",-.294+i*.0115,1.006,-.068);
    K.box(.004,.055,.004,"#b11d11",-.246,.986,-.069);
    for(const x of [-.27,-.193]){
      steel.rod(V(x,.897,-.062),V(x,.897,-.093),.032,"#dbbc81",14);
      K.rod(V(x,.897,-.094),V(x,.897,-.098),.021,"#3f3024");
    }
    enamel.add(new THREE.CylinderGeometry(.046,.04,.1,14),"#287587",.02,.845,.1)
      .add(new THREE.TorusGeometry(.029,.006,5,12),"#287587",.066,.85,.1);
    steel.rod(V(.02,.895,.1),V(.02,.9,.1),.048,"#e7ded0",16);
    K.rod(V(.02,.9,.1),V(.02,.902,.1),.041,"#372015",16);
    enamel.box(.61,.319,.373,"#286761",.1,.17,.05).box(.65,.064,.407,"#f2ecda",.1,.371,.05)
      .box(.59,.017,.35,"#d7d0bb",.1,.409,.05);
    for(let i=0;i<10;i++) enamel.box(.023,.24,.389,"#397c72",-.163+i*.058,.164,.05);
    K.box(.626,.02,.393,"#1a342f",.1,.332,.05);
    for(const s of [-1,1]){
      K.box(.048,.103,.026,"#222822",.1+s*.192,.328,-.16);
      steel.box(.034,.027,.028,"#d6d1b9",.1+s*.192,.337,-.168);
      steel.rod(V(.1+s*.321,.27,.05),V(.1+s*.321,.141,-.19),.012,"#b8c5bd");
    }
    steel.rod(V(-.221,.141,-.19),V(.421,.141,-.19),.012,"#b8c5bd");
    K.rod(V(-.025,.141,-.19),V(.225,.141,-.19),.022,"#363735");
    const on = (x, y, z, out) => out.set(x, y, z).applyMatrix4(K.at); on(0.36, ty + 0.1, 0, this.marks.logbook); on(-0.36, ty + 0.32, 0, this.marks.settings); const lampAt = on(0.66, ty + 0.14, 0.14, V(0, 0, 0));
    K.add(new THREE.CylinderGeometry(0.055, 0.065, 0.05, 10), "#3b4a3c", 0.66, ty + 0.04, 0.14).add(new THREE.CylinderGeometry(0.02, 0.055, 0.05, 10), "#3b4a3c", 0.66, ty + 0.235, 0.14);
    for(const s of [-1,1]){
      steel.rod(V(.66+s*.058,.83,.14),V(.66+s*.058,1.022,.14),.006,"#4b4936");
      steel.rod(V(.66+s*.058,1.022,.14),V(.66,1.116,.14),.005,"#ada47d");
    }
    for(const y of [.847,.985,1.025])steel.rod(V(.66,y,.14),V(.66,y+.009,.14),.06,"#4f5742",14);
    bulbs.add(new THREE.SphereGeometry(.032,10,7).scale(1,1.75,1),"#ffe2a5",.66,.922,.14);
    const [fx, fz] = FIRE; K.at.makeTranslation(fx,0,fz);
    for(let i=0;i<13;i++){
      const a=i*2*PI/13, size=.111+r()*.039;
      const stone=new THREE.IcosahedronGeometry(size,1),p=stone.attributes.position;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j),k=1+.093*Math.sin(49*x+24*y+37*z+i);
        p.setXYZ(j,x*k,y*k*(.63+.14*Math.sin(i)),z*k*.94);
      }
      const offset=K.c.length;
      K.add(stone,["#807c72","#a09483","#746e65","#95867a"][i%4],Math.cos(a)*.5,size*.52,Math.sin(a)*.5,.28*r(),-a,.2*r());
      for(let j=offset;j<K.c.length;j+=3){
        const soot=clamp((Math.hypot(K.p[j]-fx,K.p[j+2]-fz)-.38)*5,.13,1)*(.8+.22*r());
        for(let l=0;l<3;l++)K.c[j+l]*=soot;
      }
    }
    K.add(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 14), "#26211d", 0, 0.012, 0);
    const hot = new Bits(); hot.at.copy(K.at);
    const lit = this.light !== "trail";
    for (let i = 0; i < 76; i++) {
      const a = r()*PI*2, d = Math.sqrt(r())*.38, size = .024 + .048*r();
      const ember = lit && r() > .26;
      (ember ? hot : K).add(new THREE.IcosahedronGeometry(size).scale(1,.62,1.2),
        ember ? ["#ffae32","#ec3909","#a81b04","#ff6411"][i%4] : "#443c36",
        Math.cos(a)*d, .049+r()*.028, Math.sin(a)*d, r(), r(), r());
    }
    for (let i=0;i<6;i++) {
      const a=i*PI/3+.18, p=V(.38*Math.cos(a),.102,.38*Math.sin(a)),
        q=V(-.12*Math.cos(a),.23+.13*r(),-.12*Math.sin(a));
      K.rod(p,q,.061,i%2?"#251b17":"#362620",9);
      for(let j=0;j<7;j++){
        const b=a+j*PI*2/7, offset=V(Math.cos(b)*.054,.045*Math.cos(b-a),Math.sin(b)*.054);
        const spark=lit && j%3===1;
        (spark?hot:K).rod(p.clone().lerp(q,.12+r()*.37).add(offset),q.clone().add(offset),
          spark?.006:.012,spark?"#ff6016":j%2?"#171414":"#67554b",4);
      }
    }
    if(lit) G.add(hot.mesh(mat(new THREE.MeshBasicMaterial({vertexColors:true}))));
    for (const [a, d, c] of [[0.25, 1.55, "#a4492a"], [1.35, 1.6, "#2f5d62"]]) { const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d; K.at.makeRotationY(Math.atan2(fx - x, fz - z)).setPosition(x, 0, z);
      place();
      const seat=(u,v)=>V(.54*u-.27,.444-.063*Math.sin(PI*u)*(.68+.32*Math.sin(PI*v))+.008*Math.sin(24*u)*Math.sin(PI*v),-.214+.475*v);
      const back=(u,v)=>V(.54*u-.27,.433+.54*v-.037*Math.sin(PI*u),-.207-.132*v-Math.sin(PI*u)*(.069+.009*Math.sin(18*v)));
      for(const surface of [seat,back]){
        panel(fabric,24,12,surface,(u,v)=>shade(c,(u<.06||u>.94||v===0||v===1?.66:1.34)*(.94+.06*Math.cos(32*u+v*5))));
        for(const t of [0,1]){
          hem(u=>surface(u,t),12,.007,"#cfb68a");
          hem(v=>surface(t,v),8,.009,c);
        }
      }
      for(const s of [-1,1]){
        const x=.27*s;
        steel.rod(V(x,.012,.263),V(x,.45,-.21),.016,"#404749")
          .rod(V(x,.45,-.21),V(x,.988,-.343),.015,"#404749")
          .rod(V(x+s*.022,.012,-.26),V(x+s*.022,.452,.255),.015,"#50595b")
          .rod(V(x,.25,-.008),V(x,.62,.213),.013,"#444d4e")
          .rod(V(x,.62,.213),V(x,.62,-.26),.012,"#444d4e");
        K.box(.068,.026,.456,"#47372a",x,.638,-.008);
        for(const z of [-.26,.26])K.box(.063,.032,.06,"#242425",x+s*.01,.017,z);
        for(const [y,z] of [[.24,.004],[.625,-.25],[.44,.245]])steel.rod(V(x,y,z),V(x+s*.043,y,z),.017,"#c6c4b7");
      }
      for(const z of [-.206,.252])steel.rod(V(-.29,.418,z),V(.29,.418,z),.014,"#484949");
    }
    K.at.makeTranslation(fx-.95,0,fz+.95);
    for(let i=0;i<6;i++){
      const y=.067+Math.floor(i/3)*.116,z=i%3*.14,start=-.31+.047*r(),end=.27+.064*r();
      K.rod(V(start,y,z),V(end,y,z),.071,"#573824",9);
      for(const x of [start,end]){
        const sign=Math.sign(x);
        K.rod(V(x,y,z),V(x+.004*sign,y,z),.06,"#d9ad70",9);
        K.rod(V(x+.004*sign,y+.007,z),V(x+.006*sign,y+.007,z),.035,"#bd8e52",8);
        K.rod(V(x+.007*sign,y,z),V(x+.007*sign,y+.05,z+.022),.003,"#583920",4);
      }
      K.box(end-start,.018,.092,"#bf9157",(start+end)/2,y+.052,z,0,0,0);
      for(let j=0;j<8;j++){
        const a=j*.785,dy=.065*Math.cos(a),dz=.065*Math.sin(a);
        if(dy<.05)K.rod(V(start+.03*r(),y+dy,z+dz),V(end-.04*r(),y+dy,z+dz),.009,j%2?"#362519":"#745135",4);
      }
    }
    const [tx,tz]=TENT, base=this.ground(tx,tz);
    K.at.makeRotationY(.42).setPosition(tx,base,tz);place();
    const fly=this.dark?bulbs:fabric;
    for(const s of [-1,1]){
      const roof=(u,v)=>{
        const fold=Math.sin(v*PI),sag=Math.sin(PI*u);
        return V(s*(1.35*v-.072*fold*sag),1.55*(1-v)-.095*sag*(1-v)-.059*fold+.024*Math.cos(37*u+v*3)*fold,
          (u*2-1)*(1.04+.26*v));
      };
      panel(fly,40,20,roof,(u,v)=>{
        const warmth=Math.exp(-10*((u-.36)**2+(v-.56)**2));
        const k=(v>.91?.43:1)*(.91+.07*Math.cos(37*u+v*3)+.045*Math.cos(12*u));
        return this.dark?new THREE.Color("#503525").lerp(new THREE.Color("#ffad4b"),warmth).multiplyScalar(k):shade("#dfb471",k);
      });
      for(const u of [0,.25,.5,.75,1])hem(v=>roof(u,v),16,.009,"#80613e");
      for(const v of [0,.91,1])hem(u=>roof(u,v),32,.012,"#67482d");
      const front=(u,v)=>V(s*v*(.425+u*.925),1.55*(1-v),-1.04-.26*v+.036*Math.sin(PI*u)*Math.sin(PI*v));
      panel(fly,12,14,front,(u,v)=>shade(this.dark?"#ef9645":"#d2a35b",(.96-.43*u)*(.96+.04*Math.cos(21*u+v))));
      hem(v=>front(0,v),12,.036,"#986439");
      for(const v of [.24,.58,.88]) K.rod(front(0,v-.018),front(0,v+.018),.043,"#513624");
      for(const e of [-1,1]){
        const peg=V(s*1.9,0,e*2.1);
        K.rod(V(0,1.54,e*1.04),peg,.006,"#ead7ad",4);
        steel.rod(peg,V(s*1.94,.107,e*2.13),.013,"#979182");
      }
    }
    K.flat([[-1.35,0,1.3],[0,1.55,1.04],[1.35,0,1.3]],"#966a3c")
      .box(2.63,.046,2.58,"#372c21",0,.022,0).box(.67,.097,1.78,"#656345",.08,.09,-.15);
    if(this.dark&&!this.lite){
      const inside=new THREE.PointLight("#ffae58",3.2,4,1.9);
      inside.position.set(tx,base+.58,tz-.6); G.add(inside);
    }
    for(const [batch,roughness,metalness] of [[steel,.31,.58],[fabric,.99,0],[enamel,.32,.06]]){
      const mesh=batch.mesh(mat(new THREE.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:THREE.DoubleSide})));
      mesh.castShadow=mesh.receiveShadow=!this.lite; G.add(mesh);
    }
    G.add(bulbs.mesh(mat(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))));
    // the garage up the road: the same rusty sheet iron and lit sign as the real one (js/workshop.js)
    const [gx, gz] = SHOP, gy = this.ground(gx, gz) - 0.05, face = Math.atan2(-gx, -gz) + 0.12, out = V(Math.sin(face), 0, Math.cos(face)); this.shopAt = V(gx, gy, gz); this.shopOut = out; K.at.makeRotationY(face).setPosition(gx, gy, gz);
    const W=5.2,H=4.3,D=4.4, bay=new Bits(), trim=new Bits();
    bay.at.copy(K.at);trim.at.copy(K.at);
    // Fold each length of iron into ridges. Stagger oxidation and runoff at the overlaps.
    const wall=(x,z,angle,length,bottom,top)=>{
      const saved=K.at.clone();
      K.at.multiply(new THREE.Matrix4().makeRotationY(angle).setPosition(x,0,z));
      const count=Math.ceil(length/.236),step=length/count;
      for(let i=0;i<count;i++){
        const x0=i*step, base=shade(["#5c3a2a","#66402e","#553528","#58392c"][Math.floor(i/4)%4],.84+r()*.28);
        const bends=[[0,0],[.25,.053],[.47,.053],[.68,0],[1,0]];
        for(let j=0;j<4;j++){
          const [a,u]=bends[j],[b,v]=bends[j+1],left=x0+a*step,right=x0+b*step;
          const A=[left,bottom,u],B=[right,bottom,v],C=[right,top,v],F=[left,top,u];
          K.flat([A,B,C,A,C,F],base);
        }
        for(let j=0;j<3;j++){
          const u=x0+step*(.27+.165*r()),h=(top-bottom)*(.04+.26*r()),y=j===0?bottom:top;
          K.flat([[u-.014,y,.056],[u+.011,y,.056],[u,y+(j===0?h:-h),.056]],j===1?"#633b29":"#c16b34");
        }
        if(i%2===0)for(const y of [bottom+.14,top-.12])K.box(.025,.025,.014,"#533c31",x0+.36*step,y,.056);
      }
      K.at.copy(saved);
    };
    // Follow the workshop's street face, keeping the camp doorway on the
    // original camera target. Fold the metal in depth and bake the lamp spill.
    const roof=5.65,opening=2.26;
    wall(W,D,PI/2,D*2,0,roof);wall(-W,-D,-PI/2,D*2,0,roof);
    const facade=this._t(drawn(1024,560,(c,w,h)=>{
      const R=seeded(1009),sx=w/(2*W),sy=h/roof;
      c.fillStyle=this.dark?"#362b29":"#684532";c.fillRect(0,0,w,h);
      for(let i=0;i<64;i++){
        const x=i*16,g=c.createLinearGradient(x,0,x+16,0);
        g.addColorStop(0,"#170e0b99");g.addColorStop(.22,"#ffddb136");
        g.addColorStop(.48,"#fff6df06");g.addColorStop(1,"#251d194d");
        c.fillStyle=g;c.fillRect(x,0,16,h);
        for(const y of [42,220,461]){
          c.fillStyle="#191612";c.fillRect(x+4,y,2.8,3);
          c.fillStyle="#c7b299";c.fillRect(x+4,y,1.6,1);
          const leak=c.createLinearGradient(0,y,0,y+R()*98+4);
          leak.addColorStop(0,"#26120ca3");leak.addColorStop(1,"#6a2c1100");
          c.fillStyle=leak;c.fillRect(x+3,y+3,2+6*R(),105);
        }
      }
      for(let i=0;i<18000;i++){
        c.fillStyle=R()<.5?"#230d0026":"#e6a16a24";
        c.fillRect(R()*w,R()*h,1+R()*2,1+R()*3);
      }
      c.fillStyle="#232320";c.fillRect(0,h-56,w,56);
      c.fillStyle="#be8739";c.fillRect(0,h-62,w,6);
      const shade=c.createLinearGradient(0,0,0,h);
      for(const [y,color] of [[0,"#0b0b0de0"],[.18,"#160e0800"],[.74,"#1c100800"],[1,"#120b07cc"]])shade.addColorStop(y,color);
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.globalCompositeOperation="lighter";
      for(const x of [-3.72,0,3.72]){
        const px=w/2+x*sx,py=h-(x?3.5:4.93)*sy;
        const g=c.createRadialGradient(px,py,0,px,py,x?186:235);
        g.addColorStop(0,this.dark?"#ffad50b0":"#ffd3945c");
        g.addColorStop(.45,this.dark?"#fb983945":"#ffcb741f");g.addColorStop(1,"#ff9f3900");
        c.fillStyle=g;c.fillRect(0,0,w,h);
      }
    }));
    const front=new THREE.PlaneGeometry(W*2,roof,128,1);
    const fp=front.attributes.position,ids=[];
    for(let i=0;i<fp.count;i++){
      const j=i%129,x=fp.getX(i);
      fp.setZ(i,j%2?.012:.046);
      if(i>=129&&Math.abs(x)<opening+.02)fp.setY(i,3.83-roof/2);
      if(i<128)ids.push(i,i+129,i+1,i+129,i+130,i+1);
      front.attributes.uv.setY(i,fp.getY(i)/roof+.5);
    }
    front.setIndex(ids);
    const siding=new THREE.Mesh(front,mat(new THREE.MeshBasicMaterial({map:facade})));
    siding.position.set(0,roof/2,D);
    K.box(W*2,roof,.15,"#3e3028",0,roof/2,-D).box(W*2,.55,D*2+.56,"#5e5953",0,-.235,0);
    K.box(11.1,.14,9.64,"#373637",0,roof+.08,0)
      .box(11.14,.18,.19,"#242629",0,roof+.02,D+.44);
    trim.rod(V(-5.5,roof-.11,D+.49),V(5.5,roof-.11,D+.49),.082,"#86817a",10);
    for(let i=-18;i<=18;i++) K.box(.058,.06,9.62,"#514f4a",i*.30,roof+.168,0);
    for(const s of [-1,1]){
      const x=s*3.72;
      K.box(.175,3.88,.36,"#2b2d30",s*opening,1.94,D+.035)
       .box(.12,roof,.19,"#342e28",s*W,roof/2,D);
      trim.rod(V(s*2.58,.07,D+.58),V(s*2.58,1.1,D+.58),.089,"#eea12a",12)
        .rod(V(s*2.58,.76,D+.58),V(s*2.58,.91,D+.58),.092,"#1f2121",12)
        .rod(V(s*5.02,.18,D+.22),V(s*5.02,roof-.12,D+.22),.066,"#8a8075")
        .rod(V(s*5.02,.18,D+.22),V(s*5.02,.09,D+.54),.065,"#817870");
      for(const y of [.46,2.14,4.08,5.44])trim.box(.19,.06,.26,"#79746a",s*5.02,y,D+.17);
      K.box(2.16,1.35,.14,"#242221",x,2.51,D+.1);
      trim.box(2.27,.074,.27,"#8e8678",x,1.83,D+.17);
      K.box(2.25,.08,.28,"#262321",x,3.2,D+.17);
      for(let j=0;j<4;j++)for(let k=0;k<2;k++){
        const cx=x+(j-1.5)*.503;
        bay.box(.46,.544,.032,k?["#e6b469","#ffe3a6","#ffda8a","#d29a58"][j]:"#b17a42",cx,2.22+k*.59,D+.182);
        if(!k)for(let t=0;t<3;t++){
          const h=.11+r()*.29;
          bay.box(.08+r()*.066,h,.021,"#513825",cx-.15+.15*t,1.95+h*.5,D+.204);
        }
      }
      bay.box(1.12,.042,.018,"#fff7d3",x-.24,2.9,D+.213);
    }
    K.box(4.67,.18,.37,"#272727",0,3.86,D+.03).box(5.04,1.34,.17,"#30241b",0,4.74,D+.12);
    for(let i=0;i<6;i++)K.box(4.36,.071,.13,"#7a7369",0,3.71+i*.086,D-.12);
    // Pour the apron down to the real grade. Oil, seams and the twin scuffs
    // continue out of the bay instead of ending in a bright floating step.
    const at=K.at.clone(),concrete=new Bits();concrete.at.copy(at);
    const slab=(u,v)=>{
      const x=(u-.5)*10.6,z=D+v*3.6,q=V(x,0,z).applyMatrix4(at);
      const ground=this.ground(q.x,q.z)-gy;
      return V(x,Math.max(ground+.034,.09+smooth(v)*(ground-.056)),z);
    };
    panel(concrete,44,10,slab,(u,v)=>{
      const x=(u-.5)*10.6, rut=Math.exp(-(((Math.abs(x)-.85)/.31)**2));
      const spill=Math.exp(-x*x*.16-v*v*1.81);
      const k=(this.dark?.13:.65)+spill*(this.dark?.83:.29)-.18*rut+.07*r();
      return shade(this.dark?"#d2aa74":"#a69b8c",Math.max(.035,k));
    });
    for(const u of [.25,.5,.75])hem(v=>slab(u,v),8,.012,"#44382e",bay);
    // Baked shop illumination stays visible from outside and doesn't add scene lights.
    bay.box(10.28,.045,8.83,"#665646",0,.065,0)
      .box(10.35,4.28,.08,"#76604a",0,2.14,-4.29)
      .box(10.35,4.28,.08,"#392f29",0,2.14,-4.39)
      .box(10.27,.085,8.66,"#302a27",0,4.19,0);
    panel(concrete,22,18,(u,v)=>V((u-.5)*10.27,.09,(v-.5)*8.8),(u,v)=>{
      const x=(u-.5)*10,z=(v-.5)*8.8;
      const pool=Math.exp(-.21*x*x)*(.56+.36*Math.cos(2.2*z));
      return shade("#c39b68",.21+pool*.63+.044*r());
    });
    // One top-down texture spans the workshop and apron. Keep the shadows
    // attached to the slab as it bends down to meet the track.
    const slabMap=this._t(drawn(768,896,(c,w,h)=>{
      const R=seeded(234);
      c.fillStyle="#f6f3ed";c.fillRect(0,0,w,h);
      for(let i=0;i<55000;i++){
        c.fillStyle=i%2?"#482e1c26":"#83644e1d";
        c.fillRect(R()*w,R()*h,R()*2+.6,R()*2+.5);
      }
      c.scale(w/10.6,h/12.4);c.translate(5.3,4.4);
      const pool=(x,z,a,b,strength)=>{
        c.save();c.translate(x,z);c.scale(a,b);
        const g=c.createRadialGradient(0,0,0,0,0,1);
        g.addColorStop(0,"rgba(26,18,14,"+strength+")");g.addColorStop(1,"rgba(30,22,16,0)");
        c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
      };
      for(const s of [-1,1]){
        pool(s*3.72,4.45,2.6,.78,.98);
        pool(s*3.31,5.25,1.24,.63,.94);
        pool(s*2.54,5,.34,.32,.92);
        pool(s*1.4,.42,1.1,.96,.88);
        pool(s*1.84,-3.27,1.8,1.2,.92);
        for(let i=0;i<160;i++){
          const x=(.84+.39*(R()-.5))*s;
          c.strokeStyle="rgba(35,25,21,"+(.02+R()*.19)+")";c.lineWidth=.005+R()*.028;
          const z=R()*10-2;c.beginPath();c.moveTo(x,z);c.lineTo(x+.035,z+.4+R()*2);c.stroke();
        }
        for(let i=0;i<71;i++){
          const z=i*.14-2,x=s*(.84+.05*Math.sin(z));
          c.fillStyle="rgba(44,30,19,"+(.04+.16*R())+")";c.fillRect(x-.13,z,.26,.057);
        }
      }
      for(let i=0;i<56;i++){
        const x=R()*9-4.5,z=R()*11-3.7;
        pool(x,z,.06+R()*.45,.08+R()*.36,.08+.37*R());
      }
      for(let i=0;i<3400;i++){
        const z=8-R()**3*.91;
        c.fillStyle=R()<.45?"#78452957":"#c998616e";
        c.fillRect(R()*10.6-5.3,z,.012+.07*R(),.016+.054*R());
      }
    }));
    const slabMesh=concrete.mesh(mat(new THREE.MeshBasicMaterial({map:slabMap,vertexColors:true,side:THREE.DoubleSide})));
    const inv=at.clone().invert(),slabUV=[];
    for(let i=0;i<concrete.p.length;i+=3){
      const q=V().fromArray(concrete.p,i).applyMatrix4(inv);
      slabUV.push(.5+q.x/10.6,1-(q.z+4.4)/12.4);
    }
    slabMesh.geometry.setAttribute("uv",new THREE.Float32BufferAttribute(slabUV,2));
    G.add(slabMesh);
    bay.box(10.3,1.36,.06,"#343638",0,.74,-4.21).box(10.3,.094,.067,"#d59732",0,1.47,-4.21);
    for(let j=0;j<9;j++){
      bay.box(10.3,.019,.032,"#504b43",0,1.57+j*.3,-4.228);
      for(let i=-7;i<=7;i++)bay.box(.017,.3,.032,"#514c45",i*.67+(j%2)*.335,1.72+j*.3,-4.228);
    }
    for(const s of [-1,1]){
      bay.box(.046,.006,6.6,"#ba8836",s*1.83,.096,.31);
      bay.box(.72,.85,.63,"#2b4858",s*2.44,.54,-1.69);
      for(let j=0;j<5;j++)bay.box(.64,.026,.04,"#a9a397",s*2.44,.27+.14*j,-1.36);
    }
    bay.box(4.22,.01,.23,"#242321",0,.099,3.43);
    for(let i=-24;i<=24;i++)bay.box(.019,.014,.22,"#67605a",i*.084,.106,3.43);
    for(const z of [-3,-.5,2.3]){
      bay.box(10,.21,.12,"#3f362e",0,3.94,z);
      for(const s of [-1,1])bay.rod(V(s*1.24,3.9,z),V(s*1.24,3.45,z),.014,"#272521");
      bay.box(2.8,.1,.35,"#b3a089",0,3.43,z).box(2.68,.055,.28,"#fff2c9",0,3.36,z);
    }
    for(const s of [-1,1]){
      const x=s*1.41;
      bay.box(.54,.095,.69,"#282622",x,.135,.42).box(.29,2.96,.36,"#c6751e",x,1.62,.42)
        .box(.18,2.88,.07,"#ffba42",x,1.61,.63).box(.11,2.71,.052,"#483426",x,1.65,.675)
        .box(.38,.6,.5,"#77532b",x,.57,.42).box(.28,.35,.21,"#353b3a",x,1.51,.76);
      for(const z of [-.59,1.51]){
        const end=V(s*.74,.29,z);
        bay.rod(V(x,.29,.42),end,.092,"#eb9c24").rod(end,V(end.x,.43,z),.061,"#302d26");
        bay.box(.26,.064,.26,"#292927",end.x,.45,z);
      }
      bay.box(.38,.13,.41,"#463522",x,3.08,.42);
      for(let i=0;i<4;i++) bay.box(.16,.047,.02,"#261f1c",x,.19+.1*i,.69,0,0,.34);
    }
    bay.box(3,.16,.34,"#a66725",0,3.04,.42).box(2.4,.04,.16,"#fff4ce",0,2.935,.46);
    bay.box(4.75,.14,.88,"#ae7742",0,1.04,-3.72)
      .box(4.68,1.54,.14,"#352e27",0,2.02,-4.078)
      .box(4.9,.115,.43,"#a28d72",0,2.9,-3.98)
      .box(4.42,.062,.19,"#ffdd91",0,2.8,-3.84);
    for(let i=-9;i<=5;i++){
      const x=i*.228,y=2.47-r()*.15,len=.28+.24*(1+Math.cos(i*.53));
      bay.rod(V(x,y,-3.94),V(x,y-len,-3.94),.029,i%3?"#b5a88f":"#d86b38",6);
      if(i%3===0)bay.rod(V(x,y-len,-3.94),V(x,y-len+.19,-3.94),.043,"#9d3024",6);
      else for(const s of [-1,1])bay.rod(V(x,y-len,-3.94),V(x+.051*s,y-len-.072,-3.94),.019,"#b9b1a2",5);
      if(i%3)bay.add(new THREE.TorusGeometry(.072,.019,4,9),"#ddd4b9",x,y,-3.94);
      else bay.box(.19,.086,.086,"#948876",x,y,-3.94);
    }
    for(let j=0;j<4;j++){
      bay.box(.8,.025,.046,"#867963",1.8,1.38+j*.31,-3.953);
      for(let i=0;i<5;i++)bay.box(.105,.125,.072,i%2?"#97452c":"#6e7c79",1.5+.15*i,1.47+j*.31,-3.95);
    }
    for(const x of [-1.78,1.78]){
      bay.box(1.11,.87,.72,"#922e20",x,.54,-3.65);
      for(let j=0;j<5;j++)bay.box(.99,.035,.07,"#c6bfa6",x,.28+.144*j,-3.27);
    }
    for(let i=0;i<8;i++)bay.box(.11,.15+r()*.19,.13,i%2?"#b24226":"#b6aba1",r()*3.8-1.9,1.21,-3.65);
    for(const x of [-3.5, -2.86]){
      trim.rod(V(x,.05,D+.92),V(x,.96,D+.92),.308,x===-3.5?"#315470":"#94372a",20);
      for(const y of [.08,.32,.68,.96])trim.rod(V(x,y,D+.92),V(x,y+.03,D+.92),.323,"#4e4c46",20);
      trim.rod(V(x+.15,.99,D+.92),V(x+.15,1.02,D+.92),.044,"#272522");
    }
    for(let i=0;i<4;i++){
      const y=.19+i*.267,x=3.6+.044*Math.sin(i);
      K.add(new THREE.TorusGeometry(.326,.131,6,20),"#212020",x,y,D+1,PI/2);
      for(let j=0;j<18;j++){
        const a=j*PI/9;
        K.box(.088,.16,.036,"#262626",x+.438*Math.sin(a),y,D+1+.438*Math.cos(a),0,a);
      }
    }
    for(const x of [0,-3.72,3.72]){
      const y=x?3.73:5.79;
      hem(t=>V(x,y+.28*Math.sin(PI*t)-.13*t,D+.1+.66*t),9,.028,"#282820",trim);
      trim.add(new THREE.CylinderGeometry(.067,.24,.17,12),"#385344",x,y-.19,D+.76);
      bay.rod(V(x,y-.31,D+.76),V(x,y-.27,D+.76),.16,"#ffe1a0",10);
    }
    // A spare propped against the stack and a timber perch by the drums.
    K.add(new THREE.TorusGeometry(.323,.124,7,22),"#252526",4.29,.51,D+.53,0,-.22);
    trim.rod(V(4.29,.51,D+.47),V(4.27,.51,D+.62),.229,"#88837a",16);
    for(let i=0;i<5;i++){
      const a=2*PI*i/5;
      K.box(.058,.136,.026,"#2f2d2d",4.27+.115*Math.sin(a),.51+.115*Math.cos(a),D+.63,0,0,-a);
    }
    K.box(1.22,.07,.39,"#845d3c",-4.21,.53,D+.53);
    for(const x of [-4.69,-3.73])K.box(.087,.47,.31,"#44352b",x,.296,D+.53);
    G.add(bay.mesh(mat(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))));
    G.add(trim.mesh(mat(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.46}))));
    this.marks.garage.set(0, H + 1.7, D).applyMatrix4(K.at); this.door = V(0, 1.7, D).applyMatrix4(K.at);
    const board=new THREE.Mesh(new THREE.PlaneGeometry(4.94,1.24),mat(new THREE.MeshBasicMaterial({
      map:this._t(drawn(768,192,(c,w,h)=>{
        c.fillStyle="#201a13";c.fillRect(0,0,w,h);
        c.strokeStyle="#dd9e3c";c.lineWidth=7;c.strokeRect(10,10,w-20,h-20);
        c.textAlign="center";c.textBaseline="middle";
        c.shadowColor="#f4a439";c.shadowBlur=17;c.fillStyle="#ffd791";
        c.font="700 111px 'Barlow Condensed',sans-serif";c.fillText("RIG HERO",w/2,70,w*.84);
        c.shadowBlur=0;c.fillStyle="#ffebc9";c.font="600 45px 'Barlow Condensed',sans-serif";
        c.fillText("O F F - R O A D   G A R A G E",w/2,149,w*.83);
      }))
    })));
    board.position.set(0,4.74,D+.213);
    const shop=new THREE.Group();shop.applyMatrix4(K.at);shop.add(siding,board);G.add(shop);
    if(!this.dark)board.material.color.setScalar(.88);
    K.at.identity();
    const body = K.mesh(mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.45, side: THREE.DoubleSide }))); body.castShadow = !this.lite; body.receiveShadow = !this.lite; body.frustumCulled = false; G.add(body);
    // the road to it: two worn tracks over the ground, whatever that is
    const line = this.road = new THREE.CatmullRomCurve3([this.door.clone().addScaledVector(out, 0.5).setY(0), this.door.clone().addScaledVector(out, 9).setY(0), V(PARK[0] - 1.2, 0, PARK[1] + 9), V(PARK[0], 0, PARK[1] + 1), V(PARK[0] + 1.1, 0, PARK[1] - 4), V(-3.4, 0, -12)]), n = 120, pos = [], uv = [], idx = [];
    if(!this._groundFinish(mat,images[3],dry)){
    for (let i = 0; i <= n; i++) { const p = line.getPointAt(i / n), t = line.getTangentAt(i / n); for (const s of [-1, 1]) { const x = p.x + t.z * s * 1.9, z = p.z - t.x * s * 1.9; pos.push(x, this.ground(x, z) + 0.012, z); uv.push(s * 0.5 + 0.5, i / n * 9); } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    const ruts=this._t(drawn(384,512,(c,w,h)=>{
      const R=seeded(5), im=c.createImageData(w,h);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        const a=2*PI*y/h, u=x/w-.5, drift=.013*Math.sin(2*a)+.006*Math.sin(7*a);
        const d=Math.abs(Math.abs(u+drift)-.217), o=4*(x+y*w);
        const grit=R(), edge=d+.024*(grit-.5)+.009*Math.sin(13*a);
        const rut=1-smooth(clamp((edge-.056)/.086,0,1)), ridge=Math.exp(-(((edge-.091)/.019)**2));
        const tread=Math.cos(a*30+Math.abs(d)*67)>.34&&d<.052;
        const v=(dry?127:134)+48*(grit-.5)+8*Math.sin(x*.64+3*Math.sin(a))+ridge*29-(tread?29:0);
        im.data[o]=v*1.12; im.data[o+1]=v*(dry?.78:.88); im.data[o+2]=v*.61;
        im.data[o+3]=255*(.14+.75*rut)*(.81+.19*R())*clamp((.49-Math.abs(u))*8,0,1);
      }
      c.putImageData(im,0,0);
    })); ruts.wrapT=THREE.RepeatWrapping;
    const way = new THREE.Mesh(rg, mat(new THREE.MeshStandardMaterial({ map: ruts, transparent: true, depthWrite: false, roughness: 1, envMapIntensity: 0.2, side: THREE.DoubleSide, color: dry ? "#ffffff" : "#d8c8b0" }))); way.receiveShadow = !this.lite; G.add(way);
    way.renderOrder=-5;
    }
    this._contacts(G,mat,rig,T,turn,dry);
    this._clearing(line);
    this.oldTrees=[];
    // The trailhead's fence would run through the tent.
    for(const o of this.place.land?.children||[])if(o.name==="fence"){this.oldTrees.push([o,o.visible]);o.visible=false;}
    // The trailhead's own lane stops short in the open: a tall or a long rig sets the camera back far enough to see its end. The camp's floor has the road.
    if(this.campFloor)for(const o of this.place.land.children)if(o.isMesh&&!o.isInstancedMesh&&o.material.transparent&&o.geometry.attributes.color?.itemSize===4){this.oldTrees.push([o,o.visible]);o.visible=false;}
    this._vista(G,mat,images,dry);
    if (this.light !== "trail") this._fire(G, mat, lampAt); if (this.dark) this._stars(G, mat);
    this.reading = new THREE.PointLight("#ffe2b0", 0, 5, 1.4); G.add(this.reading); if (this.dark) this.reading.intensity = 1.6;
    this.marks.friends.set(this.park[0], 2.35, this.park[1]); this._watcher(G);
  }
  // Something stands in the dark trees: behind the tent, or, on an upright screen where the tent is out of the picture, between the garage and
  // whoever is parked beside you (Hunted, js/hunted.js). By night its eyes show; they shut now and then.
  _watcher(G) {
    if (this.dark) {
      const c = document.createElement("canvas"); c.width = c.height = 32; const q = c.getContext("2d"), g = q.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#fff"); g.addColorStop(0.28, "rgba(255,190,70,.95)"); g.addColorStop(1, "rgba(255,110,10,0)"); q.fillStyle = g; q.fillRect(0, 0, 32, 32);
      this.eyeM = this._t(new THREE.SpriteMaterial({ map: this._t(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false })); this.eyes = new THREE.Group(); G.add(this.eyes); for (const s of [-1, 1]) { const e = new THREE.Sprite(this.eyeM); e.position.x = s * 0.27; e.scale.set(0.34, 0.26, 1); e.renderOrder = 9; this.eyes.add(e); }
    }
    this.watched = null; this._watch(false);
  }
  _watch(tall) {
    if (this.watched === tall) return; this.watched = tall; const ax = Math.sin(YAW), az = -Math.cos(YAW); let x, z, up = 3.1, k = 1; if (tall) { x = -ax * 20 + az * 3.4; z = -az * 20 - ax * 3.4; up = 2.7; k = 1.35; } else { const a = ax * 9, b = az * 9, dx = TENT[0] - a, dz = TENT[1] - b, L = Math.hypot(dx, dz); x = TENT[0] + dx / L * 11; z = TENT[1] + dz / L * 11; }
    const y = this.ground(x, z) + up; this.marks.hunted.set(x, y + 0.8 * k, z); if (this.eyes) { this.eyes.position.set(x, y, z); this.eyes.rotation.y = -YAW; this.eyes.scale.setScalar(k); }
  }
  _groundFinish(mat,soil,dry){
    // Reuse the trailhead's surface so shadows, wheels and the grade all line up.
    const floor=this.place.land?.children.find(o=>o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.uv&&o.material.map);
    if(!floor||!soil)return false;
    const tile=this._t(new THREE.Texture(soil));
    tile.wrapS=tile.wrapT=THREE.MirroredRepeatWrapping;
    tile.colorSpace=THREE.SRGBColorSpace;tile.anisotropy=4;tile.needsUpdate=true;
    // Paint a non-repeating mask in metres. Red is exposed dirt, green is
    // compressed soil and blue is loose gravel pushed out of the two ruts.
    const path=this._t(drawn(1024,1024,(c,w)=>{
      const rand=seeded(228);
      c.scale(w/56,w/56);c.translate(34,15);
      c.fillStyle="#000";c.fillRect(-34,-15,56,56);
      c.lineCap=c.lineJoin="round";
      const path=this.road.getSpacedPoints(420);
      const stroke=(offset,width,color,wander=0)=>{
        c.strokeStyle=color;c.lineWidth=width;c.beginPath();
        path.forEach((p,i)=>{
          const a=path[Math.max(0,i-1)],b=path[Math.min(i+1,path.length-1)];
          const dx=b.x-a.x,dz=b.z-a.z;
          const f=(offset+wander*(Math.sin(i*.05)+.43*Math.sin(.24*i)))/Math.hypot(dx,dz);
          c.lineTo(p.x+dz*f,p.z-dx*f);
        });c.stroke();
      };
      for(const [width,color] of [[4.6,"#350000"],[3.9,"#640000"],[3.2,"#920000"],[2.8,"#b40000"]])stroke(0,width,color,.11);
      for(const [x,z,w,d] of [[0,-1,6.8,6],[2.2,2.8,5.3,4.8],[-4.7,2.6,4.3,4.6],[2.6,7.6,3.1,3.3],[-13.5,32,7,8]]){
        c.save();c.translate(x,z);c.scale(w,d);
        const g=c.createRadialGradient(0,0,0,0,0,1.26);
        g.addColorStop(0,"#ff0000");g.addColorStop(.58,"#ff0000");g.addColorStop(1,"rgba(255,0,0,0)");
        c.fillStyle=g;c.fillRect(-1.3,-1.3,2.6,2.6);c.restore();
      }
      for(const s of [-1,1]){
        stroke(.84*s,.93,"#dc042e",.068);
        stroke(.84*s,.71,"#ff2155",.068);
        stroke(.84*s,.54,"#ff6600",.068);
        stroke(.84*s,.34,"#ff9700",.068);
        for(let i=1;i<path.length-1;i+=2){
          const p=path[i],dx=path[i+1].x-p.x,dz=path[i+1].z-p.z;
          c.save();c.translate(p.x,p.z);c.rotate(Math.atan2(-dx,dz));
          c.translate(.84*s+.068*(Math.sin(i*.05)+.43*Math.sin(.24*i)),0);
          c.fillStyle=rand()<.16?"#ff7300":"#ffe300";
          for(const side of [-1,1]){
            c.save();c.rotate(.34*side);c.fillRect(side*.095-.077,-.036,.154,.075);c.restore();
          }
          c.restore();
        }
      }
    }));
    path.colorSpace=THREE.NoColorSpace;path.flipY=false;
    // A small repeating field supplies broken edges, leaf litter and grass blades.
    const cover=this._t(drawn(512,512,(c,w)=>{
      const rand=seeded(880);
      c.fillStyle="#888888";c.fillRect(0,0,w,w);
      for(const size of [8,16,32,64,128]){
        const n=document.createElement("canvas");n.width=n.height=size;
        const ctx=n.getContext("2d"),im=ctx.createImageData(size,size);
        for(let i=0;i<im.data.length;i+=4){
          im.data[i]=im.data[i+1]=im.data[i+2]=rand()*255;im.data[i+3]=255;
        }
        ctx.putImageData(im,0,0);c.globalAlpha=size===8?1:.24;c.drawImage(n,0,0,w,w);
      }
      c.globalAlpha=.5;
      for(let i=0;i<1650;i++){
        const x=rand()*w,y=rand()*w;
        for(let j=0;j<7;j++){
          const X=x+rand()*14,Y=y+rand()*10;
          c.strokeStyle=j%2?"#dedede":"#151515";c.lineWidth=.6+rand()*1.2;
          c.beginPath();c.moveTo(X,Y);c.lineTo(X+rand()*10-4,Y+rand()*8-7);c.stroke();
        }
      }
    }));
    cover.colorSpace=THREE.NoColorSpace;cover.wrapS=cover.wrapT=THREE.MirroredRepeatWrapping;
    const m=mat(new THREE.MeshLambertMaterial({map:tile}));
    m.onBeforeCompile=shader=>{
      shader.uniforms.campPath={value:path};shader.uniforms.campCover={value:cover};
      shader.uniforms.arid={value:+dry};
      shader.vertexShader="varying vec2 lot;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n lot=position.xz;");
      shader.fragmentShader="varying vec2 lot; uniform sampler2D campPath,campCover; uniform float arid;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
        vec2 q=lot;
        float macro=texture2D(campCover,q*.018).r;
        float rough=texture2D(campCover,q*.093).r;
        float leaf=texture2D(campCover,q*.33).r;
        vec2 offset=vec2(rough-.5,leaf-.5);
        vec3 mask=texture2D(campPath,(q+vec2(34.,15.)+offset*.24)/56.).rgb;
        vec3 dirt=texture2D(map,q*.266+offset*.012).rgb;
        vec3 fines=texture2D(map,mat2(.46,.37,-.37,.46)*q).rgb;
        float grain=dot(fines,vec3(.3,.6,.1));
        float patchiness=.57*macro+.28*rough+.15*leaf;
        float cleared=smoothstep(.05,.89,mask.r+(rough-.5)*.92+(leaf-.5)*.55);
        float grass=(1.-cleared)*smoothstep(.22,.65,patchiness);
        vec3 loam=mix(dirt,fines,.24)*mix(vec3(.87,.91,.93),vec3(1.2,.83,.68),arid);
        loam*=.69+.45*macro+.30*rough;
        loam*=1.-.45*mask.g+.49*mask.b;
        vec3 turf=mix(vec3(.052,.067,.022),vec3(.27,.31,.089),smoothstep(.2,.73,leaf*.68+rough*.32));
        turf*=.53+grain*1.7+macro*.46;
        vec3 field=mix(turf,loam*vec3(.82,.92,.78),arid);
        diffuseColor.rgb=mix(loam,field,grass);
      `);
    };
    this.campFloor={floor,original:floor.material};floor.material=m;
    return true;
  }
  _vista(G,mat,images,dry){
    const [view,trees,scrub]=images;
    const high=/alpine|sierra|pine/.test(this.sets.biome);
    const gold=this.light==="golden",pink=/morning|dusk/.test(this.light);
    if(view){
      // Scenery sits beyond the lot. The lower edge sinks into the terrain and
      // the top continues into the sky, including when the player tilts up.
      const map=this._t(new THREE.Texture(view));
      map.wrapS=THREE.MirroredRepeatWrapping; map.needsUpdate=true;
      const geo=new THREE.CylinderGeometry(78,78,106,96,1,true);
      const u=geo.attributes.uv,p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const a=(.5-u.getX(i))*PI*2-YAW;
        p.setXYZ(i,78*Math.sin(a),u.getY(i)*106-18,78*Math.cos(a));
        u.setXY(i,(high?.378:.434)+(u.getX(i)-.5)*8,(p.getY(i)+6)/29);
      }
      const mesh=new THREE.Mesh(geo,mat(new THREE.ShaderMaterial({
        side:THREE.DoubleSide,uniforms:{picture:{value:map},night:{value:+this.dark},
          warmth:{value:gold?1:pink?.63:0},rose:{value:+pink}},
        vertexShader:`varying vec2 v;
          void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`uniform sampler2D picture;
          uniform float night,warmth,rose;
          varying vec2 v;
          void main(){
            vec3 c=texture2D(picture,v).rgb;
            float y=v.y;
            float sky=smoothstep(.57,.8,y)*smoothstep(.02,.18,c.b-c.r);
            float l=dot(c,vec3(.28,.58,.14));
            vec3 sun=c*mix(vec3(1.),vec3(1.08,.77,.56),warmth);
            sun+=warmth*sky*mix(vec3(.42,.18,.05),vec3(.37,.08,.2),rose)*(1.-smoothstep(.63,1.02,y));
            vec3 blue=mix(vec3(.045,.085,.16),vec3(.54,.67,.83),l*l);
            blue=mix(blue,mix(vec3(.21,.32,.48),vec3(.026,.057,.135),smoothstep(.57,1.05,y)),sky);
            vec3 col=mix(sun,blue,night);
            vec3 cap=mix(mix(vec3(.18,.47,.76),vec3(.18,.24,.42),warmth),vec3(.026,.057,.135),night);
            col=mix(col,cap,smoothstep(.94,1.15,y));
            gl_FragColor=vec4(col,1.);
          }`
      })));
      mesh.renderOrder=4;G.add(mesh);
    }
    if(!trees)return;
    const tex=this._t(new THREE.Texture(trees));tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;
    const p=[],uv=[],indices=[],rgb=[],r=seeded(315);
    // Each crown has its own outline in the atlas. Slice it into strips to
    // avoid picking up adjacent branches, then bow the crown towards the light.
    const outlines=[
      [[4,35,139],[160,13,142],[266,1,152],[496,1,152]],
      [[26,152,263],[151,152,263],[153,144,245],[209,144,240],[213,152,231],[273,152,229],[496,169,194]],
      [[145,247,381],[213,238,381],[270,229,381],[311,218,381],[338,220,381],[365,231,363],[392,248,350],[496,278,314]],
      [[350,372,499],[389,354,499],[409,329,499],[496,329,499]]
    ];
    // Lift the deep shadows with skylight and blend distant foliage into haze.
    const cutout=map=>{
      const m=mat(new THREE.MeshBasicMaterial({map,vertexColors:true,alphaTest:.39,side:THREE.DoubleSide}));
      if(this.dark){
        m.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
            float haze=smoothstep(16.,84.,gl_FragCoord.w>0.?1./gl_FragCoord.w:0.);
            outgoingLight=mix(outgoingLight,vec3(.012,.024,.049),.14+.62*haze);
            outgoingLight=mix(outgoingLight,vec3(.65,.86,1.32)*dot(outgoingLight,vec3(.27,.62,.11)),.55);
            #include <opaque_fragment>
          `);
        };
      }
      return m;
    };
    const centers=[78,181,293,428];
    const shadows=[],color=[];
    const foot=(x,z,w,d,opacity)=>{
      const emit=(a,f)=>{
        const X=x+w*f*Math.cos(a),Z=z+d*f*Math.sin(a);
        shadows.push(X,this.ground(X,Z)+.068,Z);
        color.push(.018,.012,.009,f===0?opacity:0);
      };
      for(let i=0;i<9;i++){
        emit(0,0);emit((i+1)*PI*2/9,1);emit(i*PI*2/9,1);
      }
    };
    const tree=(x,z,h,id)=>{
      if(Math.hypot(x,z)<31)foot(x,z,h*(dry?.8:.27),h*(dry?.54:.19),.78);
      const ground=this.ground(x,z)-.09, slices=outlines[id], size=h/(496-slices[0][0]);
      const angle=Math.atan2(x-8,z+12), mirror=r()>.5?1:-1;
      const base=this.dark?new THREE.Color("#accbff"):new THREE.Color(gold?"#ffd39b":pink?"#efb9ae":"#ffffff");
      const tint=base.multiplyScalar((.78+.34*r())*(this.dark?.68:1));
      if(id===2&&!gold){tint.r*=.68;if(this.dark)tint.g*=.45;}
      for(let layer=0;layer<(Math.hypot(x,z)>33?1:2);layer++){
        const a=angle+layer*1.48,cs=Math.cos(a),sn=Math.sin(a);
        for(let j=0;j<slices.length;j++){
          const [v,l,b]=slices[j],y=(496-v)*size;
          for(let k=0;k<=4;k++){
            const u=l+(b-l)*k/4,dx=(u-centers[id])*size*mirror,depth=Math.abs(dx)*.28;
            const off=p.length/3;
            p.push(x+dx*cs+depth*sn,ground+y,z-dx*sn+depth*cs);
            uv.push(u/500,1-v/500);
            const f=(.54+.57*y/h)*(layer?.81:1);
            rgb.push(tint.r*f,tint.g*f,tint.b*f);
            if(j&&k)indices.push(off-6,off-5,off,off-6,off,off-1);
          }
        }
      }
    };
    // Leave sight lines to the shop, the pull-in and the peaks between them.
    for(let i=0;i<48;i++){
      const a=r()*3.4-1.4,d=30+38*r(),x=-Math.sin(a)*d,z=Math.cos(a)*d;
      if(Math.hypot(x-SHOP[0],z-SHOP[1])<10||a>.32&&a<.78&&d<42)continue;
      const id=dry?3:r()<.24?2:i%2;
      tree(x,z,dry?1.1+2.5*r():(a>.35&&a<.81?2.8:5)+r()*5,id);
    }
    for(const [x,z,h,id] of [[-10,7,7.2,0],[-12,10,8.2,1],[-10.5,12,5.1,2],[-15,16,6.7,0],[-17,17,7.4,1],[-18,22,5.8,0],[-20,24,5,2],[6,12,7,0],[7,14,8.6,1],[4,13,4,2],[-4,23,5.8,0],[-2,24,7.2,1]]){
      tree(x,z,dry?h*.33:h,dry?3:id);
    }
    const rects=[[1,21,499,124],[1,139,499,253],[1,263,499,377],[1,384,499,491]];
    // The distant tree line follows the terrain, with gaps tapering down
    // into scrub. Keep the trunks away from the last bend before the shop.


    for(let i=0;i<95;i++){
      const a=.20+.86*r(),d=47+24*r(),x=-d*Math.sin(a),z=d*Math.cos(a);
      const h=dry?.85+r()*2.3:2.8+5*r()+2*Math.sin(23*a);
      tree(x,z,h,dry?3:r()<.78?0:1);
      if(i%3===0)foot(x,z,h*.65,h*.52,.6);
    }
    for(const [x,z,h] of [[-21,25,4.6],[-24,26,6.2],[-25,28,4],[-19,29,3.8],[-23,31,5.4],[-20,32,3.4],[-17,20,3]]){
      tree(x,z,dry?h*.32:h,dry?3:0);
    }
    if(scrub){
      const cover=this._t(new THREE.Texture(scrub));cover.colorSpace=THREE.SRGBColorSpace;cover.needsUpdate=true;
      const verts=[],coords=[],colors=[],faces=[];
      const road=this.road.getSpacedPoints(30);
      const patch=(x,z,width,rock)=>{
        const row=(dry?0:2)+(rock?0:1);
        const [left,top,right,bottom]=rects[row],h=width*(bottom-top)/(right-left);
        const angle=Math.atan2(x-8,z+12)+.7*(r()-.5),cs=Math.cos(angle),sn=Math.sin(angle);
        const bright=(.73+r()*.33)*(this.dark?.26:1);
        const tint=new THREE.Color(this.dark?"#bbd5ff":gold?"#ffcc96":pink?"#ffb8a3":"#fff8ed");
        const flip=r()<.5;
        for(let i=0;i<=4;i++){
          const u=i/4,dx=(u-.5)*width;
          const X=x+cs*dx,Z=z-sn*dx,y=this.ground(X,Z)-h*(.068+.11*Math.abs(2*u-1)+.033*Math.sin(11*x+4*i));
          for(const j of [0,1]){
            const k=verts.length/3;
            verts.push(X,y+j*h,Z);
            coords.push((left+(flip?1-u:u)*(right-left))/500,1-(j?top:bottom)/500);
            const f=bright*(j?1:.49);
            colors.push(tint.r*f,tint.g*f,tint.b*f);
            if(i&&j)faces.push(k-3,k-2,k,k-3,k,k-1);
          }
        }
        if(width>1.5)foot(x,z,width*.69,width*.38,.86);
      };
      for(let i=0;i<62;i++){
        const a=.19+.89*r(),d=40+r()*28;
        const x=-Math.sin(a)*d,z=Math.cos(a)*d;
        if(Math.hypot(x-SHOP[0],z-SHOP[1])>9)patch(x,z,5+r()*10,i%3!==0);
      }
      for(const [cx,cz,w] of [[-18,28,6],[-19,24,5],[-17,18,6],[-14,16,3.7],[-12,13,4],[-10,8,3],[-10,5,3.5],[-8.5,2,1.6],[-4,19,4],[1,12,4],[5,10,3.5],[7,5,3.6],[7,-1,2]]){
        patch(cx,cz,w,true);
        for(let i=0;i<13;i++){
          const x=cx+(r()-.5)*w*1.45,z=cz-(.18+.45*r())*w;
          if(road.some(q=>Math.hypot(x-q.x,z-q.z)<2.7))continue;
          patch(x,z,w*(.14+.44*r()),i%6===0);
        }
      }
      // Broken clumps follow the verge instead of a continuous hedge.
      for(let i=0;i<32;i++){
        const u=.08+r()*.49,q=this.road.getPointAt(u),t=this.road.getTangentAt(u);
        const offset=(r()<.5?-1:1)*(2.5+2.8*r());
        const x=q.x+t.z*offset,z=q.z-t.x*offset;
        if(Math.hypot(x-SHOP[0],z-SHOP[1])<6.8)continue;
        for(let j=0;j<3;j++)patch(x+r()-.5,z+r()-.5,.52+r()*1.48,false);
      }
      const geo=new THREE.BufferGeometry();
      for(const [key,data,n] of [["position",verts,3],["color",colors,3],["uv",coords,2]])geo.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
      geo.setIndex(faces);
      G.add(new THREE.Mesh(geo,cutout(cover)));
    }
    const shadeGeo=new THREE.BufferGeometry();
    shadeGeo.setAttribute("position",new THREE.Float32BufferAttribute(shadows,3));
    shadeGeo.setAttribute("color",new THREE.Float32BufferAttribute(color,4));
    G.add(new THREE.Mesh(shadeGeo,mat(new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))));
    const g=new THREE.BufferGeometry();
    for(const [key,data,n] of [["position",p,3],["color",rgb,3],["uv",uv,2]])g.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
    g.setIndex(indices);
    G.add(new THREE.Mesh(g,cutout(tex)));
    this.place.land?.traverse(o=>{
      if(!o.isInstancedMesh)return;
      const geo=o.geometry;if(!geo.boundingBox)geo.computeBoundingBox();
      if(geo.boundingBox.max.y>2.4&&geo.boundingBox.min.y>-.8){
        this.oldTrees.push([o,o.visible]);o.visible=false;
      }
    });
  }
  _contacts(G,mat,rig,T,turn,dry){
    const r=seeded(481), dirt=new Bits(), batch=new Bits();
    const shadow=(x,z,w,d,alpha,angle=0,height=null,color="#100e0d",grain=0)=>{
      const p=batch.p,c=batch.c,co=new THREE.Color(color),cs=Math.cos(angle),sn=Math.sin(angle);
      const steps=d<.22?6:14;
      const vertex=(i,j)=>{
        const a=i*2*PI/steps, f=j/4, k=f*(1+grain*Math.sin(a*7+j));
        const u=w*k*Math.cos(a),v=d*k*Math.sin(a),X=x+cs*u+sn*v,Z=z-sn*u+cs*v;
        p.push(X,(height??this.ground(X,Z))+.018,Z);
        c.push(co.r,co.g,co.b,alpha*[1,.92,.56,.18,0][j]*(1-grain*r()));
      };
      for(let i=0;i<steps;i++)for(let j=0;j<4;j++){
        vertex(i,j);vertex(i,j+1);vertex(i+1,j+1);
        if(j){vertex(i,j);vertex(i+1,j+1);vertex(i+1,j);}
      }
    };
    const [x,z]=FIRE;
    shadow(x,z,2.12,1.82,.86,0,null,dry?"#885337":"#8d6f4e",.14);
    shadow(x,z,1.03,.94,.83,0,null,"#342922",.08);
    shadow(x-.95,z+1.09,.59,.41,.94);
    shadow(...TENT,2.23,2.18,.89,.42);
    shadow(...T,1.12,.68,.58,turn);
    const table=(u,v,w,d,h=null)=>shadow(T[0]+u*Math.cos(turn)+v*Math.sin(turn),T[1]-u*Math.sin(turn)+v*Math.cos(turn),w,d,.84,turn,h);
    table(.1,.05,.49,.34);table(.36,-.03,.245,.28,.779);table(-.36,.04,.35,.134,.779);
    table(.66,.14,.093,.093,.779);table(.02,.1,.072,.072,.779);
    for(const s of [-1,1])for(const e of [-1,1])table(.66*s,.25*e,.108,.081);
    for(const [a,d] of [[.25,1.55],[1.35,1.6]]){
      const X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d;
      shadow(X,Z,.6,.54,.46);
      for(const s of [-1,1])for(const e of [-1,1])
        shadow(X+.27*s*Math.sin(a)+.26*e*Math.cos(a),Z-.27*s*Math.cos(a)+.26*e*Math.sin(a),.117,.1,.86);
    }
    for(let i=0;i<190;i++){
      const a=r()*PI*2,d=i<140?.45+r()*.53:.9+r()*1.32,X=x+d*Math.cos(a),Z=z+d*Math.sin(a),y=this.ground(X,Z)+.026;
      if(i<140)dirt.add(new THREE.IcosahedronGeometry(.006+r()*.019).scale(1,.39,1.3),["#4c4138","#b0a596","#29221f"][i%3],X,y,Z);
      else{
        const v=V(X,y,Z),end=V(X+r()*.16-.08,y+.006,Z+r()*.18-.09);
        dirt.rod(v,end,.006,"#61462e",4);
        if(i%2)dirt.rod(v.lerp(end,.45),end.clone().add(V(.034,0,-.02)),.004,"#795136",3);
      }
    }
    const tireX=Math.min(1,rig.max.x*.78), wheelbase=(rig.max.z-rig.min.z)*.3;
    const stands=this.model.stands;      // the helicopter: three wheels, set down here, under a body much narrower than its rotor
    if(stands){shadow(0,1.4,1.5,6.4,.7);for(const [x,z] of stands)shadow(x,z,.34,.5,.94);}
    else shadow(0,0,rig.max.x*1.37,wheelbase*1.83,.77);
    // a rig on legs: its two feet, and the footprints it came on
    const hooves=this.model.hooves;
    if(hooves)hooves.forEach((h,s)=>{
      const {x,z}=h.position;
      shadow(x,z-.05,.5,.56,.94);
      for(let i=0;i<6;i++){
        const X=x+.05*i*i,Z=z+1.3+1.9*i+.95*s;
        shadow(X,Z,.36,.45,.6*(1-i/7),.07*i);
        for(const e of [-1,1])shadow(X+.14*e,Z-.42,.09,.17,.55*(1-i/7),.07*i);
      }
    });
    else if(!stands)for(const s of [-1,1]){
      for(const e of [-1,1])shadow(tireX*s,wheelbase*e,.39,.61,.94);
      for(let i=0;i<32;i++){
        const X=tireX*s+.00055*i*i,Z=wheelbase+.17*i;
        shadow(X,Z,.265,.209,.43*(1-i/32),.007*i);
        for(const e of [-1,1])shadow(X+.077*e,Z,.125,.046,.58*(1-i/32),e*.38);
      }
    }
    const finish=(group)=>{
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(batch.p,3));
      g.setAttribute("color",new THREE.Float32BufferAttribute(batch.c,4));
      const m=new THREE.Mesh(g,mat(new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true})));
      m.renderOrder=-3;group.add(m);batch.p=[];batch.c=[];
    };
    finish(G);
    G.add(dirt.mesh(mat(new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}))));
    this.palContact=root=>{
      shadow(0,0,1.42,2.87,.86,0,-.023);
      for(const [wheel] of this.palWheels){
        const p=wheel.parent.position;
        shadow(p.x,p.z,.38,.57,.96,0,-.023);
      }
      finish(root);
    };
  }
  _t(t) { this.own.push(t); return t; }
  // Nothing grows on the road, in the tent, on the side the camera stands (however far back a big rig sends it), or between the camera and the garage, whatever js/trailhead.js has planted.
  _clearing(line) {
    const spots = [[SHOP[0], SHOP[1], 9], [TENT[0], TENT[1], 2.6], [PARK[0], PARK[1], 4.2], [...this.aside.slice(0, 2), 4.2], [...this.aside.slice(2), 4.2], [FIRE[0], FIRE[1], 2.6]], way = line.getSpacedPoints(24), M = new THREE.Matrix4(), p = V(0, 0, 0), eye = V(Math.sin(YAW) * 9, 0, -Math.cos(YAW) * 9), to = V(SHOP[0], 0, SHOP[1]), d = to.clone().sub(eye), L = d.length(); d.normalize(); for (const q of way) spots.push([q.x, q.z, 3]);
    this.place.group.traverse(o => { if (!o.isInstancedMesh) return; let hit = false; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const a = clamp((p.x - eye.x) * d.x + (p.z - eye.z) * d.z, 0, L), off = Math.hypot(p.x - eye.x - d.x * a, p.z - eye.z - d.z * a); if (off < 1.5 + a * 0.08 || (Math.hypot(p.x, p.z) < 34 && Math.abs(Math.atan2(p.x, -p.z) - YAW) < 1.05) || spots.some(s => Math.hypot(p.x - s[0], p.z - s[1]) < s[2])) { M.makeScale(0, 0, 0); o.setMatrixAt(i, M); hit = true; } } if (hit) o.instanceMatrix.needsUpdate = true; });
  }
  _fire(G, mat, lampAt) {
    // One batch of independently placed ribbons, sparks and smoke wisps.
    const r=seeded(139), pos=[], data=[], g=new THREE.BufferGeometry();
    const ribbon=(kind,x,z,w,h)=>{
      const phase=r()*6.28;
      for(const [u,v] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
        pos.push(x,phase,z); data.push(u,v,w,h,kind);
      }
    };
    for(let i=0;i<10;i++){
      const a=i*2.4,d=.26*Math.sqrt(i/10);
      ribbon(0,d*Math.cos(a),d*Math.sin(a),.115+.06*r(),1.08-.065*i+.13*r());
    }
    if(!this.lite){
      for(let i=0;i<29;i++) ribbon(1,r()*.46-.23,r()*.4-.2,.006+r()*.009,.85+1.25*r());
      for(let i=0;i<6;i++) ribbon(2,r()*.23-.1,r()*.2-.1,.27+.18*r(),1.7+r());
    }
    const attr=new THREE.InterleavedBuffer(new Float32Array(data),5);
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("shape",new THREE.InterleavedBufferAttribute(attr,4,0));
    g.setAttribute("kind",new THREE.InterleavedBufferAttribute(attr,1,4));
    const m=this.flame=mat(new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uT:{value:.7}},
      vertexShader:`
        attribute vec4 shape;
        attribute float kind;
        uniform float uT;
        varying vec4 v;
        varying float age;
        void main(){
          float p=position.y, t=uT*(1.8+.15*p)+p;
          vec3 base=modelMatrix[3].xyz+vec3(position.x,.075,position.z);
          vec3 d=cameraPosition-base, right=normalize(vec3(d.z,0.,-d.x));
          v=vec4(shape.xy,p,kind);
          age=fract(t*(kind<1.5?.19:.076));
          float x=shape.x*shape.z,y=shape.y*shape.w;
          if(kind<.5){
            y*=.93+.11*sin(t*2.7)+.08*sin(t*5.);
          }else{
            float smoke=step(1.5,kind);
            x*=mix(1.,.48+age,smoke);
            x+=age*(.28+.16*sin(p+age*6.))+.05*sin(t*1.4);
            y=.23+age*shape.w+(shape.y-.5)*mix(.043,.85,smoke);
          }
          gl_Position=projectionMatrix*viewMatrix*vec4(base+x*right+vec3(0.,y,0.),1.);
        }`,
      fragmentShader:`
        uniform float uT;
        varying vec4 v;
        varying float age;
        void main(){
          float x=v.x,y=v.y,p=v.z,t=uT*(1.8+.15*p)+p;
          vec3 c; float a;
          if(v.w<.5){
            x+=y*(.38*sin(7.*y-t*2.)+.23*sin(14.*y-t*3.+p))-.18*y;
            float w=(.83-.76*y)*(.59+.41*smoothstep(0.,.22,y));
            float f=1.-abs(x)/w+.17*sin(17.*y-4.*t+x*5.);
            a=smoothstep(-.16,.36,f)*(1.-smoothstep(.66,1.,y))*smoothstep(0.,.13,y);
            c=mix(vec3(1.,.065,.003),vec3(1.,.68,.12),smoothstep(.15,.91,f-.34*y));
            a*=.73;
          }else{
            float l=length(vec2(x,2.*y-1.));
            a=(1.-smoothstep(.05,1.,l))*sin(age*3.14159);
            c=vec3(1.,.42,.042);
            if(v.w>1.5){
              a*=.064+.028*sin(x*6.+sin(y*7.+t)+p);
              c=mix(vec3(.95,.48,.23),vec3(.45,.51,.62),age);
            }
          }
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`
    }));
    const q=new THREE.Mesh(g,m); q.position.set(FIRE[0],0,FIRE[1]); q.frustumCulled=false; q.renderOrder=3; G.add(q);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), mat(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: this._t(drawn(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "#ff9a3c"); g.addColorStop(0.3, "#7a3a10"); g.addColorStop(1, "#000000"); c.fillStyle = g; c.fillRect(0, 0, w, w); })) }))); pool.scale.setScalar(1.5); pool.position.set(FIRE[0], 0.06, FIRE[1]); G.add(pool);
    const l = this.blaze = new THREE.PointLight("#ff9a4a", 1, 18, 1.78); l.position.set(FIRE[0] - 0.1, 0.95, FIRE[1] - 0.1); G.add(l); this.blazeK = this.dark ? 39 : 10; l.intensity = this.blazeK;
    if (!this.lite) { const k = new THREE.PointLight("#ffd08a", this.dark ? 5 : 1.5, 6, 1.6); k.position.copy(lampAt).add(V(0, 0.18, -0.1)); G.add(k); }
    if (this.dark) { const g = new THREE.PointLight("#ffcf91", 32, 16, 1.6); g.position.copy(this.door).addScaledVector(this.shopOut, 1.75); g.position.y += 1; G.add(g); }
  }
  _stars(G,mat){
    const r=seeded(31), positions=[], colors=[], sizes=[];
    const point=(d,c,size)=>{
      positions.push(d.x,d.y,d.z);colors.push(c.r,c.g,c.b);sizes.push(size);
    };
    // The galaxy follows a great circle, with a broken dust lane between its two banks.
    const axis=V(-.55,.135,.82).normalize(), across=V(-.82,.42,-.62);
    across.addScaledVector(axis,-axis.dot(across)).normalize();
    const normal=V().crossVectors(axis,across);
    const band=(a,b)=>axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(across,Math.sin(a)).addScaledVector(normal,b).normalize();
    const count=this.lite?3600:22000;
    for(let i=0;i<count;i++){
      const a=r()*PI*2,y=.022+r()*.978,h=Math.sqrt(1-y*y);
      const d=i%3?V(Math.sin(a)*h,y,Math.cos(a)*h):band(a,(r()+r()+r()-1.5)*.16);
      if(d.y<.083)continue;
      const k=Math.pow(r(),6),tint=["#ffdfb5","#adcfff","#eef5ff","#fffaf1"][i%4];
      point(d,new THREE.Color(tint).multiplyScalar((.09+.91*k)*clamp(d.y*12,0,1)),1.35+2.55*k);
    }
    for(let i=0;i<(this.lite?250:980);i++){
      const a=(r()-.5)*3.4,b=(r()+r()-1)*.095+.012*Math.sin(a*21);
      const d=band(a,b);
      if(d.y<.115||Math.abs(b-.012*Math.cos(15*a))<.009)continue;
      point(d,new THREE.Color(i%4?"#859ad4":"#dcaf9e").multiplyScalar(.022+.024*r()),-18-r()*50);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("tint",new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute("diameter",new THREE.Float32BufferAttribute(sizes,1));
    const stars=new THREE.Points(g,mat(new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`attribute float diameter; attribute vec3 tint; varying vec3 c; varying float cloud;
        void main(){
          c=tint;cloud=step(diameter,0.);
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position.z=.9971*gl_Position.w;
          gl_PointSize=abs(diameter);
        }`,
      fragmentShader:`varying vec3 c;varying float cloud;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float a=1.-smoothstep(.12,1.,r);
          gl_FragColor=vec4(c,mix(a,.33*a*a,cloud));
        }`
    })));
    stars.frustumCulled=false;stars.renderOrder=-10;G.add(stars);
    const moon=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat(new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{dir:{value:this.sunDir.clone()}},
      vertexShader:`uniform vec3 dir; varying vec2 v;
        void main(){
          v=position.xy*2.;
          vec3 p=mat3(viewMatrix)*dir;
          p.xy+=v*.073;
          gl_Position=projectionMatrix*vec4(p,1.);
          gl_Position.z=.9971*gl_Position.w;
        }`,
      fragmentShader:`varying vec2 v;
        float sea(vec2 p,float r){return 1.-smoothstep(.45*r,r,length(p));}
        void main(){
          float d=length(v),disc=1.-smoothstep(.174,.187,d);
          vec2 p=v/.18;
          p+=.052*sin(33.*p.yx+sin(p*19.))+.076*sin(p.yx*11.);
          float maria=sea(p+vec2(.45,-.18),.57)+sea(p-vec2(.15,.37),.39)+sea(p+vec2(.29,.34),.28)+sea(p-vec2(.54,.22),.25);
          float limb=sqrt(max(0.,1.-dot(p,p)));
          vec3 rock=vec3(.94,.96,1.)*(.87+.16*limb-.14*maria+.09*p.x);
          float halo=.37*exp(-4.9*d)*(1.-smoothstep(.65,1.,d));
          gl_FragColor=vec4(mix(vec3(.55,.72,1.),rock,disc),max(disc,halo));
        }`
    })));
    moon.frustumCulled=false;moon.renderOrder=-9;G.add(moon);
  }
  // ---- a friend pulls in: the start screen's Wrangler, in the light model made for a distance (models/*-far.glb)
  async friend() {
    const id = PAL, rig = RIG[id], stock = rig.tire * 0.0127;
    try {
      const [{ MeshoptDecoder }, res] = await Promise.all([import("../vendor/meshopt_decoder.module.js"), fetch(new URL("../models/" + id + "-far.glb", import.meta.url))]); if (!res.ok) throw Error(String(res.status));
      const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await res.arrayBuffer(), ""); const drop = () => scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      if (this.dead || !this.camp || this.pal || this.at !== "camp") return drop(); const G = this.camp;
      const v = new Vehicle(rig, new Set(PAL_GEAR), FLOOR), up = v.clr - rig.clr + v.r - stock, root = new THREE.Group(), wheel = scene.getObjectByName("FL"), body = scene.getObjectByName("Body"); body.position.set(0, up, 0); root.add(body); wheel.position.set(0, 0, 0); wheel.scale.setScalar(v.r / stock); this.palWheels = [];
      for (const [x, z] of [[-1, -v.a], [1, -v.a], [-1, v.b], [1, v.b]]) { const g = new THREE.Group(), w = wheel.clone(); g.add(w); if (x > 0) g.rotation.y = PI; g.position.set(x * rig.track / 2, v.r, z); root.add(g); this.palWheels.push([w, x]); } this.palR = v.r;
      this._lightBar(root, up); root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.material.envMapIntensity = 0.9; } }); await shaders(this.renderer, root, this.cam, this.scene, () => this.dead || this.camp !== G); if (this.dead || this.camp !== G || this.pal) return drop(); this.pal = root; this.camp.add(root); this.palContact(root);
      if (this.dark) this._headlights(root, body, rig.track, stock * 2.22 + up); this.pull = still() || this.lite ? 1 : 0; this._drive(this.pull); this.dirty = true;
    } catch (e) { console.warn("The friend's rig stayed away", e); }
  }
  // Its light bar, lit: a black housing over the windshield, the lens, and at night the glow round it.
  _lightBar(root, up) {
    const at = (m, y, z) => { m.position.set(0, y + up, z); root.add(m); return m; }, y = 2.03, z = -0.34;
    at(new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.085, 0.07), new THREE.MeshStandardMaterial({ color: "#121315", roughness: 0.5 })), y, z); at(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.055).rotateY(PI), new THREE.MeshBasicMaterial({ color: "#f4f8ff", toneMapped: false })), y, z - 0.037);
    if (!this.dark) return; const c = document.createElement("canvas"), g = c.getContext("2d"), f = (c.width = c.height = 64, g.createRadialGradient(32, 32, 0, 32, 32, 32)); for (const [t, k] of [[0, 0.75], [0.3, 0.28], [0.65, 0.06], [1, 0]]) f.addColorStop(t, `rgba(214,228,255,${k})`); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    const halo = at(new THREE.Sprite(new THREE.SpriteMaterial({ map: this._t(new THREE.CanvasTexture(c)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), y, z - 0.1); halo.scale.set(2.3, 0.7, 1);
  }
  _headlights(root, body, track, y) {
    const mat = m => { this.own.push(m); return m; };
    const nose = new THREE.Box3().setFromObject(body).min.z - .035;
    const p=[], uv=[];
    for (const s of [-1,1]) {
      const x=s*track*.39;
      for (const floor of [false,true]) for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
        if(floor) p.push(x+u*1.65+s*.21,.033,nose-2.55-v*3.25);
        else p.push(x-u*.54,y+v*.54,nose);
        uv.push(u,v,floor?1:0);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    g.setAttribute("beam",new THREE.Float32BufferAttribute(uv,3));
    root.add(new THREE.Mesh(g,mat(new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`attribute vec3 beam; varying vec3 b;
        void main(){b=beam;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 b;
        void main(){
          float d=length(b.xy);
          float glow=1.-smoothstep(.09,.18,d)+.7*exp(-6.*d);
          float pool=.32*pow(max(0.,1.-d*d),3.);
          gl_FragColor=vec4(1.,.9,.68,mix(glow,pool,b.z));
        }`
    }))));
    if(!this.lite){
      const wash=new THREE.PointLight("#ffeac4",4,5,2);
      wash.position.set(0,y,nose-.7); root.add(wash);
    }
  }
  // The friend's rig k of the way in, from up the road to its spot. Its nose ends turned toward the camp.
  _drive(k) {
    const L = this.road.getLength(), S = this._spot || (this._spot = this._parking()), from = 0.3, e = 1 - (1 - k) * (1 - k);
    const at = e => { const p = this.road.getPointAt(from + (S.at - from) * e), w = smooth(e); p.x += S.dx * w; p.z += S.dz * w; return p; }, p = at(e), a = at(Math.max(0, e - 0.02)), b = at(Math.min(1, e + 0.02));
    this.pal.position.set(p.x, this.ground(p.x, p.z) + 0.03, p.z); this.pal.rotation.set(0.012 * Math.sin(k * PI), Math.atan2(a.x - b.x, a.z - b.z) - 0.35 * smooth(clamp((k - 0.55) / 0.45, 0, 1)), 0); const far = L * (S.at - from) * e; for (const [w, s] of this.palWheels) w.rotation.x = s * far / this.palR; if (k === 1) this.marks.friends.set(p.x, this.pal.position.y + 2.2, p.z);      // (the label waits where they park: moving with them, it slid away from a thumb)
  }
  // Where the friend parks: beside the road's nearest point, or on it.
  _parked() {
    const A = this.aside = ASIDE[(this.rigKey || "").split("|")[0]] || ANY, wide = this.host.clientWidth > this.host.clientHeight; this.park = A.slice(wide ? 2 : 0, wide ? 4 : 2); this._spot = null;
  }
  _parking() {
    const P = this.park; let at = 0, d = 1e9; for (let i = 0; i <= 200; i++) { const p = this.road.getPointAt(i / 200), q = Math.hypot(p.x - P[0], p.z - P[1]); if (q < d) { d = q; at = i / 200; } }
    const p = this.road.getPointAt(at), off = P[0] !== PARK[0]; return { at, dx: off ? P[0] - p.x : 0, dz: off ? P[1] - p.z : 0 };
  }
  _strike() { const G = this.camp; if (!G) return; this.stood = false; if(this.campFloor){this.campFloor.floor.material=this.campFloor.original;this.campFloor=null;} for(const [o,v] of this.oldTrees||[])o.visible=v; this.oldTrees=[];this.palContact = this.camp = this.pal = null; this.flame = this.blaze = null; G.removeFromParent(); G.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isLight && o.dispose) o.dispose(); if (o.material && !this.own.includes(o.material)) o.material.dispose(); }); for (const m of this.own) m.dispose(); this.own = []; }

  // ---- the camera
  drag(dx, dy) { if (this.at !== "camp") return super.drag(dx, dy); this.turn = clamp(this.turn + dx * 0.006, -0.55, 0.45); this.tilt = clamp(this.tilt + dy * 0.003, -0.1, 0.25); this.idle = 0; this.dirty = true; }
  // Where it stands: the whole rig, the table and the fire in the free part of the screen, the country and the sky above them.
  _campPose(fw, fh, drift) {
    const tall = fh > fw, yaw = YAW + this.turn + 0.075 * Math.sin(drift * 0.24), pitch = (tall ? 0.2 : 0.13) + this.tilt + 0.012 * Math.sin(drift * 0.17), b = this.rigBox || new THREE.Box3(V(-1, 0, -2.3), V(1, 1.9, 2.3)), tan = Math.tan(FOV * PI / 360), asp = fw / fh, look = V(0.55, 0.9, 0.1);
    const back = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), right = V(-Math.cos(yaw), 0, -Math.sin(yaw)), up = V(0, 0, 0).crossVectors(back, right).negate(); if (up.y < 0) up.negate(); let reach = 4;
    const pts = [[FIRE[0] + 0.5, 0, FIRE[1]], [b.max.x + 1.95, 0.8, b.max.z - 1.7]]; for (let i = 0; i < 8; i++) pts.push([i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y + 0.2 : 0, i & 4 ? b.max.z : b.min.z]);
    if (this.paper) for (const x of [0, WIDE]) for (const y of [0, TALL]) pts.push(this.world(x, y).toArray());
    const q = V(0, 0, 0); for (const p of pts) { q.set(...p).sub(look); const near = q.dot(back); reach = Math.max(reach, near + Math.abs(q.dot(right)) / (tan * asp * 0.97), near + Math.abs(q.dot(up)) / (tan * 0.8)); }
    look.addScaledVector(up, Math.max(0, reach * tan - 1.9) * (tall ? 0.42 : 0.1)); const pos = look.clone().addScaledVector(back, reach); if (pos.y < 0.5) pos.y = 0.5; return { pos, look, fov: FOV };
  }
  _mapPose(fw, fh) { const at = this.at; this.at = "map"; const A = super._aim(fw, fh); this.at = at; return { A, pos: V(A.look.x, Math.max(0.3, A.look.y + Math.sin(A.pitch) * A.reach), A.look.z - Math.cos(A.pitch) * A.reach), look: A.look.clone(), fov: 36 }; }
  // In to the map on the hood. From here on this is the trail menu's picture (js/trip.js), which hands over its own callbacks.
  lean(host, { clear, onpins, onframe, ontap }) {
    this.host = host; this.clear = clear; this.onpins = onpins; this.onframe = onframe; this.ontap = ontap; this.canvas.classList.remove("camp-live"); this.canvas.setAttribute("aria-label", "A trail map spread on your rig");
    const seen = !this.away && this.pose, from = this.seen; if (this.away) this._up(host, clear); else host.append(this.canvas); this.canvas.classList.remove("up"); this.left = null;
    this.at = "map"; this.turn = this.tilt = 0; this.idle = 0; this.dirty = this.shade = true; this._gkey = ""; this.move = still() || !seen ? null : { k: 0, T: LEAN, from: from || seen }; if (!this.move) { this.now = null; this.set = false; } if (this.reading) this.reading.intensity = this.dark ? 3.4 : this.light === "dusk" ? 1.6 : 0;
    this._shadowBox(4.2); this.cam.fov = 36; this.cam.updateProjectionMatrix();
  }
  // Up the road to the garage. Resolves with the last picture and where it was taken from, in the workshop's own metres, so that
  // the garage's picture (js/garage-view.js, `enter`) begins as this one ends; with nothing when there was no ride to see.
  ride() { if (still() || !this.pose || this.lost || document.hidden || !this.camp) return Promise.resolve(); return new Promise(done => { this.move = { k: 0, T: RIDE, from: this.pose, garage: true, done }; this.dirty = true; clearTimeout(this._rt); this._rt = setTimeout(() => { if (this.move) this.move.k = 1; this._rt = setTimeout(done, 1500); }, RIDE * 1000 + 900); }); }      // (too slow to be a ride: straight to its last picture)
  // Where the ride ends: before the door as the lot's own camera stands, near enough; `enter` makes up the difference. `room` is
  // the part of the screen the garage's menu leaves free, near enough too.
  _doorPose(w, h) {
    const room = h > w ? [0, 48, w, Math.max(160, h - 439)] : [0, 48, w * 0.72, h * 0.66], tall = room[2] < room[3] * 1.3, yaw = 0.5, up = 0.055, reach = tall ? 9.7 : 7.4, O = this.shopOut, side = V(O.z, 0, -O.x), base = this.door.clone().addScaledVector(O, 1.44); base.y += (tall ? 2.05 : 1.6) - 1.7;
    return { look: base, pos: base.clone().addScaledVector(O, Math.cos(yaw) * Math.cos(up) * reach).addScaledVector(side, -Math.sin(yaw) * Math.cos(up) * reach).add(V(0, Math.sin(up) * reach, 0)), fov: 36, room };
  }
  // A point of the camp in the workshop's own metres: its front wall is at z -7.9 and looks to -z.
  _atShop(p) { const q = p.clone().sub(this.door), O = this.shopOut; return [-(q.x * O.z - q.z * O.x), q.y + 1.7, -7.9 - (q.x * O.x + q.z * O.z)]; }
  settled() { return !!this.stood && !!this.pose && !!this.paper; }
  mappable() { return !this.dead && !this.lost && !!this.model && !!this.paper; }
  _frame(now) {
    if (this.at !== "camp" && !this.move) return this.away ? undefined : super._frame(now); if (this.dead || this.away) return; if (!this.canvas.isConnected) return this.dispose(); this.raf = requestAnimationFrame(this._frame);
    const dt = clamp((now - this.last) / 1000, 0, 0.1), quiet = still(); this.last = now; this.idle += dt; if (document.hidden || this.lost) return; const w = this.host.clientWidth | 0, h = this.host.clientHeight | 0; if (!w || !h) return;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(Math.min(this.cap, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.dirty = true; if (this.camp) { this._parked(); if (this.pal && this.pull === 1) this._drive(1); } } const free = this.clear(), [fx, fy, fw, fh] = free, fk = free.join(); if (fk !== this._free) { this._free = fk; this.dirty = true; }
    if (!this.stood && !this.move) return;      // nothing to look at until the rig stands there
    const M = this.move, alive = !quiet && !this.lite && !(this.held && this.held()), busy = !!(this.pal && this.pull < 1) && !(this.hold && this.hold()); if (alive) { this.t += dt; if (this.idle > 0.8) this.sway += dt * clamp((this.idle - 0.8) / 2, 0, 1); }
    if (!M && !this.dirty && (!alive || now - (this.drawn || 0) < 30)) return; this.drawn = now; this.dirty = false; const step = Math.min(0.1, (now - (this._was || now)) / 1000); this._was = now;
    if (busy) { this.pull = quiet ? 1 : Math.min(1, this.pull + step / PULL); this._drive(this.pull); }
    const C = this._campPose(fw, fh, this.sway), at = this.pose || (this.pose = C); let P = C;
    let win = free;
    if (M) {
      M.k = Math.min(1, M.k + step / M.T); const e = smooth(M.k);
      if (M.garage) {      // one curve: up and over beside the rig, down the road, and to rest before the door
        const to = M.to || (M.to = this._doorPose(w, h)), g = M.k * M.k * M.k * (M.k * (M.k * 6 - 15) + 10), a = M.from.pos, c = to.pos, b1 = a.clone().lerp(c, 0.22).add(V(2.2, 2.6, 0)), b2 = c.clone().addScaledVector(this.shopOut, 9).add(V(0, 1.1, 0)), n = 1 - g;
        P = { pos: a.clone().multiplyScalar(n * n * n).addScaledVector(b1, 3 * n * n * g).addScaledVector(b2, 3 * n * g * g).addScaledVector(c, g * g * g), look: M.from.look.clone().lerp(to.look, smooth(Math.min(1, M.k * 1.35))), fov: M.from.fov + (to.fov - M.from.fov) * g };
        P.pos.y = Math.max(P.pos.y, this.ground(P.pos.x, P.pos.z) + 1.2); win = free.map((v, i) => v + (to.room[i] - v) * g);
      } else if (M.back) { P = { pos: M.from.pos.clone().lerp(C.pos, e), look: M.from.look.clone().lerp(C.look, e), fov: M.from.fov + (C.fov - M.from.fov) * e }; if (M.k === 1) { this.move = null; this.pose = C; this.dirty = true; }
      } else { const to = this._mapPose(fw, fh); P = { pos: M.from.pos.clone().lerp(to.pos, e), look: M.from.look.clone().lerp(to.look, e), fov: M.from.fov + (to.fov - M.from.fov) * e }; if (M.k === 1) { this.move = null; this.now = { look: to.A.look.clone(), pitch: to.A.pitch, reach: to.A.reach }; this._group(true); this.dirty = true; } }
    }
    else this.pose = P;
    this.seen = P; const c = this.cam; c.position.copy(P.pos); if (c.fov !== P.fov) c.fov = P.fov; c.lookAt(P.look); c.aspect = win[2] / win[3]; c.setViewOffset(win[2], win[3], -win[0], -win[1], w, h); c.updateMatrixWorld(); this.pins.visible = false; this.mapU.uDim.value = 0;
    const T = quiet || this.lite ? 0.7 : this.t; if (this.flame) { this.flame.uniforms.uT.value = T; this.blaze.intensity = this.blazeK * (0.9 + 0.1 * Math.sin(T * 11) * Math.sin(T * 7.3) + 0.06 * Math.sin(T * 23)); } if (this.reading) this.reading.position.copy(this.world(WIDE / 2, TALL / 2, this._v)).add(V(0, 1.3, -0.7));
    if (this.watched != null) this._watch(fh > fw); if (this.eyeM) this.eyeM.opacity = T % 5.3 < 0.14 && T > 1 ? 0 : 1;
    const S = this.sky.sun, o = this._v.set(1.2, 0.9, 0.2); S.target.position.copy(o); S.position.copy(o).addScaledVector(this.sunDir, 18); this.sky.dome.position.copy(c.position); this.place.update(quiet ? 0 : now / 1000);
    if (this.shade) { this.renderer.shadowMap.needsUpdate = true; this.shade = false; } this.world(WIDE / 2, TALL / 2, this.marks.trails).add(V(0, 0.12, 0)); this.renderer.render(this.scene, c); if (this.at === "camp" && !this.move) this.onmarks();
    if (M && M.garage && M.k === 1 && !M.over) { M.over = true; const k = document.createElement("canvas"); k.width = this.canvas.width; k.height = this.canvas.height; k.getContext("2d").drawImage(this.canvas, 0, 0); this.at = "gone"; M.done({ still: k, pos: this._atShop(P.pos), look: this._atShop(P.look), room: win }); }
  }
  // The picture as it is now, as a small JPEG: what the home screen shows before any of this is there, and all that Low shows.
  async still() {
    if (this.dead || this.lost || !this.w) return ""; this.renderer.render(this.scene, this.cam); const k = Math.min(1, 1100 / Math.max(this.canvas.width, this.canvas.height)), c = document.createElement("canvas"); c.width = Math.round(this.canvas.width * k); c.height = Math.round(this.canvas.height * k); c.getContext("2d").drawImage(this.canvas, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.74)); if (!b) return ""; return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(""); f.readAsDataURL(b); });
  }
  info() { const i = super.info(); return Object.assign(i, { at: this.move && !this.move.garage ? this.move.back ? "back" : "lean" : i.at, light: this.light, friend: this.pal && this.pull === 1 ? PAL : "", busy: i.busy || !!this.move }); }
  dispose() { clearTimeout(this._rt); if (!this.dead) { this.camp && this._strike(); if (this.move && this.move.done) this.move.done(); } super.dispose(); }
}
