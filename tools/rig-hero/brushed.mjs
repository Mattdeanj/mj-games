// Brushed stainless steel for a model file: a fine grain drawn here as a normal and a roughness map, and packed into the
// GLB for its Paint. The Paint must carry uv: u along the grain, v across it. Used by the Cybertruck and the DeLorean.
import zlib from "node:zlib";
const { PI, sin, min, max, hypot } = Math;

// Fine grain running the length of the truck: each row of the map is its own streak.
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4),
      body = Buffer.concat([Buffer.from(type), data]),
      crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
export function brushed({ rough: base = 0.38, vary = 0.05 } = {}) {
  const n = 256,
    hgt = new Float32Array(n * n);
  let seed = 20241;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < n; y++) {
    const level = rnd(),
      waves = [1, 2, 3, 5, 8].map((f) => [f, rnd() * 2 * PI, (rnd() * 0.5) / f]);
    for (let x = 0; x < n; x++) {
      let hh = level;
      for (const [f, ph, amp] of waves) hh += amp * sin((x / n) * 2 * PI * f + ph);
      hgt[y * n + x] = hh;
    }
  }
  // Soften row to row a little so the grain is streaks, not noise.
  const soft = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) soft[y * n + x] = 0.5 * hgt[y * n + x] + 0.25 * (hgt[((y + 1) % n) * n + x] + hgt[((y + n - 1) % n) * n + x]);
  const normal = Buffer.alloc(n * n * 3),
    rough = Buffer.alloc(n * n * 3);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        dx = (soft[y * n + ((x + 1) % n)] - soft[y * n + ((x + n - 1) % n)]) * 0.6,
        dy = (soft[((y + 1) % n) * n + x] - soft[((y + n - 1) % n) * n + x]) * 1.5;
      const l = hypot(dx, dy, 1);
      normal[i * 3] = 128 - (127 * dx) / l;
      normal[i * 3 + 1] = 128 - (127 * dy) / l;
      normal[i * 3 + 2] = 128 + 127 / l;
      rough[i * 3] = 255;
      rough[i * 3 + 1] = max(0, min(255, 255 * (base + vary * (soft[i] - 0.5)))); // roughness
      rough[i * 3 + 2] = 255; // metal
    }
  return { normal: png(n, n, normal), rough: png(n, n, rough) };
}
// Pack the maps into the exported file and point the stainless at them.
export function withMaps(glb, maps, { color = [0.6, 0.62, 0.64, 1], grain = 0.14 } = {}) {
  const jsonLen = glb.readUInt32LE(12),
    json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  let bin = glb.subarray(20 + jsonLen + 8);
  const add = (data) => {
    const pad = (4 - (bin.length % 4)) % 4;
    bin = Buffer.concat([bin, Buffer.alloc(pad), data]);
    json.bufferViews.push({ buffer: 0, byteOffset: bin.length - data.length, byteLength: data.length });
    return json.bufferViews.length - 1;
  };
  json.images = [{ bufferView: add(maps.normal), mimeType: "image/png" }, { bufferView: add(maps.rough), mimeType: "image/png" }];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  json.textures = [{ sampler: 0, source: 0 }, { sampler: 0, source: 1 }];
  const paint = json.materials.find((m) => m.name === "Paint");
  paint.pbrMetallicRoughness = { baseColorFactor: color, metallicFactor: 1, roughnessFactor: 1, metallicRoughnessTexture: { index: 1 } };
  paint.normalTexture = { index: 0, scale: grain };
  delete paint.extensions;
  const pad = (4 - (bin.length % 4)) % 4;
  bin = Buffer.concat([bin, Buffer.alloc(pad)]);
  json.buffers[0].byteLength = bin.length;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12),
    jh = Buffer.alloc(8),
    bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  jh.writeUInt32LE(text.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, text, bh, bin]);
}
