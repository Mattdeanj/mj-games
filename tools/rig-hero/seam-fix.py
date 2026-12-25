"""Takes the jolts at tile edges out of a freshly baked trail in coarse ground (see "Even pavement" in docs/rig-hero.md).

bake.py evened the tread of coarse ground tile by tile with a blur that mirrors the ground at the tile's edge. On a slope a
mirrored edge is a crease: the tread came out too high just below the edge and too low just above it, or the other way
round, a jolt across the line at nearly every tile edge (every 128 m), 31 cm at worst. The error is known exactly for an even slope, so
it is taken off again here, in the baked files. The paved tracks need no run: js/world.js lays their road on paved.y.

  python3 tools/rig-hero/seam-fix.py t24        run it ONCE on a trail; meta.seams marks the trail as done
Ground within 12 m of a rated obstacle is left as it is.
"""
import json, math, os, sys
import numpy as np
from PIL import Image

SIGMA, REACH = 2.2, 8


def bump(x):
    """How far a mirrored blur misses a slope of 1, x metres in from the crease."""
    z = x / SIGMA
    return 2 * SIGMA * (math.exp(-z * z / 2) / math.sqrt(2 * math.pi) - z * 0.5 * math.erfc(z / math.sqrt(2)))


def main(tid):
    d = os.path.join(os.path.dirname(__file__), "../../client/games/rig-hero/data", tid)
    meta = json.load(open(os.path.join(d, "meta.json")))
    if meta.get("seams"): sys.exit(tid + " has been done already")
    N, n, q = meta["near"]["size"], meta["near"]["n"], meta["near"]["q"]
    imgs, tiles = [], {}
    for p in meta["near"]["packs"]:
        im = np.array(Image.open(os.path.join(d, p["h"]))).astype(np.int64)
        imgs.append((p, im))
        for k, t in enumerate(p["tiles"]):
            r, c = divmod(k, p["cols"])
            tiles[(t[0], t[1])] = (t[2], im[r * n:(r + 1) * n, c * n:(c + 1) * n])       # a view: writing to it writes the picture
    P = np.array(meta["path"], float) / 10
    S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    was = {t: b + v * q for t, (b, v) in tiles.items()}
    add = {t: np.zeros((n, n)) for t in tiles}

    def tread(X, Z):
        a, b = P[:-1], P[1:]; ab = b - a; l2 = np.maximum((ab ** 2).sum(1), 1e-9)
        near = np.flatnonzero((np.minimum(a[:, 0], b[:, 0]) < X.max() + 4) & (np.maximum(a[:, 0], b[:, 0]) > X.min() - 4) & (np.minimum(a[:, 1], b[:, 1]) < Z.max() + 4) & (np.maximum(a[:, 1], b[:, 1]) > Z.min() - 4))
        best, s = np.full(X.shape, 99.0), np.zeros(X.shape)
        for k in near:
            u = np.clip(((X - a[k, 0]) * ab[k, 0] + (Z - a[k, 1]) * ab[k, 1]) / l2[k], 0, 1)
            e = np.hypot(X - a[k, 0] - ab[k, 0] * u, Z - a[k, 1] - ab[k, 1] * u); m = e < best
            best[m] = e[m]; s[m] = (S[k] + u * (S[k + 1] - S[k]))[m]
        t = np.clip((best - 2.7) / (1.3 - 2.7), 0, 1); t = t * t * (3 - 2 * t)
        for o in meta["obstacles"]: t = np.where((s > o["s0"] - 12) & (s < o["s1"] + 12), 0, t)
        return t

    for (tx, tz) in tiles:
        for axis, other in ((1, (tx + 1, tz)), (0, (tx, tz + 1))):
            if other not in tiles: continue
            A, B = was[(tx, tz)], was[other]
            if axis == 0: A, B = A.T, B.T
            g = (B[:, REACH] - A[:, n - 1 - REACH]) / (2 * REACH)             # the slope over the edge, row by row
            g = np.convolve(np.pad(g, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")
            for side, base, k0 in ((-1, (tx, tz), n - 1), (1, other, 0)):
                for i in range(REACH):
                    if side == 1 and i == 0: continue                          # the shared row came from the first tile
                    col = k0 + side * i; along = np.arange(n, dtype=float)
                    X, Z = (np.full(n, float(col)), along) if axis == 1 else (along, np.full(n, float(col)))
                    e = -side * g * bump(i + 0.5) * tread(X + base[0] * N, Z + base[1] * N)
                    if axis == 1: add[base][:, col] += e
                    else: add[base][col, :] += e
    for (tx, tz), a in add.items():                                            # shared rows agree again
        if (tx + 1, tz) in add: add[(tx + 1, tz)][:, 0] = a[:, -1]
        if (tx, tz + 1) in add: add[(tx, tz + 1)][0, :] = a[-1, :]
    for t, (b, v) in tiles.items(): v[:] = np.maximum(0, v + np.round(add[t] / q).astype(np.int64))
    for p, im in imgs: Image.fromarray(im.astype(np.uint16)).save(os.path.join(d, p["h"]), compress_level=9)
    meta["seams"] = 1
    json.dump(meta, open(os.path.join(d, "meta.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(tid, "moved", int(sum((np.abs(a) > q / 2).sum() for a in add.values())), "points, most", round(max(np.abs(a).max() for a in add.values()), 2), "m")


for tid in sys.argv[1:]: main(tid)
