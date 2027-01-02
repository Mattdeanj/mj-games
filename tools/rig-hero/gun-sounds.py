# The sounds of every gun in Rig Hero, in one file: client/games/rig-hero/sounds/guns.m4a, and where each sound lies in it (js/gun-sound-map.js).
#   python3 tools/rig-hero/gun-sounds.py SOURCES [out folder for a .wav of each]      needs numpy, scipy, ffmpeg
# SOURCES holds the recordings (project files, rig-hero/gun-sounds/sources; whose they are: client/games/rig-hero/sounds/CREDITS.txt).
# A shot is real gunfire, slowed for a bigger gun; under it the body of a real explosion, the gun's own metal a moment after, and the
# ground answering. What a phone's speaker cannot play (under about 250 Hz) is also bent into overtones it can.
import sys, os, json, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR = 44100; HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.join(HERE, '../../client/games/rig-hero'); SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None
rng = np.random.default_rng(7)

def load(f):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SRC, f), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    return x / np.abs(x).max()
def flt(x, kind, f, n=2): return sosfilt(butter(n, f, kind, fs=SR, output='sos'), x)
def slow(x, r):      # played at r times the speed: lower and longer under 1
    return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
def fade(x, out, a=0.0): n = len(x); t = np.arange(n) / SR; y = x * np.exp(-t / out); k = int(0.012 * SR); y[-k:] *= np.linspace(1, 0, k); m = int(a * SR); y[:m] *= np.linspace(0, 1, m) if m else 1; return y
def put(into, x, at=0.0, g=1.0): i = int(at * SR); n = min(len(x), len(into) - i); into[i:i + n] += g * x[:n]; return into
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def norm(x, p=1.0): return x * p / np.abs(x).max()
def shots(x, n=9999):      # the single shots in a recording, each from just before its crack to just before the next
    e = np.abs(x); on = []; i = 0
    while i < len(x):
        if e[i] > 0.35: on.append(max(0, i - 40)); i += int(0.28 * SR)
        else: i += 1
    return [x[a:b - 200] for a, b in zip(on, on[1:] + [len(x)])][:n]
def outdoors(secs, dark, slaps):      # the open ground answering: a few separate echoes, each duller than the last, over a wash of air
    n = int(secs * SR); t = np.arange(n) / SR; w = rng.standard_normal(n); y = flt(w, 'low', dark) * np.exp(-t / (secs * 0.22)) * 0.05; y[:int(0.02 * SR)] = 0
    for at, g, hz in slaps: k = int(0.03 * SR); b = flt(rng.standard_normal(k) * np.hanning(k), 'low', hz); put(y, b / np.sqrt((b ** 2).sum()), at, g)
    return y
def space(x, ir, wet):      # wet: how loud the loudest of what comes back is, beside the shot itself
    y = fftconvolve(flt(x, 'high', 110), ir); return np.concatenate([x, np.zeros(len(y) - len(x))]) + wet * np.abs(x).max() * y / np.abs(y).max()
def snap(y, crack, g, hold=0.004):      # the crack goes on last, over everything, and the rest gives way to it for a moment
    t = np.arange(len(y)) / SR; y = norm(y) * (1 - 0.6 * np.exp(-t / hold)); put(y, norm(crack), 0, g); return np.tanh(y / g * 1.25) / np.tanh(1.25)
def bass(x, k=2.5, g=0.6):      # overtones of what lies under 200 Hz, for small speakers
    lo = flt(x, 'low', 200); m = np.abs(lo).max() + 1e-9; h = drive(lo / m, k * 2) * m; return x + g * flt(flt(h, 'high', 220), 'low', 1400)
def thump(f0, f1, secs, fall): t = np.arange(int(secs * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t / fall); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (secs * 0.3))

G1, G2, G3, G4 = [shots(load(f'gunshot-{i}.mp3')) for i in (1, 2, 3, 4)]
BANG, FAR = load('firework-2.mp3')[:int(1.6 * SR)], load('firework-4.mp3')[int(1.56 * SR):]; PUNCH = load('firework-1.mp3')[:int(0.6 * SR)]
BLAST, SMALL = load('explosion.ogg'), load('explosion_small.ogg'); BOLT, RACK, LAUNCH = load('mg_switch.ogg'), load('powergun_r.ogg'), load('launch.ogg')
clack = norm(flt(BOLT[int(0.24 * SR):int(0.33 * SR)], 'high', 500)); clink = norm(flt(BOLT[int(0.07 * SR):int(0.12 * SR)], 'high', 900)); clank = norm(flt(RACK[int(0.19 * SR):int(0.34 * SR)], 'high', 180))

# One round. crack: the recorded shot; rate: how slow it is played; body, low: how much of the explosion and the thud under it; metal: the bolt, and when
def round_(crack, rate, secs, body, low, metal, at, ring, wet, slaps, dark, push):
    n = int(secs * SR); y = np.zeros(n); c = slow(crack, rate); c = norm(c) + 0.5 * norm(flt(c, 'high', 1500))      # (slowing a shot dulls it: some of its edge goes back on)
    put(y, fade(norm(c), ring), 0, 0.8); put(y, fade(flt(slow(norm(PUNCH), rate * 0.95), 'high', 90), ring), 0.001, body); put(y, fade(norm(flt(slow(SMALL, rate * 1.1), 'band', [160, 3500])), ring * 0.8), 0.002, body * 0.6); put(y, thump(*low[1:]), 0.001, low[0])
    y = snap(drive(bass(y), push), c, 2.1); put(y, clack if rng.random() < 0.5 else norm(slow(clack, 0.93)), at, metal); put(y, clink, at * 1.7 + 0.004, metal * 0.5)
    return fade(space(y, outdoors(secs, dark, slaps), wet)[:n], secs * 0.42)
def vary(list_, n, **k): return [round_(list_[i % len(list_)], k['rate'] * (1 + 0.012 * ((i * 7) % 5 - 2)), **{q: v for q, v in k.items() if q != 'rate'}) for i in range(n)]
S = {}      # name: [takes], each as loud as it is beside the others
S['coax'] = vary(G2, 5, rate=0.86, secs=0.5, body=0.45, low=(0.18, 210, 95, 0.1, 0.02), metal=0.16, at=0.034, ring=0.03, wet=0.15, slaps=[(0.09, 0.5, 2600), (0.21, 0.28, 1500)], dark=3200, push=1.8)
S['guns'] = vary(G1, 4, rate=0.62, secs=0.68, body=0.75, low=(0.35, 170, 62, 0.18, 0.03), metal=0.17, at=0.045, ring=0.048, wet=0.17, slaps=[(0.11, 0.55, 2000), (0.27, 0.32, 1100)], dark=2400, push=2)
S['chin'] = vary(G3, 3, rate=0.52, secs=0.55, body=0.95, low=(0.5, 150, 56, 0.2, 0.03), metal=0.2, at=0.05, ring=0.045, wet=0.15, slaps=[(0.12, 0.5, 1700), (0.3, 0.3, 900)], dark=2000, push=2.1)
S['cannon'] = vary(G1, 3, rate=0.46, secs=0.85, body=1.0, low=(0.6, 140, 48, 0.28, 0.04), metal=0.22, at=0.07, ring=0.075, wet=0.19, slaps=[(0.13, 0.55, 1700), (0.33, 0.38, 900), (0.52, 0.2, 600)], dark=1900, push=2.3)
# A minigun is a tone made of shots: two of them, 66 rounds a second each, a hair apart. One loop, and how it ends.
def mini(secs, until):
    n = int(secs * SR); y = np.zeros(n + SR); R = G3 + G4; per = 1 / 66
    for gun in (0, 1):
        for i in range(int(round(until / per))): c = fade(slow(R[int(rng.integers(len(R)))][:int(0.09 * SR)], 0.95 + 0.05 * rng.random()), 0.007); put(y, norm(c), i * per + gun * per * 0.46 + 0.0004 * rng.random(), (0.8 + 0.2 * rng.random()) * (1 if gun else 0.85)); put(y, thump(240, 130, 0.03, 0.006), i * per + gun * per * 0.46, 0.12)
    return y
LOOP = 1.0; y = mini(LOOP, LOOP); L = int(LOOP * SR); y[:SR] += y[L:L + SR]; y = y[:L]; r = outdoors(0.7, 1800, [(0.09, 0.5, 2400), (0.22, 0.3, 1400)]); w = fftconvolve(np.tile(y, 3), r)[L:2 * L]
t = np.arange(L) / SR; whir = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((396, 0.03), (792, 0.02), (1188, 0.012))); mid = np.tile(y + 0.3 * w * np.abs(y).max() / np.abs(w).max(), 3); S['mini'] = [drive(flt(mid, 'high', 120) / np.abs(mid).max(), 1.8)[L:2 * L] + whir]
y = mini(1.3, 0.045); n = int(1.3 * SR); y = space(y[:n], outdoors(1.3, 1500, [(0.1, 0.8, 2200), (0.24, 0.5, 1300), (0.43, 0.3, 800)]), 0.3)[:n]; t = np.arange(n) / SR; spin = np.sin(2 * np.pi * np.cumsum(396 * np.exp(-t / 0.5)) / SR) * np.exp(-t / 0.28) * 0.05
S['mini-end'] = [fade(drive(flt(y, 'high', 120), 1.5), 0.45) + spin]
# The tank: the crack of the round leaving, the whole weight of the charge, and the country giving it back
def big(rate, secs, crack, tail, slaps):
    n = int(secs * SR); y = np.zeros(n); t = np.arange(n) / SR; c = np.zeros(int(0.5 * SR)); put(c, norm(slow(G1[1], 0.5 * rate)), 0, 1); put(c, norm(flt(slow(G1[2], 0.8 * rate), 'high', 1200)), 0.0005, 0.6); put(c, norm(slow(PUNCH, 0.6 * rate)), 0.001, 0.7)
    put(y, norm(flt(slow(BANG, 0.6 * rate), 'high', 55)), 0.002, 1.0); put(y, fade(norm(flt(slow(BLAST, 0.8 * rate), 'high', 120)), 0.3), 0.004, 0.9); put(y, norm(flt(slow(FAR, 0.6 * rate), 'high', 70)), 0.02, 0.5); put(y, thump(130 * rate, 42 * rate, 0.9, 0.06), 0.001, 0.4)
    y = drive(bass(y, 3, 1.1), 2.6) * np.exp(-t / 0.5); return fade(space(snap(y, c, crack, 0.012), outdoors(secs, 1500, slaps), tail)[:n], secs * 0.34)
S['tank'] = [big(1.0, 2.7, 1.6, 0.42, [(0.16, 0.6, 1400), (0.42, 0.55, 800), (0.8, 0.4, 550), (1.25, 0.28, 400)])]
S['blast'] = [big(q, 2.1, c, 0.32, [(0.2, 0.45, 900), (0.5, 0.35, 600), (0.95, 0.2, 400)]) for q, c in ((0.92, 1.05), (1.08, 1.2))]
def pop(q): n = int(0.55 * SR); y = np.zeros(n); c = norm(slow(G4[0], 0.55 * q)); put(y, fade(norm(flt(slow(BLAST[int(0.01 * SR):], 1.25 * q), 'high', 80)), 0.07), 0.001, 1.0); put(y, norm(flt(slow(PUNCH, 0.75 * q), 'high', 80)), 0.001, 0.8); put(y, thump(160, 60, 0.25, 0.03), 0.001, 0.35); return fade(space(snap(drive(bass(y), 2), c, 1.3), outdoors(0.55, 1800, [(0.15, 0.4, 1500)]), 0.14)[:n], 0.24)
S['pop'] = [pop(q) for q in (0.92, 1.0, 1.1)]
# Leaving: a rocket lights with a crack and tears away; a grenade is pushed out of a short fat barrel
def rocket(secs, q, kick):
    n = int(secs * SR); t = np.arange(n) / SR; w = rng.standard_normal(n); rough = 1 + 0.5 * flt(rng.standard_normal(n), 'low', 45) * 12; roar = flt(w, 'band', [130, 900]) * 2.2 + flt(w, 'band', [900, 5200]) * np.exp(-t / (secs * 0.2)); y = roar * np.clip(rough, 0.3, 2.2) * np.minimum(1, t / 0.02) * np.exp(-t / (secs * 0.3)) * 0.5
    put(y, norm(slow(LAUNCH, 0.7 * q)), 0, 0.9); put(y, norm(slow(PUNCH, 0.7 * q)), 0, kick); put(y, thump(120, 45, 0.35, 0.04), 0, kick); return fade(space(drive(bass(y), 2), outdoors(secs, 1100, [(0.14, 0.4, 1300), (0.36, 0.25, 800)]), 0.15)[:n], secs * 0.5)
S['rocket'] = [rocket(1.5, 0.9, 0.9)]; S['hydra'] = [rocket(0.95, 1.2, 0.5), rocket(0.95, 1.32, 0.5)]
n = int(0.6 * SR); y = np.zeros(n); put(y, thump(330, 120, 0.18, 0.025), 0, 0.8); put(y, norm(flt(slow(PUNCH, 0.8), 'low', 1500)), 0, 0.8); put(y, norm(flt(LAUNCH, 'band', [300, 2500])), 0, 0.65); put(y, clank, 0.06, 0.3); S['lob'] = [fade(space(drive(bass(y), 2.2), outdoors(0.6, 1200, [(0.12, 0.35, 1300)]), 0.14)[:n], 0.3)]
# The lasers: a falling charge with the crack of the air it splits
def laser(secs, hi, lo, fall, crack, sub, at):
    n = int(secs * SR); t = np.arange(n) / SR; f = lo + (hi - lo) * np.exp(-t / fall); p = 2 * np.pi * np.cumsum(f) / SR; y = (np.sin(p + 1.8 * np.sin(p * 0.5) * np.exp(-t / fall)) + 0.4 * np.sin(p * 1.503)) * np.exp(-t / (secs * 0.2)) * 0.6
    put(y, norm(slow(G3[at % 3], 0.8)), 0, crack); put(y, fade(norm(slow(PUNCH, 0.9)), 0.05), 0, crack * 0.6)
    if sub: put(y, thump(130, 34, 0.9, 0.08), 0, 1.3); put(y, fade(norm(slow(BLAST, 0.8)), 0.3), 0.004, 0.8); put(y, flt(rng.standard_normal(n), 'band', [1500, 6000]) * np.exp(-t / 0.3) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 57 * t))), 0, 0.22)
    return fade(space(flt(drive(bass(y), 2), 'low', 7000), outdoors(secs, 1600, [(0.1, 0.4, 2200), (0.24, 0.22, 1300)]), 0.15)[:n], secs * 0.45)
S['laser'] = [laser(0.42, 1900 * q, 210, 0.032, 0.6, 0, i) for i, q in enumerate((0.95, 1.0, 1.07))]; S['wrist'] = [laser(0.34, 2300 * q, 380, 0.024, 0.35, 0, i) for i, q in enumerate((0.96, 1.05))]; S['heavy'] = [laser(1.6, 1150, 48, 0.11, 0.9, 1, 1)]
# The gun's own metal: the breech after a tank's round, the bolt on an empty gun, a fresh belt going in
n = int(0.75 * SR); y = np.zeros(n); put(y, norm(slow(clank, 0.5)), 0, 0.9); put(y, norm(slow(clank, 0.62)), 0.27, 1.0); put(y, norm(slow(clack, 0.5)), 0.28, 0.7); S['breech'] = [fade(space(y, outdoors(0.5, 2500, [(0.03, 0.5, 2500)]), 0.2)[:n], 0.5)]
n = int(0.3 * SR); y = np.zeros(n); put(y, clack, 0, 1); put(y, norm(slow(clink, 0.8)), 0.07, 0.5); S['empty'] = [fade(y, 0.15)]
n = int(0.8 * SR); y = np.zeros(n); put(y, norm(slow(BOLT, 0.95)), 0, 0.45); put(y, norm(slow(clank, 0.85)), 0.38, 0.9); put(y, clack, 0.52, 1.0); S['ready'] = [fade(y, 0.9)]

# ---- levelled, laid end to end behind a single click (js/gun-sound.js finds it, and knows how much silence this browser's decoder put in front), packed
LOUD = {'coax': 0.8, 'guns': 0.95, 'chin': 0.95, 'cannon': 1, 'mini': 0.85, 'mini-end': 0.8, 'tank': 1, 'blast': 1, 'pop': 0.95, 'rocket': 0.95, 'hydra': 0.9, 'lob': 0.9, 'laser': 0.75, 'wrist': 0.65, 'heavy': 1, 'breech': 0.5, 'empty': 0.45, 'ready': 0.5}
GAP, CLICK = int(0.06 * SR), int(0.1 * SR); tape = [np.zeros(CLICK), np.array([0.9, 0.9, -0.9, -0.9]), np.zeros(CLICK)]; at = sum(map(len, tape)); M = {}
for name, takes in S.items():
    M[name] = []
    for x in takes:
        x = flt(x, 'high', 28) if name != 'mini' else x; x = norm(x, LOUD[name] * 0.92); k = len(x)
        if name == 'mini': e = int(0.1 * SR); x = np.concatenate([x[-e:], x, x[:e]]); M[name].append([round((at + e - CLICK) / SR, 4), round(k / SR, 4)])      # (more of itself at both ends, so the loop has no seam)
        else: M[name].append([round((at - CLICK) / SR, 4), round(k / SR, 4)])
        if OUT: import wave; os.makedirs(OUT, exist_ok=True); w = wave.open(f'{OUT}/{name}-{len(M[name])}.wav', 'wb'); w.setparams((1, 2, SR, 0, 'NONE', '')); w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()
        tape += [x, np.zeros(GAP)]; at += len(x) + GAP
tape = np.concatenate(tape); dst = os.path.join(GAME, 'sounds/guns.m4a')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '128k', '-map_metadata', '-1', '-fflags', '+bitexact', '-movflags', '+faststart', dst], input=tape.astype('<f4').tobytes(), check=True)
open(os.path.join(GAME, 'js/gun-sound-map.js'), 'w').write('// Made by tools/rig-hero/gun-sounds.py: where each sound lies in sounds/guns.m4a, in seconds after its click, and how long it is. One entry a take.\nexport const MAP = ' + json.dumps(M).replace('"mini"', 'mini').replace('], [', '], [') + ';\n')
print(f'{len(tape) / SR:.1f} s, {os.path.getsize(dst) // 1024} KB,', {k: len(v) for k, v in M.items()})
