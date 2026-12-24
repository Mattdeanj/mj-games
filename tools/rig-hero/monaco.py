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
    pts, tun = lap(coast.fetch_box(BOX))
    ring = pts + pts[:1]
    s = np.r_[0, np.cumsum([dist(a, b) for a, b in zip(ring, ring[1:])])]; L = float(s[-1])
    at = lambda q: [round(float(np.interp(q, s, [p[0] for p in ring])), 6), round(float(np.interp(q, s, [p[1] for p in ring])), 6)]
    print("lap %.0f m in %d points (the published lap is 3337 m); tunnels: %s m" % (L, len(pts), [round(sum(dist(a, b) for a, b in zip(t, t[1:]))) for t in tun]))
    g = [(b[1] - a[1]) / (b[0] - a[0]) for a, b in zip(PINS, PINS[1:] + [(L, PINS[0][1])])]
    print("steepest between pins: up %.1f%%, down %.1f%%" % (100 * max(g), -100 * min(g)))
    tp = os.path.join(HERE, "tracks.json"); tracks = json.load(open(tp))
    tracks["k5"] = {
        "name": "Monaco Grand Prix", "state": "TRK", "difficulty": 5, "stages": [], "paved": True, "street": True, "lidar": False, "obstacles": False,
        "biome": "pine", "width": 8, "rail": 0.9,
        "line": [[round(p[0], 6), round(p[1], 6)] for p in ring],
        "sections": [[n, *at(q)] for n, q in PARTS],
        "tunnel": [[list(t[0]), list(t[-1])] for t in tun],
        "pins": [[round(q / L, 5), h] for q, h in PINS],
        "osm": {"box": BOX, "sea": SEA},
        "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): the streets and raceway links of the map's Circuit de Monaco relation joined into one lap from the line on Boulevard Albert 1er; the coastline, tunnel and buildings are the map's too",
        "note": "The road's heights are set from published figures (Casino Square about 43 m above the harbour front), not surveyed: the open elevation tiles see roofs here, not streets. Banking, kerbs and barriers are drawn by rule.",
    }
    json.dump(tracks, open(tp, "w"), ensure_ascii=False, separators=(",", ":"))
    print("wrote k5 into tracks.json")
