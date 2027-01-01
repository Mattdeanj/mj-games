// Build real terrain and signs without starting an engine, renderer or drive.
import { serve } from "./serve.mjs";
import { readdirSync } from "node:fs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const server = await serve(), browser = await (pw.default || pw).chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("**/js/app.js", r => r.fulfill({ contentType:"text/javascript",body:"" }));
  await page.goto(server.url);
  const ids = readdirSync(new URL("../data/",import.meta.url)).filter(id=>/^[tkp]\d+$/.test(id));
  if (!ids.length) throw Error("No trails found");
  const result = await page.evaluate(async ids => {
    const T = await import("./vendor/three.module.min.js"), { World } = await import("./js/world.js");
    const { Markers } = await import("./js/scenery.js");
    const {City} = await import("./js/city.js");
    const {RaceDay} = await import("./js/raceday.js");
    await document.fonts.ready;
    let count=0, max=0;
    for (const id of ids) {
      const url="./data/"+id+"/", meta=await (await fetch(url+"meta.json")).json();
      const w=new World(meta,async f=>new Uint8Array(await (await fetch(url+f)).arrayBuffer()));
      await w.init();
      const scene=new T.Scene(), markers=new Markers(scene,w), kit=markers.signs;
      const check=(ok,msg)=>{if(!ok)throw Error(id+" "+msg);};
      if(!id.startsWith("t")) {
        const data=meta.city && await (await fetch(url+"city.json")).json();
        if(data)new City(scene,w,data,"low");
        if(meta.paved?.raceday)new RaceDay(scene,w,"medium");
        kit.build();
        if(data)for(const [name] of data.sights){
          const a=kit.items.find(a=>a.local&&a.text===name);
          check(a&&Number.isFinite(w.walkY(a.x,a.z)),name+" off pavement");
        }
        if(id==="k6"||id==="k7"){
          const bends=kit.items.filter(a=>a.local);
          check(bends.length>=6,"missing bend signs");
          for(const a of bends){
            check(Math.abs(a.turn)===1,"bend sign without a direction");
            // It points to where the road has gone 90 m on, and stands no lower than the road beside it.
            const i=w.nearestOnPath(a.x,a.z), s=i*meta.pathStep, o=w.pathAt(s,{}), q=w.pathAt(s+(a.kind==="chevron"?31:96),{});
            check((q.x-o.x)*-o.hz+(q.z-o.z)*o.hx>0===a.turn>0,"bend sign at "+Math.round(s)+" m points the wrong way");
            check(a.y-a.h/2>w.height(o.x,o.z)+1,"bend sign at "+Math.round(s)+" m hidden below the road");
          }
        }
        for(const a of kit.items)check((a.range[0][1]-a.range[0][0])/3<=(a.w>6?2500:600),a.text+" triangles");
        // Where there is no trail to follow, its arches go and the place's own signs stay.
        const arches=markers.trailSigns.length, all=kit.items.length;
        markers.hide();check(kit.items.length===all-arches&&!kit.items.some(a=>markers.trailSigns.includes(a)),"arches left after hide()");
        if(!all){markers.dispose();continue;}      // (Laguna Seca: its name is on its bridge, its boards are js/speedway.js)
        kit.items.push(...markers.trailSigns);
        kit.low=true;kit.build();
        check(!kit.bump && kit.map.image.width===1024,"Low atlas");
        markers.dispose();continue;
      }
      kit.build();
      check(kit.bump && kit.map.image.width===2048,"Medium atlas");
      const expected=[];
      // c09daf8 used these distances along the centreline and offsets normal to it.
      function at(s,d,lift,name){
        const o=w.pathAt(s,{}), x=o.x-o.hz*d,z=o.z+o.hx*d;
        const y=d?w.height(x,z)+lift:Math.max(...[-4.6,0,4.6].map(l=>w.height(x-o.hz*l,z+o.hx*l)))+4.1;
        expected.push([x,y,z,Math.atan2(-o.hx,-o.hz),name]);
      }
      at(Math.min(14,w.length*.05),0,0,meta.name.toUpperCase());
      at(w.length-8,0,0,"TRAIL END");
      for(const o of w.obstacles)at(Math.max(2,o.s0-7),4.4*(-o.bypass||1),2.3,o.name.toUpperCase());
      for(const m of meta.marks||[]){
        let s=m.s;
        for(const o of w.obstacles)if(s>o.s0-16&&s<o.s1+6)s=o.s0-16;
        at(Math.max(24,s),4.6*m.side,1.95,m.name);
      }
      check(kit.items.length===expected.length,"count");
      for(const [i,a] of kit.items.entries()){
        const [x,y,z,yaw,name]=expected[i],tile=a.tiles[0];
        check(Math.hypot(x-a.x,y-a.y,z-a.z,yaw-a.yaw)<1e-5,name+" moved");
        check(tile.lines.map(l=>l.str).join(" ")===[name,a.sub].filter(Boolean).join(" "),name+" truncated");
        for(const t of a.tiles)for(const l of t.lines){
          check(l.x-l.width/2>=.06*t.W&&l.x+l.width/2<=.94*t.W&&l.top>.025*t.H&&l.bottom<.975*t.H,name+" margins "+JSON.stringify(l));
        }
        const tris=(a.range[0][1]-a.range[0][0])/3;
        check(Number.isInteger(tris)&&tris<=(i<2?2500:600),name+" triangles "+tris);
        if(i>=2)max=Math.max(max,tris);
        count++;
      }
      const resources=[kit.map,kit.bump,kit.material];
      for(const cell of kit.root.children){
        resources.push(cell.geo);
        const pos=cell.geo.attributes.position, v=new T.Vector3();
        for(const a of cell.parts){
          // Inspect the generated triangles in board space. Only short carriage
          // bolt heads may stand proud, outside the inscription.
          for(const [start,end] of a.range)for(let j=start;j<end;j++){
            v.fromBufferAttribute(pos,cell.indices[j]).add(cell.position).sub(a);
            v.applyAxisAngle(new T.Vector3(0,1,0),-a.yaw).applyAxisAngle(new T.Vector3(0,0,1),-a.lean);
            if(Math.abs(v.x)<a.w*.49&&Math.abs(v.y)<a.h*.49&&v.z>a.front+.001){
              check(v.z<=a.front+.028&&Math.abs(v.x)>a.w*(a.w>6?.36:.42),a.text+" obstructed");
            }
          }
        }
      }
      // Drive the actual index ranges across the detail and culling thresholds.
      const cell=kit.root.children[0], camera=new T.PerspectiveCamera(), a=cell.parts[0];
      for(const [d,lod] of [[1,0],[95,1],[900,2],[4,0]]){
        camera.position.set(a.x+d,a.y,a.z); camera.updateMatrixWorld(); cell.update(camera);
        check(a.lod===lod,"detail selection");
      }
      let freed=0;
      for(const r of resources)r.addEventListener("dispose",()=>freed++);
      markers.dispose();check(freed===resources.length&&!scene.children.length,"leak");
    }
    return {places:ids.length,trailSigns:count,max};
  },ids);
  console.log("Signs passed",result);
} finally {await browser.close();server.close();}
