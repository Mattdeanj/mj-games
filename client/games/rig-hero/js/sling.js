import {distance, inside, roofPoint} from "./sling-sites.js";
// World coordinates in metres, heading clockwise from -Z. Vehicle supplies 240 Hz steps.
const { sin, cos, hypot, atan2, min, max } = Math;
const clamp = (x, a, b) => max(a, min(b, x));
// Metres per full left/right cycle. Short steps at low speed, longer
// strides above jogging pace. Cap cadence when skidding after a launch.
export function cycleLength(speed) {
  return Math.max(.9,speed/Math.min(2.28,.98+.135*speed));
}
// How far the middle of the body hangs from a wall: palms and soles just touch it.
const GRIP=.415;
// A swing: falls away at SINK as the web takes hold, and by RISE seconds is going up. Looking up climbs faster, looking down
// loses height. CRUISE: the web adds no more speed than this. TURN: how fast the stick bends his path, radians a second.
const SINK=-7,RISE=.75,CRUISE=34,TURN=1.9;
export const climb=pitch=>clamp(9+15*(pitch-.18),-7,18);
// Feet planted against a charge: he weighs as much as a loaded truck for as long as it lasts.
const PLANTED=26000;
export function plant(veh,on) {
  const light=veh.light ||= {mass:veh.mass,Iy:veh.Iy},k=on?PLANTED/light.mass:1;
  veh.mass=light.mass*k;veh.inv=1/veh.mass;veh.Iy=light.Iy*k;
}
// What he has hold of belongs to the place he is in: not carried over when it is drawn again (js/same-spot.js).
const LEAVE=new Set(["sites","wall","web","held","seek","ride","vault","haul","loose","targets","theirs","fresh"]);
export class Slinger {
  get leave() { return LEAVE; }
  constructor(veh) {
    this.veh = veh; this.fresh = true;
    this.thrown = [false,false]; this.run = [0,0]; this.vb = [0,0]; this.slide = [0,0];
    this.reset();
  }
  reset() {
    this.yaw = this.veh.heading(); this.ground = false; this.phase = 0;
    this.jump = this.grace = this.buffer = this.land = this.flip = this.cool = 0;
    this.ride=this.vault=null;this.roof=[0,0,0];this.punch=this.launchPower=0;
    this.throwTime=this.kick=this.hurt=this.fire=0;
    // On a roof: how well he still holds (1 to 0), and how long before he can board again after being thrown off.
    this.grip=1;this.shaken=this.rip=0;
    // haul: the car he is swinging round him. loose: the one he just let go of. brace: feet planted.
    this.haul=this.loose=this.hold=null;this.brace=false;if(this.veh.light)plant(this.veh,false);
    this.events = []; this.web = [null,null]; this.wall = null; this.gap=GRIP; this.charge = 0;
    this.free=0; this.held=[0,0]; this.seek=[false,false]; this.pressure=[0,0]; this.pushOff=0; this.dodging=false; this.lock=0; this.wait=0; this.burst=0; this.scan=0; this.buffer=0;
  }
  stand() {}
  follow(wheels) { this.ground=wheels.some(w=>w.contact);this.phase=wheels[0].roll; }
  // Follow the perimeter by arc length. On convex corners rotate the contact
  // normal through the gap between the offset planes instead of cutting across.
  crawl(h,x,y) {
    const b=this.veh,{p,v}=b,W=this.wall;
    if(this.buffer>0) {
      v[0]=W.nx*8;v[1]=9;v[2]=W.nz*8; this.buffer=0;
      this.wall=null;this.free=.28;this.emit("jump");return;
    }
    this.phase+=hypot(x,y)*h*6;
    if(W.cliff) {
      const speed=h*3;
      p[0]+=(W.nz*x-W.nx*y/W.slope)*speed;
      p[2]+=(-W.nx*x-W.nz*y/W.slope)*speed;
      p[1]=b.world.height(p[0],p[2])+b.cgH;
      this.wall=this.cliff();
      return;
    }
    const S=this.sites,lo=p[1]-.85,hi=p[1]+.75;
    let e=W.e;
    if(W.mantle) {
      W.mantle+=h/.42;
      const t=min(1,W.mantle),r=GRIP-(GRIP+.78)*t*t*(3-2*t);
      p[0]=e.x+e.dx*W.k+r*e.nx;p[2]=e.z+e.dz*W.k+r*e.nz;
      p[1]=W.rim+(W.over-W.rim)*t*t+b.cgH-.85*(1-t)**2;
      if(t===1){this.wall=null;this.ground=W.over>=W.rim;}
      return;
    }
    const dir=Math.sign(e.dz*e.nx-e.dx*e.nz);
    const step=-x*dir*3.7*h;
    const was=[p[0],p[2],W.k];
    if(W.turn) {
      const t=W.turn;
      t.a+=step*t.sign/GRIP;
      if(t.a>=Math.abs(t.angle)){W.e=t.to;W.k=t.sign>0?0:1;W.turn=null;}
      else if(t.a<0) W.turn=null;
      else {
        const a=t.a*Math.sign(t.angle);
        W.nx=e.nx*cos(a)-e.nz*sin(a); W.nz=e.nz*cos(a)+e.nx*sin(a);
      }
    } else {
      W.k+=step/e.L;
      if(W.k<0 || W.k>1) {
        const sign=W.k<0?-1:1,to=sign>0?e.next:e.prev;
        const on=this.onward(e,sign,lo,hi);
        if(on){W.e=on.e;W.k=on.k;this.gap=on.gap;}
        else {
          W.k=sign>0?1:0;
          W.turn={sign,to,a:0,angle:atan2(e.nx*to.nz-e.nz*to.nx,e.nx*to.nx+e.nz*to.nz)};
        }
      }
    }
    e=W.e;
    if(!W.turn){W.nx=e.nx;W.nz=e.nz;}
    const out=S.out(p[0],p[2],e,p[1])+GRIP;
    this.gap+=clamp(out-this.gap,-3.2*h,3.2*h);
    p[0]=e.x+e.dx*W.k+this.gap*W.nx;p[2]=e.z+e.dz*W.k+this.gap*W.nz;
    // Something else stands in the way: another building, or the next wall
    // of this one at an inside corner. Take hold of that wall instead.
    const mx=p[0]-was[0],mz=p[2]-was[1],far=hypot(mx,mz);
    if(far>1e-5) {
      const q=(GRIP-.02)/far,hit=S.filled(p[0]+mx*q,p[2]+mz*q,lo,hi)||S.filled(p[0],p[2],lo,hi);
      if(hit) {
        const to=step && this.across(hit,mx/far,mz/far,lo,hi);
        if(to){this.wall=to;this.gap=to.gap;return;}
        p[0]=was[0];p[2]=was[1];W.k=was[2];
        if(W.turn && W.turn.a<.05)W.turn=null;
      }
    }
    // Slower past a balcony, while he swings out round it.
    p[1]+=y*h*4.5*(this.gap<out-.15?.35:1);
    const rim=S.rim(e,clamp(W.k,0,1));
    if(y>0) {
      const lid=S.filled(p[0],p[2],p[1]+.6,p[1]+.8);
      if(lid && lid!==e.block)p[1]-=y*h*4.5;
      else if(p[1]>=rim) {
        const X=e.x+e.dx*W.k-.78*e.nx,Z=e.z+e.dz*W.k-.78*e.nz,over=S.floorAt(X,Z,rim);
        const up=S.filled(X,Z,max(rim,over)+.3,rim+1.6,e.block);
        if(!up){W.mantle=.001;W.rim=rim;W.over=over;W.turn=null;}
        else {
          const to=this.across(up,-e.nx,-e.nz,p[1]-.2,hi);
          if(to){this.wall=to;this.gap=to.gap;}else p[1]=min(p[1],rim);
        }
      }
    } else if(y<0) {
      const below=S.filled(p[0],p[2],p[1]-b.cgH-.02,p[1]);
      if(below && below.deck(p[0],p[2])<p[1]-.5){p[1]=below.deck(p[0],p[2])+b.cgH;this.wall=null;this.ground=true;this.free=.25;}
      else if(p[1]<=b.world.height(p[0],p[2])+b.cgH || p[1]<e.block.bottom){this.wall=null;this.free=.25;}
    }
  }
  // Put back on a wall he was on when the place was drawn again: the same wall, built anew.
  regrip() {
    const S=this.sites,{p}=this.veh,[x,z]=this.hold;this.hold=null;S.refresh(p);
    for(const b of S.blocks||[])if(p[0]>b.x0-2 && p[0]<b.x1+2 && p[2]>b.z0-2 && p[2]<b.z1+2){
      const to=this.across(b,-x,-z,p[1]-.85,p[1]+.75);
      if(to){this.wall=to;this.gap=to.gap;return;}
    }
    this.wall=this.cliff()||null;
  }
  // The wall next door that carries on in the same line, as in a row of houses.
  onward(e,sign,lo,hi) {
    const S=this.sites,{p}=this.veh,x=p[0]+sign*e.dx/e.L*.12,z=p[2]+sign*e.dz/e.L*.12;
    for(const o of S.blocks||[]) {
      if(o===e.block || x<o.x0-1 || x>o.x1+1 || z<o.z0-1 || z>o.z1+1 || o.bottom>lo)continue;
      for(const f of o.edges) {
        if(f.nx*e.nx+f.nz*e.nz<.9)continue;
        const X=x-f.x,Z=z-f.z,gap=X*f.nx+Z*f.nz,k=(X*f.dx+Z*f.dz)/(f.L*f.L);
        if(k>=0 && k<=1 && gap>.1 && gap<GRIP+.45 && S.rim(f,k)>hi-.5 && !S.filled(f.x+f.dx*k+f.nx*GRIP,f.z+f.dz*k+f.nz*GRIP,lo,hi))return {e:f,k,gap};
      }
    }
  }
  // A wall of this block that faces someone coming along (mx,mz), within arm's reach.
  across(block,mx,mz,lo,hi) {
    const S=this.sites,{p}=this.veh;let best;
    for(const f of block.edges) {
      if(f.nx*mx+f.nz*mz>-.3)continue;
      const X=p[0]-f.x,Z=p[2]-f.z,gap=X*f.nx+Z*f.nz,k=clamp((X*f.dx+Z*f.dz)/(f.L*f.L),0,1);
      const x=f.x+f.dx*k+f.nx*GRIP,z=f.z+f.dz*k+f.nz*GRIP,d=hypot(x-p[0],z-p[2]);
      if(gap<-.3 || d>1.3 || best && d>=best.d || S.rim(f,k)<lo+.6 || S.filled(x,z,lo,hi))continue;
      best={e:f,k,nx:f.nx,nz:f.nz,gap:max(.2,min(gap,GRIP+.9)),d};
    }
    return best;
  }
  cliff() {
    const b=this.veh,[x,,z]=b.p,w=b.world;
    const nx=(w.height(x-.25,z)-w.height(x+.25,z))*2;
    const nz=(w.height(x,z-.25)-w.height(x,z+.25))*2;
    const slope=hypot(nx,nz);
    if(slope>1.45)return {cliff:true,nx:nx/slope,nz:nz/slope,slope};
  }
  surface(floor,dx,dz) {
    const b=this.veh,{p,v}=b;
    const S=this.sites,feet=p[1]-b.cgH;
    for(const block of S.blocks||[]) {
      if(p[1]+.7<block.bottom || p[0]<block.x0-.5 || p[0]>block.x1+.5 || p[2]<block.z0-.5 || p[2]>block.z1+.5)continue;
      const within=inside(block,p[0],p[2]),deck=within?block.deck(p[0],p[2]):0;
      if(within && feet>=deck-.5) {
        floor=max(floor,deck+b.cgH);
        if(block.parapet==null || feet>=block.top+.6)continue;
        // The low wall round a flat roof: stand on it, or hop over it.
        for(const e of block.edges) {
          const x=p[0]-e.x,z=p[2]-e.z,d=-(x*e.nx+z*e.nz),k=(x*e.dx+z*e.dz)/(e.L*e.L);
          if(d<0 || d>.36 || k<0 || k>1)continue;
          if(feet>=block.top-.06){if(d<.3)floor=max(floor,block.top+b.cgH);continue;}
          const away=v[0]*e.nx+v[2]*e.nz;
          if(away>.2){
            if(this.ground)v[1]=5.9;
            p[0]-=(.36-d)*e.nx;p[2]-=(.36-d)*e.nz;v[0]-=away*e.nx;v[2]-=away*e.nz;
          }
        }
        continue;
      }
      if(feet>=block.peak-.24)continue;
      for(const e of block.edges) {
        const x=p[0]-e.x,z=p[2]-e.z,d=x*e.nx+z*e.nz;
        if(d<(within?-1.2:-.04) || d>GRIP)continue;
        const k=(x*e.dx+z*e.dz)/(e.L*e.L);
        if(k<0 || k>1)continue;
        const rim=S.rim(e,k);
        if(feet>=rim-.24)continue;
        // Part of this wall is inside the building next door: that one stops him.
        const X=e.x+e.dx*k+e.nx*GRIP,Z=e.z+e.dz*k+e.nz*GRIP;
        if(S.filled(X,Z,feet+.3,p[1]+.6))continue;
        const speed=v[0]*e.nx+v[2]*e.nz;
        p[0]+=(GRIP-d)*e.nx;p[2]+=(GRIP-d)*e.nz;
        // Brushing along a wall at speed is not running into it: he kicks off and swings on, unless the stick says hold.
        const along=Math.abs(v[0]*e.nz-v[2]*e.nx);
        if(!this.ground && along>9 && -speed<along*.8 && dx*e.nx+dz*e.nz>-.6){
          if(speed<2.5){v[0]+=(2.5-speed)*e.nx;v[2]+=(2.5-speed)*e.nz;}
          continue;
        }
        if(this.free<=0 && !this.brace && rim>feet+1.5 && (speed<-.4 || dx*e.nx+dz*e.nz<-.2 || this.web.some(Boolean))) {
          this.wall={e,k,nx:e.nx,nz:e.nz};this.gap=GRIP;this.web.fill(null);this.charge=0;v.fill(0);
          this.emit("grip",.3);return -Infinity;
        }
        if(speed<0){v[0]-=speed*e.nx;v[2]-=speed*e.nz;}
      }
    }
    if(!this.wall && this.free<=0 && p[1]<=floor+.02 && hypot(dx,dz)>.3) {
      const c=this.cliff();
      if(c && dx*c.nx+dz*c.nz<-.35) {this.wall=c;v.fill(0);this.web.fill(null);}
    }
    return floor;
  }
  // Match the moving roof before planting the feet. Keep a small arc above
  // the hood and brake relative to the vehicle, including lateral motion.
  board(h,c) {
    const b=this.veh,{p,v}=b,q=roofPoint(c,this.roof);
    q[1]+=b.cgH;
    const r=hypot(p[0]-q[0],p[2]-q[2]);
    const speed=min(34,Math.sqrt(170*r),r*12);
    for(let i=0;i<3;i++){
      const delta=q[i]-p[i];
      const aim=i===1?clamp((delta+min(.62,r*.18))*8,-25,15)+.08:delta*speed/max(.01,r);
      v[i]+=clamp(c.v[i]+aim-v[i],-120*h,120*h);
    }
    this.vault=c;
    if(r<.48 && Math.abs(q[1]-p[1])<.32 && hypot(v[0]-c.v[0],v[2]-c.v[2])<8){
      this.ride=c;this.vault=null;this.web.fill(null);
      this.land=.21;this.emit("land",.55);
    }
  }
  rideStep(h,u,dx,dz){
    const b=this.veh,{p,v}=b,c=this.ride,q=roofPoint(c,this.roof);
    q[1]+=b.cgH;
    if(!this.targets?.includes(c)||c.m && c.m[4]<.65||distance(p,q)>3){
      this.ride=null;this.ground=false;this.grace=.1;
      v[1]=max(3,v[1]);return false;
    }
    if(this.buffer>0 || this.web.some(Boolean)){
      this.ride=null;this.ground=false;this.grace=0;this.buffer=0;this.pushOff=0;
      v[0]=c.v[0]+dx*6;v[2]=c.v[2]+dz*6;v[1]=max(0,c.v[1])+10;
      this.emit("jump");return false;
    }
    for(let i=0;i<3;i++){p[i]=q[i];v[i]=c.v[i];}
    this.ground=true;this.face(u.yaw??this.yaw,h);
    for(const w of b.wheels){w.contact=true;w.roll=this.phase;w.N=w.nStatic;}
    return true;
  }
  ropes(h,u) {
    const {p,v}=this.veh,S=this.sites;
    if(!S)return;
    this.scan-=h;this.lock-=h;this.burst-=h;
    const check=this.scan<=0;
    if(check){this.scan=.065;S.refresh(p);}
    const pressure=this.pressure,over=this.passing(u);
    pressure[0]=u.left||0;pressure[1]=u.right||+!!u.strike;
    const paired=pressure[0]>.08 && pressure[1]>.08 && !u.strike;
    // Open pits have no high anchors. Grip opposite roof rails on a
    // targeted car when both hands squeeze, including staggered presses.
    if(paired && !over && !this.haul && !this.wait && this.lock<=0 && (!this.held[0]||!this.held[1])){
      const target=S.pick(p,v,{...u,strike:true,aim:null},1,null,this.targets)?.car;
      if(target && target!==this.ride && distance(p,target.p)>4){
        for(let i=0;i<2;i++){
          const point=roofPoint(target,[],i?1:-1);
          this.web[i]={car:target,obj:target,point,len:distance(p,point),age:0,tension:0,mode:"board"};
          this.held[i]=true;
        }
        this.wall=null;this.emit("attach",.45);
      }
    }
    for(let i=0;i<2;i++) {
      const down=pressure[i]>.08 || !!this.web[i]?.auto;
      // Held with nothing to hang from: the web takes the first thing that comes within reach.
      if(down && !this.haul && (!this.held[i] || check && this.seek[i])){
        const t=S.pick(p,v,u,i,this.web[1-i],paired||this.shaken>0||over && !u.aim?.[i]?EMPTY:this.targets);
        this.seek[i]=!t && !this.ground && !u.strike && !u.aim?.[i];
        if(t && (!t.car || t.car!==this.ride)) {
          this.web[i]={...t,aimed:!!u.aim?.[i],auto:!!(t.car && (u.aim?.[i]?.tap || u.strike && i)),len:distance(p,t.point),age:0,tension:0};
          if(this.wall)this.free=.16;
          this.wall=null;this.emit("attach",.35);
          // A brief stance gives near-simultaneous triggers the same ground brace.
          if((this.ground||p[1]-this.veh.cgH-this.veh.world.height(p[0],p[2])<.1 && v[1]<=0)
              && !this.web[1-i] && !t.car)this.pushOff=.067;
        }
      }
      if(!down && this.held[i] && this.web[i]) {
        if(this.charge>.08 && !this.wait) this.wait=.14;
        if(!this.wait){
          // Let go on the way up and the swing throws him on.
          const w=this.web[i];
          if(w.lift && w.age>.3 && !this.web[1-i])v[1]=max(v[1],climb(u.pitch??.18)+1);
          this.web[i]=null;this.emit("snap",.15);
        }
      }
      this.held[i]=down;
    }
    if(this.pushOff>0){
      if(this.web.every(Boolean)||!this.web.some(Boolean))this.pushOff=0;
      else if((this.pushOff-=h)<=0 && v[1]<1){v[1]=11;this.ground=false;}
    }
    if(this.wait>0){
      this.wait-=h;
      if(!this.held[0] && !this.held[1] && this.web.every(Boolean) && this.lock<=0) {
        const speed=14+32*this.charge,a=u.yaw,b=clamp(u.pitch||0,.24,.92);
        v[0]=v[0]*.26+sin(a)*cos(b)*speed;v[2]=v[2]*.26-cos(a)*cos(b)*speed;
        v[1]=max(0,v[1]*.25)+sin(b)*speed;
        this.launchPower=this.charge;
        const car=this.web[0].car;
        if(car && car===this.web[1].car && this.targets.includes(car)){
          // Lead once on release. The driver can still dodge after launch.
          let time=min(.82,distance(p,car.p)/speed),x,y,z;
          // Solve flight time as well as lead. A charging truck closes
          // the distance quickly and needs a much flatter trajectory.
          for(let n=0;n<5;n++){
            x=car.p[0]+car.v[0]*time-p[0];
            z=car.p[2]+car.v[2]*time-p[2];
            y=car.p[1]+car.v[1]*time+.32+8.5*time*time-p[1];
            time=.5*(time+min(.82,hypot(x,y,z)/speed));
          }
          const scale=speed/max(1,hypot(x,y,z));
          v[0]=x*scale;v[1]=y*scale;v[2]=z*scale;
        }
        this.web.fill(null);this.emit("launch",this.charge);this.wait=0;this.lock=1.1;this.burst=.82;this.ground=false;
      }
      if(this.wait<=0){this.wait=0;for(let i=0;i<2;i++)if(!this.held[i])this.web[i]=null;}
    }
    const dual=this.web.every(Boolean) && this.lock<=0;
    this.charge=dual?min(1,this.charge+h/.95):0;
    for(let i=0;i<2;i++){
      const w=this.web[i]; if(!w)continue;
      if(w.car && !this.targets?.includes(w.car)){this.web[i]=null;continue;}
      if(w.car)roofPoint(w.car,w.point,dual?(i?1:-1):0);
      const q=w.point,d=distance(p,q);
      if((!w.car && d<.55) || d>110 || check && S.ray(p,q).t<.989) {
        this.web[i]=null; this.emit("snap",.2);continue;
      }
      w.age+=h;
      if(w.car && !dual){
        if(w.age>3 || w.car.m && w.car.m[4]<.65){this.web[i]=null;continue;}
        w.tension=.8;w.len=d;continue;
      }
      const reel=dual?0:w.mode==="swing"?2+6*pressure[i]:w.car?34:23;
      w.len=max(.5,w.len-h*reel);
      if(dual) w.len=min(d,w.len);
      // Unilateral spring with critical radial damping. No force inside rest length.
      w.tension=0;
      if(d>=w.len) {
        const x=(q[0]-p[0])/d,y=(q[1]-p[1])/d,z=(q[2]-p[2])/d;
        const rv=w.car?.v||ZERO;
        const away=(rv[0]-v[0])*x+(rv[1]-v[1])*y+(rv[2]-v[2])*z;
        const pull=clamp(740*(d-w.len)+52*(away+reel),0,dual?40:115);
        w.tension=pull/115;
        if(!(dual && this.ground) && !(this.pushOff>0 && this.ground)) {
          const was=hypot(v[0],v[2]);
          v[0]+=pull*x*h; v[1]+=pull*y*h; v[2]+=pull*z*h;
          const now=hypot(v[0],v[2]),most=max(was,CRUISE);
          if(!w.aimed && !w.car && now>most){v[0]*=most/now;v[2]*=most/now;}
        }
      }
      if(!dual && !w.car && !this.web[1-i])this.swing(h,w,u);
    }
  }
  // Nobody is fighting: L and R are for swinging, and the traffic below is not in the way of it. Looking down at a car, tapping it
  // or a web strike still takes hold of one.
  passing(u) { return !!this.peace && !u.strike && (u.pitch??0)>-.05; }
  // A rope alone only holds him up once he is under it, and by then he is in the street. So a swing carries him: a dip, then up,
  // as long as there is something above to hang from and he is moving.
  swing(h,w,u) {
    const {p,v}=this.veh,q=w.point,x=q[0]-p[0],z=q[2]-p[2],r=hypot(x,z),pace=hypot(v[0],v[2]);
    w.lift=0;
    if(w.age<.05 || w.mode==="pull" || this.ground || this.pushOff>0 || pace<4)return;
    // Nothing left to gain once the web trails well behind.
    const trail=-(x*v[0]+z*v[2])/max(1,r*pace)*r/max(4,q[1]-p[1]);
    const k=clamp((q[1]-p[1]+1)/4,0,1)*clamp((pace-4)/6,0,1)*clamp((2.2-trail)/.8,0,1);
    if(!k)return;
    const t=min(1,w.age/RISE),up=climb(u.pitch??.18);
    // Close to the street there is no room for the dip.
    const low=clamp((p[1]-this.veh.cgH-this.veh.world.height(p[0],p[2])-3)/14,0,1);
    const sink=min(up,low*SINK+(1-low)*max(0,up)),aim=sink+(up-sink)*t**3;
    w.lift=k;
    if(v[1]<aim)v[1]+=min(aim-v[1],(17+48)*k*h);
    w.tension=max(w.tension,.45*k);
  }
  emit(type, power = 1) {
    if (this.events.length < 16) this.events.push({type,power});
  }
  sub(h, input) {
    const b = this.veh, {p,v} = b, u = input.sling || {}, a = u.yaw ?? this.yaw;
    const x = input.way?.x || 0, y = input.way?.y ?? (input.drive || 0);
    const dx = cos(a)*x + sin(a)*y, dz = sin(a)*x - cos(a)*y;
    const stride = this.ground && (this.charge || this.haul || this.brace) ? 0 : u.sprint ? 12 : 7;
    this.ropes(h,u);
    this.cool -= h; this.flip = max(0,this.flip-h); this.land = max(0,this.land-h);
    this.grace = this.ground ? .1 : this.grace-h;
    this.buffer = u.jump && !this.jump ? .12 : this.buffer-h; this.jump = u.jump;
    this.free-=h;
    if(this.buffer>0 && this.web.some(Boolean)){
      // Jump in the middle of a swing: a leap off the top of it.
      if(this.web.some(w=>w?.lift && w.age>.3))v[1]=max(v[1],climb(max(.18,u.pitch??.18))+5);
      this.web.fill(null);this.charge=this.wait=0;this.emit("snap",.2);}
    this.vault=null;
    if(this.fresh && this.sites){this.fresh=false;if(this.hold)this.regrip();}
    if(!this.wall)this.hold=null;
    if(this.ride && this.rideStep(h,u,dx,dz))return;
    if(this.wall){this.ground=false;this.grace=0;for(const w of b.wheels){w.c=0;w.contact=false;w.roll=this.phase;}this.crawl(h,x,y);this.face(this.wall?atan2(-this.wall.nx,this.wall.nz):this.yaw,h);this.hold=this.wall?[this.wall.nx,this.wall.nz]:null;return;}
    if (this.buffer > 0 && this.grace > 0) {
      v[1] = 10; this.buffer = this.grace = 0; this.ground = false; this.emit("jump");
    }
    if (!u.dodge)this.dodging=false;else if(this.haul)this.dodging=true;
    if (u.dodge && !this.dodging && this.cool <= 0) {
      this.dodging=true;this.cool = .85; this.flip = .52;
      v[0] += 7*sin(a); v[2] -= 7*cos(a); if (this.ground) v[1] = 5;
    }
    const single=this.web[0] && this.web[1]?null:this.web[0]||this.web[1];
    if(single?.car && !this.flip && this.burst<=0){
      this.board(h,single.car);
      if(this.ride && this.rideStep(h,u,dx,dz))return;
    }else if (this.ground && !this.flip && (!this.web.some(Boolean)||this.charge)) {
      const r = min(1,h*48/max(.01,hypot(stride*dx-v[0],stride*dz-v[2])));
      v[0] += (stride*dx-v[0])*r; v[2] += (stride*dz-v[2])*r;
    } else {
      const pace=hypot(v[0],v[2]);
      if(pace<stride || this.web.some(Boolean) && (pace<CRUISE || dx*v[0]+dz*v[2]<0)){v[0] += dx*h*9; v[2] += dz*h*9;}
      // The stick bends the swing round a corner instead of only leaning on it.
      if(single?.lift && hypot(dx,dz)>.3){
        const now=atan2(v[0],-v[2]),off=atan2(dx,-dz)-now,d=atan2(sin(off),cos(off));
        if(Math.abs(d)<2.2){const to=now+clamp(d,-TURN*h,TURN*h),s=hypot(v[0],v[2]);v[0]=sin(to)*s;v[2]=-cos(to)*s;}
      }
    }
    v[1] -= 17*h;
    const limit = min(1,54/max(1,hypot(...v)));
    for(let i=0;i<3;i++) p[i] += (v[i] *= limit)*h;
    let floor = b.world.height(p[0],p[2])+b.cgH;
    if(this.sites)floor=this.surface(floor,dx,dz);
    const contact = p[1]<=floor+(this.ground?.13:0) && v[1]<=0;
    if(contact) {
      if(!this.ground && v[1]<-3) {
        this.land = min(.45,-v[1]*.016); this.emit("land",this.land*2);
      }
      p[1]=floor; v[1]=0;
      const pace=hypot(v[0],v[2]);
      this.phase += 2*Math.PI*pace*h/cycleLength(pace);
    }
    this.ground=contact;
    const q=this.haul?.p,target = q?atan2(q[0]-p[0],p[2]-q[2]):this.brace||this.punch>0?a:hypot(v[0],v[2])>.4 ? atan2(v[0],-v[2]) : this.yaw;
    this.face(target,h);
    const surface=contact?b.world.surface?.(p[0],p[2])||0:0;
    for(const w of b.wheels) { w.contact=contact; w.c=contact?.04:0; w.roll=this.phase; w.px=p[0];w.py=p[1]-b.cgH;w.pz=p[2];w.N=contact?w.nStatic:0;w.surf=surface; w.cx=p[0]+w.lx; w.cy=p[1]-b.cgH+b.r; w.cz=p[2]+w.lz; }
  }
  face(target,h) {
    const b=this.veh;
    const turn = target-this.yaw;
    this.yaw += atan2(sin(turn),cos(turn))*min(1,h*15);
    b.q[0]=b.q[2]=0; b.q[1]=-sin(this.yaw/2); b.q[3]=cos(this.yaw/2); b._basis();
  }
}
const ZERO=[0,0,0],EMPTY=[];
