"""Pikes Peak on race day: the hill climb course up the Pikes Peak Highway, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

The map holds the toll road as ways named "Pikes Peak Highway". This joins them from the pits below the start line to
the summit car park and writes the drive into tracks.json as k7:
  line       230 m of pit road, the start line, the 12.4 miles of the course, the finish line, and the run-out on top
  start      the start line: the course is 12.42 miles and starts at 9,390 ft (the organisers' figures), which puts it
             beside the staging car parks the map has just above Crystal Creek Reservoir. Good to about 100 m.
  finish     the finish line, 70 m short of the summit car park
  sections   the course's reference points in the organisers' order (PARTS says which are mapped and which are placed)
  houses     the map's buildings beside the road (Glen Cove, the Summit Visitor Center)
  lakes      the reservoirs in sight of the start
  raceday    what is put out for the race, in map coordinates: the spectator areas (the organisers' list), the mapped car
             parks, the mile markers the map has, and the cog railway where it comes up beside the road
Run from the repo root: python3 tools/rig-hero/pikes-peak.py   (then bake.py k7, catalog.mjs)
"""
import heapq, json, math, os, time, xml.etree.ElementTree as ET
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data")), "ppk")
BOXES = [(-105.10, 38.83, -105.01, 38.88), (-105.10, 38.88, -105.01, 38.94)]
EAST, TOP = "8099430036", "452805018"      # the highway's first node in these boxes (toward the gateway) and its last, in the summit car park
START = 9250                # metres along the mapped highway from EAST to the start line
LEAD = 230                  # metres of pit road below the line
RUNOUT = 70                 # metres from the finish line to the end of the road
C = math.cos(math.radians(38.88))
# The course's reference points, each beginning this far up the course from the start line (m along the mapped road).
# The names and their order are the organisers' (PPIHC, "Course Reference Point Name Origins"). Where from:
#   map    a mapped point: the 8 and 9 mile markers, Halfway Picnic Grounds, Glen Cove, Elk Park (where the Elk Park
#          Trail leaves the road), Devils Playground, Boulder Park, Cog Cut (where the cog railway comes up to the road)
#   shape  the bend of that kind in that place in the order (the first switchback is Brown Bush Corner, and so on)
#   order  between its neighbours, not located
PARTS = [("Start Line", 0, "map"), ("Hansen's Corner", 300, "shape"), ("8 Mile", 1834, "map"), ("Horseshoe", 2680, "shape"), ("Engineers Corner", 3550, "map"),
         ("Halfway Picnic Grounds", 4156, "map"), ("Gayler's Straits", 4500, "order"), ("Brown Bush Corner", 5040, "shape"), ("Big Spring", 5552, "shape"),
         ("Blue Sky", 6158, "shape"), ("11 Mile Water Station", 6640, "order"), ("Heitman's Hill", 6790, "order"), ("Grouse Hill", 6946, "shape"),
         ("Gilly's Corner", 7110, "shape"), ("Ski Area", 7400, "order"), ("Sump", 7848, "shape"), ("Tin Barn", 8012, "shape"),
         ("Switchback below Glen Cove", 8434, "shape"), ("Glen Cove", 9172, "map"), ("George's Corner", 9570, "shape"), ("Cove Creek", 10028, "shape"),
         ("Elk Park", 10752, "map"), ("Ragged Edge", 11100, "order"), ("Double Cut", 11590, "shape"), ("The W's", 12030, "shape"),
         ("Devils Playground", 14022, "map"), ("Bottomless Pit", 15038, "order"), ("Upper Gravel Pit", 16300, "order"), ("Boulder Park", 16888, "map"),
         ("Cog Cut", 18914, "map"), ("Olympic", 19300, "order")]
# Where spectators are let in on race day (the organisers' spectator guides), as stretches of the course in the same metres.
CROWDS = [("Pits and Turn 1", -LEAD, 380, 260), ("9 Mile", 3380, 3760, 70), ("Halfway Picnic Grounds", 4040, 4360, 140), ("Ski Area", 7300, 7600, 80),
          ("Glen Cove", 9040, 9360, 130), ("Cove Creek", 9940, 10160, 70), ("Devils Playground", 13880, 14220, 150)]


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 110990)


def read():
    os.makedirs(CACHE, exist_ok=True); nodes, ways = {}, {}
    for i, q in enumerate(BOXES):
        f = os.path.join(CACHE, "osm_%d.xml" % i)
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180); r.raise_for_status()
            open(f, "wb").write(r.content); time.sleep(1)
        for el in ET.parse(f).getroot():
            t = {x.get("k"): x.get("v") for x in el.findall("tag")}
            if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), t)
            elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], t)
    return nodes, ways


def main():
    nodes, ways = read()
    # the highway as a graph (it splits round an island at Glen Cove): the shortest way through is the road
    G = {}
    for nd, t in ways.values():
        if t.get("name") != "Pikes Peak Highway": continue
        for a, b in zip(nd, nd[1:]):
            d = dist(nodes[a], nodes[b]); G.setdefault(a, []).append((b, d)); G.setdefault(b, []).append((a, d))
    D = {EAST: 0}; P = {}; h = [(0, EAST)]
    while h:
        d, u = heapq.heappop(h)
        if u == TOP: break
        if d > D[u]: continue
        for v, w in G[u]:
            if d + w < D.get(v, 1e18): D[v] = d + w; P[v] = u; heapq.heappush(h, (d + w, v))
    ids = [TOP]
    while ids[-1] != EAST: ids.append(P[ids[-1]])
    full = [nodes[i][:2] for i in ids[::-1]]; cum = [0.0]
    for a, b in zip(full, full[1:]): cum.append(cum[-1] + dist(a, b))
    def at(m):          # the point m metres along the mapped highway
        m = max(0.0, min(cum[-1], m)); j = max(1, next(i for i, c in enumerate(cum) if c >= m)); u = (m - cum[j - 1]) / max(cum[j] - cum[j - 1], 1e-9)
        return [round(full[j - 1][0] + (full[j][0] - full[j - 1][0]) * u, 6), round(full[j - 1][1] + (full[j][1] - full[j - 1][1]) * u, 6)]
    line = [at(START - LEAD)] + [[round(p[0], 6), round(p[1], 6)] for p, c in zip(full, cum) if c > START - LEAD + 1]
    finish = cum[-1] - RUNOUT
    def off(p): return min(dist(p, q) for q in line)
    sections = [[n, *at(START + m)] for n, m, _ in PARTS]
    houses, lakes, lots = [], [], []
    for nd, t in ways.values():
        if len(nd) < 4 or nd[0] != nd[-1] or any(n not in nodes for n in nd): continue
        ring = [[round(nodes[n][0], 6), round(nodes[n][1], 6)] for n in nd]; d = min(off(q) for q in ring)
        area = abs(sum((a[0] * b[1] - b[0] * a[1]) for a, b in zip(ring, ring[1:]))) / 2 * 111320 * C * 110990
        if t.get("natural") == "water" and d < 500 and area > 3000: lakes.append({"name": t.get("name"), "p": ring[:-1]})
        elif t.get("building") and t.get("building") not in ("roof", "ruins") and d < 170 and area >= 12:
            try: hh = float(t["height"])
            except Exception:
                try: hh = float(t["building:levels"]) * 3.0 + 2.5
                except Exception: hh = 3.2 if area < 45 else 6.5 if area < 600 else 9.0       # a hut, a lodge, the summit house: a rule
            houses.append({"h": round(hh, 1), "p": ring[:-1], **({"name": t["name"]} if t.get("name") else {})})
        elif t.get("amenity") == "parking" and d < 60 and area > 150: lots.append({"p": ring[:-1], **({"name": t["name"]} if t.get("name") else {})})
    miles = [{"n": int(t["distance"].split()[0]), "name": t.get("name"), "p": [round(lon, 6), round(lat, 6)]} for lon, lat, t in nodes.values() if t.get("highway") == "milestone" and t.get("distance") and off((lon, lat)) < 30]
    cog = []
    for nd, t in ways.values():
        if t.get("railway") == "rail" and all(n in nodes for n in nd):
            pts = [[round(nodes[n][0], 6), round(nodes[n][1], 6)] for n in nd]
            run = [q for q in pts if off(q) < 900]
            if len(run) > 3: cog.append(run)
    T = {"name": "Pikes Peak, race day", "state": "TRK", "difficulty": 4, "stages": [], "paved": True, "road": True, "open": True, "survey": True, "rails": "bends", "picture": 0.8,
         "treeline": [3480, 3650], "obstacles": False, "biome": "alpine", "width": 8, "rail": 1.3, "boulders": 5000,
         "line": line, "start_at": at(START), "finish_at": at(finish), "sections": sections, "lakes": lakes, "houses": houses,
         "raceday": {"crowds": [{"name": n, "a": at(START + a), "b": at(min(START + b, cum[-1])), "n": k} for n, a, b, k in CROWDS], "lots": lots, "miles": sorted(miles, key=lambda q: q["n"]), "cog": cog,
                     "placed": {n: how for n, _, how in PARTS}},
         "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): the ways of the Pikes Peak Highway joined from the pits below the hill climb's start line to the summit; its buildings, car parks, mile markers and the cog railway are the map's too",
         "note": "The ground and the road's rise and fall are the USGS 1 m lidar survey. The start line is placed from the organisers' figures (12.42 miles, 9,390 ft), good to about 100 m. Barriers, hay bales, tents, fences and people are put out by rule in the places the organisers name."}
    p = os.path.join(HERE, "tracks.json"); J = json.load(open(p)); J["k7"] = T
    json.dump(J, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    print("k7: %.2f km of road, course %.2f km (%.2f miles), %d points, %d buildings, %d lakes, %d car parks, mile markers %s, %d railway pieces" % (
        (cum[-1] - START + LEAD) / 1000, (finish - START) / 1000, (finish - START) / 1609.344, len(line), len(houses), len(lakes), len(lots), [m["n"] for m in sorted(miles, key=lambda q: q["n"])], len(cog)))


if __name__ == "__main__": main()
