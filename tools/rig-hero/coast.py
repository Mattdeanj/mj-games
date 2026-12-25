"""The sea and the green places of a town, from OpenStreetMap (© OpenStreetMap contributors, ODbL).

A circuit through a town (tracks.json `street`) names one map box in `osm`: {box: [w, s, e, n], sea: [lon, lat]}.
From that box this gives bake.py two things the open elevation tiles cannot (they are 10 to 30 m a sample and see
roofs, not streets):
  sea     everything the coastline closes off from the land, found by flooding from the `sea` point
  green   the mapped parks, gardens, woods and lawns (where trees and grass may stand)
  boats   `Town.moorings`: boats moored stern-to along the mapped quays of a harbour. The quays are the map's; the
          boats are put there by rule (their sizes and which berths are taken are not from any map)
Both are 2 m grids over the box, read with `Town.sea_at(X, Z)` and `Town.green_at(X, Z)` in the trail's own metres.
"""
import os, time, urllib.request, xml.etree.ElementTree as ET
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw

CACHE = os.path.expanduser("~/rh-data/osm")
RES = 2.0


def fetch_box(box):
    os.makedirs(CACHE, exist_ok=True)
    name = os.path.join(CACHE, "box-%.4f_%.4f_%.4f_%.4f.osm" % tuple(box))
    if not os.path.exists(name):
        url = "https://api.openstreetmap.org/api/0.6/map?bbox=%.4f,%.4f,%.4f,%.4f" % tuple(box)
        req = urllib.request.Request(url, headers={"User-Agent": "trackside-fetch/1.0"})
        data = None
        for k in range(4):
            try: data = urllib.request.urlopen(req, timeout=120).read(); break
            except Exception as ex: print("  retry", url, ex); time.sleep(4 * (k + 1))
        if data is None: raise SystemExit("could not fetch " + url)
        open(name, "wb").write(data)
    return ET.parse(name).getroot()


class Town:
    def __init__(self, spec, tr, e_org, n_org):
        box = spec["box"]; root = fetch_box(box)
        nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
        def local(lon, lat):
            e, n = tr.transform(lon, lat); return np.asarray(e) - e_org, -(np.asarray(n) - n_org)
        cx, cz = local([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
        # the part of the grid that is inside the map box on every side (the box is not square to the grid)
        self.x0, self.z0 = float(np.sort(cx)[1]), float(np.sort(cz)[1]); x1, z1 = float(np.sort(cx)[2]), float(np.sort(cz)[2])
        self.w, self.h = int((x1 - self.x0) / RES), int((z1 - self.z0) / RES)
        def px(refs):
            ll = np.array([nodes[r] for r in refs if r in nodes]); x, z = local(ll[:, 0], ll[:, 1])
            return [((a - self.x0) / RES, (b - self.z0) / RES) for a, b in zip(x, z)]
        self.quays = []
        line = Image.new("L", (self.w, self.h), 0); dl = ImageDraw.Draw(line)
        green = Image.new("L", (self.w, self.h), 0); dg = ImageDraw.Draw(green)
        for w in root.iter("way"):
            tags = {t.get("k"): t.get("v") for t in w.iter("tag")}; refs = [n.get("ref") for n in w.iter("nd")]
            if tags.get("natural") == "coastline":
                dl.line(px(refs), fill=255, width=2)
                ll = np.array([nodes[r] for r in refs if r in nodes]); self.quays.append(np.c_[local(ll[:, 0], ll[:, 1])])
            elif len(refs) > 3 and refs[0] == refs[-1] and (tags.get("leisure") in ("park", "garden") or tags.get("natural") == "wood" or tags.get("landuse") in ("grass", "forest", "meadow", "flowerbed")):
                dg.polygon(px(refs), fill=255)
        wall = np.asarray(line) > 0
        lab, _ = ndimage.label(~wall)
        sx, sz = local(spec["sea"][0], spec["sea"][1]); c, r = int((float(sx) - self.x0) / RES), int((float(sz) - self.z0) / RES)
        if lab[r, c] == 0: raise SystemExit("the sea point is on the coastline")
        sea = lab == lab[r, c]
        # the drawn coastline is two cells thick: give the sea its half back
        self.sea = ndimage.binary_dilation(sea, iterations=1)
        self.green = np.asarray(green) > 0
        print("  town map: sea %.0f%% of the box, green %.1f%%" % (100 * self.sea.mean(), 100 * self.green.mean()))

    def _at(self, a, X, Z, outside):
        c = np.floor((np.asarray(X) - self.x0) / RES).astype(int); r = np.floor((np.asarray(Z) - self.z0) / RES).astype(int)
        ok = (c >= 0) & (c < self.w) & (r >= 0) & (r < self.h)
        out = np.full(np.shape(X), False) if outside is None else np.array(outside, bool, copy=True)
        out[ok] = a[r[ok], c[ok]]
        return out

    def inside(self, X, Z):
        c = (np.asarray(X) - self.x0) / RES; r = (np.asarray(Z) - self.z0) / RES
        return (c >= 0) & (c < self.w) & (r >= 0) & (r < self.h)

    # outside the box the caller's own guess stands (bake.py: the elevation tiles' zero)
    def sea_at(self, X, Z, outside=None): return self._at(self.sea, X, Z, outside)
    def green_at(self, X, Z): return self._at(self.green, X, Z, None)

    def moorings(self, tree, keep_off, reach=420, seed=5):
        """[x, z, heading, length] for boats along the quays within `reach` m of the road (`tree`: its points)."""
        rng = np.random.default_rng(seed); out = []
        sea = lambda x, z: bool(self.sea_at(np.array([x]), np.array([z]))[0]) and bool(self.inside(np.array([x]), np.array([z]))[0])
        for q in self.quays:
            seg = np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])); s = np.r_[0, np.cumsum(seg)]; at = 3.0
            while at < s[-1] - 3:
                L = float(rng.choice([9, 11, 13, 16, 20, 26, 34], p=[.2, .22, .2, .16, .12, .07, .03])); beam = L * 0.27
                x = float(np.interp(at, s, q[:, 0])); z = float(np.interp(at, s, q[:, 1]))
                # the quay's direction across the boat's own width; where it turns a corner inside that width there is no berth
                e0 = np.array([np.interp(at - beam / 2, s, q[:, 0]), np.interp(at - beam / 2, s, q[:, 1])]); e1 = np.array([np.interp(at + beam / 2, s, q[:, 0]), np.interp(at + beam / 2, s, q[:, 1])])
                straight = np.hypot(*(e1 - e0)) / beam; tx, tz = (e1 - e0) / max(np.hypot(*(e1 - e0)), 1e-6)
                at += beam + 1.4
                if rng.random() < 0.22 or straight < 0.9: continue                       # an empty berth; a corner
                d = tree.query([x, z])[0]
                if d > reach: continue
                for nx, nz in ((-tz, tx), (tz, -tx)):
                    if not sea(x + nx * 4, z + nz * 4): continue
                    cx, cz = x + nx * (L / 2 + 1.2), z + nz * (L / 2 + 1.2)
                    # the whole hull on water with room past the bow, and a harbour (land again within 600 m), not open coast, and clear of the road
                    if not all(sea(cx + nx * a + tx * b, cz + nz * a + tz * b) for a in (-L / 2, 0, L / 2, L / 2 + 14) for b in (-beam / 2, beam / 2)): continue
                    if all(sea(x + nx * r, z + nz * r) for r in range(20, 600, 12)) or tree.query([cx, cz])[0] < keep_off + beam: continue
                    if any(np.hypot(cx - o[0], cz - o[1]) < (L + o[3]) * 0.5 for o in out): continue
                    out.append([cx, cz, float(np.arctan2(nx, nz)), L]); break
        return out
