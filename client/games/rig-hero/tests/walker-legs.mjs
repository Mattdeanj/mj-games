// node tests/walker-legs.mjs : the walker's drawn legs stay out of the ground (the owner, 2026-12-28: "it's legs are sticking through the rock").
// Its real model is walked over made-up slopes, ledges and gullies, and every piece of it is felt for ground above it.
import fs from "node:fs"; const R = new URL("../", import.meta.url).href;
globalThis.self??=globalThis; globalThis.createImageBitmap??=async()=>({width:1,height:1,close(){}});
const T=await import(R+"vendor/three.module.min.js"),{GLTFLoader}=await import(R+"vendor/GLTFLoader.js"),{MeshoptDecoder}=await import(R+"vendor/meshopt_decoder.module.js"),{buildRig}=await import(R+"js/rig-model.js"),{Vehicle}=await import(R+"js/physics.js"),{RIG}=await import(R+"js/rigs.js"),{World}=await import(R+"js/world.js");
const bytes=fs.readFileSync(new URL("models/ibex-walker.glb", R)),buf=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
async function model(v){const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf,"");const parts={};for(const n of ["Body","Cab","Thigh","Shin","Hoof"]){const o=scene.getObjectByName(n);o.updateMatrixWorld(true);const inv=o.matrixWorld.clone().invert(),P=[],seen=new Set(),q=new T.Vector3();o.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i++){q.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);const k=[q.x,q.y,q.z].map(x=>Math.round(x/0.09)).join();if(!seen.has(k)){seen.add(k);P.push(q.x,q.y,q.z)}}});parts[n]=P}
 const M=buildRig(v.rig,v,[],scene);return{M,parts}}
const MM=new T.Matrix4(),q=new T.Vector3();
function clip(M,parts,w){const G=M.root.children,out={};M.root.updateMatrixWorld(true);const list=[["Hips",M.body.children[0],parts.Body],["Cab",M.body.children[1],parts.Cab]];G.slice(1,7).forEach((g,i)=>list.push([["Thigh","Shin","Hoof"][i>>1],g.children[0],parts[["Thigh","Shin","Hoof"][i>>1]]]));for(const [n,o,P] of list){let d=0;for(let i=0;i<P.length;i+=3){q.set(P[i],P[i+1],P[i+2]).applyMatrix4(o.matrixWorld);d=Math.max(d,w.height(q.x,q.z)-q.y)}out[n]=Math.max(out[n]||0,d)}return out}
const Pw=World.prototype;function mk(base,surf=1){const height=(x,z)=>base(x,z)-(w.rutN?w.rutAt(x,z):0);const w={boards:[],waters:[],ruts:new Map(),rutN:0,_rb:null,_rbk:-1,rutAt:Pw.rutAt,_rutSet:Pw._rutSet,press:Pw.press,fill:Pw.fill,height,ground:height,normal(x,z,o,e=.35){const dx=height(x+e,z)-height(x-e,z),dz=height(x,z+e)-height(x,z-e),l=Math.hypot(dx,2*e,dz);o[0]=-dx/l;o[1]=2*e/l;o[2]=-dz/l;return o},surface:()=>surf,tread:()=>1,board:()=>false,waterDepth:()=>0};return w}
const {ROCK}=await import(R+"js/surfaces.js");const I=o=>({drive:0,brake:0,steer:0,reverse:false,handbrake:false,...o});
const S=(d)=>Math.tan(d/57.3);
const cases=[["flat",mk(()=>0,ROCK),0],["up 30",mk((x,z)=>Math.max(0,-5-z)*S(30),ROCK),0],["up 45",mk((x,z)=>Math.max(0,-5-z)*S(45),ROCK),0],["down 40",mk((x,z)=>-Math.max(0,-5-z)*S(40),ROCK),0],["side 35",mk((x,z)=>x*S(35),ROCK),0],["ledge 1.2",mk((x,z)=>1.2*Math.max(0,Math.min(1,(-8-z)/.12)),ROCK),0],["boulders",mk((x,z)=>.7*Math.sin(x*.9)*Math.cos(z*.7)+.3*Math.sin(z*2.3+x),ROCK),1.7],["gully",mk((x,z)=>Math.min(3,x*x*.35)+Math.max(0,-5-z)*S(25),ROCK),0]];

// [the legs: 19 steps out of 20, and at worst; the hoofs: 19 out of 20], m: a sharp change of slope at speed may still brush a shin for a moment
let bad = 0; for (const [name, w, x] of cases) {
  const v = new Vehicle(RIG["ibex-walker"], [], w); v.place(x, 0, 0); const { M, parts } = await model(v), legs = [], hoofs = [], hull = [];
  for (let i = 0; i < 720; i++) { const inp = I({ drive: 0.5 }); v.step(1 / 60, inp); M.sync(inp); if (i > 90 && i % 4 === 0) { const c = clip(M, parts, w); legs.push(Math.max(c.Thigh, c.Shin)); hoofs.push(c.Hoof); hull.push(Math.max(c.Hips, c.Cab)); } }
  for (const a of [legs, hoofs, hull]) a.sort((p, q) => p - q); const at = (a, k) => a[Math.min(a.length - 1, a.length * k | 0)], cm = q => (q * 100).toFixed(0) + " cm", ok = at(legs, 0.5) < 0.02 && at(legs, 0.95) < 0.22 && at(legs, 1) < 0.5 && at(hoofs, 0.5) < 0.06 && at(hoofs, 0.95) < 0.3 && at(hull, 1) < 0.05 && -v.p[2] > 20;
  console.log((ok ? "ok   " : "FAIL ") + name + "  (legs in the ground: usually " + cm(at(legs, 0.5)) + ", 1 step in 20 over " + cm(at(legs, 0.95)) + ", at worst " + cm(at(legs, 1)) + "; hoofs " + cm(at(hoofs, 0.5)) + ", " + cm(at(hoofs, 0.95)) + "; walked " + (-v.p[2]).toFixed(0) + " m)"); if (!ok) bad++; M.dispose();
}
console.log(bad ? bad + " failed" : "Walker legs check passed."); process.exitCode = bad ? 1 : 0;
