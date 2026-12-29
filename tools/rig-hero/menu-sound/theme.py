# The main menu's tune, sounds/trail.m4a: "Outlaw" from tune.py, arranged in six parts of eight bars (owner, 2026-12-28: "I like the tune,
# just make it sound better, and maybe add a banjo portion and then a whistling portion, like ... a western whistling").
#   python3 theme.py OUT.m4a      (numpy, scipy, fluidsynth with its FluidR3_GM soundfont, ffmpeg; about 40 s. It prints LOOP for js/music.js)
# Every instrument is rendered dry by itself, then placed, given its room and mixed here. The whistler is made from nothing (whistle()).
import os,subprocess,sys,tempfile,wave
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,lfilter
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tune import Song,strum
SR=44100; BPM=96; TAIL=4; PRIME=.1      # PRIME: so far into the tail the loop is joined, clear of the first note
C={'Em':[40,47,52,55,59,64],'C':[None,48,52,55,60,64],'G':[43,47,50,55,59,67],'D':[None,None,50,57,62,66],'Am':[None,45,52,57,60,64],'B7':[None,47,51,57,59,66]}
B={'Em':(40,35),'C':(36,43),'G':(43,38),'D':(38,45),'Am':(45,40),'B7':(35,42)}
ASK='Em Em C G Em D Em Em'.split(); TELL='Em Em C G Am B7 Em Em'.split(); LIFT='C G D Em C G Am B7'.split()
FORM=ASK+TELL+TELL+LIFT+LIFT+TELL      # guitar asks, guitar tells, banjo, whistle alone, whistle and guitar, everybody
# the melody, as it was
A=[(0,.5,52),(.5,.5,55),(1,1.5,57),(2.5,.5,55),(3,1,52),(4,.5,50),(4.5,3,52),(8,.5,52),(8.5,.5,55),(9,1.5,60),(10.5,.5,59),(11,1,55),(12,1,59),(13,.5,57),(13.5,2.3,55),
   (16,.5,52),(16.5,.5,55),(17,1.5,59),(18.5,.5,57),(19,1,55),(20,1,54),(21,.5,57),(21.5,2.3,54),(24,.5,55),(24.5,.5,54),(25,3,52),(28,.5,47),(28.5,.5,50),(29,2.6,52)]
A2=A[:15]+[(16,1,60),(17,.5,59),(17.5,1.5,57),(19,1,60),(20,1,63),(21,.5,59),(21.5,2.3,57),(24,.5,55),(24.5,.5,54),(25,6,52)]
BM=[(0,2,64),(2,1,67),(3,1,64),(4,3,62),(7,1,59),(8,2,66),(10,1,62),(11,1,57),(12,3.6,59),(16,2,64),(18,1,67),(19,1,64),(20,3,62),(23,1,59),(24,1.5,60),(25.5,.5,59),(26,2,57),(28,1.5,59),(29.5,.5,57),(30,2,54)]
P=[32*i for i in range(6)]
def part(b): return b//8
SWING=.045
# ---------------------------------------------------------------- the players
def song(ch,prog,seed,bank=0): s=Song(BPM,seed); s.inst(ch,prog,110,64,0,bank); return s
def rhythm(seed):      # boom, chick: played twice, one for each ear
    s=song(0,25,seed)
    for b,c in enumerate(FORM):
        t=b*4; r,f=B[c]; q=part(b); v=0 if q!=3 else -14
        s.n(0,t,1,r+12 if r<40 else r,72+v,.008); s.n(0,t+2,1,f+12 if f<40 else f,66+v,.008)
        if q==3:      # behind the lone whistle it is picked, not strummed
            for i,k in enumerate((3,4,5,4,3,4)): s.n(0,t+(.5,1,1.5,2.5,3,3.5)[i]+(SWING if i%2==0 else 0),1.2,C[c][k],56-(4 if i%2 else 0),.008)
            continue
        strum(s,0,t+1,C[c],.34,66,only=(2,3,4,5)); strum(s,0,t+3,C[c],.34,70,only=(2,3,4,5)); strum(s,0,t+3.5+SWING,C[c],.28,48,True,(3,4,5))
        if b%2: strum(s,0,t+1.5+SWING,C[c],.28,44,True,(3,4,5))
    return s
def bass():
    s=song(1,32,11)
    for b,c in enumerate(FORM):
        t=b*4; r,f=B[c]; nxt=B[FORM[(b+1)%len(FORM)]][0]
        s.n(1,t,1.7,r,92,.006); s.n(1,t+2,1.3 if b%4==3 else 1.6,f,80,.006)
        if b%4==3:      # walks up or down into the next line
            d=1 if nxt>f else -1; s.n(1,t+3,.45,nxt-3*d if nxt-3*d>=33 else nxt+3,76,.006); s.n(1,t+3.5+SWING,.42,nxt-d,74,.006)
        elif b%2: s.n(1,t+3.5+SWING,.4,f,60,.006)
    return s
def twang():
    s=song(2,27,7)
    def lead(off,M,v=0,oct=0):
        for t,d,p in M:
            p+=oct; s.n(2,off+t,d*.97,p,(98 if d>1 else 88)+v,.006)
            if d>=1.5:      # leans up into the long ones, then the arm
                s.bend(2,off+t,-100); [s.bend(2,off+t+.03*i,-100+25*i) for i in range(1,5)]; [s.bend(2,off+t+.8+.09*i,(14 if i%2 else -14)) for i in range(int((d-.9)/.09))]; s.bend(2,off+t+d*.97,0)
    lead(P[0],A); lead(P[1],A2); lead(P[5],A2,4)
    lead(P[2],[(14.5,.5,55),(15,.9,57),(29,.5,47),(29.5,.5,50),(30,1.9,52)],-10)      # a word between the banjo's lines
    lead(P[4],[(5,.5,55),(5.5,.5,57),(6,1.8,59),(13,.5,55),(13.5,.5,54),(14,1.9,52),(21,.5,55),(21.5,.5,57),(22,1.6,59),(30,1,51),(31,.9,54)],-6)      # answers the whistle
    return s
DRONE={'Em':67,'C':67,'G':67,'D':69,'Am':69,'B7':66}
def banjo():      # (the soundfont's is 10 cents flat)
    s=song(3,105,21); s.bend(3,0,10); at=lambda t:t+(.028 if round(t*4)%2 else 0)
    def rolls(b,M,v,first=0,oct=12):      # sixteenths: the melody where it falls, the chord and the short string running round it
        c=FORM[b]; t0=b*4; inner=[p for p in C[c][2:] if p]; inner=[p if p>=55 else p+12 for p in inner]; tune={round((t-first)*4):(p+oct,d) for t,d,p in M if first<=t<first+4}
        run=[inner[0],inner[-1],DRONE[c],inner[1%len(inner)],inner[-1],DRONE[c],inner[0],inner[1%len(inner)]]
        for i in range(16):
            t=at(t0+i*.25)
            if i in tune: s.n(3,t,min(1.2,tune[i][1]),tune[i][0],112,.005)
            elif i%2==0 or i%8 in(3,5,7): s.n(3,t,.45,run[i%8],v-(6 if i%2 else 0)-(8 if run[i%8]>=66 else 0)+(6 if i%4==0 else 0),.005)
    for b in range(16,24): rolls(b,A2,59,(b-16)*4)
    for b in range(40,48): rolls(b,[],58)
    for b in (7,15): c=[(0,64),(.5,67),(.75,69),(1,71),(1.5,69),(1.75,67),(2,64),(2.5,62),(2.75,59),(3,62),(3.5,64)]; [s.n(3,at(b*4+t),.5,p,78,.005) for t,p in c]      # the lick that ends the guitar's lines
    for b in range(33,40,2): [s.n(3,at(b*4+i*.5),.5,p,54,.006) for i,p in enumerate([C[FORM[b]][k] or 62 for k in (3,4,5,4,3,4,5,4)])]
    return s
def drums():
    s=song(9,40,31)
    for b in range(2,len(FORM)):
        t=b*4; q=part(b); fill=b%8==7
        if q==3:
            s.n(9,t,.2,36,58,.006)
            if b%2: s.n(9,t+2,.2,36,42,.006)
            continue
        for k in range(4):
            s.n(9,t+k,.2,42,48 if k%2 else 38,.006); s.n(9,t+k+.5+SWING,.2,42,34,.006)
            if k%2: s.n(9,t+k,.2,38,72,.006)
            else: s.n(9,t+k,.2,36,82,.006)
        s.n(9,t+1.5+SWING,.2,36,54,.006)
        if fill: [s.n(9,t+3+i*.25,.2,38,44+9*i,.005) for i in range(4)]
    for b in (16,32,40): s.n(9,b*4,3,49,64)
    return s
def hands():      # shaker, tambourine and, when everybody is in, claps
    s=song(9,0,41)
    for b in range(8,len(FORM)):
        t=b*4; q=part(b)
        if q==3: continue
        for i in range(16): s.n(9,t+i*.25+(.028 if i%2 else 0),.1,70,(46,22,34,24)[i%4],.004)
        if q in(2,4,5): s.n(9,t+1,.2,54,46,.006); s.n(9,t+3,.2,54,50,.006)
        if q in(2,5): s.n(9,t+1,.2,39,62,.004); s.n(9,t+3,.2,39,68,.004)
    return s
def strings():
    s=song(4,48,51)
    for b in range(24,48):
        q=part(b); [s.n(4,b*4,3.95,p,{3:46,4:58,5:54}[q],.01) for p in C[FORM[b]][3:] if p]
    return s
def bell():
    s=song(5,14,61); [s.n(5,b*4,6,p,66) for b,p in ((24,64),(28,64),(47,59))]; return s
# ---------------------------------------------------------------- the whistler: one breath of air per line
def whistle(M,seed,n,scoop=1.):
    """M: beats, length, note. A nearly pure tone that slides from note to note, trembles once it holds, with air round it."""
    r=np.random.default_rng(seed); sec=60/BPM; f=np.zeros(n); amp=np.zeros(n); last=None; M=sorted(M)
    for i,(t,d,p) in enumerate(M):
        a=int((t*sec+r.normal(.012,.006))*SR); m=int(d*sec*SR); joined=last is not None and a-last[1]<.13*SR; k=np.arange(m)/SR
        frm=last[0] if joined else p-1.6*scoop; c=p+(frm-p)*np.exp(-k/(.020 if joined else .032))
        hold=np.clip((k-.22)/.35,0,1)*(d>=1); wob=np.cumsum(r.normal(0,1,m)); wob=(wob-wob.mean())/(abs(wob).max()+1e-9)
        c+=hold*.23*np.sin(2*np.pi*(5.3+r.normal(0,.12))*k+r.uniform(0,1))+.05*wob
        e=np.minimum(1,k/(.022 if joined else .055))*(.92+.08*np.sin(2*np.pi*5.4*k)*hold); rel=int(min(.10,.25*m/SR)*SR); e[-rel:]*=np.cos(np.linspace(0,np.pi/2,rel))**(1 if i==len(M)-1 or M[i+1][0]>t+d+.1 else .35)
        e*=1+.10*np.sin(np.pi*np.clip(k/(m/SR),0,1)); f[a:a+m]=c; amp[a:a+m]=np.maximum(amp[a:a+m],e*(1 if d>=1 else .88)); last=(p,a+m)
    held=np.where(f>0,np.arange(n),0); np.maximum.accumulate(held,out=held); f=f[held]; f[f==0]=80; hz=440*2**((f-69)/12)
    amp=sosfilt(butter(2,60,fs=SR,output='sos'),amp); ph=2*np.pi*np.cumsum(hz)/SR; x=np.sin(ph)+.045*np.sin(2*ph+.4)+.012*np.sin(3*ph)
    nz=r.normal(0,1,n); slow=lambda w:sosfilt(butter(2,w,fs=SR,output='sos'),nz)      # air: noise carried on the note itself, so it follows it, and a little open breath
    x+=.55*slow(130)/slow(130).std()*np.sin(ph+1)*.16; air=sosfilt(butter(2,[1500,7000],'band',fs=SR,output='sos'),r.normal(0,1,n))
    return amp*(x+.022*air/air.std())
# ---------------------------------------------------------------- the room and the desk
def play(s,n,d):
    f=os.path.join(d,'a'); s.write(f+'.mid'); subprocess.run(['fluidsynth','-q','-ni','-r',str(SR),'-g','0.6','-R','0','-C','0','-F',f+'.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2',f+'.mid'],check=True)
    w=wave.open(f+'.wav'); x=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,2).mean(1)/32768.; x=np.pad(x,(0,max(0,n-len(x))))[:n]; return x
def cut(x,lo=None,hi=None):
    if lo: x=sosfilt(butter(2,lo,'high',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(2,hi,fs=SR,output='sos'),x)
    return x
def bump(x,hz,db,q=.9):      # a bell in the tone
    g=10**(db/40); w=2*np.pi*hz/SR; a=np.sin(w)/(2*q); return lfilter([1+a*g,-2*np.cos(w),1-a*g],[1+a/g,-2*np.cos(w),1-a/g],x)
def level(x,db):      # so loud while it plays, the silences left out
    k=int(.05*SR); e=np.sqrt(np.convolve(x*x,np.ones(k)/k,'same')); on=e>e.max()*.08; return x*10**(db/20)/np.sqrt((x[on]**2).mean())
def pan(x,p): a=(p+1)*np.pi/4; return np.stack([x*np.cos(a),x*np.sin(a)],1)*1.414
def late(x,sec): k=int(sec*SR); return np.pad(x,(k,0))[:len(x)]
def room(seconds,dark,seed):
    r=np.random.default_rng(seed); m=int(seconds*1.3*SR); t=np.arange(m)/SR; o=[]
    for _ in range(2):
        z=r.normal(0,1,m); lo=sosfilt(butter(1,dark,fs=SR,output='sos'),z); y=lo*10**(-3*t/seconds)+.35*(z-lo)*10**(-3*t/(seconds*.35)); y=cut(y,220)*np.minimum(1,t/.012); o.append(np.pad(y/np.sqrt((y*y).sum()),(int(.018*SR),0)))
    return np.stack(o,1)
def squeeze(x,thr,ratio,att,rel):      # one gain for both ears
    k=128; m=len(x)//k+1; pk=np.pad(np.abs(x).max(1),(0,m*k-len(x))).reshape(m,k).max(1); db=20*np.log10(pk+1e-6); want=np.minimum(0,(thr-db)*(1-1/ratio)); g=np.zeros(m); v=0
    for i in range(m): c=np.exp(-k/SR/(att if want[i]<v else rel)); v=c*v+(1-c)*want[i]; g[i]=v
    return x*10**(np.interp(np.arange(len(x)),np.arange(m)*k,g)/20)[:,None]
def main(out):
    bars=len(FORM); L=bars*4*60/BPM; n=round(L*SR); full=n+int(8*SR); beat=60/BPM; S={}
    with tempfile.TemporaryDirectory() as d:
        for k,s in dict(gl=rhythm(5),gr=rhythm(6),bass=bass(),twang=twang(),banjo=banjo(),drums=drums(),hands=hands(),strings=strings(),bell=bell()).items(): S[k]=play(s,full,d)
    up=lambda M,off,o:[(off+t,d*.98,p+o) for t,d,p in M]
    S['whistle']=whistle(up(BM,P[3],24)+up(BM,P[4],24),3,full); third=[(P[5]+t,d*.98,p+24) for t,d,p in [(4.5,3,59),(12,1,62),(13,.5,60),(13.5,2.3,59),(20,1,66),(21,.5,63),(21.5,2.3,66),(25,1.5,64),(26.5,.5,67),(27,3.6,64)]]
    S['far']=whistle(third,8,full)      # at the end, high over the held notes
    g=lambda k,lo=None,hi=None:cut(S[k],lo,hi)
    tw=g('twang',90); tw=bump(bump(tw,1900,4,.7),320,-2); tw=np.tanh(level(tw,-15)*3.2)/3.2; tw=cut(tw,None,6500)*(1+.10*np.sin(2*np.pi*5.2*np.arange(full)/SR))
    bs=np.tanh(level(g('bass',38),-14)*2.6)/2.6; bs=bump(cut(bs,None,3800),850,3); bj=bump(bump(g('banjo',190),2800,3),480,-2)
    #      dry sound, level, place, dry, room
    desk=[(bump(g('gl',120),3500,3),-27,-.62,1,.16),(bump(g('gr',120),3000,3),-27,.62,1,.16),(bs,-20.5,0,1,0),(tw,-18.5,.08,1,.30),(bj,-19.5,.22,1,.20),(bump(g('drums',40),4500,2),-24,-.05,1,.12),
          (g('hands',400),-33,-.30,1,.18),(g('strings',220,5000),-33,0,.7,.6),(g('bell',200),-32,-.4,.6,.8),(S['whistle'],-20.5,-.10,1,.42),(S['far'],-26,-.28,.8,.6)]
    dry=np.zeros((full,2)); wet=np.zeros((full,2))
    for x,db,p,a,w in desk: y=pan(level(x,db),p); dry+=y*a; wet+=y*w
    t=level(tw,-18.5); dry+=pan(cut(late(t,.115),200,3200),-.35)*.26      # the tape's slap behind the guitar
    e=level(S['whistle'],-20.5)+.5*level(bj,-21); wet+=pan(cut(late(e,beat*.75),400,3500),.5)*.22; dry+=pan(cut(late(e,beat*.75),400,3500),.5)*.13+pan(cut(late(e,beat*1.5),500,2800),-.5)*.07
    R=room(1.9,3800,9); x=dry+np.stack([fftconvolve(wet[:,i],R[:,i])[:full] for i in(0,1)],1)*.9
    p=int((TAIL+2*PRIME)*SR); y=np.vstack([x[:n],x[:p]+x[n:n+p]])      # the first notes of the second time round, over the last ones ringing out, are where the loop begins
    y=np.stack([cut(y[:,i],32) for i in(0,1)],1); y=np.stack([bump(bump(y[:,i],300,-1.5),7500,2.5,.6) for i in(0,1)],1)
    y=squeeze(y,-13,1.8,.02,.22); y*=10**(float(os.environ.get('GAIN','0'))/20); y=squeeze(y,-3.2,12,.0015,.09); top=.80; y=np.where(np.abs(y)>.6,np.sign(y)*(.6+(top-.6)*np.tanh((np.abs(y)-.6)/(top-.6))),y)
    if os.environ.get('STEMS'): np.savez(os.environ['STEMS'],**{k:v.astype('f4') for k,v in S.items()})
    with tempfile.TemporaryDirectory() as d:
        f=d+'/loop.wav'; w=wave.open(f,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes()); w.close()
        subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-c:a','aac','-b:a','80k','-cutoff','12000','-movflags','+faststart',out],check=True)
    print('LOOP = [%s, %s]'%(TAIL+PRIME,round(TAIL+PRIME+L,5)))
if __name__=='__main__': main(sys.argv[1])
