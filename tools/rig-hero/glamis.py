#!/usr/bin/env python3
"""Bakes Glamis, the Imperial Sand Dunes of California (trail id k8), from public survey data.

    RH_CACHE=~/rh-data python3 tools/rig-hero/glamis.py && node tools/rig-hero/catalog.mjs && node tools/rig-hero/relief.mjs k8

The ground is the USGS 3DEP 1 m lidar survey (project CA_SaltonSea_EarthMRI_2021_D21, public domain), taken as it is: no dune
is added, moved, raised or steepened. It is a place to roam, so the close-up ground is a wide band of it and not a corridor.
Roads, the railway and the Sand Highway are OpenStreetMap's (ODbL). The dunes are named where riders name them (SPOTS).
Past the end of the Sand Highway nobody has a mapped line, because there is no trail in open dunes: from Oldsmobile Hill on, the
orange line is worked out here, the gentlest way over the surveyed ground from one named place to the next.
Needs idx1m.json in the cache (idx1m.py). See docs/rig-hero.md, "Glamis".
"""
import os, sys, json, math, heapq
import xml.etree.ElementTree as ET
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
import bake as B
from bake import NEAR, MID, MIDRES, DIRT, SAND, GRAVEL, ASPHALT, log
import pyproj, requests

ID, NAME = "k8", "Glamis, Imperial Sand Dunes"
ZONE, E0, N0 = 11, 680000.5, 3652499.5            # world (0, 0): beside the Glamis Beach Store. x east, z south, m
WX0, WZ0, WW, WH = -7168, -2048, 9216, 13312       # the ground read at 1 m
HQ = 0.04                                          # height step of the close-up ground, m (js/world.js evens it out again)
BLOCK = 4                                          # near tiles are packed in squares of 4 x 4, so they come in by where the rig is
TO, BACK = pyproj.Transformer.from_crs(4326, 26911, always_xy=True), pyproj.Transformer.from_crs(26911, 4326, always_xy=True)
# id: name, lat, lon (glamisguide.app/map, checked against the Dune Guide list of the same places), what to say on arriving.
SPOTS = {
    "store": ("Glamis Beach Store", 32.99597, -115.07291, "The store at the railroad crossing on Highway 78. Air down before the sand."),
    "flats": ("Glamis Flats", 32.98350, -115.07650, "Where the camps are at Thanksgiving. 15 mph near camp."),
    "olds": ("Oldsmobile Hill", 32.96283, -115.09933, "The end of Sand Highway and the hill everyone comes to climb. Air down, then keep your momentum."),
    "banshee": ("Banshee Point", 32.96067, -115.10567, "On top of the big ridge above Oldsmobile Hill."),
    "k2": ("K2", 32.97188, -115.11923, "The deepest bowls in this part of the dunes are just south-west of here."),
    "sunset": ("Sunset Hill", 32.97767, -115.12750, "High on the ridge, facing west."),
    "comp": ("Competition Hill", 32.98400, -115.12767, "The other famous climb, below Osborne Overlook."),
    "osborne": ("Osborne Overlook", 32.98375, -115.13264, "The overlook off Highway 78."),
    "honda": ("Honda Point", 32.94417, -115.08983, "On the back side of the big ridge."),
    "brawley": ("Brawley Slide", 32.94427, -115.08086, "A face nearly 200 feet high. Straight up or straight down, never across."),
    "lizard": ("Lizard Hill", 32.92882, -115.06811, "A steep climb out of the flat on the east side."),
    "flag": ("The Flagpole", 32.92333, -115.08067, "Out in the middle of the dunes."),
    "swing": ("The Swingset", 32.90570, -115.07181, "A swing set, miles from anywhere."),
}
AREA = [("comp", "sunset", "k2", "banshee"), ("banshee", "honda"), ("honda", "brawley")]      # the great ridge: a wide band of close-up ground


def osm():
    ck = os.path.join(B.CACHE, "glamis-osm.json")
    if os.path.exists(ck): return json.load(open(ck))
    nodes, ways = {}, {}
    boxes = [(-115.17 + i * .05, 32.88 + j * .05) for i in range(3) for j in range(4)]
    def get(b):
        r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%.2f,%.2f,%.2f,%.2f" % (b[0], b[1], b[0] + .05, b[1] + .05), timeout=90, headers={"User-Agent": "dune-bake/1.0"}); r.raise_for_status(); return r.text
    with ThreadPoolExecutor(3) as ex:
        for t in ex.map(get, boxes):
            root = ET.fromstring(t)
            for n in root.findall("node"): nodes[n.get("id")] = (float(n.get("lon")), float(n.get("lat")))
            for w in root.findall("way"): ways[w.get("id")] = ([q.get("ref") for q in w.findall("nd")], {q.get("k"): q.get("v") for q in w.findall("tag")})
    out = [{"tags": t, "p": [nodes[i] for i in ids if i in nodes]} for ids, t in ways.values() if "highway" in t or "railway" in t or "building" in t]
    json.dump(out, open(ck, "w")); return out


def local(lon, lat): e, n = TO.transform(lon, lat); return np.asarray(e) - E0, N0 - np.asarray(n)
def along(p, step):
    p = np.asarray(p, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; m = np.arange(0, s[-1], step); m = np.r_[m, s[-1]] if s[-1] - m[-1] > step / 2 else m
    return np.c_[np.interp(m, s, p[:, 0]), np.interp(m, s, p[:, 1])]
def ease(p, sig):
    q = np.c_[ndimage.gaussian_filter1d(p[:, 0], sig, mode="nearest"), ndimage.gaussian_filter1d(p[:, 1], sig, mode="nearest")]; q[0], q[-1] = p[0], p[-1]; return q


class Ground:
    def __init__(self):
        ck = os.path.join(B.CACHE, "glamis-1m-%d.npy" % WW)
        if not os.path.exists(ck):
            a = np.zeros((WH, WW), np.float32)
            def part(q): r, c = q; a[r:r + 1024, c:c + 1024] = B.read1m(ZONE, E0 + WX0 + c, N0 - WZ0 - r, min(1024, WW - c), min(1024, WH - r))
            with ThreadPoolExecutor(6) as ex: list(ex.map(part, [(r, c) for r in range(0, WH, 1024) for c in range(0, WW, 1024)]))
            log("  no lidar at %.3f%% of points" % (100 * np.isnan(a).mean()))
            np.save(ck, a)
        self.a = np.load(ck, mmap_mode="r")
    def win(self, x0, z0, x1, z1): return np.asarray(self.a[z0 - WZ0:z1 - WZ0, x0 - WX0:x1 - WX0])
    def at(self, x, z): return ndimage.map_coordinates(self.a, [np.atleast_1d(z) - WZ0, np.atleast_1d(x) - WX0], order=1)


def gentlest(G, a, b, pad=500, st=4):
    """The easiest way for a rig from a to b: climbs cost more than descents, and running across a slope costs most."""
    x0, x1 = int(min(a[0], b[0]) - pad), int(max(a[0], b[0]) + pad); z0, z1 = int(min(a[1], b[1]) - pad), int(max(a[1], b[1]) + pad)
    h = ndimage.gaussian_filter(G.win(x0, z0, x1, z1), 2.5)[::st, ::st]; H, W = h.shape; gz, gx = np.gradient(h, st); I = np.arange(H * W).reshape(H, W); R, C, V = [], [], []
    for dz, dx in [(i, j) for i in range(-2, 3) for j in range(-2, 3) if math.gcd(i, j) == 1]:
        r0, r1, c0, c1 = max(0, -dz), H - max(0, dz), max(0, -dx), W - max(0, dx); L = math.hypot(dx, dz)
        A, D = (slice(r0, r1), slice(c0, c1)), (slice(r0 + dz, r1 + dz), slice(c0 + dx, c1 + dx))
        up = np.maximum((h[D] - h[A]) / (L * st), (gx[A] * dx + gz[A] * dz) / L); dn = np.maximum(-(h[D] - h[A]) / (L * st), 0); side = np.abs(-gx[A] * dz + gz[A] * dx) / L
        cost = L * st * (1 + 3 * (np.maximum(up, 0) / .2) ** 2 + (dn / .4) ** 2 + 3 * (side / .18) ** 2 + 40 * (up > .36) + 20 * (side > .3) + 8 * (dn > .55))
        R.append(I[A].ravel()); C.append(I[D].ravel()); V.append(cost.ravel())
    g = sparse.csr_matrix((np.concatenate(V), (np.concatenate(R), np.concatenate(C))), shape=(H * W, H * W))
    ia, ib = [int(round((q[1] - z0) / st)) * W + int(round((q[0] - x0) / st)) for q in (a, b)]
    _, pre = dijkstra(g, indices=ia, return_predecessors=True); k, out = ib, []
    while k != ia and k >= 0: out.append((x0 + k % W * st, z0 + k // W * st)); k = pre[k]
    p = np.array([a] + out[::-1] + [b], float); return p


def main():
    G = Ground(); W = osm(); P = {k: tuple(float(q) for q in local(v[2], v[1])) for k, v in SPOTS.items()}
    ways = [(w["tags"], np.c_[local(*np.array(w["p"]).T)]) for w in W if len(w["p"]) > 1]
    # --- the line: the mapped Sand Highway from the store, then over the dunes from named place to named place
    sh = [p for t, p in ways if t.get("name") == "Sand Highway"]; sh = max(sh, key=len); sh = sh if sh[0][1] < sh[-1][1] else sh[::-1]
    o, foot = P["olds"], None
    top = (o[0] - math.sin(math.radians(60)) * 440, o[1] + .5 * 440)                  # straight up the face, the way it is climbed
    b = P["brawley"]; btop = (b[0] - math.sin(math.radians(70)) * 225, b[1] - math.cos(math.radians(70)) * 225)
    start = (P["store"][0] - 40, P["store"][1] + 60)
    near_olds = int(np.argmin(np.hypot(*(sh - np.array(o)).T)))
    legs = [gentlest(G, start, tuple(sh[0]), 200), sh[:near_olds], np.array([o, top]), gentlest(G, top, P["banshee"]), gentlest(G, P["banshee"], btop), np.array([btop, b]),
            gentlest(G, b, P["lizard"]), gentlest(G, P["lizard"], P["flag"]), gentlest(G, P["flag"], P["swing"])]
    raw = np.concatenate(legs); raw = raw[np.r_[True, np.hypot(*np.diff(raw, axis=0).T) > .5]]
    path = along(ease(along(raw, 2), 5), 2); path = along(path, 2); L = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    hp = ndimage.gaussian_filter1d(G.at(path[:, 0], path[:, 1]), 2); g = np.diff(hp) / 2; length = float(L[-1])
    log("  line %.0f m, steepest up %.0f deg, down %.0f deg" % (length, math.degrees(math.atan(g.max())), math.degrees(math.atan(-g.min()))))
    s_of = lambda q: float(L[np.argmin(np.hypot(path[:, 0] - q[0], path[:, 1] - q[1]))])
    s_olds = s_of(o)
    # --- which squares get close-up ground
    dense = [(path, 330)] + [(along([P[k] for k in q], 20), 720) for q in AREA] + [(along([P["osborne"], P["comp"]], 20), 420), (along([P["flats"], (P["flats"][0] - 60, P["flats"][1])], 20), 330)]
    # Highway 78 from the store to Osborne Overlook: the way anyone gets to Competition Hill without crossing the sand
    for t, p in ways:
        if "78" in t.get("ref", "") and "highway" in t:
            q = along(p, 20); q = q[(q[:, 0] > P["osborne"][0] - 200) & (q[:, 0] < P["store"][0] + 250)]
            if len(q): dense.append((q, 118))
    trees = [(cKDTree(p), r) for p, r in dense]; tiles = set()
    for tz in range(-8, 90):
        for tx in range(-56, 14):
            c = ((tx + .5) * NEAR, (tz + .5) * NEAR)
            if any(t.query(c)[0] < r for t, r in trees): tiles.add((tx, tz))
    tx0, tx1, tz0, tz1 = min(t[0] for t in tiles), max(t[0] for t in tiles), min(t[1] for t in tiles), max(t[1] for t in tiles)
    log("  %d close-up squares, %.1f km2" % (len(tiles), len(tiles) * NEAR * NEAR / 1e6), (tx0, tx1, tz0, tz1))
    # --- mid ground: every 8 m, from the same survey, further out from its own overview
    ctr = np.array([((t[0] + .5) * NEAR, (t[1] + .5) * NEAR) for t in tiles]); kt = cKDTree(ctr); mid, fine = {}, []
    ov = json_ov()
    n2 = MID // MIDRES + 1
    for mz in range(-3, 8):
        for mx in range(-6, 4):
            gx, gz = np.meshgrid(mx * MID + np.arange(n2) * MIDRES, mz * MID + np.arange(n2) * MIDRES)
            d = kt.query(np.c_[gx[::16, ::16].ravel(), gz[::16, ::16].ravel()])[0].min()
            if d > 1500 and not (mx * MID < (tx1 + 1) * NEAR and (mx + 1) * MID > tx0 * NEAR and mz * MID < (tz1 + 1) * NEAR and (mz + 1) * MID > tz0 * NEAR): continue      # (all of the map is drawn from these)
            h = ov(gx, gz); inside = (gx >= WX0 + 4) & (gx < WX0 + WW - 4) & (gz >= WZ0 + 4) & (gz < WZ0 + WH - 4)
            if inside.any():
                r, c = gz[inside] - WZ0, gx[inside] - WX0; acc = np.zeros(len(r), np.float32)
                for i in (-1.5, 0, 1.5):
                    for j in (-1.5, 0, 1.5): acc += ndimage.map_coordinates(G.a, [r + i, c + j], order=1)
                h[inside] = acc / 9
            mid[(mx, mz)] = h
            if sum(t[0] // 16 == mx and t[1] // 16 == mz for t in tiles) > 24: fine.append((mx, mz))      # (a finely drawn square costs 5 MB of memory: only those with a good piece of the dunes driven close up)
    for (mx, mz), h in mid.items():
        if (mx + 1, mz) in mid: mid[(mx + 1, mz)][:, 0] = h[:, -1]
        if (mx, mz + 1) in mid: mid[(mx, mz + 1)][0, :] = h[-1, :]
    log("  %d mid squares, %d drawn fine" % (len(mid), len(fine)))
    # --- far ground, out to the Chocolate Mountains
    fn, fsize = 321, 48000; fx0, fz0 = -2300 - fsize / 2, 4300 - fsize / 2; fx, fz = np.meshgrid(fx0 + np.arange(fn) * fsize / (fn - 1), fz0 + np.arange(fn) * fsize / (fn - 1))
    lo, la = BACK.transform(E0 + fx, N0 - fz); T = B.Terr(11, lo.min() - .02, la.min() - .02, lo.max() + .02, la.max() + .02); far = T.sample(lo.ravel(), la.ravel()).reshape(fn, fn); fbase = math.floor(far.min())
    # --- the picture from above, and how green it is
    cx0, cz0, cx1, cz1 = -8200, -3100, 3600, 12200; pic = B.s2_read(32.95, -115.09, BACK, cx0, cz0, cx1, cz1, E0, N0, 10)
    rgb, ndvi = pic if pic else (None, None)
    # --- paved roads: the surveyed roadway evened along its own line, no more
    roads, rail = [], []
    for t, p in ways:
        kind = t.get("highway"); nm = t.get("name", "")
        if t.get("railway") == "rail": rail.append(p); continue
        if not ("78" in t.get("ref", "") or "Hulse" in nm or "Osborne" in nm): continue
        q = along(ease(along(p, 2), 3), 4); hw = 3.4 if "Osborne" in nm else 4.9
        run = []
        for x, z in list(q) + [(1e9, 1e9)]:
            if (int(x // NEAR), int(z // NEAR)) in tiles: run.append((x, z)); continue
            if len(run) > 6:
                r = np.array(run); y = ndimage.gaussian_filter1d(G.at(r[:, 0], r[:, 1]), 3)
                roads.append({"id": "osborne" if hw < 4 else "hwy", "look": "new", "p": [[round(float(a), 1), round(float(b_), 1), hw, round(float(c), 2)] for (a, b_), c in zip(r, y)]})
            run = []
    rp = np.array([[q[0], q[1], q[2], q[3]] for r in roads for q in r["p"]]); rt = cKDTree(rp[:, :2]) if len(rp) else None
    # --- near squares
    X0, Z0, NX, NZ = tx0 * NEAR, tz0 * NEAR, (tx1 - tx0 + 1) * NEAR + 1, (tz1 - tz0 + 1) * NEAR + 1
    H = ndimage.gaussian_filter(G.win(X0, Z0, X0 + NX, Z0 + NZ), .6)
    # hard flat ground (the camp flats round the store): next to no relief, and joined to the store
    L4 = H[::4, ::4]; rough = L4 - ndimage.gaussian_filter(L4, 8); lab, _ = ndimage.label(np.sqrt(ndimage.uniform_filter(rough * rough, 21)) < .76)
    sx, sz = int((P["store"][0] - X0) / 4), int((P["store"][1] - Z0) / 4); flat = lab == lab[sz, sx]; log("  hard flat %.2f km2" % (flat.sum() * 16 / 1e6))
    flat = ndimage.gaussian_filter(flat.astype(np.float32), 3)
    def mid_at(x, z):          # the coarse ground exactly as the game reads it (js/world.js `coarse`)
        out = np.zeros(x.shape, np.float32)
        for (mx, mz), h in mid.items():
            m = (x >= mx * MID) & (x < (mx + 1) * MID) & (z >= mz * MID) & (z < (mz + 1) * MID)
            if m.any(): out[m] = ndimage.map_coordinates(h, [(z[m] - mz * MID) / MIDRES, (x[m] - mx * MID) / MIDRES], order=1)
        return out
    near, surf = {}, {}; pt = cKDTree(path[L < s_olds - 100])
    for (tx, tz) in tiles:
        gx, gz = np.meshgrid(tx * NEAR + np.arange(NEAR + 1), tz * NEAR + np.arange(NEAR + 1)); r, c = tz * NEAR - Z0, tx * NEAR - X0; h = H[r:r + NEAR + 1, c:c + NEAR + 1].copy()
        # at the rim of the close-up ground it runs into the coarse, so there is no step to fall off
        d = np.full(h.shape, 99., np.float32)
        for a in (-1, 0, 1):
            for b_ in (-1, 0, 1):
                if (a or b_) and (tx + a, tz + b_) not in tiles:
                    dx = np.maximum(0, np.maximum((tx + a) * NEAR - gx, gx - (tx + a + 1) * NEAR)); dz = np.maximum(0, np.maximum((tz + b_) * NEAR - gz, gz - (tz + b_ + 1) * NEAR)); d = np.minimum(d, np.hypot(dx, dz))
        if d.min() < 32: k = B.smooth(0, 32, d); m = mid_at(gx.astype(float), gz.astype(float)); h = m + (h - m) * k
        cls = np.full(h.shape, SAND, np.uint8); f = ndimage.map_coordinates(flat, [(gz - Z0) / 4, (gx - X0) / 4], order=1, mode="nearest"); cls[f + .25 * (B.fbm(gx.astype(float), gz.astype(float), 14, 5) ) > .5] = DIRT
        gr = np.hypot(*np.gradient(h)); veg = np.zeros(h.shape, np.float32)
        if ndvi is not None:
            v = ndimage.map_coordinates(ndvi, [(gz - cz0) / 10 - .5, (gx - cx0) / 10 - .5], order=1, mode="nearest"); veg = np.clip((v - VEG[0]) / (VEG[1] - VEG[0]), 0, 1) * .3 * (gr < .22)
        dp = pt.query(np.c_[gx.ravel(), gz.ravel()], distance_upper_bound=20)[0].reshape(h.shape); tread = np.where(dp < 9, .55 * (1 - B.smooth(4, 9, dp)), 0); veg[dp < 11] = 0
        if rt is not None:
            dr, ir = rt.query(np.c_[gx.ravel(), gz.ravel()], k=2, distance_upper_bound=40); ok = np.isfinite(dr[:, 1])
            if ok.any():
                a_, b2 = rp[ir[ok, 0]], rp[ir[ok, 1]]; q = np.c_[gx.ravel(), gz.ravel()][ok]; e = b2[:, :2] - a_[:, :2]; u = np.clip(((q - a_[:, :2]) * e).sum(1) / np.maximum((e * e).sum(1), 1e-6), 0, 1)
                off = np.hypot(*(q - a_[:, :2] - e * u[:, None]).T); y = a_[:, 3] + (b2[:, 3] - a_[:, 3]) * u; hr = h.ravel().copy(); w = 1 - B.smooth(a_[:, 2] + 1, a_[:, 2] + 3, off); hr[ok] += (y - hr[ok]) * w; h = hr.reshape(h.shape)
                cr = cls.ravel().copy(); idx = np.flatnonzero(ok)[off < a_[:, 2]]; cr[idx] = ASPHALT; cls = cr.reshape(h.shape); vr = veg.ravel().copy(); vr[np.flatnonzero(ok)[off < a_[:, 2] + 3]] = 0; veg = vr.reshape(h.shape)
        near[(tx, tz)] = h; surf[(tx, tz)] = np.stack([cls, np.round(tread * 255).astype(np.uint8), np.round(veg / .02).astype(np.uint8) * 5], -1).astype(np.uint8)
    # --- the places on the Go to list
    look = lambda a, b_: math.atan2(b_[0] - a[0], -(b_[1] - a[1]))
    head = {"store": look(P["store"], sh[0]), "flats": look(P["flats"], o), "olds": look(o, top), "comp": math.radians(250), "brawley": look(b, btop), "lizard": math.radians(250), "k2": math.radians(225), "sunset": math.radians(265), "banshee": math.radians(60), "osborne": math.radians(100), "honda": math.radians(60), "flag": math.radians(200), "swing": math.radians(330)}
    spots = []
    def spot(id_, name, q, hd, note, **kw): spots.append({"id": id_, "name": name, "x": round(float(q[0]), 1), "z": round(float(q[1]), 1), "hd": round(hd, 3), "note": note, **kw})
    spot("store", SPOTS["store"][0], path[4], look(path[4], path[14]), SPOTS["store"][3])
    i = int(np.argmin(np.hypot(*(path - sh[0]).T))); spot("sandhwy", "Sand Highway", path[i], look(path[i], path[i + 8]), "The way in: a wide sand road from the camps to Oldsmobile Hill, about two and a half miles.")
    spot("olds", SPOTS["olds"][0], o, head["olds"], SPOTS["olds"][3]); spot("oldstop", "Top of Oldsmobile", top, look(top, o), "About 300 feet above the flat you came from.")
    for k in ("banshee", "k2"): spot(k, SPOTS[k][0], P[k], head[k], SPOTS[k][3])
    for h_ in hollows(G, P): spot(*h_)
    for k in ("sunset", "comp", "osborne", "honda"): spot(k, SPOTS[k][0], P[k], head[k], SPOTS[k][3])
    spot("brawley", SPOTS["brawley"][0], b, head["brawley"], SPOTS["brawley"][3]); spot("brawleytop", "Top of Brawley Slide", btop, look(btop, b), "Point it straight down and stay off the brake.")
    for k in ("lizard", "flag", "swing", "flats"): spot(k, SPOTS[k][0], P[k], head[k], SPOTS[k][3])
    spots = [q for q in spots if (int(q["x"] // NEAR), int(q["z"] // NEAR)) in near]
    for q in spots: q["y"] = round(float(G.at(q["x"], q["z"])[0]), 1)
    # the climbs that are timed: from the foot of the face to the crest above it, `rise` m of sand
    climbs = []
    for k, q, brg, far_ in (("olds", o, 240, 440), ("comp", P["comp"], 250, 470), ("brawley", b, 290, 225), ("lizard", P["lizard"], 250, 330)):
        u = np.arange(0, far_, 2.); x, z = q[0] + math.sin(math.radians(brg)) * u, q[1] - math.cos(math.radians(brg)) * u; h = ndimage.gaussian_filter1d(G.at(x, z), 2); i = int(np.argmax(h))
        climbs.append({"id": k, "name": SPOTS[k][0], "foot": [round(float(q[0]), 1), round(float(q[1]), 1)], "y0": round(float(h[0]), 1), "top": [round(float(x[i]), 1), round(float(z[i]), 1)], "y1": round(float(h[i]), 1)}); log("  climb", climbs[-1], "steepest %.0f deg" % math.degrees(math.atan(np.gradient(h, 2.)[:i + 1].max())))
    # the camp: the flattest ground for 26 m round within reach of the flats' own spot
    q = P["flats"]; x0, z0 = int(q[0]) - 260, int(q[1]) - 260; h = ndimage.gaussian_filter(G.win(x0, z0, x0 + 520, z0 + 520), 1)[::2, ::2]; lump = ndimage.maximum_filter(h, 27) - ndimage.minimum_filter(h, 27); lump[:, :] += np.hypot(*(np.mgrid[:260, :260] - 130)) * .002; lump[:20] = lump[-20:] = 99; lump[:, :20] = lump[:, -20:] = 99
    k = np.unravel_index(np.argmin(lump), lump.shape); camp = [x0 + int(k[1]) * 2, z0 + int(k[0]) * 2]; log("  camp", camp, "relief %.1f m" % lump[k])
    builds = []
    for w in W:
        if "building" not in w["tags"]: continue
        q = np.c_[local(*np.array(w["p"]).T)][:-1]; k = int(np.argmax(np.hypot(*(np.roll(q, -1, 0) - q).T))); e = np.roll(q, -1, 0)[k] - q[k]; e /= np.hypot(*e); u, v = q @ e, q @ np.array([-e[1], e[0]]); cu, cv = (u.min() + u.max()) / 2, (v.min() + v.max()) / 2
        c = e * cu + np.array([-e[1], e[0]]) * cv
        if (int(c[0] // NEAR), int(c[1] // NEAR)) in near: builds.append({"name": w["tags"].get("name", ""), "x": round(float(c[0]), 1), "z": round(float(c[1]), 1), "w": round(float(np.ptp(u)), 1), "d": round(float(np.ptp(v)), 1), "yaw": round(-math.atan2(e[1], e[0]), 3)})
    log("  buildings", builds)
    # --- write
    out = os.path.join(B.OUT, ID); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out): os.remove(os.path.join(out, f))
    save16 = lambda a, fn: Image.fromarray(a.astype(np.uint16)).save(os.path.join(out, fn), compress_level=9)
    blocks = {}; n1 = NEAR + 1
    for t in sorted(near): blocks.setdefault((t[0] // BLOCK, t[1] // BLOCK), []).append(t)
    first = lambda ts: min(math.hypot(max(t[0] * NEAR - path[0][0], 0, path[0][0] - (t[0] + 1) * NEAR), max(t[1] * NEAR - path[0][1], 0, path[0][1] - (t[1] + 1) * NEAR)) for t in ts); packs = []
    for i, ts in enumerate(sorted(blocks.values(), key=first)):
        cols = 4; rows = (len(ts) + 3) // 4; Hp = np.zeros((rows * n1, cols * n1), np.uint16); Sp = np.zeros((rows * n1, cols * n1, 3), np.uint8); rec = []
        for k, t in enumerate(ts):
            h = near[t]; base = math.floor(float(h.min())); r, c = divmod(k, cols); w = (slice(r * n1, (r + 1) * n1), slice(c * n1, (c + 1) * n1)); Hp[w] = np.round((h - base) / HQ); Sp[w] = surf[t]; rec.append([t[0], t[1], base])
        a, b_ = "near-%02d.png" % i, "surf-%02d.png" % i; save16(Hp, a); Image.fromarray(Sp).save(os.path.join(out, b_), compress_level=9); packs.append({"h": a, "s": b_, "cols": cols, "tiles": rec, "s0": 0 if first(ts) < 420 else 1000000})
    mp = []; mo = sorted(mid)
    for i in range(0, len(mo), 16):
        ch = mo[i:i + 16]; Hp = np.zeros(((len(ch) + 3) // 4 * n2, 4 * n2), np.uint16); rec = []
        for k, t in enumerate(ch): h = mid[t]; base = math.floor(float(h.min())); r, c = divmod(k, 4); Hp[r * n2:(r + 1) * n2, c * n2:(c + 1) * n2] = np.round((h - base) / .1); rec.append([t[0], t[1], base])
        mp.append({"h": "mid-%02d.png" % (i // 16), "cols": 4, "tiles": rec}); save16(Hp, mp[-1]["h"])
    save16(np.round((far - fbase) / .1), "far.png"); color = None
    if rgb is not None: Image.fromarray(rgb).save(os.path.join(out, "color.jpg"), quality=80); color = {"file": "color.jpg", "x0": cx0, "z0": cz0, "res": 10, "w": rgb.shape[1], "h": rgb.shape[0]}
    gain = float(np.maximum(0, np.diff(ndimage.gaussian_filter1d(hp, 4))).sum()); lat, lon = SPOTS["store"][1:3]
    bb = [tx0 * NEAR, tz0 * NEAR, (tx1 + 1) * NEAR, (tz1 + 1) * NEAR]
    rails = [[[round(float(a), 1), round(float(b_), 1), round(float(c), 2)] for (a, b_), c in zip(q, ndimage.gaussian_filter1d(G.at(q[:, 0], q[:, 1]), 2))] for q in (np.array([v for v in along(ease(along(p, 2), 3), 6) if (int(v[0] // NEAR), int(v[1] // NEAR)) in near]) for p in rail) if len(q) > 4]
    meta = {"id": ID, "name": NAME, "state": "TRK", "difficulty": 3, "stages": [], "length": round(length), "gain": round(gain), "elevMin": round(float(hp.min())), "elevMax": round(float(hp.max())),
            "origin": {"lat": lat, "lon": lon, "utmZone": ZONE, "e": E0, "n": N0}, "biome": "desert", "lidar": 1, "pathStep": 2, "path": [[int(round(x * 10)), int(round(z * 10))] for x, z in path], "startHeading": round(look(path[0], path[6]), 4),
            "near": {"size": NEAR, "n": n1, "q": HQ, "packs": packs}, "mid": {"size": MID, "n": n2, "res": MIDRES, "q": .1, "packs": mp, "fine": [list(t) for t in sorted(fine)]},
            "far": {"file": "far.png", "x0": fx0, "z0": fz0, "size": fsize, "n": fn, "base": fbase, "q": .1}, "color": color, "water": [], "obstacles": [], "feats": [], "rocks": [], "zones": [],
            "free": True, "roam": True, "mix": "dunes", "dunes": {"mapped": round(s_olds)},
            "play": {"town": True, "dunes": True, "title": "Glamis", "box": bb, "main": 0, "base": 0, "top": 0, "roads": roads, "rails": rails, "builds": builds, "climbs": climbs, "camp": camp, "spots": spots},
            "source": {"route": "OpenStreetMap (Sand Highway); past Oldsmobile Hill worked out from the survey by tools/rig-hero/glamis.py", "named": round(s_olds / length, 2), "note": "Imperial Sand Dunes. Ground: USGS 3DEP 1 m lidar, 2021. Dunes move: this is how they stood then."}}
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), separators=(",", ":")); size = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    ip = os.path.join(B.OUT, "index.json"); idx = json.load(open(ip))
    idx[ID] = {"id": ID, "length": meta["length"], "gain": meta["gain"], "lidar": 1, "bytes": size, "lat": lat, "lon": lon, "biome": "desert", "elevMax": meta["elevMax"], "approx": False}
    json.dump(idx, open(ip, "w"), indent=1); log("  wrote %s: %.1f MB, %d packs, %d roads, %d rails" % (ID, size / 1e6, len(packs), len(roads), len(rails)))
    for q in spots: log("   ", q["id"], q["x"], q["z"], q["y"], round(math.degrees(q["hd"])))
    if ndvi is not None: log("  ndvi", np.percentile(ndvi, [5, 25, 50, 75, 90, 97, 99]).round(3), "rgb", rgb.reshape(-1, 3).mean(0).round())


VEG = (.11, .22)       # greenness (NDVI) where the first bush stands, and where they stand as thick as they get here


def hollows(G, P):
    """The deepest closed hollows on the ridge by K2, and the steepest small one: found in the survey, not named by anyone."""
    pts = [("bowl", "The big bowl", (-4530, 2900), "The deepest hollow in this band of the dunes: 21 meters from rim to floor in the 2021 survey."),
           ("eye", "Witch's eye", (-4496, 3076), "A steep pit on three sides. Look before you drop in: the way out is the way the wind came."),
           ("razor", "Razorback", (-4180, 2980), "A knife edge between two bowls. Stop short and look over.")]
    out = []
    for id_, name, q, note in pts:
        x0, z0 = int(q[0]) - 70, int(q[1]) - 70; h = ndimage.gaussian_filter(G.win(x0, z0, x0 + 140, z0 + 140), 1.5)
        if id_ == "razor": k = np.unravel_index(np.argmax(-(ndimage.gaussian_laplace(h, 2))[20:-20, 20:-20]), (100, 100)); x, z = x0 + 20 + k[1], z0 + 20 + k[0]
        else: k = np.unravel_index(np.argmin(h), h.shape); x, z = x0 + k[1], z0 + k[0]
        out.append((id_, name, (x, z), 0.0, note))
    return out


_ov = None
def json_ov():
    """8 m heights for the country round about, from the overview pictures inside the same lidar files."""
    import rasterio
    from rasterio.windows import from_bounds
    ck = os.path.join(B.CACHE, "glamis-8m.npy"); e0, n1, w, h = 660000, 3670000, 5000, 6250
    if not os.path.exists(ck):
        a = np.full((h, w), np.nan, np.float32); idx = B.idx1m()
        def one(q):
            tx, ty = q
            for key in sorted(idx.get("%d_%d_%d" % (ZONE, tx, ty), []) + idx.get("0_%d_%d" % (tx, ty), []), key=B._year, reverse=True)[:3]:
                try:
                    with rasterio.open("/vsicurl/https://prd-tnm.s3.amazonaws.com/" + key) as d:
                        if "zone %dN" % ZONE not in d.crs.to_wkt(): continue
                        b = (tx * 10000, (ty - 1) * 10000, (tx + 1) * 10000, ty * 10000); v = d.read(1, window=from_bounds(*b, d.transform), out_shape=(1250, 1250), boundless=True, fill_value=-9999).astype(np.float32)
                    v[v < -1000] = np.nan; r, c = (n1 - ty * 10000) // 8, (tx * 10000 - e0) // 8; s = a[r:r + 1250, c:c + 1250]; m = np.isnan(s); s[m] = v[m]
                except Exception as ex: log("  overview", key, ex)
        with ThreadPoolExecutor(6) as ex: list(ex.map(one, [(x, y) for x in range(66, 70) for y in range(363, 368)]))
        np.save(ck, a)
    a = np.load(ck); i = ndimage.distance_transform_edt(np.isnan(a), return_distances=False, return_indices=True); a = a[tuple(i)]
    return lambda x, z: ndimage.map_coordinates(a, [(n1 - (N0 - z)) / 8 - .5, (E0 + x - e0) / 8 - .5], order=1, mode="nearest").astype(np.float32)


if __name__ == "__main__": main()
