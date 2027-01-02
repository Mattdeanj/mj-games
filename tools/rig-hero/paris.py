"""Rig Hero: what city.py does for a town of joined houses (Paris, k24, "rows" in cities.json).

A Paris block is a ring of houses that share their side walls. Mapped one by one, and with few heights given, that is
twice the walls anybody can see. Here: a house with no height takes its neighbours'; the outlines are eased together, so
two that touch still do; and of every wall it is written down what it looks out on, so that the walls between two houses
are not drawn at all, and only the ones on a street get balconies (js/city-paris.js).
"""
import math
import numpy as np
import shapely
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely.prepared import prep

FLOOR = 3.3          # m from floor to floor (js/buildings-high.js draws the same)
MANSARD = 3.7        # m, the leaning slate storey on top


def heights(items):
    """items: [(o, [polygons])]. Floors for those with none: the middle of what stands round them."""
    flat = [(o, g) for o, gs in items for g in gs]
    known = [(g.centroid.x, g.centroid.y, o["num_floors"]) for o, g in flat if o.get("num_floors") and 3 <= o["num_floors"] <= 9 and g.area > 80]
    from scipy.spatial import cKDTree
    K = np.array([k[:2] for k in known]); F = np.array([k[2] for k in known], float); T = cKDTree(K)
    every = [g for o, g in flat]; near = STRtree(every); alone = lambda g: sum(every[j].distance(g) < 2.5 for j in near.query(g.buffer(3))) < 2
    for o, gs in items:
        g = max(gs, key=lambda q: q.area, default=None)
        if o.get("height") and (o["height"] > 6 or g is not None and (g.area < 150 or alone(g))): continue
        if o.get("num_floors"):
            o["height"] = None; continue
        if g is None: continue
        d, i = T.query([g.centroid.x, g.centroid.y], k=7); n = float(np.median(F[i])) if d[0] < 120 else 5
        if o.get("class") in ("garage", "shed", "carport", "shelter", "roof", "kiosk", "service", "toilets"): o["height"] = o.get("height") or 3.2; continue
        if alone(g): o["num_floors"] = 1 if g.area < 200 else 2 if g.area < 600 else 3; o["height"] = None; o["guess"] = True; continue          # a pavilion in a garden, a lodge by a bridge
        o["num_floors"] = max(1, n - (4 if g.area < 45 else 3 if g.area < 80 else 1 if g.area < 130 else 0)); o["height"] = None; o["guess"] = True


def ease(items, tol):
    """Overlaps taken off the smaller of two, then all the outlines made simpler together. Returns the same list."""
    flat = [[i, g] for i, (o, gs) in enumerate(items) for g in gs]
    order = sorted(range(len(flat)), key=lambda k: -flat[k][1].area); G = [f[1] for f in flat]; T = STRtree(G); rank = {k: r for r, k in enumerate(order)}
    out = list(G)
    for k in order:
        over = [out[j] for j in T.query(G[k]) if j != k and rank[j] < rank[k] and G[j].intersects(G[k]) and G[j].intersection(G[k]).area > 0.05]
        if over:
            q = G[k].difference(unary_union(over)); q = max(q.geoms, key=lambda a: a.area) if hasattr(q, "geoms") and len(q.geoms) else q
            out[k] = q if q.geom_type == "Polygon" else Polygon()
    ok = [k for k in range(len(out)) if not out[k].is_empty and out[k].area > 8]
    eased = shapely.coverage_simplify(np.array([out[k] for k in ok], dtype=object), tol, simplify_boundary=True)
    new = [[] for _ in items]
    for k, q in zip(ok, eased):
        q = q if q.is_valid else q.buffer(0)
        q = max(q.geoms, key=lambda a: a.area) if hasattr(q, "geoms") and len(q.geoms) else q
        if q.geom_type == "Polygon" and q.area > 8: new[flat[k][0]].append(Polygon(q.exterior) if not q.interiors else q)
    return [(o, new[i]) for i, (o, gs) in enumerate(items) if new[i]]


def faces(B, segs):
    """For each building of city.json: `w`, one number a wall. -1: another house stands against it, nothing to draw. -2: it looks
    onto a street. 0: a courtyard. More: blank from that height up (in tenths), above a lower neighbour."""
    def poly(b): p = b["p"]; return Polygon([(p[i] / 10, p[i + 1] / 10) for i in range(0, len(p), 2)]).buffer(0)
    G = [poly(b) for b in B]; low = [i for i, b in enumerate(B) if b.get("m", 0) < 2.5 and G[i].area > 1]; T = STRtree([G[i] for i in low]); P = {i: prep(G[i]) for i in low}
    lines = [LineString(s["p"]) for s in segs if not s.get("x")]; ST = STRtree(lines); wide = [s["w"] / 2 for s in segs if not s.get("x")]
    gone = drawn = street = 0
    for i, b in enumerate(B):
        p = b["p"]; n = len(p) // 2
        if b.get("m", 0) >= 2.5: continue
        eave = b["h"] - b.get("rh", 0); W = []
        for k in range(n):
            ax, az, bx, bz = p[k * 2] / 10, p[k * 2 + 1] / 10, p[(k * 2 + 2) % (2 * n)] / 10, p[(k * 2 + 3) % (2 * n)] / 10; l = math.hypot(bx - ax, bz - az)
            if l < 0.05: W.append(-1); continue
            tx, tz = (bx - ax) / l, (bz - az) / l; nx, nz = -tz, tx
            if G[i].contains(Point((ax + bx) / 2 + nx * 0.12, (az + bz) / 2 + nz * 0.12)): nx, nz = -nx, -nz
            hs = []
            for f in ((0.5,) if l < 1.5 else (0.12, 0.5, 0.88)):
                q = Point(ax + tx * l * f + nx * 0.4, az + tz * l * f + nz * 0.4); best = 0
                for j in T.query(q):
                    j = low[j]
                    if j != i and P[j].contains(q): best = max(best, B[j]["h"] - (B[j].get("rh", 0) if b["h"] - B[j]["h"] > 1 else 0))
                hs.append(best)
            h = min(hs)
            if h >= b["h"] - 0.8: W.append(-1); gone += 1; continue
            drawn += 1
            if h > 2: W.append(int(round((h - 0.4) * 10))); continue
            m = Point((ax + bx) / 2 + nx * 2, (az + bz) / 2 + nz * 2); near = bool(b.get("k")); W += [-2] * near; street += near
            if near: continue          # (a landmark has a front on every side)
            for j in ST.query(m.buffer(34)):
                if lines[j].distance(m) < wide[j] + 11:
                    # a street that is in front of the wall, and nothing in between
                    q = lines[j].interpolate(lines[j].project(m))
                    if (q.x - ax) * nx + (q.y - az) * nz > 0 and not any(low[o] != i and G[low[o]].intersects(LineString([(m.x, m.y), (q.x, q.y)])) for o in T.query(LineString([(m.x, m.y), (q.x, q.y)]))): near = True; break
            W.append(-2 if near else 0); street += near
        b["w"] = W
    return gone, drawn, street


def openings(items, strips, head=7.0):
    """Where a street runs through a building (the Louvre's gates), the building is cut there and carried over it."""
    way = unary_union(strips); P = prep(way); out = []
    for o, gs in items:
        keep, over = [], []
        for g in gs:
            if not P.intersects(g): keep.append(g); continue
            a = g.difference(way); keep += [q for q in getattr(a, "geoms", [a]) if q.geom_type == "Polygon" and q.area > 8]
            c = g.intersection(way); over += [q for q in getattr(c, "geoms", [c]) if q.geom_type == "Polygon" and q.area > 4]
        out.append((o, keep))
        if over: out.append(({**o, "min_height": head, "over": True}, over))
    return out


def slabs(q, size=48.0, tol=0.12):
    """A block's pavement laid in slabs on one grid, so that where two meet they have the same corners (js/city.js leaves the kerb
    out there), with fewer points than the map has. No holes: a slab with a lawn in it is cut through the middle of the lawn."""
    q = q.buffer(0.02, join_style=2).buffer(-0.02, join_style=2); q = q.simplify(tol)          # (closes the hair-wide cuts to the lawns as well)
    if not q.is_valid: q = q.buffer(0)
    out = []
    def lay(g, x0, z0, x1, z1, deep=0):
        g = g.intersection(shapely.box(x0, z0, x1, z1))
        for p in getattr(g, "geoms", [g]):
            if p.geom_type != "Polygon" or p.area < 0.05: continue
            if p.interiors and deep < 9:
                c = Polygon(p.interiors[0]).representative_point()
                if x1 - x0 > z1 - z0: m = round(c.x, 1); lay(p, x0, z0, m, z1, deep + 1); lay(p, m, z0, x1, z1, deep + 1)
                else: m = round(c.y, 1); lay(p, x0, z0, x1, m, deep + 1); lay(p, x0, m, x1, z1, deep + 1)
            elif not p.interiors: out.append(p)
    for p in getattr(q, "geoms", [q]):
        if p.geom_type != "Polygon": continue
        a, b, c, d = p.bounds
        for i in range(math.floor(a / size), math.ceil(c / size)):
            for j in range(math.floor(b / size), math.ceil(d / size)):
                lay(p, i * size, j * size, (i + 1) * size, (j + 1) * size)
    return out
