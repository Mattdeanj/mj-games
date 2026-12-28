"""Ross Island, Antarctica (trail k9): from Scott's hut at Hut Point through McMurdo Station, round the Castle Rock Loop,
over the pressure ridges, ashore at Scott Base and up Crater Hill to the wind turbines.

What it is made from (all open, no key):
  ground   the Reference Elevation Model of Antarctica (REMA) v2.0, Polar Geospatial Center: 2 m stereo satellite survey
           near the trail, 10 m round it, 32 m for the far ground out to Mount Erebus (s3 pgc-opendata-dems)
  line     OpenStreetMap (© OpenStreetMap contributors, ODbL): the station roads and the mapped Castle Rock Loop
  colour   Sentinel-2 passes of January 2019 and December 2021 (bands, not the ready-made picture: that one is burnt out on snow)
Heights in REMA are above the WGS84 ellipsoid; the sea stands at about -55 m there, so SEA is added.

`fetch()` keeps the grids in $RH_CACHE/ant; bake.py asks `heights`, `picture` and `rgb` for the ground of a trail whose
entry says "dem": "rema".
Run from the repo root: python3 tools/rig-hero/antarctica.py   (then bake.py k9, the obstacle tools, relief.mjs k9, catalog.mjs)
"""
import heapq, json, math, os, xml.etree.ElementTree as ET
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data")), "ant")
EPSG = 32758
SEA = 55.0
BOX = (166.55, -77.90, 166.95, -77.78)
REMA = "/vsicurl/https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/rema/mosaics/v2.0/"
S2 = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/58/C/EU/"
SCENES = ["2019/1/S2B_58CEU_20190123_0_L2A", "2021/12/S2B_58CEU_20211219_0_L2A"]
GRIDS = {      # name: (tiles, left, top, columns, rows, metres)
    "rema2": (["2m/18_34/18_34_1_1_2m_v2.0_dem.tif", "2m/18_33/18_33_1_2_2m_v2.0_dem.tif"], 534000, 1368500, 7000, 8000, 2),
    "rema10": (["10m/%s/%s_10m_v2.0_dem.tif" % (t, t) for t in ("18_34", "18_33")], 528000, 1374500, 2600, 2800, 10),
    "rema100": (["32m/%s/%s_32m_v2.0_dem.tif" % (t, t) for t in ("18_34", "18_33", "17_34", "17_33", "19_34", "19_33", "18_35", "19_35", "17_35")], 440000, 1470000, 2000, 2000, 100),
}
PIC = (534000, 1368500, 1400, 1600, 10)
C = math.cos(math.radians(77.83))


# ---------------------------------------------------------------- the ground
def fetch():
    import requests
    os.makedirs(CACHE, exist_ok=True)
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_NUM_THREADS="4")
    ca = os.path.expanduser("~/.ccr/ca-bundle.crt")
    if os.path.exists(ca): os.environ.setdefault("CURL_CA_BUNDLE", ca)
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import reproject, Resampling
    from rasterio.windows import from_bounds
    for name, (tiles, e0, n0, w, h, res) in GRIDS.items():
        f = os.path.join(CACHE, name + ".npy")
        if os.path.exists(f): continue
        out = np.full((h, w), np.nan, np.float32)
        for t in tiles:
            with rasterio.open(REMA + t) as d:
                a = np.full((h, w), np.nan, np.float32)
                reproject(rasterio.band(d, 1), a, dst_transform=from_origin(e0, n0, res, res), dst_crs=EPSG, src_nodata=-9999, dst_nodata=np.nan,
                          resampling=Resampling.cubic if res < d.res[0] * 1.5 else Resampling.average)
                m = np.isnan(out); out[m] = a[m]
        np.save(f, out); print("fetched", name, round(100 * float(np.isfinite(out).mean())), "% covered")
    f = os.path.join(CACHE, "bands.npy")
    if not os.path.exists(f):
        e0, n0, w, h, res = PIC; out = np.zeros((len(SCENES), 3, h, w), np.uint16)
        for i, s in enumerate(SCENES):
            for j, b in enumerate(("B04", "B03", "B02")):
                with rasterio.open(S2 + s + "/" + b + ".tif") as d: out[i, j] = d.read(1, window=from_bounds(e0, n0 - h * res, e0 + w * res, n0, d.transform))
        np.save(f, out)
    f = os.path.join(CACHE, "map.osm")
    if not os.path.exists(f):
        r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % BOX, timeout=180); r.raise_for_status(); open(f, "wb").write(r.content)


def read_map():
    nodes, ways, rels = {}, {}, []
    for el in ET.parse(os.path.join(CACHE, "map.osm")).getroot():
        t = {x.get("k"): x.get("v") for x in el.findall("tag")}
        if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), t)
        elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], t)
    return nodes, {k: ([n for n in nd if n in nodes], t) for k, (nd, t) in ways.items()}


_grid = {}
def grid(name):
    """One of the height grids, metres above the sea. The satellites saw the stations' roofs, tanks and stacked containers:
    the 2 m grid has the mapped buildings taken out and the ground round them carried across."""
    if name in _grid: return _grid[name]
    ck = os.path.join(CACHE, name + "-ground.npy")
    if os.path.exists(ck): _grid[name] = np.load(ck); return _grid[name]
    g = np.load(os.path.join(CACHE, name + ".npy")) + SEA
    _, e0, n0, w, h, res = GRIDS[name]
    if name == "rema2":
        import pyproj
        from PIL import Image, ImageDraw
        tr = pyproj.Transformer.from_crs(4326, EPSG, always_xy=True); nodes, ways = read_map()
        im = Image.new("L", (w, h), 0); dr = ImageDraw.Draw(im); im2 = Image.new("L", (w, h), 0); town = ImageDraw.Draw(im2)
        for nd, t in ways.values():
            if len(nd) > 3 and (t.get("building") or t.get("man_made") == "storage_tank"):
                p = [tr.transform(*nodes[n][:2]) for n in nd]; q = [((x - e0) / res, (n0 - y) / res) for x, y in p]
                dr.polygon(q, fill=1); cx, cy = np.mean(q, 0); town.ellipse([cx - 45, cy - 45, cx + 45, cy + 45], fill=1)
        built = ndimage.binary_dilation(np.asarray(im, bool), iterations=5); near = np.asarray(im2, bool)
        # stacks and vehicles between the buildings: whatever stands up out of the ground over less than about 26 m
        r, c = np.nonzero(near); r0, r1, c0, c1 = r.min() - 30, r.max() + 30, c.min() - 30, c.max() + 30
        sub = np.nan_to_num(g[r0:r1, c0:c1], nan=0.0); op = ndimage.gaussian_filter(ndimage.grey_opening(sub, 13), 1.5)
        lump = near[r0:r1, c0:c1] & (sub - op > 0.7); built[r0:r1, c0:c1] |= ndimage.binary_dilation(lump, iterations=1)
        k = 1.0 * ~built[r0:r1, c0:c1]; known = sub * k; fill = np.zeros_like(sub); left = np.ones_like(sub, bool)
        for sg in (2, 5, 12, 30):      # the hole takes the mean of the ground nearest it
            ww = ndimage.gaussian_filter(k, sg); ff = ndimage.gaussian_filter(known, sg) / np.maximum(ww, 1e-6); m = left & (ww > 0.12); fill[m] = ff[m]; left &= ~m
        soft = ndimage.gaussian_filter(1.0 * built[r0:r1, c0:c1], 1.2)[:]; soft = np.where(built[r0:r1, c0:c1], 1.0, np.clip(soft * 2, 0, 1))
        sub = sub + (ndimage.gaussian_filter(fill, 1.5) - sub) * soft
        bad = np.isnan(g[r0:r1, c0:c1]); g[r0:r1, c0:c1] = np.where(bad, np.nan, sub)
        # The survey sets open water and sea ice to one dead level, which leaves a wall wherever a pressure ridge comes out of
        # it. The ice between the ridges is not a wall: that edge is eased over about 10 m. The ridges keep their place and height.
        z = np.nan_to_num(g, nan=0.0); flat = (ndimage.maximum_filter(z, 5) - ndimage.minimum_filter(z, 5)) < 0.002
        rr = np.s_[int((n0 - 1360400) / res):int((n0 - 1357200) / res), int((541000 - e0) / res):int((543600 - e0) / res)]
        q = z[rr]; m = np.clip(1.6 - ndimage.distance_transform_edt(~flat[rr]) / 8, 0, 1) * (q < 9); print("level sea stands at", np.unique(np.round(q[flat[rr]], 1), return_counts=True))
        g[rr] = g[rr] + (ndimage.gaussian_filter(q, 2.4) - g[rr]) * m
        g = np.where(np.isnan(g), np.nan, ndimage.gaussian_filter(np.nan_to_num(g, nan=0.0), 0.8) / np.maximum(ndimage.gaussian_filter(1.0 * np.isfinite(g), 0.8), 1e-3))      # the survey's own speckle, about 0.2 m
        g = g.astype(np.float32)
    np.save(ck, g); _grid[name] = g
    return g


def _sample(name, E, N):
    _, e0, n0, w, h, res = GRIDS[name]; g = grid(name); c = (E - e0) / res - 0.5; r = (n0 - N) / res - 0.5
    return ndimage.map_coordinates(g, [r, c], order=1, mode="constant", cval=np.nan)


def heights(E, N, fine=True):
    """Metres above the sea at UTM 58S points: the 2 m survey where asked for and there is any, then 10 m, then 32 m."""
    if (N < 0).any(): N = N + 1e7      # bake.py counts northings from the equator
    out = _sample("rema2", E, N) if fine else np.full(E.shape, np.nan)
    for name in ("rema10", "rema100"):
        m = np.isnan(out)
        if m.any(): out[m] = _sample(name, E[m], N[m])
    return np.nan_to_num(out, nan=0.0).astype(np.float32)      # nothing surveyed: the open sound


def picture(E, N):
    """The ground from above at UTM points: colour (uint8), and how much of it is snow and blue ice (0 to 1 each)."""
    if (N < 0).any(): N = N + 1e7
    e0, n0, w, h, res = PIC; b = np.load(os.path.join(CACHE, "bands.npy")).astype(np.float32) / 11000
    # The January 2019 pass has the least snow, so it says what is bare ground. Its long shadows are blue where they lie on
    # snow (sunlit rock is not): there, and on glacier ice, which the December 2021 pass shows as pale cyan, the later pass is used.
    b = np.stack([[ndimage.gaussian_filter(q, 0.6) for q in p] for p in b]); lum0 = b[0].mean(0)
    shade = np.clip((b[0, 2] / np.maximum(b[0, 0], 0.02) - 1.25) / 0.2, 0, 1) * (lum0 < 0.6)
    cyan = np.clip(((b[1, 1] - b[1, 0]) / np.maximum(b[1, 1], 0.05) - 0.042) / 0.03, 0, 1) * np.clip((lum0 - 0.5) / 0.1, 0, 1)
    use = np.maximum(shade, cyan); a = b[0] + (b[1] - b[0]) * use
    # snow in shadow is lifted to what it would be in the sun: the game casts its own shadows
    a = a * (1 + shade * np.clip(0.8 / np.maximum(a.mean(0), 0.2) - 1, 0, 1.2) * 0.8)
    a = np.concatenate([a, [cyan]])
    c = (E - e0) / res - 0.5; r = (n0 - N) / res - 0.5
    v = np.stack([ndimage.map_coordinates(q, [r, c], order=1, mode="nearest") for q in a]); ice = v[3]; v = v[:3]
    snow = np.clip((v.mean(0) - 0.34) / 0.22, 0, 1)
    rgb = np.clip(v, 0, 1) ** 0.6
    return (np.moveaxis(rgb, 0, -1) * 255).astype(np.uint8), snow.astype(np.float32), ice.astype(np.float32)


# ---------------------------------------------------------------- the way round
# Points the drive goes through, in order. "road" legs follow the map's ways; a "free" leg is a line of this game's own.
HUT = (166.64105, -77.84563)
WAY = [("road", HUT), ("road", (166.6642856, -77.8446126)), ("road", (166.6706384, -77.8454621)), ("road", (166.679867, -77.8465995)), ("road", (166.6831856, -77.8383884)), ("road", (166.7071952, -77.8247691)),
       ("road", (166.793356, -77.8022012)), ("road", (166.8341727, -77.8131017)), ("road", (166.8070462, -77.8333961))]
# Off the marked road, across the pressure ridges the survey shows (UTM 58S metres), ashore at Pram Point below Scott Base.
RIDGES = [(542330, 1359230), (542214, 1358920), (542070, 1358640), (542060, 1358560), (542170, 1358480), (542300, 1358350), (542330, 1358270), (542250, 1358190), (542040, 1358150), (541840, 1358120)]
ASHORE = [(166.7764, -77.8478)]
BACK = [(166.7696848, -77.8482922), (166.7249, -77.8389)]      # through Scott Base, along the road to McMurdo, past the turbines and up Crater Hill
SKIP = {"footway", "path", "steps"}


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 111600)


class Roads:
    def __init__(self, nodes, ways):
        self.n = nodes; self.G = {}
        for nd, t in ways.values():
            if "highway" not in t or t["highway"] in SKIP: continue
            for a, b in zip(nd, nd[1:]):
                d = dist(nodes[a], nodes[b]); self.G.setdefault(a, []).append((b, d)); self.G.setdefault(b, []).append((a, d))
    def near(self, p): return min(self.G, key=lambda i: dist(self.n[i], p))
    def path(self, p, q):
        a, z = self.near(p), self.near(q); D = {a: 0}; P = {}; hp = [(0, a)]
        while hp:
            d, u = heapq.heappop(hp)
            if u == z: break
            if d > D[u]: continue
            for v, w in self.G[u]:
                if d + w < D.get(v, 1e18): D[v] = d + w; P[v] = u; heapq.heappush(hp, (d + w, v))
        ids = [z]
        while ids[-1] != a: ids.append(P[ids[-1]])
        return [self.n[i][:2] for i in ids[::-1]]


def route(nodes, ways):
    R = Roads(nodes, ways); line = []
    def add(pts):
        for p in pts:
            if not line or dist(line[-1], p) > 0.5: line.append((p[0], p[1]))
    pts = [p for _, p in WAY]
    for a, b in zip(pts, pts[1:]): add(R.path(a, b))
    import pyproj
    inv = pyproj.Transformer.from_crs(EPSG, 4326, always_xy=True); add([inv.transform(*p) for p in RIDGES]); add(ASHORE)
    for a, b in zip(BACK, BACK[1:]): add(R.path(a, b))
    return unspur(line)


def unspur(line, near=7.5, reach=220):
    """The mapped roads meet at pads and turbines: the shortest way between two of them can run up a stub and straight
    back. Cut out every bit of the line that comes back to where it was within `reach` metres."""
    q = [line[0]]
    for a, b in zip(line, line[1:]):
        n = max(1, int(dist(a, b) // 2)); q += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    out, i = [], 0
    while i < len(q):
        out.append(q[i]); d, far = 0, None
        for j in range(i + 1, len(q)):
            d += dist(q[j - 1], q[j])
            if d > reach: break
            if d > near * 2.2 and dist(q[i], q[j]) < near: far = j
        i = far if far else i + 1
    return out


# The named obstacles: name, shape (obstacles.py), kilometres along the line, the grade to size it to, and what is said first.
# The ground under them is the survey's. The shapes are the game's, set where such a thing would be: lava on the bare
# ground, wind-packed snow and ice on the snow. Only the pressure ridges are really there.
PLAN = [("Twin Crater Steps", "ledges", 1.76, 2, "Old lava on the way up out of the station. "),
        ("Second Crater Sastrugi", "hump", 3.12, 2, "Sastrugi: snow the wind has carved and packed as hard as wood. "),
        ("Katabatic Twister", "twister", 4.42, 3, "The wind off the ice cap digs these. "),
        ("Cornice Ladder", "ledges", 5.62, 2, "Wind lips of packed snow, one behind another. "),
        ("Castle Rock Headwall", "waterfall", 7.06, 4, "The last pitch below Castle Rock. "),
        ("Kiwi Hill Sidehill", "slab", 8.62, 3, "Partway down to the ice shelf. "),
        ("Barrier Edge Drift", "drift", 9.75, 2, "Where the hill meets the Ross Ice Shelf. "),
        ("The Bergschrund", "notch", 10.98, 4, "A crack in the shelf, bridged and fallen in. "),
        ("Pressure Ridges", "boulders", 12.86, 3, "The real ones: the ice shelf crumples against the island here in waves 4 m high. The broken blocks are the game's. "),
        ("Pram Point Squeeze", "squeeze", 14.17, 2, "Off the sea ice and up the beach to Scott Base. "),
        ("Volcano Whalebacks", "hump", 16.02, 3, "Lava swells beside the road between the two bases. "),
        ("T-Site Boneyard", "boulders", 17.06, 3, ""),
        ("Crater Hill Staircase", "ledges", 17.36, 4, "The steepest ground of the drive, up to the rim of Crater Hill. ")]
PLACES = [("Hut Point", HUT), ("McMurdo Station", (166.6706384, -77.8454621)), ("Castle Rock Loop", (166.6831856, -77.8383884)), ("Shelter One", (166.7071952, -77.8247691)), ("Shelter Two", (166.7638617, -77.8065951)),
          ("Castle Rock", (166.793356, -77.8022012)), ("Kiwi Hut", (166.8341727, -77.8131017)), ("Ross Ice Shelf", (166.8087459, -77.8259457)), ("Pressure Ridges", None), ("Scott Base", (166.7685, -77.8495)),
          ("Wind turbines", (166.7267, -77.8436)), ("Crater Hill", None)]
DARK_ROOF, SCOTT = "#72a0a0", (166.7683, -77.8494)


def houses(nodes, ways, off):
    out, tanks = [], []
    for nd, t in ways.values():
        tank = t.get("building") == "storage_tank" or t.get("man_made") == "storage_tank"
        if len(nd) < 4 or nd[0] != nd[-1] or not (t.get("building") or tank): continue
        ring = [nodes[n][:2] for n in nd[:-1]]; d = off(ring[0])
        if d > 900: continue
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2 * 111320 * C * 111600
        mid = [sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)]
        if tank:
            r = math.sqrt(area / math.pi)
            if r > 1: tanks.append({"p": [round(mid[0], 6), round(mid[1], 6)], "r": round(r, 1), "h": round(min(max(r * 0.9, 2.5), 11), 1)})
            continue
        if area < 5: continue
        kind = t["building"]; scott = dist(mid, SCOTT) < 700
        try: h = float(t["building:levels"]) * 3.1 + 0.8
        except Exception: h = 2.6 if kind == "container" or area < 40 else 4.4 if area < 400 else 7.0      # a rule: the map has no height for these
        if t.get("name") == "Discovery Hut": kind = "discovery"
        col = t.get("building:colour") or ("scott" if scott and kind != "container" else "container" if kind == "container" else "")
        out.append({"k": kind if kind in ("discovery", "container", "hangar", "chapel") else "b", "h": round(h, 1), "p": [[round(a, 6), round(b, 6)] for a, b in ring], **({"c": col} if col else {}), **({"gable": 1} if t.get("roof:shape") == "gabled" else {}), **({"name": t["name"]} if t.get("name") else {})})
    return out, tanks


def main():
    fetch(); nodes, ways = read_map(); line = route(nodes, ways)
    cum = [0.0]
    for a, b in zip(line, line[1:]): cum.append(cum[-1] + dist(a, b))
    def at(m):
        j = max(1, next((i for i, c in enumerate(cum) if c >= m), len(cum) - 1)); u = min(1, (m - cum[j - 1]) / max(cum[j] - cum[j - 1], 1e-9))
        return [round(line[j - 1][k] + (line[j][k] - line[j - 1][k]) * u, 6) for k in (0, 1)]
    dense = [at(m) for m in range(0, int(cum[-1]), 25)]
    def off(p): return min(dist(p, q) for q in dense)
    import pyproj
    inv = pyproj.Transformer.from_crs(EPSG, 4326, always_xy=True); ridge = [[round(v, 6) for v in inv.transform(*p)] for p in (RIDGES[0], RIDGES[-2])]
    hs, tanks = houses(nodes, ways, off)
    things = []; put = lambda k, p, **o: things.append({"k": k, "p": [round(p[0], 6), round(p[1], 6)], **o})
    for lon, lat, t in nodes.values():
        near = off((lon, lat)) if t else 1e9
        if near > 1100: continue
        if t.get("generator:source") == "wind": put("turbine", (lon, lat))
        elif t.get("man_made") == "mast": put("mast", (lon, lat), h=18)
        elif t.get("man_made") == "tower" and t.get("tower:type") == "radar": put("dome", (lon, lat))
        elif t.get("man_made") == "tower": put("mast", (lon, lat), h=26)
        elif t.get("man_made") == "cross" or t.get("historic") == "wayside_cross": put("cross", (lon, lat), h=3.0 if t.get("man_made") else 1.8)
        elif t.get("amenity") == "shelter": put("apple", (lon, lat), name=t.get("name"))
        elif t.get("power") == "pole" and near < 260: put("pole", (lon, lat))
        elif t.get("name") == "McMurdo Station Sign" and "newer" in t.get("description", "") + t.get("note", "") + str(t): put("sign", (lon, lat))
    # by rule: vehicles parked at the stations and on the shelf (the seals and penguins are placed in js/antarctica.js)
    for k, m, o in (("bus", 905, 9), ("hagg", 1020, -8), ("truck", 1130, 8), ("cat", 1290, -9), ("truck", 640, 9), ("cat", 2420, 9), ("hagg", 9420, 10), ("bus", 11740, 12), ("cat", 11780, -11), ("hagg", 14260, -9), ("cat", 14330, 9), ("truck", 16960, 9)):
        put(k, at(m), to=at(m + 6), o=o)
    T = {"name": "Antarctica, Ross Island", "state": "TRK", "difficulty": 6, "stages": [{"terrain": "N"}], "dem": "rema", "far": 34000, "biome": "polar", "open": True, "rough_from": 1500, "max_grade": 27,
         "line": [[round(a, 6), round(b, 6)] for a, b in line],
         "plan": [{"name": n, "kind": k, "at": at(km * 1000), "aim": g, "note": note, **({"real": 1} if n == "Pressure Ridges" else {})} for n, k, km, g, note in PLAN],
         "places": [[n, *(p or (at(12520) if n == "Pressure Ridges" else at(cum[-1] - 60)))] for n, p in PLACES], "ridges": ridge,
         "polar": {"houses": hs, "tanks": tanks, "things": things, "flags": [[at(2420), at(12080)], [at(13250), at(13960)]], "ridges": ridge},
         "blurb": "Real ground: from Scott's 1902 hut at Hut Point through McMurdo Station, round the Castle Rock Loop onto the Ross Ice Shelf, over the pressure ridges to Scott Base, and up Crater Hill.",
         "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): the station roads and the Castle Rock Loop, with the stations' buildings, tanks, masts and turbines. Heights: REMA v2.0, Polar Geospatial Center, 2 m. Colour: Copernicus Sentinel-2.",
         "note": "The crossing of the pressure ridges, about a mile, is this game's own line over the surveyed ice: in life the ridges are walked with a guide, not driven. Named obstacles are the game's, except the ridges."}
    p = os.path.join(HERE, "tracks.json"); J = json.load(open(p)); J["k9"] = T
    json.dump(J, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    import collections
    print("k9: %.2f km, %d points, %d buildings, %d tanks, %s" % (cum[-1] / 1000, len(line), len(hs), len(tanks), dict(collections.Counter(t["k"] for t in things))))


if __name__ == "__main__": main()
