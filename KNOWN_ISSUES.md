# Known Issues

## Phase 4 follow-ups

- The exact smoke-test step "Player 1 attacks Player 2 carrier after one move each" is not reachable on the current map and unit rules. Carriers begin too far apart, and the island chain blocks a direct east-west carrier approach on the first turn cycle.

- The current client attack UI only sends a single selected attacker in `attackerIds`, even though the server supports multi-unit attacks from the same tile. Multiplayer combat works, but coordinated same-tile combined attacks still need a dedicated selection flow.

- The winner banner includes a "Play Again?" prompt, but it currently routes players back to the lobby instead of resetting the same room into a fresh match. Rematch flow is deferred.
