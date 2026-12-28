# python3 tools/rig-hero/contact-sounds.py <folder of the source recordings> <out folder>      (needs numpy, scipy, ffmpeg, espeak-ng)
# Cuts the rig-on-rock sounds out of real recordings: three takes each of a scratch, a scrape, a skid plate drag and a hit. Writes each take
# as .m4a for the game (loops carry 0.1 s of themselves at both ends, so no seam is heard whatever the decoder adds), and takes.m4a,
# every take announced by number with nothing else playing. Where the recordings come from: client/games/rig-hero/sounds/CREDITS.txt.
import subprocess, sys, os
import numpy as np
from scipy.signal import butter, sosfiltfilt, resample
SR = 44100; SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); R = np.random.default_rng(7)
def load(f): return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f"{SRC}/{f}", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float)
def cut(x, a, b): return x[int(a * SR):int(b * SR)].copy()
def band(x, lo=None, hi=None): 
    if lo: x = sosfiltfilt(butter(2, lo, "high", fs=SR, output="sos"), x)
    if hi: x = sosfiltfilt(butter(2, hi, "low", fs=SR, output="sos"), x)
    return x
def pitch(x, k): return resample(x, int(len(x) / k))      # k > 1: faster and higher
def fade(x, a=0.004, b=0.03): x = x.copy(); n = int(a * SR); m = int(b * SR); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 2; return x
def rms(x): return np.sqrt((x ** 2).mean())
def level(x, r): x = x * r / rms(x); return np.tanh(x / 0.95) * 0.95      # peaks are rounded, not chopped
def even(x, k=0.5, win=0.25):      # pull loud and quiet stretches part of the way together, leaving the cracks alone
    n = int(win * SR); e = np.sqrt(np.convolve(np.pad(x ** 2, n, "wrap"), np.hanning(n) / np.hanning(n).sum(), "same")[n:-n]); return x * (rms(x) / np.maximum(e, rms(x) * 0.15)) ** k
def loop(pieces, secs, lo=0.22, hi=0.5, over=0.03):      # a longer run out of short ones: pieces taken in a new order and laid end over end, the last over the first
    n = int(secs * SR); y = np.zeros(n); o = int(over * SR); at = 0; last = -1
    while at < n:
        i = R.integers(len(pieces)); p = pieces[i]; left = n - at
        if len(pieces) > 1 and i == last: continue
        last = i; L = min(int(R.uniform(lo, hi) * SR), len(p) - o - 1)
        if left - L < int(0.12 * SR): L = left if left < len(p) - o else left // 2      # the last piece ends exactly where the first began
        s = R.integers(0, len(p) - L - o); g = p[s:s + L + o].copy(); w = np.sin(np.linspace(0, np.pi / 2, o)); g[:o] *= w; g[-o:] *= w[::-1]
        y[(at + np.arange(L + o)) % n] += g; at += L
    return y
def whole(x, over=0.06):      # a recording as it is, its end laid over its beginning
    o = int(over * SR); y = x[:-o].copy(); w = np.sin(np.linspace(0, np.pi / 2, o)); y[:o] = y[:o] * w + x[-o:] * w[::-1]; return y
def mix(*xs): n = min(map(len, xs)); return sum(x[:n] for x in xs)      # made to the same length

screech, cage = load("screech.wav"), load("scrap.wav"); block = [cut(load("scrape-1.flac"), 0.2, 0.93), cut(load("scrape-2.flac"), 0.2, 1.04)]
sheet = [cut(screech, 0.02, 0.62), cut(screech, 1.64, 2.48), cut(screech, 2.62, 3.24)]; light = [cut(screech, 0.7, 1.58)]
SLOW = whole(pitch(cage, 0.8))
LOOPS = {
  "scratch-1": even(loop([pitch(band(b, 700), 1.35) for b in block], 2.0), 0.4),                              # the block alone, light and gritty
  "scratch-2": even(loop([band(l, 500) for l in light], 1.9, 0.3, 0.6), 0.4),                                 # sheet metal, barely touching
  "scratch-3": even(loop([band(s, 900, 9000) for s in sheet], 2.0), 0.4),                                     # sheet metal, the squeaky part of it
  "scrape-1": even(loop(block, 2.6), 0.4),                                                                    # the block as recorded
  "scrape-2": whole(even(cut(screech, 0.02, 3.3), 0.5)),                                                      # a car body dragged, as recorded
  "scrape-3": even(mix(level(loop([pitch(b, 0.9) for b in block], 2.7), 0.14), level(loop([band(s, 250, 7000) for s in sheet], 2.7), 0.09)), 0.4),      # both together: rock underneath, steel on top
  "plate-1": whole(even(cage, 0.4)),                                                                          # a roll cage grinding over, as recorded
  "plate-2": even(loop([pitch(b, 0.62) for b in block], 2.9, 0.35, 0.8), 0.4),                                # the block, slowed: heavy and low
  "plate-3": even(mix(level(SLOW, 0.14), level(loop([pitch(b, 0.75) for b in block], len(SLOW) / SR), 0.10)), 0.4)      # both together
}
def hit(*parts):      # [recording, start s, end s, pitch, how loud, how late s]
    y = np.zeros(int(1.2 * SR))
    for f, a, b, k, g, late in parts: x = fade(pitch(cut(load(f), a, b), k)); x *= g / np.abs(x).max(); i = int(late * SR); x = x[:len(y) - i]; y[i:i + len(x)] += x
    e = np.nonzero(np.abs(y) > 0.002)[0][-1]; y = fade(y[:e + 1], 0.001, 0.05); return np.tanh(y / np.abs(y).max() * 1.15) * 0.9
HITS = {
  "hit-1": hit(["04.wav", 0.0, 0.28, 1, 1, 0], ["terrain1.wav", 0.5, 0.75, 1, 0.3, 0.03]),                      # a dull knock, with a stone cracking under it
  "hit-2": hit(["05.wav", 0.0, 0.34, 0.92, 1, 0], ["09.wav", 0.0, 0.49, 0.9, 0.45, 0.004]),                    # a crunch
  "hit-3": hit(["11.wav", 0.0, 0.85, 0.85, 1, 0], ["02.wav", 0.0, 0.36, 0.8, 0.9, 0])                          # a big one, bodywork and all
}
# Scratches 1 to 3 were turned down: thin, steady hiss. These keep the metal's low body and are short strokes with a start and an end.
def stroke(x, secs, up=0.02, k=1.0, lo=60, hi=9000): x = band(pitch(x, k), lo, hi)[:int(secs * SR)]; n = len(x); t = np.arange(n) / SR; e = np.minimum(1, t / up) * np.minimum(1, (secs - t).clip(0) / (secs * 0.55)) ** 1.3; return x * e / rms(x)
def strokes(gaps, *xs): y = np.concatenate([np.concatenate([x, np.zeros(int(g * SR))]) for x, g in zip(xs, gaps)]); return y
tick = lambda f, a, b, k=1.0: fade(pitch(cut(load(f), a, b), k), 0.001, 0.03)
def onto(x, y, g): y = y / np.abs(y).max() * np.abs(x).max() * g; x = x.copy(); n = min(len(x), len(y)); x[:n] += y[:n]; return x
both = LOOPS["scrape-3"]
SCRATCH = {
  "scratch-4": strokes([0.22, 0.12, 0.35], stroke(cut(screech, 0.08, 0.6), 0.34), stroke(cut(screech, 1.68, 2.1), 0.2), stroke(cut(screech, 2.68, 3.2), 0.42)),      # scrape 2 in short strokes
  "scratch-5": strokes([0.2, 0.1, 0.35], stroke(both[int(0.2 * SR):], 0.3, k=1.12), stroke(both[int(0.9 * SR):], 0.18, k=1.2), stroke(both[int(1.6 * SR):], 0.42, k=1.08)),      # scrape 3 in short strokes, a little lighter
  "scratch-6": strokes([0.15, 0.1, 0.4], stroke(cut(cage, 0.95, 1.4), 0.3, k=1.25), stroke(cut(cage, 1.75, 2.1), 0.2, k=1.3), stroke(cut(cage, 2.55, 3.2), 0.4, k=1.2)),      # skid plate 1 in short strokes, smaller
  "scratch-7": strokes([0.2, 0.15, 0.35], *[onto(stroke(pitch(block[i % 2][int(o * SR):], 1.1), s, 0.03), tick("terrain1.wav", *w), 1.6) for i, (o, s, w) in enumerate([(0.05, 0.28, (0.52, 0.6)), (0.2, 0.2, (0.2, 0.26)), (0.3, 0.36, (0.62, 0.7))])]),      # a stone ticks, then a short drag
  "scratch-8": strokes([0.25, 0.12, 0.35], *[onto(stroke(cut(screech, o, o + 0.5), s, 0.05, 0.85, hi=5000), tick("05.wav", 0, 0.2, 1.5), 0.9) for o, s in [(0.05, 0.3), (1.7, 0.2), (2.7, 0.36)]])      # a small knock on the panel that turns into a rub
}
def write(name, x, k="112k"):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "aac", "-b:a", k, f"{OUT}/{name}.m4a"], input=x.astype(np.float32).tobytes(), check=True)
e = int(0.1 * SR)
for n, x in LOOPS.items(): x = LOOPS[n] = level(x, 0.17); write(n, np.concatenate([x[-e:], x, x[:e]])); print(n, "%.4f s round" % (len(x) / SR), "peak %.2f" % np.abs(x).max(), "seam %.3f, largest step inside %.3f" % (abs(x[0] - x[-1]), np.abs(np.diff(x)).max()))
for n, x in HITS.items(): write(n, x); print(n, "%.2f s" % (len(x) / SR))
for n, x in SCRATCH.items(): x = SCRATCH[n] = level(x, 0.13); write(n, x); print(n, "%.2f s" % (len(x) / SR))
# the recording to choose from
def say(t): return level(np.frombuffer(subprocess.run(f'espeak-ng -v en-us -s 150 --stdout "{t}" | ffmpeg -v error -i - -ac 1 -ar {SR} -f f32le -', shell=True, capture_output=True, check=True).stdout, np.float32).astype(float), 0.09)
gap = lambda s: np.zeros(int(s * SR)); out = []; t = 0; names = [("scratch", "Scratch", 0.9), ("scrape", "Scrape", 2.4), ("plate", "Skid plate", 2.6), ("hit", "Hit", 0)]
for k, word, secs in names:
    for i in "123":
        x = HITS.get(f"{k}-{i}"); s = say(f"{word}, {['one', 'two', 'three'][int(i) - 1]}")
        if x is None: x = fade(np.resize(LOOPS[f"{k}-{i}"], int(secs * SR)), 0.05, 0.12); x = np.concatenate([x, gap(0.4), x if k == "scratch" else gap(0)])
        else: x = np.concatenate([x * 0.45, gap(0.6), x])      # once light, once hard
        at = sum(map(len, out)) / SR; print("%4.1f s  %s %s" % (at, word, i)); out += [s, gap(0.25), x, gap(0.8)]
write("takes", np.concatenate(out), "160k")
out = []
for i, w in zip("45678", ["four", "five", "six", "seven", "eight"]): x = SCRATCH[f"scratch-{i}"]; print("%4.1f s  Scratch %s" % (sum(map(len, out)) / SR, i)); out += [say("Scratch, " + w), gap(0.25), x, gap(0.3), x * 0.5, gap(0.8)]      # once firm, once light
write("scratch-takes", np.concatenate(out), "160k")
