// Run with @napi-rs/canvas and ImageMagick. Seeded paint erosion, lettering and tail board in a single indexed atlas.
import { createCanvas } from "@napi-rs/canvas";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const canvas = createCanvas(1024, 512),
  ctx = canvas.getContext("2d");
let seed = 95;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = Float32Array.from({ length: 65536 }, rand);
function cloud(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    v = (a, b) => noise[(a & 255) + 256 * (b & 255)];
  const row = (b) => v(i, b) * (1 - x + i) + v(i + 1, b) * (x - i);
  return row(j) * (1 - y + j) + row(j + 1) * (y - j);
}
const image = ctx.createImageData(1024, 512);
for (let y = 0; y < 512; y++)
  for (let x = 0; x < 1024; x++) {
    const grain = rand(),
      n = cloud(x / 34, y / 32) * 0.32 + cloud(x / 9, y / 11) * 0.28 + cloud(x / 4, y / 4) * 0.2 + grain * 0.2;
    const run = cloud(x / 5, y / 65),
      d = Math.min(x, 1024 - x, y, 310 - y);
    const edge = Math.max(0, 1 - d / 31) * (0.13 + 0.32 * run);
    const k =
      n * 0.48 +
      cloud(x / 61, y / 59) * 0.29 +
      run * 0.23 +
      edge +
      0.046 * Math.exp(-(((x - 330) / 10) ** 2)) +
      0.068 * Math.exp(-(((x - 588) / 8) ** 2));
    const rust = [111, 64, 49],
      dark = [65, 40, 33];
    let c = y < 310 ? (x < 330 ? [80, 89, 102] : x < 588 ? [82, 114, 72] : [61, 95, 120]) : [187, 113, 79];
    if (y < 310 && k > 0.618) c = k > 0.74 ? dark : rust;
    if (y >= 310 && n > 0.643) c = n > 0.69 ? dark : rust;
    if (y >= 320 && x < 520 && (x < 377 || y < 410)) continue;
    if (y >= 320 && x >= 520)
      c =
        k > 0.68 && n > 0.65
          ? rust
          : (x - 520 + Math.abs(x - 772) * 0.05 + (x < 772 ? 1 : -1) * y * 0.33 + 120) % 121 < 49
            ? [32, 25, 22]
            : [239, 173, 46];
    const f = 0.64 + 0.71 * n + 0.19 * (grain - 0.5);
    image.data.set([...c.map((v) => v * f), 255], (y * 1024 + x) * 4);
  }
ctx.putImageData(image, 0, 0);
function text(t, x, y, size, width) {
  ctx.font = "bold " + size + 'px "DejaVu Serif"';
  ctx.fillStyle = "#f2e6c5";
  ctx.textAlign = "center";
  ctx.fillText(t, x, y, width);
}
ctx.save();
ctx.translate(190, 501);
[..."TOW MATER"].forEach((c, i) => {
  ctx.save();
  ctx.rotate((i - 4) * 0.182);
  text(c, 0, -139, 35, 28);
  ctx.restore();
});
ctx.restore();
text("TOWING & SALVAGE", 190, 410, 16, 215);
text("Radiator Springs", 190, 457, 30, 315);
for (let i = 0; i < 3400; i++) ctx.clearRect(rand() * 374, 320 + rand() * 160, rand() * 3, rand() * 2);
ctx.fillStyle = "#231914";
ctx.fillRect(377, 328, 138, 75);
ctx.strokeStyle = "#eee1bc";
ctx.lineWidth = 3;
ctx.strokeRect(380, 331, 132, 69);
text("A-113", 446, 389, 46, 122);
execFileSync(
  "convert",
  [
    "png:-",
    "-strip",
    "-alpha",
    "on",
    "-channel",
    "A",
    "-threshold",
    "46%",
    "+channel",
    "+dither",
    "-colors",
    "224",
    "PNG8:" + fileURLToPath(new URL("hitch-art.png", import.meta.url)),
  ],
  { input: canvas.toBuffer("image/png") },
);
