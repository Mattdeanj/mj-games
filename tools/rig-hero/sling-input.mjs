// Exercise pointer ownership and camera math without a browser or physical pad.
import assert from "node:assert/strict";
import * as T from "../../client/games/rig-hero/vendor/three.module.min.js";
import {SlingPlay} from "../../client/games/rig-hero/js/sling-play.js";
import {RIG} from "../../client/games/rig-hero/js/rigs.js";
import {Vehicle} from "../../client/games/rig-hero/js/physics.js";
import {Damage} from "../../client/games/rig-hero/js/derby-core.js";
import {buildKestrel} from "../../client/games/rig-hero/js/sling-model.js";
class Element extends EventTarget{classList={add(){}};
  style={setProperty(){}};
  children=[];
  append(el){this.children.push(el);}
  prepend(el){this.children.unshift(el);}
  setPointerCapture(){}
  remove(){}
  getBoundingClientRect(){return {left:0,top:0,width:390,height:844};}
}
globalThis.window=new Element();
globalThis.document={createElement:()=>new Element()};
globalThis.matchMedia=()=>({matches:false});
for(const aspect of [390/844,844/390]){
  const world={height:()=>0,normal:(x,z,n)=>{n[0]=n[2]=0;n[1]=1;}};
  const veh=new Vehicle(RIG.kestrel,new Set(),world);veh.place(0,0,0);
  const el=()=>new Element(),canvas=el(),hud={fingers:true,root:el(),tele:el(),dash:{el:el()},dashShow:el(),touchEls:[el(),el()],feet:el(),act:{camera:el()}};
  const g={veh,world,hud,input:{keys:new Set()},app:{canvas},camera:new T.PerspectiveCamera(),scene:new T.Scene(),model:buildKestrel(veh),settings:{},camYaw:0,_rigs:()=>[veh],sound:{}};
  const ctrl=new SlingPlay(g),inp={way:{x:0,y:1}};
  const read=()=>{ctrl.read(.016,inp);return inp.sling;};
  ctrl.camera(.016,true,aspect);assert(g.camera.matrixWorld.elements.every(Number.isFinite));
  const [snare,bomb,jump,dodge,left,right]=ctrl.box.children;
  const car=veh.tracks.ride={};read();assert.equal(dodge.textContent,"Rip");assert(car.ridden);
  ctrl.buttons.melee.onpointerdown({pointerId:9});assert(read().melee);
  veh.tracks.ride=null;assert(read().melee,"Punch works on the ground too");ctrl.buttons.melee.onpointerup();assert(!read().melee);assert.equal(dodge.textContent,"Flip");assert(!car.ridden);
  left.onpointerdown({pointerId:1});right.onpointerdown({pointerId:2});jump.onpointerdown({pointerId:3});
  assert(read().left && read().right && read().jump);left.onpointerup();assert(!read().left && read().right);right.onpointerup();jump.onpointerup();
  const event=(type,x,id=4)=>canvas.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:250,pointerType:"touch",pointerId:id}));
  event("pointerdown",40);event("pointermove",110);event("pointerup",110);
  assert(g.camYaw!==0&&!read().left);
  event("pointerdown",40);event("pointerdown",350,5);
  await new Promise(resolve=>setTimeout(resolve,125));assert(read().left && read().right);
  event("pointercancel",40);assert(!read().left&&read().right);window.dispatchEvent(new Event("blur"));assert(!read().right);
  const d=new Damage(veh.rig,veh);d.take({kind:"cannon",dmg:120,tire:25,dir:[0,0,1],at:[0,0,0]});assert(d.taken>0);
  veh.tracks.wall={};veh.tracks.charge=1;d.reset();veh.place(2,2,0);assert(d.engine===100&&!veh.tracks.wall&&!veh.tracks.charge);
  ctrl.dispose();g.model.dispose();
}
console.log("Pointer ownership, drag, release, camera aspects, Damage reset and placement passed");
import {DerbyLink} from "../../client/games/rig-hero/js/derby-link.js";
import {Pads} from "../../client/games/rig-hero/js/gamepad.js";
const P=new Pads({});
const pad={buttons:Array.from({length:17},(_,i)=>({value:i===6?.5:i===7?.72:0,pressed:i===6||i===7})),mapping:"standard",index:0,id:"Xbox Wireless Controller",connected:true,axes:[.4,-.8,.3,-.5]};
P.source=()=>[pad];P.twin=true;P.poll(1000);P.poll(1016);
assert(P.squeezeL>.4 && P.squeezeR>.6 && P.wayY>.5 && !P.gas && !P.brake);
function peer(you){
  const net={leg:1,you,local:true,drivers:[]},scene=new T.Scene();
  const cars=["one","two"].map((id,k)=>({k,id,far:id!==you,rig:k?RIG["ford-bronco"]:RIG.kestrel,dmg:{},veh:{p:[k*3,1,0],v:[0,0,0],mass:k?1800:90,time:0}}));
  const g={scene,net,veh:cars.find(c=>!c.far).veh};
  return new DerbyLink({g,cars,setup:{weapons:true},state:"run",heat:{}});
}
const a=peer("one"),b=peer("two");
a.net.pit=msg=>b.take("one",msg);
a.snare(a.car(1).veh,[3,0,0],4);a.flush();assert.equal(b.snared.length,1);
b.car(1).veh.p[0]+=2;b.strands(1/60);assert(b.car(1).veh.v[0]<0);
a.webKick(a.car(1).veh,[0,0,-1],5500);a.flush();assert(b.car(1).veh.v[2]<-3);
for(let i=0;i<245;i++)b.strands(1/60);assert(!b.snared.length);b.netFx.dispose();
console.log("Simulated Xbox polling and two DerbyLink peers passed");
