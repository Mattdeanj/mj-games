# python3 tools/rig-hero/map-sounds.py <folder of the source recordings> <out folder>      (needs numpy, scipy, ffmpeg)
# Cuts the soft background sounds of the maps (js/ambience.js) out of real recordings, all brought to one loudness as the ear weighs it,
# so the mix in ambience.js is made of plain numbers. Where the recordings come from: client/games/rig-hero/sounds/CREDITS.txt; the
# recordings themselves are kept in the project files, rig-hero/map-sounds/sources.
# No file is a loop: the game takes stretches from anywhere in them and lays one over the end of the other.
import subprocess, sys, os
import numpy as np
from scipy.signal import butter, sosfiltfilt
SR = 24000; SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
def load(f): return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f"{SRC}/{f}", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float)
def cut(f, a=0, b=1e9): return load(f)[int(a * SR):int(min(b, 1e5) * SR)]
def band(x, lo, hi): return sosfiltfilt(butter(2, hi, "low", fs=SR, output="sos"), sosfiltfilt(butter(2, lo, "high", fs=SR, output="sos"), x))
def ear(x):      # A-weighting: what the ear makes of it
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR) ** 2; a = 12194 ** 2 * f ** 2 / ((f + 20.6 ** 2) * np.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12194 ** 2)) * 1.2589; return np.fft.irfft(np.fft.rfft(x) * a, n)
def rms(x): return np.sqrt((x ** 2).mean())
def even(x, k, win=0.4):      # pull loud and quiet stretches together, so that nothing jumps out
    n = int(win * SR); w = np.hanning(n); e = np.sqrt(np.convolve(ear(x) ** 2, w / w.sum(), "same").clip(1e-14)); return x * (rms(ear(x)) / np.maximum(e, rms(ear(x)) * 0.25)) ** k
def join(*xs, over=1.5):
    y = xs[0]; o = int(over * SR); w = np.sin(np.linspace(0, np.pi / 2, o))
    for x in xs[1:]: y = np.concatenate([y[:-o], y[-o:] * w[::-1] + x[:o] * w, x[o:]])
    return y
def fade(x, a, b): x = x.copy(); n, m = int(a * SR), int(b * SR); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
# [the sound, low cut, high cut, how much evened]. The high cut takes the edge off: far away is dull.
BEDS = {
  "birds-1": [join(cut("forest3.ogg", 0, 38), cut("forest1.ogg", 0.5, 18)), 500, 6500, 0.55],      # a wood in spring
  "birds-2": [cut("mg-evergreen-day.ogg", 0.3, 35.5), 500, 6500, 0.5],                             # pines
  "birds-3": [cut("mg-spring-day.ogg", 1, 58), 500, 6000, 0.6],                                    # open country
  "wind-1": [cut("wind.mp3", 6, 50), 90, 5000, 0.3],
  "wind-2": [cut("lugaru-wind.ogg", 3, 45), 90, 4000, 0.3],
  "city-1": [cut("highway.mp3", 38, 82), 90, 1800, 0.6],                                           # the hum of all the streets around
  "city-2": [join(cut("busy-street.mp3", 12, 40), cut("busy-street.mp3", 118, 138)), 110, 3000, 0.6],      # one street, near by
  "jungle": [cut("mg-jungle-day.ogg", 0.5, 56), 250, 6000, 0.55],
  "jungle-night": [cut("mg-jungle-night.ogg", 3, 45), 250, 4500, 0.4],
  "crickets": [cut("crickets.mp3", 5, 40), 1200, 5600, 0.3],
  "river": [cut("river.mp3", 5, 30), 150, 4500, 0.2],
  "rain": [cut("light-rain.mp3", 20, 48), 200, 5000, 0.2],
  "waves": [cut("waves.mp3", 2, 40), 120, 3500, 0.35],
  "gulls": [cut("seagulls.mp3", 0, 24), 500, 4500, 0.4],
}
CALLS = { "owl": [cut("owl.mp3", 3, 12.9), 150, 3000], "raven": [cut("raven_loop.ogg"), 300, 4000], "hawk": [cut("mg-hawk.ogg"), 600, 5000] }
def put(n, x, r):
    x = x * 10 ** (r / 20) / rms(ear(x)); x = np.tanh(x / 0.9) * 0.9
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "aac", "-b:a", "40k", "-movflags", "+faststart", f"{OUT}/{n}.m4a"], input=x.astype(np.float32).tobytes(), check=True)
    print("%-13s %5.1f s  peak %.2f  %4d KB" % (n, len(x) / SR, np.abs(x).max(), os.path.getsize(f"{OUT}/{n}.m4a") // 1024))
for n, (x, lo, hi, k) in BEDS.items(): put("map-" + n, even(band(x, lo, hi), k), -26)
for n, (x, lo, hi) in CALLS.items(): put("map-" + n, fade(band(x, lo, hi), 0.03, 0.3), -26)
