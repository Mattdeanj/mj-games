"""Buildings beside the circuits, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

For each paved track in tracks.json this reads the map in small boxes along the line, keeps the buildings that
stand within REACH metres of the road (grandstands, pit buildings, shops, houses along the public-road parts of Le
Mans) and writes their footprints into the baked meta.json as `paved.side`: [{k, h, p}] with k the kind
("stand" a grandstand, "roof" an open roof, "b" any other building), h the height in metres (the map's own
height or levels where it has them, else a rule by kind) and p the footprint in the trail's own metres.
Run from the repo root: python3 tools/rig-hero/trackside.py [k1 k2]

A circuit through a town (`paved.street`, Monaco) stands between its buildings, so there the footprints are cut
back to the barrier line instead of dropped when they reach the road, the map's multipolygon buildings are read too,
and a building over a tunnel is split: the part over the road becomes its own piece (`o`: 1) that starts above the
tunnel roof. Pieces of one building share `g`, so they are drawn to one roof height. A building with no height or
levels on the map gets one by its footprint (TOWN_H), which is a rule, not a measurement. The map's swimming pools
near the road go into `paved.pools`.
"""
import json, math, os, sys, time, urllib.request, xml.etree.ElementTree as ET
import numpy as np, pyproj
from scipy.spatial import cKDTree

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
DATA = os.path.join(ROOT, "client", "games", "rig-hero", "data")
CACHE = os.path.expanduser("~/rh-data/osm")
REACH, STEP = 150, 0.008
TOWN_REACH = 230
TOWN_H = ((60, 5), (250, 13), (1200, 19), (1e9, 25))       # footprint up to (m2): height (m), where the map gives none


def fetch(w, s, e, n):
    name = os.path.join(CACHE, "%.3f_%.3f.osm" % (w, s))
    if not os.path.exists(name):
        url = "https://api.openstreetmap.org/api/0.6/map?bbox=%.4f,%.4f,%.4f,%.4f" % (w, s, e, n)
        req = urllib.request.Request(url, headers={"User-Agent": "trackside-fetch/1.0"})
        for k in range(4):
            try:
                data = urllib.request.urlopen(req, timeout=90).read(); break
            except Exception as ex:
                print("  retry", url, ex); time.sleep(4 * (k + 1)); data = None
        if data is None: raise SystemExit("could not fetch " + url)
        open(name, "wb").write(data); time.sleep(1.0)
    return ET.parse(name).getroot()


def main(ids):
    for tid in ids:
        mp = os.path.join(DATA, tid, "meta.json"); meta = json.load(open(mp))
        if not meta.get("paved") or meta.get("drag"): continue
        o = meta["origin"]; tr = pyproj.Transformer.from_crs(4326, 32600 + o["utmZone"], always_xy=True)
        px = np.array([p[0] / 10 for p in meta["path"]]); pz = np.array([p[1] / 10 for p in meta["path"]])
        tree = cKDTree(np.c_[px, pz]); hw = meta["paved"]["width"] / 2
        inv = pyproj.Transformer.from_crs(32600 + o["utmZone"], 4326, always_xy=True)
        lon, lat = inv.transform(px + o["e"], o["n"] - pz)
        cells = sorted({(math.floor(a / STEP), math.floor(b / STEP)) for a, b in zip(lon, lat)} |
                       {(math.floor((a + dx) / STEP), math.floor((b + dy) / STEP)) for a, b in zip(lon[::20], lat[::20]) for dx in (-0.002, 0.002) for dy in (-0.0014, 0.0014)})
        print(tid, len(cells), "map boxes")
        nodes, ways, allw, pools, plants = {}, {}, {}, {}, {}
        street = bool(meta["paved"].get("street"))
        for cx, cy in cells:
            root = fetch(cx * STEP, cy * STEP, (cx + 1) * STEP, (cy + 1) * STEP)
            for nd in root.iter("node"): nodes[nd.get("id")] = (float(nd.get("lon")), float(nd.get("lat")))
            for w in root.iter("way"):
                tags = {t.get("k"): t.get("v") for t in w.iter("tag")}
                if "building" in tags or tags.get("leisure") == "bleachers" or tags.get("man_made") == "grandstand": ways[w.get("id")] = (tags, [n.get("ref") for n in w.iter("nd")])
                if street:
                    allw[w.get("id")] = [n.get("ref") for n in w.iter("nd")]
                    if tags.get("leisure") == "swimming_pool": pools[w.get("id")] = [n.get("ref") for n in w.iter("nd")]
            if street:
                for nd in root.iter("node"):
                    tags = {t.get("k"): t.get("v") for t in nd.iter("tag")}
                    if tags.get("natural") == "tree": plants[nd.get("id")] = tags
                # a building mapped as a multipolygon: its outer rings, where each is one closed way
                for r in root.iter("relation"):
                    tags = {t.get("k"): t.get("v") for t in r.iter("tag")}
                    if tags.get("type") != "multipolygon" or "building" not in tags: continue
                    for m in r.iter("member"):
                        if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("ref") in allw and m.get("ref") not in ways: ways[m.get("ref")] = (tags, allw[m.get("ref")])
        if street: town(meta, mp, nodes, ways, pools, plants, tr, o, px, pz); continue
        out = []
        for wid, (tags, refs) in ways.items():
            if len(refs) < 4 or refs[0] != refs[-1] or any(r not in nodes for r in refs): continue
            ll = np.array([nodes[r] for r in refs[:-1]]); e, n = tr.transform(ll[:, 0], ll[:, 1])
            x = e - o["e"]; z = -(n - o["n"]); d, _ = tree.query(np.c_[x, z])
            if d.min() > REACH or d.min() < hw + 2.5: continue        # too far to see, or the map has it on the road itself
            area = 0.5 * abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1)))
            if area < 12: continue
            b = tags.get("building", ""); kind = "stand" if b in ("grandstand", "stadium") or tags.get("leisure") == "bleachers" or tags.get("man_made") == "grandstand" else "roof" if b in ("roof", "carport") else "b"
            h = None
            try: h = float(str(tags.get("height", "")).replace("m", "").strip())
            except ValueError: pass
            if h is None:
                try: h = float(tags.get("building:levels")) * 3.2 + 1
                except (TypeError, ValueError): h = 9 if kind == "stand" else 4.5 if kind == "roof" else 4 if area < 60 else 6.5 if area < 600 else 9
            out.append({"k": kind, "h": round(min(h, 40), 1), "p": [[round(float(a), 1), round(float(c), 1)] for a, c in zip(x, z)]})
        meta["paved"]["side"] = out
        json.dump(meta, open(mp, "w"), separators=(",", ":"))
        print(tid, len(out), "buildings:", sum(1 for q in out if q["k"] == "stand"), "grandstands,", sum(1 for q in out if q["k"] == "roof"), "open roofs")


def look(tags, h, area, gi):
    """How a building is drawn: a church, a tower with balconies, an old stuccoed house, or a plain modern block."""
    b = tags.get("building", "")
    if b in ("church", "chapel"): return "church"
    if h >= 27: return "tower"
    if b in ("commercial", "retail", "public", "hospital", "garage", "garages") or area < 60: return "plain"
    if b == "hotel": return "belle"
    return "belle" if h < 21 or gi % 3 else "tower"


def town(meta, mp, nodes, ways, pools, plants, tr, o, px, pz):
    import street
    from shapely.geometry import LineString, Point, Polygon
    spec = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "tracks.json")))[meta["id"]]
    hw = max(meta["paved"]["hw"]) / 100 if "hw" in meta["paved"] else meta["paved"]["width"] / 2
    from shapely.ops import unary_union
    P = meta["paved"]; clear = hw + P.get("rail", 3.3) + 0.3
    pts = list(zip(px, pz)); pts.append(pts[0]); step = meta.get("pathStep", 2)
    road = LineString(pts)
    tun = [(a // step, b // step) for a, b in P.get("tunnel", [])]
    covered = unary_union([LineString(pts[a:b + 1]).buffer(clear + 1.2, cap_style=2) for a, b in tun]) if tun else None
    # the open road: the lap less its tunnels
    cuts = [0] + [k for a, b in tun for k in (a, b)] + [len(pts) - 1]
    lane = LineString([q[:2] for q in P["pit"]["p"]]).buffer(P["pit"]["half"] + 0.6) if "pit" in P else None
    open_band = unary_union(([lane] if lane is not None else []) + [LineString(pts[cuts[i]:cuts[i + 1] + 1]).buffer(clear) for i in range(0, len(cuts), 2) if cuts[i + 1] - cuts[i] > 0])
    def local(refs):
        ll = np.array([nodes[r] for r in refs]); e, n = tr.transform(ll[:, 0], ll[:, 1]); return np.c_[e - o["e"], -(n - o["n"])]
    def rings(g):
        for q in (g.geoms if hasattr(g, "geoms") else [g]):
            if q.geom_type != "Polygon" or q.area < 12: continue
            q = q.simplify(0.25)
            if q.area >= 12: yield [[round(float(a), 1), round(float(c), 1)] for a, c in list(q.exterior.coords)[:-1]]
    out = []; cut = over = 0
    for gi, (wid, (tags, refs)) in enumerate(sorted(ways.items())):
        if len(refs) < 4 or refs[0] != refs[-1] or any(r not in nodes for r in refs): continue
        poly = Polygon(local(refs[:-1]))
        if not poly.is_valid: poly = poly.buffer(0)
        if poly.is_empty or poly.area < 12 or poly.distance(road) > TOWN_REACH: continue
        b = tags.get("building", ""); kind = "stand" if b in ("grandstand", "stadium") or tags.get("leisure") == "bleachers" or tags.get("man_made") == "grandstand" else "roof" if b in ("roof", "carport") else "b"
        h = None
        try: h = float(str(tags.get("height", "")).replace("m", "").strip())
        except ValueError: pass
        if h is None:
            try: h = float(tags.get("building:levels")) * 3.2 + 1
            except (TypeError, ValueError): h = 9 if kind == "stand" else 4.5 if kind == "roof" else next(v for a, v in TOWN_H if poly.area < a)
        h = round(min(h, 90), 1)
        ground = poly; lk = look(tags, h, poly.area, gi)
        for kind_, x_, z_ in spec.get("landmarks", []):
            if poly.distance(Point(x_, z_)) < 6: lk = kind_; h = max(h, 19) if kind_ == "casino" else max(h, 23)
        near = {"l": lk, **({"n": 1} if poly.distance(road) < 80 else {})} if kind == "b" else {}
        if covered is not None and poly.intersects(covered):
            top = poly.intersection(covered); ground = poly.difference(covered)
            if h > 9:
                for r in rings(top): out.append({"k": "b", "h": h, "p": r, "g": gi, "o": 1, **near}); over += 1
        if ground.intersects(open_band): ground = ground.difference(open_band); cut += 1
        for r in rings(ground): out.append({"k": kind, "h": h, "p": r, "g": gi, **near})
    P["side"] = out
    P["pools"] = [[[round(float(a), 1), round(float(c), 1)] for a, c in local(refs[:-1])] for refs in pools.values()
                  if len(refs) > 3 and refs[0] == refs[-1] and all(r in nodes for r in refs) and Polygon(local(refs[:-1])).distance(road) < 60 and Polygon(local(refs[:-1])).area > 150]
    if spec.get("stands"):
        xz = []
        for i, tags in plants.items(): e, n = tr.transform(*nodes[i]); xz.append((e - o["e"], o["n"] - n, tags))
        street.dress(meta, spec, xz, [Polygon(q["p"]).buffer(0) for q in out if not q.get("o") and q["k"] == "b"])
    json.dump(meta, open(mp, "w"), separators=(",", ":"))
    print(meta["id"], len(out), "building pieces:", cut, "cut back to the barriers,", over, "over a tunnel;", len(P["pools"]), "pools; meta.json %.0f KB" % (os.path.getsize(mp) / 1024))


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True); main(sys.argv[1:] or ["k1", "k2"])
