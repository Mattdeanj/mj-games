#!/usr/bin/env python3
"""The plants of Rig Hero's High graphics, made from Poly Haven's scanned models (CC0). docs/rig-hero.md, "Low, Medium and High".

A scanned fir is four million triangles. Here each real branch, or clump of leaves, becomes a curved card that stands
where the branch stood and wears a picture taken of a real branch, on the real trunk with fewer corners.

  1. python3 plants-high.py cut  MODELS WORK     cuts out the branches to photograph and works out where every card goes
  2. node plants-high.mjs MODELS WORK            takes the pictures (colour, outline, and which way the leaves face)
  3. python3 plants-high.py pack MODELS WORK     writes client/games/rig-hero/textures/high/leaves.webp, leaves-n.webp,
                                                 bark.webp, bark-n.webp and art/plants-high.bin

MODELS holds a folder a model, NAME/NAME.gltf with its .bin, and textures/ with the 2k pictures. Needs numpy, scipy,
Pillow and fast-simplification.
"""
import json, os, sys
import numpy as np
from scipy.cluster.vq import kmeans2
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
CELLS = 4            # the sheet is 4 x 4 pictures
UP = np.array([0.0, 1.0, 0.0])
HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, "../../client/games/rig-hero")


class Model:
    def __init__(self, root, name):
        self.dir = os.path.join(root, name)
        self.g = json.load(open(os.path.join(self.dir, name + ".gltf")))
        self.bins = [np.memmap(os.path.join(self.dir, b["uri"]), np.uint8, "r") for b in self.g["buffers"]]

    def read(self, i):
        a = self.g["accessors"][i]; v = self.g["bufferViews"][a["bufferView"]]
        n, t = WIDTH[a["type"]], TYPES[a["componentType"]]
        start, size = v.get("byteOffset", 0) + a.get("byteOffset", 0), a["count"] * n * np.dtype(t).itemsize
        return np.frombuffer(self.bins[v["buffer"]][start:start + size].tobytes(), t).reshape(-1, n)

    def parts(self, mesh):
        """material name (without the model's) -> dict of p, n, uv, i"""
        out = {}
        for p in self.g["meshes"][mesh]["primitives"]:
            a = p["attributes"]; pos = self.read(a["POSITION"])
            uv = self.read(a["TEXCOORD_0"]) if "TEXCOORD_0" in a else np.zeros((len(pos), 2), np.float32)
            name = self.g["materials"][p["material"]]["name"]
            out[name] = dict(p=pos, n=self.read(a["NORMAL"]), uv=uv, i=self.read(p["indices"]).reshape(-1, 3).astype(np.int64))
        return out


def pieces(part):
    """the separate pieces of a mesh: how many, and which one each triangle belongs to"""
    q = np.round(part["p"] * 20000).astype(np.int64)
    _, w = np.unique(q[:, 0] * 73856093 ^ q[:, 1] * 19349663 ^ q[:, 2] * 83492791, return_inverse=True)
    t = w[part["i"]]; n = w.max() + 1; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]])
    k, lab = connected_components(coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    return k, lab[t[:, 0]]


def some(part, keep):
    """only the triangles `keep`"""
    t = part["i"][keep]; u, inv = np.unique(t, return_inverse=True)
    return dict(p=part["p"][u], n=part["n"][u], uv=part["uv"][u], i=inv.reshape(-1, 3))


def centres(part, k, lab):
    c = part["p"][part["i"]].mean(1); n = np.bincount(lab, minlength=k).astype(float)
    return np.stack([np.bincount(lab, c[:, a], k) for a in range(3)], 1) / np.maximum(n, 1)[:, None], n


def unit(v): return v / max(1e-9, np.linalg.norm(v))


def frame(d, up=UP):
    """rows: across the card, along it, and out of its face"""
    d = unit(d); f = up - d * (up @ d)
    if np.linalg.norm(f) < 0.25: f = np.array([d[0] + 0.3, 0, d[2] + 0.2]); f = f - d * (f @ d)
    f = unit(f); return np.stack([np.cross(d, f), d, f])


class Sheet:
    """what is to be photographed: a picture is up to a few materials' triangles, turned to face the camera"""
    def __init__(self, work): self.work, self.cells = work, {}

    def add(self, cell, layers, pad=0.02, foot=False):
        pts = np.concatenate([l["p"] for l, *_ in layers]); lo, hi = np.percentile(pts, 0.05, 0), np.percentile(pts, 99.95, 0)
        size = (hi - lo) * pad; lo, hi = lo - size, hi + size
        if foot: lo[1] = max(lo[1], 0.0)      # stands on the ground: the picture starts there
        out = []
        for j, (l, diff, alpha, normal) in enumerate(layers):
            f = f"cell{cell}-{j}"
            np.concatenate([l["p"], l["n"], l["uv"]], 1).astype(np.float32).tofile(f"{self.work}/{f}.v")
            l["i"].astype(np.uint32).tofile(f"{self.work}/{f}.i")
            out.append(dict(file=f, diff=diff, alpha=alpha, normal=normal))
        self.cells[cell] = dict(lo=lo.tolist(), hi=hi.tolist(), layers=out)
        return lo, hi


def turned(part, base, B):
    return dict(p=(part["p"] - base) @ B.T, n=part["n"] @ B.T, uv=part["uv"], i=part["i"])


def joined(parts):
    o = np.cumsum([0] + [len(x["p"]) for x in parts[:-1]])
    return dict(i=np.concatenate([x["i"] + k for x, k in zip(parts, o)]), **{a: np.concatenate([x[a] for x in parts]) for a in ("p", "n", "uv")})


def tex(model, *names): return [f"{model}/textures/{n}" if n else None for n in names]


# ---------------------------------------------------------------- trees whose branches come off the trunk one by one
# how a bough is put together for its picture: how far up it a branch comes off, at what angle (degrees), how long
BOUGH = [[(0, 0, 1.0), (0.1, 58, 0.5), (0.16, -56, 0.55), (0.28, 52, 0.55), (0.36, -52, 0.5), (0.48, 46, 0.42), (0.56, -46, 0.4), (0.68, 38, 0.3), (0.74, -38, 0.28)],
         [(0, 4, 1.0), (0.06, -60, 0.42), (0.14, 56, 0.55), (0.25, -54, 0.58), (0.38, 50, 0.46), (0.46, -48, 0.46), (0.6, 42, 0.36), (0.66, -40, 0.32)]]


def conifer(root, name, mesh, sheet, cells, wood, twig, skip_low=0.0):
    """every branch: where it leaves the trunk, which way it goes, how it bends, how long and wide it is"""
    parts = Model(root, name).parts(mesh); g = {k[len(name) + 1:]: v for k, v in parts.items()}
    bark, needles = g[wood], g[twig]
    k, lab = pieces(bark); c, _ = centres(bark, k, lab)
    # the wood of a branch, and the needles nearest to it
    vlab = np.empty(len(bark["p"]), int); vlab[bark["i"].ravel()] = np.repeat(lab, 3)
    if wood == "branches":      # the sapling's trunk is in with its branches: the tallest piece
        span = [np.ptp(bark["p"][vlab == j][:, 1]) for j in range(k)]; trunk = int(np.argmax(span))
    else: trunk = -1
    mid = needles["p"][needles["i"][:, 0]]
    tree = cKDTree(bark["p"][vlab != trunk]); own = vlab[vlab != trunk][tree.query(mid, workers=-1)[1]]
    trunkpts = bark["p"][vlab == trunk] if trunk >= 0 else next(v["p"] for n, v in g.items() if n.startswith("trunk"))
    def axis(y):
        near = trunkpts[np.abs(trunkpts[:, 1] - y) < 0.35]
        return near.mean(0) * [1, 0, 1] if len(near) else np.array([trunkpts[-1][0], 0, trunkpts[-1][2]])
    order = np.argsort(own, kind="stable"); cut = np.searchsorted(own[order], np.arange(k + 1))
    cards = []
    for j in range(k):
        t = order[cut[j]:cut[j + 1]]
        if j == trunk or len(t) < 40: continue
        w = bark["p"][vlab == j]; a = axis(w[:, 1].mean()); r = np.hypot(w[:, 0] - a[0], w[:, 2] - a[2])
        base = w[np.argsort(r)[:4]].mean(0); nd = mid[t]
        tip = nd[np.argsort(((nd - base) ** 2).sum(1))[-max(5, len(nd) // 100):]].mean(0)
        B = frame(tip - base); q = (nd - base) @ B.T; L = np.percentile(q[:, 1], 99.5)
        if L < 0.12: continue
        wide = np.percentile(np.abs(q[:, 0]), 96); qw = (w - base) @ B.T
        # how far it bows out of the straight line, a quarter of the way, half way and three quarters
        bow = [float(np.median(qw[np.abs(qw[:, 1] / L - s) < 0.16][:, 2])) if (np.abs(qw[:, 1] / L - s) < 0.16).any() else 0.0 for s in (0.25, 0.5, 0.75)]
        cards.append(dict(base=base, B=B, L=float(L), W=float(wide), T=float(np.percentile(np.abs(q[:, 2]), 90)), bow=bow, j=j, t=t))
    if sheet:      # the two fullest of the long branches are photographed
        L = np.array([x["L"] for x in cards]); W = np.array([x["W"] for x in cards])
        fit = (L > np.percentile(L, 60)) & (W > L * 0.26) & (W < L * 0.6); score = np.array([fill((mid[x["t"]] - x["base"]) @ x["B"].T) if f else 0 for x, f in zip(cards, fit)]); pick = np.argsort(score)[::-1]
        print(name, len(cards), "branches, length", np.round(np.percentile(L, [5, 25, 50, 75, 95]), 2), "half width", np.round(np.percentile(W, [5, 50, 95]), 2))
        # one scanned branch is a thin thing; a bough is one of them with shorter ones off both its sides
        for cell, turn in zip(cells, (0, 1)):
            use = [cards[i] for i in pick[turn::2][:6]]; wd, nd = [], []
            for q, (at, angle, size) in enumerate(BOUGH[turn]):
                x = use[q % len(use)]; r = np.radians(angle); size = size / x["L"]
                R = np.array([[np.cos(r), np.sin(r), 0], [-np.sin(r), np.cos(r), 0], [0, 0, 1]]) @ x["B"]
                for list_, part in ((wd, some(bark, lab == x["j"])), (nd, some(needles, x["t"]))):
                    t = turned(part, x["base"], R); t["p"] = t["p"] * size + [0, at, -0.02 * q]; list_.append(t)
            sheet.add(cell, [(joined(wd), *tex(name, wood + "_diff.jpg", None, wood + "_nor_gl.jpg")), (joined(nd), *tex(name, twig + "_diff.jpg", twig + "_alpha.png", twig + "_nor_gl.jpg"))], 0.0)
    body = some(bark, lab == trunk) if trunk >= 0 else next(v for n, v in g.items() if n.startswith("trunk"))
    dead = g.get("dead_branches")
    return dict(cards=[(x["base"], x["B"], x["L"], x["W"], x["T"], x["bow"]) for x in cards], wood=[body] + ([dead] if dead else []))


# ---------------------------------------------------------------- trees and bushes with a crown of leaves
def fill(q):
    """how much of its picture a branch covers"""
    lo, hi = np.percentile(q[:, :2], 0.5, 0), np.percentile(q[:, :2], 99.5, 0)
    c = np.clip((q[:, :2] - lo) / (hi - lo) * 30, 0, 29.99).astype(int); return len(np.unique(c[:, 0] * 30 + c[:, 1])) / 900


def clumped(c, clumps, seed):
    """leaves gathered into clumps: each one's middle, which way it faces (out of the crown), and how far it reaches"""
    rs = np.random.default_rng(seed)
    m, own = kmeans2(c, c[rs.choice(len(c), clumps, replace=False)], iter=25, minit="matrix")
    n = np.bincount(own, minlength=clumps); core = np.average(m, axis=0, weights=n); lowest = c[:, 1].min()
    core = np.array([core[0], lowest + (core[1] - lowest) * 0.55, core[2]]); cards = []
    for j in range(clumps):
        if n[j] < 8: continue
        pts = c[own == j]; mid = pts.mean(0); o = mid - core; face = unit(o * [1, 0.8, 1] + [0, 0.05, 0])
        d = unit(UP * 0.8 + o / max(0.3, np.linalg.norm(o)) * 0.35); d = unit(d - face * (d @ face))
        B = np.stack([np.cross(d, face), d, face]); q = (pts - mid) @ B.T
        cards.append(dict(mid=mid, B=B, half=np.percentile(np.abs(q), 93, 0), j=j, n=int(n[j])))
    return cards, own


def crowned(root, name, mesh, sheet, cells, leaf, wood, limbs, clumps, seed=1, mats=None, trunk_only=False, photo=60):
    parts = Model(root, name).parts(mesh); g = {k[len(name):].lstrip("_"): v for k, v in parts.items()}
    leaves = g[leaf]; k, lab = pieces(leaves); c, _ = centres(leaves, k, lab)
    cards, _ = clumped(c, clumps, seed)
    if sheet:      # photographed in larger clumps than the cards stand for: a fuller picture
        big, own = clumped(c, photo, seed)
        dens = np.array([fill((c[own == x["j"]] - x["mid"]) @ x["B"].T) for x in big]); shape = np.array([x["half"][0] / x["half"][1] for x in big])
        ok = (shape > 0.75) & (shape < 1.35); pick = np.argsort(np.where(ok, dens, 0))[::-1]
        for cell, x in zip(cells, [big[pick[0]], big[pick[2]]]):
            layers = [(turned(some(leaves, own[lab] == x["j"]), x["mid"], x["B"]), *mats[leaf])]
            reach = x["half"].max() * 1.25
            for w in limbs:      # the twigs that carry them
                kk, ll = pieces(g[w]); mid = g[w]["p"][g[w]["i"]].mean(1); size = np.zeros(kk)
                np.maximum.at(size, ll, np.linalg.norm(mid - centres(g[w], kk, ll)[0][ll], axis=1))
                near = (np.linalg.norm(mid - x["mid"], axis=1) < reach) & (size[ll] < reach * 0.8)
                if near.any(): layers.insert(0, (turned(some(g[w], near), x["mid"], x["B"]), *mats[w]))
            sheet.add(cell, layers, 0.0); print(name, "cell", cell, "clump", np.round(x["half"] * 2, 2), x["n"], "leaves")
    solid = []
    for w in ([wood] if trunk_only else [wood] + limbs):
        part = g[w]; kk, ll = pieces(part)
        if kk > 1:      # only limbs thick enough to see; the pictures have the twigs
            t = part["p"][part["i"]]; area = np.bincount(ll, np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2, kk)
            keep = np.argsort(area)[::-1][:40]; part = some(part, np.isin(ll, keep))
        solid.append(part)
    return dict(clumps=[(x["mid"], x["B"], x["half"], x["n"]) for x in cards], wood=solid)


def whole(root, name, meshes, sheet, cell, mats, spread=0.0, seed=1, side=0.0):
    """a small plant, or a few side by side, photographed from the side as it stands"""
    M = Model(root, name); layers = {}; rs = np.random.default_rng(seed)
    for j, m in enumerate(meshes):
        a = rs.random() * 6.283 + side; B = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
        at = np.array([(j / max(1, len(meshes) - 1) - 0.5) * spread, 0, (rs.random() - 0.5) * spread * 0.3]) if spread else np.zeros(3)
        for mat, part in M.parts(m).items():
            t = turned(part, np.zeros(3), B); t["p"] = t["p"] + at; layers.setdefault(mat[len(name):].lstrip("_"), []).append(t)
    out = []
    for mat, list_ in layers.items():
        out.append((joined(list_), *(mats.get(mat) or mats["*"])))
    lo, hi = sheet.add(cell, out, 0.0, True); print(name, "cell", cell, "plant", np.round(hi - lo, 2))


def frond(root, name, mesh, sheet, cell, mat):
    """the longest single frond of a fern, laid flat"""
    part = next(iter(Model(root, name).parts(mesh).values())); k, lab = pieces(part); best = None
    for j in range(k):
        f = some(part, lab == j); base = f["p"][np.argsort((f["p"] ** 2).sum(1))[:3]].mean(0); L = np.linalg.norm(f["p"] - base, axis=1).max()
        if best is None or L > best[0]: best = (L, f, base)
    L, f, base = best; tip = f["p"][np.argmax(np.linalg.norm(f["p"] - base, axis=1))]
    q = turned(f, base, frame(tip - base)); spine = np.polyfit(q["p"][:, 1], q["p"][:, 0], 3); q["p"][:, 0] -= np.polyval(spine, q["p"][:, 1])      # a straight picture; the card bends
    sheet.add(cell, [(q, *mat)], 0.0); print(name, "cell", cell, "frond", round(float(L), 2))


def cut(root, work):
    import pickle
    os.makedirs(work, exist_ok=True); S = Sheet(work); T = {}
    T["fir"] = [conifer(root, "fir_tree_01", m, S if m == 2 else None, (0, 1), "bark", "twig") for m in (0, 1, 2)]
    T["firlet"] = [conifer(root, "fir_sapling_medium", m, None, (), "branches", "twigs") for m in (0, 1, 2)]
    T["pine"] = [conifer(root, "pine_tree_01", m, S if m == 1 else None, (2, 3), "bark", "twig") for m in (0, 1, 2)]
    three = lambda n: tex(n, "Diffuse.jpg", "Alpha.png", "nor_gl.jpg")
    n = "tree_small_02"
    T["broad"] = [crowned(root, n, 0, S, (4, 15), "leaves", "trunk", ["branches"], 190, 1, {"leaves": tex(n, "leaves_diff.jpg", "leaves_alpha.png", "leaves_nor_gl.jpg"), "branches": tex(n, "branch_diff.jpg", None, "branch_nor_gl.jpg")})]
    n = "island_tree_01"
    mats = {"leaves": tex(n, "leaves_diff.jpg", "leaves_alpha.png", "leaves_nor_gl.jpg"), "branches": tex(n, "branches_diff.jpg", None, "branches_nor_gl.jpg")}
    T["broad"].append(crowned(root, n, 0, S, (5,), "leaves", "", ["branches"], 200, 2, mats))
    n = "jacaranda_tree"
    T["broad"].append(crowned(root, n, 0, None, (), "leaves", "trunk", ["branches"], 300, 3, trunk_only=True))
    n = "island_tree_02"
    T["low"] = [crowned(root, n, 0, None, (), "leaves", "", ["branches"], 130, 4)]
    n = "searsia_burchellii"
    T["low"] += [crowned(root, n, m, S if m == 0 else None, (7,), "leaves", "", ["twigs"], c, 5 + m, {"leaves": three(n), "twigs": three(n), "": three(n)}, photo=45) for m, c in ((0, 130), (1, 100))]
    n = "searsia_lucida"
    T["bush"] = [crowned(root, n, m, S if m == 0 else None, (6,), "leaves", "", ["twigs"], c, 9 + m, {"leaves": three(n), "twigs": three(n), "": three(n)}, True, 9) for m, c in ((0, 40), (1, 36), (2, 32), (3, 26))]
    whole(root, "fern_02", [0], S, 8, {"*": three("fern_02")}); frond(root, "fern_02", 0, S, 9, three("fern_02"))
    whole(root, "grass_medium_01", [3, 4, 5, 2, 4, 3, 5, 0], S, 10, {"*": three("grass_medium_01")}, 0.34)
    whole(root, "grass_medium_02", [4, 3, 2, 4], S, 11, {"*": three("grass_medium_02")}, 0.3, 3)
    whole(root, "shrub_02", [0, 1, 3, 0, 1], S, 12, {"*": three("shrub_02")}, 0.5, 2); whole(root, "othonna_cerarioides", [1], S, 13, {"*": three("othonna_cerarioides")})
    whole(root, "wild_rooibos_bush", [0, 1, 2], S, 14, {"*": three("wild_rooibos_bush")}, 0.3, 2)
    json.dump(S.cells, open(f"{work}/cells.json", "w")); pickle.dump(T, open(f"{work}/trees.pkl", "wb"))


if __name__ == "__main__":
    if sys.argv[1] == "cut": cut(*sys.argv[2:4])
    else:
        from plants_high_pack import pack
        pack(*sys.argv[2:4])
