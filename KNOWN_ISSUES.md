# Known Issues

## Open

- **Online CPU seats pause if every player hides the tab.** CPU seats are simulated in a player's browser. The server hands them to whichever connected player has the game visible (preferring player 1), so co-op games keep going when one player leaves or switches tabs. If everyone backgrounds the tab, CPU turns wait until someone returns.

## Resolved

- 20 stale server tests were brought up to date with the current rules (random terrain by default, aircraft support range, ships tracking `movedThisTurn`, submarine counterattack immunity, explicit helicopter landing, shipyard-based repairs). All 93 tests pass.
- The database is no longer committed. The deploy script moves the old live copy into `data/backup-<time>/` the first time it runs after this change, and the app starts with a fresh database (register a new account).
- `node_modules` is no longer committed. It contained macOS-only native binaries that broke `npm test` and `npm run dev` on Linux. Run `npm install` after cloning; the deploy script already runs `npm ci`.
- Combined attacks: select a stack as a convoy, then click an enemy, and every ship in the convoy that can hit it fires together.
- **Play Again** on the winner banner starts a rematch with the same settings and players, both locally and online.
- The "Player 1 attacks Player 2 carrier after one move each" smoke-test step no longer applies to the current map and unit rules.
