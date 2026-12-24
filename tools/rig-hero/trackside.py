"""Buildings beside the circuits, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

For each paved track in tracks.json this reads the map in small boxes along the line, keeps the buildings that
stand within REACH metres of the road (grandstands, pit buildings, shops, houses along the public-road parts of Le
Mans) and writes their footprints into the baked meta.json as `paved.side`: [{k, h, p}] with k the kind
("stand" a grandstand, "roof" an open roof, "b" any other building), h the height in metres (the map's own
height or levels where it has them, else a rule by kind) and p the footprint in the trail's own metres.
Run from the repo root: python3 tools/rig-hero/trackside.py [k1 k2]
"""
import json, math, os, sys, time, urllib.request, xml.etree.ElementTree as ET
import numpy as np, pyproj
from scipy.spatial import cKDTree

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
DATA = os.path.join(ROOT, "client", "games", "rig-hero", "data")
CACHE = os.path.expanduser("~/rh-data/osm")
REACH, STEP = 150, 0.008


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
        nodes, ways = {}, {}
        for cx, cy in cells:
            root = fetch(cx * STEP, cy * STEP, (cx + 1) * STEP, (cy + 1) * STEP)
            for nd in root.iter("node"): nodes[nd.get("id")] = (float(nd.get("lon")), float(nd.get("lat")))
            for w in root.iter("way"):
                tags = {t.get("k"): t.get("v") for t in w.iter("tag")}
                if "building" in tags or tags.get("leisure") == "bleachers" or tags.get("man_made") == "grandstand": ways[w.get("id")] = (tags, [n.get("ref") for n in w.iter("nd")])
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


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True); main(sys.argv[1:] or ["k1", "k2"])
