// node tools/rig-hero/rigs/corvette-zr1x.mjs : builds client/games/rig-hero/models/corvette-zr1x.glb.
// Chevrolet Corvette ZR1X (2026), drawn panel by panel (panels.mjs, coupe.mjs): the mid-engined Corvette with its cab well
// forward, a pointed nose, the bonnet that lets the air out through its middle, slim lamps swept up the wings, the
// boomerang intake behind each door, high haunches, the split back window with its spine, four angular tail lamps, four
// pipes in the middle and the tall wing. Overall sizes are the published ones; the shapes between are drawn by eye.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, T, PI } from "../truck.mjs";
import { panels, thrifty } from "../panels.mjs";
import { hull, loft, dome, cabin, write, fromArch, archLine, dense, footOf, liner, cockpit, lip, behind, under, airfoil, plane } from "../coupe.mjs";

import { FontLoader } from "three/addons/loaders/FontLoader.js";
import fs from "node:fs";
const font = new FontLoader().parse(JSON.parse(fs.readFileSync(new URL("../node_modules/three/examples/fonts/helvetiker_bold.typeface.json",import.meta.url))));

import {MeshoptSimplifier} from "../../../client/games/rig-hero/vendor/meshopt_simplifier.module.js";
await MeshoptSimplifier.ready;

const {sin,cos,abs,max,min}=Math;
const a0 = 1.22, a1 = 1.98, b0 = 2.5, b1 = 3.55;

// carbon wheel: five spokes that split in two before the rim
const wheels = (M, tw) => ({
  tw, rimR: tw > .3 ? .755 : .756, tread: "road", rimMat: M.rim, dish: .074, wall:0, lip: 0.018, calMat: M.caliper,
  face: ({ put, lathe, xf, inR, h, rr, R }) => {
    const hub = inR * 0.25;
    for (let i = 0; i < 5; i++) for (const o of [-1, 1]) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 7, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, w = mix(inR * 0.12, inR * 0.075, smooth(0, 0.45, t)), top = p.getZ(k) > 0, z = top ? 0.008 - 0.034 * (1 - t) ** 1.4 + 0.008 * t : -0.032 - 0.016 * (1 - t); p.setXYZ(k, p.getX(k) * w * (top ? 0.55 : 1) + o * inR * (0.039 + 0.272 * smooth(0.13, 1.07, t)), mix(hub * 0.7, inR + 0.003, t), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 5), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.42, xf - 0.006], [hub * 0.95, xf - 0.008], [hub * 1.12, xf - 0.02], [hub * 1.12, xf - 0.05]], { n: 30 });
    lathe(M.gloss, [[0, xf + 0.004], [hub * 0.34, xf + 0.004], [hub * 0.42, xf - 0.004], [hub * 0.42, xf - 0.02]], { n: 24 });
    for (let i = 0; i < 5; i++) put(M.steel, new T.CylinderGeometry(0.008, 0.0095, 0.014, 6).rotateZ(-PI / 2).translate(xf - 0.002, hub * 0.7, 0).rotateX(((i + 0.5) * 2 * PI) / 5));
    // Drill pattern shared with the brake disc draw. No holes through the hub.
    for(let i=0;i<24;i++) for(let j=0;j<4;j++){
      const d = new T.CircleGeometry(.0031,6).rotateY(PI/2).translate(h*.05+.0146,rr*(.46+.103*j),0);
      put(M.black,d.rotateX(i*PI/12+j*.063));
    }
    put(M.disc,new T.CircleGeometry(.016,14).rotateY(PI/2).translate(xf+.005,0,0));

    for (const i of [-1,1]) {
      put(i>0?M.rim:M.disc,new T.BoxGeometry(.0016,.007,.014).translate(xf+.006,.003,.007*i).rotateX(-i*.43));
    }

    const type=(word,size,material,map)=>{
      const g=new T.ShapeGeometry(font.generateShapes(word,size),2);
      g.computeBoundingBox();
      const mid=g.boundingBox.getCenter(new T.Vector3()), p=g.attributes.position;
      for(let i=0;i<p.count;i++) p.setXYZ(i,...map(p.getX(i)-mid.x,p.getY(i)-mid.y));
      g.computeVertexNormals(); put(material,g);
    };
    for(const [word,angle] of [["MICHELIN",0],["PILOT SPORT CUP 2 R",PI]]) {
      type(word,.015,M.rim,(u,v)=>{
        const r=R*.869+v, a=angle-u/(.87*R);
        return [h*1.038,r*cos(a),r*sin(a)];
      });
    }
    type("CORVETTE",.012,M.ink,(u,v)=>{
      const r=rr*.82*.84+v;
      return [h*.05+.0425,r*cos(-.9)+u*sin(-.9),r*sin(-.9)-u*cos(-.9)];
    });


    put(M.steel,new T.CylinderGeometry(.004,.005,.024,8).rotateZ(-PI/2).translate(xf+.006,inR-.009,0).rotateX(.56));
    for(let i=0;i<10;i++)
      put(M.alloy,new T.CylinderGeometry(.005,.005,.005,6).rotateZ(-PI/2).translate(h*.05+.02,.098,0).rotateX(i*PI/5));
  },
});

await truck("corvette-zr1x", {
  skin: false,
  // Keep apertures, badge outlines and sharp panel boundaries intact.
  after(root, { v }) {
    const seen=new Set();
    root.traverse(({geometry:g,material:m})=>{
      if(!g || seen.has(g) || g.index.count<4800 || m.transparent) return;
      seen.add(g);
      // The default tub is only 200 mm inboard. Leave room for the steered tyre shoulder.
      if (m.name === "Shadow" && g === root.getObjectByName("Body").children.find(o=>o.material===m)?.geometry) {
        const p=g.attributes.position;
        for(let i=0;i<p.count;i++) if(abs(abs(p.getX(i)) - (abs(v.wheels[0].lx) - .2)) < .0001 && abs(p.getZ(i) + v.a) < .44)
          {
            p.setX(i, Math.sign(p.getX(i)) * .496);
            // Drop the inboard edge under the low hood as the liner widens.
            p.setY(i, p.getY(i) - .079 * smooth(.48,.707,p.getY(i)));
          }
      }
      const indices=Uint32Array.from(g.index.array);
      const [tri]=MeshoptSimplifier.simplify(indices,g.attributes.position.array,3,
        3*Math.floor(indices.length*.72/3),m.name === "Paint" ? .00016 : .00036,["LockBorder"]);
      g.setIndex(Array.from(tri));
    });
  },
  mats: (mat) => ({
    blue: mat("Manifold",0x3687c6,.39,.31,{clearcoat:.42}),
    ink: mat("CaliperInk",0xeeeeed,.16,.4),
    copper: mat("Bronze",0x95674a,.68,.315),
    rim: mat("Rim", 0x444347, 0.75, 0.3), carbon: mat("Carbon", 0x17181a, 0.2, 0.55, { clearcoat: 0.1, clearcoatRoughness: 0.4 }), caliper: mat("Caliper", 0xd02c15, 0.2, 0.4), seal: mat("Seal", 0x0c0d0e, 0, 0.6), silver: mat("Silver", 0xc3c7c8, 0.8, 0.28),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.16, { clearcoat: 1, clearcoatRoughness: 0.06 }), belts: mat("Belts", 0x1f4fb8, 0, 0.7),
  }),
  body: {
    s0: 0.05, s1: 4.67,
    plan: curve([[0.05, 0.5], [0.2, 0.78], [0.5, 0.93], [0.98, 0.985], [1.7, 0.95], [2.6, 0.96], [3.3, 1.005], [4.0, 1.005], [4.45, 0.97], [4.67, 0.9]]),
    shoulder: curve([[0.05, 0.46], [0.3, 0.6], [0.7, 0.74], [0.98, 0.78], [a0, 0.8], [2.0, 0.84], [2.8, 0.9], [3.4, 0.97], [3.9, 0.98], [4.4, 0.94], [4.67, 0.88]]),
    top: () => 0.8, rocker: 0.17, waist: 0.55, tuck: 0.08, tumble: 0.05, rs: 0.08, crownP: 2.4,
  },
  arch: { W: 0.379, H: 0.381, n: 2.13, rear: { W: 0.393, H: 0.406 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.13 }),
  wheels(M) { this.rearWheel = wheels(M, .345); return wheels(M, .275); },
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, letters } = P, UP = [0, 1, 0], FW = [0, 0, -1], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.26, roughness: 0.29, clearcoat: 1, clearcoatRoughness: 0.115 });
    M.lens.opacity=.12;
    M.lens.color.setHex(0x314354);
    M.lens.clearcoat=.36;;
    M.glass.opacity=.43;
    const line=(m,pts,r,two=true)=>S.tube(m,pts,r,{n:6,two,seg:pts.length-1});
    const flags=(point,w)=>{
      for(const sign of both) {
        const flag=(u,v)=>point(sign*w*(.01+.47*u),w*(.19*u+.235*v));
        S.sheet(sign>0?M.ruby:M.gloss,[[flag(0,0),flag(0,1)],[flag(1,0),flag(1,1)]],{from:[0,0,0]});
        for(let i=0;i<5;i++)for(let j=0;j<3;j++)if(sign<0?(i+j)%2===0:(j===1||i===2)) {
          const mark=(a,b)=>{let p=flag((i+a)/5,(j+b)/3);p[1]+=.0006;return p};
          S.sheet(sign<0?M.silver:M.amber,[[mark(0,0),mark(1,0)],[mark(0,1),mark(1,1)]],{from:[0,0,0]});
        }
        line(M.alloy,[flag(0,0),flag(1,0),flag(1,1),flag(0,1),flag(0,0)],.0012,false);
      }
    };
    const off = fromArch(arches, v.r);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.965], [0.6, 0.98], [0.98, 0.99], [1.5, 0.942], [2.1, 0.916], [2.6, 0.929], [3.1, 1.004], [3.6, 1.0125], [4.2, 1.0], [4.7, 0.96]]);
    // the doors are drawn in below a line that climbs to the intake behind them
    const cut = (s, y) => smooth(1.45, 2.3, s) * smooth(3.1, 2.75, s) * smooth(0.27, 0.42, y) * smooth(0.6 + 0.12 * clamp((s - 1.5) / 1.2), 0.5 + 0.1 * clamp((s - 1.5) / 1.2), y);
    const width = (s, y) => wid(s) - 0.055 * clamp((0.5 - y) / 0.33) ** 2 - 0.02 * clamp((y - 0.52) / 0.3) ** 2 + 0.01 * (1 - smooth(0, 0.045, off(s, y))) - 0.041 * cut(s, y);
    const H = hull({ zs, width, front: { at: curve([[0.13, 0.05], [0.2, 0.016], [0.3, 0], [0.4, 0.006], [0.46, 0.033], [0.52, 0.121], [0.55, 0.19], [0.58, 0.28]]), D: 0.691, n: 2.47 }, back: { at: curve([[0.2, 4.59], [0.36, 4.645], [0.5, 4.67], [0.7, 4.68], [0.86, 4.695], [0.955, 4.702], [1.0, 4.68]]), D: 0.42, n: 3.1 } });
    const SEAM = 0.52;
    const yc = curve([[0.13, 0.523], [0.22, 0.57], [0.35, .622], [.5,.682], [.65,.741], [.8,.792], [.98,.818], [1.25,.833], [1.5,.838], [2,.85], [2.5,.892], [3,.947], [3.4,.996], [3.7,1.007], [4.1,.988], [4.5,.967], [4.65, 0.968]]);
    const fc = curve([[0.13, 0.62], [0.3, 0.78], [0.55, 0.89], [1, 0.897], [1.5, 0.86], [2.5, 0.845], [3.4, 0.83], [4.2, 0.84], [4.65, 0.86]]);
    const yv = curve([[0.13, 0.522], [0.22, 0.558], [0.35, 0.566], [0.5, 0.601], [0.65, 0.648], [0.8, 0.69], [1.0, 0.742], [1.25, 0.795], [1.5, 0.83], [2.5, 0.905], [3.0, 0.945], [3.5, 0.968], [4.2, 0.97], [4.65, 0.962]]);
    const fv = curve([[0.13, 0.4], [0.35, 0.56], [0.6, 0.62], [1.2, 0.66], [2.5, 0.66], [4.6, 0.66]]);
    const ym = curve([[0.13, 0.5225], [0.22, 0.562], [0.35,0.587], [.5,.63], [.65,.679], [.8,.72], [1.0, 0.765], [1.2, 0.803], [1.5, 0.85], [3.0, 0.97], [3.6, 0.99], [4.2, 0.982], [4.65, 0.966]]);
    const Lf = loft({ zs, lens: [0.2, 0.17, 0.2, 0.14, 0.18, 0.62], points: (s) => {
      const x2 = H.side(s, SEAM), xc = x2 * fc(s), y = yc(s), k = .92 - .53*smooth(.65,1.05,s)+.32*smooth(1.25,1.7,s);
      return [[H.side(s, 0.17), 0.17], [H.side(s, 0.36), 0.36], [x2, SEAM], [mix(xc, x2, 0.77), mix(SEAM, y, 0.69), k * 0.44], [xc, y, k], [x2 * fv(s), yv(s)], [0, ym(s)]];
    }, after(s,[x,y]) {
      // Belt rail, waist hollow and lower return rising into the cooling throat.
      const t=smooth(1.36,2.64,s)*smooth(3.22,2.73,s), h=.31+.055*(s-1.4);
      const hollow=smooth(h-.05,h+.055,y)*smooth(.79,.55,y);
      const rail=Math.exp(-(((y-.68-.078*(s-1.7))/.037)**2));
      const hip=smooth(2.78,3.23,s)*smooth(4.52,4.04,s);
      x+=t*(.029*rail-.082*hollow-.033*smooth(h,.18,y))+.018*hip*smooth(.52,.8,y)*smooth(1,.87,y);
      const ridge=.105+.34*(s-.24);
      y+=smooth(.2,.43,s)*smooth(1.19,.83,s)*(.026*Math.exp(-(((x-ridge)/.047)**2))-.018*Math.exp(-(((x-ridge-.065)/.07)**2)));
      return [x,y];
    } });
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, 2)]), top = Lf.top(2);
    const D = dome({ zs, f: [1.12, 2.015], b: [3.99, 2.66], X: [0.8, 0.616], DF: [0.68, 0.32], DB: [1.14, 0.34], nF: 2.4, nB: 2.3, belt: curve([[1.1, 0.785], [1.5, 0.825], [2.2, 0.872], [2.8, 0.935], [3.3, 0.965], [3.8, 0.965]]), gut: curve([[1.96, 1.135], [2.22, 1.16], [2.45, 1.157], [2.66, 1.129]]), crown: 0.073, mid: 2.2, p: 3.04 });
    const foot = footOf(D, zs, 0.03);
    // ------------------------------------------------------------------ the bumper
    const Y0 = 0.19, ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y], up = (f, s, y0, y1, s1 = s) => seq(9, (i) => f(mix(s, s1, i / 8), mix(y0, y1, i / 8))), half2 = (r) => [...r, ...r.map(([u, y]) => [-u, y]).reverse()], nh = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => nx(x, y));
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)], face = { two: false, out: outN, gu: 0.045, gv: 0.028 };
    const arF = archLine(c, 0, 0.004, (s, y) => s < arches[0].c && y > Y0 + 0.02 && y < SEAM - 0.01);
    const mouth=fillet(half2([[.35,.21],[.434,.304],[.582,.446],[.28,.427]]),.013,3);
    const duct=fillet([[.541,.223],[.864,.215],[.899,.47],[.644,.441],[.558,.372]],.016,3);
    panel(M.paint, half2([[ns(0.588, Y0)[0], Y0], ...arF.map(([s, y]) => ns(s, y)), ns(0.625, SEAM - 0.001)]), H.nose, { ...face, holes: [mouth, duct, duct.map(([x, y]) => [-x, y])].map(nh), th: 0.012, r: 0.004, rs: 3 });
    behind(S, M.black, H.nose, 0.17, 0.5, .858, zs(1.2), 0.12);
    for (const [x0, x1, y0, y1] of [[-0.4, 0.4, 0.24, 0.39], [0.55, 0.85, 0.24, 0.43], [-0.85, -0.55, 0.24, 0.43]]) for (let i = 0; i < 6; i++) { const y = mix(y0, y1, (i + 0.5) / 6), q = seq(7, (k) => { const x = mix(x0, x1, k / 6), p = H.nose(H.noseX(x, y), y); return [x, y, p[2] + 0.029]; }); for (let k = 0; k < 6; k++) S.bar(M.steel, q[k], q[k + 1], 0.018, 0.006, { bev: 0, up: UP }); }
    // Folded outer vanes and diagonal grille webs, behind the painted fascia.
    const nose=(x,y,d)=>{const p=H.nose(H.noseX(x,y),y);p[2]+=d;return p};
    for(let i=0;i<19;i++){
      const x=.024+i*.046, p=seq(6,j=>nose(x+.012*(j%2),.214+.049*j,.025));
      line(M.steel,p,.0045);
    }
    panel(M.gloss,nh([[.25,.408],[.871,.489],[.894,.425],[.583,.361]]),H.nose,{...face,two:true,th:.012,lift:.004,r:.002});
    for (const s of [.39,.51]) {
      const x=H.side(s,.195);
      S.disc(M.steel,x-.013,.158,zs(s),.009,.01,{axis:"y",n:6,two:true});
    }
    panel(M.carbon,[[.207,.144],[.553,.139],[.576,.326],[.491,.259]],(s,y)=>[H.side(s,.211)+.042,y,zs(s)],{...face,out:[1,0,0],two:true,r:.002,th:.012});
    for(const x of [.235,.41,.633])S.bar(M.carbon,nose(x,.214,.011),nose(x+.067,.39,.018),.013,.055,{two:true,bev:.002});
    // A dark lower return instead of exposed orange cavity walls.
    for(const o of [mouth,duct]) {
      const path=nh(o);
      S.sheet(M.trim,[...path,path[0]].map(([u,y])=>{
        const [x,,z]=H.nose(u,y);return [[x,y,z+.006],[x*.976,y,z+.095]];
      }),{two:o===duct,from:[o === duct ? .705 : 0,.31,zs(.2)],inside:true});
    }
    flags((x,u)=>{let p=top(x,.251+u);p[1]+=.004;return p},.117);
    lip(S, M.carbon, H.nose, 0.195, { yb: v.hApp, h: 0.016, u: H.noseS(0.56, 0.195), out: 0.045 }); panel(M.carbon, half2(up(ns, 0.54, 0.148, 0.188)), H.nose, { ...face, lift: -0.012, th: 0.03, gu: 0.06, r:0 });
    for (const sx of both) for (const [y, s] of [[0.164, 0.33]]) { const p = H.at(s, y), q = H.at(s + 0.18, y); S.sheet(M.carbon, [0, 0.5, 1].map((t) => [[sx * (mix(p[0], q[0], t) - 0.01), y + 0.126 * t * t, mix(p[2], q[2], t)], [sx * (mix(p[0], q[0], t) + 0.098 * (0.3 + 0.7 * t)), y + 0.023 + 0.136 * t * t, mix(p[2], q[2], t)]]), { from: [0, y - 1, 0] }); S.sheet(M.carbon, [0, 0.5, 1].map((t) => [[sx * (mix(p[0], q[0], t) - 0.01), y - 0.004 + 0.126 * t * t, mix(p[2], q[2], t)], [sx * (mix(p[0], q[0], t) + 0.098 * (0.3 + 0.7 * t)), y + 0.016 + 0.136 * t * t, mix(p[2], q[2], t)]]), { from: [0, y + 1, 0] }); }
    // ------------------------------------------------------------------ bonnet: the air from the radiator comes out through the middle
    const be = dense([[0, 0.128], [0.18, 0.137], [0.34, 0.172], [0.42, 0.24], [0.47, 0.4], [0.53, 0.65], [0.6, 0.95], [0.655, 1.2]], 0.022), cowl = (x) => 1.17 + 0.12 * (abs(x) / 0.655) ** 2;
    const bon = [...be, ...seq(9, (i) => { const x = mix(0.655, 0, i / 8); return [x, cowl(x) - 0.012]; }).slice(1)], vent = fillet(half2([[.232,.616],[.384,.546],[.427,.83],[.302,.784]]),.018,4);
    panel(M.paint,[...bon,...bon.slice(1,-1).reverse().map(([x,s])=>[-x,s])],top,{two:false,out:UP,gu:.026,gv:.031,r:.002,holes:[vent],th:.033});
    band(M.gloss,vent,top,.009,.004,{two:false,out:UP,th:.054,lift:.002,r:.001});
    const chute=(x,t)=>{
      const s=mix(.504,.806,t)+.053*x*x,p=top(x*.434,s);
      p[1]-=.003+.168*(1-t)**2.4;return p;
    };
    S.sheet(M.carbon,seq(11,i=>seq(25,j=>chute(j/12-1,i/10))),{from:[0,0,zs(.7)]});
    S.sheet(M.carbon,seq(24,i=>{let x=i/23,p=top(.392*x,.618-.071*x*x*x);return [[p[0],p[1]-.025,p[2]],[p[0],p[1]+.025,p[2]],[p[0],p[1]+.028,p[2]+.014],[p[0],p[1]-.033,p[2]+.014]]}),{two:true,from:[0,.6,zs(.59)]});
    S.sheet(M.trim,seq(9,i=>{const p=chute(1,i/8);return [p,top(.421,.542+i*.034)]}),{from:[0,.65,zs(.7)],two:true,inside:true});
    for(let i=0;i<31;i++) {
      const p=chute(i/32,.29); S.box(M.steel,p[0],p[1]+.02,p[2],.004,.061,.03,{two:true,rx:.41});
    }
    S.box(M.black,0,.54,zs(.612),.793,.101,.05,{rx:.46});
    // Fill the folded return between the pointed bonnet and the low bumper.
    S.sheet(M.paint,be.filter(([x])=>x<=.446).map(([x,s])=>{
      const p=top(x,s), q=nose(x,.519,0);
      return [q,[x,p[1]-.001,p[2]+.001]];
    }),{two:true,from:[0,.4,zs(.6)]});
    // ------------------------------------------------------------------ front wings with their slim lamps
    const DF0 = 1.46, DR0 = 2.58, arW = archLine(c, 0, 0.004, (s, y) => (s < arches[0].c ? y > SEAM + 0.006 : y > 0.62)), wo = { out: [1, 0.6, -0.2], gu: 0.035, gv: 0.035, r: 0.003 };
    // The two small filler patches at the corners of the hood fold down to the bumper.
    S.sheet(M.paint,seq(9,i=>{
      const x=mix(.27,.435,i/8),p=top(x,.137+.086*(x/.435)**3);
      return [nose(x,.516,.004),[x,p[1]-.009,p[2]+.007]];
    }),{two:true,from:[0,.42,zs(.51)]});
    S.sheet(M.paint,seq(16,i=>{
      const x=mix(.26,.54,i/15),p=nose(x,.519,.003);
      return [p,[x,.54,p[2]+.013],[x,.57,p[2]+.112]];
    }),{from:[0,.33,zs(.52)],two:true});
    const lamp = tx(dense(fillet([[.514,.369],[.626,.372],[.808,.449],[.896,.651],[.881,.774],[.839,.8],[.766,.689],[.6,.476]],.013,3),.019));
    panel(M.paint, [...on(dense([[0.18, SEAM + 0.001], [arW[0][0] - 0.004, SEAM + 0.003], ...arW, [1.41, 0.58], [1.425, 0.4], [1.395, 0.195], [DF0 - 0.02, 0.195], [DF0, 0.4], [DF0, 0.74]], 0.05)), ...tx([DF0, 1.4, 1.34].map((s) => [foot(s) - 0.012, s])), ...tx([...be.slice().reverse().filter(([x]) => x > 0.36).map(([x, s]) => [x + 0.005, s - 0.004])])], Lf.surf, { ...wo, holes: [lamp], th: 0.025 });
    { const lo = { ...wo, th: 0, r: 0, gu: 0.03, gv: 0.02 }; panel(M.gloss, lamp, Lf.surf, { ...lo, lift: -0.02 }); panel(M.lens, lamp, Lf.surf, { ...lo, lift: 0.001 }); band(M.seal, lamp, Lf.surf, 0.003, 0.001, { ...wo, th: 0.02, lift: 0, r: 0.001 });
      const path = (list, w, m, d) => { const q = list.map(([x, s]) => { const p = Lf.surf(s, Lf.Vx(s, x, 2)); return [p[0], p[1] + d, p[2] - d * 0.4]; }); for (let i = 0; i < q.length - 1; i++) S.bar(m, q[i], q[i + 1], w, 0.006, { bev: 0, two: true }); };
      path([[.533,.392],[.603,.462],[.69,.565],[.788,.68],[.839,.772]],.012,M.day,-.003);
      path([[.749,.454],[.792,.549],[.846,.757]],.009,M.day,-.004);
      path([[.86,.647],[.87,.718]],.009,M.amber,-.002);
      for(const [x,s] of [[.622,.444],[.691,.493],[.761,.561]]) {
        const p=Lf.surf(s,Lf.Vx(s,x,2));
        for(const [mat,r,d] of [[M.bowl,.031,.019],[M.gloss,.024,.014],[M.lens,.019,.009],[M.day,.009,.004]])
          S.both(mat,new T.SphereGeometry(r,14,8).scale(1,.42,1).rotateX(-.58),x,p[1]-d,p[2]+.004);
      }
    }
    panel(M.carbon, on(fillet([[1.355, 0.19], [1.41, 0.19], [1.435, 0.4], [1.415, 0.6], [1.38, 0.57], [1.37, 0.4]], 0.01, 2)), Lf.surf, { ...wo, lift: -0.022, th: 0.05, r: 0.004 }); for (const y of [0.28, 0.37, 0.46]) { const p = H.at(1.395, y); S.box(M.black, p[0] - 0.012, y, p[2], 0.02, 0.006, 0.05, { two: true }); }
    S.sheet(M.trim, seq(6, (i) => seq(13, (j) => { const s = mix(1.1, 1.46, i / 5), x = mix(-0.77, 0.77, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.3)] }); for (let i = 0; i < 24; i++) { const x = mix(-0.55, 0.55, i / 23), p = top(x, cowl(x)); S.box(M.black, x, p[1] - 0.012, p[2] - 0.004, 0.016, 0.004, 0.03); }
    // ------------------------------------------------------------------ doors, the boomerang intakes, the haunches
    const inn = (s) => (s < 3.3 ? foot(s) - 0.006 : 0.655), edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; }), so = { out: [1, 0.5, 0], gu: 0.06, gv: 0.035, r: 0.004 };
    panel(M.paint, [...on(dense([[DF0 - 0.014, 0.195], [DR0 - .38,.195],[DR0-.19,.257],[DR0-.071,.36],[DR0,.56], [DR0, 0.8]])), ...tx(edge(DR0, DF0 + 0.006, 12)), ...on(dense([[DF0 + 0.006, 0.74], [DF0 + 0.006, 0.4]]))], Lf.surf, { ...so, th: 0.025 });
    // Close the narrow return from the glass seal down onto the door top.
    S.sheet(M.paint,seq(36,i=>{
      const s=mix(1.43,3.30,i/35),x=foot(s),p=top(x-.009,s);
      return [[x-.048,p[1]-.013,p[2]],p,[x+.006,p[1]-.002,p[2]]];
    }),{two:true,from:[0,.4,zs(2.3)]});

    S.sheet(M.seal,seq(50,i=>{
      const p=D.surf(.56+1.96*i/49,0);
      return [[p[0]-.003,p[1]+.008,p[2]],[p[0]-.011,p[1]-.085,p[2]]];
    }),{two:true,from:[0,.8,zs(2.26)]});
    const scoop = on(fillet([[2.606,.449],[2.693,.41],[2.947,.703],[3.21,.811],[3.23,.85],[2.786,.82],[2.67,.749]],.019,3));
    const T0 = 0.877, S1 = 4.59, arR = archLine(c, 1, 0.004, (s, y) => (s < arches[1].c ? y > 0.21 : y > 0.6));
    panel(M.paint, [...on(dense([[DR0 - .372,.195], ...arR, [4.19, 0.63], [4.3, T0], [S1 + 0.012, T0]], 0.05)), ...tx([[0.655, S1 + 0.012]]), ...tx(edge(S1, DR0 + 0.006, 32)), ...on(dense([[DR0 + 0.006, 0.8], [DR0 + 0.006, 0.56], [DR0-.064,.36],[DR0-.182,.257]]))], Lf.surf, { out: (p) => [p[0], 0.5, max(0, p[2] - 1.2)], gu: 0.045, gv: 0.035, r: 0.003, holes: [scoop], th: 0.03 });
    // The inlet narrows into the rear quarter. A row of vanes is visible from ahead.
    for(let i=0;i<6;i++) {
      const s=2.738+i*.038;
      line(M.steel,[[.857,.48+i*.041,zs(s)],[.901,.746,zs(s+.045)]],.004);
    }
    const throat = (s,t) => {const [x,y,z]=Lf.surf(s,t);return [x-.122,y,z+.024]};
    panel(M.black,scoop,throat,{...so,th:0,r:0});
    S.sheet(M.trim,[...scoop,scoop[0]].map(p=>[Lf.surf(...p),throat(...p)]),{two:true,from:[1.4,.57,zs(2.8)]});
    const blade=on(fillet([[2.22,.828],[2.33,.836],[2.7,.792],[3.268,.852],[3.17,.773],[2.844,.731],[2.62,.43],[2.671,.725]],.012,3));
    const flare=(s,t)=>{let [x,y,z]=Lf.surf(s,t);return [x+.006+.108*smooth(2.22,2.68,s)*smooth(3.23,2.74,s)*smooth(.41,.73,y),y,z]};
    panel(M.carbon,blade,flare,{...so,gu:.025,gv:.019,th:.033,r:.0006});
    panel(M.gloss,on(rect(2.485,.791,.119,.014,.005,3)),Lf.surf,{...so,lift:.001,th:0,r:0});
    // ------------------------------------------------------------------ the deck beside and behind the back window
    // Leave the bay open, with body-coloured rails running past the rear glazing.
    const lidO=[[.648,3.3],[.648,S1+.012],[-.648,S1+.012],[-.648,3.3],[-.505,3.3],[-.465,3.66],[-.33,3.847],[0,3.949],[.33,3.847],[.457,3.66],[.505,3.3]];
    panel(M.paint,lidO,top,{two:false,out:UP,gu:.045,gv:.045,r:.003,th:.025});
    cabin(S, P, D, { paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.81], [0.3, 0.815], [0.58, 0.84], [0.632, 0.865], [0.536, 1.105], [0.492, 1.12], [0, 1.13]], back: [[0,.985],[.419,1.001],[.45,1.021],[.395,1.097],[.34,1.11],[0,1.115]], sides: [{ o: fillet([[1.545,.858], [2,.882], [2.64,.937], [2.865,.994], [2.69,1.081], [2.52,1.12], [2.35, 1.122], [2.18, 1.122], [2.113, 1.096]], 0.02, 3) }] });
    // Tapered body-colour divider and louvre shelf.
    const bridge=(t,x)=>{const [,y,z]=D.surf(3,t); return [x*mix(.036,.084,t/.4),y+.009-.006*x*x,z]};
    S.sheet(M.paint,seq(18,i=>seq(7,j=>bridge(.004+.409*i/17,j/3-1))),{from:[0,.75,zs(3.1)]});
    // Louvred spine and buttress inlets.
    for(const t of [.116,.179,.242,.305]) {
      const [,y,z]=bridge(t,0),w=.082+.268*t;
      S.box(M.gloss,0,y+.002,z,w,.013,.087,{rx:.136,b:.005});
      S.box(M.paint,0,y+.014,z+.016,w+.009,.012,.043,{rx:.21,b:.005});
    }
    const port=fillet([[.717,3.24],[.788,3.339],[.835,3.642],[.722,3.58]],.017,4);
    panel(M.gloss,port,top,{gu:.016,gv:.025,out:UP,lift:.003,th:.009,r:.001});
    band(M.carbon,port,top,.007,.003,{gu:.017,gv:.028,out:UP,lift:.008,r:.001});
    for(const s of [3.43,3.49,3.55])line(M.trim,seq(5,i=>{let p=top(.729+i*.017,s);p[1]+=.009;return p}),.005);
    const fuel=on(seq(36,i=>[3.374+.071*cos(i*PI/18),.837+.068*sin(i*PI/18)]));
    const left=(s,t)=>{const p=Lf.surf(s,t);p[0]*=-1;return p};
    band(M.seal,fuel,left,.002,.0004,{...so,out:[-1,.5,0],two:false,r:0,lift:.002,th:.003});
    for(const [mat,s,y] of [[M.amber,.491,.501],[M.ruby,4.401,.744]]) {
      const skin=s<1?H.nose:H.tail, uv=s<1?ns:(s,y)=>[H.tailS(s,y),y];
      panel(mat,rect(uv(s,y)[0],y,.117,.016,.005),skin,{two:true,out:[1,0,0],lift:.003,r:.001,th:.006});
    }
    // ------------------------------------------------------------------ the tail
    const ts = (s, y) => [H.tailS(s, y), y], tl = (x, y) => [H.tailX(x, y), y], to = { two: false, out: outT, gu: 0.05, gv: 0.03, r: 0.004 }, nt = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => tl(x, y)), arB = archLine(c, 1, 0.004, (s, y) => s > arches[1].c && y > 0.552 && y < 0.594).reverse();
    // Double folded chevrons, outboard cooling outlets and a sunken plate tray.
    const lamps=fillet([[.365,.741],[.425,.811],[.391,.85],[.808,.862],[.917,.819],[.8,.774]],.009,3);
    const ventR=fillet([[.46,.571],[.826,.564],[.865,.676],[.509,.645]],.013,3);
    const plate=fillet(half2([[.25,.561],[.31,.744]]),.021,4);
    const pair=o=>[nt(o),nt(o.map(([x,y])=>[-x,y]))];
    const back=(x,y,d=0)=>{let p=H.tail(...tl(x,y));p[2]+=d;return p};
    panel(M.paint,half2([ts(4.12,.538),...arB.map(([s,y])=>ts(s,y)),ts(4.19,.625),ts(4.297,T0-.004)]),H.tail,{...to,holes:[...pair(lamps),...pair(ventR),nt(plate)],th:.074,r:.003});
    panel(M.paint,half2(up(ts,S1+.01,T0+.001,.958)),H.tail,{...to,th:.045,r:.004});
    const insert=(m,o,lift,th=0,two=true)=>panel(m,nt(o),H.tail,{...to,two,lift,th,r:0,gu:.024,gv:.018});
    insert(M.gloss,lamps,-.012);
    insert(M.lens,lamps,.004);
    insert(M.black,ventR,-.047);
    for(let i=0;i<4;i++){
      const y=.579+i*.02;
      line(M.steel,seq(9,j=>back(.475+.047*j,y+.007*j/8,-.027)),.004);
    }
    for(let i=0;i<10;i++)line(M.trim,[back(.486+i*.038,.57,-.03),back(.511+i*.038,.655,-.03)],.005);
    for(const i of [0,1]) {
      const x=.406+i*.201,y=.751+i*.014;
      const chevron=[[x-.016,y],[x+.146,y+.013],[x+.199,y+.055],[x+.161,y+.091],[x+.123,y+.09],[x+.157,y+.056],[x+.125,y+.036],[x+.017,y+.03]];
      insert(M.ruby,chevron,-.004,.014);
      insert(M.tail,chevron.map(([a,b])=>[mix(x+.07,a,.935),mix(y+.043,b,.886)]),.0005,.006);
      for(let j=0;j<5;j++)insert(M.bowl,rect(x+.027+j*.021,y+.064,.017,.018),-.01);
    }
    insert(M.ruby,rect(0,.912,.654,.022,.009),.003,.006,false);
    insert(M.tail,rect(0,.913,.607,.009,.003),.004,.005,false);
    insert(M.trim,plate,-.058,0,false);
    S.box(M.alloy,0,.649,zs(4.629),.306,.154,.01,{b:.004});
    write(P,M.gloss,"ZR1X",k=>({p:[k,.647,zs(4.635)],right:[1,0,0]}),{size:.053,gapX:.016});
    for(const x of [.112,-.112])S.disc(M.steel,x,.71,zs(4.637),.006,.006,{n:8});
    write(P,M.gloss,"CORVETTE",k=>({p:back(k,.818,.003),right:[1,0,0]}),{size:.026,gapX:.043});
    const low=(u,y)=>{const [x,,z]=H.tail(u,y),k=smooth(.535,.245,y);return [x*(1-.062*k),y,z-(.104*k+.039*smooth(.37,.55,abs(x))*smooth(.53,.402,y))*smooth(zs(4.12),zs(4.48),z)]};
    const pipes=nt(fillet(half2([[.274,.209],[.219,.374]]),.023,4));
    const ports=fillet([[.342,.281],[.737,.294],[.826,.475],[.457,.441]],.019,3);
    panel(M.carbon,half2(up(ts,4.103,.182,.536,4.101)),low,{...to,th:.068,holes:[pipes,...pair(ports)]});
    behind(S,M.black,H.tail,.209,.865,.54,zs(3.7),.143);
    S.box(M.carbon,0,.175,zs(4.335),1.776,.042,.413,{b:.013});
    for(const sx of both) {
      for(const x of [.307,.54,.763])S.extrude(M.carbon,[[zs(4.123),.139],[zs(4.536),.158],[zs(4.582),.257],[zs(4.37),.24]],.012,{plane:"zy",at:sx*x-.006,bevel:.002});
      S.box(M.black,sx*.57,.354,zs(4.398),.562,.268,.052);
      S.box(M.ruby,sx*.69,.508,zs(4.609),.156,.017,.012,{ry:sx*.21});
    }
    S.box(M.carbon,0,v.hDep+.007,zs(4.622),.493,.014,.117);
    S.box(M.black,0,.303,zs(4.384),.71,.302,.048);
    for (let i=0;i<7;i++) {
      const x=.405+i*.055;
      S.box(M.steel,x,.369,zs(4.437),.008,.162,.012,{two:true,ry:.12});
    }
    for(const x of [-.174,-.058,.058,.174]){
      S.lathe(M.copper,[[.056,zs(4.596)],[.056,zs(4.632)]],{axis:"z",n:26,x,y:.288});
      S.lathe(M.steel,[[.039,zs(4.32)],[.047,zs(4.526)],[.055,zs(4.568)],[.055,zs(4.682)],[.046,zs(4.68)],[.044,zs(4.476)]],{axis:"z",n:32,x,y:.288});
      S.lathe(M.alloy,[[.055,zs(4.66)],[.0556,zs(4.68)],[.053,zs(4.688)],[.046,zs(4.688)],[.045,zs(4.68)]],{axis:"z",n:32,x,y:.288});
      S.disc(M.black,x,.288,zs(4.522),.047,.01,{n:20});
    }
    // ------------------------------------------------------------------ the wing
    if (!process.env.NO_WING) {
      const bend=x=>[-.183*x*x,.052*x*x];
      plane(S,M.carbon,zs,1.014,4.405,1.182,airfoil(.305,.125,.063,18),.19,bend,36);
      for (const sx of both) {
        S.extrude(M.carbon,fillet([[zs(4.295),.947],[zs(4.508),.948],[zs(4.54),1.052],[zs(4.62),1.219],[zs(4.46),1.182],[zs(4.428),1.08]],.016,4),.023,{plane:"zy",at:sx*.47-.0115,bevel:.004});
        S.extrude(M.carbon,fillet([[zs(4.235),1.14],[zs(4.605),1.176],[zs(4.681),1.358],[zs(4.501),1.323],[zs(4.31),1.263]],.022,4),.015,{plane:"zy",at:sx*1.014-.0075,bevel:.002});
      }
    }
    if(!process.env.NO_WING) {
      for(const x of [.47,1.014]) for(const s of [4.358,4.49]) {
        const y=x>.9?1.238:1.177;
        S.disc(M.steel,x+.013,y,zs(s+(x>.9?0:.059)),.012,.006,{n:10,two:true,axis:"x"});
      }
      S.box(M.gloss,.47,.974,zs(4.407),.09,.022,.244,{two:true,b:.01});
      for(const s of [4.316,4.496])S.disc(M.steel,.502,.986,zs(s),.008,.006,{axis:"y",n:6,two:true});
    }
    // Rear corner returns taper into the diffuser ahead of the outer strakes.
    const returnPanel=[[4.105,.266],[4.137,.19],[4.278,.218],[4.471,.535],[4.117,.535]];
    panel(M.paint,returnPanel,(s,y)=>low(H.tailS(s,y),y),{...so,lift:.007,r:.004,th:.029});
    // ------------------------------------------------------------------ sills, mirrors, wipers, lettering
    S.sheet(M.paint,seq(24,i=>{
      const s=mix(1.438,3.292,i/23),p=Lf.surf(s,V(s,.196));
      return [p,[p[0]+.008,.172,zs(s)],[p[0]-.033,.15,zs(s)]];
    }),{two:true,from:[0,.37,zs(2.3)]});
    S.box(M.trim,.818,.188,zs(2.355),.124,.085,1.863,{two:true,b:.008});
    S.box(M.carbon,.861,.144,zs(2.354),.124,.043,1.84,{two:true,b:.012});
    panel(M.carbon, dense([[1.41, 0.12], [3.284, 0.12], [3.284, .165], [1.41, .165]], 0.2), (s, y) => [H.side(s, 0.195) + 0.014 - 0.3 * max(0, y - 0.15), y, zs(s)], { gu: 0.2, gv: 0.03, th: 0.03, r: 0.006 });
    for (const sx of both) { const [x, y, z] = Lf.surf(1.62, Lf.Vx(1.62, 0.83, 2)); S.bar(M.carbon, [sx * (x - 0.01), y - 0.012, z + 0.02], [sx * (x + 0.1), y + 0.085, z - 0.005], 0.06, 0.014, { bev: 0.005, up: [0, 0, 1] }); S.box(M.paint, sx * (x + 0.17), y + 0.115, z - 0.02, 0.2, 0.09, 0.114, { b: 0.043, seg: 5, ry: sx * 0.16 }); S.box(M.chrome, sx * (x + 0.166), y + 0.116, z + 0.0385, 0.165, 0.072, 0.004, { ry: sx * 0.16 }); }
    for (const [x, tx1] of [[-0.05, -0.55], [0.5, 0.02]]) { const o2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.8, p[2] - o * 0.6]; }; S.rod(M.black, o2(x, 0.815, 0.012), o2(tx1 + 0.12, 0.85, 0.022), 0.006, { n: 6 }); const a = o2(tx1 - 0.02, 0.845, 0.012), m = o2(tx1 + 0.22, 0.865, 0.013), b = o2(tx1 + 0.45, 0.87, 0.012); S.bar(M.black, a, m, 0.01, 0.014, { bev: 0 }); S.bar(M.black, m, b, 0.01, 0.014, { bev: 0 }); }
    for (const sx of both) write(P, M.silver, "ZR1X", (k) => { const s = 2.995 - sx * k, y = 0.466, p = Lf.surf(s,V(s,y)), q = Lf.surf(s,V(s,y+.04)); return { p: [sx * (p[0] + 0.0035), y, p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), 0.04, 0] }; }, { size: 0.029, gapX: 0.005, depth: 0.003 });
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    // Keep the wheel liners clear of the light buckets and the intake tunnels.
    for (const [a,b] of [[.835,2.58],[3.205,4.55]]) liner(c,Lf,a,b, (s) => (s < 1.35 ? Lf.Vx(s, 0.56, 2) : Lf.Vx(s, s < 3.3 ? foot(s) - 0.03 : 0.6, 2)));
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.28, 1.2, i / 7), x = mix(-0.5, 0.5, j / 8), p = top(x, s); return [x, p[1] - 0.045 - (s > 0.45 && s < 1.0 ? 0.13 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.93, p[1] - 0.035, p[2]]; })), { two: true, inside: true, from: [0, 0.9, zs(2.3)] });
    // Retain the seat and hand anchors from driver.js.
    S.steering=([x,y,z])=>{
      const rim=seq(49,i=>{
        const a=i*PI/24, f=t=>Math.sign(t)*Math.abs(t)**.71, h=.151*f(sin(a));
        return [x+.175*f(cos(a)),y+h*.913,z-h*.408];
      });
      S.tube(M.leather,rim,.015,{n:9,seg:48});
      S.box(M.belts,x,y+.138,z-.062,.014,.031,.032,{rx:-.42});
      S.box(M.trim,x,y,z,.131,.106,.061,{b:.022,rx:-.42});
      S.rod(M.cabin,[x,y,z],[x,y-.111,z-.259],.029);
      for(const sx of both){
        S.bar(M.steel,[x+sx*.026,y-.012,z],[x+sx*.17,y,z],.025,.023);
        S.bar(M.gloss,[x+sx*.022,y-.039,z+.014],[x+sx*.055,y-.133,z+.06],.023,.012);
        S.box(M.chrome,x+sx*.136,y+.039,z-.051,.026,.108,.011,{rx:-.42});
        S.box(M.gloss,x+sx*.101,y,z+.009,.068,.057,.026,{b:.011});
        for(let i=0;i<3;i++)S.box(M.alloy,x+sx*(.083+.016*i),y+.003,z+.024,.011,.007,.004);
      }
      flags((u,h)=>[x+u,y-.012+h,z+.039-.42*h],.065);
    };
    cockpit(c, { dash:false, s0: 1.4, s1: 2.75, floor: 0.2, cushion: 0.42, wheel: [-0.37, 0.745, 1.72], face: 2.17, rake: 0.42, dashY: 0.8, dashHalf: 0.76, door: (s, y) => { const h = min(y, 0.86); return [min(H.side(s, h), Lf.surf(s, V(s, min(h, yc(s) - 0.004)))[0]) - 0.055 - 0.09 * smooth(0.7, 0.88, h), h]; }, belts: M.belts, headY: 0.62 });
    S.box(M.leather,0,.667,zs(1.467),1.473,.229,.179,{b:.052,seg:3});
    const display=(x,y,s,w,h,ang)=>{
      S.box(M.gloss,x,y,zs(s),w,h,.028,{ry:ang,rx:-.12,b:.01});
      const tile=(m,u,v,w,h)=>S.box(m,x+u*cos(ang)+.018*sin(ang),y+v,zs(s)-u*sin(ang)+.018-v*.12,w,h,.003,{ry:ang,rx:-.12});
      for(let i=0;i<10;i++){
        tile(i>7?M.ruby:M.blue,(i-4.5)*w*.085,h*.29,w*.071,.008);
        tile(M.steel,(i-4.5)*w*.085,-h*.26,w*.064,.012);
      }
      tile(M.silver,0,.001,w*.16,.013);
    };
    display(-.37,.763,1.566,.328,.129,0);
    display(-.067,.725,1.611,.263,.148,-.36);
    display(-.626,.728,1.586,.107,.081,.31);
    S.box(M.trim,0,.515,zs(1.976),.259,.144,.639,{b:.026});
    S.box(M.gloss,.004,.583,zs(1.97),.225,.016,.55,{b:.006});
    for(let i=0;i<5;i++)S.box(M.steel,-.072,.599,zs(1.794+i*.044),.052,.018,.025,{b:.004});
    for(const s of [1.91,2.069])S.ring(M.steel,.041,.595,zs(s),.049,.005,{axis:"y",n:20,k:5});
    S.disc(M.alloy,-.068,.601,zs(2.074),.032,.023,{axis:"y",n:16});
    for(let i=0;i<9;i++)S.box(M.steel,-.174+i*.025,.632,zs(1.643),.018,.018,.013);
    S.box(M.gloss,0,1.048,zs(1.961),.226,.071,.032,{b:.014});
    S.box(M.chrome,0,1.048,zs(1.979),.201,.058,.004);
    S.rod(M.trim,[0,1.057,zs(1.947)],[0,1.119,zs(1.915)],.012);
    S.box(M.cabin,.305,1.135,zs(2.125),.358,.024,.122,{two:true,rx:-.1});
    for(const sx of both){
      S.bar(M.alloy,[sx*.757,.676,zs(1.902)],[sx*.758,.696,zs(2.052)],.018,.022);
      S.box(M.leather,sx*.706,.569,zs(2.105),.087,.082,.51,{b:.021});
      for(const dx of [-.119,.119]) {
        S.box(M.gloss,sx*.37+dx,.883,zs(2.366),.073,.057,.022,{rx:.42,b:.01});
        line(M.belts,[[sx*.37+dx,.447,zs(2.166)],[sx*.37+dx,.793,zs(2.322)]],.002,false);
      }
    }
    // LT7 under the rear hatch. The turbines live below the visible induction hardware.
    S.box(M.black,0,.576,zs(3.36),1.258,.146,1.315);
    // Bright clamps and rail hardware sit outboard of the two painted castings.
    for(let i=0;i<4;i++){
      const s=3.109+i*.091;
      S.box(M.steel,.221,.891,zs(s),.041,.034,.028,{two:true,b:.005});
      S.disc(M.alloy,.222,.912,zs(s),.008,.009,{axis:"y",n:6,two:true});
    }
    S.box(M.trim,0,.734,zs(3.334),.612,.173,.721,{b:.035});
    S.box(M.black,0,.774,zs(3.944),1.18,.357,.074);
    S.box(M.carbon,0,.891,zs(3.274),.164,.135,.565,{b:.018,seg:2});
    const pipe=(m,path,r)=>S.tube(m,path.map(([x,y,s])=>[x,y,zs(s)]),r,{two:true,seg:14,n:12});
    const bolt=(x,y,s,r=.009)=>S.disc(M.alloy,x,y,zs(s),r,.009,{two:true,axis:"y",n:6});
    const cover=fillet([[.064,2.975],[.163,2.978],[.211,3.084],[.217,3.399],[.174,3.559],[.063,3.564]],.039,5);
    const cap=(x,s)=>[x,.958-.047*((x-.073)/.153)**2-.026*((s-3.28)/.3)**4,zs(s)];
    panel(M.blue,cover,cap,{out:UP,gu:.022,gv:.027,r:.008,th:.085,rs:3});
    for(const x of [.079,.163])for(const s of [3.068,3.493])bolt(x,cap(x,s)[1]+.001,s,.005);
    for(let i=0;i<5;i++){
      const s=3.096+i*.079;
      S.box(M.steel,.17,cap(.17,s)[1]+.002,zs(s),.042,.009,.011,{ry:.16,two:true});
    }
    for(const side of both) {
      letters(M.alloy,"LT7",[side*.124,.953,zs(3.315)],{size:.026,right:[0,0,-side],up:[-side,.205,0],depth:.002});
    }
    flags((x,u)=>[x,.962,zs(3.231+u)],.112);
    for(let i=0;i<3;i++)bolt(.044,.964,3.024+i*.073);
    S.box(M.steel,0,.961,zs(3.447),.105,.006,.063);
    letters(M.silver,"LT7",[0,.966,zs(3.447)],{size:.028,up:[0,0,-1],depth:.001});
    S.box(M.carbon,.544,.764,zs(3.33),.125,.34,1.217,{two:true,b:.018});
    for(const s of [3.172,3.379]){
      pipe(M.alloy,[[.171,.879,s],[.253,.879,s],[.313,.847,s],[.361,.761,s+.03]],.045);
      S.disc(M.trim,.239,.879,zs(s),.05,.065,{axis:"x",two:true,n:18});
      for(const x of [.213,.265])S.disc(M.silver,x,.879,zs(s),.051,.009,{axis:"x",two:true,n:18});
    }
    pipe(M.trim,[[.127,.74,3.84],[.251,.755,3.742],[.316,.783,3.58],[.358,.778,3.363]],.064);
    for(let i=0;i<6;i++)S.ring(M.black,.315-.006*i,.78,zs(3.58+i*.016),.064,.004,{n:16,k:4,two:true});
    pipe(M.steel,[[.152,.805,3.53],[.24,.826,3.616],[.382,.814,3.541],[.43,.84,3.212],[.343,.802,2.918]],.015);
    pipe(M.rubber,[[.245,.827,3.463],[.271,.903,3.551],[.403,.875,3.51],[.442,.861,3.04]],.009);
    pipe(M.black,[[.297,.85,3.127],[.38,.883,3.024],[.44,.858,2.964]],.02);
    pipe(M.alloy,[[.263,.85,3.571],[.31,.874,3.648],[.357,.898,3.669],[.434,.903,3.72]],.013);
    for(const z of [3.206,3.469]) {
      S.box(M.steel,.38,.844,zs(z),.065,.055,.04,{b:.008,two:true});
      bolt(.38,.874,z,.012);
    }
    S.bar(M.carbon,[.257,.948,zs(2.803)],[.524,.891,zs(3.778)],.081,.039,{two:true,bev:.006});
    for(const [x,y,s] of [[.271,.967,2.853],[.496,.919,3.688]]) {
      S.disc(M.steel,x,y,zs(s),.033,.012,{axis:"y",two:true,n:16});bolt(x,y+.009,s,.014);
    }
    for(let i=0;i<7;i++)S.box(M.alloy,.325,.722+i*.007,zs(3.1+.049*i),.248,.019,.043,{two:true,rx:.14});
    S.disc(M.trim,-.337,.864,zs(3.022),.049,.1,{axis:"y",n:16});
    S.disc(M.amber,-.337,.919,zs(3.022),.026,.012,{axis:"y",n:16});
    S.box(M.cabin, 0, 0.88, zs(2.75), 1.275, 0.32, 0.03);
    for (const s of [1.58,2.93]) {
      S.box(M.carbon,.596,.13,zs(s),.484,.017,.104,{two:true,b:.006});
      for (const x of [.432,.685,.79]) S.disc(M.steel,x,.118,zs(s),.01,.007,{axis:"y",two:true,n:8});
    }
    for (const x of [.344,.755]) S.box(M.trim,x,.131,zs(2.324),.019,.028,1.67,{two:true});
    under(c, { s0: 0.57, s1: 4.25, half: 0.88, y: 0.13 });
  },
});
