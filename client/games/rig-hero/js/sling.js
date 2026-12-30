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
  }
  stand() {}
  emit(type, power = 1) {
    if (this.events.length < 16) this.events.push({type,power});
  }
  sub(h, input) {
    const b = this.veh, {p,v} = b, u = input.sling || {}, a = u.yaw ?? this.yaw;
    const x = input.way?.x || 0, y = input.way?.y ?? (input.drive || 0);
    const dx = cos(a)*x + sin(a)*y, dz = sin(a)*x - cos(a)*y;
    const stride = u.sprint ? 12 : 7;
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
    if (this.ground && !this.flip) {
      const r = min(1,h*48/max(.01,hypot(stride*dx-v[0],stride*dz-v[2])));
      v[0] += (stride*dx-v[0])*r; v[2] += (stride*dz-v[2])*r;
    } else {
      v[0] += dx*h*9; v[2] += dz*h*9;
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
