import {distance} from "./sling-sites.js";
const {sin,cos,hypot,max,min}=Math;
function impulse(c,x,y,z){
  const k=1/max(620,c.mass);
  if(c.traffic) {
    c.traffic.kx+=x*k;c.traffic.kz+=z*k;c.traffic.hold=max(.36,c.traffic.hold);
  }else{c.v[0]+=x*k;c.v[1]+=y*k;c.v[2]+=z*k;}
}
export function trafficTargets(g,list){
  for(const c of g.city?.traffic?.cars||[]){
    if(!c.on || hypot(c.x-g.veh.p[0],c.z-g.veh.p[2])>95)continue;
    const t=c.slingTarget ||= {traffic:c,mass:[1400,1860,2450][c.kind],p:[0,0,0],v:[0,0,0],L:4.4};
    t.roof=[1.48,1.78,2.12][c.kind];
    t.p[0]=c.x;t.p[1]=g.city.Y(c.x,c.z)+.82;t.p[2]=c.z;
    t.v[0]=c.tx*c.v+c.kx;t.v[2]=c.tz*c.v+c.kz;
    list.push(t);
  }
}
export class Combat {
  constructor(s){
    this.s=s;this.lines=[];this.cool=this.reload=this.hit=this.hold=0;
  }
  bind(car,to,life=4) {
    const q=to.p||to;
    if(this.lines.length>=12||this.s.sites.ray(car.p,q).t<.98)return;
    this.lines.push({car,to,life,len:distance(car.p,q)+.35,load:0});
    this.derby?.link?.snare(car,to,life);
    this.s.emit("bind",.5);
  }
  anchor(car,u,aimed) {
    const s=this.s,p=car.p,x=sin(u.yaw),z=-cos(u.yaw);
    let best=Infinity,choice;
    const offer=(q,to)=>{
      const d=distance(p,q);
      if(d<2||d>32)return;
      const score=d-(aimed?28:3)*((q[0]-p[0])*x+(q[2]-p[2])*z)/d;
      if(score<best && s.sites.ray(p,q).t>.98){best=score;choice=to;}
    };
    for(const t of s.targets)if(t!==car)offer(t.p,t);
    for(const b of s.sites.cache){
      if(b.point){offer(b.point,b.point);continue;}
      for(const e of b.edges){
        const k=max(0,min(1,((p[0]-e.x)*e.dx+(p[2]-e.z)*e.dz)/e.L**2));
        const q=[e.x+k*e.dx,p[1]+.75,e.z+k*e.dz];if(q[1]<b.top)offer(q,q);
      }
    }
    return choice||[p[0],s.veh.world.height(p[0],p[2]),p[2]];
  }
  explode(p,u){
    const s=this.s;this.flash={p:[...p],life:.44};this.ball=null;s.emit("burst");
    let last;
    for(const t of s.targets){
      if(distance(t.p,p)>12 || s.sites.ray(p,t.p).t<.97)continue;
      this.bind(t,[t.p[0],s.veh.world.height(t.p[0],t.p[2]),t.p[2]],3.3);
      if(last)this.bind(last,t,3.3);
      else this.bind(t,this.anchor(t,u,false),3.3);
      last=t;
    }
  }
  step(dt,u,derby,heist){
    const s=this.s,{p,v}=s.veh;
    this.derby=derby;this.heist=heist;
    if(this.state!==s.web){this.state=s.web;this.hit=0;this.lines.length=0;this.lock=this.ball=null;this.hold=0;}
    this.cool-=dt;this.reload-=dt;this.hit-=dt;s.punch-=dt;s.kick-=dt;s.fire-=dt;s.throwTime-=dt;s.hurt=max(0,s.hurt-dt);
    if(this.flash)this.flash.life-=dt;
    if(!u || derby && (!derby.setup.weapons || derby.state!=="run")){
      this.lock=null;this.hold=0;this.ball=null;this.lines.length=0;return;
    }
    const acquire=()=>s.sites.pick(p,v,{...u,strike:true,aim:null},1,null,s.targets)?.car;
    if(u.cannon && this.cool<=0){
      if(!this.lock)this.lock=acquire();
      if(this.lock)this.hold+=dt;
    }else if(this.lock){
      if(s.targets.includes(this.lock) && distance(p,this.lock.p)<90 && s.sites.ray(p,this.lock.p).t>.98){
        this.bind(this.lock,this.anchor(this.lock,u,this.hold>.32));
        this.cool=2.7;s.fire=.28;s.emit("cannon");
      }
      this.lock=null;this.hold=0;
    }
    if(u.bomb && this.reload<=0){
      const t=acquire(),d=t?distance(p,t.p):0;
      const dir=t?t.p.map((n,i)=>(n-p[i])/d):[sin(u.yaw)*cos(u.pitch),sin(u.pitch),-cos(u.yaw)*cos(u.pitch)];
      this.ball={p:[...p],v:dir.map(a=>a*42),life:1.7};this.reload=9;s.throwTime=.4;s.emit("bomb");
    }
    const ball=this.ball;
    if(ball){
      ball.v[1]-=dt*9.8;
      const q=ball.p.map((a,i)=>a+ball.v[i]*dt),ray=s.sites.ray(ball.p,q);
      ball.p=ray.point;ball.life-=dt;
      if(ray.t<1 || ball.life<=0 || s.targets.some(t=>distance(q,t.p)<2.2))this.explode(ball.p,u);
    }
    for(let i=this.lines.length-1;i>=0;i--){
      const l=this.lines[i],a=l.car,b=l.to,q=b.p||b,d=distance(a.p,q),stretch=max(0,d-l.len);
      l.life-=dt;l.load=stretch/4;
      if(l.life<=0 || stretch>4 || !s.targets.includes(a) || b.p&&!s.targets.includes(b) || s.sites.ray(a.p,q).t<.97){
        this.lines.splice(i,1);s.emit("snap",.25);continue;
      }
      if(stretch>0){
        const f=dt*min(26000,stretch*11000)/d,x=(q[0]-a.p[0])*f,y=(q[1]-a.p[1])*f,z=(q[2]-a.p[2])*f;
        impulse(a,x,y,z);if(b.p)impulse(b,-x,-y,-z);
      }
    }
    if(!s.ride)s.punch=0;
    if(s.ride){
      if(u.melee && this.hit<=0){s.punch=.41;this.hit=.55;}
      // Deliver the hit as the fist reaches the roof, even for a quick tap.
      if(s.punch>.17 || s.punch+dt<=.17 || !s.targets.includes(s.ride))return;
      const c=s.ride;
      const dir=[0,-1,0],at=[0,(c.rig?.roof??1.55)-(c.cgH??.82),0];
      (derby||heist)?.strike({kind:"cannon",by:s.veh,veh:c,at,dir,power:4.5});
      impulse(c,0,-1400,0);
      s.emit("impact",.65);
      return;
    }
    if(this.hit>0)return;
    for(const c of s.targets){
      const launch=s.burst>0;
      if(!launch&&!u.melee)continue;
      const d=distance(p,c.p);
      if(d>11 || d<.01)continue;
      // Check boot reach against a facing bumper or flank, not a sphere
      // as wide as the vehicle is long.
      const dx=p[0]-c.p[0],dz=p[2]-c.p[2],m=c.m;
      const side=m?dx*m[0]+dz*m[2]:dx;
      const along=m?dx*m[6]+dz*m[8]:dz;
      const gap=hypot(max(0,Math.abs(side)-(c.rig?.w??1.9)*.5),
        max(0,Math.abs(along)-c.L*.5),max(0,Math.abs(p[1]-c.p[1])-.85));
      if(!launch && gap>.95)continue;
      const dir=c.p.map((x,i)=>(x-p[i])/d),closing=dir.reduce((a,x,i)=>a+x*(v[i]-c.v[i]),0);
      if(launch && closing<5)continue;
      if(launch && d/closing<.25)s.kick=.24;
      if(gap>1.22 || s.sites.ray(p,c.p).t<.98)continue;
      const power=launch?min(6,1.5+2*s.launchPower+closing*.085):.95;
      if(launch){
        // Drive through the chassis even when the boot strikes from above.
        const horizontal=hypot(dir[0],dir[2]);
        if(horizontal<.1)continue;
        dir[0]/=horizontal;dir[2]/=horizontal;dir[1]=0;
      }
      const force=power*2150;
      impulse(c,dir[0]*force,force*.16,dir[2]*force);
      derby?.link?.webKick(c,dir,force);
      (derby||this.heist)?.strike({kind:"cannon",by:s.veh,veh:c,at:[0,0,0],dir,power});
      this.hit=1.15;s.kick=.22;s.emit("impact");s.burst=0;
      s.ground=false;s.web.fill(null);v[0]=-dir[0]*6;v[1]=8;v[2]=-dir[2]*6;
      break;
    }
  }
}
