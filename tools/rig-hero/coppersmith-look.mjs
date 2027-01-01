// Pictures of the Coppersmith outside the game: node tools/rig-hero/coppersmith-look.mjs out.jpg 900 800 "k,yaw,pitch,distance,height[,fight or aim]" ... (k: 0 truck, 1 robot; one view each, in a row)
import fs from "node:fs"; import path from "node:path"; import {pathToFileURL} from "node:url";
const src=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../../client/games/rig-hero"),{serve}=await import(pathToFileURL(src+"/tests/serve.mjs")),pw=await import("/opt/node22/lib/node_modules/playwright/index.mjs"),{chromium}=pw.default||pw;
const [,,out,W,H,...views]=process.argv,s=await serve(),b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]}),page=await b.newPage();
page.on("pageerror",e=>console.log("!!",e.message));page.on("console",m=>{if(m.type()==="error")console.log(m.text())});
await page.route("**/__c.html",r=>r.fulfill({contentType:"text/html",body:"<body></body>"}));await page.goto(s.url+"__c.html");
const POSES={fight:{at:[0,-0.12,0],chest:[0,-16,0],head:[4,14,0],uarm:[52,0,10],farm:[62,0,0],uarmL:[30,0,-14],farmL:[95,-14,0],thigh:[10,0,7],shin:[-16,0,-3],foot:[6,0,-4],thighL:[24,0,-7],shinL:[-30,0,3],footL:[6,0,4]},
 aim:{at:[0,-0.1,0],chest:[0,12,0],head:[0,-10,0],uarm:[84,-10,4],farm:[6,0,0],uarmL:[20,0,-14],farmL:[60,0,0],thigh:[-10,0,9],shin:[-10,0,-4],foot:[20,0,-5],thighL:[22,0,-9],shinL:[-28,0,4],footL:[6,0,5]}};
const url=await page.evaluate(async({W,H,views,POSES})=>{const T=await import("./vendor/three.module.min.js"),{GLTFLoader}=await import("./vendor/GLTFLoader.js"),{MeshoptDecoder}=await import("./vendor/meshopt_decoder.module.js"),{RGBELoader}=await import("./vendor/RGBELoader.js"),P=await import("./js/coppersmith-pose.js");
const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);const g=(await l.loadAsync("models/coppersmith.glb")).scene;
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W,H);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.25;
const env=await new RGBELoader().loadAsync("models/gamrig.hdr");env.mapping=T.EquirectangularReflectionMapping;const scene=new T.Scene();scene.environment=new T.PMREMGenerator(r).fromEquirectangular(env).texture;
scene.background=new T.Color(0x8f9297);scene.fog=new T.Fog(0x8f9297,30,70);const fl=new T.Mesh(new T.PlaneGeometry(200,200).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x8b857c,roughness:.95,envMapIntensity:.5}));fl.receiveShadow=true;scene.add(fl);
const sun=new T.DirectionalLight(0xffe9cc,3.2);sun.position.set(-7,13,-10);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9});sun.shadow.normalBias=.03;scene.add(sun);const rim=new T.DirectionalLight(0xbcd4ff,1.6);rim.position.set(8,6,9);scene.add(rim);
const all=new T.Group();scene.add(all);const items=[];for(const n in P.PARTS){const o=g.getObjectByName(n);if(!o){console.error("no "+n);continue}for(const left of P.PARTS[n].two?[0,1]:[0]){const h=new T.Group();h.matrixAutoUpdate=false;const c=left?o.clone():o;h.add(c);all.add(h);items.push([n,left,h])}}
all.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});
const c=document.createElement("canvas");c.width=W*views.length;c.height=H;const x=c.getContext("2d"),cam=new T.PerspectiveCamera(30,W/H,.1,200);let i=0;
for(const v of views){const q=v.split(","),[k,yaw,pitch,d,ty]=q.map(Number),B=P.bones(POSES[q[5]]||{});for(const [n,left,h] of items){P.place(n,k,B,left,h.matrix);h.matrixWorldNeedsUpdate=true}
const a=yaw*Math.PI/180,e=pitch*Math.PI/180;cam.position.set(Math.sin(a)*Math.cos(e)*d,ty+Math.sin(e)*d,-Math.cos(a)*Math.cos(e)*d);cam.lookAt(0,ty,0);r.render(scene,cam);x.drawImage(r.domElement,W*i++,0,W,H)}
return c.toDataURL("image/jpeg",.9)},{W:+W,H:+H,views,POSES});fs.writeFileSync(out,Buffer.from(url.split(",")[1],"base64"));await b.close();s.close();
