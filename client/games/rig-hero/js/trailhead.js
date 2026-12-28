// The trailhead the trip planner stands at: open ground in the trail's own kind of country, hills behind it, and the
// wooden board where the last choices are made. js/trip-view.js owns the rig, the map, the camera and the sky; this file
// owns the place, so it can be dressed without touching how any of it works.
//
// Metres. The rig stands at the origin with its nose toward -Z; the reader stands in front of the nose looking +Z, so
// +X is on their left. What it offers:
//   new Trailhead(scene, { lite })     lite: Low graphics
//   .country(biome, { rain, snow })    the ground, plants and hills of one kind of country
//   .board(name, sub, aspect, share)   the board, its writing part `aspect` times as wide as high, with the trail's sign over it.
//                                      `share`: how much of the picture's height the writing part takes
//   .face                              { x, y, z, w, h }: the writing part of the board, facing -Z. The menu's keys lie on it
//   .table(on)                         a folding table in front of the nose, for a rig whose hood cannot hold a map: its top is TABLE
//   .night(on)                         the lantern on the board
//   .update(t)                         wind, in seconds
//   .dispose()
import * as THREE from "../vendor/three.module.min.js";
import { headPlants } from "./scenery.js";
import { PALETTES } from "./terrain-view.js";
import { Signs, sign } from "./signs.js";

export const TABLE = { y: 0.86, w: 1.62, d: 1.06, gap: 0.42 };      // height of the top, its size, how far ahead of the nose it stands
export const BOARD = { x: 4.1, z: -1.4, foot: 0.62 };      // where the board stands, and how high its writing part starts
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
const picture = (c, wrap) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// Weathered planks lying across, one above another.
function planks(w, h, rows) {
  const [c, g] = canvas(w, h), r = seeded(41);
  for (let i = 0; i < rows; i++) {
    const y = i * h / rows, H = h / rows, l = 26 + r() * 6; g.fillStyle = "hsl(" + (27 + r() * 5) + " " + (30 + r() * 8) + "% " + l + "%)"; g.fillRect(0, y, w, H);
    for (let k = 0; k < 460; k++) { const q = y + r() * H, x = r() * w - w * 0.2, L = w * (0.1 + r() * 0.6); g.strokeStyle = r() < 0.55 ? "rgba(20, 11, 5, " + (0.08 + r() * 0.2) + ")" : "rgba(255, 226, 184, " + (0.03 + r() * 0.08) + ")"; g.lineWidth = 0.6 + r() * 1.8; g.beginPath(); g.moveTo(x, q); g.bezierCurveTo(x + L * 0.3, q + (r() - 0.5) * 7, x + L * 0.7, q + (r() - 0.5) * 7, x + L, q); g.stroke(); }
    if (r() < 0.6) { const x = w * (0.15 + r() * 0.7), q = y + H * (0.3 + r() * 0.4); for (let k = 5; k; k--) { g.strokeStyle = "rgba(26, 13, 6, .4)"; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, q, 3.4 * k, 1.8 * k, 0, 0, 7); g.stroke(); } }
    g.fillStyle = "rgba(10, 5, 2, .75)"; g.fillRect(0, y + H - 3, w, 3); g.fillStyle = "rgba(255, 230, 190, .12)"; g.fillRect(0, y, w, 2);
  }
  return picture(c);
}
// Grain for open ground: light and dark specks about a middle grey, so the colour comes from the country.
function grain(lite) {
  const size=lite?256:512, [c,g]=canvas(size,size),r=seeded(9);
  g.scale(size/512,size/512); g.fillStyle="#dbdbdb"; g.fillRect(0,0,512,512);
  for(let i=0;i<90;i++){
    const x=r()*512,y=r()*512,d=10+60*r();
    const dust=g.createRadialGradient(x,y,0,x,y,d);
    dust.addColorStop(0,i%2?"#ffffff49":"#543a221f"); dust.addColorStop(1,"#ddd0");
    g.fillStyle=dust; g.fillRect(x-d,y-d,d*2,d*2);
  }
  for(let i=0;i<(lite?1800:4200);i++){
    const x=r()*512,y=r()*512,s=.5+Math.pow(r(),5)*4;
    g.fillStyle=i%3?"#47372855":"#fffbe178"; g.fillRect(x,y,s,s*.58);
    if(s>2.4){g.fillStyle="#fffbee87"; g.fillRect(x+.3,y+s*.5,s*.72,s*.27);}
  }
  const gravel=picture(c,true);
  const [t,tracks]=canvas(size,size); tracks.drawImage(c,0,0); tracks.scale(size/512,size/512);
  // Dust pressed into the diagonal blocks of the tyre tread.
  for(const x of [128,384]) {
    const fade=tracks.createLinearGradient(x-29,0,x+29,0);
    fade.addColorStop(0,"#24160e00");fade.addColorStop(.5,"#24160e32");fade.addColorStop(1,"#24160e00");
    tracks.fillStyle=fade;tracks.fillRect(x-29,0,58,512);
    for(let i=0;i<64;i++) for(const s of [-1,1]){
      tracks.fillStyle=r()>.4?"#25181031":"#25181015"; tracks.save();
      tracks.translate(x+s*10,i*8);tracks.rotate(s*.32);tracks.fillRect(-9,0,18,4);tracks.restore();
    }
  }
  return [gravel,picture(t,true)];
}
// Cross-bedding, exposed flutes and a few long fissures. Project by elevation
// instead of stretching the bands to the peaks of each ridge.
function outcrop() {
  const [c,g]=canvas(512,256),r=seeded(866);
  g.fillStyle="#eee9e5";g.fillRect(0,0,512,256);
  for(let i=0;i<130;i++){
    const y=r()*256;
    g.fillStyle=i%2?"#3a211218":"#fff8de50";
    g.fillRect(0,y,512,1+4*r());
    g.fillStyle="#2b170c36";g.fillRect(r()*450,y,r()*144,.7);
  }
  for(let i=0;i<420;i++){
    const x=r()*512,y=r()*220;
    g.strokeStyle=i%3?"#29191433":"#fffff570";g.lineWidth=.6+r()*2;
    g.beginPath();g.moveTo(x,y);
    for(let j=1;j<8;j++)g.lineTo(x+r()*3+j*.48,y+j*3);
    g.stroke();
  }
  return picture(c,true);
}

// Bake static fittings into a single draw per finish. Geometry is local to a
// disposable group. Reuse unit solids while assembling it.
function fittings(parent, shadow, material) {
  const p = [], c = [], v = new THREE.Vector3(), e = new THREE.Euler(), tint = new THREE.Color();
  const cube = new THREE.BoxGeometry(), tube = new THREE.CylinderGeometry(1,1,1,12);
  function put(geo, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    e.set(rx,ry,rz); tint.set(color);
    const a = geo.attributes.position, ix = geo.index;
    for (let i=0; i<(ix ? ix.count : a.count); i++) {
      v.fromBufferAttribute(a, ix ? ix.getX(i) : i);
      v.set(v.x*w,v.y*h,v.z*d).applyEuler(e);
      p.push(x+v.x,y+v.y,z+v.z); c.push(tint.r,tint.g,tint.b);
    }
  }
  return {
    box: (...args) => put(cube,...args), round: (...args) => put(tube,...args), put,
    finish() {
      cube.dispose(); tube.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
      g.setAttribute("color",new THREE.Float32BufferAttribute(c,3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g,material || new THREE.MeshStandardMaterial({vertexColors:true, roughness:.78}));
      m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
    }
  };
}

export class Trailhead {
  constructor(scene, { lite = false } = {}) {
    this.scene = scene; this.lite = lite; this.group = new THREE.Group(); scene.add(this.group); this.time = { value: 0 };
    this.wood = planks(1024, 256, 1); [this.speck,this.tread] = grain(lite); this.strata = lite ? null : outcrop(); this.woodMat = new THREE.MeshStandardMaterial({ map: this.wood, roughness: 0.9, envMapIntensity: 0.5 });
    // A sparse hemisphere beyond the last ridge. Depth testing hides stars
    // behind the trees and roof even when the camera is close to the board.
    const random=seeded(477), points=[];
    for(let i=0;i<(lite?320:1650);i++) {
      const a=random()*Math.PI, y=.035+random()*.74, d=Math.sqrt(1-y*y);
      points.push(740*d*Math.cos(a),740*y,740*d*Math.sin(a));
    }
    const stars=new THREE.BufferGeometry();
    stars.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    this.stars=new THREE.Points(stars,new THREE.PointsMaterial({color:"#d7e1ef",size:1.25,sizeAttenuation:false,fog:false,transparent:true,opacity:.74,depthWrite:false}));
    this.stars.visible=false; this.group.add(this.stars);
  }
  country(biome, { rain = false, snow = false, dunes = false } = {}) {
    if (this.land) this._clear(this.land); const G = this.land = new THREE.Group(), P = dunes && PALETTES.dunes || PALETTES[biome] || PALETTES.forest, r = seeded(713), C = a => new THREE.Color(a[0], a[1], a[2]); this.group.add(G); this.biome = biome;
    const dirt = C(P.cls[0]), green = C(P.cls[5]), rock = C(P.cls[1]), white = new THREE.Color(0.8, 0.83, 0.88), soak = rain ? 0.55 : 1, dry = biome === "slickrock" || biome === "desert";
    // the ground: a worn pull-off, then the country's own cover, rising a little away from the lot
    const rings = this.lite ? 16 : 34, seg = this.lite ? 48 : 64, pos = [], col = [], uv = [], idx = [], rise = this._rise = (x, z) => { const d = Math.hypot(x, z), k = Math.max(0, Math.min(1, (d - 13) / 45)); return k * k * (3 + 2.2 * Math.sin(x * 0.07 + 1) + 2 * Math.cos(z * 0.06)); };
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const d = 150 * Math.pow(i / rings, 1.9), a = j / seg * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d; pos.push(x, rise(x, z), z); uv.push(x / 3.2, z / 3.2); const w = Math.max(0, Math.min(1, (d - 6 - 2.4 * Math.sin(a * 3 + 1) - 1.6 * Math.sin(a * 7)) / 5)), c = dirt.clone().lerp(dry ? dirt.clone().lerp(green, dunes ? 0.05 : 0.35) : green, w).multiplyScalar((0.9 + 0.2 * r()) * soak); if (snow) c.lerp(white, 0.5 + 0.42 * w); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const o = i * (seg + 1) + j; idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const floor = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.speck, vertexColors: true, roughness: rain ? 0.55 : 0.97, envMapIntensity: rain ? 0.8 : 0.35 })); floor.receiveShadow = true; G.add(floor);
    // three lines of hills, each paler than the one in front
    const polar = biome === "polar", smooth = dunes || polar, tall = dunes ? 0.42 : { polar: 0.62, alpine: 1.7, sierra: 1.45, slickrock: 0.8, desert: 0.75, prairie: 0.28, pine: 0.5, forest: 0.62 }[biome] || 0.7, far = C(P.far), cliff = C(P.cliff), mesa = dry && !dunes;
    for (let k = 0; k < 3; k++) {
      const R=170+k*130, H=R*.21*tall*(.75+k*.3), n=this.lite?104:224, layers=this.lite?1:4;
      const q=[], qc=[], qi=[], tex=[], s=k*2.7, peak=biome==="alpine" || biome==="sierra";
      const base=mesa ? new THREE.Color(biome==="desert"?"#ac6441":"#ad4d31") : peak || dunes ? cliff.clone() : green.clone();
      base.lerp(far,.22+k*.24);
      for(let j=0;j<=n;j++){
        const a=j/n*Math.PI*2;
        const crag=Math.sin(41*a+s)*.035+Math.sin(71*a-s)*.019+Math.cos(103*a)*.016;
        let v=.57+.23*Math.sin(3*a+s)+.16*Math.sin(7*a+2*s)+.12*Math.sin(17*a+s);
        if (mesa) v=.19+.22*Math.round(v*3.6)+crag*.36;
        else if (peak) v+=.2*(1-Math.abs(Math.cos(12*a+s)))+crag;
        else if (dunes) v=.3+.34*Math.pow(1-Math.abs(Math.sin(4.5*a+s+.5*Math.sin(3*a))),1.5)+.26*Math.pow(1-Math.abs(Math.sin(7.5*a-s)),1.4);      // sand: long slopes up to a sharp crest
        else if (!polar) v+=crag*.36;
        for(let l=0;l<=layers;l++) {
          const t=l/layers, d=R*(.85+.14*t+(smooth?0:crag)*(1-t));
          const y=H*v*t-4*(1-t);
          q.push(Math.cos(a)*d,y,Math.sin(a)*d);
          tex.push(j/n*28,y/19+crag*.26);
          const stone=base.clone().multiplyScalar(.68+.34*t+(mesa?.1*Math.cos(t*18):0)+(smooth?0:crag*2));
          if (snow || peak && v*t>.82+crag) stone.lerp(white,snow?.48+.41*t:.8);
          qc.push(stone.r,stone.g,stone.b);
          const u=q.length/3-1,b=u-layers-1;
          if(l && j) qi.push(b-1,b,u-1,u-1,b,u);
        }
      }
      const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.Float32BufferAttribute(q, 3)); h.setAttribute("color", new THREE.Float32BufferAttribute(qc, 3)); h.setIndex(qi); h.computeVertexNormals();
      const map = mesa || peak ? this.strata : null;
      if (map) h.setAttribute("uv",new THREE.Float32BufferAttribute(tex,2));
      G.add(new THREE.Mesh(h, new THREE.MeshLambertMaterial({ map, vertexColors:true, side:THREE.DoubleSide })));
    }
    // what grows here, clear of the rig, the board and the ways the camera looks from
    const plants = headPlants(dunes ? "dunes" : biome, this.time, this.lite), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sets = new Map(), N = (this.lite ? 60 : 130) * (dunes || biome === "polar" ? 0.3 : 1);
    for (let i = 0; i < N; i++) {
      let pick = r(), k = 0; while (k < plants.kinds.length - 1 && (pick -= plants.kinds[k].share) > 0) k++; const kind = plants.kinds[k], a = r() * Math.PI * 1.5 - Math.PI * 0.25, d = (kind.tall ? 11 : 7) + Math.pow(r(), 1.3) * 48, x = Math.cos(a) * d, z = Math.sin(a) * d, v = i % 2, sc = kind.scale * (0.75 + r() * 0.5); if (z < 5 && Math.abs(x) < 9 || z>0 && Math.abs(x-7)<2.25 || biome==="prairie" && kind.tall && d<29) continue;
      const near = kind.close && d < 17, geo = near ? kind.close : kind.far[v]; let set = sets.get(geo); if (!set) sets.set(geo, set = []); set.push([x, rise(x, z) - 0.06, z, sc, r() * 6.28, 0.85 + r() * 0.3]);
    }
    for (const [geo, list] of sets) { const m = new THREE.InstancedMesh(geo, plants.mat, list.length), c = new THREE.Color(); list.forEach(([x, y, z, s, a, t], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(up, a), new THREE.Vector3(s, s, s))); m.setColorAt(i, snow ? c.set("#ffffff").multiplyScalar(1.25) : c.setRGB(t, t, t)); }); m.frustumCulled = false; G.add(m); }
    for (const k of plants.kinds) for (const q of [...k.far, k.close]) if (q && !sets.has(q)) q.dispose();
    // stones along the edge of the lot
    const stone = new THREE.DodecahedronGeometry(1, 0), n = 26, extras = this.lite ? 0 : 162, rocks = new THREE.InstancedMesh(stone, new THREE.MeshStandardMaterial({ color: snow ? white : polar ? C(P.cls[9] || P.cls[4]) : rock, roughness: 0.95, flatShading: true, envMapIntensity: 0.4 }), n+extras);
    for (let i = 0; i < n; i++) { const a = 0.15 + i / n * (Math.PI - 0.3), d = 8.6 + r() * 1.6, s = Math.abs(Math.cos(a)*d-7)<2.2 ? 0.015 : 0.18 + r() * r() * 0.6; rocks.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * d, s * 0.25, Math.sin(a) * d), Q.setFromEuler(new THREE.Euler(r() * 3, r() * 6, r() * 3)), new THREE.Vector3(s * 1.3, s * 0.8, s))); } rocks.castShadow = !this.lite; G.add(rocks);
        // The two wheel paths continue through an opening in the split rails.
    // Keep all furniture behind the rig, clear of the low map camera.
    const lot=fittings(G,false), track=z=>6.94+.46*Math.sin(z*.35);
    for(let i=0;i<9;i++) {
      const x=1.25+i*1.72, z=6.6+.19*Math.sin(i*1.3);
      if(i===3 || i===4) continue;
      lot.box("#624632",x,.52,z,.14,1.07,.14,0,.15*i,.044*Math.sin(i));
      if(snow) lot.box("#efefed",x,1.06,z,.17,.055,.17);
      if(i===2 || i===8) continue;
      for(const y of [.41,.82]) lot.box(snow?"#adaaa0":"#907052",x+.86,y,z,1.83,.107,.1,0,.1*Math.sin(i),.027*Math.cos(i+y));
    }
    for(const s of [-1,1]) {
      const x=track(6.6)+2.1*s;
      lot.box("#534737",x,.53,6.6,.18,1.16,.18);
      lot.box("#e4ba62",x,.91,6.5,.12,.18,.02);
      // Two folded-back steel gate leaves.
      for(const y of [.31,.64,.97]) lot.box("#716959",x+.26*s,y,7.52,.06,.055,1.96,0,.27*s);
      lot.box("#514940",x+.52*s,.64,8.45,.055,.72,.06);
    }
    // Gravel shares the existing instanced boulder draw and its shadow pass.
    let used=n;
    if (extras) for(let i=0;i<n;i++) rocks.setColorAt(i,new THREE.Color(1,1,1));
    for (let i=0;i<extras;i++) {
      const x=r()*19-7,z=r()*15-6,size=.014+r()**3*(dry ? .085 : .056);
      if (Math.abs(x-track(z))<1.18 && z>2) continue;
      M.makeScale(size,size*.47,size*.72).setPosition(x,.007,z);
      rocks.setMatrixAt(used,M);
      rocks.setColorAt(used++,new THREE.Color().setScalar(.44+r()*.68));
    }
    rocks.count=used;
    lot.finish().name="fence";       // by name, so the camp on the home screen can take it away: its tent stands there
    const lane=[], colors=[], index=[], tracks=[];
    const segments=this.lite ? 28 : 52;
    for(let i=0;i<=segments;i++) {
      const z=-5+i*17.6/segments, x=track(z);
      for(const [dx,shade] of [[-1.65,0],[-1.13,.9],[-.96,.57],[-.62,.63],[-.52,.94],[.52,.94],[.62,.63],[.96,.57],[1.13,.9],[1.65,0]]) {
        const u=lane.length/3, edge=shade===0;
        tracks.push(.5+dx/3.2,z/3.2);
        lane.push(x+dx+(edge?.25*r():0),.007,z);
        const tint=(snow?white:dirt).clone().multiplyScalar((shade+r()*.09)*soak);
        colors.push(tint.r,tint.g,tint.b,edge?0:.87);
        if(i && u%10) index.push(u-11,u-1,u,u-11,u,u-10);
      }
    }
    const trail=new THREE.BufferGeometry();
    trail.setAttribute("position",new THREE.Float32BufferAttribute(lane,3));
    trail.setAttribute("color",new THREE.Float32BufferAttribute(colors,4)); trail.setAttribute("uv",new THREE.Float32BufferAttribute(tracks,2)); trail.setIndex(index); trail.computeVertexNormals();
    const road=new THREE.Mesh(trail,new THREE.MeshLambertMaterial({map:this.tread,vertexColors:true,transparent:true,depthWrite:false}));
    road.receiveShadow=true; G.add(road);
    this._weather = { rain, snow };
  }
  board(name, sub, aspect, share = 0.68) {
    if (this.kiosk) { this._clear(this.kiosk); this.signs.dispose(); } const K = this.kiosk = new THREE.Group(); this.group.add(K);
    const h = 1.75, w = Math.max(0.95, Math.min(4.2, h * aspect)), { x, z, foot } = BOARD, y = foot + h / 2, box = (W, H, D, X, Y, Z, m = this.woodMat, rot) => { const g = new THREE.BoxGeometry(W, H, D), b = new THREE.Mesh(g, m); if (rot) b.rotation.z = rot; b.position.set(X, Y, Z); b.castShadow = !this.lite; b.receiveShadow = true; K.add(b); return b; };
    this.face = { x, y, z: z - 0.05, w, h };
    const dry = ["desert","slickrock"].includes(this.biome);
    const wet = !dry && this.biome !== "prairie" && this.biome !== "polar", snow = this._weather?.snow;
    const room = Math.max(.12,h/share*(1-share)-.09), tall = Math.min(.5,room*.74);
    const top = foot+h+Math.min(.76,Math.max(.37,room*.92));
    const trim = fittings(K,!this.lite);
    const split = dry ? "#9e7957" : "#705037", rim = dry ? "#c3a482" : "#936644";
    // One draw for seven separate boards. Vary the timber stain,
    // leaving a recessed dark reveal through the joints.
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(w+.09,h/7-.006,.09),this.woodMat,7);
    boards.castShadow=!this.lite; boards.receiveShadow=true;
    for (let i=0;i<7;i++) {
      boards.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,foot+(i+.5)*h/7,z));
      boards.setColorAt(i,new THREE.Color(dry ? (i%3===0?"#cbbfad":"#dfd4c3") : (i%3===0?"#acaca2":"#c7c9ba")));
    }
    K.add(boards);
    trim.box("#271b15",x,y,z+.05,w+.08,h,.02);
    const r = seeded(396);
    for (const s of [-1,1]) {
      const X=x+s*(w/2+.115);
      box(top+.1,.16,.16,X,top/2-.05,z+.02,this.woodMat,Math.PI/2);
      box(.145,.56,.14,X-s*.20,top-.22,z+.04,this.woodMat,-s*.78);
      trim.box(split,X,top/2,z-.068,.148,top,.019);
      trim.box(rim,X-s*.074,top/2,z-.075,.012,top,.018);
      trim.box("#473528",X,.24,z-.081,.164,.48,.02);
      for (let i=0;i<7;i++) {
        const q=foot+(i+.5)*h/7;
        const edge=x+s*(w/2+.014);
        trim.box("#352318",edge,q-.005,z-.048,.032,.032,.005);
        trim.box("#928975",edge,q,z-.052,.021,.021,.008,0,0,q);
        if (!this.lite) {
          trim.box("#dacfb4",edge+.002,q+.007,z-.057,.013,.004,.002);
          trim.box("#37241c",edge-s*.019,q-.025,z-.046,.071,.004,.001,0,0,r()*.18);
        }
      }
      if (!this.lite) for(let i=0;i<42;i++) {
        const q=r()*top, moss=wet && (q<.65 || r()<.15);
        trim.box(moss ? (i%2?"#858045":"#505531") : i%2?"#66452f":rim,X+.13*(r()-.5),q,z-.08,moss?.024:.003,moss?.026:.025+r()*.16,.005,0,0,(r()-.5)*.09);
      }
      const yRail=foot+(s>0?h+.041:-.042);
      box(w+.12,.08,.14,x,yRail,z-.01);
      trim.box(rim,x,yRail+.035,z-.084,w+.14,.012,.014);
      for(const end of [-1,1]) {
        const X=x+end*(w/2+.053);
        trim.box(split,X,yRail,z-.085,.046,.078,.01);
        if (!this.lite) for(let j=0;j<4;j++) trim.box("#563827",X+.01*j-.016,yRail,z-.091,.003,.064,.002,0,0,.09*j);
      }
    }
    // Cedar shakes in staggered courses over a dark fascia and a metal drip lip.
    for (const s of [-1,1]) {
      const pitch=s*.38;
      trim.box("#412e22",x,top+.074,z+s*.26,w+.87,.062,.59,pitch);
      trim.box("#332d27",x,top-.026,z+s*.54,w+.91,.074,.046);
      trim.box("#928777",x,top+.003,z+s*.565,w+.94,.016,.018);
      const n=this.lite?6:Math.ceil((w+.9)/.16);
      for(let j=0;j<(this.lite?1:3);j++) for(let i=0;i<n;i++){
        const step=(w+.9)/n, dz=.48-.178*j;
        trim.box(snow?"#e2e5e0":["#564235","#796451","#655042","#51433b"][Math.floor(r()*4)],
          x+(i+.5-n/2+(j%2)*.25)*step,top+.235-dz*.4+j*.01,z+s*(dz+r()*.018),step-.004,.034,this.lite?.27:.24,pitch);
      }
    }
    trim.box(snow?"#e8edef":"#615951",x,top+.281,z,w+.94,.06,.105);
    // Covered leaflet holder on the outside of the left post.
    const bx=x+w/2+.34, by=foot+.61;
    trim.box("#45382a",bx-.12,by,z-.04,.18,.24,.05);
    trim.box(split,bx,by,z-.08,.31,.43,.1);
    for (let i=-1;i<=1;i++) {
      trim.box("#e8ddba",bx+i*.074,by+.018,z-.15,.096,.25,.014,0,0,-i*.08);
      trim.box(i?"#63765a":"#ac512e",bx+i*.074,by+.102,z-.16,.081,.041,.008,0,0,-i*.08);
    }
    trim.box("#42544b",bx,by-.088,z-.157,.326,.174,.135);
    trim.box("#323734",bx,by+.2,z-.128,.36,.035,.24,-.22);
    trim.finish();
    // the trail's name, in the same signs that stand along the trails (js/signs.js)
    const world = { meta: { id: "trailhead", biome: this.biome || "forest" }, height: () => 0, nearTile: () => true, length: 0 }; this.signs = new Signs(this.scene, world);
    this.signs.configure({ settings: { quality: "medium" }, rain: this._weather && this._weather.rain, sky: { weather: { snow: this._weather && this._weather.snow } } });
    sign(world, "land", x, foot + h + Math.min(0.42, 0.03 + room / 2), z - 0.13, Math.PI, Math.min(w * 0.8, tall * 4.6), tall, name, { sub, mounted: true });
    // The lantern hangs beside the sign, just outside its right edge.
    const L = fittings(K,false), iron="#312f29", copper="#997447", lx=x-w*.456, ly=foot+h+Math.min(.37,room*.51), lz=z-.227;
    const scale=Math.min(1,w*.82,room*2.6);
    const lamp=this.lantern=new THREE.Mesh(new THREE.CylinderGeometry(.048,.055,.14,12),
      new THREE.MeshStandardMaterial({color:"#e8bb72",emissive:"#ffb347",roughness:.32}));
    lamp.position.set(lx,ly,lz); lamp.scale.setScalar(scale); K.add(lamp);
    L.box(iron,0,.141,.113,.025,.023,.254);
    for (const s of [-1,1]) {
      L.box(iron,s*.048,0,-.035,.009,.174,.009);
      L.box(copper,s*.03,.112,0,.009,.07,.01,0,0,s*.44);
      L.round(iron,0,s*.082,0,.071,.027,.071);
      L.round(copper,0,s*.066,0,.06,.008,.06);
    }
    L.round(iron,0,.102,0,.044,.02,.044);
    const cage=L.finish(); cage.position.copy(lamp.position); cage.scale.copy(lamp.scale);
    const glow=this.glow=new THREE.PointLight("#ffb45d",0,5,1.5);
    glow.position.set(x-w*.19,ly-.22,z-1.03); K.add(glow);
    this.night(this._night);
  }
  night(on) { this._night = !!on; this.stars.visible = !!on && !this._weather?.snow && !this._weather?.rain; if (!this.lantern) return; this.lantern.material.emissiveIntensity = on ? 3 : 0; this.glow.intensity = on ? 6.4 : 0; }
  dress(world, up) {
    if (this.weights) this._clear(this.weights);
    const G = this.weights = new THREE.Group(); this.group.add(G);
    const size = world(0,500).distanceTo(world(1600,500))/1600;
    // A low brass pocket compass. Sample the actual lie of this part of the
    // hood, including the fall at the sides, rather than assuming a level top.
    const center = world(73,620), axis = world(25,620).sub(world(121,620)).normalize();
    const normal = world(73,572).sub(world(73,668)).cross(axis).normalize();
    if (normal.dot(up)<0) normal.negate();
    const B = fittings(G,!this.lite), brass = "#c89649";
    B.round("#322d25",0,5,0,59,12,59);
    B.round(brass,0,13,0,58,7,58);
    B.round("#162d2b",0,17,0,51,2,51);
    for (let i=0;i<24;i++) {
      const a = i*Math.PI/12;
      B.box(i ? "#e3d7ac" : "#ea4b26",42*Math.sin(a),18.6,42*Math.cos(a),i%6?2:5,1,i%6?5:12,0,a);
    }
    for (const s of [-1,1]) B.box(s>0?"#fc4925":"#fff2c6",5*s,20,16*s,10,3,33,0,.3);
    B.round(brass,0,22,0,7,5,7);
    const compass=B.finish(); compass.position.copy(center); compass.scale.setScalar(size);
    compass.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
    const rock = new THREE.DodecahedronGeometry(1,this.lite?0:1), r=seeded(137);
    const a=rock.attributes.position;
    for (let i=0;i<a.count;i++) {
      const x=a.getX(i), y=a.getY(i), z=a.getZ(i);
      a.setXYZ(i,x+.18*y,Math.max(-.44,y+.13*Math.sin(x*12+z*6)),z+.23*x);
    }
    const stone=fittings(G,!this.lite);
    stone.put(rock,"#786252",0,10,0,49,31,38,0,.38);
    const pebble=stone.finish(), colors=pebble.geometry.attributes.color;
    for (let i=0;i<colors.count;i+=3) {
      const k=.64+r()*.78;
      for(let j=i;j<i+3;j++) colors.setXYZ(j,colors.getX(j)*k,colors.getY(j)*k,colors.getZ(j)*k);
    }
    rock.dispose(); pebble.scale.setScalar(size); pebble.position.copy(world(1556,51));
  }
  table(on, nose = -2) {
    if (this.desk) { this._clear(this.desk); this.desk = null; } if (!on) return null; const D = this.desk = new THREE.Group(), T = TABLE, z = nose - T.gap - T.d / 2; this.group.add(D);
    const frame = fittings(D,!this.lite), trim = fittings(D,false);
    const metal = "#bfc6c6", rubber = "#292d2b", r=seeded(53);
    for (let i=0;i<14;i++) {
      const q=z-T.d/2+(i+.5)*T.d/14;
      frame.box(i%3?metal:"#b0b9bc",0,T.y-.011,q,T.w,.022,T.d/14-.003);
      if (!this.lite) for (let j=0;j<4;j++) {
        frame.box(j%2?"#939794":"#e4e6dc",(r()-.5)*1.55,T.y+.0003,q+(r()-.5)*.05,.02+r()*.095,.0004,.001,0,r()*.22);
      }
    }
    const a = Math.atan2(.72,T.y), L = Math.hypot(.72,T.y);
    for (const s of [-1,1]) {
      const x=s*(T.w/2-.08);
      frame.box("#707876",x,T.y-.042,z,.055,.04,T.d);
      trim.box("#35493e",s*(T.w/2-.009),T.y-.019,z,.022,.045,T.d+.006);
      trim.box("#cc9757",s*(T.w/2-.012),T.y+.004,z,.003,.002,T.d);
      for (const e of [-1,1]) {
        const X=x+e*.018;
        frame.box(metal,X,T.y/2,z,.031,L-.07,.032,e*a);
        trim.box(rubber,X,.034,z-e*.33,.046,.068,.048,e*a);
        trim.box("#4d5755",X,T.y-.061,z+e*.31,.048,.08,.056,e*a);
      }
      frame.round("#6b7474",x,T.y/2,z,.037,.09,.037,0,0,Math.PI/2);
      frame.round("#e1dcc9",x,T.y/2,z,.016,.098,.016,0,0,Math.PI/2);
    }
    frame.finish(); trim.finish();
    return { x: 0, y: T.y, z };
  }
  update(t) { this.time.value = t; }
  _clear(g) { g.removeFromParent(); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.dispose) o.dispose(); for (const m of [o.material]) if (m && m !== this.woodMat) m.dispose(); }); }
  dispose() { for (const g of [this.land, this.kiosk, this.desk, this.weights, this.stars]) if (g) this._clear(g); if (this.signs) this.signs.dispose(); for (const m of [this.wood, this.speck, this.tread, this.woodMat, this.strata]) m?.dispose(); this.group.removeFromParent(); }
}
