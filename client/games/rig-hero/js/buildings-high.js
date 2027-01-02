// High, and Medium where a town asks for it (Los Angeles, New York: small pictures, a sky worked out in place of the mirrored street). Wall coordinates run to the viewer's right, starting at a whole bay.
// The wall, the revealed openings and the hardware share the same metre grid.
import * as T from "../vendor/three.module.min.js";
import { SHINE } from "./shine.js";
import { POCKET, fetchSmall } from "./quality.js";

const widths = [1.7, 3.2, 2.9, 8, 3.6, 4.4, 11],
  floors = [3.9, 3.7, 3.8, 3.1, 2.9, 5.6, 6.5];
const names = [
  "Finch & Vale",
  "NORTH QUAY",
  "Elm & Ink",
  "COPPER KETTLE",
  "Two Sparrows",
  "PINE & LOOM",
  "Lowell Lane",
  "SALT & SEED",
  "Morrow & Co.",
  "JUNIPER PRESS",
  "Cedar House",
  "HAZEL ROW"
];
const trades = [
  "BOOKSELLERS",
  "OUTFITTERS",
  "PRINT SHOP",
  "BAKERY",
  "COFFEE",
  "TEXTILES",
  "FLORIST",
  "PROVISIONS",
  "TAILOR",
  "STATIONERY",
  "TEA ROOM",
  "LEATHER GOODS"
];
// Los Angeles: shops nobody runs, in the colours of a sunny street
const sunnyShops = [
  ["Tacos Lupita", "MARISCOS Y MAS", "#c8321f", "#fff3d6"],
  ["PACIFIC SURF", "BOARDS & WAX", "#0f6e8c", "#ffffff"],
  ["Golden Hour", "DINER", "#f1b632", "#5a1f12"],
  ["ECHO RECORDS", "NEW & USED VINYL", "#17181c", "#ff5a8a"],
  ["Cafe Paloma", "COFFEE & PAN DULCE", "#f3ead8", "#23524a"],
  ["CORNER LIQUOR", "COLD BEER ICE LOTTO", "#f4f1e6", "#c2211e"],
  ["LUCKY DONUTS", "OPEN 24 HOURS", "#ff8fb0", "#ffffff"],
  ["Second Act", "VINTAGE CLOTHING", "#3b2a4d", "#f6d17a"],
  ["BOARDWALK CYCLES", "RENT & REPAIR", "#1f7a5c", "#ffffff"],
  ["Noodle Alley", "RAMEN & BAO", "#1b1b1b", "#f04a2a"],
  ["JUICE STAND", "FRESH ALL DAY", "#ef6c1a", "#fff6d8"],
  ["Star Tailor", "SUITS FOR THE SCREEN", "#23345c", "#f4e3b4"]
];
// New York: a deli, a slice, a pair of shoes, and what the theaters need; nobody runs these either
const cityShops = [
  ["CORNER DELI", "BAGELS COFFEE LOTTO", "#17603a", "#ffe14a"],
  ["Sal & Rosa", "PIZZA BY THE SLICE", "#b3201d", "#ffffff"],
  ["CROSSTOWN NEWS", "PAPERS & MAGAZINES", "#15171c", "#f2c230"],
  ["The Copper Rail", "STEAKS & CHOPS", "#2a1712", "#e2a55c"],
  ["COBBLER BROS", "HEELS WHILE YOU WAIT", "#e9e4d6", "#9c1f1b"],
  ["Lotus Lane", "DUMPLINGS & TEA", "#8f1414", "#ffd76a"],
  ["UPTOWN HATS", "FELT STRAW & WOOL", "#1d2c4a", "#f3ead0"],
  ["Stagehand", "THEATER BOOKS & PRINTS", "#3b1430", "#f7c95c"],
  ["SHUTTER & LENS", "CAMERAS REPAIRED", "#f1b61c", "#15171c"],
  ["Needle & Bolt", "FABRIC BUTTONS TRIM", "#143f45", "#f6efe0"],
  ["FRESH & FAST", "SALADS SOUPS JUICE", "#f4f2ea", "#2c7a3f"],
  ["Larkmoor", "HOTEL & LOBBY BAR", "#101010", "#d8b56a"]
];
// London: a caff, a chippy, a hatter and the rest of the parade; nobody runs these either
const londonShops = [
  ["THE TEAPOT CAFF", "FRY UPS ALL DAY", "#16324a", "#f4e7c5"],
  ["Codfather & Chips", "FRIED FRESH", "#0d5c63", "#ffffff"],
  ["BROLLY & SON", "UMBRELLAS SINCE RAIN", "#15171c", "#d9b45b"],
  ["The Gilded Goose", "ALES & PIES", "#3b1410", "#e9c46a"],
  ["PAPERS", "NEWS SWEETS TRAVEL", "#b3141b", "#ffffff"],
  ["Pettigrew's", "BOOKS OLD & NEW", "#173d2b", "#f1e3bb"],
  ["SPICE QUARTER", "CURRY HOUSE", "#5a1e4a", "#ffc857"],
  ["Marlow & Finch", "TAILORS", "#1c2230", "#e9dfc8"],
  ["CRUMB BAKERY", "BUNS AT SEVEN", "#e8ddc4", "#7a2e1d"],
  ["Petal Row", "FLOWERS", "#24533f", "#ffd1dc"],
  ["CORNER GROCER", "OPEN TILL LATE", "#f2efe4", "#1f6b3a"],
  ["Thimble Street", "THEATRE BAR", "#7c1224", "#f7e2b0"]
];
// Paris: what stands under a block of flats there; nobody runs these either
const parisShops = [
  ["Café Mirabelle", "BRASSERIE", "#7a1620", "#f6dfa4"],
  ["BOULANGERIE", "PAINS & CROISSANTS", "#f2e6cb", "#6b3a16"],
  ["Le Chat Perché", "CAFÉ TABAC", "#12402f", "#f0d48a"],
  ["FROMAGERIE", "CINQ CENTS FROMAGES", "#1f3c66", "#fbf3dc"],
  ["Librairie Lune", "LIVRES ANCIENS", "#16241f", "#e8c46a"],
  ["PHARMACIE", "HERBORISTERIE", "#f4f6f0", "#1a7f45"],
  ["Maison Odile", "PARFUMS & SAVONS", "#e9d3cf", "#5a2438"],
  ["BISTROT DU COIN", "PLAT DU JOUR", "#a5281f", "#fff1cf"],
  ["Aux Trois Clés", "ANTIQUITES", "#3a2618", "#dcb26a"],
  ["CHOCOLATIER", "PRALINES & GANACHES", "#2b1712", "#d9a566"],
  ["Fleurs d'Ines", "BOUQUETS", "#7d9a83", "#fffdf2"],
  ["ATELIER NORD", "CHAPEAUX & GANTS", "#101318", "#f4efe2"]
];
function lettering(shops, size = 1024) {
  const c = document.createElement("canvas"),
    ctx = c.getContext("2d");
  c.width = size;
  c.height = (size / 4) * names.length;
  ctx.scale(size / 1024, size / 1024);
  ctx.textAlign = "center";
  names.forEach((name, i) => {
    const y = i * 256;
    if (shops) {
      const [big, small, ground, ink] = shops[i];
      ctx.fillStyle = ground;
      ctx.fillRect(0, y, 1024, 256);
      ctx.fillStyle = ink;
      ctx.font = big === big.toUpperCase() ? "900 104px 'Barlow Condensed', sans-serif" : "italic bold 116px serif";
      ctx.fillText(big, 512, y + 140, 940);
      ctx.font = "600 42px Barlow, sans-serif";
      ctx.fillText(small.split("").join(" "), 512, y + 208, 940);
      return;
    }
    ctx.fillStyle = ["#122f2b", "#182839", "#532328", "#322920"][i % 4];
    ctx.fillRect(0, y, 1024, 256);
    ctx.strokeStyle = "#b49862";
    ctx.lineWidth = 5;
    ctx.strokeRect(24, y + 18, 976, 220);
    ctx.fillStyle = "#fff2cc";
    ctx.font = i % 2 ? "bold 93px sans-serif" : "bold 116px serif";
    ctx.fillText(name, 512, y + 140, 902);
    ctx.font = "bold 41px sans-serif";
    ctx.fillStyle = "#dfb574";
    ctx.fillText(trades[i].split("").join(" "), 512, y + 206);
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const face = `
uniform sampler2D brickMap,stoneMap,cementMap,graniteMap,signMap;
uniform samplerCube street;
uniform float mirrorOn,dark,sunny,tall,london,rows,rich;
uniform vec3 airLow,airHigh;
varying vec2 bay;
varying vec4 kind;
varying vec3 wp,wn;
vec3 glow=vec3(0.);
float glazed=0., relief=0.;
float hashBay(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z);
}
vec3 front(vec3 tint){
  float st=floor(kind.x+.5), seed=floor(kind.y+.5);
  float dist=length(cameraPosition-wp), nearWall=1.-smoothstep(30.,100.,dist);
  vec3 N=normalize(wn), V=normalize(cameraPosition-wp);
  // Paris: the leaning storey on top, slate or zinc, with a window in every other bay
  if(rows>.5&&st>7.5){
    vec2 cs=vec2(2.4,1.), c=floor(bay/cs); float fx=fract(bay.x/2.4)*2.4-1.2, up=bay.y;
    bool zinc=fract(seed*.318)<.38; float away=clamp(fwidth(bay.x)*1.6-.2,0.,1.);
    vec4 grit=texture2D(graniteMap,bay/4.);
    vec2 sl=bay/vec2(.24,.17); sl.x+=.5*mod(floor(sl.y),2.); vec2 sf=fract(sl); float fine=clamp(1.-fwidth(sl.y)*1.4,0.,1.);
    vec3 roof=zinc?vec3(.30,.345,.39)*(.8+grit.r*1.6)*(1.-.35*fine*(1.-smoothstep(.0,.05,abs(fract(bay.x/.6)-.5)*.6)))
      :vec3(.085,.098,.125)*(.7+grit.r*2.2)*mix(1.,(.75+.5*hashBay(floor(sl)+seed))*(1.-.5*step(sf.y,.1)),fine);
    if(kind.z>.5&&mod(c.x,2.)<.5){
      float in1=step(abs(fx),.62)*step(.45,up)*step(up,2.45), in2=step(abs(fx),.43)*step(.62,up)*step(up,2.2);
      vec3 pane=mix(vec3(.03,.04,.055),airHigh*.22,.5)*(1.-.8*dark); float lit=step(.72,hashBay(c+seed*1.7));
      if(in2>.5)glow=dark*lit*vec3(1.1,.72,.38)*.8;
      roof=mix(mix(roof,tint*.95,in1),pane,in2);
    }
    if(up<.28)roof=mix(roof,vec3(.33,.36,.39),.8);
    relief=(1.-fine)*0.+fine*.006*sf.y;
    return roof;
  }
  if(st>6.5){
    vec2 uv=abs(N.y)>.5?wp.xz:vec2(dot(wp.xz,vec2(N.z,-N.x)),wp.y);
    vec4 sheet=texture2D(cementMap,uv/6.);
    vec2 seam=abs(fract(uv/vec2(1.2,4.8))-.5);
    float join=1.-smoothstep(.0,.012+fwidth(seam.x),min(seam.x,seam.y));
    float age=texture2D(graniteMap,uv/34.).r;
    relief=sheet.a*.012+join*.007;
    return tint*(.33+sheet.r*1.9+age*1.7)*(.99-.21*join*nearWall);
  }
  int s=int(st);
  float dx=float[7](1.7,3.2,2.9,8.,3.6,4.4,11.)[s];
  float dy=float[7](3.9,3.7,3.8,3.1,2.9,5.6,6.5)[s];
  // A city of towers: above the shops its office blocks are piers running up with dark panels between them,
  // plain walls of paired sashes, or bands of glass. Half a bay each, so they still line up at the corners.
  float kin=0.;
  if(tall>.5&&s==1&&bay.y>dy&&abs(kind.z-1.)<.5){float q=fract(sin(seed*12.9898)*43758.5453);kin=q<.44?1.:q<.8?2.:3.;if(kin<2.5)dx=1.6;}
  bool flats=rows>.5&&s==1, plain=flats&&kind.z>1.1;      // (Paris: blocks of flats in dressed stone; plain: an older plastered house with shutters)
  if(flats){dx=2.4;dy=3.3;}
  // London: fronts of Portland stone, painted stucco and brick. classic (Paris too): a public building, arches below and columns above
  bool lon=london>.5&&(s==1||s==2)&&kind.z<1.5&&kind.w>4.&&(kin<2.5||fract(seed*.618034)>.14), classic=(london>.5||rows>.5)&&s==5&&kind.z>.5&&kind.z<1.5&&kind.w>4.;
  if(london>.5&&s==1)dx=2.7;
  if(lon){kin=0.;if(s==1)tint=min(tint,vec3(.58,.545,.46));}
  vec2 size=vec2(dx,dy), cell=floor(bay/size), f=fract(bay/size);
  float lq=fract(seed*.618034), base=cell.y*dy, tops=floor(kind.w/dy);
  if((lon||classic)&&kind.w>dy+3.2){      // (the storeys over the ground floor are spaced to end at the cornice, whatever the height)
    float n=max(1.,floor((kind.w-1.05-dy)/(lon?3.45:5.2)+.5)), tall1=(kind.w-1.05-dy)/n; tops=n+1.;
    if(bay.y>dy){float k=(bay.y-dy)/tall1; cell.y=1.+floor(k); f.y=fract(k); base=dy+(cell.y-1.)*tall1; dy=tall1; size.y=dy;}
  }
  float rand=hashBay(cell+seed), r=fract(rand*41.);
  bool shop=(s==1||s==2)&&abs(kind.z-1.)<.5&&mod(seed,5.)!=0.&&cell.y==0.;
  bool door=cell.y==0.&&abs(kind.z-1.)<.5&&(shop||s==4||s==2||s==1)&&mod(cell.x+seed,flats?7.:3.)==0.;
  vec2 halfPane=vec2(float[7](.47,.35,.247,.48,.215,.21,.39)[s],float[7](.413,.31,.29,.255,.275,.32,.16)[s]);
  vec2 mid=vec2(.5,.54);
  if(shop){halfPane=vec2(.439,.32);mid.y=.423;}
  // a sunny town's blocks are not all alike: bands of glass, tall slots between piers, pairs of small panes
  float look=sunny>.5&&s==1&&cell.y>0.?fract(seed*.618034):1.;
  if(look<.2){halfPane=vec2(.491,.23);}else if(look<.42){halfPane=vec2(.235,.40);mid.y=.5;}else if(look<.58){halfPane=vec2(.27,.25);}
  if(kin>2.5){halfPane=vec2(.492,.255);mid.y=.6;}
  else if(kin>1.5){halfPane=vec2(.325,.265);mid.x=mod(cell.x,2.)<.5?.59:.41;}
  else if(kin>.5)halfPane=vec2(.30,.285);
  if(flats&&!shop){halfPane=cell.y==0.?vec2(.25,.30):plain?vec2(.205,.30):vec2(.235,.365);mid.y=cell.y==0.?.48:plain?.49:.465;}
  if(lon&&!shop){halfPane=vec2(.53/dx,(cell.y==1.?1.2:cell.y>tops-1.5&&tops>3.?.66:.96)/dy);mid.y=cell.y==0.?.53:.5;}
  if(classic&&cell.y>0.){halfPane=vec2(.165,1.35/dy);mid.y=.47;}
  if(door){halfPane=vec2(.206,.35);mid.y=.385;}
  vec2 p=(f-mid)*size, h=halfPane*size;
  float aa=max(.006,max(fwidth(bay.x),fwidth(bay.y))*.65);
  vec2 uv=bay/3.;
  bool ashlar=(tall>.5||rows>.5)&&s==5;      // (New York's stone is sawn and laid in courses)
  vec4 texel=s==2?texture2D(brickMap,bay/1.32):ashlar?texture2D(graniteMap,uv):s==5?texture2D(stoneMap,uv):(s==1&&sunny<.5)||s==0?texture2D(graniteMap,uv):texture2D(cementMap,uv);
  relief=texel.a*(s==5?.048:s==2?.018:.012);
  vec3 wall=s==2?texel.rgb*(.55+1.35*tint.r)*mix(vec3(.78,.65,.63),vec3(1.,1.09,1.2),fract(seed*.37)):ashlar?tint*vec3(.95,.90,.82)*(.56+texel.rgb*3.)*(1.-.28*nearWall*max(1.-smoothstep(.0,.03,fract(bay.y/.7)),1.-smoothstep(.0,.015,fract(bay.x/1.4+.5*mod(floor(bay.y/.7),2.))))):s==5?texel.rgb*vec3(.93,1.,1.15):tint*(.58+texel.rgb*(s<2?5.:1.65));
  if(london>.5&&s==2)wall=mix(vec3(dot(texel.rgb,vec3(.42,.42,.16))),texel.rgb*vec3(.55,1.,1.2),.35)*tint*6.2;      // (stock brick is yellow and grey: the wall's own colour, with the bricks drawn in it)
  if(sunny>.5&&(s==1||s==4)){
    // stucco: painted render, patched and sun-bleached, with rain streaks under the sills
    float old=texture2D(graniteMap,bay/19.+seed*.13).r, coat=texture2D(cementMap,bay/9.+seed*.31).r;
    wall=tint*(.80+.30*coat+.55*old)*(.94+.12*fract(seed*.77));
    float streak=texture2D(graniteMap,vec2(bay.x*.55,bay.y*.018)+seed*.07).r;
    wall*=1.-.30*smoothstep(.10,.34,streak)*(.3+.7*smoothstep(.75,.1,f.y));
    if(look<.42&&look>=.2)wall*=abs(p.x)<h.x+.05?.62:1.06;
    else if(look<.2)wall*=f.y<.25||f.y>.9?1.05:.9;
    relief=coat*.010;
  }
  if(flats){
    // pale limestone, cut in courses near the ground, a little soot under every ledge; or plaster, patched and warm
    float soot=texture2D(graniteMap,vec2(bay.x*.21,bay.y*.05)+seed*.19).r, coat=texture2D(cementMap,bay/7.+seed*.27).r;
    wall=tint*(plain?.72+.28*coat+.16*soot:.66+.72*texel.r+.2*coat);
    wall*=1.-.26*smoothstep(.16,.5,soot)*(.35+.65*smoothstep(.6,1.,f.y));
    float seen=clamp(1.3-fwidth(bay.y)*9.,0.,1.);
    if(!plain){
      float deep=bay.y<dy*2.?1.:.28, y=fract(bay.y/.55), x=fract(bay.x/1.2+.5*mod(floor(bay.y/.55),2.));
      wall*=1.-.42*deep*seen*(1.-smoothstep(.0,.075,y))-.16*deep*seen*(1.-smoothstep(.0,.02,x));
    }
    // a ledge at each floor, deeper under the two long balconies
    float g=f.y*dy, big=(cell.y==2.||cell.y==5.)&&!plain?1.:0.;
    if(cell.y>0.&&g<.11+.13*big)wall*=1.16;
    if(cell.y>0.&&g>dy-.16-.2*big)wall*=.80;
    // the surround of a window, with a keystone over it
    vec2 sp=abs(p)-h;
    if(!shop&&!door&&cell.y>0.&&sp.x<.15&&sp.y<.15&&max(sp.x,sp.y)>0.)wall*=1.13;
    if(plain&&cell.y>0.&&sp.x>.02&&sp.x<.50&&sp.y<.02){
      float slat=mix(.82,.6+.4*smoothstep(.2,.5,fract(bay.y/.085)),clamp(1.4-fwidth(bay.y)*22.,0.,1.));
      vec3 wood=fract(seed*.41)<.55?vec3(.56,.56,.53):fract(seed*.41)<.8?vec3(.30,.36,.38):vec3(.34,.40,.33);
      wall=wood*slat*(1.-.4*step(.46,sp.x)-.4*step(sp.x,.05));
    }
    relief=texel.a*.008;
  }
  if(lon||classic){
    // drawn in the wall: weather, courses, pilasters, string courses, and what goes round a window there
    float soot=texture2D(graniteMap,vec2(bay.x*.23,bay.y*.04)+seed*.19).r, coat=texture2D(cementMap,bay/8.+seed*.27).r, seen=clamp(1.3-fwidth(bay.y)*9.,0.,1.);
    float g=f.y*dy, e=dx*(.5-abs(f.x-.5)), cut=0.; vec2 sp=abs(p)-h; float over=p.y-h.y;
    bool upper=cell.y>0.&&cell.y<tops, main1=cell.y==1.&&tops>2.5;
    vec3 stone=s==2?vec3(.44,.405,.33)*(.66+.5*coat):vec3(1.);
    if(s==1){wall=tint*(.58+.42*coat+.55*texel.r);}
    else if(s==2&&lq>.5&&bay.y<size.y&&cell.y==0.)wall=vec3(.50,.47,.395)*(.66+.45*coat);      // (a stuccoed ground floor under brick)
    else if(s==2)wall*=.74+.42*coat;
    wall*=1.-(s==2?.30:.40)*smoothstep(.13,.45,soot)*(.25+.75*smoothstep(.45,1.,f.y));
    if(s!=2||(lq>.5&&cell.y==0.)){
      float deep=cell.y<(lq<.5?1.:2.)?1.:.2, y=fract(bay.y/.46), x=fract(bay.x/1.05+.5*mod(floor(bay.y/.46),2.));
      cut=deep*seen*max(1.-smoothstep(.0,.085,y),.6*(1.-smoothstep(.0,.028,x))); wall*=1.-.5*cut;
    }
    if(s==2&&lq<.3&&upper&&mod(floor(bay.y/.62),3.)<.5&&fract(bay.y/.62)<.42)wall=mix(wall,stone,.8);      // (bands of stone in red brick)
    bool order=upper&&(classic||(s==1&&lq<.46));
    if(order){      // pilasters from the first floor to the cornice, with a base and a capital
      float w=classic?.36:.27, at=bay.y-size.y*0.; float low=base+g, cap=kind.w-1.05-bay.y;
      if(e<w)wall*=cap<.55?(.88+.34*step(.5,fract(bay.x/.17))):1.16-.16*smoothstep(w*.5,w,e); else if(e<w+.13)wall*=.68;
    }
    if(upper&&g<.26&&(cell.y==1.||classic||cell.y==tops-1.))wall=mix(wall,s==2?stone:wall*1.22,.9)*(g<.07?.72:1.);
    if(upper&&cell.y<tops-1.&&dy-g<.16&&(classic||cell.y==tops-2.))wall*=.72; if(cell.y==0.&&!shop&&size.y-g<.2)wall*=.74;
    if(!shop&&!door&&(upper||cell.y==0.)&&kind.z>.5){
      bool dressed=s!=2||lq<.36;
      if(main1&&dressed&&over>.14&&!(classic&&cell.y==0.)){      // a pediment over each window of the main floor, pointed and round by turns
        float hw=h.x+.3, up=over-.3, lid=mod(cell.x,2.)<.5?.42*(1.-abs(p.x)/hw):.40*(1.-p.x*p.x/(hw*hw));
        if(abs(p.x)<hw&&up>-.13&&up<lid+.09)wall=(s==2?stone:wall)*(up>lid-.04||up<0.?1.28:.82);
        else if(abs(p.x)<hw+.05&&up<lid+.2&&up>-.13)wall*=.8;
      }
      if(dressed){if(max(sp.x,sp.y)>0.&&sp.x<.16&&sp.y<.16)wall=(s==2?stone:wall)*(max(sp.x,sp.y)<.03||max(sp.x,sp.y)>.135?.84:1.2);}
      else if(over>0.&&over<.27&&abs(p.x)<h.x+.05+over*.3){      // a flat arch of rubbed brick
        float ray=p.x/(1.+over*.35); wall=mix(tint*vec3(1.9,1.25,1.0),vec3(.40,.20,.11),.5)*(.75+.35*coat)*(1.-.25*seen*step(fract(ray/.085),.16));
      }
      if(abs(p.y+h.y+.07)<.075&&sp.x<.13)wall=(s==2?stone:wall)*1.18; else if(p.y<-h.y-.145&&p.y>-h.y-.4&&sp.x<.1)wall*=.80;
    }
    relief=texel.a*.008-.02*cut;
  }
  wall*=.58+.42*smoothstep(.0,1.28,bay.y+.14*sin(bay.x*8.)+texel.a*.46);
  if(rich>.5&&(lon||classic||flats))wall=pow(wall,vec3(1.3))*1.02;      // (High is lit brighter: deeper stone, or every front is cream)
  float ledge=kind.w-bay.y;
  if(kin>.5&&kin<2.5){
    float across=max(.012,fwidth(bay.x)), slot=(1.-smoothstep(-across,across,abs((f.x-mid.x)*dx)-halfPane.x*dx-.03));
    if(kin<1.5){slot=mix(slot,halfPane.x*2.,smoothstep(.5,1.4,across));wall*=mix(1.1,.46,slot);relief+=.03*(1.-slot);}
    // stone courses above the third floor and under the top two
    if(kind.w>24.){float course=max(1.-step(.45,abs(bay.y-11.3)),1.-step(.5,abs(ledge-8.6)));if(course>.5)return mix(wall,tint*(1.1+.5*texel.r),.9);}
  }
  // Far off the windows are smaller than a pixel: what they come to, instead of a shimmer
  float lod=(tall>.5||rows>.5)&&s!=3?clamp(max(fwidth(bay.x)/dx,fwidth(bay.y)/dy)*2.3-.55,0.,1.):0.;
  float share=4.*halfPane.x*halfPane.y;
  vec3 farGlow=mix(mix(airLow,airHigh,.6)*(1.-.93*dark)*.15,vec3(.10,.07,.045),dark);
  if(lod>0.&&dark>.5){      // (by night a lit window in every few stays a point of light however far off it is)
    vec2 many=exp2(ceil(log2(max(fwidth(bay)/size*1.15,vec2(1.)))));
    farGlow+=vec3(1.5,1.05,.62)*step(.8,hashBay(floor(cell/many)+seed+.5));
  }
  if(lon||classic){      // cornice on brackets, and a parapet over it: solid, or a row of balusters
    if(ledge<1.3){
      vec3 c=(s==2?vec3(.44,.405,.33):tint)*(.72+.5*texel.r+.25*texture2D(cementMap,bay/8.).r); float fine=clamp(1.4-fwidth(bay.x)*6.,0.,1.);
      if(rich>.5)c=pow(c,vec3(1.3));
      if(ledge<.16)wall=c*1.12; else if(ledge<.74)wall=s==2&&lq>.36?wall*.95:lq>.4?c*mix(.62,mix(.28,1.05,step(.4,fract(bay.x/.3))),fine*step(.35,fract(bay.x/2.7))):c*.92;
      else if(ledge<1.)wall=c*1.2; else if(ledge<1.2)wall=c*mix(.66,mix(.45,1.,step(.5,fract(bay.x/.42))),fine); else wall*=.74;
    }
  }
  else if(rows>.5&&(s==1||s==5)){if(ledge<.7)wall*=ledge<.12?.7:ledge<.42?1.2:.86+.2*step(.5,fract(bay.x/.36));}      // (a cornice on little brackets)
  else if(ledge<.62)wall=mix(wall,vec3(.32,.29,.25),s==2?.75:.13);
  wall*=1.-.33*exp(-abs(ledge-.45)*6.);
  // a hall's long wall with no windows (High): cast panels, a fin every few of them, louvres high up, and rain down it all
  if(rich>.5&&s==6&&kind.z<.5&&bay.y>0.){
    vec2 k=vec2(2.75,3.6), id=floor(bay/k), e=fract(bay/k); e=min(e,1.-e)*k; float w=max(.012,max(fwidth(bay.x),fwidth(bay.y))*.7), near=1.-smoothstep(.1,.5,w);
    float join=1.-smoothstep(.012,.012+w*1.4,min(e.x,e.y)), fin=abs(mod(bay.x,11.)-5.5); fin=1.-smoothstep(.24,.24+w,fin);
    float run=texture2D(graniteMap,vec2(bay.x*.34,bay.y*.012)+seed*.07).r, wide=texture2D(cementMap,bay/23.+seed*.31).r;
    wall*=(.88+.2*hashBay(id+seed))*(.72+.75*wide)*(1.-.24*smoothstep(.12,.32,run)*smoothstep(kind.w*.2,kind.w,bay.y))*(1.-.5*join*(.35+.65*near));
    float slat=bay.y-kind.w+3.1; if(slat>0.&&slat<1.7&&fin<.5)wall*=mix(.42,.25+.45*smoothstep(.2,.8,fract(slat*5.)),near);
    wall*=mix(1.,1.14,fin)*(1.-.3*(1.-fin)*(1.-smoothstep(.0,.5,abs(mod(bay.x,11.)-5.5)-.24)));      // (each fin and the shade beside it)
    if(bay.y<1.1)wall*=vec3(.62,.58,.55); relief+=.05*fin-.012*join;
  }
  if(kind.z<.5||bay.y<0.||base+dy*(mid.y+halfPane.y)>kind.w-(lon||classic?.95:.23))return wall;
  if(lod>=1.&&!shop&&!door){glazed=share*.6;glow=farGlow*share;return mix(wall,vec3(.035,.045,.055),share);}
  float row=mod(seed+floor((cell.x+mod(seed,3.))/3.),12.);
  if(shop&&flats){      // (Paris: the whole shop front is painted wood, each house its own colour)
    float w=mod(seed,7.); vec3 wood=w<1.?vec3(.022,.075,.05):w<2.?vec3(.02,.04,.10):w<3.?vec3(.10,.014,.018):w<4.?vec3(.022,.022,.025):w<5.?vec3(.21,.19,.14):w<6.?vec3(.06,.10,.11):vec3(.075,.036,.018);
    float ledge=step(.985,f.y)+step(abs(f.y-.76),.012); vec2 pq=abs(vec2(fract(f.x*2.)-.5,f.y-.07)); wall=wood*(.85+.3*texel.a)*(1.+.9*ledge)*(1.-.35*step(abs(max(pq.x-.40,(pq.y-.035)*4.)),.012)*nearWall);
  }
  float group=mod(cell.x+mod(seed,3.),3.);
  if(shop&&lon){      // (a shop is three bays wide: one painted front, its name on the middle one)
    vec3 wood=texture2D(signMap,vec2(.012,1.-(row+.5)/12.)).rgb*.72; vec2 pq=abs(vec2(fract(f.x*2.)-.5,f.y-.055));
    float post=step(group<.5?f.x:group>1.5?1.-f.x:1.,.07);
    wall=wood*(.85+.3*texel.a)*(1.+.5*step(.982,f.y)+.5*step(abs(f.y-.762),.01))*(1.-.35*step(abs(max(pq.x-.40,(pq.y-.03)*4.)),.012)*nearWall);
    if(post>.5)wall=vec3(.40,.37,.31)*(.7+.4*texel.a);
    else if(f.y>.775&&f.y<.975){vec3 ink=group==1.?texture2D(signMap,vec2(f.x,1.-(row+(.975-f.y)/.2)/12.)).rgb:wood/.72;glow=ink*dark*.45;return ink;}
  }
  else if(shop&&f.y>.77&&f.y<.975&&abs(f.x-.5)<.46){
    if(!door&&cell.x>.5)return flats?wall:mix(wall,vec3(.047,.041,.033),.88);
    vec3 ink=texture2D(signMap,vec2((f.x-.04)/.92,1.-(row+(.975-f.y)/.205)/12.)).rgb;
    glow=ink*dark*.45;return ink;
  }
  vec2 gap=h-abs(p);
  float edge=min(gap.x,gap.y);
  bool arch=(s==5&&!(classic&&cell.y>0.))||kind.z>1.5;
  if(arch&&p.y>h.y-h.x)edge=min(edge,h.x-length(vec2(p.x,p.y-h.y+h.x)));
  if(!door&&s>0&&s!=3&&!flats&&!lon&&!classic&&gap.x>-.115){
    if(abs(p.y+h.y+.07)<.077||(!arch&&abs(p.y-h.y-.079)<.078)) wall=vec3(.38,.35,.30)*(.75+texel.a*.5);
    if(p.y< -h.y-.14)wall*=1.-exp((p.y+h.y+.14)*3.)*(.26+.26*texel.a);
  }
  if(flats&&!plain&&(cell.y==2.||cell.y==5.)&&dist>105.&&kind.w>cell.y*dy+3.){      // (the long balconies, once too far off to be drawn in iron)
    float g=f.y*dy; if(g<1.05)return mix(mix(wall,vec3(.035,.045,.055),.5*step(0.,edge)),vec3(.03),.62*smoothstep(105.,135.,dist));
  }
  if(edge< -aa)return wall;
  // Intersect the ray with the back of the reveal. Rays leaving its
  // rectangle first hit a jamb, soffit or sill instead of the pane.
  vec3 ray=vec3(-dot(V,vec3(N.z,0.,-N.x)),-V.y,max(.035,dot(N,V)));
  vec2 q=p+nearWall*(door?.25:s==0?.1:.19)*ray.xy/ray.z;
  vec2 rim=h-abs(q);
  float inset=min(rim.x,rim.y);
  if(arch&&q.y>h.y-h.x)inset=min(inset,h.x-length(vec2(q.x,q.y-h.y+h.x)));
  vec3 frame=(lon||classic)&&!shop?vec3(.50,.49,.45):(s==2||flats)&&!shop?vec3(.43,.4,.34):vec3(.032,.042,.044);
  if(lon&&door&&!shop)frame=lq<.3?vec3(.02,.05,.10):lq<.55?vec3(.014):lq<.8?vec3(.16,.016,.02):vec3(.02,.075,.045);
  vec3 pane=wall*(.27+.48*step(rim.x,rim.y)+.18*step(0.,-q.y));
  float coverage=smoothstep(-aa,aa,edge);
  relief*=1.-coverage;
  if(inset>=0.){
    // Interior mapping in metres. Pick the first side, ceiling, floor or back wall.
    vec2 hit=(h-sign(ray.xy)*q)/max(abs(ray.xy),vec2(.00001));
    float depth=2.8+rand*2.;
    vec3 room=vec3(q,0.)+ray*min(depth/ray.z,min(hit.x,hit.y));
    vec2 xy=room.xy/h;
    vec3 paint=mix(vec3(.65,.48,.31),vec3(.36,.48,.57),r);
    if(abs(xy.x)>.999)paint*=.57;
    else if(xy.y>.999)paint=vec3(.83);
    else if(xy.y<-.999)paint=vec3(.13,.10,.08);
    else if(abs(xy.x-.25)<.38&&abs(xy.y-.12)<.36)paint*=vec3(.26,.34,.41);
    if(xy.y<-.35&&room.z>1.)paint*=.32;
    if(shop&&room.z>1.&&xy.y<.48){
      vec2 rack=vec2((room.x+room.z)*8.,(xy.y+1.)*2.75);
      vec2 shelf=fract(rack);
      float spine=hashBay(floor(rack)+seed);
      paint=shelf.y<.11?vec3(.28,.13,.06):shelf.x<.09||shelf.y>.65+.34*spine?vec3(.048):
        (.32+.21*cos(spine*16.+vec3(.2,2.,4.)))*(.55+.35*step(.45,shelf.y)*step(shelf.y,.54));
      if(mod(row,3.)>0.5){
        vec2 item=fract(vec2((room.x+room.z)*2.4,xy.y*1.8));
        float vase=abs(item.x-.5)-(.18+.11*sin(item.y*7.));
        paint=item.y<.08?vec3(.12,.06,.04):vase<0.&&item.y<.8?
          mix(vec3(.67,.49,.29),vec3(.11,.32,.29),fract(row*.37))*(.55+item.x):vec3(.085,.07,.048);
      }
    }
    if(!shop&&r>.47&&q.y/h.y>1.-(r-.47)*2.4)paint=vec3(.58,.54,.46)*(.8+.2*cos(q.y*96.));
    vec3 R=reflect(-V,N); vec3 env=textureLod(street,R,1.45+rand).rgb*mirrorOn;
    if(mirrorOn<.5&&(sunny>.5||tall>.5||rows>.5)){      // (no picture of the street on Medium: the sky over a broken line of roofs)
      float roofs=(tall>.5?.34:.10)+(tall>.5?.55:.22)*hashBay(floor(vec2(atan(R.x,R.z)*9.,seed)))+.06*rand;
      env=mix(mix(airLow,airHigh,clamp(R.y*1.3,0.,1.)),airLow*vec3(.30,.27,.25),1.-smoothstep(roofs-.02,roofs+.02,R.y))*(1.-.93*dark);
    }
    if(flats&&!shop&&!door&&cell.y>0.&&q.y<-h.y+.92){      // a low iron rail across each tall window
      float bars=max(1.-smoothstep(.012,.02+fwidth(bay.x),abs(fract(p.x/.13)-.5)*.13),step(abs(q.y+h.y-.89),.03)+step(abs(q.y+h.y-.12),.02));
      paint*=1.-.9*clamp(bars,0.,1.);env*=1.-.9*clamp(bars,0.,1.);
    }
    float fres=(shop?.115:.22)+.6*pow(max(0.,1.-ray.z),3.);
    vec3 light=paint*vec3(1.55,1.08,.67)*dark*(shop?.88:step(.69,rand));
    pane=paint*(shop?.42:.08+rand*.18);
    glow=(clamp(env,0.,3.)*fres+light*(1.-fres))*coverage;
    float bar=min(inset-.066,abs(q.y-h.y*(shop?.65:.04))-.027);
    if(!door)bar=min(bar,abs(q.x)-(flats&&!shop?.045:.024));
    if(flats&&!shop&&!door)bar=min(bar,abs(abs(q.y+.25)-.42)-.02);      // (tall casements of three panes)
    if(lon&&!shop&&!door)bar=min(bar,min(abs(abs(q.y+.02)-h.y*.5)-.013,abs(abs(q.x)-h.x*.5)-(lq>.5?.013:-1.)));
    if(door&&q.y<-.52*h.y)bar=-1.;
    glazed=coverage*smoothstep(-aa,aa,bar);
    if(s==3){glazed=0.;glow=vec3(0.);pane=vec3(.012);}
    else {pane=mix(frame,pane,glazed);glow*=glazed;}
  }
  if(lod>0.&&!shop&&!door){glow=mix(glow,farGlow*share,lod);glazed=mix(glazed,share*.6,lod);return mix(mix(wall,pane,coverage),mix(wall,vec3(.035,.045,.055),share),lod);}
  return mix(wall,pane,coverage);
}
`;

// Bucket street segments once. Even at junctions every projecting part
// must clear every carriageway, including streets crossing the same block.
function roadIndex(data) {
  const grid = new Map(),
    key = (x, z) => x * 65536 + z;
  for (const { p, w } of data.streets)
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2] / 10,
        z = p[i - 1] / 10,
        u = p[i] / 10,
        v = p[i + 1] / 10,
        r = w / 2 + 4;
      const line = [x, z, u - x, v - z, w / 2];
      for (let a = Math.floor((Math.min(x, u) - r) / 24); a <= (Math.max(x, u) + r) / 24; a++)
        for (let b = Math.floor((Math.min(z, v) - r) / 24); b <= (Math.max(z, v) + r) / 24; b++) {
          const k = key(a, b);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(line);
        }
    }
  return (x, z, pad) => {
    for (const [a, b, u, v, w] of grid.get(key(Math.floor(x / 24), Math.floor(z / 24))) || []) {
      const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
      if ((x - a - u * t) ** 2 + (z - b - v * t) ** 2 < (w + pad) ** 2) return false;
    }
    return true;
  };
}

// (what a wall or a pavement wears until its picture has come: plain mid grey, and not black)
function blank() {
  const c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = c.height = 4;
  x.fillStyle = "rgba(128,120,110,.5)";
  x.fillRect(0, 0, 4, 4);
  const t = new T.CanvasTexture(c);
  return t;
}

const C_LONDON = (city) => city.data.town === "london";      // (no iron balconies or fire ladders on its fronts)

export class Streets {
  constructor(city, sky) {
    this.city = city;
    this.free = roadIndex(city.data);
    this.cells = new Map();
    this.spots = [];
    // What a climber has to go round: [x, z, nx, nz, half its width, how far out, foot, head]
    this.ledges = [];
    this.owner = -1;      // whose boxes are being added: a building's number, or nobody's (js/ruin.js takes them away with it)
    const load = (name) => {
      const url = new URL((lite ? "../textures/city/" : "../textures/high/") + name + ".webp", import.meta.url).href;
      const t = POCKET || lite ? fetchSmall(blank(), url, lite ? 512 : 1024) : new T.TextureLoader().load(url);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = 4;
      t.colorSpace = T.SRGBColorSpace;
      city.texs.push(t);
      return t;
    };
    const lite = !city.high, sunny = !!city.data.made, rows = !!city.data.rows, tall = !!city.data.skyline && !rows, london = city.data.town === "london";
    this.rows = rows;
    this.awnings = sunny ? [0x1f6f78, 0xb8442c, 0xd9a23c, 0x2f4d7a, 0xe8dcc2, 0x3f7a4e, 0xc96a86] : rows ? [0x7a1a22, 0x1d4a35, 0x8c2a20, 0x24344f, 0xd8cbb0, 0x5a1620] : tall ? [0x1d4a33, 0x6e1d1f, 0x1c2b4b, 0x17181a, 0x8c2a20, 0x2e5a50, 0xb9a77f] : [0x275449, 0x812f28, 0x293752, 0x805334];
    this.lite = lite;
    if (london) this.awnings = [0x1d4a33, 0x6e1d1f, 0x1c2b4b, 0x17181a, 0x8a7f63];
    const signs = lettering(sunny ? sunnyShops : rows ? parisShops : london ? londonShops : tall ? cityShops : null, lite ? 512 : 1024);
    city.texs.push(signs);
    const U = {
      street: SHINE.tex,
      mirrorOn: SHINE.ready,
      dark: { value: city.night },
      sunny: { value: sunny ? 1 : 0 },
      tall: { value: tall ? 1 : 0 },
      london: { value: london ? 1 : 0 },
      rows: { value: rows ? 1 : 0 },
      rich: { value: lite ? 0 : 1 },
      airLow: { value: new T.Color(sky.S.horizon) },
      airHigh: { value: new T.Color(sky.S.zenith) },
      signMap: { value: signs },
      brickMap: { value: load("red_brick") },
      stoneMap: { value: load("medieval_blocks_05") },
      graniteMap: { value: load("granite_tile") },
      cementMap: { value: load("concrete_wall_004") }
    };
    this.paving = load("concrete_pavement");
    this.stuff = { cement: U.cementMap, airLow: U.airLow, airHigh: U.airHigh, mirrorOn: U.mirrorOn, dark: U.dark };      // (for what a town draws itself: js/city-la.js)
    const m = (this.wall = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
    m.onBeforeRender = () => {
      U.dark.value = sky.sun.intensity < sky.sunFull * 0.3 ? 1 : city.night;
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader =
        "attribute vec2 aUv;attribute vec4 aSt;varying vec2 bay;varying vec4 kind;varying vec3 wp,wn;\n" +
        sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nbay=aUv;kind=aSt;wp=position;wn=normal;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + face)
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=front(diffuseColor.rgb);")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.87,.14,glazed);")
        .replace(
          "#include <normal_fragment_maps>",
          `
          vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition);
          vec3 u=cross(b,normal),v=cross(normal,a);
          float det=dot(a,u);
          normal=normalize(normal-sign(det)*(dFdx(relief)*u+dFdy(relief)*v)/max(abs(det),1.e-8));`
        )
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=glow;");
    };
    this.mat = new T.MeshStandardMaterial({ roughness: 0.69 });
    city.mats.push(this.mat);
  }
  pave(mat) {
    // Preserve the mapped Boston herringbone, with grit and raised joints.
    const t = this.paving;
    t.repeat.setScalar(this.city.data.narrow ? 0.38 : 1);
    if (!this.city.data.narrow) mat.map = t;
    mat.bumpMap = t;
    mat.bumpScale = 0.027;
    // London's York stone and Paris's granite: flags in broken courses, each its own shade, worn, spotted and here and there relaid
    const london = C_LONDON(this.city),
      flags = !london && !this.rows ? "" : `{
        vec2 m=vMapUv*3.; float deep=${london ? ".62" : ".52"}, row=floor(m.y/deep), pick=fract(sin(row*12.9898)*43758.5453), wide=${london ? "mix(.62,1.02,pick)" : "mix(.74,1.0,pick)"};
        vec2 q=vec2(m.x/wide+pick*7.,m.y/deep), id=floor(q), e=fract(q); e=min(e,1.-e)*vec2(wide,deep);
        float w=max(fwidth(m.x),fwidth(m.y)), near=1.-smoothstep(.10,.42,w), each=fract(sin(dot(mod(id,173.),vec2(12.9898,78.233)))*43758.5453), two=fract(each*57.31);
        float grit=texture2D(bumpMap,vBumpMapUv).r, wide1=texture2D(bumpMap,m*.021).r, wide2=texture2D(bumpMap,m*.0067+.3).r;
        vec3 flag=${london ? "mix(vec3(.335,.305,.25),vec3(.27,.26,.235),each)" : "mix(vec3(.375,.345,.29),vec3(.31,.288,.25),each)"};
        flag*=mix(1.,.84+.30*two,near)*(.62+.9*grit)*(.70+.42*wide1+.42*wide2);
        if(each>.965)flag*=mix(1.,.72,near);
        vec2 gum=m*3.3, gi=floor(gum); float gr=fract(sin(dot(mod(gi,211.),vec2(39.346,11.135)))*43758.5453); flag*=1.-.22*near*step(.80,gr)*(1.-smoothstep(.10,.16,length(fract(gum)-.5+.3*(vec2(gr,fract(gr*31.))-.5))));
        float join=1.-smoothstep(.006,.013+w,min(e.x,e.y)); flag*=1.-join*.55*near*min(1.,.02/max(w,.001)+.25);
        diffuseColor.rgb=flag; diffuseColor.a=1.;
      }`;
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <bumpmap_pars_fragment>", T.ShaderChunk.bumpmap_pars_fragment.replace(/\)\.x/g, ").a"))
        .replace(
          "#include <map_fragment>",
          "#include <map_fragment>\n" + (flags || "diffuseColor.a=1.;diffuseColor.rgb*=.72+texture2D(bumpMap,vBumpMapUv).r*1.55;")
        );
    };
  }
  // Everything is up: the lists are packed tight (a big town has 220,000 pieces, 9 numbers each).
  seal() {
    for (const c of this.cells.values()) {
      c.boxes = new Float32Array(c.boxes);
      c.own = new Int32Array(c.own);
    }
  }
  // Reuse a unit cube. A cell retains compact transforms only until first visited.
  builder(x, y, z, nx, nz) {
    const key = Math.floor(x / 64) * 65536 + Math.floor(z / 64);
    let c = this.cells.get(key);
    if (!c) this.cells.set(key, (c = { x: Math.floor(x / 64) * 64 + 32, z: Math.floor(z / 64) * 64 + 32, boxes: [], own: [] }));
    return (a, b, d, w, h, l, col, tilt = 0) =>
      c.own.push(this.owner) &&
      c.boxes.push(x + nz * a + nx * d, y + b, z - nx * a + nz * d, Math.atan2(nx, nz), w, h, l, col, tilt);
  }
  update(x, z) {
    if (Math.hypot(x - this.x, z - this.z) < 7) return;
    this.x = x;
    this.z = z;
    for (const c of this.cells.values()) {
      const show = Math.hypot(x - c.x, z - c.z) < (this.lite ? 120 : 175);
      if (show && !c.mesh) {
        const B = c.boxes,
          mesh = (c.mesh = new T.InstancedMesh(new T.BoxGeometry(), this.mat, B.length / 9));
        const obj = new T.Object3D(),
          color = new T.Color();
        for (let i = 0; i < B.length; i += 9) {
          obj.position.set(B[i], B[i + 1], B[i + 2]);
          obj.rotation.set(B[i + 8], B[i + 3], 0, "YXZ");
          obj.scale.set(B[i + 4], B[i + 5], B[i + 6]);
          obj.updateMatrix();
          mesh.setMatrixAt(i / 9, obj.matrix);
          mesh.setColorAt(i / 9, color.set(B[i + 7]));
        }
        mesh.receiveShadow = true;
        mesh.castShadow = !this.lite;
        this.city.group.add(mesh);
      }
      if (c.mesh && !show) {
        c.mesh.removeFromParent();
        c.mesh.geometry.dispose();
        c.mesh.dispose();
        c.mesh = null;
      }
    }
  }
  // Gone: what one building had on its walls, or whatever was within r of a blast.
  raze(owner) {
    for (const c of this.cells.values()) this._drop(c, (i) => c.own[i] === owner);
  }
  clear(x, y, z, r) {
    for (const c of this.cells.values())
      if (Math.abs(c.x - x) < 34 + r && Math.abs(c.z - z) < 34 + r)
        this._drop(c, (i, B) => Math.hypot(B[i * 9] - x, B[i * 9 + 1] - y, B[i * 9 + 2] - z) < r && Math.max(B[i * 9 + 4], B[i * 9 + 6]) < r * 2.5);
  }
  _drop(c, gone) {
    const B = c.boxes;
    let any = false;
    for (let i = 0; i < c.own.length; i++) {
      if (!B[i * 9 + 5] || !gone(i, B)) continue;
      B[i * 9 + 4] = B[i * 9 + 5] = B[i * 9 + 6] = 0;
      if (c.mesh) c.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 15);
      any = true;
    }
    if (any && c.mesh) c.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    for (const c of this.cells.values()) c.mesh?.dispose();
  }
  // face (only in a town of joined houses, `w` in city.json): -2 when the wall looks onto a street
  side(b, x, z, nx, nz, len, y, H, face = -2) {
    const s = b.s,
      flats = this.rows && s === 1,
      w = flats ? 2.4 : s === 1 && C_LONDON(this.city) ? 2.7 : widths[s],
      dy = flats ? 3.3 : floors[s],
      n = Math.max(1, Math.floor(len / w)),
      pad = (len - n * w) / 2;
    const metal = 0x303738,
      stone = s === 2 ? 0xbda990 : 0x878580;
    const shop = (s === 1 || s === 2) && b.c % 5 && !b.o && !b.m;
    if (face === -2 && len > 4 && H > 4 && b.r !== "obelisk") {
      const bx = x + (nz * len) / 2,
        bz = z - (nx * len) / 2,
        B = this.builder(bx, y, bz, nx, nz);
      let clear = true;
      for (let a = 0; a <= Math.ceil(len * 2); a++)
        if (!this.free(x + (nz * a) / 2, z - (nx * a) / 2, 0.57)) {
          clear = false;
          break;
        }
      if (clear) {
        B(0, H - 0.15, 0.055, len, 0.2, 0.26, stone);
        B(0, H - 0.4, 0.028, len, 0.09, 0.15, metal);
        if (H > dy + 1 && s !== 0) B(0, dy, 0.04, len, 0.13, 0.16, stone);
      }
      for (let i = 0; i < n; i++) {
        const a = pad + (i + 0.5) * w,
          X = x + nz * a,
          Z = z - nx * a;
        // Sample across the whole projection, with a half-step margin.
        let safe = true;
        for (let j = -w / 2; j < w / 2 + 0.19; j += 0.2)
          if (!this.free(X + j * nz, Z - j * nx, 1.22)) {
            safe = false;
            break;
          }
        if (!safe) continue;
        if (shop && H > dy && (flats ? b.c % 4 < 2 : b.c % 3 !== 1)) {
          const cloth = this.awnings[b.c % this.awnings.length];
          B(a - len / 2, 2.7, 0.48, w * 0.9, 0.065, 1.07, cloth, 0.33);
          B(a - len / 2, 2.45, 0.97, w * 0.9, 0.18, 0.055, cloth);
          B(a - len / 2, 2.37, 0.98, w * 0.9, 0.025, 0.06, 0xe5c999);
          this.ledges.push([X, Z, nx, nz, w * 0.45, 1.02, y + 2.3, y + 2.95]);
        }
        if (b.o || b.m || C_LONDON(this.city) || i !== Math.floor(n / 2) || !((s === 2 && b.c % 4 === 0) || (s === 4 && b.c % 2))) continue;
        for (let k = 1; k <= 5 && k * dy + 2.7 < H; k++) {
          const u = a - len / 2,
            v = k * dy + 0.62;
          B(u, v, 0.5, 2.13, 0.1, 1, metal);
          this.ledges.push([X, Z, nx, nz, 1.07, 1.03, y + v - 0.05, y + v + 0.98]);
          B(u, v + 0.94, 1, 2.13, 0.06, 0.055, metal);
          for (let j = -5; j <= 5; j++) B(u + j * 0.2, v + 0.47, 1, 0.031, 0.94, 0.031, metal);
          for (const side of [-1, 1]) B(u + side, v + 0.94, 0.5, 0.055, 0.06, 1, metal);
          if (s === 2 && k > 1) {
            for (const j of [-0.26, 0.26]) B(u + 0.65 + j, v - dy / 2, 0.6, 0.05, dy, 0.05, metal);
            this.ledges.push([X + nz * 0.65, Z - nx * 0.65, nx, nz, 0.3, 0.65, y + v - dy, y + v]);
            for (let j = 1; j <= 11; j++) B(u + 0.65, v - (j * dy) / 12, 0.6, 0.53, 0.04, 0.04, metal);
          }
        }
      }
    }
    return -pad;
  }
  roof(x, y, z) {
    const B = this.builder(x, y, z, 0, 1);
    B(0, 0.38, 0, 1.9, 0.76, 1.28, 0x83898a);
    B(0, 0.79, 0, 2, 0.08, 1.38, 0xb0b3af);
    for (let i = -4; i <= 4; i++) B(i * 0.18, 0.84, 0, 0.125, 0.03, 1, 0x343a39);
  }
  furnish(Line) {
    const C = this.city;
    const kerbClear = C.data.made || C.data.slabs ? () => true : roadIndex({ streets: C.data.walks.map(({ o }) => ({ p: o.concat(o[0], o[1]), w: 0 })) });
    const blocks = new Map();
    for (const { p, m } of C.data.buildings) {
      if (m > 2.5) continue;
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i]);
        x1 = Math.max(x1, p[i]);
        z0 = Math.min(z0, p[i + 1]);
        z1 = Math.max(z1, p[i + 1]);
      }
      for (let x = Math.floor(x0 / 320); x <= x1 / 320; x++)
        for (let z = Math.floor(z0 / 320); z <= z1 / 320; z++) {
          const key = x * 65536 + z;
          if (!blocks.has(key)) blocks.set(key, []);
          blocks.get(key).push(p);
        }
    }
    const inside = (x, z) =>
      (blocks.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32)) || []).some((p) => {
        let hit = false;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
          if (p[i + 1] > 10 * z !== p[j + 1] > 10 * z && 10 * x < p[i] + ((10 * z - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1]))
            hit = !hit;
        return hit;
      });
    let k = 0;
    for (const st of C.data.streets) {
      const L = new Line(st.p);
      for (const side of [-1, 1])
        for (let a = st.a + 7 + (side + 1) * 3; a < L.len - st.b - 5; a += 10) {
          const type = ++k % 9,
            walk = type >= 7,
            bench = type === 0;
          if (this.rows && type === 3) continue;      // (no hydrants stand about in Paris)
          const offset = st.w / 2 + (C.data.narrow ? 2.47 : 2.28);
          const { x, z, tx, tz } = L.at(a, side * offset, {}),
            nx = side * tz,
            nz = -side * tx;
          const y = C.walkY(x, z);
          if (!Number.isFinite(y) || Math.hypot(tx, tz) < 0.99) continue;
          let good = true;
          const span = walk ? 3.5 : bench ? 1 : 0.4;
          for (let j = -span; j <= span + 0.01; j += 0.4) {
            const X = x + nz * j,
              Z = z - nx * j;
            if (
              !this.free(X, Z, 2.05) ||
              !kerbClear(X, Z, 2.04) ||
              inside(X, Z) ||
              C._onRoute(X, Z) ||
              ![0, 0.36, -0.36].every((d) => Number.isFinite(C.walkY(X + d * nx, Z + d * nz)))
            ) {
              good = false;
              break;
            }
            const q = C.clear(X, Z, y, 0.52);
            if (q[0] !== X || q[1] !== Z) {
              good = false;
              break;
            }
          }
          if (!good) continue;
          const B = this.builder(x, y, z, nx, nz),
            iron = 0x283332,
            wood = 0x925936;
          if (bench || type >= 6) this.spots.push({ x, y, z, nx, nz, bench, walk, k });
          if (bench) {
            for (let i = -2; i <= 2; i++) B(0, 0.45, i * 0.105, 1.84, 0.055, 0.095, wood);
            for (let i = 0; i < 3; i++) B(0, 0.64 + i * 0.13, -0.25, 1.84, 0.105, 0.045, wood);
            for (const d of [-0.7, 0.7]) {
              B(d, 0.47, -0.22, 0.06, 0.94, 0.06, iron);
              B(d, 0.22, 0.2, 0.06, 0.44, 0.06, iron);
              B(d, 0.65, 0, 0.055, 0.055, 0.52, iron);
            }
          } else if (type === 1) {
            B(0, 0.48, 0, 0.48, 0.96, 0.48, iron);
            B(0, 1, 0, 0.54, 0.08, 0.54, 0x111a17);
            for (let i = -2; i <= 2; i++) B(i * 0.09, 0.45, 0.245, 0.055, 0.82, 0.023, 0x58635b);
          } else if (type === 2) {
            B(0, 0.26, 0, 0.62, 0.52, 0.62, 0x867a67);
            B(0, 0.51, 0, 0.69, 0.08, 0.69, 0xa59985);
            for (let i = 0; i < 9; i++)
              B(Math.sin(i) * 0.19, 0.6, Math.cos(i) * 0.19, 0.14, 0.31 + 0.21 * Math.cos(7 * i), 0.17, i % 2 ? 0x445f2b : 0x78864a, i * 0.08);
          } else if (type === 3) {
            B(0, 0.39, 0, 0.21, 0.78, 0.21, 0x982c19);
            B(0, 0.53, 0, 0.42, 0.14, 0.14, 0xb84923);
            B(0, 0.73, 0, 0.265, 0.06, 0.265, 0xddae58);
            B(0, 0.82, 0, 0.09, 0.1, 0.09, iron);
          } else if (type === 4) {
            for (const j of [-1, 1]) B(0.32 * j, 0.4, 0, 0.055, 0.8, 0.055, iron);
            B(0, 0.8, 0, 0.7, 0.055, 0.055, iron);
          } else if (type === 5 && k % 2) {
            B(0, 0.39, 0, 0.14, 0.78, 0.14, iron);
            B(0, 0.75, 0, 0.15, 0.07, 0.15, 0xd8b96a);
            B(0, 0.84, 0, 0.16, 0.1, 0.16, iron);
          } else if (type === 5) {
            B(0, 0.55, 0, 0.075, 1.1, 0.075, iron);
            B(0, 1.17, 0, 0.25, 0.32, 0.16, 0x566369);
            B(0, 1.2, 0.083, 0.18, 0.13, 0.02, 0x162625);
          }
        }
    }
  }
}
