// Rest-space proportions. Keep weights sampled at the original points so tack,
// lids and sculpted details stay registered with the moving skin at both LODs.
import { step, hex, horn } from "./sculpt.mjs";
export function proportions(toy) {
  return ([x,y,z]) => {
    if (z > -.52 && z < .6 && y > 2.12) {
      // Enlarge only above the neckline, leaving shoulder pivots untouched.
      const t=step(2.145,2.225,y), w=1+t*(toy ? .47 : .67);
      return [x*w,y+(y-2.15)*t*(toy ? .49 : .33),-.06+(z+.06)*(1+t*.29)];
    }
    const head=step(-.93,-1.23,z), chest=step(-.25,-.58,z)*step(-1.2,-.93,z)*step(.76,1.2,y);
    if(toy && y<.86){
      // Flare around each sole without moving its contact point.
      const side=Math.sign(x), front=z<0, a=front ? .155 : .15,b=front ? -.58 : .51;
      const t=step(.29,.11,y), k=1+.8*t-.18*step(.86,.65,y)*(1-t);
      return [side*a+(x-side*a)*k,y*(1+.42*step(.24,.1,y)),b+(z-b)*(1+.56*t)];
    }
    const muzzle=head*step(-1.34,-1.54,z);
    return [x*(1+chest*(toy ? .06 : .24)+head*(toy ? .32 : .18)+muzzle*(toy ? .34 : .12)),y+(y-1.77)*head*(toy ? -.04 : .04),z+(z+1.22)*head*(toy ? -.20 : -.03)];
  };
}
export function seam(bits,bone,a,b,r,color,far=false){
  const d=b.map((x,i)=>x-a[i]),len=Math.hypot(...d);
  bits.push({mesh:horn(a,d.map(v=>v/len),[0,.00001,.00001],len,r,{n:6,m:2,tip : .94}),colour:[...hex(color),.48],bone,far});
}
