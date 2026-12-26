"""Build client/games/rig-hero/textures/relief.jpg: the shape of the ground in the eight ground photos.

Eight 512 px squares stacked top to bottom, in the order of ground.jpg (textures/README.md). Red and green are the
slope of the surface (the photo's normal map, x and y), blue is its height. The near ground shader leans its light by
the slope, so stones, cracks and clods catch the sun as the photo's own surface would.

Usage: python3 -I tools/rig-hero/ground-relief.py <empty download dir>
Needs api.polyhaven.com and dl.polyhaven.org (CC0 photos).
"""
import io, json, os, sys, urllib.request
from PIL import Image

NAMES = ["rock_boulder_dry", "sandstone_cracks", "rock_ground", "floor_pebbles_01", "forrest_ground_01", "sand_01", "brown_mud_03", "snow_02"]
N = 512


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={"User-Agent": "rig-hero-bake"})
        with urllib.request.urlopen(req) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def main(cache):
    os.makedirs(cache, exist_ok=True)
    out = Image.new("RGB", (N, N * len(NAMES)))
    for i, name in enumerate(NAMES):
        files = json.load(open(get("https://api.polyhaven.com/files/" + name, os.path.join(cache, name + ".json"))))
        nor = Image.open(get(files["nor_gl"]["1k"]["jpg"]["url"], os.path.join(cache, name + "_nor.jpg"))).convert("RGB").resize((N, N), Image.LANCZOS)
        disp = Image.open(get(files["Displacement"]["1k"]["jpg"]["url"], os.path.join(cache, name + "_disp.jpg"))).convert("L").resize((N, N), Image.LANCZOS)
        r, g, _ = nor.split()
        out.paste(Image.merge("RGB", (r, g, disp)), (0, i * N))
    here = os.path.dirname(os.path.abspath(__file__))
    dst = os.path.join(here, "..", "..", "client", "games", "rig-hero", "textures", "relief.jpg")
    out.save(dst, quality=76, subsampling=0)
    print("wrote", os.path.normpath(dst), os.path.getsize(dst))


if __name__ == "__main__":
    main(sys.argv[1])
