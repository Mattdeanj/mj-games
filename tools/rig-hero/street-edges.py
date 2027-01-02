"""The strips a city's map leaves between a street and its pavement, made street.

    python3 tools/rig-hero/street-edges.py k24 k25      (after city.py; running it twice changes nothing)

city.py calls ground nobody mapped bare earth. Along a kerb, on a traffic island, down the middle of a wide street or at a
bridge's parapet that drew sand and weeds on the asphalt. Bare earth within REACH of a street's edge becomes asphalt here, and so
does any scrap of it smaller than SCRAP that touches a street. Gardens, courts and rivers further off stay as they are.
It writes surf-NN.png only (class, and the smooth road of the second channel), so nothing moves: heights, walls and pavements are as baked."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
DIRT, ASPHALT, N, REACH, SCRAP = 0, 8, 128, 4.0, 260
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "client", "games", "rig-hero", "data")
def run(k):
    at = os.path.join(ROOT, k); m = json.load(open(os.path.join(at, "meta.json"))); d = json.load(open(os.path.join(at, "city.json"))); T = [t for p in m["near"]["packs"] for t in p["tiles"]]
    x0, z0 = min(t[0] for t in T) * N, min(t[1] for t in T) * N; w, h = (max(t[0] for t in T) + 1) * N + 1 - x0, (max(t[1] for t in T) + 1) * N + 1 - z0
    cls = np.full((h, w), 255, np.uint8); ims = []
    for p in m["near"]["packs"]:
        f = os.path.join(at, p["s"]); a = np.array(Image.open(f)); ims.append((f, a, p))
        for i, t in enumerate(p["tiles"]): r, c = divmod(i, p["cols"]); X, Z = t[0] * N - x0, t[1] * N - z0; cls[Z:Z + N + 1, X:X + N + 1] = a[r * (N + 1):(r + 1) * (N + 1), c * (N + 1):(c + 1) * (N + 1), 0]
    near = Image.new("L", (w, h)); D = ImageDraw.Draw(near)
    for s in d["streets"]:
        P = [(s["p"][i] / 10 - x0, s["p"][i + 1] / 10 - z0) for i in range(0, len(s["p"]), 2)]; r = s["w"] / 2 + REACH; D.line(P, fill=1, width=int(round(r * 2)))
        for x, z in P: D.ellipse((x - r, z - r, x + r, z + r), fill=1)
    near = np.array(near) > 0; bare = cls == DIRT; fix = bare & near
    lab, n = ndimage.label(bare); size = np.bincount(lab.ravel()); touch = np.zeros(n + 1, bool); touch[np.unique(lab[fix])] = True; touch[0] = False
    fix |= (touch & (size < SCRAP))[lab]; left, n = ndimage.label(bare & ~fix); size = np.bincount(left.ravel()); fix |= bare & ~fix & (size < 24)[left]      # (and what little is left over)
    cls[fix] = ASPHALT; print(k, int(fix.sum()), "m2 of bare earth by the streets is street now;", int((cls == DIRT).sum()), "left")
    for f, a, p in ims:
        for i, t in enumerate(p["tiles"]):
            r, c = divmod(i, p["cols"]); X, Z = t[0] * N - x0, t[1] * N - z0; S = a[r * (N + 1):(r + 1) * (N + 1), c * (N + 1):(c + 1) * (N + 1)]; new = cls[Z:Z + N + 1, X:X + N + 1]; ch = S[:, :, 0] != new; S[:, :, 0] = new; S[:, :, 1][ch] = 255
        Image.fromarray(a).save(f, compress_level=9)
for k in sys.argv[1:]: run(k)
