import {distance, inside} from "./sling-sites.js";
// World coordinates in metres, heading clockwise from -Z. Vehicle supplies 240 Hz steps.
const { sin, cos, hypot, atan2, min, max } = Math;
const clamp = (x, a, b) => max(a, min(b, x));
export class Slinger {
  constructor(veh) {
    this.veh = veh;
    this.thrown = [false,false]; this.run = [0,0]; this.vb = [0,0]; this.slide = [0,0];
    this.reset();
  }
  reset() {
    this.yaw = this.veh.heading(); this.ground = false; this.phase = 0;
    this.jump = this.grace = this.buffer = this.land = this.flip = this.cool = 0;
    this.events = []; this.web = [null,null]; this.wall = null; this.charge = 0;
    this.held=[0,0]; this.lock=0; this.wait=0; this.burst=0; this.scan=0; this.buffer=0;
  }
  stand() {}
  ropes(h,u) {
    const {p,v}=this.veh,S=this.sites;
    if(!S)return;
    this.scan-=h;this.lock-=h;this.burst-=h;
    const check=this.scan<=0;
    if(check){this.scan=.065;S.refresh(p);}
    const pressure=[u.left||0,u.right||u.strike||0];
    for(let i=0;i<2;i++) {
      const down=pressure[i]>.08;
      if(down && !this.held[i]){
        const t=S.pick(p,v,u,i,this.web[1-i],this.targets);
        if(t) {
          this.web[i]={...t,len:distance(p,t.point),age:0,tension:0};
          this.wall=null;this.emit("attach",.35);
          if(this.ground && !this.web[1-i] && !pressure[1-i] && t.mode!=="kick"){v[1]=max(7,v[1]);this.ground=false;}
        }
      }
      if(!down && this.held[i] && this.web[i]) {
        if(this.charge>.08 && !this.wait) this.wait=.14;
        if(!this.wait){this.web[i]=null;this.emit("snap",.15);}
      }
      this.held[i]=down;
    }
    if(this.wait>0){
      this.wait-=h;
      if(!this.held[0] && !this.held[1] && this.web.every(Boolean) && this.lock<=0) {
        const speed=14+32*this.charge,a=u.yaw,b=clamp(u.pitch||0,.24,.92);
        v[0]=v[0]*.26+sin(a)*cos(b)*speed;v[2]=v[2]*.26-cos(a)*cos(b)*speed;
        v[1]=max(0,v[1]*.25)+sin(b)*speed;
        this.web.fill(null);this.emit("launch",this.charge);this.wait=0;this.lock=1.1;this.burst=.82;this.ground=false;
      }
      if(this.wait<=0){this.wait=0;for(let i=0;i<2;i++)if(!this.held[i])this.web[i]=null;}
    }
    const dual=this.web.every(Boolean) && this.lock<=0;
    this.charge=dual?min(1,this.charge+h/.95):0;
    for(let i=0;i<2;i++){
      const w=this.web[i]; if(!w)continue;
      if(w.car) w.point=w.car.p;
      const q=w.point,d=distance(p,q);
      if(d<.55 || d>110 || check && S.ray(p,q).t<.989) {
        this.web[i]=null; this.emit("snap",.2);continue;
      }
      w.age+=h;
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
        if(!(dual && this.ground)) { v[0]+=pull*x*h; v[1]+=pull*y*h; v[2]+=pull*z*h; }
      }
    }
  }
  emit(type, power = 1) {
    if (this.events.length < 16) this.events.push({type,power});
  }
  sub(h, input) {
    const b = this.veh, {p,v} = b, u = input.sling || {}, a = u.yaw ?? this.yaw;
    const x = input.way?.x || 0, y = input.way?.y ?? (input.drive || 0);
    const dx = cos(a)*x + sin(a)*y, dz = sin(a)*x - cos(a)*y;
    const stride = u.sprint ? 12 : 7;
    this.ropes(h,u);
    this.cool -= h; this.flip = max(0,this.flip-h); this.land = max(0,this.land-h);
    this.grace = this.ground ? .1 : this.grace-h;
    this.buffer = u.jump && !this.jump ? .12 : this.buffer-h; this.jump = u.jump;
    if (this.buffer > 0 && this.grace > 0) {
      v[1] = 10; this.buffer = this.grace = 0; this.ground = false; this.emit("jump");
    }
    if (u.dodge && this.cool <= 0) {
      this.cool = .85; this.flip = .52;
      v[0] += 7*sin(a); v[2] -= 7*cos(a); if (this.ground) v[1] = 5;
    }
    if (this.ground && !this.flip && !this.web.some(Boolean)) {
      const r = min(1,h*48/max(.01,hypot(stride*dx-v[0],stride*dz-v[2])));
      v[0] += (stride*dx-v[0])*r; v[2] += (stride*dz-v[2])*r;
    } else {
      if(this.web.some(Boolean) || hypot(v[0],v[2])<stride){v[0] += dx*h*9; v[2] += dz*h*9;}
    }
    v[1] -= 17*h;
    const limit = min(1,54/max(1,hypot(...v)));
    for(let i=0;i<3;i++) p[i] += (v[i] *= limit)*h;
    const floor = b.world.height(p[0],p[2])+b.cgH;
    const contact = p[1]<=floor+(this.ground?.13:0) && v[1]<=0;
    if(contact) {
      if(!this.ground && v[1]<-3) {
        this.land = min(.45,-v[1]*.016); this.emit("land",this.land*2);
      }
      p[1]=floor; v[1]=0;
      this.phase += hypot(v[0],v[2])*h*1.75;
    }
    this.ground=contact;
    const target = hypot(v[0],v[2])>.4 ? atan2(v[0],-v[2]) : this.yaw;
    const turn = target-this.yaw;
    this.yaw += atan2(sin(turn),cos(turn))*min(1,h*15);
    b.q[0]=b.q[2]=0; b.q[1]=-sin(this.yaw/2); b.q[3]=cos(this.yaw/2); b._basis();
    for(const w of b.wheels) w.contact=contact;
  }
}
const ZERO=[0,0,0];
