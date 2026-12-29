// node tools/rig-hero/exhaust-clip.mjs /tmp/open after exhaust-shot.mjs.
// Offline volume render. Cast camera rays through two turbulent hot gas jets,
// then blend with the two lighting passes. Only a silent movie goes to the phone.
import { readFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { Matrix4, Vector3 } from "three";
const dir = process.argv[2] || "/tmp/open", size = 1080;
const { tips, view, projection } = JSON.parse(readFileSync(dir+"/scene.json"));
const camera = new Matrix4().fromArray(view).invert(), eye = new Vector3().setFromMatrixPosition(camera);
const inverse = camera.clone().multiply(new Matrix4().fromArray(projection).invert());
const passes = [0,1].map(i => execFileSync("ffmpeg", ["-v","error","-i",dir+"/rear"+i+".png","-f","rawvideo","-pix_fmt","rgb24","-"],{maxBuffer:5e6}));
const movie = spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pixel_format","rgb24","-video_size","1080x1080","-framerate","30","-i","-","-an","-c:v","libx264","-threads","4","-crf","16","-pix_fmt","yuv420p","-movflags","+faststart",process.argv[3] || "client/games/rig-hero/art/exhaust.mp4"],{stdio:["pipe","inherit","inherit"]});
const done = once(movie,"exit");
let seed=29;
const noiseTable=Float32Array.from({length:64**3},()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2147483648-1);
const mix=(a,b,t)=>a+(b-a)*t, clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>x*x*(3-2*x);
function noise(x,y,z){
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z), u=ease(x-a),v=ease(y-b),w=ease(z-c);
  const i=a&63,j=(a+1)&63,k=(b&63)<<6,l=((b+1)&63)<<6;
  const slice=h=>mix(mix(noiseTable[h+k+i],noiseTable[h+k+j],u),mix(noiseTable[h+l+i],noiseTable[h+l+j],u),v);
  return mix(slice((c&63)<<12),slice(((c+1)&63)<<12),w);
}
const times=[.98,1.30,1.86,1.95], sizes=[.46,.57,.73,.43];
function burst(t) {
  const idx=times.findLastIndex(a=>t>=a);
  if(idx<0)return [0,0];
  const age=t-times[idx], amplitude=clamp(1-age/.148);
  return [sizes[idx]*Math.min(1,.27+age*19)*Math.sqrt(amplitude),Math.sqrt(amplitude)];
}
const rays=[];
for(let py=455;py<920;py++)for(let px=0;px<815;px++){
  const d=new Vector3(2*(px+.5)/size-1,1-2*(py+.5)/size,0).applyMatrix4(inverse).sub(eye);
  const a=d.x/d.z,b=d.y/d.z;
  rays.push([3*(py*size+px),eye.x+a*(tips[0][2]-eye.z),eye.y+b*(tips[0][2]-eye.z)-tips[0][1],a,b]);
}
// Pre-roll from the ignition tap so playback only needs the original user gesture.
for(let k=0;k<24;k++)if(!movie.stdin.write(passes[0]))await once(movie.stdin,"drain");
const frame=Buffer.alloc(size*size*3), glow=new Float32Array(size*size);
for(let f=0;f<40;f++){
  const t=.8+f/30, [len,power]=burst(t), [len2,power2]=burst(t-.014);
  const light=.80*Math.max(power,power2)+.2*burst(t-.038)[1];
  glow.fill(0);
  for(let i=0;i<frame.length;i++)frame[i]=mix(passes[0][i],passes[1][i],light);
  for(const [i,X,Y,dx,dy] of rays){
    let red=0,green=0,blue=0;
    for(let tip=0;tip<2;tip++){
      const x0=X-tips[tip][0], length=tip?len2*.88:len, heat=tip?power2:power;
      if(!length || x0>.08 || x0+length*dx<-.19 || Math.abs(Y)>.19)continue;
      const from=Math.max(0,(-.16-x0)/dx),to=Math.min(length,(.16-x0)/dx);
      for(let z=from;z<to;z+=.004){
        const q=z/length,x=x0+dx*z,y=Y+dy*z-.058*z*z;
        const spread=.032+.101*z;
        if(x*x+y*y>spread*spread*3.1)continue;
        const adv=z*14-t*26, a=x*22+tip*7, b=y*22;
        const warp=noise(a*.42,b*.42,adv*.57);
        const eddy=noise(a+warp,b+warp,adv)+.52*noise(2*a,2*b,adv*2.4)+.21*noise(5*a,5*b,adv*5);
        const r=Math.hypot(x+z*.08*warp,y+z*.067*noise(adv,b*.48,a*.6))/spread;
        const front=1-r-.54*q+(.16+.64*q)*eddy;
        const flameSheet=Math.exp(-Math.abs(front-.13)*13);
        const density=(clamp(front*4)*.76+1.6*flameSheet)*clamp((1-q)*12);
        const core=clamp((.86-r-.76*q+.29*eddy)*2);
        const base=clamp(1-z/.105);
        const e=density*heat*(1-.59*q)*.056;
        red+=e*(1.8-1.66*base);green+=e*(.105+core*1.08+base*.45+flameSheet*.29);blue+=e*(.005+core**3*.49+base*2.55);
      }
    }
    if(red>0){
      glow[i/3]=red;
      frame[i]=255-(255-frame[i])*Math.exp(-red*red*2.9);
      frame[i+1]=255-(255-frame[i+1])*Math.exp(-green*1.95);
      frame[i+2]=255-(255-frame[i+2])*Math.exp(-blue*1.5);
    }
  }
  // Scatter emission through the lens. Three separable box passes approximate a Gaussian.
  const scratch=new Float32Array(glow.length);
  for(const r of [6,11,21]){
    for(let y=0;y<size;y++){
      let sum=0;
      for(let x=-r;x<size;x++){
        if(x+r<size)sum+=glow[y*size+x+r];
        if(x>r)sum-=glow[y*size+x-r-1];
        if(x>=0)scratch[y*size+x]=sum/(2*r+1);
      }
    }
    for(let x=0;x<size;x++){
      let sum=0;
      for(let y=-r;y<size;y++){
        if(y+r<size)sum+=scratch[(y+r)*size+x];
        if(y>r)sum-=scratch[(y-r-1)*size+x];
        if(y>=0)glow[y*size+x]=sum/(2*r+1);
      }
    }
  }
  for(let j=0;j<glow.length;j++){
    const g=glow[j];
    if(g<.001)continue;
    for(let c=0;c<3;c++)frame[j*3+c]=255-(255-frame[j*3+c])*Math.exp(-g*(c===0?.52:c===1?.17:.045));
  }
  if(!movie.stdin.write(frame))await once(movie.stdin,"drain");
}
movie.stdin.end();
if((await done)[0])throw Error("encoding failed");
