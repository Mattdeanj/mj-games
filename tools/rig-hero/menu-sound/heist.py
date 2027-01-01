# The heist menu's three tunes, which take turns (owner, 2027-01-01: "does the heist menu have a main theme yet?"; of these: "Push those live"), and the
# sound for switching to it. All in E minor like the others, so they can follow each other. Written here, note for note.
#   python3 heist.py insidejob|vault|hotmoney OUT.wav      one tune, a loop as in theme.py
#   python3 heist.py event OUT.wav                         the vault door between the tabs
# In the game (js/music.js): sounds/menu-NAME.m4a (ffmpeg -c:a aac -b:a 80k -cutoff 12000), and the door at 13.2 s in menu-changes.m4a (bands.py)
import sys
import numpy as np
import bands
from bands import SR,F,Band,amp,at,bump,clap,cut,drumdesk,duck,gated,hey,kick808,late,leans,level,loud,metal,plain,rock,save,synth,TAIL,PRIME
def snap(seed=4):      # two fingers: a short hollow click, and the room
    r=np.random.default_rng(seed); k=np.arange(int(.12*SR))/SR; z=r.normal(0,1,len(k)); return bump(cut(z,1300,4200),2100,7,2)*(np.exp(-k/.007)+.12*np.exp(-k/.04))
def tick(f=3100,l=.03): k=np.arange(int(l*SR))/SR; return (np.sin(2*np.pi*f*k)+.6*np.sin(2*np.pi*f*1.63*k))*np.exp(-k/(l*.16))
# ---------------------------------------------------------------- heist 1, "Inside Job": on tiptoe, a walking bass, fingers snapping, a trumpet with its hand over its mouth
JOB=[(.5,.4,71),(1,.4,70),(1.5,.9,71),(3,.4,67),(3.5,.4,66),(4,1.6,64),(6.5,.4,59),(7,.4,62),(7.5,.4,63),(8.5,.4,71),(9,.4,70),(9.5,.9,71),(11,.4,74),(11.5,.4,73),(12,1.6,76),(14.5,.4,73),(15,.4,76),(15.5,.4,78),
     (16,1,79),(17,.5,76),(17.5,.9,72),(19,.4,71),(19.5,.4,69),(20,1.4,71),(21.5,.4,67),(22,1.6,64),(24.5,.4,70),(25,.4,72),(25.5,.9,76),(27,.4,75),(27.5,.4,76),(28,.4,75),(28.5,.4,72),(29,.4,71),(29.5,.4,69),(30,1.5,63)]
def insidejob():
    b=Band(116,34,.16)
    for k,p in(('bass',32),('tr',59),('tr2',59),('vib',11),('bari',67),('gt',26),('hn',61)): b.player(k,p)
    b.player('kit',40,True)
    WA=[(40,43,45,46),(47,46,45,43),(40,47,50,49),(45,49,52,46),(45,48,45,41),(40,47,43,37),(36,40,43,36),(35,39,42,39)]
    WB=[(45,48,52,48),(45,43,42,41),(40,43,47,43),(40,42,43,44),(42,45,48,45),(47,45,42,39),(40,43,47,48),(47,45,42,39)]
    CA=[(55,59,62),(55,59,61),(55,59,62),(55,61,64),(55,60,64),(55,59,64),(58,64,67),(57,63,66)]; CB=[(55,60,64),(55,60,66),(55,59,62),(55,59,66),(57,60,64),(57,63,66),(55,59,62),(57,63,66)]
    W=WA[:1]+[(47,45,42,39)]+WA+WA+WB+WA; C=CA[:1]+[CA[7]]+CA+CA+CB+CA
    for i,(w,c) in enumerate(zip(W,C)):
        t=i*4; b.put('bass',[(t+j,.92,y,4 if j%2==0 else 0) for j,y in enumerate(w)]+([(t+3.5,.3,w[3],-26)] if i%2 else []),100)
        b.put('kit',[(t+a,.3,42,d) for a,d in((0,-22),(1,0),(1.5,-26),(2,-22),(3,0),(3.5,-26))]+[(t+1,.3,38,-20),(t+3,.3,38,-16)]+([(t,.2,36,-24),(t+2.5,.2,36,-30)] if i>=2 else []),84)
        if i>=10: b.put('gt',[(t+1.5,.25,c),(t+3.5,.25,c,-8)] if i%2 else [(t,.25,c),(t+2.5,.25,c,-8)],82)
    b.put('kit',[(i*4+2.5+.25*j,.2,(38,45,38,43,41,38)[j],-14+5*j) for i in(9,17,25,33) for j in range(6)]+[(t,3,49,-16) for t in(8,40,72,104)],90)
    b.put('vib',[(2,.5,76),(2.5,.5,75),(3,.9,76),(6,.5,71),(6.5,.5,70),(7,.9,71)],78)
    tr=at(8,JOB)+at(40,JOB)+at(104,JOB); b.put('tr',tr,104); leans(b,'tr',tr,-80,1.3)
    b.put('bari',at(40,[(t,d,p-24) for t,d,p in JOB]),94); b.put('bari',at(104,[(t,d,p-24) for t,d,p in JOB]),98)
    DN={79:76,78:73,76:72,75:71,74:71,73:69,72:69,71:67,70:66,69:64,67:64,66:63,64:59,63:57,62:59,59:55}; b.put('tr2',at(104,[(t,d,DN[p]) for t,d,p in JOB]),94)
    b.put('bari',at(8,[(2.5,.3,46),(5.5,.3,46),(6,.3,47),(13.5,.3,49),(14,.3,45),(23.5,.3,42)]),88)
    b.put('vib',at(40,[(t+1.9,.5,(c[2]+12,c[1]+12)) for t,c in((0,CA[0]),(8,CA[2]),(16,CA[4]),(24,CA[6]))]),80)
    VB=[(0,1.5,72),(1.5,.5,76),(2,1.9,81),(4.5,.5,79),(5,.5,76),(5.5,1.8,72),(8,1.5,71),(9.5,.5,74),(10,1.9,79),(12.5,.5,78),(13,.5,74),(13.5,1.8,71),(16,1.5,72),(17.5,.5,76),(18,1.9,81),(20,.5,81),(20.5,.5,78),(21,.5,75),(21.5,1.8,71),(24,2,76),(26.5,.5,79),(27,1,83),(28,.5,81),(28.5,.5,78),(29,.5,75),(29.5,2,71)]
    b.put('vib',at(72,VB),108); b.put('vib',at(72,[(t,d,p-(9 if p in(72,81) else 12)) for t,d,p in VB if d>=1]),82)
    for t,c in((7,55),(15,59),(23,57)): b.put('tr2',[(72+t-.5,.3,c+12),(72+t,.3,c+11),(72+t+.5,.35,c+12)],90)      # the trumpet whispers in the gaps
    hit=[(72+28,.3),(72+29.5,.3),(72+30.5,.9)]; b.put('hn',[(t,d,(63,66,69,75)) for t,d in hit],96); b.put('hn',at(104,[(2,.2,(59,62,67)),(10,.2,(59,62,67)),(18.5,.2,(60,64,69)),(26.5,.25,(58,64,67)),(30.5,.3,(63,66,69,75))]),92); b.render(); x=b.x
    s=[(t,1) for t in np.arange(1,136,2)]; b.ch(b.shots(s,snap()),-26,-.3,.4); b.ch(b.shots([(t+.012,v) for t,v in s],snap(9)),-28,.35,.4)
    b.ch(bump(bump(cut(x['bass'],38),90,1),900,6),-17); b.ch(bump(cut(cut(x['tr'],250),None,3600),1500,4),-17.5,.08,.35,.08); b.ch(cut(cut(x['tr2'],250),None,3600),-23,-.35,.35); b.ch(bump(cut(x['vib'],200),1500,3),-20,-.2,.45,.08); b.ch(cut(x['bari'],70),-23,.35,.2)
    b.ch(cut(x['gt'],180),-27,-.5,.2); b.ch(cut(x['hn'],200),-23,.3,.35); b.ch(cut(cut(x['kit'],50),None,7000),-23,.1,.2); return b,b.mix(1.5,4600)
# ---------------------------------------------------------------- heist 2, "The Vault": a clock that will not stop, a pulse under the floor, strings that count the guards
def vault():
    b=Band(128,36,0,8); A='Em Em C C Am Am B7 B7'.split(); Bm='C C D D Em Em B7 B7'.split(); form=['Em']*4+A+A+Bm+A
    R={'Em':40,'C':36,'Am':45,'B7':35,'D':38}; O={'Em':(64,67,71,70,71,67,66,67),'C':(64,67,72,71,72,67,66,67),'Am':(64,69,72,71,72,69,68,69),'B7':(63,66,71,70,71,66,65,66),'D':(62,66,69,68,69,66,64,66)}
    for k,p in(('piz',45),('str',48),('low',57),('hn',60),('vc',48),('pf',0)): b.player(k,p)
    b.p['piz'].bend(0,0,14)      # (the soundfont's plucked strings are 14 cents flat)
    b.player('tom',16,True); ticks=[];tocks=[];bass=[];kicks=[];snr=[];hats=[]
    for i,c in enumerate(form):
        t=i*4; r=R[c]; full=i>=12; b.put('piz',[(t+.5*j,.4,y+(12 if i>=28 and j in(2,4) else 0),8 if j in(0,3,6) else -14) for j,y in enumerate(O[c])],104)
        ticks+=[(t+j,1) for j in range(0,4,2)]+[(t+j+.5,.35) for j in range(4)]; tocks+=[(t+j,1) for j in(1,3)]
        g=(1,.5,.7,1,.5,.7,1,.5,1,.5,.7,1,.5,.7,1,.6); bass+=[(t+.25*j,.2,r+(12 if j in(6,14) else 0),g[j]) for j in range(16)] if i>=2 else []
        if i>=4: kicks+=[(t,1),(t+1.5,.8),(t+3,.9)] if not full else [(t+j,1) for j in range(4)]
        if full: snr+=[(t+1,1),(t+3,1)]; hats+=[(t+.25*j,1 if j%4==2 else .4) for j in range(16)]
        b.put('pf',[(t,3.8,(r-12 if r>40 else r,r)) ] if i%2==0 else [],96)
    ME=[(0,3,64),(3,.5,66),(3.5,.5,67),(4,2,71),(6,2,67),(8,3,72),(11,.5,71),(11.5,.5,69),(12,4,67),(16,3,69),(19,.5,71),(19.5,.5,72),(20,2,76),(22,2,72),(24,3,71),(27,1,69),(28,2,66),(30,2,63)]
    LI=[(0,1.5,79),(1.5,.5,76),(2,2,72),(4,1.5,76),(5.5,.5,79),(6,2,84),(8,1.5,81),(9.5,.5,78),(10,2,74),(12,1.5,78),(13.5,.5,81),(14,2,86),(16,3,83),(19,.5,81),(19.5,.5,79),(20,2,76),(22,2,79),(24,1.5,78),(25.5,.5,75),(26,2,71),(28,.5,71),(28.5,.5,75),(29,.5,78),(29.5,.5,81),(30,1.8,83)]
    for o,v in((16,96),(48,104),(112,108)): b.put('low',at(o,ME,-12),v); b.put('hn',at(o,ME,-12),v)
    for o in(48,112): b.put('str',at(o,ME),100); b.put('vc',at(o,ME,-12),96)
    b.put('str',at(112,ME,12),96); b.put('str',at(80,LI),108); b.put('vc',at(80,LI,-12),100)
    b.put('hn',at(80,[(6,.4,64),(6.5,.4,67),(7,.9,72),(14,.4,66),(14.5,.4,69),(15,.9,74),(22,.4,67),(22.5,.4,71),(23,.9,76)]),104); b.put('low',at(80,[(24,1.9,47),(26,1.9,51),(28,1.9,54),(30,1.8,59)]),108)
    for i in(11,19,27,35): b.put('tom',[(i*4+2+y,.3,n,6*y) for y,n in((0,48),(.25,48),(.5,45),(1,45),(1.25,43),(1.5,41),(1.75,41))],104)
    b.put('tom',[(o,4,49,-10) for o in(16,48,80,112)],100); b.render(); x=b.x
    lead=at(16,ME)+at(48,ME)+at(112,ME)+at(80,LI); L=synth(b,lead,8,3,1400,4600,.5,.02,.12,.6,0,.14,.04,2); Ba=synth(b,bass,7,2,240,2400,.08,.002,.02,.15,.9,0,0,8)
    w=np.clip(np.arange(b.full)/SR/(16*b.beat)-.6,0,1); Ba=cut(Ba,None,420)*(1-w)+Ba*w; k=np.arange(int(.05*SR))/SR; r=np.random.default_rng(4)
    b.ch(b.shots(ticks,tick(3100)),-22,-.3,.3); b.ch(b.shots(tocks,tick(2200,.04)),-21,.3,.3); b.ch(b.shots(kicks,kick808(44,.36)),-17,0,.02); b.ch(b.shots(snr,gated()),-22,0,.3); b.ch(b.shots(hats,cut(r.normal(0,1,len(k)),7000)*np.exp(-k/.012)),-34,.25,.05)
    b.ch(duck(b,Ba,kicks,.45,.1),-18.5); b.ch(bump(cut(x['piz'],200),1700,4),-22,.3,.35,.14); b.ch(bump(cut(x['str'],250),2400,3),-18.5,-.15,.45); b.ch(cut(x['vc'],110),-22.5,.3,.4); b.ch(bump(cut(x['hn'],120),900,3),-20.5,-.35,.4); b.ch(bump(cut(x['low'],90),1400,4),-20,.25,.35); b.ch(cut(L,250),-22,0,.35,.15)
    b.ch(cut(x['pf'],35),-27,0,.3); b.ch(bump(cut(x['tom'],60),110,3),-20,.1,.35); return b,b.mix(2.,4800)
# ---------------------------------------------------------------- heist 3, "Hot Money": out the back door with the bags, a flute that got away with it
CASH=[(0,.5,71),(.5,.25,74),(.75,.75,76),(1.75,.25,74),(2,.5,76),(2.5,1,79),(4,.5,78),(4.5,.25,76),(4.75,.75,73),(5.5,.5,74),(6,1.5,71),(8,.5,71),(8.5,.25,74),(8.75,.75,76),(9.75,.25,74),(10,.5,76),(10.5,1,79),(12,.5,81),(12.5,.25,79),(12.75,.75,76),(13.5,.5,73),(14,1.6,76),
      (16,.75,79),(16.75,.75,76),(17.5,1,72),(18.5,.5,74),(19,.5,76),(20,.75,78),(20.75,.75,74),(21.5,1.5,69),(24,.5,70),(24.5,.25,72),(24.75,.75,76),(25.5,.5,79),(26,1.5,76),(28,.25,75),(28.25,.25,78),(28.5,.5,75),(29,.5,72),(29.5,1.5,71)]
def hotmoney():
    b=Band(108,34,.04,4); A='E A E A C D C B'.split(); Bm='C D E E C D B B'.split(); form=['E','B']+A+A+Bm+A
    for k,p in(('bass',33),('clav',7),('fl',73),('fl2',73),('gt',27),('vib',11),('bari',67),('tp',56),('ac',25)): b.player(k,p)
    b.player('bong',0,True); b.player('shk',0,True)
    R={'E':40,'A':45,'C':36,'D':38,'B':35}; FI={'E':47,'A':52,'C':43,'D':45,'B':42}; V={'E':(62,67,71),'A':(61,67,69),'C':(58,64,67),'D':(60,66,69),'B':(57,63,66)}
    for i,c in enumerate(form):
        t=i*4; r,f,v=R[c],FI[c],V[c]; n=R[form[(i+1)%len(form)]]; b.put('bass',[(t,.6,r,6),(t+.75,.2,r,-14),(t+1.5,.45,f),(t+2,.2,r+12,-6),(t+2.5,.4,f),(t+3,.45,r+12),(t+3.5,.25,f,-10),(t+3.75,.22,n-1 if n>35 else n+1,-8)],102)
        b.put('clav',[(t+.25*j,.13,v if j in(3,6,10,13) else v[0]-12,0 if j in(3,6,10,13) else -28) for j in(0,2,3,5,6,8,10,11,13,15)],90)
        b.put('bong',[(t+.25*j,.15,p,d) for j,p,d in((0,60,0),(1,61,-26),(2,60,-14),(3,61,-22),(4,61,0),(6,60,-6),(7,60,-20),(8,60,-4),(9,61,-26),(10,60,-12),(11,61,-20),(12,61,0),(13,60,-18),(14,64,4),(15,64,-6))],88)
        b.put('shk',[(t+.25*j,.1,70,(0,-26,-8,-22)[j%4]) for j in range(16)]+[(t+a,.1,75,-10) for a in((0,1.5,3) if i%2==0 else (1,2))],80)
        if i>=10: b.put('ac',[(t+a,.22,v,d) for a,d in((.5,0),(1.25,-10),(2.5,0),(3.25,-8))],84)
    for o,v in((8,104),(40,108),(104,112)): b.put('fl',at(o,CASH),v); leans(b,'fl',at(o,CASH),-60,1.4)
    U={71:67,74:71,76:72,79:76,78:74,73:69,81:78,72:69,69:66,70:67,75:72}
    b.put('fl2',at(104,CASH,-12),100); b.put('vib',at(40,CASH),92); b.put('vib',at(104,[(t,d,U[p]) for t,d,p in CASH]),92)
    TW=[(3.25,.25,55),(3.5,.5,57),(7.5,.25,59),(7.75,.25,57),(11.5,.25,55),(11.75,.25,57),(15.6,.3,58)]; b.put('gt',at(8,TW,0),96)
    LO=[(0,1.5,60),(1.5,.5,64),(2,1.9,67),(4,1.5,66),(5.5,.5,62),(6,1.9,57),(8,1,59),(9,.5,62),(9.5,1.5,64),(11,.5,67),(11.5,.5,66),(12,.5,64),(12.5,.5,62),(13,2.8,59),(16,1.5,64),(17.5,.5,67),(18,1.9,72),(20,1.5,69),(21.5,.5,66),(22,1.9,62),(24,.75,63),(24.75,.75,66),(25.5,2,71),(28,.75,69),(28.75,.75,66),(29.5,2,63)]
    tr=[(t+.25*j,.24,p,-(j%2)*9) for t,d,p in LO for j in range(max(1,round(d*4)))]; b.put('gt',at(72,tr),104); b.put('gt',at(104,TW),92)
    b.put('fl',at(72,[(6.5,.25,81),(6.75,.25,78),(7,.5,81),(14,.25,83),(14.25,.25,79),(14.5,.25,76),(14.75,.25,74),(15,.6,76),(22.5,.25,81),(22.75,.25,78),(23,.5,81),(30.5,.25,78),(30.75,.25,81),(31,.7,83)]),100)
    for o in(40,104): b.put('tp',at(o,[(3.5,.2,(67,71,76)),(7.5,.25,(67,69,73)),(11.75,.2,(67,71,76)),(15.75,.2,(67,69,73)),(19.75,.2,(64,67,72)),(23,.25,(66,69,74)),(23.5,.3,(66,69,74)),(31,.25,(66,69,75)),(31.5,.35,(66,71,75))]),98); b.put('bari',at(o,[(3.5,.2,40),(7.5,.25,45),(11.75,.2,40),(15.75,.2,45),(19.75,.2,48),(23,.25,38),(23.5,.3,38),(31,.25,47),(31.5,.35,47)]),104)
    b.put('tp',at(72,[(24,.5,(63,66,71)),(24.75,.5,(63,66,71)),(25.5,2,(66,71,75))]),98); b.put('bari',at(72,[(24,.5,47),(24.75,.5,47),(25.5,2,47)]),100)
    rock(b,range(1,34),(0,1.5,2.5),((1,98),(1.75,40),(3,100),(3.75,42)),'16',(2,10,18,26),(9,17,25,33),8); b.render(); x=b.x; drumdesk(b,-2.5,.12)
    N=np.arange(b.full)/SR; G=bump(cut(np.tanh(level(cut(x['gt'],85),-15)*3)/3,None,6500),1900,4,.7)*(1+.2*np.sin(2*np.pi*7*N))
    b.ch(bump(bump(np.tanh(level(cut(x['bass'],38),-14)*2.6)/2.6,1000,4),85,4),-16.5); b.ch(bump(cut(x['clav'],250),2200,4),-27,-.55,.1); b.ch(cut(x['bong'],150),-24,.5,.2); b.ch(cut(x['shk'],500),-32,-.4,.1); b.ch(cut(x['ac'],250),-29,.6,.15)
    b.ch(bump(cut(x['fl'],250),2500,3),-16,.05,.35,.12); b.ch(cut(x['fl2'],200),-23,-.3,.35); b.ch(cut(x['vib'],200),-24,.3,.35); b.ch(G,-18,-.15,.4,.12); b.ch(bump(cut(x['tp'],250),2800,3),-22,.25,.3); b.ch(cut(x['bari'],70),-24,-.3,.2); return b,b.mix(1.4,4600)
# ---------------------------------------------------------------- the change: a dial runs round, the bolts draw back, the door swings, and the tune is behind it
def event():
    b=Band(120,2); h=1.5; sec=lambda M:[(t/b.beat,v) for t,v in M]; r=np.random.default_rng(5); T=np.cumsum([0]+[.085-.004*i for i in range(9)])
    b.ch(b.shots(sec([(t,.6+.05*i) for i,t in enumerate(T)]),tick(2600,.028)),-22,-.2,.25)      # the dial
    b.ch(b.shots(sec([(.74,1),(.86,.9)]),metal(240,3,.05)),-21,.15,.3); b.ch(b.shots(sec([(.74,.5),(.86,.7),(1.0,1)]),kick808(62,.2,1)),-17,0,.15); b.ch(b.shots(sec([(1.0,1)]),metal(118,7,.22)),-19,0,.45)      # bolts, and the last one
    m=int(.62*SR); k=np.arange(m)/SR; f=150+70*np.sin(np.pi*k/.62)+14*np.cumsum(r.normal(0,1,m))/np.sqrt(SR); cr=np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*(.6+.4*np.sin(2*np.pi*23*k)); cr=bump(bump(cut(cr,300,2600),780,8),1450,7)*np.sin(np.pi*k/.62)**.7
    b.ch(b.shots(sec([(1.02,1)]),cr),-29,.2,.5); z=r.normal(0,1,m); w=(k/.62)**2; b.ch(b.shots(sec([(.9,1)]),cut(z,200,900)*(1-w)*w*3+cut(z,1500,6000)*w**2),-25,-.1,.4)      # the hinge, and the air that comes out
    b.ch(b.shots(sec([(h,1)]),kick808(38,.9,.6)),-16,0,.15); b.ch(b.shots(sec([(h+.01,1),(h+.09,.6),(h+.2,.4)]),metal(1870,5,.18)),-33,.3,.5); return h,plain(b,-15)
TUNES=dict(insidejob=insidejob,vault=vault,hotmoney=hotmoney)
if __name__=='__main__':
    if sys.argv[1]=='event': h,y=event(); save(sys.argv[2],y); print('event HIT %.4f  %.2f s  %s LUFS'%(h,len(y)/SR,loud(y)))
    else: b,y=TUNES[sys.argv[1]](); save(sys.argv[2],y); print(sys.argv[1],'bpm',b.bpm,'LOOP',[TAIL+PRIME,round(TAIL+PRIME+b.n/SR,5)],'LUFS',loud(y),'peak',round(float(np.abs(y).max()),2))
