import * as T from "../vendor/three.module.min.js";
const {min,max,sin,cos,hypot}=Math;
const SOUND={attach:[2600,380,.12],snap:[1700,110,.09],grip:[450,130,.09],jump:[150,640,.18],
  land:[185,46,.23],impact:[240,36,.29],bind:[900,1400,.1],burst:[1200,55,.45],launch:[105,1650,.33],
  cannon:[970,180,.22],bomb:[420,90,.25],step:[165,72,.085],wind:[550,360,.26],stretch:[240,420,.15],open:[260,2100,.34],fold:[1500,210,.24],hot:[700,70,.45]};
function play(sound,type,level) {
  const c=sound.card;if(!sound.on||!c||!sound.gate||sound.away)return;
  const [start,end,dur]=SOUND[type],t=c.currentTime;
  const gain=c.createGain(),filter=c.createBiquadFilter(),noise=c.createBufferSource();
  if(!sound.slingNoise){
    const buf=sound.slingNoise=c.createBuffer(1,c.sampleRate*.55,c.sampleRate),a=buf.getChannelData(0);
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  }
  noise.buffer=sound.slingNoise;
  filter.type="bandpass";filter.frequency.setValueAtTime(start,t);filter.frequency.exponentialRampToValueAtTime(end,t+dur);
  filter.Q.value=type==="stretch"?8:.8;
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(sound.vol*level*.85,t+(type==="wind"?.11:.006));
  gain.gain.exponentialRampToValueAtTime(.0001,t+dur);
  noise.connect(filter).connect(gain).connect(sound.gate);noise.start(t);noise.stop(t+dur);
  if(["land","impact","launch","burst","stretch"].includes(type)){
    const tone=c.createOscillator();tone.frequency.setValueAtTime(start*.55,t);
    tone.frequency.exponentialRampToValueAtTime(max(35,end*.36),t+dur);tone.connect(gain);tone.start(t);tone.stop(t+dur);
  }
}
export function feedback(g,playState){
  const s=g.veh.tracks,t=g.veh.time,P=g.input.pads;
  for(const e of s.events){
    play(g.sound,e.type,e.power);P?.pulse(e.power,e.type==="impact"?170:70);
    if(e.type==="burst"&&playState.combat?.puff){
      // White scraps of web flung out, a ring of dust on the ground, and a jolt.
      const [x,y,z]=playState.combat.puff,R=Math.random;playState.combat.puff=null;
      for(let i=0;i<46;i++){const b=R()*6.283,k=5+R()*13;g.parts?.emit(x,y+.3,z,cos(b)*k,2+R()*7,sin(b)*k,.93,.96,.97,.95,.07+R()*.12,.6+R()*.5,7,.3);}
      for(let i=0;i<30;i++){const b=i*.2094;g.parts?.emit(x,y,z,cos(b)*11,.8+R(),sin(b)*11,.74,.72,.68,.5,.34,.9,.2,2.4);}
      if(!playState.reduced)playState.recoil=.1;
    }
    if(e.type==="impact"&&s.ride){
      // A fist through a roof: sparks off the metal, a ring of dust, and the view jumps with it.
      const a=s.yaw,x=g.veh.p[0]+sin(a)*.36,y=g.veh.p[1]-g.veh.cgH+.05,z=g.veh.p[2]-cos(a)*.36,V=g.veh.v,R=Math.random;
      for(let i=0;i<22;i++){const b=R()*6.283,k=2+R()*5;g.parts?.emit(x,y,z,V[0]+cos(b)*k,V[1]+1.5+R()*4,V[2]+sin(b)*k,1,.72+R()*.2,.32,1,.035+R()*.03,.25+R()*.3,9.8,0);}
      for(let i=0;i<14;i++){const b=i*.449;g.parts?.emit(x,y,z,V[0]+cos(b)*3.4,V[1]+.5,V[2]+sin(b)*3.4,.74,.72,.7,.45,.16,.34,.2,2.2);}
      if(!playState.reduced)playState.recoil=.07;
    }else if(e.type==="land"||e.type==="impact"){
      const [x,y,z]=g.veh.p;
      for(let i=0;i<10;i++)g.parts?.emit(x,y-.73,z,cos(i*2.4)*2,1+i*.17,sin(i*2.4)*2,.68,.54,.38,.4,.32,.56,.14,1.5);
    }
  }
  s.events.length=0;
  const foot=Math.floor(s.phase/Math.PI);
  if(playState.foot!==foot&&(s.wall||s.ground))play(g.sound,s.wall?"grip":"step",.32);
  playState.foot=foot;
  if(!(t<playState.soundAt)){
    playState.soundAt=t+.16;
    if(g.veh.speed>15)play(g.sound,"wind",min(.4,g.veh.speed*.008));
    const strain=max(s.charge,...s.web.map(w=>w?.tension||0));
    if(strain>.1){play(g.sound,"stretch",strain*.16);P?.pulse(strain*.47,95);}
  }
}
// One dynamic draw for the wrist fibres, end splashes and the bomb net. World space.
export class Filaments {
  constructor(scene,low) {
    this.low=low;
    const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(24576),3);
    geo.setAttribute("position",pos.setUsage(T.DynamicDrawUsage));geo.setDrawRange(0,0);
    this.lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xceffff,transparent:true,opacity:.89,depthWrite:false}));
    this.lines.frustumCulled=false;scene.add(this.lines);this.pos=pos;
    this.wrist=new T.Vector3();this.last=[null,null];this.retract=[null,null];
  }
  segment(x,y,z,X,Y,Z){
    this.pos.setXYZ(this.n++,x,y,z);this.pos.setXYZ(this.n++,X,Y,Z);
  }
  rope(p,q,sag,k=1){
    const n=this.low?8:18;
    for(let j=0;j<(this.low?1:3);j++){
      let [x,y,z]=p;
      for(let i=1;i<=n;i++){
        const f=i/n,t=f*k,r=j*.009*sin(3.14159*f),a=i*1.7+j;
        const X=p[0]+(q[0]-p[0])*t+r*cos(a),Y=p[1]+(q[1]-p[1])*t-4*f*(1-f)*sag+r*sin(a),Z=p[2]+(q[2]-p[2])*t+r*sin(a);
        this.segment(x,y,z,X,Y,Z);x=X;y=Y;z=Z;
      }
    }
    if(k===1)for(let j=0;j<8;j++)this.segment(...q,q[0]+.14*cos(j*2.4),q[1]+.14*sin(j*2.4),q[2]+.11*cos(j*3.4));
  }
  draw(model,s,combat){
    this.n=0;const t=s.veh.time;
    for(let i=0;model && i<2;i++){
      const hand=model.hands[i].getWorldPosition(this.wrist).toArray(),w=s.web[i]||s.haul&&{point:s.haul.p,len:0};
      if(w){
        const q=w.point,d=hypot(hand[0]-q[0],hand[1]-q[1],hand[2]-q[2]);
        this.rope(hand,q,s.charge?0:min(2,max(0,(w.len||d)-d-.5)*.32),min(1,(w.age??1)*17));
        this.last[i]=[...q];this.retract[i]=null;
      }else{
        if(this.last[i]){this.retract[i]={q:this.last[i],end:t+.095};this.last[i]=null;}
        const r=this.retract[i];if(r?.end>t)this.rope(hand,r.q,.13,(r.end-t)/.095);
      }
    }
    if(combat){
      for(const l of combat.lines)this.rope(l.car.p,l.to.p||l.to,max(0,.38-l.load));
      if(combat.lock)this.rope(model.hands[1].getWorldPosition(this.wrist).toArray(),combat.lock.p,.2);
      const effect=combat.ball||combat.flash;
      if(effect?.life>0){
        const [x,y,z]=effect.p,r=combat.ball?.21:10*(1-effect.life/.44);
        for(let i=0;i<20;i++){
          const a=i*Math.PI/10,b=a+Math.PI/10;
          this.segment(x,y,z,x+r*cos(a),y+r*.24*sin(3*a),z+r*sin(a));
          for(let j=1;j<=4;j++){
            const d=r*j/4;this.segment(x+d*cos(a),y+d*.24*sin(3*a),z+d*sin(a),x+d*cos(b),y+d*.24*sin(3*b),z+d*sin(b));
          }
        }
      }
    }
    this.pos.needsUpdate=!!this.n;this.lines.geometry.setDrawRange(0,this.n);
  }
  dispose(){this.lines.removeFromParent();this.lines.geometry.dispose();this.lines.material.dispose();}
}
// The webs over whatever is tied up (js/webbed.js), on every screen it is seen on: bands across the roof and down to the ground on both sides,
// two along it, and a few threads from one to the next. Flat tapes, wide enough to see from a car. Made again each frame for as long as they hold.
const CALM=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches,MOST=9000;
export class Ties {
  constructor(scene){
    const geo=new T.BufferGeometry(),pos=this.pos=new T.BufferAttribute(new Float32Array(MOST*3),3);
    geo.setAttribute("position",pos.setUsage(T.DynamicDrawUsage));
    this.mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xe6eef0,transparent:true,opacity:.93,side:T.DoubleSide,depthWrite:false}));
    this.mesh.frustumCulled=false;scene.add(this.mesh);this.age=new WeakMap();
  }
  tape(a,b,w){
    if(this.n>MOST-12)return;
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=hypot(x,z)||1,P=this.pos,sx=-z/l*w,sz=x/l*w,d=hypot(x,y,z)||1;
    const flat=(u,v,q)=>{for(const [e,k] of [[a,1],[a,-1],[b,1],[b,1],[a,-1],[b,-1]])P.setXYZ(this.n++,e[0]+u*k,e[1]+v*k,e[2]+q*k);};
    flat(sx,0,sz);flat(-x*y/d/l*w,l/d*w,-z*y/d/l*w);      // (one lying flat and one on edge, so it has a width from anywhere)
  }
  draw(dt,cars,ground){
    this.n=0;
    for(const c of cars){
      if(!(c.webbed>0)||c.p[1]<-900)continue;
      if(c.webCopy&&(c.webbed-=dt)<=0)continue;
      const age=(this.age.get(c)||0)+dt;this.age.set(c,age);
      const q=c.traffic,m=c.m||(q?[-q.tz,0,q.tx,0,1,0,-q.tx,0,-q.tz]:[1,0,0,0,1,0,0,0,1]),W=(c.rig?.w||1.9)/2+.04,L=c.L/2,top=(c.rig?.roof||c.roof||1.6)-(c.cgH||.82)+.04,mid=top*.25;
      const k=min(1,age*9),going=c.webbed<1.1&&!CALM?(1.1-c.webbed)*.09:0,wide=.024+min(.045,c.L*.0055);
      const at=(x,y,z)=>{const j=going*sin(age*50+x*9+z*7);return [c.p[0]+m[0]*x+m[3]*y+m[6]*z+j,c.p[1]+m[1]*x+m[4]*y+m[7]*z+j*.5,c.p[2]+m[2]*x+m[5]*y+m[8]*z];};
      const down=(x,z)=>{const e=at(x,0,z);e[1]=ground(e[0],e[2])+.03;return e;};
      const run=(pts,w=1)=>{for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];this.tape(a,k<1?a.map((v,j)=>v+(b[j]-v)*k):b,wide*w);}};
      const rows=[];
      for(let i=0;i<5;i++){
        const z=(-.82+i*.41)*L,s=(i%2?1:-1)*.3,h=Math.abs(i-2)===2?top*.45:top;      // (lower over the nose and the tail)
        const a=at(-W,mid,z-s),b=at(-W*.72,h,z-s*.5),d=at(W*.72,h,z+s*.5),e=at(W,mid,z+s);rows.push([a,b,d,e]);
        run([down(-W-1.25,z-s*2.6),a,b,d,e,down(W+1.25,z+s*2.6)]);
        run([down(-W-.7,z+s*2),a],.6);run([e,down(W+.7,z-s*2)],.6);
      }
      for(let i=1;i<5;i++)for(let j=0;j<4;j++){run([rows[i-1][j],rows[i][j]],.55);if(j<3)run([rows[i-1][j+i%2],rows[i][j+1-i%2]],.4);}
      for(const s of [-1,1]){run([rows[s<0?0:4][1],at(0,mid*.6,s*(L+.05)),down(s*.5,s*(L+1.4))],.9);run([rows[s<0?0:4][2],at(0,mid*.6,s*(L+.05)),down(-s*.6,s*(L+1.3))],.9);}
    }
    this.pos.needsUpdate=!!this.n;this.mesh.visible=!!this.n;this.mesh.geometry.setDrawRange(0,this.n);
  }
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
