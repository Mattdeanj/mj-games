#!/usr/bin/env python3
"""The paper map on the hood (js/paper-map.js): coasts, borders, water, interstates and towns in the paper's own
coordinates, and a hill-shade picture under them. Four frames: the lower 48, and insets of Europe, the Amazon and Antarctica.

    pip install pyshp numpy pillow
    python3 tools/rig-hero/paper-map.py [cache dir]

Writes client/games/rig-hero/art/map/paper.json and relief.webp. Lines: Natural Earth (public domain). Heights: Mapzen
terrain tiles on AWS, as the trails use. Needs running again only if a frame or the paper's size changes.
"""
import io, json, math, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np, shapefile
from PIL import Image

HERE = Path(__file__).resolve().parents[2] / "client/games/rig-hero"
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/paper-map"); CACHE.mkdir(parents=True, exist_ok=True)
W, H = 1600, 1000                 # the sheet, in its own units
# Albers equal area. lat0, lon0: what is drawn at (cx, cy). k: units to a kilometre. box: the part of the sheet it may use.
FRAMES = {
    "us": dict(lat0=38.6, lon0=-96.2, p1=29.5, p2=45.5, k=0.3125, cx=806, cy=448, box=[0, 0, W, H]),
    "eu": dict(lat0=52.9, lon0=11.6, p1=43, p2=62, k=0.0980, cx=234, cy=844, box=[36, 726, 432, 962]),
    "am": dict(lat0=-4.2, lon0=-60, p1=-12, p2=4.5, k=0.0370, cx=560, cy=902, box=[462, 836, 658, 968]),
    "an": dict(lat0=-90, lon0=0, p1=-90, p2=-90, k=0.0238, cx=1140, cy=894, box=[1040, 826, 1240, 962]),      # from over the pole
}
# far away places fold over in these projections: what each frame is drawn from, (longitudes either side of lon0, south, north)
SEE = {"us": (75, 5, 80), "eu": (75, 5, 80), "am": (60, -45, 45), "an": (181, -89.9, -50)}
R = 6371.0
def cone(f):
    a, b, c = (math.radians(f[x]) for x in ("p1", "p2", "lat0")); n = (math.sin(a) + math.sin(b)) / 2
    C = math.cos(a) ** 2 + 2 * n * math.sin(a); return n, C, math.sqrt(C - 2 * n * math.sin(c)) / n
def fwd(f, lon, lat):
    n, C, r0 = cone(f); r = np.sqrt(C - 2 * n * np.sin(np.radians(lat))) / n; t = n * np.radians(lon - f["lon0"])
    return f["cx"] + R * r * np.sin(t) * f["k"], f["cy"] - R * (r0 - r * np.cos(t)) * f["k"]
def inv(f, x, y):
    n, C, r0 = cone(f); X = (x - f["cx"]) / f["k"] / R; Y = r0 - (f["cy"] - y) / f["k"] / R; s = math.copysign(1, n)
    r = np.hypot(X, Y); return f["lon0"] + np.degrees(np.arctan2(s * X, s * Y) / n), np.degrees(np.arcsin(np.clip((C - (r * n) ** 2) / (2 * n), -1, 1)))

def get(url, name):
    p = CACHE / name
    if not p.exists(): p.write_bytes(urllib.request.urlopen(url, timeout=120).read())
    return p.read_bytes()
def ne(group, name):
    z = zipfile.ZipFile(io.BytesIO(get(f"https://naturalearth.s3.amazonaws.com/{group}/{name}.zip", name + ".zip")))
    f = lambda e: io.BytesIO(z.read(name + e)); return shapefile.Reader(shp=f(".shp"), dbf=f(".dbf"), shx=f(".shx"), encoding="utf-8")

def thin(p, tol):                 # Douglas-Peucker
    keep = np.zeros(len(p), bool); keep[0] = keep[-1] = True; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        d = p[b] - p[a]; q = p[a + 1:b] - p[a]; L = math.hypot(*d)
        e = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / L if L > 1e-9 else np.hypot(q[:, 0], q[:, 1])
        i = int(e.argmax())
        if e[i] > tol: i += a + 1; keep[i] = True; todo += [(a, i), (i, b)]
    return p[keep]
def lines(shapes, f, tol, closed=False):
    x0, y0, x1, y1 = f["box"]; m = 30; out = []; wide, south, north = next(SEE[k] for k in FRAMES if FRAMES[k] is f)
    for s in shapes:
        pts = np.array(s.points, float); parts = list(s.parts) + [len(pts)]
        for a, b in zip(parts, parts[1:]):
            q = pts[a:b]
            q = q[(np.abs(q[:, 0] - f["lon0"]) < wide) & (q[:, 1] > south) & (q[:, 1] < north)]
            if south < -80: q = q[(np.abs(q[:, 0]) < 179.99) | (q[:, 1] > -84)]      # not the seam from the coast to the pole
            if len(q) < 2: continue
            x, y = fwd(f, q[:, 0], q[:, 1]); p = np.stack([x, y], 1)
            runs = [p]
            if closed:            # a shape: points far outside are pulled to a line just outside, so the fill stays right
                if p[:, 0].max() < x0 or p[:, 0].min() > x1 or p[:, 1].max() < y0 or p[:, 1].min() > y1: continue
                p[:, 0] = np.clip(p[:, 0], x0 - m, x1 + m); p[:, 1] = np.clip(p[:, 1], y0 - m, y1 + m)
            else:                 # a line: only the runs inside
                i = (p[:, 0] > x0 - m) & (p[:, 0] < x1 + m) & (p[:, 1] > y0 - m) & (p[:, 1] < y1 + m)
                cut = np.flatnonzero(np.diff(i.astype(int))) + 1; runs = [r for r, on in zip(np.split(p, cut), [i[c] for c in [0, *cut]]) if on]
            for r in runs:
                if len(r) < 2: continue
                t = thin(r, tol) if not closed else np.concatenate([thin(r[:len(r) // 2 + 1], tol), thin(r[len(r) // 2:], tol)[1:]]) if len(r) > 4 else r
                if closed and (np.ptp(t[:, 0]) + np.ptp(t[:, 1]) < 1.2): continue
                q = np.round(t * 10).astype(int); q = q[np.r_[True, np.any(np.diff(q, axis=0) != 0, 1)]]
                if len(q) < 2: continue
                d = np.diff(q, axis=0, prepend=[[0, 0]]); out.append(d.ravel().tolist())      # tenths of a unit, each from the last
    return out

land = ne("50m_physical", "ne_50m_land"); lakes = ne("50m_physical", "ne_50m_lakes"); rivers = ne("50m_physical", "ne_50m_rivers_lake_centerlines")
st = ne("50m_cultural", "ne_50m_admin_1_states_provinces_lines"); bd = ne("50m_cultural", "ne_50m_admin_0_boundary_lines_land"); roads = ne("10m_cultural", "ne_10m_roads"); towns = ne("10m_cultural", "ne_10m_populated_places_simple")
states = ne("50m_cultural", "ne_50m_admin_1_states_provinces_lakes")
pick = lambda r, ok: [s.shape for s in r.iterShapeRecords() if ok(s.record)]
low = lambda rec, k: rec[k.upper()] if k.upper() in rec.as_dict() else rec[k.lower()]
out = {"w": W, "h": H, "frames": {}}
for name, f in FRAMES.items():
    us = name == "us"; t = 0.22 if us else 0.16
    d = {k: f[k] for k in ("lat0", "lon0", "p1", "p2", "k", "cx", "cy", "box")}
    d["land"] = lines(pick(land, lambda r: True), f, t, True); d["lakes"] = lines(pick(lakes, lambda r: low(r, "scalerank") <= (3 if us else 2) and name != "an"), f, t, True)
    d["rivers"] = lines(pick(rivers, lambda r: low(r, "scalerank") <= (6 if us else 5)), f, t); d["borders"] = lines(pick(bd, lambda r: True), f, t)
    d["states"] = lines(pick(st, lambda r: low(r, "adm0_a3") == "USA"), f, t) if us else []
    d["roads"] = lines(pick(roads, lambda r: r["sov_a3"] == "USA" and r["type"] in ("Major Highway", "Beltway") and r["level"] == "Interstate"), f, t) if us else []
    d["towns"] = []
    for s in towns.iterRecords():
        if us and not (s["sov_a3"] == "USA" and (s["scalerank"] <= 6)) or not us and s["scalerank"] > (3 if name == "am" else 2): continue
        x, y = (float(v) for v in fwd(f, s["longitude"], s["latitude"])); x0, y0, x1, y1 = f["box"]
        if x0 < x < x1 and y0 < y < y1: d["towns"].append([s["name"], round(x, 1), round(y, 1), s["scalerank"]])
    d["towns"].sort(key=lambda t: t[3])
    d["names"] = [[r["postal"], r["name"], *(round(float(v), 1) for v in fwd(f, r["longitude"], r["latitude"]))] for r in states.iterRecords() if r["adm0_a3"] == "USA" and r["postal"] not in ("AK", "HI", "DC")] if us else []
    out["frames"][name] = d
(HERE / "art/map").mkdir(parents=True, exist_ok=True)
(HERE / "art/map/paper.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))

# ---- the hills: lit from the north west, as on every paper map
def heights(z, lon, lat):
    n = 2 ** z; X = (lon + 180) / 360 * n * 256; Y = (1 - np.arcsinh(np.tan(np.radians(np.clip(lat, -84, 84)))) / math.pi) / 2 * n * 256
    x0, x1, y0, y1 = (int(v // 256) for v in (X.min(), X.max(), Y.min(), Y.max())); big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    from concurrent.futures import ThreadPoolExecutor
    used = set(zip((X // 256).astype(int).ravel().tolist(), (Y // 256).astype(int).ravel().tolist()))
    def one(t):
        tx, ty = t; a = np.asarray(Image.open(io.BytesIO(get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx % n}/{ty}.png", f"t-{z}-{tx % n}-{ty}.png"))).convert("RGB"), np.float32)
        big[(ty - y0) * 256:(ty - y0 + 1) * 256, (tx - x0) * 256:(tx - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with ThreadPoolExecutor(12) as ex: list(ex.map(one, used))
    u = np.clip(X - x0 * 256 - 0.5, 0, big.shape[1] - 1.01); v = np.clip(Y - y0 * 256 - 0.5, 0, big.shape[0] - 1.01); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
    return big[j, i] * (1 - a) * (1 - b) + big[j, i + 1] * a * (1 - b) + big[j + 1, i] * (1 - a) * b + big[j + 1, i + 1] * a * b
S = 1.4; w, h = int(W * S), int(H * S); shade = np.full((h, w), 228, np.uint8)
for name, z, k in (("us", 6, 14), ("eu", 5, 13), ("am", 4, 14), ("an", 4, 15)):
    f = FRAMES[name]; x0, y0, x1, y1 = (int(v * S) for v in f["box"]); gx, gy = np.meshgrid((np.arange(x0, x1) + 0.5) / S, (np.arange(y0, y1) + 0.5) / S); lon, lat = inv(f, gx, gy)
    e = np.maximum(heights(z, lon, lat), 0); m = 1000 / (f["k"] * S); dy, dx = np.gradient(e, m)
    nx, ny, nz = -dx * k, -dy * k, 1; L = np.sqrt(nx * nx + ny * ny + 1); lit = (nx * -0.5 + ny * -0.5 + nz * 0.7071) / L
    shade[y0:y1, x0:x1] = np.clip(228 + (lit - 0.7071) * np.where(lit < 0.7071, 190, 95), 0, 255)
Image.fromarray(shade).save(HERE / "art/map/relief.webp", quality=48, method=6)
for p in ("paper.json", "relief.webp"): print(p, (HERE / "art/map" / p).stat().st_size)
print({n: {k: len(v) for k, v in f.items() if isinstance(v, list)} for n, f in out["frames"].items()})
