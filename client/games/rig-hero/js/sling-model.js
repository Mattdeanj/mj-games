// SpiderMan. Ring sections in bind space, one indexed skin for the suit and hardware.
import {cycleLength} from "./sling.js";
import * as T from "../vendor/three.module.min.js";
const {sin,cos,min,max,PI}=Math;
const blue=0x113d82, ember=0xd11025, dark=0x101222;
// One atlas for the whole skin. The side seam leaves the two spiders uninterrupted.
function suitMap(low){
  if(typeof document==="undefined")return null;
  const canvas=document.createElement("canvas"),size=low?512:1024;
  canvas.width=canvas.height=size;
  const g=canvas.getContext("2d"),red="#d11025",blue="#113d82",ink="#101222";
  g.scale(size/1024,size/1024);
  function fill(path,c){g.fillStyle=c;g.fill(new Path2D(path));}
  function web(x,y,w,h,n,step){
    g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
    g.fillStyle=red;g.fillRect(x,y,w,h);
    g.strokeStyle="#450f20";g.lineWidth=1.8;g.beginPath();
    const dx=w/n;
    for(let i=0;i<n;i++){
      const a=x+i*dx;
      g.moveTo(a,y);g.lineTo(a,y+h);
      for(let b=y;b<y+h;b+=step){
        g.moveTo(a,b);g.quadraticCurveTo(a+dx/2,b+step*.27,a+dx,b);
      }
    }
    g.stroke();g.restore();
  }
  function spider(x,y,k,c){
    g.save();g.translate(x,y);g.scale(k,k);
    for(const s of [-1,1]){
      g.save();g.scale(s,1);
      fill("M-1 -13 L6 -18 5 -12 Q15 -6 9 5 L14 15 0 47 -1 47 Z",c);
      fill("M4 -6 L35 -20 27 -44 15 -57 34 -44 44 -17 10 -3 Z M6 -3 L53 -12 64 -18 56 -47 42 -62 62 -48 73 -14 57 -5 8 0 Z M7 1 L50 4 76 20 60 59 40 130 52 53 65 23 48 11 7 4 Z M6 4 L39 22 31 63 19 135 23 60 30 25 7 8 Z",c);
      g.restore();
    }
    g.restore();
  }
  web(0,0,1024,512,24,38);
  fill("M0 92 Q90 214 189 201 L198 374 H0 Z M512 92 Q422 214 323 201 L314 374 H512 Z M512 92 Q630 47 768 64 Q906 47 1024 92 V374 H512 Z",blue);
  fill("M0 410 H170 L256 445 342 410 H1024 V512 H0 Z",blue);
  spider(256,146,.82,ink);spider(768,164,1.31,"#ff2433");
  web(512,512,512,512,16,45);
  fill("M512 514 H1024 V710 L860 672 768 693 676 672 512 710 Z",blue);
  // Mask spokes converge between the lenses. Scalloped rings follow the brow and jaw.
  g.save();g.translate(256,773);g.beginPath();g.rect(-256,-261,512,512);g.clip();
  g.fillStyle=red;g.fillRect(-256,-261,512,512);
  g.scale(1,1.85);g.lineWidth=1.55;g.strokeStyle="#380e1a";g.beginPath();
  for(let i=0;i<16;i++){
    const a=i*PI/8,b=a+PI/8;
    g.moveTo(9*cos(a),9*sin(a));g.lineTo(315*cos(a),315*sin(a));
    for(let r=10;r<310;r+=26){
      g.moveTo(r*cos(a),r*sin(a));
      g.quadraticCurveTo(.9*r*cos((a+b)/2),.9*r*sin((a+b)/2),r*cos(b),r*sin(b));
    }
  }
  g.stroke();g.restore();
  // Regular cells at the nape, with a shared centre line at the rear seam.
  for(const x of [0,384])web(x,512,128,512,4,47);
  for(const s of [-1,1]){
    g.save();g.translate(256,773);g.scale(s,1);
    fill("M7 1 Q25 -45 100 -105 C102 4 71 63 32 44 Q17 37 7 1",ink);
    fill("M17 1 Q34 -34 85 -74 C82 -4 62 41 35 28 Q24 23 17 1","#fafcff");
    g.restore();
  }
  g.fillStyle="#fff";g.fillRect(980,980,44,44);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

const V=T.Vector3,down=new V(0,-1,0);
export function buildKestrel(v,low=false){
  const root=new T.Group(),body=new T.Group(),bones=[],sides=[];
  root.add(body);
  function joint(parent,x,y,z=0){
    const b=new T.Bone();b.position.set(x,y,z);parent.add(b);bones.push(b);return b;
  }
  const hip=joint(body,0,.96),spine=joint(hip,0,.17),head=joint(spine,0,.46,-.02);
  const pos=[],idx=[],color=[],weights=[],joints=[],uv=[];
  const map=suitMap(low),seams=[];
  let panel=null;
  function section(b,c,rows,N=low?10:24){
    const base=pos.length/3;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0,mix=0,shade=c]=rows[j];
      for(let i=0;i<=N;i++){
        const a=i*2*PI/N-(panel?.offset||0),X=x+w*sin(a),Z=z-d*cos(a);
        pos.push(X,y,Z);if(panel)uv.push((panel.u+i/N*panel.w)/1024,1-(panel.v+(panel.top-y)*panel.scale)/1024);
        else uv.push(.98,.02);
        const col=new T.Color(panel&&map?0xffffff:shade);
        color.push(col.r,col.g,col.b);joints.push(bones.indexOf(b),max(0,bones.indexOf(b.parent)),0,0);weights.push(1-mix,mix,0,0);
        if(i===0)seams.push(base+j*(N+1));
        if(j&&i<N){const k=base+j*(N+1)+i,l=k+1;idx.push(k-N-1,k,l,l,l-N-1,k-N-1);}
      }
    }
  }
  function oval(b,c,x,y,z,w,h,d,n=low?6:12) {
    const rows=[];
    for(let i=0;i<=n;i++){const a=i*PI/n,k=sin(a);rows.push([y-h*cos(a),w*k,d*k,x,z]);}
    section(b,c,rows,low?8:16);
  }
  panel={u:0,w:1024,v:5,top:1.65,scale:620,offset:PI/2};
  section(spine,ember,[
    [.85,.055,.065,0,0,1],[.91,.14,.115,0,.012,1],[.99,.164,.12,0,.014,1],
    [1.04,.156,.108,0,0,.82,dark],[1.055,.158,.109,0,0,.74,ember],[1.065,.155,.106,0,0,.65,dark],
    [1.12,.143,.102,0,0,.48],[1.22,.158,.112,0,0,.14,blue],
    [1.32,.197,.133,0,0,0,blue],[1.39,.212,.144,0,-.005,0,ember],
    [1.46,.226,.13,0,0,0,ember],[1.495,.202,.106,0,0,0,ember],
    [1.53,.128,.087],[1.56,.074,.073],[1.65,.067,.068,0,-.02]]);
  panel={u:1,w:510,v:516,top:1.858,scale:1690,offset:PI};
  section(head,ember,[[1.565,.037,.04,0,-.079],[1.59,.068,.079,0,-.052],[1.63,.089,.104,0,-.031],
    [1.7,.104,.121,0,-.017],[1.755,.105,.122,0,-.012],[1.805,.091,.103,0,-.01],
    [1.84,.06,.069],[1.852,.035,.04],[1.858,0,0]]);
  for(const s of [-1,1]){
    const arm=joint(spine,s*.214,.315),elbow=joint(arm,0,-.311),hand=joint(elbow,0,-.269);
    const leg=joint(hip,.094*s,0),knee=joint(leg,0,-.447),foot=joint(knee,0,-.428);
    const x=s*.214,L=s*.094,fingers=[];
    panel={u:514,w:508,v:822,top:1.523,scale:-650,offset:PI};
    section(arm,blue,[[1.089,.025,.026,x],[1.13,.055,.058,x],[1.18,.059,.068,x],[1.27,.074,.09,x],[1.324,.072,.081,x],
      [1.37,.07,.081,x,0,.04,ember],[1.44,.083,.099,x,0,.07,ember],[1.478,.075,.088,x,0,.1,ember],[1.501,.056,.063,x-s*.006,0,.15,ember],[1.513,.028,.036,x-s*.012,0,.18,ember],[1.516,0,0,x-s*.014,0,.2,ember]]);
    panel={u:514,w:508,v:547,top:1.17,scale:1200,offset:PI};
    section(elbow,ember,[[.825,.032,.031,x],[.878,.047,.044,x],[.91,.049,.047,x,0,0,dark],[.921,.051,.048,x,0,0,ember],
      [.94,.05,.047,x],[1.036,.065,.07,x],[1.09,.059,.062,x,0,.13,blue],[1.14,.049,.051,x,0,.45,blue],[1.17,.015,.016,x,0,.65]]);
    panel=null;
    oval(elbow,dark,x,.879,-.042,.02,.012,.006);
    oval(hand,ember,x,.821,0,.035,.067,.047);
    for(let i=0;i<5;i++){
      const z=i===4?-.047:(i-1.5)*.021,y=i===4?.824:.78;
      const f=joint(hand,i===4?-s*.016:0,y-.865,z);fingers.push(f);
      oval(f,ember,x+f.position.x,y-.029,z,.012,i===2?.048:.04,.011,5);
    }
    section(leg,blue,[[.465,.03,.04,L],[.512,.065,.078,L],[.59,.07,.085,L],[.718,.092,.114,L],
      [.797,.101,.124,L],[.89,.098,.117,L,.01,.08,blue],[.963,.087,.098,L,.01,.25,blue],[1.014,.057,.075,L,0,.5,blue]]);
    panel={u:514,w:508,v:521,top:.564,scale:890,offset:PI};
    section(knee,blue,[[.05,.048,.05,L],[.135,.045,.055,L],[.214,.049,.067,L,.01,0,ember],[.32,.066,.083,L,.016,0,ember],
      [.359,.07,.088,L,.016,0,ember],[.37,.07,.087,L,.016,0,blue],[.42,.065,.08,L,.012],[.49,.061,.068,L,0,.18],[.547,.054,.062,L,0,.48],[.564,.02,.02,L,0,.7]]);
    panel=null;
    section(foot,dark,[[.002,.001,.002,L,-.061],[.003,.057,.13,L,-.061],[.016,.065,.144,L,-.063],[.032,.066,.142,L,-.064,0,ember],
      [.048,.065,.139,L,-.06,0,ember],[.069,.062,.127,L,-.05,0,ember],[.1,.054,.077,L,-.013,0,ember],[.14,.042,.051,L,0,0,ember]]);
    sides.push({s,arm,elbow,hand,leg,knee,foot,fingers});
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,n] of [["position",pos,3],["color",color,3],["skinWeight",weights,4],["uv",uv,2]])geo.setAttribute(name,new T.Float32BufferAttribute(data,n));
  geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(joints,4));geo.setIndex(idx);geo.computeVertexNormals();
  // Average the split UV seam normals so no vertical highlight splits the suit.
  const normal=geo.attributes.normal;
  for(let j=0;j<seams.length;j++){
    const a=seams[j],b=(seams[j+1]??normal.count)-1;
    const n=new V().fromBufferAttribute(normal,a).add(new V().fromBufferAttribute(normal,b)).normalize();
    for(const i of [a,b])normal.setXYZ(i,n.x,n.y,n.z);
  }
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.56,metalness:.05});
  if(!low)mat.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 knit;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nknit=uv;");
    shader.fragmentShader="varying vec2 knit;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec2 thread=knit*vec2(1800.,2100.);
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
  // Solve the leg from a shoe path in character space. During support the
  // ankle moves rearwards at ground speed. After toe-off it folds under
  // the pelvis before the knee leads the foot into the next step.
  const ease=x=>{x=min(1,max(0,x));return x*x*(3-2*x);};
  const mix=(a,b,t)=>a+(b-a)*t;
  let motion=0,groundBlend=0,tilt=0,nose=0;
  function stride(l,cycle,speed,walk,run,sprint,brace){
    const {leg,knee,foot,s}=l;
    const length=cycleLength(speed);
    const stance=mix(.56,min(.4,.9/length),run);
    const reach=length*stance,front=reach*mix(.47,.38,run);
    const rear=reach-front,heel=.14-.09*run,toe=.38+.39*run;
    let z,lift=0,pitch;
    if(cycle<stance){
      const k=cycle/stance;
      z=cycle*length-front;
      pitch=heel*(1-ease(k/.25))-toe*ease((k-.58)/.42);
    }else{
      const k=(cycle-stance)/(1-stance);
      const fold=sin(PI*k);
      // Hermite tangents keep the shoe moving backwards through both contacts.
      const tangent=length*(1-stance);
      z=mix(rear,-front,ease(k))+tangent*k*(1-k)*(1-2*k)*.68;
      lift=fold*fold*(.067+run*(.24+.13*cos(PI*k))+.065*sprint);
      pitch=mix(-toe,heel,ease((k-.26)/.61))-.41*run*fold*fold;
    }
    const moving=walk*(1-brace);
    z=mix(-s*.085+.048*brace,z,moving);
    pitch*=moving;
    // The boot pivots on the front or rear edge of its sole.
    const ankle=.082*cos(pitch)+max(.069*sin(pitch),-.191*sin(pitch))+lift*moving;
    const dy=hip.position.y-ankle;
    const dx=s*(.061*(1-moving)+.058*brace-.027*moving)-hip.position.x;
    const drop=Math.hypot(dx,dy),a=.447,b=.428;
    const d=min(a+b-.0002,Math.hypot(drop,z));
    const thigh=Math.atan2(-z,drop)+Math.acos(min(1,(a*a+d*d-b*b)/(2*a*d)));
    const flex=-Math.acos(max(-1,min(1,(d*d-a*a-b*b)/(2*a*b))));
    const roll=Math.atan2(dx,dy);
    leg.quaternion.slerp(Q.setFromEuler(E.set(thigh,0,roll,"ZXY")),groundBlend);
    knee.quaternion.slerp(Q.setFromEuler(E.set(flex,0,0,"XYZ")),groundBlend);
    // Undo shin orientation to keep the soles level across the width of the stance.
    Q.setFromEuler(E.set(pitch,-s*(.17-.13*moving),0,"YXZ"));
    Q.premultiply(ankleQ.copy(leg.quaternion).invert());
    Q.premultiply(ankleQ.copy(knee.quaternion).invert());
    foot.quaternion.slerp(Q,groundBlend);
  }
  const ankleQ=new T.Quaternion();
  // He hangs from a web by his hand, so his whole body lies along it: behind it on the way down, under it at the bottom, feet first going up.
  // lean: which way his head end points (right, back), eased. arc: -1 coming down, 0 at the bottom, 1 at the top of the way up.
  const up=new V(0,1,0),lean=new V(0,1,0),leanQ=new T.Quaternion();
  let arc=0,held=0,loose=0,trick=0,spin=0,hung=false,blow=0,struck=0;
  const keep=(a,b,k)=>a+(b-a)*k;
  function hang(S,dt,riding){
    const w=!S.ground&&!S.wall&&!S.wallrun&&(S.web[0]||S.web[1]),both=S.web[0]&&S.web[1];
    const c=cos(S.yaw),d=sin(S.yaw),fwd=v.v[0]*d-v.v[2]*c,on=!!w&&!both&&!(S.burst>0);
    let x=0,z=0,y=1,rate=9;
    if(on){
      const X=w.point[0]-v.p[0],Y=w.point[1]-v.p[1],Z=w.point[2]-v.p[2],r=Math.hypot(X,Y,Z)||1;
      x=(X*c+Z*d)/r*.5;z=(Z*c-X*d)/r*.9;y=max(.55,Y/r);
      const k=(Z*c-X*d)/max(6,Y);arc+=(max(-1,min(1,k*(k>0?2.1:1.25)))-arc)*(1-Math.exp(-13*dt));
    }else if(riding&&S.ride?.m){
      // Square to the roof he is on, however the car leans.
      const m=S.ride.m;x=m[3]*c+m[5]*d;z=m[5]*c-m[3]*d;y=max(.3,m[4]);rate=22;
    }else if(!S.ground&&!S.wall&&!S.wallrun&&!S.dive&&!riding&&!S.flip){
      // Let go: he goes the way he flies, chest up as he rises, over and head down as he falls.
      z=-max(-.35,min(.75,.22-v.v[1]*.028))*min(1,Math.abs(fwd)/12);rate=5;
    }
    lean.lerp(A.set(x,y,z).normalize(),1-Math.exp(-rate*dt)).normalize();leanQ.setFromUnitVectors(up,lean);
    held+=((on?1:0)-held)*(1-Math.exp(-14*dt));
    const air=!S.ground&&!S.wall&&!S.wallrun&&!riding;
    loose=air&&!w&&!S.dive&&!S.flip?loose+dt:0;
    // Every other time he is thrown well up, he turns over once in the air.
    if(hung&&!w&&air)trick++;
    if(loose>.16&&loose-dt<=.16&&trick%2===1&&v.v[1]>7&&!spin)spin=.001;
    if(spin){spin+=dt/(w?.28:.62);if(spin>=1||!air)spin=0;}
    hung=!!w&&air;
    return on;
  }
  function sync(){
    const t=v.time||0,S=v.tracks,dt=prev<0?1:max(0,t-prev),blend=1-Math.exp(-19*dt);prev=t;
    const pose=(b,x,y=0,z=0)=>b.quaternion.slerp(Q.setFromEuler(E.set(x,y,z,"XYZ")),blend);
    root.position.fromArray(v.p);root.quaternion.fromArray(v.q);
    // Along a wall he runs with his feet on it, leaning out over the street. Diving, he goes where he is falling, head first.
    const W=S.wallrun,side=W?W.side||(W.nx*cos(S.yaw)+W.nz*sin(S.yaw)<0?1:-1):0;
    tilt+=(side*.85-tilt)*blend;nose+=((S.dive?-PI/2-Math.atan2(-v.v[1],Math.hypot(v.v[0],v.v[2])):0)-nose)*(1-Math.exp(-9*dt));
    const riding=S.ride||S.onRoof,swinging=hang(S,dt,riding);
    body.quaternion.setFromEuler(E.set(0,0,tilt)).premultiply(leanQ);
    // (about his middle, but on a roof about his feet)
    if(riding)body.position.set(0,-v.cgH,0);else body.position.set(0,-v.cgH,0).applyQuaternion(body.quaternion);
    const sitting=!!S.perch&&!(S.perch.t<1);
    const wall=S.wall,air=!S.ground&&!wall&&!W,ground=!wall&&!air&&!S.flip,phase=S.phase;
    const rip=S.rip>0?sin(PI*S.rip/.5):0;
    // On a roof, three blows in turn: a right, a left, and both fists together. back: how far he has reared up for it. down: how far
    // it has gone in (it lands at .17: js/sling-combat.js).
    if(S.punch>struck+.1)blow++;struck=S.punch;
    const hit=riding&&S.punch>0,both=hit&&blow%3===0,main=blow%3===2?0:1,at=hit?(.41-S.punch)/.24:0;
    const down_=hit?ease((at-.66)/.3)*(1-ease((at-1.25)/.5)):0,back=hit?ease(at/.5)*(1-ease((at-.66)/.3)):rip*.6;
    const quick=hit||rip?1-Math.exp(-42*dt):blend;
    // On the ground: a straight right, feet planted against a charge, or a car on the end of both webs.
    const jab=!riding&&!wall&&S.punch>0?sin(PI*min(1,S.punch/.41)):0,firm=!riding&&S.brace?1:0,haul=S.haul||S.swinging;
    const speed=riding||sitting?0:min(12,Math.hypot(v.v[0],v.v[2]));
    motion+=((ground?speed:0)-motion)*(1-Math.exp(-dt*20));
    const walk=ease(motion/1.2),run=ease((motion-1.55)/2.3),sprint=ease((motion-7)/5);
    groundBlend=ground?min(1,groundBlend+dt*10):0;
    const brace=ground?sitting?1.5+.1*S.charge:max(S.charge,S.land*2,firm*.8,haul?.55:0,jab*.3):0,kick=S.kick>0,fly=S.burst>0;
    const move=walk*(1-brace),breath=sin(t*2.25);
    // Lead the shorter support phase and account for arm smoothing at speed.
    const strideBeat=cos(phase+.32+1.11*run+.22*sprint);
    const shift=sin(t*1.38)*.009+.014;
    hip.position.x=ground?mix(shift*(1-brace),(.024-.014*run)*cos(phase-1.18),move):0;
    const walkHeight=.902-.026*cos(phase*2);
    const runHeight=.887-.048*cos(phase*2-1.32);
    const height=ground?mix(.936+.003*breath,mix(walkHeight,runHeight,run),move)-.29*brace:.96;
    const roofed=riding&&!kick&&!fly;
    if(roofed)hip.position.y+=(.37+(both?.36:.17)*back-.05*down_+.012*breath-hip.position.y)*quick;
    else hip.position.y+= (height-hip.position.y)*(ground?groundBlend:blend);
    hip.position.z+=((roofed?.27-.17*back:0)-hip.position.z)*blend;
    hip.rotation.x=(S.flip>0?2*PI*S.flip/.52:0)+nose+(spin?2*PI*ease(spin):0);
    const lean=move*(.075+.16*run+.095*sprint);
    const twist=ground?mix(.105,-strideBeat*(.14+.13*run),move):0;
    if(roofed){
      // Low on all fours, chest over his hands, looking up over the bonnet.
      const turn=hit&&!both?(main?-1:1):0;
      spine.quaternion.slerp(Q.setFromEuler(E.set(-1.38+(both?1.5:.72)*back-.06*down_,turn*(.75*back-.5*down_),0,"XYZ")),quick);
    }else if(air&&!fly&&!kick&&!S.dive){
      const tuck=1-Math.abs(arc);
      pose(spine,swinging?-.12-.34*tuck+.16*max(0,-arc):spin?-.75:-.12,(S.web[0]?-1:S.web[1]?1:0)*.34*held,0);
    }else pose(spine,wall?-.21:S.dive?-.08:sitting?-.78+.02*breath:kick?.45:fly?-1.04:firm?-.5:haul?.12:-.05-.32*jab-lean-.59*brace+.012*breath+(S.hurt||0),twist+.55*jab+.5*rip,ground?-.027*(1-move)+.035*move*sin(phase):0);
    pose(head,roofed?1.02-.7*back:air&&!fly&&!kick&&!S.dive?swinging?.1+.3*(1-Math.abs(arc))+.25*max(0,-arc):spin?-.2:.2:wall?.18:S.dive?.5:sitting?.62:kick?-.32:fly?.72:  .05+lean*.84+.32*brace,-twist*.87+.046*sin(t*1.6)*(1-walk));
    for(const [i,l] of sides.entries()){
      const {arm,elbow,hand,leg,knee,foot,s}=l,f=s*sin(phase),w=S.web[i]||S.haul&&{point:S.haul.p};
      let thigh=.12,bend=-.24;
      const lead=S.web[1]?s:S.web[0]?-s:trick%2?s:-s;      // the leg on the side of the web leads
      if(air){
        if(swinging){
          // Trailing behind on the way down, knees up through the bottom, kicked out in front at the top.
          const a=max(0,-arc),b=max(0,arc),c=1-a-b;
          thigh=a*(-.3+.3*lead)+c*(.95+.45*lead)+b*(1.15+.3*lead);bend=-(a*(.75+.35*lead)+c*(1.6+.25*lead)+b*(.35-.25*lead));
        }else if(spin){thigh=1.75;bend=-2.1;}
        else {const f=max(0,min(1,.5-v.v[1]*.05));thigh=keep(.75+.6*lead,-.1+.45*lead,f);bend=-keep(1.35+.2*lead,.75+.3*lead,f);}
      }
      if(fly){thigh=-.98+.29*s;bend=-.39;}
      if(S.dive){thigh=-.12-.1*s;bend=-.16-.12*s;}
      if(kick){thigh=1.4+s*.19;bend=s>0?-.12:-.87;}

      if(wall){
        const mantle=min(1,wall.mantle||0),reach=s*cos(phase),lift=.085*max(0,reach);
        plant(leg,knee,.255*s,-.52+.16*f+mantle*(s>0?.42:.14),-.238+lift,s,false,blend);
        plant(arm,elbow,.31*s,.78-.148*f-.66*mantle,-.30+.085*max(0,-reach),s,true,blend);
        pose(foot,.74);pose(hand,-.15);for(const finger of l.fingers)pose(finger,0);continue;
      }
      if(roofed){
        const H=-v.cgH,mine=hit&&(both||i===main),pull=rip;
        plant(leg,knee,.3*s,H+.085,.3+.07*s,s,false,quick);
        // The sole flat on the roof, toes out.
        Q.setFromEuler(E.set(-.1,-s*.5,0,"YXZ")).premultiply(ankleQ.copy(leg.quaternion).invert()).premultiply(ankleQ.copy(knee.quaternion).invert());foot.quaternion.slerp(Q,quick);
        const shot=i===1&&S.fire>0,throwing=S.throwTime>0;
        if(shot||throwing){pose(arm,throwing?(i?2.9:1.7):2.5,0,s*.14);pose(elbow,.1);}
        else if(mine){
          // Up behind his head, then straight down through the roof.
          const u=back,k=down_,rest=max(0,1-u-k),x=both?.07*s:.05*s;
          plant(arm,elbow,rest*.36*s+u*(both?.16:.42)*s+k*x,rest*(H+.07)+u*(both?.95:.6)+k*(H-.02),rest*-.33+u*(both?-.05:.3)+k*-.36,s,true,quick);
        }else if(pull)plant(arm,elbow,.2*s,H+.06+.5*pull,-.34+.3*pull,s,true,quick);
        else plant(arm,elbow,.38*s,H+.07,-.32-.07*s,s,true,quick);
        if(w&&!mine){/* a web from up here: the hand goes to it below */}
        pose(hand,mine||pull?0:1.25);for(const finger of l.fingers)pose(finger,0,0,mine||pull?-s*1.5:0);
        if(!w)continue;
      }else if(ground&&!kick&&!fly){
        const cycle=(phase/(2*PI)+(i?0:.5))%1;
        stride(l,cycle,speed,walk,run,sprint,brace);
      }else{
        pose(leg,thigh,0,s*.1);pose(knee,bend);pose(foot,-.45);
      }
      if(w){
        arm.getWorldPosition(A);arm.parent.getWorldQuaternion(Q).invert();
        B.fromArray(w.point).sub(A).normalize().applyQuaternion(Q);
        arm.quaternion.slerp(Q.setFromUnitVectors(down,B),blend);
        pose(elbow,swinging?.1+.55*(1-Math.abs(arc)):.08);
      }else if(swinging){
        // The free hand: out behind him, up to the web for the pull through the bottom, then reaching for the next one.
        const a=max(0,-arc),b=max(0,arc),c=1-a-b;
        pose(arm,a*-.75+c*.75+b*1.9,0,s*(a*.75+c*.3+b*.45));pose(elbow,a*.35+c*1.25+b*.3);
      }else if(air&&spin){
        pose(arm,1.2,0,s*.2);pose(elbow,1.5);
      }else{
        const shot=i===1 && S.fire>0,throwing=S.throwTime>0;
        if(sitting&&!shot&&!throwing){
          // One hand down between his feet, the other on his knee.
          if(i)plant(arm,elbow,.03,-v.cgH+.07,-.24,s,true,blend);else{pose(arm,.55,0,s*.2);pose(elbow,.75);}
        }else if(S.dive&&!shot){
          pose(arm,-.5,0,s*.36);pose(elbow,.12);
        }else if(kick){
          pose(arm,-.93+s*.48,s*.4,s*.75);
          pose(elbow,.94+s*.24);
        }else if(firm&&!shot&&!throwing){
          // Both palms out in front.
          pose(arm,1.5,s*.1,s*.14);pose(elbow,.34);
        }else if(jab&&!shot&&!throwing){
          pose(arm,i?.3+1.25*jab:.5,s*.1,s*.16);pose(elbow,i?1.5-1.42*jab:1.5);
        }else if(ground&&!shot&&!throwing){
          const swing=s*strideBeat;
          const elbowBend=.28+move*(.15+run*.92+.12*sprint)-.21*move*swing;
          pose(arm,-.105-.06*s-.012*breath-move*(.07+run*.16+swing*(.36+.47*run)),s*(.13+.08*run),s*(.115+.035*s+.04*move));
          pose(elbow,elbowBend,0,-s*(.052+.11*move));
        }else{
          pose(arm,throwing?(i?2.56:1.11):shot?1.78:fly?2.63:air?(i===trick%2?1.5:-.5):-.11-f*run*.89,0,s*(fly?.29:air?.85:.14));
          pose(elbow,throwing?(i?.44:.16):shot||fly?.05:.24+.93*min(1,(v.speed||0)/8));
        }
      }
      pose(hand,w?.13:.05);for(const f of l.fingers)pose(f,0,0,w?0:-s*(kick?1.16:ground?.42+.37*move:.83));
    }
    root.updateMatrixWorld(true);
  }
  sync();
  return {root,body,wheels:[],sync,paint:mat,hands:sides.map(l=>l.hand),dispose(){map?.dispose();geo.dispose();mat.dispose();skin.skeleton.dispose();}};
}
