// The space ranger on foot and in the air (the owner, 2027-01-01: "a Space Ranger that can run and has a laser on his wrist to shoot
// things. He has his own space helmet and a jetpack with wings that allow him to fly").
// He runs, jumps, lands on roofs and stops at walls as Kestrel does (js/sling.js, whose step this replaces); there are no webs here.
// In the air a second press of Jump, or keeping it held, opens the wings and he flies until his boots touch the ground.
// World coordinates in metres, heading clockwise from -Z. js/physics.js calls sub 240 times a second.
import {Slinger,cycleLength} from "./sling.js";
const {sin,cos,hypot,atan2,min,max,abs}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));
const RUN=7,SPRINT=12,JUMP=9.5,FALL=17;
// Flying, m/s: with the stick and with Boost; straight up and down; and how hard the jets push, m/s2.
export const CRUISE=24,BOOST=46;
const UP=13,UP_FAST=24,DOWN=12,DOWN_FAST=30,PUSH=34,PUSH_FAST=46;
// The look this far either side of level flies level, rad.
const LEVEL=.07;
// Jump held this long after leaving the ground opens the wings, s.
const OPENS=.24;
// In a demolition nobody can bump what stays in the air, so there the pack runs hot: this many seconds of flying, and it cools this much faster on the ground.
export const AIR=8,COOLS=1.9;
// Where the laser leaves his forearm, in his own axes from his middle: right, up, ahead. js/ranger-model.js puts the true place in `muzzle`.
const WRIST=[.24,.42,-.62];
export class Ranger extends Slinger {
  reset() {
    super.reset();
    // open: how far the wings are out, 0 to 1. thrust: how hard the jets burn, 0 to 1. pack: what is left in it, 1 to 0.
    this.fly=this.boost=false;this.open=this.thrust=0;this.pack=1;this.hot=false;this.lit=0;this.bank=0;this.aimAt=null;this.aim=0;this.wasUp=false;
  }
  // Nothing of his holds on to a wall, a web or a roof edge.
  get leave(){return LEAVE;}
  take() {
    if(this.fly||this.hot)return false;
    this.fly=true;this.ground=false;this.grace=this.buffer=0;this.jumpHeld=0;this.lit=.35;
    this.veh.v[1]=max(this.veh.v[1],4);this.emit("open",.7);return true;
  }
  fold(type="fold") { if(this.fly){this.fly=this.boost=false;this.emit(type,.5);} }
  sub(h,input) {
    const b=this.veh,{p,v}=b,u=input.sling||{},a=u.yaw??this.yaw+(input.steer||0)*1.3;      // (without a driver of his own, a computer's ranger: its wheel turns him)
    let x=input.way?.x||0,y=input.way?.y??(input.reverse?-1:1)*(input.drive||0);
    this.scan-=h;if(this.sites&&this.scan<=0){this.scan=.065;this.sites.refresh(p);}
    this.fresh=false;this.free=1;
    this.land=max(0,this.land-h);this.lit=max(0,this.lit-h);this.hurt=max(0,(this.hurt||0)-h);
    this.grace=this.ground?.1:this.grace-h;
    const press=u.jump&&!this.jump;this.jump=u.jump;
    this.buffer=press?.12:this.buffer-h;this.jumpHeld=u.jump?this.jumpHeld+h:0;
    if(!this.fly){
      if(this.buffer>0&&this.grace>0){v[1]=JUMP;this.buffer=this.grace=0;this.ground=false;this.emit("jump");}
      else if(!this.ground&&this.grace<=0&&(press||this.jumpHeld>OPENS))this.take();
    }
    // What is left in the pack, where that counts.
    if(!this.limited){this.pack=1;this.hot=false;}
    else if(this.fly){this.pack=max(0,this.pack-h*(this.boost?1.35:1)/AIR);if(!this.pack){this.hot=true;this.fold("hot");}}
    else {this.pack=min(1,this.pack+h*(this.ground?COOLS:.5)/AIR);if(this.pack>.5)this.hot=false;}
    this.boost=this.fly&&!!u.sprint;
    if(this.boost&&hypot(x,y)<.2&&!u.jump&&!u.down)y=1;      // Boost alone goes where he looks
    const dx=cos(a)*x+sin(a)*y,dz=sin(a)*x-cos(a)*y;
    if(this.fly){
      const top=this.boost?BOOST:CRUISE,tilt=(u.pitch??.18)-.18,slope=abs(tilt)<LEVEL?0:tilt-Math.sign(tilt)*LEVEL,c=cos(slope*max(0,y));
      const climb=clamp(y,-1,1)*sin(slope)*top;
      const want=[dx*top*c,climb+(u.jump?this.boost?UP_FAST:UP:0)-(u.down?this.boost?DOWN_FAST:DOWN:0)-(u.sink||0),dz*top*c];
      const d=[0,1,2].map(i=>want[i]-v[i]),l=hypot(...d),push=(this.boost?PUSH_FAST:PUSH)*h,k=min(1,push/max(1e-6,l),h*5.5);
      for(let i=0;i<3;i++)v[i]+=d[i]*k;
      this.thrust+=(clamp(.3+l*.05+hypot(...want)/BOOST*.6,0,1)-this.thrust)*min(1,h*8);
    }else{
      const top=u.sprint?SPRINT:RUN;
      if(this.ground){const r=min(1,h*48/max(.01,hypot(top*dx-v[0],top*dz-v[2])));v[0]+=(top*dx-v[0])*r;v[2]+=(top*dz-v[2])*r;}
      else if(hypot(v[0],v[2])<top||dx*v[0]+dz*v[2]<0){v[0]+=dx*h*12;v[2]+=dz*h*12;}
      v[1]-=FALL*h;this.thrust+=(0-this.thrust)*min(1,h*10);
    }
    this.open+=((this.fly?1:0)-this.open)*min(1,h*(this.fly?9:12));
    const limit=min(1,54/max(1,hypot(...v)));
    for(let i=0;i<3;i++)p[i]+=(v[i]*=limit)*h;
    let floor=b.world.height(p[0],p[2])+b.cgH;
    if(this.sites)floor=this.surface(floor,dx,dz);
    this.wall=this.wallrun=this.perch=null;
    const coming=v[1]<=.5&&!u.jump;
    const contact=p[1]<=floor+(this.ground?.13:0)&&(this.fly?coming:v[1]<=0);
    if(p[1]<floor&&!contact){p[1]=floor;v[1]=max(0,v[1]);}      // skimming uphill: over the ground, not through it
    if(contact){
      // Flying fast and low he skims; only slowly, or told to go down, does he put his feet to it.
      if(this.fly&&!u.down&&hypot(v[0],v[2])>SPRINT+2){p[1]=max(p[1],floor);v[1]=max(0,v[1]);}
      else {
        if(!this.ground&&v[1]<-3){this.land=min(.45,-v[1]*.016);this.emit("land",this.land*2);}
        this.fold();this.jumpHeld=0;p[1]=floor;v[1]=0;this.ground=true;
        const pace=hypot(v[0],v[2]);this.phase+=2*Math.PI*pace*h/cycleLength(pace);
      }
    }else this.ground=false;
    const on=this.ground,pace=hypot(v[0],v[2]);
    // He faces where he runs; in the air, or with the laser up, where he looks.
    const was=this.yaw,aiming=this.aim>0&&this.aimAt;
    this.face(aiming?atan2(this.aimAt[0]-p[0],p[2]-this.aimAt[2]):this.fly&&pace<6?a:pace>.4?atan2(v[0],-v[2]):this.yaw,this.fly?h*.45:h);
    const turn=atan2(sin(this.yaw-was),cos(this.yaw-was))/h;this.bank+=((this.fly&&!aiming?clamp(turn*pace*.022,-.9,.9):0)-this.bank)*min(1,h*5);
    this.aim=max(0,this.aim-h);
    const surf=on?b.world.surface?.(p[0],p[2])||0:0;
    for(const w of b.wheels){w.contact=on;w.c=on?.04:0;w.roll=this.phase;w.px=p[0];w.py=p[1]-b.cgH;w.pz=p[2];w.N=on?w.nStatic:0;w.surf=surf;w.cx=p[0]+w.lx;w.cy=p[1]-b.cgH+b.r;w.cz=p[2]+w.lz;}
  }
}
const LEAVE=new Set(["sites","muzzle","aimAt","targets","theirs","fresh"]);
// The laser's muzzle and the way it points: [x, y, z, dx, dy, dz]. Used for friends' too (js/cannon.js).
export function wrist(veh) {
  const s=veh.tracks,p=veh.p,m=veh.m,o=s.muzzle?s.muzzle.map((q,i)=>p[i]+q):[0,1,2].map(i=>p[i]+m[i]*WRIST[0]+m[3+i]*WRIST[1]+m[6+i]*WRIST[2]);
  const T=s.aimAt||[0,1,2].map(i=>p[i]-m[6+i]*60),d=[0,1,2].map(i=>T[i]-o[i]),l=hypot(...d)||1;
  return [...o,...d.map(q=>q/l)];
}
