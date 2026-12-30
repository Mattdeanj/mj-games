// node tools/rig-hero/rigs/porsche-gt3-rs.mjs : builds client/games/rig-hero/models/porsche-gt3-rs.glb.
// Porsche 911 GT3 RS (992), drawn panel by panel (panels.mjs, coupe.mjs): wings that stand above a low bonnet, oval lamps let
// into them, the roof falling in one line to the tail over wide hips, and what the RS adds: two deep outlets in the bonnet,
// louvres over the front wheels, blades ahead of the rear ones, the swan-neck wing taller than the roof, the light bar and
// centre-lock wheels. Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
import { hull, loft, dome, cabin, write, fromArch, archLine, dense, footOf, liner, cockpit, lip, behind, under, airfoil, plane } from "../coupe.mjs";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import fs from "node:fs";
const font = new FontLoader().parse(JSON.parse(fs.readFileSync(new URL("../node_modules/three/examples/fonts/helvetiker_bold.typeface.json",import.meta.url))));

import {MeshoptSimplifier} from "../../../client/games/rig-hero/vendor/meshopt_simplifier.module.js";
await MeshoptSimplifier.ready;

const { sin, cos, abs, max, min } = Math;
const a0 = 1.46, a1 = 2.08, b0 = 2.92, b1 = 3.72;

// Ten paired forged spokes per rim and a single centre lock.
const wheels = (M, tw) => ({
  tw, rimR: tw > .3 ? .73 : .755, tread: "road", rimMat: M.rim, dish: 0.075, wall: 0, lip: 0.018, calMat: M.caliper,
  face: ({ put, lathe, xf, inR, h, R, rr }) => {
    const hub = inR * 0.24;
    for (let i = 0; i < 10; i++) for (const o of [-1, 1]) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 6, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, w = mix(inR * 0.071, inR * 0.043, smooth(0, 0.5, t)), top = p.getZ(k) > 0, z = top ? 0.004 - 0.03 * (1 - t) ** 1.5 + 0.012 * t : -0.03 - 0.02 * (1 - t); p.setXYZ(k, p.getX(k) * w * (top ? 0.6 : 1) + o * inR * mix(0.014, 0.119, smooth(.16,1,t)), mix(hub * 0.75, inR + 0.009, t), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 10), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.45, xf - 0.012], [hub * 0.95, xf - 0.012], [hub * 1.15, xf - 0.022], [hub * 1.15, xf - 0.05]], { n: 30 });
    lathe(M.lock, [[0, xf + 0.012], [hub * 0.34, xf + 0.012], [hub * 0.42, xf + 0.006], [hub * 0.6, xf - 0.002], [hub * 0.62, xf - 0.014]], { n: 24 });
    for (let i = 0; i < 12; i++) put(M.lock, new T.BoxGeometry(0.012, hub * 0.24, hub * 0.16).translate(xf + 0.004, hub * 0.5, 0).rotateX((i * PI) / 6));
    // Drill pattern shared with the brake disc draw. No holes through the hub.
    for(let i=0;i<24;i++) for(let j=0;j<4;j++){
      const d = new T.CircleGeometry(.0031,6).rotateY(PI/2).translate(h*.05+.0146,rr*(.46+.103*j),0);
      put(M.black,d.rotateX(i*PI/12+j*.063));
    }
    put(M.disc,new T.CircleGeometry(.012,8).rotateY(PI/2).translate(xf+.013,0,0));
    put(M.lock,new T.BoxGeometry(.002,.012,.009).translate(xf+.014,0,0));
    for (const i of [-1,1]) put(M.rim,new T.BoxGeometry(.002,.004,.016).translate(xf+.014,i*.006,0));

    const type=(word,size,material,map)=>{
      const g=new T.ShapeGeometry(font.generateShapes(word,size),2);
      g.computeBoundingBox();
      const mid=g.boundingBox.getCenter(new T.Vector3()), p=g.attributes.position;
      for(let i=0;i<p.count;i++) p.setXYZ(i,...map(p.getX(i)-mid.x,p.getY(i)-mid.y));
      g.computeVertexNormals(); put(material,g);
    };
    for(const [word,angle] of [["MICHELIN",0],["PILOT SPORT CUP 2",PI]]) {
      type(word,.015,M.lock,(u,v)=>{
        const r=R*.869+v, a=angle-u/(.87*R);
        return [h*1.033,r*cos(a),r*sin(a)];
      });
    }
    type("PORSCHE",.012,M.ink,(u,v)=>{
      const r=rr*.82*.84+v;
      return [h*.05+.0425,r*cos(-.9)+u*sin(-.9),r*sin(-.9)-u*cos(-.9)];
    });

  },
});

await truck("porsche-gt3-rs", {
  skin: false,
  after(root) {
    // The movable flap skips static AO. Give it the same colour attribute as the
    // shell so GLTFLoader shares one Paint instance for resprays and weather.
    if (!process.env.DRAFT) for (const mesh of root.getObjectByName("RSFlap").children) {
      const g = mesh.geometry;
      // Shade the underside slightly. gltfpack removes an all-white stream.
      const normals = g.attributes.normal, rgb = new Uint8Array(3 * normals.count);
      for (let i = 0; i < normals.count; i++) rgb.fill(normals.getY(i) < 0 ? 237 : 255, 3 * i, 3 * i + 3);
      g.setAttribute("color", new T.BufferAttribute(rgb, 3, true));
    }
    const seen = new Set();
    root.traverse(({geometry:g,material})=>{
      if(!g || seen.has(g) || g.index.count<4500 || material.transparent) return;
      seen.add(g);
      // Preserve the closely spaced sections that roll into the light strip.
      const source = [], retained = [], ix = g.index.array, pos = g.attributes.position;
      for (let i = 0; i < ix.length; i += 3) {
        const keep = material.name === "Paint" && pos.getZ(ix[i]) > 1.72 && pos.getY(ix[i]) < .88;
        (keep ? retained : source).push(ix[i], ix[i+1], ix[i+2]);
      }
      const goal=Math.floor(source.length*.68/3)*3;
      const [index]=MeshoptSimplifier.simplify(Uint32Array.from(source),g.attributes.position.array,3,goal,.00029,["LockBorder"]);
      g.setIndex(Array.from(index).concat(retained));
    });
  },
  mats: (mat) => ({
    rim: mat("Rim", 0xc41226, 0.45, 0.26, { clearcoat: 0.85, clearcoatRoughness: 0.16 }), carbon: mat("Carbon", 0x17181a, 0.2, 0.55, { clearcoat: 0.1, clearcoatRoughness: 0.4 }), accent: mat("Accent", 0xc8102e, 0.1, 0.4), caliper: mat("Caliper", 0xf2c40e, 0.2, 0.4), lock: mat("Lock", 0x262629, 0.6, 0.35),
    seal: mat("Seal", 0x0c0d0e, 0, 0.6), gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.16, { clearcoat: 1, clearcoatRoughness: 0.06 }), plate: mat("Plate", 0xe9e9e2, 0, 0.5),
    titanium: mat("Heat", 0x916647, .72, .33), ink: mat("CaliperInk", 0x18161a, .12, .42),
    gold: mat("Enamel", 0xefba49, .58, .28), shade: mat("Smoke",0x440915,.22,.19,{transparent:true,opacity:.32,depthWrite:false}),
    display: mat("LCD",0x79a1af,.1,.35,{emissive:0x84d4ff,emissiveIntensity:.7}),
  }),
  body: {
    s0: 0.06, s1: 4.54,
    plan: curve([[0.06, 0.68], [0.2, 0.84], [0.5, 0.915], [1.04, 0.935], [1.7, 0.9], [2.6, 0.905], [3.3, 0.95], [3.9, 0.95], [4.35, 0.9], [4.54, 0.8]]),
    shoulder: curve([[0.06, 0.55], [0.3, 0.66], [0.7, 0.77], [1.04, 0.8], [a0, 0.84], [2.2, 0.875], [3.0, 0.915], [3.5, 0.93], [4.0, 0.9], [4.35, 0.84], [4.54, 0.76]]),
    top: () => 0.8, rocker: 0.17, waist: 0.55, tuck: 0.07, tumble: 0.05, rs: 0.1, crownP: 2.2,
  },
  arch: { W: 0.368, H: 0.341, n: 2.02, rear: { W: 0.398, H: 0.407 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.2 }),
  wheel: null,
  wheels: function(M) { this.rearWheel = wheels(M, .335); return wheels(M, .275); },
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, letters } = P, UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1], both = [-1, 1]; thrifty(S);
    Object.assign(M.lens,{opacity:.24,roughness:.12,metalness:.15});
    M.glass.opacity=.43;
    M.carbon.color.setHex(0x25272c);
    M.carbon.roughness=.39;
    M.leather.color.setHex(0x414047);
    Object.assign(M.paint, { metalness: 0.05, roughness: 0.25, clearcoat: .86, clearcoatRoughness: .14 });
    const off = fromArch(arches, v.r);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.935], [0.6, 0.942], [1.04, 0.95], [1.5, 0.914], [2.0, 0.879], [2.5, 0.883], [2.92, .916], [3.24,.947], [3.54,.96], [3.81,.954], [4.0,.938], [4.57, 0.91]]);
    const width = (s, y) => wid(s) - 0.031 * clamp((0.5 - y) / 0.33) ** 2 - 0.018 * clamp((y - 0.5) / 0.25) ** 2 + 0.012 * (1 - smooth(0, 0.05, off(s, y)))
      - 0.033 * smooth(1.5, 1.75, s) * smooth(2.95, 2.6, s) * smooth(0.24, 0.42, y) * smooth(0.72, 0.5, y); // the hollow along the doors
    const H = hull({ zs, width, front: { at: curve([[0.13, 0.05], [0.22, 0.012], [0.32, 0], [0.42, 0.008], [0.5, 0.04], [0.56, 0.11], [0.6, 0.212], [0.63, 0.29]]), D: 0.664, n: 2.77 }, back: { at: curve([[0.2, 4.44], [0.34, 4.53], [0.5, 4.565], [0.68, 4.555], [0.78, 4.54], [0.83, 4.52], [0.88, 4.49]]), D: 0.6, n: 2.5 } });
    const SEAM = 0.6; // the bumper's upper edge, and where the loft's own shape begins
    const yc = curve([[.212,.60],[.29,.635],[.38,.683],[.5,.752],[.65,.815],[.82,.846],[1.04,.858],[1.32,.864],[1.65,.89],[2.24,.916],[2.7,.927],[3.02,.963],[3.38,.985],[3.56,.991],[3.75,.982],[3.96,.949],[4.24,.88],[4.5,.85]]);
    const fc = curve([[0.22, 0.6], [0.4, 0.882], [0.6, 0.837], [1.04, 0.78], [1.6,.835],[1.89,.866],[2.2,.866],[2.62,.862],[2.85,.82],[3.3,.758],[3.57,.744],[4.0,.704], [4.5, 0.7]]);
    const yv = curve([[0.22, 0.602], [0.3, 0.64], [0.4, 0.678], [0.5, 0.697], [0.8, 0.765], [1.04, 0.782], [1.3, 0.848], [1.6, 0.885], [2.8,.926],[3.4,.96],[3.7,.954],[3.94,.94],[4.2,.882], [4.4, 0.868], [4.5, 0.858]]);
    const fv = curve([[0.22, 0.35], [0.4, 0.56], [0.6, 0.552], [1.04, 0.63], [1.6, 0.66], [4.5, 0.5]]);
    const ym = curve([[0.22, 0.6015], [0.3, 0.638], [0.4, 0.679], [0.5, 0.702], [0.8, 0.769], [1.04, 0.801], [1.3, 0.866], [1.6, 0.9], [2.8, 0.96], [3.4,.975],[3.7,.963],[3.94,.944],[4.2,.887], [4.4, 0.874], [4.5, 0.864]]);
    const Lf = loft({ zs, after:(s,[x,y])=>{
      if(y<=SEAM || s>.98) return [x,y];
      const k=smooth(.6,.642,y)*smooth(.464,.652,x)*smooth(.922,.806,x)*smooth(.29,.39,s)*smooth(.804,.577,s);
      return [x,mix(y,.762+.689*(s-.54)-.81*(s-.54)**2-.62*(x-.693)**2,k*.76)];
    }, lens: [0.2, 0.23, 0.15, 0.16, 0.14, 0.55], points: (s) => {
      const x2 = H.side(s, SEAM), xc = x2 * fc(s), y = yc(s);
      return [[H.side(s, 0.17), 0.17], [H.side(s, 0.38), 0.38], [x2, SEAM], [mix(xc, x2, .70-.07*smooth(2.74,3.35,s)), mix(SEAM, y, .66+.077*smooth(2.74,3.35,s))], [xc, y], [x2 * fv(s), yv(s)], [0, ym(s)]];
    } });
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, 2)]);
    const top = Lf.top(2), side = H.at;
    // Bow the roof past the B pillar. The backlight runs between the crowns
    // of the two rear fenders and down to the engine grille.
    const D = dome({zs, f:[1.34,2.05], b:[4.104,3.181], X:[.778,.579],
      DF:[.62,.36], DB:[.818,.425], nF:2.5,nB:2.53,
      xs:s=>1-.056*smooth(2.55,3.78,s),
      belt:curve([[1.3,.85],[1.6,.885],[2.2,.908],[2.8,.927],[3.2,.95],[3.55,.964],[4.105,.926]]),
      gut:curve([[2.05,1.228],[2.39,1.257],[2.56,1.255],[2.764,1.238],[2.99,1.207],[3.181,1.172]]),
      crown:.058,mid:2.504,p:2.18});
    const fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    // ------------------------------------------------------------------ the bumper: one skin round the nose to the wheels
    const Y0 = 0.2, ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y];
    const arF = archLine(c, 0, 0.004, (s, y) => s < arches[0].c && y > Y0 + 0.02 && y < SEAM - 0.01);
    const mouth = fillet([[-.557,.216],[.557,.216],[.508,.405],[-.508,.405]],.044,5),
      duct = fillet([[.604,.216],[.853,.227],[.829,.469],[.56,.434],[.572,.401]],.019,4),
      slot = fillet([[.58,.467],[.81,.493],[.816,.50],[.57,.485]],.004,3);
    const nh = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => nx(x, y));
    const face = { two: false, out: FW, gu: 0.045, gv: 0.028 };
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)];
    { // both halves in one, so that no seam runs down the middle
      const right = [[ns(0.64, Y0)[0], Y0], ...arF.map(([s, y]) => ns(s, y)), ns(archLine(c,0,.004,(s,y)=>s<arches[0].c&&y>SEAM+.006)[0][0]-.005, SEAM - 0.0008)], left = right.map(([u, y]) => [-u, y]).reverse();
      panel(M.paint, [...right, ...left], H.nose, { ...face, out: outN, holes: [mouth, duct, slot, duct.map(([x, y]) => [-x, y]), slot.map(([x, y]) => [-x, y])].map(nh), th: 0.006, r: 0.002, rs: 3 });
      band(M.gloss,nh(slot),H.nose,.005,.012,{...face,two:true,lift:.004,th:.009,r:.001});
      panel(M.day,nh(slot),H.nose,{...face,two:true,lift:.001,th:.006,r:.001});
      for(const q of [mouth,duct]) band(M.carbon,nh(q),H.nose,.011,.002,{...face,two:q===duct,lift:.004,th:.012,out:outN,r:.002});
    
      for (const q of [mouth,duct,duct.map(([x,y])=>[-x,y])]){
        const pts=nh(q);
        S.sheet(M.carbon,[...pts,pts[0]].map(([u,y])=>{const p=H.nose(u,y);return [p,[p[0]*.927,y,p[2]+.102]];}),{from:[0,.3,zs(1.1)],inside:true});
      }
      panel(M.black,nh(slot),H.nose,{...face,two:true,lift:-.013,th:.004,r:0});
    }
    // ------------------------------------------------------------------ bonnet and front wings
    const BE = [[0, 0.214], [.2,.216],[.356,.234],[.418,.252],[.437,.278],[.481,.45], [0.505, 0.62], [0.53, 0.9], [0.58, 1.2], [0.625, 1.42]]; // half its outline: [x, s]
    const bs = [0.23, 0.25, ...fine(0.27, 1.5, 0.035)], bx = fine(-0.63, 0.63, 0.045);
    const be = dense(BE, 0.05), cowl = (x) => 1.4 + 0.1 * (abs(x) / 0.625) ** 2;
    const bon = [...be, ...seq(9, (i) => { const x = mix(0.625, 0, i / 8); return [x, cowl(x) - 0.02]; }).slice(1)];
    // the two deep outlets, each with its blades, and the badge
    const vent = fillet([[.105,.993],[.11,.584],[.383,.577],[.45,.99]], 0.03, 4), ventL = vent.map(([x, s]) => [-x, s]);
    panel(M.paint, [...bon, ...bon.slice(1, -1).reverse().map(([x, s]) => [-x, s])], top, { two: false, out: UP, gu: bx, gv: bs, r: 0.003, holes: [vent, ventL], th: 0.03 });
    band(M.carbon, vent, top, 0.012, 0, { two: true, out: UP, th: 0.05, lift: 0.002, r: 0.002, gu: 0.08, gv: 0.08 });
    S.sheet(M.black, seq(7, (i) => seq(5, (j) => { const s = mix(0.61, 1.02, i / 6), x = mix(0.05, 0.46, j / 4), p = top(x, s); return [x, p[1] - 0.02 - 0.13 * (1 - i / 6) ** 1.2, p[2]]; })), { two: true, from: [0, 0, zs(0.8)] });
    for (const sx of both) { for (let i = 0; i < 2; i++) { const s = 0.79 + i * 0.09, p = top(0.27, s); S.box(M.carbon, sx * 0.265, p[1] - 0.026, p[2], 0.33, 0.006, 0.07, { rx: 0.42 }); } }
    // Inner strakes rise out of the radiator exit ramps.
    for(const sx of both){
      S.extrude(M.carbon,fillet([[zs(.58),.696],[zs(.99),.773],[zs(1.09),.842],[zs(.77),.811]],.013,3),.066,{plane:"zy",at:sx*.142-.033,bevel:.003});
      S.bar(M.carbon,[sx*.175,.705,zs(.59)],[sx*.213,.818,zs(1.04)],.017,.034,{bev:.004});
    }
    const shield=fillet([[-.029,.385],[.029,.385],[.024,.351],[0,.33],[-.024,.351]],.006,3);
    panel(M.gold,shield,top,{out:UP,two:false,lift:.003,th:.004,r:.001});
    for(const x of [-.016,.016]) for(let i=0;i<3;i++) panel(i===1?M.accent:M.gloss,rect(x,.36+.008*i,.013,.005),top,{two:false,out:UP,lift:.004,th:0,r:0});
    panel(M.gloss,rect(0,.357,.012,.02),top,{two:false,out:UP,lift:.005,th:0,r:0});
    const foot = footOf(D, zs, 0.03), DF0 = 1.63, DR0 = 2.74;
    // the wing: round the lamp, over the wheel with its louvres, down behind it where the air comes out past a blade
    const arW = archLine(c, 0, 0.004, (s, y) => (s < arches[0].c ? y > SEAM + 0.006 : y > 0.66)), lamp = seq(56, (i) => { const angle=i*PI/28, s=.54+.153*cos(angle), x=.693+.013*cos(angle)+.122*sin(angle); return [s,Lf.Vx(s,x,2)]; });
    const slot4 = seq(5, (i) => { const s = 0.93 + i * 0.062, a = Lf.Vx(s, 0.83, 2), b = Lf.Vx(s, 0.655, 2); return fillet([[s, a], [s + 0.041, a + 0.004], [s + 0.041, b], [s, b]], 0.008, 2); });
    const wo = { out: [1, 0.6, -0.2], gu: 0.026, gv: 0.027, r: 0.003 };
    panel(M.paint, [...on(dense([[0.25, SEAM + 0.001], [arW[0][0] - 0.005, SEAM + 0.001], ...arW, [1.425, 0.62], [1.515, 0.4], [1.49, 0.205], [DF0, 0.205], [DF0, 0.8]], 0.05)), ...tx([DF0, 1.6, 1.55, 1.5].map((s) => [foot(s) - 0.012, s])), ...tx([ ...be.slice().reverse().filter(([x]) => x > 0.35).map(([x, s]) => [x + 0.0035, s])])], Lf.surf, { ...wo, holes: [lamp, ...slot4], th: 0.013 });
    for (const q of slot4) panel(M.carbon, q.map(([s, w]) => [s + 0.018, w]), Lf.surf, { ...wo, lift: .009, th: 0.004, r: 0.001, gu: 9, gv: 0.06 });
    panel(M.carbon, on(fillet([[1.425, 0.2], [1.5, 0.2], [1.525, 0.42], [1.505, 0.64], [1.46, 0.6], [1.45, 0.4]], 0.01, 2)), Lf.surf, { ...wo, lift: -0.022, th: 0.05, r: 0.004 }); for (const y of [0.3, 0.4, 0.5]) { const p = side(1.485, y); S.box(M.black, p[0] - 0.012, y, p[2], 0.02, 0.006, 0.05, { two: true }); }
    // Rolled wheel lips continue through the front and rear bumper splits.
    for(const i of [0,1]){
      const profile=archLine(c,i,.005,(s,y)=>y>.207,56);
      const rows=profile.map(([s,y])=>{
        const point=Lf.surf(s,V(s,y)), radial=Math.atan2(max(0,y-v.r),s-arches[i].c);
        return [[point[0]-.026,y-.003,point[2]],[point[0]+.002,y,point[2]],
          [point[0]+.001,y+.009*sin(radial),point[2]+.009*cos(radial)]];
      });
      S.sheet(M.seal,rows,{two:true,from:[0,.35,zs(arches[i].c)]});
    }
    // the lamp: a dark bowl, four lights in it, a clear cover that swells a little proud of the wing
    {
      // The circular optical carrier sits in a swept aperture cut in the wing.
      const rim = lamp.map(([s,w])=>[Lf.surf(s,w)[0],s]);
      const lens = depth => (x,s) => {
        const p=top(x,s), t=(s-.54)/.153, u=(x-.693-.013*t)/.122;
        p[1]+=depth*max(0,1-t*t-u*u);
        return p;
      };
      const opt={out:UP,th:0,r:0,gu:.014,gv:.015};
      panel(M.gloss,rim,lens(-.045),opt);
      panel(M.lens,rim,lens(.016),{...opt,lift:.002});
      band(M.seal,rim,top,.005,.002,{...wo,out:UP,lift:.003,th:.019,r:.001});
      band(M.chrome,rim,top,.009,-.005,{...wo,out:UP,lift:-.007,th:.006,r:.001});
      for(const sx of both) {
        const carrier=(mat,x,y,z,r,d)=>S.put(mat,new T.CylinderGeometry(r,r*.91,d,20).rotateX(-.62),sx*x,y,zs(z));
        const y=top(.693,.54)[1]-.026;
        carrier(M.steel,.693,y,.54,.053,.026);
        carrier(M.gloss,.693,y+.011,.531,.046,.009);
        carrier(M.bowl,.693,y+.016,.527,.032,.006);
        S.ball(M.lens,sx*.693,y+.015,zs(.527),.033,{n:14,sy:.69});
        for(const j of both) for(const k of both) {
          const s=.54+.065*j,x=.693+.006*j+.052*k, yy=top(x,s)[1]-.013;
          carrier(M.bowl,x,yy,s,.023,.027);
          carrier(M.day,x,yy+.013,s-.009,.015,.006);
        }
      }
    }
    // ------------------------------------------------------------------ door, sill, the hips behind it
    const inn = (s) => (s < 3.26 ? min(foot(s)-.012,.76) : mix(min(foot(3.26)-.012,.76),.512,smooth(3.26,3.748,s)));
    const edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; }), so = { out: [1, 0.5, 0], gu: 0.06, gv: 0.04, r: 0.004 };
    panel(M.paint, fillet([...on(dense([[DF0 + 0.006, 0.205], [DR0 - 0.1, 0.205]])), ...on(dense([[DR0 - 0.02, 0.3], [DR0, 0.5], [DR0, 0.8]])), ...tx(edge(DR0, DF0 + 0.006, 12))], 0), Lf.surf, { ...so, th: 0.025 });
    { const h = on(rect(2.56, 0.755, 0.163, 0.038, 0.015, 4)); panel(M.black, grow(h, 0.003), Lf.surf, { ...so, lift: 0.0006, th: 0.002, r: 0 }); panel(M.paint, h, Lf.surf, { ...so, lift: 0.003, th: 0.004, r: 0.002 }); }
    // Close the belt rail where the lower edge of the glasshouse stands
    // slightly proud of the door pressing. Both edges follow their own skin.
    const waist=seq(57,i=>{
      const s=mix(1.565,3.313,i/56);
      let lo=0,hi=3;
      for(let j=0;j<27;j++){
        const u=(lo+hi)*.5;
        if(D.surf(u,0)[2]<zs(s))lo=u;else hi=u;
      }
      const p=D.surf(lo,0),x=inn(s),q=top(x,s);
      return [[p[0]-.007,p[1]+.004,p[2]],[p[0],p[1]-.001,p[2]],
        [mix(p[0],x,.67),mix(p[1],q[1],.67),p[2]],[x-.006,q[1]-.008,q[2]]];
    });
    S.sheet(M.paint,waist,{two:true,from:[0,.76,zs(2.37)]});
    const join = 3.96, arR = archLine(c,1,.004,(s,y)=>s<arches[1].c?y>.212:y>.523,56);
    const scoop = on(fillet([[2.874,.578],[2.94,.593],[3.135,.821],[3.119,.858],[3.005,.844],[2.952,.796]], 0.027, 5));
    panel(M.paint, [...on(dense([[DR0 - 0.093, 0.205], ...arR, [arR.at(-1)[0]+.006,.52],[join,.52],[join,.7],[join,.827]], 0.05)),  ...tx(edge(join,DR0+.006,42)), ...on(dense([[DR0 + 0.006, 0.8], [DR0 + 0.006, 0.5], [DR0 - 0.014, 0.3]]).slice(0))], Lf.surf, { out: (p) => [p[0], 0.5, max(0, p[2] - 1.2)], gu:.032,gv:.025,r:.0015, holes: [scoop], th: 0.025 });
    band(M.carbon, scoop, Lf.surf, 0.008, 0.003, { ...so, r:.001, lift: 0.004, th: 0.05 });
    panel(M.black,scoop,Lf.surf,{...so,lift:-.027,th:.003,r:0});
    panel(M.carbon,on(fillet([[2.97,.224],[3.1,.212],[3.098,.51],[3.04,.534]],.012,3)),Lf.surf,{...so,lift:.016,th:.024,r:.005});
    // Carbon frames across the five open extraction slots.
    for (const q of slot4) band(M.carbon,q,Lf.surf,.005,.01,{...wo,lift:.006,th:.011,r:.001});
    panel(M.carbon,on(fillet([[1.417,.199],[1.53,.199],[1.486,.596],[1.416,.655]],.01,3)),Lf.surf,{...wo,lift:.012,th:.028,r:.001});
    const to={two:false,out:outT,gu:.05,gv:.025,r:.004},rear={...to,gu:.032,r:.002};
    // Each station runs from the sloping engine lid, over the small kick at
    // its edge, down into the lamp recess, then out to the bumper's crown.
    // The last stations turn through the corner to the wheel opening.
    const lipX = Lf.surf(join,V(join,.827))[0];
    const station = u => {
      const q=abs(u), e=smooth(.66,1,q), x=.87*sin(q*1.43);
      const z=4.474-.101*q*q-.328*q**4.55, h=.836-.006*q*q-.005*e;
      const bottom=.772-.039*smooth(.366,.453,q)+.083*smooth(.806,1,q);
      return {x,z,h,bottom,e,q};
    };
    const span=(fn,n=108)=>seq(n+1,i=>fn(i*2/n-1));
    const row=(u,y,z,dx=0)=>{
      const {x,e}=station(u);
      return [Math.sign(u)*(x+dx*e),y,zs(z)];
    };
    const deck=(u,t)=>{
      const {q,x,z,h,e}=station(u), w=lipX*sin(q*PI/2);
      const start=top(w,join)[1], end=h+.031*(1-e);
      const fall=(start-top(w,join-.008)[1])/.008;
      const l=z-.04-join;
      const height=mix(start,end,t*t*(3-2*t))+fall*l*t*(1-t)**2-.134*l*t*t*(1-t);
      return [Math.sign(u)*mix(w,x,t),height,zs(join+l*t)];
    };
    // The grille starts at the base of the glass and continues onto the lid.
    panel(M.paint,rect(0,3.75,1.034,.427),top,{out:UP,two:false,r:.001,th:.012,gu:.05,gv:.035});
    const crown=span(u=>{
      const {z,h,e}=station(u);
      return [...seq(19,i=>deck(u,i/18)),row(u,h+.034*(1-e),z-.015),row(u,h+.03*(1-e),z+.004),
        row(u,h+.023*(1-e),z+.006),row(u,h+.018*(1-e),z-.003),row(u,h,z-.009),row(u,h-.004,z-.012,-.002)];
    });
    S.sheet(M.paint,crown,{from:[0,.6,zs(3.84)]});
    const cover=(x,s)=>{
      if(s<join)return top(x,s);
      let u=Math.asin(x/lipX)*2/PI;
      for(let j=0;j<4;j++)u+=(x-deck(u,(s-join)/(station(u).z-.04-join))[0])*.78;
      return deck(u,(s-join)/(station(u).z-.04-join));
    };
    // Small upturned lip above the light, fading to nothing at the quarters.
    S.sheet(M.paint,seq(51,i=>{
      const u=(i-25)/25, x=.589*u, s=4.341-.11*u*u;
      const p=cover(x,s), y=p[1],h=.057*(1-.39*u*u)*smooth(1,.86,abs(u));
      return [[x,y-.012,zs(s-.102)],[x,y+.004,zs(s-.059)],[x,y+h*.43,zs(s-.014)],
        [x,y+h-.002,zs(s+.014)],[x,y+h,zs(s+.023)],[x,y+h-.006,zs(s+.026)],
        [x,y+.009,zs(s+.014)],[x,y-.014,zs(s+.033)]];
    }),{from:[0,.865,zs(4.25)]});
    const grate=(x,s)=>{const p=cover(x,s);p[1]+=.023;return p;};
    panel(M.gloss,fillet([[-.465,3.825],[.465,3.825],[.422,4.079],[-.422,4.079]],.022,4),grate,
      {two:false,out:UP,gu:.04,gv:.027,r:.003,th:.033});
    for(let i=-18;i<=18;i++){
      const x=i*.022;
      const sticks=seq(7,j=>{const p=grate(x,3.836+j*.038);p[1]+=.006;return p;});
      S.tube(abs(i)<2?M.tail:M.carbon,sticks,.008,{n:6});
    }
    // A single swept optical band. Each outer lens dives below the light
    // guide, pinching to a point where the fender turns away.
    const light=(u,t,d=0)=>{
      const {z,h,bottom,e,q}=station(u);
      return row(u,mix(bottom,h,t),z-.014+d*(1-e)+.009*(1-t),d+.012*(1-t));
    };
    const strip=(mat,lo,hi,d,extent=1)=>S.sheet(mat,span(u=>[light(u*extent,lo,d),light(u*extent,hi,d)]),
      {from:[0,.72,zs(3.6)]});
    strip(M.gloss,0,1,.001);
    strip(M.shade,.016,.995,.006);
    strip(M.steel,.902,.919,.004);
    // The guide follows the brow rather than the scalloped bottom of the lens.
    S.sheet(M.tail,span(k=>{
      const u=k*.938,{h,bottom}=station(u);
      return [.027,.015].map(d=>light(u,1-d/(h-bottom),.009));
    }),{from:[0,.72,zs(3.6)]});
    for(const sx of both){
      for(const [t,mat] of [[.112,M.steel],[.205,M.gloss],[.277,M.tail]]){
        S.sheet(mat,seq(32,i=>{
          const u=sx*(.398+.45*i/31);
          return [light(u,t,.008),light(u,t+.048,.008)];
        }),{from:[0,.71,zs(3.6)]});
      }
    }
    for (const sx of both) for(let i=0;i<9;i++){
      const u=.788+i*.017;
      S.sheet(M.steel,[[light(sx*u,.09,.005),light(sx*(u+.019),.48,.005)],
        [light(sx*(u+.004),.09,.005),light(sx*(u+.023),.48,.005)]],{from:[0,.72,zs(3.6)]});
    }
    const bumper=u=>{
      const {x,z,h,bottom,e,q}=station(u);
      const at=(y,d,w)=>row(u,y,z+d*(1-.61*e),w);
      return [light(u,0,.001),at(bottom-.004,.006,.014),at(bottom-.012,.012,.016),
        at(.698+.07*e,.034,.023),at(.679+.027*e,.073,.042),
        at(.665+.013*e,.088,.053),at(.639,.097,.06),
        at(.619-.007*e,.098,.062),at(.598-.019*e,.0981,.064),at(.575-.024*e,.0975,.065),at(.557-.025*e,.096,.066),
        at(.547-.026*e,.092,.061),at(.539-.026*e,.056,.053)];
    };
    S.sheet(M.paint,span(bumper),{from:[0,.48,zs(3.71)]});
    // Continue around each outer shoulder and into the original arch.
    for(const sx of both){
      const rim=[deck(sx,0),...seq(10,i=>deck(sx,(i+1)/10)),light(sx,1),...bumper(sx)];
      const boundary=rim.map((p,i)=>{
        const y=i<=11?.827:p[1],q=Lf.surf(join,V(join,y));return [q[0]*sx,y,q[2]];
      });
      S.sheet(M.paint,rim.map((p,i)=>seq(9,j=>{
        const t=j/8,b=boundary[i];
        return [mix(p[0],b[0],t)+sx*.006*sin(t*PI),mix(p[1],b[1],t),mix(p[2],b[2],t)];
      })),{from:[0,.6,zs(3.6)]});
    }
    write(P,M.plate,"PORSCHE",k=>{
      const p=light(Math.asin(k/.87)/1.43,.242,.011);
      return {p,right:[1,0,0]};
    },{size:.021,gapX:.038,depth:.002});
    letters(M.accent,"GT3 RS",[0,.714,zs(4.501)],{size:.024,gapX:.003,depth:.003,up:[0,1,-.55]});

    // Recessed plate and cooling slots. The centre of the valance steps in above the diffuser.
    const low=(u,y)=>{const p=H.tail(u,y);return [p[0],y,p[2]-.02-.016*smooth(.41,.26,y)];};
    const reg=rect(0,.425,.478,.169,.02,4), pipes=rect(0,.257,.322,.122,.049,4);
    const ventR=fillet([[.364,.34],[.61,.329],[.63,.398],[.49,.414]],.017,4);
    const lipU=H.tailS(4.04,.38);
    panel(M.carbon,rect(0,.356,2*lipU,.36,.008,2),low,{...to,holes:[reg,pipes,ventR,ventR.map(([u,y])=>[-u,y])],th:.053});
    behind(S,M.black,H.tail,.19,.555,1.06,zs(3.6),.21);
    S.box(M.gloss,0,.425,zs(4.467),.474,.166,.046,{b:.012});
    S.box(M.plate,0,.425,zs(4.494),.405,.117,.012,{b:.005});
    letters(M.gloss,"S GT 525",[.012,.417,zs(4.501)],{size:.054,gapX:.004,depth:.001});
    S.box(M.steel,-.181,.424,zs(4.502),.036,.116,.003);
    for(const sx of both){
      const x=sx*.069;
      S.lathe(M.titanium,[[.044,zs(4.165)],[.053,zs(4.48)],[.054,zs(4.536)]],{axis:"z",x,y:.251,n:32});
      S.lathe(M.chrome,[[.053,zs(4.489)],[.056,zs(4.54)],[.054,zs(4.55)],[.049,zs(4.55)],[.047,zs(4.50)]],{axis:"z",x,y:.251,n:36});
      S.disc(M.black,x,.251,zs(4.485),.049,.009);
      S.rod(M.steel,[x,.25,zs(4.31)],[sx*.33,.32,zs(3.93)],.044,{n:12});
      for(let i=0;i<4;i++){
        const w=.208+.142*i;
        S.extrude(M.carbon,fillet([[zs(3.83),.119],[zs(4.29),.174],[zs(4.501),.256],[zs(4.36),.281],[zs(3.87),.207]],.012,2),.012,{plane:"zy",at:sx*w-.006,bevel:.001});
      }
      panel(M.accent,rect(sx*.481,.367,.213,.03,.008,3),low,{...rear,lift:.006,th:.018});
      for(let j=0;j<6;j++) panel(M.trim,rect(sx*.524,.323+.019*j,.293,.004),low,{...to,lift:-.03,th:.008,r:0});
      // The white bumper falls down either side of the black rear apron.
      const corner=(u,y)=>{
        const p=H.tail(u,y),r=smooth(.3,.586,y);
        return [p[0]+.01,y,p[2]+.017-.014*(1-r)];
      };
      if(sx>0) panel(M.paint,fillet([[.528,.558],[.57,.508],[.63,.289],[.836,.27],[1.018,.517],[1.036,.55],[.572,.565]],.021,4),corner,
        {out:outT,gu:.023,gv:.028,th:.045,r:.007,two:true});
      S.extrude(M.carbon,fillet([[zs(3.95),.168],[zs(4.229),.2],[zs(4.139),.53],[zs(3.923),.509]],.022,3),.024,{plane:"zy",at:sx*.938-.012,bevel:.003});
    }
    // Wrap the lower edges of the diffuser into the rear wheel blades.
    for(const sx of both){
      S.sheet(M.carbon,seq(19,i=>{
        const k=i/18,x=sx*(.178+.757*k),s=4.544-.429*k**3;
        return [[x,.328-.071*k,zs(s-.08)],[x,.312-.063*k,zs(s)],[x,.296-.055*k,zs(s+.012)],[x,.275-.061*k,zs(s-.017)],[x,.234-.059*k,zs(s-.104)],[x,.19-.026*k,zs(s-.31)]];
      }),{from:[0,.41,zs(3.88)]});
    }
    S.box(M.carbon,0,.195,zs(4.195),1.36,.028,.68,{rx:-.229,b:.006});
    S.box(M.trim,0,.32,zs(4.515),.408,.022,.081,{b:.007});
    S.box(M.black,0,.254,zs(4.463),.39,.124,.034,{b:.013});
    for (const sx of both) {
      S.bar(M.trim,[sx*.165,.202,zs(4.494)],[sx*.209,.311,zs(4.539)],.024,.034,{bev:.006});
      S.box(M.carbon,sx*.835,.217,zs(4.113),.165,.044,.317,{ry:-sx*.38,rx:-.117,b:.012});
    }

    // ------------------------------------------------------------------ the wing on its swan necks
    const sw=4.102, yw=1.252, pivot=4.356;
    plane(S,M.carbon,zs,.895,sw,yw,airfoil(.274,.125,.049),.093,x=>[.016*(x/.895)**2,-.009*(x/.895)**2]);
    const wingTip=fillet([[zs(4.07),1.178],[zs(4.338),1.196],[zs(4.562),1.304],[zs(4.562),1.382],[zs(4.269),1.358],[zs(4.142),1.304]],.026,4);
    const neck=fillet([[zs(3.864),.93],[zs(4.118),.917],[zs(4.019),1.028,.072],[zs(4.077),1.24,.055],[zs(4.128),1.285,.024],[zs(4.185),1.285],[zs(4.19),1.244],[zs(4.27),1.246],[zs(4.262),1.316,.018],[zs(4.1),1.341,.06],[zs(4.025),1.292,.042],[zs(3.948),1.12,.087]],.006,4);
    for(const sx of both) {
      S.extrude(M.carbon,neck,.023,{plane:"zy",at:sx*.355-.0115,bevel:.003});
      S.extrude(M.carbon,wingTip,.014,{plane:"zy",at:sx*.901-.007,bevel:.002});
      S.box(M.gloss,sx*.355,.957,zs(4.005),.062,.047,.257,{rx:.114,b:.014});
      S.box(M.steel,sx*.355,1.269,zs(4.222),.042,.035,.086,{b:.005});
      for(const [z,y] of [[4.098,1.305],[4.209,1.298],[4.245,1.294],[3.989,.963],[3.982,.991]])
        S.disc(M.steel,sx*.355,y,zs(z),.007,.033,{axis:"x",n:8});
      for(const [z,y] of [[4.168,1.237],[4.258,1.24],[pivot,1.285]])
        S.disc(M.steel,sx*.899,y,zs(z),.007,.029,{axis:"x",n:8});
      S.disc(M.steel,sx*.355,1.285,zs(pivot),.014,.054,{axis:"x"});
      S.bar(M.gloss,[sx*.355,1.285,zs(pivot)],[sx*.355,1.29,zs(4.235)],.022,.019,{bev:.003});
      letters(M.accent,"RS",[sx*.91,1.256,zs(4.39)],{right:[0,0,-sx],size:.059,depth:.001});
    }

    // ------------------------------------------------------------------ splitter, sills, mirrors, roof fins, wipers, lettering
    lip(S, M.carbon, H.nose, 0.205, { yb: v.hApp, h: 0.016, u: H.noseS(0.6, 0.205), out: 0.035 }); panel(M.carbon, rect(0,.178,2*H.noseS(.62,.18),.04,.004,2), H.nose, { ...face, out: outN, lift: -0.012, th: 0.03, gu: 0.06 });
    for (const sx of both) { S.box(M.carbon, sx * 0.905, 0.205, zs(0.47), 0.008, 0.1, 0.2, { b: 0.003, ry: -sx * 0.18 }); }
    for(let i=0;i<12;i++) {
      const y=.222+i*.0155, w=.59-i*.005;
      S.box(M.steel,0,y,zs(.092),2*w,.002,.008);
    }
    for(let i=-32;i<=32;i++) S.box(i%10===0?M.trim:M.carbon,i*.017,.31,zs(.088),i%10===0?.006:.002,.186,.01);
    for(const sx of both){
      S.bar(M.carbon,[sx*.599,.209,zs(.117)],[sx*.55,.412,zs(.113)],.034,.015,{bev:.003});
      S.extrude(M.carbon,fillet([[zs(.449),.158],[zs(.62),.157],[zs(.646),.49],[zs(.563),.387]],.017,3),.018,{plane:"zy",at:sx*.935-.009,bevel:.002});
    }
    behind(S, M.black, H.nose, 0.18, 0.58, 0.98, zs(1.2), 0.11);
    panel(M.carbon, dense([[1.47, 0.125], [3.08, 0.125], [3.08, 0.2], [1.47, 0.2]], 0.2), (s, y) => [H.side(s, 0.205) + 0.03 - 0.25 * max(0, y - 0.15), y, zs(s)], { gu: 0.2, gv: 0.03, th: 0.03, r: 0.006 }); 
    for (const sx of both) { const [x, y, z] = Lf.surf(1.86, Lf.Vx(1.86, 0.755, 2)); S.bar(M.carbon, [sx * (x - 0.01), y - 0.012, z + 0.02], [sx * (x + 0.104), y + 0.075, z - 0.01], 0.07, 0.014, { bev: 0.005, up: [0, 0, 1] }); S.box(M.paint, sx * (x + 0.151), y + 0.105, z - 0.02, 0.174, 0.096, 0.113, { b: 0.046, seg: 5, ry: sx * 0.16 }); S.box(M.black, sx * (x + 0.15), y + 0.062, z - 0.012, 0.17, 0.034, 0.085, { b: 0.015, ry: sx * 0.16 }); S.box(M.chrome, sx * (x + 0.15), y + 0.106, z + 0.036, 0.14, 0.071, 0.004, { ry: sx * 0.16 }); 
      const fin=seq(12,i=>D.surf(1.05+i*.079,D.GT+.113));
      const profile=fin.map(([x,y,z],i)=>[z,y+.003+.018*sin(PI*i/11)]).concat(fin.slice().reverse().map(([x,y,z])=>[z,y-.004]));
      S.extrude(M.carbon,profile,.009,{plane:"zy",at:sx*fin[0][0]-.0045,bevel:.001});
    }
    for (const [x, tx1] of [[-0.05, -0.55], [0.5, 0.02]]) { const on2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.8, p[2] - o * 0.6]; }; S.rod(M.black, on2(x, 0.9, 0.012), on2(tx1 + 0.12, 0.935, 0.022), 0.006, { n: 6 }); const a = on2(tx1 - 0.02, 0.928, 0.012), m = on2(tx1 + 0.22, 0.952, 0.013), b = on2(tx1 + 0.45, 0.958, 0.012); S.bar(M.black, a, m, 0.01, 0.014, { bev: 0 }); S.bar(M.black, m, b, 0.01, 0.014, { bev: 0 }); }
    // Slanted, two-colour sill graphic follows the hollow of the door on both sides.
    for(const sx of both) {
      const at=(u,v)=>{const s=2.205-sx*(u+.062*v),y=.278+v*.137;return [sx*(Lf.surf(s,V(s,y))[0]+.004),y,zs(s)];};
      const mark=(m,path,high=false)=>panel(m,path,at,{out:[sx,0,0],two:false,gu:.055,gv:.22,th:0,r:0,lift:high?.0022:0});
      mark(M.accent,[[-.567,0],[.562,0],[.562,.51],[-.567,.51]]);
      const glyphs=[
        [[1,.97],[.16,.97],[0,.81],[0,.12],[.14,0],[.99,0],[.99,.56],[.46,.56],[.46,.39],[.73,.39],[.73,.19],[.28,.19],[.28,.8],[1,.8]],
        [[0,.97],[1,.97],[1,.8],[.64,.8],[.64,0],[.36,0],[.36,.8],[0,.8]],
        [[0,.97],[.85,.97],[1,.83],[1,.6],[.85,.49],[1,.39],[1,.12],[.86,0],[0,0],[0,.19],[.72,.19],[.72,.4],[.28,.4],[.28,.57],[.72,.57],[.72,.8],[0,.8]],
        [[0,0],[0,.97],[.86,.97],[1,.84],[1,.52],[.84,.39],[.66,.39],[1,0],[.74,0],[.37,.44],[.37,.54],[.81,.54],[.81,.81],[.19,.81],[.19,0]],
        [[1,.97],[.14,.97],[0,.82],[0,.55],[.13,.42],[.79,.42],[.79,.16],[0,.16],[0,0],[.86,0],[1,.13],[1,.44],[.88,.57],[.21,.57],[.21,.81],[1,.81]]
      ];
      for(const [i,path] of glyphs.entries()) {
        const shape=path.map(([x,y])=>[-.451+i*.174+x*.164+(i>2?.022:0),y]);
        mark(M.accent,shape);
        const bottom=[];
        for(let j=0;j<shape.length;j++){
          const [x,y]=shape[j],[u,v]=shape[(j+1)%shape.length];
          if(y<=.51) bottom.push([x,y]);
          if((v>.51)!=(y>.51)) bottom.push([mix(x,u,(.51-y)/(v-y)),.51]);
        }
        mark(M.plate,bottom,true);
      }
    }
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    liner(c, Lf, 0.5, 3.96, (s) => (s < 1.5 ? Lf.Vx(s, 0.5, 2) : Lf.Vx(s, s < 3.5 ? foot(s) - 0.03 : 0.5, 2)));
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.36, 1.42, i / 7), x = mix(-0.55, 0.55, j / 8), p = top(x, s); return [x, p[1] - 0.045 - (abs(x) < 0.5 && s > 0.55 && s < 1.08 ? 0.12 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.93, p[1] - 0.04, p[2]]; })), { two: true, inside: true, from: [0, 1.0, zs(2.4)] });
    cockpit(c, { s0: 1.4, s1: 3.3, floor: 0.2, cushion: 0.46, wheel: [-0.36, 0.79, 1.96], face: 2.41, rake: 0.38, dashY: 0.89, dashHalf: 0.72, door: (s, y) => { const h = min(y, 0.9); return [min(H.side(s, h), Lf.surf(s, V(s, min(h, yc(s) - 0.004)))[0]) - 0.055 - 0.09 * smooth(0.75, 0.93, h), h]; }, belts: M.accent, cage: [Object.assign([[0.66, 0.3, 2.86], [0.6, 0.86, 2.84], [0.5, 1.06, 2.8], [0.36, 1.11, 2.79], [0, 1.13, 2.79]], { two: true }), Object.assign([[0.46, 1.07, 2.8], [0.46, 0.9, 3.3]], { two: true }), Object.assign([[0.62, 0.6, 2.85], [0, 0.6, 2.85]], { two: true })] });
    // Return the window sills and dash ends into the door cards.
    for(const sx of both) {
      S.box(M.cabin,sx*.704,.84,zs(2.294),.098,.087,1.15,{rx:-.036,b:.016});
      S.bar(M.cabin,[sx*.66,.865,zs(1.725)],[sx*.724,.694,zs(1.83)],.103,.104,{bev:.015});
    }
    const dash=zs(1.809), hub=zs(1.96);
    S.box(M.gloss,0,.81,dash,.242,.116,.022,{b:.006,rx:-.16});
    for(let i=0;i<6;i++){
      S.box(i===0?M.accent:M.display,-.094+.037*i,.82,dash+.014,.021,.017,.002);
      S.box(M.steel,-.094+.037*i,.797,dash+.017,.024,.003,.002);
    }
    S.box(M.steel,0,.766,dash+.02,.209,.004,.002);
    // Join the door cards to the inside face of the curved daylight opening.
    S.sheet(M.cabin,seq(27,i=>{
      const s=mix(1.69,3.145,i/26), y=.865+.042*(s-1.61);
      const p=D.surf(D.at(s,max(s<2?.922:.95,y+.026))[0],.014);
      return [[.674,y-.069,zs(s)],[.686,y,zs(s)],[p[0]-.018,p[1]-.005,p[2]]];
    }),{two:true,from:[0,1.18,zs(2.3)],inside:true});
    // Instrument binnacle and five round instruments, central tach and shift marker.
    S.box(M.black,-.36,.88,dash,.36,.126,.028,{b:.014});
    for(let i=-2;i<=2;i++){
      const x=-.36+.068*i,y=.88,z=dash+.022,r=i?.029:.044;
      S.disc(M.gloss,x,y,z,r,.013,{n:32});
      S.ring(i?M.steel:M.accent,x,y,z+.008,r,.002,{n:28,k:4});
      for(let j=0;j<13;j++){
        const a=-2.27+j*.38;
        S.box(j>10?M.accent:M.display,x+r*.83*sin(a),y+r*.83*cos(a),z+.009,.0015,.005,.002,{rz:-a});
      }
      S.bar(M.accent,[x,y,z+.01],[x-r*.65,y-r*.32,z+.01],.002,.003,{bev:0});
    }
    S.box(M.accent,-.36,.95,hub-.071,.019,.035,.034,{rx:-.42,b:.005});
    S.disc(M.gloss,-.36,.8,hub+.019,.047,.014,{n:24});
    S.box(M.gold,-.36,.802,hub+.028,.019,.022,.003,{rx:-.42});
    for(const sx of both) {
      S.box(M.steel,-.36+sx*.131,.805,hub-.049,.023,.119,.01,{rx:-.42,rz:sx*.18});
      S.box(M.trim,-.36+sx*.094,.806,hub,.096,.04,.026,{b:.009,rx:-.42});
      for(let i=0;i<3;i++) S.disc(i?M.steel:M.accent,-.36+sx*(.071+i*.022),.807,hub+.016,.008,.007,{n:10});
      S.box(M.leather,sx*.297,1.191,zs(2.106),.342,.024,.116,{rx:-.25,b:.009});
      S.box(M.cabin,sx*.764,.706,zs(2.22),.058,.054,.48,{b:.019});
      S.bar(M.accent,[sx*.739,.739,zs(2.14)],[sx*.713,.667,zs(2.25)],.016,.022,{bev:.003});
      for(const j of both) {
        S.box(M.carbon,sx*.36+j*.081,.994,zs(2.62),.092,.051,.038,{rx:.38,b:.015});
        S.box(M.black,sx*.36+j*.081,.996,zs(2.603),.072,.027,.022,{rx:.38,b:.009});
        for(let i=0;i<15;i++) S.box(M.accent,sx*.36+j*.149,.47+i*.029,zs(2.398+i*.0116),.002,.013,.003,{rx:.38});
      }
      letters(M.plate,"GT3 RS",[sx*.36,1.087,zs(2.652)],{right:[-1,0,0],up:[0,.929,.371],size:.021,depth:.001});
      for(let i=0;i<5;i++)S.box(M.steel,sx*.064,.47,zs(2.04+i*.044),.019,.006,.026);
    }
    S.box(M.trim,0,.579,zs(2.056),.05,.076,.061,{rx:.27,b:.018});
    S.box(M.steel,0,.612,zs(2.069),.036,.008,.046,{b:.003});
    S.rod(M.black,[0,1.191,zs(1.998)],[0,1.125,zs(2.087)],.012);
    S.box(M.black,0,1.125,zs(2.087),.215,.063,.028,{b:.013});
    S.box(M.steel,0,1.125,zs(2.103),.197,.051,.005);

    under(c, { s0: 0.62, s1: 4.1, half: 0.84, y: 0.135 }); S.box(M.black, 0, 0.89, zs(3.52), 1.2, 0.03, 0.6);
    S.sheet(M.trim, seq(6, (i) => seq(13, (j) => { const s = mix(1.33, 1.63, i / 5), x = mix(-0.74, 0.74, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.5)] }); for (let i = 0; i < 22; i++) { const x = mix(-0.5, 0.5, i / 21), p = top(x, 1.4 + 0.1 * (x / 0.625) ** 2); S.box(M.black, x, p[1] - 0.012, p[2] - 0.012, 0.016, 0.004, 0.03); }
    cabin(S, P, D, { inner:M.cabin, paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.895], [0.3, 0.9], [0.62, 0.925], [0.654, 0.95], [0.475, 1.195], [0.44, 1.21], [0, 1.222]], back: [[0,.956],[.355,.958],[.459,.974],[.511,.999],[.478,1.042],[.416,1.113],[.347,1.145],[0,1.156]],
      sides: [
        {o:fillet([[1.68,.935],[2.626,.95],[2.716,1.206],[2.59,1.222],[2.396,1.232],[2.235,1.22],[2.13,1.198]],.025,4)},
        {o:fillet([[2.718,.955],[3.006,.971],[3.222,.996],[3.375,1.018],[3.37,1.056],[3.247,1.099],[3.066,1.153],[2.893,1.187],[2.791,1.202]],.032,4)}
      ]});
    // Gloss black divider between drop glass and the fixed quarter light.
    const divider=seq(17,j=>{
      const y=mix(.948,1.209,j/16),s=2.621+.09*j/16;
      return [s-.004,s+.107].map(z=>{const p=D.surf(...D.at(z,y));p[0]+=.004;return p;});
    });
    S.sheet(M.seal,divider,{two:true,from:[0,1,zs(2.72)]});
    c.part("RSFlap",()=>plane(S,M.paint,zs,.892,pivot,1.285,airfoil(.184,.104,.036),.245),[0,1.285,zs(pivot)]);
  },
});
