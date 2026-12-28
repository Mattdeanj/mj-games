"""Build client/games/rig-hero/textures/high/: the ground photos and their shape for High graphics only.

Ten surfaces, in the order of `HIGH_GROUND` in js/ground-high.js: the eight kinds of ground of ground.jpg, then two
cliff faces (sandstone, granite) laid over bare rock at the size of a whole wall. For each, two files:
  <n>.webp      2048 px, the photo divided by its own average and by most of its own broad light and dark, so it adds
                grain without changing the ground's colour and does not show as a repeating pattern
  <n>-shape.jpg 1024 px, red and green the slope of the surface (its normal map), blue its height, stretched to 0..1

And the paved roads: road.webp and road-shape.jpg (1024 px, the grain of the surface), road-wear.webp (2048 px, thirty
metres of stains, cracks and old skid marks seen from above).

Usage: python3 -I tools/rig-hero/ground-high.py <empty download dir>
Needs numpy, Pillow, api.polyhaven.com and dl.polyhaven.org (CC0 photos).
"""
import json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter

NAMES = ["rock_boulder_dry", "sandstone_cracks", "rock_ground", "rocky_trail", "forrest_ground_01",
         "sand_01", "brown_mud_03", "snow_02", "marble_cliff_04", "marble_cliff_05"]
N, SHAPE = 2048, 1024
EVEN = 0.7      # how much of the photo's broad light and dark is taken out


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={"User-Agent": "rig-hero-bake"})
        with urllib.request.urlopen(req) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def level(img, even, size):
    """The photo over its own average (128 is no change), with `even` of its broad light and dark taken out."""
    a = np.asarray(img, np.float32)
    base = np.asarray(broad(img, 22), np.float32) * even + a.mean((0, 1)) * (1 - even)
    g = a / np.maximum(base, 8)
    g /= g.mean((0, 1))
    return Image.fromarray(np.clip(g * 128, 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)


def broad(img, radius):
    """A blur that wraps round the edges, so the tile still meets itself."""
    small = img.resize((256, 256), Image.BOX)
    big = Image.new("RGB", (768, 768))
    for i in range(3):
        for j in range(3):
            big.paste(small, (i * 256, j * 256))
    return big.filter(ImageFilter.GaussianBlur(radius)).crop((256, 256, 512, 512)).resize((N, N), Image.BICUBIC)


def pictures(name, cache):
    files = json.load(open(get("https://api.polyhaven.com/files/" + name, os.path.join(cache, name + ".json"))))
    return lambda kind, tag, mode: Image.open(get(files[kind]["2k"]["jpg"]["url"], os.path.join(cache, name + tag))).convert(mode)


def main(cache):
    os.makedirs(cache, exist_ok=True)
    here = os.path.dirname(os.path.abspath(__file__))
    dst = os.path.normpath(os.path.join(here, "..", "..", "client", "games", "rig-hero", "textures", "high"))
    os.makedirs(dst, exist_ok=True)
    total = 0
    for i, name in enumerate(NAMES):
        pic = pictures(name, cache)
        photo = pic("Diffuse", "_diff.jpg", "RGB").resize((N, N), Image.LANCZOS)
        out = os.path.join(dst, f"{i}.webp")
        level(photo, EVEN, N).save(out, quality=74, method=6)
        r, gr, _ = pic("nor_gl", "_nor.jpg", "RGB").resize((SHAPE, SHAPE), Image.LANCZOS).split()
        h = np.asarray(pic("Displacement", "_disp.jpg", "L").resize((SHAPE, SHAPE), Image.LANCZOS), np.float32)
        lo, hi = np.percentile(h, [1, 99])
        h = Image.fromarray(np.clip((h - lo) / max(hi - lo, 1) * 255, 0, 255).astype(np.uint8))
        shape = os.path.join(dst, f"{i}-shape.jpg")
        Image.merge("RGB", (r, gr, h)).save(shape, quality=80, subsampling=0)
        size = os.path.getsize(out) + os.path.getsize(shape); total += size
        print(i, name, os.path.getsize(out), os.path.getsize(shape))
    pic = pictures("asphalt_pit_lane", cache)
    level(pic("Diffuse", "_diff.jpg", "L").convert("RGB").resize((N, N), Image.LANCZOS), EVEN, SHAPE).save(os.path.join(dst, "road.webp"), quality=80, method=6)
    pic("nor_gl", "_nor.jpg", "RGB").resize((SHAPE, SHAPE), Image.LANCZOS).save(os.path.join(dst, "road-shape.jpg"), quality=80, subsampling=0)
    level(pictures("aerial_asphalt_01", cache)("Diffuse", "_diff.jpg", "L").convert("RGB").resize((N, N), Image.LANCZOS), 0.5, N).save(os.path.join(dst, "road-wear.webp"), quality=74, method=6)
    total += sum(os.path.getsize(os.path.join(dst, f)) for f in ("road.webp", "road-shape.jpg", "road-wear.webp"))
    print("total", total)


if __name__ == "__main__":
    main(sys.argv[1])
