#!/usr/bin/env python3
"""Rig Hero: bake a city (tools/rig-hero/cities.json) into the files the game loads.

  python3 tools/rig-hero/city.py k20

A city is a square of real streets to drive round freely, with a signposted tour through it. It writes the same
ground files as bake.py (so the game loads it like any trail) plus city.json, which js/city.js draws:
buildings, kerbs and pavements, street markings, trees, lamps, traffic lights and tram rails.

Sources (all public, no key):
  - Streets, trees, lamps, lawns, rails: OpenStreetMap, read from api.openstreetmap.org (© OpenStreetMap contributors, ODbL)
  - Building outlines, heights and roof shapes: Overture Maps buildings and building parts (ovt.py)
  - Ground heights: the open elevation tiles (10 m in the US), smoothed; the ground colour around the city: Sentinel-2

How the ground is made, because js/city.js relies on it: the 8 m grid of heights (in 0.1 m steps) is the street level
everywhere. The 1 m tiles are that grid interpolated, plus KERB inside the blocks. So `world.coarse(x, z)` is the
street level at any point, to the centimetre, and what is drawn on the ground sits at that height.
"""
import os, sys, json, math, glob, hashlib, pickle, time, heapq, importlib
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bake as B
from bake import NEAR, MID, MIDRES, HQ, PACK, DIRT, GRASS, ASPHALT, Terr, smooth, log
import pyproj, requests
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.strtree import STRtree
from shapely.ops import unary_union
from shapely.prepared import prep
import shapely.wkb

KERB = 0.08        # how far the blocks stand above the street in the ground the rig drives on (drawn 0.17)
WALK_ = 3.6        # pavement width inside the kerb, m (a city can give its own: "walk")
DRIVE = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "primary_link", "secondary_link", "tertiary_link"}


def dense_osm(bbox, cdir):
    """A town too thick with nodes for quarters: a 4 by 4 of boxes, and any the API still finds too big cut in four again."""
    w, s, e, n = bbox; out = []; N = 4
    def get(q):
        f = os.path.join(cdir, "osmq_%.5f_%.5f_%.5f_%.5f.xml" % q)
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180)
            if r.status_code == 400:
                a, b, c, d = q; mx, my = (a + c) / 2, (b + d) / 2
                for k in [(a, b, mx, my), (mx, b, c, my), (a, my, mx, d), (mx, my, c, d)]: get(k)
                return
            r.raise_for_status(); open(f, "wb").write(r.content)
        out.append((f, q))
    for i in range(N):
        for j in range(N): get((w + (e - w) * i / N, s + (n - s) * j / N, w + (e - w) * (i + 1) / N, s + (n - s) * (j + 1) / N))
    return out


class Turned:
    """A map projection turned about a point, so that a town's own grid runs square to the map (Manhattan's avenues lie 28.3
    degrees off north). `back`: from the turned plane to longitude and latitude."""
    def __init__(self, tr, e, n, deg, back=False):
        self.t, self.e, self.n, self.back = tr, e, n, back; self.c, self.s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    def transform(self, a, b):
        if self.back: u, v = a - self.e, b - self.n; return self.t.transform(self.e + u * self.c + v * self.s, self.n - u * self.s + v * self.c)
        x, y = self.t.transform(a, b); u, v = x - self.e, y - self.n
        return self.e + u * self.c - v * self.s, self.n + u * self.s + v * self.c


def osm(cfg, cdir):
    """Nodes and ways inside the city's box, fetched in quarters (the API caps a request at 50,000 nodes)."""
    w, s, e, n = cfg["bbox"]; mx, my = (w + e) / 2, (s + n) / 2
    nodes, ways, rels = {}, {}, {}
    if cfg.get("dense"): files = dense_osm(cfg["bbox"], cdir)
    else: files = [(os.path.join(cdir, "osm_%d.xml" % i), q) for i, q in enumerate([(w, s, mx, my), (mx, s, e, my), (w, my, mx, n), (mx, my, e, n)])]
    for f, q in files:
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180); r.raise_for_status()
            open(f, "wb").write(r.content)
        for el in ET.parse(f).getroot():
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), tags)
            elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], tags)
            elif el.tag == "relation": rels[el.get("id")] = ([(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")], tags)
    return nodes, ways, rels


def street_width(t, S={}):
    """Kerb to kerb, from the mapped lanes. Salt Lake's streets are 132 feet between property lines; an old town
    like Boston gives its own figures in cities.json ("streets")."""
    if t.get("name") in S.get("named", {}): return S["named"][t["name"]]
    try: return float(t["width"])
    except Exception: pass
    hw = t["highway"]
    try: lanes = int(t.get("lanes", ""))
    except ValueError: lanes = {"primary": 4, "secondary": 4, "tertiary": 2}.get(hw, 2)
    one = t.get("oneway") == "yes"
    if hw in ("residential", "living_street", "unclassified") and "lanes" not in t: return S.get("minor", 8.0) if hw != "residential" else S.get("residential", 10.0)
    return float(np.clip(lanes * S.get("lane", 3.5) + (S.get("side1", 2.6) if one else S.get("side2", 5.2)), S.get("min", 7), 32))


def level_crossings(streets, nodes):
    """Two streets that cross one above the other (a bridge's ramp over an embankment) share no point on the map. Our cities are
    drawn at one level, so there they get a junction: one new node, put into both."""
    kx = 111320 * math.cos(math.radians(next(iter(nodes.values()))[1])); pt = lambda n_: (nodes[n_][0] * kx, nodes[n_][1] * 110950)
    S = [(k, i, LineString([pt(a), pt(b)])) for k, (nd, t) in streets.items() for i, (a, b) in enumerate(zip(nd, nd[1:])) if a in nodes and b in nodes and a != b]
    T = STRtree([q[2] for q in S]); put = {}; made = []
    for n, (k, i, g) in enumerate(S):
        for m in T.query(g):
            if m <= n: continue
            k2, i2, g2 = S[m]; nd, nd2 = streets[k][0], streets[k2][0]
            if k == k2 or {nd[i], nd[i + 1]} & {nd2[i2], nd2[i2 + 1]} or not g.crosses(g2): continue
            p = g.intersection(g2); own = next((q for q in made if math.hypot(q[1] - p.x, q[2] - p.y) < 0.5), None)
            if not own: own = ("x%d" % len(made), p.x, p.y); made.append(own); nodes[own[0]] = (p.x / kx, p.y / 110950, {})
            put.setdefault(k, []).append((i, g.project(p), own[0])); put.setdefault(k2, []).append((i2, g2.project(p), own[0]))
    for k, L_ in put.items():
        nd = list(streets[k][0])
        for i, d, q in sorted(L_, reverse=True): nd.insert(i + 1, q)
        streets[k] = (nd, streets[k][1])
    log("  %d crossings made level" % len(made))


def h01(*a):
    return int(hashlib.md5(repr(a).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def bake(cid):
    C = json.load(open(os.path.join(HERE, "cities.json")))[cid]
    t0 = time.time(); log("==", cid, C["name"])
    cdir = os.path.join(B.CACHE, C["cache"]); os.makedirs(cdir, exist_ok=True)
    M = importlib.import_module(C["made"]) if C.get("made") else None      # a town put together from parts of a real one (la.py): it has its own way to read the map and the ground
    if M: C["bbox"] = M.bbox(); C["sights"] = M.sights(); C["marks"] = M.DRAWN; C["markStyle"] = M.STYLE
    nodes, ways, rels = M.osm(cdir) if M else osm(C, cdir)
    W_, S_, E_, N_ = C["bbox"]
    for nd, t in [v[:2] for v in ways.values()]:
        if t.get("name") in C.get("plazas", []): t.pop("leisure", None)          # a paved square mapped as a park

    # ---- the street graph and the tour through it
    SW = C.get("streets", {}); WALK = C.get("walk", WALK_)
    ALSO = set(C.get("drives", []))          # park drives closed to cars that the game opens
    def drivable(t):
        if t.get("area") == "yes" or t.get("tunnel") == "yes": return False
        if C.get("flat") and t.get("bridge") not in (None, "no") and t.get("name") not in ALSO: return False      # a street up on a viaduct has no place on a town drawn at one level
        return t.get("highway") in DRIVE or t.get("highway") in C.get("roads", []) or ((t.get("name") in ALSO or t.get("name") in C.get("plazas", [])) and t.get("highway") in ("pedestrian", "service", "unclassified"))
    streets = {k: v for k, v in ways.items() if drivable(v[1])}
    for k in C.get("drop", []): streets.pop(k, None)
    if C.get("cross"): level_crossings(streets, nodes)
    use = {}
    for k, (nd, t) in streets.items():
        if t.get("ghost"): continue          # a way a rig can drive that is not a street: a river bed, a pier (only a made-up town has them)
        for n_ in nd: use[n_] = use.get(n_, 0) + 1
    def named(name): return {n_ for nd, t in streets.values() if (t.get("name") or "").lower() == name.lower() for n_ in nd}
    def main_part():
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        K = sorted(set(G) | {v for q in G.values() for v, _ in q}); at = {k: i for i, k in enumerate(K)}; E = [(at[u], at[v]) for u, q in G.items() for v, _ in q]
        n, lab = connected_components(coo_matrix(([1] * len(E), ([a_ for a_, _ in E], [b_ for _, b_ in E])), shape=(len(K), len(K))), connection="strong"); big = np.bincount(lab).argmax()
        return [k for k in K if lab[at[k]] == big and use.get(k, 0) > 1]
    def corner(a, b):
        if not isinstance(a, str): return min(main_part(), key=lambda k: math.hypot(P[k][0] - loc(a, b)[0], P[k][1] - loc(a, b)[1]))      # a place on the map: the nearest corner that can be driven to and from
        A, Bn = named(a), named(b); both = sorted(A & Bn)
        if both: return both[0]
        # no shared node (a divided street): the closest pair
        best = min(((nodes[p][0] - nodes[q][0]) ** 2 + (nodes[p][1] - nodes[q][1]) ** 2, p) for p in A for q in Bn)
        return best[1]
    TRAIL = C.get("trail")
    lon0, lat0 = M.origin() if M else C["centre"] if C.get("centre") else C["sights"][0][1:3] if TRAIL else C["origin"] if C.get("origin") and not isinstance(C["origin"][0], str) else nodes[corner(*C.get("origin", (C.get("tour") or [0])[0]))][:2]
    zone = int((lon0 + 180) // 6) + 1
    utm = (26900 if lon0 < -30 else 32600) + zone
    tr = pyproj.Transformer.from_crs(4326, utm, always_xy=True); tr_inv = pyproj.Transformer.from_crs(utm, 4326, always_xy=True)
    e0, n0 = tr.transform(lon0, lat0); e_org = math.floor(e0) + 0.5; n_org = math.floor(n0) + 0.5
    if C.get("turn"): tr, tr_inv = Turned(tr, e_org, n_org, C["turn"]), Turned(tr_inv, e_org, n_org, C["turn"], True)
    def loc(lon, lat):
        e, n = tr.transform(lon, lat); return e - e_org, -(n - n_org)
    P = {k: loc(v[0], v[1]) for k, v in nodes.items()}
    bx = [loc(W_, S_), loc(E_, S_), loc(E_, N_), loc(W_, N_)]
    # the city's square, inside the fetched box and on whole 128 m tiles
    X0 = math.ceil(max(bx[0][0], bx[3][0]) / NEAR) * NEAR; X1 = math.floor(min(bx[1][0], bx[2][0]) / NEAR) * NEAR
    Z0 = math.ceil(max(bx[2][1], bx[3][1]) / NEAR) * NEAR; Z1 = math.floor(min(bx[0][1], bx[1][1]) / NEAR) * NEAR
    if C.get("span"): X0, Z0, X1, Z1 = C["span"]; bx = [(X0 - 250, Z1 + 250), (X1 + 250, Z1 + 250), (X1 + 250, Z0 - 250), (X0 - 250, Z0 - 250)]      # a turned town gives its square itself
    if M: X0, Z0 = -M.MID_V[0], M.MID_V[1] - M.H; X1, Z1 = X0 + M.W, Z0 + M.H
    def to_loc(g):          # a shape of the made-up map, in the game's own measure
        from shapely.ops import transform as stf
        return stf(lambda x, y: (np.asarray(x) + M.E0 - e_org, -(np.asarray(y) + M.N0 - n_org)), g)
    city = box(X0, Z0, X1, Z1); inner = box(X0 + 6, Z0 + 6, X1 - 6, Z1 - 6)
    if C.get("shape"): city = unary_union([box(*q) for q in C["shape"]]); inner = city.buffer(-6, join_style=2)      # a town that is not one oblong: boxes of whole 128 m tiles, side by side
    log("  city %d x %d m" % (X1 - X0, Z1 - Z0))

    G = {}
    for k, (nd, t) in streets.items():
        one = t.get("oneway") == "yes"; rev = t.get("oneway") == "-1"
        for a, b in zip(nd, nd[1:]):
            if a not in P or b not in P: continue
            if not (inner.contains(Point(P[a])) and inner.contains(Point(P[b]))): continue
            d = math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]) * (1.0 if t["highway"] in ("primary", "secondary", "tertiary") else 1.6)
            if not rev: G.setdefault(a, []).append((b, d))
            if not one: G.setdefault(b, []).append((a, d))
    used = set()
    def route(a, b):
        dist = {a: 0}; prev = {}; pq = [(0, a)]
        while pq:
            d, u = heapq.heappop(pq)
            if u == b: break
            if d > dist.get(u, 1e18): continue
            for v, w in G.get(u, []):
                nd_ = d + w * (8 if (min(u, v), max(u, v)) in used else 1)
                if nd_ < dist.get(v, 1e18): dist[v] = nd_; prev[v] = u; heapq.heappush(pq, (nd_, v))
        if b not in prev and a != b: raise SystemExit("no way from %s to %s" % (a, b))
        out = [b]
        while out[-1] != a: out.append(prev[out[-1]])
        out.reverse()
        for u, v in zip(out, out[1:]): used.add((min(u, v), max(u, v)))
        return out
    if TRAIL:
        # the tour is a mapped walking route (a route relation), taken site to site in the order the sights are listed
        mem = next(m for m, t in rels.values() if t.get("type") == "route" and t.get("name") == TRAIL)
        G = {}
        def link(a, b):
            d = math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); G.setdefault(a, []).append((b, d)); G.setdefault(b, []).append((a, d))
        for ty, ref, role in mem:
            if ty == "way" and ref in ways and "highway" in ways[ref][1]:
                nd = [n_ for n_ in ways[ref][0] if n_ in P and inner.contains(Point(P[n_]))]
                for a, b in zip(nd, nd[1:]): link(a, b)
        # the mapped stretches do not all touch: join what is left apart, nearest ends first
        while True:
            k0 = next(iter(G)); seen = {k0}; st = [k0]
            while st:
                for v, _ in G[st.pop()]:
                    if v not in seen: seen.add(v); st.append(v)
            rest = [k for k in G if k not in seen]
            if not rest: break
            ta = list(seen); tq = cKDTree(np.array([P[k] for k in ta])); d, j = tq.query(np.array([P[k] for k in rest])); i = int(np.argmin(d))
            if d[i] > 80: log("  a stretch of the route is %.0f m from the rest: left out" % d[i]); [G.pop(k) for k in rest]; break
            link(rest[i], ta[j[i]])
        tk = list(G); tt = cKDTree(np.array([P[k] for k in tk]))
        wp = [tk[tt.query(loc(lo, la))[1]] for name, lo, la in C["sights"]]
    elif M: wp = [M.corner(q, use, P, lambda x, z: (x + e_org - M.E0, n_org - z - M.N0)) for q in M.TOUR]
    else:
        on_ = [k for k in G if use.get(k, 0) > 1]; ot_ = cKDTree(np.array([P[k] for k in on_]))      # (a corner can also be given as a longitude and latitude: the junction nearest to it)
        wp = [corner(*c) if isinstance(c[0], str) else on_[ot_.query(loc(*c))[1]] for c in C["tour"]]
    tour = [wp[0]]
    for a, b in zip(wp, wp[1:]): tour += route(a, b)[1:]
    while C.get("through"):          # no going down a side street only to turn round in it: a corner of the tour that is off the way is cut out
        i = next((i for i in range(1, len(tour) - 1) if P[tour[i - 1]] == P[tour[i + 1]]), None)
        if i is None: break
        del tour[i:i + 2]
    px = np.array([P[k][0] for k in tour]); pz = np.array([P[k][1] for k in tour])
    # a metre apart, with the street corners eased into curves a rig can hold
    seg = np.hypot(np.diff(px), np.diff(pz)); keep = np.r_[True, seg > 0.01]; px, pz = px[keep], pz[keep]
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]
    si = np.linspace(0, s[-1], int(s[-1]) + 1)
    ease = 2.0 if TRAIL else 5.0
    px = ndimage.gaussian_filter1d(np.interp(si, s, px), ease, mode="nearest"); pz = ndimage.gaussian_filter1d(np.interp(si, s, pz), ease, mode="nearest")
    def respace(px, pz):
        for _ in range(2):
            s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; si = np.arange(0, int(s[-1]) + 1, dtype=np.float64)
            px = np.interp(si, s, px); pz = np.interp(si, s, pz)
        return px, pz
    px, pz = respace(px, pz)
    trail_line = LineString(np.c_[px, pz]) if TRAIL else None

    # ---- the streets as ground: every street's kerb-to-kerb strip, joined; what is left inside the square is blocks
    strips = []; segs = []
    for k, (nd, t) in streets.items():
        pts = [P[n_] for n_ in nd if n_ in P]
        if len(pts) < 2: continue
        if t.get("ghost"): continue
        w = street_width(t, SW); strips.append(LineString(pts).buffer(w / 2, resolution=6))
    road = unary_union(strips).buffer(0.01)
    # a station under the streets is mapped like any building: what has no height of its own, or is a whole precinct, and lies across the roadway
    raw_road = prep(road); raw = road
    def buried(o, q):
        if (o.get("names") or {}).get("primary") in C.get("skip", []): return True          # the game draws it itself (js/city-lon.js)
        if not C.get("most"): return False
        if q.area > C["most"] and (o.get("names") or {}).get("primary") not in C.get("tall", {}): return True
        return q.area > 400 and not o.get("num_floors") and (not o.get("height") or o.get("class") == "train_station") and raw_road.intersects(q) and q.intersection(raw).area > 0.12 * q.area
    side_walks = None; open_ = None
    if C.get("paved"):
        # an old town's streets are narrower than their lanes suggest: the mapped pavements stay pavement, and every
        # building keeps a strip of pavement at its foot
        import ovt
        sw = [LineString([P[n_] for n_ in nd if n_ in P]) for nd, t in ways.values() if t.get("footway") == "sidewalk" and sum(n_ in P for n_ in nd) > 1]
        side_walks = unary_union(sw).buffer(1.5, resolution=3) if sw else Polygon()
        ob_ = list(ovt.scan("buildings", "building", {"c": tuple(C.get("far_bbox") or C["bbox"])}, ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height", "class", "subtype"], os.path.join(cdir, "ovb.pkl")).values())[0]
        skip_ = {v for k_, v in ({} if M else C.get("marks", {})).items() if k_ == "ship"}; fp_ = []
        for o in ob_:
            if (o.get("names") or {}).get("primary") in skip_: continue
            g = shapely.wkb.loads(o["geometry"])
            if not (W_ <= g.centroid.x <= E_ and S_ <= g.centroid.y <= N_): continue
            for q in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
                if q.geom_type == "Polygon":
                    q2 = Polygon([loc(x, y) for x, y in q.exterior.coords]).buffer(0)
                    if q2.area > 6 and q2.intersects(city) and not buried(o, q2): fp_.append(q2)
        # parks and burying grounds are mapped to their railings: the street stops a pavement's width short of them
        gr_ = []
        for nd, t in ways.values():
            if "building" not in t and (t.get("landuse") in ("grass", "cemetery", "village_green") or t.get("leisure") in ("park", "garden")) and len(nd) > 3 and nd[0] == nd[-1] and all(n_ in P for n_ in nd):
                q2 = Polygon([P[n_] for n_ in nd]).buffer(0)
                if q2.area > 150: gr_.append(q2)
        for mem, t in rels.values():
            if t.get("type") == "multipolygon" and t.get("leisure") in ("park", "garden"):
                for ty, ref, role in mem:
                    if ty == "way" and role == "outer" and ref in ways and ways[ref][0][0] == ways[ref][0][-1] and all(n_ in P for n_ in ways[ref][0]): gr_.append(Polygon([P[n_] for n_ in ways[ref][0]]).buffer(0))
        gates_ = unary_union([LineString([P[n_] for n_ in nd if n_ in P]).buffer(street_width(t, SW) / 2, cap_style=2) for nd, t in streets.values() if (t.get("tunnel") or t.get("covered")) and sum(n_ in P for n_ in nd) > 1]) if C.get("rows") else Polygon()
        road = road.difference(unary_union([side_walks, unary_union(fp_).buffer(1.8, resolution=2).difference(gates_), unary_union(gr_).buffer(2.4, resolution=2)])).buffer(-0.7).buffer(0.7, resolution=3)
        if C.get("open"):          # the through streets stay open whatever the map has over them: a station's roof, a bridge's abutment, a tunnel's offices
            open_s = [LineString([P[n_] for n_ in nd if n_ in P]).buffer(min(street_width(t, SW) / 2, 7.4) - 0.2, cap_style=2, resolution=3) for nd, t in streets.values() if t.get("highway") in C["open"] and sum(n_ in P for n_ in nd) > 1]
            open_ = STRtree(open_s); road = road.union(unary_union(open_s).buffer(0.01))
        if ALSO: road = road.union(unary_union([LineString([P[n_] for n_ in nd if n_ in P]).buffer(street_width(t, SW) / 2, resolution=6) for nd, t in streets.values() if t.get("name") in ALSO and sum(n_ in P for n_ in nd) > 1]).difference(unary_union(fp_).buffer(1.0)))      # (the park's own drives)

    # ---- water: the sea side of the mapped coastline, and mapped lakes and rivers; piers, bridges and the tour stay land
    from shapely.ops import polygonize, linemerge
    fb = Polygon(bx); water = Polygon(); ship_marks = []
    coast = [LineString([P[n_] for n_ in nd if n_ in P]) for nd, t in ways.values() if t.get("natural") == "coastline" and sum(n_ in P for n_ in nd) > 1]
    if coast:
        wet = []
        for g in polygonize(unary_union(coast + [fb.exterior])):
            if not fb.buffer(1).contains(g.representative_point()): continue
            yes = no = 0
            for c in coast:                      # the sea lies to the right of the way a coastline is drawn
                xy = list(c.coords)
                for (ax, az), (bx_, bz_) in zip(xy[::3], xy[1::3]):
                    l = math.hypot(bx_ - ax, bz_ - az)
                    if l < 2: continue
                    mx_, mz_ = (ax + bx_) / 2, (az + bz_) / 2; rx, rz = -(bz_ - az) / l, (bx_ - ax) / l
                    if g.contains(Point(mx_ + rx * 0.8, mz_ + rz * 0.8)): yes += 1
                    elif g.contains(Point(mx_ - rx * 0.8, mz_ - rz * 0.8)): no += 1
            if yes > no: wet.append(g)
        water = unary_union(wet)
    lakes = []; river = []
    for k, (nd, t) in ways.items():
        if t.get("natural") == "water" and nd[0] == nd[-1] and sum(n_ in P for n_ in nd) > 3: lakes.append(Polygon([P[n_] for n_ in nd if n_ in P]).buffer(0))
    for mem, t in rels.values():
        if t.get("type") == "multipolygon" and t.get("natural") == "water":
            outer = [LineString([P[n_] for n_ in ways[ref][0] if n_ in P]) for ty, ref, role in mem if ty == "way" and role != "inner" and ref in ways and sum(n_ in P for n_ in ways[ref][0]) > 1]
            if outer:
                # a river runs on past the fetched box: close it along the box
                for g in polygonize(unary_union(outer + [fb.exterior])):
                    if C.get("wet") and t.get("water") == "river":          # (a river that cuts the town in two: points known to lie in it, not guesses from size)
                        if g.area < fb.area * 0.2 and any(g.contains(Point(loc(*q))) for q in C["wet"]): lakes.append(g); river.append(g)
                    elif unary_union(outer).distance(g.representative_point()) < 400 and g.area < fb.area * 0.45: lakes.append(g)
    if C.get("quay"):          # the islands in a river mapped as one shape
        isles = [LineString([P[n_] for n_ in ways[ref][0] if n_ in P]) for mem, t in rels.values() if t.get("natural") == "water" for ty, ref, role in mem if ty == "way" and role == "inner" and ref in ways and sum(n_ in P for n_ in ways[ref][0]) > 1]
        isles = list(polygonize(unary_union(isles))) if isles else []; lakes = [q.difference(unary_union(isles)) if isles else q for q in lakes if not any(i.buffer(1).contains(q) for i in isles)]; log("  islands: %d" % len(isles))
    if lakes: water = unary_union([water] + lakes)
    if not water.is_empty:
        dry = [road.buffer(3.2 if C.get("wet") else 1.2)]          # (a river's bridges have room to walk either side)
        for k, (nd, t) in ways.items():
            if t.get("man_made") in ("pier", "quay", "breakwater", "groyne"):
                pts = [P[n_] for n_ in nd if n_ in P]
                if len(pts) > 3 and nd[0] == nd[-1]: dry.append(Polygon(pts).buffer(0.3))
                elif len(pts) > 1: dry.append(LineString(pts).buffer(1.6))
        if trail_line is not None: dry.append(trail_line.buffer(4.5))
        water = water.intersection(city).difference(unary_union(dry)).buffer(-1.0).buffer(1.0, resolution=2)
    # markings are drawn per stretch between junctions
    for k, (nd, t) in streets.items():
        w = street_width(t, SW)
        try: lanes = int(t.get("lanes", ""))
        except ValueError: lanes = max(1, int((w - 4) // 3.5))
        cut = [0] + [i for i in range(1, len(nd) - 1) if use.get(nd[i], 0) > 1 or t.get("ghost") and nd[i] in use] + [len(nd) - 1]
        for a, b in zip(cut, cut[1:]):
            pts = [P[n_] for n_ in nd[a:b + 1] if n_ in P]
            if len(pts) < 2 or not city.intersects(LineString(pts)): continue
            segs.append({"p": pts, "w": w, "l": lanes, "o": 1 if t.get("oneway") in ("yes", "-1") else 0, "a": nd[a], "b": nd[b], "name": t.get("name"), **({"x": t["ghost"]} if t.get("ghost") else {})})
    # how far a junction reaches along each street that meets it: half the widest street there, and a little
    reach = {}
    for g in segs:
        if g.get("x"): continue
        for e_ in (g["a"], g["b"]):
            if use.get(e_, 0) > 1: reach[e_] = max(reach.get(e_, 0), g["w"] / 2 + 1.5)
    blocks = []; aside = None
    if M: aside = unary_union([to_loc(q) for q in M.aside()]); river = to_loc(M.river())      # no pavement goes round a beach, a pier or a river bed
    land = city.difference(road).difference(water)
    if M: land = land.difference(river)
    for g in (land.geoms if land.geom_type == "MultiPolygon" else [land]):
        g = g.buffer(-3.0).buffer(3.0, resolution=4)           # round the corners, drop slivers
        for q in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
            if q.area > 12: blocks.append(q.simplify(0.15))
    log("  %d street stretches, %d blocks" % (len(segs), len(blocks)))

    # ---- rasters at 1 m: what the ground is, and where it is raised
    GW, GH = X1 - X0 + 1, Z1 - Z0 + 1
    def raster(polys, lines=()):
        im = Image.new("L", (GW, GH), 0); d = ImageDraw.Draw(im)
        for g in polys:
            for q in (g.geoms if g.geom_type in ("MultiPolygon", "GeometryCollection") else [g]):
                if q.geom_type != "Polygon" or q.is_empty: continue
                d.polygon([(x - X0 + 0.5, z - Z0 + 0.5) for x, z in q.exterior.coords], fill=1)
                for r in q.interiors: d.polygon([(x - X0 + 0.5, z - Z0 + 0.5) for x, z in r.coords], fill=0)
        for pts, w in lines: d.line([(x - X0 + 0.5, z - Z0 + 0.5) for x, z in pts], fill=1, width=int(round(w)))
        return np.asarray(im, bool)
    def way_poly(nd):
        pts = [P[n_] for n_ in nd if n_ in P]
        if len(pts) < 4 or nd[0] != nd[-1]: return None
        g = Polygon(pts); g = g if g.is_valid else g.buffer(0)
        return g if g.area > 4 and g.intersects(city) else None
    green, lots, service, paths = [], [], [], []
    for k, (nd, t) in ways.items():
        if "building" in t or "building:part" in t: continue
        if t.get("landuse") in ("grass", "flowerbed", "meadow", "cemetery", "village_green") or t.get("leisure") in ("park", "garden", "pitch", "dog_park") or t.get("natural") in ("wood", "scrub", "grassland", "shrubbery"):
            g = way_poly(nd)
            if g is not None: green.append(g)
        elif t.get("amenity") == "parking" and t.get("parking") in (None, "surface", "street_side", "lane"):
            g = way_poly(nd)
            if g is not None: lots.append(g)
        elif t.get("highway") == "service" and t.get("area") != "yes":
            service.append(([P[n_] for n_ in nd if n_ in P], 5.5))
        elif t.get("highway") in ("footway", "path", "pedestrian") and t.get("area") != "yes" and t.get("footway") not in ("sidewalk", "crossing") and t.get("tunnel") is None and t.get("indoor") is None:
            paths.append(([P[n_] for n_ in nd if n_ in P], 3.5 if t.get("highway") == "pedestrian" else 2.6))
    for mem, t in rels.values():          # lawns and parks mapped as relations
        if t.get("type") == "multipolygon" and (t.get("leisure") in ("park", "garden") or t.get("landuse") == "grass"):
            for ty, ref, role in mem:
                if ty == "way" and role == "outer" and ref in ways:
                    g = way_poly(ways[ref][0])
                    if g is not None: green.append(g)
    gravel = []
    if C.get("gravel"):          # a garden laid out in sand, with lawns of its own inside it (the Tuileries)
        own_ = [g for g in ([way_poly(nd) for nd, t in ways.values() if t.get("name") in C["gravel"] and t.get("leisure") in ("park", "garden") or t.get("surface") in ("gravel", "fine_gravel", "compacted") and t.get("area") == "yes" and "highway" in t]) if g is not None]
        for mem, t in rels.values():
            if t.get("name") in C["gravel"]: own_ += [g for g in (way_poly(ways[r][0]) for ty, r, role in mem if ty == "way" and role == "outer" and r in ways) if g is not None]
        gravel = own_; green = [g for g in green if not any(g.equals(q) for q in own_)]; log("  gravel gardens: %d" % len(gravel))
    yards = []          # burying grounds: slate headstones stand in them
    for k, (nd, t) in ways.items():
        if t.get("landuse") == "cemetery":
            g = way_poly(nd)
            if g is not None: yards.append(g)
    cls = np.full((GH, GW), DIRT, np.uint8)
    cls[raster(green)] = GRASS
    PAVED = C.get("paved")
    if PAVED:           # the walks through the parks are gravel; everything else that is not lawn or street is paved (drawn by js/city.js)
        cls[raster([], [q for q in paths if len(q[0]) > 1]) & (cls == GRASS)] = DIRT
        lawn = unary_union(green).buffer(0) if green else Polygon()
        if gravel: cls[raster(gravel) & (cls == GRASS) & ~raster(green)] = DIRT; lawn = lawn.union(unary_union(gravel)).buffer(0)
        lawn = lawn.difference(side_walks).buffer(-0.6)          # a border of paving round every lawn
        cls[raster([side_walks]) & (cls == GRASS)] = DIRT
    cls[raster(lots, service)] = ASPHALT
    raised = raster([b.buffer(-1.0) for b in blocks])
    if PAVED:
        paving = [b.difference(lawn).buffer(-0.4).buffer(0.4, resolution=2) for b in blocks]
        walk = raster(paving); cls[walk] = ASPHALT
    else:
        walk = raster([b.difference(b.buffer(-WALK)) for b in blocks])
        cls[walk] = DIRT
    cls[raster([road])] = ASPHALT
    if M: cls[raster([river, to_loc(M.PIER)])] = ASPHALT; cls[raster([to_loc(M.BEACH)])] = B.SAND

    # ---- buildings (Overture: outlines with heights; parts carry the towers, spires and domes)
    import ovt
    bb = {"c": tuple(C.get("far_bbox") or C["bbox"])}; OFF = []
    if M: OB, OP = M.overture(cdir); OB, OP = {"c": OB}, {"c": OP}
    else:
        OB = ovt.scan("buildings", "building", bb, ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height", "class", "subtype"], os.path.join(cdir, "ovb.pkl"))
        OP = ovt.scan("buildings", "building_part", bb, ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height"], os.path.join(cdir, "ovbp.pkl"))
    OB = list(OB.values())[0]; OP = list(OP.values())[0]
    for o in OB:          # heights the open data has wrong or leaves out
        if (o.get("names") or {}).get("primary") in C.get("tall", {}): o["height"] = C["tall"][o["names"]["primary"]]; o["num_floors"] = None
    if C.get("far_bbox"):          # what stands outside the town's own box is only there for the skyline
        def own(o): q = shapely.wkb.loads(o["geometry"]).centroid; return W_ <= q.x <= E_ and S_ <= q.y <= N_
        OFF = OB; OB = [o for o in OB if own(o)]; OP = [o for o in OP if own(o)]
    def geom(o, part=False):
        g = shapely.wkb.loads(o["geometry"]); out = []
        for q in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
            if q.geom_type != "Polygon": continue
            xy = [loc(x, y) for x, y in q.exterior.coords]
            q2 = Polygon(xy)
            if not q2.is_valid: q2 = q2.buffer(0)
            if q2.geom_type != "Polygon" or q2.area <= C.get("least", [2, 6])[0 if part else 1]: continue
            out.append(q2.simplify(min(C["ease"], 0.1 + math.sqrt(q2.area) * 0.02)) if C.get("ease") else q2.simplify(0.1 if q2.area < 40 else 0.25))
        return out
    parts = [(o, g) for o in OP for g in geom(o, True)]
    ptree = cKDTree(np.array([[g.centroid.x, g.centroid.y] for o, g in parts])) if parts else None
    marks = C["marks"] if M else {v: k for k, v in C.get("marks", {}).items()}; mstyle = C.get("markStyle", {}); BRICK = C.get("brick")
    out_b = []; cover = []; shown = city.buffer(C["beyond"], join_style=2) if C.get("beyond") else city
    tall_ = None
    if C.get("guess"):          # where half the town has no height: what stands round about, give or take a floor
        kn = [(q.x, q.y, float(o.get("height") or o["num_floors"] * 3.5 + 1.2)) for o in OB if o.get("height") or o.get("num_floors") for q in [shapely.wkb.loads(o["geometry"]).centroid]]
        kn = np.array([(*loc(x, y), h_) for x, y, h_ in kn]); kn = kn[(kn[:, 2] > 9) & (kn[:, 2] < 48)]; tall_ = (cKDTree(kn[:, :2]), kn[:, 2])
    ROWS = importlib.import_module("paris") if C.get("rows") else None
    def height(o, g, parent=None):
        for w_, h_ in C.get("heights", {}).items():
            if (o.get("names") or {}).get("primary") == w_: return h_
        if o.get("height"): return float(o["height"])
        if ROWS and o.get("num_floors"): return o["num_floors"] * ROWS.FLOOR + 0.9
        if o.get("num_floors"): return o["num_floors"] * 3.7 + 1.2
        if parent: return parent
        if tall_ and o.get("class") not in ("garage", "shed", "carport", "shelter", "roof", "kiosk") and g.area > 45:
            d_, i_ = tall_[0].query((g.centroid.x, g.centroid.y), 7); r_ = h01(round(g.centroid.x), round(g.centroid.y))
            return float(np.median(tall_[1][i_])) * (0.86 + 0.28 * r_) * (0.7 if g.area < 110 else 1)
        c = o.get("class"); a = g.area; r = h01(round(g.centroid.x), round(g.centroid.y))
        if c in ("garage", "shed", "carport", "shelter", "roof"): return 3.0 + r
        if c in ("house", "terrace") or (o.get("subtype") == "residential" and a < 320): return 5.5 + 3 * r
        if c in ("apartments", "hotel", "office"): return 12 + 14 * r
        return 6 + 8 * r if a < 1500 else 9 + 9 * r
    def style(o, g, h, name, mark):
        c = o.get("class"); st = o.get("subtype"); a = g.area
        if mark in mstyle: return mstyle[mark]
        if ROWS: return 5 if st == "religious" or c in ("church", "cathedral") or name in C.get("stone", []) else 0 if name in C.get("glass", []) else 1 if h > 8 else 4
        if mark or c in ("temple", "church", "cathedral", "public", "government") or st in ("religious",) or (st == "civic" and h > 12): return 5        # stone
        if c == "parking" or "parking" in (name or "").lower() or "terrace" == (name or "").lower()[-7:]: return 3
        if c in ("house", "terrace", "garage", "shed", "carport") or (st == "residential" and a < 320 and h < 11): return 2 if BRICK else 4
        if h >= 42 and C.get("old_towers") and not (o.get("glass")): return 1          # a tower that steps back as it climbs is an old one, in stone and brick
        if h >= 42: return 0
        if BRICK and h < 27 and a < 2500: return 2          # an old brick town: brick up to seven floors
        if c in ("stadium",) or (a > 6000 and h < 22): return 6
        if h >= 15: return 1
        return 2
    def add(o, g, h, mh, roof, rh, name, mark, st):
        if not g.intersects(shown): return
        through = [open_s[i] for i in open_.query(g) if open_s[i].intersects(g)] if open_ is not None and mh < 5.5 else None
        if through:          # what crosses a through street stands either side of it, and a tall one goes on over it
            through = unary_union(through); over = g.intersection(through)
            if over.area > 1:
                left = g.difference(through.buffer(0.3)).buffer(-0.4).buffer(0.4, join_style=2)
                for q in (left.geoms if hasattr(left, "geoms") else [left]):
                    if q.geom_type == "Polygon" and q.area > 12: add(o, q, h, mh, roof if left.geom_type == "Polygon" else None, rh, name, mark, st)
                for q in (over.geoms if hasattr(over, "geoms") else [over]):
                    if h > 9.5 and q.geom_type == "Polygon" and not q.buffer(-2.5).is_empty: add(o, q, h, 5.7, None, 0, name, mark, st)
                return
        ring = list(g.exterior.coords)[:-1]
        if Polygon(ring).exterior.is_ccw: ring = ring[::-1]       # x east, z south: this order puts the outside on the left
        e = {"p": [int(round(v * 10)) for xz in ring for v in xz], "h": round(h, 1), "s": st, "c": int(h01(o["id"]) * 255)}
        if mh: e["m"] = round(mh, 1)
        if roof and roof != "flat": e["r"] = roof; e["rh"] = round(rh, 1)
        if name: e["n"] = name
        if mark: e["k"] = mark.lstrip("!")
        if mark and mark[0] == "!": e["x"] = 1          # drawn by the town's own file (js/city-la.js); solid like any other
        if mark in C.get("markTint", {}): e["t"] = C["markTint"][mark]
        if mark in mstyle and st == 2 and not M: e["o"] = 1; e["c"] = 7 * (e["c"] // 7)               # an old brick landmark: red brick, round-headed windows, no shop fronts
        out_b.append(e)
        if not mh or mh < 2.5: cover.append(g)
    todo = None
    if ROWS:          # joined houses: eased together, given heights from their neighbours, cut where a street runs through; what js/city-paris.js draws itself is left out
        own_d = [Polygon([loc(x, y) for x, y in q.exterior.coords]).buffer(1) for o in OB if (o.get("names") or {}).get("primary") in C["own"] for q in getattr(shapely.wkb.loads(o["geometry"]), "geoms", [shapely.wkb.loads(o["geometry"])])]
        own_u = unary_union(own_d); own_p = prep(own_u); parts = [q for q in parts if not own_p.contains(q[1].centroid)]; ptree = cKDTree(np.array([[g.centroid.x, g.centroid.y] for o, g in parts]))
        if OFF is OB: pass
        todo = [(o, [g for g in geom(o) if g.intersects(shown) and not buried(o, g)]) for o in OB if (o.get("names") or {}).get("primary") not in C["own"] and not (o.get("names") or {}).get("primary") in C.get("omit", [])]
        todo = [(o, [g for g in gs if own_u.intersection(g).area < 0.5 * g.area]) for o, gs in todo if gs]; todo = [q for q in todo if q[1]]
        ROWS.heights(todo); todo = ROWS.ease(todo, C["rows"])
        thru = [LineString([P[n_] for n_ in nd if n_ in P]).buffer(street_width(t, SW) / 2 + 0.4, cap_style=2) for nd, t in streets.values() if (t.get("tunnel") or t.get("covered")) and sum(n_ in P for n_ in nd) > 1]
        todo = ROWS.openings(todo, thru) if thru else todo; parts = [(o2, g2) for o2, gs in ROWS.openings([(o, [g]) for o, g in parts], thru) for g2 in gs] if thru else parts; ptree = cKDTree(np.array([[g.centroid.x, g.centroid.y] for o, g in parts]))
        cover.append(own_u); log("  rows: %d buildings, %d gates" % (len(todo), len(thru)))
    for o, mine_ in (todo if todo is not None else ((o, None) for o in OB)):
        name = (o.get("names") or {}).get("primary")
        for g in (mine_ if mine_ is not None else geom(o)):
            mark = marks.get(name)
            if buried(o, g): continue
            if mark == "ship":              # a ship at her berth is drawn as a ship
                r = g.minimum_rotated_rectangle; c4 = list(r.exterior.coords)[:4]
                e1 = math.hypot(c4[1][0] - c4[0][0], c4[1][1] - c4[0][1]); e2 = math.hypot(c4[2][0] - c4[1][0], c4[2][1] - c4[1][1])
                a_, b_ = (c4[0], c4[1]) if e1 > e2 else (c4[1], c4[2])
                dx, dz = b_[0] - a_[0], b_[1] - a_[1]
                if dx - dz < 0: dx, dz = -dx, -dz             # bow to the south-east, out to the harbour
                ship_marks.append({"name": name, "x": round(r.centroid.x, 1), "z": round(r.centroid.y, 1), "rot": round(math.atan2(dx, dz), 3), "len": round(max(e1, e2), 1), "beam": round(min(e1, e2), 1)})
                continue
            if mark == "obelisk":
                add(o, g, height(o, g), 0, "obelisk", 5.0, name, mark, 5); continue
            mine = [parts[i] for i in ptree.query_ball_point([g.centroid.x, g.centroid.y], math.sqrt(g.area) * 1.6 + 20)] if ptree is not None else []
            mine = [(po, pg) for po, pg in mine if g.buffer(1).contains(pg.centroid)]
            h = height(o, g)
            if C.get("old_towers") and len(mine) > 4: mine = [q for q in mine if not (q[1].area > 0.9 * g.area and height(*q) > 0.95 * h and h > 60)]      # the whole outline drawn again at full height, over its own steps
            if mark == "temple": h = 32.0
            if C.get("old_towers"):
                big = sorted({round(height(po, pg, h) / 6) for po, pg in mine if pg.area > 60}); o["glass"] = name in C.get("glass", []) or (name not in C.get("stone", []) and len(big) < 4 and h > 70 and g.area > 700 and h01("gl", o["id"]) < 0.6)
            st = style(o, g, h, name, mark)
            if M: st = M.wall(st, h, g, h01(o["id"]), mark, g.centroid.x + e_org - M.E0, n_org - g.centroid.y - M.N0)
            if mine and sum(pg.area for po, pg in mine) > 0.4 * g.area and name not in C.get("tall", {}):
                for po, pg in mine:
                    ph = height(po, pg, h); roof = po.get("roof_shape") or "flat"
                    if mark == "temple" and roof == "gabled": ph = 36.0          # the body of the temple; its towers carry the height
                    w_ = math.sqrt(pg.area)
                    rh = po.get("roof_height") or {"pyramidal": min(ph * 0.3, w_ * 1.6), "cone": min(ph * 0.3, w_ * 1.6), "dome": w_ * 0.5, "onion": w_ * 0.9, "gabled": min(w_ * 0.3, 6), "hipped": min(w_ * 0.3, 6)}.get(roof, 0)
                    add(po, pg, ph, po.get("min_height") or 0, roof, min(rh, ph * 0.6), name, mark, 5 if (mstyle.get(mark) == 2 and pg.area < 30) else st)
                cover.append(g)
            else:
                if ROWS and st == 1 and not o.get("roof_shape") and not o.get("over") and h > 9 and g.area > 50 and name not in C.get("flatroof", []): o["roof_shape"] = "mansard"; o["roof_height"] = ROWS.MANSARD; h += ROWS.MANSARD
                roof = o.get("roof_shape") or ("gabled" if st == 4 and g.area < 420 and not ROWS else "flat")
                w_ = math.sqrt(g.area)
                rh = o.get("roof_height") or {"dome": min(w_ * 0.28, h * 0.6), "gabled": min(w_ * 0.28, 3.2), "hipped": min(w_ * 0.28, 3.2), "pyramidal": min(h * 0.3, w_)}.get(roof, 0)
                if roof in ("gabled", "hipped") and not o.get("height"): h += rh
                add(o, g, h, o.get("min_height") or 0, roof, min(rh, h * 0.7), name, mark, st)
                # towers, spires and domes that stand above a building mapped as one block
                for po, pg in mine:
                    ph = height(po, pg, h); roof = po.get("roof_shape") or "flat"; w_ = math.sqrt(pg.area)
                    if roof not in ("dome", "onion", "pyramidal", "cone") and ph < h + 1.5: continue
                    if roof in ("gabled", "hipped", "skillion", "round"): roof = "flat"
                    rh = po.get("roof_height") or {"pyramidal": min(ph * 0.3, w_ * 1.6), "cone": min(ph * 0.3, w_ * 1.6), "dome": w_ * 0.45, "onion": w_ * 0.9}.get(roof, 0)
                    if ph < h + 1.5: ph = h + rh
                    add(po, pg, ph, 0, roof, min(rh, ph * 0.6), name, mark, 5 if (mark in mstyle and pg.area < 30) else st)
    if C.get("viaducts"):          # railways on brick arches: a long low building, cut open where a street runs beneath
        vi = unary_union([LineString([P[n_] for n_ in nd if n_ in P]).buffer(3.1, cap_style=2, resolution=3) for nd, t in ways.values() if t.get("railway") in ("rail", "light_rail") and t.get("bridge") not in (None, "no") and t.get("tunnel") in (None, "no") and sum(n_ in P for n_ in nd) > 1])
        vi = vi.buffer(2).buffer(-2).intersection(city).difference(unary_union(cover).buffer(0.4)).difference(water.buffer(4)).simplify(0.5); lay = road.buffer(1.5)
        for over, g_ in ((0, vi.difference(lay)), (1, vi.intersection(lay))):
            for q in (g_.geoms if hasattr(g_, "geoms") else [g_]):
                if q.geom_type != "Polygon" or q.area < 40 or q.buffer(-1.2).is_empty: continue
                q = Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > 60]); n_0 = len(out_b); hole = list(q.interiors)
                if hole: q = q.difference(unary_union([LineString([(Polygon(r).representative_point().x, Polygon(r).representative_point().y), (Polygon(r).representative_point().x, q.bounds[3] + 1)]).buffer(0.01, cap_style=2) for r in hole]))
                for r in (q.geoms if hasattr(q, "geoms") else [q]):
                    if r.geom_type == "Polygon" and r.area > 30: add({"id": "via%.0f,%.0f" % (r.centroid.x, r.centroid.y)}, r, 8.2, 5.7 if over else 0, None, 0, None, "via", 6)
    footprint = unary_union(cover) if cover else Polygon()
    cls[raster([footprint]) & (cls == GRASS)] = DIRT
    log("  %d buildings and parts" % len(out_b))
    if not water.is_empty:
        # nothing built stands in the water, and no water under what is built (sheds on piers)
        water = water.difference(footprint.buffer(1.5)).buffer(-1.0).buffer(1.0, resolution=2)
        # no specks: small pools go, and so do piles and floats too small to stand a rig on
        water = MultiPolygon([Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > 150]) for q in (water.geoms if water.geom_type == "MultiPolygon" else [water]) if q.area > 60]).simplify(0.4)
        log("  water %.0f ha" % (water.area / 1e4))
    wmask = raster([water]) if not water.is_empty else np.zeros((GH, GW), bool)
    cls[wmask] = B.SAND if M else DIRT

    # ---- garden and boundary walls (the wall round Temple Square is mapped stretch by stretch, with its gates left open)
    wall_lines = []; wb = C.get("wall")
    def feet(v):
        try: return float(v.replace("'", "")) * (0.3048 if "'" in v else 1)
        except Exception: return 0
    for k, (nd, t) in ways.items():
        if t.get("barrier") == "wall":
            ll = [nodes[n_] for n_ in nd if n_ in nodes]; pts = [P[n_] for n_ in nd if n_ in P and X0 + 3 < P[n_][0] < X1 - 3 and Z0 + 3 < P[n_][1] < Z1 - 3]
            if len(pts) < 2: continue
            tall = wb and all(wb["bbox"][0] < q[0] < wb["bbox"][2] and wb["bbox"][1] < q[1] < wb["bbox"][3] for q in ll)
            wall_lines.append((pts, feet(t.get("height", "")) or (wb["h"] if tall else C.get("wallh", 2.2))))

    if C.get("closed"):
        # the town goes on past the square but the streets do not: barriers across them at the edge, and along any open ground there
        rim = city.buffer(-2.5, join_style=2).exterior.difference(footprint.buffer(0.3))
        if C.get("quay"): rim = rim.difference(water.buffer(0.5))
        edge_walls = [list(q.coords) for q in (rim.geoms if hasattr(rim, "geoms") else [rim]) if q.length > 1]
        open_way = road.buffer(0.8); cut_ = []
        for pts, h_ in wall_lines:
            q = LineString(pts).difference(open_way)
            cut_ += [(list(r.coords), h_) for r in (q.geoms if hasattr(q, "geoms") else [q]) if r.geom_type == "LineString" and r.length > 2]
        wall_lines = cut_

    # ---- a walked route runs along pavements: ease it off the walls so a rig can follow it
    if TRAIL:
        im = Image.new("L", (GW * 2, GH * 2), 0); d = ImageDraw.Draw(im); q2 = lambda x, z: ((x - X0) * 2, (z - Z0) * 2)
        for g in (footprint.geoms if footprint.geom_type == "MultiPolygon" else [footprint]):
            d.polygon([q2(x, z) for x, z in g.exterior.coords], fill=1)
            for r in g.interiors: d.polygon([q2(x, z) for x, z in r.coords], fill=0)
        for g in (water.geoms if water.geom_type == "MultiPolygon" else [water] if not water.is_empty else []): d.polygon([q2(x, z) for x, z in g.exterior.coords], fill=1)
        ob = np.asarray(im, bool)
        sd = (ndimage.distance_transform_edt(~ob) - ndimage.distance_transform_edt(ob)).astype(np.float32) * 0.5; del ob
        sd = ndimage.gaussian_filter(sd, 1.5); gz_, gx_ = np.gradient(sd)
        at = lambda a: ndimage.map_coordinates(a, [(pz - Z0) * 2, (px - X0) * 2], order=1, mode="nearest")
        # Where the walk goes up to a site and back the same way, a rig needs room to turn: a loop at the end of each
        # such spur. Where the site itself is still some way off across open ground (the ship at her pier), the spur
        # runs on to it first.
        sdat = lambda x, z: float(ndimage.map_coordinates(sd, [[(z - Z0) * 2], [(x - X0) * 2]], order=1, mode="nearest")[0])
        RT = 7.5; K = 12
        dd_ = np.c_[np.diff(px), np.diff(pz)]; hh = dd_ / (np.hypot(dd_[:, 0], dd_[:, 1])[:, None] + 1e-9)
        rev = np.where((hh[:-K] * hh[K:]).sum(1) < -0.8)[0]; tips = []
        for i in rev:
            if tips and i - tips[-1][-1] < 12: tips[-1].append(i)
            else: tips.append([i])
        loops = 0
        for grp in reversed(tips):
            i = int(grp[len(grp) // 2] + K // 2); T = np.array([px[i], pz[i]]); goal = T; far = False
            for name, lo, la in C["sights"]:
                S = np.array(loc(lo, la)); dS = np.hypot(px - S[0], pz - S[1])
                if 45 < dS.min() < 260 and dS[i] < dS.min() + 20: goal = S; far = True
            # a way over open ground (3 m clear of walls and water) from the end of the spur to the nearest spot with room for the loop
            pad = 70; xs = np.arange(min(T[0], goal[0]) - pad, max(T[0], goal[0]) + pad, 2.0); zs = np.arange(min(T[1], goal[1]) - pad, max(T[1], goal[1]) + pad, 2.0)
            XX, ZZ = np.meshgrid(xs, zs); SW_ = ndimage.map_coordinates(sd, [(ZZ - Z0) * 2, (XX - X0) * 2], order=1, mode="nearest"); ok = SW_ > 3.2
            dT = np.hypot(XX - T[0], ZZ - T[1]); st_ = np.unravel_index(np.argmin(np.where(ok, dT, 1e9)), ok.shape)
            if dT[st_] > 8: continue
            dist = np.full(ok.shape, 1e9); dist[st_] = 0; prev = {}; pq = [(0.0, st_)]
            while pq:
                d0, (r, c) = heapq.heappop(pq)
                if d0 > dist[r, c]: continue
                for dr in (-1, 0, 1):
                    for dc in (-1, 0, 1):
                        r2, c2 = r + dr, c + dc
                        if (dr or dc) and 0 <= r2 < ok.shape[0] and 0 <= c2 < ok.shape[1] and ok[r2, c2]:
                            nd_ = d0 + 2.0 * math.hypot(dr, dc) + max(0, 6 - SW_[r2, c2]) * 0.6
                            if nd_ < dist[r2, c2]: dist[r2, c2] = nd_; prev[(r2, c2)] = (r, c); heapq.heappush(pq, (nd_, (r2, c2)))
            room = (dist < 1e8) & (SW_ > RT + 2.5)
            if not room.any(): continue
            cost = np.where(room, np.hypot(XX - goal[0], ZZ - goal[1]), 1e9); g_ = np.unravel_index(np.argmin(cost), cost.shape)
            if not far and dT[g_] > 45: continue
            cells = [g_]
            while cells[-1] != st_: cells.append(prev[cells[-1]])
            Cc = np.array([XX[g_], ZZ[g_]]); run = [T] + [np.array([XX[q], ZZ[q]]) for q in cells[::-1]]
            while len(run) > 1 and np.hypot(*(run[-1] - Cc)) < RT * 1.7: run.pop()
            if np.hypot(*(run[-1] - Cc)) < RT * 1.7:
                # the loop is right at the end of the spur: leave the walked line a little early and rejoin it as far on
                j0 = next((j for j in range(i, max(i - 40, 0), -1) if math.hypot(px[j] - Cc[0], pz[j] - Cc[1]) >= RT * 1.7), None)
                j1 = next((j for j in range(i, min(i + 40, len(px))) if math.hypot(px[j] - Cc[0], pz[j] - Cc[1]) >= RT * 1.7), None)
                if j0 is None or j1 is None: continue
                Bp = np.array([px[j0], pz[j0]]); pre = []; post = []
            else:
                Bp = run[-1]; pre = run[:-1]; post = pre[::-1]; j0, j1 = i - 1, i + 1
            a0 = math.atan2(Bp[1] - Cc[1], Bp[0] - Cc[0]); half = math.acos(RT / np.hypot(*(Bp - Cc)))
            arc = [Cc + RT * np.array([math.cos(a_), math.sin(a_)]) for a_ in np.linspace(a0 + half, a0 + 2 * math.pi - half, 40)]
            seg_ = pre + [Bp] + arc + [Bp] + post
            px = np.r_[px[:j0], [q[0] for q in seg_], px[j1:]]; pz = np.r_[pz[:j0], [q[1] for q in seg_], pz[j1:]]; loops += 1
        if loops:
            px, pz = respace(px, pz); px = ndimage.gaussian_filter1d(px, 2.0, mode="nearest"); pz = ndimage.gaussian_filter1d(pz, 2.0, mode="nearest"); px, pz = respace(px, pz)
            log("  %d turning loops at the ends of spurs (of %d)" % (loops, len(tips)))
        CLEAR = 2.6
        for it in range(60):
            dd = at(sd); ux = at(gx_); uz = at(gz_); l = np.hypot(ux, uz) + 1e-6; push = np.clip(CLEAR - dd, 0, 3) * 0.5
            px = px + ux / l * push; pz = pz + uz / l * push
            px = 0.6 * px + 0.4 * ndimage.gaussian_filter1d(px, 2.0, mode="nearest"); pz = 0.6 * pz + 0.4 * ndimage.gaussian_filter1d(pz, 2.0, mode="nearest")
        px, pz = respace(px, pz); dd = at(sd)
        log("  route eased off the walls: nearest %.1f m, %d m of it closer than 1.5 m" % (dd.min(), int((dd < 1.5).sum())))
        tight = [(int(i), round(float(px[i])), round(float(pz[i])), round(float(dd[i]), 1)) for i in np.where(dd < 1.5)[0][::8]]
        if tight: log("   tight at", tight[:12])
        del sd, gx_, gz_
        # where the way between two buildings is narrower than a rig, the plain one gives up its corner
        line_ = LineString(np.c_[px, pz]); cor = line_.buffer(2.0); corp = prep(cor); cut = 0; keep_ = []
        for e in out_b:
            if not e.get("k") and e.get("m", 0) < 2.5:
                g = Polygon(np.array(e["p"]).reshape(-1, 2) / 10.0)
                if g.is_valid and corp.intersects(g):
                    g = g.difference(cor); g = max(g.geoms, key=lambda q: q.area) if g.geom_type in ("MultiPolygon", "GeometryCollection") and len(g.geoms) else g
                    cut += 1
                    if g.geom_type != "Polygon" or g.area < 12: continue
                    ring = list(g.simplify(0.1).exterior.coords)[:-1]
                    if Polygon(ring).exterior.is_ccw: ring = ring[::-1]
                    e["p"] = [int(round(v * 10)) for xz in ring for v in xz]
            keep_.append(e)
        out_b[:] = keep_
        if cut: log("  %d buildings gave way to the route" % cut)
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; L = float(s[-1])
    tree = cKDTree(np.c_[px, pz])
    log("  tour %.2f km" % (L / 1000))

    # ---- street furniture
    trees, lamps, signals = [], [], []
    inside = lambda p: X0 + 3 < p[0] < X1 - 3 and Z0 + 3 < p[1] < Z1 - 3
    if C.get("shape"): in_city = prep(city.buffer(-3, join_style=2)); inside = lambda p: in_city.contains(Point(p))
    block_edge = unary_union([b.exterior for b in blocks])
    road_in = prep(road.buffer(-1.2)); road_lamp = prep(road.buffer(-0.8)); foot_p = prep(footprint)
    for k, (lo, la, t) in nodes.items():
        if not t: continue
        p = P[k]
        if not inside(p): continue
        if t.get("natural") == "tree":
            pt = Point(p)
            if road_in.contains(pt) or foot_p.contains(pt): continue
            trees.append(p)
        elif t.get("highway") == "street_lamp":
            if not road_lamp.contains(Point(p)): lamps.append(p)
        elif t.get("highway") == "traffic_signals":
            # the head hangs over the mapped spot from a mast on the nearest kerb
            q = block_edge.interpolate(block_edge.project(Point(p)))
            d = math.hypot(q.x - p[0], q.y - p[1])
            if 2 < d < 17: signals.append((q.x + (q.x - p[0]) / d * 0.7, q.y + (q.y - p[1]) / d * 0.7, p[0], p[1]))
    if C.get("plant"):
        # few street trees and lamps are mapped here: stand them along the kerbs by rule, where the pavement has room,
        # away from corners and from the ones that are mapped
        PT, PL = C.get("planted", [C.get("thick", 0.55), 0.8]); have = cKDTree(np.array(trees)) if trees else None; n_t0, n_l0 = len(trees), len(lamps)
        wide = prep(unary_union([LineString(g["p"]).buffer(g["w"] / 2 + 2.5) for g in segs if g["w"] >= C["plant"] and not g.get("x")]))
        for b in blocks:
            if b.area < 150: continue
            inner_ = b.buffer(-1.0)
            for r in ([inner_.exterior] if inner_.geom_type == "Polygon" and not inner_.is_empty else [q.exterior for q in getattr(inner_, "geoms", [])]):
                for k_, d_ in enumerate(np.arange(6.0, r.length - 6.0, 7.5)):
                    q = r.interpolate(d_); xy = (q.x, q.y); rr = h01("pl", round(q.x), round(q.y))
                    a_, b_ = r.interpolate(d_ - 5), r.interpolate(d_ + 5)
                    if math.hypot(b_.x - a_.x, b_.y - a_.y) < 9.4 or not inside(xy) or not wide.contains(q): continue      # a corner; a lane
                    if foot_p.contains(q) or footprint.distance(q) < 1.8 or (not water.is_empty and water.distance(q) < 2): continue
                    if k_ % 2 == 0:
                        if rr < PT and (have is None or have.query(xy)[0] > 9) and (not TRAIL or tree.query(xy)[0] > 3.4): trees.append(xy)
                    elif k_ % 4 == 1 and rr < PL and (not TRAIL or tree.query(xy)[0] > 2.6): lamps.append(xy)
        log("  planted by rule: %d trees, %d lamps" % (len(trees) - n_t0, len(lamps) - n_l0))
    palms = []
    if M:
        V_ = lambda x, z: (x + e_org - M.E0, n_org - z - M.N0); trees, palms = M.plant(trees, V_, segs)
        ok_ = lambda p: inside(p) and not road_in.contains(Point(p)) and footprint.distance(Point(p)) > 1.6 and (water.is_empty or water.distance(Point(p)) > 3)
        for p in M.more_palms(palms, trees, segs, V_, ok_): palms.append((p[1] + M.E0 - e_org, n_org - p[2] - M.N0) if p[0] == "v" else p)
    stalls = []
    if M:          # a made town's blocks are not left bare behind the pavement: car parks, lawns (la.py)
        V0 = lambda x, z: (x + e_org - M.E0, n_org - z - M.N0); rest_ = unary_union([b.buffer(-WALK) for b in blocks]).difference(unary_union([footprint.buffer(0.9), *green, *([aside] if aside is not None else []), *([water] if not water.is_empty else [])]))
        tar_, lawn_, stalls = M.yards([q for q in getattr(rest_, "geoms", [rest_]) if q.geom_type == "Polygon"], V0, trees + palms)
        bare_ = (cls == DIRT) | raster(lots); cls[raster(lawn_) & bare_] = GRASS; cls[raster(tar_) & bare_] = ASPHALT
        log("  %d rows of parking, %d lawns" % (len(stalls), len(lawn_)))
    rails = []
    for k, (nd, t) in ways.items():
        if t.get("railway") in ("light_rail", "tram") and t.get("tunnel") != "yes" and t.get("layer", "0") in ("0", "1"):
            pts = [P[n_] for n_ in nd if n_ in P and inside(P[n_])]
            if len(pts) > 1: rails.append(pts)
    walls = []; soft = None; stones = []
    def add_wall(pts, h, kind=None):
        e = {"p": [int(round(v * 10)) for xz in pts for v in xz], "h": h}
        if kind: e["k"] = kind
        walls.append(e)
    if TRAIL:
        # on the walked route a rig must get by: the trees and lamps it brushes are drawn but not solid, the lights
        # and walls in its way are left out
        near_ = lambda p, r: tree.query(p)[0] < r
        def split(pts_):
            hard = [p for p in pts_ if not near_(p, 2.4)]; return hard + [p for p in pts_ if near_(p, 2.4)], len(hard)
        trees, n_t = split(trees); lamps, n_l = split(lamps); soft = {"trees": n_t, "lamps": n_l}
        signals = [q for q in signals if not near_(q[:2], 2.6)]
        def gated(pts, h, kind=None):
            ln = LineString(pts).segmentize(2.0); run = []
            for q in ln.coords:
                if near_(q, 3.0):
                    if len(run) > 1: add_wall(run, h, kind)
                    run = []
                else: run.append(q)
            if len(run) > 1: add_wall(run, h, kind)
    else:
        gated = add_wall
    for pts, h in wall_lines: gated(pts, h)
    if C.get("closed"):
        for pts in edge_walls: add_wall(pts, 0.9, "barrier")
    # the water's edge: a quay rail all the way round, so nobody drives in
    if M:          # a beach has no rail: the surf stops a rig some way out, and a wooden rail runs round the pier
        surf, pier = M.rails(); surf, pier = to_loc(surf), to_loc(pier)
        for g, k_, h_ in ((surf, "surf", 2.2), (pier, "pier", 1.15)):
            for q in (g.geoms if hasattr(g, "geoms") else [g]):
                if q.geom_type == "LineString" and q.length > 3: add_wall(list(q.simplify(0.3).coords), h_, k_)
    elif not water.is_empty:
        edge_box = city.buffer(-1.5, join_style=2)
        for g in (water.geoms if water.geom_type == "MultiPolygon" else [water]):
            for r in [g.exterior] + list(g.interiors):
                ln = LineString(r.coords).intersection(edge_box)
                for q in (ln.geoms if ln.geom_type in ("MultiLineString", "GeometryCollection") else [ln]):
                    if q.geom_type == "LineString" and q.length > 3: gated(list(q.simplify(0.3).coords), 1.05, "rail")
    # headstones in the burying grounds: rows of slate, clear of the paths, the buildings and the route
    for g in yards:
        g2 = g.buffer(-1.5).difference(footprint.buffer(1.0))
        if g2.is_empty: continue
        gp = prep(g2); x0_, z0_, x1_, z1_ = g2.bounds
        for zi, zz in enumerate(np.arange(z0_, z1_, 2.6)):
            for xi, xx in enumerate(np.arange(x0_, x1_, 1.9)):
                r1 = h01("st", round(xx, 1), round(zz, 1)); r2 = h01("su", round(xx, 1), round(zz, 1))
                if r1 > 0.62: continue
                q = (xx + (r2 - 0.5) * 0.9, zz + (r1 - 0.3) * 1.2)
                if gp.contains(Point(q)) and (not TRAIL or tree.query(q)[0] > 2.5): stones.append(q)
    log("  %d trees, %d lamps, %d signals, %d rails, %d walls, %d headstones" % (len(trees), len(lamps), len(signals), len(rails), len(walls), len(stones)))

    # ---- ground heights
    near = {(tx, tz) for tx in range(X0 // NEAR, X1 // NEAR) for tz in range(Z0 // NEAR, Z1 // NEAR)}
    if C.get("shape"): near = {t for t in near if city.contains(Point((t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR))}
    mid = set()
    for x in range(X0, X1 + 1, 256):
        for z in range(Z0, Z1 + 1, 256):
            for dx in (-B.MIDREACH, 0, B.MIDREACH):
                for dz in (-B.MIDREACH, 0, B.MIDREACH): mid.add((int((x + dx) // MID), int((z + dz) // MID)))
    mx0 = min(t[0] for t in mid); mx1 = max(t[0] for t in mid) + 1; mz0 = min(t[1] for t in mid); mz1 = max(t[1] for t in mid) + 1
    mid = {(a, b) for a in range(mx0, mx1) for b in range(mz0, mz1)}
    gw = (mx1 - mx0) * MID // MIDRES + 1; gh = (mz1 - mz0) * MID // MIDRES + 1
    gx = mx0 * MID + np.arange(gw) * MIDRES; gz = mz0 * MID + np.arange(gh) * MIDRES
    GX, GZ = np.meshgrid(gx, gz)
    glon, glat = tr_inv.transform(e_org + GX, n_org - GZ)
    if not M: terr = Terr(14, glon.min() - 0.002, glat.min() - 0.002, glon.max() + 0.002, glat.max() + 0.002)
    midh = M.ground(e_org + GX, n_org - GZ) if M else terr.sample(glon, glat).astype(np.float32)
    level = None
    if M: level = 0.0
    elif wmask.any():
        # the survey reads the water as 0: carry the land's height out over it, so the quays and the bridges stand at
        # the height of the banks; the water itself is cut into the 1 m ground below
        ji = np.clip(np.round(GZ - Z0).astype(int), 0, GH - 1); ii = np.clip(np.round(GX - X0).astype(int), 0, GW - 1)
        inbox = (GX >= X0) & (GX <= X1) & (GZ >= Z0) & (GZ <= Z1)
        wm = ndimage.binary_dilation(wmask, iterations=10)[ji, ii] & inbox
        idx = ndimage.distance_transform_edt(wm, return_distances=False, return_indices=True)
        shore = ndimage.binary_dilation(wm, iterations=6) & ~wm & inbox
        level = max(0.0, float(np.percentile(midh[shore], 20)) - C.get("quay", 1.4)) if shore.any() else 0.0
        midh = midh[idx[0], idx[1]]
        midh = np.where(inbox, np.maximum(midh, level + C.get("quay", 1.4) + 0.1), midh).astype(np.float32)
    # in town the ground is graded: take the lumps of the 10 m survey out, keep the lie of the land
    town = smooth(260, 60, np.maximum(np.maximum(X0 - GX, GX - X1), np.maximum(Z0 - GZ, GZ - Z1)))
    midh = ndimage.gaussian_filter(midh, 0.6) * (1 - town) + ndimage.gaussian_filter(midh, 3.0) * town
    bare = None
    if M: midh, bare = M.streets(e_org + GX - M.E0, n_org - GZ - M.N0, midh)
    fx0 = mx0 * MID - 14000; fz0 = mz0 * MID - 14000
    fsize = max((mx1 - mx0) * MID, (mz1 - mz0) * MID) + 28000
    fn = 257; fres = fsize / (fn - 1)
    FX, FZ = np.meshgrid(fx0 + np.arange(fn) * fres, fz0 + np.arange(fn) * fres)
    flon, flat = tr_inv.transform(e_org + FX, n_org - FZ)
    zf = int(np.clip(round(math.log2(40075000 * math.cos(math.radians(lat0)) / 256 / fres)), 7, 12))
    farh = M.ground(e_org + FX, n_org - FZ, True) if M else np.maximum(Terr(zf, flon.min() - 0.01, flat.min() - 0.01, flon.max() + 0.01, flat.max() + 0.01).sample(flon, flat), -50)
    fbase = math.floor(float(farh.min()))
    far_at_mid = ndimage.map_coordinates(farh.astype(np.float32), [(GZ - fz0) / fres, (GX - fx0) / fres], order=1, mode="nearest")
    if M: far_bare = far_at_mid
    edge = np.minimum(np.minimum(GX - gx[0], gx[-1] - GX), np.minimum(GZ - gz[0], gz[-1] - GZ))
    midh = far_at_mid + (midh - far_at_mid) * smooth(60, 520, edge)
    midh = (np.round(midh / (HQ * 5)) * (HQ * 5)).astype(np.float32)          # the steps the mid tiles are stored in
    def street(X, Z):
        return ndimage.map_coordinates(midh, [(Z - gz[0]) / MIDRES, (X - gx[0]) / MIDRES], order=1, mode="nearest")
    near_h = {}; near_s = {}
    if M: pier_m = raster([to_loc(M.PIER)]); pier_by = raster([to_loc(M.PIER.buffer(26).intersection(M.pier_reach()))])
    wcut = raster([water.buffer(-1.7)]) if C.get("wet") and not water.is_empty else wmask          # (the edge of the cut falls outside the rail, not under the wheels)
    for (tx, tz) in near:
        xs = tx * NEAR + np.arange(NEAR + 1); zs = tz * NEAR + np.arange(NEAR + 1)
        X, Z = np.meshgrid(xs.astype(np.float64), zs.astype(np.float64))
        i0 = tx * NEAR - X0; j0 = tz * NEAR - Z0
        near_h[(tx, tz)] = (street(X, Z) + KERB * raised[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]).astype(np.float32)
        if M:          # beside the pier the beach and the sea bed are their own height, not the slope the 8 m grid makes of the deck's edge
            off_ = ~pier_m[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1] & pier_by[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]
            near_h[(tx, tz)] = np.where(off_, ndimage.map_coordinates(bare, [(Z - gz[0]) / MIDRES, (X - gx[0]) / MIDRES], order=1, mode="nearest"), near_h[(tx, tz)]).astype(np.float32)
        elif level is not None: near_h[(tx, tz)] = np.where(wcut[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1], level - 2.5, near_h[(tx, tz)]).astype(np.float32)
        c = cls[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]
        near_s[(tx, tz)] = (c, (c == ASPHALT).astype(np.float32), np.zeros(c.shape, np.float32))

    # A wide river is seen from far off, where only the 8 m ground is drawn: cut the water into that as well, but only
    # well clear of the banks and the bridges, whose street level is read from this same grid.
    ponds = []
    if C.get("wet") and level is not None:
        run = prep(unary_union(river)); ponds_ = [g for g in (water.geoms if water.geom_type == "MultiPolygon" else [water]) if not run.contains(g.representative_point())]; log("  %d ponds" % len(ponds_))
        mid_w = ndimage.binary_erosion(wmask & ~raster(ponds_), iterations=13)[ji, ii] & inbox
        # a fountain or a lake in a park lies just under its own banks, not down at the river
        for g in ponds_:
            rim = np.array(g.exterior.coords); y_ = float(np.percentile(street(rim[:, 0], rim[:, 1]), 5)) - 0.3; ponds.append((g, y_)); pm = raster([g]); a_, b_, c_, d_ = g.bounds
            for tx in range(int(a_ // NEAR), int(c_ // NEAR) + 1):
                for tz in range(int(b_ // NEAR), int(d_ // NEAR) + 1):
                    if (tx, tz) not in near_h: continue
                    i0 = tx * NEAR - X0; j0 = tz * NEAR - Z0; near_h[(tx, tz)] = np.where(pm[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1], y_ - 1.2, near_h[(tx, tz)]).astype(np.float32)
        midh = np.where(mid_w, np.round((level - 2.5) / (HQ * 5)) * (HQ * 5), midh).astype(np.float32)

    # ---- colour: the satellite picture round the city, the city's own surfaces inside it
    cx0, cz0, cx1, cz1 = mx0 * MID, mz0 * MID, mx1 * MID, mz1 * MID
    cres = 10
    while (cx1 - cx0) / cres > 2048 or (cz1 - cz0) / cres > 2048: cres *= 2
    s2 = [M.picture(cx0, cz0, cx1, cz1, e_org, n_org, cres)] if M else B.s2_read(lat0, lon0, tr_inv, cx0, cz0, cx1, cz1, e_org, n_org, cres)
    rgb = s2[0].copy() if s2 else np.full(((cz1 - cz0) // cres, (cx1 - cx0) // cres, 3), (150, 140, 120), np.uint8)
    pal = np.array([(150, 148, 142), (0, 0, 0), (214, 196, 160), (0, 0, 0), (0, 0, 0), (84, 120, 60), (0, 0, 0), (0, 0, 0), (58, 59, 62)], np.uint8)
    a = pal[cls[cres // 2::cres, cres // 2::cres]]
    r0 = (Z0 - cz0) // cres; c0 = (X0 - cx0) // cres
    a[wmask[cres // 2::cres, cres // 2::cres]] = (30, 52, 62)
    rgb[r0:r0 + a.shape[0], c0:c0 + a.shape[1]] = a

    # ---- write (the same files bake.py writes)
    out = os.path.join(B.OUT, cid); os.makedirs(out, exist_ok=True)
    for f_ in os.listdir(out): os.remove(os.path.join(out, f_))
    def save16(arr, fn_): Image.fromarray(arr.astype(np.uint16)).save(os.path.join(out, fn_), optimize=False, compress_level=9)
    order = sorted(near, key=lambda t: tree.query([(t[0] + 0.5) * NEAR, (t[1] + 0.5) * NEAR])[1])
    packs = []; n1 = NEAR + 1
    for pi in range(0, len(order), PACK):
        chunk = order[pi:pi + PACK]; cols = 6; rows = (len(chunk) + cols - 1) // cols
        H = np.zeros((rows * n1, cols * n1), np.uint16); S = np.zeros((rows * n1, cols * n1, 3), np.uint8); tiles = []
        for k, t in enumerate(chunk):
            h = near_h[t]; c, tread, veg = near_s[t]; base = math.floor(float(h.min())); r, cc = divmod(k, cols)
            H[r * n1:(r + 1) * n1, cc * n1:(cc + 1) * n1] = np.clip(np.round((h - base) / HQ), 0, 65535)
            S[r * n1:(r + 1) * n1, cc * n1:(cc + 1) * n1, 0] = c; S[r * n1:(r + 1) * n1, cc * n1:(cc + 1) * n1, 1] = np.round(tread * 255)
            tiles.append([t[0], t[1], base])
        save16(H, "near-%02d.png" % (pi // PACK)); Image.fromarray(S).save(os.path.join(out, "surf-%02d.png" % (pi // PACK)), compress_level=9)
        packs.append({"h": "near-%02d.png" % (pi // PACK), "s": "surf-%02d.png" % (pi // PACK), "cols": cols, "tiles": tiles, "s0": 0})      # a city is all there from the start
    mid_order = sorted(mid); n2 = MID // MIDRES + 1; mid_packs = []
    for pi in range(0, len(mid_order), 16):
        chunk = mid_order[pi:pi + 16]; cols = 4; rows = (len(chunk) + cols - 1) // cols
        H = np.zeros((rows * n2, cols * n2), np.uint16); tiles = []
        for k, t in enumerate(chunk):
            r0_ = (t[1] - mz0) * (MID // MIDRES); c0_ = (t[0] - mx0) * (MID // MIDRES)
            h = midh[r0_:r0_ + n2, c0_:c0_ + n2]; base = math.floor(float(h.min())); r, cc = divmod(k, cols)
            H[r * n2:(r + 1) * n2, cc * n2:(cc + 1) * n2] = np.clip(np.round((h - base) / HQ / 5), 0, 65535)
            tiles.append([t[0], t[1], base])
        save16(H, "mid-%02d.png" % (pi // 16)); mid_packs.append({"h": "mid-%02d.png" % (pi // 16), "cols": cols, "tiles": tiles})
    save16(np.clip(np.round((farh - fbase) / 0.1), 0, 65535), "far.png")
    Image.fromarray(rgb).save(os.path.join(out, "color.jpg"), quality=84)
    hc = street(px, pz)
    step = 2; pidx = np.arange(0, len(px), step)
    sections = []
    for name, lo, la in C.get("sights", []):
        x, z = loc(lo, la); d, k_ = tree.query([x, z])
        sections.append({"name": name, "s": int(k_), "x": round(x, 1), "z": round(z, 1)})
    sections.sort(key=lambda q: q["s"])
    gap = 10 if TRAIL else 30; kept = []
    for q in sections:
        if not kept or q["s"] > kept[-1]["s"] + gap: kept.append(q)
    sections = kept
    sections[0]["s"] = 0
    elev = [float(v) for v in hc[::10]]
    dm = lambda v: int(round(v * 10))
    # the pavement round each block: its outline with the middle left out (a small island is pavement all through)
    flat = lambda r: [dm(v) for xz in list(r.coords)[:-1] for v in xz]
    walks = []
    for bi, b in enumerate(blocks):
        ring = paving[bi] if PAVED else b.difference(b.buffer(-WALK))
        if aside is not None: ring = ring.difference(aside)
        if PAVED:
            # a paved block has a hole for every lawn; a hair-wide cut from each hole upward leaves outlines with no
            # holes in them, which the game's triangulator cannot get wrong
            cuts = []
            for q in (ring.geoms if ring.geom_type in ("MultiPolygon", "GeometryCollection") else [ring]):
                if q.geom_type == "Polygon":
                    for r in q.interiors:
                        c_ = Polygon(r).representative_point(); cuts.append(LineString([(c_.x, c_.y), (c_.x, q.bounds[3] + 1)]).buffer(0.004, cap_style=2))
            if cuts: ring = ring.difference(unary_union(cuts))
        for q in (ring.geoms if ring.geom_type in ("MultiPolygon", "GeometryCollection") else [ring]):
            if q.geom_type != "Polygon" or q.area < 2: continue
            # (a made town has so much pavement that a whole block's outline at once falls into a great many slivers:
            # it is laid in slabs, which meet exactly)
            for q in (M.slabs(q) if M else ROWS.slabs(q) if ROWS else __import__("la").slabs(q, 32) if C.get("slabs") else [q]):
                q = q.segmentize(16.0 if ROWS else 8.0 if C.get("slabs") else 5.0)
                walks.append({"o": flat(q.exterior), "h": [flat(r) for r in q.interiors if Polygon(r).area > 1]})
    # the roadway traffic can really use: for each stretch, how far left and right of its middle line stays clear of
    # pavements and buildings from one junction to the next (an old town's lanes narrow, and some are squares now)
    shut = [b for b in blocks] + [Polygon([(b["p"][i] / 10, b["p"][i + 1] / 10) for i in range(0, len(b["p"]), 2)]).buffer(0) for b in out_b if b.get("m", 0) < 3 and len(b["p"]) >= 6]
    shut_t = STRtree(shut)
    def clear_way(g):
        L_ = LineString(g["p"]); a_ = min(reach.get(g["a"], 0), L_.length * 0.45); b_ = min(reach.get(g["b"], 0), L_.length * 0.45); h_ = g["w"] / 2; lo, hi = -h_, h_
        for s_ in np.arange(a_, L_.length - b_ + 1.5, 3.0):
            s_ = min(s_, L_.length - b_); p0 = L_.interpolate(max(0, s_ - 0.5)); p1 = L_.interpolate(min(L_.length, s_ + 0.5)); d_ = math.hypot(p1.x - p0.x, p1.y - p0.y) or 1
            tx_, tz_ = (p1.x - p0.x) / d_, (p1.y - p0.y) / d_; m_ = L_.interpolate(s_)
            cut_ = LineString([(m_.x + tz_ * h_, m_.y - tx_ * h_), (m_.x - tz_ * h_, m_.y + tx_ * h_)])      # from the left kerb to the right one
            near_s = [shut[i] for i in shut_t.query(cut_)]
            if near_s: cut_ = cut_.difference(unary_union([q for q in near_s]))
            best = None
            for q in (cut_.geoms if hasattr(cut_, "geoms") else [cut_]):
                if q.is_empty: continue
                o_ = sorted(-(x - m_.x) * tz_ + (z - m_.y) * tx_ for x, z in (q.coords[0], q.coords[-1])); r_ = (max(lo, o_[0]), min(hi, o_[1]))
                if best is None or r_[1] - r_[0] > best[1] - best[0]: best = r_
            if best is None or best[1] - best[0] < 2: return [0, 0]
            lo, hi = best
        return [round(lo, 1), round(hi, 1)]
    if ROWS: log("  walls: %d between houses, %d drawn, %d of them on a street" % ROWS.faces(out_b, segs))
    if C.get("dense"):      # a part of a building mapped as starting high up, with nothing mapped under it: bring it down to what is there, unless a street runs beneath
        PB = [Polygon([(b["p"][i] / 10, b["p"][i + 1] / 10) for i in range(0, len(b["p"]), 2)]).buffer(0) for b in out_b]; BT = STRtree(PB); gone = set(); n_dn = 0
        RD_ = unary_union([LineString(g["p"]).buffer(3) for g in segs])
        for i, b in sorted(enumerate(out_b), key=lambda q: q[1].get("m", 0)):
            m = b.get("m", 0)
            if m < 4 or PB[i].area < 1: continue
            under = [j for j in BT.query(PB[i]) if j != i and j not in gone and out_b[j].get("m", 0) < m and PB[i].intersection(PB[j]).area > 0.3 * PB[i].area]
            to = max([min(out_b[j]["h"], m) for j in under] + [0])
            if to > m - 4: continue
            if b["h"] - m < 6: gone.add(i); continue
            if b["h"] > 270 or PB[i].intersects(RD_): continue      # towers that do stand on legs, and bridges over a street
            b["m"] = round(to, 1); n_dn += 1
        out_b = [b for i, b in enumerate(out_b) if i not in gone]; print("  hanging parts: %d brought down, %d dropped" % (n_dn, len(gone)))
    cityj = {
        "box": [X0, Z0, X1, Z1], "kerb": KERB, "walk": WALK,
        "buildings": out_b,
        "walks": walks,
        "streets": [{"p": [dm(v) for xz in g["p"] for v in xz], "w": round(g["w"], 1), "l": g["l"], "o": g["o"],
                     "a": round(reach.get(g["a"], 0), 1), "b": round(reach.get(g["b"], 0), 1), **({"x": g["x"], "c": [round(0.4 - g["w"] / 2, 1), round(g["w"] / 2 - 0.4, 1)]} if g.get("x") else {"c": clear_way(g)} if C.get("traffic") else {})} for g in segs],
        "trees": [dm(v) for p in trees for v in p], "lamps": [dm(v) for p in lamps for v in p],
        "signals": [dm(v) for q in signals for v in q], "rails": [[dm(v) for xz in r for v in xz] for r in rails], "walls": walls,
        "sights": [[q["name"], q["x"], q["z"]] for q in sections],
    }
    def rings(geom_, seg_=None):
        out_ = []
        for q in (geom_.geoms if geom_.geom_type in ("MultiPolygon", "GeometryCollection") else [geom_]):
            if q.geom_type != "Polygon" or q.area < 2: continue
            if seg_: q = q.segmentize(seg_)
            out_.append({"o": flat(q.exterior), "h": [flat(r) for r in q.interiors if Polygon(r).area > 1]})
        return out_
    if C.get("skyline"):
        # the town beyond the square: a plain block for each building tall enough to be seen over what is nearer
        sky = []
        for o in OFF or OB:
            hs = [float(o["height"] or (C.get("guess") and o["num_floors"] or 0) * 3.6)]; g = shapely.wkb.loads(o["geometry"]).convex_hull
            if g.geom_type != "Polygon": continue
            c_ = loc(g.centroid.x, g.centroid.y); d_ = city.distance(Point(c_)) if C.get("shape") else max(X0 - c_[0], c_[0] - X1, Z0 - c_[1], c_[1] - Z1)
            if ROWS and not hs[0]: hs[0] = (o.get("num_floors") or 5) * ROWS.FLOOR + 4
            if d_ < C.get("beyond", 0) or hs[0] < C["skyline"][0] + d_ * C["skyline"][1] and not (ROWS and d_ < C.get("roofs", 0) and hs[0] > 12 and g.area * 8.1e9 > 200): continue
            q = Polygon([loc(x, y) for x, y in g.exterior.coords]); 
            if q.area < 120 or q.intersects(shown): continue
            r = list(q.minimum_rotated_rectangle.exterior.coords); ax, az = r[1][0] - r[0][0], r[1][1] - r[0][1]; bx_, bz_ = r[2][0] - r[1][0], r[2][1] - r[1][1]
            k_ = math.sqrt(q.area / (math.hypot(ax, az) * math.hypot(bx_, bz_) + 1e-6))
            sky += [round(c_[0]), round(c_[1]), round(math.hypot(ax, az) * k_ / 2, 1), round(math.hypot(bx_, bz_) * k_ / 2, 1), round(math.atan2(az, ax), 2), round(hs[0]), int(h01(o["id"]) * 255)]
        cityj["skyline"] = sky; log("  skyline of %d" % (len(sky) // 7))
    if ROWS:
        cityj["rows"] = 1; br_ = []; from shapely.ops import linemerge; same = {}
        cityj["own"] = [{"n": n_, "p": [dm(v) for xz in max((q for q in geom(o) or [Polygon([loc(x, y) for x, y in shapely.wkb.loads(o["geometry"]).convex_hull.exterior.coords])]), key=lambda q: q.area).exterior.coords[:-1] for v in xz]} for n_ in C["own"] for o in [max((o for o in OB if (o.get("names") or {}).get("primary") == n_), key=lambda o: shapely.wkb.loads(o["geometry"]).area, default=None)] if o]
        for nd, t in streets.values():          # the bridges over the river, for their arches
            if t.get("bridge") not in (None, "no"):
                q = [P[n_] for n_ in nd if n_ in P and city.contains(Point(P[n_]))]
                if len(q) > 1: same.setdefault((t.get("name") or "", round(street_width(t, SW), 1)), []).append(LineString(q))
        for (n_, w_), L_ in same.items():
            m_ = linemerge(L_) if len(L_) > 1 else L_[0]; br_ += [{"n": n_, "w": w_, "p": [dm(v) for xz in g.coords for v in xz]} for g in getattr(m_, "geoms", [m_])]
        cityj["bridges"] = br_
    for k_ in ("cabs", "parkfar", "white", "left", "town", "slabs"):
        if C.get(k_): cityj[k_] = C[k_]
    if C.get("spots"):          # places the town's own file stands things at: named ones from here, and every mapped node of a kind: [x, z, ...]
        sp = cityj["spots"] = {}
        for n_, q in C["spots"].get("at", {}).items(): sp[n_] = [dm(v) for i in range(0, len(q), 2) for v in loc(q[i], q[i + 1])]
        for n_, (key, val) in C["spots"].get("nodes", {}).items(): sp[n_] = [dm(v) for k, (lo, la, t) in nodes.items() if t.get(key) == val and inside(P[k]) for v in P[k]]
    if C.get("quiet"): 
        for g, e_ in zip(segs, cityj["streets"]):
            if g["name"] in C["quiet"]: e_["q"] = 1          # no traffic, no paint and nothing parked: a drive through the park
    if level is not None: cityj["water"] = {"y": round(level, 2), "polys": rings(water)}
    if ponds:
        cityj["water"]["polys"] = rings(MultiPolygon([g for g in water.geoms if not any(g is q for q in ponds_)]))
        for g, y_ in ponds: cityj["water"]["polys"] += [dict(e_, y=round(y_, 2)) for e_ in rings(g)]
    if M:
        cityj["water"]["polys"] += rings(to_loc(M.ocean())); cityj["made"] = M.extras(loc_v := (lambda x, y: (round(x + M.E0 - e_org, 1), round(-(y + M.N0 - n_org), 1))), nodes, ways)
        cityj["lots"] = [dm(v) for r in stalls for v in r]
        cityj["palms"] = [dm(v) for p in palms for v in p]
    if ship_marks: cityj["ships"] = ship_marks
    if stones: cityj["stones"] = [dm(v) for p in stones for v in p]
    if soft: cityj["soft"] = soft
    if C.get("line"): cityj["line"] = C["line"]
    if PAVED: cityj["paved"] = PAVED
    if C.get("narrow"): cityj["narrow"] = 1
    if C.get("heist"): cityj["heist"] = C["heist"]      # the part of town a heist keeps to (townRoads, js/heist-core.js)
    if C.get("traffic"): cityj["traffic"] = 1      # moving cars and walk signals (js/city-traffic.js)
    if TRAIL:           # what the route runs over, every 2 m: 0 a street, 1 a square or a path, 2 a pavement (drawn a kerb higher)
        jj = np.clip(np.round(pz[pidx] - Z0).astype(int), 0, GH - 1); ii_ = np.clip(np.round(px[pidx] - X0).astype(int), 0, GW - 1)
        cityj["lift"] = [int(v) for v in np.where(walk[jj, ii_], 2, np.where(raised[jj, ii_], 1, 0))]
    json.dump(cityj, open(os.path.join(out, "city.json"), "w"), separators=(",", ":"))
    hstart = math.atan2(px[12] - px[0], -(pz[12] - pz[0]))
    meta = {
        "id": cid, "name": C["name"], "state": C["state"], "difficulty": C["difficulty"], "stages": [],
        "length": round(L), "gain": round(sum(max(0, b - a) for a, b in zip(elev, elev[1:]))), "elevMin": round(min(elev)), "elevMax": round(max(elev)),
        "origin": {"lat": round(lat0, 6), "lon": round(lon0, 6), "utmZone": zone, "e": e_org, "n": n_org},
        "biome": "city", **({"rows": C.get("shape") or [[X0, Z0, X1, Z1]]} if ROWS else {}), **({"turn": C["turn"]} if C.get("turn") else {}), **({"sea": 0.0, "sky": M.SKY} if M else {}), **({"sky": C["sky"]} if C.get("sky") else {}), "lidar": 0.0, "pathStep": step, "path": [[dm(px[i]), dm(pz[i])] for i in pidx], "startHeading": round(hstart, 4),
        "near": {"size": NEAR, "n": n1, "q": HQ, "packs": packs},
        "mid": {"size": MID, "n": n2, "res": MIDRES, "q": HQ * 5, "packs": mid_packs},
        "far": {"file": "far.png", "x0": fx0, "z0": fz0, "size": fsize, "n": fn, "base": fbase, "q": 0.1},
        "color": {"file": "color.jpg", "x0": cx0, "z0": cz0, "res": cres, "w": rgb.shape[1], "h": rgb.shape[0]},
        "water": [], "obstacles": [], "feats": [], "rocks": [], "zones": [],
        "paved": {"width": 12, "loop": False, "y": [int(round(hc[i] * 100)) for i in pidx], "sections": [{"name": q["name"], "s": q["s"]} for q in sections]},
        "city": {"file": "city.json"},
        "source": {"route": C["source"], "named": 1.0, "note": C["note"]},
    }
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), separators=(",", ":"))
    size = sum(os.path.getsize(os.path.join(out, f_)) for f_ in os.listdir(out))
    log("  wrote %s: %.1f MB, %.0f s" % (cid, size / 1e6, time.time() - t0))
    return {"id": cid, "length": meta["length"], "gain": meta["gain"], "lidar": 0.0, "bytes": size,
            "lat": meta["origin"]["lat"], "lon": meta["origin"]["lon"], "biome": "city", "elevMax": meta["elevMax"], "approx": False}


if __name__ == "__main__":
    idxp = os.path.join(B.OUT, "index.json")
    index = json.load(open(idxp)) if os.path.exists(idxp) else {}
    for cid in sys.argv[1:] or ["k20"]:
        index[cid] = bake(cid)
        json.dump(index, open(idxp, "w"), indent=1)
