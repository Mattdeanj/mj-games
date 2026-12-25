"""The Transfăgărășan (Romania's DN7C over the Făgăraș mountains), from OpenStreetMap (© OpenStreetMap contributors, ODbL).

The map holds the road as ways with ref DN7C (route relation 3432007). This joins the ones over the pass end to end,
north to south, and writes the drive into tracks.json as k6:
  line      Bâlea valley, up the north side past Bâlea Cascadă to Bâlea Lac, through the summit tunnel, and down the
            Capra valley to Piscu Negru
  sections  the named places along it, each where the map has it (PARTS)
  tunnel    where the map marks the road as a tunnel or covered (the summit tunnel, the short ones, the snow sheds)
  lakes     the map's lakes beside the road (Lacul Bâlea)
  houses    the map's buildings beside the road, with the map's own levels where it has them, else a rule by size
  cable     the map's cable car from Bâlea Cascadă to Bâlea Lac, and its stations
Run from the repo root: python3 tools/rig-hero/transfagarasan.py   (then bake.py k6, catalog.mjs)
"""
import json, math, os, sys, time, xml.etree.ElementTree as ET
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data")), "tfg")
BOXES = [(24.56, 45.52, 24.64, 45.59), (24.56, 45.59, 24.64, 45.66), (24.64, 45.52, 24.70, 45.59), (24.64, 45.59, 24.70, 45.66)]
NORTH = "260314398"         # the road's northern node in these boxes: the drive starts here, in the Bâlea valley
LENGTH = 29750              # metres of it, to Piscu Negru
C = math.cos(math.radians(45.6))
# The named parts of the drive, each beginning this far along the mapped road (m). The places are the map's own:
# the cabin and cable car station at Bâlea Cascadă, "Poarta Întâlnirii", the waterfall, the lake's cabins, the pass
# (the tunnel's north mouth), Cascada Capra, Hotel Pârâul Capra, the viewpoint "Curba lui Zavate". "Bâlea hairpins"
# is where the road leaves the forest and starts its stack of bends under the lake; that name is mine.
PARTS = [("Bâlea valley", 0), ("Bâlea Cascadă", 2900), ("Poarta Întâlnirii", 7720), ("Cascada Bâlea", 8680), ("Bâlea hairpins", 10600),
         ("Bâlea Lac", 15420), ("Bâlea Tunnel", 15980), ("Capra valley", 16960), ("Cascada Capra", 18470), ("Pârâul Capra", 24530),
         ("Curba lui Zavate", 27030), ("Piscu Negru", 29300)]


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 111132)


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
    road = {k: v for k, v in ways.items() if v[1].get("ref") == "DN7C" and v[1].get("highway") == "primary"}
    ends = {}
    for k, (nd, t) in road.items():
        ends.setdefault(nd[0], []).append(k); ends.setdefault(nd[-1], []).append(k)
    cur = NORTH; used = set(); line = [nodes[cur][:2]]; s = 0.0; tunnel = []; bridge = []; stop = False
    while not stop:
        nxt = [k for k in ends[cur] if k not in used]
        if not nxt: break
        k = nxt[0]; used.add(k); nd, t = road[k]
        if nd[0] != cur: nd = nd[::-1]
        first = len(line) - 1
        for a, b in zip(nd, nd[1:]):
            s += dist(nodes[a], nodes[b]); line.append(nodes[b][:2])
            if s >= LENGTH: stop = True; break
        if t.get("tunnel") or t.get("covered") == "yes": tunnel.append([list(line[first]), list(line[-1])])
        elif t.get("bridge") and t.get("bridge") != "no": bridge.append([list(line[first]), list(line[-1])])
        cur = nd[-1]
    cum = [0.0]
    for a, b in zip(line, line[1:]): cum.append(cum[-1] + dist(a, b))
    def at(m):
        i = min(range(len(cum)), key=lambda j: abs(cum[j] - m)); return line[i]
    sections = [[n, *at(m)] for n, m in PARTS]
    near = lambda p, r: min(dist(p, q) for q in line[::2]) < r
    lakes, houses = [], []
    for k, (nd, t) in ways.items():
        if len(nd) < 4 or nd[0] != nd[-1] or any(n not in nodes for n in nd): continue
        ring = [list(nodes[n][:2]) for n in nd]; c = [sum(q[0] for q in ring) / len(ring), sum(q[1] for q in ring) / len(ring)]
        if t.get("natural") == "water" and t.get("water") in ("lake", "pond", None) and near(c, 450): lakes.append({"name": t.get("name"), "p": ring[:-1]})
        elif t.get("building") and t.get("building") not in ("roof", "ruins") and near(c, 170):
            area = abs(sum((a[0] * b[1] - b[0] * a[1]) for a, b in zip(ring, ring[1:]))) / 2 * 111320 * C * 111132
            if area < 12: continue
            try: h = float(t["height"])
            except Exception:
                try: h = float(t["building:levels"]) * 3.0 + 2.5
                except Exception: h = 3.2 if area < 45 else 6.5 if area < 260 else 10.5       # a kiosk, a cabin, a mountain hotel: a rule
            houses.append({"h": round(h, 1), "p": ring[:-1], **({"name": t["name"]} if t.get("name") else {})})
    # the streams beside the road (the Bâlea and the Capra and what runs into them): the game lays water down them, white where they fall
    streams = []
    for k, (nd, t) in ways.items():
        if t.get("waterway") not in ("stream", "river") or t.get("tunnel") or any(n not in nodes for n in nd): continue
        pts = [[round(nodes[n][0], 6), round(nodes[n][1], 6)] for n in nd]
        if min(min(dist(p, q) for q in line[::3]) for p in pts[::2] + pts[-1:]) < 500: streams.append({"k": t["waterway"], "p": pts, **({"name": t["name"]} if t.get("name") else {})})
    # the named waterfalls: where the game stands a rock step in the stream for the water to fall over
    falls = [{"name": t["name"], "p": [round(lon, 6), round(lat, 6)]} for k, (lon, lat, t) in nodes.items() if t.get("waterway") == "waterfall" and t.get("name") and t.get("tourism") and near((lon, lat), 400)]
    cable = None
    for k, (nd, t) in ways.items():
        if t.get("aerialway") == "cable_car" and all(n in nodes for n in nd):
            cable = {"name": t.get("name"), "line": [list(nodes[n][:2]) for n in nd], "pylons": [list(nodes[n][:2]) for n in nd[1:-1] if nodes[n][2].get("aerialway") == "pylon"]}
    T = {"name": "Transfăgărășan", "state": "TRK", "difficulty": 3, "stages": [], "paved": True, "road": True, "open": True, "pass": True, "ease": 60, "treeline": [1600, 1780], "crags": 70, "summer": True, "lidar": False, "obstacles": False,
         "biome": "alpine", "width": 7, "rail": 0.8, "max_grade": 5.4, "line": [[round(p[0], 6), round(p[1], 6)] for p in line], "sections": sections,
         "tunnel": tunnel, "bridge": bridge, "streams": streams, "falls": falls, "boulders": 9000, "lakes": lakes, "houses": houses, **({"cable": cable} if cable else {}),
         "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): the ways of national road DN7C joined into one drive over the pass, north to south; its tunnels and bridges, the streams, the lake, the cabins and the cable car are the map's too",
         "note": "Heights are the open worldwide elevation tiles (about 30 m detail here), with the road's own rise and fall eased to a steady grade: the bends and the climb are real, the cuttings and banks beside the road are not surveyed. Barriers, tunnel linings and building looks are drawn by rule."}
    p = os.path.join(HERE, "tracks.json"); J = json.load(open(p)); J["k6"] = T
    json.dump(J, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    print("k6: %.2f km, %d points, %d covered stretches, %d bridges, %d streams, %d lakes, %d buildings, cable car: %s" % (cum[-1] / 1000, len(line), len(tunnel), len(bridge), len(streams), len(lakes), len(houses), cable and cable["name"]))


if __name__ == "__main__": main()
