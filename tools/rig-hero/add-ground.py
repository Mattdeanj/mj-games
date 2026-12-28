#!/usr/bin/env python3
"""Rig Hero: more surveyed close-up ground for a baked trail, along a spur its bake did not know of.

  python3 tools/rig-hero/add-ground.py t34 hells-gate.json        # once, before hells-gate.mjs

Same sources and same rules as bake.py (USGS 1 m lidar, Sentinel-2 for what grows), but only the squares the spur needs and
the trail lacks. They go in packs of their own, and the shapes, sand and rocks the other tools have put on the trail stay.
The close-up ground fades into the coarse ground over its last 28 m, so where the old squares used to end and now go on, that
fade is taken back out. Needs idx1m.json in $RH_CACHE (idx1m.py)."""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import pyproj
import bake as B
import trails

NEAR, MID, MIDRES, HQ, PACK, n1 = B.NEAR, B.MID, B.MIDRES, B.HQ, B.PACK, B.NEAR + 1
tid, spec = sys.argv[1], json.load(open(os.path.join(B.HERE, sys.argv[2])))
out = os.path.join(B.OUT, tid); fn = os.path.join(out, "meta.json"); text = open(fn).read(); meta = json.loads(text)
if trails.biome(trails.TRAILS[tid])["id"] != "slickrock": raise SystemExit("written for the slickrock trails: bring the other biomes' surfaces over from bake.py first")
bio = trails.biome(trails.TRAILS[tid]); O = meta["origin"]; e0, n0, zone = O["e"], O["n"], O["utmZone"]
inv = pyproj.Transformer.from_crs(26900 + zone, 4326, always_xy=True)
load = lambda f: np.asarray(Image.open(os.path.join(out, f)))
save16 = lambda a, f: Image.fromarray(a.astype(np.uint16)).save(os.path.join(out, f), compress_level=9)

# --- the spur, a point a metre, and the squares near it that the trail has not got
line = np.array([spec["leave"], *spec["in"], *spec["out"], spec["turn"], *spec["loop"], spec["join"]], float)
c = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]; u = np.arange(0, c[-1], 1.0)
S = np.c_[np.interp(u, c, line[:, 0]), np.interp(u, c, line[:, 1])]; spur = cKDTree(S)
old = {(t[0], t[1]): (pi, k) for pi, p in enumerate(meta["near"]["packs"]) for k, t in enumerate(p["tiles"])}
near = {(int((x + a) // NEAR), int((z + b) // NEAR)) for x, z in S[::8] for a in (-B.CORRIDOR, 0, B.CORRIDOR) for b in (-B.CORRIDOR, 0, B.CORRIDOR)}
mid_of = lambda t: ((t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR)
new = sorted((t for t in near if t not in old and spur.query(mid_of(t))[0] < B.CORRIDOR + NEAR * 0.71), key=lambda t: spur.query(mid_of(t))[1])
if not new: raise SystemExit("the trail has all of it already")

# --- the coarse surface, as bake.py makes it
mt = [t for p in meta["mid"]["packs"] for t in p["tiles"]]; mx0, mz0 = min(t[0] for t in mt), min(t[1] for t in mt); mx1, mz1 = max(t[0] for t in mt) + 1, max(t[1] for t in mt) + 1
gw, gh = (mx1 - mx0) * MID // MIDRES + 1, (mz1 - mz0) * MID // MIDRES + 1
GX, GZ = np.meshgrid(mx0 * MID + np.arange(gw) * MIDRES, mz0 * MID + np.arange(gh) * MIDRES); glon, glat = inv.transform(e0 + GX, n0 - GZ)
terr = B.Terr(14 if max(gw, gh) * MIDRES < 30000 else 13, glon.min() - 0.002, glat.min() - 0.002, glon.max() + 0.002, glat.max() + 0.002)
midh = ndimage.gaussian_filter(terr.sample(glon, glat).astype(np.float32), 0.6)
coarse = lambda X, Z: ndimage.map_coordinates(midh, [(Z - mz0 * MID) / MIDRES, (X - mx0 * MID) / MIDRES], order=1, mode="nearest")
def inside(tiles):
    """metres inside the close-up ground, for its fade into the coarse"""
    cov = np.zeros(((mz1 - mz0) * MID // NEAR, (mx1 - mx0) * MID // NEAR), bool)
    for x, z in tiles: cov[z - mz0 * MID // NEAR, x - mx0 * MID // NEAR] = True
    d = (ndimage.distance_transform_edt(np.pad(np.kron(cov, np.ones((8, 8), bool)), 1))[1:-1, 1:-1] * (NEAR / 8)).astype(np.float32)
    return lambda X, Z: ndimage.map_coordinates(d, [(Z - mz0 * MID) / (NEAR / 8) - 0.5, (X - mx0 * MID) / (NEAR / 8) - 0.5], order=1, mode="constant") - NEAR / 16
blocks = {}
def lidar(t):
    b = (t[0] * NEAR // 1024, t[1] * NEAR // 1024)
    if b not in blocks: blocks[b] = B.read1m(zone, e0 + b[0] * 1024, n0 - b[1] * 1024, 1025, 1025)
    i, j = t[0] * NEAR - b[0] * 1024, t[1] * NEAR - b[1] * 1024; a = blocks[b][j:j + n1, i:i + n1]
    if np.isnan(a).any(): raise SystemExit("no survey at square %s" % (t,))
    return a
grid = lambda t: np.meshgrid(t[0] * NEAR + np.arange(n1, dtype=float), t[1] * NEAR + np.arange(n1, dtype=float))
was, now = inside(old), inside([*old, *new])
def raw(t, edge):
    X, Z = grid(t); b = coarse(X, Z); return b + (lidar(t) - b) * B.smooth(0, 28, edge(X, Z))

# --- what covers it
CX = (mx0 * MID, mz0 * MID, mx1 * MID, mz1 * MID); cres = 10
while max(CX[2] - CX[0], CX[3] - CX[1]) / cres > 2048: cres *= 2
s2 = B.s2_read(O["lat"], O["lon"], inv, *CX, e0, n0, cres)
if not s2: raise SystemExit("no Sentinel-2 picture: the plants would be guessed")
def cover(t, h):
    X, Z = grid(t); d = spur.query(np.c_[X.ravel(), Z.ravel()])[0].reshape(X.shape)
    gz, gx = np.gradient(ndimage.gaussian_filter(h, 1.0)); slope = np.degrees(np.arctan(np.hypot(gx, gz))); relief = ndimage.maximum_filter(h, 9) - ndimage.minimum_filter(h, 9)
    nd = ndimage.map_coordinates(s2[1], [(Z - CX[1]) / cres - 0.5, (X - CX[0]) / cres - 0.5], order=1, mode="nearest")
    cls = np.full(X.shape, B.SAND, np.uint8); cls[(slope > 9) | (relief > 0.9)] = B.ROCK; cls[(nd > 0.22) & (slope < 9)] = B.DIRT
    tread = B.smooth(2.7, 1.3, d); cls[(tread > 0.5) & (cls != B.ROCK)] = B.DIRT
    veg = np.clip((nd - bio["veg0"]) / (bio["veg1"] - bio["veg0"]), 0, 1) * B.smooth(4.0, 9.0, d); veg[slope > 38] *= 0.15
    return cls, np.round(tread * 255).astype(np.uint8), np.round(veg * 255).astype(np.uint8), d

mids = {}      # what of the coarse surface to lay on the close-up ground again
def lay(t, h): mids[t] = ndimage.uniform_filter(h, 5, mode="nearest")[::MIDRES, ::MIDRES]
# --- the old squares: the fade out, and the spur's tread where it crosses them
P = meta["near"]["packs"]; H = {}; C = {}; touched = 0; worst = []
for t, (pi, k) in old.items():
    d = raw(t, now) - raw(t, was); X, Z = grid(t); ds = spur.query(np.c_[X.ravel(), Z.ravel()])[0]
    if np.abs(d).max() < HQ and ds.min() > 9: continue
    if pi not in H: H[pi] = load(P[pi]["h"]).astype(np.int64); C[pi] = load(P[pi]["s"]).copy()
    r, q = divmod(k, P[pi]["cols"]); sl = np.s_[r * n1:(r + 1) * n1, q * n1:(q + 1) * n1]
    h0 = H[pi][sl] * HQ + P[pi]["tiles"][k][2]; h = h0 + d; worst.append(float(np.median(np.abs(h0 - raw(t, was)))))
    base = math.floor(h.min()); P[pi]["tiles"][k][2] = base; H[pi][sl] = np.clip(np.round((h - base) / HQ), 0, 65535)
    s = C[pi][sl]; cls, tread, veg, ds = cover(t, h); on = ds < 9; fr = np.abs(d) > 0.05
    s[..., 0] = np.where(fr | ((tread > 127) & (s[..., 0] == B.SAND)), cls, s[..., 0]); s[..., 1] = np.maximum(s[..., 1], tread); s[..., 2] = np.where(on, np.minimum(s[..., 2], veg), s[..., 2]); C[pi][sl] = s
    lay(t, h); touched += 1
if max(worst) > 0.05: raise SystemExit("the old squares are not this survey (%.2f m off): is this the same bake?" % max(worst))
for pi in H: save16(H[pi], P[pi]["h"]); Image.fromarray(C[pi]).save(os.path.join(out, P[pi]["s"]), compress_level=9)
# --- the new ones
for q in range(0, len(new), PACK):
    chunk = new[q:q + PACK]; cols = 6; rows = -(-len(chunk) // cols); Hn = np.zeros((rows * n1, cols * n1)); Cn = np.zeros((rows * n1, cols * n1, 3), np.uint8); tiles = []
    for k, t in enumerate(chunk):
        h = raw(t, now); base = math.floor(h.min()); r, cc = divmod(k, cols); sl = np.s_[r * n1:(r + 1) * n1, cc * n1:(cc + 1) * n1]
        Hn[sl] = np.round((h - base) / HQ); Cn[sl] = np.dstack(cover(t, h)[:3]); tiles.append([t[0], t[1], base]); lay(t, h)
    i = len(P); save16(Hn, "near-%02d.png" % i); Image.fromarray(Cn).save(os.path.join(out, "surf-%02d.png" % i), compress_level=9)
    P.append({"h": "near-%02d.png" % i, "s": "surf-%02d.png" % i, "cols": cols, "tiles": tiles, "s0": meta["length"], "spur": 1})      # (hells-gate.mjs says when it is wanted)
# --- the coarse ground under them
n2 = MID // MIDRES + 1; m8 = NEAR // MIDRES
for p in meta["mid"]["packs"]:
    M = load(p["h"]).astype(np.int64); q = meta["mid"]["q"]
    for k, m in enumerate(p["tiles"]):
        r, cc = divmod(k, p["cols"]); sl = np.s_[r * n2:(r + 1) * n2, cc * n2:(cc + 1) * n2]; h = M[sl] * q + m[2]; hit = False
        for t, v in mids.items():
            i, j = (t[0] * NEAR - m[0] * MID) // MIDRES, (t[1] * NEAR - m[1] * MID) // MIDRES
            a, b, c0, d0 = max(i, 0), min(i + m8 + 1, n2), max(j, 0), min(j + m8 + 1, n2)
            if a < b and c0 < d0: h[c0:d0, a:b] = v[c0 - j:d0 - j, a - i:b - i]; hit = True
        if hit: m[2] = math.floor(h.min()); M[sl] = np.clip(np.round((h - m[2]) / q), 0, 65535)
    save16(M, p["h"])
open(fn, "w").write(json.dumps(meta, separators=(",", ":"), ensure_ascii=False) + ("\n" if text.endswith("\n") else ""))
print("%d new squares in %d packs, %d old ones carried on (%.3f m off the survey at most); the spur is %d m out and round" % (len(new), len(P) - max(p for p, _ in old.values()) - 1, touched, max(worst), len(S)))
