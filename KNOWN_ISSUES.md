# Known Issues

## Phase 4 follow-ups

- The exact smoke-test step "Player 1 attacks Player 2 carrier after one move each" is not reachable on the current map and unit rules. Carriers begin too far apart, and the island chain blocks a direct east-west carrier approach on the first turn cycle.

- The current client attack UI only sends a single selected attacker in `attackerIds`, even though the server supports multi-unit attacks from the same tile. Multiplayer combat works, but coordinated same-tile combined attacks still need a dedicated selection flow.

- The winner banner includes a "Play Again?" prompt, but it currently routes players back to the lobby instead of resetting the same room into a fresh match. Rematch flow is deferred.

## Test suite

- 20 of the 92 server tests (13 in `phase1`, 7 in `phase3`) fail on the original `main` commit as well as on this branch. They look like stale expectations from later rule changes (for example, missing settings now default to random terrain rather than the fixed layout). They need re-baselining against the current rules rather than code fixes.

- `node_modules` is committed with macOS (darwin-arm64) native binaries for `esbuild`, `bcrypt`, and `better-sqlite3`, so `npm test` and `npm run dev` fail on Linux until `npm install` is re-run there.

## Online CPU seats

- CPU seats are simulated in a player's browser, not on the server. The server now picks a "CPU driver" for each room: the host by default, handing off to another connected player whose tab is visible if the host disconnects or backgrounds the tab (hidden tabs get their timers throttled or frozen). If every player in the room hides the tab, CPU turns still pause until someone returns.
