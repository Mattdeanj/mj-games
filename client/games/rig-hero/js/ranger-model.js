// Meridian, the space ranger, built in code. An original: a marigold suit, charcoal shell, a faceted helmet whose gold visor hides the face,
// a twin-bell pack, and two pairs of long dragonfly wings that lie flat down his back until he flies. Keep him our own: nothing here
// may drift toward a film's or a toy's ranger (no white, green and purple suit, no clear dome, no striped delta wings, no catchphrase).
// Everything is set down where it is on a man standing still, and hangs on one skeleton; five materials, so five draws.
import * as T from "../vendor/three.module.min.js";
import {cycleLength} from "./sling.js";
import {BOOST} from "./ranger.js";
const {sin,cos,min,max,PI,abs,hypot,atan2}=Math;
const SUIT=0xe79a1c,SEAM=0xb36a0c,SHELL=0x2b3038,DARK=0x14171c,STEEL=0x7d8794,GLOW=0x3df0e0;
const V=T.Vector3,down=new V(0,-1,0);
const ease=x=>{x=min(1,max(0,x));return x*x*(3-2*x);},mix=(a,b,t)=>a+(b-a)*t;
const ARM=[.3,.275],LEG=[.447,.428];
export function buildRanger(v,low=false){
  const root=new T.Group(),pivot=new T.Group(),body=new T.Group(),bones=[],sides=[],wings=[];
  root.add(pivot);pivot.add(body);body.position.y=-v.cgH;
  const joint=(parent,x,y,z=0)=>{const b=new T.Bone();b.position.set(x,y,z);parent.add(b);bones.push(b);return b;};
  const hip=joint(body,0,.96),spine=joint(hip,0,.17),head=joint(spine,0,.47,-.01);
  const buckets={};
  const put=(name,P,N,C,I,bone,other,blend)=>{
    const b=buckets[name]||={pos:[],nor:[],col:[],idx:[],si:[],sw:[]},base=b.pos.length/3,k=bones.indexOf(bone),o=other?bones.indexOf(other):0;
    b.pos.push(...P);b.nor.push(...N);b.col.push(...C);for(const i of I)b.idx.push(base+i);
    for(let i=0;i<P.length/3;i++){const m=blend?blend[i]:0;b.si.push(k,o,0,0);b.sw.push(1-m,m,0,0);}
  };
  const tone=(c,n)=>{const q=new T.Color(c),o=[];for(let i=0;i<n;i++)o.push(q.r,q.g,q.b);return o;};
  // A ready-made shape, moved into place.
  const at=new T.Matrix4(),E0=new T.Euler();
  function part(name,bone,c,geo,x,y,z,rx=0,ry=0,rz=0,flat=false){
    if(flat&&geo.index)geo=geo.toNonIndexed();
    geo.applyMatrix4(at.makeRotationFromEuler(E0.set(rx,ry,rz)).setPosition(x,y,z));if(flat)geo.computeVertexNormals();
    const n=geo.attributes.position.count,I=geo.index?[...geo.index.array]:[...Array(n).keys()];
    put(name,geo.attributes.position.array,geo.attributes.normal.array,tone(c,n),I,bone);geo.dispose();
  }
  // Rings one above the other: [y, half width, half depth, x, z, share that follows the parent bone, colour]. flat: cut facets.
  function rings(name,bone,c,rows,N=low?10:22,flat=false,turn=0){
    const P=[],C=[],M=[],I=[];
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0,m=0,shade=c]=rows[j],q=new T.Color(shade);
      for(let i=0;i<N;i++){const a=(i+turn)*2*PI/N;P.push(x+w*sin(a),y,z-d*cos(a));C.push(q.r,q.g,q.b);M.push(m);
        if(j){const k=j*N+i,l=j*N+(i+1)%N;I.push(k-N,k,l,l,l-N,k-N);}}
    }
    let g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(P,3));g.setAttribute("color",new T.Float32BufferAttribute(C,3));g.setAttribute("m",new T.Float32BufferAttribute(M,1));g.setIndex(I);
    if(flat)g=g.toNonIndexed();g.computeVertexNormals();const n=g.attributes.position.count;
    put(name,g.attributes.position.array,g.attributes.normal.array,g.attributes.color.array,g.index?[...g.index.array]:[...Array(n).keys()],bone,bone.parent.isBone?bone.parent:null,g.attributes.m.array);g.dispose();
  }
  const ball=(name,bone,c,x,y,z,w,h,d,n=low?8:16)=>part(name,bone,c,new T.SphereGeometry(1,n,Math.ceil(n*.6)).scale(w,h,d),x,y,z);
  const drum=(name,bone,c,x,y,z,r0,r1,h,n,rx=0,ry=0,rz=0,flat=true)=>part(name,bone,c,new T.CylinderGeometry(r0,r1,h,n,1),x,y,z,rx,ry,rz,flat);
  const brick=(name,bone,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>part(name,bone,c,new T.BoxGeometry(w,h,d),x,y,z,rx,ry,rz);
  const rod=(name,bone,c,a,b,r0,r1,n=5)=>{const A=new V(...a),B=new V(...b),d=B.clone().sub(A),g=new T.CylinderGeometry(r1,r0,d.length(),n,1),e=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize())),m=A.add(B).multiplyScalar(.5);part(name,bone,c,g,m.x,m.y,m.z,e.x,e.y,e.z);};
  // ---- the suit's trunk: a soft middle with pressure folds
  rings("suit",spine,SUIT,[[.85,.07,.075,0,0,1],[.9,.155,.135,0,.008,1],[.97,.182,.145,0,.01,1],[1.03,.178,.138,0,.006,.9],
    [1.055,.168,.128,0,.004,.75,SEAM],[1.08,.178,.137,0,.004,.6],[1.105,.168,.129,0,.004,.45,SEAM],[1.13,.18,.138,0,.004,.3],[1.155,.172,.131,0,0,.2,SEAM],
    [1.2,.19,.142,0,0,.1],[1.3,.21,.152],[1.42,.222,.15],[1.5,.19,.12],[1.55,.12,.1],[1.58,.1,.095]]);
  rings("hard",spine,SHELL,[[1,.187,.149,0,.006,.95],[1.012,.194,.156,0,.006,.95,STEEL],[1.036,.194,.156,0,.006,.9,STEEL],[1.048,.186,.147,0,.006,.9]],low?10:20);
  brick("hard",hip,DARK,0,1.024,-.155,.07,.042,.022);
  // the breastplate: cut from flat faces, open at the sides
  for(const s of [-1,1]){
    const g=new T.BufferGeometry(),z=-.172,q=[[0,1.47,z+.02],[s*.155,1.475,z+.05],[s*.2,1.38,z+.072],[s*.168,1.25,z+.058],[s*.07,1.205,z+.032],[0,1.215,z+.018],[0,1.35,z-.03],[s*.1,1.36,z-.006]],f=[[0,1,7],[1,2,7],[2,3,7],[3,4,7],[4,5,7],[5,6,7],[6,0,7]],P=[];
    for(const [a,b,c] of f)for(const i of s>0?[a,b,c]:[a,c,b])P.push(...q[i]);
    // (and its edge, back to the suit)
    const rim=[0,1,2,3,4,5];for(let i=0;i<5;i++){const a=q[rim[i]],b=q[rim[i+1]],A=[a[0]*.97,a[1],a[2]+.055],B=[b[0]*.97,b[1],b[2]+.055];for(const t of s>0?[a,B,b,a,A,B]:[a,b,B,a,B,A])P.push(...t);}
    g.setAttribute("position",new T.Float32BufferAttribute(P,3));g.setIndex([...Array(P.length/3).keys()]);g.computeVertexNormals();part("hard",spine,SHELL,g,0,0,0);
  }
  // his mark: a ring crossed by one line, a meridian, low on his left breast; and a slash of light down the other side
  part("glow",spine,GLOW,new T.TorusGeometry(.024,.0042,5,low?10:20),-.088,1.335,-.187,.1,.18);rod("glow",spine,GLOW,[-.1,1.3,-.186],[-.076,1.371,-.187],.003,.003,4);
  rod("glow",spine,GLOW,[.05,1.43,-.172],[.105,1.25,-.166],.0055,.0055,4);
  // ---- the helmet: collar, a shell of flat facets, and the visor that hides the face
  rings("hard",spine,STEEL,[[1.545,.118,.113,0,-.004],[1.552,.142,.136,0,-.004],[1.583,.142,.136,0,-.004],[1.592,.122,.116,0,-.004]],low?10:20);
  rings("hard",head,SHELL,[[1.578,.1,.105,0,0],[1.6,.136,.146,0,.004],[1.66,.158,.17,0,.008],[1.745,.163,.176,0,.01],[1.82,.143,.158,0,.016],[1.87,.1,.112,0,.022],[1.893,.05,.06,0,.026],[1.896,0,0,0,.026]],low?8:12,true,.5);
  // a ridge over the crown, front to back
  { const R=[];for(let i=0;i<=8;i++){const a=mix(-.95,1.25,i/8);R.push([0,1.72+.187*cos(a)*1.02,.016+.19*sin(a)]);}for(let i=0;i<8;i++)rod("hard",head,i%2?SUIT:SUIT,R[i],R[i+1],.0135,.0135,5); }
  // the visor: a wide gold shield bent round the front, and its frame
  const shield=(name,c,out,grow)=>{
    const P=[],I=[],n=low?9:22,m=low?3:7,W=1.12+grow;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const a=mix(-W,W,i/n),t=j/m,side=abs(a)/W,lo=1.628-grow*.09+.03*side*side,hi=1.79+grow*.09-.022*side*side,y=mix(lo,hi,t),bulge=sin(PI*t)*.016,w=.166+out+bulge,d=.18+out+bulge-.022*max(0,t-.55);P.push(w*sin(a),y,.008-d*cos(a));if(i&&j){const k=j*(n+1)+i,l=k-n-1;I.push(l-1,k,l,k,l-1,k-1);}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();part(name,head,c,g,0,0,0);
  };
  shield("hard",DARK,.002,.13);shield("visor",0xffffff,.0085,0);
  for(const s of [-1,1]){
    drum("hard",head,STEEL,s*.166,1.7,.03,.05,.056,.03,low?6:8,0,0,PI/2);drum("hard",head,SUIT,s*.184,1.7,.03,.03,.036,.014,low?6:8,0,0,PI/2);drum("glow",head,GLOW,s*.192,1.7,.03,.013,.013,.004,8,0,0,PI/2);
  }
  rod("hard",head,STEEL,[-.18,1.73,.045],[-.188,1.94,.085],.0055,.003);ball("glow",head,GLOW,-.188,1.944,.0855,.007,.007,.007,6);
  // ---- the pack: a spine housing, two tanks, two bells
  brick("hard",spine,SHELL,0,1.33,.195,.2,.3,.1);brick("hard",spine,DARK,0,1.34,.252,.11,.22,.03);brick("hard",spine,SUIT,0,1.455,.2,.13,.055,.115,.12);
  for(let i=0;i<3;i++)brick("glow",spine,GLOW,0,1.3+.045*i,.2685,.05,.01,.003);
  const bells=[];
  for(const s of [-1,1]){
    rings("hard",spine,SUIT,[[1.14,.03,.03,s*.15,.21],[1.155,.062,.062,s*.15,.21,0,SHELL],[1.2,.068,.068,s*.15,.21,0,SHELL],[1.204,.07,.07,s*.15,.21],[1.4,.07,.07,s*.15,.21],[1.44,.062,.062,s*.15,.21],[1.475,.036,.036,s*.15,.21],[1.486,0,0,s*.15,.21]],low?8:14);
    rings("hard",spine,STEEL,[[1.15,.028,.028,s*.15,.215],[1.125,.03,.03,s*.15,.218],[1.085,.05,.05,s*.15,.225],[1.03,.07,.07,s*.15,.235],[1.026,.064,.064,s*.15,.235,0,DARK],[1.085,.042,.042,s*.15,.225,0,DARK],[1.12,.01,.01,s*.15,.218,0,DARK]],low?8:16);
    const flame=new T.Group();flame.position.set(s*.15,1.035-1.13,.235);flame.rotation.x=-.16;spine.add(flame);bells.push(flame);
  }
  // ---- the wings. Each is drawn open, flat in the plane of his back: out along x, its leading edge up
  for(const s of [-1,1])for(const k of [0,1]){
    const X=s*.085,Y=k?1.285:1.4,Z=.272+.014*k,span=k?1.2:1.5,chord=k?.25:.235,w=joint(spine,X,Y-1.13,Z);wings.push({w,s,k});
    const lead=t=>.018+.05*sin(PI*t*.9)*(k?-.6:1),wide=t=>chord*(.28+.72*sin(PI*min(1,.16+.62*t)))*Math.sqrt(max(0,1-t**7)),n=low?7:16,P=[],I=[];
    for(let i=0;i<=n;i++){const t=.06+.94*i/n,x=X+s*span*t;P.push(x,Y+lead(t),Z,x,Y+lead(t)-wide(t),Z);if(i){const q=i*2;I.push(q-2,q-1,q,q,q-1,q+1);}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();part("film",w,0xffffff,g,0,0,0);
    const pt=(t,f)=>[X+s*span*t,Y+lead(t)-wide(t)*f,Z];
    for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n;rod("hard",w,DARK,pt(a,0),pt(b,0),mix(.017,.006,a),mix(.017,.006,b),5);rod("glow",w,GLOW,pt(max(.06,a),1),pt(max(.07,b),1),.0032,.0032,4);}
    for(let i=0;i<n-1;i++){const a=i/n,b=(i+1)/n;rod("hard",w,SHELL,pt(a,.36+.12*a),pt(b,.36+.12*b),.0055,.0045,4);}
    if(!low)for(let i=1;i<9;i++){const t=i/9.5;rod("hard",w,SHELL,pt(t,0),pt(min(.98,t+.05),.99),.0035,.0022,4);}
    drum("hard",w,STEEL,X,Y,Z,.036,.036,.03,10,PI/2,0,0,false);
  }
  // ---- arms and legs
  for(const s of [-1,1]){
    const x=s*.232,L=s*.098,arm=joint(spine,x,.315),elbow=joint(arm,0,-ARM[0]),hand=joint(elbow,0,-ARM[1]),leg=joint(hip,L,0),knee=joint(leg,0,-LEG[0]),foot=joint(knee,0,-LEG[1]);
    rings("suit",arm,SUIT,[[1.1,.03,.032,x],[1.13,.062,.064,x],[1.19,.07,.074,x],[1.215,.064,.068,x,0,0,SEAM],[1.24,.074,.078,x],[1.33,.079,.084,x],[1.4,.082,.088,x,0,.06],[1.47,.078,.085,x,0,.12],[1.515,.03,.034,x,0,.2]]);
    rings("suit",elbow,SUIT,[[.872,.046,.048,x],[.9,.055,.055,x],[.99,.066,.068,x],[1.06,.068,.07,x],[1.08,.062,.064,x,0,.08,SEAM],[1.1,.068,.071,x,0,.18],[1.12,.062,.064,x,0,.34,SEAM],[1.145,.064,.067,x,0,.5],[1.17,.03,.03,x,0,.65]]);
    // the shoulder's shell: three plates, each over the next
    for(let i=0;i<3;i++)part("hard",arm,i===1?SUIT:SHELL,new T.SphereGeometry(1,low?8:14,low?4:6,0,2*PI,0,PI*.46).scale(.104-.006*i,.1,.112-.006*i),x+s*(.006+.008*i),1.425-.045*i,0,0,0,-s*(.35+.12*i));
    rings("hard",elbow,STEEL,[[.868,.05,.052,x],[.872,.06,.061,x],[.892,.06,.061,x],[.896,.052,.053,x]],low?8:14);
    ball("hard",elbow,SHELL,x,1.125,.05,.052,.066,.034);
    ball("hard",hand,DARK,x,.832,-.002,.041,.052,.05);rings("hard",hand,DARK,[[.77,.02,.026,x,-.006],[.785,.036,.046,x,-.006],[.82,.04,.05,x],[.875,.038,.04,x]],low?6:10);
    for(let i=0;i<4;i++)rod("hard",hand,SHELL,[x-s*.008,.795,-.036+.024*i],[x-s*.034,.772,-.034+.023*i],.0125,.011,6);rod("hard",hand,SHELL,[x-s*.012,.84,-.046],[x-s*.03,.8,-.058],.013,.011,6);
    if(s>0){
      // the laser, along the outside of his right forearm
      const o=x+.066;brick("hard",elbow,SHELL,o,.965,-.004,.05,.2,.084);brick("hard",elbow,SUIT,o+.024,.985,-.004,.012,.13,.052);brick("hard",elbow,DARK,o+.004,1.07,-.004,.04,.02,.066);
      drum("hard",elbow,STEEL,o+.004,.845,-.004,.03,.025,.06,low?6:8);drum("hard",elbow,DARK,o+.004,.81,-.004,.027,.03,.016,low?6:8);drum("glow",elbow,GLOW,o+.004,.8015,-.004,.019,.019,.003,10);
      for(let i=0;i<4;i++)brick("glow",elbow,GLOW,o+.0312,.94+.028*i,-.004,.002,.015,.034);
    }else{ brick("hard",elbow,SHELL,x-.06,.97,-.004,.026,.115,.082);brick("glow",elbow,GLOW,x-.0738,.985,-.004,.002,.05,.05); }
    rings("suit",leg,SUIT,[[.47,.04,.045,L],[.52,.072,.08,L],[.56,.066,.074,L,0,0,SEAM],[.6,.08,.088,L],[.72,.096,.112,L],[.82,.103,.121,L],[.9,.1,.118,L,.01,.08],[.965,.09,.1,L,.01,.25],[1.014,.057,.075,L,0,.5]]);
    rings("suit",knee,SUIT,[[.27,.06,.068,L,.008],[.32,.073,.085,L,.014],[.4,.072,.083,L,.012],[.44,.064,.072,L,.004,.05,SEAM],[.47,.072,.078,L,0,.14],[.5,.064,.07,L,0,.28,SEAM],[.535,.064,.072,L,0,.46],[.562,.03,.03,L,0,.7]]);
    ball("hard",knee,SHELL,L,.497,-.05,.062,.082,.042);brick("hard",leg,SHELL,L+s*.098,.78,-.006,.02,.16,.08,0,0,s*.05);brick("glow",leg,GLOW,L+s*.1095,.8,-.006,.002,.06,.008,0,0,s*.05);
    rings("hard",knee,SHELL,[[.088,.06,.066,L,.002],[.1,.074,.08,L,.002],[.2,.072,.08,L,.008],[.28,.083,.094,L,.014],[.3,.085,.097,L,.014,0,SUIT],[.318,.085,.097,L,.014,0,SUIT],[.322,.072,.083,L,.014]],low?8:12,true);
    rings("hard",foot,SHELL,[[.002,0,0,L,-.052,0,DARK],[.002,.064,.142,L,-.052,0,DARK],[.02,.072,.153,L,-.054,0,DARK],[.034,.072,.153,L,-.054,0,SUIT],[.046,.071,.151,L,-.053,0,SUIT],[.05,.068,.146,L,-.05],[.085,.064,.12,L,-.036],[.12,.058,.078,L,-.006],[.15,.05,.06,L]],low?10:18);
    sides.push({s,arm,elbow,hand,leg,knee,foot});
  }
  const gun=new T.Object3D();gun.position.set(.07,-.335,-.004);sides[1].elbow.add(gun);
  // ---- skins
  const mats={
    suit:new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0}),
    hard:new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.35}),
    glow:new T.MeshStandardMaterial({color:0x0c3a38,emissive:0x16e0d0,emissiveIntensity:1.15,roughness:.4}),
    visor:new T.MeshStandardMaterial({color:0xffb437,roughness:.07,metalness:1,envMapIntensity:1.5,emissive:0x5a2c00,emissiveIntensity:.5}),
    film:new T.MeshStandardMaterial({color:0x39cfc6,emissive:0x0f8f8a,emissiveIntensity:.45,roughness:.25,metalness:.1,transparent:true,opacity:.46,side:T.DoubleSide,depthWrite:false}),
  };
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton(bones),skins=[];
  for(const name in buckets){
    const b=buckets[name],g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(b.pos,3));g.setAttribute("normal",new T.Float32BufferAttribute(b.nor,3));g.setAttribute("color",new T.Float32BufferAttribute(b.col,3));
    g.setAttribute("skinIndex",new T.Uint16BufferAttribute(b.si,4));g.setAttribute("skinWeight",new T.Float32BufferAttribute(b.sw,4));g.setIndex(b.idx);
    const m=new T.SkinnedMesh(g,mats[name]);m.name=name;m.frustumCulled=false;m.castShadow=name!=="film";m.receiveShadow=name!=="film"&&name!=="glow";if(name==="film")m.renderOrder=3;
    body.add(m);m.updateMatrixWorld(true);m.bind(skeleton,m.matrixWorld);skins.push(m);
  }
  // what the bells breathe: a hot core in a wider, softer plume
  const cone=new T.ConeGeometry(1,1,low?8:14,1,true).rotateX(PI).translate(0,-.5,0),fire=[[.03,.3,0xd8fffb,.8],[.052,.62,0x19c9ff,.34]].map(([r,l,c,o])=>({r,l,m:new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false,fog:false})}));
  for(const b of bells){b.visible=false;for(const f of fire){const m=new T.Mesh(cone,f.m);m.scale.set(f.r,.01,f.r);m.renderOrder=7;b.add(m);}}
  // ---- how he moves
  const Q=new T.Quaternion(),Q2=new T.Quaternion(),E=new T.Euler(),A=new V(),B=new V();
  const CALM=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  let prev=-1,motion=0,plant=0,lean=0,roll=0,point=0,kick=0,shots=0;
  // The leg that carries him moves back at the speed of the ground, folds under him, and leads with the knee: Kestrel's stride (js/sling-model.js).
  function stride(l,cycle,speed,walk,run,sprint,crouch){
    const {leg,knee,foot,s}=l,length=cycleLength(speed),stance=mix(.56,min(.4,.9/length),run),reach=length*stance,front=reach*mix(.47,.38,run),rear=reach-front,heel=.14-.09*run,toe=.38+.39*run;
    let z,lift=0,pitch;
    if(cycle<stance){const k=cycle/stance;z=cycle*length-front;pitch=heel*(1-ease(k/.25))-toe*ease((k-.58)/.42);}
    else{const k=(cycle-stance)/(1-stance),fold=sin(PI*k);z=mix(rear,-front,ease(k))+length*(1-stance)*k*(1-k)*(1-2*k)*.68;lift=fold*fold*(.067+run*(.24+.13*cos(PI*k))+.065*sprint);pitch=mix(-toe,heel,ease((k-.26)/.61))-.41*run*fold*fold;}
    const moving=walk*(1-crouch);z=mix(-s*.085+.048*crouch,z,moving);pitch*=moving;
    const ankle=.082*cos(pitch)+max(.069*sin(pitch),-.191*sin(pitch))+lift*moving,dy=hip.position.y-ankle,dx=s*(.066*(1-moving)+.058*crouch-.024*moving)-hip.position.x,drop=hypot(dx,dy),[a,b]=LEG,d=min(a+b-.0002,hypot(drop,z));
    const thigh=atan2(-z,drop)+Math.acos(min(1,(a*a+d*d-b*b)/(2*a*d))),flex=-Math.acos(max(-1,min(1,(d*d-a*a-b*b)/(2*a*b))));
    leg.quaternion.slerp(Q.setFromEuler(E.set(thigh,0,atan2(dx,dy),"ZXY")),plant);knee.quaternion.slerp(Q.setFromEuler(E.set(flex,0,0,"XYZ")),plant);
    Q.setFromEuler(E.set(pitch,-s*(.17-.13*moving),0,"YXZ"));Q.premultiply(Q2.copy(leg.quaternion).invert());Q.premultiply(Q2.copy(knee.quaternion).invert());foot.quaternion.slerp(Q,plant);
  }
  function sync(){
    const t=v.time||0,S=v.tracks,dt=prev<0?1:max(0,t-prev),blend=1-Math.exp(-16*dt);prev=t;
    const pose=(b,x,y=0,z=0)=>b.quaternion.slerp(Q.setFromEuler(E.set(x,y,z,"XYZ")),blend);
    root.position.fromArray(v.p);root.quaternion.fromArray(v.q);
    const open=S.open||0,fly=S.fly,ground=S.ground,phase=S.phase,flat=hypot(v.v[0],v.v[2]),all=hypot(flat,v.v[1]),breath=sin(t*2.25),still=CALM?0:1;
    // Flying he lies along the way he goes, the faster the flatter; hovering he hangs upright.
    const ahead=-(v.v[0]*v.m[6]+v.v[2]*v.m[8]),go=fly?ease((all-3)/(BOOST*.72)):0,to=go*(atan2(ahead,v.v[1]+(all<6?6:0))||0)*.93;
    lean+=(to-lean)*(1-Math.exp(-7*dt));roll+=((fly?(S.bank||0):0)-roll)*blend;
    pivot.rotation.set(-lean,0,-roll,"YXZ");pivot.position.y=fly?sin(t*1.9)*.035*(1-go)*still:0;
    const speed=min(12,flat);motion+=((ground?speed:0)-motion)*(1-Math.exp(-dt*20));
    const walk=ease(motion/1.2),run=ease((motion-1.55)/2.3),sprint=ease((motion-7)/5);plant=ground?min(1,plant+dt*10):0;
    const crouch=ground?min(1,(S.land||0)*2):0,move=walk*(1-crouch),beat=cos(phase+.32+1.11*run+.22*sprint);
    hip.position.x=ground?mix((sin(t*1.38)*.009+.01)*(1-crouch),(.024-.014*run)*cos(phase-1.18),move):0;
    const high=ground?mix(.938+.003*breath,mix(.902-.026*cos(phase*2),.887-.048*cos(phase*2-1.32),run),move)-.29*crouch:.96;hip.position.y+=(high-hip.position.y)*(ground?plant:blend);
    // the laser arm: up while he shoots, and a moment after
    point+=((S.aim>0?1:0)-point)*(1-Math.exp(-dt*18));if(S.shots!==shots){shots=S.shots;kick=1;}kick*=Math.exp(-dt*16);
    const tip=move*(.06+.14*run+.085*sprint),twist=ground?mix(.07,-beat*(.13+.12*run),move):0;
    pose(hip,0);pose(spine,fly?-.06-.16*go:ground?-.03-tip-.55*crouch+.01*breath-(S.hurt||0):.06-(S.hurt||0),twist*(1-point)+.3*point,ground?.032*move*sin(phase):0);
    // he looks where he is going, however flat he lies
    pose(head,fly?min(1.05,max(-.4,lean*.72)):.03+tip*.85+.25*crouch,-twist*.85*(1-point)-.3*point+.05*sin(t*.9)*(1-walk)*(1-point));
    for(const [i,l] of sides.entries()){
      const {arm,elbow,hand,leg,knee,foot,s}=l;
      if(ground)stride(l,(phase/(2*PI)+(i?0:.5))%1,speed,walk,run,sprint,crouch);
      else if(fly){const sway=sin(t*2.3+i*1.7)*.05*(1-go)*still;pose(leg,mix(i?.34:.08,-.09+s*.02,go)+sway,0,s*mix(.1,.05,go));pose(knee,mix(i?-.72:-.3,-.1,go)-sway);pose(foot,mix(-.35,-.95,go));}
      else{pose(leg,.5+s*.34,0,s*.08);pose(knee,-.85-.25*s);pose(foot,-.3);}
      if(i&&point>.02&&S.aimAt){
        // straight from the shoulder at the point it is on
        pose(arm,ground?-.1:0,0,s*.14);pose(elbow,.3);spine.updateWorldMatrix(true,false);arm.updateWorldMatrix(false,false);arm.getWorldPosition(A);spine.getWorldQuaternion(Q2).invert();B.fromArray(S.aimAt).sub(A).normalize().applyQuaternion(Q2);
        arm.quaternion.slerp(Q.setFromUnitVectors(down,B),point);elbow.quaternion.slerp(Q.setFromEuler(E.set(.07+.22*kick,0,0)),point);pose(hand,0);continue;
      }
      if(ground){const swing=s*beat;pose(arm,-.08-.05*s-.012*breath-move*(.07+run*.16+swing*(.36+.47*run)),s*(.13+.08*run),s*(.15+.03*s+.05*move));pose(elbow,.3+move*(.15+run*.92+.12*sprint)-.21*move*swing,0,-s*(.05+.1*move));pose(hand,.05);}
      else if(fly){const drift=sin(t*1.7+i)*.05*(1-go)*still;pose(arm,mix(-.12,-.3,go)+drift,0,s*mix(.62,.3,go));pose(elbow,mix(.55,.1,go));pose(hand,0,0,s*.2*go);}
      else{pose(arm,.35+s*.5,0,s*.85);pose(elbow,.8);pose(hand,0);}
    }
    // wings: down the back and drawn in, or out to the sides; a shiver in them when he hovers, and they turn with him
    for(const {w,s,k} of wings){
      const hum=still*(1-go)*open*sin(t*(k?31:34)+s+k*2)*.055,set=k?-.34-.16*go:.2-.3*go,a=mix(-1.45-.05*k,set,ease(open));
      w.rotation.set(0,s*(mix(.02,-.16+.1*go,open)+hum),s*(a-(S.bank||0)*s*.12*open));const c=mix(.56,1,ease(open*1.15));w.scale.set(c,mix(.82,1,open),1);
    }
    const th=S.thrust||0,fl=low?1:.86+.14*sin(t*71)*still;for(const b of bells){b.visible=th>.04;if(b.visible)b.children.forEach((m,i)=>{const f=fire[i];m.scale.set(f.r*(.75+.4*th),(.1+f.l*th*(.55+.75*go))*fl*(S.boost?1.35:1),f.r*(.75+.4*th));});}
    root.updateMatrixWorld(true);gun.getWorldPosition(A);S.muzzle=[A.x-v.p[0],A.y-v.p[1],A.z-v.p[2]];
  }
  sync();
  return {root,body,wheels:[],sync,paint:mats.suit,hands:sides.map(l=>l.hand),bells,dispose(){for(const m of skins)m.geometry.dispose();for(const k in mats)mats[k].dispose();cone.dispose();for(const f of fire)f.m.dispose();skeleton.dispose();}};
}
