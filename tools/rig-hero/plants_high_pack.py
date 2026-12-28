"""Step 3 of plants-high.py: the sheet of pictures, and every plant put together from cards and its own trunk."""
import json, os, pickle, struct
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

CELLS, SIZE = 4, 1024
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../client/games/rig-hero")
UP = np.array([0.0, 1.0, 0.0])
MEAN = 0.3           # every picture is brought to this brightness (linear); the plant's own colour is on its corners
BARKS = ["bark_brown_02", "pine_bark", "bark_platanus"]

linear = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - 0.055)
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def sheet(work, out):
    """the 16 pictures side by side, colour under the see-through parts carried out from the nearest leaf"""
    n = CELLS * SIZE; cut = []; col = np.zeros((n, n, 4), np.uint8); nor = np.zeros((n, n, 3), np.uint8); means = {}
    for k in range(CELLS * CELLS):
        c = np.asarray(Image.open(f"{work}/{k}-c.png").convert("RGBA")).astype(np.float32) / 255; m = np.asarray(Image.open(f"{work}/{k}-n.png").convert("RGBA")).astype(np.float32) / 255
        a = c[..., 3]; solid = a > 0.5; near = distance_transform_edt(~solid, return_distances=False, return_indices=True)
        rgb = linear(c[..., :3]); mean = rgb[solid].mean(0); means[k] = mean.tolist()
        rgb = np.clip(rgb / mean * MEAN, 0, 1)[near[0], near[1]]; face = m[..., :3][near[0], near[1]]
        cut.append(outline(a)); y, x = (k // CELLS) * SIZE, (k % CELLS) * SIZE
        a[:3] = a[-3:] = 0; a[:, :3] = a[:, -3:] = 0      # nothing leaks into the next picture
        col[y:y + SIZE, x:x + SIZE, :3] = srgb(rgb) * 255 + 0.5; col[y:y + SIZE, x:x + SIZE, 3] = a * 255; nor[y:y + SIZE, x:x + SIZE] = face * 255
    Image.fromarray(col).save(f"{out}/leaves.webp", quality=80, method=6, exact=True, alpha_quality=80)
    Image.fromarray(nor).resize((n // 2, n // 2), Image.LANCZOS).save(f"{out}/leaves-n.webp", quality=80, method=6)
    return means, cut


def outline(a):
    """a picture shrunk to half, a quarter... averages thin leaves away. For each size: the see-through limit that keeps as much of it"""
    full = (a > 0.5).mean(); out = [0.5]
    for _ in range(7):
        a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4; out.append(round(float(np.clip(np.quantile(a, 1 - full), 0.12, 0.5)), 3))
    return out


def barks(models, out):
    means = []
    for i, name in enumerate(BARKS):
        c = np.asarray(Image.open(f"{models}/bark/textures/{name}_diff.jpg").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255
        lin = linear(c); mean = lin.mean((0, 1)); means.append(mean.tolist())
        grey = lin.mean(2, keepdims=True) / lin.mean(); own = lin / mean      # half its own colours, half just light and dark
        Image.fromarray((srgb(np.clip((grey * 0.5 + own * 0.5) * MEAN, 0, 1)) * 255).astype(np.uint8)).save(f"{out}/bark-{i}.webp", quality=82, method=6)
        Image.open(f"{models}/bark/textures/{name}_nor_gl.jpg").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS).save(f"{out}/bark-n-{i}.webp", quality=82, method=6)
    return means


class Build:
    """a plant being put together"""
    def __init__(self): self.p, self.n, self.c, self.u, self.f, self.i, self.o = [], [], [], [], [], [], 0

    def put(self, p, n, c, u, f, i):
        n = np.where(np.linalg.norm(n, axis=1, keepdims=True) < 1e-7, UP, n); self.p.append(p); self.n.append(unit(n)); self.c.append(np.broadcast_to(c, p.shape)); self.u.append(u); self.f.append(np.broadcast_to(f, len(p))); self.i.append(np.asarray(i) + self.o); self.o += len(p)

    def wood(self, parts, tris, layer, color, keep=1.0):
        import fast_simplification as fs
        total = sum(len(q["i"]) for q in parts)
        for q in parts:
            _, w = np.unique(np.round(q["p"] * 5000).astype(np.int64), axis=0, return_index=True, return_inverse=True)[1:]; w = w.ravel()
            first = np.zeros(w.max() + 1, int); first[w[::-1]] = np.arange(len(w))[::-1]; P, I = q["p"][first].astype(np.float32), w[q["i"]]
            I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; want = max(12, tris * len(I) / total)
            if want < len(I): P, I = fs.simplify(P, I.astype(np.int32), 1 - want / len(I)); I = I.astype(int)
            f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros_like(P); [np.add.at(N, I[:, k], f) for k in range(3)]
            self.put(P, N, np.array(color), np.tile([-2.0 - layer, 0.0], (len(P), 1)), 0.0, I)

    def card(self, base, B, wide, long, cell, color, shade, normal, seg=(1, 3), bow=(0, 0, 0), fold=0.0, flip=False, root=0.5, low=0.0):
        """base: where the picture's foot is; B: across, along, face. `shade`: points -> how light it is there; `normal`: points -> which way it is lit from"""
        nx, ny = seg; s, t = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1)); s, t = s.ravel(), t.ravel()
        x = (s - root) * wide; bend = np.interp(t, [0, 0.25, 0.5, 0.75, 1], [0, *bow, 0]); z = bend - np.abs(s - 0.5) * 2 * fold * wide
        p = base + np.outer(x, B[0]) + np.outer(t * long, B[1]) + np.outer(z, B[2])
        i = [[a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1] for y in range(ny) for a in range(y * (nx + 1), y * (nx + 1) + nx)]
        u = ((1 - s if flip else s) * 0.992 + 0.004 + cell % CELLS) / CELLS; v = ((1 - (low + (1 - low) * t)) * 0.992 + 0.004 + cell // CELLS) / CELLS
        n = normal(p) * 1.0 + B[2] * 0.55 * np.sign(B[2] @ normal(p.mean(0)[None])[0] or 1)
        self.put(p, n, np.outer(shade(p, t), color), np.stack([u, v], 1), t, np.array(i).reshape(-1, 3))

    def done(self):
        return dict(p=np.concatenate(self.p), n=np.concatenate(self.n), c=np.concatenate(self.c), u=np.concatenate(self.u), f=np.concatenate(self.f), i=np.concatenate(self.i))


def turn(B, a):
    """the card rolled about its own length"""
    return np.stack([B[0] * np.cos(a) + B[2] * np.sin(a), B[1], B[2] * np.cos(a) - B[0] * np.sin(a)])


def crown_shape(pts):
    """for a crown: how far out a place is (0 at the stem, 1 at the edge), and the way out of it"""
    y0, y1 = np.percentile(pts[:, 1], [1, 99]); mid = np.array([np.median(pts[:, 0]), 0, np.median(pts[:, 2])]); r = np.hypot(*(pts - mid)[:, [0, 2]].T)
    ys = np.linspace(y0, y1, 9); edge = np.array([np.percentile(r[np.abs(pts[:, 1] - y) < (y1 - y0) / 6], 92) if (np.abs(pts[:, 1] - y) < (y1 - y0) / 6).any() else 0.3 for y in ys])
    def far(p): return np.clip(np.hypot(*(p - mid)[:, [0, 2]].T) / np.maximum(0.15, np.interp(p[:, 1], ys, edge)), 0, 1.2)
    return y0, y1, mid, far


def conifer(t, cells, green, bark, layer, near, seed, spread=1.0):
    R = np.random.default_rng(seed); b = Build(); cards = t["cards"]
    tips = np.array([c[0] + c[1][1] * c[2] for c in cards]); y0, y1, mid, far = crown_shape(tips)
    def normal(p): d = (p - mid) * [1, 0, 1]; return unit(unit(d) * 0.75 + UP * 0.6)
    def shade(p, s): return (0.34 + 0.72 * np.clip(far(p), 0, 1) ** 1.3) * (0.86 + 0.2 * (p[:, 1] - y0) / (y1 - y0))
    b.wood(t["wood"][:1] if not near else t["wood"], 900 if near else 24, layer, bark)
    wider = 1.5 * max(1, len(cards) * 0.55 / 64) ** 0.4
    order = np.arange(len(cards)) if near else np.argsort(R.random(len(cards)))[:64]
    for k in order:
        base, B, L, W, T, bow = cards[k]; tint = green * (0.86 + R.random() * 0.28) * [1 + (R.random() - 0.5) * 0.14, 1, 1]; cell = cells[R.integers(len(cells))]; flip = R.random() < 0.5
        if near:
            B2 = turn(B, (R.random() - 0.5) * 0.9); w = max(W * 2.3, L * 0.62) * spread
            b.card(base, B2, w, L * 1.06, cell, tint, shade, normal, (2, 2), bow, 0.09, flip)
            b.card(base, turn(B2, 1.45), w * 0.62, L * 1.0, cells[R.integers(len(cells))], tint * 0.94, shade, normal, (1, 1), (0, 0, 0), 0, not flip)
        else:
            w = max(W * 2.6, L * 0.8) * spread * wider
            b.card(base - B[1] * L * 0.1, turn(B, (R.random() - 0.5) * 2.4), w, L * 1.35, cell, tint, shade, normal, (1, 1), (0, 0, 0), 0, flip)
    return b.done()


def crowned(t, cells, green, bark, layer, near, seed, size=1.5, cards=2, wood=1200):
    R = np.random.default_rng(seed); b = Build(); clumps = t["clumps"]; mids = np.array([c[0] for c in clumps]); y0, y1, mid, far = crown_shape(mids)
    heart = np.array([mid[0], y0 + (y1 - y0) * 0.35, mid[2]])
    def normal(p): return unit(unit(p - heart) + UP * 0.35)
    span = np.array([np.ptp(mids[:, 0]) / 2, (y1 - y0) * 0.62, np.ptp(mids[:, 2]) / 2]).clip(0.2)
    def shade(p, s): return 0.36 + 0.74 * np.clip(np.linalg.norm((p - heart) / span, axis=1), 0, 1) ** 1.6 * (0.72 + 0.28 * np.clip((p[:, 1] - y0) / (y1 - y0), 0, 1))
    b.wood(t["wood"] if near else t["wood"][:1], wood if near else 36, layer, bark)
    pick = np.arange(len(clumps)) if near else np.argsort(R.random(len(clumps)))[:max(16, min(70, len(clumps) // 2))]
    for k in pick:
        m, B, half, n = clumps[k]; tint = green * (0.84 + R.random() * 0.32) * [1 + (R.random() - 0.5) * 0.16, 1, 1]
        s = max(half[0], half[1]) * 2 * size * (1 if near else max(1.55, 1.25 * (len(clumps) / 70) ** 0.5))
        for j in range(cards if near else 1):
            a = R.random() * 6.283 if j == 0 else 0; A = np.stack([B[0] * np.cos(a) + B[1] * np.sin(a), B[1] * np.cos(a) - B[0] * np.sin(a), B[2]])
            if j: A = turn(np.stack([B[0], B[1], B[2]]), 1.35 + R.random() * 0.5)
            A = turn(A, (R.random() - 0.5) * 0.7); q = m + A[2] * (R.random() - 0.4) * half[2]
            b.card(q - A[1] * s / 2, A, s, s, cells[R.integers(len(cells))], tint, shade, normal, (2, 2) if near and not j else (1, 1), (s * 0.1, s * 0.14, s * 0.1) if near and not j else (0, 0, 0), 0.1 if near and not j else 0, R.random() < 0.5)
    return b.done()


def aspen(near, seed, high=7.3):
    """a white pole, thin limbs that rise, and a light crown of round leaves"""
    R = np.random.default_rng(seed); b = Build(); lean = (R.random(2) - 0.5) * 0.5; white = np.array([0.74, 0.72, 0.64]); gold = np.array([0.62, 0.36, 0.035])
    line = lambda y: np.stack([lean[0] * (y / high) ** 2, y, lean[1] * (y / high) ** 2], -1)
    def pole(a, c, r0, r1, sides, rings):
        t = np.linspace(0, 1, rings + 1); pts = a[None] * (1 - t)[:, None] + c[None] * t[:, None] if np.ndim(a) else line(t * high); d = unit(pts[-1] - pts[0]); s = unit(np.cross(d, [0.3, 0.1, 1])); u = np.cross(s, d); q = np.arange(sides) * 2 * np.pi / sides
        ring = np.cos(q)[:, None] * s + np.sin(q)[:, None] * u; r = (r0 + (r1 - r0) * t)[:, None, None]; p = (pts[:, None] + ring * r).reshape(-1, 3); i = [[k * sides + j, (k + 1) * sides + j, (k + 1) * sides + (j + 1) % sides, k * sides + j, (k + 1) * sides + (j + 1) % sides, k * sides + (j + 1) % sides] for k in range(rings) for j in range(sides)]
        b.put(p, np.tile(ring, (rings + 1, 1)), white, np.tile([-2.0, 0.0], (len(p), 1)), 0.0, np.array(i).reshape(-1, 3))
    pole(0, 0, 0.11, 0.02, 9 if near else 4, 6 if near else 1)
    n = 135 if near else 44; mid = line(np.array(high * 0.7)); span = np.array([1.15, high * 0.32, 1.15])
    def normal(p): return unit(unit((p - mid) / span) + UP * 0.35)
    def shade(p, s): return 0.4 + 0.7 * np.clip(np.linalg.norm((p - mid) / span, axis=1), 0, 1) ** 1.5
    for k in range(n):
        d = unit(R.normal(size=3)); m = mid + d * span * R.random() ** 0.36; y = np.clip(m[1] - 0.5, high * 0.3, high * 0.95); face = unit(d + UP * 0.2); up = unit(UP + d * 0.3 - face * ((UP + d * 0.3) @ face)); B = np.stack([np.cross(up, face), up, face])
        if near and k % 5 == 0: pole(line(np.array(y)), m, 0.022, 0.006, 3, 1)
        s = (0.42 + R.random() * 0.32) * (1 if near else 1.9); tint = gold * (0.8 + R.random() * 0.4) * [0.75 + R.random() * 0.45, 1, 1]
        for j in range(2 if near else 1):
            A = turn(B, j * 1.4 + (R.random() - 0.5)); a = R.random() * 6.283; A = np.stack([A[0] * np.cos(a) + A[1] * np.sin(a), A[1] * np.cos(a) - A[0] * np.sin(a), A[2]])
            b.card(m - A[1] * s / 2, A, s, s, 15, tint, shade, normal, (2, 2) if near and not j else (1, 1), (s * 0.1, s * 0.14, s * 0.1) if near and not j else (0, 0, 0), 0.08 if near and not j else 0, R.random() < 0.5)
    return b.done()


def tuft(cells, green, near, seed, high, wide, n, lean=0.35, seg=2, aspect=1.0, dark=0.5, spread=0.25):
    """a small plant that stands on the ground: its picture a few times over, turned round the middle and leaning out"""
    R = np.random.default_rng(seed); b = Build()
    def normal(p): return unit(p * [1, 0, 1] * 0.8 / max(wide, 0.1) + UP)
    def shade(p, s): return dark + (1.1 - dark) * np.minimum(1, s * 1.3)
    for k in range(n if near else max(2, n // 2)):
        a = k * 2.4 + R.random() * 0.7; o = np.array([np.cos(a), 0, np.sin(a)]); d = unit(UP + o * lean * (0.3 + R.random())); side = unit(np.cross(d, o)); f = np.cross(side, d)
        h = high * (0.75 + R.random() * 0.45); w = wide * (0.8 + R.random() * 0.4); tint = green * (0.85 + R.random() * 0.3)
        b.card(o * spread * wide * R.random() - UP * 0.02, np.stack([side, d, f]), w, h, cells[k % len(cells)], tint, shade, normal, (1, seg if near else 1), (h * -0.05, h * -0.05, 0) if near else (0, 0, 0), 0, R.random() < 0.5)
    return b.done()


def fern(cells, near, seed, n=13, long=0.72):
    """fronds that rise out of one place and arch over"""
    R = np.random.default_rng(seed); b = Build(); green = np.array([3.9, 1.8, 1.1])
    for k in range(n):
        a = k * 2.4 + R.random() * 0.5; f = (k + 1) / n; L = long * (0.75 + R.random() * 0.4); rise = 1.25 - 0.95 * f + R.random() * 0.15; o = np.array([np.cos(a), 0, np.sin(a)])
        d = unit(o + UP * rise * 0.55); side = unit(np.cross(d, UP)); face = np.cross(side, d); face = face * np.sign(face[1] or 1)
        b.card(o * 0.02, np.stack([side, d, face]), L * 0.3, L, cells[0], green * (0.8 + R.random() * 0.35), lambda p, s: 0.55 + 0.5 * s, lambda p: unit(np.tile(o * 0.4 + UP, (len(p), 1))), (2, 4), (L * 0.13, L * 0.17, L * 0.12), 0.06, R.random() < 0.5)
        b.p[-1][:, 1] -= np.linspace(0, 1, 5).repeat(3) ** 2 * L * 0.3      # its tip hangs
    return b.done()


def mirrored(g):
    g = dict(g); g["p"] = g["p"] * [-1, 1, 1]; g["n"] = g["n"] * [-1, 1, 1]; g["i"] = g["i"][:, ::-1]; return g


def pack(models, work):
    out = f"{GAME}/textures/high"; T = pickle.load(open(f"{work}/trees.pkl", "rb"))
    if not os.environ.get("NOTEX"): means, cut = sheet(work, out); json.dump(dict(leaf=means, cut=cut, bark=barks(models, out)), open(f"{work}/means.json", "w"))
    M = json.load(open(f"{work}/means.json")); leaf = {int(k): np.array(v) for k, v in M["leaf"].items()}; bark = [np.array(v) for v in M["bark"]]
    print("leaf", {k: np.round(v, 3).tolist() for k, v in leaf.items()}); print("bark", np.round(bark, 3).tolist())
    fir, pine, oak = leaf[0], leaf[2], (leaf[4] + leaf[5]) / 2 * 1.25
    blue, dusk = fir * [0.82, 0.92, 1.25], np.array([0.17, 0.2, 0.09])
    P = {}
    for lod, near in ((0, True), (1, False)):
        P["fir", lod] = [conifer(T["fir"][k % 3], (0, 1), fir, bark[2], 2, near, 10 + k) for k in range(3)] + [conifer(T["firlet"][k], (0, 1), fir, bark[2], 2, near, 20 + k, 1.25) for k in range(2)]
        P["spruce", lod] = [conifer(T["firlet"][k], (0, 1), blue, bark[2] * 0.9, 2, near, 30 + k, 1.25) for k in range(3)] + [conifer(T["fir"][k], (0, 1), blue, bark[2] * 0.9, 2, near, 40 + k) for k in range(2)]
        P["pine", lod] = [conifer(T["pine"][k], (2, 3), pine * [1.2, 1.45, 1.25], bark[1], 1, near, 50 + k) for k in range(3)]
        trees = [crowned(T["broad"][k % 3], c, oak, bark[0], 0, near, 60 + k) for k, c in enumerate(((4, 15), (5, 4), (15, 4), (15,), (4, 5), (5,)))]
        P["oak", lod] = trees[:3] + [mirrored(g) for g in trees[3:]]
        P["aspen", lod] = [aspen(near, 170 + k) for k in range(5)]
        P["pinyon", lod] = [crowned(T["low"][k], (2, 3), pine * [1.25, 1.35, 1.2], bark[1] * 0.9, 1, near, 70 + k, 1.7) for k in range(3)]
        P["juniper", lod] = [crowned(T["low"][k], (14, 7), dusk, bark[0] * [1.1, 0.95, 0.85], 0, near, 80 + k, 1.7) for k in (0, 1, 2)]
        P["bush", lod] = [crowned(T["bush"][k], (15, 4), oak * 1.05, bark[0], 0, near, 90 + k, 1.35, 2, 160) for k in range(4)]
        P["manzanita", lod] = [crowned(T["bush"][k], (6, 15), leaf[6] * [0.8, 0.95, 0.9], np.array([0.2, 0.065, 0.035]), 0, near, 100 + k, 1.2, 2, 260) for k in range(3)]
        P["sage", lod] = [tuft((13, 14, 13), np.array([0.3, 0.32, 0.2]), near, 110 + k, 0.72, 0.62, 7, 0.5) for k in range(3)]
        P["rabbitbrush", lod] = [tuft((14,), np.array([0.33, 0.3, 0.06]), near, 120 + k, 0.85, 0.8, 7, 0.5) for k in range(3)]
    one, blade = np.ones(3), np.array([2.5, 1.7, 1.1])      # (the ground gives these their colour: warmer and lighter here, as real grass is in the sun)
    P["tuft", 0] = [tuft((10, 11, 11), blade, True, 130 + k, 0.46, 0.52, 5, 0.3) for k in range(3)]
    P["clump", 0] = [tuft((11, 10), blade, True, 140 + k, 0.62, 0.72, 6, 0.4) for k in range(3)]
    P["reed", 0] = [tuft((10,), blade, True, 150 + k, 1.2, 0.8, 4, 0.12) for k in range(3)]
    P["fern", 0] = [fern((9,), True, 160 + k) for k in range(3)]
    head, blob = {}, []; at = 0; head["cut"] = [v for row in M["cut"] for v in row]
    for (kind, lod), list_ in P.items():
        for g in list_:
            lo = float(np.abs(g["p"]).max()); parts = [np.round(g["p"] / lo * 32767).astype("<i2"), np.round(g["n"] * 127).astype("i1"), np.round(np.sqrt(np.clip(g["c"], 0, 1)) * 255).astype("u1"), np.round(g["u"] * 8191).astype("<i2"), np.round(g["f"] * 255).astype("u1"), g["i"].astype("<u2")]
            assert g["i"].max() < 65536; row = [len(g["p"]), len(g["i"]) * 3, round(lo, 5), at]
            for a in parts: raw = a.tobytes(); raw += b"\0" * (-len(raw) % 4); blob.append(raw); at += len(raw)
            head.setdefault(kind, [[], []])[lod].append(row)
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    with open(f"{GAME}/textures/high/plants.bin", "wb") as f: f.write(struct.pack("<I", len(h)) + h + b"".join(blob))
    for (kind, lod), l in P.items(): print(kind, lod, "triangles", [len(g["i"]) for g in l], "tall", [round(float(g["p"][:, 1].max()), 1) for g in l])
    print("plants.bin", os.path.getsize(f"{GAME}/textures/high/plants.bin") >> 10, "KB")
