// Offline authoring only. Generate each quality level from the same metric source.
import * as T from "three";
import { MeshBVH } from "three-mesh-bvh";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
export async function exportLevels(rig, model) {
  const tmp = mkdtempSync(tmpdir() + "/jl-");
  const pack = fileURLToPath(new URL("./node_modules/gltfpack/cli.js", import.meta.url));
  const destination = fileURLToPath(new URL("../../client/games/rig-hero/models/", import.meta.url));
  // Short-range occlusion only. Bake shell and wheel independently, since the wheel
  // rolls and steers. Rays include bezels, window seals, running boards and seat backs.
  function bake(root) {
    const objects = root.children.filter((o) => o.isMesh && !o.material.transparent);
    const combined = mergeGeometries(objects.map((o) => o.geometry));
    const tree = new MeshBVH(combined);
    const count = 30,
      ray = new T.Ray(),
      p = new T.Vector3(),
      normal = new T.Vector3();
    const dome = Array.from({ length: count }, (_, i) => {
      const z = (2 * (i + 0.5)) / count - 1,
        t = i * 2.399963,
        r = Math.sqrt(1 - z * z);
      return new T.Vector3(r * Math.cos(t), z, r * Math.sin(t));
    });
    for (const { material, geometry: g } of objects) {
      if (material.emissiveIntensity !== 1) continue;
      const { position, normal: n } = g.attributes;
      const colors = new Uint8Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        normal.fromBufferAttribute(n, i);
        ray.origin.copy(p).addScaledVector(normal, 0.0016);
        let total = 0,
          occluded = 0;
        for (const dir of dome) {
          const weight = dir.dot(normal);
          if (weight <= 0) continue;
          total += weight;
          ray.direction.copy(dir);
          const hit = tree.raycastFirst(ray, T.DoubleSide, 0.00025, 0.157);
          if (hit) occluded += weight * (1 - hit.distance / 0.157);
        }
        const occlusion = occluded / Math.max(total, 0.01);
        colors.fill(Math.round(255 * Math.pow(1 - 0.73 * occlusion, 1.25)), 3 * i, 3 * i + 3);
      }
      material.vertexColors = true;
      g.setAttribute("color", new T.BufferAttribute(colors, 3, true));
    }
  }
  try {
    for (const close of [false, true]) {
      const root = model(rig, close);
      if (!process.env.DRAFT) {
        bake(root.getObjectByName("Body"));
        bake(root.getObjectByName("FL"));
      }
      const glb = await new GLTFExporter().parseAsync(root, { binary: true });
      const source = tmp + "/source.glb";
      writeFileSync(source, Buffer.from(glb));
      const levels = close
        ? [["-close", 1]]
        : [
            ["", rig.id === "lexus-gx" ? 0.89 : rig.id === "ford-bronco" ? 0.71 : 0.77],
            ["-far", rig.id === "ford-bronco" ? 0.227 : 0.26],
            ["-distant", rig.id === "ford-bronco" ? 0.074 : 0.083],
          ];
      for (const [suffix, factor] of levels) {
        const output = destination + rig.id + suffix + ".glb";
        execFileSync(process.execPath, [
          pack,
          "-i",
          source,
          "-o",
          output,
          "-cc",
          "-ce",
          "ext",
          "-kn",
          "-km",
          "-vpf",
          "-vp",
          "16",
          "-vn",
          "12",
          ...(factor === 1
            ? []
            : ["-si", String(factor), "-se", factor > 0.5 ? "0.001" : "0.01", "-sp", ...(factor > 0.5 ? [] : ["-sa"])]),
        ]);
        const bytes = readFileSync(output),
          data = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
        const triangles = data.nodes.reduce(
          (a, n) =>
            a + (n.mesh == null ? 0 : data.meshes[n.mesh].primitives.reduce((b, p) => b + data.accessors[p.indices].count / 3, 0)),
          0,
        );
        console.log(output.split("/").pop(), bytes.length, triangles);
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
