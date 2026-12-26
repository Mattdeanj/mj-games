"""Build client/games/rig-hero/textures/leaves.webp: the leaf pictures the plants wear, from photos of real plants.

1024 x 512, four cells across and two down, in the order `leafAtlas` in js/scenery.js draws its stand-in:
0 broad leaves, 1 a conifer bough, 2 small round leaves, 3 long-needle tufts, 4 fern fronds, 5 a clump of grass,
6 an open spray of small leaves on twigs, 7 bark (tiles; no see-through part).
Each cell is close to grey with the photo's own light, dark and a little of its hue: the plant's colour comes from the
game, so an aspen can be gold and a pine dark with the same pictures.

Photos: Poly Haven models (CC0): fir_tree_01, pine_tree_01, tree_small_02, island_tree_02, fern_02, grass_medium_01.
Usage: python3 -I tools/rig-hero/leaf-atlas.py <empty download dir>     (needs api.polyhaven.com, dl.polyhaven.org)
"""
import json, math, os, random, sys, urllib.request
from PIL import Image, ImageDraw, ImageChops, ImageEnhance
import numpy as np

C = 512            # a cell is drawn at twice its size, then halved
WANT = {"fir_tree_01": ["twig_diff", "twig_alpha"], "pine_tree_01": ["twig_diff", "twig_alpha", "bark_diff"], "tree_small_02": ["leaves_diff", "leaves_alpha"],
        "island_tree_02": ["leaves_diff", "leaves_alpha"], "fern_02": ["Diffuse", "Alpha"], "grass_medium_01": ["Diffuse", "Alpha"]}


def fetch(cache):
    os.makedirs(cache, exist_ok=True); out = {}
    def get(url, path):
        if not os.path.exists(path):
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "rig-hero-bake"})) as r, open(path, "wb") as f: f.write(r.read())
        return path
    for name, keys in WANT.items():
        files = json.load(open(get("https://api.polyhaven.com/files/" + name, os.path.join(cache, name + ".json"))))
        for k in keys:
            e = files[k]["1k"]; u = (e.get("png") or e.get("jpg"))["url"]
            out[name, k] = Image.open(get(u, os.path.join(cache, name + "_" + k + "." + u.rsplit(".", 1)[1])))
    return out


def rgba(diff, alpha):
    a = alpha.point(lambda v: v / 257).convert("L") if alpha.mode.startswith("I") else alpha.convert("L")
    a = a.point(lambda v: 0 if v < 110 else 255)
    im = diff.convert("RGB").copy(); im.putalpha(a); return im


def pieces(im, least=600):
    """The separate things in a picture (islands of its opaque part), largest first."""
    s = 4; a = np.asarray(im.getchannel("A").resize((im.width // s, im.height // s), Image.BOX)) > 60
    lab = np.zeros(a.shape, int); boxes = []
    for y0, x0 in zip(*np.nonzero(a)):
        if lab[y0, x0]: continue
        n = len(boxes) + 1; lab[y0, x0] = n; st = [(y0, x0)]; b = [x0, y0, x0, y0]; cnt = 0
        while st:
            y, x = st.pop(); cnt += 1; b = [min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)]
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < a.shape[0] and 0 <= xx < a.shape[1] and a[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; st.append((yy, xx))
        boxes.append((cnt, b))
    boxes = [b for c, b in sorted(boxes, reverse=True) if c * s * s >= least]
    return [im.crop((b[0] * s, b[1] * s, b[2] * s + s, b[3] * s + s)) for b in boxes]


def stamp(cell, spr, x, y, length, angle, dark=1.0, anchor="base"):
    """Put a sprite (drawn pointing up, its base at the bottom middle) with its base (or its middle) at x, y."""
    k = length / spr.height; w = max(2, round(spr.width * k)); h = max(2, round(spr.height * k))
    s = spr.resize((w, h), Image.LANCZOS)
    if dark != 1.0: r, g, b, a = s.split(); s = Image.merge("RGBA", (*[c.point(lambda v: v * dark) for c in (r, g, b)], a))
    if anchor == "base":      # pad so the base is the centre, and the turn swings about it
        p = Image.new("RGBA", (w, h * 2), (0, 0, 0, 0)); p.paste(s, (0, 0)); s = p
    s = s.rotate(-math.degrees(angle), expand=True, resample=Image.BICUBIC)
    cell.alpha_composite(s, (round(x - s.width / 2), round(y - s.height / 2))) if 0 <= round(x - s.width / 2) and 0 <= round(y - s.height / 2) and round(x - s.width / 2) + s.width <= cell.width and round(y - s.height / 2) + s.height <= cell.height else paste_clipped(cell, s, round(x - s.width / 2), round(y - s.height / 2))


def paste_clipped(cell, s, x, y):
    big = Image.new("RGBA", cell.size, (0, 0, 0, 0)); big.paste(s, (x, y)); cell.alpha_composite(big)


def tone(cell, mean=0.58, hue=0.4):
    """Nearly grey, the photo's light and dark about a set mean; colour kept under the see-through part."""
    d = np.asarray(cell).astype(np.float32); a = d[..., 3]; rgb = d[..., :3] / 255; on = a > 128
    lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32); m = lum[on].mean(); avg = rgb[on].mean(0)
    out = (lum[..., None] + (rgb - lum[..., None] - (avg - avg @ np.array([0.3, 0.59, 0.11])) ) * hue + 0) / m * mean
    out = np.clip(out, 0, 1); out[~on] = (0.59, 0.59, 0.54)
    return Image.fromarray(np.dstack([out * 255, np.where(on, 255, 0)]).astype(np.uint8), "RGBA")


def main(cache):
    src = fetch(cache); R = random.Random(4242); cells = []
    new = lambda: Image.new("RGBA", (C, C), (0, 0, 0, 0))
    fir = rgba(src["fir_tree_01", "twig_diff"], src["fir_tree_01", "twig_alpha"])
    spray_a, spray_b, spray_c, spray_d, sprig = [fir.crop(b) for b in ((320, 410, 662, 800), (648, 460, 982, 856), (190, 40, 442, 322), (668, 40, 962, 382), (538, 95, 608, 236))]
    pine = rgba(src["pine_tree_01", "twig_diff"], src["pine_tree_01", "twig_alpha"]).crop((30, 40, 226, 300))
    small = rgba(src["tree_small_02", "leaves_diff"], src["tree_small_02", "leaves_alpha"])
    rounds = [small.crop(b).rotate(r, expand=True) for b, r in (((700, 45, 772, 176), 0), ((725, 176, 850, 296), -50), ((585, 296, 697, 376), 80), ((735, 362, 872, 446), -75), ((580, 440, 702, 520), 85), ((735, 497, 854, 571), -85))]
    broad = pieces(rgba(src["island_tree_02", "leaves_diff"], src["island_tree_02", "leaves_alpha"]), 4000)[:8]
    fronds = [f for f in pieces(rgba(src["fern_02", "Diffuse"], src["fern_02", "Alpha"]), 4000) if f.height > f.width * 2.5][:4]
    grass = rgba(src["grass_medium_01", "Diffuse"], src["grass_medium_01", "Alpha"])
    clumps = [grass.crop(b) for b in ((215, 770, 510, 902), (610, 775, 842, 882), (255, 905, 500, 1012), (595, 895, 800, 1016))]
    ring = lambda rad, p=0.6: (lambda a, d: (C / 2 + math.cos(a) * d, C / 2 + math.sin(a) * d))(R.random() * 6.283, R.random() ** p * rad)

    c = new()      # 0: a spray of broad leaves, darker ones behind (a leaf the length of a hand on a spray a metre or two across)
    for p in range(3):
        for i in range(150): x, y = ring(218); stamp(c, R.choice(broad), x, y, 44 + R.random() * 22, R.random() * 6.283, 0.5 + p * 0.25, "mid")
    cells.append(tone(c))

    c = new()      # 1: a bough: a dark body thick with needles, side sprays fanning off the twig, the leader up the middle
    for i in range(22):
        t = 0.04 + i * 0.042; y = C - 6 - t * (C - 40)
        for sg in (-1, 1): stamp(c, R.choice((spray_c, spray_d, spray_a)), C / 2, y, (1 - t * 0.62) * 250 * (0.85 + R.random() * 0.3), sg * (0.95 + R.random() * 0.35), 0.45)
    for i in range(14):
        t = 0.05 + i * 0.064; y = C - 6 - t * (C - 40)
        for sg in (-1, 1): stamp(c, R.choice((spray_a, spray_b, spray_d)), C / 2 + sg * 6, y, (1 - t * 0.6) * 236 * (0.85 + R.random() * 0.3), sg * (0.75 + R.random() * 0.4), 0.8 + R.random() * 0.2)
    stamp(c, spray_a, C / 2, C - 4, C - 150, 0, 1.0); stamp(c, spray_b, C / 2, C - 150, 150, 0, 1.0)
    cells.append(tone(c, 0.55))

    c = new()      # 2: many small round leaves
    for p in range(3):
        for i in range(330): x, y = ring(224); stamp(c, R.choice(rounds), x, y, 20 + R.random() * 10, R.random() * 6.283, 0.5 + p * 0.25, "mid")
    cells.append(tone(c))

    c = new()      # 3: bursts of long needles
    for p in range(2):
        for i in range(20): x, y = ring(150, 0.5); stamp(c, pine, x, y, 120 + R.random() * 60, R.random() * 6.283, 0.55 + p * 0.45)
    cells.append(tone(c))

    c = new()      # 4: fern fronds rising from the bottom middle
    for ang, ln, dk in ((-0.62, 0.8, 0.7), (0.62, 0.8, 0.7), (-0.3, 0.92, 0.85), (0.3, 0.92, 0.85), (0.0, 1.0, 1.0)):
        stamp(c, fronds[R.randrange(len(fronds))], C / 2, C - 4, (C - 16) * ln, ang, dk)
    cells.append(tone(c))

    c = new()      # 5: a clump of grass, blades fanning up from the bottom middle
    for k, (sx, sy, dk) in enumerate(((1.0, 1.0, 0.6), (0.9, 0.86, 0.8), (0.8, 0.7, 1.0))):
        s = clumps[k % len(clumps)].resize((round(C * 0.98 * sx), round(C * 0.98 * sy)), Image.LANCZOS)
        if dk != 1.0: r, g, b, a = s.split(); s = Image.merge("RGBA", (*[ch.point(lambda v: v * dk) for ch in (r, g, b)], a))
        c.alpha_composite(s, ((C - s.width) // 2, C - s.height))
    cells.append(tone(c))

    c = new(); dr = ImageDraw.Draw(c)      # 6: a twiggy spray of small leaves with the sky between them (aspen, birch)
    for i in range(9):
        a = R.random() * 6.283; l = 120 + R.random() * 110; dr.line([(C / 2, C / 2), (C / 2 + math.cos(a) * l, C / 2 + math.sin(a) * l)], fill=(52, 46, 38, 255), width=3)
    for p in range(3):
        for i in range(125): x, y = ring(228, 0.55); stamp(c, R.choice(rounds), x, y, 24 + R.random() * 10, R.random() * 6.283, 0.55 + p * 0.22, "mid")
    cells.append(tone(c))

    bark = src["pine_tree_01", "bark_diff"].convert("RGB").resize((C, C), Image.LANCZOS); bark.putalpha(255)      # 7: bark
    cells.append(tone(bark, 0.5, 0.5))

    out = Image.new("RGBA", (1024, 512), (150, 150, 138, 0))
    for k, cell in enumerate(cells):
        small_cell = cell.resize((256, 256), Image.LANCZOS)
        if k < 7:      # a clear rim, so one picture never shows at the edge of the next
            m = Image.new("L", (256, 256), 0); ImageDraw.Draw(m).rectangle((2, 2, 253, 253), fill=255)
            small_cell.putalpha(ImageChops.multiply(small_cell.getchannel("A"), m))
        out.paste(small_cell, ((k % 4) * 256, (k // 4) * 256))
    here = os.path.dirname(os.path.abspath(__file__))
    dst = os.path.normpath(os.path.join(here, "..", "..", "client", "games", "rig-hero", "textures", "leaves.webp"))
    out.save(dst, quality=86, alpha_quality=100, method=6); print("wrote", dst, os.path.getsize(dst))


if __name__ == "__main__":
    main(sys.argv[1])
