/**
 * Shared helpers for the browser tests: a tiny static server that serves the
 * built client with a test hook (window.__nw) injected, plus a Playwright
 * launcher and a time-compression script so CPU games play out fast.
 *
 * Playwright is not a project dependency (deploys stay lean). Install it once:
 *   npm i --no-save playwright && npx playwright install chromium
 * or point CHROME_PATH at an existing Chrome/Chromium.
 */
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const TYPES = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
};

/** Test hook exposed to the page as window.__nw (only when the URL has ?hook=1). */
const HOOK = `
      window.__nw = {
        get state() { return currentGameState; },
        get debug() {
          return { cpuThinking, hasCpuTimer: Boolean(cpuTurnTimer), combat: combatResolutionAnimationActive,
            cpu: localCpuPlayerNumbers, ctrl: localControlledPlayerNumbers, actionCount: cpuPhaseActionCount,
            queued: Boolean(queuedGameStateApplication) };
        },
        start(settings, opts = {}) {
          const merged = normalizeGameSetupSettings({ ...DEFAULT_GAME_SETUP_SETTINGS, ...settings });
          gameSetupSettings = merged;
          startLocalGame(undefined, merged);
          if (opts.allCpu) {
            localCpuPlayerNumbers = getLocalPlayerNumbers(gameSetupSettings);
            localControlledPlayerNumbers = [];
            scheduleCpuTurnIfNeeded();
          }
          return { cpu: localCpuPlayerNumbers, ctrl: localControlledPlayerNumbers, settings: gameSetupSettings };
        },
        run(code) { return eval(code); },
        endHumanTurn() {
          if (currentGameState && !currentGameState.winner && !combatResolutionAnimationActive
            && localControlledPlayerNumbers.includes(currentGameState.activePlayer)) {
            applyLocalEndTurn();
            return true;
          }
          return false;
        },
      };
`;

export function startTestServer(port = Number(process.env.PORT || 3200)) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/' || pathname === '/index.html') {
      let html = readFileSync(process.env.CLIENT_HTML || path.join(ROOT, 'client/index.html'), 'utf8').replaceAll('__APP_BASE_PATH__', '');
      if (url.searchParams.has('hook')) {
        const anchor = '      hydrateLobbySettings();\n      hydratePersistedAuth();';
        const index = html.lastIndexOf(anchor);
        if (index < 0) {
          res.writeHead(500);
          res.end('test hook anchor missing');
          return;
        }
        html = html.slice(0, index) + HOOK + html.slice(index);
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
      return;
    }
    if (pathname === '/offline-sw.js') {
      // The real offline worker needs the app server's file list; tests run without it.
      res.writeHead(200, { 'content-type': 'application/javascript' });
      res.end('// offline copy disabled in tests\n');
      return;
    }
    if (pathname === '/socket.io/socket.io.js') {
      const client = path.join(ROOT, 'node_modules/socket.io/client-dist/socket.io.js');
      res.writeHead(existsSync(client) ? 200 : 404, { 'content-type': 'application/javascript' });
      res.end(existsSync(client) ? readFileSync(client) : '');
      return;
    }
    let file = path.join(ROOT, pathname);
    // Like the real server's static files: a folder serves its index.html.
    if (file.startsWith(ROOT) && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(port, () => resolve({ server, url: `http://localhost:${port}` })));
}

export async function launchBrowser() {
  let playwright;
  try {
    playwright = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  } catch (error) {
    console.error('Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium');
    process.exit(2);
  }
  const chromium = playwright.chromium || playwright.default?.chromium;
  const executablePath = process.env.CHROME_PATH || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  return chromium.launch({ executablePath, args: ['--no-sandbox'] });
}

/** Speeds up timers and Web Animations so CPU-vs-CPU games run quickly. */
export function timeCompressionScript(speed = 20) {
  return `(() => {
    const SPEED = ${speed};
    const st = window.setTimeout.bind(window);
    window.setTimeout = (fn, ms = 0, ...a) => st(fn, Math.max(0, (Number(ms) || 0) / SPEED), ...a);
    const si = window.setInterval.bind(window);
    window.setInterval = (fn, ms = 0, ...a) => si(fn, Math.max(1, (Number(ms) || 0) / SPEED), ...a);
    const an = Element.prototype.animate;
    Element.prototype.animate = function (k, o) {
      if (typeof o === 'number') o = o / SPEED;
      else if (o && typeof o === 'object') { o = { ...o }; ['duration', 'delay', 'endDelay'].forEach((f) => { if (typeof o[f] === 'number') o[f] /= SPEED; }); }
      return an.call(this, k, o);
    };
  })();`;
}
