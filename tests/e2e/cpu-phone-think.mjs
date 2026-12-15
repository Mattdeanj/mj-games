/**
 * How long a computer fleet thinks per action on a phone: an all-computer game on a
 * 393x852 phone screen with the CPU slowed 4x (roughly an older iPhone), timing every
 * chooseCpuAction call from turn FROM to turn TO. Reports median, 90th percentile and worst.
 *
 *   LEVEL=5 GAMES=2 node tests/e2e/cpu-phone-think.mjs
 *   LEVEL=5 LAYOUT=open_ocean FLEETS=3 THROTTLE=6 node tests/e2e/cpu-phone-think.mjs
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const LEVEL = Number(process.env.LEVEL || 5);
const GAMES = Number(process.env.GAMES || 2);
const FLEETS = Number(process.env.FLEETS || 2);
const LAYOUT = process.env.LAYOUT || 'random';
const THROTTLE = Number(process.env.THROTTLE || 4);
const FROM = Number(process.env.FROM || 6);
const TO = Number(process.env.TO || 12);

const { server, url } = await startTestServer(Number(process.env.PORT || 3219));
const browser = await launchBrowser();
const all = [];

async function play(index) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(timeCompressionScript(20));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  const cdp = await ctx.newCDPSession(page);
  await page.evaluate(([level, fleets, layout]) => {
    window.__nw.run(`(() => { const inner = chooseCpuAction; window.__think = []; window.__thinkOn = false;
      chooseCpuAction = function (state, difficulty) { const t = performance.now(); const action = inner(state, difficulty);
        if (window.__thinkOn) window.__think.push(performance.now() - t); return action; }; })(); 1`);
    const seatModes = {};
    const cpuLevels = {};
    for (let seat = 1; seat <= fleets; seat += 1) { seatModes[seat] = 'cpu'; cpuLevels[seat] = level; }
    window.__nw.start({ opponentType: 'cpu', boardLayoutMode: layout, localPlayerCount: fleets, seatModes, cpuLevels }, { allCpu: true });
  }, [LEVEL, FLEETS, LAYOUT]);
  const turnNow = () => page.evaluate(() => ({ turn: window.__nw.state?.turn || 0, winner: window.__nw.state?.winner }));
  for (let i = 0; i < 3000; i += 1) {
    const snap = await turnNow();
    if (snap.winner || snap.turn >= FROM) break;
    await page.waitForTimeout(150);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.evaluate(() => { window.__thinkOn = true; });
  for (let i = 0; i < 6000; i += 1) {
    const snap = await turnNow();
    if (snap.winner || snap.turn > TO) break;
    await page.waitForTimeout(200);
  }
  const times = await page.evaluate(() => window.__think);
  const snap = await turnNow();
  console.log(`game ${index + 1}: ${times.length} choices to turn ${snap.turn}${snap.winner ? ' (won)' : ''}${errors.length ? ` errors=${errors.length} ${errors[0]}` : ''}`);
  all.push(...times);
  await ctx.close();
}

for (let index = 0; index < GAMES; index += 1) await play(index);
all.sort((a, b) => a - b);
const at = (p) => (all.length ? all[Math.min(all.length - 1, Math.floor(p * all.length))].toFixed(0) : '-');
console.log(`Level ${LEVEL}, ${FLEETS} fleets, ${LAYOUT}, CPU ${THROTTLE}x slower: ${all.length} choices, median ${at(0.5)} ms, 90% ${at(0.9)} ms, worst ${all.length ? all[all.length - 1].toFixed(0) : '-'} ms`);
await browser.close();
server.close();
