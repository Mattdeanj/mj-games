// Index the same surveyed footprints and ground datum City._buildings renders.
const {floor, min, max, hypot, sin, cos} = Math;
const cell = x => floor(x/32), key = (x,z) => x*65536+z;
export const distance = (a,b) => hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function inside(b,x,z) {
  let yes=false;
  for(const e of b.edges) if((e.z>z)!=(e.z+e.dz>z) && x<e.x+e.dx*(z-e.z)/e.dz) yes=!yes;
  return yes;
}
// Use the rig's actual roof height and local up/right axes. Traffic has a
// simplified body and reports its position at the middle of the cabin.
export function roofPoint(c,out,side=0){
  const h=(c.rig?.roof??c.roof??1.55)-(c.cgH??.82);
  const x=side*(c.rig?.w??1.8)*.32,m=c.m;
  out[0]=c.p[0]+(m?m[3]*h+m[0]*x:x);
  out[1]=c.p[1]+(m?m[4]*h+m[1]*x:h);
  out[2]=c.p[2]+(m?m[5]*h+m[2]*x:0);
  return out;
}
export class Sites {
  constructor(world, city) {
    this.world=world; this.grid=new Map(); this.cache=[];
    for(const b of city?.data.buildings||[]) {
      const p=b.p, edges=[]; let area=0, top=-Infinity;
      let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
      for(let i=0;i<p.length;i+=2) {
        const x=p[i]/10,z=p[i+1]/10,dx=p[(i+2)%p.length]/10-x,dz=p[(i+3)%p.length]/10-z,L=hypot(dx,dz);
        if(!L) continue;
        x0=min(x,x0);x1=max(x,x1);z0=min(z,z0);z1=max(z,z1);
        top=max(top,city.Y(x,z)+b.h); area+=x*dz-z*dx;
        edges.push({x,z,dx,dz,L});
      }
      if(!edges.length) continue;
      const block={edges,top,bottom:b.m?top-b.h+b.m:-Infinity};
      edges.forEach((e,i)=>{
        const k=Math.sign(area)/e.L;
        Object.assign(e,{nx:e.dz*k,nz:-e.dx*k,block,next:edges[(i+1)%edges.length],prev:edges[(i+edges.length-1)%edges.length]});
      });
      for(let x=cell(x0);x<=cell(x1);x++) for(let z=cell(z0);z<=cell(z1);z++) this.add(x,z,block);
    }
    // Rendered physical poles and signs. The thinner props are snare posts.
    if(city?.grid)for(const {dot} of city.grid.values())for(let i=0;i<dot.length;i+=4){
      const [x,z,r,top]=dot.slice(i,i+4);
      if(r<.22)this.add(cell(x),cell(z),{point:[x,top-.35,z],post:true});
    }
    const trees=city?.data.trees||[];
    for(let i=0;i<trees.length;i+=2) {
      const x=trees[i]/10,z=trees[i+1]/10;
      this.add(cell(x),cell(z),{point:[x,city.Y(x,z)+4,z]});
    }
  }
  add(x,z,b) {
    const k=key(x,z); if(!this.grid.has(k)) this.grid.set(k,[]);
    this.grid.get(k).push(b);
  }
  local(p) { return this.grid.get(key(cell(p[0]),cell(p[2]))) || EMPTY; }
  refresh(p) {
    const X=cell(p[0]), Z=cell(p[2]), w=this.world;
    if(this.id===key(X,Z) && this.trees===w.trees?.size) return;
    this.id=key(X,Z);this.trees=w.trees?.size;
    const all=new Set();
    for(let i=X-3;i<=X+3;i++) for(let j=Z-3;j<=Z+3;j++)
      for(const b of this.grid.get(key(i,j))||EMPTY) all.add(b);
    if(w.trees && w.near) {
      const n=Math.ceil(100/w.NS);
      for(let i=-n;i<=n;i++) for(let j=-n;j<=n;j++){
        const a=w.trees.get(w.near.get(key(floor(p[0]/w.NS)+32768+i,floor(p[2]/w.NS)+32768+j)));
        if(a) for(let k=0;k<a.length;k+=4) all.add({point:[a[k],a[k+3]-.45,a[k+1]]});
      }
    }
    this.cache=[...all];this.blocks=this.cache.filter(b=>b.edges);
  }
  // First intersection of a finite segment with walls, roof planes and terrain.
  ray(p,q) {
    const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];
    let t=1,face=null;
    for(const b of this.blocks||EMPTY) {
      if(min(p[1],q[1])>b.top || max(p[1],q[1])<b.bottom) continue;
      const roof=(b.top-p[1])/dy;
      if(roof>0 && roof<t && inside(b,p[0]+dx*roof,p[2]+dz*roof)) {t=roof;face=null;}
      for(const e of b.edges) {
        const d=dx*e.dz-dz*e.dx;
        if(!d) continue;
        const x=e.x-p[0],z=e.z-p[2],u=(x*e.dz-z*e.dx)/d;
        if(u<=0 || u>=t) continue;
        const v=(x*dz-z*dx)/d,y=p[1]+dy*u;
        if(v>=0 && v<=1 && y<=b.top && y>=b.bottom) { t=u; face=e; }
      }
    }
    const steps=Math.ceil(hypot(dx,dy,dz)/1.25);
    for(let i=1;i<=steps && i/steps<t;i++) {
      const f=i/steps;
      if(p[1]+dy*f<=this.world.height(p[0]+dx*f,p[2]+dz*f)){
        let lo=(i-1)/steps,hi=f;
        for(let j=0;j<8;j++){const r=(lo+hi)/2;if(p[1]+dy*r<this.world.height(p[0]+dx*r,p[2]+dz*r))hi=r;else lo=r;}
        t=hi;face=null;break;
      }
    }
    return {t,face,point:[p[0]+dx*t,p[1]+dy*t,p[2]+dz*t]};
  }
  pick(p,v,u,side,other,targets=[]) {
    this.refresh(p);
    const aim=u.aim?.[side],a=aim?.yaw??u.yaw, pitch=aim?.pitch??u.pitch??.25;
    const fx=sin(a),fz=-cos(a), hand=side?1:-1, choices=[];
    const offer=(point,obj,mode,car)=>{
      if(other && (other.obj===obj || distance(point,other.point)<4))return;
      const x=point[0]-p[0],z=point[2]-p[2],y=point[1]-p[1],r=hypot(x,z),d=hypot(r,y);
      if(d<2 || d>90 || r<.5)return;
      const ahead=(x*fx+z*fz)/r, lateral=(z*fx-x*fz)/r*hand;
      const error=Math.abs(Math.atan2(y,r)-pitch);
      if(ahead<(aim?.87:.23) || (car && ahead<.88) || (other && lateral<.06))return;
      const momentum=(v[0]*x+v[2]*z)/r;
      const clearance=aim||car?0:min(1.65,y*.094)-max(0,Math.abs(momentum)*.55-r)*.1;
      const score=clearance+ahead*3-error*(aim?5:1.4)+lateral*(car?0:aim?.1:1.25)+min(.5,y/44)-Math.abs(d-31)*.019+momentum*.009+(car?(u.strike?6:3.15)-.035*d-2*Math.abs(lateral):0);
      choices.push({point,obj,mode,car,score});
    };
    if(aim?.car && !other && targets.includes(aim.car) && !(aim.car.m?.[4]<.65)){
      const point=roofPoint(aim.car,[]);
      if(distance(p,point)<90 && this.ray(p,point).t>.996)
        return {point,obj:aim.car,mode:"board",car:aim.car};
    }
    if(aim?.hit?.face && !u.strike){
      const {point,face}=aim.hit;
      if(distance(p,point)<90 && distance(p,point)>1 && other?.obj!==face.block && this.ray(p,point).t>.996)
        return {point,obj:face.block,mode:point[1]>face.block.top-1?"zip":point[1]>p[1]+6?"swing":"pull"};
    }
    for(const c of targets) {
      if(c.rig?.slinger || c.m && c.m[4]<.65)continue;
      offer(roofPoint(c,[]),c,"board",c);
    }
    if(!u.strike) {
      for(const b of this.cache) {
        if(b.post)continue;
        if(b.point) {offer(b.point,b,"swing");continue;}
        for(const e of b.edges) {
          const x=p[0]-e.x,z=p[2]-e.z,dist=x*e.nx+z*e.nz;
          if(dist<.25 || dist>90) continue;
          const along=(x*e.dx+z*e.dz+min(48,28+hypot(v[0],v[2])*.42)*(fx*e.dx+fz*e.dz))/(e.L*e.L);
          const k=max(.02,min(.98,along)),X=e.x+e.dx*k,Z=e.z+e.dz*k;
          const r=hypot(X-p[0],Z-p[2]), frontal=-(fx*e.nx+fz*e.nz)>.87;
          const h=min(b.top-.15,p[1]+(frontal && pitch<.12?2:max(9,r*.72)));
          if(h>b.bottom && h>p[1]-3)offer([X,h,Z],b,frontal?(h>=b.top-.25?"zip":"pull"):"swing");
        }
      }
      if(aim || !choices.length || pitch<.12) {
        const ray=this.ray(p,[p[0]+fx*86,p[1]+Math.tan(pitch)*86,p[2]+fz*86]);
        if(ray.t<1 && (ray.face || ray.point[1]>p[1]+1)) offer(ray.point,ray.face?.block||ray,"pull");
      }
    }
    choices.sort((a,b)=>b.score-a.score);
    for(const c of choices.slice(0,12)) if(this.ray(p,c.point).t>.996)return c;
  }
}
const EMPTY=[];
