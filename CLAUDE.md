# Naval Warfare: notes for Claude

A turn-based naval strategy game played mostly on an iPhone (portrait, sometimes
landscape, often as a home-screen app). Express + Socket.IO server in TypeScript,
a vanilla-JS client built by concatenation. Pushing to `main` auto-deploys to the
live site, so `main` must always work.

## Layout
- `client/src/index.html`, `client/src/styles/*.css`, `client/src/app/*.js`.
  The build concatenates styles and scripts in filename order into `client/index.html`.
  All app scripts share one closure: function declarations are visible everywhere.
- `shared/naval-extras.js`: rules shared by client and server (UMD: `NavalExtras` on
  the client, `navalExtras` on the server; its types are declared in `server/gameEngine.ts`).
- `server/gameEngine.ts` mirrors the client engine (`client/src/app/14-local-engine.js`):
  a rule change must land in both.
- The computer opponents: `client/src/app/15*.js`. Each computer fleet has its own level, 1 to 5
  (`settings.cpuLevels` / `state.cpuLevels` by seat; a seat without one uses the game-wide
  `cpuDifficulty`). 1 to 3 are Easy, Medium and Hard; 4 and 5 add the look-ahead in
  `15e-cpu-elite.js`. Measure a change with `node tests/e2e/level-bench.mjs` (`LEVELS=5,3 GAMES=50`):
  results swing about 6 games per 100, so don't judge on fewer.
- `rules/units.json`: unit stats. `client/src/styles/11-mechanical.css` is the current
  theme (dark "hardware key" look); `12-mj-games.css` (the MJ Games game switcher) loads after it.
- The site is **MJ Games** and hosts a second game, Mud, Steel, and Glory, at
  `client/games/mud-steel-glory/` (a standalone page, not part of the build). Plan and
  decisions: `docs/mj-games.md`.

- A third game, Rig Hero (the driving game on real trail terrain), is at `client/games/rig-hero/`
  (standalone, not part of the build). How it is made and checked: `docs/rig-hero.md`.

- Offline copy of both games as a claude.ai artifact (no server: vs computer and pass & play):
  `tools/artifact-build.mjs`; when and how to republish: `docs/hourly-plan.md` "Offline copy".

## Build and verify (all must pass before pushing)
```
node tools/build_client.mjs            # rebuild client/index.html (commit it)
node tests/check-client-syntax.mjs     # client parses
npx tsc --noEmit -p .                  # types
TS_NODE_TRANSPILE_ONLY=1 node -r ./tests/server-test-shim.cjs -r ts-node/register --test server/tests/*.test.ts
node tests/e2e/ui-smoke.mjs            # phone + desktop UI checks ("All UI checks passed.")
node tests/e2e/full-game.mjs           # lobby -> game -> end report on a phone ("Full game test passed")
node tests/e2e/board-patch.mjs         # after changing the board or its decorators ("Board patch check passed.")
node tests/e2e/engine-parity.mjs       # after a combat rule change: client and server engines agree ("Engine parity check passed.")
node tests/e2e/targeting-parity.mjs    # after a targeting/range/dice change: both engines agree ("Targeting parity check passed.")
node tests/e2e/movement-parity.mjs     # after a movement/stacking/transport change: both engines agree ("Movement parity check passed.")
node tests/e2e/postmove-parity.mjs     # after a change to what a move sets off (mines, boarding, flags, resources): both engines agree ("Post-move parity check passed.")
node tests/e2e/winner-parity.mjs      # after a change to how a game is won: both engines agree ("Winner parity check passed.")
node tests/e2e/zombie-parity.mjs       # after a change to zombie mode or an attack path: both engines agree ("Zombie parity check passed.")
node tests/e2e/text-fit.mjs            # after a visual change: no text out of its box on phones, landscape, desktop ("Text fit check passed.")
node tests/e2e/offline-update.mjs      # after a change to the site's offline worker (tools/offline-worker.js): updates show on the first open ("Offline update check passed.")
```
- The shim stubs `bcrypt` / `better-sqlite3` (native modules) for the server tests.
- Playwright and Chrome: if `playwright` isn't resolvable, set
  `PLAYWRIGHT_MODULE=/opt/node22/lib/node_modules/playwright/index.mjs` and/or
  `CHROME_PATH=/usr/bin/google-chrome`.
- Ad-hoc browser checks: `startTestServer` in `tests/e2e/harness.mjs` serves the client
  with `?hook=1` exposing `window.__nw` (`start(settings)`, `run(code)` evaluates inside
  the app closure, `state`). Check phones at 393x852 and 393x660, with `isMobile`.

## Rules for changes
- Never commit secrets or data: `data/` (DB, VAPID keys, backups) is ignored; keep it so.
- Commit messages end with the attribution lines the session gives you.
- Gameplay rules and balance (unit stats, costs, ranges, dice, win conditions) are the
  owner's decisions. Don't change them unprompted; propose them in `docs/polish-backlog.md`.
- Keep the mechanical theme consistent: dark panels, light text, amber primary keys.
  Text must stay readable (contrast >= 4.5:1 for body text).
- Phone first: nothing may cover the board in portrait (see `22h-board-fit.js`).
- Respect `prefers-reduced-motion` for new animation.

## The polish agent
A scheduled task runs every hour to make the game feel like a polished product.
Its working files:
- `docs/polish-backlog.md`: the idea list. Each run takes a batch: two or three related
  items (or one substantial one), plus any better ideas it finds, and ticks them off or
  notes progress. The owner prefers bigger bites over single minor fixes.
- `docs/polish-log.md`: one entry per run: what changed, how it was verified, or why
  nothing shipped.
