#!/usr/bin/env python3
"""Writes the ground of the freestyle arena (trail k4): client/games/rig-hero/data/k4/.

The arena is not a real place, so nothing is fetched: a dead level dirt floor (124 by 80 m with round corners) in
parkland that rolls gently and rises to hills far off. Everything standing on the floor (ramps, crush cars, the wall
and the stands) is made in the browser by js/arena.js, which also gives those shapes to the physics.

    python3 tools/rig-hero/arena.py && node tools/rig-hero/catalog.mjs
"""
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../client/games/rig-hero/data/k4")
INDEX = os.path.join(HERE, "../../client/games/rig-hero/data/index.json")
BASE = 1300.0                         # the floor's height, m
FLOOR = (62.0, 40.0, 26.0)            # half length, half width, corner radius (js/arena.js has the same numbers)
DIRT, GRASS = 0, 5


def outside(x, z):
    """How far a point is outside the floor's edge (negative inside)."""
    a, b, r = FLOOR
    qx, qz = np.abs(x) - (a - r), np.abs(z) - (b - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r


def smooth(a, b, t):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def height(x, z):
    d = outside(x, z)
    roll = 3.2 * np.sin(x * 0.021 + 1.3) * np.sin(z * 0.017 - 0.4) + 1.6 * np.sin(x * 0.047 - z * 0.039) + 0.5 * np.sin(x * 0.11 + 2.0) * np.sin(z * 0.13)
    r = np.hypot(x, z)
    hills = 420 * smooth(900, 7000, r) * (0.55 + 0.45 * np.sin(x * 0.00071 + 0.6) * np.sin(z * 0.00083 - 1.1)) + 90 * smooth(500, 2500, r) * (0.5 + 0.5 * np.sin(x * 0.0023 - z * 0.0019))
    return BASE + smooth(34, 150, d) * roll + hills


def png16(path, a):
    Image.fromarray(a.astype(np.uint16)).save(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    NS, NN, Q = 128, 129, 0.02
    tiles = [(tx, tz) for tx in range(-2, 2) for tz in range(-2, 2)]
    cols = 4
    rows = (len(tiles) + cols - 1) // cols
    himg = np.zeros((rows * NN, cols * NN), np.uint16)
    simg = np.zeros((rows * NN, cols * NN, 3), np.uint8)
    near = []
    for k, (tx, tz) in enumerate(tiles):
        r, c = divmod(k, cols)
        X, Z = np.meshgrid(tx * NS + np.arange(NN, dtype=float), tz * NS + np.arange(NN, dtype=float))
        h = height(X, Z)
        base = int(np.floor(h.min())) - 1
        himg[r * NN:(r + 1) * NN, c * NN:(c + 1) * NN] = np.round((h - base) / Q)
        d = outside(X, Z)
        s = simg[r * NN:(r + 1) * NN, c * NN:(c + 1) * NN]
        s[..., 0] = np.where(d < 30, DIRT, GRASS)
        s[..., 1] = np.where(d < 30, 255, 0)                              # no ground cover on the floor or under the stands
        # trees in clumps out in the park, none within 20 m of the stands
        clump = 0.5 + 0.5 * np.sin(X * 0.031 + 0.7) * np.sin(Z * 0.027 - 1.9)
        s[..., 2] = np.round(255 * smooth(50, 80, d) * (0.15 + 0.6 * clump))
        near.append([tx, tz, base])
    png16(os.path.join(OUT, "near-00.png"), himg)
    Image.fromarray(simg).save(os.path.join(OUT, "surf-00.png"))

    MS, MN, MR, MQ = 2048, 257, 8, 0.1
    mt = [(tx, tz) for tx in range(-1, 1) for tz in range(-1, 1)]
    mimg = np.zeros((2 * MN, 2 * MN), np.uint16)
    mid = []
    for k, (tx, tz) in enumerate(mt):
        r, c = divmod(k, 2)
        X, Z = np.meshgrid(tx * MS + np.arange(MN, dtype=float) * MR, tz * MS + np.arange(MN, dtype=float) * MR)
        h = height(X, Z)
        base = int(np.floor(h.min())) - 1
        mimg[r * MN:(r + 1) * MN, c * MN:(c + 1) * MN] = np.round((h - base) / MQ)
        mid.append([tx, tz, base])
    png16(os.path.join(OUT, "mid-00.png"), mimg)

    FN, FS, FX = 257, 34144, -17072
    X, Z = np.meshgrid(FX + np.arange(FN, dtype=float) * FS / (FN - 1), FX + np.arange(FN, dtype=float) * FS / (FN - 1))
    h = height(X, Z)
    fbase = int(np.floor(h.min())) - 1
    png16(os.path.join(OUT, "far.png"), np.round((h - fbase) / 0.1))

    # the "trail" is only where a rig is set down and which way it faces: a line along the floor's long axis
    path = [[x * 10, 0] for x in range(-50, 52, 2)]
    meta = {
        "id": "k4", "name": "Freestyle arena", "state": "TRK", "difficulty": 3, "stages": [], "length": 100, "gain": 0,
        "elevMin": int(BASE), "elevMax": int(BASE), "origin": {"lat": 0, "lon": 0}, "biome": "forest", "lidar": 0.0,
        "pathStep": 2, "path": path, "startHeading": 1.5708,
        "near": {"size": NS, "n": NN, "q": Q, "packs": [{"h": "near-00.png", "s": "surf-00.png", "cols": cols, "tiles": near, "s0": 0}]},
        "mid": {"size": MS, "n": MN, "res": MR, "q": MQ, "packs": [{"h": "mid-00.png", "cols": 2, "tiles": mid}]},
        "far": {"file": "far.png", "x0": FX, "z0": FX, "size": FS, "n": FN, "base": fbase, "q": 0.1},
        "water": [], "obstacles": [], "feats": [], "rocks": [], "zones": [],
        "arena": {"floor": list(FLOOR), "y": BASE},
        "source": {"route": "Not a real place: a stadium floor made for this game", "named": 1.0, "note": "Ramps, crush cars and a freestyle clock."},
    }
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    size = sum(os.path.getsize(os.path.join(OUT, n)) for n in os.listdir(OUT))
    index = json.load(open(INDEX))
    index["k4"] = {"id": "k4", "length": 100, "gain": 0, "lidar": 0.0, "bytes": size, "lat": 0, "lon": 0, "biome": "forest", "elevMax": int(BASE), "approx": False}
    with open(INDEX, "w") as f:
        json.dump(index, f, indent=1)
    print("k4 written,", size, "bytes")


if __name__ == "__main__":
    main()
