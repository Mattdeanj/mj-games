import {roofOf} from "./roofs.js";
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
    this.ledges=new Map();
    for(const b of city?.data.buildings||[]) {
      if(city.down?.has(b))continue;      // (it has come down: js/ruin.js)
      const roof=roofOf(b,city.Y,city.data.buildings),flat=roof.kind==="flat";
      // top: where the walls end. peak: the highest point. deck: what the feet stand on.
      this.solid(roof.X,roof.Z,{top:roof.eave,peak:roof.top,bottom:b.m?roof.top-b.h+b.m:-Infinity,
        b,deck:roof.at,parapet:flat && roof.deck<roof.top?roof.deck:null,flat});
    }
    // Plant rooms on the roofs, and garden walls.
    for(const b of city?.boxes||[])if(!city.down?.has(b.b))
      this.solid([0,2,4,6].map(i=>b.p[i]),[1,3,5,7].map(i=>b.p[i]),{b:b.b,top:b.top,peak:b.top,bottom:b.bottom-.1,deck:()=>b.top,parapet:null,flat:true});
    for(const w of city?.data.walls||[])for(let i=0;i+3<w.p.length;i+=2){
      const [ax,az,bx,bz]=w.p.slice(i,i+4).map(v=>v/10),L=hypot(bx-ax,bz-az);
      if(L<.2)continue;
      const nx=(az-bz)/L*.25,nz=(bx-ax)/L*.25,top=max(city.Y(ax,az),city.Y(bx,bz))+w.h;
      this.solid([ax+nx,bx+nx,bx-nx,ax-nx],[az+nz,bz+nz,bz-nz,az-nz],{top,peak:top,bottom:-Infinity,deck:()=>top,parapet:null,flat:true});
    }
    for(const l of city?.detail?.ledges||[]){
      const k=key(cell(l[0]),cell(l[1]));
      if(!this.ledges.has(k))this.ledges.set(k,[]);
      this.ledges.get(k).push(l);
    }
    // Rendered physical poles and signs. The thinner props are snare posts.
    // (.14 is a street lamp, whose globe stands a little above its listed top)
    if(city?.grid)for(const {dot} of city.grid.values())for(let i=0;i<dot.length;i+=4){
      const [x,z,r,top]=dot.slice(i,i+4);
      if(r<.22)this.add(cell(x),cell(z),{point:[x,top-.35+(r===.14?.17:0),z],post:true});
    }
    const trees=city?.data.trees||[];
    for(let i=0;i<trees.length;i+=2) {
      const x=trees[i]/10,z=trees[i+1]/10;
      this.add(cell(x),cell(z),{point:[x,city.Y(x,z)+4,z]});
    }
  }
  // What stands still in a demolition arena (js/derby-arenas.js): he climbs it, stands on it and hangs a web from it. (The rams move and the
  // pillars fall: those only push him.)
  arena(yard) {
    for(const s of yard?.solids||[]) {
      if(!s.on || s.ram || s.kind==="pillar")continue;
      const top=yard.y0+s.h,at=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[s.x+s.c*s.hw*i-s.s*s.hl*j,s.z+s.s*s.hw*i+s.c*s.hl*j]);
      this.solid(at.map(q=>q[0]),at.map(q=>q[1]),{top,peak:top,bottom:-Infinity,deck:()=>top,parapet:null,flat:true});
    }
    return this;
  }
  // A building or a garden wall has come down (js/ruin.js): nothing of it is left to hold.
  raze(o) {
    const mine=b=>b.edges && (o.b?b.b===o.b:!b.b && o.walls.some(w=>Math.abs(b.x0-min(w.ax,w.bx))<.6 && Math.abs(b.x1-max(w.ax,w.bx))<.6 && Math.abs(b.z0-min(w.az,w.bz))<.6 && Math.abs(b.z1-max(w.az,w.bz))<.6));
    const x0=o.x0??min(o.ax,o.bx)-1,x1=o.x1??max(o.ax,o.bx)+1,z0=o.z0??min(o.az,o.bz)-1,z1=o.z1??max(o.az,o.bz)+1;
    for(let x=cell(x0);x<=cell(x1);x++)for(let z=cell(z0);z<=cell(z1);z++){const k=key(x,z),l=this.grid.get(k);if(l)this.grid.set(k,l.filter(b=>!mine(b)));}
    this.id=null;
  }
  // A post or a tree is gone.
  unpost(x,z) {
    for(const [k,l] of this.grid)if(l.some(b=>b.point && Math.abs(b.point[0]-x)<.1 && Math.abs(b.point[2]-z)<.1))this.grid.set(k,l.filter(b=>!(b.point && Math.abs(b.point[0]-x)<.1 && Math.abs(b.point[2]-z)<.1)));
    this.id=null;
  }
  // One upright block: its outline, and the outside of each of its walls.
  solid(X,Z,block) {
    const n=X.length,edges=block.edges=[];let area=0,x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(let i=0;i<n;i++){
      const j=(i+1)%n,x=X[i],z=Z[i],dx=X[j]-x,dz=Z[j]-z,L=hypot(dx,dz);
      if(!L)continue;
      x0=min(x,x0);x1=max(x,x1);z0=min(z,z0);z1=max(z,z1);
      area+=x*dz-z*dx;edges.push({x,z,dx,dz,L});
    }
    if(!edges.length)return;
    Object.assign(block,{x0,z0,x1,z1});
    edges.forEach((e,i)=>{
      const k=Math.sign(area)/e.L;
      Object.assign(e,{nx:e.dz*k,nz:-e.dx*k,block,next:edges[(i+1)%edges.length],prev:edges[(i+edges.length-1)%edges.length]});
    });
    for(let x=cell(x0);x<=cell(x1);x++)for(let z=cell(z0);z<=cell(z1);z++)this.add(x,z,block);
  }
  // Where the wall ends over the point k along an edge: a gable end climbs to the ridge.
  rim(e,k) {
    const b=e.block;
    return b.flat?b.top:max(b.top,b.deck(e.x+e.dx*k-e.nx*.05,e.z+e.dz*k-e.nz*.05));
  }
  // The block that fills the point (x,z) anywhere between lo and hi.
  filled(x,z,lo,hi,not) {
    for(const b of this.blocks||EMPTY)
      if(b!==not && x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1 && b.bottom<hi && b.peak>lo && inside(b,x,z) && b.deck(x,z)>lo)return b;
  }
  // The highest roof under (x,z), or y where there is none.
  floorAt(x,z,y) {
    let best=-Infinity;
    for(const b of this.blocks||EMPTY)if(x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1 && inside(b,x,z)){const d=b.deck(x,z);if(d<y+1.5)best=max(best,d);}
    return best>-Infinity?best:y;
  }
  // The highest roof no higher than y under (x,z).
  under(x,z,y) {
    let best=-Infinity;
    for(const b of this.blocks||EMPTY)if(x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1 && inside(b,x,z)){const d=b.deck(x,z);if(d<=y)best=max(best,d);}
    return best;
  }
  // How far a climber must lean out at this height to clear a balcony or an awning.
  out(x,z,e,y) {
    let far=0;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const l of this.ledges.get(key(cell(x)+i,cell(z)+j))||EMPTY){
      if(l[2]*e.nx+l[3]*e.nz<.98 || y+.95<l[6] || y-1.05>l[7])continue;
      const dx=x-l[0],dz=z-l[1],d=dx*e.nx+dz*e.nz;
      if(d>-.2 && d<2 && Math.abs(dx*e.nz-dz*e.nx)<l[4]+.4)far=max(far,l[5]);
    }
    return far;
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
      if(min(p[1],q[1])>b.peak || max(p[1],q[1])<b.bottom) continue;
      if(max(p[0],q[0])<b.x0 || min(p[0],q[0])>b.x1 || max(p[2],q[2])<b.z0 || min(p[2],q[2])>b.z1) continue;
      if(b.flat) {
        const roof=((b.parapet??b.top)-p[1])/dy;
        if(roof>0 && roof<t && inside(b,p[0]+dx*roof,p[2]+dz*roof)) {t=roof;face=null;}
      } else {
        // A pitched roof: walk the part of the ray between its eaves and its ridge.
        let a=0,z=t;
        if(dy){const u=(b.top-.05-p[1])/dy,v=(b.peak+.01-p[1])/dy;a=max(0,min(u,v));z=min(t,max(u,v));}
        const n=Math.min(90,Math.ceil((z-a)*hypot(dx,dy,dz)/.4));
        for(let i=1;i<=n;i++){
          const f=a+(z-a)*i/n,X=p[0]+dx*f,Z=p[2]+dz*f;
          if(inside(b,X,Z) && p[1]+dy*f<b.deck(X,Z)){if(f<t){t=f;face=null;}break;}
        }
      }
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
      if(d<2 || d>90 || r<.5 || !aim && !car && y<-1)return;
      const ahead=(x*fx+z*fz)/r, lateral=(z*fx-x*fz)/r*hand;
      const error=Math.abs(Math.atan2(y,r)-pitch);
      if(ahead<(aim?.87:.23) || (car && ahead<.88) || (other && lateral<.06))return;
      const momentum=(v[0]*x+v[2]*z)/r;
      const clearance=aim||car?0:min(1.65,y*.094)-max(0,Math.abs(momentum)*.55-r)*.1;
      const score=clearance+ahead*3-error*(aim?5:1.4)+lateral*(car?0:aim?.1:lateral<0?4:1.25)+min(.5,y/44)-Math.abs(d-29)*.019+momentum*.009
        // To swing, something well overhead: a web tied level with him cannot hold him up, and a wall ahead only stops him.
        -(aim||car?0:max(0,7-y)*.22+(mode==="pull"?1.2:0))+(car?(u.strike?6:3.15)-.035*d-2*Math.abs(lateral):0);
      choices.push({point,obj,mode,car,score});
    };
    if(aim?.car && !other && targets.includes(aim.car) && !(aim.car.m?.[4]<.65)){
      const point=roofPoint(aim.car,[]);
      if(distance(p,point)<90 && this.ray(p,point).t>.996)
        return {point,obj:aim.car,mode:"board",car:aim.car};
    }
    // A tap on a pole: up to the top of it.
    if(aim && !aim.car && !u.strike && !other){
      let near=.055,pole;const c=cos(aim.pitch),ax=sin(aim.yaw)*c,ay=sin(aim.pitch),az=-cos(aim.yaw)*c;
      for(const b of this.cache){
        if(!b.post)continue;
        const x=b.point[0]-p[0],y=b.point[1]+.3-p[1],z=b.point[2]-p[2],d=hypot(x,y,z);
        if(d<3 || d>60)continue;
        const miss=hypot(x/d-ax,y/d-ay,z/d-az);
        if(miss<near && this.ray(p,[b.point[0],b.point[1]+.3,b.point[2]]).t>.99){near=miss;pole=b;}
      }
      if(pole)return {point:[pole.point[0],pole.point[1]+.3,pole.point[2]],obj:pole,mode:"zip"};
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
          const along=(x*e.dx+z*e.dz+min(28,10+hypot(v[0],v[2])*.55)*(fx*e.dx+fz*e.dz))/(e.L*e.L);
          const k=max(.02,min(.98,along)),X=e.x+e.dx*k,Z=e.z+e.dz*k;
          const r=hypot(X-p[0],Z-p[2]), frontal=-(fx*e.nx+fz*e.nz)>.87;
          const h=min(b.top-.15,p[1]+(frontal && pitch<.12?2:max(10,r*.84)));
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
