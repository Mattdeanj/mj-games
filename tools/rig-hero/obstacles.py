"""Named obstacles: the hard spots of a trail, about one a mile, with easy driving between them.

Each obstacle is built from a few shapes the game drives over exactly as drawn (js/world.js `featAt`):
  ["L", x, z, ang, h, w, run, tilt, seed]   a ledge: a step of height h facing back down the trail, easing out over `run`
  ["S", x, z, ang, h, w, len, side]         an off-camber slab: h higher on one side
  ["H", x, z, ang, h, w, a]                 a hump across the trail, half-length a (a breakover test)
  ["N", x, z, ang, h, w, len]               a V-notch: low in the middle, the tyres ride its two walls, which bulge in turn
  ["T", x, z, ang, h, w, len]               a twister: humps that alternate left and right, a wheelbase apart (cross-axle)
and from boulders, which go in the trail's ordinary rock list. Mixed obstacles also lay water, mud, sand or snow.
Each obstacle carries a `rating` (1 to 5, from its own size) and, for the hardest rock ones, `bypass`: +1 or -1,
the side (+1 is the driver's right) left as plain ground to drive round it.

Where a trail has well-known obstacles their real names are used, in their real order (REAL below); the spot each
one sits at is chosen by the same rule as the invented ones, not surveyed. Every name in the game is unique:
`obstacle-names.json` remembers which trail holds which name.
"""
import json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = os.path.join(HERE, "obstacle-names.json")

# real obstacles, in the order the trail meets them: (name, kind). Sources: Red Rock 4-Wheelers trail pages
# (Hell's Revenge, Pritchett Canyon), El Dorado County's Rubicon Trail page, a Poison Spider trail guide;
# the others are from memory of the trails' usual descriptions.
REAL = {
    "t34": [("Hell's Gate", "notch"), ("The Escalator", "notch"), ("Tip-Over Challenge", "slab"), ("Rubble Trouble", "boulders")],
    "t36": [("The Brickyard", "ledges"), ("Chewy Hill", "slab"), ("Rocker Knocker", "ledges"), ("Axle Hill", "ledges"), ("The Rock Pile", "waterfall"), ("Yellow Hill", "waterfall")],
    "t8": [("Granite Bowl", "slab"), ("Walker Hill", "boulders"), ("Little Sluice", "boulders"), ("Granite Slab", "slab"), ("Big Sluice", "boulders"), ("Cadillac Hill", "ledges")],
    "t35": [("The Waterfall", "waterfall"), ("The Wedgie", "notch")],
    "t9": [("The Steps", "ledges")],
    "t10": [("French Creek", "creek"), ("Cleveland Rock", "waterfall")],
    "t5": [("Chicken Rock", "slab"), ("Thompson Hill", "boulders")],
    "t33": [("Kenny's Climb", "hump"), ("Frenchie's Fin", "hump")],
}
FIRST = ["Widowmaker", "Tailgate", "Knuckle", "Oil Pan", "Diff Buster", "Rattlesnake", "Coyote", "Bighorn", "Juniper", "Thunder", "Lunchbox",
         "Spotter's", "Pucker", "Broken Axle", "Devil's", "Mule", "Iron", "Broken Arrow", "Ghost", "Raven", "Hangman's", "Crooked", "Bent Rim",
         "Last Chance", "Tumbleweed", "Lizard", "Badger", "Cactus", "Dead Horse", "Miner's", "Prospector's", "Old Timer's", "Skid Plate",
         "Rocker Panel", "Tie Rod", "Driveshaft", "Full Droop", "Three Wheel", "Sidewall", "Lug Nut", "Low Range", "Slip Yoke", "Copper",
         "Sawtooth", "Bobcat", "Eagle", "Lone Pine", "Whiskey", "Dynamite", "Outlaw", "Stagecoach", "Wagon Wheel", "Powder Keg", "Jackrabbit",
         "Scorpion", "Vulture", "Black Widow", "Grizzly", "Elk", "Marmot", "Timberline", "Avalanche", "Moose", "Beaver", "Otter", "Catfish",
         "Gator", "Cypress", "Tin Cup", "Dutchman's", "Gambler's", "Blacksmith's", "Hard Luck", "Red Dog", "Slickhorn", "Buzzard", "Mustang",
         "Burro", "Mother Lode", "Fool's Gold", "Seven Mile", "Dry Gulch", "Hatchet", "Anvil", "Bear Paw", "Wolf", "Cougar", "Hornet", "Mad Dog"]
NOUN = {
    "ledges": ["Steps", "Staircase", "Stairs", "Ladder", "Terraces"], "waterfall": ["Falls", "Waterfall", "Drop", "Wall", "Headwall"],
    "boulders": ["Boulder Field", "Rock Pile", "Marbles", "Rubble", "Boneyard"], "notch": ["Notch", "Crack", "Wedge", "Slot", "Chute"],
    "slab": ["Slab", "Tilt", "Lean", "Sidehill", "Shelf"], "hump": ["Hump", "Whaleback", "Fin", "Dome", "Knob"],
    "squeeze": ["Squeeze", "Gate", "Narrows", "Pinch", "Gap"], "twister": ["Twister", "Cross-Up", "Tangle", "Frame Twister", "Teeter"], "creek": ["Crossing", "Ford", "Creek", "Pool"],
    "bog": ["Bog", "Mud Hole", "Pit", "Swamp"], "wash": ["Wash", "Sand Trap", "Dunes"], "drift": ["Drift", "Snowfield", "Cornice"],
}
BYPASSED = ()      # no built-in easier line (owner, 2026-12-23): the country is open, so drive round if you want round.
# After a bake, run `node tools/rig-hero/obstacles-site.mjs <trail>`: it sets each obstacle where the ground suits it and beds it in.
# Then `node tools/rig-hero/obstacles-grade.mjs <trail>`: it sizes each one to a grade it earns in a test drive, and that
# grade replaces the `rating` worked out from size below.
TERRAIN = {"creek": "W", "bog": "M", "wash": "S", "drift": "N"}


def _names(tid, kinds, real, rng):
    reg = json.load(open(NAMES)) if os.path.exists(NAMES) else {}
    reg = {k: v for k, v in reg.items() if not k.startswith(tid + ":")}
    for others in REAL.values():
        for n, _ in others: reg.setdefault("real:" + n, n)
    used = set(reg.values())
    out = []
    for k, kind in enumerate(kinds):
        name = real.get(k)
        while not name or (name in used and k not in real):
            # the first words least used so far, so the same one does not keep coming back
            count = {f: sum(1 for u in used if u.startswith(f + " ")) for f in FIRST}; low = min(count.values())
            pool = [f for f in FIRST if count[f] == low]
            name = "%s %s" % (pool[int(rng.integers(len(pool)))], NOUN[kind][int(rng.integers(len(NOUN[kind])))])
            if name in used: name = None
        used.add(name); reg["%s:%d" % (tid, k)] = name; out.append(name)
    json.dump(dict(sorted(reg.items())), open(NAMES, "w"), indent=0)
    return out


def plan(tid, L, diff, biome, share, px, pz, grade, hollow, rng, wanted=()):
    """Returns (obstacles, feats, rocks, zones): the named obstacles of one trail and what they are made of."""
    real_list = REAL.get(tid, [])
    n = int(np.clip(round(L / 1609.34 / 1.3), 3, 16)); n = max(n, len(real_list))
    # `wanted`: a trail that says itself what stands where (tracks.json "plan": name, kind, metres along)
    if wanted: n = len(wanted)
    lead = min(120.0, L * 0.06); slot = (L - 2 * lead) / n
    # which slots hold the real obstacles (spread evenly, in order)
    real_at = {int((j + 0.5) * n / len(real_list)): j for j in range(len(real_list))} if real_list else {}
    bid = biome["id"]; rocky = 1.5 if biome["slickrock"] else 1.0
    weights = {"ledges": 3, "waterfall": 2, "boulders": 3 / rocky, "notch": 2 * rocky, "slab": 2 * rocky, "hump": 2 * rocky, "squeeze": 2 / rocky, "twister": 3,
               "creek": 2.0 if share.get("W") else 0, "bog": 2.0 if share.get("M") else 0, "wash": 1.5 if share.get("S") else 0, "drift": 1.5 if share.get("N") else 0}
    kinds, prev = [], None
    for k in range(n):
        if wanted: kind = wanted[k]["kind"]
        elif k in real_at: kind = real_list[real_at[k]][1]
        else:
            ks = [x for x in weights if weights[x] > 0 and x != prev and kinds.count(x) < 1 + n // 5]
            p = np.array([weights[x] for x in ks], float); kind = ks[int(rng.choice(len(ks), p=p / p.sum()))]
        kinds.append(kind); prev = kind
    names = _names(tid, kinds, {k: q["name"] for k, q in enumerate(wanted)} if wanted else {k: real_list[j][0] for k, j in real_at.items()}, rng)

    k_h = (0.47 + 0.038 * diff) * float(os.environ.get("RH_OBS_SCALE", 1))      # how tall things are, by the trail's difficulty
    npts = len(px)
    def at(s, d=0.0):
        i = int(np.clip(s, 1, npts - 6)); tx, tz = px[i + 4] - px[i - 1], pz[i + 4] - pz[i - 1]; ln = math.hypot(tx, tz) or 1
        f = s - int(s) if 1 <= s < npts - 6 else 0
        x = px[i] + (px[i + 1] - px[i]) * f - tz / ln * d; z = pz[i] + (pz[i + 1] - pz[i]) * f + tx / ln * d
        return round(float(x), 1), round(float(z), 1), round(math.atan2(tz, tx), 3)
    U = lambda a, b: float(rng.uniform(a, b))
    def bend(c, half=24):
        """How far the trail strays from a straight line through c, m: the shapes are straight, so they want a straight bit."""
        i = int(np.clip(c, 1, npts - 6)); tx, tz = px[i + 4] - px[i - 1], pz[i + 4] - pz[i - 1]; ln = math.hypot(tx, tz) or 1
        j = np.arange(max(i - half, 0), min(i + half, npts - 1), 3)
        return float(np.abs((px[j] - px[i]) * -tz / ln + (pz[j] - pz[i]) * tx / ln).max())
    obstacles, feats, rocks, zones = [], [], [], []
    for k, kind in enumerate(kinds):
        lf, lr = [], []                                # this obstacle's shapes and rocks, placed once its line is known
        F = lambda t, s, *p: lf.append((t, s, list(p)))
        R = lambda s, d, r, h: lr.append((s, d, r, h))
        # the gentlest pitch near the slot's middle (the lowest level hollow for water and mud)
        lo, hi = lead + slot * (k + 0.2), lead + slot * (k + 0.8)
        if wanted: lo, hi = wanted[k]["s"] - wanted[k].get("play", 40), wanted[k]["s"] + wanted[k].get("play", 40) + 1
        cand = np.arange(int(lo), int(hi), 5 if wanted else 10)
        if kind in ("creek", "bog"): score = [grade[max(c - 15, 0):c + 15].max() * 400 + hollow[c] * 0.05 for c in cand]
        else: score = [max(grade[max(c - 25, 0):c + 25].max(), 0.04) + rng.uniform(0, 0.01) + 0.25 * bend(c) for c in cand]
        c = float(cand[int(np.argmin(score))])
        note = ""; s0, s1 = c - 15, c + 15
        if kind == "ledges":
            m = int(rng.integers(4, 8)); gap = U(4.6, 6.0); hs = []; sg = float(rng.choice([-1, 1]))
            for j in range(m):
                h = k_h * U(0.48, 0.74); hs.append(h)
                F("L", c + (j - (m - 1) / 2) * gap, round(h, 2), 3.2, round(U(3, 4.2), 1), round(sg * (-1) ** j * U(0.6, 1), 2), int(rng.integers(1000)))
            s0, s1 = c - m * gap / 2 - 4, c + m * gap / 2 + 6
            hard = max(hs) / 0.5 + 0.05 * (m - 4)
            note = "%d ledges in a row, the tallest %d cm. Each one is skewed, so the rig gets twisted on every step." % (m, round(max(hs) * 1.4 * 100))
        elif kind == "waterfall":
            h = k_h * U(0.78, 1.0); tilt = float(rng.choice([-1, 1]))
            F("T", c - 11, round(k_h * U(0.42, 0.58), 2), 3.2, 14.0)
            F("L", c, round(h, 2), 3.4, 6.0, tilt, int(rng.integers(1000)))
            F("L", c + 7.5, round(k_h * U(0.45, 0.6), 2), 3.2, 3.5, -tilt, int(rng.integers(1000)))
            for j in range(7): R(c - U(0.6, 2.6), U(-2.6, 2.6), U(0.3, 0.5), U(0.12, 0.24))
            s0, s1 = c - 19, c + 14
            hard = h * 1.4 / 0.62
            note = "Offset holes on the way in, then a ledge %d cm tall on its high side and a second step above it. The %s line is lower." % (round(h * 1.4 * 100), "left" if tilt > 0 else "right")
        elif kind == "boulders":
            ln = U(38, 58); m = int(ln / 1.9)
            for j in range(m):
                side = 1 if j % 2 else -1
                R(c - ln / 2 + (j + 0.5) * ln / m + U(-0.5, 0.5), side * U(0.5, 1.4), U(0.65, 1.15), k_h * U(0.4, 0.72))
            for j in range(int(ln * 0.8)): R(c + U(-ln / 2, ln / 2), float(rng.normal(0, 2.4)), U(0.2, 0.4), U(0.1, 0.22))
            s0, s1 = c - ln / 2 - 3, c + ln / 2 + 3
            hard = k_h * 1.0 + ln / 150
            note = "%d m of boulders in both wheel tracks. Pick which side climbs and keep a tyre on top." % round(ln)
        elif kind == "notch":
            ln = U(24, 36); h = k_h * U(1.0, 1.35); eh = k_h * U(0.5, 0.7)
            F("N", c, round(h, 2), 3.2, round(ln, 1))
            F("L", c + ln / 2 + 3.5, round(eh, 2), 3.2, 4.0, round(float(rng.choice([-1, 1])) * U(0.2, 0.4), 2), int(rng.integers(1000)))
            s0, s1 = c - ln / 2 - 3, c + ln / 2 + 10
            hard = h * 0.8 + eh * 0.5
            note = "A V-shaped notch %d m long whose walls bulge in turn and lift a wheel, with a %d cm ledge to climb out. Lock up and keep a tyre on each wall." % (round(ln), round(eh * 1.4 * 100))
        elif kind == "slab":
            ln = U(20, 30); h = k_h * U(1.2, 1.75); side = float(rng.choice([-1, 1]))
            F("S", c, round(h, 2), 3.0, round(ln, 1), side)
            F("T", c + ln / 2 + 10, round(k_h * U(0.6, 0.8), 2), 3.2, 20.0)
            F("L", c + ln / 2 + 22, round(k_h * U(0.5, 0.68), 2), 3.2, 4.0, -side, int(rng.integers(1000)))
            s0, s1 = c - ln / 2 - 3, c + ln / 2 + 28
            hard = h / 1.35 + 0.15
            note = "An off-camber slab that leans the rig hard to the %s for %d m, then offset holes that lift a wheel and a ledge to finish. Slow and steady." % ("left" if side > 0 else "right", round(ln))
        elif kind == "hump":
            m = int(rng.integers(3, 6)); gap = U(6.5, 8.5); hs = []
            for j in range(m):
                h = k_h * U(0.6, 0.88); hs.append(h)
                F("H", c + (j - (m - 1) / 2) * gap, round(h, 2), 3.2, round(U(2.0, 2.6), 1))
            s0, s1 = c - m * gap / 2 - 4, c + m * gap / 2 + 4
            hard = max(hs) / 0.6 + 0.04 * (m - 3)
            note = "%d rock humps up to %d cm tall. Long rigs can high-centre on the crest." % (m, round(max(hs) * 100))
        elif kind == "squeeze":
            for side in (-1, 1):
                r = U(1.3, 1.7); R(c + U(-0.6, 0.6), side * (1.45 + 1.25 * r), r, U(1.7, 2.4))
            F("L", c + 1.5, round(k_h * U(0.45, 0.62), 2), 1.9, 3.0, round(U(-1, 1), 2), int(rng.integers(1000)))
            F("T", c + 13, round(k_h * U(0.42, 0.58), 2), 3.2, 14.0)
            for j in range(10): R(c + U(-7, 7), float(rng.normal(0, 1.6)), U(0.2, 0.45), U(0.1, 0.25))
            s0, s1 = c - 9, c + 22
            hard = 0.9 * k_h + 0.3
            note = "Two big boulders with one rig's width between them, a step right in the gap, and offset holes straight after."
        elif kind == "twister":
            ln = U(28, 42); h = k_h * U(0.62, 0.86)
            F("T", c, round(h, 2), 3.2, round(ln, 1))
            for j in range(int(ln * 0.5)): R(c + U(-ln / 2, ln / 2), float(rng.normal(0, 2.2)), U(0.2, 0.4), U(0.1, 0.22))
            s0, s1 = c - ln / 2 - 3, c + ln / 2 + 3
            hard = h / 0.62 + ln / 200
            note = "%d m of offset humps and holes up to %d cm deep. Opposite wheels hang in the air: open diffs just spin." % (round(ln), round(h * 100))
        elif kind == "creek":
            zones.append(("W", c - 12, c + 12, int(rng.integers(1 << 30))))
            for j in range(9): R(c + U(-10, 10), U(-2.2, 2.2), U(0.4, 0.8), k_h * U(0.18, 0.34))
            s0, s1 = c - 16, c + 16
            hard = 0.6 * k_h + 0.1
            note = "A water crossing with boulders hidden under the surface. Ease in and keep moving."
        elif kind == "bog":
            zones.append(("M", c - 18, c + 18, int(rng.integers(1 << 30))))
            F("H", c + 21, round(k_h * U(0.35, 0.5), 2), 3.2, 2.4)
            s0, s1 = c - 20, c + 26
            hard = 0.6 * k_h + 0.2
            note = "A deep mud hole with a rock hump to climb on the way out, tyres still slick."
        elif kind == "wash":
            zones.append(("S", c - 30, c + 30, int(rng.integers(1 << 30))))
            for j in range(10): R(c + U(-26, 26), (1 if j % 2 else -1) * U(0.4, 1.6), U(0.5, 0.9), k_h * U(0.22, 0.4))
            s0, s1 = c - 32, c + 32
            hard = 0.5 * k_h + 0.15
            note = "Soft sand with boulders buried in it. Air down, and do not stop on the soft stuff."
        elif kind == "drift":
            zones.append(("N", c - 35, c + 35, int(rng.integers(1 << 30))))
            for j in (-1, 1): F("L", c + j * 12, round(k_h * U(0.25, 0.4), 2), 3.2, 3.5, round(U(-1, 1), 2), int(rng.integers(1000)))
            s0, s1 = c - 37, c + 37
            hard = 0.7 * k_h + 0.15
            note = "Snow over rock ledges. Little grip just where you need to climb."
        # how hard it is, 1 to 5, from its own size. The hardest rock obstacles get an easier line down one side,
        # as real trails do: the shapes narrow to the trail itself, and the ground beside them on that side is left plain.
        rating = int(np.clip(round(1 + (hard - 0.45) / 0.2), 1, 5))
        side = 0
        if rating >= 4 and kind in BYPASSED:
            side = 1 if np.random.default_rng([int(tid[1:]), k, 77]).random() < 0.5 else -1
        for t, s, p in lf:
            if side: p[1] = min(p[1], 1.4 if t == "S" else 2.7)      # the obstacle stays on the trail line; the easier line is beside it
            feats.append([t, *at(s, 0.0), *p])
        for s, d, r, h in lr:
            if side and d * side > 2.4 - r * 1.25: continue
            x, z, _ = at(s, d); rocks.append((x, z, r, h))
        o = {"name": names[k], "kind": kind, "s0": round(s0, 1), "s1": round(s1, 1), "note": wanted[k].get("note", "") + (note.replace("rock humps", "humps").replace("Snow over rock ledges.", "Loose snow over hard, wind-cut ledges.") if biome["id"] == "polar" else note) if wanted else note, "real": bool(wanted[k].get("real")) if wanted else k in real_at, "rating": rating}
        if wanted and wanted[k].get("aim"): o["aim"] = wanted[k]["aim"]
        if side: o["bypass"] = side
        obstacles.append(o)
    return obstacles, feats, rocks, zones
