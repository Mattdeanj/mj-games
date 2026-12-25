"""The Monaco Grand Prix circuit's lap, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

The map holds the circuit as relation 148194 ("Circuit de Monaco", 3337 m): the town's own streets plus the short
raceway links that only exist for the race. This joins those ways end to end into one lap, starting at the line on
Boulevard Albert 1er and running the way the race does, and writes it into tracks.json as k5 together with:
  sections  the named corners, each put at the bend it names (found on the line, in lap order)
  tunnel    where the map marks the road as a tunnel (Boulevard Louis II under the hotel), in lon/lat
  pins      the road's height above the sea at known places, which the bake holds the profile to (see PINS)
Run from the repo root: python3 tools/rig-hero/monaco.py   (then bake.py k5, trackside.py k5, catalog.mjs)
"""
import json, math, os, sys
import numpy as np, pyproj
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import coast

BOX = [7.4150, 43.7300, 7.4330, 43.7430]
SEA = [7.4262, 43.7352]             # open water in the middle of Port Hercule
REL = "148194"
START = (7.42135, 43.7347)          # the start and finish line on Boulevard Albert 1er, beside the pits
C = math.cos(math.radians(43.737))

# The named parts of the lap, in order, each beginning this far along the mapped lap (m). The places are the bends
# of the mapped line itself (Sainte-Dévote is the first right-hander, the hairpin the 200 degree left, and so on).
PARTS = [("Boulevard Albert 1er", 0), ("Sainte-Dévote", 215), ("Beau Rivage", 290), ("Massenet", 770), ("Casino", 870),
         ("Mirabeau Haute", 1120), ("Grand Hotel Hairpin", 1265), ("Mirabeau Bas", 1360), ("Portier", 1445), ("Tunnel", 1540),
         ("Nouvelle Chicane", 2090), ("Tabac", 2385), ("Louis Chiron", 2540), ("Piscine", 2715), ("La Rascasse", 2915),
         ("Antony Noghès", 3030)]
# The road's height above the sea (m) at places along the mapped lap (m). NOT surveyed: the open elevation tiles see
# roofs and cliffs here, not the street (they put the harbour front at 15 m and the tunnel at 30). These are set from
# what is published (Casino Square is 42 to 44 m above the lowest part, which is just before La Rascasse; the climb
# up Avenue d'Ostende reaches about 12%), the quays standing a little above the water, and the tiles where the
# street is open hillside (the hairpin).
PINS = [(0, 7.5), (140, 9.5), (257, 11.5), (320, 17.5), (400, 26.5), (530, 34.5), (690, 40.5), (812, 43.5), (890, 46), (949, 45.5),
        (1060, 41), (1175, 35), (1240, 31), (1306, 26), (1360, 21.5), (1403, 18), (1488, 10.5), (1566, 8.5), (1750, 7.5),
        (1928, 7.5), (2040, 5.5), (2141, 3.5), (2200, 3), (2426, 3), (2600, 3), (2777, 3), (2900, 2.5), (2975, 3.5),
        (3067, 6), (3180, 7)]


# --- what stands round it (street.py turns these into shapes, trackside.py writes them into meta.json)
PIT_WAY = "850261588"        # the map's "Voie des stands": in just after La Rascasse, out after the start line
PIT_HALF = 5.0               # half the pit lane, wall to wall, with the working lane (m): a rule
# The race's grandstands. Which corner each stands at is from the organiser's and ticket sellers' guides; the exact
# metres, sizes and, where the guides do not say, the side of the road are set here by where there is room.
# name, from, to (m along the mapped lap), side (L or R going round), depth wanted (m), roof, fence in front
STANDS = [("X1", 3118, 3150, "L", 7, 0, 1), ("X2", 82, 140, "L", 7, 0, 1), ("A1", 140, 200, "R", 11, 0, 1), ("B", 958, 992, "L", 9, 0, 1),
          ("C", 1428, 1450, "L", 6, 0, 1), ("K", 2432, 2552, "R", 14, 1, 1), ("N", 2580, 2612, "L", 10, 0, 1),
          ("O", 2622, 2682, "L", 14, 0, 1), ("P", 2690, 2722, "L", 10, 0, 1), ("L", 2734, 2762, "L", 10, 0, 0),
          ("T", 2796, 2902, "L", 13, 1, 1), ("V", 3018, 3046, "L", 9, 0, 1)]
# painted kerbs, (from, to, side): inside each slow bend at its apex, and on the way out where the lap flicks back
KERBS = [(246, 270, "R"), (276, 292, "L"), (1168, 1186, "R"), (1290, 1330, "L"), (1392, 1410, "R"), (1478, 1498, "R"), (2132, 2150, "L"),
         (2154, 2186, "R"), (2192, 2208, "L"), (2416, 2436, "L"), (2576, 2600, "L"), (2610, 2634, "R"), (2738, 2762, "R"), (2768, 2794, "L"),
         (2956, 2988, "R"), (3050, 3074, "R")]
# crash barriers in front of the rail where a car would go straight on, (from, to, side)
BLOCKS = [(262, 296, "L"), (1178, 1204, "L"), (1484, 1506, "L"), (2140, 2160, "R"), (2424, 2446, "R"), (2622, 2640, "L"), (2776, 2796, "R"), (2972, 2996, "L"), (3062, 3084, "L")]
# buildings with a look of their own: a point in each (the map's own nodes)
LANDMARKS = [("casino", 549, -488), ("grand", 504, -472), ("grand", 381, -413)]


def pavements(root, ring, s, L):
    """The road's width round the lap, worked out from the mapped pavements: the nearer pavement's middle, less half a
    pavement, is the road's edge. [[share of the lap, width]] every 10 m, eased; a rule fills in where none is mapped."""
    from shapely.geometry import LineString, Point
    from shapely.strtree import STRtree
    tr = pyproj.Transformer.from_crs(4326, 32632, always_xy=True)
    nodes = {n.get("id"): tr.transform(float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    walks = []
    for w in root.iter("way"):
        t = {x.get("k"): x.get("v") for x in w.iter("tag")}; r = [nodes[n.get("ref")] for n in w.iter("nd") if n.get("ref") in nodes]
        if t.get("highway") == "footway" and t.get("footway") not in ("crossing", "link") and not t.get("tunnel") and not t.get("layer") and len(r) > 1: walks.append(LineString(r))
    tree = STRtree(walks); p = np.array([tr.transform(*q) for q in ring]); half = []; qs = np.arange(0, L, 10.0)
    for q in qs:
        c = np.array([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])]); e = np.array([np.interp((q + 3) % L, s, p[:, 0]), np.interp((q + 3) % L, s, p[:, 1])]) - c
        e /= max(np.hypot(*e), 1e-6); near = []
        for sd in (-1, 1):
            ray = LineString([c + np.array([-e[1], e[0]]) * sd * 3.8, c + np.array([-e[1], e[0]]) * sd * 9])
            hit = [Point(c).distance(walks[i].intersection(ray)) for i in tree.query(ray) if walks[i].intersects(ray)]
            if hit: near.append(min(hit))
        half.append(min(near) - 1.3 if near else np.nan)
    half = np.array(half); known = ~np.isnan(half)
    print("road width: pavements mapped beside %.0f%% of the lap" % (100 * known.mean()))
    half = np.interp(qs, qs[known], half[known], period=L)
    half = ndimage.gaussian_filter1d(ndimage.median_filter(half, 5, mode="wrap"), 2.0, mode="wrap")
    return [[round(float(q / L), 5), round(float(2 * h), 2)] for q, h in zip(qs, np.clip(half, 3.9, 5.5))]


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 110950)


def lap(root):
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    ways = {w.get("id"): ({t.get("k"): t.get("v") for t in w.iter("tag")}, [n.get("ref") for n in w.iter("nd")]) for w in root.iter("way")}
    rel = [r for r in root.iter("relation") if r.get("id") == REL][0]
    mem = [m.get("ref") for m in rel.iter("member") if m.get("type") == "way" and m.get("role") != "pit_lane"]
    mem = [w for w in mem if ways[w][0].get("name") != "Sortie des stands"]          # the pit exit is not the lap
    # begin with the way the start line is on, pointing the way its one-way arrow does, then keep taking the unused way
    # whose end is nearest; the map leaves a few metres open at Massenet, which a straight join closes
    first = min(mem, key=lambda w: min(dist(nodes[r], START) for r in ways[w][1]))
    order = [(first, ways[first][1])]; left = [w for w in mem if w != first]
    while left:
        end = nodes[order[-1][1][-1]]
        w = min(left, key=lambda w: min(dist(end, nodes[ways[w][1][0]]), dist(end, nodes[ways[w][1][-1]])))
        refs = ways[w][1]
        if dist(end, nodes[refs[-1]]) < dist(end, nodes[refs[0]]): refs = refs[::-1]
        gap = dist(end, nodes[refs[0]])
        if gap > 40: raise SystemExit("the lap does not join: %.0f m to the next way %s" % (gap, w))
        order.append((w, refs)); left.remove(w)
    pts, tun = [], []
    for w, refs in order:
        seg = [nodes[r] for r in refs]
        if ways[w][0].get("tunnel") == "yes": tun.append(seg)
        for p in seg:
            if not pts or dist(pts[-1], p) > 0.05: pts.append(p)
    # where two short one-way pieces lie side by side (Massenet) the join doubles back on itself: drop those points
    ch = True
    while ch:
        ch = False
        for i in range(len(pts)):
            a, b, c = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
            u = ((b[0] - a[0]) * C, b[1] - a[1]); v = ((c[0] - b[0]) * C, c[1] - b[1])
            if u[0] * v[0] + u[1] * v[1] < 0 and min(dist(a, b), dist(b, c)) < 12: del pts[i]; ch = True; break
    # turn the ring so it starts at the line
    k = min(range(len(pts)), key=lambda i: dist(pts[i], START))
    pts = pts[k:] + pts[:k]
    return pts, tun


if __name__ == "__main__":
    root = coast.fetch_box(BOX); pts, tun = lap(root)
    ring = pts + pts[:1]
    s = np.r_[0, np.cumsum([dist(a, b) for a, b in zip(ring, ring[1:])])]; L = float(s[-1])
    at = lambda q: [round(float(np.interp(q, s, [p[0] for p in ring])), 6), round(float(np.interp(q, s, [p[1] for p in ring])), 6)]
    print("lap %.0f m in %d points (the published lap is 3337 m); tunnels: %s m" % (L, len(pts), [round(sum(dist(a, b) for a, b in zip(t, t[1:]))) for t in tun]))
    g = [(b[1] - a[1]) / (b[0] - a[0]) for a, b in zip(PINS, PINS[1:] + [(L, PINS[0][1])])]
    print("steepest between pins: up %.1f%%, down %.1f%%" % (100 * max(g), -100 * min(g)))
    widths = pavements(root, ring, s, L); print("road width %.1f to %.1f m" % (min(w for _, w in widths), max(w for _, w in widths)))
    nd = {n.get("id"): [round(float(n.get("lon")), 6), round(float(n.get("lat")), 6)] for n in root.iter("node")}
    pit = [nd[n.get("ref")] for w in root.iter("way") if w.get("id") == PIT_WAY for n in w.iter("nd")]
    span = lambda rows: [[round(a / L, 5), round(b / L, 5), 1 if sd == "R" else -1] for a, b, sd in rows]
    tp = os.path.join(HERE, "tracks.json"); tracks = json.load(open(tp))
    tracks["k5"] = {
        "name": "Monaco Grand Prix", "state": "TRK", "difficulty": 5, "stages": [], "paved": True, "street": True, "lidar": False, "obstacles": False,
        "biome": "pine", "width": 8, "rail": 0.9,
        "line": [[round(p[0], 6), round(p[1], 6)] for p in ring],
        "sections": [[n, *at(q)] for n, q in PARTS],
        "tunnel": [[list(t[0]), list(t[-1])] for t in tun],
        "pins": [[round(q / L, 5), h] for q, h in PINS],
        "widths": widths, "pit": {"line": pit, "half": PIT_HALF}, "kerbs": span(KERBS), "blocks": span(BLOCKS),
        "stands": [[n, round(a / L, 5), round(b / L, 5), 1 if sd == "R" else -1, dp, roof, fence] for n, a, b, sd, dp, roof, fence in STANDS],
        "landmarks": [list(q) for q in LANDMARKS],
        "osm": {"box": BOX, "sea": SEA},
        "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): the streets and raceway links of the map's Circuit de Monaco relation joined into one lap from the line on Boulevard Albert 1er; the coastline, tunnel and buildings are the map's too",
        "note": "The road's heights are set from published figures (Casino Square about 43 m above the harbour front), not surveyed: the open elevation tiles see roofs here, not streets. Banking, kerbs and barriers are drawn by rule.",
    }
    json.dump(tracks, open(tp, "w"), ensure_ascii=False, separators=(",", ":"))
    print("wrote k5 into tracks.json")
