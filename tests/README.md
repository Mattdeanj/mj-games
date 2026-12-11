# Tests

| Command | What it checks | Needs |
| --- | --- | --- |
| `npm run test:client` | `client/index.html` is freshly built from `client/src`, and its scripts parse | Node |
| `npm test` | Server rules and game engine (`server/tests`) | Node, project deps |
| `npm run test:e2e` | Browser checks: volley planner, phone tap-to-fire, pinch zoom, unit sheet, scenarios, threat zones | Playwright |
| `npm run test:odds` | Attack-card odds vs thousands of simulated attacks through the real rules | Playwright |
| `npm run soak` | CPU-vs-CPU games across every mode, looking for stalls and page errors | Playwright |
| `npm run bench:cpu` | Hard CPU with the tactics layer vs without it | Playwright |
| `npm run bench:levels` | One computer level against another (`LEVELS=5,4 GAMES=50`); prints who came out ahead | Playwright |
| `npm run balance` | Per-unit stats from CPU-vs-CPU games (see `BALANCE.md`) | Playwright |

## Browser tests

Playwright isn't a project dependency, so deploys stay lean. Install it locally once:

```sh
npm i --no-save playwright
npx playwright install chromium
```

Or point `CHROME_PATH` at an existing Chrome. Each script starts its own static
server (ports 3211–3213) that serves `client/index.html` with a test hook
(`window.__nw`) injected, so no game server is needed.

Useful environment variables:

- `SHOTS=/tmp/shots` saves screenshots (smoke checks, soak stalls)
- `ONLY='carrier|gauntlet'` limits the soak to matching scenarios
- `CONC`, `RUN_MS`, `STALL_MS`, `SPEED` tune the soak (time runs `SPEED`× faster)
- `GAMES`, `RUN_MS`, `MODE` tune the CPU benchmark
