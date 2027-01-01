"""The Top Gear test track at Dunsfold Aerodrome, Surrey (track k12), from public survey data and the map. Two jobs:

  python3 tools/rig-hero/dunsfold.py measure    writes dunsfold.json, dunsfold-ground.png and the k12 entry of tracks.json
  python3 tools/rig-hero/bake.py k12            bakes it; bake.py asks `Land` (below) for the road and the ground

Both need the files in RH_CACHE/dunsfold, none of them kept in the repository:
  osm.xml   api.openstreetmap.org/api/0.6/map?bbox=-0.556,51.106,-0.518,51.126
  dtm.npy   the ground's height each metre (UTM 30N): the Environment Agency's 2 m airborne laser survey, as the public elevation tiles carry it
  chm.npy   the height of the trees each metre: Meta and WRI's global canopy height map (1 m)
  ovt-b.pkl buildings with a height, from Overture Maps (most of those heights are read off pictures by Microsoft)
What is measured and what is a rule:
  the map's  the lap's line and the names of its corners, runways, grass, woods, aprons, service roads, buildings, fences, the
             outlines of the three parked Boeing 747s, and a short wall on the inside of Chicago, where the tyres stand
  measured   the ground's height and tilt, the trees and how high each is, the width of the perimeter road (between the mapped grass edges)
  rules      the width of the course where it crosses the open runways (12 m), the stacks of tyres, cones and painted lines (photographs
             show all three; no survey places them), the height of the 33 of 90 buildings Overture has none for (by size)
The lap crosses itself twice, on the flat. So its height and tilt come from one even surface, which the ground is given too (`flush`).
"""
import functools, json, math, os, pickle, sys
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), "rh-data")), "dunsfold")
E0, N1, W, H = 671023, 5666820, 3000, 2300      # the window's north-west corner (UTM 30N) and its size in metres
LEAD, TAIL = 110, 40
# the lap in the order it is driven, by the map's way numbers; r: drawn the other way
LAP = [("22740179", "r"), ("68045749", ""), ("68045744", ""), ("68045740", ""), ("68920300", ""), ("68045732", ""), ("68045748", ""), ("68045735", ""), ("68045731", ""), ("68045737", ""), ("68045745", ""), ("68045751", "")]
NAMES = {"68045749": "Crooner Curves", "68045744": "Willson", "68045740": "Chicago", "68045732": "Hammerhead", "68045735": "Follow Through", "68045737": "Bentley", "68045745": "Bacharach", "68045751": "Gambon"}
JETS = ["324977151", "1374547583", "1374547584"]
JET_FEET = [(27.3, 0, 1.6, 1.2)] + [(a, o, 3.0, 1.8) for a, o in ((-1.0, 5.5), (-1.0, -5.5), (-4.4, 1.9), (-4.4, -1.9))] + [(a, o, 5.0, 2.4) for a, o in ((8.5, 11.9), (8.5, -11.9), (0.8, 20.8), (0.8, -20.8))]      # wheels and engines: metres ahead of the middle, to the right, long, wide (js/airfield.js draws them there)
ASPHALT_, CONCRETE_, GRAVEL_, WATER_, WOOD_, GRASS_ = 1, 2, 3, 4, 5, 0


@functools.lru_cache
def grid(name): return np.load(os.path.join(CACHE, name + ".npy"))
def sample(A, e, n, o=1): return ndimage.map_coordinates(A, [N1 - np.asarray(n, float) - 0.5, np.asarray(e, float) - E0 - 0.5], order=o, mode="nearest")
def surface(): return ndimage.gaussian_filter(grid("dtm").astype(np.float64), 5.0)      # the even surface of the paved ground


def measure():
    import pyproj, xml.etree.ElementTree as ET
    from PIL import Image, ImageDraw
    from shapely.geometry import LineString, Point, Polygon
    tr = pyproj.Transformer.from_crs(4326, 32630, always_xy=True); root = ET.parse(CACHE + "/osm.xml").getroot()
    N = {n.get("id"): tr.transform(float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    WY = {w.get("id"): ([x.get("ref") for x in w.iter("nd") if x.get("ref") in N], {t.get("k"): t.get("v") for t in w.iter("tag")}) for w in root.iter("way")}
    way = lambda i: np.array([N[r] for r in WY[i][0]])
    def paint(items):      # polygons, or lines with a width, as a mask
        im = Image.new("L", (W * 2, H * 2), 0); dr = ImageDraw.Draw(im)
        for q, w_ in items:
            q = [((e - E0) * 2, (N1 - v) * 2) for e, v in q]
            if w_: dr.line(q, fill=1, width=int(w_ * 2)); [dr.ellipse([x - w_, y - w_, x + w_, y + w_], fill=1) for x, y in q]
            else: dr.polygon(q, fill=1)
        return ndimage.uniform_filter(np.asarray(im, np.float32), 2)[1::2, 1::2] >= 0.5
    grass = paint([(way(i), 0) for i, (_, t) in WY.items() if t.get("landuse") == "grass" and len(WY[i][0]) > 3])
    # --- the lap: the map's line, end to end
    pts, marks = [], []
    for i, rev in LAP:
        q = way(i); q = q[::-1] if rev else q
        if pts: assert np.hypot(*(q[0] - pts[-1])) < 0.5, (i, q[0], pts[-1])
        marks.append((i, q[0], float(np.hypot(*np.diff(np.array(pts), axis=0).T).sum()) if pts else 0.0)); pts += list(q[1:] if pts else q)
    assert np.hypot(*(pts[0] - pts[-1])) < 0.5
    wrap = lambda a, s: ndimage.gaussian_filter1d(a, s, axis=0, mode="wrap")
    def evenly(p):
        p = np.r_[p, p[:1]]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; m = int(round(s[-1] / 2)) * 2; k = np.arange(m) * s[-1] / m
        return np.c_[np.interp(k, s, p[:, 0]), np.interp(k, s, p[:, 1])], s[-1]
    def right(p): t = np.roll(p, -1, 0) - np.roll(p, 1, 0); t /= np.hypot(*t.T)[:, None]; return np.c_[t[:, 1], -t[:, 0]]
    p, L0 = evenly(np.array(pts[:-1])); p = wrap(p, 5.0); p, L1 = evenly(p)
    # --- paved ground: the runways at their published width, the aprons, and every mapped road; then the grass the map cuts out of it
    rw = way("236829962"); u = (rw[0] - rw[-1]) / np.hypot(*(rw[0] - rw[-1])); west = rw[0] if rw[0][0] < rw[-1][0] else rw[-1]; u = u if (west == rw[0]).all() else -u
    u_ = u; ext = [west + u * a for a in (-5, 205)]
    nw = np.array([E0 + 905.0, N1 - 1122.0]); se = np.array([E0 + 1995.0, N1 - 1577.0])
    runs = [(rw, 45), (ext, 45), ([nw, se], 45)]
    old = [(way(i), 45) for i, (_, t) in WY.items() if t.get("disused:aeroway") == "runway"]
    roads = [(way(i), 12 if i == "675897470" else 14 if i == "227844637" else 10 if i == "190496577" else 6) for i, (_, t) in WY.items() if t.get("highway") in ("service", "unclassified") and t.get("disused:aeroway") != "runway" and len(WY[i][0]) > 1]
    aprons = [(way(i), 0) for i, (_, t) in WY.items() if t.get("aeroway") in ("apron", "helipad")]
    lap = [(np.r_[p, p[:1]], 24)]; yard = []      # (between the hangars it is all hard standing: what the map leaves between its grass and its buildings)
    yard = [([(E0 + a, N1 - b) for a, b in q], 0) for q in ([(1120, 905), (1225, 860), (1420, 760), (1560, 690), (1700, 600), (1890, 530), (2010, 560), (1960, 660), (1760, 760), (1580, 830), (1440, 890), (1290, 950), (1180, 985)], [(900, 950), (1030, 935), (1030, 1000), (930, 1010)])]
    wood = paint([(way(i), 0) for i, (_, t) in WY.items() if t.get("natural") == "wood" and len(WY[i][0]) > 3])
    hard = ((paint(runs + lap + yard) & ~grass) | paint(roads) | paint(aprons) | (paint(old) & ~grass)) & ~(wood & ~paint(roads))
    cls = np.zeros((H, W), np.uint8); cls[wood] = WOOD_; cls[hard] = ASPHALT_
    cls[paint(old + [([nw + (se - nw) * 0.24, se], 45)]) & hard & ~paint(runs[:2]) & ~paint([(np.r_[p, p[:1]], 13)])] = CONCRETE_; cls[paint(aprons) & hard] = CONCRETE_
    cls[paint([(way(i), 3.4) for i, (_, t) in WY.items() if t.get("highway") == "track"]) & (cls != ASPHALT_)] = GRAVEL_
    cls[paint([(way(i), 0) for i, (_, t) in WY.items() if t.get("natural") == "water" and len(WY[i][0]) > 3])] = WATER_
    Image.fromarray(cls).save(os.path.join(HERE, "dunsfold-ground.png"), optimize=True)
    # --- where the course is a road between grass edges, its line is the middle of it and its width the road's own
    o = np.arange(-20, 20.01, 0.25); soft = ndimage.gaussian_filter((cls == ASPHALT_).astype(np.float32) + (cls == CONCRETE_), 0.6)
    for it in range(2):
        nr = right(p); S = sample(soft, p[:, :1] + nr[:, :1] * o, p[:, 1:] + nr[:, 1:] * o) > 0.5; c = len(o) // 2
        r = np.array([np.argmin(np.r_[s[c:], False]) for s in S]) * 0.25; l = np.array([np.argmin(np.r_[s[c::-1], False]) for s in S]) * 0.25
        l, r = [ndimage.median_filter(a, 21, mode="wrap") for a in (l, r)]; lane = (l + r) < 19
        want = np.where(lane, (r - l) / 2, np.where(r < 7, r - 7, np.where(l < 7, 7 - l, 0))); hw = np.where(lane, np.clip((l + r) / 2 - 0.35, 3.8, 6), 6.0)
        bend = wrap(np.hypot(*(np.roll(nr, -1, 0) - nr).T), 12.0); bend = np.clip((bend - 0.003) / 0.006, 0, 1); off = wrap(ndimage.median_filter(want, 61, mode="wrap"), 22.0) * (1 - bend) + wrap(ndimage.median_filter(want, 15, mode="wrap"), 9.0) * bend      # (gently along a straight, closely round a bend)
        p = p + nr * off[:, None]; hw = wrap(ndimage.median_filter(hw, 61, mode="wrap"), 20.0); m0 = len(p); p, L = evenly(wrap(p, 2.5)); hw = np.interp(np.arange(len(p)) * m0 / len(p), np.arange(m0), hw, period=m0)
    n = len(p); nr = right(p); start = p[0]
    print("lap %.0f m (the map's line %.0f m), %.1f to %.1f m wide" % (L, L0, hw.min() * 2, hw.max() * 2))
    Z = surface(); y = sample(Z, *p.T); X = np.linspace(-1, 1, 9) * hw[:, None]; Q = sample(Z, p[:, :1] + nr[:, :1] * X, p[:, 1:] + nr[:, 1:] * X); bank = wrap((Q * X).sum(1) / (X * X).sum(1), 3.0); y = wrap(y, 2.0)
    print("height %.1f to %.1f m, tilt %.1f%% to %.1f%%, grade %.1f%% to %.1f%%" % (y.min(), y.max(), bank.min() * 100, bank.max() * 100, np.gradient(y).min() * 100, np.gradient(y).max() * 100))
    hd = np.unwrap(np.arctan2(*(np.roll(p, -1, 0) - p).T[::-1])); d = np.diff(np.r_[hd, hd[0] + (2 * math.pi) * round((hd[-1] - hd[0]) / (2 * math.pi))]); kap = wrap(d, 4.0)
    near = lambda q: int(np.hypot(*(p - np.asarray(q)).T).argmin())
    # where the lap crosses itself: the distance along at each pass
    cross = []
    for i in range(0, n, 2):
        far = np.abs((np.arange(n) - i + n // 2) % n - n // 2) > 120; dd = np.hypot(*(p - p[i]).T); dd[~far] = 1e9; j = int(dd.argmin())
        if dd[j] < 1.6 and i < j and all(abs(i - a) > 60 for a, _ in cross): cross.append((i, j))
    print("crosses itself at", cross)
    sec = []; at = []
    for i, a, s_ in marks: k = int(s_ / L0 * n); w_ = np.arange(k - 50, k + 51); at.append((i, int(w_[np.hypot(*(p[w_ % n] - a).T).argmin()])))      # (nearest within 50 m of where it should be: the lap passes two of these points twice)
    for (i, k), (_, e) in zip(at, at[1:] + [("", n)]):
        if i not in NAMES: continue
        if i == "68045735": e = at[[a for a, _ in at].index("68045731") + 1][1]
        w_ = np.arange(k, e); v = kap[w_ % n]; j = int(np.abs(v).argmax()); sec.append((NAMES[i], k, int(w_[j]), 1 if v[j] < 0 else -1)); print("  %-16s %5d to %5d m, tightest %.0f m, %s, at %d" % (NAMES[i], k, e, 1 / abs(v[j]), "right" if v[j] < 0 else "left", w_[j]))
    # --- buildings, fences, aircraft
    r1 = lambda q, d_=1: [[round(float(a), d_), round(float(b), d_)] for a, b in q]; ring = LineString(np.r_[p, p[:1]]); builds = []
    from shapely import wkb; from shapely.ops import transform
    known = 0; tall = [(transform(tr.transform, wkb.loads(x["geometry"])), x["height"]) for x in pickle.load(open(CACHE + "/ovt-b.pkl", "rb"))["d"] if x.get("height")]
    for i, (_, t) in WY.items():
        if "building" not in t or len(WY[i][0]) < 4: continue
        q = way(i); z = Polygon(q); a = z.area
        if z.distance(ring) > 420 or a < 20: continue
        over = [(z.buffer(0).intersection(g.buffer(0)).area, h) for g, h in tall if g.intersects(z)]; over = max(over, default=(0, 0)); got = over[0] > 0.3 * a
        b = {"k": "hangar" if a > 1500 else "unit" if a > 250 else "hut", "h": round(max(over[1], 2.4), 1) if got else 9.5 if a > 1500 else 6.5 if a > 500 else 5 if a > 250 else 3, "p": r1(q[:-1])}; known += got
        if "disused:name" in t: b["n"] = t["disused:name"]
        elif t.get("addr:housename") == "Control Tower": b.update(k="tower", h=8.5, n="Control Tower")
        builds.append(b)
    walls = []
    for i, (_, t) in WY.items():
        if t.get("barrier") != "fence" or len(WY[i][0]) < 2: continue
        z = LineString(way(i)).difference(ring.buffer(9)); 
        for g in getattr(z, "geoms", [z]):
            if g.length > 6 and g.distance(ring) < 170: walls.append({"k": "f", "p": r1(g.coords, 2)})
    # --- stacks of tyres (a rule: photographs show them on the inside of these corners, no survey places them). `at`: metres along, side (1 right), metres out from the course's edge
    def along(a, b, sd, out): return [[float(v) for v in p[k % n] + nr[k % n] * sd * (hw[k % n] + out)] for k in range(a, b + 1, 3)]
    clear = lambda q, k0: all(np.hypot(*(p[j] - q)) > hw[j] + 0.8 for j in range(0, n, 2))
    tyres = []; cones = []
    def stack(a, b, sd, out):
        seg = [q for q in along(a, b, sd, out)]; run = []
        for q in seg + [None]:
            if q is not None and clear(np.array(q), 0): run.append(q); continue
            if len(run) > 2: tyres.append({"k": "t", "p": r1(list(LineString(run).buffer(0.66, cap_style=2, join_style=2).exterior.coords), 2)})
            run = []
    apex = {name: (j, sd) for name, _, j, sd in sec}
    spec = {"Chicago": (-32, 34, 2.2), "Hammerhead": (-9, 9, 1.6), "Follow Through": (-16, 16, 2.2), "Bentley": (-10, 10, 1.8), "Bacharach": (-7, 7, 1.8)}
    for name, (a, b, out) in spec.items(): j, sd = apex[name]; stack(j + a, j + b, sd, out)
    for name, (j, sd) in apex.items():      # cones: three before each turn on its outside, and three where it opens out
        for a in (-58, -50, -42, 40, 48, 56):
            k = (j + a) % n; q = p[k] - nr[k] * sd * (hw[k] + 1.1)
            if name not in ("Crooner Curves", "Gambon") and clear(q, k): cones.append(r1([q], 2)[0])
    wall = way("74008798").mean(0); print("the one short wall the map has at the tyres is %.1f m from the Chicago stack" % min(LineString(t["p"]).distance(Point(*wall)) for t in tyres))
    jets = []      # where each 747 stands and which way it points: the line its mapped outline is the same either side of, its nose the end without the tailplane
    for i in JETS:
        q = way(i)[:-1]; z = LineString(np.r_[q, q[:1]]); c = np.array(Polygon(q).centroid.coords[0]); best = (1e9,)
        for a in np.radians(np.arange(0, 180, 0.5)):
            t = np.array([math.cos(a), math.sin(a)]); v = q - c; off = ((v @ [-t[1], t[0]]).max() + (v @ [-t[1], t[0]]).min()) / 2; m = q - 2 * np.outer(v @ [-t[1], t[0]] - off, [-t[1], t[0]]); e = float(np.mean([z.distance(Point(*w_)) for w_ in m]))
            if e < best[0]: best = (e, t, off)
        e, t, off = best; nn = np.array([-t[1], t[0]]); v = q - c - nn * off; u, w_ = v @ t, v @ nn
        if np.abs(w_[u > u.max() - 12]).max() > np.abs(w_[u < u.min() + 12]).max(): t, u = -t, -u
        mid = c + nn * off + t * (u.max() + u.min()) / 2; jets.append({"at": [round(float(a), 2) for a in mid], "to": [round(float(a), 4) for a in t]}); print("747 %s: %.1f m long, %.1f m across, %.2f m from even" % (i, np.ptp(u), np.ptp(w_), e))
    # --- the runway's own paint: a dashed middle line, the bars at each end and its two numbers (the usual sizes)
    A = west + u_ * 190; B = rw[-1] if (west == rw[0]).all() else rw[0]; RL = float(np.hypot(*(B - A))); t = (B - A) / RL; nn = np.array([t[1], -t[0]]); marks_ = []; digits = []
    for a in np.arange(75, RL - 100, 50): marks_.append([A + t * a, A + t * (a + 30), 0.9])
    for k in range(12): o_ = (k - 5.5) * 3.4; marks_ += [[A + t * 6 + nn * o_, A + t * 36 + nn * o_, 1.7], [B - t * 6 + nn * o_, B - t * 36 + nn * o_, 1.7]]
    for o_, t_, txt in ((A, t, "07"), (B, -t, "25")): c = o_ + t_ * 54; m = np.array([t_[1], -t_[0]]); digits.append({"n": txt, "p": r1([c - t_ * 6 - m * 5, c - t_ * 6 + m * 5, c + t_ * 6 + m * 5, c + t_ * 6 - m * 5], 2)})
    # --- concrete: the two old runways and the aprons, cut into squares laid along each so that their slabs can follow the ground
    from shapely.ops import unary_union; from shapely.geometry import box; from shapely import affinity
    solid = lambda i: Polygon(way(i)).buffer(0); cut = unary_union([solid(i) for i, (_, t) in WY.items() if (t.get("landuse") == "grass" or "building" in t) and len(WY[i][0]) > 3] + [LineString(np.r_[[A], [B]]).buffer(22.5, cap_style=2), ring.buffer(6.4)]); slabs = []; done = Polygon()
    beds = [(LineString(q).buffer(22.5, cap_style=2, join_style=2), np.array(q[-1]) - q[0]) for q in [[nw + (se - nw) * 0.24, se + (se - nw) * 0.02]] + [list(q) for q, _ in old]] + [(Polygon(q), u_) for q, _ in aprons]
    def squares(g, ang, out):
        o_ = (float(g.centroid.x), float(g.centroid.y)); f_ = affinity.rotate(g, -ang, origin=o_); x0, y0, x1, y1 = f_.bounds
        for i in np.arange(x0, x1, 12.0):
            for j in np.arange(y0, y1, 11.25):
                todo = [box(i, j, i + 12, j + 11.25)]
                while todo:
                    w_ = todo.pop(); X0, Y0, X1, Y1 = w_.bounds; c = f_.intersection(w_)
                    if c.is_empty: continue
                    # where the ground bends by more than two centimetres under it, four smaller ones
                    u, v = [a.ravel() for a in np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 5))]; gx, gy = X0 + (X1 - X0) * u - o_[0], Y0 + (Y1 - Y0) * v - o_[1]; ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang)); zz = sample(Z, o_[0] + gx * ca - gy * sa, o_[1] + gx * sa + gy * ca)
                    if X1 - X0 > 3.5 and np.abs(zz - (zz[0] * (1 - u) * (1 - v) + zz[4] * u * (1 - v) + zz[20] * (1 - u) * v + zz[24] * u * v)).max() > 0.02: xm, ym = (X0 + X1) / 2, (Y0 + Y1) / 2; todo += [box(X0, Y0, xm, ym), box(xm, Y0, X1, ym), box(X0, ym, xm, Y1), box(xm, ym, X1, Y1)]; continue
                    bits = [q for q in getattr(c, "geoms", [c]) if q.geom_type == "Polygon" and q.area > 0.1]
                    if any(q.interiors for q in bits):      # a hole in it: cut it in two through the hole
                        hole = Polygon([q for q in bits if q.interiors][0].interiors[0]).centroid; todo += [box(X0, Y0, hole.x, Y1), box(hole.x, Y0, X1, Y1)]; continue
                    out += [[r1(list(affinity.rotate(q.simplify(0.06), ang, origin=o_).exterior.coords)[:-1], 2 if q.area < 20 else 1), round(math.radians(ang), 3)] for q in bits]
    for g, t in beds:
        g = g.buffer(0).difference(cut).difference(done).buffer(-0.02)
        if not g.is_empty: done = done.union(g); squares(g, math.degrees(math.atan2(t[1], t[0])), slabs)
    # tarmac: the live runway, the first stretch of the old one, the perimeter road and its mouths, the yards between the hangars
    lawn = unary_union([solid(i) for i, (_, t) in WY.items() if (t.get("landuse") == "grass" or t.get("natural") == "wood" or "building" in t) and len(WY[i][0]) > 3]); tar = []
    g = unary_union([LineString([A, B]).buffer(22.5, cap_style=2), LineString([A, west - u_ * 205]).buffer(22.5, cap_style=2), LineString([nw, se]).buffer(22.5, cap_style=2), ring.buffer(12)] + [Polygon(q).buffer(0) for q, _ in yard]).difference(lawn).union(ring.buffer(6.4)).union(unary_union([LineString(q).buffer(w_ / 2) for q, w_ in roads if LineString(q).distance(ring) < 260]))
    squares(g.difference(done).difference(unary_union([solid(i) for i, (_, t) in WY.items() if "building" in t and len(WY[i][0]) > 3])), math.degrees(math.atan2(u_[1], u_[0])), tar); print("%d pieces of tarmac" % len(tar))
    print("%d pieces of concrete" % len(slabs)); marks_ = [[*r1([a, b], 2), w_] for a, b, w_ in marks_]
    # --- trees
    CH = grid("chm")
    far = np.ones((H, W), bool); far[(N1 - p[:, 1]).astype(int), (p[:, 0] - E0).astype(int)] = False; far = ndimage.distance_transform_edt(far); bm = ndimage.binary_dilation(paint([(way(i), 0) for i, (_, t) in WY.items() if "building" in t and len(WY[i][0]) > 3]), iterations=2)
    C = np.where(hard | bm | (far < 12), 0, CH); g = 8; trees = []      # one tree for each 8 m square with anything over 2.6 m in it, where it stands tallest
    for a, b in zip(*np.nonzero(C[: H // g * g, : W // g * g].reshape(H // g, g, W // g, g).max((1, 3)) > 2.6)):
        q = C[a * g:a * g + g, b * g:b * g + g]; jit = np.random.default_rng(a * 4001 + b).random((g, g)) * 1.5; i, j = np.unravel_index((q + jit).argmax(), q.shape); i, j = a * g + int(i), b * g + int(j)
        if far[i, j] < 330 and CH[i, j] > 2.6: trees.append([E0 + j + 0.5, N1 - i - 0.5, round(float(CH[i, j]), 1)])
    out = {"lap": {"e": [round(float(a), 2) for a in p[:, 0]], "n": [round(float(a), 2) for a in p[:, 1]], "hw": [int(round(a * 100)) for a in hw], "y": [int(round(a * 100)) for a in y], "bank": [int(round(a * 1000)) for a in bank]},
           "walls": walls + tyres, "trees": trees, "builds": builds, "jets": jets, "cones": cones, "cross": cross, "slabs": slabs, "tar": [q for q, _ in tar], "marks": marks_, "digits": digits}
    json.dump(out, open(os.path.join(HERE, "dunsfold.json"), "w"), separators=(",", ":"))
    print("%d trees, %d buildings (%d with a known height), %d fences, %d stacks, %d cones" % (len(trees), len(builds), known, len(walls), len(tyres), len(cones)))
    inv = pyproj.Transformer.from_crs(32630, 4326, always_xy=True).transform; ll = lambda q: [round(float(a), 6) for a in inv(*q)]; k = np.r_[np.arange(n - LEAD, n), np.arange(0, n)][::4]
    T = {"name": "Top Gear Test Track", "state": "TRK", "difficulty": 2, "stages": [], "paved": True, "dunsfold": True, "dem": "dunsfold", "lidar": True, "snap": False, "obstacles": False, "biome": "forest", "look": "airfield", "width": 12, "corridor": 260, "picture": 0.5,
         "line": [ll(p[j]) for j in k], "sections": [["Start and finish", *ll(p[0])]] + [[a, k] for a, k, _, _ in sec],
         "source": "OpenStreetMap contributors; Environment Agency airborne laser survey (2 m); canopy heights by Meta and WRI",
         "note": "The lap, runways, grass, buildings and parked 747s stand where the map has them, on the surveyed ground. Tyre stacks, cones and painted lines are placed by rule.",
         "blurb": "The airfield lap at Dunsfold in Surrey. Flat out past the studio, hard round Hammerhead, foot down through the Follow Through."}
    f = os.path.join(HERE, "tracks.json"); J = json.load(open(f)); J["k12"] = T; open(f, "w").write(json.dumps(J, ensure_ascii=False, separators=(",", ":")))


class Land:
    """The measured road and ground in the trail's own metres, for bake.py (as laguna.Land): the line starts LEAD metres before the start line,
    goes once round and runs TAIL metres on past the finish."""
    def __init__(self, T, tr, e_org, n_org):
        from PIL import Image
        self.D = D = json.load(open(os.path.join(HERE, "dunsfold.json"))); self.e, self.n = e_org, n_org; L = D["lap"]; self.M = m = len(L["e"])
        k = np.arange(-LEAD, m + TAIL) % m; pick = lambda a: np.array(a, float)[k]
        self.px = pick(L["e"]) - e_org; self.pz = -(pick(L["n"]) - n_org); self.y = pick(L["y"]) / 100; self.hw = pick(L["hw"]) / 100; self.bank = pick(L["bank"]) / 1000
        self.cls = np.array(Image.open(os.path.join(HERE, "dunsfold-ground.png"))); self.start, self.finish = LEAD, LEAD + m
        self.even = surface(); self.paved = ndimage.gaussian_filter(ndimage.binary_dilation((self.cls == ASPHALT_) | (self.cls == CONCRETE_), iterations=6).astype(np.float32), 3.0)
    def xz(self, p): return [[round(a - self.e, 2), round(self.n - b, 2)] for a, b in p]
    def tile(self, X, Z, h, hw, d, cls, veg, slope, C):
        """Ground types, growth and height for one tile: the surveyed ground, evened out on and beside the paving."""
        e, n = X + self.e, self.n - Z; c = np.floor(e - E0).astype(int); r = np.floor(N1 - n).astype(int); inn = (c >= 0) & (r >= 0) & (c < W) & (r < H); k = np.zeros(X.shape, int); k[inn] = self.cls[r[inn], c[inn]]
        cls[:] = np.where(slope > 36, C["rock"], C["grass"])
        for a, b in ((ASPHALT_, "asphalt"), (CONCRETE_, "asphalt"), (GRAVEL_, "gravel"), (WATER_, "bed")): cls[k == a] = C[b]
        cls[d < hw] = C["asphalt"]; veg[:] = np.where(inn, np.where(k == WOOD_, 0.5, 0.0), veg); veg[(d < hw + 9) | (cls == C["asphalt"])] = 0
        w = sample(self.paved, e, n); raw = sample(grid("dtm"), e, n); out = raw + (sample(self.even, e, n) - raw) * w
        return np.where(inn, out, h) - 0.9 * (k == WATER_)
    def meta(self, height):
        D = self.D; y = lambda q: round(height(*q), 2); on = lambda p: [[*q, y(q)] for q in self.xz(p)]
        def along(p, gap=4.0):      # a barrier's points, close enough together to follow the ground
            p = self.xz(p); out = []
            for a, b in zip(p, p[1:]): c = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); out += [[round(a[0] + (b[0] - a[0]) * j / c, 2), round(a[1] + (b[1] - a[1]) * j / c, 2)] for j in range(c)]
            return [[*q, y(q)] for q in out + [list(p[-1])]]
        # what a rig runs into, seen or not: the buildings, and under each 747 its wheels and engines
        hull = [{"k": "h", "p": on(b["p"] + b["p"][:1])} for b in D["builds"] if b["h"] > 2]; jets = []
        for j in D["jets"]:
            c, t = np.array(j["at"]), np.array(j["to"]); m = np.array([t[1], -t[0]]); jets.append({"p": on([j["at"]])[0], "to": [j["to"][0], -j["to"][1]]})
            for a, o, l, w_ in JET_FEET: q = [c + t * (a + l * i) + m * (o + w_ * k) for i, k in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5), (-.5, -.5))]; hull.append({"k": "h", "p": on([[float(x) for x in v] for v in q])})
        def line(a, b, w_): q = self.xz([a, b]); k = max(1, round(math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 10)); return {"w": w_, "p": [[*v, y(v)] for v in ([round(q[0][i] + (q[1][i] - q[0][i]) * j / k, 2) for i in (0, 1)] for j in range(k + 1))]}
        return {"lap": self.M // 2, "start": self.start, "finish": self.finish, "flush": 1, "bank": [int(round(a * 1000)) for a in self.bank[::2]], "hw": [int(round(a * 100)) for a in self.hw[::2]], "kerb": "0" * len(self.hw[::2]), "picture": 0.5,
                "speedway": {"airfield": 1, "walls": [{**w_, "p": along(w_["p"])} for w_ in D["walls"]] + hull, "trees": [[*self.xz([t[:2]])[0], t[2]] for t in D["trees"]], "builds": [{**b, "p": on(b["p"])} for b in D["builds"]], "bridges": [],
                             "jets": jets, "cones": on(D["cones"]), "slabs": [[on(q), -a] for q, a in D["slabs"]], "tar": [on(q) for q in D["tar"]], "marks": [line(*q) for q in D["marks"]], "digits": [{"n": q["n"], "p": on(q["p"])} for q in D["digits"]]}}


if __name__ == "__main__":
    if "measure" in (sys.argv[1:] or ["measure"]): measure()
