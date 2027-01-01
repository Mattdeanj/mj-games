"""The light models of the cars that keep yours company in the racing, demolition and heist menus (js/co-stars.js):
client/games/rig-hero/models/<id>-menu.glb, about 30,000 triangles and a few hundred KB each, made from the rig's own model.

  npm install --ignore-scripts gltfpack        (in an empty folder outside the repository)
  python3 tools/rig-hero/menu-cars.py THAT_FOLDER/node_modules/.bin/gltfpack [id ...]

Make them again after a car's own model has changed. Needs Pillow, for the cars with a picture on them."""
import io, json, struct, subprocess, sys, tempfile
from pathlib import Path

MODELS = Path(__file__).resolve().parents[2] / "client/games/rig-hero/models"
# how much of each model is kept: what leaves it near 30,000 triangles
SHARE = {"porsche-gt3-rs": 0.17, "corvette-zr1x": 0.19, "toyota-supra-mk4": 0.32, "grave-digger": 0.45, "chevy-k5": 0.18, "aston-db5": 0.35, "tumbler": 0.60}
PICTURE = 768  # the longest side of a picture on the bodywork, in points


def small_pictures(data):
    """The same model with its pictures made smaller: each new one goes at the end of the file, and gltfpack leaves the old one out."""
    size = struct.unpack("<I", data[12:16])[0]
    doc, blob = json.loads(data[20:20 + size]), bytearray(data[28 + size:])
    from PIL import Image
    for image in doc.get("images", []):
        view = doc["bufferViews"][image["bufferView"]]
        at = view.get("byteOffset", 0)
        picture = Image.open(io.BytesIO(bytes(blob[at:at + view["byteLength"]])))
        picture.thumbnail((PICTURE, PICTURE), Image.LANCZOS)
        out, clear = io.BytesIO(), picture.mode in ("RGBA", "LA", "P")
        picture.save(out, "PNG", optimize=True) if clear else picture.convert("RGB").save(out, "JPEG", quality=82)
        image["mimeType"] = "image/png" if clear else "image/jpeg"
        blob += b"\0" * (-len(blob) % 4)
        view["byteOffset"], view["byteLength"] = len(blob), out.tell()
        blob += out.getvalue()
    blob += b"\0" * (-len(blob) % 4)
    doc["buffers"][0]["byteLength"] = len(blob)
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    return (b"glTF" + struct.pack("<II", 2, 28 + len(text) + len(blob)) + struct.pack("<II", len(text), 0x4E4F534A) + text
            + struct.pack("<II", len(blob), 0x004E4942) + blob)


def main(pack, ids):
    for rig in ids or SHARE:
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "in.glb"
            source.write_bytes(small_pictures((MODELS / f"{rig}.glb").read_bytes()))
            out = MODELS / f"{rig}-menu.glb"
            subprocess.run([pack, "-i", source, "-o", out, "-cc", "-ce", "ext", "-kn", "-km", "-vpf", "-vp", "16", "-vn", "12",
                            "-si", f"{SHARE[rig]:.2f}", "-se", "0.01", "-sa", "-sp"], check=True)
            print(rig, out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
