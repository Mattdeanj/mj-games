// Kestrel. Ring sections in bind space, one indexed skin for the suit and hardware.
import * as T from "../vendor/three.module.min.js";
const {sin,cos,min,max,PI}=Math;
const navy=0x152943, blue=0x244f75, ember=0xe73322, gold=0xffae41, dark=0x081323, white=0xa7f8ff;
const V=T.Vector3,down=new V(0,-1,0);
export function buildKestrel(v,low=false){
  const root=new T.Group(),body=new T.Group(),bones=[],sides=[];
  root.add(body);
  function joint(parent,x,y,z=0){
    const b=new T.Bone();b.position.set(x,y,z);parent.add(b);bones.push(b);return b;
  }
  const hip=joint(body,0,.96),spine=joint(hip,0,.17),head=joint(spine,0,.46,-.02);
  const pos=[],idx=[],color=[],weights=[],joints=[],uv=[];
  function section(b,c,rows,N=low?10:24){
    const base=pos.length/3;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0,mix=0,shade=c]=rows[j];
      for(let i=0;i<N;i++){
        const a=i*2*PI/N,X=x+w*sin(a),Z=z-d*cos(a);
        pos.push(X,y,Z);uv.push(i/N,y);
        const col=new T.Color(typeof shade==="function"?shade(X,y,Z,a):shade);
        color.push(col.r,col.g,col.b);joints.push(bones.indexOf(b),max(0,bones.indexOf(b.parent)),0,0);weights.push(1-mix,mix,0,0);
        if(j){const k=base+j*N+i,l=base+j*N+(i+1)%N;idx.push(k-N,k,l,l,l-N,k-N);}
      }
    }
  }
  function oval(b,c,x,y,z,w,h,d,n=low?6:12) {
    const rows=[];
    for(let i=0;i<=n;i++){const a=i*PI/n,k=sin(a);rows.push([y-h*cos(a),w*k,d*k,x,z]);}
    section(b,c,rows,low?8:16);
  }
  section(spine,navy,[
    [.85,.055,.065,0,0,1],[.91,.14,.115,0,.012,1],[.99,.164,.12,0,.014,1],
    [1.04,.156,.108,0,0,.82,dark],[1.055,.158,.109,0,0,.74,gold],[1.065,.155,.106,0,0,.65,dark],
    [1.12,.143,.102,0,0,.48],[1.22,.158,.112,0,0,.14,blue],
    [1.32,.197,.133,0,0,0,navy],[1.39,.212,.144,0,-.005,0,ember],
    [1.46,.226,.13,0,0,0,ember],[1.495,.202,.106,0,0,0,ember],
    [1.53,.128,.087],[1.56,.074,.073],[1.65,.067,.068,0,-.02]]);
  section(head,ember,[[1.565,.037,.04,0,-.079],[1.59,.068,.079,0,-.052],[1.63,.089,.104,0,-.031],
    [1.7,.104,.121,0,-.017],[1.755,.105,.122,0,-.012],[1.805,.091,.103,0,-.01],
    [1.84,.06,.069],[1.852,.035,.04],[1.858,0,0]]);
  for(const s of [-1,1]){
    const arm=joint(spine,s*.214,.315),elbow=joint(arm,0,-.311),hand=joint(elbow,0,-.269);
    const leg=joint(hip,.094*s,0),knee=joint(leg,0,-.447),foot=joint(knee,0,-.428);
    const x=s*.214,L=s*.094,fingers=[];
    section(arm,navy,[[1.089,.025,.026,x],[1.13,.054,.057,x],[1.18,.059,.068,x],[1.27,.074,.09,x],[1.324,.072,.081,x],
      [1.37,.07,.081,x,0,.04,ember],[1.44,.083,.099,x,0,.07,ember],[1.49,.068,.076,x,0,.1,ember],[1.523,.012,.016,x,0,.2,ember]]);
    section(elbow,ember,[[.825,.032,.031,x],[.878,.047,.044,x],[.91,.049,.047,x,0,0,dark],[.921,.051,.048,x,0,0,gold],
      [.94,.05,.047,x],[1.036,.065,.07,x],[1.09,.059,.062,x,0,.13,navy],[1.14,.054,.054,x,0,.45,navy],[1.17,.015,.016,x,0,.65]]);
    oval(elbow,dark,x+s*.043,.933,0,.023,.079,.036);
    oval(elbow,white,x+s*.062,.927,0,.006,.041,.009);
    oval(hand,ember,x,.821,0,.035,.067,.047);
    for(let i=0;i<5;i++){
      const z=i===4?-.047:(i-1.5)*.021,y=i===4?.824:.78;
      const f=joint(hand,i===4?-s*.016:0,y-.865,z);fingers.push(f);
      oval(f,i===4?ember:dark,x+f.position.x,y-.029,z,.012,i===2?.048:.04,.011,5);
    }
    section(leg,blue,[[.465,.03,.04,L],[.512,.065,.078,L],[.59,.07,.085,L],[.718,.092,.114,L],
      [.797,.101,.124,L],[.89,.098,.117,L,.01,.08,navy],[.963,.087,.098,L,.01,.25,navy],[1.014,.057,.075,L,0,.5,navy]]);
    section(knee,navy,[[.05,.048,.05,L],[.135,.045,.055,L],[.214,.049,.067,L,.01,0,ember],[.32,.066,.083,L,.016,0,ember],
      [.359,.07,.088,L,.016,0,gold],[.37,.07,.087,L,.016,0,navy],[.42,.065,.08,L,.012],[.49,.061,.068,L,0,.18],[.547,.054,.062,L,0,.48],[.564,.02,.02,L,0,.7]]);
    oval(knee,dark,L,.493,-.053,.059,.084,.035);
    section(foot,dark,[[.003,.057,.13,L,-.061],[.016,.065,.144,L,-.063],[.032,.066,.142,L,-.064,0,gold],
      [.048,.065,.139,L,-.06,0,ember],[.069,.062,.127,L,-.05,0,ember],[.1,.054,.077,L,-.013],[.14,.042,.051,L]]);
    // Swept, inset optics and a split wing insignia on chest and back.
    for(const rim of [true,false]){
      const rows=[];
      for(let i=0;i<=14;i++){
        const t=i/14, k=sin(PI*t)**.65, X=.009+.089*t;
        rows.push([1.678+.076*t,(rim?.028:.022)*k,(rim?.015:.012)*k,s*X,-.135+.060*t*t-(rim?0:.006)]);
      }
      section(head,rim?dark:white,rows);
    }
    for(const back of [-1,1]) for(let j=0;j<2;j++){
      const rows=[];
      for(let i=0;i<=12;i++){
        const t=i/12,X=(.185-j*.055)*t;
        rows.push([1.319+.145*t-j*.057,(1-t)*.033,.009,s*X,back*(.139-.055*t*t-.012*j)-.005]);
      }
      section(spine,j?dark:gold,rows);
    }
    // Extra suit details use the same skin and material.
    // Raised brow rail and swept cheek vents follow the mask's elliptical section.
    if(!low){
      for(let j=0;j<3;j++){
        const rows=[];
        for(let i=0;i<=12;i++){
          const t=i/12,y=1.637+j*.011+.031*t,x=.047+.05*t;
          rows.push([y,.004*sin(t*PI),.004*sin(t*PI),x*s,-.028-.111*Math.sqrt(max(0,1-(x/.098)**2))]);
        }
        section(head,j===2?gold:dark,rows,6);
      }
      for(let j=0;j<2;j++){
        const rows=[];
        for(let i=0;i<=16;i++){
          const t=i/16;
          rows.push([1.736+.111*t,.004*sin(PI*t),.005*sin(PI*t),s*(.073-.048*t+j*.01),-.017-.12*Math.sqrt(max(0,1-((.073-.048*t+j*.01)/.105)**2-((.016+.111*t)/.133)**2))]);
        }
        section(head,j?dark:gold,rows,6);
      }
      // Reinforced seam over the outside of the quadriceps and forearm.
      for(const face of [-1,1]){
        section(leg,dark,[[.568,.001,.002,L+s*.065],[.688,.009,.017,L+s*.086,.025*face],[.78,.007,.014,L+s*.097,.036*face],[.85,.002,.005,L+s*.097,.027*face]],8);
        section(arm,gold,[[1.345,.001,.001,x+.07*s],[1.39,.005,.009,x+.075*s,face*.027],[1.432,.005,.01,x+.08*s,face*.023],[1.48,.002,.004,x+.071*s]],8);
      }
      for(let j=0;j<3;j++)oval(elbow,gold,x+s*.061,.918+.015*j,-.014,.005,.004,.005,4);
      oval(elbow,dark,x,.879,-.042,.025,.015,.008);
      oval(elbow,white,x,.879,-.049,.013,.008,.005);
    }
    sides.push({s,arm,elbow,hand,leg,knee,foot,fingers});
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,n] of [["position",pos,3],["color",color,3],["skinWeight",weights,4],["uv",uv,2]])geo.setAttribute(name,new T.Float32BufferAttribute(data,n));
  geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(joints,4));geo.setIndex(idx);geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.51,metalness:.18});
  if(!low)mat.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 knit;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nknit=uv;");
    shader.fragmentShader="varying vec2 knit;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec2 thread=knit*vec2(700.,1350.);
      float detail=1.-smoothstep(.8,3.,length(fwidth(thread)));
      diffuseColor.rgb*=1.+.13*detail*sin(thread.x+thread.y)*sin(thread.y-thread.x);
    `);
  };
  const skin=new T.SkinnedMesh(geo,mat);body.add(skin);root.updateMatrixWorld(true);
  skin.bind(new T.Skeleton(bones));skin.castShadow=skin.receiveShadow=true;skin.frustumCulled=false;
  const Q=new T.Quaternion(),E=new T.Euler(),A=new V(),B=new V();
  let prev=-1;
  // Analytic two-link solve. Place diagonal pairs on the contact plane,
  // lifting the travelling hand and foot clear during their recovery stroke.
  const pole=new V(),jointAim=new V(),tip=new V(),offset=new V();
  function plant(upper,lower,x,y,z,s,arm,blend){
    const a=lower.position.length(),b=arm?.269:.428;
    upper.getWorldPosition(A);root.localToWorld(tip.set(x,y,z));
    upper.parent.getWorldQuaternion(Q).invert();
    offset.copy(tip).sub(A).applyQuaternion(Q);
    const d=max(.01,min(a+b-.001,offset.length()));
    B.copy(offset).normalize();offset.copy(B).multiplyScalar(d);
    pole.set(s,arm?-.7:.37,arm?.44:-.4);
    pole.addScaledVector(B,-pole.dot(B)).normalize();
    const along=(d*d+a*a-b*b)/(2*d);
    jointAim.copy(B).multiplyScalar(along).addScaledVector(pole,Math.sqrt(max(0,a*a-along*along)));
    upper.quaternion.slerp(Q.setFromUnitVectors(down,B.copy(jointAim).normalize()),blend);
    B.copy(offset).sub(jointAim).normalize().applyQuaternion(Q.copy(upper.quaternion).invert());
    lower.quaternion.slerp(Q.setFromUnitVectors(down,B),blend);
  }
  function sync(){
    const t=v.time||0,S=v.tracks,dt=prev<0?1:max(0,t-prev),blend=1-Math.exp(-19*dt);prev=t;
    const pose=(b,x,y=0,z=0)=>b.quaternion.slerp(Q.setFromEuler(E.set(x,y,z)),blend);
    root.position.fromArray(v.p);root.quaternion.fromArray(v.q);body.position.y=-v.cgH;
    const wall=S.wall,air=!S.ground&&!wall,run=min(1,(v.speed||0)/8),phase=S.phase;
    const brace=S.ground?max(S.charge,S.land*2):0,kick=S.kick>0,fly=S.burst>0;
    hip.position.y=.96-.32*brace+(air||wall?0:.032*run*Math.abs(sin(phase)))+.003*sin(t*3);
    hip.rotation.x=S.flip>0?2*PI*S.flip/.52:0;
    pose(spine,wall?-.21:fly?-1.04:kick?.45:-.32*run-.6*brace+.021*sin(t*3)+(S.hurt||0),.16*sin(phase)*run);
    pose(head,wall?.18:fly?.72:.23*run+.32*brace,.08*sin(t*1.6));
    for(const [i,l] of sides.entries()){
      const {arm,elbow,hand,leg,knee,foot,s}=l,f=s*sin(phase),w=S.web[i];
      let thigh=.09+run*(.76*f+.24)+brace*1.03,bend=-.14-run*max(0,.88-s*cos(phase))-1.54*brace;
      if(air){thigh=.44+s*.46+.28*sin(t*4);bend=-.74-.31*s;}
      if(fly){thigh=-.98+.29*s;bend=-.39;}
      if(kick){thigh=1.4+s*.19;bend=s>0?-.12:-.87;}

      if(wall){
        const mantle=min(1,wall.mantle||0),reach=s*cos(phase),lift=.085*max(0,reach);
        plant(leg,knee,.255*s,-.52+.16*f+mantle*(s>0?.42:.14),-.238+lift,s,false,blend);
        plant(arm,elbow,.31*s,.78-.148*f-.66*mantle,-.30+.085*max(0,-reach),s,true,blend);
        pose(foot,.74);pose(hand,-.15);for(const finger of l.fingers)pose(finger,0);continue;
      }
      pose(leg,thigh,0,s*(.08+.22*brace));pose(knee,bend);pose(foot,air?-.45:-(thigh+bend)*.69);
      if(w){
        arm.getWorldPosition(A);arm.parent.getWorldQuaternion(Q).invert();
        B.fromArray(w.point).sub(A).normalize().applyQuaternion(Q);
        arm.quaternion.slerp(Q.setFromUnitVectors(down,B),blend);
        pose(elbow,.08);
      }else{
        const shot=i===1 && S.fire>0,throwing=S.throwTime>0;
        pose(arm,throwing?(i?2.56:1.11):shot?1.78:fly?2.63:air?.2+s*.54:-.11-f*run*.89,0,s*(fly?.29:air?1.03:.14));
        pose(elbow,throwing?(i?.44:.16):shot||fly?.05:.24+run*.93);
      }
      pose(hand,w?.13:.05);for(const f of l.fingers)pose(f,0,0,wall||w?0:-s*.83);
    }
    root.updateMatrixWorld(true);
  }
  sync();
  return {root,body,wheels:[],sync,paint:mat,hands:sides.map(l=>l.hand),dispose(){geo.dispose();mat.dispose();skin.skeleton.dispose();}};
}
