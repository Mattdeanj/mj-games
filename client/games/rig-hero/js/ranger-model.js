import { portrait } from "./portrait.js";
// Buzz Lightyear. Rest-space parts batched by material on the flight skeleton.
import * as T from "../vendor/three.module.min.js";
import {cycleLength} from "./sling.js";
import {BOOST} from "./ranger.js";
const {sin,cos,min,max,PI,abs,hypot,atan2}=Math;
const STEEL=0x828891;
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
  function rings(name,bone,c,rows,N=low?10:22,flat=false,turn=0,rise=0){
    const P=[],C=[],M=[],I=[];
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0,m=0,shade=c]=rows[j],q=new T.Color(shade);
      for(let i=0;i<N;i++){const a=(i+turn)*2*PI/N;P.push(x+w*sin(a),y+rise*sin(a)**2,z-d*cos(a));C.push(q.r,q.g,q.b);M.push(m);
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
  // Molded plastic shell, flexible waist and nested collar
  const white=0xfffaf0, green=0x85d440, purple=0x652a98, ink=0x221b29, skin=0xffbd86, red=0xec1625;
  const orb=(b,c,...p)=>ball("hard",b,c,...p);
  const line=(b,c,a,z,r,t=r)=>rod("hard",b,c,a,z,r,t,low?5:9);
  const profile=(b,c,rows,x=0,z=0)=>rings("hard",b,c,rows.map(([y,w,d=w])=>[y,w,d,x,z]));
  const band=(b,c,x,y,z,w,d,h)=>profile(b,c,[[y-h,0],[y-h,w*.96,d*.96],[y-h*.68,w,d],[y+h*.7,w,d],[y+h,w*.96,d*.96],[y+h,0]],x,z);
  const arc=(b,c,n,pt,r)=>{for(let i=0;i<n;i++)line(b,c,pt(i/n),pt((i+1)/n),r);};
  orb(hip,white,0,.94,0,.207,.144,.161);
  band(hip,green,0,1.02,0,.219,.177,.031);
  for(let i=0;i<5;i++)band(spine,i%2?0x17151f:0x39373c,0,1.055+.041*i,0,.193+i*.006,.158+i*.005,.026);
  profile(spine,white,[[1.17,.183,.152],[1.19,.24,.192],[1.28,.278,.22],[1.44,.31,.237],[1.54,.287,.215],[1.562,.24,.188],[1.568,0]]);
  for(const s of [-1,1])arc(spine,purple,12,t=>[s*.268*sin(.46+2.26*t),1.398-.166*sin(PI*t),-.216*cos(.46+2.26*t)],.031);
  // The yoke dips in the centre and sweeps up over the shoulder sockets.
  rings("hard",spine,green,[[1.332,.258,.225],[1.341,.291,.247],[1.355,.3,.255],[1.476,.305,.252],[1.524,.295,.235],[1.556,.253,.219],[1.53,.214,.179]],low?16:36,false,0,.072);
  for(const s of [-1,1]){
    arc(spine,green,9,t=>[s*(.22+.053*sin(PI*t)),1.545+.044*sin(PI*t),-.109+.262*t],.026);
    if(s>0)line(spine,0x49752d,[0,1.343,-.25],[0,1.427,-.257],.002);
  }
  band(spine,STEEL,0,1.575,0,.256,.235,.018);
  band(spine,ink,0,1.59,0,.224,.208,.011);
  // Instrument panel and winged shield
  for(const [i,c] of [0xe52c31,0x149447,0x175dbf].entries()){
    const x=.092+i*.042,z=-.244+.041*i/2;
    orb(spine,ink,x,1.442,z,.023,.047,.023);
    orb(spine,c,x,1.443,z-.008,.019,.041,.022);
  }
  orb(spine,ink,-.137,1.432,-.225,.042,.044,.021);
  orb(spine,red,-.137,1.433,-.234,.036,.038,.023);
  brick("hard",spine,ink,-.127,1.498,-.226,.126,.03,.01,0,.44);
  brick("hard",spine,0xffd63b,-.129,1.498,-.231,.119,.022,.009,0,.44);
  // A stamped nameplate. Batch the tiny glyphs with the shell, no font or decal requests.
  if(!low){
    const glyphs={L:"44447",I:"72227",G:"74557",H:"55755",T:"72222",Y:"55222",E:"74647",A:"25755",R:"65655"};
    const pos=[],idx=[];
    [..."LIGHTYEAR"].forEach((letter,i)=>[...glyphs[letter]].forEach((bits,y)=>{
      for(let x=0;x<3;x++)if(+bits & (4>>x)){
        const n=pos.length/3,u=(17-i*4-x)*.003,v=(2-y)*.003;
        pos.push(u,v,0,u+.0027,v,0,u+.0027,v+.0027,0,u,v+.0027,0);
        idx.push(n,n+2,n+1,n,n+3,n+2);
      }
    }));
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    part("hard",spine,ink,g,-.132,1.497,-.237,0,.44);
  }
  brick("hard",spine,white,0,1.468,-.255,.135,.075,.009);
  brick("hard",spine,0x47bbdb,0,1.468,-.261,.124,.066,.005);
  for(const s of [-1,1])for(let i=0;i<3;i++)line(spine,white,[0,1.446+i*.01,-.266],[s*(.028+.012*i),1.46+i*.01,-.266],.004);
  orb(spine,0x295381,0,1.464,-.27,.012,.012,.006);
  // Hood wraps the cheeks, with a separate tapered jaw and a cleft chin
  orb(head,purple,0,1.631,.003,.12,.114,.116);
  orb(head,purple,0,1.763,-.007,.135,.168,.105,24);
  const face=portrait("meridian",low);
  put("suit",face.P,face.N,face.C.filter((_,i)=>i%4!==3),face.I,head);
  for(const s of [-1,1])orb(spine,purple,s*.232,1.609,0,.026,.035,.036);
  part("visor",spine,white,new T.SphereGeometry(.264,low?20:44,low?14:30,0,PI*2,0,2.055),0,1.714,0);
  // Split backpack, turbine, paired thrusters and telescoping wings
  const bells=[];
  band(spine,white,0,1.38,.239,.256,.099,.238);
  band(spine,purple,0,1.347,.326,.053,.025,.177);
  for(const [r,c,z] of [[.046,ink,.35],[.039,STEEL,.355],[.022,purple,.36]])
    drum("hard",spine,c,0,1.375,z,r,r,.012,18,PI/2,0,0,false);
  for(const s of [-1,1]){
    const x=s*.15;
    profile(spine,green,[[1.21,.012,.01],[1.265,.045,.028],[1.54,.096,.046],[1.58,.086,.042],[1.595,0]],x,.292);
    band(spine,STEEL,x,1.136,.235,.073,.078,.041);
    band(spine,ink,x,1.094,.235,.056,.061,.009);
    for(let i=-1;i<=1;i++)brick("hard",spine,red,x+i*.032,1.155,.311,.017,.057,.018);
    brick("hard",spine,ink,x,1.203,.32,.122,.03,.01);
    for(let j=-2;j<=2;j++)brick("hard",spine,0xfed236,x+j*.021,1.204,.327,.012,.017,.004,0,0,-.3);
    brick("hard",spine,STEEL,x,1.127,.314,.12,.005,.006);
    const flame=new T.Group();flame.position.set(x,1.087-1.13,.235);flame.rotation.x=-.16;spine.add(flame);bells.push(flame);
    const X=s*.251,Y=1.55,Z=.266,w=joint(spine,X,Y-1.13,Z);wings.push({w,s});
    const pt=(t,f)=>[X+s*1.23*t,Y-.14*t-f*(.285-.141*t),Z];
    for(const [a,b,c] of [[0,.22,white],[.22,.93,purple],[.93,1,green]]){
      const g=new T.BufferGeometry(),p=[...pt(a,0),...pt(a,1),...pt(b,0),...pt(b,1)];
      g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setIndex([0,1,2,2,1,3]);g.computeVertexNormals();part("film",w,c,g,0,0,0);
    }
    for(let i=0;i<20;i++)line(w,i%2?red:white,pt(i/20,0),pt((i+1)/20,0),.025);
    for(const t of [.35,.68,.94])line(w,green,pt(t,0),pt(t,1),.012);
    line(w,green,pt(1,-.08),pt(1,1.1),.032);
    ball("glow",w,s>0?0xff2222:0x46ff77,...pt(1,0),.033,.038,.037);
  }
  for(const s of [-1,1]){
    const x=s*.33,L=s*.117,arm=joint(spine,x,.315),elbow=joint(arm,0,-ARM[0]),hand=joint(elbow,0,-ARM[1]),leg=joint(hip,L,0),knee=joint(leg,0,-LEG[0]),foot=joint(knee,0,-LEG[1]);
    orb(arm,ink,x,1.44,0,.112,.121,.122);
    orb(arm,STEEL,x+s*.038,1.44,0,.092,.108,.108);
    if(!low){
      for(const [off,r,c] of [[.13,.026,ink],[.134,.019,STEEL],[.138,.009,ink]])
        drum("hard",arm,c,x+s*off,1.44,0,r,r,.005,14,0,0,PI/2,false);
      band(arm,0xa3a2a2,x,1.211,0,.082,.082,.003);
      band(leg,0xb8b5b3,L,.583,0,.077,.077,.003);
      band(knee,0x52922c,L,.13,0,.121,.132,.004);
      if(s>0)for(let i=0;i<10;i++){
        const a=i*PI/5;
        line(spine,ink,[.023*cos(a),1.375+.023*sin(a),.362],[.036*cos(a+.3),1.375+.036*sin(a+.3),.362],.002);
      }
    }
    profile(arm,white,[[1.173,.063],[1.21,.081],[1.34,.096],[1.397,.092],[1.403,.072]],x);
    orb(arm,ink,x,1.145,0,.072,.073,.074);
    orb(arm,STEEL,x+s*.009,1.145,0,.073,.064,.066);
    brick("hard",arm,s>0?ink:0x005675,x+s*.088,1.333,0,.009,.023,.099);
    for(let i=-2;i<=2;i++)brick("hard",arm,s>0?0xffd444:white,x+s*.094,1.333,i*.016,.004,.014,.009);
    orb(arm,s>0?red:0x1e7899,x+s*.082,1.286,0,.014,.039,.04);
    profile(elbow,white,[[.869,.057],[.89,.064],[1.044,.101],[1.089,.099],[1.119,.068]],x);
    band(elbow,green,x,1.064,0,.108,.108,.037);
    band(elbow,purple,x,.882,0,.065,.065,.014);
    if(s>0){
      brick("hard",elbow,red,x+.076,.94,-.004,.021,.067,.036,0,0,-.2);
      drum("hard",elbow,STEEL,x+.07,.851,-.004,.026,.017,.094,12);
      ball("glow",elbow,red,x+.07,.803,-.004,.016,.007,.016);
    }
    orb(hand,white,x,.823,0,.054,.066,.064);
    orb(hand,green,x+s*.039,.83,0,.018,.041,.048);
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.029;
      line(hand,white,[x,.804,z],[x-s*.012,.75,z],.016,.014);
      line(hand,purple,[x-s*.012,.75,z],[x-s*.04,.743,z],.014,.012);
    }
    line(hand,white,[x,.84,-.048],[x-s*.052,.791,-.061],.022,.016);
    profile(leg,white,[[.52,.062],[.56,.073],[.762,.094],[.884,.105],[.951,.084]],L);
    orb(knee,STEEL,L,.513,0,.081,.085,.084);
    orb(knee,white,L,.496,-.054,.077,.091,.051);
    profile(knee,white,[[.108,.084],[.149,.12,.13],[.226,.119,.129],[.4,.091],[.5,.077]],L);
    band(knee,green,L,.161,0,.123,.134,.033);
    orb(knee,green,L+s*.113,.162,0,.022,.047,.05);
    band(foot,purple,L,.02,-.05,.117,.19,.019);
    orb(foot,white,L,.074,-.048,.113,.085,.178);
    orb(foot,green,L,.064,-.166,.088,.061,.071);
    orb(foot,green,L,.076,.092,.065,.061,.053);
    for(let j=-2;j<=2;j++)brick("hard",foot,ink,L,.002,-.052+j*.054,.165,.006,.015);
    sides.push({s,arm,elbow,hand,leg,knee,foot});
  }
  const gun=new T.Object3D();gun.position.set(.07,-.335,-.004);sides[1].elbow.add(gun);
  // ---- skins
  const mats={
    suit:new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0}),
    hard:new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.065}),
    glow:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
    visor:new T.MeshStandardMaterial({color:0xe4f8ff,roughness:.08,metalness:.22,transparent:true,opacity:.16,depthWrite:false,envMapIntensity:2}),
    film:new T.MeshStandardMaterial({vertexColors:true,roughness:.33,side:T.DoubleSide}),
  };
  // Keep the face clear and pick up a brighter reflection along the rim.
  mats.visor.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float edge = pow(1.0 - abs(dot(normal,normalize(vViewPosition))), 2.5);
      vec2 spot = (normal.xy - vec2(.39,.72)) * vec2(4.,15.);
      float glint = exp(-dot(spot,spot));
      diffuseColor.a = .065 + .54 * edge + .27 * glint;
      outgoingLight += vec3(1.5) * glint;
      outgoingLight += vec3(.37,.53,.75) * edge;
      #include <opaque_fragment>`);
  };
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton(bones),skins=[];
  for(const name in buckets){
    const b=buckets[name],g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(b.pos,3));g.setAttribute("normal",new T.Float32BufferAttribute(b.nor,3));g.setAttribute("color",new T.Float32BufferAttribute(b.col,3));
    g.setAttribute("skinIndex",new T.Uint16BufferAttribute(b.si,4));g.setAttribute("skinWeight",new T.Float32BufferAttribute(b.sw,4));g.setIndex(b.idx);
    const m=new T.SkinnedMesh(g,mats[name]);m.name=name;m.frustumCulled=false;m.castShadow=name!=="visor";m.receiveShadow=name!=="visor"&&name!=="glow";if(name==="visor")m.renderOrder=3;
    body.add(m);m.updateMatrixWorld(true);m.bind(skeleton,m.matrixWorld);skins.push(m);
  }
  body.scale.set(1.17,1,1.1);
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
    for(const {w,s} of wings){
      const hum=still*(1-go)*open*sin(t*34+s)*.055,set=.055-.14*go,a=mix(-1.46,set,ease(open));
      w.rotation.set(0,s*(mix(.02,-.16+.1*go,open)+hum),s*(a-(S.bank||0)*s*.12*open));const c=mix(.34,1,ease(open*1.15));w.scale.set(c,mix(.48,1,open),1);
    }
    const th=S.thrust||0,fl=low?1:.86+.14*sin(t*71)*still;for(const b of bells){b.visible=th>.04;if(b.visible)b.children.forEach((m,i)=>{const f=fire[i];m.scale.set(f.r*(.75+.4*th),(.1+f.l*th*(.55+.75*go))*fl*(S.boost?1.35:1),f.r*(.75+.4*th));});}
    root.updateMatrixWorld(true);gun.getWorldPosition(A);S.muzzle=[A.x-v.p[0],A.y-v.p[1],A.z-v.p[2]];
  }
  sync();
  return {root,body,wheels:[],sync,paint:mats.suit,hands:sides.map(l=>l.hand),bells,dispose(){for(const m of skins)m.geometry.dispose();for(const k in mats)mats[k].dispose();cone.dispose();for(const f of fire)f.m.dispose();skeleton.dispose();}};
}
