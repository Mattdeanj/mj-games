# Known Issues

## Open

- **The SQLite database is committed to git.** `data/naval_warfare.db` holds every account and its password hash, and it is tracked even though the deploy writes to it. Removing it from git needs care, because the deploy runs `git pull` in the same folder: once the file is untracked upstream, that pull either deletes the live database or aborts with "local changes would be overwritten". Safe procedure:
  1. On the server, back up the database: `cp data/naval_warfare.db ~/naval_warfare.db.bak`.
  2. Point `DB_PATH` in the server's `.env` at a path outside the repo (for example `/var/lib/naval-warfare/naval_warfare.db`), copy the backup there, and restart the service.
  3. Then run `git rm --cached data/naval_warfare.db`, add `data/*.db` to `.gitignore`, and commit. Later pulls can no longer touch the live data.

- **Online CPU seats pause if every player hides the tab.** CPU seats are simulated in a player's browser. The server hands them to whichever connected player has the game visible (preferring player 1), so co-op games keep going when one player leaves or switches tabs. If everyone backgrounds the tab, CPU turns wait until someone returns.

## Resolved

- 20 stale server tests were brought up to date with the current rules (random terrain by default, aircraft support range, ships tracking `movedThisTurn`, submarine counterattack immunity, explicit helicopter landing, shipyard-based repairs). All 93 tests pass.
- `node_modules` is no longer committed. It contained macOS-only native binaries that broke `npm test` and `npm run dev` on Linux. Run `npm install` after cloning; the deploy script already runs `npm ci`.
- Combined attacks: select a stack as a convoy, then click an enemy, and every ship in the convoy that can hit it fires together.
- **Play Again** on the winner banner starts a rematch with the same settings and players, both locally and online.
- The "Player 1 attacks Player 2 carrier after one move each" smoke-test step no longer applies to the current map and unit rules.
