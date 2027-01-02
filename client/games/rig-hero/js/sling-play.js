import { Filaments,feedback } from "./sling-fx.js";
import {Combat,trafficTargets} from "./sling-combat.js";
import * as T from "../vendor/three.module.min.js";
import {Sites} from "./sling-sites.js";
import {metric} from "./units.js";

const {sin,cos,atan2,min,max,hypot}=Math;
export function controls(input,touch,yaw,pitch) {
  const k=input.keys,P=input.pads?.connected?input.pads:null,b=P&&!P.wheelOpen?P.held:null;
  // (by what a button is for, so that a layout of the player's own holds for him too: SLING, js/pad-map.js)
  const on=(code,act,id)=>!!(k.has(code)||b?.[act]||touch[id]);
  return {yaw,pitch,aim:touch.aim,
    left:max(P?.squeezeL||0,+(k.has("KeyQ")||!!touch.left)),right:max(P?.squeezeR||0,+(k.has("KeyE")||!!touch.right)),
    jump:on("Space","handbrake","jump"),dodge:on("KeyB","special","dodge"),melee:on("KeyX","winch","melee"),strike:on("KeyY","camera","strike"),
    cannon:on("KeyF","down","cannon"),bomb:on("KeyG","up","bomb"),sprint:on("ShiftLeft","turn","sprint")||k.has("ShiftRight"),
    centre:on("KeyC","lookback","centre")};
}
export class SlingPlay {
  constructor(g) {
    this.g=g;const s=this.s=g.veh.tracks;
    this.place();this.touch={aim:[]};this.pitch=.18;
    this.combat=new Combat(s);
    this.fx=new Filaments(g.scene,g.settings.quality==="low");
    this.abort=new AbortController();const opts={capture:true,signal:this.abort.signal};
    const hud=g.hud,root=hud.root;
    for(const el of [hud.tele,hud.dash.el,hud.dashShow,hud.touchEls[1]])el.style.setProperty("display","none","important");
    // He has no camera views to step through, and never lies on his roof: those keys would only be in the way.
    for(const el of [hud.act.camera,g.derby&&hud.act.reset])el?.style.setProperty("display","none","important");
    // Where the pedals would be, so the row of keys above makes room for it.
    const box=this.box=document.createElement("div");box.className="sling-keys";root.classList.add("is-sling");hud.feet.append(box);
    box.style.cssText="display:grid;justify-self:end;margin-left:auto;grid-template-columns:repeat(2,clamp(54px,15vw,72px));gap:6px;pointer-events:auto;touch-action:none";
    const status=this.status=document.createElement("div");status.className="sling-say";root.append(status);
    status.style.cssText="position:absolute;bottom:5%;left:46%;transform:translateX(-50%);padding:5px 9px;background:#091c2cbf;color:white;border-radius:10px;font:600 11px system-ui;pointer-events:none;white-space:nowrap";
    this.buttons={};
    for(const [name,title] of Object.entries({cannon:"Snare",bomb:"Burst",jump:"Jump",dodge:"Flip",left:"L",right:"R",melee:"Punch"})){
      const b=document.createElement("button");b.textContent=title;box.append(b);this.buttons[name]=b;
      b.style.cssText="touch-action:none;user-select:none;border:1px solid #baf9ff99;font:bold 14px system-ui;color:white;background:#0c223aba;border-radius:40px;height:clamp(39px,8vh,49px)";
      if(title.length===1)b.style.cssText+=";height:56px;font-size:20px;background:#be381dee";
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.touch[name]=true;b.style.filter="brightness(1.6)";};
      b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>{this.touch[name]=false;b.style.filter="";};
    }
    // A row of its own under the thumb: tap to punch, hold to brace.
    this.buttons.melee.style.gridColumn="1 / 3";
    const canvas=g.app.canvas,pts=new Map();
    const clear=()=>{pts.clear();this.tap=null;this.touch={aim:[]};};
    this.cancelTouches=clear;window.addEventListener("blur",clear,opts);
    canvas.addEventListener("contextmenu",e=>e.preventDefault(),opts);
    const shoot=p=>{
      const hand=p.side?"right":"left";
      if(this.tap)delete this.tap[p.side];
      const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(p.u,p.v),g.camera);
      const d=ray.ray.direction;
      const origin=ray.ray.origin.toArray(),end=ray.ray.at(98,new T.Vector3()).toArray();
      const hit=s.sites.ray(origin,end);
      // A car in front of a wall wins the tap. Test in camera space so
      // nearby cars still line up with the finger despite camera offset.
      const centre=new T.Vector3();
      let car=null,nearest=98*hit.t;
      for(const c of s.targets||[]){
        if(c===s.ride || c.rig?.slinger)continue;
        centre.fromArray(c.p);
        const depth=centre.clone().sub(ray.ray.origin).dot(d);
        if(depth>0 && depth<nearest && ray.ray.distanceToPoint(centre)<1.25+depth*.024){
          nearest=depth;car=c;
        }
      }
      if(car)d.fromArray(car.p).sub(new T.Vector3().fromArray(g.veh.p)).normalize();
      else if(hit.t<1) d.fromArray(hit.point).sub(new T.Vector3().fromArray(g.veh.p)).normalize();
      this.touch.aim[p.side]={yaw:atan2(d.x,-d.z),pitch:Math.asin(d.y),hit,car};
      this.touch[hand]=p.fired=true;
    };
    canvas.addEventListener("pointerdown",e=>{
      if(g.paused||g.done||e.button===1)return;
      e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);
      const r=canvas.getBoundingClientRect(),u=2*(e.clientX-r.left)/r.width-1;
      const p={x:e.clientX,y:e.clientY,u,v:1-2*(e.clientY-r.top)/r.height,side:e.pointerType==="mouse"?+(e.button===2):+(u>0)};
      pts.set(e.pointerId,p);
      setTimeout(()=>{if(pts.get(e.pointerId)===p&&!p.drag)shoot(p);},105);
    },opts);
    canvas.addEventListener("pointermove",e=>{
      const p=pts.get(e.pointerId);if(!p)return;
      e.stopImmediatePropagation();
      const x=e.clientX-p.x,y=e.clientY-p.y;
      if(!p.drag && hypot(x,y)<7)return;
      p.drag=true;p.x=e.clientX;p.y=e.clientY;this.turn(-x*.006,y*.005);
    },opts);
    const up=e=>{
      const p=pts.get(e.pointerId);if(!p)return;
      e.stopImmediatePropagation();pts.delete(e.pointerId);
      if(!p.drag && !p.fired && e.type==="pointerup"){shoot(p);this.touch.aim[p.side].tap=true;this.tap||={};this.tap[p.side]=g.veh.time+.24;return;}
      this.release(p.side);
    };
    for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,up,opts);
    this.reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.mark=[0,1].map(i=>{const e=document.createElement("div");e.className="web-aim";e.style.cssText="position:absolute;border:2px solid "+(i?"#ffa65d":"#8bfaff")+";width:9px;height:9px;border-radius:50%;box-shadow:0 0 4px #001e32;transform:translate(-50%,-50%);pointer-events:none";root.prepend(e);return e;});      // first in the HUD: behind every key and message
  }
  // What there is to climb and hang from here. Again when the derby moves to another arena (js/derby.js).
  place(){const g=this.g,s=g.veh.tracks;s.wall=null;s.web?.fill(null);s.sites=new Sites(g.world,g.city).arena(g.derby?.yard);}
  release(i){this.touch[i?"right":"left"]=false;this.touch.aim[i]=null;}
  turn(dx,dy){this.g.camYaw+=dx;this.pitch=max(-.85,min(1.15,this.pitch+dy));this.manual=1.75;}
  read(dt,inp){
    const g=this.g,v=g.veh,s=this.s,k=g.input.keys,P=g.input.pads;
    if(g.kid)return this.kid(dt,inp);
    this.box.style.display=g.hud.fingers && !P?.connected?"grid":"none";
    if(this.tap)for(const i of [0,1])if(v.time>this.tap[i]){this.release(i);delete this.tap[i];}
    const dx=(P?.lookX||0)+k.has("ArrowRight")-k.has("ArrowLeft");
    const dy=(P?.lookY||0)+k.has("ArrowDown")-k.has("ArrowUp");
    if(dx||dy)this.turn(dx*dt*2.75,-dy*dt*1.7);
    this.manual=max(0,(this.manual||0)-dt);
    if(!this.manual && (s.wall || v.speed>5 && (!s.web.some(Boolean) || s.web.some(w=>w?.lift)) && inp.way?.y>.3)){
      const d=s.yaw-g.camYaw;g.camYaw+=atan2(sin(d),cos(d))*min(1,dt*(s.wall?6:1.45));
    }
    const u=inp.sling=controls(g.input,this.touch,g.camYaw,this.pitch);
    if(u.centre){g.camYaw=s.yaw;this.pitch=.18;}
    if(u.sprint && inp.way){const l=hypot(inp.way.x,inp.way.y);if(l && (k.has("ShiftLeft")||k.has("ShiftRight"))){inp.way.x/=l;inp.way.y/=l;}}
    if(g.hud.fingers && inp.way && hypot(inp.way.x,inp.way.y)>.97)u.sprint=true;
    this.round();
    const flip=s.ride?"Rip":"Flip";
    if(this.buttons.dodge.textContent!==flip)this.buttons.dodge.textContent=flip;
    if(!(this.next>v.time)){
      this.next=v.time+.125;
      this.hints=[0,1].map(i=>s.sites.pick(v.p,v.v,u,i,s.web[1-i],s.passing(u)?[]:s.targets));
    }
    for(const [name,label,seconds] of [["cannon","Snare",this.combat.cool],["bomb","Burst",this.combat.reload]]){
      const button=this.buttons[name],remaining=seconds>0?Math.ceil(seconds)+"s":label;
      if(button.textContent!==remaining){button.textContent=remaining;button.style.opacity=seconds>0?".61":"1";}
    }
    const keys=!g.hud.fingers||P?.connected;
    const message=s.ride?(s.grip<.95?"HOLD ON · "+Math.ceil(s.grip*100)+"%":keys?"ON ROOF · X PUNCH · B RIP":"ON ROOF"):s.haul?"SWINGING · RELEASE":s.brace?"BRACED":s.shaken>0?"THROWN OFF":this.combat.lock?"LOCKED · RELEASE":this.combat.caught>0?"WEBBED UP":s.charge?"LAUNCH  "+Math.round(s.charge*100)+"%":s.wall?"CLIMB":s.wallrun?"WALL RUN":s.perch?"PERCHED":s.dive?"DIVE":s.web.some(Boolean)?"LINKED":Math.round(v.speed*(metric()?3.6:2.237))+(metric()?" km/h":" mph");
    if(this.status.textContent!==message)this.status.textContent=message;
  }
  // Kid controls (js/kid-sling.js): the buttons are pressed for him, and the view comes round behind the way he is going.
  kid(dt,inp){
    const g=this.g,u=inp.sling=inp.kid||{yaw:g.camYaw,pitch:.18,left:0,right:0},d=u.yaw-g.camYaw;
    g.camYaw+=atan2(sin(d),cos(d))*min(1,dt*3.2);this.pitch+=(.18-this.pitch)*min(1,dt*2);this.hints=null;
    u.hands={...u,...u.fight};
    this.round();
  }
  // Whoever is about: what the webs can take hold of, and the fists can reach.
  round(){
    const g=this.g,v=g.veh,s=this.s;
    s.targets=g.derby?g.derby.targets(v):g._rigs().filter(q=>q!==v);
    if(!g.derby)trafficTargets(g,s.targets);
    if(g.hunted)s.targets.push(...g.hunted.targets);      // (the wild T-Rex is nobody's rig: js/hunted.js)
    if(g.derby){
      if(g.derby.state!=="run" || g.derby.me?.dmg.dead)s.targets=[];
      else s.targets=s.targets.filter(q=>!g.derby.cars.find(c=>c.veh===q)?.dmg.dead);
    }else if(g.brawl?.on && g.harm){
      // A demolition on the spot: not the wrecks, nor anybody on his side.
      const H=g.harm,me=H.of(v);
      s.targets=s.targets.filter(q=>{const c=H.of(q);return !c || !c.dmg.dead && !(me && g.brawl.same(c,me));});
    }
    // Driven by another player's game: theirs to move, so not to be swung about from here.
    s.theirs=new Set([...g.derby?.cars||[],...g.harm?.cars||[]].filter(c=>c.far).map(c=>c.veh));
    for(const r of g.remotes?.values()||[])if(r?.veh)s.theirs.add(r.veh);
    // (the name over a car goes up above him while he stands on it)
    if(this.on!==s.ride){if(this.on)this.on.ridden=false;this.on=s.ride;if(this.on)this.on.ridden=true;}
    s.peace=!g.derby && !g.brawl?.on;
  }
  camera(dt,snap,aspect){
    const g=this.g,s=this.s,v=g.veh,c=g.camera,a=g.camYaw,p=v.p;
    if(s.hurt>.32 && !this.reduced)this.recoil=.1;
    this.recoil=max(0,(this.recoil||0)-dt);
    this.fx.draw(g.model,s,this.combat);feedback(g,this);
    const speed=this.reduced?0:min(1,v.speed/42),range=(aspect<.9?5.3:4.4)+(s.haul||s.loose?6:0)+speed*1.7+(this.reduced?0:s.charge*1.35);
    // Back and up far enough to see the car go round.
    const pitch=this.pitch-.28-(s.haul||s.loose?.14:0),dx=sin(a)*cos(pitch),dz=-cos(a)*cos(pitch),dy=sin(pitch);
    const focus=[p[0],p[1]+.42+this.recoil,p[2]],want=[p[0]-dx*range,focus[1]-dy*range,p[2]-dz*range];
    s.sites.refresh(p);
    const dest=new T.Vector3().fromArray(want);
    if(!snap)dest.lerp(c.position,Math.exp(-14*dt));
    const ray=s.sites.ray(focus,dest.toArray());
    c.position.fromArray(focus).lerp(dest,max(0,ray.t-(ray.t<1?.085:0)));
    c.aspect=aspect;c.near=.065;c.fov=(aspect<.9?71:60)+speed*12;c.updateProjectionMatrix();
    c.lookAt(focus[0]+dx*2+v.v[0]*.033,focus[1]+dy*2+v.v[1]*.025,focus[2]+dz*2+v.v[2]*.033);
    c.updateMatrixWorld();
    this.mark.forEach((el,i)=>{
      const w=s.web[i]||this.hints?.[i],q=w&&new T.Vector3().fromArray(w.point).project(c);
      el.hidden=!q||Math.abs(q.z)>1||Math.abs(q.x)>1||Math.abs(q.y)>1;
      if(!el.hidden){el.style.left=(q.x+1)*50+"%";el.style.top=(1-q.y)*50+"%";}
    });
  }
  dispose(){if(this.on)this.on.ridden=false;this.fx.dispose();this.abort.abort();this.cancelTouches?.();for(const e of [this.box,this.status,...this.mark])e.remove();}
}
