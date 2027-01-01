# Demo tunes for the racing and demolition menus, and the sounds between the tabs (owner, 2026-12-31: the camp's tune "seems like weird
# music for racing or for demolition ... 2 more music tracks ... some clever transitions ... just as catchy somehow").
#   python3 bands.py getaway|nightgrid|hotlap|stomp|crusher|fair OUT.wav     one tune, a loop as in theme.py
#   python3 bands.py changes OUTDIR                                          the sounds between the tabs
# In the game (js/music.js): each tune as sounds/menu-NAME.m4a (ffmpeg -c:a aac -b:a 80k -cutoff 12000), and event_race, event_derby and the first
# 5.2 s of event_crawl laid in menu-changes.m4a at 0.1, 3.6 and 7.9 s (96k), heist.py's at 13.2. The fill and radio ones were demos; demo/ is the page they were heard on.
# Needs what theme.py needs. Everything is written here, note for note; all in E minor like the camp's tune, so they can follow each other.
import os,re,subprocess,sys,tempfile,wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import resample_poly,fftconvolve
import theme
from theme import SR,cut,bump,level,pan,late,room,squeeze,Song
TAIL,PRIME=4,.1
POW=lambda r:[r,r+7,r+12]
class Band:
    """One tune: its players (soundfont), its machines (numpy), a desk."""
    def __init__(s,bpm,bars,swing=0,skip=0): s.skip=skip; s.bpm=bpm; s.bars=bars; s.beat=60/bpm; s.n=round(bars*4*s.beat*SR); s.full=s.n+int(7*SR); s.swing=swing; s.p={}; s.x={}; s.desk=[]; s.seed=3
    def player(s,k,prog,drum=False): s.seed+=1; q=Song(s.bpm,s.seed); q.ch=9 if drum else 0; q.inst(q.ch,prog,110,64,0); s.p[k]=q; return q
    def sw(s,t): f=t%1; return t+(s.swing*(1 if abs(f-.5)<.01 else .5 if f>.01 else 0))
    def put(s,k,M,v=90,up=0,gate=.95,loose=.006):
        q=s.p[k]
        for t,d,p,*a in M:
            for i,y in enumerate(p if isinstance(p,(list,tuple)) else [p]): q.n(q.ch,s.sw(t)+i*.006,d*gate,y+up,v+(a[0] if a else 0),loose)
    def render(s):
        def one(kq):
            k,q=kq
            with tempfile.TemporaryDirectory() as d: return k,theme.play(q,s.full,d)
        with ThreadPoolExecutor(4) as ex: s.x.update(dict(ex.map(one,s.p.items())))
    def shots(s,hits,one):      # a machine's drum: the same hit, here and there, so loud
        y=np.zeros(s.full)
        for t,v in hits:
            a=int(s.sw(t)*s.beat*SR); m=min(len(one),s.full-a); y[a:a+m]+=one[:m]*v
        return y
    def ch(s,x,db,p=0,wet=.1,slap=0): s.desk.append((x,db,p,wet,slap))
    def mix(s,roomlen=1.3,dark=4200,lufs=-15.):
        dry=np.zeros((s.full,2)); wet=np.zeros((s.full,2))
        for x,db,p,w,sl in s.desk:
            y=level(x,db); dry+=pan(y,p); wet+=pan(y,p)*w
            if sl: dry+=pan(cut(late(y,s.beat*.75),350,3500),-p or .5)*sl+pan(cut(late(y,s.beat*1.5),450,2800),p or -.5)*sl*.5
        R=room(roomlen,dark,9); x=dry+np.stack([fftconvolve(wet[:,i],R[:,i])[:s.full] for i in(0,1)],1)*.9
        k=round(s.skip*s.beat*SR); s.n-=k; return finish(x[k:],s.n,lufs)      # skip: beats of the opening left out, so the tune is there soon after the tab is touched
def loud(y):
    with tempfile.TemporaryDirectory() as d:
        save(d+'/a.wav',y); o=subprocess.run(['ffmpeg','-hide_banner','-i',d+'/a.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1])
def save(f,y):
    w=wave.open(f,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes()); w.close()
def limit(y,top=.84): y=squeeze(y,-3,12,.0015,.09); k=top*.75; return np.where(np.abs(y)>k,np.sign(y)*(k+(top-k)*np.tanh((np.abs(y)-k)/(top-k))),y)
def finish(x,n,lufs):
    p=int((TAIL+2*PRIME)*SR); y=np.vstack([x[:n],x[:p]+x[n:n+p]]); y=np.stack([bump(cut(y[:,i],32),300,-1.5) for i in(0,1)],1); y=squeeze(y,-14,1.8,.02,.2)
    for _ in range(2): y=y*10**((lufs-loud(y))/20); z=limit(y); y=z if _ else y
    return limit(y*10**((lufs-loud(y))/20))
# ---------------------------------------------------------------- amplifier, machines, voices
def amp(x,gain,lo=100,top=4800,mid=3.):
    x=cut(x,lo); x=bump(x,750,5,.7); x=level(x,-14); u=resample_poly(x,4,1)*gain; u=np.tanh(u+.12)-np.tanh(.12); u=.8*u+.2*np.tanh(3*u); y=resample_poly(u,1,4)[:len(x)]
    y=cut(cut(cut(y,80),None,top),None,top*1.25); return bump(bump(bump(y,2500,mid,.8),420,-3.5),115,2.5)
def blep(ph,dt): y=2*ph-1; a=ph<dt; t=ph/dt; y=y-np.where(a,2*t-t*t-1,0); b=ph>1-dt; t=(ph-1)/dt; return y-np.where(b,t*t+2*t+1,0)
def saws(hz,spread,n,r):
    o=0
    for c in np.linspace(-spread,spread,n): dt=hz*2**(c/1200)/SR; o=o+blep((np.cumsum(dt)+r.random())%1,dt)
    return o/np.sqrt(n)
F=lambda p:440*2**((p-69)/12)
def synth(b,M,spread=9,n=3,dark=700,bright=5000,dec=.18,att=.004,rel=.06,sus=.6,sub=0,vib=0,glide=0,seed=1):
    """Each note twice, dull and bright, and an envelope that goes from one to the other: a filter closing."""
    r=np.random.default_rng(seed); D=np.zeros(b.full); B=np.zeros(b.full); last=None
    for t,d,p,*a in sorted(M,key=lambda m:m[0]):
        i=int(b.sw(t)*b.beat*SR); m=int((d*b.beat+rel)*SR); m=min(m,b.full-i); k=np.arange(m)/SR; q=np.full(m,float(p))
        if glide and last is not None: q+=(last-p)*np.exp(-k/glide)
        if vib: q+=vib*np.clip((k-.2)/.3,0,1)*np.sin(2*np.pi*5.6*k)
        last=p; x=saws(F(q),spread,n,r)+(sub*np.sin(2*np.pi*np.cumsum(F(q-12))/SR) if sub else 0)
        e=np.minimum(1,k/att)*np.minimum(1,np.maximum(0,(m/SR-k)/rel))*(a[0] if a else 1); w=np.exp(-k/dec)*(1-sus)+sus; D[i:i+m]+=x*e*(1-w); B[i:i+m]+=x*e*w
    return cut(cut(D,None,dark),None,dark)+cut(cut(B,None,bright),None,bright)
def kick808(f0=46,len_=.32,click=.5): k=np.arange(int(len_*SR))/SR; return np.sin(2*np.pi*np.cumsum(f0+150*np.exp(-k/.018)+60*np.exp(-k/.05))/SR)*np.exp(-k/(len_*.38))+click*np.exp(-k/.002)*np.random.default_rng(1).normal(0,.5,len(k))
def gated(seed=2):      # the big snare that stops short
    r=np.random.default_rng(seed); k=np.arange(int(.30*SR))/SR; z=r.normal(0,1,len(k)); return .8*np.sin(2*np.pi*np.cumsum(185+90*np.exp(-k/.012))/SR)*np.exp(-k/.07)+.55*cut(z,900,8500)*(np.exp(-k/.05)+.38*(k<.20)*np.exp(-np.maximum(0,k-.17)/.01))
def clap(seed=3):
    r=np.random.default_rng(seed); k=np.arange(int(.25*SR))/SR; z=cut(r.normal(0,1,len(k)),900,6500); return z*(sum(np.exp(-np.maximum(0,k-o)/.006)*(k>=o) for o in(0,.011,.023))+.8*np.exp(-np.maximum(0,k-.03)/.06)*(k>=.03))
def metal(f,seed,ring=.35):      # a struck drum lid, a brake disc: partials that do not belong together
    r=np.random.default_rng(seed); k=np.arange(int(ring*4*SR))/SR; y=sum(np.sin(2*np.pi*f*h*k+r.uniform(0,6))*np.exp(-k/(ring/(1+.35*i)))/(1+.3*i) for i,h in enumerate((1,1.51,2.17,2.76,3.54,4.63,5.9,7.2))); return y+cut(r.normal(0,1,len(k)),2000,9000)*np.exp(-k/.012)*1.5
def hey(seed=5,p=52,n=9):      # a crowd's "hey!": many throats, two vowels
    r=np.random.default_rng(seed); m=int(.42*SR); k=np.arange(m)/SR; o=np.zeros((m))
    for _ in range(n):
        f=F(p+r.choice([0,0,7,12])+r.normal(0,.35))*(1+.10*np.exp(-k/.05)-.16*np.clip((k-.16)/.25,0,1)); x=saws(f,0,1,r)+.25*r.normal(0,1,m); s=r.normal(1,.05); z=0
        for (a,bb),g in zip(((560,420),(1750,2250),(2600,2950)),(1,.7,.35)): lo=cut(cut(x,a*s*.82),None,a*s*1.18); hi=cut(cut(x,bb*s*.85),None,bb*s*1.15); w=np.clip(k/.28,0,1); z=z+g*(lo*(1-w)+hi*w)
        d=int(abs(r.normal(0,.012))*SR); e=np.minimum(1,k/.018)*np.exp(-np.maximum(0,k-.17)/.06); o+=np.pad(z*e,(d,0))[:m]
    return o+cut(r.normal(0,1,m),2500,6000)*np.exp(-k/.03)*.25
def duck(b,x,hits,deep=.55,back=.16): g=np.ones(b.full); [g.__setitem__(slice(a,a+int(.5*SR)),np.minimum(g[a:a+int(.5*SR)],1-deep*np.exp(-np.arange(min(int(.5*SR),b.full-a))/SR/back))) for a in(int(b.sw(t)*b.beat*SR) for t,_ in hits)]; return x*g
at=lambda off,M,up=0:[(off+m[0],m[1],[y+up for y in m[2]] if isinstance(m[2],(list,tuple)) else m[2]+up,*m[3:]) for m in M]
def leans(b,k,M,frm=-100,least=1.4):      # up into the long notes, then the arm
    q=b.p[k]
    for t,d,p,*_ in M:
        if d>=least: [q.bend(0,t+.05*i,frm*(1-i/4)) for i in range(5)]; [q.bend(0,t+.9+.12*i,(16 if i%2 else -16)) for i in range(int((d-1)/.12))]; q.bend(0,t+d*.97,0)
def rock(b,bars,kicks,snares,hats='8',crash=(),fills=(),kit=16):      # a drummer
    for k in('kick','snare','cym','tom'):
        if k not in b.p: b.player(k,kit,True)
    for i in bars:
        t=i*4; f=i in fills
        b.put('kick',[(t+a,.2,36) for a in kicks],104); b.put('snare',[(t+a,.2,38 if v>60 else 37+1,v-100) for a,v in snares if not(f and a>=2)],100)
        if hats=='8': b.put('cym',[(t+.5*j,.2,46 if j==7 and i%2 else 42,-16 if j%2 else 0) for j in range(8)],74)
        if hats=='16': b.put('cym',[(t+.25*j,.1,42,(0,-26,-12,-22)[j%4]) for j in range(16)],76)
        if hats=='ride': b.put('cym',[(t+j,.5,51) for j in range(4)]+[(t+j+.5,.3,51,-20) for j in range(4)],80)
        if hats=='4': b.put('cym',[(t+j,.3,49 if j==0 else 46,0 if j%2==0 else -8) for j in range(4)],76)
        if f: b.put('tom',[(t+2+.25*j,.2,(50,50,48,48,45,45,41,41)[j],j*2) for j in range(8)],94); b.put('snare',[(t+2+.5*j,.2,38,-20+6*j) for j in range(4)],100)
    b.put('cym',[(c*4,3,49) for c in crash],104)
def drumdesk(b,lift=0,wet=.12,sub=True):
    K=b.x['kick']; b.ch(bump(bump(cut(K,35),60,4),3200,5),-19+lift,0,.02); S=b.x['snare']; b.ch(bump(bump(cut(S,120),200,3),4500,4),-19.5+lift,-.04,wet*1.6); b.ch(cut(b.x['cym'],400),-29+lift,.18,wet)
    if np.abs(b.x['tom']).max()>0: b.ch(bump(cut(b.x['tom'],60),110,3),-19+lift,.12,wet)
# ---------------------------------------------------------------- racing 1, "Getaway": a surf guitar outruns the law, two trumpets lean out of the window
HOOK1=[(0,.5,64),(.5,.5,64),(1,.5,67),(1.5,1,71),(2.5,.5,69),(3,.5,67),(3.5,.5,69),(4,1.5,64),(5.5,.5,62),(6,1.9,64),
    (8,.5,67),(8.5,.5,67),(9,.5,71),(9.5,1,74),(10.5,.5,72),(11,.5,71),(11.5,.5,72),(12,1.5,69),(13.5,.5,66),(14,1.9,69),
    (16,.5,64),(16.5,.5,64),(17,.5,67),(17.5,1,71),(18.5,.5,69),(19,.5,67),(19.5,.5,69),(20,1.5,64),(21.5,.5,67),(22,1,71),(23,1,76),
    (24,1,76),(25,.5,74),(25.5,1,72),(26.5,.5,71),(27,1,72),(28,.5,71),(28.5,.5,72),(29,.5,71),(29.5,.5,69),(30,.5,66),(30.5,1.4,63)]
def getaway():
    b=Band(160,36); A='Em Em G D Em Em C B7'.split(); Bm='Am Am G G F F B7 B7'.split(); form=['Em']*4+A+A+Bm+A
    R={'Em':40,'G':43,'D':38,'C':36,'B7':35,'Am':45,'F':41}; C={'Em':[52,55,59,64],'G':[50,55,59,67],'D':[50,57,62,66],'C':[52,55,60,64],'B7':[51,57,59,66],'Am':[52,57,60,64],'F':[53,57,60,65]}
    b.player('bass',34); b.player('lead',27); b.player('chop',27); b.player('chop2',27); b.player('tr1',56); b.player('tr2',56); b.player('ac',25); b.player('hand',0,True)
    for i,c in enumerate(form):
        t=i*4; r=R[c]; g=[r,r,r,r+7,r+12 if r<41 else r,r+7,r,r+7] if i>=2 else [r]*8; b.put('bass',[(t+.5*j,.46,y,6 if j%4==0 else 0) for j,y in enumerate(g)],92)
        ch=C[c]
        for k in('chop','chop2'): b.put(k,[(t+1,.3,ch),(t+3,.3,ch),(t+1.5,.2,ch[1:],-22),(t+3.5,.2,ch[1:],-22)],84)
        b.put('ac',[(t+.5*j,.4,ch if j%2 else ch[:2],(-18,0,-12,-4)[j%4]) for j in range(8)],74)
        b.put('hand',[(t+.25*j,.1,70,(0,-24,-10,-20)[j%4]) for j in range(16)]+[(t+1,.2,54),(t+3,.2,54)],66)
    roll=[(.25*j,.24,40 if j<48 else 40+(j-48)//4*1,-22+j//3) for j in range(56)]      # the engine: one string, picked as fast as it goes, and then it climbs
    b.put('lead',roll,86); b.put('lead',[(14,.5,59),(14.5,.5,62),(15,.5,63),(15.5,.5,59)],96)
    low=at(16,HOOK1,-12); b.put('lead',low,100); leans(b,'lead',low)
    trem=[(t+.25*j,.24,p,-(j%2)*8) for t,d,p in HOOK1 for j in range(max(1,int(d*4)))]; b.put('lead',at(48,trem,-12),100); b.put('lead',at(112,trem,-12),104)
    TR=[(0,1.5,76),(1.5,.5,74),(2,1,72),(3,1,74),(4,2.6,72),(7,.5,69),(7.5,.5,71),(8,1.5,74),(9.5,.5,72),(10,1,71),(11,1,72),(12,2.6,71),(15,.5,67),(15.5,.5,69),(16,1.5,72),(17.5,.5,71),(18,1,69),(19,1,71),(20,2.6,69),(23,.5,65),(23.5,.5,69),(24,1,71),(25,1,72),(26,1,71),(27,1,69),(28,1,71),(29,1,75),(30,1.8,78)]
    TH=[(t,d,{76:72,74:71,72:69,71:67,69:65,67:62,65:60,75:71,78:75}[p]) for t,d,p in TR]
    b.put('tr1',at(80,TR),100); b.put('tr2',at(80,TH),96); b.put('lead',[(80+8*i+6,.5,y) for i,y in enumerate((52,50,53,51))]+[(80+8*i+6.5,1.3,y) for i,y in enumerate((57,55,57,54))],92)
    stab=lambda o,p:[(o+4+2,.3,p),(o+4+2.5,.3,p),(o+4+3,.9,p)]
    for o in(48,112): b.put('tr1',stab(o,71)+stab(o+8,69)+stab(o+16,76)+[(o+28,.4,71),(o+29,.4,75),(o+30,1.6,78)],96); b.put('tr2',stab(o,67)+stab(o+8,66)+stab(o+16,71)+[(o+28,.4,66),(o+29,.4,71),(o+30,1.6,75)],92)
    b.put('tr1',at(112,HOOK1[17:20]+HOOK1[31:36],0),88)
    rock(b,range(2,36),(0,2,2.5),((1,104),(1.5,92),(3,104)),'8',(4,12,20,28),(3,11,19,27,35),8); b.render(); x=b.x
    L=bump(bump(x['lead'],1900,4,.7),320,-2); L=np.tanh(level(cut(L,85),-15)*3.6)/3.6; L=cut(L,None,6800)*(1+.18*np.sin(2*np.pi*8*np.arange(b.full)/SR))
    drumdesk(b); b.ch(bump(bump(np.tanh(level(cut(x['bass'],38),-14)*3)/3,900,4),85,5),-17.5); b.ch(L,-15.5,.05,.4,.16); b.ch(bump(cut(x['chop'],250),2800,4),-27,-.7,.3); b.ch(bump(cut(x['chop2'],250),2400,4),-27,.7,.3); b.ch(cut(x['ac'],300),-30,-.35,.1)
    b.ch(bump(cut(x['tr1'],200),2600,2),-20.5,.28,.35,.07); b.ch(bump(cut(x['tr2'],200),2300,2),-22,-.3,.35,.07); b.ch(cut(x['hand'],500),-33,-.4,.15); return b,b.mix(1.5)
# ---------------------------------------------------------------- racing 2, "Night Grid": machines, a city at night, a tune for the last lap
HOOK2=[(0,.75,71),(.75,.75,74),(1.5,1.5,76),(3,.5,74),(3.5,.5,71),(4,.75,69),(4.75,.75,71),(5.5,2.2,67),(8,.75,67),(8.75,.75,71),(9.5,1.5,72),(11,.5,71),(11.5,.5,67),(12,.75,66),(12.75,.75,67),(13.5,2.3,69),
    (16,.75,71),(16.75,.75,74),(17.5,1.5,76),(19,.5,74),(19.5,.5,71),(20,.75,74),(20.75,.75,76),(21.5,2.2,79),(24,.75,79),(24.75,.75,78),(25.5,1.5,76),(27,1,74),(28,.75,74),(28.75,.75,76),(29.5,2.3,78)]
def nightgrid():
    b=Band(132,32,0,16); A='Em Em C D Em G C D'.split(); Bm='C D Em Em C D B7 B7'.split(); form=A+A+Bm+A
    R={'Em':40,'G':43,'D':38,'C':36,'B7':35}; C={'Em':[52,59,64,67],'G':[55,59,62,67],'D':[54,57,62,66],'C':[52,55,60,67],'B7':[51,57,59,66]}
    bass=[];arp=[];padm=[];g=[];kicks=[];snr=[];hats=[]
    for i,c in enumerate(form):
        t=i*4; r=R[c]; q=i//8
        bass+=[(t+.25*j,.2,r+(12 if j%4==2 else 0),1 if j%4==0 else .8) for j in range(16)]
        n=C[c]+[C[c][0]+12,C[c][1]+12]; arp+=[(t+.25*j,.16,n[(0,2,4,3,5,4,2,3)[j%8]]+12,.9 if j%3==0 else .6) for j in range(16)]
        padm+=[(t,3.95,y,1) for y in C[c]]; 
        if q in(1,3): g+=[(t,1.4,POW(r+(12 if r<38 else 0))),(t+1.5,1.4,POW(r+(12 if r<38 else 0))),(t+3,.9,POW(r+(12 if r<38 else 0)))]
        if i>=6: kicks+=[(t+j,1) for j in range(4)]
        if i>=6: snr+=[(t+1,1),(t+3,1)]; hats+=[(t+.5+j,1) for j in range(4)]+[(t+.25*j,.35) for j in range(16)]
        if i%8==7: snr+=[(t+3.25,.6),(t+3.5,.75),(t+3.75,.9)]
    b.player('tom',16,True); b.player('crash',16,True); b.player('gt',27); b.player('gt2',27)
    for i in(7,15,23,31): b.put('tom',[(i*4+2+.25*j,.3,(50,50,48,48,45,45,43,41)[j]) for j in range(8)],106)
    b.put('crash',[(o,3,49) for o in(16,32,64,96)],100); b.put('gt',g,92); b.put('gt2',g,92); b.render(); x=b.x
    LIFT=[(0,3,76),(3,.5,74),(3.5,.5,76),(4,3,78),(7,1,74),(8,2.5,79),(10.5,.5,78),(11,1,76),(12,3.6,71),(16,3,76),(19,.5,74),(19.5,.5,76),(20,3,78),(23,1,81),(24,2,83),(26,1,81),(27,1,78),(28,1.5,75),(29.5,.5,78),(30,1.8,83)]
    lead=at(0,HOOK2)[:0]+at(32,HOOK2)+at(64,LIFT)+at(96,HOOK2); under={71:67,74:71,76:72,69:66,67:64,72:67,66:62,79:76,78:74}
    L=synth(b,lead,12,5,1800,5200,.5,.008,.10,.7,0,.18,.025,2); L2=synth(b,at(96,HOOK2,12),7,3,2500,6500,.4,.008,.1,.6,0,.18,.025,3); L3=synth(b,[(96+t,d,under[p]) for t,d,p in HOOK2],9,3,1400,4200,.4,.008,.1,.6,0,.15,.025,4)
    first=synth(b,[(t,d*.5,p+12) for t,d,p in HOOK2 if t>=16],3,2,900,3500,.10,.003,.2,.15,0,0,0,7)      # a bell hints at the tune before it comes
    P=synth(b,padm,16,5,600,2300,1.2,.12,.35,.4,0,0,0,5); Ar=synth(b,arp,5,2,500,4200,.07,.002,.05,.12,0,0,0,6); Ba=synth(b,bass,6,2,260,2600,.07,.002,.02,.12,.9,0,0,8)
    w=np.clip(np.arange(b.full)/SR/(16*b.beat)-1,0,1); Ba=cut(Ba,None,420)*(1-w)+Ba*w      # the filter opens over the four bars before the tune
    K=b.shots(kicks,kick808()); r=np.random.default_rng(4); k=np.arange(int(.06*SR))/SR; H=b.shots(hats,cut(r.normal(0,1,len(k)),7000)*np.exp(-k/.014))
    b.ch(K,-16.5,0,.01); b.ch(b.shots(snr,gated()),-18,0,.25); b.ch(H,-34,.2,.05); b.ch(x['tom'],-19,-.1,.3); b.ch(cut(x['crash'],500),-30,.2,.2)
    b.ch(duck(b,Ba,kicks,.45,.10),-18.5); b.ch(duck(b,Ar,kicks,.4),-27,.4,.25,.25); b.ch(duck(b,cut(P,180),kicks,.55),-25.5,-.12,.5)
    b.ch(amp(x['gt'],9),-25.5,-.75,.1); b.ch(amp(x['gt2'],9),-25.5,.75,.1); b.ch(cut(L,250),-18.5,0,.35,.2); b.ch(cut(L2,400),-28,.3,.4,.15); b.ch(cut(L3,250),-25,-.35,.3); b.ch(cut(first,400),-27,-.3,.5,.35); return b,b.mix(1.9,5200)
# ---------------------------------------------------------------- racing 3, "Hot Lap": a seventies car chase, horns over a bass that will not sit still
def hotlap():
    b=Band(126,32,0,16); A='E E A A E E C B'.split(); Bm='C D E E C D B B'.split(); form=A+A+Bm+A
    b.player('bass',33); b.player('clav',7); b.player('wah',28); b.player('tp',56); b.player('sec',61); b.player('bari',67); b.player('org',17); b.player('str',48); b.player('cong',0,True)
    LINE={'E':[(0,.4,40),(.75,.2,40),(1,.4,52),(1.75,.25,50),(2,.4,47),(2.5,.25,45),(2.75,.25,46),(3,.4,47),(3.5,.4,50)],'A':[(0,.4,45),(.75,.2,45),(1,.4,57),(1.75,.25,55),(2,.4,52),(2.5,.25,50),(2.75,.25,51),(3,.4,52),(3.5,.4,43)],
      'C':[(0,.4,36),(.75,.2,36),(1,.4,48),(1.75,.25,46),(2,.4,43),(2.75,.25,43),(3,.4,48),(3.5,.4,37)],'D':[(0,.4,38),(.75,.2,38),(1,.4,50),(1.75,.25,48),(2,.4,45),(2.75,.25,45),(3,.4,50),(3.5,.4,39)],'B':[(0,.4,35),(.75,.2,35),(1,.4,47),(1.75,.25,45),(2,.4,42),(2.75,.25,42),(3,.4,45),(3.5,.4,39)]}
    V={'E':[62,67,71],'A':[61,67,69],'C':[58,64,67],'D':[60,66,69],'B':[57,63,66]}
    for i,c in enumerate(form):
        t=i*4; b.put('bass',at(t,LINE[c]),102); v=V[c]
        b.put('clav',[(t+.25*j,.14,v if j in(3,6,11,14) else v[0]-(12 if j%4==0 else 0),0 if j in(3,6,11,14) else -26) for j in range(16) if j not in(1,5,9)],92)
        b.put('wah',[(t+.25*j,.10,[v[1]-12,v[2]-12] if j%4==2 else v[1]-12,0 if j%4==2 else -18) for j in range(16)],88)
        b.put('cong',[(t+a,.2,n,d) for a,n,d in((0,63,-10),(.75,63,-20),(1,62,0),(1.5,64,-4),(1.75,64,-14),(2.5,63,-10),(3,62,0),(3.5,64,-2),(3.75,64,-8))],84)
        if i>=8: b.put('org',[(t,3.9,[y+(0 if y>60 else 12) for y in v],-10)],70)
        if i//8 in(2,): b.put('str',[(t+.5*j,.45,v[2]+12+(0 if j%2==0 else -2)) for j in range(8)],82)
    H=[(0,.3,76),(.75,.3,76),(1.5,.4,79),(2,.3,76),(2.5,.4,74),(3,1.6,71),(5.5,.3,69),(5.75,.3,70),(6,1.4,71),
       (8,.3,76),(8.75,.3,76),(9.5,.4,79),(10,.3,76),(10.5,.4,74),(11,1.8,73),(13.5,.3,71),(13.75,.3,73),(14,1.4,74),
       (16,.3,76),(16.75,.3,76),(17.5,.4,79),(18,.3,76),(18.5,.4,79),(19,2,83),(21.5,.3,81),(21.75,.3,79),(22,1.4,76),
       (24,.75,79),(24.75,.75,76),(25.5,1.2,72),(27,.5,74),(27.5,.5,76),(28,.3,75),(28.75,.3,75),(29.5,.4,78),(30,1.6,83)]
    DN={76:71,79:74,74:71,71:67,69:64,70:65,73:69,83:79,81:76,72:67,75:71,78:75}
    LF=[(0,3,79),(3,.5,76),(3.5,.5,79),(4,3,81),(7,1,78),(8,1.5,83),(9.5,.5,81),(10,1,79),(11,1,78),(12,3,76),(16,3,79),(19,.5,76),(19.5,.5,79),(20,3,81),(23,1,78),(24,.5,75),(24.5,.5,78),(25,2.5,81),(28,.5,83),(28.5,.5,81),(29,.5,78),(29.5,.5,75),(30,1.8,71)]
    for o,v in((32,100),(96,106)): b.put('tp',at(o,H),v); b.put('sec',at(o,[(t,d,DN[p]) for t,d,p in H]),v-6); b.put('bari',at(o,[(t,d,p-24) for t,d,p in H]),v-10)
    b.put('sec',at(64,LF),92); b.put('tp',at(64,[(t,d,p) for t,d,p in LF if d>=1]),84); b.put('bari',[(64+t,.4,p) for t,p in((6.5,43),(7,45),(22.5,45),(23,47),(14.5,47),(15,50),(15.5,52))],96)
    b.put('org',at(0,[(16,.5,76),(16.5,.5,79),(17,1.5,83),(19,.5,81),(19.5,.5,79),(20,2.5,76),(24,1,72),(25,1,76),(26,1.5,79),(28,1,75),(29,1,78),(30,1.8,81)]),84)
    rock(b,range(0,32),(0,.75,2.5),((1,104),(1.75,42),(2.25,40),(3,104),(3.75,44)),'16',(8,16,24),(7,15,23,31),8); b.render(); x=b.x
    N=np.arange(b.full)/SR; W=x['wah']; lo,mi,hi=[cut(cut(W,f*.72),None,f*1.35) for f in(550,1100,2100)]; u=.5-.5*np.cos(2*np.pi*N/b.beat); WW=lo*np.clip(1-2*u,0,1)+mi*(1-np.abs(2*u-1))+hi*np.clip(2*u-1,0,1)
    O=np.tanh(level(x['org'],-15)*3)/3*(1+.16*np.sin(2*np.pi*6.4*N)); drumdesk(b,-.5,.08); b.ch(bump(bump(np.tanh(level(cut(x['bass'],36),-14)*3.2)/3.2,1100,5),80,5),-15.5); b.ch(bump(cut(x['clav'],250),2200,4),-25.5,-.5,.08); b.ch(WW,-25,.55,.1)
    b.ch(cut(O,200),-25.5,-.25,.25); b.ch(bump(cut(x['tp'],250),3000,3),-20,.2,.25,.05); b.ch(bump(cut(x['sec'],200),2200,2),-20.5,-.15,.25); b.ch(cut(x['bari'],80),-25,.35,.15); b.ch(cut(x['str'],400),-26,.1,.5); b.ch(cut(x['cong'],150),-27,-.55,.15); return b,b.mix(1.1)
# ---------------------------------------------------------------- demolition 1, "Junkyard Stomp": boots, chains, a fuzzed slide, a crowd
RIFF=[(0,.5,40),(.5,.5,40),(1,.5,43),(1.5,.5,45),(2,.75,46),(2.75,.25,45),(3,.5,43),(3.5,.5,40),(4,.5,38),(4.5,1.4,40)]
def stomp():
    b=Band(104,28,.10,8); b.player('s1',27); b.player('s2',27); b.player('bass',34); b.player('harp',22); b.player('lead',27)
    for k in('kick','snare','cym','tom'): b.player(k,16,True)
    ROOT=[0]*4+[0]*8+[0]*8+[5,5,0,0,-4,-5,0,0]; booms=[];claps=[];ting=[];chain=[];heys=[]
    for i,r in enumerate(ROOT):
        t=i*4
        booms+=[(t,1),(t+.5,.7),(t+2,1),(t+2.5,.75) if i%2 else (t+3.5,.6)]; claps+=[(t+1,1),(t+3,1)]; ting+=[(t+1.5,.7),(t+3.5,1)] if i%2 else [(t+3.5,.8)]; chain+=[(t+.5*j,.5 if j%2 else .9) for j in range(8)]
        if i>=4: b.put('kick',[(t,.2,36),(t+2,.2,36),(t+2.5,.2,36)],104); b.put('snare',[(t+1,.2,38),(t+3,.2,38)],104)
        if i>=12: b.put('cym',[(t+.5*j,.2,46 if j%2==0 else 42,-14*(j%2)) for j in range(8)],74)
    b.put('cym',[(o*4,3,49) for o in(4,12,20,26)],104)
    for i in(3,11,19,27): b.put('tom',[(i*4+2+y,.3,n,10*y) for y,n in((0,50),(.5,48),(1,45),(1.25,45),(1.5,41),(1.75,41))],100)
    def riff(o,up=0,whole=True):
        M=at(o,[m for m in RIFF if whole or m[0]<4],up)
        for k in('s1','s2'): b.put(k,M,100); b.put(k,[(m[0],m[1],m[2]+7) for m in M if m[1]>=.5],84)
        b.put('bass',[(t,d,p if p>=35 else p) for t,d,p in M],100)
        for k in('s1','s2'): [b.p[k].bend(0,b.sw(o+2)+.05*j,-100*(1-j/5)) for j in range(6)]
    for o in range(16,80,8): riff(o)
    riff(80,5); riff(88); riff(104)
    for o,y in((96,36),(100,35)):
        for k in('s1','s2'): b.put(k,[(o,1.4,POW(y+(12 if y<38 else 0))),(o+1.5,.5,POW(y+12)),(o+2,1.9,POW(y+12))],100)
        b.put('bass',[(o,1.4,y),(o+1.5,.5,y),(o+2,1.9,y)],100)
    heys=[(o+6.5,1) for o in range(16,80,8)]+[(o+7.5,1) for o in range(48,80,8)]+[(86.5,1),(94.5,1),(99,1),(103,1),(110,1),(111,1)]+[(10.5,.8),(14.5,.8)]
    HARP=[(0,1,71),(1,.5,74),(1.5,1.5,76),(3,.5,74),(3.5,.5,71),(4,1,69),(5,.5,70),(5.5,1,71),(8,1,71),(9,.5,74),(9.5,1.5,76),(11,.5,79),(11.5,.5,76),(12,1,74),(13,.5,71),(13.5,1.2,69),
          (16,1,71),(17,.5,74),(17.5,1.5,76),(19,.5,74),(19.5,.5,71),(20,1,69),(21,.5,70),(21.5,1,71),(24,.5,79),(24.5,.5,79),(25,1,76),(26,.5,74),(26.5,.5,71),(27,.5,69),(27.5,.5,67),(28,.5,62),(28.5,2,64)]
    b.put('harp',at(48,HARP),104); leans(b,'harp',at(48,HARP),-120,.95)
    SL=[(0,2.8,76),(3,.5,79),(3.5,.5,76),(4,1.5,74),(5.5,2,72),(8,2.8,71),(11,.5,74),(11.5,.5,71),(12,1.5,69),(13.5,2,67),(16,1.5,76),(17.5,.5,74),(18,1.9,72),(20,1.5,75),(21.5,.5,74),(22,1.9,71),(24,.5,79),(24.5,.5,79),(25,1,76),(26,.5,74),(26.5,.5,71),(27,.5,69),(27.5,.5,67),(28,.5,62),(28.5,2.4,64)]
    b.put('lead',at(80,SL,-12),104); leans(b,'lead',at(80,SL,-12),-190,1.4); b.put('harp',at(80,SL[18:]),100); b.render(); x=b.x
    r=np.random.default_rng(3); k=np.arange(int(.14*SR))/SR; ch=cut(r.normal(0,1,len(k)),3500,9500)*np.exp(-k/.03)*(1+.9*np.sin(2*np.pi*47*k)); boot=kick808(58,.28,.9)+.5*np.pad(cut(r.normal(0,1,int(.1*SR)),None,500)*np.exp(-np.arange(int(.1*SR))/SR/.03),(0,int(.28*SR)-int(.1*SR)))
    b.ch(b.shots(booms,boot),-16.5,0,.12); b.ch(b.shots(claps,clap()),-22,-.25,.35); b.ch(b.shots([(t+.012,v) for t,v in claps],clap(8)),-23,.35,.35); b.ch(b.shots(ting,metal(410,2,.22)),-26.5,.45,.35); b.ch(b.shots([(t+.5,v) for t,v in ting[::2]],metal(287,6,.3)),-29,-.5,.35); b.ch(b.shots(chain,ch),-34,-.35,.1)
    b.ch(b.shots(heys,hey(5)),-19.5,-.2,.45); b.ch(b.shots(heys,hey(6,55)),-20.5,.25,.45); drumdesk(b,-2)
    b.ch(amp(x['s1'],14,85,4200),-21,-.6,.1); b.ch(amp(x['s2'],14,85,3900),-21,.6,.1); b.ch(bump(np.tanh(level(cut(x['bass'],36),-14)*4)/4,800,4),-18.5); b.ch(amp(x['harp'],3,250,5200,4),-17.5,.08,.3,.12); b.ch(amp(x['lead'],8,150,5000),-18.5,-.1,.3,.12); return b,b.mix(1.1,3600)
# ---------------------------------------------------------------- demolition 2, "Crusher": down-picked and double-kicked, two guitars singing together on top
def crusher():
    b=Band(144,36); 
    for k,p in(('m1',28),('m2',28),('g1',27),('g2',27),('l1',27),('l2',27),('bass',34)): b.player(k,p)
    b.player('bell',14)
    ting=[]
    def both(a,c,M,v): b.put(a,M,v); b.put(c,M,v)
    def gallop(o,var):
        ch=[(t,.22,40,0 if t%1==0 else -8) for t in(0,.5,.75,1,1.5,1.75,4,4.5,4.75,5,5.5,5.75)]; both('m1','m2',at(o,[(t,d,[p,p+7],v) for t,d,p,v in ch]),112); tail=[(2,.5,43),(2.5,.5,45),(3,.5,46),(3.5,.5,45)]+([(6,.5,43),(6.5,.5,41),(7,.9,40)] if var==0 else [(6,.5,46),(6.5,.5,45),(7,.5,43),(7.5,.5,38)])
        both('g1','g2',at(o,[(t,d,POW(p)) for t,d,p in tail]),100); b.put('bass',at(o,[(t,d,p) for t,d,p,_ in ch]+[(t,d,p) for t,d,p in tail]),104)
    for j in range(4): gallop(8*j,j%2)
    HY=[(0,1.5,76),(1.5,.5,78),(2,1,79),(3,1,78),(4,1.5,76),(5.5,.5,74),(6,1.9,71),(8,1.5,72),(9.5,.5,74),(10,1,76),(11,1,74),(12,1.5,74),(13.5,.5,72),(14,1.9,69),
        (16,1.5,76),(17.5,.5,78),(18,1,79),(19,1,83),(20,1.5,81),(21.5,.5,79),(22,1.9,78),(24,1,79),(25,.5,78),(25.5,1,76),(26.5,.5,74),(27,1,72),(28,1,71),(29,1,75),(30,1.9,78)]
    U={76:71,78:74,79:76,74:71,71:67,72:67,69:66,83:79,81:78,75:71}
    ROOTS=[40,40,36,38,40,43,36,35]
    def anthem(o):
        for i,r in enumerate(ROOTS):
            t=o+4*i; g=r+12 if r<38 else r; both('g1','g2',[(t,1.9,POW(g)),(t+2,1.9,POW(g))],98); b.put('bass',[(t+.5*j,.45,r) for j in range(8)],102); both('m1','m2',[(t+.25*j,.2,g,-10*(j%2)) for j in(2,3,6,7,10,11,14,15)],96)
        b.put('l1',at(o,HY),104); b.put('l2',at(o,[(t,d,U[p]) for t,d,p in HY]),100); leans(b,'l1',at(o,HY),-100,1.4); leans(b,'l2',at(o,[(t,d,U[p]) for t,d,p in HY]),-100,1.4)
    anthem(32); 
    DROP=[(0,1.4,40),(1.5,.5,40),(2,.5,43),(2.5,1.4,41),(4,1.4,40),(5.5,.5,40),(6,.5,46),(6.5,1.4,45)]      # half the speed, twice the weight
    for j in range(4):
        o=64+8*j; M=DROP if j<3 else DROP[:4]+[(4,.5,40),(4.5,.5,43),(5,.5,45),(5.5,.5,46),(6,.5,47),(6.5,.5,50),(7,.9,51)]
        both('g1','g2',at(o,[(t,d,POW(p)) for t,d,p in M]),106); b.put('bass',at(o,M),108); ting+=[(o+2,1),(o+6,1),(o+7.5,.6)]; b.put('bell',[(o,4,52)],90)
        if j>=2: b.put('l1',[(o+.0,3.8,76+(0 if j==2 else 2)),(o+4,3.8,79 if j==2 else 83)],88)
    gallop(96,0); gallop(104,1); 
    for o in(112,120): b.put('l1',at(o,[m for m in at(-16,HY) if 0<=m[0]<8] if o==112 else [m for m in at(-24,HY) if m[0]>=0]),104); b.put('l2',at(o,[(t,d,U[p]) for t,d,p in (at(-16,HY) if o==112 else at(-24,HY)) if 0<=t<8]),100)
    for i,r in enumerate((40,43,36,35)): t=112+4*i; g=r+12 if r<38 else r; both('g1','g2',[(t,3.8,POW(g))],100); b.put('bass',[(t+.5*j,.45,r) for j in range(8)],102); 
    b.put('bass',[(128+a,d,p) for a,d,p in((0,3.8,40),(4,3.8,40),(8,3.8,40),(12,3.8,35))],104); both('g1','g2',[(128,7.8,POW(40)),(136,3.8,POW(40)),(140,3.8,POW(47))],100); b.put('l1',[(128,3.8,76),(132,1.5,74),(133.5,.5,72),(134,2,71),(136,3.8,76),(140,1,71),(141,1,75),(142,1.8,78)],100)
    fast=(0,.5,.75,1,1.5,1.75,2,2.5,3,3.5); rock(b,range(0,8),fast,((1,104),(3,104)),'8',(0,4),(7,)); rock(b,range(8,16),[.25*j for j in range(16)],((1,104),(3,104)),'ride',(8,12),(15,)); rock(b,range(16,24),(0,1.5,2.5),((2,108),),'4',(16,18,20,22),(23,)); rock(b,range(24,28),fast,((1,104),(3,104)),'8',(24,),()); rock(b,range(28,36),[.25*j for j in range(16)],((1,104),(3,104)),'ride',(28,32,34),(31,35)); b.render(); x=b.x
    drumdesk(b,.5,.14); b.ch(b.shots(ting,metal(330,4,.4)),-24,.35,.4)
    for k,p,t in(('m1',-.8,4700),('m2',.8,4400)): b.ch(bump(amp(x[k],26,75,t),110,3),-22,p,.06)
    for k,p,t in(('g1',-.8,4700),('g2',.8,4400)): b.ch(amp(x[k],22,75,t),-21,p,.08)
    b.ch(bump(np.tanh(level(cut(x['bass'],36),-14)*5)/5,900,5),-19); b.ch(amp(x['l1'],13,180,5200),-17,-.22,.3,.13); b.ch(amp(x['l2'],13,180,5000),-19,.28,.3,.13); b.ch(x['bell'],-27,0,.7); return b,b.mix(1.3,4200)
# ---------------------------------------------------------------- demolition 3, "Crooked Fair": the fairground's organ plays it, then the cars come through the wall
HOOK6=[(0,.5,76),(.5,.5,75),(1,.5,76),(1.5,.5,79),(2,1,83),(3,1,83),(4,.5,81),(4.5,.5,78),(5,.5,75),(5.5,.5,78),(6,1,76),(7,1,71),(8,.5,72),(8.5,.5,71),(9,.5,72),(9.5,.5,76),(10,1,81),(11,1,81),(12,.5,79),(12.5,.5,78),(13,.5,76),(13.5,.5,75),(14,1,78),(15,1,71),
    (16,.5,76),(16.5,.5,75),(17,.5,76),(17.5,.5,79),(18,1,83),(19,1,83),(20,.5,84),(20.5,.5,83),(21,.5,84),(21.5,.5,83),(22,1,79),(23,1,76),(24,.5,78),(24.5,.5,79),(25,.5,81),(25.5,.5,78),(26,1,75),(27,1,78),(28,1,76),(29,1,71),(30,1.5,64)]
def fair():
    b=Band(138,32); A='Em B7 Am B7 Em C B7 Em'.split(); Bm='Am Am Em Em B7 B7 C B7'.split(); form=A+A+Bm+A
    R={'Em':(40,47),'B7':(42,47),'Am':(45,40),'C':(36,43)}; C={'Em':[59,64,67],'B7':[57,63,66],'Am':[57,60,64],'C':[60,64,67]}
    for k,p in(('tuba',58),('pah',21),('org',19),('cal',82),('pic',72),('xyl',13),('g1',27),('g2',27),('l',27),('bass',34),('bone',57),('glock',9)): b.player(k,p)
    sm=b.player('snr',0,True); heys=[];ting=[]
    for i,c in enumerate(form):
        t=i*4; q=i//8; lo,fi=R[c]; b.put('tuba',[(t,.8,lo),(t+2,.8,fi)],104); b.put('pah',[(t+1,.35,C[c]),(t+3,.35,C[c])],88)
        if q==0: sm.ch=9; b.put('snr',[(t+1,.1,38,-10),(t+3,.1,38,-10),(t+3.5,.1,38,-26),(t,.1,36),(t+2,.1,36)],74); b.put('snr',[(t+2,.3,49)] if i%4==3 else [],70)
        else:
            g=lo+12 if lo<38 else lo
            M=[(t,.45,POW(g)),(t+1,.45,POW(g)),(t+1.5,.45,POW(g)),(t+2,.45,POW(fi)),(t+3,.45,POW(fi)),(t+3.5,.45,POW(fi))] if q!=2 else [(t,1.9,POW(g)),(t+2,1.9,POW(fi))]
            b.put('g1',M,102); b.put('g2',M,102); b.put('bass',[(t+.5*j,.45,lo if j<4 else fi) for j in range(8)],102); ting+=[(t+3.5,1)] if i%2 else []; heys+=[(t+2,1),(t+3,1)] if i%4==3 else []
    for o in(0,32,96): b.put('org',at(o,HOOK6),92); b.put('cal',at(o,HOOK6),88); b.put('glock',at(o,[m for m in HOOK6 if m[1]>=1],12),70)
    b.put('xyl',at(0,HOOK6),84); b.put('l',at(32,HOOK6,-12),102); b.put('l',at(96,HOOK6,-12),104)
    TRILL=[(o+.25*j,.24,a if j%2==0 else a+c) for o,a,c in((2,83,1),(10,81,2),(18,83,1)) for j in range(8)]; b.put('pic',at(96,TRILL)+at(32,TRILL),84)
    LOW=[(0,1.5,57),(1.5,.5,56),(2,.5,57),(2.5,.5,60),(3,1,64),(4,1.5,63),(5.5,.5,60),(6,1.9,57),(8,1.5,55),(9.5,.5,54),(10,.5,55),(10.5,.5,59),(11,1,64),(12,1.5,62),(13.5,.5,59),(14,1.9,55),(16,1,54),(17,1,57),(18,1,60),(19,1,63),(20,.5,66),(20.5,.5,63),(21,.5,60),(21.5,.5,57),(22,1.9,54),(24,.5,55),(24.5,.5,54),(25,.5,55),(25.5,.5,60),(26,1,64),(27,1,67),(28,.5,66),(28.5,.5,63),(29,.5,59),(29.5,.5,57),(30,1.5,54)]
    b.put('bone',at(64,LOW),108); b.put('l',at(64,LOW),98); b.put('xyl',[(64+4*i+1+.5*j,.3,y) for i,c in enumerate(Bm) for j,y in enumerate([C[c][0]+24,C[c][2]+12,C[c][1]+12])],82)
    rock(b,range(8,16),(0,.5,1.5,2,2.5,3.5),((1,104),(3,104)),'8',(8,12),(15,)); rock(b,range(16,24),(0,2.5),((2,108),),'4',(16,20),(23,)); rock(b,range(24,32),(0,.5,1.5,2,2.5,3.5),((1,104),(3,104)),'ride',(24,28,30),(31,)); b.render(); x=b.x
    N=np.arange(b.full); wob=lambda y,d=.0011,f=.9:np.interp(N-(d*SR*(1+np.sin(2*np.pi*f*N/SR)+.3*np.sin(2*np.pi*5.1*N/SR))),N,y)      # an organ with a bent shaft
    old=np.where(N<32*b.beat*SR,1.,0.); old=np.convolve(old,np.ones(800)/800,'same'); old=np.where(N>=b.n,1,old); tin=lambda y:cut(y,350,3600)*old*1.25+y*(1-old)      # at first as from one old loudspeaker
    drumdesk(b,0,.12); b.ch(cut(x['snr'],200,5000),-27,.1,.3); b.ch(tin(x['tuba']),-20.5,-.1,.15); b.ch(tin(x['pah']),-26,.35,.15); b.ch(tin(wob(x['org'])),-20,-.15,.3); b.ch(tin(wob(x['cal'],.0015,1.1)),-24.5,.25,.3); b.ch(x['xyl'],-25,.4,.25); b.ch(x['glock'],-31,-.4,.3); b.ch(x['pic'],-28,.5,.3)
    b.ch(amp(x['g1'],18,80,4500),-22,-.75,.07); b.ch(amp(x['g2'],18,80,4200),-22,.75,.07); b.ch(bump(np.tanh(level(cut(x['bass'],36),-14)*4)/4,900,4),-20); b.ch(amp(x['l'],9,150,5000),-19,.05,.25,.08); b.ch(bump(cut(x['bone'],80),1500,3),-19.5,-.2,.25); b.ch(b.shots(heys,hey(7)),-20,0,.4); b.ch(b.shots(ting,metal(520,9,.25)),-28,-.5,.3); return b,b.mix(1.3,3800)
TUNES=dict(getaway=getaway,nightgrid=nightgrid,hotlap=hotlap,stomp=stomp,crusher=crusher,fair=fair)
# ---------------------------------------------------------------- the sounds between the tabs
# Each ends on a downbeat: HIT is the second in the file at which the new tune begins. Three ways:
#   event: what the place sounds like (start lights and a launch; a crash; the engine dies and somebody whistles)
#   fill:  the new band takes over with the camp tune's own five notes (E G A G E), in its own manner
#   radio: the rig's radio is turned to another station
CALL=[(0,.5,64),(.5,.5,67),(1,1.5,69),(2.5,.5,67),(3,.9,64)]
def plain(b,lufs=-14.,wet=1.3):
    dry=np.zeros((b.full,2)); w=np.zeros((b.full,2))
    for x,db,p,r,_ in b.desk: y=level(x,db); dry+=pan(y,p); w+=pan(y,p)*r
    R=room(wet,4200,9); x=dry+np.stack([fftconvolve(w[:,i],R[:,i])[:b.full] for i in(0,1)],1)*.9; x=x[:b.n]; x[-int(.5*SR):]*=np.linspace(1,0,int(.5*SR))[:,None]; x=x*.5/np.abs(x).max()
    return limit(x*10**((lufs-loud(x))/20))
def engine(path,sec,seed=1,cyl=4):      # revs along a line: firing beat, its overtones, an exhaust
    m=int(sec*SR); k=np.arange(m)/SR; rpm=np.interp(k,*zip(*path)); ph=np.cumsum(rpm/60*cyl)/SR; r=np.random.default_rng(seed); nz=r.normal(0,1,m); y=sum(np.sin(2*np.pi*ph*h+h*h)*g for h,g in((.25,.35),(.5,.8),(1,1),(1.5,.5),(2,.7),(3,.45),(4,.3),(5,.2))); y=np.tanh(2.2*y*(1+.25*cut(nz,None,200)/.1*.3))+.25*cut(nz,600,5000)*(.5+.5*np.sin(2*np.pi*ph)); return bump(bump(cut(y,70,5200),320,4),1500,3)
def sample(name):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['ffmpeg','-v','error','-i',os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../client/games/rig-hero/sounds',name),'-ac','1','-ar',str(SR),d+'/a.wav'],check=True); w=wave.open(d+'/a.wav'); return np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768.
def event_race():
    b=Band(150,2); hit=3; f=lambda t:t*b.beat; tone=lambda p,l:(lambda k:(np.sin(2*np.pi*F(p)*k)+.3*np.sin(4*np.pi*F(p)*k)+.15*np.sin(6*np.pi*F(p)*k))*np.minimum(1,k/.004)*np.minimum(1,(l-k)/.02))(np.arange(int(l*SR))/SR)
    y=b.shots([(0,1),(1,1),(2,1)],tone(76,.17))+b.shots([(3,1.1)],tone(88,.55)); h=f(hit); e=engine([(0,2500),(.12,5200),(.3,3600),(.5,6400),(.72,4300),(h-.15,8200),(h,7600),(h+.02,6000),(h+.5,8800),(h+.55,6300),(h+1.3,8700)],h+1.3); e*=np.interp(np.arange(len(e))/SR,[0,.1,h,h+.15,h+1.3],[.5,.8,1,1,0]); E=np.zeros(b.full); E[:len(e)]=e
    k=np.arange(int(.7*SR))/SR; sq=sum(np.sin(2*np.pi*np.cumsum(g*(1+.03*np.sin(2*np.pi*31*k)-.1*k))/SR) for g in(910,1240,1725))*np.exp(-k/.22)*(1+.8*np.random.default_rng(2).normal(0,1,len(k)))
    b.ch(y,-17,0,.3); b.ch(E,-19,0,.2); b.ch(b.shots([(3,1)],sq),-27,.3,.3); b.ch(b.shots([(3,1)],kick808(44,.6,.6)),-18,0,.1); return h,plain(b)
def event_derby():
    b=Band(120,2); hit=2; h=hit*b.beat; e=engine([(0,1500),(h*.5,2800),(h,5200)],h,2)*np.linspace(.15,1,int(h*SR)); E=np.zeros(b.full); E[:len(e)]=e
    a,c=sample('hit-3.m4a'),sample('plate-1.m4a'); r=np.random.default_rng(6); G=np.zeros(b.full)      # and the glass comes down after
    for _ in range(46): o=int((h+.03+r.exponential(.22))*SR); g=np.sin(2*np.pi*r.uniform(2600,7800)*np.arange(2600)/SR)*np.exp(-np.arange(2600)/SR/r.uniform(.006,.03))*r.uniform(.2,1); m=max(0,min(2600,b.full-o)); G[o:o+m]+=g[:m]
    b.ch(E,-21,0,.15); b.ch(b.shots([(2,1)],a),-14,-.15,.35); b.ch(b.shots([(2.02,1)],c),-19,.3,.35); b.ch(b.shots([(2,1)],metal(190,3,.4)),-20,.1,.4); b.ch(G,-29,.2,.4); b.ch(b.shots([(2,1)],kick808(36,1.0,1)),-13,0,.15); b.ch(b.shots([(3,1)],hey(5)),-21,-.3,.5); b.ch(b.shots([(3,1)],hey(6,55)),-22,.3,.5); return h,plain(b,-13)
def event_crawl():
    b=Band(96,3); h=3*b.beat; M=[(0,.49,79),(.5,.49,78),(1,2.1,76)]; theme.BPM=96; w=theme.whistle(M,3,b.full); e=engine([(0,2600),(.35,1100),(.6,520),(.72,90)],.75,3)*np.linspace(1,.5,int(.75*SR)); E=np.zeros(b.full); E[:len(e)]=e
    r=np.random.default_rng(3); k=np.arange(int(.03*SR))/SR; tick=cut(np.sin(2*np.pi*3900*k)*np.exp(-k/.004),1000)      # hot metal ticking as it cools
    b.ch(w,-17,-.1,.6); b.ch(E,-22,0,.15); b.ch(b.shots([(1.9,1),(2.45,.7),(3.2,.5),(4.1,.3)],tick),-30,.3,.4); return h,plain(b,-17,2.)
def fill_twang(bpm,fast):      # Getaway, and the way back to the camp
    b=Band(bpm,3); b.player('l',27); b.player('ac',25); M=[(t,d,p-12) for t,d,p in CALL]; b.put('l',M,104); leans(b,'l',M,-100,1.4)
    if fast: b.player('kit',8,True); b.put('kit',[(.25*j,.2,38,-50+3*j) for j in range(16)]+[(j,.2,36) for j in range(4)]+[(4,2,49)],112); b.put('ac',[(j*.5,.3,[52,59,64]) for j in range(8)],84)
    else: b.put('ac',[(0,.9,[40,47,52]),(1,.4,[55,59,64]),(2,.9,[43,50,55]),(3,.4,[55,59,62]),(3.5,.3,[55,59,62])],84); b.player('kit',40,True); b.put('kit',[(3+.25*j,.2,38,10*j-20) for j in range(4)],84)
    b.render(); L=bump(level(cut(b.x['l'],85),-15),1900,4,.7); L=cut(np.tanh(L*3.4)/3.4,None,6800); b.ch(L,-15,.05,.5); b.ch(b.x['ac'],-24,-.3,.2); b.ch(b.x['kit'],-19 if fast else -26,0,.2); return 4*b.beat,plain(b,-15 if fast else -17)
def fill_grid():
    b=Band(132,3); b.player('tom',16,True); b.put('tom',[(2+.25*j,.3,(50,50,48,48,45,45,43,41)[j]) for j in range(8)]+[(4,3,49,-20)],108); b.render(); L=synth(b,[(t,d,p+12) for t,d,p in CALL],12,5,1800,5600,.5,.006,.1,.7,0,.18,.02,2)
    Ba=synth(b,[(.25*j,.2,40+(12 if j%4==2 else 0)) for j in range(16)],6,2,300,3000,.07,.002,.02,.2,.9); m=int(4*b.beat*SR); k=np.arange(m)/m; z=np.random.default_rng(1).normal(0,1,m); up=np.zeros(b.full); up[:m]=(cut(z,300,1500)*(1-k)+cut(z,3000)*k)*k**2
    b.ch(L,-16,0,.4); b.ch(Ba,-20); b.ch(b.x['tom'],-16,0,.3); b.ch(up,-24,0,.2); b.ch(b.shots([(j,1) for j in range(5)],kick808()),-17); return 4*b.beat,plain(b)
def fill_horns():
    b=Band(126,3); b.player('tp',56); b.player('sec',61); b.player('bari',67); b.player('kit',8,True); M=[(0,.35,76),(.5,.35,79),(1,1.2,81),(2.5,.35,79),(3,.3,76),(3.5,.35,78)]; b.put('tp',M,108); b.put('sec',[(t,d,p-5) for t,d,p in M],102); b.put('bari',[(t,d,p-24) for t,d,p in M],104)
    b.put('kit',[(0,.2,36),(0,1,49),(2,.2,36),(2,.2,38),(2.25,.2,38,-30),(2.5,.2,50),(2.75,.2,50),(3,.2,48),(3.25,.2,45),(3.5,.2,43),(3.75,.2,41),(4,2,49)],108); b.render(); b.ch(b.x['tp'],-17,.2,.3); b.ch(b.x['sec'],-18,-.15,.3); b.ch(b.x['bari'],-22,.3,.2); b.ch(b.x['kit'],-17,0,.15); return 4*b.beat,plain(b)
def fill_stomp():
    b=Band(104,3,.10); b.player('l',27); b.player('kit',16,True); M=[(t,d,p-24) for t,d,p in CALL]; b.put('l',[(t,d,POW(p)[:2]) for t,d,p in M],106); leans(b,'l',M,-190,1.4); b.put('kit',[(t,.2,36) for t in(0,.5,2,2.5)]+[(3,.3,50),(3.25,.3,48),(3.5,.3,45),(3.75,.3,41),(4,2,49)],110); b.render()
    b.ch(amp(b.x['l'],14,80,4300),-17,0,.2); b.ch(b.x['kit'],-17,0,.15); b.ch(b.shots([(1,1),(3,1)],clap()),-20,-.2,.4); b.ch(b.shots([(0,1),(.5,.7),(2,1),(2.5,.7),(4,1)],kick808(54,.3,.9)),-16,0,.1); b.ch(b.shots([(1,.9),(3,1)],hey(5)),-20,-.2,.45); b.ch(b.shots([(1,.9),(3,1)],hey(6,55)),-21,.2,.45); return 4*b.beat,plain(b)
def fill_crush():
    b=Band(144,3); b.player('l',27); b.player('r',27); b.player('kit',16,True); M=[(t,d,p-24) for t,d,p in CALL]
    for k in'lr': b.put(k,[(t,d,POW(p)) for t,d,p in M],108)
    b.put('kit',[(.25*j,.2,36,-10*(j%2)) for j in range(16)]+[(1,.2,38),(2+.25*0,.2,50)]+[(2+.25*j,.2,(50,50,48,48,45,45,41,41)[j]) for j in range(8)]+[(0,1,49),(4,2,49)],110); b.render(); m=int(1.9*b.beat*SR); k=np.arange(m)/SR; sc=np.zeros(b.full); o=int(2*b.beat*SR); sc[o:o+m]=np.sin(2*np.pi*np.cumsum(2600*np.exp(-k/.5)*(1+.3*np.sin(2*np.pi*np.cumsum(180*np.exp(-k/.4))/SR)))/SR)*(1+.6*np.random.default_rng(1).normal(0,1,m))*np.minimum(1,k/.01)
    b.ch(amp(b.x['l'],24,75,4700),-17,-.7,.1); b.ch(amp(b.x['r'],24,75,4400),-17,.7,.1); b.ch(b.x['kit'],-16,0,.15); b.ch(amp(sc,4,300),-27,.2,.3); return 4*b.beat,plain(b)
def fill_fair():
    b=Band(138,3); b.player('org',19); b.player('cal',82); b.player('tuba',58); b.player('kit',0,True); M=[(0,.4,76),(.5,.4,79),(1,.9,81),(2,.24,80),(2.25,.24,79),(2.5,.24,78),(2.75,.24,77),(3,.4,76),(3.5,.4,75)]; b.put('org',M,98); b.put('cal',M,92); b.put('tuba',[(0,.8,40),(1,.8,47),(2,.8,42),(3,.8,35)],106)
    b.put('kit',[(j,.2,36) for j in range(4)]+[(j+.5,.2,38,-20) for j in range(2)]+[(2+.125*j,.1,38,-40+3*j) for j in range(16)],100); b.render(); b.ch(b.x['org'],-18,-.15,.3); b.ch(b.x['cal'],-20,.25,.3); b.ch(b.x['tuba'],-18,0,.15); b.ch(b.x['kit'],-22,.1,.2); return 4*b.beat,plain(b)
def radio():
    b=Band(120,1); h=.95; m=int((h+.25)*SR); k=np.arange(m)/SR; r=np.random.default_rng(8); z=r.normal(0,1,m); q=np.abs(np.sin(2*np.pi*1.05*(k+.05)))      # between two stations it is all hiss, on one of them nearly none
    hiss=(cut(z,500,2600)*(1-q)+cut(z,1800,6500)*q)*(.45+.55*q); tune=900+1500*np.cos(2*np.pi*1.9*k)+500*np.sin(2*np.pi*.7*k); song=np.sin(2*np.pi*np.cumsum(np.abs(tune))/SR)*(.25+.5*(1-q)); crack=np.zeros(m)
    for o in r.integers(0,m-300,26): crack[o:o+300]+=r.normal(0,1,300)*np.exp(-np.arange(300)/50)
    e=np.minimum(1,k/.012)*np.clip((h+.10-k)/.16,0,1); click=np.zeros(m); i=int(h*SR)-300; click[i:i+900]=np.sin(2*np.pi*1300*np.arange(900)/SR)*np.exp(-np.arange(900)/90)
    y=(hiss*.5+song*.16+cut(crack,800,5000)*.35)*e; y=pan(cut(y,350,4800)+click*.3*np.abs(y).max(),0); y=np.vstack([y,np.zeros((int(.3*SR),2))]); y=y*.5/np.abs(y).max(); return h,limit(y*10**((-18-loud(y))/20))
CHANGES=dict(event_race=event_race,event_derby=event_derby,event_crawl=event_crawl,fill_getaway=lambda:fill_twang(160,1),fill_crawl=lambda:fill_twang(96,0),fill_nightgrid=fill_grid,fill_hotlap=fill_horns,fill_stomp=fill_stomp,fill_crusher=fill_crush,fill_fair=fill_fair,radio=radio)
if __name__=='__main__' and sys.argv[1]=='changes':
    for k,f in CHANGES.items():
        if len(sys.argv)<4 or k in sys.argv[3:]: h,y=f(); save(os.path.join(sys.argv[2],k+'.wav'),y); print("%s HIT %.4f  %.2f s  %s LUFS"%(k,h,len(y)/SR,loud(y)),flush=True)
elif __name__=='__main__':
    b,y=TUNES[sys.argv[1]](); save(sys.argv[2],y); print(sys.argv[1],'bpm',b.bpm,'LOOP',[TAIL+PRIME,round(TAIL+PRIME+b.n/SR,5)],'LUFS',loud(y),'peak',round(float(np.abs(y).max()),2))
