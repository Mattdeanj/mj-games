"""Laguna Seca (track k11), measured from the 2018 airborne laser survey and the map. Two jobs:

  python3 tools/rig-hero/laguna.py measure     writes laguna.json, laguna-ground.png and the k11 entry of tracks.json
  python3 tools/rig-hero/bake.py k11           bakes it; bake.py asks `Land` (below) for the road and the ground

`measure` needs three things in the cache (RH_CACHE), none of them kept in the repository:
  laguna.osm       api.openstreetmap.org/api/0.6/map?bbox=-121.768,36.576,-121.742,36.594
  ept/z4.npy       the points of the USGS set CA_FEMA_Z4_B1_2018 inside -121.7615,36.5785,-121.7475,36.5905 (UTM 10N):
                   east, north, height, intensity, class, return number, time (`laguna.py points` fetches them)
What is measured and what is a rule:
  measured   the line and width of the road (the dark asphalt between its bright painted edges in the laser's intensity), its
             rise and fall, how each metre of it is tilted, paved run-offs, gravel, trees with their heights and crowns,
             the heights of buildings and bridges
  the map's  barriers and tyre walls, buildings, grandstands, footbridges, the pit lane, the lakes, corner names
  rules      kerbs (inside each bend and where the cars run out of it), gates across the gaps in the mapped barriers
The survey is from before the 2023 work. From that year: the steel start and finish bridge and the strips 8 ft wide paved behind the kerbs at Turns 5 and 9.
"""
import json, math, os, sys
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("RH_CACHE", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), "rh-data"))
E0, N1, W, H = 610820, 4050100, 2400, 2360      # the survey window's north-west corner (UTM 10N), and its size in half metres
LEAD, TAIL = 110, 40                             # metres of the lap run before the start line (the grid stands there) and after the finish
LAP = ["10464852", "1315957508", "1315957507", "1315957502", "1315957506", "1315957503", "1315957504", "1315957505"]
START = (-121.7566371, 36.5864582)
SECTIONS = [("Andretti Hairpin", -121.7579, 36.58275), ("Turn 3", -121.7569, 36.5846), ("Turn 4", -121.7540, 36.5843), ("Turn 5", -121.7549, 36.5800), ("Turn 6", -121.7497, 36.5806),
            ("Rahal Straight", -121.7493, 36.5822), ("The Corkscrew", -121.7493, 36.5850), ("Rainey Curve", -121.7496, 36.5868), ("Turn 10", -121.7530, 36.5876), ("Turn 11", -121.7549, 36.5893)]
ASPHALT_, GRAVEL_, DIRT_, WATER_, BRUSH_, GRASS_ = 1, 2, 3, 4, 5, 0


def points(maxd=12):
    import requests, pyproj, laspy, io
    from concurrent.futures import ThreadPoolExecutor
    bb = (-121.7615, 36.5785, -121.7475, 36.5905); S = requests.Session(); B = "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/CA_FEMA_Z4_B1_2018/"
    b = S.get(B + "ept.json").json()["bounds"]; T = pyproj.Transformer.from_crs(4326, 3857, always_xy=True); x0, y0 = T.transform(*bb[:2]); x1, y1 = T.transform(*bb[2:]); w = b[3] - b[0]
    def hit(k): d, x, y, _ = map(int, k.split("-")); s = w / 2 ** d; return b[0] + x * s < x1 and b[0] + (x + 1) * s > x0 and b[1] + y * s < y1 and b[1] + (y + 1) * s > y0
    keys, todo = set(), ["0-0-0-0"]
    def get(k):
        l = laspy.read(io.BytesIO(S.get(B + "ept-data/" + k + ".laz").content)); x, y = np.asarray(l.x), np.asarray(l.y); m = (x > x0) & (x < x1) & (y > y0) & (y < y1)
        return np.c_[x[m], y[m], np.asarray(l.z)[m], np.asarray(l.intensity)[m], np.asarray(l.classification)[m], np.asarray(l.return_number)[m], np.asarray(l.gps_time)[m]]
    with ThreadPoolExecutor(16) as ex:
        while todo:
            nxt = []
            for h in ex.map(lambda k: S.get(B + "ept-hierarchy/" + k + ".json").json(), todo):
                for k, c in h.items():
                    if hit(k) and int(k.split("-")[0]) <= maxd: nxt.append(k) if c == -1 else keys.add(k) if c > 0 else None
            todo = nxt
        P = np.concatenate(list(ex.map(get, sorted(keys))))
    P[:, 0], P[:, 1] = pyproj.Transformer.from_crs(3857, 26910, always_xy=True).transform(P[:, 0], P[:, 1]); os.makedirs(CACHE + "/ept", exist_ok=True); np.save(CACHE + "/ept/z4.npy", P); print(P.shape)


def rasters():
    """Half-metre pictures from the points: how bright the ground is to the laser, the ground's height, the height of what stands on it."""
    P = np.load(CACHE + "/ept/z4.npy", mmap_mode="r")
    def cell(q): c = ((q[:, 0] - E0) * 2).astype(int); r = ((N1 - q[:, 1]) * 2).astype(int); m = (c >= 0) & (c < W) & (r >= 0) & (r < H); return m, r[m] * W + c[m]
    g = P[(P[:, 4] == 2) & (P[:, 5] == 1)]; m, i = cell(g); n = np.bincount(i, minlength=W * H).reshape(H, W)
    near = tuple(ndimage.distance_transform_edt(n == 0, return_distances=False, return_indices=True))
    mean = lambda v: (np.bincount(i, v[m], W * H).reshape(H, W) / np.maximum(n, 1))[near]
    I, Z = mean(g[:, 3]), mean(g[:, 2])
    q = P[P[:, 4] != 7]; m, i = cell(q); top = np.full(W * H, -1e9); np.maximum.at(top, i, q[m, 2]); top = top.reshape(H, W)
    return I.astype(np.float32), Z.astype(np.float32), np.where(top > -1e8, top - Z, 0).astype(np.float32)


def measure():
    import pyproj, xml.etree.ElementTree as ET
    from PIL import Image, ImageDraw
    tr = pyproj.Transformer.from_crs(4326, 26910, always_xy=True); root = ET.parse(CACHE + "/laguna.osm").getroot()
    N = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    WY = {w.get("id"): ([x.get("ref") for x in w.iter("nd")], {t.get("k"): t.get("v") for t in w.iter("tag")}) for w in root.iter("way")}
    utm = lambda p: np.c_[tr.transform(*np.array(p, float).T)]
    way = lambda i: utm([N[r] for r in WY[i][0]])
    I, GZ, CH = rasters()
    at = lambda A, e, n, o=1: ndimage.map_coordinates(A, [(N1 - np.atleast_1d(n)) * 2 - 0.5, (np.atleast_1d(e) - E0) * 2 - 0.5], order=o, mode="nearest")
    wrap = lambda a, s: ndimage.gaussian_filter1d(a, s, axis=0, mode="wrap")
    def evenly(p, closed=True):
        p = np.r_[p, p[:1]] if closed else p; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; m = int(round(s[-1] / 2)) * 2; k = np.arange(m) * s[-1] / m
        return np.c_[np.interp(k, s, p[:, 0]), np.interp(k, s, p[:, 1])], s[-1]
    def right(p): t = np.roll(p, -1, 0) - np.roll(p, 1, 0); t /= np.hypot(*t.T)[:, None]; return np.c_[t[:, 1], -t[:, 0]]
    # --- the road: the map's line, then the middle of the asphalt the laser sees
    ids = []
    for i in LAP: ids += WY[i][0][1:] if ids else WY[i][0]
    p, _ = evenly(utm([N[r] for r in ids[:-1]])); s0 = int(np.hypot(*(p - utm([START])[0]).T).argmin()); p = wrap(np.roll(p, -s0, 0), 3.0)
    o = np.arange(-25, 25.01, 0.25); nr = right(p); S = at(I, p[:, :1] + nr[:, :1] * o, p[:, 1:] + nr[:, 1:] * o); G = np.gradient(ndimage.gaussian_filter(S, (2, 0.8), mode=("wrap", "nearest")), axis=1)
    def edge(sd):
        # the strongest step from dark to bright going outward, 3.2 to 9 m from the line, followed round the lap without jumps
        sel = np.flatnonzero((o * sd >= 3.2) & (o * sd <= 9)); g = G[:, sel] * sd; c = -(np.clip(g / np.percentile(g, 98), -0.5, 1.3) - 0.02 * np.abs(np.abs(o[sel]) - 5.9)); n, m = c.shape
        D = c[0].copy(); back = []
        for row in np.r_[c[1:], c, c]:
            a = np.stack([D, np.r_[1e9, D[:-1] + 0.35], np.r_[D[1:] + 0.35, 1e9]]); k = a.argmin(0); back.append(np.arange(m) + np.array([0, -1, 1])[k]); D = a.min(0) + row
        j = int(D.argmin()); out = [j]
        for b in back[::-1]: j = b[j]; out.append(j)
        return wrap(ndimage.median_filter(o[sel][np.array(out[::-1])[n:2 * n]], 15, mode="wrap"), 5.0)
    l, r = edge(-1), edge(1); p = wrap(p + nr * ((l + r) / 2)[:, None], 4.0); hw = np.clip(r - l, 9.0, 14.0) / 2
    k = np.arange(len(p)); q, L = evenly(p); hw = np.interp(np.arange(len(q)) * len(p) / len(q), k, hw, period=len(p)); p = q; n = len(p); nr = right(p)
    print("lap %.0f m, %.1f to %.1f m wide" % (L, hw.min() * 2, hw.max() * 2))
    # its height and its tilt: a straight line fitted across the asphalt at every metre
    u = np.linspace(-1, 1, 23); X = u * (hw - 0.8)[:, None]; Z = at(GZ, p[:, :1] + nr[:, :1] * X, p[:, 1:] + nr[:, 1:] * X)
    Z = ndimage.median_filter(Z, (7, 1), mode="wrap"); bank = ((Z - Z.mean(1, keepdims=True)) * X).sum(1) / (X * X).sum(1); y = Z.mean(1)
    # under a bridge the laser has no ground (or the deck): those few metres are run straight across
    bad = (np.abs(y - ndimage.median_filter(y, 61, mode="wrap")) > 0.9 + 30 * np.abs(ndimage.gaussian_filter1d(np.gradient(ndimage.median_filter(y, 61, mode="wrap")), 20, mode="wrap"))) | (np.abs(Z - np.median(Z, 1, keepdims=True) - bank[:, None] * X).max(1) > 0.5)
    bad = ndimage.binary_dilation(bad, iterations=3); ok = np.flatnonzero(~bad); print("bridged over:", sorted({int(a) // 10 * 10 for a in np.flatnonzero(bad)})); y = np.interp(np.arange(n), ok, y[ok], period=n); bank = np.interp(np.arange(n), ok, bank[ok], period=n)
    bank = wrap(bank, 6.0); y = wrap(y, 4.0)
    print("height %.1f to %.1f m, tilt %.1f%% to %.1f%%, steepest %.1f%% down, %.1f%% up" % (y.min(), y.max(), bank.min() * 100, bank.max() * 100, -np.gradient(y).min() * 100, np.gradient(y).max() * 100), "at", np.gradient(y).argmin(), np.gradient(y).argmax(), bank.argmin(), bank.argmax())
    hd = np.unwrap(np.arctan2(*(np.roll(p, -1, 0) - p).T[::-1])); d = np.diff(np.r_[hd, hd[0] + (2 * math.pi) * round((hd[-1] - hd[0]) / (2 * math.pi))]); kap = wrap(d, 5.0)      # + is to the left
    kerb = np.zeros(n, int)
    for sg, inn, out in ((1, 1, 2), (-1, 2, 1)):
        lab, m = ndimage.label(np.r_[kap, kap] * sg > 0.0085)
        for j in range(1, m + 1):
            w_ = np.flatnonzero(lab == j)
            if w_[0] >= n or len(w_) < 14: continue
            a, b = w_[0], w_[-1]; c = (a + b) // 2
            for v in range(a + (c - a) // 3, b - (b - c) // 3 + 1): kerb[v % n] |= inn
            for v in range(a - 34, a - 6): kerb[v % n] |= out
            for v in range(b - 8, b + 42): kerb[v % n] |= out
    # --- what the ground is
    def paint(polys, w_=0):
        im = Image.new("L", (W, H), 0); dr = ImageDraw.Draw(im)
        for q in polys: q = [((e - E0) * 2, (N1 - v) * 2) for e, v in q]; dr.line(q, fill=1, width=w_) if w_ else dr.polygon(q, fill=1)
        return np.asarray(im, bool)
    def clean(M, a): M = ndimage.binary_opening(ndimage.binary_closing(M, iterations=2), iterations=2); lb, _ = ndimage.label(M); c = np.bincount(lb.ravel()) >= a * 4; c[0] = False; return c[lb]
    me = ndimage.uniform_filter(I, 7); rough = np.sqrt(np.maximum(ndimage.uniform_filter(I * I.astype(np.float64), 7) - me.astype(np.float64) ** 2, 0)); Im = ndimage.median_filter(I, 7)
    veg = ndimage.median_filter(CH, 3); lakes = {"Laguna Seca": "60116195", "west": "60116196", "east": "60116199", "pond": "640438828"}
    water = paint([way(i) for i in lakes.values()]); house = ndimage.binary_dilation(paint([way(i) for i, (_, t) in WY.items() if "building" in t]), iterations=3)
    brush = ndimage.gaussian_filter(((CH > 0.35) & (CH < 2.2)).astype(np.float32), 5) > 0.3
    far = np.ones((H, W), bool); far[((N1 - p[:, 1]) * 2).astype(int), ((p[:, 0] - E0) * 2).astype(int)] = False; far = ndimage.distance_transform_edt(far) / 2
    asph = clean((Im < 32500) & (rough < 5200) & ~ndimage.binary_dilation(veg > 2, iterations=2) & ~water & (~brush | (far < 30)), 80)
    bright = clean((ndimage.median_filter(I, 11) > 51500) & (veg < 1.5) & ~water & ~house & (far < 75), 90)
    cls = np.zeros((H, W), np.uint8); cls[brush & (far > 14)] = BRUSH_; cls[bright] = DIRT_; cls[bright & (far < 48)] = GRAVEL_; cls[asph] = ASPHALT_; cls[water] = WATER_
    cls[paint([way(i) for i, (_, t) in WY.items() if t.get("highway") in ("track", "path")], 5) & (cls == 0)] = DIRT_
    Image.fromarray(cls[1::2, 1::2]).save(os.path.join(HERE, "laguna-ground.png"), optimize=True)
    # --- trees: the tops of the canopy, each with its height and the reach of its crown
    C = ndimage.gaussian_filter(np.where(house | (far < 7), 0, np.minimum(CH, 30)), 1.6); top = (C == ndimage.maximum_filter(C, 11)) & (C > 2.1); wires = ndimage.uniform_filter((CH > 2).astype(np.float32), 9)
    trees = []
    for a, b in zip(*np.nonzero(top)):
        if wires[a, b] < 0.34: continue      # a pole, a fence or a bridge: nothing round it
        h = float(CH[max(0, a - 2):a + 3, max(0, b - 2):b + 3].max()); trees.append([round(E0 + b / 2 + 0.25, 1), round(N1 - a / 2 - 0.25, 1), round(min(h, 24), 1)])
    br = [i for i, (_, t) in WY.items() if t.get("bridge") and i in ("60116327", "60116334", "773078647", "109793072", "459576002")]
    from shapely.geometry import LineString, Point, Polygon
    lines = [LineString(way(i)) for i in br]; trees = [t for t in trees if all(z.distance(Point(t[:2])) > 7 for z in lines)]
    # --- barriers, and a gate across each gap a car could leave by
    r1 = lambda q, d_=1: [[round(float(a), d_), round(float(b), d_)] for a, b in q]
    walls = []; fences = [way(i) for i, (_, t) in WY.items() if t.get("barrier") == "fence" and LineString(way(i)).distance(Point(*p[0])) < 900]
    for i, (_, t) in WY.items():
        if t.get("barrier") != "wall": continue
        q = way(i); z = LineString(q); v = np.array([z.interpolate(a).coords[0] for a in np.arange(0, z.length, 1.0)]); hh = at(ndimage.maximum_filter(CH, 3), *v.T, 0)
        near = np.hypot(*(p[:, None] - q[None]).transpose(2, 0, 1)); k_ = near.argmin(0); gap = near.min(0)
        for a in np.nonzero(gap < hw[k_] + 0.5)[0]: q[a] = p[k_[a]] + (q[a] - p[k_[a]]) / max(gap[a], 0.1) * (hw[k_[a]] + 0.5)      # map and survey differ by up to a metre: no barrier stands on the road
        pits = t.get("area") and gap.min() < 6.5 and min(k_[gap.argmin()], n - k_[gap.argmin()]) < 250      # along the start the mapped outline is the pit wall: concrete, not tyres
        walls.append({"k": "w" if pits else "t" if t.get("area") else "c", "p": r1(q, 2), **({"f": 1} if np.mean((hh > 2.2) & (hh < 4.2)) > 0.07 else {})})
    shp = [LineString(w_["p"]) for w_ in walls] + [LineString(q) for q in fences]; gates = []
    for j, w_ in enumerate(walls):
        ends = (w_["p"][0], w_["p"][-1])
        if w_["k"] in "tw": q = np.array(w_["p"]); dd = np.hypot(q[:, None, 0] - q[:, 0], q[:, None, 1] - q[:, 1]); ends = [w_["p"][v] for v in np.unravel_index(dd.argmax(), dd.shape)]
        for e in ends:
            z = Point(e); best = min(((s_.distance(z), a) for a, s_ in enumerate(shp) if a != j), default=None)
            if best and 0.3 < best[0] < 16:
                f = shp[best[1]].interpolate(shp[best[1]].project(z)).coords[0]
                if min(np.hypot(*(p - (np.array(e) + f) / 2).T)) > 8: gates.append({"k": "g", "p": r1([e, f], 2)})
    walls += gates; walls += [{"k": "f", "p": r1(q, 2)} for q in fences]
    # can anything still get out? Flood the ground from the road and see how far it runs
    M = paint([w_["p"] for w_ in walls], 2); lb, _ = ndimage.label(~M); inside = lb == lb[int((N1 - p[200, 1]) * 2), int((p[200, 0] - E0) * 2)]
    leak = inside & (far > 110); print("%d barriers, %d gates; ground reached more than 110 m from the road: %.1f ha" % (len(walls) - len(gates), len(gates), leak.sum() / 4e4))
    Image.fromarray((inside * 160 + M * 95).astype(np.uint8)).save(CACHE + "/laguna-inside.png")
    # --- buildings with the heights the laser found, bridges, water, the pit lane
    builds = []
    for i, (_, t) in WY.items():
        if "building" not in t: continue
        q = way(i); z = Polygon(q)
        if z.distance(LineString(p)) > 330 or not (E0 < q[0, 0] < E0 + W / 2 and N1 - H / 2 < q[0, 1] < N1): continue
        m = paint([q]); h = float(np.percentile(CH[m], 80)) if m.any() else 3; builds.append({"k": t["building"], "h": round(max(h, 2.4), 1), "p": r1(q[:-1]), **({"n": t["name"]} if "name" in t else {})})
    bridges = []
    for i in br:
        q = way(i); z = LineString(q); v = np.array([z.interpolate(a).coords[0] for a in np.linspace(0, z.length, 41)]); nn = np.array([-(q[-1] - q[0])[1], (q[-1] - q[0])[0]]) / np.hypot(*(q[-1] - q[0]))
        deck = [float(np.median([at(CH + GZ, *(a + nn * f), 0) for f in (-0.5, 0, 0.5)])) for a in v]
        bridges.append({"id": i, "k": "road" if WY[i][1]["highway"] != "footway" else "foot", "p": r1(q), "y": [round(float(a), 1) for a in np.array(deck)[::4]]})
    wl = {k_: {"p": r1(way(i)), "y": round(float(np.percentile(at(GZ, *way(i).T), 30)), 1)} for k_, i in lakes.items()}
    out = {"lap": {"e": [round(float(a), 2) for a in p[:, 0]], "n": [round(float(a), 2) for a in p[:, 1]], "hw": [int(round(a * 100)) for a in hw], "y": [int(round(a * 100)) for a in y], "bank": [int(round(a * 1000)) for a in bank], "kerb": "".join(map(str, kerb))},
           "walls": walls, "trees": trees, "builds": builds, "bridges": bridges, "lakes": wl, "pit": {"p": r1(way("109859349"), 2), "y": [round(float(a), 2) for a in at(GZ, *way("109859349").T)]}}
    json.dump(out, open(os.path.join(HERE, "laguna.json"), "w"), separators=(",", ":"))
    print("%d trees, %d buildings, bridges" % (len(trees), len(builds)), [(b["id"], b["k"], b["y"]) for b in bridges], {k_: v["y"] for k_, v in wl.items()})
    print([(b["k"], b["h"], b.get("n")) for b in builds])

    inv = pyproj.Transformer.from_crs(26910, 4326, always_xy=True).transform; k = np.r_[np.arange(n - LEAD, n), np.arange(0, n)][::4]
    T = {"name": "Laguna Seca", "state": "TRK", "difficulty": 3, "stages": [], "paved": True, "laguna": True, "lidar": True, "snap": False, "obstacles": False, "biome": "prairie", "look": "golden", "width": 11.4, "corridor": 190, "picture": 0.5,
         "line": [[round(float(a), 6) for a in inv(*p[j])] for j in k], "sections": [["Start and finish", *START]] + [list(q) for q in SECTIONS],
         "source": "OpenStreetMap contributors; USGS 1 m elevation and the 2018 airborne laser survey (CA FEMA Z4)",
         "note": "The road's line, width, camber and hills, the run-offs, trees and barriers are the surveyed ones. The survey is from 2018: the 2023 start and finish bridge is placed by its published size.",
         "blurb": "California's hilltop road course, 2.2 miles and eleven turns. Brake blind over the crest, then drop five storeys through the Corkscrew."}
    f = os.path.join(HERE, "tracks.json"); J = json.load(open(f)); J["k11"] = T; open(f, "w").write(json.dumps(J, ensure_ascii=False, separators=(",", ":")))


class Land:
    """The measured road and ground in the trail's own metres, for bake.py. The line starts LEAD metres before the start line, goes once round
    and runs on over its own beginning (TAIL metres past the finish), so the grid, the start and the finish are all on it."""
    def __init__(self, T, tr, e_org, n_org):
        from PIL import Image
        self.D = D = json.load(open(os.path.join(HERE, "laguna.json"))); self.e, self.n = e_org, n_org; L = D["lap"]; self.M = m = len(L["e"])
        k = np.arange(-LEAD, m + TAIL) % m; pick = lambda a: np.array(a, float)[k]
        self.px = pick(L["e"]) - e_org; self.pz = -(pick(L["n"]) - n_org); self.y = pick(L["y"]) / 100; self.hw = pick(L["hw"]) / 100; self.bank = pick(L["bank"]) / 1000; self.kerb = [L["kerb"][j] for j in k]
        self.cls = np.array(Image.open(os.path.join(HERE, "laguna-ground.png"))); self.lakes = [{"name": a if a[0].isupper() else None, "y": w_["y"], "p": self.xz(w_["p"])} for a, w_ in D["lakes"].items()]
        self.start, self.finish = LEAD, LEAD + m
    def xz(self, p): return [[round(a - self.e, 2), round(self.n - b, 2)] for a, b in p]
    def at(self, X, Z):
        """The kind of ground at a spot (1 m squares); -1 outside the survey."""
        c = np.round(X + self.e - E0 - 0.5).astype(int); r = np.round(N1 - (self.n - Z) - 0.5).astype(int); ok = (c >= 0) & (r >= 0) & (c < self.cls.shape[1]) & (r < self.cls.shape[0]); out = np.full(X.shape, -1)
        out[ok] = self.cls[r[ok], c[ok]]; return out
    def tile(self, X, Z, h, hw, d, cls, veg, slope, C):
        """Ground types and growth for one tile. C: the bake's numbers for grass, asphalt, gravel, dirt, rock, sand and lake bed."""
        k = self.at(X, Z); inn = k >= 0
        cls[:] = np.where(slope > 36, C["rock"], C["grass"]); veg[:] = np.where(inn, np.where(k == BRUSH_, 0.62, 0.0), veg)
        for a, b in ((ASPHALT_, "asphalt"), (GRAVEL_, "gravel"), (DIRT_, "dirt"), (WATER_, "bed")): cls[k == a] = C[b]
        edge = (d < hw + 3.2) & (cls == C["asphalt"]) & (ndimage.uniform_filter((k == ASPHALT_).astype(float), 9) < 0.72); cls[edge & (d > hw + 0.6)] = C["dirt"]      # the worn strip beside the road, not a run-off
        cls[d < hw + 0.6] = C["asphalt"]; veg[(d < hw + 12) | (cls == C["asphalt"])] = 0; veg[k == WATER_] = 0
        return np.where(k == WATER_, h - 1.4, h)
    def meta(self, height):
        """`height(x, z)`: the finished ground. What is drawn stands on it, so its height goes along: the game builds all this before the ground is in."""
        D = self.D; y = lambda q: round(height(*q), 2)
        def along(p, gap=4.0):      # a barrier's points, close enough together to follow the ground
            out = []
            for a, b in zip(p, p[1:]): c = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); out += [[round(a[0] + (b[0] - a[0]) * j / c, 2), round(a[1] + (b[1] - a[1]) * j / c, 2)] for j in range(c)]
            return [[*q, y(q)] for q in out + [list(p[-1])]]
        return {"lap": self.M // 2, "start": self.start, "finish": self.finish, "bank": [int(round(a * 1000)) for a in self.bank[::2]], "hw": [int(round(a * 100)) for a in self.hw[::2]], "kerb": "".join(self.kerb[::2]), "picture": 0.5,
                "lakes": self.lakes, "speedway": {"walls": [{**w_, "p": along(self.xz(w_["p"]))} for w_ in D["walls"]], "trees": [[*self.xz([t[:2]])[0], t[2]] for t in D["trees"]],
                "builds": [{**b, "p": [[*q, y(q)] for q in self.xz(b["p"])]} for b in D["builds"]], "bridges": [{**b, "p": [[*q, y(q)] for q in self.xz(b["p"])]} for b in D["bridges"]]}}


if __name__ == "__main__":
    what = sys.argv[1:] or ["measure"]
    if "points" in what: points()
    if "measure" in what: measure()
