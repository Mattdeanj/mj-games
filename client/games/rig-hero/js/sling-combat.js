import {distance} from "./sling-sites.js";
import {plant} from "./sling.js";
import {web,shown,thrown,loose,holds,SNARED,BURST,REACH} from "./webbed.js";
import {ROOF} from "./street-cars.js";
const {sin,cos,hypot,max,min}=Math;
// Holding on to a roof: the shaking (m/s2) that costs him nothing, how fast more than that loosens him, and what a turn of 1 rad/s
// and sawing at the wheel from lock to lock in a second count as.
const CALM=5.5,LOOSEN=.085,WHIRL=3,SAW=6.5;
const SLACK=12;       // m a web stretches before it breaks: what holds a rig is js/webbed.js, the line is what is seen and what hauls
const OTHERS=.65;     // how long a rig another game drives is held, for what one here is: there may be a person in it
const LIFTS=8000;      // kg he can swing round him by a web
const TIGHT=1.3;      // what a blow does to a rig that is webbed and cannot roll with it
// How far he is from its body, at the height of his fists (a box as long and as wide as the car), and the point of it nearest to him.
function reach(c,p){
  const m=c.m,dx=p[0]-c.p[0],dz=p[2]-c.p[2];
  const side=m?dx*m[0]+dz*m[2]:dx,along=m?dx*m[6]+dz*m[8]:dz;
  return hypot(max(0,Math.abs(side)-(c.rig?.w??1.9)*.5),max(0,Math.abs(along)-c.L*.5),max(0,p[1]-c.p[1]-.85,c.p[1]-p[1]-max(.85,c.cgH||0)));      // (a T-Rex's middle is over his head, but its legs are not)
}
function point(c,p){
  const m=c.m,dx=p[0]-c.p[0],dz=p[2]-c.p[2],W=(c.rig?.w??1.9)*.5,L=c.L*.5;
  return m?[max(-W,min(W,dx*m[0]+dz*m[2])),0,max(-L,min(L,dx*m[6]+dz*m[8]))]:[0,0,0];
}
function impulse(c,x,y,z){
  const k=1/max(620,c.mass);
  if(c.traffic) {
    c.traffic.kx+=x*k;c.traffic.kz+=z*k;c.traffic.hold=max(.36,c.traffic.hold);
  }else{c.v[0]+=x*k;c.v[1]+=y*k;c.v[2]+=z*k;}
}
export function trafficTargets(g,list){
  for(const c of g.city?.traffic?.cars||[]){
    if(!c.on || hypot(c.x-g.veh.p[0],c.z-g.veh.p[2])>95)continue;
    const t=c.slingTarget ||= {traffic:c,mass:[1400,1860,2450,12000][c.kind],p:[0,0,0],v:[0,0,0],L:4.4+2*(c.ex||0)};
    t.roof=ROOF[c.shape]??1.48;
    t.p[0]=c.x;t.p[1]=g.city.Y(c.x,c.z)+.82;t.p[2]=c.z;
    t.v[0]=c.tx*c.v+c.kx;t.v[2]=c.tz*c.v+c.kz;
    list.push(t);
  }
}
export class Combat {
  constructor(s){
    this.s=s;this.caught=0;this.lines=[];this.cool=this.reload=this.hit=this.hold=0;
  }
  bind(car,to,life=4,slack=.35) {
    const q=to.p||to;
    if(this.lines.length>=12||this.s.sites.ray(car.p,q).t<.98)return;
    this.lines.push({car,to,life,len:distance(car.p,q)+slack,load:0});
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
  // Tied to the ground where it stands.
  tie(c,k=1){
    const theirs=this.s.theirs?.has(c);if(theirs)k*=OTHERS;
    this.fasten(c,SNARED,k,theirs);this.caught=1.4;
    this.land(c,"web",[0,0,0],[0,-1,0],k);
    return holds(c.mass,SNARED)*k;
  }
  fasten(c,secs,k,theirs,wait){
    if(c.traffic){const t=c.traffic;t.hold=max(t.hold,holds(c.mass,secs)*k);t.kx=t.kz=0;t.v*=.15;shown(c,secs,k);}
    else if(theirs)shown(c,secs,k);else web(c,secs,k,wait);
  }
  explode(p,u){
    const s=this.s;this.flash={p:[...p],life:.44,wide:REACH};this.ball=null;s.emit("burst");this.puff=[...p];s.veh.world.ruin?.blast(p,.25,null,s.veh);
    let last;
    for(const t of s.targets){
      const d=max(0,distance(t.p,p)-(t.L||4)*.3);
      if(d>REACH || s.sites.ray([p[0],p[1]+.5,p[2]],t.p).t<.9)continue;
      // Thrown outward and up, hurt, and webbed to the ground where it comes down.
      const theirs=s.theirs?.has(t),k=(1-.6*d/REACH)*(theirs?.8:1),x=t.p[0]-p[0],z=t.p[2]-p[2],l=hypot(x,z);
      const dir=l>.4?[x/l,.1,z/l]:[sin(u.yaw),.1,-cos(u.yaw)];
      if(t.traffic){t.traffic.kx+=dir[0]*7*k;t.traffic.kz+=dir[2]*7*k;this.fasten(t,BURST,k,theirs);t.traffic.kx=dir[0]*7*k;t.traffic.kz=dir[2]*7*k;s.veh.world.ruin?.struck(t.traffic,14*k,dir,s.veh);}
      else{if(!theirs)thrown(t,dir,k);this.fasten(t,BURST,.5+.5*k,theirs,.75);}
      this.land(t,"burst",point(t,p),dir,k);this.caught=1.4;
      if(last)this.bind(last,t,3.3,6);
      last=t;
    }
  }
  // arena: whoever counts the hits, the derby or the Damage switch and a demolition on the spot (js/derby.js, js/harm.js).
  land(c,kind,at,dir,power=1){this.arena?.strike?.({kind,by:this.s.veh,veh:c,at,dir,power});}
  // How well he holds on to the roof: what throws the car about loosens it, a quiet moment gives it back.
  hold_on(dt){
    const s=this.s,c=s.ride;s.shaken=max(0,s.shaken-dt);
    if(!c){s.grip=1;this.was=null;return true;}
    const was=this.was;this.was={c,v:[...c.v],steer:c.steer||0};if(was?.c!==c){this.jolt=0;return true;}
    const a=hypot(c.v[0]-was.v[0],(c.v[1]-was.v[1])*.5,c.v[2]-was.v[2])/dt+Math.abs(c.w?.[1]||0)*WHIRL
      +Math.abs((c.steer||0)-was.steer)/dt*SAW*min(1,hypot(c.v[0],c.v[2])/2.5);
    this.jolt+=(min(a,420)-this.jolt)*min(1,dt*7);
    s.grip=min(1,s.grip+(this.jolt>CALM?(CALM-this.jolt)*LOOSEN:.3)*dt);
    if(s.grip>0)return true;
    const v=s.veh.v,l=hypot(c.v[0],c.v[2])||1,side=Math.random()<.5?-1:1;
    s.ride=null;s.ground=false;s.shaken=1.6;s.grip=1;s.hurt=.3;s.grace=0;
    v[0]=c.v[0]-c.v[2]/l*side*6;v[1]=6.5;v[2]=c.v[2]+c.v[0]/l*side*6;
    this.arena?.strike?.({kind:"thrown",by:c,veh:s.veh,at:[0,0,0],dir:[0,1,0],power:.6});
    s.emit("impact",.5);return false;
  }
  near(u){
    const s=this.s,{p}=s.veh,x=sin(u.yaw),z=-cos(u.yaw);let best=24,to=null;
    for(const t of s.targets){
      if(t===s.ride||t.rig?.slinger||t.m&&t.m[4]<.65)continue;
      const a=t.p[0]-p[0],b=t.p[2]-p[2],d=hypot(a,b);
      if(d<best&&a*x+b*z>-.2*d&&s.sites.ray(p,t.p).t>.97){best=d;to=t;}
    }
    return to;
  }
  // Swing a webbed car round him by its web, and let it go where he looks.
  whirl(dt,u){
    const s=this.s,c=s.haul,{p}=s.veh,h=this.swing;
    if(!s.targets.includes(c)||!s.ground||s.hurt>.2||s.sites.ray(p,c.p).t<.97){this.drop(c,1);return;}
    h.t+=dt;h.spin=min(h.most,h.spin+dt*3.4);h.r+=(3.2+c.L*.5-h.r)*min(1,dt*5);h.a+=h.spin*dt;
    if(!u.cannon||h.t>5){this.fling(c,u);return;}
    const q=[p[0]+sin(h.a)*h.r,s.veh.world.height(p[0],p[2])+(c.cgH||.8)+.8,p[2]-cos(h.a)*h.r];
    const lead=h.spin*h.r,V=[cos(h.a)*lead,0,sin(h.a)*lead];
    for(let i=0;i<3;i++)c.v[i]=V[i]+max(-9,min(9,(q[i]-c.p[i])*7));
    // Nose along the circle, wheels down.
    const turn=c.heading?h.a+Math.PI/2-c.heading():0;
    if(c.w){c.w[0]*=.8;c.w[2]*=.8;c.w[1]=-h.spin-max(-4,min(4,Math.atan2(sin(turn),cos(turn))*3));}
  }
  fling(c,u){
    const s=this.s,{p}=s.veh,fx=sin(u.yaw),fz=-cos(u.yaw),speed=min(23,max(13,34-c.mass/220));
    let best=.88,to=null;
    for(const t of s.targets){
      const x=t.p[0]-p[0],z=t.p[2]-p[2],d=hypot(x,z),k=(x*fx+z*fz)/(d||1)-d*.002;
      if(t!==c && d<48 && k>best){best=k;to=t;}
    }
    let q=[p[0]+fx*30,0,p[2]+fz*30];
    if(to){const t=distance(c.p,to.p)/speed;q=[to.p[0]+to.v[0]*t,0,to.p[2]+to.v[2]*t];}
    const x=q[0]-c.p[0],z=q[2]-c.p[2],d=hypot(x,z)||1;
    c.v[0]=x/d*speed;c.v[1]=min(5.5,max(2,d/speed*4.9));c.v[2]=z/d*speed;
    this.land(c,"toss",[0,0,0],[0,1,0]);this.drop(c,3.5);s.throwTime=.4;s.emit("launch",.9);
  }
  drop(c,wait){const s=this.s;s.haul=null;s.loose=c;this.looseFor=.9;this.cool=max(this.cool,wait);this.lock=null;this.hold=0;this.spent=true;}
  // Feet planted: whatever comes at him from in front stops dead. Short, and then a breath before the next.
  braced(dt,u){
    const s=this.s,{p,v}=s.veh,was=s.brace;
    this.rest=max(0,(this.rest||0)-dt);
    this.press=u.melee&&s.ground&&!s.ride&&!s.haul?(this.press||0)+dt:0;
    const on=this.press>.2&&this.rest<=0&&(this.stood||0)<1.9;
    this.stood=on?(this.stood||0)+dt:0;
    if(was&&!on)this.rest=1;
    s.brace=on;let solid=on;
    if(on)for(const c of s.targets){
      const x=c.p[0]-p[0],z=c.p[2]-p[2],d=hypot(x,z)||1;
      if(d>c.L/2+5)continue;
      const closing=-((c.v[0]-v[0])*x+(c.v[2]-v[2])*z)/d;
      if(closing>1&&(x*sin(u.yaw)-z*cos(u.yaw))/d<.3){solid=false;if(d<c.L/2+1)this.stood=9;}      // from behind: knocked off his feet
      if(closing>3&&d<c.L/2+1.1&&solid&&!(this.stop>0)){this.stop=.5;s.emit("impact",min(1,.4+closing*.05));}
    }
    this.stop=(this.stop||0)-dt;
    if(solid!==this.solid){this.solid=solid;plant(s.veh,solid);}
    if(on&&s.ground){v[0]*=.5;v[2]*=.5;}
  }
  step(dt,u,derby,game){
    const s=this.s,{p,v}=s.veh;
    this.derby=derby;this.arena=derby||game;
    if(this.state!==s.web){this.state=s.web;this.hit=0;this.lines.length=0;this.lock=this.ball=null;this.hold=0;this.solid=false;this.press=this.stood=0;}
    this.cool-=dt;this.reload-=dt;this.hit-=dt;s.punch-=dt;s.kick-=dt;s.fire-=dt;s.throwTime-=dt;s.rip-=dt;s.hurt=max(0,s.hurt-dt);
    if(s.loose&&(this.looseFor-=dt)<=0)s.loose=null;
    if(this.flash)this.flash.life-=dt;
    this.caught-=dt;
    const pressed=u?.melee&&!this.melee;this.melee=u?.melee;
    if(!u || derby && derby.state!=="run"){
      this.lock=null;this.hold=0;this.ball=null;this.lines.length=0;if(s.haul)this.drop(s.haul,1);if(s.brace||this.solid)this.braced(dt,{});return;
    }
    const webs=!derby||derby.setup.weapons;      // weapons off: fists, and his own weight
    const thrown=!this.hold_on(dt);
    this.braced(dt,u);
    if(!u.cannon)this.spent=false;
    if(s.haul)this.whirl(dt,u);
    // What he looks at; else whoever is close by and not behind him. On a roof, for the snare, the rig under him.
    const acquire=()=>s.sites.pick(p,v,{...u,strike:true,aim:null},1,null,s.targets.filter(t=>t!==s.ride))?.car||this.near(u);
    if(u.cannon && this.cool<=0 && !s.haul && !this.spent){
      if(!this.lock)this.lock=s.ride||acquire();
      if(this.lock)this.hold+=dt;
      const c=this.lock;
      // Near enough, and his to move: round it goes.
      if(c && this.hold>.35 && s.ground && !s.ride && !c.traffic && !s.theirs?.has(c) && c.mass<LIFTS && distance(p,c.p)<16 && Math.abs(c.p[1]-p[1])<4 && s.sites.ray(p,c.p).t>.98){
        const x=c.p[0]-p[0],z=c.p[2]-p[2];
        if(c.webbed>0)loose(c);s.haul=c;s.brace=false;this.swing={a:Math.atan2(x,-z),r:hypot(x,z),spin:.6,t:0,most:min(2.9,15/(3.2+c.L*.5))};
        this.lock=null;this.hold=0;this.land(c,"toss",[0,0,0],[0,1,0]);s.emit("attach",.6);
      }
    }else if(this.lock){
      if(webs && s.targets.includes(this.lock) && distance(p,this.lock.p)<90 && s.sites.ray(p,this.lock.p).t>.98){
        const c=this.lock,secs=this.tie(c);
        for(const y of [-1,1])this.bind(c,[c.p[0]+y*1.6,s.veh.world.height(c.p[0],c.p[2]),c.p[2]-y],secs);
        this.bind(c,this.anchor(c,u,this.hold>.32),secs);
        this.cool=4.5;s.fire=.28;s.emit("cannon");
      }
      this.lock=null;this.hold=0;
    }
    if(u.bomb && webs && this.reload<=0){
      const t=acquire(),d=t?distance(p,t.p):0;
      const dir=t&&d>.5?t.p.map((n,i)=>(n-p[i])/d):[sin(u.yaw)*cos(u.pitch),sin(u.pitch),-cos(u.yaw)*cos(u.pitch)];
      this.ball={p:[...p],v:dir.map(a=>a*42),life:1.7,to:t};this.reload=8;s.throwTime=.4;s.emit("bomb");
    }
    const ball=this.ball;
    if(ball){
      // It goes where its target goes: thrown at where a car was, it used to fly past every one that moved.
      const to=ball.to;
      if(to&&s.targets.includes(to)){
        const T=max(.05,distance(ball.p,to.p)/44),want=to.p.map((x,i)=>(x+to.v[i]*min(T,.6)-ball.p[i])/T),f=min(1,dt*14);
        for(let i=0;i<3;i++)ball.v[i]+=(want[i]-ball.v[i])*f;
      }else ball.v[1]-=dt*9.8;
      const q=ball.p.map((a,i)=>a+ball.v[i]*dt),ray=s.sites.ray(ball.p,q);
      ball.p=ray.point;ball.life-=dt;
      if(ray.t<1 || ball.life<=0 || s.targets.some(t=>distance(q,t.p)<2.6))this.explode(ball.p,u);
    }
    for(let i=this.lines.length-1;i>=0;i--){
      const l=this.lines[i],a=l.car,b=l.to,q=b.p||b,d=distance(a.p,q),stretch=max(0,d-l.len);
      l.life-=dt;l.load=min(1,stretch/4);
      if(l.life<=0 || stretch>SLACK || !s.targets.includes(a) || b.p&&!s.targets.includes(b) || s.sites.ray(a.p,q).t<.97){
        this.lines.splice(i,1);s.emit("snap",.25);continue;
      }
      if(stretch>0){
        const f=dt*min(26000,stretch*11000)/d,x=(q[0]-a.p[0])*f,y=(q[1]-a.p[1])*f,z=(q[2]-a.p[2])*f;
        impulse(a,x,y,z);if(b.p)impulse(b,-x,-y,-z);
      }
    }
    if(s.ride){
      const c=s.ride,free=s.punch<=0&&s.rip<=0;
      if(u.melee && this.hit<=0 && free){s.punch=.41;this.hit=.8;}
      else if(u.dodge && this.hit<=0 && free){s.rip=.5;this.hit=.9;this.look=u.yaw;}
      // Deliver the blow as the fist reaches the roof, even for a quick tap.
      if(!s.targets.includes(c))return;
      if(s.rip<=.24 && s.rip+dt>.24){
        const m=c.m,x=sin(this.look),z=-cos(this.look);
        this.land(c,"rip",m?[m[0]*x+m[2]*z,0,m[6]*x+m[8]*z]:[x,0,z],[x,.3,z]);
        if(c.w)c.w[1]+=.25*(Math.random()<.5?-1:1);
        s.emit("impact",.55);return;
      }
      if(s.punch>.17 || s.punch+dt<=.17)return;
      this.land(c,"fist",[0,(c.rig?.roof??1.55)-(c.cgH??.82),0],[0,-1,0],c.webbed>0?TIGHT:1);
      impulse(c,0,-2200,0);
      s.emit("impact",1);
      return;
    }
    if(s.haul||thrown)return;
    // On the ground: a step in with the fist, which lands as soon as it reaches something.
    if(pressed && this.hit<=0 && s.ground){
      s.punch=.41;this.hit=.45;this.swung=true;
      let near=4.2,to=null;for(const c of s.targets){const d=reach(c,p);if(d<near){near=d;to=c;}}
      if(to&&near>.5){const x=to.p[0]-p[0],z=to.p[2]-p[2],d=hypot(x,z)||1;v[0]=to.v[0]+x/d*9;v[2]=to.v[2]+z/d*9;s.ground=false;v[1]=max(v[1],1.2);}
    }
    if(s.punch<=0||s.brace)this.swung=false;
    if(!this.swung && this.hit>0)return;
    for(const c of s.targets){
      const launch=s.burst>0;
      if(!launch&&!this.swung)continue;
      const d=distance(p,c.p);
      if(d>11 || d<.01)continue;
      const gap=reach(c,p);
      if(!launch && gap>.95)continue;
      const dir=c.p.map((x,i)=>(x-p[i])/d),closing=dir.reduce((a,x,i)=>a+x*(v[i]-c.v[i]),0);
      if(launch && closing<5)continue;
      if(launch && d/closing<.25)s.kick=.24;
      if(gap>1.22 || s.sites.ray(p,c.p).t<.98)continue;
      const power=launch?min(6,1.5+2*s.launchPower+closing*.085):4;
      if(launch){
        // Drive through the chassis even when the boot strikes from above.
        const horizontal=hypot(dir[0],dir[2]);
        if(horizontal<.1)continue;
        dir[0]/=horizontal;dir[2]/=horizontal;dir[1]=0;
      }
      const force=power*2150;if(c.webbed>0)c.webWait=.5;      // (he knocks it about all the same)
      impulse(c,dir[0]*force,force*.16,dir[2]*force);
      if(c.traffic)s.veh.world.ruin?.struck(c.traffic,power*8,dir,s.veh);
      derby?.link?.webKick(c,dir,force);
      this.land(c,"fist",point(c,p),dir,(launch?min(1.1,power*.2):.75)*(c.webbed>0?TIGHT:1));
      s.emit("impact");s.web.fill(null);this.swung=false;
      if(!launch){this.hit=.7;v[0]=c.v[0]-dir[0]*3;v[2]=c.v[2]-dir[2]*3;break;}
      this.hit=1.15;s.kick=.22;s.burst=0;
      s.ground=false;v[0]=-dir[0]*6;v[1]=8;v[2]=-dir[2]*6;
      break;
    }
  }
}
