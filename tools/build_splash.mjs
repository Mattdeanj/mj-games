// Home-screen launch screens for iPhone: without them iOS shows a blank white screen
// while the app loads. Dark navy (the manifest's background colour), the app icon and
// "MJ GAMES" in amber, at each current iPhone's portrait screen size.
// Writes client/assets/app-icon/splash/splash-<w>x<h>.png and prints the <link> tags
// that client/src/index.html carries.
// Usage: node tools/build_splash.mjs   (needs Playwright + Chrome, like the tests)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = path.join(repo, 'client/assets/app-icon');
const out = path.join(iconDir, 'splash');
fs.mkdirSync(out, { recursive: true });

// CSS points and pixel ratio of each iPhone screen (portrait).
export const SPLASH_SCREENS = [
  [320, 568, 2], // SE (1st), 5s
  [375, 667, 2], // SE (2nd/3rd), 8
  [414, 736, 3], // 8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 16
  [430, 932, 3], // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  [402, 874, 3], // 16 Pro
  [440, 956, 3], // 16 Pro Max
];

const icon = fs.readFileSync(path.join(iconDir, 'icon.svg'), 'utf8');
const page = (w, h) => `<!doctype html><html><head><style>
  html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; }
  body { display: grid; place-items: center; background: #0b1624; }
  .mark { display: grid; justify-items: center; gap: ${Math.round(w * 0.06)}px; transform: translateY(-${Math.round(h * 0.04)}px); }
  .icon { width: ${Math.round(w * 0.3)}px; height: ${Math.round(w * 0.3)}px; border-radius: 22%; overflow: hidden;
    box-shadow: 0 0 0 1px rgba(243, 181, 74, 0.45); }
  .icon svg { width: 100%; height: 100%; display: block; }
  .name { font: 700 ${Math.round(w * 0.05)}px ui-monospace, 'DejaVu Sans Mono', Menlo, monospace; letter-spacing: 0.3em;
    margin-right: -0.3em; color: #f3b54a; }
</style></head><body><div class="mark"><div class="icon">${icon}</div><div class="name">MJ GAMES</div></div></body></html>`;

const pw = process.env.PLAYWRIGHT_MODULE || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(pathToFileURL(pw).href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const links = [];
for (const [w, h, ratio] of SPLASH_SCREENS) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: ratio });
  const tab = await context.newPage();
  await tab.setContent(page(w, h));
  const file = `splash-${w * ratio}x${h * ratio}.png`;
  await tab.screenshot({ path: path.join(out, file), type: 'png' });
  await context.close();
  links.push(`    <link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" href="__APP_BASE_PATH__/client/assets/app-icon/splash/${file}" />`);
}
await browser.close();
// A flat background and a small palette keep each file around 35 KB (only the matching
// one is downloaded, when the app is added to the home screen).
const quantize = spawnSync('python3', ['-c', `
from PIL import Image
import glob
for f in glob.glob(${JSON.stringify(path.join(out, '*.png'))}):
    Image.open(f).convert('RGB').quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f, optimize=True)
`], { stdio: 'inherit' });
if (quantize.status !== 0) console.error('PIL not available: the launch screens were left unquantized (about 110 KB each).');
console.log(links.join('\n'));
