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
import os, sys, json, math, glob, hashlib, pickle, time, heapq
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
from shapely.ops import unary_union
import shapely.wkb

KERB = 0.10        # how far the blocks stand above the street in the ground the rig drives on (drawn 0.15)
WALK = 3.6         # pavement width inside the kerb, m
DRIVE = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "primary_link", "secondary_link", "tertiary_link"}


def osm(cfg, cdir):
    """Nodes and ways inside the city's box, fetched in quarters (the API caps a request at 50,000 nodes)."""
    w, s, e, n = cfg["bbox"]; mx, my = (w + e) / 2, (s + n) / 2
    nodes, ways, rels = {}, {}, {}
    for i, q in enumerate([(w, s, mx, my), (mx, s, e, my), (w, my, mx, n), (mx, my, e, n)]):
        f = os.path.join(cdir, "osm_%d.xml" % i)
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180); r.raise_for_status()
            open(f, "wb").write(r.content)
        for el in ET.parse(f).getroot():
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), tags)
            elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], tags)
            elif el.tag == "relation": rels[el.get("id")] = ([(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")], tags)
    return nodes, ways, rels


def street_width(t):
    """Kerb to kerb, from the mapped lanes. Salt Lake's streets are 132 feet between property lines."""
    try: return float(t["width"])
    except Exception: pass
    hw = t["highway"]
    try: lanes = int(t.get("lanes", ""))
    except ValueError: lanes = {"primary": 4, "secondary": 4, "tertiary": 2}.get(hw, 2)
    one = t.get("oneway") == "yes"
    if hw in ("residential", "living_street", "unclassified") and "lanes" not in t: return 8.0 if hw != "residential" else 10.0
    return float(np.clip(lanes * 3.5 + (2.6 if one else 5.2), 7, 32))


def h01(*a):
    return int(hashlib.md5(repr(a).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def bake(cid):
    C = json.load(open(os.path.join(HERE, "cities.json")))[cid]
    t0 = time.time(); log("==", cid, C["name"])
    cdir = os.path.join(B.CACHE, C["cache"]); os.makedirs(cdir, exist_ok=True)
    nodes, ways, rels = osm(C, cdir)
    W_, S_, E_, N_ = C["bbox"]

    # ---- the street graph and the tour through it
    streets = {k: v for k, v in ways.items() if v[1].get("highway") in DRIVE and v[1].get("area") != "yes"}
    use = {}
    for k, (nd, t) in streets.items():
        for n_ in nd: use[n_] = use.get(n_, 0) + 1
    def named(name): return {n_ for nd, t in streets.values() if (t.get("name") or "").lower() == name.lower() for n_ in nd}
    def corner(a, b):
        A, Bn = named(a), named(b); both = sorted(A & Bn)
        if both: return both[0]
        # no shared node (a divided street): the closest pair
        best = min(((nodes[p][0] - nodes[q][0]) ** 2 + (nodes[p][1] - nodes[q][1]) ** 2, p) for p in A for q in Bn)
        return best[1]
    lon0, lat0 = nodes[corner(*C["tour"][0])][:2]
    zone = int((lon0 + 180) // 6) + 1
    utm = (26900 if lon0 < -30 else 32600) + zone
    tr = pyproj.Transformer.from_crs(4326, utm, always_xy=True); tr_inv = pyproj.Transformer.from_crs(utm, 4326, always_xy=True)
    e0, n0 = tr.transform(lon0, lat0); e_org = math.floor(e0) + 0.5; n_org = math.floor(n0) + 0.5
    def loc(lon, lat):
        e, n = tr.transform(lon, lat); return e - e_org, -(n - n_org)
    P = {k: loc(v[0], v[1]) for k, v in nodes.items()}
    bx = [loc(W_, S_), loc(E_, S_), loc(E_, N_), loc(W_, N_)]
    # the city's square, inside the fetched box and on whole 128 m tiles
    X0 = math.ceil(max(bx[0][0], bx[3][0]) / NEAR) * NEAR; X1 = math.floor(min(bx[1][0], bx[2][0]) / NEAR) * NEAR
    Z0 = math.ceil(max(bx[2][1], bx[3][1]) / NEAR) * NEAR; Z1 = math.floor(min(bx[0][1], bx[1][1]) / NEAR) * NEAR
    city = box(X0, Z0, X1, Z1); inner = box(X0 + 6, Z0 + 6, X1 - 6, Z1 - 6)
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
    wp = [corner(*c) for c in C["tour"]]
    tour = [wp[0]]
    for a, b in zip(wp, wp[1:]): tour += route(a, b)[1:]
    px = np.array([P[k][0] for k in tour]); pz = np.array([P[k][1] for k in tour])
    # a metre apart, with the street corners eased into curves a rig can hold
    seg = np.hypot(np.diff(px), np.diff(pz)); keep = np.r_[True, seg > 0.01]; px, pz = px[keep], pz[keep]
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]
    si = np.linspace(0, s[-1], int(s[-1]) + 1)
    px = ndimage.gaussian_filter1d(np.interp(si, s, px), 5.0, mode="nearest"); pz = ndimage.gaussian_filter1d(np.interp(si, s, pz), 5.0, mode="nearest")
    for _ in range(2):
        s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; si = np.arange(0, int(s[-1]) + 1, dtype=np.float64)
        px = np.interp(si, s, px); pz = np.interp(si, s, pz)
    s = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(pz)))]; L = float(s[-1])
    tree = cKDTree(np.c_[px, pz])
    log("  tour %.2f km" % (L / 1000))

    # ---- the streets as ground: every street's kerb-to-kerb strip, joined; what is left inside the square is blocks
    strips = []; segs = []
    for k, (nd, t) in streets.items():
        pts = [P[n_] for n_ in nd if n_ in P]
        if len(pts) < 2: continue
        w = street_width(t); strips.append(LineString(pts).buffer(w / 2, resolution=6))
    road = unary_union(strips).buffer(0.01)
    # markings are drawn per stretch between junctions
    for k, (nd, t) in streets.items():
        w = street_width(t)
        try: lanes = int(t.get("lanes", ""))
        except ValueError: lanes = max(1, int((w - 4) // 3.5))
        cut = [0] + [i for i in range(1, len(nd) - 1) if use.get(nd[i], 0) > 1] + [len(nd) - 1]
        for a, b in zip(cut, cut[1:]):
            pts = [P[n_] for n_ in nd[a:b + 1] if n_ in P]
            if len(pts) < 2 or not city.intersects(LineString(pts)): continue
            segs.append({"p": pts, "w": w, "l": lanes, "o": 1 if t.get("oneway") in ("yes", "-1") else 0, "a": nd[a], "b": nd[b], "name": t.get("name")})
    # how far a junction reaches along each street that meets it: half the widest street there, and a little
    reach = {}
    for g in segs:
        for e_ in (g["a"], g["b"]):
            if use.get(e_, 0) > 1: reach[e_] = max(reach.get(e_, 0), g["w"] / 2 + 1.5)
    blocks = []
    land = city.difference(road)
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
    green, lots, service = [], [], []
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
    for mem, t in rels.values():          # lawns and parks mapped as relations
        if t.get("type") == "multipolygon" and (t.get("leisure") in ("park", "garden") or t.get("landuse") == "grass"):
            for ty, ref, role in mem:
                if ty == "way" and role == "outer" and ref in ways:
                    g = way_poly(ways[ref][0])
                    if g is not None: green.append(g)
    cls = np.full((GH, GW), DIRT, np.uint8)
    cls[raster(green)] = GRASS
    cls[raster(lots, service)] = ASPHALT
    raised = raster([b.buffer(-1.0) for b in blocks])
    walk = raster([b.difference(b.buffer(-WALK)) for b in blocks])
    cls[walk] = DIRT
    cls[raster([road])] = ASPHALT

    # ---- buildings (Overture: outlines with heights; parts carry the towers, spires and domes)
    import ovt
    bb = {"c": tuple(C["bbox"])}
    OB = ovt.scan("buildings", "building", bb, ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height", "class", "subtype"], os.path.join(cdir, "ovb.pkl"))
    OP = ovt.scan("buildings", "building_part", bb, ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height"], os.path.join(cdir, "ovbp.pkl"))
    OB = list(OB.values())[0]; OP = list(OP.values())[0]
    def geom(o):
        g = shapely.wkb.loads(o["geometry"]); out = []
        for q in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
            if q.geom_type != "Polygon": continue
            xy = [loc(x, y) for x, y in q.exterior.coords]
            q2 = Polygon(xy)
            if not q2.is_valid: q2 = q2.buffer(0)
            if q2.geom_type == "Polygon" and q2.area > 6: out.append(q2.simplify(0.25))
        return out
    parts = [(o, g) for o in OP for g in geom(o)]
    ptree = cKDTree(np.array([[g.centroid.x, g.centroid.y] for o, g in parts])) if parts else None
    marks = {v: k for k, v in C.get("marks", {}).items()}
    out_b = []; cover = []
    def height(o, g, parent=None):
        if o.get("height"): return float(o["height"])
        if o.get("num_floors"): return o["num_floors"] * 3.7 + 1.2
        if parent: return parent
        c = o.get("class"); a = g.area; r = h01(round(g.centroid.x), round(g.centroid.y))
        if c in ("garage", "shed", "carport", "shelter", "roof"): return 3.0 + r
        if c in ("house", "terrace") or (o.get("subtype") == "residential" and a < 320): return 5.5 + 3 * r
        if c in ("apartments", "hotel", "office"): return 12 + 14 * r
        return 6 + 8 * r if a < 1500 else 9 + 9 * r
    def style(o, g, h, name, mark):
        c = o.get("class"); st = o.get("subtype"); a = g.area
        if mark or c in ("temple", "church", "cathedral", "public", "government") or st in ("religious",) or (st == "civic" and h > 12): return 5        # stone
        if c == "parking" or "parking" in (name or "").lower() or "terrace" == (name or "").lower()[-7:]: return 3
        if c in ("house", "terrace", "garage", "shed", "carport") or (st == "residential" and a < 320 and h < 11): return 4
        if h >= 42: return 0
        if c in ("stadium",) or (a > 6000 and h < 22): return 6
        if h >= 15: return 1
        return 2
    def add(o, g, h, mh, roof, rh, name, mark, st):
        if not g.intersects(city): return
        ring = list(g.exterior.coords)[:-1]
        if Polygon(ring).exterior.is_ccw: ring = ring[::-1]       # x east, z south: this order puts the outside on the left
        e = {"p": [int(round(v * 10)) for xz in ring for v in xz], "h": round(h, 1), "s": st, "c": int(h01(o["id"]) * 255)}
        if mh: e["m"] = round(mh, 1)
        if roof and roof != "flat": e["r"] = roof; e["rh"] = round(rh, 1)
        if name: e["n"] = name
        if mark: e["k"] = mark
        out_b.append(e)
        if not mh or mh < 2.5: cover.append(g)
    for o in OB:
        name = (o.get("names") or {}).get("primary")
        for g in geom(o):
            mark = marks.get(name)
            mine = [parts[i] for i in ptree.query_ball_point([g.centroid.x, g.centroid.y], math.sqrt(g.area) * 1.6 + 20)] if ptree is not None else []
            mine = [(po, pg) for po, pg in mine if g.buffer(1).contains(pg.centroid)]
            h = height(o, g)
            if mark == "temple": h = 32.0
            st = style(o, g, h, name, mark)
            if mine and sum(pg.area for po, pg in mine) > 0.4 * g.area:
                for po, pg in mine:
                    ph = height(po, pg, h); roof = po.get("roof_shape") or "flat"
                    if mark == "temple" and roof == "gabled": ph = 36.0          # the body of the temple; its towers carry the height
                    w_ = math.sqrt(pg.area)
                    rh = po.get("roof_height") or {"pyramidal": min(ph * 0.3, w_ * 1.6), "cone": min(ph * 0.3, w_ * 1.6), "dome": w_ * 0.5, "onion": w_ * 0.9, "gabled": min(w_ * 0.3, 6), "hipped": min(w_ * 0.3, 6)}.get(roof, 0)
                    add(po, pg, ph, po.get("min_height") or 0, roof, min(rh, ph * 0.6), name, mark, st)
                cover.append(g)
            else:
                roof = o.get("roof_shape") or ("gabled" if st == 4 and g.area < 420 else "flat")
                w_ = math.sqrt(g.area)
                rh = o.get("roof_height") or {"dome": min(w_ * 0.28, h * 0.6), "gabled": min(w_ * 0.28, 3.2), "hipped": min(w_ * 0.28, 3.2), "pyramidal": min(h * 0.3, w_)}.get(roof, 0)
                if roof in ("gabled", "hipped") and not o.get("height"): h += rh
                add(o, g, h, o.get("min_height") or 0, roof, min(rh, h * 0.7), name, mark, st)
    footprint = unary_union(cover) if cover else Polygon()
    cls[raster([footprint]) & (cls == GRASS)] = DIRT
    log("  %d buildings and parts" % len(out_b))

    # ---- street furniture
    trees, lamps, signals = [], [], []
    inside = lambda p: X0 + 3 < p[0] < X1 - 3 and Z0 + 3 < p[1] < Z1 - 3
    block_edge = unary_union([b.exterior for b in blocks])
    from shapely.prepared import prep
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
    rails = []
    for k, (nd, t) in ways.items():
        if t.get("railway") in ("light_rail", "tram") and t.get("tunnel") != "yes":
            pts = [P[n_] for n_ in nd if n_ in P and inside(P[n_])]
            if len(pts) > 1: rails.append(pts)
    # garden and boundary walls (the wall round Temple Square is mapped stretch by stretch, with its gates left open)
    walls = []; wb = C.get("wall")
    def feet(v):
        try: return float(v.replace("'", "")) * (0.3048 if "'" in v else 1)
        except Exception: return 0
    for k, (nd, t) in ways.items():
        if t.get("barrier") == "wall":
            ll = [nodes[n_] for n_ in nd if n_ in nodes]; pts = [P[n_] for n_ in nd if n_ in P and inside(P[n_])]
            if len(pts) < 2: continue
            tall = wb and all(wb["bbox"][0] < q[0] < wb["bbox"][2] and wb["bbox"][1] < q[1] < wb["bbox"][3] for q in ll)
            walls.append({"p": [int(round(v * 10)) for xz in pts for v in xz], "h": feet(t.get("height", "")) or (wb["h"] if tall else 2.2)})
    log("  %d trees, %d lamps, %d signals, %d rails" % (len(trees), len(lamps), len(signals), len(rails)))

    # ---- ground heights
    near = {(tx, tz) for tx in range(X0 // NEAR, X1 // NEAR) for tz in range(Z0 // NEAR, Z1 // NEAR)}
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
    terr = Terr(14, glon.min() - 0.002, glat.min() - 0.002, glon.max() + 0.002, glat.max() + 0.002)
    midh = terr.sample(glon, glat).astype(np.float32)
    # in town the ground is graded: take the lumps of the 10 m survey out, keep the lie of the land
    town = smooth(260, 60, np.maximum(np.maximum(X0 - GX, GX - X1), np.maximum(Z0 - GZ, GZ - Z1)))
    midh = ndimage.gaussian_filter(midh, 0.6) * (1 - town) + ndimage.gaussian_filter(midh, 3.0) * town
    fx0 = mx0 * MID - 14000; fz0 = mz0 * MID - 14000
    fsize = max((mx1 - mx0) * MID, (mz1 - mz0) * MID) + 28000
    fn = 257; fres = fsize / (fn - 1)
    FX, FZ = np.meshgrid(fx0 + np.arange(fn) * fres, fz0 + np.arange(fn) * fres)
    flon, flat = tr_inv.transform(e_org + FX, n_org - FZ)
    zf = int(np.clip(round(math.log2(40075000 * math.cos(math.radians(lat0)) / 256 / fres)), 7, 12))
    farh = np.maximum(Terr(zf, flon.min() - 0.01, flat.min() - 0.01, flon.max() + 0.01, flat.max() + 0.01).sample(flon, flat), -50)
    fbase = math.floor(float(farh.min()))
    far_at_mid = ndimage.map_coordinates(farh.astype(np.float32), [(GZ - fz0) / fres, (GX - fx0) / fres], order=1, mode="nearest")
    edge = np.minimum(np.minimum(GX - gx[0], gx[-1] - GX), np.minimum(GZ - gz[0], gz[-1] - GZ))
    midh = far_at_mid + (midh - far_at_mid) * smooth(60, 520, edge)
    midh = (np.round(midh / (HQ * 5)) * (HQ * 5)).astype(np.float32)          # the steps the mid tiles are stored in
    def street(X, Z):
        return ndimage.map_coordinates(midh, [(Z - gz[0]) / MIDRES, (X - gx[0]) / MIDRES], order=1, mode="nearest")
    near_h = {}; near_s = {}
    for (tx, tz) in near:
        xs = tx * NEAR + np.arange(NEAR + 1); zs = tz * NEAR + np.arange(NEAR + 1)
        X, Z = np.meshgrid(xs.astype(np.float64), zs.astype(np.float64))
        i0 = tx * NEAR - X0; j0 = tz * NEAR - Z0
        near_h[(tx, tz)] = (street(X, Z) + KERB * raised[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]).astype(np.float32)
        c = cls[j0:j0 + NEAR + 1, i0:i0 + NEAR + 1]
        near_s[(tx, tz)] = (c, (c == ASPHALT).astype(np.float32), np.zeros(c.shape, np.float32))

    # ---- colour: the satellite picture round the city, the city's own surfaces inside it
    cx0, cz0, cx1, cz1 = mx0 * MID, mz0 * MID, mx1 * MID, mz1 * MID
    cres = 10
    while (cx1 - cx0) / cres > 2048 or (cz1 - cz0) / cres > 2048: cres *= 2
    s2 = B.s2_read(lat0, lon0, tr_inv, cx0, cz0, cx1, cz1, e_org, n_org, cres)
    rgb = s2[0].copy() if s2 else np.full(((cz1 - cz0) // cres, (cx1 - cx0) // cres, 3), (150, 140, 120), np.uint8)
    pal = np.array([(150, 148, 142), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (84, 120, 60), (0, 0, 0), (0, 0, 0), (58, 59, 62)], np.uint8)
    a = pal[cls[cres // 2::cres, cres // 2::cres]]
    r0 = (Z0 - cz0) // cres; c0 = (X0 - cx0) // cres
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
    sections = [q for i, q in enumerate(sections) if i == 0 or q["s"] > sections[i - 1]["s"] + 30]
    sections[0]["s"] = 0
    elev = [float(v) for v in hc[::10]]
    dm = lambda v: int(round(v * 10))
    # the pavement round each block: its outline with the middle left out (a small island is pavement all through)
    walks = []
    for b in blocks:
        ring = b.difference(b.buffer(-WALK))
        for q in (ring.geoms if ring.geom_type in ("MultiPolygon", "GeometryCollection") else [ring]):
            if q.geom_type != "Polygon" or q.area < 2: continue
            q = q.segmentize(5.0)
            flat = lambda r: [dm(v) for xz in list(r.coords)[:-1] for v in xz]
            walks.append({"o": flat(q.exterior), "h": [flat(r) for r in q.interiors if Polygon(r).area > 1]})
    cityj = {
        "box": [X0, Z0, X1, Z1], "kerb": KERB, "walk": WALK,
        "buildings": out_b,
        "walks": walks,
        "streets": [{"p": [dm(v) for xz in g["p"] for v in xz], "w": round(g["w"], 1), "l": g["l"], "o": g["o"],
                     "a": round(reach.get(g["a"], 0), 1), "b": round(reach.get(g["b"], 0), 1)} for g in segs],
        "trees": [dm(v) for p in trees for v in p], "lamps": [dm(v) for p in lamps for v in p],
        "signals": [dm(v) for q in signals for v in q], "rails": [[dm(v) for xz in r for v in xz] for r in rails], "walls": walls,
        "sights": [[q["name"], q["x"], q["z"]] for q in sections],
    }
    json.dump(cityj, open(os.path.join(out, "city.json"), "w"), separators=(",", ":"))
    hstart = math.atan2(px[12] - px[0], -(pz[12] - pz[0]))
    meta = {
        "id": cid, "name": C["name"], "state": C["state"], "difficulty": C["difficulty"], "stages": [],
        "length": round(L), "gain": round(sum(max(0, b - a) for a, b in zip(elev, elev[1:]))), "elevMin": round(min(elev)), "elevMax": round(max(elev)),
        "origin": {"lat": round(lat0, 6), "lon": round(lon0, 6), "utmZone": zone, "e": e_org, "n": n_org},
        "biome": "city", "lidar": 0.0, "pathStep": step, "path": [[dm(px[i]), dm(pz[i])] for i in pidx], "startHeading": round(hstart, 4),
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
