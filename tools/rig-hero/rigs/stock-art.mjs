// Printed vinyl and tyre lettering share one transparent, mipmapped atlas.
// Regenerate the PNG with inkscape stock-art.svg -o stock-art.png (strip metadata).
import fs from "node:fs";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function vinyl(look = {}) {
  const pieces = [];
  function add([x, y, w, h], cols, rows, surface) {
    const g = new T.PlaneGeometry(1, 1, cols, rows),
      { position: p, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = 1 - uv.getY(i);
      p.setXYZ(i, ...surface(u, v));
      uv.setXY(i, (x + w * u) / 2048, (y + h * v) / 1024);
    }
    g.computeVertexNormals();
    pieces.push(g);
  }
  function mesh() {
    return new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({
        name: "Vinyl",
        roughness: 0.39,
        side: T.DoubleSide,
        alphaTest: 0.46,
        ...look,
      }),
    );
  }
  return { add, mesh };
}

// Node's GLTFExporter has no canvas. Attach the lossless artwork before meshopt packing.
export const prepareGLB = (glb) => embedArt(glb, new URL("stock-art.png", import.meta.url));
// The same for any rig's sheet (rigs/hitch.mjs has its own).
export function embedArt(glb, sheet) {
  const len = glb.readUInt32LE(12),
    j = JSON.parse(glb.subarray(20, 20 + len));
  const png = fs.readFileSync(sheet);
  const bin = glb.subarray(28 + len),
    pad = Buffer.alloc(-png.length & 3);
  j.images = [{ bufferView: j.bufferViews.length, mimeType: "image/png" }];
  j.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: png.length });
  j.textures = [{ source: 0 }];
  for (const m of j.materials) if (["Vinyl","Patina","Oxide"].includes(m.name)) m.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  const size = (j.buffers[0].byteLength = bin.length + png.length + pad.length);
  const json = Buffer.from(JSON.stringify(j)),
    text = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const head = Buffer.from(glb.subarray(0, 20)),
    chunk = Buffer.from(glb.subarray(20 + len, 28 + len));
  head.writeUInt32LE(28 + text.length + size, 8);
  head.writeUInt32LE(text.length, 12);
  chunk.writeUInt32LE(size, 0);
  return Buffer.concat([head, text, chunk, bin, png, pad]);
}
