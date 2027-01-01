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
// A swing is an arc round what the web hangs from. He comes down it gathering speed, is fastest at the bottom, and goes up the other side
// slowing. HEAVE, LIFT: how hard the path can bend down and up, m/s2. PACE0: what he has at the bottom, and the web adds no more than
// CRUISE. TURN: how fast the stick bends his path, radians a second. Looking up makes the way up steeper: top(pitch) is how steep.
const HEAVE=62,LIFT=80,BOTTOM=.52,PACE0=33,CRUISE=34,TURN=1.9,EASE=.3,SPENT=1.05;
export const top=pitch=>clamp(.5+.8*(pitch-.18),-.1,1);
// Wall run: how far his middle is from the wall while his feet are on it, and the least he runs.
const RUN=.72,PACE=16;
// Perch: how far in from the edge his feet are.
const TOES=.17;
// Feet planted against a charge: he weighs as much as a loaded truck for as long as it lasts.
const PLANTED=26000;
export function plant(veh,on) {
  const light=veh.light ||= {mass:veh.mass,Iy:veh.Iy},k=on?PLANTED/light.mass:1;
  veh.mass=light.mass*k;veh.inv=1/veh.mass;veh.Iy=light.Iy*k;
}
// What he has hold of belongs to the place he is in: not carried over when it is drawn again (js/same-spot.js).
const LEAVE=new Set(["sites","wall","web","held","seek","wallrun","ride","vault","haul","loose","targets","theirs","fresh"]);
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
    // dive: diving now. plunge: a web has caught the dive, and the fall is turning into speed. wallrun, perch: see there.
    this.dive=this.plunge=false;this.wallrun=this.perch=null;this.jumpHeld=this.idle=this.arrive=0;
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
          if((speed<-1.2 || dx*e.nx+dz*e.nz<-.15) && this.free<=0 && !this.brace && !this.dive && !this.plunge && e.L>3 && rim>feet+1.8 && p[1]-b.cgH>b.world.height(p[0],p[2])+1){
            const dir=Math.sign(v[0]*e.dx+v[2]*e.dz);
            this.wallrun={e,k,dir,v:along,vy:clamp(v[1]*.6+4,4,11),t:0,gap:GRIP,nx:e.nx,nz:e.nz};
            this.web.fill(null);this.charge=0;this.emit("grip",.25);return -Infinity;
          }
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
        this.wall=this.wallrun=null;this.emit("attach",.45);
      }
    }
    for(let i=0;i<2;i++) {
      const down=pressure[i]>.08 || !!this.web[i]?.auto;
      // Held with nothing to hang from: the web takes the first thing that comes within reach.
      if(down && !this.haul && (!this.held[i] || check && this.seek[i] && (this.seek[i]!==AGAIN || v[1]<-2))){
        const t=S.pick(p,v,u,i,this.web[1-i],paired||this.shaken>0||over && !u.aim?.[i]?EMPTY:this.targets);
        this.seek[i]=!t && !this.ground && !u.strike && !u.aim?.[i];
        if(t && (!t.car || t.car!==this.ride)) {
          this.web[i]={...t,aimed:!!u.aim?.[i],auto:!!(t.car && u.strike && i || (t.car || t.mode==="zip") && u.aim?.[i]?.tap),len:distance(p,t.point),age:0,tension:0};
          if(this.wall)this.free=.16;
          this.wall=this.wallrun=null;this.emit("attach",.35);
          if(!t.car && (this.dive || v[1]<-18)){this.dive=false;this.plunge=true;this.emit("launch",.5);}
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
          if(w.lift && w.age>.18 && !this.web[1-i])this.off(top(u.pitch??.18));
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
      // Tapped a pole or the edge of a roof, and nearly there: that is where he means to sit.
      if(w.mode==="zip" && w.aimed && !dual && d<3.2){this.arrive=.35;this.web[i]=null;continue;}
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
      if(d>=w.len && !(w.lift && !dual)) {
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
      if(!dual && !w.car && !this.web[1-i])this.swing(h,w,u,i);
    }
  }
  // Nobody is fighting: L and R are for swinging, and the traffic below is not in the way of it. Looking down at a car, tapping it
  // or a web strike still takes hold of one.
  passing(u) { return !!this.peace && !u.strike && (u.pitch??0)>-.05; }
  // Round what the web hangs from: his way is always square to the web, down while it is ahead of him and up once he is past it. The web
  // bends his path and takes nothing from his speed; the fall gives him speed and the climb costs it. What a person would do with
  // his arms and legs (the pull at the bottom) keeps him from losing height swing after swing.
  swing(h,w,u,i) {
    const {p,v}=this.veh,q=w.point,pace=hypot(v[0],v[2]),high=q[1]-p[1];
    w.lift=0;
    if(this.plunge){this.pull(h,w,u);return;}
    if(w.age<.05 || w.mode==="pull" || w.mode==="zip" && w.aimed || this.ground || this.pushOff>0 || pace<3 || high<-1)return;
    const fx=v[0]/pace,fz=v[2]/pace,ahead=(q[0]-p[0])*fx+(q[2]-p[2])*fz;
    // (he pulls himself up the web too, so the bottom comes by BOTTOM seconds however far off it is tied)
    const past=max(atan2(-ahead,max(9,high)),min(.9,(w.age-BOTTOM)*2)),feet=p[1]-this.veh.cgH,clear=feet-this.floorBelow();
    // High up already, looking level keeps him there; near the street it takes him up.
    const best=(top(u.pitch??.18)-EASE*clamp((clear-16)/18,-.5,1))*clamp((high+1)/5,0,1);
    w.past=past;w.lift=1;
    // All the way up the other side, the web has nothing more to give.
    if(past>SPENT && !w.aimed){this.web[i]=null;this.seek[i]=AGAIN;this.emit("snap",.15);return;}
    let s=hypot(pace,v[1]),to=atan2(v[1],pace);
    // No lower than clears what is below him on the tightest circle he can make.
    const room=clear-2.4,low=Math.acos(clamp(1-LIFT*.75*max(0,room)/(s*s),-1,1));
    const want=clamp(past*1.12,-min(.8,low,.05+room*.03),best),bend=want-to;
    to+=clamp(bend,-HEAVE/s*h,LIFT/s*h);
    s-=30*sin(to)*h;
    const least=PACE0-17*max(0,sin(to));
    if(s<least)s+=min(least-s,16*h);
    if(s>CRUISE+4)s-=min(s-CRUISE-4,9*h);
    const flat=s*cos(to);
    v[0]=fx*flat;v[2]=fz*flat;v[1]=s*sin(to)+17*h;
    // Toward the side it is tied on, as he comes down; the speed stays what it was.
    const side=(q[0]-p[0])*-fz+(q[2]-p[2])*fx,lean=clamp(side/12,-1,1)*3.2*cos(past)*h;
    v[0]-=fz*lean;v[2]+=fx*lean;
    w.len=distance(p,q);w.tension=.25+.6*max(0,cos(past*1.4));
  }
  // Letting go on the way up throws him on: his path tips up a little further, at the speed he has.
  off(to) {
    const {v}=this.veh,pace=hypot(v[0],v[2]),s=hypot(pace,v[1]),now=atan2(v[1],pace);
    if(pace<3 || now>=to)return;
    const a=min(to,now+.1+.5*clamp(1-(this.veh.p[1]-this.veh.cgH-this.floorBelow())/24,0,1)),k=s*cos(a)/pace;
    v[0]*=k;v[2]*=k;v[1]=s*sin(a);
  }
  // The web catches a dive: what was falling bends round into flying, and none of the speed is lost.
  pull(h,w,u) {
    const {p,v}=this.veh,flat=hypot(v[0],v[2]),speed=hypot(flat,v[1]),a=flat>3?atan2(v[0],-v[2]):u.yaw??this.yaw;
    const room=max(2.5,p[1]-this.veh.cgH-this.floorBelow()-2.5),tilt=atan2(v[1],flat);
    // The circle that just clears the street from this height and angle.
    const turn=max(1.9,speed*(1-cos(min(0,tilt)))/room*1.15),to=min(.3,tilt+turn*h);
    v[0]=sin(a)*cos(to)*speed;v[2]=-cos(a)*cos(to)*speed;v[1]=sin(to)*speed;
    w.lift=1;w.tension=1;
    if(to>=.3)this.plunge=false;
  }
  floorBelow() {
    const {p}=this.veh,ground=this.veh.world.height(p[0],p[2]);
    return this.sites?max(ground,this.sites.under(p[0],p[2],p[1])):ground;
  }
  // Running along a wall he met at an angle. Jump leaps off it, a web swings off it, pulling the stick back holds on.
  along(h,dx,dz) {
    const b=this.veh,{p,v}=b,S=this.sites,W=this.wallrun;let e=W.e;
    const sx=()=>W.dir*e.dx/e.L,sz=()=>W.dir*e.dz/e.L;
    const off=(out,up)=>{v[0]=sx()*W.v+out*e.nx;v[2]=sz()*W.v+out*e.nz;v[1]=up;this.wallrun=null;this.free=.4;};
    if(this.buffer>0){this.buffer=0;off(7,12);this.emit("jump");return;}
    W.t+=h;W.vy-=5*h;W.v+=(max(PACE,min(W.v,CRUISE))-W.v)*min(1,h*1.5);
    W.k+=W.dir*W.v*h/e.L;
    if(W.k<0||W.k>1){
      const to=W.dir>0?e.next:e.prev,on=this.onward(e,W.dir,p[1]-.85,p[1]+.75);
      if(on){e=W.e=on.e;W.k=on.k;}
      else if(to.nx*e.nx+to.nz*e.nz>.8){e=W.e=to;W.k=W.dir>0?0:1;}
      else {off(1.5,max(W.vy,7));this.emit("jump",.6);return;}
    }
    const out=S.out(p[0],p[2],e,p[1])+RUN;
    W.gap+=clamp(out-W.gap,-5*h,9*h);
    p[0]=e.x+e.dx*W.k+e.nx*W.gap;p[2]=e.z+e.dz*W.k+e.nz*W.gap;p[1]+=W.vy*h;
    v[0]=sx()*W.v;v[2]=sz()*W.v;v[1]=W.vy;
    W.nx=e.nx;W.nz=e.nz;
    const lo=p[1]-.8,hi=p[1]+.7,q=.45,wall=S.filled(p[0]+sx()*q,p[2]+sz()*q,lo,hi),back=dx*sx()+dz*sz();
    if(wall||out-RUN>1.3){
      const to=wall && this.across(wall,sx(),sz(),lo,hi);
      if(to){this.wallrun=null;this.wall=to;this.gap=to.gap;v.fill(0);this.emit("grip",.3);}
      else {W.v=wall?2:W.v;off(6,max(W.vy,5));}
      return;
    }
    // Near the top he vaults: up past the edge, then in over the roof.
    const rim=S.rim(e,clamp(W.k,0,1));
    if(p[1]-b.cgH>rim+.05){off(-3,5);return;}
    if(p[1]>rim-.5)W.vy=max(W.vy,6);
    if(p[1]<=this.floorBelow()+b.cgH){off(1,0);return;}
    if(back<-.3 || W.t>.25 && dx*e.nx+dz*e.nz<-.8){this.wallrun=null;this.wall={e,k:W.k,nx:e.nx,nz:e.nz};this.gap=GRIP+.3;v.fill(0);this.emit("grip",.3);return;}
    if(W.vy<-6){off(3,2);return;}
    this.phase+=2*Math.PI*W.v*h/cycleLength(W.v);
  }
  // The edge of a roof or the top of a pole he would come down on, near where he is going.
  roost(far) {
    const S=this.sites,b=this.veh,{p,v}=b,X=p[0]+v[0]*.08,Z=p[2]+v[2]*.08,feet=p[1]-b.cgH;let best,near=far;
    const offer=(x,z,y,nx,nz,post)=>{
      if(feet<y-(this.arrive>0?3.4:.7) || feet>y+(this.ground?.6:3.4) || y<b.world.height(x,z)+2.5)return;
      const d=hypot(x-X,z-Z)-(post?.5:0);
      if(d<near){near=d;best={x,y:y+b.cgH,z,nx,nz,post:!!post};}
    };
    for(const c of S.cache)if(c.post && Math.abs(c.point[0]-X)<far+1 && Math.abs(c.point[2]-Z)<far+1)offer(c.point[0],c.point[2],c.point[1]+.35,0,0,true);
    for(const c of S.blocks||[]){
      if(X<c.x0-far || X>c.x1+far || Z<c.z0-far || Z>c.z1+far || c.top>feet+(this.arrive>0?3.4:.7))continue;
      for(const e of c.edges){
        if(e.L<1)continue;
        const k=clamp(((X-e.x)*e.dx+(Z-e.z)*e.dz)/(e.L*e.L),.3/e.L,1-.3/e.L),x=e.x+e.dx*k-e.nx*TOES,z=e.z+e.dz*k-e.nz*TOES,y=S.rim(e,k);
        if(Math.abs(y-c.top)>.3 || S.filled(x,z,y+.25,y+1.5,c) || S.filled(x+e.nx*.8,z+e.nz*.8,y-1,y+1.2,c))continue;
        offer(x,z,y,e.nx,e.nz);
      }
    }
    return best;
  }
  sit(to) {
    this.perch={...to,t:0,from:this.veh.p.slice()};this.web.fill(null);this.dive=this.plunge=false;this.arrive=this.idle=0;
  }
  // Crouched on an edge or a pole: still until he jumps, webs, or the stick takes him off.
  perched(h,u,dx,dz) {
    const b=this.veh,{p,v}=b,P=this.perch,a=u.yaw??this.yaw;
    if(P.t<1){
      P.t=min(1,P.t+h/.24);const t=P.t,k=t*t*(3-2*t);
      p[0]=P.from[0]+(P.x-P.from[0])*k;p[2]=P.from[2]+(P.z-P.from[2])*k;p[1]=P.from[1]+(P.y-P.from[1])*k+.4*sin(Math.PI*t);
      v.fill(0);this.ground=t===1;if(t===1)this.emit("land",.3);
      for(const w of b.wheels){w.contact=this.ground;w.c=0;w.roll=this.phase;}
      this.face(P.post?a:atan2(P.nx,-P.nz),h);return true;
    }
    if(!this.ground || Math.abs(p[0]-P.x)+Math.abs(p[2]-P.z)>.6){this.perch=null;return false;}
    if(this.buffer>0){
      const look=clamp(u.pitch??.18,-.2,.9);
      this.buffer=0;this.perch=null;this.ground=false;this.grace=0;
      v[0]=sin(a)*20;v[2]=-cos(a)*20;v[1]=12+9*look;this.face(a,1);this.emit("launch",.6);this.free=.3;return false;
    }
    const push=hypot(dx,dz);
    if(push>.45 || u.dodge && !this.dodging){
      this.perch=null;
      if(push>.45 && (P.post || dx*P.nx+dz*P.nz>.3)){this.ground=false;this.grace=0;v[0]=dx*6;v[2]=dz*6;v[1]=5;this.free=.3;this.emit("jump",.5);}
      return false;
    }
    p[0]=P.x;p[1]=P.y;p[2]=P.z;v.fill(0);
    for(const w of b.wheels){w.contact=true;w.c=.04;w.roll=this.phase;w.N=w.nStatic;w.px=p[0];w.py=p[1]-b.cgH;w.pz=p[2];w.cx=p[0]+w.lx;w.cy=p[1]-b.cgH+b.r;w.cz=p[2]+w.lz;}
    this.face(P.post||this.charge?a:atan2(P.nx,-P.nz),h);
    return true;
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
      if(this.web.some(w=>w?.lift && w.age>.3)){this.off(1);v[1]=max(v[1],14+8*max(0,(u.pitch??.18)-.18))+2;}
      this.web.fill(null);this.charge=this.wait=0;this.emit("snap",.2);}
    this.vault=null;
    // Let go of everything for a moment, he looks for somewhere to sit.
    this.arrive-=h;this.jumpHeld=u.jump?this.jumpHeld+h:0;
    const still=!this.web.some(Boolean) && !this.held.some(Boolean) && !u.jump && hypot(dx,dz)<.3 && !this.haul && !this.brace && !(this.punch>0);
    this.idle=still?this.idle+h:0;
    if(this.sites && !this.perch && !this.wall && !this.wallrun && !this.ride && this.free<=0
      && (this.arrive>0 || (this.ground?this.idle>.6 && hypot(v[0],v[2])<.6:this.idle>.3 && v[1]<1 && !this.flip))){
      // (once for each look round, not every step)
      if(this.scan>.06 || this.arrive>0){const to=this.roost(this.arrive>0?3.4:this.ground?.75:max(p[1]-b.cgH-this.floorBelow()>4?2.2:.9,min(4,hypot(v[0],v[2])*.12)));if(to)this.sit(to);}
    }
    if(this.perch && this.perched(h,u,dx,dz))return;
    if(this.wallrun){
      this.ground=false;this.grace=0;for(const w of b.wheels){w.c=0;w.contact=false;w.roll=this.phase;}
      this.along(h,dx,dz);this.face(hypot(v[0],v[2])>1?atan2(v[0],-v[2]):this.yaw,h);return;
    }
    // Jump held in the air: head first. It ends when he lets go of it, catches a web, or is nearly down.
    const high=!this.ground && !this.wall && p[1]-b.cgH-this.floorBelow();
    this.dive=!!u.jump && !this.ride && !this.web.some(Boolean) && this.burst<=0 && !this.flip && (this.dive?high>1.5:this.jumpHeld>.22 && v[1]<3 && high>9);
    if(this.dive){v[1]-=22*h;if(hypot(v[0],v[2])<22){v[0]+=sin(a)*10*h;v[2]-=cos(a)*10*h;}}
    if(!this.web.some(Boolean)||this.ground)this.plunge=false;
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
      if(single?.lift && pace>12);      // (the swing itself sets his speed)
      else if(pace<stride || this.web.some(Boolean) && (pace<CRUISE || dx*v[0]+dz*v[2]<0)){v[0] += dx*h*9; v[2] += dz*h*9;}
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
// Still held when the web had nothing more to give: the next one goes out once he is coming down.
const AGAIN=2;
