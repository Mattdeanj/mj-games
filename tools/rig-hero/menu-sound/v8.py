"""Finish the opening with two CC0 recordings. Run from the repo root:
git show c3f76c3c:client/games/rig-hero/sounds/opening.m4a > /tmp/base.m4a
python tools/rig-hero/menu-sound/v8.py /tmp/base.m4a 651534.mp3 348430.mp3 client/games/rig-hero/sounds/opening.m4a

Use the high-quality MP3 previews of overmedium's v8 engine rev.wav
https://freesound.org/people/overmedium/sounds/651534/ and jackthemurray's Classic Car Idle.wav
https://freesound.org/people/jackthemurray/sounds/348430/ (both CC0 1.0).
The base holds the original starter motor, room, three pops, relays and title hits.
"""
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

def main(base, rev, idle, out):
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
    roll *= .074/np.std(roll)
    mix = np.linspace(0, np.pi/2, overlap)[:, None]
    roll[-overlap:] = roll[-overlap:]*np.cos(mix) + roll[:overlap]*np.sin(mix)
    steady = roll[overlap:][(np.arange(n)-start) % period]
    bed += steady*gain([(0,0),(.8,0),(.96,.5),(1.45,.15),(1.85,.12),(2.32,.91),(3.2,1),(7.46,1),(7.57,0)])

    # Short reflections of the three exhaust cracks from opposite bay walls.
    for at, side in [(.98,0),(1.30,1),(1.86,0)]:
        i, count = round(at*RATE), round(.083*RATE)
        pulse = bed[i:i+count].copy() * np.exp(-np.arange(count)[:, None]/(.026*RATE))
        for delay, strength in [(.022,.33),(.047,.18)]:
            j = i + round(delay*RATE)
            bed[j:j+count] += pulse * strength * np.roll([1,.52], side)
            side = 1-side

    # One short, loaded throttle hit. Keep the ignition and the three cracks
    # clear, backing off the old rising synth tone between the transients.
    bed *= gain([(.82,1),(.95,1),(1.09,.8),(1.26,1),(1.34,1),(1.49,.56),
                 (1.77,.56),(1.85,.95),(1.93,.8),(2.04,1)])
    blip = exhaust(blip)
    def take(times, levels):
        pos = np.interp(t, *zip(*times))*RATE
        return gain(levels)*np.stack([np.interp(pos, np.arange(len(c)), c) for c in blip.T], axis=1)
    hit = take([(.78,.49),(1.27,.93),(1.39,2.21),(1.86,2.62),(2.46,3.15)],
               [(.78,0),(.9,1.28),(1.11,1.03),(1.25,0),(1.39,0),(1.53,.65),(1.71,.76),
                (1.88,.5),(2.08,.22),(2.26,.09),(2.46,0)])
    # Reinforce the firing pulses and let a little asymmetric saturation
    # carry their second and third harmonics through small speakers.
    freq = np.fft.rfftfreq(n, 1/RATE)
    band = (1-np.exp(-(freq/37)**4))/(1+(freq/112)**6)
    low = np.fft.irfft(np.fft.rfft(hit.mean(axis=1))*band, n=n)[:, None]
    drive = np.tanh(4.5*low + .18) - np.tanh(.18)
    upper = np.fft.irfft(np.fft.rfft(hit, axis=0) * (1 / (1+(freq/580)**6) - 1 / (1+(freq/121)**6))[:, None], n=n, axis=0)
    bed += hit + .08*low + .075*drive + .22*np.tanh(4.2*upper)
    # Drive-off is separately cued. Pitch drops and the stereo image moves right at the pass.
    rush = take([(7.637,2.12),(7.98,2.53),(8.21,2.88),(8.78,3.47),(9.96,4.47)],
                [(7.637,0),(7.89,.36),(8.16,.43),(8.34,.26),(8.72,.06),(9.16,0)])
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
