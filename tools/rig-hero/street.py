"""What stands round a town circuit besides its buildings: grandstands, the pit building, trees and lamps.

trackside.py calls `dress` for a circuit with `paved.street`. The pit lane's line is the map's; the stands are at the
corners the race's guides name (tracks.json `stands`), fitted here to the room there is; trees are the map's own.
Lamps, fences and how deep a stand is are rules. Everything is kept off the lap, the pit lane and the buildings.
"""
import math
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree


def dress(meta, spec, nodes_xz, builds):
    """nodes_xz: [(x, z, tags)] of the map's trees. builds: shapely polygons of the drawn buildings that reach the ground."""
    P = meta["paved"]; step = meta["pathStep"]; L = meta["length"]
    line = np.array(meta["path"]) / 10; n = len(line)
    s = np.arange(n) * step; hw = np.array(P["hw"]) / 100; rail = P["rail"]
    t = np.roll(line, -1, 0) - np.roll(line, 1, 0); t /= np.hypot(*t.T)[:, None]; nr = np.c_[-t[:, 1], t[:, 0]]      # the right-hand side
    ring = [Polygon(np.r_[line[i:i + 2] + nr[i:i + 2] * (hw[i:i + 2] + rail)[:, None], (line[i:i + 2] - nr[i:i + 2] * (hw[i:i + 2] + rail)[:, None])[::-1]]).buffer(0.05) for i in range(n - 1)]
    lap = unary_union(ring); ring_t = STRtree(ring)
    pit = np.array(P["pit"]["p"]); half = P["pit"]["half"]; lane = LineString(pit[:, :2]).buffer(half)
    at = lambda q, off: (np.array([np.interp(q, s, line[:, 0]), np.interp(q, s, line[:, 1])]) + np.array([np.interp(q, s, nr[:, 0]), np.interp(q, s, nr[:, 1])]) * off)
    r1 = lambda a: [[round(float(x), 2), round(float(z), 2)] for x, z in a]

    # the pit building: between the lap and the lane, its garages opening on the lane; as deep as fits, to 11 m
    pt = np.gradient(pit[:, :2], axis=0); pt /= np.hypot(*pt.T)[:, None]; side = np.c_[pt[:, 1], -pt[:, 0]]            # the lane's left: the start straight
    run = [i for i in range(len(pit)) if Polygon([*(pit[max(0, i - 1):i + 2, :2] + side[max(0, i - 1):i + 2] * (half + 0.9)), *(pit[max(0, i - 1):i + 2, :2] + side[max(0, i - 1):i + 2] * (half + 10.9))[::-1]]).buffer(0).distance(lap) > 1.2 and 28 < i]
    best = max(np.split(np.array(run), np.flatnonzero(np.diff(run) > 1) + 1), key=len)
    a, b = int(best[0]), int(best[-1]); q = pit[a:b + 1, :2]; sd = side[a:b + 1]
    P["pit"]["house"] = {"f": r1(q + sd * (half + 0.9)), "b": r1(q + sd * (half + 10.9)), "y": [round(float(v), 2) for v in pit[a:b + 1, 2]]}
    house = Polygon([*(q + sd * (half + 0.9)), *(q + sd * (half + 10.9))[::-1]]).buffer(0)
    print("  pit building %.0f m long" % LineString(q).length)

    solid = STRtree(builds); taken = [house]; stands = []
    for name, f0, f1, sg, deep, roof, fence in spec["stands"]:
        q = np.arange(f0 * L, f1 * L + 0.1, 3.0); done = None
        for dp in np.arange(deep, 4.4, -0.5):
            for off0 in (1.6, 2.6, 4.0):
                f = np.array([at(v, sg * (np.interp(v, s, hw) + rail + off0)) for v in q]); bk = np.array([at(v, sg * (np.interp(v, s, hw) + rail + off0 + dp)) for v in q])
                g = Polygon([*f, *bk[::-1]])
                if not g.is_valid: continue
                if g.distance(lap) < 1.0 or g.intersects(lane.buffer(1)) or any(g.intersects(o) for o in taken) or any(g.intersects(builds[i]) for i in solid.query(g)): continue
                done = (f, bk, g, dp); break
            if done: break
        if not done: print("  stand", name, "does not fit"); continue
        f, bk, g, dp = done; taken.append(g)
        stands.append({"n": name, "f": r1(f), "b": r1(bk), "d": float(dp), "y": round(max(float(np.interp(v, s, np.array(P["y"]) / 100)) for v in q), 2), **({"r": 1} if roof else {})})
        if fence: P.setdefault("_f", []).append([round(float(f0 * L) - 6), round(float(f1 * L) + 6), sg])
        print("  stand %s: %.0f m long, %.1f m deep" % (name, LineString(f).length, dp))
    P["stands"] = stands
    P["blocks"] = [[round(a * L), round(b * L), sg] for a, b, sg in spec["blocks"]]
    P["fence"] = P.pop("_f", []) + [[a - 4, b + 6, sg] for a, b, sg in P["blocks"]]

    clear = lambda x, z, r: ring_t.query(Point(x, z).buffer(r + 0.6), predicate="intersects").size == 0 and not Point(x, z).buffer(r + 0.4).intersects(lane) and all(o.distance(Point(x, z)) > r for o in taken) and all(builds[i].distance(Point(x, z)) > r for i in solid.query(Point(x, z).buffer(r)))
    # trees where the map has them. It names few kinds: needle-leaved ones are drawn as pines, the rest as palms or
    # broad-leaved trees by a fixed throw of the dice
    trees = []; near = LineString(line)
    for k, (x, z, tg) in enumerate(nodes_xz):
        if near.distance(Point(x, z)) > 230 or not clear(x, z, 0.5): continue
        kind = 2 if tg.get("leaf_type") == "needleleaved" else 1 if tg.get("leaf_type") == "broadleaved" else (0 if (k * 7919) % 100 < 55 else 1)
        trees.append([round(x, 1), round(z, 1), kind])
    P["trees"] = trees
    lamps = []; tun = P.get("tunnel", [])
    for k, q in enumerate(np.arange(12, L - 8, 28.0)):
        if any(a - 6 < q < b + 6 for a, b in tun): continue
        for sg in ((1, -1) if k % 2 else (-1, 1)):
            w = np.interp(q, s, hw) + rail + 0.9; x, z = at(q, sg * w)
            if not clear(x, z, 0.25): continue
            d = at(q, 0) - np.array([x, z]); lamps.append([round(float(x), 1), round(float(z), 1), round(float(math.atan2(d[0], d[1])), 2)]); break
    P["lamps"] = lamps
    P["boats"] = [b for b in P["boats"] if all(o.distance(Point(b[0], b[1])) > b[3] * 0.55 for o in taken)]
    print("  %d trees, %d lamps, %d boats, fences on %d stretches" % (len(trees), len(lamps), len(P["boats"]), len(P["fence"])))
