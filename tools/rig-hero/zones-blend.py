"""Makes the sand, mud, snow and creek zones of the baked trails look like they belong where they are.

The bake lays each zone as a strip with straight sides and square ends along the trail (bake.py, "obstacle zones"),
and the named sand and water obstacles put their boulders in one row down the wheel tracks. This tool reworks the
baked tiles without the bake's source data (which does not live in the repo):

  - every sand and mud strip becomes a patch with rounded ends and sides that swell and pinch, each on its own;
  - the edge of the snow wanders: the surface is read back through a slow noise warp, so it gets bays and tongues;
  - a named creek the bake left dry (ground too steep to hold a pool) becomes a dry creek bed that crosses the trail:
    a meandering band of bed gravel cut a little into the ground, with boulders along it;
  - sand washes and creek pools get more boulders, half buried, away from the wheel tracks, so the row that matters
    to the driving stands in a field of them. None is within reach of a rig on the trail, so obstacle grades hold.

It changes surf-NN.png (class and plants), near-NN.png (only at a dry creek) and meta.json (rocks, notes), once:
a trail that has been through it is marked `zonesBlended` and skipped. Run from the repository root:

    python3 tools/rig-hero/zones-blend.py [trail ids]
"""
import json, math, os, sys
import numpy as np
from PIL import Image

GAME = os.path.join(os.path.dirname(__file__), "..", "..", "client", "games", "rig-hero", "data")
DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT = range(9)
# strips along the trail: class, half width m as baked, how long its rounded ends are m, wavelength of its bays m
STRIP = {"S": (SAND, 10.0, 15.0, 19.0), "M": (MUD, 5.0, 9.0, 11.0)}
# snow covers the whole hillside, so its edge is moved by a warp instead: how far out it is reworked, (metres moved, wavelength)
SNOW_REACH, SNOW_WARP = 90, ((22.0, 45.0), (8.0, 18.0), (3.0, 7.0))


def lattice(ix, iz, seed):
    h = (ix.astype(np.int64) * 374761393 + iz.astype(np.int64) * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF) / 32767.5 - 1.0


def noise(x, z, wave, seed):
    """Smooth noise in -1..1 that repeats nowhere near and is the same on every tile."""
    x = np.asarray(x, float) / wave; z = np.asarray(z, float) / wave
    ix, iz = np.floor(x), np.floor(z); fx, fz = x - ix, z - iz
    fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz)
    a, b = lattice(ix, iz, seed), lattice(ix + 1, iz, seed)
    c, d = lattice(ix, iz + 1, seed), lattice(ix + 1, iz + 1, seed)
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Trail:
    def __init__(self, tid):
        self.tid = tid; self.dir = os.path.join(GAME, tid)
        self.meta = json.load(open(os.path.join(self.dir, "meta.json"), encoding="utf-8"))
        m = self.meta; self.N = m["near"]["size"]; self.n = m["near"]["n"]; self.q = m["near"]["q"]
        self.P = np.array(m["path"], float) / 10; self.step = m["pathStep"]
        self.surf, self.high, self.where, self.dirtyS, self.dirtyH = [], {}, {}, set(), set()
        for pi, p in enumerate(m["near"]["packs"]):
            self.surf.append(np.array(Image.open(os.path.join(self.dir, p["s"])).convert("RGB")))
            for k, t in enumerate(p["tiles"]):
                r, c = divmod(k, p["cols"]); self.where[(t[0], t[1])] = (pi, r * self.n, c * self.n, t[2])
        self.before = [s.copy() for s in self.surf]
        self.seed = int(tid[1:]) * 7919

    def heights(self, pi):
        if pi not in self.high:
            self.high[pi] = np.array(Image.open(os.path.join(self.dir, self.meta["near"]["packs"][pi]["h"]))).astype(np.uint16)
        return self.high[pi]

    def at(self, s, d=0.0):
        """A point s metres along the trail and d metres to its side, with the trail's direction there."""
        i = int(np.clip(s / self.step, 1, len(self.P) - 2)); t = self.P[i + 1] - self.P[i - 1]; t = t / (np.hypot(*t) or 1)
        return self.P[i, 0] - t[1] * d, self.P[i, 1] + t[0] * d, t

    def tiles(self, pts, reach):
        lo = np.floor((pts.min(0) - reach) / self.N).astype(int); hi = np.floor((pts.max(0) + reach) / self.N).astype(int)
        for tx in range(lo[0], hi[0] + 1):
            for tz in range(lo[1], hi[1] + 1):
                if (tx, tz) not in self.where: continue
                cx, cz = (tx + 0.5) * self.N, (tz + 0.5) * self.N
                if np.hypot(pts[:, 0] - cx, pts[:, 1] - cz).min() < reach + self.N * 0.71: yield tx, tz

    def grid(self, tx, tz):
        g = np.arange(self.n, dtype=float)
        return np.meshgrid(tx * self.N + g, tz * self.N + g)

    def sample(self, xs, zs):
        """Class and plants as baked, at the nearest cell to each point (-1 where there is no tile)."""
        xi, zi = np.rint(xs).astype(int), np.rint(zs).astype(int)
        tx, tz = xi // self.N, zi // self.N
        cls = np.full(xi.shape, -1, int); veg = np.zeros(xi.shape, int)
        for key in set(zip(tx.ravel().tolist(), tz.ravel().tolist())):
            if key not in self.where: continue
            pi, r0, c0, _ = self.where[key]; m = (tx == key[0]) & (tz == key[1])
            px_ = self.before[pi][r0 + zi[m] - key[1] * self.N, c0 + xi[m] - key[0] * self.N]
            cls[m] = px_[:, 0]; veg[m] = px_[:, 2]
        return cls, veg

    def along(self, X, Z, i0, pts):
        """Trail coordinates round a stretch of path: metres along, metres off to the side (signed), and the direction."""
        k = np.arange(i0, i0 + len(pts))
        tan = self.P[np.minimum(k + 1, len(self.P) - 1)] - self.P[np.maximum(k - 1, 0)]
        tan = tan / np.maximum(np.hypot(tan[:, 0], tan[:, 1]), 1e-6)[:, None]
        d2 = np.full(X.shape, 1e18); at = np.zeros(X.shape, int)
        for j, p in enumerate(pts):
            e = (X - p[0]) ** 2 + (Z - p[1]) ** 2; m = e < d2; d2[m] = e[m]; at[m] = j
        dx, dz, tx, tz = X - pts[at, 0], Z - pts[at, 1], tan[at, 0], tan[at, 1]
        return (i0 + at) * self.step + dx * tx + dz * tz, np.sqrt(d2) * np.where(dx * -tz + dz * tx < 0, -1, 1), tx, tz

    def stretch(self, z, pad):
        i0, i1 = int(max(0, (z["s0"] - pad) / self.step)), int(min(len(self.P) - 1, (z["s1"] + pad) / self.step))
        return i0, self.P[i0:i1 + 1]

    def put(self, key, ch, cls, veg):
        pi, r0, c0, _ = self.where[key]; out = self.surf[pi][r0:r0 + self.n, c0:c0 + self.n]
        ch = ch & (cls >= 0) & (cls != out[:, :, 0]) & (cls != ASPHALT) & (out[:, :, 0] != ASPHALT)
        if ch.any(): out[:, :, 0][ch] = cls[ch]; out[:, :, 2][ch] = veg[ch]; self.dirtyS.add(pi)

    def reshape_strip(self, zi, z):
        """Sand and mud: a patch with rounded ends whose two sides swell and pinch on their own."""
        klass, wide, end, wave = STRIP[z["kind"]]; sd = self.seed + zi * 31
        i0, pts = self.stretch(z, 14); end = min(end, (z["s1"] - z["s0"]) * 0.45)
        for tx, tz in self.tiles(pts, wide * 2 + 8):
            X, Z = self.grid(tx, tz); s, off, dx, dz = self.along(X, Z, i0, pts); d = np.abs(off); side = np.sign(off + 1e-9)
            lane = np.where(side > 0, 0.0, 977.0)
            jag = noise(X, Z, 4.5, sd + 5)
            e = np.minimum(s - z["s0"], z["s1"] - s) + 3 + 3.5 * noise(s * 0 + off, lane, 6.0, sd + 6) + 1.2 * jag
            t = np.clip(e / end, 0, 1); half = wide * np.sqrt(t * (2 - t)) * (1.0 + 0.6 * noise(s, lane, wave, sd + 7) + 0.4 * noise(s, lane, wave * 0.4, sd + 8)) + jag * wide * 0.16
            inside = (e > 0) & (d < half)
            baked = (s > z["s0"] - 3) & (s < z["s1"] + 3) & (d < wide + 2)
            _, veg = self.sample(X, Z)
            self.put((tx, tz), inside, np.full(X.shape, klass), veg * 0)
            # what the strip gives up goes back to the ground beside it, or on the trail to the trail before or after it
            out = wide + 3.5 + 1.5 * jag - d
            bx, bz = X - dz * side * out, Z + dx * side * out
            back = np.where(s - z["s0"] < z["s1"] - s, z["s0"] - 5 - s, z["s1"] + 5 - s)
            on = d < 3.2; bx = np.where(on, X + dx * back, bx); bz = np.where(on, Z + dz * back, bz)
            cls, veg = self.sample(bx, bz); pi, r0, c0, _ = self.where[(tx, tz)]
            now = self.surf[pi][r0:r0 + self.n, c0:c0 + self.n, 0]
            self.put((tx, tz), baked & ~inside & (now == klass), cls, veg)

    def warp_snow(self, z):
        sd = self.seed + 77; _, pts = self.stretch(z, 28)          # one warp for the whole trail: neighbouring snowfields agree
        for tx, tz in self.tiles(pts, SNOW_REACH):
            X, Z = self.grid(tx, tz); near = np.zeros(X.shape, bool)
            for p in pts: near |= (X - p[0]) ** 2 + (Z - p[1]) ** 2 < SNOW_REACH ** 2
            wx = sum(a * noise(X, Z, w, sd + 1 + 2 * j) for j, (a, w) in enumerate(SNOW_WARP))
            wz = sum(a * noise(X, Z, w, sd + 2 + 2 * j) for j, (a, w) in enumerate(SNOW_WARP))
            cls, veg = self.sample(X + wx, Z + wz); old, _ = self.sample(X, Z)
            self.put((tx, tz), near & ((old == SNOW) | (cls == SNOW)), cls, veg)

    def dry_creek(self, k, o):
        """A creek bed across the trail at a creek obstacle that holds no water."""
        c = (o["s0"] + o["s1"]) / 2; x0, z0, t = self.at(c); sd = self.seed + 5000 + k * 17
        nx, nz = -t[1], t[0]                                      # across the trail
        pts = np.array([[x0 + nx * u, z0 + nz * u] for u in range(-48, 49, 4)])
        def band(X, Z):
            u = (X - x0) * nx + (Z - z0) * nz; v = (X - x0) * t[0] + (Z - z0) * t[1]
            mid = 5.0 * noise(u, 0 * u, 21.0, sd) * smooth(0, 9, np.abs(u)) + 1.4 * noise(u, 0 * u, 6.0, sd + 1)
            half = (3.0 + 1.1 * noise(u, 0 * u, 11.0, sd + 2) + 0.5 * noise(X, Z, 3.0, sd + 3)) * smooth(46, 34, np.abs(u))
            return u, np.abs(v - mid) / np.maximum(half, 0.01), half
        for tx, tz in self.tiles(pts, 14):
            X, Z = self.grid(tx, tz); u, r, half = band(X, Z)
            inside = (r < 1) & (half > 0.3)
            if not (r < 1.8).any(): continue
            pi, r0, c0, base = self.where[(tx, tz)]
            out = self.surf[pi][r0:r0 + self.n, c0:c0 + self.n]
            out[:, :, 0][inside & (out[:, :, 0] != ASPHALT)] = BED; out[:, :, 2][r < 1.25] = 0; self.dirtyS.add(pi)
            H = self.heights(pi); h = H[r0:r0 + self.n, c0:c0 + self.n]
            cut = 0.26 * smooth(1.8, 0.5, r) * smooth(0.2, 1.2, half)            # banks ease down to a flat bed
            h[:] = np.clip(np.rint(h.astype(float) - cut / self.q), 0, 65535).astype(np.uint16); self.dirtyH.add(pi)
        rng = np.random.default_rng(sd); rocks = []
        for j in range(22):
            u = float(rng.uniform(-40, 40))
            if abs(u) < 4.6: continue                               # the trail itself keeps the obstacle's own boulders
            _, _, half = band(np.array([x0 + nx * u]), np.array([z0 + nz * u]))
            mid = 5.0 * noise(np.array([u]), np.array([0.0]), 21.0, sd)[0] * smooth(0, 9, abs(u)) + 1.4 * noise(np.array([u]), np.array([0.0]), 6.0, sd + 1)[0]
            v = mid + float(rng.uniform(-1, 1)) * (float(half[0]) + 0.8); rad = float(rng.uniform(0.3, 1.0))
            rocks.append((x0 + nx * u + t[0] * v, z0 + nz * u + t[1] * v, rad, rad * float(rng.uniform(0.45, 0.8))))
        o["note"] = o["note"].replace("A water crossing with boulders hidden under the surface. Ease in and keep moving.",
                                      "A dry creek bed that cuts across the trail, full of boulders. Ease in and pick the low ones.")
        o["dry"] = True
        return rocks

    def scatter(self, k, o):
        """Half-buried boulders beside a sand wash or round a creek pool, clear of any rig on the trail."""
        rng = np.random.default_rng(self.seed + 9000 + k * 13); rocks = []
        wash = o["kind"] == "wash"; ln = o["s1"] - o["s0"]
        for j in range(int(ln * 0.42) if wash else 12):
            rad = float(rng.uniform(0.3, 0.75)) if rng.random() < 0.75 else float(rng.uniform(0.8, 1.3))
            d = float(rng.choice([-1, 1])) * (4.0 + rad * 1.3 + abs(float(rng.normal(0, 3.6 if wash else 5.5))))
            if abs(d) > (15 if wash else 22): continue
            s = float(rng.uniform(o["s0"] - 6, o["s1"] + 6))
            x, z, _ = self.at(s, d)
            rocks.append((x, z, rad, rad * float(rng.uniform(0.35, 0.7))))
        return rocks

    def run(self):
        m = self.meta
        if m.get("zonesBlended"): print(self.tid, "already blended, skipped"); return
        nz = 0
        for zi, z in enumerate(m.get("zones", [])):
            if z["kind"] in STRIP: self.reshape_strip(zi, z); nz += 1
            elif z["kind"] == "N": self.warp_snow(z); nz += 1
        self.before = [s.copy() for s in self.surf]
        rocks = []; dry = 0
        for k, o in enumerate(m["obstacles"]):
            if o["kind"] == "creek":
                x, z, _ = self.at((o["s0"] + o["s1"]) / 2)
                if any(math.hypot(w["x"] - x, w["z"] - z) < 20 for w in m.get("water") or []): rocks += self.scatter(k, o)
                else: rocks += self.dry_creek(k, o); dry += 1
            elif o["kind"] == "wash": rocks += self.scatter(k, o)
        m["rocks"] += [[round(r[0] * 10), round(r[1] * 10), round(r[2] * 100), round(r[3] * 100)] for r in rocks]
        m["zonesBlended"] = 1
        for pi in sorted(self.dirtyS):
            Image.fromarray(self.surf[pi]).save(os.path.join(self.dir, m["near"]["packs"][pi]["s"]), compress_level=9)
        for pi in sorted(self.dirtyH):
            Image.fromarray(self.high[pi]).save(os.path.join(self.dir, m["near"]["packs"][pi]["h"]), compress_level=9)
        json.dump(m, open(os.path.join(self.dir, "meta.json"), "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
        print("%s: %d zones reshaped, %d surface packs, %d dry creek beds, %d boulders added" % (self.tid, nz, len(self.dirtyS), dry, len(rocks)))


if __name__ == "__main__":
    ids = sys.argv[1:] or sorted((d for d in os.listdir(GAME) if d[0] == "t" and d[1:].isdigit()), key=lambda d: int(d[1:]))
    for tid in ids: Trail(tid).run()
