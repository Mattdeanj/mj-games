// Imperial AT-ST scout walker. Keep the original rig ID for saves and network play.
// node tools/rig-hero/rigs/ibex-walker.mjs
// Metres, Y up, nose toward -Z, ground Y = 0. The file holds the parts, js/walker-model.js moves them:
//   Body (the hips) · Cab (origin on its ring) > GunL, GunR (origins on their trunnions) · Thigh, Shin, Hoof (a right leg's: origins at hip, knee and ankle, hanging straight down)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, T, bakeTree, pack, seq, fillet } from "../detail.mjs";
const { PI, sin, cos } = Math;
const S = studio("ibex-walker", {
  mats: (mat, led) => ({
    visor: mat("Glass", 0x101519, 0.32, 0.17),
    paint: mat("Paint", 0xa4a6a7, 0.22, 0.63),
    cream: mat("Cream", 0xbabbbc, 0.05, 0.55),
    frame: mat("Frame", 0x48494b, 0.55, 0.5),
    ram: mat("Rim", 0xd4d7da, 0.95, 0.16),
    pad: mat("Rubber", 0x242322, 0, 0.88),
    green: led("BeamG", 0x14ff30, 1.6, 0x0c7a1c),
    red: led("BeamR", 0xff0a06, 1.6, 0x8a0806),
  }),
});
const { rig, M, box, disc, ring, rod, tube, sheet, extrude, flush, node } = S, K = rig.tracks;
const B = { b: 0.014, seg: 1 };
const bolts = (list, rad = 0.018, axis = "x", two = false) => { for (const [x, y, z] of list) disc(M.steel, x, y, z, rad, 0.02, { axis, n: 6, two }); };
const hose = (pts, r = 0.022, two = false) => tube(M.pad, pts, r, { n: 7, two });

// ================================================================ the hips: what the legs hang from and the cab turns on
const RING = 2.62;
function hips() {
  const h = K.hip;
  extrude(M.frame, fillet([[-0.62, h - 0.12], [-0.4, h - 0.32], [0.42, h - 0.32], [0.62, h - 0.1], [0.55, h + 0.16], [-0.55, h + 0.16]], 0.05, 2), 1.0, { plane: "zy", at: -0.5, bevel: 0.03 });
  disc(M.frame, 0, RING - 0.1, 0, 0.62, 0.12, { axis: "y", n: 44 }); disc(M.steel, 0, RING - 0.02, 0, 0.55, 0.06, { axis: "y", n: 44 }); for (let i = 0; i < 18; i++) { const a = (i * PI) / 9; disc(M.steel, 0.585 * sin(a), RING - 0.035, 0.585 * cos(a), 0.017, 0.02, { axis: "y", n: 6 }); }
  // the hip motors
  for (const s of [-1, 1]) { disc(M.frame, s * 0.58, h, 0, 0.31, 0.2, { axis: "x", n: 36 }); ring(M.steel, s * 0.675, h, 0, 0.27, 0.02, { axis: "x", n: 36 }); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5; disc(M.steel, s * 0.685, h + 0.22 * cos(a), 0.22 * sin(a), 0.016, 0.02, { axis: "x", n: 6 }); } }
  // a skid plate under it, a winch in front, the oil tanks and their hoses behind
  extrude(M.paint, [[-0.52, h - 0.3], [-0.36, h - 0.37], [0.38, h - 0.37], [0.54, h - 0.28], [0.36, h - 0.32], [-0.34, h - 0.32]], 0.86, { plane: "zy", at: -0.43, bevel: 0.008, bs: 1 });
  box(M.frame, 0, h - 0.02, -0.72, 0.72, 0.24, 0.2, { b: 0.02 }); disc(M.trim, 0, h, -0.78, 0.1, 0.46, { axis: "x", n: 22 }); for (let i = 0; i < 9; i++) ring(M.steel, -0.2 + i * 0.05, h, -0.78, 0.095, 0.016, { axis: "x", n: 20, k: 5 }); for (const s of [-1, 1]) disc(M.steel, s * 0.27, h, -0.78, 0.135, 0.06, { axis: "x", n: 24 });
  box(M.trim, 0, h, -0.905, 0.44, 0.11, 0.04, B); box(M.ruby, 0.02, h - 0.13, -0.93, 0.05, 0.09, 0.05, B); ring(M.steel, 0.02, h - 0.2, -0.93, 0.045, 0.014, { n: 16 });
  for (const s of [-1, 1]) { rod(M.cream, [s * 0.24, h + 0.02, 0.5], [s * 0.24, h + 0.02, 0.86], 0.115, { n: 22 }); disc(M.steel, s * 0.24, h + 0.02, 0.88, 0.09, 0.05, { n: 18 }); ring(M.trim, s * 0.24, h + 0.02, 0.74, 0.118, 0.01, { n: 22, k: 5 }); }
  hose([[0.24, h - 0.02, 0.86], [0.42, h - 0.16, 0.86], [0.56, h - 0.14, 0.5], [0.58, h - 0.05, 0.24]], 0.024, true); hose([[0.14, h - 0.06, 0.88], [0.36, h - 0.26, 0.8], [0.52, h - 0.24, 0.4], [0.56, h - 0.16, 0.2]], 0.02, true); hose([[0.3, h + 0.12, 0.66], [0.36, h + 0.24, 0.5], [0.34, RING, 0.34]], 0.022, true);
  for (const s of [-1, 1]) { box(M.frame, s * 0.46, h + 0.02, 0.6, 0.1, 0.2, 0.05, B); box(M.tail, s * 0.46, h + 0.02, 0.632, 0.07, 0.13, 0.012); }
  // Twin hexagonal vents on the rear transmission cover
  extrude(M.paint,[[-.52,h],[-.38,h+.19],[.38,h+.19],[.52,h],[.39,h-.18],[-.39,h-.18]],.13,{at:.831,bevel:.018,bs:1});
  for(const x of [-.23,.23]) {
    disc(M.frame,x,h,.97,.137,.032,{n:6});
    disc(M.black,x,h,.99,.113,.018,{n:6});
    for(let i=-2;i<=2;i++) box(M.steel,x,h+i*.033,1.003,.176-.017*Math.abs(i),.011,.014);
  }

}

// ================================================================ the cab
// Cross sections bottom to top, with a recessed chin and clipped corners.
function cab() {
  const A = M.paint, D = M.frame, E = M.cream, B = M.black;
  const ledge = (y, w, front, back, nose) => [
    [0,y,front],[nose,y,front],[w,y,front+.32],[w,y,back-.09],[w-.09,y,back],[0,y,back]
  ];
  const hull = [ledge(.06,.48,-1.25,-.16,.36),ledge(.53,.69,-1.15,.78,.45),
    ledge(1.83,.8,-.88,.91,.54),ledge(1.93,.75,-.859,.87,.53)];
  const opt = {from:[0,1,0],flat:true,two:true};
  sheet(A,hull,opt);
  for(const r of [hull[0],hull.at(-1)]) sheet(D,[r.slice(0,3),r.slice(3).reverse()],opt);
  disc(D,0,.12,0,.42,.25,{axis:"y"});
  disc(M.steel,0,.27,0,.35,.16,{axis:"y"});

  // Sloped glacis and outward hinged shutters. Offsets measured normal to the face.
  function plate(m, points, offset, depth, two=false) {
    const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const geo = new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
    geo.applyMatrix4(new T.Matrix4().makeShear(0,0,0,.21,0,0));
    geo.translate(0,0,-1.267-offset-depth);
    if(two) S.both(m,geo); else S.put(m,geo);
  }
  plate(D,[[-.39,.57],[.39,.57],[.493,1.44],[0,1.52],[-.493,1.44]],0,.021);
  plate(A,[[-.374,.59],[.374,.59],[.477,1.426],[0,1.502],[-.477,1.426]],.021,.016);
  plate(D,[[.059,1.53],[.475,1.46],[.504,1.79],[.055,1.84]],0,.036,true);
  plate(M.visor,[[.083,1.55],[.452,1.49],[.48,1.764],[.079,1.812]],.036,.007,true);
  plate(E,[[.063,1.76],[.49,1.718],[.51,1.817],[.065,1.87]],.048,.135,true);
  rod(D,[.08,1.87,-.95],[.49,1.82,-.96],.018,{two:true,n:10});
  box(D,0,1.54,-1.02,.137,.066,.084);
  box(M.day,0,1.54,-1.065,.079,.019,.011);
  // Chin recess with its paired barrels and elevation gearbox
  plate(D,[[-.287,.055],[.287,.055],[.29,.51],[-.29,.51]],0,.03);
  plate(B,[[-.247,.054],[.247,.054],[.253,.47],[-.253,.47]],.03,.012);
  disc(D,0,.21,-1.31,.12,.39,{axis:"x",n:20});
  for(const s of [-1,1]) {
    const x=s*.109;
    disc(M.steel,x,.32,-1.43,.073,.37,{n:16});
    disc(D,x,.32,-1.81,.04,.48,{n:12});
    disc(M.steel,x,.32,-2.04,.051,.075,{n:14});
    disc(B,x,.32,-2.08,.032,.008,{n:12});
    box(A,s*.315,.27,-1.255,.082,.5,.14,{rx:-.21});
    for(let i=0;i<3;i++) disc(D,x,.32,-1.54-i*.043,.064,.017,{n:14});
    for(const y of [.67,1.36]) disc(D,s*(y<1?.34:.43),y,-1.31+.21*y,.012,.018,{n:7});
  }

  // Cheek armour, stepped turret bearings and the diagonal break behind each ear
  const flank = (m,shape,x,d)=>extrude(m,shape,d,{plane:"zy",at:x,two:true,bevel:.009,bs:1});
  flank(D,[[-.48,1.86],[.77,1.86],[.69,.59],[.18,.6],[.12,1.2]],.686,.12);
  flank(A,[[-.42,1.86],[.76,1.86],[.68,.64],[.215,.65],[.155,1.24]],.77,.06);
  flank(A,[[-.79,.46],[-.51,1.79],[.07,1.2],[.14,.52],[-.31,.22]],.64,.15);
  for(const [x,r,d,m] of [[.791,.44,.105,A],[.85,.357,.07,E],[.89,.29,.06,D],[.93,.205,.06,M.steel],[1.04,.14,.23,D]])
    disc(m,x,.75,-.12,r,d,{axis:"x",n:28,two:true});
  disc(D,1.065,.62,-.12,.126,.13,{axis:"x",two:true,n:18});
  ring(E,.929,.75,-.12,.25,.014,{axis:"x",n:22,k:5,two:true});
  bolts(seq(8,i=>[.855,.75+.388*cos(i*PI/4),-.12+.388*sin(i*PI/4)]),.016,"x",true);
  // Hatch, grab rail and louvred radiator
  box(A,0,1.936,0,1.29,.042,1.55);
  for(const [y,r,m] of [[1.968,.39,D],[1.999,.35,A],[2.024,.265,E]]) disc(m,0,y,-.24,r,.038,{axis:"y",n:28});
  rod(D,[-.18,2.06,-.26],[.18,2.06,-.26],.02,{n:8});
  box(D,.15,2.042,-.26,.045,.056,.04,{two:true});
  tube(M.steel,[[.53,1.94,.23],[.53,2.01,.11],[.53,2.01,-.55],[.38,2.01,-.72],[0,2.01,-.72]],.014,{two:true,n:6,seg:12});
  box(D,0,1.977,.52,1.18,.075,.37);
  for(let i=-8;i<=8;i++) box(A,i*.068,2.032,.52,.028,.096,.36,{rx:.16});
  // Chase view: clipped service doors, twin turbine faces, heat exchangers and cabling
  box(D,0,1.196,.858,1.35,1.34,.126);
  for(const s of [-1,1]) {
    const x=s*.343;
    const panel=[[-.289,-.21],[-.22,-.28],[.23,-.28],[.289,-.21],[.289,.22],[.23,.28],[-.23,.28],[-.289,.22]];
    extrude(A,panel.map(([u,v])=>[x+u,1.53+v]),.06,{at:.917,bevel:.012,bs:1});
    box(E,x,1.74,.99,.246,.058,.04);
    disc(D,x+s*.08,1.5,.981,.032,.012,{n:10});
    const fan=s*.44;
    disc(B,fan,1.051,.93,.153,.05,{n:22});
    ring(A,fan,1.051,.962,.148,.018,{n:22,k:6});
    for(let i=0;i<6;i++) box(M.steel,fan,1.051,.96,.013,.267,.021,{rz:i*PI/6});
    disc(D,fan,1.051,.975,.062,.041,{n:14});
    box(B,s*.27,.746,.932,.3,.217,.07);
    for(let i=0;i<5;i++) box(E,s*.27,.655+i*.045,.98,.292,.012,.052);
    for(const u of [.191,.35]) box(M.steel,s*u,.747,1.01,.018,.218,.014);
    rod(A,[s*.61,.54,.905],[s*.716,1.885,.955],.027,{n:8});
    hose([[s*.17,1.25,.96],[s*.15,1.18,.998],[s*.025,1.14,.974],[0,.828,.956]],.014);
    hose([[s*.41,.55,.854],[s*.37,.36,.792],[s*.165,.29,.656],[s*.1,.12,.36]],.035);
  }
  disc(M.steel,0,.782,.95,.091,.094,{n:18});
  ring(A,0,.782,1,.082,.012,{n:16,k:5});
}
function pod(sign) {
  const x=sign*(sign<0?.12:.16);
  disc(M.frame,x,0,0,.143,.36,{axis:"x",n:18});
  disc(M.cream,sign*.3,0,0,.101,.04,{axis:"x",n:16});
  if(sign<0) {
    for(const y of [-.065,.065]) {
      disc(M.steel,x,y,-.44,.062,.79,{n:14});
      disc(M.frame,x,y,-.99,.038,.42,{n:12});
      for(let i=0;i<5;i++) disc(M.frame,x,y,-.58-.048*i,.071,.02,{n:12});
      disc(M.green,x,y,-1.2,.024,.007,{n:12});
    }
    box(M.paint,-.235,0,-.77,.032,.287,.27,{rx:.18});
    box(M.frame,x,0,-.74,.218,.042,.136);
  } else {
    disc(M.frame,x,0,-.42,.128,.86,{n:18});
    disc(M.steel,x,0,-1.17,.067,.97,{n:16});
    for(let i=0;i<7;i++) disc(M.paint,x,0,-.33-i*.072,.136,.04,{n:16});
    disc(M.frame,x,0,-1.59,.103,.29,{n:18});
    disc(M.black,x,0,-1.738,.076,.012,{n:16});
    disc(M.red,x,0,-1.746,.034,.008,{n:12});
  }
}
// ================================================================ a right leg, each piece hanging from its own joint; the knee bends forward, so the front of a piece is -Z
function thigh() {
  const L = K.thigh; disc(M.paint, 0.0, 0, 0, 0.33, 0.27, { axis: "x", n: 40 }); disc(M.cream, 0.14, 0, 0, 0.24, 0.03, { axis: "x", n: 36 }); disc(M.frame, 0.16, 0, 0, 0.13, 0.04, { axis: "x", n: 28 }); bolts(seq(8, (i) => [0.16, 0.185 * cos((i * PI) / 4), 0.185 * sin((i * PI) / 4)]));
  extrude(M.paint, fillet([[-0.3, 0.02], [0.3, 0.02], [0.27, -0.55], [0.15, -L + 0.12], [-0.17, -L + 0.12], [-0.31, -0.5]], 0.06, 3), 0.24, { plane: "zy", at: -0.12, bevel: 0.03 });
  extrude(M.frame, fillet([[-0.17, -0.42], [0.15, -0.42], [0.08, -0.98], [-0.1, -0.98]], 0.04, 2), 0.05, { plane: "zy", at: 0.105, bevel: 0.01 }); for (let i = 0; i < 4; i++) box(M.black, 0.157, -0.52 - i * 0.11, -0.005, 0.01, 0.05, 0.2 - i * 0.02);
  box(M.cream, 0.121, -0.31, -0.01, 0.012, 0.06, 0.5); disc(M.frame, 0, -L, 0, 0.2, 0.34, { axis: "x", n: 32 });
  // the ram behind that straightens the knee
  rod(M.frame, [0, -0.2, 0.32], [0, -0.82, 0.27], 0.075, { n: 20 }); rod(M.ram, [0, -0.8, 0.27], [0, -1.2, 0.235], 0.042, { n: 16 }); disc(M.steel, 0, -0.2, 0.32, 0.075, 0.2, { axis: "x", n: 16 }); hose([[0.06, -0.3, 0.38], [0.14, -0.1, 0.34], [0.05, 0.12, 0.3]], 0.018); hose([[-0.05, -0.75, 0.34], [-0.12, -0.5, 0.42], [-0.08, -0.1, 0.36]], 0.018);
}
function shin() {
  const L = K.shin; disc(M.steel, 0.0, 0, 0, 0.13, 0.42, { axis: "x", n: 26 }); disc(M.cream, 0.19, 0, 0, 0.15, 0.03, { axis: "x", n: 28 }); disc(M.cream, -0.19, 0, 0, 0.15, 0.03, { axis: "x", n: 28 });
  // knee guard: a thick rubber-faced cap, for leaning on rock
  extrude(M.paint, fillet([[-0.27, 0.12], [-0.17, 0.2], [-0.12, 0.05], [-0.14, -0.28], [-0.26, -0.24]], 0.04, 2), 0.36, { plane: "zy", at: -0.18, bevel: 0.03 }); box(M.pad, 0, -0.04, -0.285, 0.28, 0.26, 0.05, { b: 0.02 });
  for (const s of [-1, 1]) extrude(M.frame, fillet([[-0.15, 0.1], [0.14, 0.1], [0.17, -0.3], [0.08, -L + 0.02], [-0.08, -L + 0.02], [-0.15, -0.35]], 0.05, 2), 0.07, { plane: "zy", at: s > 0 ? 0.075 : -0.145, bevel: 0.015 });
  extrude(M.paint, fillet([[-0.21, -0.32], [-0.13, -0.3], [-0.06, -L + 0.2], [-0.13, -L + 0.17]], 0.02, 2), 0.3, { plane: "zy", at: -0.15, bevel: 0.02 }); box(M.cream, 0, -0.62, -0.193, 0.26, 0.06, 0.012, { rx: 0.09 }); box(M.black, 0, -0.75, -0.18, 0.18, 0.012, 0.012); box(M.black, 0, -0.8, -0.175, 0.18, 0.012, 0.012);
  // two springs of a shock absorber down the back, and the ankle's own ram
  rod(M.ram, [0, -0.18, 0.18], [0, -1.02, 0.11], 0.032, { n: 14 }); for (let i = 0; i < 11; i++) ring(M.paint, 0, -0.34 - i * 0.048, 0.166 - i * 0.004, 0.062, 0.013, { axis: "y", n: 18, k: 6 }); rod(M.frame, [0, -0.84, 0.125], [0, -1.05, 0.108], 0.06, { n: 16 });
  disc(M.frame, 0, -L, 0, 0.13, 0.33, { axis: "x", n: 26 }); disc(M.steel, 0, -L, 0, 0.07, 0.38, { axis: "x", n: 20 }); hose([[0.1, -0.05, 0.14], [0.13, -0.4, 0.24], [0.1, -0.9, 0.16], [0.06, -L + 0.08, 0.1]], 0.016);
  // External four-bar linkage over the ankle
  for(const s of [-1,1]) {
    const x=s*.172;
    rod(M.cream,[x,-.49,.119],[x,-1.07,.184],.026,{n:8});
    rod(M.paint,[x,-1.07,.184],[x,-L,0],.049,{n:8});
    for(const [y,z] of [[-.49,.119],[-1.07,.184],[-L,0]]) {
      disc(M.frame,x,y,z,.068,.063,{axis:"x",n:12});
      disc(M.steel,x*1.19,y,z,.038,.021,{axis:"x",n:8});
    }
  }

}
function hoof() {
  const y=-K.ankle;
  disc(M.pad,0,y+.019,-.04,.344,.038,{axis:"y",n:24});
  disc(M.paint,0,y+.103,-.04,.36,.137,{axis:"y",n:24,r2:.213});
  disc(M.frame,0,y+.18,-.04,.214,.045,{axis:"y",n:24});
  for(const s of [-1,1]){
    extrude(M.paint,[[-.36,y+.081],[-.13,.04],[.08,.064],[.21,y+.093]],.072,{plane:"zy",at:s*.127-.036,bevel:.012,bs:1});
    disc(M.steel,s*.166,0,0,.092,.047,{axis:"x",n:16});
    disc(M.frame,s*.19,0,0,.045,.017,{axis:"x",n:10});
    extrude(M.steel,[[-.38,y+.144],[-.55,y+.108],[-.684,y],[-.56,y+.012],[-.38,y+.061]],.044,{plane:"zy",at:s*.059-.022});
  }
  rod(M.frame,[0,y+.175,-.14],[0,y+.075,-.49],.081,{n:12});
  disc(M.frame,0,0,0,.095,.32,{axis:"x",n:18});
}
const root = node(rig.id), add = (name, draw, parent = root, at = [0, 0, 0]) => { const n = node(name); draw(); flush(n); n.position.set(...at); parent.add(n); return n; };
add("Body", hips); const c = add("Cab", cab, root, [0, RING, 0]); add("GunL", () => pod(-1), c, [-1.12, 0.62, -0.12]); add("GunR", () => pod(1), c, [1.12, 0.62, -0.12]); add("Thigh", thigh); add("Shin", shin); add("Hoof", hoof);
// Narrow paired rails, leaving all pivot centres and segment lengths unchanged.
for(const name of ["Thigh","Shin"]) root.getObjectByName(name).children.forEach(o=>o.geometry.scale(.85,1,.78));
if (!process.env.DRAFT) {
  bakeTree(root, { reach: 0.24, strength: 0.72 });
  // Dust collects against the soles. Keep the baked shading in vertex colours.
  root.getObjectByName("Hoof").traverse(o => {
    const a = o.geometry?.attributes;
    if (!a?.color) return;
    const c = a.color;
    for (let i=0;i<c.count;i++) {
      const dirt = T.MathUtils.clamp((-a.position.getY(i)-.06)*3,0,.7);
      c.setXYZ(i,c.getX(i)*(1-.36*dirt),c.getY(i)*(1-.52*dirt),c.getZ(i)*(1-.65*dirt));
    }
  });
}
const out = fileURLToPath(new URL("../../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url));
fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
let tris = 0; root.traverse((o) => { if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; }); console.log(rig.id, fs.statSync(out).size + " bytes", Math.round(tris) + " triangles");

