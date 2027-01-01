#!/usr/bin/env python3
"""Rig Hero: bake one trail from open map data into the files the game loads.

  python3 tools/rig-hero/bake.py t34            # one trail
  python3 tools/rig-hero/bake.py all            # every trail in trails.py

Sources (all public, no key):
  - Trail line:  Overture Maps transportation segments (OpenStreetMap ways), via ovt.py
  - Elevation:   USGS 3DEP 1 m lidar DEM (prd-tnm S3 bucket) near the trail;
                 Mapzen/AWS "terrarium" terrain tiles (USGS 10 m) for the surroundings
  - Ground colour and vegetation: Sentinel-2 L2A cloud-optimised GeoTIFFs (Element 84 bucket)

Output: client/games/rig-hero/data/<id>/  (meta.json, near-*.png, surf-*.png, mid-*.png, far.png, color.jpg)
Cache:  $RH_CACHE (default ../rh-data beside the repo): downloads are kept, so a re-bake is offline.

Local frame: x east, z south (so north is -z), metres from the trailhead. Heights in metres (NAVD88).
"""
import os, sys, json, math, io, re, hashlib, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data"))
OUT = os.path.join(REPO, "client", "games", "rig-hero", "data")
sys.path.insert(0, HERE)
os.makedirs(CACHE, exist_ok=True)

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                  GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_HTTP_MAX_RETRY="4")
_ca = os.path.expanduser("~/.ccr/ca-bundle.crt")
if os.path.exists(_ca): os.environ.setdefault("CURL_CA_BUNDLE", _ca)

import requests, pyproj, rasterio
from rasterio.windows import Window
from scipy import ndimage
from scipy.spatial import cKDTree

SEA_BED = -3.0  # where a town's sea is: the water is drawn level at 0 above it
NEAR = 128      # near tile size, m (1 m samples, 129 x 129 with shared edges)
MID = 2048      # mid tile size, m (8 m samples, 257 x 257)
MIDRES = 8
HQ = 0.02       # height quantum in the PNGs, m
CORRIDOR = 76   # near tiles are kept within this distance of the trail, m
MIDREACH = 1700
PACK = 24       # near tiles per pack file

# surface classes (also in js/surfaces.js)
DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE = range(10)
TERRAIN_CLASS = {"R": ROCK, "S": SAND, "W": BED, "N": SNOW, "M": MUD}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- noise
def _hash(ix, iz, seed):
    h = (ix.astype(np.int64) * 374761393 + iz.astype(np.int64) * 668265263 + (seed * 1013904223) % 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF) / 65535.0


def vnoise(x, z, scale, seed=1):
    """Smooth value noise in [0,1]."""
    x = x / scale; z = z / scale
    ix = np.floor(x); iz = np.floor(z)
    fx = x - ix; fz = z - iz
    fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz)
    a = _hash(ix, iz, seed); b = _hash(ix + 1, iz, seed); c = _hash(ix, iz + 1, seed); d = _hash(ix + 1, iz + 1, seed)
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz


def fbm(x, z, scale, seed=1, octaves=4):
    out = 0; amp = 1; tot = 0
    for o in range(octaves):
        out = out + amp * vnoise(x, z, scale / (2 ** o), seed + o * 17); tot += amp; amp *= 0.5
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- elevation sources
_idx = None
def idx1m():
    global _idx
    if _idx is None:
        p = os.path.join(CACHE, "idx1m.json")
        if not os.path.exists(p):
            raise SystemExit("Missing %s: run tools/rig-hero/idx1m.py in the cache folder first." % p)
        _idx = json.load(open(p))
    return _idx


def _year(key):
    m = re.findall(r"(20\d\d)", key.split("/")[4])
    return int(m[-1]) if m else 0


def read1m(zone, e0, n0, w, h):
    """1 m lidar heights for pixel centres e0+i, n0-j (i<w, j<h). NaN where there is none."""
    if DEM == "mml": return read_mml(e0, n0, w, h)
    if DEM == "dunsfold": import dunsfold; return dunsfold.sample(dunsfold.grid("dtm"), *np.meshgrid(e0 + np.arange(w, dtype=np.float64), n0 - np.arange(h, dtype=np.float64))).astype(np.float32)
    if own_ground(): return DEM.heights(*np.meshgrid(e0 + np.arange(w, dtype=np.float64), n0 - np.arange(h, dtype=np.float64)))
    ck = os.path.join(CACHE, "dem1m", "%d_%.1f_%.1f_%d_%d.npy" % (zone, e0, n0, w, h))
    if os.path.exists(ck): return np.load(ck)
    os.makedirs(os.path.dirname(ck), exist_ok=True)
    out = np.full((h, w), np.nan, np.float32)
    idx = idx1m()
    for tx in range(int((e0 - 6) // 10000), int((e0 + w + 6) // 10000) + 1):
        for ty in range(int(math.ceil((n0 - h - 6) / 10000)), int(math.ceil((n0 + 6) / 10000)) + 1):
            for key in sorted(idx.get("%d_%d_%d" % (zone, tx, ty), []) + idx.get("0_%d_%d" % (tx, ty), []), key=_year, reverse=True):
                if not np.isnan(out).any(): break
                for attempt in range(4):
                    try:
                        with rasterio.open("/vsicurl/https://prd-tnm.s3.amazonaws.com/" + key) as d:
                            if ("zone %dN" % zone) not in d.crs.to_wkt(): break       # same tile number in another UTM zone
                            T = d.transform
                            c0 = int(round((e0 - T.c) / T.a - 0.5)); r0 = int(round((T.f - n0) / -T.e - 0.5))
                            ca, cb = max(c0, 0), min(c0 + w, d.width); ra, rb = max(r0, 0), min(r0 + h, d.height)
                            if ca >= cb or ra >= rb: break
                            a = d.read(1, window=Window(ca, ra, cb - ca, rb - ra)).astype(np.float32)
                            if d.nodata is not None: a[a == d.nodata] = np.nan
                            a[a < -1000] = np.nan
                            sub = out[ra - r0:rb - r0, ca - c0:cb - c0]
                            m = np.isnan(sub); sub[m] = a[m]
                        break
                    except Exception as ex:
                        log("   retry", key.split("/")[-1], ex); time.sleep(2)
    np.save(ck, out)
    return out


DEM = None      # where the close-up heights come from: None is the USGS 1 m lidar, "mml" the Finnish 2 m lidar model
MML = "https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/"


def mml_sheet(E, N):
    """The map sheet of the National Land Survey of Finland (TM35FIN division, 6 x 6 km) a point lies on, and its corner."""
    c = int((E + 76000) // 192000) + 2; r = int((N - 6570000) // 96000)
    x = E - (c * 192000 - 460000); y = N - (6570000 + r * 96000); name = "KLMNPQRSTUVWX"[r] + str(c); w, h = 192000.0, 96000.0
    for _ in range(3):
        w /= 2; h /= 2; q = 1 + 2 * int(x >= w) + int(y >= h); name += str(q); x %= w; y %= h
    return name + "ABCDEFGH"[2 * int(x // 6000) + int(y // 6000)], E - x % 6000, N - y % 6000


_mml = {}
def mml_tile(E, N):
    """One 6 km sheet of the 2 m elevation model (© National Land Survey of Finland, CC BY 4.0), row 0 in the north; None if it cannot be had."""
    name, e0, n0 = mml_sheet(E, N)
    if name not in _mml:
        f = os.path.join(CACHE, "mml", name + ".tif"); os.makedirs(os.path.dirname(f), exist_ok=True)
        if not os.path.exists(f):
            r = requests.get(MML + name[:2] + "/" + name[:3] + "/" + name + ".tif", timeout=300); r.raise_for_status(); open(f, "wb").write(r.content)
        with rasterio.open(f) as d:
            a = d.read(1).astype(np.float32); T = d.transform
            assert abs(T.c - e0) < 3 and abs(T.f - (n0 + 6000)) < 3 and T.a == 2, (name, T)
        a[(a < -100) | (a > 2000)] = np.nan; _mml[name] = a
    return _mml[name], e0, n0 + 6000


def read_mml(e0, n0, w, h, step=1.0):
    """2 m lidar heights resampled to pixel centres e0 + i * step, n0 - j * step. TM35FIN and UTM 35 (WGS84) agree to under a metre."""
    ck = os.path.join(CACHE, "mml", "%.1f_%.1f_%d_%d_%g.npy" % (e0, n0, w, h, step))
    if os.path.exists(ck): return np.load(ck)
    a0 = math.floor((e0 - 12) / 2) * 2; b0 = math.ceil((n0 + 12) / 2) * 2; W = int((w * step + 32) // 2); H = int((h * step + 32) // 2)
    g = np.full((H, W), np.nan, np.float32)          # the survey's own cells under this window: cell (r, c) is centred on a0 + 2c + 1, b0 - 2r - 1
    x = a0
    while x < a0 + 2 * W:
        y = b0 - 2; xe = (x // 6000 + 1) * 6000; xe -= 0
        while y > b0 - 2 * H - 2:
            t, te, tn = mml_tile(x + 1, y + 1); c0 = int((x - te) // 2); r0 = int((tn - (y + 2)) // 2); c = int((x - a0) // 2); r_ = int((b0 - (y + 2)) // 2)
            m = min(W - c, 3000 - c0); k = min(H - r_, 3000 - r0); g[r_:r_ + k, c:c + m] = t[r0:r0 + k, c0:c0 + m]; y -= 2 * k
        x += 2 * m
    ex = e0 + np.arange(w) * step; ny = n0 - np.arange(h) * step
    if step > 2: g = ndimage.gaussian_filter(np.nan_to_num(g, nan=float(np.nanmedian(g))), step / 4)
    out = ndimage.map_coordinates(g, np.meshgrid((b0 - 1 - ny) / 2, (ex - a0 - 1) / 2, indexing="ij"), order=3 if np.isfinite(g).all() else 1, mode="nearest").astype(np.float32)
    np.save(ck, out); return out


def terr_tile(z, x, y):
    ck = os.path.join(CACHE, "terr", "%d_%d_%d.png" % (z, x, y))
    if not os.path.exists(ck):
        os.makedirs(os.path.dirname(ck), exist_ok=True)
        for attempt in range(5):
            try:
                r = requests.get("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png" % (z, x, y), timeout=60)
                r.raise_for_status(); open(ck, "wb").write(r.content); break
            except Exception as ex:
                err = ex; time.sleep(1.5)
        else: raise err
    a = np.asarray(Image.open(ck).convert("RGB")).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


class Terr:
    """Bilinear sampler over a mosaic of terrarium tiles."""
    def __init__(self, z, lon0, lat0, lon1, lat1):
        self.z = z; n = 2 ** z
        fx = lambda lon: (lon + 180) / 360 * n
        fy = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        self.x0 = int(fx(lon0)); x1 = int(fx(lon1)); self.y0 = int(fy(lat1)); y1 = int(fy(lat0))
        from concurrent.futures import ThreadPoolExecutor
        jobs = [(x, y) for y in range(self.y0, y1 + 1) for x in range(self.x0, x1 + 1)]
        with ThreadPoolExecutor(16) as ex: tiles = list(ex.map(lambda j: terr_tile(z, j[0], j[1]), jobs))
        W = x1 - self.x0 + 1; H = y1 - self.y0 + 1
        self.a = np.zeros((H * 256, W * 256), np.float32)
        for (x, y), t in zip(jobs, tiles): self.a[(y - self.y0) * 256:(y - self.y0 + 1) * 256, (x - self.x0) * 256:(x - self.x0 + 1) * 256] = t
    def sample(self, lon, lat):
        n = 2 ** self.z
        px = ((lon + 180) / 360 * n - self.x0) * 256 - 0.5
        py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - self.y0) * 256 - 0.5
        return ndimage.map_coordinates(self.a, [py, px], order=1, mode="nearest")


# ---------------------------------------------------------------- Sentinel-2
def s2_scene(lat, lon):
    import mgrs
    g = mgrs.MGRS().toMGRS(lat, lon, MGRSPrecision=0)
    zone, band, sq = g[:-3].strip(), g[-3], g[-2:]
    zone = str(int(zone))
    ck = os.path.join(CACHE, "s2", "%s%s%s.json" % (zone, band, sq))
    if os.path.exists(ck): return json.load(open(ck))
    os.makedirs(os.path.dirname(ck), exist_ok=True)
    B = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
    scenes = []
    for yr in (2025, 2024):
        for mo in (7, 8, 9, 6):
            t = requests.get(B, params={"list-type": "2", "delimiter": "/", "prefix": "sentinel-s2-l2a-cogs/%s/%s/%s/%d/%d/" % (zone, band, sq, yr, mo)}, timeout=60).text
            scenes += re.findall(r"<Prefix>(sentinel-s2-l2a-cogs/[^<]+L2A/)</Prefix>", t)
    def info(p):
        try:
            d = requests.get(B + p + p.rstrip("/").split("/")[-1] + ".json", timeout=60).json()["properties"]
            return (d.get("eo:cloud_cover", 100) + d.get("s2:nodata_pixel_percentage", 0) * 2 + d.get("s2:snow_ice_percentage", 0) + d.get("s2:cloud_shadow_percentage", 0), p)
        except Exception: return (999, p)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(16) as ex: res = sorted(ex.map(info, scenes))
    best = {"prefix": B + res[0][1], "score": res[0][0]} if res else None
    json.dump(best, open(ck, "w"))
    return best


def s2_read(lat, lon, tr_inv, x0, z0, x1, z1, e_org, n_org, res=10):
    """Colour (TCI) and NDVI on a local grid of `res` m covering x0..x1, z0..z1. Returns (rgb uint8, ndvi float) or None."""
    try:
        sc = s2_scene(lat, lon)
        if not sc or sc["score"] > 60: return None
        W = int((x1 - x0) / res); H = int((z1 - z0) / res)
        xs = x0 + (np.arange(W) + 0.5) * res; zs = z0 + (np.arange(H) + 0.5) * res
        X, Z = np.meshgrid(xs, zs)
        lon_g, lat_g = tr_inv.transform(e_org + X, n_org - Z)
        ck = os.path.join(CACHE, "s2", hashlib.md5(("%s %s %s %s %s %s %s" % (sc["prefix"], x0, z0, x1, z1, e_org, n_org)).encode()).hexdigest() + ".npz")
        if os.path.exists(ck):
            d = np.load(ck); return d["rgb"], d["ndvi"]
        out = {}
        for band in ("TCI", "B04", "B08"):
            with rasterio.open("/vsicurl/" + sc["prefix"] + band + ".tif") as d:
                to = pyproj.Transformer.from_crs(4326, d.crs, always_xy=True)
                E, N = to.transform(lon_g, lat_g)
                T = d.transform
                col = (E - T.c) / T.a - 0.5; row = (T.f - N) / -T.e - 0.5
                c0 = max(int(col.min()) - 2, 0); c1 = min(int(col.max()) + 3, d.width); r0 = max(int(row.min()) - 2, 0); r1 = min(int(row.max()) + 3, d.height)
                if c1 <= c0 or r1 <= r0: return None
                a = d.read(window=Window(c0, r0, c1 - c0, r1 - r0)).astype(np.float32)
                out[band] = np.stack([ndimage.map_coordinates(a[i], [row - r0, col - c0], order=1, mode="nearest") for i in range(a.shape[0])])
        rgb = np.clip(np.moveaxis(out["TCI"], 0, 2), 0, 255).astype(np.uint8)
        # L2A figures carry an offset of 1000 since 2022, but some passes in this bucket are stored with it already taken
        # off (then nearly every red figure is under 1000 and the greenness read 0.99 everywhere): go by the figures
        boa = 1000 if np.percentile(out["B04"][0], 2) >= 1000 else 0
        red = np.maximum(out["B04"][0] - boa, 1); nir = np.maximum(out["B08"][0] - boa, 1)
        ndvi = ((nir - red) / (nir + red)).astype(np.float32)
        np.savez_compressed(ck, rgb=rgb, ndvi=ndvi)
        return rgb, ndvi
    except Exception as ex:
        log("  Sentinel-2 unavailable:", ex)
        return None


# ---------------------------------------------------------------- bake
# DEM can also be a module of its own, for ground outside the lidar surveys: heights(E, N) and picture(E, N), as in antarctica.py.
def own_ground(): return DEM is not None and not isinstance(DEM, str)


def nudge_line(px, pz, nudge):
    """Slide the line sideways where the map is further off the road than `snap_to_roadbed` can see. `nudge`: [metre along
    the line, metres to the left of travel], read off the lidar, nothing outside the first and last."""
    i = np.arange(len(px)); k = np.array(nudge, float); off = np.where((i < k[0, 0]) | (i > k[-1, 0]), 0, np.interp(i, k[:, 0], k[:, 1])); off = ndimage.gaussian_filter1d(off, 12.0, mode="nearest")
    tx, tz = np.gradient(px), np.gradient(pz); ln = np.hypot(tx, tz) + 1e-9
    return px + tz / ln * off, pz - tx / ln * off


def snap_to_roadbed(px, pz, zone, e_org, n_org, reach=6, ease=2.0):
    """The mapped line is drawn by hand and sits a few metres off the real wheel tracks in places, which on
    1 m lidar can put it over a cut bank or along a sidehill. Slide it sideways (never more than `reach`
    metres) onto the bench the lidar shows: the ground itself is not touched. `ease`: over how many 2-point steps the
    slide is evened out; a fast road wants it long, so that moving the line over adds no bends of its own."""
    blocks = {}
    def sample(X, Z):
        out = np.full(X.shape, np.nan, np.float32)
        bx = np.floor(X / 1024).astype(int); bz = np.floor(Z / 1024).astype(int)
        for b in set(zip(bx.ravel().tolist(), bz.ravel().tolist())):
            if b not in blocks: blocks[b] = read1m(zone, e_org + b[0] * 1024, n_org - b[1] * 1024, 1025, 1025)
            m = (bx == b[0]) & (bz == b[1])
            out[m] = ndimage.map_coordinates(blocks[b], [Z[m] - b[1] * 1024, X[m] - b[0] * 1024], order=1, mode="nearest")
        return out
    k = np.arange(0, len(px), 2); x = px[k]; z = pz[k]
    tx = np.gradient(x); tz = np.gradient(z); ln = np.hypot(tx, tz) + 1e-9; nx = (-tz / ln)[:, None]; nz = (tx / ln)[:, None]
    offs = np.arange(-reach, reach + 1, 1.0); c = len(offs) // 2
    Xc = x[:, None] + nx * offs; Zc = z[:, None] + nz * offs
    H = sample(Xc, Zc)
    cross = np.abs(sample(Xc + nx * 1.2, Zc + nz * 1.2) - sample(Xc - nx * 1.2, Zc - nz * 1.2)) / 2.4
    bad = np.isnan(H).any(1) | np.isnan(cross).any(1)
    node = cross * 10 + np.abs(offs) * 0.03
    node[bad] = 1e6; node[bad, c] = 0; H = np.where(bad[:, None], 0, H)
    jump = (offs[:, None] - offs[None, :]) ** 2 * 0.5
    cost = node[0].copy(); back = np.zeros((len(x), len(offs)), np.int16)
    for i in range(1, len(x)):
        step = 0 if (bad[i] or bad[i - 1]) else ((H[i][:, None] - H[i - 1][None, :]) / 2.0) ** 2 * 20
        tot = cost[None, :] + jump + step
        back[i] = np.argmin(tot, 1); cost = node[i] + tot[np.arange(len(offs)), back[i]]
    j = int(np.argmin(cost)); sel = np.zeros(len(x), int)
    for i in range(len(x) - 1, -1, -1):
        sel[i] = j; j = back[i, j]
    off = ndimage.gaussian_filter1d(offs[sel], ease, mode="nearest")
    off[0] = 0                                    # the trailhead stays where the map puts it
    log("  line moved onto the roadbed: mean %.1f m, most %.1f m" % (np.abs(off).mean(), np.abs(off).max()))
    xs = x + nx[:, 0] * off; zs = z + nz[:, 0] * off
    return np.interp(np.arange(len(px)), k, xs), np.interp(np.arange(len(px)), k, zs)


def kerbs(rows, n):
    """Painted kerbs as one digit per metre: 1 on the left, 2 on the right, 3 both."""
    k = np.zeros(n, int)
    for a, b, sd in rows: k[int(a * n):int(b * n) + 1] |= 2 if sd > 0 else 1
    return k


def polar_meta(P, loc, at_ll):
    """What stands about in Antarctica (js/antarctica.js draws it), from map coordinates to the trail's own metres."""
    xz = lambda q: [round(v, 1) for v in loc(*q[:2])]
    return {"houses": [{**{k: v for k, v in b.items() if k != "p"}, "p": [xz(q) for q in b["p"]]} for b in P["houses"]],
            "tanks": [{**{k: v for k, v in b.items() if k != "p"}, "p": xz(b["p"])} for b in P["tanks"]],
            "things": [{**{k: v for k, v in b.items() if k not in ("p", "to")}, "p": xz(b["p"]), **({"to": xz(b["to"])} if b.get("to") else {})} for b in P["things"]],
            "flags": [[at_ll(a), at_ll(b)] for a, b in P["flags"]], "ridges": [at_ll(q) for q in P["ridges"]]}


def bake(tid):
    global DEM
    import trails
    T = trails.TRAILS[tid]; DEM = None
    paved = bool(T.get("paved"))
    if T.get("dem") in ("mml", "dunsfold"): DEM = T["dem"]
    elif T.get("dem") == "rema":
        import antarctica as DEM
        DEM.fetch()
    if not T.get("route") and not T.get("line"):
        log(tid, T["name"], ": no route yet (%s)" % T.get("note", "not located")); return None
    t_start = time.time()
    log("==", tid, T["name"])
    ll, length, named = ([tuple(p) for p in T["line"]], 1, 1) if T.get("line") else trails.route_for(tid)
    st = T.get("start")
    if st:
        a, b = ll[0], ll[-1]
        if st in ("low", "high"):
            ha, hb = [float(Terr(12, q[0] - 0.002, q[1] - 0.002, q[0] + 0.002, q[1] + 0.002).sample(np.array([q[0]]), np.array([q[1]]))[0]) for q in (a, b)]
            flip = (ha > hb) if st == "low" else (ha < hb)
        else:
            flip = {"east": a[0] < b[0], "west": a[0] > b[0], "north": a[1] < b[1], "south": a[1] > b[1]}[st]
        if flip: ll = ll[::-1]
    lon0, lat0 = ll[0]
    zone = int((lon0 + 180) // 6) + 1
    utm = (32700 if lat0 < 0 else 26900 if lon0 < -30 else 32600) + zone          # NAD83 in North America, WGS84 elsewhere (327xx south of the equator)
    tr = pyproj.Transformer.from_crs(4326, utm, always_xy=True)
    tr_inv = pyproj.Transformer.from_crs(utm, 4326, always_xy=True)
    E, N = tr.transform([p[0] for p in ll], [p[1] for p in ll])
    E = np.array(E); N = np.array(N)
    e_org = math.floor(E[0]) + 0.5; n_org = math.floor(N[0]) + 0.5
    px = E - e_org; pz = -(N - n_org)
    # resample every metre, smooth the corners of the mapped line a little
    seg = np.hypot(np.diff(px), np.diff(pz)); keep = np.r_[True, seg > 0.01]
    px, pz = px[keep], pz[keep]
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]
    L = float(s[-1]); n = int(L) + 1
    si = np.linspace(0, L, n)
    px = ndimage.gaussian_filter1d(np.interp(si, s, px), float(T.get("line_ease", 2.5)), mode="nearest")
    pz = ndimage.gaussian_filter1d(np.interp(si, s, pz), float(T.get("line_ease", 2.5)), mode="nearest")
    if T.get("nudge"): px, pz = nudge_line(px, pz, T["nudge"])
    if T.get("lidar", True) and T.get("snap", True):
        px, pz = snap_to_roadbed(px, pz, zone, e_org, n_org, ease=float(T.get("snap_ease", 2.0)))
        px = ndimage.gaussian_filter1d(px, 2.0, mode="nearest"); pz = ndimage.gaussian_filter1d(pz, 2.0, mode="nearest")
    # The jungle mud road (`jungle`, amazon.py): its own line across the road, land without the treetops, river, gullies and mud
    J = None
    if T.get("jungle"):
        import amazon
        J = amazon.Land(T, tr, e_org, n_org); px, pz = J.path(px, pz); px = ndimage.gaussian_filter1d(px, 5.0, mode="nearest"); pz = ndimage.gaussian_filter1d(pz, 5.0, mode="nearest")
    # smoothing shortens the line, so space it at exactly 1 m again: point k is then k metres along,
    # which the zone, ford and rock placement below rely on
    for _ in range(2):
        s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; L = float(s[-1])
        si = np.arange(0, int(L) + 1, dtype=np.float64)
        px = np.interp(si, s, px); pz = np.interp(si, s, pz)
    # Laguna Seca (`laguna`, laguna.py): a measured road, its line laid exactly and running on over its own start
    LS = None
    if T.get("laguna") or T.get("dunsfold"):      # (and the Top Gear test track, dunsfold.py)
        import laguna, dunsfold
        LS = (laguna if T.get("laguna") else dunsfold).Land(T, tr, e_org, n_org); px, pz = LS.px, LS.pz
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; L = float(s[-1])
    tree = cKDTree(np.c_[px, pz][:LS.M if LS else None])
    def at_ll(q): return int(tree.query([tr.transform(*q)[0] - e_org, -(tr.transform(*q)[1] - n_org)])[1])      # metres along the line of the point nearest a longitude, latitude
    if J: J.settle(px, pz)
    log("  route %.1f km, %d%% on named ways" % (L / 1000, 100 * named / max(length, 1)))
    tunnels = []
    for a_, b_ in T.get("tunnel", []):
        # where the map marks the road as covered, in metres along the lap; pieces that touch are one tunnel
        ka, kb = sorted(int(tree.query([tr.transform(*q)[0] - e_org, -(tr.transform(*q)[1] - n_org)])[1]) for q in (a_, b_))
        if tunnels and ka - tunnels[-1][1] < 12: tunnels[-1][1] = kb
        else: tunnels.append([ka, kb])
    # A public road over a mountain (`road`, the Transfăgărășan): no kerbs or start line, a steadier grade than a
    # circuit's, barriers only where the ground falls away, and tunnels that really go through the mountain.
    road = bool(T.get("road"))

    # --- which tiles
    near = set(); reach_ = T.get("corridor", CORRIDOR)
    for x, z in zip(px[::8], pz[::8]):
        for dx in (-reach_, 0, reach_):
            for dz in (-reach_, 0, reach_):
                near.add((int((x + dx) // NEAR), int((z + dz) // NEAR)))
    # keep only tiles truly within reach of the line
    def tile_dist(t):
        cx = (t[0] + 0.5) * NEAR; cz = (t[1] + 0.5) * NEAR
        return tree.query([cx, cz])[0]
    near = {t for t in near if tile_dist(t) < reach_ + NEAR * 0.71}
    def tile_first(t):
        # A road that doubles back up a mountainside passes the same square of ground several times: the square is
        # wanted from the first time, not from the leg that happens to run nearest its middle.
        if not road: return tree.query([(t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR])[1]
        k = tree.query_ball_point([(t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR], reach_ + NEAR * 0.71)
        return min(k) if k else tree.query([(t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR])[1]
    mid = set()
    for x, z in zip(px[::50], pz[::50]):
        for dx in (-MIDREACH, 0, MIDREACH):
            for dz in (-MIDREACH, 0, MIDREACH):
                mid.add((int((x + dx) // MID), int((z + dz) // MID)))
    mx0 = min(t[0] for t in mid); mx1 = max(t[0] for t in mid) + 1; mz0 = min(t[1] for t in mid); mz1 = max(t[1] for t in mid) + 1
    log("  %d near tiles, %d mid tiles" % (len(near), len(mid)))

    # --- mid source heights (8 m grid over the whole mid bbox)
    gw = (mx1 - mx0) * MID // MIDRES + 1; gh = (mz1 - mz0) * MID // MIDRES + 1
    gx = mx0 * MID + np.arange(gw) * MIDRES; gz = mz0 * MID + np.arange(gh) * MIDRES
    GX, GZ = np.meshgrid(gx, gz)
    glon, glat = tr_inv.transform(e_org + GX, n_org - GZ)
    tz = 14 if max(gw, gh) * MIDRES < 30000 else 13
    if own_ground(): midh = ndimage.gaussian_filter(DEM.heights(e_org + GX, n_org - GZ), 0.4)
    else: midh = Terr(tz, glon.min() - 0.002, glat.min() - 0.002, glon.max() + 0.002, glat.max() + 0.002).sample(glon, glat).astype(np.float32)
    midh = ndimage.gaussian_filter(midh, 0.6)
    if DEM == "mml": midh = read_mml(e_org + gx[0], n_org - gz[0], gw, gh, float(MIDRES))      # the survey covers the whole country: the far side of the lake is real too
    if J: midh = J.coarse(midh, gx, gz, MIDRES)
    street = bool(T.get("street")); town = None; pin_h = None
    if street:
        # A circuit through a town. The elevation tiles see roofs, cliffs and quay walls as one blur, so the ground is
        # built from what is known instead: the road's own heights (`pins`: share of the lap, metres above the sea),
        # carried out across the town by distance (each spot takes after the road nearest it), handing over to the
        # tiles 120 to 350 m out; and the sea wherever the mapped coastline says it is (coast.py).
        import coast
        from scipy.interpolate import PchipInterpolator
        pf = np.array([q[0] for q in T["pins"]]); ph = np.array([q[1] for q in T["pins"]])
        pin_h = PchipInterpolator(np.r_[pf[-1] - 1, pf, pf[0] + 1], np.r_[ph[-1], ph, ph[0]])(np.arange(len(px)) / len(px))
        pin_h = ndimage.gaussian_filter1d(pin_h, 6.0, mode="wrap")
        town = coast.Town(T["osm"], tr, e_org, n_org)
        dq, iq = cKDTree(np.c_[px[::4], pz[::4]]).query(np.c_[GX.ravel(), GZ.ravel()], k=12)
        wq = 1.0 / np.maximum(dq, 2.0) ** 3
        road = ((pin_h[::4][iq] * wq).sum(1) / wq.sum(1)).reshape(GX.shape)
        midh = (midh + (road - midh) * smooth(350, 120, dq[:, 0].reshape(GX.shape))).astype(np.float32)
        midh[town.sea_at(GX, GZ, midh < 0.6)] = SEA_BED
    # --- far: one square around everything
    reach = T.get("far", 14000)
    fx0 = mx0 * MID - reach; fz0 = mz0 * MID - reach
    fsize = max((mx1 - mx0) * MID, (mz1 - mz0) * MID) + 2 * reach
    fn = 257; fres = fsize / (fn - 1)
    FX, FZ = np.meshgrid(fx0 + np.arange(fn) * fres, fz0 + np.arange(fn) * fres)
    flon, flat = tr_inv.transform(e_org + FX, n_org - FZ)
    zf = int(np.clip(round(math.log2(40075000 * math.cos(math.radians(lat0)) / 256 / fres)), 7, 12))
    farh = DEM.heights(e_org + FX, n_org - FZ, False) if own_ground() else Terr(zf, flon.min() - 0.01, flat.min() - 0.01, flon.max() + 0.01, flat.max() + 0.01).sample(flon, flat)
    farh = np.maximum(farh, -50)
    if street: farh[farh < 0.6] = SEA_BED          # far out the tiles' own zero is the sea
    fbase = math.floor(float(farh.min()))
    midcov = np.zeros((mz1 - mz0, mx1 - mx0), bool)
    for (tx_, tz_) in mid: midcov[tz_ - mz0, tx_ - mx0] = True
    dm = ndimage.distance_transform_edt(np.pad(np.kron(midcov, np.ones((16, 16), bool)), 1))[1:-1, 1:-1] * (MID / 16)
    dmg = ndimage.zoom(dm.astype(np.float32), (gh / dm.shape[0], gw / dm.shape[1]), order=1)
    far_at_mid = ndimage.map_coordinates(farh.astype(np.float32), [(GZ - fz0) / fres, (GX - fx0) / fres], order=1, mode="nearest")
    wmid = smooth(60, 520, dmg)
    midh = (far_at_mid + (midh - far_at_mid) * wmid).astype(np.float32)
    if road and T.get("crags"):
        # The tiles are 30 m here and round every ridge off. Steep ground gets the ribs and gullies such mountains have:
        # ridged noise running down the fall line's scale, grown with the slope, none within 60 m of the road. A rule,
        # not surveyed shape.
        gz_, gx_ = np.gradient(ndimage.gaussian_filter(midh, 3.0), MIDRES); slope_ = np.hypot(gx_, gz_)
        def ridged(sc, seed): return 1 - np.abs(2 * fbm(GX, GZ, sc, seed, 3) - 1)
        rib = (ridged(300, 31) ** 2 - 0.4) * 1.0 + (ridged(110, 47) ** 2 - 0.4) * 0.5 + (ridged(42, 53) ** 2 - 0.4) * 0.22
        droad = tree.query(np.c_[GX.ravel(), GZ.ravel()])[0].reshape(GX.shape)
        midh = (midh + rib * float(T["crags"]) * smooth(0.25, 0.9, slope_) * smooth(60, 220, droad)).astype(np.float32)
    lakes = []
    for lk in T.get("lakes", []):
        # a mapped lake lies level: its surface is the middle height the tiles give inside its shore, its bed a little under
        from PIL import ImageDraw
        le, ln = tr.transform(*np.array(lk["p"]).T); lx, lz = np.asarray(le) - e_org, -(np.asarray(ln) - n_org)
        im = Image.new("L", (gw, gh), 0); ImageDraw.Draw(im).polygon([((x - gx[0]) / MIDRES, (z - gz[0]) / MIDRES) for x, z in zip(lx, lz)], fill=1)
        m_ = np.asarray(im, bool)
        if m_.sum() < 6: continue
        lev = float(np.median(midh[m_])) + 0.2; midh[m_] = lev - 1.6
        rim = ndimage.binary_dilation(m_, iterations=2) & ~m_; midh[rim] = np.maximum(midh[rim], lev + 0.25)
        lakes.append({"name": lk.get("name"), "y": round(lev, 2), "p": [[round(float(x), 1), round(float(z), 1)] for x, z in zip(lx, lz)]})
    def mid_bilinear(X, Z):
        return ndimage.map_coordinates(midh, [(Z - gz[0]) / MIDRES, (X - gx[0]) / MIDRES], order=1, mode="nearest")
    # distance (m) inside the near coverage, for blending lidar into the coarse surface
    cov = np.zeros(((mz1 - mz0) * MID // NEAR, (mx1 - mx0) * MID // NEAR), bool)
    for (tx, tzz) in near:
        r = tzz - mz0 * MID // NEAR; c = tx - mx0 * MID // NEAR
        if 0 <= r < cov.shape[0] and 0 <= c < cov.shape[1]: cov[r, c] = True
    covf = np.kron(cov, np.ones((8, 8), bool))                       # 16 m cells
    dist_in = ndimage.distance_transform_edt(np.pad(covf, 1))[1:-1, 1:-1] * (NEAR / 8)
    # A named waterfall (`falls`): the 30 m survey makes a cliff into a slope, so where the stream passes the mapped
    # spot the drop over 80 m of stream is gathered into one rock step (a rule): the ground above is raised to the lip,
    # the ground below cut down to the foot, over a width of some 50 m. Never within 14 m of the road's edge.
    falls = []
    for f_ in T.get("falls", []) if T.get("streams") else []:
        fx, fz = tr.transform(*f_["p"]); fx, fz = fx - e_org, -(fz - n_org); best = None
        for st in T["streams"]:
            se, sn = tr.transform(*np.array(st["p"]).T); q = np.c_[np.asarray(se) - e_org, -(np.asarray(sn) - n_org)]
            cs = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; m_ = np.arange(0, cs[-1], 2.0)
            if len(m_) < 8: continue
            sx = np.interp(m_, cs, q[:, 0]); sz = np.interp(m_, cs, q[:, 1]); dd = np.hypot(sx - fx, sz - fz); j = int(dd.argmin())
            if best is None or dd[j] < best[0]: best = (dd[j], sx, sz, j)
        if best is None or best[0] > 80: continue
        _, sx, sz, j = best; sy = mid_bilinear(sx, sz); up = 1 if sy[min(len(sx) - 1, j + 5)] > sy[max(0, j - 5)] else -1      # which way along the line is upstream
        while 0 < j < len(sx) - 1 and tree.query([sx[j], sz[j]])[0] < T.get("width", 9) / 2 + 55: j += up                   # stand it clear of the road
        a_, b_ = max(0, j - 6), min(len(sx) - 1, j + 6); ux, uz = (sx[b_] - sx[a_]) * -up, (sz[b_] - sz[a_]) * -up; ul = math.hypot(ux, uz) or 1; ux /= ul; uz /= ul
        C = float(mid_bilinear(np.array([sx[j] - 40 * ux]), np.array([sz[j] - 40 * uz]))[0] - mid_bilinear(np.array([sx[j] + 40 * ux]), np.array([sz[j] + 40 * uz]))[0])
        if C > 8: falls.append((float(sx[j]), float(sz[j]), ux, uz, C, f_["name"])); log("  fall: %s, a step of %.0f m" % (f_["name"], C))
    def fall_shift(X, Z):
        out = 0
        for cx_, cz_, ux, uz, C, _ in falls:
            if X.max() < cx_ - 75 or X.min() > cx_ + 75 or Z.max() < cz_ - 75 or Z.min() > cz_ + 75: continue
            a = (X - cx_) * ux + (Z - cz_) * uz; l = np.abs((X - cx_) * -uz + (Z - cz_) * ux)
            sh = np.where(a < 0, (a + 40) / 80, np.where(a > 3, -(40 - a) / 80, 0.5 - a / 3 * 0.9625)) * C * (np.abs(a) <= 40)
            dq = tree.query(np.c_[X.ravel(), Z.ravel()])[0].reshape(X.shape)
            out = out + sh * smooth(40, 12, l) * smooth(T.get("width", 9) / 2 + 14, T.get("width", 9) / 2 + 30, dq)
        return out
    def edge_dist(X, Z):
        return ndimage.map_coordinates(dist_in.astype(np.float32), [(Z - mz0 * MID) / (NEAR / 8) - 0.5, (X - mx0 * MID) / (NEAR / 8) - 0.5], order=1, mode="constant") - NEAR / 16

    # --- colour + vegetation
    cx0, cz0, cx1, cz1 = mx0 * MID, mz0 * MID, mx1 * MID, mz1 * MID
    cres = 10
    while (cx1 - cx0) / cres > 2048 or (cz1 - cz0) / cres > 2048: cres *= 2
    CX, CZ = np.meshgrid(cx0 + (np.arange((cx1 - cx0) // cres) + 0.5) * cres, cz0 + (np.arange((cz1 - cz0) // cres) + 0.5) * cres)
    s2 = (DEM.picture(e_org + CX, n_org - CZ)[0], np.zeros(CX.shape, np.float32)) if own_ground() else s2_read(lat0, lon0, tr_inv, cx0, cz0, cx1, cz1, e_org, n_org, cres)
    biome = trails.biome(T)
    if s2: rgb, ndvi = s2
    snow_map = None
    if s2 and road and T.get("summer"):
        # The clear satellite pass is late August, brown and deep in shadow. Graded to high summer: growth goes meadow
        # green, bare ground goes rock grey, shadows are lifted, and above 1,950 m the north-facing hollows keep old snow
        # (placed by rule). The game tints the ground with this picture, near and far, so both get the same look.
        ch, cw = ndvi.shape; CX, CZ = np.meshgrid(cx0 + (np.arange(cw) + 0.5) * cres, cz0 + (np.arange(ch) + 0.5) * cres)
        ce = ndimage.map_coordinates(midh, [(CZ - gz[0]) / MIDRES, (CX - gx[0]) / MIDRES], order=1, mode="nearest")
        f = rgb.astype(np.float32) / 255; lum = f.mean(2, keepdims=True); lum = np.clip(lum * 2.2, 0, 1) ** 0.8
        # how green the picture itself is (this pass's near-infrared reads full everywhere, so NDVI says nothing here);
        # it also stands in for NDVI below, where the ground's kind and the tree cover are worked out
        exg = ndimage.gaussian_filter((2 * f[..., 1] - f[..., 0] - f[..., 2]) / (f.sum(2) + 0.02), 0.7)
        ndvi = (0.1 + 0.8 * smooth(0.07, 0.25, exg)).astype(np.float32)
        sz_, sx_ = np.gradient(ce, cres); steep = smooth(0.6, 0.95, np.hypot(sx_, sz_))      # faces too steep to hold turf are bare crag
        grow = (smooth(0.075, 0.18, exg) * (1 - steep * 0.85))[..., None]; bare = 1 - grow
        crag = (0.62 + 0.62 * fbm(CX, CZ, 38, 13, 4) - 0.22 * steep)[..., None]             # rock is streaked light and dark
        woods = (smooth(0.2, 0.3, exg) * smooth(T["treeline"][1], T["treeline"][0], ce))[..., None] if T.get("treeline") else 0
        g_ = np.array([0.27, 0.44, 0.15]) * (0.3 + lum * 1.35) * (0.86 + 0.3 * fbm(CX, CZ, 60, 29, 3))[..., None]; w_ = np.array([0.20, 0.36, 0.17]) * (0.3 + lum * 1.3); r_ = np.array([0.56, 0.55, 0.53]) * np.minimum(0.3 + lum * 1.3, 1.12) * crag
        o_ = f * 2.0; o_ = o_ + (g_ - o_) * grow * 0.7; o_ = o_ + (r_ - o_) * bare * 0.93; o_ = o_ + (w_ - o_) * woods * 0.6
        for cx_, cz_, ux, uz, C_, _ in falls:      # the step is bare wet rock
            a = (CX - cx_) * ux + (CZ - cz_) * uz; l = np.abs((CX - cx_) * -uz + (CZ - cz_) * ux)
            o_ = o_ + (r_ * 0.62 - o_) * (smooth(-14, -4, a) * smooth(22, 8, a) * smooth(34, 18, l))[..., None]
        ez, ex = np.gradient(ndimage.gaussian_filter(ce, 2.0), cres); hollow_ = ce - ndimage.gaussian_filter(ce, 9.0)
        north = smooth(0.05, 0.5, ez)                      # z runs south: ground that rises to the south faces north
        snow = smooth(1950, 2150, ce) * smooth(0.52, 0.66, fbm(CX, CZ, 140, 71, 4) * 0.55 + north * 0.3 + smooth(2.0, -6.0, hollow_) * 0.35) * smooth(1.1, 0.5, np.hypot(ex, ez))
        o_ = o_ + (np.array([0.96, 0.97, 1.0]) - o_) * snow[..., None] * 0.92; snow_map = snow.astype(np.float32)
        rgb = np.clip(o_ * 255, 0, 255).astype(np.uint8)
    elif s2 and T.get("picture"):
        # The ground is to take its colour straight from the satellite picture (`picture`: how much of it, 0 to 1; Pikes
        # Peak, where the pink granite above the tree line and the dark woods below it are the look of the place). The
        # pass is dark in the woods, so it is lifted first: shadows opened, highlights held.
        f = rgb.astype(np.float32) / 255; rgb = np.clip((1 - np.exp(-2.2 * f ** 0.85)) * 255, 0, 255).astype(np.uint8)
    elif not s2:      # no picture: the biome's usual growth everywhere
        rgb = None; ndvi = np.full(((cz1 - cz0) // cres, (cx1 - cx0) // cres), biome["ndvi"], np.float32)
    def ndvi_at(X, Z):
        return ndimage.map_coordinates(ndvi, [(Z - cz0) / cres - 0.5, (X - cx0) / cres - 0.5], order=1, mode="nearest")

    # --- terrain zones along the trail
    # The ground is the surveyed ground. On top of it the trail gets the terrain types its Mud, Steel, and Glory
    # card lists (rock, sand, mud, water, snow), each put where that kind of ground would be: snow on the highest
    # ground, fords and mud in the hollows, sand on the flats, rock gardens on the climbs. No stages.
    stages = T["stages"] if T.get("obstacles", True) else []; ns = len(stages)
    rng = np.random.default_rng(int(hashlib.md5(tid.encode()).hexdigest()[:8], 16))
    diff = T["difficulty"]
    prof = mid_bilinear(px, pz)
    prof_s = ndimage.gaussian_filter1d(prof, 12)
    grade = np.abs(np.gradient(prof_s))
    hollow = prof_s - ndimage.gaussian_filter1d(prof, 120)          # below the ground around it: negative
    zones = []          # (kind, s0, s1, seed)
    stage_info = []
    lead = min(60.0, L * 0.04)
    share = {k: sum(1 for st in stages if st["terrain"] == k) / ns for k in "WNMSR"} if ns else {}
    if ns:
        # a little of the other kinds too, where the country would have them
        bid = biome["id"]
        fits = {"R": True, "S": bid in ("slickrock", "desert", "pine", "sierra"), "M": bid not in ("slickrock", "desert"),
                "W": bid not in ("slickrock", "desert"), "N": bid in ("alpine", "sierra") and float(prof_s.max()) > 2600}
        for k in "WNMSR":
            if not share[k] and fits[k]: share[k] = 0.12
    n_s = len(prof_s)
    def clear(c, ln, pad=12): return not any(c - ln / 2 < z[2] + pad and c + ln / 2 > z[1] - pad for z in zones)
    def place(kind, want, length, ok, cap=None):
        got = 0; tries = 0
        cand = np.flatnonzero(ok[int(lead) + 10:int(L - lead) - 10]) + int(lead) + 10
        while got < want and tries < 400 and len(cand):
            tries += 1
            ln = float(length()); c = int(rng.choice(cand))
            if c - ln / 2 < lead or c + ln / 2 > L - lead or not clear(c, ln): continue
            if cap is not None and grade[max(int(c - ln / 2), 0):int(c + ln / 2) + 1].max() > cap: continue
            zones.append((kind, c - ln / 2, c + ln / 2, int(rng.integers(1 << 30)))); got += ln
    # the named obstacles first: about one a mile, each a real test. Ordinary zones fill in between them, lighter.
    import obstacles as OB
    obst, feats, ob_rocks, ob_zones = OB.plan(tid, L, diff, biome, share, px, pz, grade, hollow, rng, [dict(q, s=at_ll(q["at"])) for q in T.get("plan", [])]) if ns else ([], [], [], [])
    if J: obst, feats, ob_rocks, ob_zones = J.plan(px, pz)
    zones += ob_zones
    for o in obst:
        if not any(z[1] < o["s1"] and z[2] > o["s0"] for z in ob_zones): zones.append(("O", o["s0"], o["s1"], 0))      # keeps other zones off it
    polar = biome["id"] == "polar"
    if polar:
        # Snow or bare volcanic ground along the line is what the satellite saw, not a zone. Drifts go on the snow,
        # rock gardens on the bare ground.
        on_snow = DEM.picture(e_org + px, n_org - pz)[1] > 0.5
        share = {"N": 0.0, "R": 0.0}
        place("N", L * 0.13, lambda: rng.uniform(60, 170), ndimage.binary_erosion(on_snow, np.ones(121, bool)), 0.12)
        place("R", L * 0.035, lambda: rng.uniform(25, 60), ndimage.binary_erosion(~on_snow, np.ones(61, bool)) & (np.arange(n_s) > T.get("rough_from", 0)))
    if share.get("W"):
        # fords: the level low spots, well apart
        nford = int(np.clip(round(L * share["W"] / 500), 1, 8))
        ia, ib = int(lead) + 30, int(L - lead) - 30
        chosen = []
        for c in np.argsort(grade[ia:ib] * 400 + hollow[ia:ib] * 0.05)[::7]:
            c = int(c) + ia
            if all(abs(c - o) > 150 for o in chosen) and clear(c, 44): chosen.append(c)
            if len(chosen) >= nford: break
        for c in chosen:
            half = float(rng.uniform(9, 14) + diff * 0.6)
            zones.append(("W", c - half, c + half, int(rng.integers(1 << 30))))
    if share.get("N"):
        # snow lies on the highest ground of the trail
        top = prof_s >= np.percentile(prof_s, 100 - min(70, 55 * share["N"] + 15))
        place("N", L * share["N"] * 0.40, lambda: rng.uniform(50, 160), top, 0.14)
    if share.get("M"):
        # mud collects where the ground is level and lower than what is around it
        place("M", L * share["M"] * 0.28, lambda: rng.uniform(22, 60), (hollow < 0) & (grade < np.percentile(grade, 45)), 0.08)
    if share.get("S"):
        place("S", L * share["S"] * 0.40, lambda: rng.uniform(45, 140), grade < np.percentile(grade, 55), 0.13)
    if share.get("R"):
        # rock gardens on the climbs and the rougher pitches
        place("R", L * share["R"] * 0.16, lambda: rng.uniform(25, 70), grade >= np.percentile(grade, 40))
    zones.sort(key=lambda z: z[1])

    # rocks and ledges for the rock gardens (placed in trail coordinates: s along, d across)
    rocks = list(ob_rocks)      # x, z, radius, height
    for kind, a, b, seed in zones:
        if kind != "R": continue
        r2 = np.random.default_rng(seed)
        # a rock garden: plenty of small stones, fewer wheel-lifting rocks, and boulders beside the line.
        # What lies in the wheel tracks stays low enough for a stock rig to straddle or climb.
        low = 0.12 + 0.016 * diff
        for i in range(int((b - a) * (0.8 + 0.05 * diff) * (0.6 if biome["slickrock"] else 1.0))):
            ss = r2.uniform(a, b); dd = r2.normal(0, 2.6); kind_ = r2.random()
            i0 = int(np.clip(ss, 0, len(px) - 2)); tx_, tz_ = px[i0 + 1] - px[i0], pz[i0 + 1] - pz[i0]
            ln = math.hypot(tx_, tz_) or 1
            edge = min(1.0, (ss - a) / 6, (b - ss) / 6)                       # the garden builds up and tails off
            if kind_ < 0.6: rad = r2.uniform(0.18, 0.38); hgt = rad * r2.uniform(0.5, 0.8)
            elif kind_ < 0.92 or abs(dd) < 2.4: rad = r2.uniform(0.38, 0.75); hgt = rad * r2.uniform(0.4, 0.7) * (0.6 + 0.04 * diff)
            else: rad = r2.uniform(0.8, 1.5); hgt = rad * r2.uniform(0.55, 0.9)
            if abs(dd) < 2.4: hgt = min(hgt, low + (0.10 + 0.012 * diff) * r2.random() ** 2)
            hgt *= max(edge, 0.3)
            rocks.append((px[i0] - tz_ / ln * dd, pz[i0] + tx_ / ln * dd, rad, hgt))

    if road and T.get("boulders"):
        # A mountain road: boulders and outcrops beside it, thick on bare rock and scree, a few in the high meadows and
        # the woods, none within 4.5 m of the road's edge (any leg of it), under cover, on a bridge or by a building.
        r2 = np.random.default_rng(4242); n_ = int(T["boulders"]); hw_ = T.get("width", 9) / 2
        i0 = r2.integers(1, len(px) - 1, n_); sd_ = r2.choice([-1, 1], n_); dd = hw_ + 5 + 85 * r2.random(n_) ** 1.6
        tx_ = px[i0 + 1] - px[i0 - 1]; tz_ = pz[i0 + 1] - pz[i0 - 1]; ln = np.hypot(tx_, tz_) + 1e-9
        bx_ = px[i0] - tz_ / ln * dd * sd_; bz_ = pz[i0] + tx_ / ln * dd * sd_
        dq, iq = tree.query(np.c_[bx_, bz_]); nd_ = ndvi_at(bx_, bz_); el_ = mid_bilinear(bx_, bz_)
        up_ = smooth(T["treeline"][0], T["treeline"][1], el_) if T.get("treeline") else np.ones(n_)
        keep = (dq > hw_ + 4.5) & (r2.random(n_) < np.where(nd_ <= 0.3, 0.95, 0.07 + 0.2 * up_))
        cover_ = np.zeros(len(px), bool)
        for ka, kb in tunnels: cover_[max(0, ka - 6):kb + 7] = True
        for a_, b_ in T.get("bridge", []):
            ka, kb = sorted(int(tree.query([tr.transform(*q)[0] - e_org, -(tr.transform(*q)[1] - n_org)])[1]) for q in (a_, b_)); cover_[max(0, ka - 8):kb + 9] = True
        keep &= ~cover_[iq] & ~cover_[i0]
        hp_ = [q for b_ in T.get("houses", []) for q in b_["p"]]
        if hp_:
            he, hn = tr.transform(*np.array(hp_).T); keep &= cKDTree(np.c_[np.asarray(he) - e_org, -(np.asarray(hn) - n_org)]).query(np.c_[bx_, bz_])[0] > 14
        for lk in lakes:
            q = np.array(lk["p"]); keep &= ~((bx_ > q[:, 0].min() - 6) & (bx_ < q[:, 0].max() + 6) & (bz_ > q[:, 1].min() - 6) & (bz_ < q[:, 1].max() + 6) & (el_ < lk["y"] + 1.0))
        kind_ = r2.random(n_); rad = np.where(kind_ < 0.68, r2.uniform(0.35, 0.9, n_), np.where(kind_ < 0.95, r2.uniform(0.9, 1.9, n_), r2.uniform(2.0, 3.8, n_))); hgt = rad * r2.uniform(0.5, 0.9, n_)
        for j in np.flatnonzero(keep): rocks.append((float(bx_[j]), float(bz_[j]), float(rad[j]), float(hgt[j])))
        log("  boulders: %d beside the road" % keep.sum())
    waters = []
    ford = {}
    for kind, a, b, seed in zones:
        if kind != "W": continue
        c = (a + b) / 2; ic = int(c); half = (b - a) / 2
        depth = float(np.clip(0.34 + 0.03 * diff, 0.4, 0.62))
        ford[(a, b)] = {"c": c, "half": half, "depth": depth, "seed": seed, "x": float(px[ic]), "z": float(pz[ic])}

    # --- near tiles
    order = sorted(near, key=tile_first)
    have_lidar = 0; total_pts = 0
    near_h = {}; near_s = {}
    # read lidar in 1024 m blocks
    blocks = {}
    def lidar(tx, tzz):
        bx, bz = (tx * NEAR) // 1024, (tzz * NEAR) // 1024
        if (bx, bz) not in blocks:
            a = read1m(zone, e_org + bx * 1024, n_org - bz * 1024, 1025, 1025) if T.get("lidar", True) else np.full((1025, 1025), np.nan, np.float32)
            ok = ~np.isnan(a)
            # how far inside valid lidar each sample is: lidar fades into the synthetic surface over 24 m
            wv = smooth(0, 24, ndimage.distance_transform_edt(ok)) if not ok.all() else np.ones(a.shape, np.float32)
            blocks[(bx, bz)] = (np.nan_to_num(a, nan=0.0), wv.astype(np.float32))
            # pixel centre (i,j) of the block is local x = bx*1024 + i, z = bz*1024 + j
        a, wv = blocks[(bx, bz)]
        i0 = tx * NEAR - bx * 1024; j0 = tzz * NEAR - bz * 1024
        return a[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1], wv[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]
    def raw(tx, tzz):
        xs = tx * NEAR + np.arange(NEAR + 1); zs = tzz * NEAR + np.arange(NEAR + 1)
        X, Z = np.meshgrid(xs.astype(np.float64), zs.astype(np.float64))
        base = mid_bilinear(X, Z)
        lid, wv = lidar(tx, tzz)
        # without lidar: the coarse surface plus believable small-scale relief
        rough = biome["rough"] * (0.1 if street else 1)          # a town is paved: no hummocks
        synth = base + (fbm(X, Z, 23, 5) - 0.5) * 1.6 * rough + (fbm(X, Z, 5, 9) - 0.5) * 0.35 * rough
        fine = synth + (lid - synth) * wv
        w = smooth(0, 28, edge_dist(X, Z))
        return X, Z, base + (fine - base) * w, wv
    # The mapped line is a few metres off the real wheel tracks in places, which can put it on a
    # sidehill nobody drives. Bench the trail: keep the real rise and fall along the line, but hold
    # the ground across the tread to a slope a rig can sit on, and ease the worst pitches.
    near_set = set(near); raws = {}
    hc = np.zeros(len(px))
    for k in range(len(px)):
        t = (int(math.floor(px[k] / NEAR)), int(math.floor(pz[k] / NEAR)))
        if t not in near_set: hc[k] = float(mid_bilinear(np.array([[px[k]]]), np.array([[pz[k]]]))[0, 0]); continue
        if t not in raws: raws[t] = raw(*t)[2].astype(np.float32)
        fx, fz = px[k] - t[0] * NEAR, pz[k] - t[1] * NEAR
        hc[k] = float(ndimage.map_coordinates(raws[t], [[fz], [fx]], order=1, mode="nearest")[0])
    raws.clear()
    hc = ndimage.gaussian_filter1d(hc, 1.5, mode="nearest")
    if paved:
        # a road: its rise and fall is the coarse ground's along the line, with the noise taken out. A lap meets itself.
        hc_survey = hc.copy()
        hc = np.asarray(mid_bilinear(px, pz), np.float64); nat_line = hc.copy()
        if T.get("survey"):
            # a road the 1 m lidar survey covers (`survey`, Pikes Peak): the survey already holds the road, its cuts and
            # its fills, so the road's rise and fall is the survey's own along the line, only smoothed enough to drive fast
            hc = ndimage.gaussian_filter1d(hc_survey, float(T.get("survey_ease", 5.0)), mode="nearest"); nat_line = hc.copy()
        elif road:
            # the tiles see the mountain over a tunnel, not the road in it: run the road straight between its mouths.
            # Then a long easing, because 30 m tiles on a mountainside put a hand-drawn line up and down the slope.
            for ka, kb in tunnels:
                a_, b_ = max(ka - 30, 0), min(kb + 30, len(hc) - 1); hc[a_:b_ + 1] = np.linspace(hc[a_], hc[b_], b_ - a_ + 1)
            if T.get("pass"):
                # a road over a pass climbs all the way to its top and falls all the way down: the nearest such profile
                # to what the tiles say (they read the leg above or below where the road doubles back), then eased
                def rising(v):
                    val = []; cnt = []
                    for x in v:
                        val.append(float(x)); cnt.append(1)
                        while len(val) > 1 and val[-2] > val[-1]:
                            c2 = cnt[-2] + cnt[-1]; val[-2] = (val[-2] * cnt[-2] + val[-1] * cnt[-1]) / c2; cnt[-2] = c2; val.pop(); cnt.pop()
                    return np.repeat(val, cnt)
                top = int(np.argmax(ndimage.gaussian_filter1d(hc, 150.0, mode="nearest")))
                hc = np.r_[rising(hc[:top]), rising(hc[top:][::-1])[::-1]]
            hc = ndimage.gaussian_filter1d(hc, float(T.get("ease", 40)), mode="nearest")
            gm_ = math.tan(math.radians(T.get("max_grade", 29)))
            for _ in range(40):
                over = np.abs(np.gradient(hc)) > gm_
                if not over.any(): break
                wide = ndimage.gaussian_filter1d(ndimage.binary_dilation(over, np.ones(161, bool)).astype(float), 30.0, mode="nearest")
                hc = hc + (ndimage.gaussian_filter1d(hc, 70.0, mode="nearest") - hc) * wide
        else: hc = ndimage.gaussian_filter1d(hc, 14.0, mode="wrap" if math.hypot(px[0] - px[-1], pz[0] - pz[-1]) < 5 else "nearest")
        if T.get("flat"): hc[:] = float(hc.mean())            # a drag strip is dead level
        if street: hc = pin_h.copy()
        if LS: hc = LS.y.copy()
    if J: hc = J.profile(hc)
    ds = np.maximum(np.diff(s), 0.05); gmax = math.tan(math.radians(T.get("max_grade", 29)))
    for _ in range(60):
        g = np.diff(hc) / ds; over = np.abs(g) > gmax
        if not over.any(): break
        # pull both ends of an over-steep step toward each other, then relax
        adj = (np.abs(g) - gmax) * np.sign(g) * ds * 0.5 * over
        hc[:-1] += adj * 0.5; hc[1:] -= adj * 0.5
        hc = ndimage.gaussian_filter1d(hc, 1.0, mode="nearest")
    hgrad = np.gradient(hc, s)
    bore = np.zeros(len(px), bool); bores = []; rails = None; span = np.zeros(len(px), bool); spans = []; stream_tree = None
    if road:
        # A tunnel with more than 7 m of mountain over it is bored: the ground keeps its own shape there and the road runs
        # in a slot wide enough that the lining hides its sides even where the ground is drawn coarsely, which js/track.js roofs over with the mountain's surface (`bores`).
        # A covered stretch with less over it (a snow shed) stays an open cutting with the lining standing in it.
        for ka, kb in tunnels:
            deep = np.flatnonzero(nat_line[ka:kb + 1] - hc[ka:kb + 1] > 7.0)
            if len(deep) and deep[-1] - deep[0] > 30: bore[ka + deep[0]:ka + deep[-1] + 1] = True; bores.append([int(ka + deep[0]), int(ka + deep[-1])])
        # barriers: on the side where the land, 12 m out from the road's edge, lies more than 2 m below it; both sides under cover
        tx_ = np.gradient(px); tz_ = np.gradient(pz); tl_ = np.hypot(tx_, tz_) + 1e-9; tx_ /= tl_; tz_ /= tl_
        rails = np.zeros(len(px), int)
        for bit, sd_ in ((1, -1), (2, 1)):
            o_ = sd_ * (T.get("width", 9) / 2 + 12); drop = mid_bilinear(px - tz_ * o_, pz + tx_ * o_) < hc - 2.0
            drop = ndimage.binary_opening(ndimage.binary_closing(drop, np.ones(41, bool)), np.ones(25, bool))
            rails |= bit * drop
        if T.get("rails") == "bends":
            # a hill climb road has next to no barriers: only round the outside of its sharper bends (under 70 m radius),
            # and only where the land falls away there. A rule, not the real guard rails.
            hd0 = np.unwrap(np.arctan2(tz_, tx_)); kap = ndimage.gaussian_filter1d(np.gradient(ndimage.gaussian_filter1d(hd0, 3.0)), 4.0)
            out_l = ndimage.binary_dilation(kap > 1 / 70, np.ones(31, bool)); out_r = ndimage.binary_dilation(kap < -1 / 70, np.ones(31, bool))
            # the tightest bends (under 38 m) get one whether or not there is a drop: that is where the hay bales go
            tight_l = ndimage.binary_dilation(kap > 1 / 38, np.ones(15, bool)); tight_r = ndimage.binary_dilation(kap < -1 / 38, np.ones(15, bool))
            rails = ((((rails & 1) > 0) & out_l) | tight_l) * 1 + ((((rails & 2) > 0) & out_r) | tight_r) * 2
        elif T.get("rails") == "none": rails[:] = 0          # a gravel road through the woods has none
        for ka, kb in tunnels: rails[ka:kb + 1] = 3
        # a mapped bridge: the bank under it stands as a wall (js/track.js faces it with stone arches), a parapet on both sides
        for a_, b_ in T.get("bridge", []):
            ka, kb = sorted(int(tree.query([tr.transform(*q)[0] - e_org, -(tr.transform(*q)[1] - n_org)])[1]) for q in (a_, b_))
            ka = max(0, ka - 2); kb = min(len(px) - 1, kb + 2)
            if kb - ka < 8 or bore[ka:kb + 1].any() or any(ka <= t1 and kb >= t0 for t0, t1 in tunnels): continue
            if spans and ka - spans[-1][1] < 6: spans[-1][1] = kb
            else: spans.append([ka, kb])
        for ka, kb in spans: span[ka:kb + 1] = True; rails[ka:kb + 1] = 3
    def natural(X, Z):
        # the ground as it would be with no road on it (the same figures raw() gives where there is no lidar)
        base = mid_bilinear(X, Z); rough = biome["rough"]
        synth = base + (fbm(X, Z, 23, 5) - 0.5) * 1.6 * rough + (fbm(X, Z, 5, 9) - 0.5) * 0.35 * rough
        return base + (synth - base) * smooth(0, 28, edge_dist(X, Z)) + (fall_shift(X, Z) if falls else 0)
    nat_tiles = {}
    # Under a mapped bridge there is a gully the 30 m survey cannot see. Where the land is not already well below the
    # deck it is cut down to 6 m under it, deepest mid-span, fading out 45 m either side of the road (a rule, not a survey).
    # A "bridge" where the land stands above the road is left as plain road.
    gully = np.zeros(len(px), np.float32)
    if spans:
        hw_ = T.get("width", 9) / 2; kept = []
        for ka, kb in spans:
            ii = np.arange(ka, kb + 1); lo = np.minimum(*[natural((px[ii] - tz_[ii] * o)[None], (pz[ii] + tx_[ii] * o)[None])[0] for o in (-(hw_ + 3.2), hw_ + 3.2)])
            drop = hc[ii] - lo
            if np.median(drop) < -0.5: span[ka:kb + 1] = False; continue
            gully[ii] = np.clip(6.0 - drop, 0, 6) * np.sin(np.pi * (ii - ka + 0.5) / len(ii)) ** 0.6; kept.append([ka, kb])
        spans = kept
    def gully_at(i_, d_): return gully[i_] * smooth(45, 6, d_) * smooth(hw_ + 1.7, hw_ + 3.0, d_) if spans else 0
    # a road whose width changes round the lap (`widths`), and a pit lane beside it (`pit`): its own line and heights,
    # easing from the lap's height where it leaves to the lap's height where it comes back
    half = np.full(len(px), T.get("width", 9) / 2)
    if LS: half = LS.hw
    if T.get("widths"): half = np.interp(np.arange(len(px)) / len(px), *np.array(T["widths"]).T, period=1) / 2
    pit = None
    if LS and "pit" in LS.D:
        q = np.array(LS.xz(LS.D["pit"]["p"])); qs = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; qi = np.arange(0, qs[-1], 1.0)
        qx, qz = [ndimage.gaussian_filter1d(np.interp(qi, qs, v), 2.0, mode="nearest") for v in q.T]; i0, i1 = [int(tree.query([qx[j], qz[j]])[1]) for j in (0, -1)]
        pit = {"x": qx, "z": qz, "y": np.interp(qi, qs, LS.D["pit"]["y"]), "half": 5.0, "s0": i0, "s1": i1, "line": int(np.hypot(qx - px[LS.start], qz - pz[LS.start]).argmin())}
    elif T.get("pit"):
        pe, pn = tr.transform(*np.array(T["pit"]["line"]).T); qx, qz = np.asarray(pe) - e_org, -(np.asarray(pn) - n_org)
        qs = np.r_[0, np.cumsum(np.hypot(np.diff(qx), np.diff(qz)))]; qi = np.arange(0, qs[-1], 1.0)
        qx, qz = [ndimage.gaussian_filter1d(np.interp(qi, qs, v), 3.0, mode="nearest") for v in (qx, qz)]
        d0, i0 = tree.query([qx[0], qz[0]]); d1, i1 = tree.query([qx[-1], qz[-1]]); u = qi / qi[-1]
        ph_ = hc[i0] + (hc[i1] - hc[i0]) * u
        # near each end the lane is still part of the lap's own slope
        dl, il = tree.query(np.c_[qx, qz]); ph_ = ph_ + (hc[il] - ph_) * smooth(11, 6, dl); ph_ = ndimage.gaussian_filter1d(ph_, 6.0, mode="nearest")
        pit = {"x": qx, "z": qz, "y": ph_, "half": T["pit"]["half"], "tree": cKDTree(np.c_[qx, qz]), "s0": int(i0), "s1": int(i1)}
        # how far along the lane the lap's start line, carried across, meets it
        tx0, tz0 = px[3] - px[0], pz[3] - pz[0]; pit["line"] = int(np.argmin(np.abs((qx - px[0]) * tx0 + (qz - pz[0]) * tz0) + 1e3 * (np.arange(len(qx)) < len(qx) // 2)))
    # hairpins get a wider level bench, so there is room to swing a long rig round (or make a three-point turn)
    hd_ = np.unwrap(np.arctan2(np.gradient(pz), np.gradient(px)))
    kappa = ndimage.maximum_filter1d(np.abs(np.gradient(ndimage.gaussian_filter1d(hd_, 2.0), s)), 9)
    flatw = 0.9 + 3.4 * smooth(0.05, 0.13, ndimage.gaussian_filter1d(kappa, 3.0))
    cross = math.tan(math.radians(T.get("max_cross", 11)))
    for ti, (tx, tzz) in enumerate(order):
        X, Z, h, wv = raw(tx, tzz)
        if falls: h = h + fall_shift(X, Z)
        total_pts += wv.size; have_lidar += float(wv.sum())
        ok = wv > 0.5
        base = mid_bilinear(X, Z)
        d, i = tree.query(np.c_[X.ravel(), Z.ravel()])
        d = d.reshape(X.shape); sp = s[i].reshape(X.shape)
        # signed side of the trail
        i2 = np.clip(i, 0, len(px) - 2)
        txv = (px[i2 + 1] - px[i2]).reshape(X.shape); tzv = (pz[i2 + 1] - pz[i2]).reshape(X.shape)
        side = np.sign(txv * (Z - pz[i2].reshape(X.shape)) - tzv * (X - px[i2].reshape(X.shape)))
        sd = d * side
        tl = np.maximum(np.hypot(txv, tzv), 1e-6)
        along = ((X - px[i2].reshape(X.shape)) * txv + (Z - pz[i2].reshape(X.shape)) * tzv) / tl
        hcp = hc[i2].reshape(X.shape) + hgrad[i2].reshape(X.shape) * np.clip(along, -3, 3)
        fw = flatw[i2].reshape(X.shape)
        lim = 0.1 + np.maximum(d - fw, 0) * cross + np.maximum(d - fw - 2.3, 0) * 0.5
        bz = bore[i2].reshape(X.shape); h_nat = h.copy() if bz.any() else None; spn = span[i2].reshape(X.shape)
        # only where there is no lidar: measured ground is left exactly as surveyed
        h = h + (hcp + np.clip(h - hcp, -lim, lim) - h) * smooth(8.1 + fw, 2.7 + fw, d) * (1 - wv) * ~(bz | spn)
        if paved:
            # the road and its verges lie on the line's own profile; the land comes up or down to meet them over 16 m
            hw = half[i2].reshape(X.shape)
            h = h + (hcp - h) * (smooth(hw + 9, hw + 3, d) if street else np.where(bz, smooth(hw + 9.0, hw + 7.5, d), np.where(spn, smooth(hw + 3.0, hw + 1.7, d), smooth(hw + 4.5, hw + 1.2, d) if T.get("survey") else smooth(hw + 13, hw + 2.6, d))))
            if spans: h = h - gully_at(i2.reshape(X.shape), d)
            if h_nat is not None: nat_tiles[(tx, tzz)] = np.where(bz & (d < hw + 9.1), h_nat, h).astype(np.float32)      # for the coarse ground: no slot
            if pit and not LS:
                dp, ip = pit["tree"].query(np.c_[X.ravel(), Z.ravel()]); dp = dp.reshape(X.shape); yp = pit["y"][ip].reshape(X.shape)
                h = h + (yp - h) * smooth(pit["half"] + 13, pit["half"] + 9, dp) * smooth(hw + 2, hw + 7, d)
        gy, gxg = np.gradient(ndimage.gaussian_filter(h, 1.0))
        slope = np.degrees(np.arctan(np.hypot(gxg, gy)))
        relief = ndimage.maximum_filter(h, 9) - ndimage.minimum_filter(h, 9)
        nd = ndvi_at(X, Z)
        # base surface
        cls = np.full(X.shape, DIRT, np.uint8)
        if biome["slickrock"]:
            cls[:] = SAND
            cls[(slope > 9) | (relief > 0.9)] = ROCK
            cls[(nd > 0.22) & (slope < 9)] = DIRT
        else:
            cls[(nd > 0.25) & (nd < 0.55) & (slope < 18)] = GRASS
            if biome["sandy"]: cls[(nd < 0.2) & (slope < 12)] = SAND
            cls[slope > biome["rock_slope"]] = ROCK
            cls[(relief > 3.2) & (slope > biome.get("rock_rough", 22))] = ROCK
        tread = smooth(2.7, 1.3, d)
        on_rock = cls == ROCK
        cls[(tread > 0.5) & ~on_rock] = GRAVEL if biome["gravel"] else DIRT
        if not biome["slickrock"]:
            # a graded two-track where the map data is coarse: flatten the tread across its width
            if ok.mean() <= 0.5:
                h = h - (h - ndimage.gaussian_filter(np.pad(h, 9, mode="reflect", reflect_type="odd"), 2.2)[9:-9, 9:-9]) * tread * ~bz      # (the ground carried on at its own slope past the tile's edge: mirrored, a slope had a crease there and the road a jolt every 128 m)
        veg = np.clip((nd - biome["veg0"]) / (biome["veg1"] - biome["veg0"]), 0, 1) * smooth(4.0, 9.0, d)
        if road and T.get("treeline"):
            # above the tree line the mountain is grass and rock: no forest, and green where the satellite sees growth
            up = smooth(T["treeline"][0], T["treeline"][1], h); veg = veg * (1 - up)
            hi = up > 0.5
            cls[hi & (nd > 0.3) & (slope < 46)] = GRASS; cls[hi & (nd <= 0.3) & (slope > 14)] = ROCK; cls[hi & (nd <= 0.3) & (slope <= 14)] = GRAVEL
            if snow_map is not None:      # old snow in the high hollows, never on or beside the road
                sn = ndimage.map_coordinates(snow_map, [(Z - cz0) / cres - 0.5, (X - cx0) / cres - 0.5], order=1, mode="nearest")
                cls[(sn > 0.5) & (d > hw + 30)] = SNOW
        if paved and road:
            # a mountain road: a gravel shoulder, then whatever the mountainside is; the forest comes close
            if T.get("gravel"):
                # a gravel road through the forest: the packed road, a loose edge, a mown grass verge, then the trees close in
                cls[d < hw + 4.2] = GRASS; cls[d < hw + 0.75] = GRAVEL
                veg = veg * smooth(hw + 3.4, hw + 6.5, d); tread = smooth(hw + 0.4, hw - 0.7, d)
            else:
                cls[d < hw + 1.7] = GRAVEL; cls[d < hw + 0.6] = ASPHALT
                veg = veg * smooth(hw + 4, hw + 9, d); tread = smooth(hw + 1.2, hw, d)
        elif paved:
            cls[d < hw + 7] = GRASS; cls[d < hw + 0.6] = ASPHALT
            veg = veg * smooth(hw + 9, hw + 16, d); tread = smooth(hw + 1.2, hw, d)
            if LS: h = LS.tile(X, Z, h, hw, d, cls, veg, slope, {"grass": GRASS, "asphalt": ASPHALT, "gravel": GRAVEL, "dirt": DIRT, "rock": ROCK, "bed": BED})
        if J: h, cls, tread, veg = J.tile(X, Z, h, d, sd, sp, hcp, J.off[i2].reshape(X.shape))
        if street:
            # a town: paved everywhere, grass and trees only where the map has a park, garden or wood; and the sea
            green = town.green_at(X, Z) & (d > hw + 4); sea = town.sea_at(X, Z, base < SEA_BED + 1) & (d > hw + 1.5)
            cls[:] = ASPHALT; cls[slope > 40] = ROCK; cls[green] = GRASS
            if pit:
                lane = dp < pit["half"] + 0.4; cls[lane] = ASPHALT; tread = np.maximum(tread, smooth(pit["half"] + 0.5, pit["half"], dp)); green &= dp > pit["half"] + 14; sea &= ~lane
            veg = np.where(green, 0.55, 0.0) * smooth(hw + 6, hw + 10, d)
            h = np.where(sea, SEA_BED, h); cls[sea] = BED; veg[sea] = 0
        if polar:
            _, snow_, ice_ = DEM.picture(e_org + X, n_org - Z); edge = (fbm(X, Z, 7, 61, 3) - 0.5) * 0.7      # the picture is 10 m: its edges are broken up
            cls[:] = np.where(slope > biome["rock_slope"], ROCK, GRAVEL)
            sn = (snow_ + edge > 0.5) & (slope < 52); ic = sn & (ice_ + edge * 0.8 > 0.5) & (d > 2.2)
            # refrozen pools on the level sea ice in the hollows between the pressure ridges (a rule: where they lie changes every summer)
            rr = T["ridges"]; ic |= (h < 2.2) & (sp > at_ll(rr[0])) & (sp < at_ll(rr[1])) & (fbm(X, Z, 26, 83, 3) > 0.47)
            # sastrugi: the wind's low ridges in open snow, off the groomed track (a rule: the survey is too coarse to hold them)
            u = X * 0.94 + Z * 0.34; v = Z * 0.94 - X * 0.34
            sas = np.maximum(fbm(u / 5.5, v, 3.1, 91, 3) - 0.46, 0) * 1.5 * (0.35 + 0.9 * fbm(X, Z, 90, 95, 2))
            h = h + sas * smooth(2.6, 7.0, d) * sn * ~ic
            cls[sn] = SNOW; cls[ic] = ICE; veg[:] = 0
        veg[slope > 38] *= 0.15
        for o in obst:
            if o.get("bypass"): veg[(sp > o["s0"] - 10) & (sp < o["s1"] + 10) & (d < 8)] = 0      # no brush in the easier line
        # obstacle zones
        for kind, a, b, seed in zones:
            m_s = smooth(a - 6, a + 4, sp) * smooth(b + 6, b - 4, sp)
            if not (m_s > 0).any() or d.min() > 60: continue
            if kind == "S":
                wgt = m_s * smooth(13, 7, d)
                cls[wgt > 0.5] = SAND
                rip = (np.sin(sp * (2 * math.pi / (6.5 + (seed % 5) * 0.6))) * 0.10 + (fbm(X, Z, 4, seed) - 0.5) * 0.22)
                h = h + rip * wgt * smooth(9, 3, d) - 0.12 * wgt * tread
                veg *= 1 - wgt
            elif kind == "M":
                wgt = m_s * smooth(6.5, 3.5, d)
                cls[wgt > 0.45] = MUD
                bog = 0.16 + 0.035 * diff + (fbm(X, Z, 7, seed) - 0.5) * 0.25
                ruts = np.exp(-((np.abs(sd) - 0.85) / 0.33) ** 2) * (0.10 + 0.02 * diff)
                h = h - wgt * (bog * smooth(5.5, 1.0, d) + ruts)
                veg *= 1 - wgt
            elif kind == "N":
                wgt = m_s
                if not polar: cls[(wgt > 0.5) & (slope < 50)] = SNOW
                drift = (fbm(X, Z, 9, seed) * 0.35 + 0.08) * smooth(55, 35, slope)
                h = h + wgt * drift * (1 - 0.55 * tread)
                veg *= 1 - 0.5 * wgt
            elif kind == "W":
                f = ford[(a, b)]
                r = np.hypot((sp - f["c"]) / f["half"], sd / (f["half"] * 1.7))
                if (r < 1.5).any():
                    if "level" not in f:
                        f["level"] = None
                    f.setdefault("tiles", []).append((tx, tzz))
        near_h[(tx, tzz)] = h.astype(np.float32); near_s[(tx, tzz)] = (cls, tread, veg, sp, sd, d)
        if ti % 40 == 0: log("   near", ti, "/", len(order))

    # fords need a level taken from the finished ground, then a second pass over their tiles
    def height_at(x, z):
        t = (int(x // NEAR), int(z // NEAR))
        if t in near_h:
            return float(near_h[t][int(round(z - t[1] * NEAR)), int(round(x - t[0] * NEAR))])
        return float(mid_bilinear(np.array([x]), np.array([z]))[0])
    for (a, b), f in ford.items():
        ia, ib = int(max(a, 0)), int(min(b, len(px) - 1))
        ha_, hb_ = height_at(px[ia], pz[ia]), height_at(px[ib], pz[ib])
        if abs(ha_ - hb_) > 1.6: continue          # too steep to hold water: leave the crossing dry
        ends = min(ha_, hb_)
        # where the ground already dips between the ends, the water sits in the dip instead of behind a dam
        low = min(height_at(px[k], pz[k]) for k in range(ia, ib + 1, 2))
        level = min(ends - 0.12, low + f["depth"])
        f["level"] = level
        if os.environ.get("RH_DEBUG"): log("   ford", ia, ib, "ends", round(ha_, 2), round(hb_, 2), "low", round(low, 2), "level", round(level, 2), [round(height_at(px[k], pz[k]), 2) for k in range(ia, ib + 1, 4)])
        rx = f["half"]; rz = f["half"] * 1.7
        for t in set(f.get("tiles", [])):
            h = near_h[t]; cls, tread, veg, sp, sd, d = near_s[t]
            r = np.hypot((sp - f["c"]) / rx, sd / rz)
            bowl = level - f["depth"] * smooth(1.0, 0.35, r) * (0.8 + 0.2 * fbm(sp, sd, 3, f["seed"]))
            inside = r < 1.0
            # where the land stands above the water line, ramp down to the bed instead of cutting a wall
            h2 = np.where(inside, np.minimum(h, bowl + np.maximum(h - level, 0) * smooth(0.5, 1.0, r)), h)
            rim = (r >= 1.0) & (r < 1.28) & (h2 < level + 0.12)
            h2 = np.where(rim, level + 0.12 + 0.1 * smooth(1.28, 1.05, r), h2)
            # ease the banks back to the land outside
            out = (r >= 1.28) & (r < 1.7) & (h2 < level + 0.12)
            k = smooth(1.7, 1.28, r)
            h2 = np.where(out, h2 + (level + 0.12 - h2) * k, h2)
            near_h[t] = h2.astype(np.float32)
            if os.environ.get("RH_DEBUG"): log("     tile", t, "inside", int(inside.sum()), "h", round(float(h[inside].min()), 2) if inside.any() else None, "h2", round(float(h2[inside].min()), 2) if inside.any() else None, "d at min", float(d[inside][np.argmin(h2[inside])]) if inside.any() else None, "sp", float(sp[inside][np.argmin(h2[inside])]) if inside.any() else None)
            cls[inside & (h2 < level + 0.05)] = BED
            veg[r < 1.3] = 0
        if os.environ.get("RH_DEBUG"): log("   after", [round(height_at(px[k], pz[k]), 2) for k in range(ia, ib + 1, 4)], "fbm", float(fbm(np.array([[7450.0]]), np.array([[0.5]]), 3, f["seed"])[0, 0]))
        i0 = int(np.clip(f["c"], 0, len(px) - 2)); ang = math.atan2(pz[i0 + 1] - pz[i0], px[i0 + 1] - px[i0])
        waters.append({"x": round(f["x"], 1), "z": round(f["z"], 1), "rx": round(rx * 1.02, 1), "rz": round(rz * 1.02, 1), "rot": round(ang, 3), "level": round(level, 2), "depth": round(f["depth"], 2)})

    if J: water_, jungle_meta = J.finish(px, pz, height_at); waters += water_
    # make shared tile edges agree exactly (zones were applied per tile from the same functions, fords are continuous)
    for (tx, tzz), h in near_h.items():
        r = near_h.get((tx + 1, tzz))
        if r is not None: r[:, 0] = h[:, -1]
        b_ = near_h.get((tx, tzz + 1))
        if b_ is not None: b_[0, :] = h[-1, :]

    # --- mid heights: lidar-consistent where the near tiles are
    for (tx, tzz), h in near_h.items():
        r0 = (tzz * NEAR - mz0 * MID) // MIDRES; c0 = (tx * NEAR - mx0 * MID) // MIDRES
        sub = ndimage.uniform_filter(nat_tiles.get((tx, tzz), h), 5, mode="nearest")[::MIDRES, ::MIDRES]
        midh[r0:r0 + sub.shape[0], c0:c0 + sub.shape[1]] = sub

    # --- write
    out = os.path.join(OUT, tid)
    os.makedirs(out, exist_ok=True)
    for f_ in os.listdir(out): os.remove(os.path.join(out, f_))
    def save16(arr, fn):
        Image.fromarray(arr.astype(np.uint16)).save(os.path.join(out, fn), optimize=False, compress_level=9)
    packs = []
    for pi in range(0, len(order), PACK):
        chunk = order[pi:pi + PACK]; cols = 6; rows = (len(chunk) + cols - 1) // cols
        n1 = NEAR + 1
        H = np.zeros((rows * n1, cols * n1), np.uint16); S = np.zeros((rows * n1, cols * n1, 3), np.uint8)
        tiles = []
        for k, t in enumerate(chunk):
            h = near_h[t]; cls, tread, veg, sp, sd, d = near_s[t]
            base = math.floor(float(h.min()))
            r, c = divmod(k, cols)
            H[r * n1:(r + 1) * n1, c * n1:(c + 1) * n1] = np.clip(np.round((h - base) / HQ), 0, 65535)
            S[r * n1:(r + 1) * n1, c * n1:(c + 1) * n1, 0] = cls
            S[r * n1:(r + 1) * n1, c * n1:(c + 1) * n1, 1] = np.round(tread * 255)
            S[r * n1:(r + 1) * n1, c * n1:(c + 1) * n1, 2] = np.round(np.clip(veg, 0, 1) * 255)
            tiles.append([t[0], t[1], base])
        name = "near-%02d.png" % (pi // PACK); sname = "surf-%02d.png" % (pi // PACK)
        save16(H, name); Image.fromarray(S).save(os.path.join(out, sname), compress_level=9)
        # where along the trail this pack starts being needed
        s_first = min(float(s[tile_first(t)]) for t in chunk)
        packs.append({"h": name, "s": sname, "cols": cols, "tiles": tiles, "s0": round(s_first)})
        if road:
            # every stretch of the road that passes these squares, so a later leg of a hairpin finds them too (`ss`)
            ks = np.unique(np.concatenate([np.asarray(tree.query_ball_point([(t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR], reach_ + NEAR * 0.71), int) for t in chunk]))
            if len(ks):
                cut = np.flatnonzero(np.diff(ks) > 60); packs[-1]["ss"] = [[int(ks[a]), int(ks[b])] for a, b in zip(np.r_[0, cut + 1], np.r_[cut, len(ks) - 1])]
    mid_order = sorted(mid)
    n2 = MID // MIDRES + 1
    cols = 4; rows = (len(mid_order) + cols - 1) // cols
    mid_packs = []
    for pi in range(0, len(mid_order), 16):
        chunk = mid_order[pi:pi + 16]; rows = (len(chunk) + cols - 1) // cols
        H = np.zeros((rows * n2, cols * n2), np.uint16); tiles = []
        for k, t in enumerate(chunk):
            r0 = (t[1] - mz0) * (MID // MIDRES); c0 = (t[0] - mx0) * (MID // MIDRES)
            h = midh[r0:r0 + n2, c0:c0 + n2]
            base = math.floor(float(h.min()))
            r, c = divmod(k, cols)
            H[r * n2:(r + 1) * n2, c * n2:(c + 1) * n2] = np.clip(np.round((h - base) / HQ / 5), 0, 65535)   # 10 cm steps
            tiles.append([t[0], t[1], base])
        name = "mid-%02d.png" % (pi // 16); save16(H, name)
        mid_packs.append({"h": name, "cols": cols, "tiles": tiles})
    save16(np.clip(np.round((farh - fbase) / 0.1), 0, 65535), "far.png")
    color = None
    if rgb is not None:
        Image.fromarray(rgb).save(os.path.join(out, "color.jpg"), quality=82)
        color = {"file": "color.jpg", "x0": cx0, "z0": cz0, "res": cres, "w": rgb.shape[1], "h": rgb.shape[0]}
        mean = rgb.reshape(-1, 3).mean(0)
    # path, thinned to ~2 m, in decimetres
    step = 2
    pidx = np.arange(0, len(px), step)
    path = [[int(round(px[i] * 10)), int(round(pz[i] * 10))] for i in pidx]
    hstart = math.atan2(px[min(12, len(px) - 1)] - px[0], -(pz[min(12, len(pz) - 1)] - pz[0]))
    elev = [height_at(px[i], pz[i]) for i in range(0, len(px), 10)]
    gain = float(sum(max(0, b - a) for a, b in zip(elev, elev[1:])))
    sections = []
    if paved:
        # where each named part of the lap begins, in metres along it
        for n_, lo_, *la_ in T.get("sections", []):
            if not la_: sections.append({"name": n_, "s": LS.start + lo_}); continue      # given in metres after the start line: the lap crosses itself there
            la_ = la_[0]
            if not road and re.search(r"boxengasse|anbindung|pit", n_, re.I): continue
            e_, n2_ = tr.transform(lo_, la_); k_ = int(tree.query([e_ - e_org, -(n2_ - n_org)])[1])
            if any(q["name"] == n_ and k_ - q["s"] < 400 for q in sections): continue
            if sections and k_ < sections[-1]["s"] + 30: continue
            sections.append({"name": n_, "s": k_})
    road_meta = {}
    if road:
        LW = [-18.0, -9.0, 0.0, 9.0, 18.0]; side = []
        tx_ = np.gradient(px); tz_ = np.gradient(pz); tl_ = np.hypot(tx_, tz_) + 1e-9; tx_ /= tl_; tz_ /= tl_
        def lid(a, b):
            k = pidx[(pidx >= a) & (pidx <= b)]
            def kind(i, o):          # what the mountain is made of just outside the slot, so the roof over it is drawn as the same ground
                x, z = px[i] - tz_[i] * o, pz[i] + tx_[i] * o; t = (int(x // NEAR), int(z // NEAR))
                return int(near_s[t][0][int(round(z - t[1] * NEAR)), int(round(x - t[0] * NEAR))]) if t in near_s else DIRT
            return {"i": int(k[0] // step), "w": LW, "y": [[int(round(float(natural(np.array([[px[i] - tz_[i] * o]]), np.array([[pz[i] + tx_[i] * o]]))[0, 0]) * 100)) for o in LW] for i in k],
                    "c": "".join(str(kind(i, o)) for i in k for o in (LW[0], LW[-1]))}
        hw_ = T.get("width", 9) / 2
        for b_ in T.get("houses", []):
            he, hn = tr.transform(*np.array(b_["p"]).T); q = np.c_[np.asarray(he) - e_org, -(np.asarray(hn) - n_org)]
            dq, iq = tree.query(q)
            if dq.min() < hw_ + 2.5 or dq.min() > 160 or bore[iq].any(): continue
            side.append({"k": "b", "h": b_["h"], **({"c": "yellow"} if b_.get("yellow") else {}), "p": [[round(float(x), 1), round(float(z), 1)] for x, z in q]})
        def ground_at(xs, zs):
            # the finished close-up ground at points (what the game drives and draws); the coarse ground where there is none.
            # By now the coarse heights have been rewritten from the close-up tiles, so natural() would count a gully or a
            # waterfall's step twice: everything laid on the ground (streams, falls, bridge walls) is measured here instead.
            xs = np.atleast_1d(np.asarray(xs, float)); zs = np.atleast_1d(np.asarray(zs, float)); out = mid_bilinear(xs, zs).astype(float)
            for j in range(len(xs)):
                t = (int(xs[j] // NEAR), int(zs[j] // NEAR))
                if t not in near_h: continue
                hh = near_h[t]; fx_ = xs[j] - t[0] * NEAR; fz_ = zs[j] - t[1] * NEAR; i0 = min(int(fx_), NEAR - 1); j0 = min(int(fz_), NEAR - 1); u = fx_ - i0; v = fz_ - j0
                out[j] = (hh[j0, i0] * (1 - u) + hh[j0, i0 + 1] * u) * (1 - v) + (hh[j0 + 1, i0] * (1 - u) + hh[j0 + 1, i0 + 1] * u) * v
            return out
        def foot(i, sd_):      # the ground at the foot of a bridge's wall, 3.6 m out from the road's edge
            o = sd_ * (hw_ + 3.6); return float(ground_at(px[i] - tz_[i] * o, pz[i] + tx_[i] * o)[0])
        span_meta = []
        for ka, kb in spans:
            k = pidx[(pidx >= ka) & (pidx <= kb)]
            if len(k) > 2: span_meta.append({"i": int(k[0] // step), "l": [int(round(foot(i, -1) * 100)) for i in k], "r": [int(round(foot(i, 1) * 100)) for i in k]})
        # the streams: water laid down each mapped stream where it runs clear of the road's banks (under a bridge it
        # comes right up to the wall), a point every 1.5 m with the ground's height there
        stream_meta = []
        for st in T.get("streams", []):
            se, sn = tr.transform(*np.array(st["p"]).T); q = np.c_[np.asarray(se) - e_org, -(np.asarray(sn) - n_org)]
            cs = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
            if cs[-1] < 12: continue
            m_ = np.arange(0, cs[-1], 1.5); sx = np.interp(m_, cs, q[:, 0]); sz = np.interp(m_, cs, q[:, 1])
            dq, iq = tree.query(np.c_[sx, sz])
            ok = (dq < 650) & (edge_dist(sx[None], sz[None])[0] > 30) & np.where(span[iq], dq > hw_ + 3.4, dq > hw_ + 14) & ~bore[iq]
            for lk in lakes:
                lp = np.array(lk["p"]); x0_, z0_ = lp.T; x1_, z1_ = np.roll(lp, -1, axis=0).T      # inside the lake's shore: crossings of a ray
                cr = ((z0_[None] > sz[:, None]) != (z1_[None] > sz[:, None])) & (sx[:, None] < (x1_ - x0_)[None] * (sz[:, None] - z0_[None]) / (z1_ - z0_ + 1e-12)[None] + x0_[None])
                ok &= cr.sum(1) % 2 == 0
            sy = ground_at(sx, sz)
            run = []
            for j in range(len(m_) + 1):
                if j < len(m_) and ok[j]: run.append(j); continue
                if len(run) >= 8: stream_meta.append({"w": 3.4 if st.get("k") == "river" else 2.2, "p": [v for j2 in run for v in (int(round(sx[j2] * 10)), int(round(sz[j2] * 10)), int(round(sy[j2] * 100)))]})
                run = []
        loc_ = lambda ll_: [[round(float(tr.transform(*q)[0] - e_org), 1), round(float(-(tr.transform(*q)[1] - n_org)), 1)] for q in ll_]
        road_meta = {"road": True, "rails": "".join(map(str, rails[pidx])), "bores": [lid(a, b) for a, b in bores], "side": side, "lakes": lakes, "spans": span_meta, "streams": stream_meta, "falls": [{"name": f_[5], "x": round(f_[0], 1), "z": round(f_[1], 1), "ux": round(f_[2], 3), "uz": round(f_[3], 3), "h": round(f_[4], 1), "y0": round(float(ground_at(f_[0] - 1.5 * f_[2], f_[1] - 1.5 * f_[3])[0]), 2), "y1": round(float(ground_at(f_[0] + 6 * f_[2], f_[1] + 6 * f_[3])[0]), 2)} for f_ in falls],
                     **({"treeline": T["treeline"]} if T.get("treeline") else {}), **({"summer": True} if T.get("summer") else {}), **({"picture": T["picture"]} if T.get("picture") and rgb is not None else {}), **({"cable": {"line": loc_(T["cable"]["line"]), "pylons": loc_(T["cable"]["pylons"])}} if T.get("cable") else {})}
        at_ = lambda q: int(tree.query([tr.transform(*q)[0] - e_org, -(tr.transform(*q)[1] - n_org)])[1])
        if T.get("start_at"): road_meta["start"] = at_(T["start_at"])
        if T.get("finish_at"): road_meta["finish"] = at_(T["finish_at"])
        if T.get("raceday"):
            # what is put out for a race, turned into the trail's own metres (js/raceday.js draws it)
            RD_ = T["raceday"]
            road_meta["raceday"] = {"crowds": [{"name": c_["name"], "s0": at_(c_["a"]), "s1": at_(c_["b"]), "n": c_["n"]} for c_ in RD_.get("crowds", [])],
                                    "lots": [loc_(l_["p"]) for l_ in RD_.get("lots", [])], "miles": [{"n": m_["n"], "name": m_.get("name"), "s": at_(m_["p"])} for m_ in RD_.get("miles", [])],
                                    "cog": [loc_(c_) for c_ in RD_.get("cog", [])], **({"rally": True} if RD_.get("rally") else {})}
        if T.get("gravel"): road_meta["gravel"] = True
        if T.get("rally"): road_meta["rally"] = {"splits": [at_(q) for q in T["rally"]["splits"]], "record": T["rally"]["record"]}      # a timed special stage (js/rally.js)
        log("  road: %d tunnels and sheds, %d bored (%s m), barriers on %.0f%% of the sides, %d buildings, %d lakes" % (len(tunnels), len(bores), ", ".join(str(b - a) for a, b in bores), 50 * np.mean((rails & 1) + (rails >> 1)), len(side), len(lakes)))
    places = [{"name": n_, "s0": at_ll([lo_, la_])} for n_, lo_, la_ in T.get("places", [])]
    meta = {
        "id": tid, "name": T["name"], "state": T["state"], "difficulty": diff,
        "stages": stage_info, "length": round(L), "gain": round(gain), "elevMin": round(min(elev)), "elevMax": round(max(elev)),
        "origin": {"lat": round(lat0, 6), "lon": round(lon0, 6), "utmZone": zone, "e": e_org, "n": n_org},
        "biome": biome["id"], **({"look": T["look"]} if T.get("look") else {}), "lidar": round(have_lidar / max(total_pts, 1), 3),
        "pathStep": step, "path": path, "startHeading": round(hstart, 4),
        "near": {"size": NEAR, "n": NEAR + 1, "q": HQ, "packs": packs},
        "mid": {"size": MID, "n": n2, "res": MIDRES, "q": HQ * 5, "packs": mid_packs},
        "far": {"file": "far.png", "x0": fx0, "z0": fz0, "size": fsize, "n": fn, "base": fbase, "q": 0.1},
        "color": color, "water": waters,
        "obstacles": obst, "feats": feats,
        **({"rounds": [[0, len(pidx) - 1 - LS.M // 2, LS.M // 2, len(pidx) - 1]]} if LS else {}),      # the line runs on past the finish over its own beginning
        "rocks": [[round(r[0] * 10), round(r[1] * 10), round(r[2] * 100), round(r[3] * 100)] for r in rocks],
        "zones": [{"kind": "M" if z[0] == "J" else z[0], "s0": round(z[1], 1), "s1": round(z[2], 1)} for z in zones if z[0] != "O"],
        **({"paved": {"width": T.get("width", 9), "loop": not T.get("drag") and not T.get("open"), **road_meta, "y": [int(round(hc[i] * 100)) for i in pidx], "sections": sections, **(LS.meta(height_at) if LS else {}),
                      **({"hw": [int(round(half[i] * 100)) for i in pidx]} if T.get("widths") else {}), **({"kerb": "".join(map(str, kerbs(T["kerbs"], len(px))[pidx]))} if T.get("kerbs") else {}),
                      **({"pit": {"p": [[round(float(pit["x"][i]), 2), round(float(pit["z"][i]), 2), round(float(pit["y"][i]), 2)] for i in range(0, len(pit["x"]), 2)], "half": pit["half"], "s0": pit["s0"], "s1": pit["s1"], "line": pit["line"] // 2}} if pit else {}),
                      **({"rail": T["rail"]} if "rail" in T else {}), **({"tunnel": tunnels} if tunnels else {}),
                      **({"street": True, "sea": 0, "boats": [[round(b[0], 1), round(b[1], 1), round(b[2], 2), b[3]] for b in town.moorings(tree, float(half.max()) + 3)]} if street else {})}} if paved else {}),
        **({"drag": True} if T.get("drag") else {}), **({"places": places, "marks": [{"name": q["name"], "s": q["s0"] + 12, "side": 1, "off": 0} for q in places[1:-1]]} if places else {}),
        **({"polar": polar_meta(T["polar"], lambda lo_, la_: (float(tr.transform(lo_, la_)[0] - e_org), float(-(tr.transform(lo_, la_)[1] - n_org))), at_ll)} if T.get("polar") else {}), **(jungle_meta if J else {}),
        "source": {"route": T.get("source", "OpenStreetMap via Overture Maps"), "named": round(named / max(length, 1), 2), "note": T.get("note", "")},
    }
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), separators=(",", ":"))
    size = sum(os.path.getsize(os.path.join(out, f_)) for f_ in os.listdir(out))
    log("  wrote %s: %.1f MB, lidar %.0f%%, %d zones, %.0f s" % (tid, size / 1e6, 100 * meta["lidar"], len(zones), time.time() - t_start))
    return {"id": tid, "length": meta["length"], "gain": meta["gain"], "lidar": meta["lidar"], "bytes": size,
            "lat": meta["origin"]["lat"], "lon": meta["origin"]["lon"], "biome": biome["id"], "elevMax": meta["elevMax"], "approx": bool(T.get("approx"))}


if __name__ == "__main__":
    import trails
    ids = sys.argv[1:] or ["t34"]
    if ids == ["all"]: ids = list(trails.TRAILS)
    idxp = os.path.join(OUT, "index.json")
    index = json.load(open(idxp)) if os.path.exists(idxp) else {}
    for tid in ids:
        r = bake(tid)
        if r: index[tid] = r
        json.dump(index, open(idxp, "w"), indent=1)
