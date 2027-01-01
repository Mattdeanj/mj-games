"""Rig Hero: Los Angeles for city.py (k23). Three real parts of the town set side by side on one made-up map.

Downtown, Hollywood and Santa Monica are 10 to 25 km apart, so this moves each one (and turns it, so that its streets run
along the map) until they lie next to each other, with a freeway along each seam. Inside a part everything is where it is
in life: the streets, buildings, trees, hills. What is made up is where the parts meet, the strip with the LA River
(its real shape and depth, pulled 600 m nearer), and how near the Hollywood sign's hill stands.

city.py asks for: osm(), overture(), ground(), picture(), and the few things an ordinary city does not have (river, beach,
pier). Places on the made-up map are (x east, y north) in metres from its south-west corner: `V` below.
"""
import os, math, pickle
import numpy as np
import pyproj, requests, shapely.wkb
import xml.etree.ElementTree as ET
from scipy import ndimage
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box, shape
from shapely.ops import unary_union, polygonize, transform as stf
from shapely.prepared import prep
import bake as B

UTM = 26911
TO = pyproj.Transformer.from_crs(4326, UTM, always_xy=True); BACK = pyproj.Transformer.from_crs(UTM, 4326, always_xy=True)
W, H = 3328, 2688                            # the map: 26 by 21 tiles of 128 m
E0, N0 = 381767.0, 3766830.0                 # where its corner is put down: downtown stays about where it really is
MID_V = (1664, 1280)                         # the spot near the middle (whole tiles from each edge), which the game's own measure starts from
SEAM = 16                                    # half a seam: the freeway and its verges, m


class Part:
    """A piece of the town: the real spot (e, n) that is its middle, how far it is turned, and the box of it that is used."""
    def __init__(s, key, bbox, n, mid, rot, rect, at, up):
        s.key, s.bbox, s.n, s.up = key, bbox, n, up
        s.e, s.nn = mid; s.c, s.s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        s.ox, s.oy = at[0] - rect[0], at[1] - rect[1]          # its own measure to the map's
        s.rect = (at[0], at[1], at[0] + rect[2] - rect[0], at[1] + rect[3] - rect[1])
    def v(s, lon, lat):
        e, n = TO.transform(lon, lat); e = np.asarray(e) - s.e; n = np.asarray(n) - s.nn
        return e * s.c - n * s.s + s.ox, e * s.s + n * s.c + s.oy
    def real(s, x, y):
        a = np.asarray(x) - s.ox; b = np.asarray(y) - s.oy
        return BACK.transform(s.e + a * s.c + b * s.s, s.nn - a * s.s + b * s.c)
    def off(s, x, y):
        r = s.rect; dx = np.maximum(np.maximum(r[0] - x, x - r[2]), 0); dy = np.maximum(np.maximum(r[1] - y, y - r[3]), 0)
        return np.hypot(dx, dy)


SX, SY, RX, XC = 1716.0, 1716.0, 3142.0, 3208.0          # the two freeways, the road along the river, the river's middle
SM = Part("sm", (-118.5086, 34.0024, -118.4822, 34.0245), (3, 3), (361999.67, 3764493.40), -43.39, (-800, -680, 900, 1020), (0, 0), 0)
HW = Part("hw", (-118.3475, 34.0945, -118.3200, 34.1075), (2, 2), (376950.55, 3774213.40), 0.638, (-860, -540, 840, 416), (0, 1732), -60)
DT = Part("dt", (-118.2740, 34.0340, -118.2260, 34.0630), (4, 3), (384349.14, 3768130.79), 38.31, (-850, -1300, 550, 1388), (1732, 0), -46)
PARTS = [SM, HW, DT]
SIGN = (900.0, 3880.0)                                    # the hill with the sign, put down 1.2 km north of Hollywood's edge (3 km in life)
_e, _n = TO.transform(-118.3217, 34.1341)
HILL = Part("hill", None, None, (_e, _n), 0, (-1500, -350, 1500, 1200), (SIGN[0] - 1500, SIGN[1] - 350), -200)

DRIVE = {"trunk": "primary", "trunk_link": "secondary", "primary": "primary", "secondary": "secondary", "tertiary": "tertiary", "unclassified": "unclassified", "residential": "residential",
         "living_street": "living_street", "primary_link": "primary_link", "secondary_link": "secondary_link", "tertiary_link": "tertiary_link"}
RIVER_FLOOR, RIVER_RIM, RIVER_DEEP = 24, 40, 6.4          # half the flat floor, half the top, and how deep (real: about 6 to 9 m)
RAMPS = [(330, 1), (1270, 1), (2360, -1)]                 # where a ramp leaves the road by the river, and which way it goes down (+ north)
RAMP_LONG = 72
SKY = "socal"                                             # the sky over it (SKIES in js/scenery.js)
DECK = 6.6                                                # the pier over the sea, m

# ---- the coast, on the map: Santa Monica's own, bent west at the top, where the hills come down to the sea
COAST = [(296, -40), (316, 130), (326, 330), (322, 480), (318, 660), (318, 900), (322, 1060), (330, 1240), (328, 1400), (312, 1500), (262, 1572), (170, 1612), (60, 1632), (-60, 1640)]
_sea = Polygon([(-60, -40)] + COAST)


def _ll(x, y): return BACK.transform(E0 + x, N0 + y)


BBOX = None
def bbox():
    a = [_ll(x, y) for x in (-1.5, W + 1.5) for y in (-1.5, H + 1.5)]
    return [min(q[0] for q in a) - 2e-4, min(q[1] for q in a) - 2e-4, max(q[0] for q in a) + 2e-4, max(q[1] for q in a) + 2e-4]


def origin(): return _ll(MID_V[0] + 0.01, MID_V[1] + 0.01)


def _fetch(p, cdir):
    d = os.path.join(cdir, p.key); os.makedirs(d, exist_ok=True); f = os.path.join(d, "all.pkl")
    if os.path.exists(f): return pickle.load(open(f, "rb"))
    w, s, e, n = p.bbox; nx, ny = p.n; N, Y, R = {}, {}, {}
    for j in range(ny):
        for i in range(nx):
            q = os.path.join(d, "osm_%d.xml" % (j * nx + i))
            if not os.path.exists(q):
                r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % (w + (e - w) * i / nx, s + (n - s) * j / ny, w + (e - w) * (i + 1) / nx, s + (n - s) * (j + 1) / ny), timeout=180)
                r.raise_for_status(); open(q, "wb").write(r.content)
            for el in ET.parse(q).getroot():
                t = {k.get("k"): k.get("v") for k in el.findall("tag")}
                if el.tag == "node": N[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), t)
                elif el.tag == "way": Y[el.get("id")] = ([k.get("ref") for k in el.findall("nd")], t)
                elif el.tag == "relation": R[el.get("id")] = ([(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")], t)
    pickle.dump((N, Y, R), open(f, "wb")); return N, Y, R


# ---- the streets that are made up, as (name, points, width, lanes, one way, painted). Filled in by osm().
def extra():
    """The freeways along the seams, the way down to the coast road, the road by the river, the ramps into it, the pier."""
    fwy = {"highway": "primary", "lanes": "6", "width": "25"}
    L = [("Harbor Freeway", [(SX, 3), (SX, H - 3)], fwy), ("Santa Monica Freeway", [(3, SY), (SX, SY)], fwy),
         ("Santa Fe Avenue", [(RX, 3), (RX, H - 3)], {"highway": "secondary", "lanes": "2", "width": "14"}),
         ("Los Angeles River", [(XC, 24), (XC, H - 24)], {"highway": "tertiary", "width": "16", "ghost": "river"})]
    for y, s in RAMPS:
        L.append(("River ramp", [(RX, y - 14 * s), (XC - 32, y), (XC - 32, y + RAMP_LONG * s), (XC, y + (RAMP_LONG + 34) * s)], {"highway": "tertiary", "width": "9", "ghost": "river"}))
    L.append(("Santa Monica Pier", [(726, 670), (700, 664), (585, 661), (475, 660), (300, 660), (118, 661)], {"highway": "tertiary", "width": "8", "ghost": "pier"}))
    L.append(("California Incline", [(655, 1440), (666, 1510), (684, 1585), (728, 1650)], {"highway": "primary", "lanes": "2", "width": "11"}))
    return L


PIER = None; BEACH = None
def osm(cdir):
    """Nodes and ways on the made-up map, in the longitudes and latitudes of where it is put down."""
    global PIER, BEACH
    nodes, ways = {}, {}; xy = {}; uid = [0]
    def node(x, y, t=None):
        uid[0] += 1; k = "v%d" % uid[0]; lo, la = _ll(x, y); nodes[k] = (lo, la, t or {}); xy[k] = (x, y); return k
    def way(nd, t): uid[0] += 1; ways["w%d" % uid[0]] = (nd, t)
    def ring(g, t):
        for q in (g.geoms if hasattr(g, "geoms") else [g]):
            if q.geom_type == "Polygon" and q.area > 4: r = [node(*c) for c in list(q.exterior.coords)[:-1]]; way(r + [r[0]], t)
    X = extra(); made = unary_union([LineString(p).buffer(float(t["width"]) / 2 + 1) for _, p, t in X if "ghost" not in t])
    seams = []                                     # (along which line, where, node): the streets that come out on a made-up road
    beaches = []; piers = []
    for p in PARTS:
        N, Y, R = _fetch(p, cdir); r = p.rect; cell = box(*r); inner = box(r[0] + .5, r[1] + .5, r[2] - .5, r[3] - .5); P = {}
        ks = list(N); vx, vy = p.v(np.array([N[k][0] for k in ks]), np.array([N[k][1] for k in ks]))
        for k, a, b in zip(ks, vx, vy): P[k] = (float(a), float(b))
        inr = lambda q: r[0] < q[0] < r[2] and r[1] < q[1] < r[3]
        idm = {}
        def keep(k):
            if k not in idm: lo, la = _ll(*P[k]); idm[k] = p.key + k; nodes[idm[k]] = (lo, la, N[k][2]); xy[idm[k]] = P[k]
            return idm[k]
        for k in ks:
            if inr(P[k]) and N[k][2] and (N[k][2].get("natural") == "tree" or N[k][2].get("highway") in ("street_lamp", "traffic_signals")): keep(k)
        for wid, (nd, t) in Y.items():
            hw = t.get("highway"); nd = [k for k in nd if k in P]
            if len(nd) < 2: continue
            lay = t.get("layer", "0")
            if hw in DRIVE or (hw == "service" and t.get("service") == "alley"):
                if t.get("area") == "yes" or t.get("covered") == "yes" or t.get("tunnel") in ("yes", "covered") or lay.startswith("-") or "Lower" in t.get("name", "") or t.get("access") == "private": continue
                if t.get("name") in ("California Incline", "Santa Monica Freeway"): continue
                t = dict(t); t["part"] = p.key
                if hw == "service": t["highway"] = "living_street"; t["width"] = "6.2"; t["alley"] = "1"
                else: t["highway"] = DRIVE[hw]
                if p is SM and "Pacific Coast" in t.get("name", ""): nd = [k for k in nd if P[k][1] < 1430]      # the coast road: its top end climbs the Incline
                run = []
                def done():
                    if len(run) > 1: way(list(run), t)
                    run.clear()
                for a, b in zip(nd, nd[1:]):
                    A, Bb = P[a], P[b]; ia, ib = inr(A), inr(Bb)
                    if ia and not run: run.append(keep(a))
                    if ia and ib: run.append(keep(b))
                    elif ia != ib:
                        g = LineString([A, Bb]).intersection(cell); c = g.coords
                        end = c[-1] if ia else c[0]; q = end; edge = None
                        if p is DT: edge = ("V", SX, end[1]) if abs(end[0] - r[0]) < .01 else ("R", RX, end[1]) if abs(end[0] - r[2]) < .01 else None
                        elif abs(end[0] - r[2]) < .01: edge = ("V", SX, end[1])
                        elif abs(end[1] - (r[3] if p is SM else r[1])) < .01: edge = ("H", SY, end[0])
                        if edge and not t.get("alley"):
                            near = [s for s in seams if s[0] == edge[0] and abs(s[1] - edge[2]) < 9]
                            if near: k = near[0][2]
                            else:
                                pt = (edge[1], edge[2]) if edge[0] in "VR" else (edge[2], edge[1])
                                k = node(*pt, {"highway": "traffic_signals"} if t["highway"] in ("primary", "secondary") else None); seams.append((edge[0], edge[2], k))
                            e2 = node(*end); add = [e2, k]
                        else: add = [node(*end)]
                        if ia: run += add; done()
                        else: run[:] = add[::-1] + [keep(b)]
                    elif not ia: done()
                done(); continue
            if hw in ("motorway", "motorway_link", "construction", "proposed"): continue
            closed = nd[0] == nd[-1] and len(nd) > 3
            if closed and ("building" in t or "building:part" in t): continue
            area = closed and (t.get("landuse") or t.get("leisure") or t.get("natural") or t.get("amenity") or t.get("man_made") == "pier" or t.get("area") == "yes")
            if area:
                g = Polygon([P[k] for k in nd]); g = g if g.is_valid else g.buffer(0); g = g.intersection(inner)
                if g.is_empty: continue
                if t.get("natural") == "beach": beaches.append(g); continue
                if t.get("man_made") == "pier": piers.append(g); continue
                if t.get("natural") == "water" and p is DT: continue      # fountains; the river is drawn by rule
                ring(g, t); continue
            if t.get("natural") == "coastline" or t.get("waterway") or t.get("man_made") in ("breakwater", "groyne", "pier"): continue
            if not any(inr(P[k]) for k in nd): continue
            if hw or t.get("barrier") == "wall" or t.get("railway") in ("light_rail", "tram"):
                if t.get("railway") and (t.get("tunnel") == "yes" or t.get("bridge") == "yes"): continue
                g = LineString([P[k] for k in nd]).intersection(inner)
                for q in (g.geoms if hasattr(g, "geoms") else [g]):
                    if q.geom_type == "LineString" and len(q.coords) > 1: way([node(*c) for c in q.coords], t)
        for mem, t in R.values():
            if t.get("type") != "multipolygon" or not (t.get("leisure") in ("park", "garden") or t.get("landuse") == "grass" or t.get("natural") in ("beach",)): continue
            ln = [LineString([P[k] for k in Y[ref][0] if k in P]) for ty, ref, role in mem if ty == "way" and role != "inner" and ref in Y and sum(k in P for k in Y[ref][0]) > 1]
            if not ln: continue
            for g in polygonize(unary_union(ln + ([cell.buffer(300).exterior] if t.get("natural") == "beach" else []))):
                if t.get("natural") == "beach" and unary_union(ln).distance(g.representative_point()) > 250: continue
                g = g.intersection(inner)
                if g.is_empty: continue
                if t.get("natural") == "beach": beaches.append(g)
                else: ring(g, t)
    # the made-up roads: every street they cross or meet shares a node with them
    lines = {}
    for name, pts, t in X:
        ln = LineString(pts); on = []
        for s in seams:
            if (name == "Harbor Freeway" and s[0] == "V") or (name == "Santa Monica Freeway" and s[0] == "H") or (name == "Santa Fe Avenue" and s[0] == "R"): on.append((ln.project(Point(xy[s[2]])), s[2]))
        for i, q in enumerate(pts):
            k = next((k for k, v in xy.items() if k.startswith("v") and math.hypot(v[0] - q[0], v[1] - q[1]) < 1.5 and k in lines), None)
            if k is None:
                k = node(*q)
            on.append((ln.project(Point(q)), k))
        lines[name + str(len(lines))] = [on, ln, dict(t, name=name)]
    L = list(lines.values())
    for i, (on, ln, t) in enumerate(L):
        for on2, ln2, t2 in L[i + 1:]:
            if ln.distance(ln2) > 0.6: continue
            g = ln2.intersection(ln.buffer(0.7)); g = g.centroid; k = node(g.x, g.y); on.append((ln.project(g), k)); on2.append((ln2.project(g), k))
    for on, ln, t in L:
        if t["name"] in ("Santa Monica Pier", "California Incline"):
            for wid, (nd, t2) in list(ways.items()):
                if t2.get("highway") not in DRIVE or not t2.get("part"): continue
                out = [nd[0]]
                for a, b in zip(nd, nd[1:]):
                    g = LineString([xy[a], xy[b]])
                    if g.length > 0.1 and g.distance(ln) < 0.01:
                        c = g.intersection(ln).centroid; k = node(c.x, c.y); on.append((ln.project(c), k)); out.append(k)
                    out.append(b)
                ways[wid] = (out, t2)
            if t["name"] == "California Incline":      # its foot is the end of the coast road
                foot = [k for nd, t2 in ways.values() if "Pacific Coast" in t2.get("name", "") for k in (nd[0], nd[-1]) if xy[k][1] > 1400]
                for k in foot:
                    way([k, min(on)[1]], {"highway": "primary", "name": "Pacific Coast Highway", "lanes": "2", "width": "9", "oneway": "no"})
        on.sort(); nd = []
        last = None
        for s, k in on:
            if last is not None and s - last < 0.05: 
                # two nodes on one spot: one of them, for everybody
                old = nd[-1]
                for w_, (n2, t2) in list(ways.items()):
                    if k in n2: ways[w_] = ([old if q == k else q for q in n2], t2)
                for o2, _, _ in L: o2[:] = [(a, old if q == k else q) for a, q in o2]
                continue
            nd.append(k); last = s
        way(nd, t)
    PIER = unary_union(piers).buffer(0.5).buffer(-0.5)
    sea = _sea.difference(PIER)
    east = max(beaches, key=lambda g: g.area) if beaches else None
    strip = Polygon([c for c in COAST if c[1] < 1500] + [(560, 1500), (600, 1240), (600, 1000), (575, 760), (570, 640), (560, 400), (545, 200), (540, -40)])
    BEACH = (unary_union(beaches).intersection(strip.buffer(40)) if beaches else strip).union(strip).difference(_sea).intersection(box(0, 0, W, H))
    roads = unary_union([LineString([xy[k] for k in nd]).buffer(7) for nd, t in ways.values() if t.get("highway") in DRIVE and t.get("part") == "sm" and len(nd) > 1])
    BEACH = BEACH.difference(roads).difference(PIER.buffer(0.2)); BEACH = unary_union([g for g in (BEACH.geoms if hasattr(BEACH, "geoms") else [BEACH]) if g.area > 2500])
    ring(sea, {"natural": "water"}); ring(PIER, {"man_made": "pier"})
    print("  LA: beach %.1f ha, pier %.1f ha, %d seam junctions" % (BEACH.area / 1e4, PIER.area / 1e4, len(seams)))
    return nodes, ways, {}


def overture(cdir):
    """Buildings and parts, moved with the part of town they stand in. A building that a part's edge or a made-up road cuts is left out."""
    import ovt
    boxes = {p.key: p.bbox for p in PARTS}; C = ["id", "height", "num_floors", "names", "geometry", "roof_shape", "roof_height", "min_height"]
    OB = ovt.scan("buildings", "building", boxes, C + ["class", "subtype"], os.path.join(cdir, "building.pkl")); OP = ovt.scan("buildings", "building_part", boxes, C, os.path.join(cdir, "part.pkl"))
    made = prep(unary_union([LineString(p).buffer(float(t["width"]) / 2 + (2.5 if "ghost" not in t else 0.5)) for _, p, t in extra()] + [box(XC - 45, 0, W, H)])); sea = prep(_sea.difference(PIER.buffer(1)))
    out = [[], []]
    for p in PARTS:
        cell = prep(box(p.rect[0] + 1, p.rect[1] + 1, p.rect[2] - 1, p.rect[3] - 1))
        for k, rows in enumerate((OB[p.key], OP[p.key])):
            for o in rows:
                g = stf(lambda a, b: p.v(a, b), shapely.wkb.loads(o["geometry"]))
                if not cell.contains(g) or made.intersects(g) or sea.intersects(g): continue
                o = dict(o)
                if PIER.buffer(-1).contains(g.centroid): o["height"] = 3.4 + (g.area % 7) * 0.3 if g.area < 300 else 5.5 + (g.area % 5) * 0.4 if g.area < 900 else 8.5      # the sheds and halls on the pier: the survey gives none of them a height
                elif not o.get("height") and not o.get("num_floors") and g.area < 70: o["height"] = 3.1      # a kiosk, a shelter
                elif BEACH.buffer(4).contains(g.centroid): o["height"] = 3.6
                o["geometry"] = shapely.wkb.dumps(stf(lambda a, b: _ll(a, b), g)); out[k].append(o)
    return out


# ---------------------------------------------------------------- the lie of the land
def _blend(x, y, parts):
    d = np.stack([p.off(x, y) for p in parts]); m = d.min(0); w = np.exp(-(d - m) / (16 + 0.3 * m)); return w / w.sum(0)


def _coast(x, y):
    """Metres from the coast: more than 0 on land. South of the map it runs on south, and north of it west."""
    c = np.array([(250, -9000), (270, -3000)] + COAST + [(-3000, 2100), (-9000, 2600)], float); best = np.full(x.shape, 1e9)
    for a, b in zip(c, c[1:]):
        v = b - a; t = np.clip(((x - a[0]) * v[0] + (y - a[1]) * v[1]) / (v @ v), 0, 1); best = np.minimum(best, np.hypot(x - a[0] - v[0] * t, y - a[1] - v[1] * t))
    from matplotlib.path import Path
    sea = Path(np.r_[[(-99999, -9000)], c, [(-99999, 2600)]]).contains_points(np.c_[x.ravel(), y.ravel()]).reshape(x.shape)
    return np.where(sea, -best, best)


def ground(E, N, far=False):
    """Heights of the made-up map at UTM places, before any road is cut."""
    x = np.asarray(E) - E0; y = np.asarray(N) - N0; parts = PARTS + [HILL]; w = _blend(x, y, parts); h = np.zeros(x.shape)
    for p, k in zip(parts, w):
        lo, la = p.real(x, y); z = 11 if far else 14
        use = k > 0.002
        if not use.any(): continue
        t = B.Terr(z, lo[use].min() - .01, la[use].min() - .01, lo[use].max() + .01, la[use].max() + .01); h += k * (np.maximum(t.sample(lo, la), 0) + p.up)
    s = _coast(x, y); shore = np.where(s < 0, np.maximum(0.06 * s, -7.0), 0.055 * s)
    # (Hollywood lies 50 m up in life and has come down to the sea here: its ground climbs to that over the first few hundred metres, gently)
    shore = shore + np.clip((y - 1700) / 300, 0, 1) * 0.07 * np.maximum(s - 120, 0)
    h = np.where(s < 0, np.minimum(shore, 0), np.minimum(np.maximum(h, 1.2), np.maximum(shore, 0) + 0.5 * np.maximum(s - 700, 0)))
    return h.astype(np.float32)


def streets(x, y, h):
    """What the made-up roads do to the ground, on an 8 m grid (x, y on the map). Returns (with the pier, without it)."""
    def grade(h, pts, hs, half, ease):
        """A road bed: level across, at the heights given at its points, easing into the ground beside it."""
        pts = np.array(pts, float); best = np.full(x.shape, 1e9); bed = np.zeros(x.shape)
        for i in range(len(pts) - 1):
            a, v = pts[i], pts[i + 1] - pts[i]; t = np.clip(((x - a[0]) * v[0] + (y - a[1]) * v[1]) / (v @ v), 0, 1); d = np.hypot(x - a[0] - v[0] * t, y - a[1] - v[1] * t); m = d < best
            best[m] = d[m]; bed[m] = (hs[i] + (hs[i + 1] - hs[i]) * t)[m]
        k = B.smooth(half, half + ease, best); return bed * (1 - k) + h * k
    at = lambda h, px, py: ndimage.map_coordinates(h, [[(y[0, 0] - py) / 8], [(px - x[0, 0]) / 8]], order=1, mode="nearest")[0]
    line = lambda h, pts, sig: ndimage.gaussian_filter1d(np.array([at(h, *q) for q in pts]), sig, mode="nearest")
    # the freeways run smoothly along their seams, over whatever the two sides do
    for a, b in (((SX, 0), (SX, H)), ((0, SY), (SX, SY)), ((RX, 0), (RX, H))):
        n = int(math.hypot(b[0] - a[0], b[1] - a[1]) // 32); pts = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]; h = grade(h, pts, line(h, pts, 4), 20, 90)
    inc = [(655, 1400), (655, 1440), (666, 1510), (684, 1585), (728, 1650)]; top = at(h, 728, 1650); foot = at(h, 655, 1400); L = np.r_[0, np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(inc, inc[1:])])]
    h = grade(h, inc, foot + (top - foot) * B.smooth(0, 1, L / L[-1]), 9, 30)
    # the river: a concrete channel, its floor following the land
    dx = np.abs(x - XC); strip = (x > RX) & (y > -40) & (y < H + 40); rim = np.interp(y[:, 0], np.arange(0, H + 1, 32), ndimage.gaussian_filter1d([at(h, RX, v) for v in range(0, H + 1, 32)], 5))[:, None] * np.ones_like(x)
    k = B.smooth(W + 40, W + 400, x); h = np.where(x > RX + 8, rim * (1 - k) + h * k, h)
    cut = np.clip((RIVER_RIM - dx) / (RIVER_RIM - RIVER_FLOOR), 0, 1) * RIVER_DEEP; ends = np.clip(np.minimum(y - 8, H - 8 - y) / 56, 0, 1); cut = cut * ends; bed = rim - cut
    for y0, s in RAMPS:
        u = (y - y0) * s / RAMP_LONG; on = (x >= XC - 40.5) & (x <= XC - 23.5) & (u > -0.12) & (u < 1.12); bed = np.where(on, rim - np.clip(u, 0, 1) * RIVER_DEEP * ends, bed)
    h = np.where(strip, bed, h); bare = h.copy()
    # the pier: a level deck, and the slope down to it from Ocean Avenue
    from shapely import contains_xy
    top = at(h, 726, 670); h = grade(h, [(726, 670), (700, 664), (585, 661), (560, 661)], [top, top - 0.6, DECK + 0.4, DECK], 6, 14)
    deck = contains_xy(PIER.buffer(7), x, y); h = np.where(deck & (x < 582), DECK, h)
    return h.astype(np.float32), bare.astype(np.float32)


def picture(x0, z0, x1, z1, e_org, n_org, res):
    """The satellite's colours, each place from the part of town it is nearest to."""
    w, hh = int((x1 - x0) / res), int((z1 - z0) / res); X, Z = np.meshgrid(x0 + (np.arange(w) + .5) * res, z0 + (np.arange(hh) + .5) * res); x = e_org + X - E0; y = n_org - Z - N0
    parts = PARTS + [HILL]; k = _blend(x, y, parts); out = np.zeros((hh, w, 3)); ok = np.zeros((hh, w))
    class Inv:
        def __init__(s, p): s.p = p
        def transform(s, E, N): return s.p.real(E - E0, N - N0)
    for p, q in zip(parts, k):
        lo, la = p.real(x[hh // 2, w // 2], y[hh // 2, w // 2]); a = B.s2_read(34.05, -118.3, Inv(p), x0, z0, x1, z1, e_org + PARTS.index(p) * 1e-4 if p in PARTS else e_org + 7e-4, n_org, res)
        if a is None: continue
        out += a[0] * q[..., None]; ok += q
    rgb = np.clip(out / np.maximum(ok, 1e-3)[..., None], 0, 255); s = _coast(x, y); rgb[s < 0] = rgb[s < 0] * 0.3 + np.array([26, 62, 78]) * 0.7
    return rgb.astype(np.uint8)


# ---------------------------------------------------------------- what an ordinary city does not have
def river(): return box(XC - RIVER_RIM, 8, XC + RIVER_RIM, H - 8)
def aside(): return [BEACH, PIER, _sea.buffer(4), box(RX + 20, 0, W + 9, H)]
def pier_reach(): return box(-60, 0, 582, H)


def ocean():
    """The sea past the map's edge, for the water that is drawn."""
    return Polygon([(-6000, -6000), (240, -6000), (262, -3000), COAST[0]] + COAST + [(-900, 1700), (-3000, 2100), (-6000, 2300)]).difference(box(-1, -1, W, H)).buffer(0)


def rails():
    """(where the surf stops a rig, the rail round the pier)"""
    surf = _sea.buffer(-15).boundary.intersection(box(3, 3, W - 3, H - 3)).difference(PIER.buffer(1.5))
    edge = PIER.buffer(-0.5); edge = max(edge.geoms, key=lambda g: g.area) if hasattr(edge, "geoms") else edge
    return surf, LineString(edge.exterior.coords).intersection(box(0, 0, 568, H))


# streets lined with tall fan palms: a tree by one of these is a palm, and the ones the survey missed are put in
PALMY = {"Ocean Avenue": 12, "Hollywood Boulevard": 17, "Sunset Boulevard": 18, "Vine Street": 20, "Highland Avenue": 24, "Santa Monica Boulevard": 20, "Wilshire Boulevard": 22, "Colorado Avenue": 20, "Figueroa Street": 24,
         "Cahuenga Boulevard": 24, "Main Street": 26, "Pico Boulevard": 20, "Olympic Boulevard": 24, "Harbor Freeway": 30, "Santa Monica Freeway": 30, "Santa Fe Avenue": 34, "Pacific Coast Highway": 22}


def palmy(g):
    """How far apart palms stand along a street (west and east, north and south ends of a street are one street), or None."""
    n = g.get("name") or ""
    for d in ("North ", "South ", "East ", "West "): n = n[len(d):] if n.startswith(d) else n
    return PALMY.get(n)


def plant(trees, V, segs):
    """The trees that are palms, and more palms. V turns the game's measure into the map's."""
    from scipy.spatial import cKDTree
    row = [(LineString(g["p"]), g) for g in segs if palmy(g) and g["w"] >= 9 and LineString(g["p"]).length > 30]; palms = []; rest = []
    near = [(prep(ln.buffer(g["w"] / 2 + 7)), g) for ln, g in row]
    def pick(p): return (math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453) % 1.0
    for p in trees:
        q = Point(p); x, y = V(*p); on = any(r.contains(q) for r, _ in near)
        park = x < 760 and y < 1500                          # Palisades Park and the blocks behind it
        (palms if (on and pick(p) < 0.62) or (park and pick(p) < 0.7) or pick(p) < 0.12 else rest).append(p)
    return rest, palms


def more_palms(palms, rest, segs, V, ok):
    """Rows of palms along the streets in PALMY, where `ok` says there is room."""
    from scipy.spatial import cKDTree
    have = [tuple(p) for p in palms] + [tuple(p) for p in rest]; out = []
    for g in segs:
        if not palmy(g) or g["w"] < 9 or g.get("x"): continue
        ln = LineString(g["p"]); gap = palmy(g)
        if ln.length < 24: continue
        for side in (-1, 1):
            for d in np.arange(12.0, ln.length - 11.0, gap):
                a, b = ln.interpolate(d - 1), ln.interpolate(d + 1); n = math.hypot(b.x - a.x, b.y - a.y) or 1; nx, nz = -(b.y - a.y) / n * side, (b.x - a.x) / n * side
                q = ln.interpolate(d); p = (q.x + nx * (g["w"] / 2 + 1.5), q.y + nz * (g["w"] / 2 + 1.5))
                if ok(p) and all(math.hypot(p[0] - h[0], p[1] - h[1]) > 6.5 for h in out[-60:]): out.append(p)
    t = cKDTree(np.array(have)) if have else None
    out = [p for p in out if t is None or t.query(p)[0] > 5.5]
    # the beach's own: clumps on the sand side of the coast road
    for y in range(40, 1400, 46):
        for x in range(350, 560, 52):
            x1, y1 = x + 21 * math.sin(x * 1.7 + y), y + 17 * math.cos(y * 2.3 + x)
            if BEACH.buffer(-9).contains(Point(x1, y1)) and math.sin(x * 9.1 + y * 3.7) > 0.45: out.append(("v", x1, y1))
    return out


def slabs(q, n=24):
    """a block's pavement in pieces n metres across at most"""
    x0, y0, x1, y1 = q.bounds; out = []
    for i in range(int(x0 // n), int(x1 // n) + 1):
        for j in range(int(y0 // n), int(y1 // n) + 1):
            c = q.intersection(box(i * n, j * n, i * n + n, j * n + n))
            out += [g for g in getattr(c, "geoms", [c]) if g.geom_type == "Polygon" and g.area > 0.05]
    return out


def yards(inner, V, trees):
    """What lies behind the pavements and between the buildings: car parks where there is room, lawns, and the concrete left
    over. Gives (asphalt, lawn, rows): a row of stalls is its back line (x0, z0, x1, z1), the stalls 5.2 m deep on its left."""
    from shapely import affinity
    from shapely.strtree import STRtree
    tar, lawn, rows = [], [], []; stems = STRtree([Point(p).buffer(0.9) for p in trees])
    pick = lambda q, s=0: (math.sin(round(q.x) * 12.9898 + round(q.y) * 78.233 + s) * 43758.5453) % 1.0
    o = V(0, 0); verge = unary_union([box(SX - 42 - o[0], -9999, SX + 42 - o[0], 9999), box(-9999, o[1] - SY - 42, 9999, o[1] - SY + 42)])
    for g in inner:
        if g.area < 30 or g.area > 90000: continue
        green = g.intersection(verge)
        if green.area > 1: lawn += [q for q in getattr(green, "geoms", [green]) if q.geom_type == "Polygon"]; g = g.difference(verge)          # the freeways' verges are planted
        if g.area < 30: continue
        wide = g.buffer(-7.5).buffer(7.5, join_style=2).intersection(g); wide = [q for q in getattr(wide, "geoms", [wide]) if q.geom_type == "Polygon" and q.area > 480]
        rest = g.difference(unary_union(wide).buffer(0.4)) if wide else g
        rc = list(g.minimum_rotated_rectangle.exterior.coords); e = max(((rc[i], rc[i + 1]) for i in range(2)), key=lambda q: math.dist(*q)); turn = math.degrees(math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]))
        for q in wide:
            c = q.centroid; x, y = V(c.x, c.y)
            if q.area < 1500 and pick(c) < (0.2 if x > SX else 0.45): lawn.append(q); continue            # a garden or a little park
            tar.append(q); r = affinity.rotate(q.buffer(-1.2), -turn, origin=(0, 0)); P_ = prep(r); x0, y0, x1, y1 = r.bounds; a = math.radians(turn); ca, sa = math.cos(a), math.sin(a)
            back = lambda u, v: (u * ca - v * sa, u * sa + v * ca)
            v = y0 + 0.2
            while v + 5.2 < y1:
                for lo, up in ((v, True), (v + 12.2, False)):
                    n = 0; u = x0 + 0.5
                    while u < x1 + 2.7:
                        cell = box(u, lo, u + 2.7, lo + 5.2); ok = P_.contains(cell) and not len(stems.query(affinity.rotate(cell, turn, origin=(0, 0)), "intersects"))
                        if ok: n += 1
                        if (not ok or n >= 14) and n:
                            b = u + (2.7 if ok else 0)
                            if n >= 3: rows.append([*back(b - 2.7 * n, lo), *back(b, lo)] if up else [*back(b, lo + 5.2), *back(b - 2.7 * n, lo + 5.2)])
                            n = 0
                        u += 2.7
                v += 17.4
        for q in (getattr(rest, "geoms", [rest])):
            if q.geom_type != "Polygon" or q.area < 1: continue
            for s in slabs(q, 30):
                c = s.centroid; x, y = V(c.x, c.y); k = pick(c, 3)
                if 192 < x < 246 and 2268 < y < 2325: tar.append(s)          # the Chinese Theatre's court
                elif k < (0.16 if x > SX else 0.5): lawn.append(s)
                elif k < 0.7: tar.append(s)
    return tar, lawn, rows


def extras(loc, nodes, ways):
    """What js/city-la.js needs to know about the map."""
    R = lambda g: [[list(loc(*c)) for c in q.simplify(0.4).exterior.coords[:-1]] for q in (g.geoms if hasattr(g, "geoms") else [g]) if q.area > 20]
    return {"town": "la", "coast": [list(loc(*c)) for c in COAST], "pier": R(PIER), "beach": R(BEACH), "deck": DECK,
            "river": {"x": loc(XC, 0)[0], "z0": loc(0, H - 8)[1], "z1": loc(0, 8)[1], "floor": RIVER_FLOOR, "rim": RIVER_RIM, "deep": RIVER_DEEP, "ramps": [[loc(0, y)[1], -s] for y, s in RAMPS], "long": RAMP_LONG, "road": loc(RX, 0)[0]},
            "seams": [loc(SX, 0)[0], loc(0, SY)[1]], "sign": list(loc(*SIGN))}


# ---- the signposted drive and the sights, as places on the map
TOUR = [(726, 672), (726, 1716), (425, 1716), (425, 2283), (1535, 2283), (1535, 1884), (1716, 1884), (1716, 2090), (2212, 2090), (2212, 2265), (2850, 2265), (2850, 1480), (2330, 1480), (1985, 1000), (1960, 60)]
SIGHTS = [("Santa Monica Pier", 600, 662), ("Palisades Park", 700, 1150), ("Third Street Promenade", 950, 1075), ("Chinese Theatre", 219, 2300), ("Hollywood and Highland", 425, 2283), ("Cinerama Dome", 1403, 1884), ("Capitol Records", 1535, 2440),
          ("Hollywood and Vine", 1535, 2283), ("Walt Disney Concert Hall", 2271, 2100), ("City Hall", 2850, 2420), ("Bradbury Building", 2710, 1856), ("Pershing Square", 2530, 1379), ("US Bank Tower", 2237, 1480), ("Downtown arena", 1950, 119), ("LA River", RX, 1270)]
# the landmarks: "!" ones are drawn by js/city-la.js and only solid here, the rest are drawn as mapped (their parts are) in the kind of wall given, with what makes them themselves added there
DRAWN = {"TCL Chinese Theatre": "!chinese", "Capitol Records Building": "!records", "Walt Disney Concert Hall": "!concert", "Crypto.com Arena": "!arena", "Pacific Wheel": "!wheel",
         "Los Angeles City Hall": "cityhall", "Pacific Theatres Cinerama Dome": "cinedome", "U.S. Bank Tower": "crown", "Wilshire Grand Building": "sail", "Westin Bonaventure": "drums", "Los Angeles Public Library": "library",
         "Pantages Theater": "pantages", "El Capitan Theatre": "elcap", "The Hollywood Roosevelt": "roosevelt", "Eastern Columbia Building": "eastern"}
STYLE = {"cityhall": 5, "crown": 1, "sail": 0, "drums": 0, "library": 5, "cinedome": 5, "eastern": 1, "pantages": 5, "elcap": 5, "roosevelt": 2}


def sights(): return [[n, *(float(v) for v in _ll(x, y))] for n, x, y in SIGHTS]


def corner(q, use, P, V):
    """The street corner nearest to a place on the map."""
    return min((k for k in use if use[k] > 1 and k in P), key=lambda k: math.hypot(V(*P[k])[0] - q[0], V(*P[k])[1] - q[1]))


def wall(st, h, g, key, mark, x, y):
    """The kind of wall, where the plain rule would give a town of brick: most of Los Angeles is stucco."""
    if not mark and st == 6: return 1 if h < 45 else 0          # (a wall with no windows at all is for the landmarks)
    if mark or st != 2: return st
    r = (math.sin(key * 91.7 + 3.1) * 43758.5453) % 1.0
    return 2 if r < (0.34 if x > SX and y < 2000 else 0.1) else 1
