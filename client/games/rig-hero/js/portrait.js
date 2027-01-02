// Parametric heads shared by the rider baker and the flight suit. Features are
// measured on the curved cheek surface so they wrap around in profile too.
import { Color, Vector3 } from "../vendor/three.module.min.js";
const {sqrt, sin, cos, PI, abs, exp, max, min} = Math;
const clamp = x => max(0,min(1,x)), sq = x=>x*x;
const smooth = x => {x=clamp(x); return x*x*(3-2*x);};
const tone = c=>new Color(c);
export function portrait(id, low=false) {
  const rap=id==="princess", buzz=id==="meridian", woody=!buzz&&!rap;
  const P=[],N=[],C=[],I=[], center=buzz?[0,1.772,-.061]:[0,2.295,-.065];
  const dims=buzz?[.137,.158,.11]:woody?[.076,.115,.091]:[.084,.101,.096];
  const world=([x,y,z])=>new Vector3(...[x,y,z].map((a,i)=>a*dims[i]+center[i]));
  // Surface normals from the undegraded surface, independent of the LOD.
  function patch(nx,ny,point,paint,rough=.55) {
    const base=P.length/3,h=.0003,at=(u,v)=>world(point(clamp(u),clamp(v)));
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const u=i/nx,v=j/ny,p=at(u,v);
      const normal=at(u,v+h).sub(at(u,v-h)).cross(at(u+h,v).sub(at(u-h,v))).normalize();
      const c=typeof paint==="function"?paint(u,v):tone(paint);
      P.push(...p.toArray());N.push(...normal.toArray());C.push(c.r,c.g,c.b,rough);
      if(i&&j){const a=base+j*(nx+1)+i;I.push(a-nx-2,a-1,a,a,a-nx-1,a-nx-2);}
    }
  }
  const skin=tone(rap?0xffaf87:woody?0xffb37d:0xffbf8d),cheek=tone(rap?0xeb6352:0xe8754c);
  const gaussian=(x,y,w,h)=>exp(-sq(x/w)-sq(y/h));
  const eyeY=buzz?.244:woody?.013:.045, eyeX=rap?.445:.408;
  const width=y=>sqrt(max(.0002,1-y*y))**(buzz?.51:woody?.55:.95)*(rap?1-.29*smooth((-y-.22)/.82):woody?.9+.07*y:.965+.046*cos(5*y+2));
  const depth=y=>sqrt(max(.0002,1-y*y))**(buzz?.54:.83);
  const ridge=(x,y)=>{
    const a=abs(x);
    return .087*gaussian(a-.49,y+.17,.29,.22)
      -.067*gaussian(a-eyeX,y-eyeY,.29,.19)
      +.085*gaussian(a-.4,y-eyeY-.235,.37,.12)
      +.067*gaussian(x,y+.41,.36,.14)
      +(buzz?.22:.1)*gaussian(x,y+.71,.5,.21)
      +(woody?.29:buzz?.245:.189)*gaussian(x,y+(buzz?.002:.188),.139,.126)
      +.104*gaussian(x,y+.01,.103,.24)
      +.063*gaussian(a-.11,y+(buzz?.04:.222),.078,.055);
  };
  const surface=(y,c,x)=>-.08+.16*y-(depth(y)*c+ridge(x,y)*max(0,c)**2);
  const front=(x,y,lift=0)=>[x,y,surface(y,sqrt(max(.001,1-sq(x/width(y)))),x)-lift];
  const face=(u,v)=>{const a=2*PI*(u-.5),y=v*2-1,x=width(y)*sin(a);return [x,y,surface(y,cos(a),x)];};
  patch(low?28:56,low?19:40,face,(u,v)=>{
    const [x,y]=face(u,v),a=abs(x);
    const blush=(rap?.58:.36)*gaussian(a-.57,y+.21,.28,.21)+.29*gaussian(x,y+.2,.13,.1);
    const shadow=.34*gaussian(a-eyeX,y-eyeY-.04,.34,.24)+.28*gaussian(x,y+(buzz?.08:.27),.17,.046);
    return skin.clone().lerp(cheek,blush).multiplyScalar(.76+.24*smooth(v*5)-shadow);
  });
  const ew=rap?.287:woody?.274:.255,eh=rap?.15:woody?.139:.144;
  const ink=rap?0x431713:0x482117;
  for(const s of [-1,1]){
    if(!buzz)patch(12,7,(u,v)=>{
      const a=2*PI*u,b=PI*(v-.5);
      return [s*(woody?.87:.937)+.117*sin(a)*cos(b),-.087+.18*sin(b),-.12-.124*cos(a)*cos(b)];
    },(u,v)=>skin.clone().lerp(cheek,.45*sin(v*PI)**4));
    const eye=(u,v)=>{
      const a=u*2-1, b=v*2-1, edge=sqrt(max(.001,1-a*a));
      const x=s*eyeX+ew*a,y=eyeY+eh*edge*b+(rap?.028:.008)*s*a;
      return front(x,y,.03+.083*edge*(1-b*b));
    };
    patch(low?10:20,low?5:10,eye,(u,v)=>tone(0xfffaf1).multiplyScalar(.99-.29*v**5-.13*abs(u*2-1)),.32);
    // The coloured iris, pupil, limbal ring and two catchlights lie on the cornea.
    const iris=rap?0x7f993e:buzz?0x2c87b1:0x884425;
    const irisPoint=(a,b,h)=>eye(.5-.052*s+a*eh/ew*(woody?.682:.522),.51+b*.468).map((v,k)=>k===2?v-h:v);
    const rings=[0,.51,.55,.61,.86,.94,1];
    patch(low?10:18,6,(u,v)=>{
      const k=Math.min(5,Math.floor(v*6)),r=rings[k]+(rings[k+1]-rings[k])*(v*6-k),a=u*PI*2;
      return irisPoint(sin(a)*r,cos(a)*r,.017);
    },(u,v)=>v<.4?tone(0x160e10):v>.79?tone(0x311d19):tone(iris).multiplyScalar(.82-.43*cos(u*2*PI)),.22);
    for(const [x,y,r] of [[.27,.4,.19],[-.28,-.32,.065]]){
      patch(8,1,(u,v)=>irisPoint(x+sin(2*PI*u)*v*r,y+cos(2*PI*u)*v*r,.032),0xffffff,.28);
    }
    patch(16,2,(u,v)=>{
      const [x,y]=eye(u,1);return front(x,y+v*(rap?.041:.024)*sin(PI*u)**.5,.046);
    },ink);
    if(rap&&!low)for(let j=0;j<4;j++)patch(3,1,(u,v)=>{
      const [x,y]=eye(.5+s*(.29+.05*j+.038*(s>0?u:1-u)),1);
      return front(x+s*.075*v,y+.022+.065*v*(1-u),.048);
    },ink);
    patch(low?9:18,2,(u,v)=>{
      const t=s>0?u:1-u,x=s*(.126+.612*t);
      const y=eyeY+(buzz?.116+.173*t:.248+.048*t)+.062*sin(PI*t)-(buzz?.04:.079)*t**4;
      return front(x,y+(v-.5)*(buzz?.13:woody?.084:.06)*(.5+.5*sin(PI*t)**.5),.033+.011*sin(PI*v));
    },buzz?0x301c17:woody?0x532319:0x9a502b);
    patch(8,2,(u,v)=>front(s*.106+(u-.5)*.069,(buzz?-.042:-.235)+.018*(v-.5)+.012*sq(2*u-1),.024),0x9b4c35);
  }
  const mouth=rap?.31:woody?.355:.439;
  const smile=(u,v)=>{
    const a=u*2-1,f=1-a*a;
    return [a*mouth,(buzz?-.237:woody?-.519:-.468)+.078*a*a+(buzz?.043:.012)*a+(v-.5)*f*(rap?.056:.104)];
  };
  patch(22,4,(u,v)=>front(...smile(u,v),.022),0x632421);
  if(!rap)patch(20,2,(u,v)=>front(...smile(.065+.87*u,.4+.5*v),.033),0xfff6df,.34);
  for(const top of [0,1])patch(20,3,(u,v)=>{
    const [x,y]=smile(u,top);
    return front(x,y+(top?v:v-1)*(rap?.047:.025)*sin(PI*u),.027+.016*sin(PI*v));
  },rap?(top?0xbd4850:0xf47573):0xc57455);
  if(buzz)patch(26,1,(u,v)=>front((.059*u+.01*v)*sin(u*10),-.655+(.05*u+.009*v)*cos(10*u),.017),0xa65c38);
  // A continuous hairline or the seam of the purple cowl.
  patch(low?24:48,low?6:12,(u,v)=>{
    const a=(u-.5)*2*PI,side=smooth((abs(a)-.89)/.68);
    const line=(buzz?.66:woody?.61:.638)+.045*sin(a*4)-side*(buzz?1.65:woody?1.08:1.48);
    const y=line+(.9999-line)*v,x=width(y)*sin(a);
    return [x*1.064,y+.067*v,surface(y,cos(a),x)-.055*cos(a)];
  },(u,v)=>tone(buzz?0x572394:rap?0xe8ac4b:0x5b2718).multiplyScalar(.8+.2*v+.085*cos(48*PI*u)));
  return {P,N,I,C};
}
