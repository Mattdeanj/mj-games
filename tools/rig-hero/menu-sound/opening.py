# The sound of the opening (client/games/rig-hero/index.html): the starter, the V8 with its backfires, the lights, an idle that goes
# round for as long as it takes, and the roar of driving off. Made here from nothing but sums and one twang of the soundfont.
import numpy as np, subprocess, wave, sys
SR=44100; rng=np.random.default_rng(4)
def bp(x,lo,hi):      # a soft band, by FFT; round the ends, so what repeats goes on repeating
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(lo/np.maximum(f,1e-3))**4)*1/(1+(f/hi)**4); return np.fft.irfft(X,len(x))
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-np.maximum(0,t-a)/d)
ORDER=[0,1,1,0,1,0,0,1]      # which bank each of a crossplane V8's firings goes to: that is the burble
STR=[1,.82,1.06,.9,.78,1.1,.88,.97]
def engine(rpm,load,noise=None):
    n=len(rpm); ph=np.cumsum(rpm/60/SR)*4; k=np.floor(ph).astype(int); hit=np.flatnonzero(np.diff(k,prepend=k[0]-1)); L=np.zeros(n); R=np.zeros(n)
    for i in hit:
        c=k[i]%8; (L if ORDER[c]==0 else R)[i]+=STR[c]*(.5+.5*load[i])*min(1.6,(900/max(300,rpm[i]))**.4)
    t=np.arange(int(.16*SR))/SR; out=[]
    for b,x in enumerate((L,R)):
        ir=sum(a*np.exp(-t/d)*np.sin(2*np.pi*f*(1+.04*b)*t) for f,a,d in ((58,1.,.05),(97,.9,.036),(171,.6,.024),(286,.42,.016),(455,.26,.011),(760,.13,.007)))
        N=len(x)+len(ir); y=np.fft.irfft(np.fft.rfft(x,N)*np.fft.rfft(ir,N),N); y[:len(ir)]+=0; y=y[:n]
        e=np.exp(-t[:2600]/.012); g=np.fft.irfft(np.fft.rfft(x,N)*np.fft.rfft(e,N),N)[:n]; nz=bp((noise if noise is not None else rng.standard_normal(n)),200,2600); out.append(np.tanh((y*.5+g*nz*.22*(.4+load))*1.5))
    return np.stack([out[0]*.8+out[1]*.45,out[0]*.45+out[1]*.8])
def st(x,p=0): return np.stack([x*(1-max(0,p)),x*(1+min(0,p))])
def put(o,x,at,g=1):
    i=int(at*SR); m=min(x.shape[1],o.shape[1]-i); o[:,i:i+m]+=x[:,:m]*g
def room(x,secs=1.1,wet=.2):
    n=int(secs*SR); h=rng.standard_normal((2,n))*np.exp(-np.arange(n)/SR/(secs/5)); h=np.stack([bp(q,150,3800) for q in h]); h/=np.sqrt((h**2).sum(1,keepdims=True)); N=x.shape[1]+n
    return x+wet*np.stack([np.fft.irfft(np.fft.rfft(x[c],N)*np.fft.rfft(h[c],N),N)[:x.shape[1]] for c in (0,1)])
IDLE=690.; CYC=120/IDLE; LOOP=12*CYC; L0=5.2; L1=L0+LOOP      # the part that goes round: twelve whole engine cycles
# the same moments as in css/camp.css and index.html, in seconds from the press on the button
CATCH=.85; FIRES=(.98,1.3,1.86); HEADS=2.06; TUBES=2.75; SLAM=3.4; LEAVE=L1+.35      # LEAVE: where the roar for driving off begins in the file
def bang(g,low=52,secs=.7):      # a backfire: a crack, the thump under it, and the pipe ringing after
    m=int(secs*SR); s=np.arange(m)/SR; f=low*(1+1.6*np.exp(-s/.018)); th=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-s/.11)*1.3; ck=bp(rng.standard_normal(m)*np.exp(-s/.022),180,7500)*2.4; ring=sum(a*np.sin(2*np.pi*q*s)*np.exp(-s/d) for q,a,d in ((143,.5,.07),(231,.34,.05),(402,.2,.03))); return np.tanh((th+ck+ring)*1.9)*g
def crackle(o,at,secs,many,g):      # the popping of an engine let off the gas
    for t in np.sort(rng.uniform(at,at+secs,many)):
        m=int(.12*SR); s=np.arange(m)/SR; k=g*rng.uniform(.3,1)*(1-.6*(t-at)/secs); put(o,st(np.tanh((bp(rng.standard_normal(m)*np.exp(-s/rng.uniform(.004,.011)),250,6000)*2.6+np.sin(2*np.pi*rng.uniform(80,150)*s)*np.exp(-s/.022))*1.6)*k,rng.uniform(-.5,.5)),t)
def opening(effects_only=False):
    n=int((L1+.2)*SR); o=np.zeros((2,n)); t=np.arange(n)/SR
    o+=st(bp(rng.standard_normal(n),120,700)*.05*np.minimum(1,t/.05)*np.interp(t,[0,SLAM,4,5],[1,1,.4,0]))      # the air in the room
    # the starter, and it catches
    m=int(.8*SR); s=np.arange(m)/SR; whir=(np.sign(np.sin(2*np.pi*np.cumsum(150+40*np.minimum(1,s/.12)+14*np.sin(2*np.pi*8.5*s))/SR))*.3+rng.standard_normal(m)*.25)*(.5+.5*np.sin(2*np.pi*8.5*s)); put(o,st(bp(whir,180,2400)*np.minimum(1,s/.02)*np.minimum(1,(.8-s)/.05)),.08,.85)
    if effects_only: starter=o.copy()
    per=int(round(LOOP*SR)); one=np.tile(rng.standard_normal(per),4); steady=engine(np.full(per*4,IDLE),np.full(per*4,.35),one)[:,per*2:per*3]      # exactly periodic
    a=int((CATCH-.02)*SR); b=int(L0*SR); x=t[a:b]-CATCH+.02
    rpm=np.interp(x,[0,.12,.28,.45,.6,.74,1.0,1.12,1.6,2.3,3.2,9],[380,2100,1700,1250,1150,1300,4200,3900,1900,900,IDLE,IDLE]); load=np.interp(x,[0,.1,.25,.45,.7,.85,1.0,1.07,1.6,3,9],[1,1.1,.6,.4,.4,1.3,1.4,.25,.25,.35,.35])
    eng=engine(rpm,load); fade=int(.12*SR); lead=steady[:,-fade:]; w=np.linspace(0,1,fade); eng[:,-fade:]=eng[:,-fade:]*np.sqrt(1-w)+lead*np.sqrt(w); o[:,a:b]+=eng*.6*np.minimum(1,x/.01); o[:,b:b+per]+=steady*.6; o[:,b+per:]+=steady[:,:n-b-per]*.6
    def click(f,g): k=int(.05*SR); return st((rng.standard_normal(k)*np.exp(-np.arange(k)/SR/.0025)+np.sin(2*np.pi*f*np.arange(k)/SR)*np.exp(-np.arange(k)/SR/.007))*g)
    f=np.zeros((2,n)); put(f,st(bang(.62),-.35),FIRES[0]); put(f,st(bang(.75,48),.35),FIRES[1]); put(f,st(bang(1.,42,1.)),FIRES[2]); put(f,st(bang(.5,60),.4),FIRES[2]+.09); crackle(f,.95,.45,5,.4); crackle(f,1.97,.95,17,.6)
    h=np.zeros((2,n)); [put(h,click(q,g),z) for q,g,z in ((620,.9,0),(1400,.5,.03),(1900,.6,HEADS),(1700,.4,HEADS+.12))]      # the button, and the headlights
    # the tubes on the ceiling: a tink as each starts, and their buzz
    for q,g,z,pan in ((3100,.35,0,-.5),(2700,.3,.07,.5),(3300,.35,.2,.4),(2900,.4,.27,-.3)): m=int(.3*SR); s=np.arange(m)/SR; put(h,st((np.sin(2*np.pi*q*s)+.5*np.sin(2*np.pi*q*1.52*s))*np.exp(-s/.035)*g,pan),TUBES+z); put(h,click(900,g*.9),TUBES+z)
    m=int(1.5*SR); s=np.arange(m)/SR; on=np.interp(s,[0,.004,.1,.104,.2,.204,.6,1.5],[0,1,.8,.15,.15,1,.4,0]); bz=np.tanh(3*np.sin(2*np.pi*120*s)+1.5*np.sin(2*np.pi*240*s+.7))*.5+bp(rng.standard_normal(m),1500,7000)*(np.sin(2*np.pi*120*s)>.55)*.9; put(h,st(bp(bz,160,6500)*on*.36),TUBES)
    # the light bar: a slam with a deep drop under it, and a hum as it settles
    g=np.zeros((2,n)); k=np.zeros((2,n))
    def slam(secs,f0,q): m=int(secs*SR); s=np.arange(m)/SR; f=f0*.6+f0*.58*np.exp(-s/.07); return st(np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*env(m,.002,secs*.3)*2)*q)
    put(k,slam(1.6,118,.95),SLAM); put(k,slam(1.1,92,.6),SLAM+.17); m=int(.5*SR); put(k,st(bp(rng.standard_normal(m)*env(m,.001,.05),300,5000)*1.6),SLAM); put(k,st(bp(rng.standard_normal(m)*env(m,.001,.035),500,6000)*1.),SLAM+.17); put(k,click(900,.7),SLAM)
    if effects_only:
        # Keep the random sequence and room impulse identical to the original.
        lights = room(h*1.3+k*.55,1.4,.3)
        pops = room(f*1.15,1.7,.42)
        return starter, lights, pops
    from tune import Song
    # over it, one low twang for each word
    q=Song(120); q.inst(0,25,120,56,40); q.inst(1,27,108,72,50); q.inst(2,32,110,64,10)
    for p in (28,40,47,52): q.n(0,0,4,p,118,0)
    for p in (40,47): q.n(1,0,4,p,112,0)
    q.n(2,0,3,28,120,0)
    for i,p in enumerate((38,45,52,57,62)): q.n(0,.34+i*.02,4,p-(2 if i==0 else 0),104,0)
    q.n(1,.34,4,52,108,0); q.write('hit.mid'); subprocess.run(['fluidsynth','-q','-ni','-r','44100','-g','1.0','-F','hit.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2','hit.mid'],check=True)
    r=wave.open('hit.wav'); y=np.frombuffer(r.readframes(r.getnframes()),np.int16).reshape(-1,2).T/32768; put(k,np.tanh(y*2.2)*.7,SLAM)
    o+=(room(h*1.3+k*.55,1.4,.3)+room(f*1.15,1.7,.42))*np.interp(t,[0,4.4,L0-.05],[1,1,0]); return o,per
def leaving():      # it comes at you and goes by, and the sound of it opens out
    n=int(2.3*SR); t=np.arange(n)/SR; rpm=np.interp(t,[0,.12,.55,.85,1.5,2.3],[IDLE,1700,4300,4700,3300,2400]); e=engine(rpm,np.interp(t,[0,.1,.7,1.1,2.3],[.5,1.2,1.3,.5,.2])); g=np.interp(t,[0,.1,.5,.62,1.,1.6,2.3],[.42,.62,.95,.9,.34,.08,0]); w=bp(rng.standard_normal(n),250,3200)*np.interp(t,[0,.2,.52,.62,1.1,1.9,2.3],[0,.1,.75,.7,.22,.03,0]); pan=np.interp(t,[0,.5,1.2],[0,0,.7]); return room(e*g*np.stack([1-.5*pan,1+.1*pan])+np.stack([w,np.roll(w,90)]),1.2,.18)
def save(f,x):
    r=wave.open(f,'wb'); r.setnchannels(2); r.setsampwidth(2); r.setframerate(SR); r.writeframes((np.clip(x.T,-1,1)*32767).astype('<i2').tobytes()); r.close()
if __name__=='__main__':      # python3 opening.py OUT.m4a      (needs numpy, fluidsynth and its FluidR3_GM soundfont, ffmpeg)
    o,per=opening(); l=leaving(); lim=lambda x: np.tanh(x*.9)*.5; o,l=lim(o),lim(l); T=np.zeros((2,int((LEAVE+2.4)*SR))); fade=int(.1*SR); o[:,-fade:]*=np.linspace(1,0,fade); T[:,:o.shape[1]]=o; put(T,l,LEAVE)
    print('loop',L0,round(L1,5),'leave',round(LEAVE,5),'seam',abs(o[:,int(L0*SR)]-o[:,int(L0*SR)+per]).max()); save('opening.wav',T)
    subprocess.run(['ffmpeg','-v','error','-y','-i','opening.wav','-c:a','aac','-b:a','112k','-movflags','+faststart',sys.argv[1]],check=True)
