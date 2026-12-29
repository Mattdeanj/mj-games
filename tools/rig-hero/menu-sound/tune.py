# Three short tunes for the main menu, written here note by note: a picked campfire tune, a low twanging outlaw one, a banjo one.
import numpy as np
import random,struct,subprocess,sys
class Song:
    """notes in beats; ch -> instrument"""
    def __init__(s,bpm,seed=3): s.bpm=bpm; s.r=random.Random(seed); s.ev=[]; s.prog={}
    def inst(s,ch,prog,vol,pan,rev,bank=0): s.prog[ch]=(prog,vol,pan,rev,bank)
    def n(s,ch,t,d,p,v,loose=.012):
        t=max(0,t+s.r.gauss(0,loose)); v=max(1,min(127,int(v+s.r.gauss(0,4)))); s.ev+= [(t,1,ch,p,v),(t+d,0,ch,p,0)]
    def cc(s,ch,t,c,v): s.ev.append((t,2,ch,c,v))
    def bend(s,ch,t,cents): s.ev.append((t,3,ch,int(8192+cents/200*8191),0))
    def write(s,f):
        T=480; tr=b''; last=0
        def var(n):
            o=[n&127]; n>>=7
            while n: o.insert(0,(n&127)|128); n>>=7
            return bytes(o)
        us=int(6e7/s.bpm); tr+=b'\0\xff\x51\x03'+us.to_bytes(3,'big')
        for ch,(p,vol,pan,rev,bank) in s.prog.items():
            for c,v in ((0,bank),(7,vol),(10,pan),(91,rev),(93,0)): tr+=bytes([0,0xb0|ch,c,v])
            tr+=bytes([0,0xc0|ch,p])
        for t,k,ch,a,b in sorted(s.ev,key=lambda e:(e[0],e[1])):
            k0=int(t*T); d=k0-last; last=k0
            tr+=var(max(0,d))+(bytes([0x90|ch,a,b]) if k==1 else bytes([0x80|ch,a,0]) if k==0 else bytes([0xb0|ch,a,b]) if k==2 else bytes([0xe0|ch,a&127,a>>7]))
        tr+=b'\0\xff\x2f\0'
        open(f,'wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,T)+b'MTrk'+struct.pack('>I',len(tr))+tr)

def pick(s,ch,t0,ch6,pat,v,swing=0):
    """pat: 8 slots, each a list of string numbers (0 low .. 5 high); every string rings until it is played again"""
    for i,sl in enumerate(pat):
        t=t0+i*.5+(swing if i%2 else 0)
        for k in sl:
            p=ch6[k]
            if p is None: continue
            nxt=next((j for j in range(i+1,8) if k in pat[j]),None); d=((nxt-i)*.5 if nxt else (8-i)*.5+.4)-.03
            s.n(ch,t,d,p,v+(10 if k<3 and i%4==0 else 0)-(6 if i%2 else 0))
def strum(s,ch,t,ch6,d,v,up=False,only=None):
    ps=[p for i,p in enumerate(ch6) if p is not None and (only is None or i in only)]
    for i,p in enumerate(ps[::-1] if up else ps): s.n(ch,t+i*.018,d,p,v-i*2,.004)

# ---------------------------------------------------------------- 1 Campfire: fingerpicked guitar, then a harmonica
def campfire():
    s=Song(80); s.inst(0,25,104,54,48); s.inst(1,32,84,64,20); s.inst(2,22,62,78,82); s.inst(3,24,64,92,60)
    C={'D':[None,45,50,57,62,66],'Dsus':[None,45,50,57,62,67],'G':[43,47,50,55,62,67],'A':[None,45,52,57,61,64],'Bm':[None,47,54,59,62,66],'Em':[40,47,52,55,62,64],'Gm7':[43,50,55,59,62,66]}
    B={'D':38,'Dsus':38,'G':43,'A':33,'Bm':35,'Em':40,'Gm7':43}
    form=['D','Dsus','G','G','D','A','G','G', 'D','Dsus','G','G','D','A','D','D', 'Bm','G','D','A','Bm','G','Em','A', 'D','Dsus','G','G','D','A','D','D']
    for b,c in enumerate(form):
        t=b*4; v=C[c]; lo=2 if c in('D','Dsus') else 1 if v[0] is None else 0; alt=1 if lo==2 else 2 if lo==1 else 2
        pat=[[lo,5],[],[3],[4],[alt],[5],[3],[4]] if b%2==0 else [[lo],[4],[3],[5],[alt,4],[3],[lo],[4]]
        pick(s,0,t,v,pat,74,.03)
        if b>=4: s.n(1,t,1.9,B[c],66); s.n(1,t+2,1.7,B[c]+(7 if B[c]<40 else -5),56)
    mel=[(16,1.5,69),(17.5,.5,71),(18,2,74),(20,1.5,73),(21.5,.5,71),(22,2,69),(24,1,67),(25,1,69),(26,3.6,71),
      (32,1.5,78),(33.5,.5,76),(34,2,74),(36,1.5,76),(37.5,.5,74),(38,2,71),(40,1,71),(41,1,74),(42,1.5,71),(43.5,.5,69),(44,3.4,67),(48,1.5,69),(49.5,.5,71),(50,1.7,74),(52,1,73),(53,1,71),(54,2,69),(56,6,74),
      (64,2,78),(66,1,76),(67,1,74),(68,3,71),(71,1,74),(72,2,78),(74,1,81),(75,1,78),(76,3.6,76),(80,2,78),(82,1,76),(83,1,74),(84,3,71),(87,1,69),(88,2,67),(90,2,71),(92,3.6,69)]
    for t,d,p in mel:
        s.n(2,t,d*.96,p,74,.02)
        if d>=1.5: s.bend(2,t,-60); [s.bend(2,t+.05*i,-60+15*i) for i in range(1,5)]; s.cc(2,t,1,0); s.cc(2,t+.7,1,38); s.cc(2,t+d,1,0)
    for t,p in [(96,78),(97.5,76),(98,74),(100,76),(101.5,74),(102,71),(104,71),(105,74),(106,71),(107.5,69),(108,67),(112,69),(113.5,71),(114,74),(116,73),(117,71),(118,69),(120,74)]: s.n(3,t,2,p,72)
    return s,len(form)
# ---------------------------------------------------------------- 2 Outlaw: a low twanging lead over boom and chick
def outlaw():
    s=Song(92,5); s.inst(0,25,84,44,40); s.inst(1,32,98,64,14); s.inst(2,27,100,76,78); s.inst(9,40,84,64,40,0); s.inst(4,26,58,30,86)
    C={'Em':[40,47,52,55,59,64],'C':[None,48,52,55,60,64],'G':[43,47,50,55,59,67],'D':[None,None,50,57,62,66],'Am':[None,45,52,57,60,64],'B7':[None,47,51,57,59,66]}
    B={'Em':(40,35),'C':(36,43),'G':(43,38),'D':(38,45),'Am':(45,40),'B7':(35,42)}
    form=['Em','Em','C','G','Em','D','Em','Em','Em','Em','C','G','Am','B7','Em','Em','C','G','D','Em','C','G','Am','B7','Em','Em','C','G','Em','D','Em','Em']
    for b,c in enumerate(form):
        t=b*4; r,f=B[c]; s.n(1,t,1.6,r,86); s.n(1,t+2,1.4,f,76)
        if b%8==7: s.n(1,t+3,.45,r+3 if c=='Em' else r+2,70); s.n(1,t+3.5,.45,r+2,68)
        s.n(0,t,1,r+12 if r<40 else r,62); s.n(0,t+2,1,f+12 if f<40 else f,58); strum(s,0,t+1,C[c],.35,62,only=(2,3,4,5)); strum(s,0,t+3,C[c],.35,64,only=(2,3,4,5)); strum(s,0,t+3.5+.04,C[c],.3,44,True,(3,4,5))
        if b>=2:
            for q in range(4):
                s.n(9,t+q,.2,42,44 if q%2 else 36); s.n(9,t+q+.54,.2,42,30)
                if q%2: s.n(9,t+q,.2,38,58)
                else: s.n(9,t+q,.2,36,66)
        if b in (16,20,24): s.n(9,t,2,49,46)
        if b>=16 and b<24: [s.n(4,t,3.8,p,50) for p in C[c][3:] if p]
    A=[(0,.5,52),(.5,.5,55),(1,1.5,57),(2.5,.5,55),(3,1,52),(4,.5,50),(4.5,3,52),(8,.5,52),(8.5,.5,55),(9,1.5,60),(10.5,.5,59),(11,1,55),(12,1,59),(13,.5,57),(13.5,2.3,55),
       (16,.5,52),(16.5,.5,55),(17,1.5,59),(18.5,.5,57),(19,1,55),(20,1,54),(21,.5,57),(21.5,2.3,54),(24,.5,55),(24.5,.5,54),(25,3,52),(28,.5,47),(28.5,.5,50),(29,2.6,52)]
    A2=A[:15]+[(16,1,60),(17,.5,59),(17.5,1.5,57),(19,1,60),(20,1,63),(21,.5,59),(21.5,2.3,57),(24,.5,55),(24.5,.5,54),(25,6,52)]
    Bm=[(0,2,64),(2,1,67),(3,1,64),(4,3,62),(7,1,59),(8,2,66),(10,1,62),(11,1,57),(12,3.6,59),(16,2,64),(18,1,67),(19,1,64),(20,3,62),(23,1,59),(24,1.5,60),(25.5,.5,59),(26,2,57),(28,1.5,59),(29.5,.5,57),(30,2,54)]
    for off,M in ((0,A),(32,A2),(64,Bm),(96,A2)):
        for t,d,p in M:
            s.n(2,off+t,d*.97,p,92 if d>1 else 84,.014)
            if d>=1.5: s.bend(2,off+t,-90); [s.bend(2,off+t+.03*i,-90+22.5*i) for i in range(1,5)]; [s.bend(2,off+t+.8+.09*i,(14 if i%2 else -14)) for i in range(int((d-.9)/.09))]; s.bend(2,off+t+d*.97,0)
    return s,len(form)
# ---------------------------------------------------------------- 3 Two-track: banjo rolls, a flat-picked guitar on top
def twotrack():
    s=Song(106,9); s.inst(0,105,66,86,44); s.inst(1,32,90,64,16); s.inst(2,25,112,52,50); s.inst(3,24,66,34,40); s.inst(9,40,66,64,36)
    C={'G':[43,50,55,59,62,67],'C':[36,48,55,60,64,67],'D':[38,50,57,62,66,69],'Em':[40,52,55,59,64,67],'Cadd':[36,48,55,60,62,67],'Am':[45,52,57,60,64,69]}
    form=['G','G','Cadd','G','G','G','D','D','G','G','Cadd','G','Em','D','G','G','C','C','G','G','C','C','D','D','G','G','Cadd','G','Em','D','G','G']
    R=[2,3,5,2,3,5,2,5],[3,2,4,5,3,2,4,5]
    for b,c in enumerate(form):
        t=b*4; v=C[c]; roll=R[b%2]
        for i,k in enumerate(roll): s.n(0,t+i*.5+(.03 if i%2 else 0),.62,v[k],72 if i in(0,3,6) else 58,.008)
        s.n(1,t,1.7,v[0] if v[0]>=36 else v[0]+12,80); s.n(1,t+2,1.5,v[0]+7 if v[0]<41 else v[0]-5,68)
        strum(s,3,t+1,v,.5,46,only=(2,3,4,5)); strum(s,3,t+3,v,.5,50,only=(2,3,4,5))
        if b>=4:
            for q in range(4):
                s.n(9,t+q+.5,.2,42,38)
                if q%2: s.n(9,t+q,.2,38,46)
                else: s.n(9,t+q,.2,36,56)
    A=[(0,1,62),(1,.5,64),(1.5,.5,67),(2,1.5,71),(3.5,.5,69),(4,1,67),(5,1,64),(6,2,62),(8,.5,64),(8.5,.5,67),(9,1,69),(10,.5,67),(10.5,.5,64),(11,1,62),(12,1,64),(13,.5,62),(13.5,2.4,59),
       (16,1,62),(17,.5,64),(17.5,.5,67),(18,1.5,71),(19.5,.5,74),(20,1,71),(21,1,69),(22,1.8,67),(24,1.5,69),(25.5,.5,71),(26,1,69),(27,1,66),(28,3.4,62)]
    A2=A[:17]+[(16,1,71),(17,.5,69),(17.5,.5,67),(18,2,64),(20,1,69),(21,.5,67),(21.5,.5,66),(22,1.8,62),(24,.5,62),(24.5,.5,64),(25,5,67)]
    Bm=[(0,1.5,72),(1.5,.5,71),(2,2,67),(4,1,64),(5,1,67),(6,2,72),(8,1.5,71),(9.5,.5,69),(10,2,67),(12,3.5,62),(16,1.5,72),(17.5,.5,74),(18,2,76),(20,1,74),(21,1,72),(22,2,67),(24,1.5,69),(25.5,.5,71),(26,2,74),(28,1,73),(29,2.6,69)]
    for off,M in ((0,A),(32,A2),(64,Bm),(96,A2)):
        for t,d,p in M:
            s.n(2,off+t,d,p,88 if d>=1 else 78,.01)
            if d>=1.5: s.n(2,off+t+.012,d,p-(5 if (p-5)%12 in(2,7,11,9,4) else 3),52,.004)
    return s,len(form)
TAIL=4      # seconds: the first notes of the second time round, over the last ones ringing out, are where the loop begins
if __name__=='__main__':      # python3 tune.py campfire|outlaw|twotrack OUT.m4a      (needs numpy, fluidsynth and its FluidR3_GM soundfont, ffmpeg)
    import sys, wave
    s,bars={'campfire':campfire,'outlaw':outlaw,'twotrack':twotrack}[sys.argv[1]](); s.write('tune.mid'); L=bars*4*60/s.bpm
    subprocess.run(['fluidsynth','-q','-ni','-r','44100','-g','0.5','-o','synth.reverb.room-size=0.5','-o','synth.reverb.damp=0.4','-o','synth.reverb.width=0.8','-o','synth.reverb.level=0.7','-F','tune.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2','tune.mid'],check=True)
    r=wave.open('tune.wav'); x=np.frombuffer(r.readframes(r.getnframes()),np.int16).reshape(-1,2)/32768.; n=round(L*44100); p=int((TAIL+.2)*44100); x=np.vstack([x,np.zeros((max(0,n+p-len(x)),2))]); y=np.vstack([x[:n],x[:p]+x[n:n+p]])
    r=wave.open('loop.wav','wb'); r.setnchannels(2); r.setsampwidth(2); r.setframerate(44100); r.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes()); r.close()
    subprocess.run(['ffmpeg','-v','error','-y','-i','loop.wav','-af','volume='+sys.argv[3] if len(sys.argv)>3 else 'anull','-c:a','aac','-b:a','96k','-movflags','+faststart',sys.argv[2]],check=True)
    print('loop from',TAIL,'to',round(TAIL+L,5))
