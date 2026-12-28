"""The Amazon jungle mud road (trail k10): Brazil's BR-319 at the Igapó-Açu ferry, from OpenStreetMap (© OpenStreetMap
contributors, ODbL) and the open worldwide elevation tiles.

Real: the line of the road, the river and its shores, where the ferry lands, the village's houses and named places, the long
wooden bridge at the far end, the rise and fall of the land (30 m survey).
Made up, because no survey of a road like this exists: everything smaller than that. The mud, the ruts, the puddles, the
gullies, the short log bridges, the way the wheel line weaves across the road, and every obstacle's name.

`main` writes the drive into tracks.json as k10. `Land` is what bake.py calls to shape the ground (`jungle` in the trail).
Run from the repo root: python3 tools/rig-hero/amazon.py   (then bake.py k10, catalog.mjs, relief.mjs k10)
"""
import json, math, os, sys, time, xml.etree.ElementTree as ET
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(os.environ.get("RH_CACHE", os.path.join(os.path.dirname(REPO), "rh-data")), "amz")
BOXES = {"c": (-61.40, -4.85, -61.10, -4.55), "d": (-61.45, -4.95, -61.28, -4.72)}
C = math.cos(math.radians(4.75))
# the road's ways, north to south, and whether each is mapped the other way round
WAYS = [("171888518", False), ("1196567030", True), ("171888519", True), ("377026931", True), ("377026932", True), ("29427664", True)]
FERRY, BRIDGE = "171888519", "377026932"
BEFORE, AFTER = 1150, 420          # metres of road kept north of the ferry and south of the long bridge
RIVER = "444333634"; WATER = ["528300673", "1306461460"]
PLACES = {"Igapó-Açu village": (-61.29292, -4.71349)}


def dist(a, b): return math.hypot((b[0] - a[0]) * 111320 * C, (b[1] - a[1]) * 110600)


def read():
    import requests
    os.makedirs(CACHE, exist_ok=True); nodes, ways = {}, {}
    for k, q in BOXES.items():
        f = os.path.join(CACHE, k + ".xml")
        if not os.path.exists(f):
            r = requests.get("https://api.openstreetmap.org/api/0.6/map?bbox=%f,%f,%f,%f" % q, timeout=180); r.raise_for_status()
            open(f, "wb").write(r.content); time.sleep(1)
        for el in ET.parse(f).getroot():
            t = {x.get("k"): x.get("v") for x in el.findall("tag")}
            if el.tag == "node": nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")), t)
            elif el.tag == "way": ways[el.get("id")] = ([x.get("ref") for x in el.findall("nd")], t)
    return nodes, ways


def main():
    from shapely.geometry import LineString, Polygon, box
    from shapely.ops import unary_union
    nodes, ways = read(); P = lambda n: nodes[n][:2]
    line, mark = [], {}
    for k, rev in WAYS:
        p = [P(n) for n in ways[k][0]]
        if k == WAYS[0][0]: p = p[::-1]      # (mapped from the pier northward)
        elif rev: p = p[::-1]
        mark[k] = (p[0], p[-1]); line += p if not line else p[1:] if dist(line[-1], p[0]) < 1 else p
    cum = np.r_[0, np.cumsum([dist(a, b) for a, b in zip(line, line[1:])])]
    at = lambda q: float(cum[min(range(len(line)), key=lambda i: dist(line[i], q))])
    lo, la = np.array(line).T
    s0 = at(mark[FERRY][0]) - BEFORE; s1 = at(mark[BRIDGE][1]) + AFTER
    inner = [i for i in range(len(line)) if s0 < cum[i] < s1]
    pt = lambda s: (float(np.interp(s, cum, lo)), float(np.interp(s, cum, la)))
    line = [pt(s0)] + [line[i] for i in inner] + [pt(s1)]
    # the river in metres round the ferry: its mapped shores, and 45 m either side of its mapped line where only that is known
    ox, oy = mark[FERRY][0]; M = lambda q: ((q[0] - ox) * 111320 * C, (q[1] - oy) * 110600); I = lambda q: (round(q[0] / 111320 / C + ox, 6), round(q[1] / 110600 + oy, 6))
    known = unary_union([Polygon([M(P(n)) for n in ways[w][0]]).buffer(0) for w in WATER])
    mid = LineString([M(P(n)) for n in ways[RIVER][0] if n in nodes]).intersection(box(-5200, -5200, 5200, 5200))
    water = unary_union([known, mid.difference(known.buffer(60)).buffer(46)]).buffer(12).buffer(-12).intersection(box(-5000, -5000, 5000, 5000)).simplify(2.5)
    parts = sorted(getattr(water, "geoms", [water]), key=lambda g: -g.area); river = [[I(q) for q in g.exterior.coords[:-1]] for g in parts if g.area > 8000]
    houses = []
    for k, (nd, t) in ways.items():
        if not t.get("building") or any(n not in nodes for n in nd): continue
        ring = [P(n) for n in nd][:-1]; c = np.mean(ring, 0)
        if min(dist(c, q) for q in line) > 260 and dist(c, PLACES["Igapó-Açu village"]) > 500: continue
        houses.append({"p": [[round(x, 6), round(y, 6)] for x, y in ring], **({"kind": t["building"]} if t["building"] != "yes" else {}), **({"name": t["name"]} if t.get("name") else {})})
    T = {"name": "Amazon Mud Road", "state": "TRK", "difficulty": 6, "stages": [], "jungle": True, "lidar": False, "obstacles": False, "biome": "jungle",
         "line": [[round(x, 6), round(y, 6)] for x, y in line], "ferry": [list(q) for q in mark[FERRY]], "bridge": [list(q) for q in mark[BRIDGE]],
         "river": river, "houses": houses, "village": list(PLACES["Igapó-Açu village"]),
         "blurb": "Brazil's BR-319, a dirt highway through the rainforest: a river ferry, log bridges and ruts up to your doors.",
         "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL): federal road BR-319 either side of the Igapó-Açu ferry, the river's shores, the village's buildings and the long wooden bridge",
         "note": "The line of the road, the river, the ferry crossing, the village's houses, the long wooden bridge and the lie of the land (a 30 m survey) are real. The mud, ruts, puddles, gullies, short log bridges and obstacle names are made up: no survey of the road's surface exists."}
    p = os.path.join(HERE, "tracks.json"); J = json.load(open(p)); J["k10"] = T
    json.dump(J, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    print("k10: %.2f km, %d points, %d river pieces (%d points), %d buildings" % ((s1 - s0) / 1000, len(line), len(river), sum(map(len, river)), len(houses)))


# ---------------------------------------------------------------- the ground
HALF = 3.7                                  # half the road's width, m
DECK = 0.95                                 # the ferry's deck and its landings, m over the river
BOAT = (30.0, 9.0)                          # the ferry, m
# The obstacles, in order: km from the start, kind, name, rating, the note, and what each is made of (see `plan`).
SPOTS = [
    (2.35, "bog", "Village Mudhole", 1, "35 m of soft red mud. Keep a steady foot and roll through.", dict(len=35, deep=0.16)),
    (3.75, "ruts", "Truckers' Ruts", 2, "Two ruts dug by trucks, with mud in the bottom. Drop your tires in and let the ruts steer.", dict(len=30, h=0.55, r=0.16)),
    (5.30, "bridge", "Two Log Bridge", 2, "Two rows of squared logs over a gully, one for each side. Line up before you get there.", dict(len=11, deep=2.4, kind="runs")),
    (6.80, "bog", "Lorry Trap", 3, "50 m of deep mud where a truck gave up. Take it with some speed and don't stop.", dict(len=50, deep=0.2, h=0.08, truck=True)),
    (8.35, "twister", "Tapir Wallow", 3, "Holes that alternate left and right, a wheelbase apart. They lift opposite wheels, so lock the rear.", dict(len=30, h=0.5)),
    (9.90, "ruts", "The Door Handles", 4, "Ruts so deep the walls come up to your doors. The ridge in the middle wants your axles.", dict(len=42, h=0.9, r=0.16)),
    (11.45, "creek", "Caiman Creek", 2, "The bridge here has washed out. Ford the creek beside it, slow and steady.", dict(len=26, deep=1.5)),
    (13.00, "bridge", "Missing Planks", 3, "A log bridge with gaps in its deck. Carry a little speed so the tires bridge them.", dict(len=16, deep=2.8, kind="gaps")),
    (14.60, "bog", "Rainy Season", 3, "60 m of mud over a drowned stretch of road, with holes under the water. Lock both ends and keep rolling.", dict(len=60, deep=0.2, h=0.5)),
    (16.20, "logs", "Fallen Giants", 3, "Three trunks lie across the road. Climb each one square and slow.", dict(h=0.42)),
    (17.90, "ruts", "Convoy Breaker", 5, "The deepest ruts on the road, long and full of water. Stock tires leave your belly on the ridge.", dict(len=52, h=1.0, r=0.16)),
    (19.60, "logs", "Corduroy", 2, "Logs laid side by side over a swamp. Slow down or lose your fillings.", dict(h=0.13, n=22)),
]
LONG = ("bridge", "The Long Log Bridge", 2, "36 m of planks over a jungle stream, one lane wide. This one is on the map.")


class Land:
    """The ground of the jungle road, called by bake.py step by step: the line, the coarse ground, the zones, each near tile."""
    def __init__(self, T, tr, e_org, n_org):
        self.T = T; self.loc = lambda q: (float(tr.transform(*q)[0] - e_org), float(-(tr.transform(*q)[1] - n_org)))
        self.river = [np.array([self.loc(q) for q in r]) for r in T["river"]]
        self.gullies = []; self.crossings = []; self.places = []; self.sets = []

    # The line: straight across the river, and wandering from side to side of the road between the obstacles, as wheels do round the worst of the mud.
    def path(self, px, pz):
        from bake import fbm, smooth
        s = np.arange(len(px), dtype=float); near = lambda q: int(np.argmin((px - q[0]) ** 2 + (pz - q[1]) ** 2))
        self.fa, self.fb = sorted(near(self.loc(q)) for q in self.T["ferry"]); self.ba, self.bb = sorted(near(self.loc(q)) for q in self.T["bridge"])
        a, b = self.fa - 55, self.fb + 55; k = np.arange(a, b + 1); u = (k - a) / (b - a)
        px, pz = px.copy(), pz.copy(); px[k] = px[a] + (px[b] - px[a]) * u; pz[k] = pz[a] + (pz[b] - pz[a]) * u
        self.at = [int(q[0] * 1000) for q in SPOTS]
        quiet = np.ones(len(px))
        for c, h in [(c, q[5].get("len", 24) / 2 + 26) for c, q in zip(self.at, SPOTS)] + [((self.fa + self.fb) / 2, 150), ((self.ba + self.bb) / 2, 60), (0, 40), (len(px), 40)]: quiet *= smooth(h, h + 45, np.abs(s - c))
        off = (fbm(s, s * 0, 95, 21, 2) - 0.5) * 7.5 * quiet
        tx, tz = np.gradient(px), np.gradient(pz); l = np.hypot(tx, tz) + 1e-9
        self.mid = (px.copy(), pz.copy())
        return px - tz / l * off, pz + tx / l * off

    # The finished line, a point a metre: how far right of the middle of the road it runs, and where along it things are.
    def settle(self, px, pz):
        from scipy.spatial import cKDTree
        mx, mz = self.mid; d, i = cKDTree(np.c_[mx, mz]).query(np.c_[px, pz]); i = np.clip(i, 1, len(mx) - 2); tx, tz = mx[i + 1] - mx[i - 1], mz[i + 1] - mz[i - 1]; l = np.hypot(tx, tz) + 1e-9
        self.off = (pz - mz[i]) * tx / l - (px - mx[i]) * tz / l
        near = lambda q: int(np.argmin((px - q[0]) ** 2 + (pz - q[1]) ** 2))
        self.fa, self.fb = sorted(near(self.loc(q)) for q in self.T["ferry"]); self.ba, self.bb = sorted(near(self.loc(q)) for q in self.T["bridge"])

    # The coarse ground. The survey saw the treetops, not the floor: take the low values round each spot and even them out.
    # Then the river: level water between its mapped shores, and no other ground below it.
    def coarse(self, midh, gx, gz, res):
        from scipy import ndimage
        from PIL import Image, ImageDraw
        self.gx, self.gz, self.res = gx, gz, res
        low = ndimage.percentile_filter(midh, 18, size=11); low = ndimage.gaussian_filter(low, 3.2)
        k = 4; im = Image.new("L", (len(gx) * k, len(gz) * k), 0); d = ImageDraw.Draw(im)
        for r in self.river: d.polygon([((x - gx[0]) / res * k, (z - gz[0]) / res * k) for x, z in r], fill=1)
        m = np.asarray(im, bool); inside = ndimage.distance_transform_edt(m) * res / k; outside = ndimage.distance_transform_edt(~m) * res / k
        self.shore = (inside - outside)[k // 2::k, k // 2::k].astype(np.float32)       # metres inside the river (negative on land)
        self.level = round(float(np.percentile(low[self.shore > 12], 30)), 2)
        return self.wet(low, self.shore).astype(np.float32)

    def wet(self, h, shore):
        """The ground beside and under the river: a bank that rises from the water, a bed 4 m down."""
        from bake import smooth
        dry = np.maximum(h, self.level + 0.55 + np.minimum(-shore, 40) * 0.045)
        bank = self.level + 0.25 + (dry - self.level - 0.25) * smooth(0, 16, -shore)
        return np.where(shore > 0, self.level - 0.1 - 4.0 * smooth(0, 16, shore), bank)

    def shore_at(self, X, Z):
        from scipy import ndimage
        return ndimage.map_coordinates(self.shore, [(Z - self.gz[0]) / self.res, (X - self.gx[0]) / self.res], order=1, mode="nearest")

    # The road's own heights: the land's, evened out, level at the landings, and level across each bridge.
    def profile(self, hc):
        from scipy import ndimage
        from bake import smooth
        h = ndimage.gaussian_filter1d(hc, 14.0, mode="nearest"); s = np.arange(len(h), dtype=float); y = self.level + DECK
        w = smooth(150, 26, np.maximum(self.fa - s, s - self.fb)); h = h + (np.where((s > self.fa - 26) & (s < self.fb + 26), y, np.maximum(h, y)) - h) * w
        h[int(self.fa) - 26:int(self.fb) + 27] = y
        def flat(c, half):
            nonlocal h
            v = float(h[int(c)]); h = h + (v - h) * smooth(half + 40, half + 9, np.abs(s - c)); return v
        for c, q in zip(self.at, SPOTS):
            if q[1] == "bridge": self.gullies.append(dict(c=c, half=q[5]["len"] / 2, deep=q[5]["deep"], y=flat(c, q[5]["len"] / 2), kind=q[5]["kind"], name=q[2]))
        c = (self.ba + self.bb) / 2; self.gullies.append(dict(c=c, half=(self.bb - self.ba) / 2, deep=4.0, y=flat(c, (self.bb - self.ba) / 2), kind="deck", name=LONG[1]))
        self.y = h
        return h

    # The obstacles, as obstacles.py gives them: (obstacles, feats, rocks, zones).
    def plan(self, px, pz):
        def at(s, d=0.0):
            i = int(np.clip(s, 1, len(px) - 6)); tx, tz = px[i + 4] - px[i - 1], pz[i + 4] - pz[i - 1]; l = math.hypot(tx, tz) or 1
            return round(float(px[i] - tz / l * d), 1), round(float(pz[i] + tx / l * d), 1), round(math.atan2(tz, tx), 3)
        ob, feats, rocks, zones = [], [], [], []; self.puddles = []
        for i, (c, (_, kind, name, rating, note, q)) in enumerate(zip(self.at, SPOTS)):
            ln = q.get("len", 20)
            if kind == "bog":
                zones.append(("J", c - ln / 2, c + ln / 2, 700 + i)); self.sets.append(dict(c=c, half=ln / 2, deep=q["deep"], seed=700 + i))
                feats.append(["T", *at(c), q.get("h", round(q["deep"] * 0.8, 2)), 2.6, float(ln - 6)]); a, b = c - ln / 2 - 4, c + ln / 2 + 4
                for k in range(int(ln // 17)): self.puddles.append((c - ln / 2 + 12 + k * 17, (-1) ** k * 0.9, 3.4, 1.5))
            elif kind == "ruts":
                zones.append(("J", c - ln / 2, c + ln / 2, 700 + i)); feats.append(["R", *at(c), q["r"], 1.32, float(ln), q["h"], 11 + i]); a, b = c - ln / 2 - 3, c + ln / 2 + 3
                for k in range(int(ln // 15)): self.puddles.append((c - ln / 2 + 11 + k * 14, 0, 4.2, 1.25))
            elif kind == "twister":
                zones.append(("J", c - ln / 2, c + ln / 2, 700 + i)); feats.append(["T", *at(c), q["h"], 2.8, float(ln)]); a, b = c - ln / 2 - 3, c + ln / 2 + 3
            elif kind == "logs":
                n = q.get("n", 3); gap = 0.62 if n > 5 else 8.0
                for k in range(n): feats.append(["K", *at(c + (k - (n - 1) / 2) * gap)[:2], round(at(c)[2] + (0 if n > 5 else (0.12, -0.16, 0.08)[k]), 3), q["h"], 2.6 if n > 5 else 7.0, 0.3 if n > 5 else round(q["h"] * 1.1, 2)])
                a, b = c - n * gap / 2 - 5, c + n * gap / 2 + 5
            elif kind == "creek": a, b = c - ln / 2 - 4, c + ln / 2 + 4
            else: a, b = c - ln / 2 - 7, c + ln / 2 + 7
            if q.get("truck"): self.props = [dict(k="truck", s=round(c + 9), d=6.2)]
            ob.append({"name": name, "kind": kind, "s0": round(a, 1), "s1": round(b, 1), "note": note, "real": False, "rating": rating})
        ob.append({"name": LONG[1], "kind": LONG[0], "s0": round(self.ba - 8.0, 1), "s1": round(self.bb + 8.0, 1), "note": LONG[3], "real": True, "rating": LONG[2]})
        return ob, feats, rocks, zones

    # One near tile: the road, its ditches and cleared strip, the river and the gullies. Returns the heights, the kinds of ground, the tread and the growth.
    def tile(self, X, Z, h, d, sd, sp, hcp, off):
        from bake import fbm, vnoise, smooth, DIRT, MUD, GRASS, BED
        shore = self.shore_at(X, Z)
        rd = np.abs(sd + off)                                  # from the middle of the road, which the wheel line weaves about
        n = fbm(X, Z, 7, 41, 3) - 0.5
        # the road is scraped a little below its banks, humped in the middle, with a ditch each side where the rain runs
        road = hcp - 0.03 * np.maximum(rd - 1, 0) + n * 0.16 + (vnoise(sp, sd * 0.3, 9, 5) - 0.5) * 0.12
        road = road - 0.5 * np.exp(-((rd - HALF - 1.5) / 0.9) ** 2)
        w = smooth(HALF + 13, HALF + 3.0, rd); lift = hcp + 0.25 + n * 0.5; land = h + (lift + np.clip(h - lift, -0.6, 0.6) - h) * smooth(HALF + 17, HALF + 6, rd)
        h = land + (road - land) * smooth(HALF + 4.2, HALF + 2.2, rd); del w
        cls = np.full(X.shape, DIRT, np.uint8)
        strip = HALF + 6 + 9 * vnoise(sp, np.sign(sd) * 50, 70, 8)               # how far the clearing goes before the trees
        cls[(rd > HALF + 1.2) & (rd < strip + 3 * n)] = GRASS
        wet = fbm(X, Z, 13, 77, 3) * 0.7 + vnoise(sp, sd * 0, 120, 78) * 0.3; cls[(rd < HALF + 0.8) & (wet > 0.6)] = MUD
        tread = smooth(HALF + 0.9, HALF - 0.4, rd)
        veg = smooth(strip - 2, strip + 2, rd) * 0.95 + 0.12 * smooth(HALF + 3, HALF + 5, rd) * (rd < strip)
        # the mud: a sunk stretch of road the rain never leaves
        for q in self.sets:
            m = smooth(q["c"] - q["half"] - 5, q["c"] - q["half"] + 5, sp) * smooth(q["c"] + q["half"] + 5, q["c"] + q["half"] - 5, sp)
            if (m > 0).any(): h = h - m * smooth(HALF + 2.4, HALF - 0.6, rd) * (q["deep"] + (fbm(X, Z, 4.5, q["seed"], 2) - 0.5) * 0.3)
        for c, q in zip(self.at, SPOTS):
            if q[1] not in ("bog", "ruts", "twister"): continue
            m = np.abs(sp - c) < q[5]["len"] / 2 + 2 + 3 * n; cls[m & (rd < HALF + 1.4)] = MUD
            if q[1] == "ruts": h = h + 0.14 * smooth(q[5]["len"] / 2 + 3, q[5]["len"] / 2 - 3, np.abs(sp - c)) * smooth(HALF + 2.5, HALF, rd)
            if q[1] == "logs" and q[5]["h"] > 0.3: h = h + (float(self.y[c]) - 0.02 - h) * smooth(15, 11, np.abs(sp - c)) * smooth(10.5, 8.6, rd)      # trunks lie straight: level ground from ditch to ditch
        # landings: packed earth to the water's edge, cut off square where the ferry lies against them
        a, b = self.fa, self.fb; land_ = (sp <= a + 4) & (sp > a - 70) | (sp >= b - 4) & (sp < b + 70)
        near = (sp > a - 90) & (sp < b + 90)
        if near.any():
            bank = self.wet(h, shore); y = self.level + DECK; slip = land_ & (rd < 9)
            h = np.where(near & ~slip, np.where(rd < 7.5, bank, np.where(shore > 0, bank, h)), h)
            quay = (np.minimum(np.abs(sp - a), np.abs(sp - b)) < 24) & slip
            h = np.where(quay, y + (h - y) * smooth(7, 9, rd), h)
            cls[slip & (rd < 6)] = DIRT
        over = (sp > a + 4) & (sp < b - 4) & (rd < 60)
        h = np.where(over, np.minimum(h, self.level - 3.2), h)
        wetm = shore > 0.5
        h = np.where(wetm & ~land_, np.minimum(h, self.wet(h, shore)), h); veg[(shore > -5) | over] = 0; cls[h < self.level + 0.05] = BED
        cls[(shore > -14) & (h >= self.level + 0.05) & (rd > HALF + 1)] = GRASS
        # the village's clearing: short grass and trodden earth round the houses, a few trees left standing
        if not hasattr(self, "yards"): self.yards = np.array([np.mean([self.loc(c) for c in q["p"]], 0) for q in self.T["houses"]])
        if np.hypot(self.yards[:, 0] - X.mean(), self.yards[:, 1] - Z.mean()).min() < 140:
            near_ = np.sqrt(((X[..., None] - self.yards[:, 0]) ** 2 + (Z[..., None] - self.yards[:, 1]) ** 2).min(-1)); yard = smooth(34, 20, near_ + 14 * n)
            veg = veg * (1 - yard) + 0.05 * yard * (near_ > 11) * (rd > HALF + 4); cls[(yard > 0.5) & (rd > HALF + 1) & (shore < -1)] = GRASS; cls[(near_ < 9 + 6 * n) & (rd > HALF + 1) & (shore < -1)] = DIRT
        # gullies under the bridges, and the creek beside the washed-out one: a stream running across the road
        for g in self.gullies + [dict(c=self.at[k], half=q[5]["len"] / 2 - 4, deep=q[5]["deep"], y=float(self.y[self.at[k]]), kind="ford", name=q[2]) for k, q in enumerate(SPOTS) if q[1] == "creek"]:
            if d.min() > 90 or sp.max() < g["c"] - 90 or sp.min() > g["c"] + 90: continue
            bend = 7 * np.sin(sd / 21 + g["c"]) * smooth(9, 30, np.abs(sd)); al = np.abs(sp - g["c"] - bend); wide = g["half"] * (1 - 0.45 * smooth(6, 34, np.abs(sd)))
            floor = g["y"] - g["deep"]
            if g["kind"] == "ford": cut = floor + (g["y"] - floor) * smooth(wide * 0.45, wide + 6, al) + n * 0.12
            else: cut = floor + np.maximum(al - wide + 1.7, 0) * 2.1 + n * 0.3
            reach = smooth(95, 60, np.abs(sd)) > 0.5
            h = np.where(reach & (al < wide + 9), np.minimum(h, cut), h)
            bed = reach & (al < wide) & (h < floor + 0.8); cls[bed] = BED; veg[reach & (al < wide + 2)] = 0
        return h, cls, tread, np.clip(veg, 0, 1)

    # Once the tiles are done: water in the gullies, puddles in the ruts, the crossings and the named places.
    def finish(self, px, pz, height_at):
        def at(s, d=0.0):
            i = int(np.clip(s, 1, len(px) - 2)); tx, tz = px[i + 1] - px[i - 1], pz[i + 1] - pz[i - 1]; l = math.hypot(tx, tz) or 1
            return float(px[i] - tz / l * d), float(pz[i] + tx / l * d), math.atan2(tz, tx)
        waters = []
        def pool(s, d, rx, rz, level, depth, **kw):
            x, z, r = at(s, d); waters.append({"x": round(x, 1), "z": round(z, 1), "rx": rx, "rz": rz, "rot": round(r, 3), "level": round(level, 2), "depth": round(depth, 2), **kw})
        for g in self.gullies: pool(g["c"], 0, round(g["half"] + 0.6, 1), 46.0, g["y"] - g["deep"] + 0.75, 0.75)
        k = next(i for i, q in enumerate(SPOTS) if q[1] == "creek"); g = SPOTS[k][5]; pool(self.at[k], 0, 6.4, 44.0, float(self.y[self.at[k]]) - g["deep"] + 0.5, 0.5)
        for s, d, rx, rz in self.puddles:
            r = next((q for q in SPOTS if q[1] == "ruts" and abs(q[0] * 1000 - s) < q[5]["len"]), None)
            hs = [height_at(*at(s + a, d + b)[:2]) for a in (-rx * 0.8, 0, rx * 0.8) for b in ((0,) if r else (-1, 0, 1))]
            pool(s, d, rx, rz, min(hs) - (r[5]["h"] + r[5]["r"] - 0.2 if r else 0) + 0.05, 0.12, mud=1)
        a, b = self.fa, self.fb; (ax, az, _), (bx, bz, _) = at(a + 2.2), at(b - 2.2)      # it lies a little over the edge of each landing
        cross = [{"k": "ferry", "s0": a + 2, "s1": b - 2, "a": [round(ax, 2), round(az, 2)], "b": [round(bx, 2), round(bz, 2)], "y": round(self.level + DECK, 2), "len": BOAT[0], "w": BOAT[1], "level": self.level}]
        for g in self.gullies:
            x, z, r = at(g["c"]); cross.append({"k": g["kind"], "x": round(x, 2), "z": round(z, 2), "rot": round(r, 4), "half": round(g["half"] + 1.6, 1), "y": round(g["y"] + 0.12, 2), "deep": g["deep"], "s": round(g["c"])})
        x, z, r = at(self.at[k]); cross.append({"k": "ruin", "x": round(x - 7.5 * -math.sin(r), 2), "z": round(z - 7.5 * math.cos(r), 2), "rot": round(r, 4), "half": g["len"] / 2 if "len" in g else 12, "y": round(float(self.y[self.at[k]]) + 0.1, 2), "deep": 1.5, "s": self.at[k]})
        vx, vz = self.loc(self.T["village"]); vs = int(np.argmin((px - vx) ** 2 + (pz - vz) ** 2))
        self.places = [{"name": "Igapó-Açu ferry", "s0": max(0, a - 60)}, {"name": "Igapó-Açu village", "s0": vs}]
        houses = []
        for q in self.T["houses"]:
            p = [self.loc(c) for c in q["p"]]; c = np.mean(p, 0); i = int(np.argmin((px - c[0]) ** 2 + (pz - c[1]) ** 2))
            if min(math.hypot(px[i] - x, pz[i] - z) for x, z in p) < HALF + 3 or float(self.shore_at(np.array([c[0]]), np.array([c[1]]))[0]) > -2: continue
            houses.append({"p": [[round(x, 1), round(z, 1)] for x, z in p], **({"name": q["name"]} if q.get("name") else {}), **({"k": q["kind"]} if q.get("kind") else {})})
        return waters, {"sea": self.level, "places": self.places, "jungle": {"half": HALF, "river": [[[round(float(x), 1), round(float(z), 1)] for x, z in r] for r in self.river], "houses": houses, "props": getattr(self, "props", [])}, "crossings": cross}


if __name__ == "__main__": main()
