// node tools/msg-single.mjs [output.html] — portable solo/pass-and-play edition.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "msg-"));
const output = process.argv[2] || "MSG-Fleet.html";
try {
  const builder = fileURLToPath(new URL("./msg-standalone.mjs", import.meta.url));
  execFileSync(process.execPath, [builder, path.join(tmp, "game")], { env: { ...process.env, MSG_TABS_HOME: "" } });
  const root = path.join(tmp, "game");
  const read = file => fs.readFileSync(path.join(root, file), "utf8");
  const uri = file => "data:image/" + (file.endsWith(".svg") ? "svg+xml" : "webp") +
    ";base64," + fs.readFileSync(path.join(root, file)).toString("base64");
  const data = createRequire(import.meta.url)(path.join(root, "js/data.js"));
  const images = Object.fromEntries([...data.trails, ...data.rigs, ...Object.values(data.gear)].map(r => [r.art, uri(r.art)]));
  const html = read("index.html")
    .replace("assets/icon.svg", () => uri("assets/icon.svg"))
    .replace(/<link rel="stylesheet" href="([^"]+)"\s*\/>/g, (_, file) => "<style>" + read(file) + "</style>")
    .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => {
      let code = read(file).replace('"assets/atlas.webp"', () => JSON.stringify(uri("assets/atlas.webp")));
      if (file === "js/data.js") {
        code += `\n(function (images) {
          MSGData.rigs.concat(MSGData.trails, Object.values(MSGData.gear)).forEach(function (r) { r.art = images[r.art]; });
        })(${JSON.stringify(images)});`;
      }
      return "<script>\n" + code.replace(/<\/script/gi, "<\\/script") + "\n</script>";
    });
  fs.writeFileSync(output, html);
  console.log(output, Buffer.byteLength(html), "bytes");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
