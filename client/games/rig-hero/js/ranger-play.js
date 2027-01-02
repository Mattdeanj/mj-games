// The space ranger's driver's side: his keys, the view, and the laser on his wrist. The game holds it as `g.sling`, as it does Kestrel's
// (js/sling-play.js), and asks the same things of it: read, combat.step, camera, look, cancelTouches, dispose.
import * as T from "../vendor/three.module.min.js";
import {feedback} from "./sling-fx.js";
import {trafficTargets} from "./sling-combat.js";
import {Sites} from "./sling-sites.js";
import {Crosshair} from "./crosshair.js";
import {STREAM} from "./cannon.js";
import {loaded,spend,reload,counter} from "./mags.js";
import {wrist,BOOST} from "./ranger.js";
const {sin,cos,atan2,min,max,hypot,abs,PI}=Math;
const wrap=a=>atan2(sin(a),cos(a));
const RING=.16,FAR=260,NEAR_IT=.05;      // where on the view the ring stands; how far he shoots, m; how near the line of the view a target is what is meant, rad
const STOPS=6,BROKEN=14;      // hits that stop a city's car, and how long it stands there smoking, s
const KEYS=[["boost","Boost","Go fast. In the air a tap keeps it on"],["down","Down","Fly down, and land"],["jump","Jump","Jump. In the air, hold it to fly up"]];
export class RangerPlay {
  constructor(g){
    this.g=g;const s=this.s=g.veh.tracks,hud=g.hud,root=hud.root;
    this.place();this.touch={};this.pitch=.18;this.combat={step:dt=>this.shoot(dt)};this.wait=0;this.cars=[];
    this.cannon=g.guns();this.ray=new T.Raycaster();this.jet=new Jet(g.sound);this.puff=0;
    this.abort=new AbortController();const opts={capture:true,signal:this.abort.signal};
    for(const el of [hud.tele,hud.dash.el,hud.dashShow,hud.touchEls[1],hud.act.camera,g.derby&&hud.act.reset])el?.style.setProperty("display","none","important");
    root.classList.add("is-sling","is-ranger");
    const box=this.box=document.createElement("div");box.className="sling-keys ranger-keys";hud.feet.append(box);this.buttons={};
    for(const [id,name,title] of KEYS){
      const b=this.buttons[id]=document.createElement("button");b.type="button";b.textContent=name;b.title=title;b.className="r-"+id;box.append(b);
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.touch[id]=true;b.classList.add("down");if(id==="boost"&&s.fly)this.latch=!this.latch;};
      b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>{this.touch[id]=false;b.classList.remove("down");};
    }
    const status=this.status=document.createElement("div");status.className="ranger-status";root.append(status);
    // the round key, the ring and the marks of a hit, as every other gun in the game has them
    this.sight=new Crosshair(g,[{id:"wrist",name:"Laser",mag:true,title:"Fire the laser on his wrist, for as long as it is held",press:()=>{if(!loaded(g.veh,"wrist"))g.sound.click();},state:()=>counter(g.veh,"wrist")}]);
    // The view: drag it to look round. Hold still on it, or tap, and he shoots where the finger is; sliding then takes the aim along.
    const canvas=g.app.canvas,pts=this.pts=new Map();
    this.cancelTouches=()=>{pts.clear();this.touch={};this.latch=false;this.spot=null;this.trigger=false;for(const k in this.buttons)this.buttons[k].classList.remove("down");};
    addEventListener("blur",this.cancelTouches,opts);canvas.addEventListener("contextmenu",e=>e.preventDefault(),opts);
    const where=(p,e)=>{const r=canvas.getBoundingClientRect();p.u=2*(e.clientX-r.left)/r.width-1;p.v=1-2*(e.clientY-r.top)/r.height;};
    canvas.addEventListener("pointerdown",e=>{
      if(g.paused||g.done||g.kid||e.button===1)return;
      e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);const p={x:e.clientX,y:e.clientY};where(p,e);pts.set(e.pointerId,p);
      setTimeout(()=>{if(pts.get(e.pointerId)===p&&!p.drag){p.fire=true;this.spot=p;}},130);
    },opts);
    canvas.addEventListener("pointermove",e=>{
      const p=pts.get(e.pointerId);if(!p)return;e.stopImmediatePropagation();where(p,e);if(p.fire)return;
      const x=e.clientX-p.x,y=e.clientY-p.y;if(!p.drag&&hypot(x,y)<7)return;
      p.drag=true;p.x=e.clientX;p.y=e.clientY;this.turn(-x*.006,y*.005);
    },opts);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{
      const p=pts.get(e.pointerId);if(!p)return;e.stopImmediatePropagation();pts.delete(e.pointerId);
      if(!p.drag&&!p.fire&&type==="pointerup"){this.spot=p;p.until=g.veh.time+.1;}else if(this.spot===p)this.spot=null;
    },opts);
    this.reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  // What he can stand on and is stopped by: the map, and in a demolition what stands in the arena (js/derby.js asks again when it changes).
  place(){const g=this.g;g.veh.tracks.sites=new Sites(g.world,g.city).arena(g.derby?.yard);}
  turn(dx,dy){const g=this.g;g.camYaw=wrap(g.camYaw+dx);this.pitch=max(-1.2,min(1.25,this.pitch+dy));this.manual=1.75;}
  // (a finger that slides on the laser's key: js/crosshair.js, down is down)
  look(yaw,pitch){this.turn(yaw,-pitch);}
  // ---- once a frame, before the physics: what his driver wants
  read(dt,inp){
    const g=this.g,v=g.veh,s=this.s,k=g.input.keys,P=g.input.pads?.connected?g.input.pads:null,b=P&&!P.wheelOpen?P.held:null,t=this.touch,fingers=g.hud.fingers&&!P;
    const on=(code,index,id)=>!!(k.has(code)||b?.[index]||t[id]);
    this.box.style.display=fingers&&!g.kid?"":"none";
    if(this.inBox!==fingers){this.inBox=fingers;if(fingers)this.box.prepend(this.status,this.sight.row);else{g.hud.feet.prepend(this.sight.row);g.hud.root.append(this.status);}}
    const dx=(P?.lookX||0)+k.has("ArrowRight")-k.has("ArrowLeft"),dy=(P?.lookY||0)+k.has("ArrowDown")-k.has("ArrowUp");
    if(!g.kid&&(dx||dy))this.turn(dx*dt*2.75,-dy*dt*1.7);
    this.manual=max(0,(this.manual||0)-dt);
    let way=inp.way||{x:0,y:0},u;
    if(g.kid){
      // Kid controls (js/kid-sling.js, KidRanger): the way he goes and his keys are worked out for him, and the view comes round behind.
      u=inp.kid||{yaw:g.camYaw,pitch:.18,sink:3};g.camYaw=wrap(g.camYaw+wrap(u.yaw-g.camYaw)*min(1,dt*6));this.pitch=.18;
    }else{
      const keyed=k.has("ShiftLeft")||k.has("ShiftRight"),m=hypot(way.x,way.y);
      if(!s.fly||m<.3&&!t.boost&&!t.jump&&(this.idle=(this.idle||0)+dt)>.5)this.latch=false;if(m>=.3)this.idle=0;
      u={yaw:g.camYaw,pitch:this.pitch,jump:on("Space","handbrake","jump")||k.has("KeyE"),down:on("KeyQ","special","down"),sprint:keyed||P?.squeezeL>.3||!!b?.turn||!!t.boost&&!s.fly||!!this.latch};
      if(fingers&&!s.fly&&m>.97)u.sprint=true;
      if(keyed&&m)way={x:way.x/m,y:way.y/m};      // (Shift is a slow walk for the other rigs on two sticks)
      if(on("KeyC","lookback","centre")){g.camYaw=s.yaw;this.pitch=.18;}
      // While he shoots, looking down at what he shoots at is not a dive.
      if(s.aim>0&&s.fly)u.pitch=.18+(u.pitch-.18)*.3;
      // The view comes round after him, so one thumb can steer.
      if(!this.manual&&way.y>.3&&v.speed>4){if(s.aim>0||s.fly)g.camYaw=wrap(g.camYaw+way.x*dt*(s.fly?1.25:.8));else g.camYaw=wrap(g.camYaw+wrap(s.yaw-g.camYaw)*min(1,dt*1.45));}
    }
    inp.way=way;inp.sling=u;
    s.limited=!!(g.derby||g.brawl?.on);
    this.cars.length=0;trafficTargets(g,this.cars);
    this.sight.update();
    if(this.spot?.until<v.time)this.spot=null;
    this.firing=!g.paused&&!g.done&&!(g.busy>0)&&!(g.race&&g.race.holding)&&(g.kid?!!this.trigger:this.sight.list[0].down||!!this.spot||P?.squeezeR>.3);
    for(const [id,name] of [["jump",s.fly?"Up":s.ground?"Jump":"Fly"],["down",s.fly&&v.p[1]-v.cgH-this.floor()<6?"Land":"Down"]])if(this.buttons[id].textContent!==name)this.buttons[id].textContent=name;
    this.buttons.boost.classList.toggle("on",!!this.latch);this.buttons.down.classList.toggle("idle",!s.fly);
    this.tell();
  }
  floor(){return this.s.floorBelow();}
  tell(){
    const g=this.g,v=g.veh,s=this.s,km=g.settings.units==="km",pace=Math.round(v.speed*(km?3.6:2.237))+(km?" km/h":" mph"),up=max(0,v.p[1]-v.cgH-this.floor());
    const text=s.limited&&s.hot?"Jetpack cooling · "+Math.round(s.pack*100)+"%":s.fly?pace+" · "+Math.round(up*(km?1:3.281)).toLocaleString("en-US")+(km?" m up":" ft up")+(s.limited?" · jetpack "+Math.round(s.pack*100)+"%":""):pace;
    if(this.status.textContent!==text)this.status.textContent=text;
  }
  // ---- the laser. Where the view's ring, or the finger, is on: a rig, a car in the street, a wall, the ground
  aim(cam){
    const g=this.g,v=g.veh,q=this.spot,S=this.s.sites;this.ray.setFromCamera({x:q?q.u:0,y:q?q.v:g.kid?.05:RING},cam);
    const o=this.ray.ray.origin,d=this.ray.ray.direction,skip=hypot(o.x-v.p[0],o.y-v.p[1],o.z-v.p[2])+1.5;let best=null,off=g.kid?.3:NEAR_IT;
    for(const t of [...this.cannon.targets(v),...this.cars]){
      const x=t.p[0]-o.x,y=t.p[1]-o.y,z=t.p[2]-o.z,l=hypot(x,y,z);if(l>FAR||l<skip||g.derby?.cars.find(c=>c.veh===t)?.dmg.dead)continue;
      const a=Math.acos(max(-1,min(1,(x*d.x+y*d.y+z*d.z)/l)))-1.1/l;if(a<off&&S.ray(v.p,t.p).t>.97){off=a;best=t;}
    }
    if(best)return [best.p[0],best.p[1],best.p[2],best];
    const from=[o.x+d.x*skip,o.y+d.y*skip,o.z+d.z*skip],hit=S.ray(from,[o.x+d.x*FAR,o.y+d.y*FAR,o.z+d.z*FAR]);
    return [...hit.point,null];
  }
  shoot(dt){
    const g=this.g,v=g.veh,s=this.s;this.wait-=dt;
    if((reload(v,dt)||[]).includes("wrist"))g.sound.clunk();
    if(!this.firing||this.wait>0||!this.at||!loaded(v,"wrist")||g.derby&&!g.derby.arm("wrist")||g.harm&&!g.harm.may("wrist")){if(!(s.aim>.15))v.firing=0;return;}
    this.wait=STREAM.wrist.every;v.firing=STREAM.wrist.bit;s.aimAt=this.at.slice(0,3);s.aim=.7;s.shots=(s.shots||0)+1;
    const W=STREAM.wrist,q=wrist(v),a=q.slice(0,3),d=q.slice(3);this.pulse(W,a,d);
    this.cannon.snd.volley("wrist",v);g.feel.tap(.12);if(g.input.pads)g.input.pads.pulse(.18,45);
    if(spend(v,"wrist")){g.sound.clunk();g.hud.say("Laser empty. Recharging.",2);}
  }
  // One pulse. Roofs, walls and the cars of a city stop it here; everything else is the game's own round (js/cannon.js).
  pulse(W,a,d){
    const g=this.g,v=g.veh,C=this.cannon,end=a.map((q,i)=>q+d[i]*FAR),hit=this.s.sites.ray(a,end);let t=hit.t*FAR,car=null;
    for(const c of this.cars){
      const o=c.traffic,x=a[0]-c.p[0],z=a[2]-c.p[2],along=x*o.tx+z*o.tz,side=x*-o.tz+z*o.tx,y=a[1]-c.p[1]+.82,D=[d[0]*o.tx+d[2]*o.tz,-d[0]*o.tz+d[2]*o.tx,d[1]],O=[along,side,y],half=c.L/2+.05,lo=[-half,-.95,0],hi=[half,.95,c.roof];let n=0,f=t;
      for(let i=0;i<3;i++){if(abs(D[i])<1e-6){if(O[i]<lo[i]||O[i]>hi[i])f=-1;continue;}const p=(lo[i]-O[i])/D[i],q=(hi[i]-O[i])/D[i];n=max(n,min(p,q));f=min(f,max(p,q));}
      if(n<=f&&n<t){t=n;car=c;}
    }
    const rig=C.trace(v,a,d,t);
    if(rig?.veh||t>=FAR-.01){C._round(v,W,a,d);return;}
    const met=rig&&rig.loose&&rig.loose.drive,post=rig&&!met&&(rig.tree||rig.loose);if(met&&!car){car=this.cars.find(c=>c.traffic===met)||null;if(car)t=rig.t;}if(post){t=rig.t;car=null;}      // (a trunk, a post or a parked car is nearer)
    C._spark(v,W,a,d);C._bolt(a,d,t,W);const p=a.map((q,i)=>q+d[i]*t);this.sparks(p,d,car?9:5);if(!car&&g.ruin)g.ruin.chip(post?rig:{p},W.kind,d,v);      // (js/ruin.js)
    if(car){const o=car.traffic,k=W.shove*2/car.mass;o.kx+=d[0]*k;o.kz+=d[2]*k;o.hold=max(.5,o.hold);o.hits=(o.hits||0)+1;this.sight.hit(1);if(o.hits>=STOPS){o.hits=0;o.smoke=v.time+BROKEN;o.hold=BROKEN;this.sight.hit(3);g.sound.clunk();}if(g.ruin)g.ruin.struck(o,8,d,v);}
  }
  sparks(p,d,n){const P=this.g.parts;for(let i=0;i<n;i++){const r=()=>Math.random()-.5,k=Math.random();P.emit(p[0]-d[0]*.1,p[1]-d[1]*.1+.03,p[2]-d[2]*.1,-d[0]*4+r()*8,1+k*4,-d[2]*4+r()*8,.45+k*.5,1,.95,1,.05+k*.05,.25+k*.25,9.8,0);}}
  // ---- after the physics: the view, and everything that hangs on where he is now
  camera(dt,snap,aspect){
    const g=this.g,s=this.s,v=g.veh,c=g.camera,a=g.camYaw,p=v.p,tall=aspect<.9;
    feedback(g,this);this.exhaust(dt);this.jet.update(s.thrust,v.speed,g.paused||g.done);
    const speed=this.reduced?0:min(1,v.speed/BOOST);this.wide=(this.wide||0)+((s.fly?1:0)-(this.wide||0))*(snap?1:1-Math.exp(-4*dt));
    const range=(tall?5.2:4.3)+this.wide*1.6+speed*1.5,tip=this.pitch-.28,dx=sin(a)*cos(tip),dz=-cos(a)*cos(tip),dy=sin(tip),out=tall?.32:.72;
    // A little over his right shoulder, so that he is not in front of what he aims at.
    const focus=[p[0],p[1]+.5,p[2]],want=[p[0]+cos(a)*out-dx*range,focus[1]+.25-dy*range,p[2]+sin(a)*out-dz*range];
    s.sites.refresh(p);this.pos||=new T.Vector3();const dest=this.pos;
    // It follows from behind without lagging away: only the offset is eased.
    const rel=new T.Vector3(want[0]-focus[0],want[1]-focus[1],want[2]-focus[2]);if(!this.rel||snap)this.rel=rel.clone();else this.rel.lerp(rel,1-Math.exp(-16*dt));
    dest.fromArray(focus).add(this.rel);const r=s.sites.ray(focus,dest.toArray());c.position.fromArray(focus).lerp(dest,max(.05,r.t-(r.t<1?.085:0)));
    c.aspect=aspect;c.near=.065;c.fov=(tall?70:58)+speed*10;c.updateProjectionMatrix();c.lookAt(c.position.x+dx*10,c.position.y+dy*10,c.position.z+dz*10);c.updateMatrixWorld();
    this.at=this.aim(c);if(s.aim>0)s.aimAt=this.at.slice(0,3);      // (the arm stays on it between two pulses)
    const on=!g.done&&!(g.derby&&g.derby.watch);this.sight.draw(on&&!g.kid?this.at:null,null,{on:on&&!g.kid});
    // a street car he has shot to a standstill smokes
    if((this.smoke=(this.smoke||0)-dt)<=0){this.smoke=.09;for(const q of this.cars){const o=q.traffic;if(o.smoke>v.time){const k=.16+Math.random()*.1;g.parts.emit(q.p[0]+o.tx*1.5,q.p[1]+.35,q.p[2]+o.tz*1.5,Math.random()-.5,1.4+Math.random(),Math.random()-.5,k,k,k,.55,.5,1.8,-.4,1.6);}}}
  }
  // What comes out of the bells: a few soft puffs, more when he goes flat out.
  exhaust(dt){
    const g=this.g,s=this.s,v=g.veh,low=g.settings.quality==="low";if(!s.fly||!g.parts||g.paused)return;
    if((this.puff-=dt)>0)return;this.puff=low?.09:s.boost?.022:.05;
    for(const b of g.model.bells||[]){const e=b.matrixWorld.elements,k=s.boost?16:7,x=e[12],y=e[13],z=e[14];g.parts.emit(x-e[4]*.3,y-e[5]*.3,z-e[6]*.3,v.v[0]-e[4]*k,v.v[1]-e[5]*k,v.v[2]-e[6]*k,.62,.9,.95,s.boost?.3:.2,.1,.5+Math.random()*.3,-.2,1.5);}
  }
  dispose(){this.abort.abort();this.cancelTouches();this.jet.dispose();this.sight.dispose();this.box.remove();this.status.remove();this.g.hud.root.classList.remove("is-ranger");}
}
// The jets: one loop of noise, its pitch and loudness by how hard they burn.
class Jet {
  constructor(sound){this.s=sound;}
  update(thrust,speed,hush){
    const s=this.s,c=s.card;if(!s.on||!c||!s.gate||s.away){if(this.n)this.dispose();return;}
    if(this.n&&this.c!==c)this.dispose();
    if(!this.n){if(!(thrust>.05))return;this.c=c;const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);let q=0;for(let i=0;i<d.length;i++)d[i]=q=q*.72+(Math.random()*2-1)*.5;
      const n=this.n=c.createBufferSource(),f=this.f=c.createBiquadFilter(),g=this.v=c.createGain();n.buffer=b;n.loop=true;f.type="lowpass";f.frequency.value=300;g.gain.value=0;n.connect(f).connect(g).connect(s.gate);n.start();}
    const t=c.currentTime;this.v.gain.setTargetAtTime(hush?0:s.vol*thrust*.2,t,.06);this.f.frequency.setTargetAtTime(260+thrust*900+speed*16,t,.08);
  }
  dispose(){if(!this.n)return;try{this.n.stop();}catch(e){}this.n.disconnect();this.v.disconnect();this.n=null;}
}
