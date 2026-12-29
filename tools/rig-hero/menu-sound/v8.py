"""Finish the opening with three CC0 recordings. Run from the repo root:
git show c3f76c3c:client/games/rig-hero/sounds/opening.m4a > /tmp/base.m4a
python tools/rig-hero/menu-sound/v8.py /tmp/base.m4a 651534.mp3 348430.mp3 127980.mp3 client/games/rig-hero/sounds/opening.m4a

Use the high-quality MP3 previews of overmedium's v8 engine rev.wav
https://freesound.org/people/overmedium/sounds/651534/ and jackthemurray's Classic Car Idle.wav
https://freesound.org/people/jackthemurray/sounds/348430/ and Henaway’s Ford 460
https://freesound.org/people/Henaway/sounds/127980/ (all CC0 1.0).
The base holds the original starter motor, room, three pops, relays and title hits.
"""
from opening import opening
import sys
import subprocess
import numpy as np

RATE = 44100
def read(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-ar', str(RATE),
                                   '-ac', '2', '-f', 'f32le', '-'])
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)

def exhaust(x):
    # Remove subsonic mic movement. Parallel saturation for phone speakers.
    f = np.fft.rfftfreq(len(x), 1/RATE)[:, None]
    band = (1 - np.exp(-(f/29)**4)) / (1 + (f/5400)**4)
    y = np.fft.irfft(np.fft.rfft(x, axis=0) * band, n=len(x), axis=0)
    return .72*y + .28*np.tanh(2.6*y)

def main(base, rev, idle, bigblock, out):
    bed, blip, loop = map(read, [base, rev, idle])
    start, stop, leave = [round(t*RATE) for t in (5.3, 7.38696, 7.63696)]
    n = leave + round(2.4*RATE)
    t = np.arange(n)/RATE
    bed = bed[:n]
    def gain(points):
        return np.interp(t, *zip(*points))[:, None]

    # Fade a warm idle through the tail of the rev. Fold the preceding 150 ms
    # into the end of each cycle before encoding so the browser can wrap anywhere.
    period, overlap = stop-start, round(.15*RATE)
    u = np.arange(period+overlap)/RATE
    sample = (2.2 + 1.31*u)*RATE
    roll = exhaust(np.stack([np.interp(sample, np.arange(len(c)), c) for c in loop.T], axis=1))
    roll *= .095/np.std(roll)
    mix = np.linspace(0, np.pi/2, overlap)[:, None]
    roll[-overlap:] = roll[-overlap:]*np.cos(mix) + roll[:overlap]*np.sin(mix)
    steady = roll[overlap:][(np.arange(n)-start) % period]
    # Isolate the original room, motor crank, relays and exhaust cracks.
    # The previous mix kept a synthetic run-up under the sampled rev.
    starter, lights, pops = opening(effects_only=True)
    count = round(3.4*RATE)
    cues = (starter + lights + .78*pops)[:, :count].T
    clean = np.zeros_like(bed)
    clean[:count] = .5*np.tanh(.9*cues)
    keep = gain([(3.24,0),(3.395,1),(4.84,1),(5.18,0),(7.60,0),(7.635,1)])
    bed = clean*(1-keep) + bed*keep
    bed += steady*gain([(.82,0),(.98,.44),(1.45,.3),(1.99,.88),(2.36,1.18),
                        (3.24,1.15),(3.39,.34),(4.84,.34),(5.18,1.18),(7.42,1.18),(7.575,0)])

    # One continuous big-block recording from ignition bark through throttle release.
    # Pitch down slightly. Keep the firing harmonics forward in a mono phone mix.
    raw = read(bigblock)
    freq = np.fft.rfftfreq(len(raw), 1/RATE)
    band = (1-np.exp(-(freq/42)**4)) / (1+(freq/5900)**4)
    body = 1+.65*np.exp(-((freq-115)/71)**2)+.25*np.exp(-((freq-360)/215)**2)
    raw = np.fft.irfft(np.fft.rfft(raw, axis=0)*(band*body)[:,None],n=len(raw),axis=0)
    def take(times, levels, source):
        pos = np.interp(t, *zip(*times))*RATE
        return gain(levels)*np.stack([np.interp(pos, np.arange(len(c)), c) for c in source.T], axis=1)
    bark = take([(.815,0),(1.27,.405),(1.78,.87),(2.22,1.29),(2.79,1.785)],
                [(.815,0),(.85,.86),(1.14,.78),(1.38,.91),(1.65,1.06),(1.91,.99),
                 (2.09,.71),(2.38,.31),(2.79,0)],raw)
    # Delay only the room reflections; keep the direct sound centred.
    bed += .68*np.tanh(bark*3.05)
    for delay, balance in [(.019,[.10,.054]),(.032,[.05,.094]),(.061,[.039,.042])]:
        bed += np.roll(bark, round(delay*RATE), axis=0)*balance
    blip = exhaust(blip)
    # Drive-off is separately cued. Pitch drops and the stereo image moves right at the pass.
    rush = take([(7.637,2.12),(7.98,2.53),(8.21,2.88),(8.78,3.47),(9.96,4.47)],
                [(7.637,0),(7.89,.36),(8.16,.43),(8.34,.26),(8.72,.06),(9.16,0)],blip)
    pan = gain([(8.14,0),(8.67,.74)])
    bed += rush*np.hstack([1-pan,1+.18*pan])
    # Leave the original light cues at unity. Round only the loudest peaks.
    peak = np.abs(bed)
    bed = np.sign(bed)*(np.minimum(peak,.61)+.22*np.tanh(np.maximum(peak-.61,0)/.22))
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','2','-i','-',
                    '-c:a','aac','-b:a','160k','-movflags','+faststart',out],
                   input=bed.astype('<f4').tobytes(),check=True)

if __name__ == '__main__':
    main(*sys.argv[1:])
