"""Build client/games/rig-hero/textures/high/made.webp: the things people made, and raw rock, for High graphics only.

Eight surfaces in the order of `MADE` in js/made-high.js, one under the other in a strip 1024 px wide. Red, green and blue
are the photo over its own commonest colour (128 is no change), so the drawn thing keeps its paint and gains the scratches,
rust and stains. made-shape.jpg beside it is the height of the same surfaces, stretched to 0..255 (kept apart because a
browser's canvas spoils the colours of a picture that carries something in its see-through channel).

Usage: python3 -I tools/rig-hero/made-high.py <empty download dir>
Needs numpy, Pillow, api.polyhaven.com and dl.polyhaven.org (CC0 photos).
"""
import json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter

# name, how much of its broad light and dark is taken out, contrast, how much of its colour is kept (the drawn thing brings its own paint)
NAMES = [("green_metal_rust", 0.3, 1.0, 1.0), ("rusty_painted_metal", 0.35, 0.9, 0.1), ("metal_plate", 0.75, 1.0, 0.1), ("hangar_concrete_floor", 0.55, 1.0, 0.8),
         ("concrete_wall_006", 0.35, 0.9, 0.8), ("castle_wall_slates", 0.5, 0.9, 0.6), ("dark_rock_02", 0.5, 1.1, 0.5), ("worn_planks", 0.55, 0.85, 0.35)]
N = 1024


def get(url, path):
    if not os.path.exists(path):
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "rig-hero-bake"})) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def broad(img, radius):
    """A blur that wraps round the edges, so the tile still meets itself."""
    small, big = img.resize((256, 256), Image.BOX), Image.new("RGB", (768, 768))
    for i in range(3):
        for j in range(3):
            big.paste(small, (i * 256, j * 256))
    return big.filter(ImageFilter.GaussianBlur(radius)).crop((256, 256, 512, 512)).resize((N, N), Image.BICUBIC)


def main(cache):
    os.makedirs(cache, exist_ok=True)
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "client", "games", "rig-hero", "textures", "high", "made.webp")
    strip, shape = np.zeros((N * len(NAMES), N, 3), np.uint8), np.zeros((N * len(NAMES), N), np.uint8)
    for i, (name, even, punch, hue) in enumerate(NAMES):
        files = json.load(open(get("https://api.polyhaven.com/files/" + name, os.path.join(cache, name + ".json"))))
        pic = lambda kind, tag, mode: Image.open(get(files[kind]["2k"]["jpg"]["url"], os.path.join(cache, name + tag))).convert(mode).resize((N, N), Image.LANCZOS)
        photo = pic("Diffuse", "_diff.jpg", "RGB"); a = np.asarray(photo, np.float32)
        usual = np.median(a, (0, 1)); b = np.asarray(broad(photo, 22), np.float32)
        g = a / np.maximum(b * even + usual * (1 - even), 10)
        g /= np.median(g, (0, 1)); g = np.power(np.maximum(g, 1e-3), punch)
        grey = g @ np.float32([0.3, 0.59, 0.11]); g = grey[..., None] + (g - grey[..., None]) * hue
        h = np.asarray(pic("Displacement", "_disp.jpg", "L"), np.float32); lo, hi = np.percentile(h, [1, 99])
        k = slice(i * N, (i + 1) * N)
        strip[k] = np.clip(g * 128, 0, 255); shape[k] = np.clip((h - lo) / max(hi - lo, 1) * 255, 0, 255)
        print(i, name, usual.round(), g.std().round(3))
    Image.fromarray(strip).save(dst, quality=78, method=6)
    Image.fromarray(shape).save(dst.replace("made.webp", "made-shape.jpg"), quality=80, optimize=True)
    print(os.path.getsize(dst), os.path.getsize(dst.replace("made.webp", "made-shape.jpg")))


main(sys.argv[1])
