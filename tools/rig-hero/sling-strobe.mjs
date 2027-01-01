// Pictures of how Kestrel moves, to judge by eye: a swing down a street as a strobe photo from the side and from behind, and the blows he
// lands on a car as a strip of frames. Uses the game's own movement, poses and webs.
//   node tools/rig-hero/sling-strobe.mjs <out folder> [swing|car] [rig id of the car]
import http from "node:http";import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright").then(m=>m.chromium?m:m.default);
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),"../../client/games/rig-hero"),out=process.argv[2]||".",what=process.argv[3]||"",car=process.argv[4]||"toyota-older";
const TYPE={".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".html":"text/html",".wasm":"application/wasm"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(q.url==="/strobe.html"){r.setHeader("content-type","text/html");r.end("<canvas id=c></canvas>");return;}
  fs.readFile(f,(e,b)=>{if(e){r.statusCode=404;r.end();return;}r.setHeader("content-type",TYPE[path.extname(f)]||"application/octet-stream");r.end(b);});}).listen(0);
await new Promise(r=>srv.once("listening",r));
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const g=await b.newPage({viewport:{width:1600,height:900}});g.on("pageerror",e=>console.log("page:",e.message));g.on("console",m=>console.log(m.text()));
await g.goto("http://localhost:"+srv.address().port+"/strobe.html");
const shots=await g.evaluate(async ([what,carId])=>{
  const T=await import("./vendor/three.module.min.js"),{Vehicle}=await import("./js/physics.js"),{RIG}=await import("./js/rigs.js"),{Sites}=await import("./js/sling-sites.js"),{Combat}=await import("./js/sling-combat.js"),{Filaments}=await import("./js/sling-fx.js"),{buildRig,loadRig}=await import("./js/rig-model.js");
  const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.autoClear=false;const shots={};
  const world={height:()=>0,coarse:()=>0,surface:()=>0,normal:(x,z,o=[])=>{o[0]=0;o[1]=1;o[2]=0;return o;},length:100,path:[],meta:{}};
  const scene=()=>{const s=new T.Scene();s.add(new T.HemisphereLight(0xffffff,0x8899aa,2.2));const d=new T.DirectionalLight(0xffffff,2.5);d.position.set(6,9,4);s.add(d);return s;};
  const grab=(w,h)=>R.domElement.toDataURL("image/jpeg",.9);
  const kestrel=async()=>{const v=new Vehicle(RIG.kestrel,new Set(),world);v.place(0,0,0);return {v,s:v.tracks,m:buildRig(RIG.kestrel,v,new Set(),await loadRig(RIG.kestrel,{}))};};
  if(what!=="car"){
    const box=(x,z,w,d,h)=>({h,p:[x*10,z*10,(x+w)*10,z*10,(x+w)*10,(z+d)*10,x*10,(z+d)*10]});
    for(const view of ["side","behind"]){
      const {v,s,m}=await kestrel(),S=scene(),fx=new Filaments(S,false);fx.lines.material.color.set(0x335577);S.add(m.root);S.background=null;
      s.sites=new Sites(world,{Y:()=>0,data:{buildings:[box(12,-900,20,1000,70),box(-32,-900,20,1000,70)]}});s.targets=[];
      v.p[1]=25;v.v[2]=-24;s.ground=false;
      const W=1800,H=view==="side"?760:700;R.setSize(W,H);R.setClearColor(0xe9eef2);R.clear();
      let t=0,hand=0,step=view==="side"?10:9,n=0,z0=0,y0=0;const log=[];
      const cam=new T.OrthographicCamera(-50,50,50*H/W,-50*H/W,.1,400);
      for(let f=0;f<300;f++){
        t+=1/60;if(t>1.09){t=0;hand=1-hand;}const on=t<.95,warm=f<124;
        v.step(1/60,{drive:0,brake:0,steer:0,way:{x:0,y:1},sling:{yaw:0,pitch:.18,sprint:true,left:+(on&&!hand),right:+(on&&!!hand)}});s.events.length=0;m.sync();
        if(f===124){z0=v.p[2];y0=v.p[1];}
        if(warm)continue;
        if(f%6===0)log.push([(f/60).toFixed(1),"y"+v.p[1].toFixed(1),"v"+v.speed.toFixed(0),"vy"+v.v[1].toFixed(0),s.web.map(w=>w?"W":"-").join("")].join(" "));
        if(view==="side"&&f%step===0){
          fx.draw(m,s);cam.position.set(80,y0+4,z0-48);cam.lookAt(0,y0+4,z0-48);R.render(S,cam);
        }else if(view==="behind"&&f%step===0&&n<14){
          // one frame to a cell
          const c=n%7,r=n/7|0,w=W/7,h=H/2,C=new T.PerspectiveCamera(50,w/h,.1,300);C.position.set(0,v.p[1]+1.2,v.p[2]+5.5);C.lookAt(v.p[0],v.p[1]+.5,v.p[2]-3);C.position.x=v.p[0]+1.4;C.lookAt(v.p[0],v.p[1]+.3,v.p[2]);
          fx.draw(m,s);R.setViewport(c*w,(1-r)*h,w,h);R.render(S,C);n++;
        }
      }
      R.setViewport(0,0,W,H);shots["swing-"+view]=grab();if(view==="side")console.log(log.join("\n"));
    }
  }
  if(what!=="swing"){
    // The car is a real one, so it stands in a real place: the arena.
    const {World}=await import("./js/world.js"),read=async f=>new Uint8Array(await (await fetch("./data/k4/"+f)).arrayBuffer()),W4=new World(JSON.parse(new TextDecoder().decode(await read("meta.json"))),read);await W4.init();await W4.loadAll();
    const v=new Vehicle(RIG.kestrel,new Set(),W4),s=v.tracks,m=buildRig(RIG.kestrel,v,new Set(),await loadRig(RIG.kestrel,{})),S=scene(),c=new Vehicle(RIG[carId],new Set(),W4);v.place(0,0,0);c.place(0,-6,0);const cm=buildRig(RIG[carId],c,new Set(),await loadRig(RIG[carId],{}));S.add(m.root,cm.root);
    const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0xa9a49a}));floor.rotation.x=-Math.PI/2;floor.position.y=W4.height(0,-6);S.add(floor);
    s.sites=new Sites(W4,null);s.targets=[c];
    const k=new Combat(s);const go=u=>{c.step(1/60,{drive:0,brake:1,steer:0});v.step(1/60,{drive:0,brake:0,steer:0,way:{x:0,y:0},sling:{yaw:0,pitch:.1,...u}});k.step(1/60,u,null,null);s.events.length=0;m.sync();cm.sync();};
    for(let i=0;i<150&&!s.ride;i++)go({yaw:0,pitch:0,strike:i%40<20});for(let i=0;i<60;i++)go({yaw:0,pitch:0});
    console.log("riding",!!s.ride);
    const W=1800,N=8,ROWS=3,w=W/N,h=290;R.setSize(W,h*ROWS);R.setClearColor(0xbfd3e0);R.clear();let n=0;
    const shot=()=>{const C=new T.PerspectiveCamera(30,w/h,.1,100),a=.9;C.position.set(c.p[0]+4.6*Math.sin(a),c.p[1]+2.2,c.p[2]-4.6*Math.cos(a));C.lookAt(v.p[0],v.p[1]-.35,v.p[2]);R.setViewport(n%N*w,(ROWS-1-(n/N|0))*h,w,h);R.setScissor(n%N*w,(ROWS-1-(n/N|0))*h,w,h);R.setScissorTest(true);R.render(S,C);n++;};
    for(let f=0;n<N*ROWS&&f<400;f++){go({yaw:0,pitch:0,melee:n>0,dodge:false});if([1,8,14,17,19,22,28,38].includes(f%48))shot();}
    shots["car-"+carId]=grab();
  }
  return shots;
},[what,car]);
for(const [n,d] of Object.entries(shots))fs.writeFileSync(path.join(out,n+".jpg"),Buffer.from(d.split(",")[1],"base64"));
console.log(Object.keys(shots).join(" "));await b.close();srv.close();
