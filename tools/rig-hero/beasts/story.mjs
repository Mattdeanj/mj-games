// Rest-space proportions. Keep weights sampled at the original points so tack,
// lids and sculpted details stay registered with the moving skin at both LODs.
import { step, hex, horn } from "./sculpt.mjs";
export function proportions(toy) {
  return ([x,y,z]) => {
    if (z > -.52 && z < .6 && y > 2.12) {
      // Enlarge only above the neckline, leaving shoulder pivots untouched.
      const t=step(2.145,2.225,y), w=1+t*(toy ? .47 : .67);
      return [x*w,y+(toy?.01*step(2.345,2.365,y)*step(-.12,-.26,z):0)+(y-2.15)*t*(toy ? .49 : .33),-.06+(z+.06)*(1+t*.29)];
    }
    const head=step(-.89,-1.17,z)*step(1.09,1.30,y), chest=step(-.25,-.58,z)*step(-1.2,-.93,z)*step(.76,1.2,y);
    if(toy && y<.86){
      // Flare around each sole without moving its contact point.
      const side=Math.sign(x), front=z<0, a=front ? .155 : .15,b=front ? -.58 : .51;
      const t=step(.29,.11,y), k=1+1.04*t+.06*step(.86,.65,y)*(1-t);
      return [side*a+(x-side*a)*k,y*(1+.42*step(.24,.1,y)),b+(z-b)*(1+.76*t)];
    }
    // Rotate the poll and shorten the toy's face in its own coordinates.
    const dy=y-1.905,dz=z+1.215,angle=toy?.659:.814;
    const along=-dy*Math.sin(.942)-dz*Math.cos(.942), up=dy*Math.cos(.942)-dz*Math.sin(.942);
    const length=along*(toy?.79:.97), height=up*(toy?1.29:1.15);
    const ear=step(1.946,2.078,y)*step(-1.32,-1.2,z), nose=step(.29,.47,along);
    const spread=toy?.53+.41*nose:.34+.24*nose;
    const barrel=toy?.14*step(.7,.98,y)*step(1.58,1.28,y)*step(-.96,-.6,z):0;
    return [x*(1+barrel+(toy?0:.19)*step(-.56,-.87,z)*step(-1.27,-1.01,z)*step(1.15,1.47,y)+chest*(toy?.1:.24)+head*spread)+Math.sign(x)*head*ear*(toy?.078:.035),
      y+head*(-dy-length*Math.sin(angle)+height*Math.cos(angle)-(toy?.064:0)*ear),
      z+head*(-dz-length*Math.cos(angle)-height*Math.sin(angle))];
  };
}
export function seam(bits,bone,a,b,r,color,far=false){
  const d=b.map((x,i)=>x-a[i]),len=Math.hypot(...d);
  bits.push({mesh:horn(a,d.map(v=>v/len),[0,.00001,.00001],len,r,{n:6,m:2,tip : .94}),colour:[...hex(color),.48],bone,far});
}
