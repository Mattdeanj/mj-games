"""Ouninpohja, Rally Finland's most famous stage, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

The layout is the 33.01 km one the rally ran in 2012 (won in 15:17.3, 129.5 km/h): from the Hämepohja junction along
Ouninpohjantie past the yellow house, left at Mutanen up Okskulmantie, right at Kakaristo onto the narrow roads
(Salinmäentie, Pitkäjärventie, Liisanmutka) and out to Hassintie. This joins those roads and writes the drive into
tracks.json as k50:
  line       the roads joined, start to finish, with a short lead-in to the start line and a run-out to the stop control
  start_at   100 m past the Hämepohja junction (the rally started just past it; good to about 100 m)
  finish_at  33.01 km on. That puts it on Hassintie, turned north: the rally's length ends about there, the side is my reading
  sections   the junctions, and the map's own places beside the road (PARTS says where each comes from)
  houses     the map's buildings beside the road; the one by the jump the map calls "Keltaisen talon hyppy" is the yellow house
  lakes      the mapped lakes in sight of the road
  raceday    the spectator places (Kakaristo is the rally's own; the rest are the junctions and the yellow house)
Run from the repo root: python3 tools/rig-hero/ouninpohja.py   (then bake.py k50, catalog.mjs, relief.mjs k50)
"""
import heapq, json, math, os, time, xml.etree.ElementTree as ET
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data")), "oun")
BOXES = [(x0, y0, x1, y1) for y0, y1 in ((61.69, 61.75), (61.75, 61.82), (61.82, 61.89)) for x0, x1 in ((24.85, 24.98), (24.98, 25.12), (25.12, 25.25))]
C = math.cos(math.radians(61.78))
# the roads, junction to junction (the map's nodes): each leg is the shortest way that keeps to the roads named
HAMEPOHJA, YELLOW, KAKARISTO = (24.9023403, 61.7559249), (24.9833936, 61.7597033), (25.1152451, 61.8231651)
MUTANEN, LIISANMUTKA, HASSINTIE, NORTH = (25.0800995, 61.7425139), "808640151", "808640424", (25.1634705, 61.8004796)
ROADS = ("Ouninpohjantie", "Okskulmantie", "Salinmäentie", "Pitkäjärventie", "Liisanmutka", "Hassintie")
LEAD, STAGE, RUNOUT = 100, 33010, 260


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 111400)


def read():
    os.makedirs(CACHE, exist_ok=True); nodes, ways = {}, {}
    for q in BOXES:
        f = os.path.join(CACHE, "osm_%.2f_%.2f.xml" % q[:2])
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180); r.raise_for_status()
            open(f, "wb").write(r.content); time.sleep(1)
        for el in ET.parse(f).getroot():
            t = {x.get("k"): x.get("v") for x in el.findall("tag")}
            if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), t)
            elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], t)
    return nodes, ways


def main():
    nodes, ways = read(); G = {}
    for nd, t in ways.values():
        if t.get("name") not in ROADS or "highway" not in t: continue
        for a, b in zip(nd, nd[1:]):
            if a in nodes and b in nodes: d = dist(nodes[a], nodes[b]); G.setdefault(a, []).append((b, d)); G.setdefault(b, []).append((a, d))
    def node(p): return p if isinstance(p, str) else min(G, key=lambda n: dist(nodes[n], p))
    def way(a, b):
        D = {a: 0}; P = {}; h = [(0, a)]
        while h:
            d, u = heapq.heappop(h)
            if u == b: break
            if d > D[u]: continue
            for v, w in G[u]:
                if d + w < D.get(v, 1e18): D[v] = d + w; P[v] = u; heapq.heappush(h, (d + w, v))
        ids = [b]
        while ids[-1] != a: ids.append(P[ids[-1]])
        return ids[::-1]
    stops = [node(p) for p in (HAMEPOHJA, YELLOW, MUTANEN, KAKARISTO, LIISANMUTKA, HASSINTIE, NORTH)]; ids = [stops[0]]
    for a, b in zip(stops, stops[1:]): ids += way(a, b)[1:]
    full = [nodes[i][:2] for i in ids]; cum = [0.0]
    for a, b in zip(full, full[1:]): cum.append(cum[-1] + dist(a, b))
    end = LEAD + STAGE + RUNOUT; assert cum[-1] > end, cum[-1]
    def at(m):
        j = max(1, next(i for i, c in enumerate(cum) if c >= m)); u = (m - cum[j - 1]) / max(cum[j] - cum[j - 1], 1e-9)
        return [round(full[j - 1][0] + (full[j][0] - full[j - 1][0]) * u, 6), round(full[j - 1][1] + (full[j][1] - full[j - 1][1]) * u, 6)]
    line = [[round(p[0], 6), round(p[1], 6)] for p, c in zip(full, cum) if c < end - 1] + [at(end)]
    seg = [(full[i][0], full[i][1], cum[i]) for i in range(len(full)) if cum[i] < end]
    def off(p):         # how far a spot is from the road, and where along it
        best = (1e9, 0)
        for a, b in zip(seg, seg[1:]):
            ax, ay = (a[0] - p[0]) * 111320 * C, (a[1] - p[1]) * 111400; dx, dy = (b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 111400; l2 = dx * dx + dy * dy or 1e-9
            u = max(0, min(1, -(ax * dx + ay * dy) / l2)); d = math.hypot(ax + dx * u, ay + dy * u)
            if d < best[0]: best = (d, a[2] + (b[2] - a[2]) * u)
        return best
    s = {k: cum[ids.index(node(p))] for k, p in dict(yellow=YELLOW, mutanen=MUTANEN, kakaristo=KAKARISTO, liisan=LIISANMUTKA, hassintie=HASSINTIE).items()}
    if os.environ.get("LIST"):          # the map's own names beside the road, to pick the sections from
        near = [(off(n[:2]), n[2]) for n in nodes.values() if n[2].get("name") and ("place" in n[2] or "natural" in n[2] or n[2].get("sport") == "rally")]
        near += [(min(off(nodes[q][:2]) for q in nd[::4] if q in nodes), t) for nd, t in ways.values() if t.get("name") and ("natural" in t or t.get("place"))]
        for (d, m), t in sorted(near, key=lambda q: q[0][1]):
            if d < 450: print("%6.0f m along, %3.0f m off: %s %s" % (m, d, t["name"], t.get("place") or t.get("natural") or t.get("sport")))
        print(s)
    houses, lakes = [], []
    for nd, t in ways.values():
        if len(nd) < 4 or nd[0] != nd[-1] or any(n not in nodes for n in nd): continue
        ring = [[round(nodes[n][0], 6), round(nodes[n][1], 6)] for n in nd]
        area = abs(sum((a[0] * b[1] - b[0] * a[1]) for a, b in zip(ring, ring[1:]))) / 2 * 111320 * C * 111400
        if not (t.get("natural") == "water" and area > 2500 or t.get("building") and area >= 12): continue
        d, m = min(off(q) for q in ring[::3])
        if t.get("natural") == "water" and d < 700: lakes.append({"name": t.get("name"), "p": ring[:-1]})
        elif t.get("building") and d < 170:
            hh = 3.2 if area < 40 else 4.6 if area < 90 else 6.2 if area < 260 else 7.5           # a sauna, a cottage, a farmhouse, a barn: a rule
            houses.append({"h": hh, "p": ring[:-1], "a": round(area), "s": m, "d": d})
    y = min(houses, key=lambda b: min(dist(q, YELLOW) for q in b["p"]) + (0 if b["a"] > 80 else 60)); y["yellow"] = True
    for b in houses: b.pop("a"); b.pop("s"); b.pop("d")
    PARTS = SECTIONS(s)
    sections = [[n, *at(max(1, m))] for n, m, _ in PARTS]
    crowd = lambda n, m, a, b, k: {"name": n, "a": at(max(1, m - a)), "b": at(min(end - 1, m + b)), "n": k}
    T = {"name": "Ouninpohja, Rally Finland", "state": "TRK", "difficulty": 5, "stages": [], "paved": True, "road": True, "open": True, "gravel": True, "survey": True, "dem": "mml", "rails": "none",
         "picture": 0.55, "obstacles": False, "biome": "boreal", "width": 6.4, "rail": 1.6, "boulders": 1500, "max_cross": 14, "survey_ease": 2.2, "snap_ease": 12, "line_ease": 6,
        # the last 700 m of Hassintie is mapped up to 17 m east of the road: read off the 2 m survey (metres to the left)
        "nudge": [[32640, 0], [32680, 1], [32720, 4], [32760, 7], [32800, 8.5], [32840, 13], [32880, 12], [32920, 11], [32960, 7.5], [33000, 6], [33040, 9.5],
                  [33080, 12], [33120, 16], [33160, 16.5], [33200, 13.5], [33240, 13], [33280, 14.5], [33320, 12.5], [33372, 8]],
         "line": line, "start_at": at(LEAD), "finish_at": at(LEAD + STAGE), "sections": sections, "lakes": lakes, "houses": houses,
         "raceday": {"rally": True, "crowds": [crowd("Start", LEAD, 60, 120, 90), crowd("Yellow house", s["yellow"], 120, 260, 420), crowd("Mutanen junction", s["mutanen"], 110, 130, 220),
                                               crowd("Kakaristo", s["kakaristo"], 260, 200, 620), crowd("Liisanmutka", s["liisan"], 90, 110, 160), crowd("Finish", LEAD + STAGE, 160, 60, 160)],
                     "lots": [], "miles": [], "cog": []},
         "rally": {"splits": [at(m) for m in (s["yellow"] + 1500, s["mutanen"] + 200, s["kakaristo"] - 400, s["liisan"] - 300)], "record": {"time": 917.3, "who": "Mikko Hirvonen, 2012"}},
         "blurb": "Rally Finland's most famous stage: 20.5 miles of fast gravel over crests that throw a car 50 metres. A start control, pace notes, split times and a flying finish.",
         "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): Ouninpohjantie, Okskulmantie, Salinmäentie, Pitkäjärventie, Liisanmutka and Hassintie joined from the Hämepohja junction; its buildings and lakes are the map's too",
         "note": "The layout is Rally Finland's 33.01 km one of 2012. The start line is good to about 100 m, and which way the last 700 m turn on Hassintie is a reading. People, tape, arches and boards are put out by rule."}
    p = os.path.join(HERE, "tracks.json"); J = json.load(open(p)); J["k50"] = T
    json.dump(J, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    print("k50: %.2f km of road, %d points, %d buildings, %d lakes; %s" % (end / 1000, len(line), len(houses), len(lakes), {k: round(v) for k, v in s.items()}))


def SECTIONS(s):
    # the junctions and the yellow house, and between them the lakes the road runs past (metres along, from LIST=1)
    return [("Hämepohja", LEAD, "junction"), ("Naarajärvi", 3180, "lake"), ("Yellow house", s["yellow"] - 150, "map"), ("Takalammi", 8920, "lake"), ("Kolmikourainen", 10700, "lake"), ("Mutanen", s["mutanen"], "junction"),
            ("Köntinjärvi", 15830, "lake"), ("Oksajärvi", 17900, "lake"), ("Kakaristo", s["kakaristo"], "map"), ("Vehmasjärvi", 27700, "lake"), ("Liisanmutka", s["liisan"], "junction"), ("Hassintie", s["hassintie"], "junction")]


if __name__ == "__main__": main()
