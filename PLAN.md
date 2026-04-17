# Naval Warfare: Strike Groups — AI Build Spec & Phasing Guide

## Purpose

This document is a phased build specification for **Naval Warfare: Strike Groups**, a browser-based 2-player naval strategy game. It is written to be handed directly to an AI coding assistant (Claude Code or equivalent). Each phase is self-contained, testable, and produces a working game state before the next phase begins.

**Stack:**
- Frontend: Vanilla TypeScript + HTML/CSS (single file per phase, no build step)
- Backend: Node.js + TypeScript + Socket.IO
- Database: SQLite via `better-sqlite3`
- Rules/balance: `rules/` directory with JSON config files

> **Database: SQLite (not PostgreSQL)**
> We are using SQLite via the `better-sqlite3` package instead of PostgreSQL.
> Rationale: SQLite is a single file, requires no separate server process, handles
> concurrent writes correctly for a single-server multiplayer game, and is trivially
> portable. We keep active game state in memory (`roomManager`) for speed, and write
> to SQLite only for persistence (server restarts, rejoin support).
> The schema is identical to the original PostgreSQL design — only the driver changes.

**Guiding principle:** Build the smallest playable slice first. Add complexity only after each phase is confirmed working.

***

## File Structure (Final Target)

```
naval-warfare/
├── server/
│   ├── index.ts              # Entry point, Express + Socket.IO
│   ├── gameEngine.ts         # Pure game logic (no I/O)
│   ├── roomManager.ts        # Lobby and session management
│   ├── db.ts                 # Database connection and queries
│   └── types.ts              # Shared TypeScript types
├── client/
│   ├── index.html            # Main HTML shell
│   ├── game.ts               # Client game loop and rendering
│   ├── socket.ts             # Socket.IO client wrapper
│   └── ui.ts                 # Grid rendering, highlights, menus
├── rules/
│   ├── units.json            # All unit stats (HP, move, attack, cost)
│   ├── map.json              # Island positions, values, starting setup
│   └── config.json           # Global tuning knobs (dice odds, etc.)
├── shared/
│   └── types.ts              # Types shared between client and server
└── package.json
```

**Why this structure:** The `rules/` directory is the most important part. During playtesting, you should be able to change any number, range, or cost by editing a JSON file — not touching TypeScript. The `gameEngine.ts` file reads from `rules/` and should have zero hardcoded game values.

***

## Rules Directory (Build This First)

Before writing any game logic, create these three files. All game code will read from them.

### `rules/units.json`

```json
{
  "carrier": {
    "hp": 5, "move": 2, "range": 4, "attackDice": 1, "cost": 20,
    "canAttackAir": true, "canAttackSub": true, "counterattackDice": 1
  },
  "destroyer": {
    "hp": 2, "move": 4, "range": 4, "attackDice": 1, "cost": 3,
    "isEscort": true, "counterattackDice": 1
  },
  "submarine": {
    "hp": 2, "move": 3, "range": 8, "attackDice": 2, "cost": 5,
    "canAttackAir": false, "counterattackVsAircraft": false, "counterattackDice": 1
  },
  "amphibious": {
    "hp": 3, "move": 3, "cost": 10,
    "waterAttackDice": 1, "waterAttackRange": 1,
    "landAttackDice": 4, "landAttackRange": 1,
    "canCapture": true, "counterattackDice": 1
  },
  "plane": {
    "hp": 1, "move": 10, "range": 1, "attackDice": 1, "cost": 2,
    "isAircraft": true, "canSplitMove": true, "counterattackDice": 1
  },
  "helicopter": {
    "hp": 1, "move": 6, "range": 1, "attackDice": 2, "cost": 3,
    "isAircraft": true, "canSplitMove": true, "counterattackDice": 1
  },
  "tower": {
    "hp": 2, "range": 5, "attackDice": 1, "cost": 3,
    "isStructure": true, "canAttackSub": false, "counterattackDice": 0
  }
}
```

### `rules/map.json`

```json
{
  "gridSize": 9,
  "islands": [
    { "row": 4, "col": 1, "value": 1 },
    { "row": 4, "col": 2, "value": 1 },
    { "row": 4, "col": 3, "value": 2 },
    { "row": 4, "col": 4, "value": 3 },
    { "row": 4, "col": 5, "value": 2 },
    { "row": 4, "col": 6, "value": 1 },
    { "row": 4, "col": 7, "value": 1 },
    { "row": 2, "col": 4, "value": 2 },
    { "row": 6, "col": 4, "value": 2 },
    { "row": 3, "col": 3, "value": 2 },
    { "row": 3, "col": 5, "value": 2 },
    { "row": 5, "col": 3, "value": 2 },
    { "row": 5, "col": 5, "value": 2 }
  ],
  "shipyards": [
    { "player": 1, "row": 4, "col": 0 },
    { "player": 2, "row": 4, "col": 8 }
  ],
  "startingUnits": {
    "player1": [
      { "type": "carrier", "row": 4, "col": 0 },
      { "type": "amphibious", "row": 4, "col": 0 }
    ],
    "player2": [
      { "type": "carrier", "row": 4, "col": 8 },
      { "type": "amphibious", "row": 4, "col": 8 }
    ]
  },
  "startingResources": 2,
  "carrierStartingPlanes": 3,
  "amphStartingHelicopters": 1
}
```

### `rules/config.json`

```json
{
  "diceHitChance": 0.5,
  "maxUnitsPerTile": 3,
  "repairCostPerHp": 1,
  "shipyardIncomePerTurn": 1,
  "islandCaptureRequiresAmphibious": true,
  "counterattackEnabled": true,
  "convoyMovesAtSlowestSpeed": true
}
```

***

## Phase 1 — Local Prototype (No Server, No Multiplayer)

**Goal:** Two players pass-and-play on the same screen. Verify game logic is correct before adding networking.

**What to build:**
- 9x9 grid rendered in HTML/CSS
- Click a unit → highlight valid movement tiles (based on `move` stat from `units.json`)
- Click highlighted tile → move unit
- Click enemy unit → resolve attack (dice system, see Combat section below)
- Turn indicator: "Player 1's Turn" / "Player 2's Turn"
- Resource counter per player
- Basic build menu (spend resources to place a unit at shipyard)
- Win condition check after every action: if carrier HP ≤ 0, display winner

**What NOT to build yet:**
- Supply chains / BFS (Phase 3)
- Convoy system (Phase 3)
- Island capture (Phase 2)
- Networking (Phase 4)
- Authentication (Phase 4)

### Combat — Explicit Implementation

The AI must implement combat exactly as follows. Do not simplify.

```
ATTACK RESOLUTION:
1. Count total attackDice of all attacking units on tile
2. For each die: roll Math.random(). If >= 0.5, it's a HIT (+1 damage). If < 0.5, MISS.
3. Apply total damage to target: target.hp -= totalDamage
4. If target.hp <= 0, remove unit from game state

COUNTERATTACK (happens after every attack, unless exception applies):
1. Defender rolls 1 die (same dice logic as above)
2. Apply damage to attacker
3. EXCEPTIONS — no counterattack if:
   - Attacker is aircraft AND defender is submarine
   - Defender is a tower (counterattackDice: 0 in units.json)
4. If attacker hp <= 0 from counterattack, remove from game state

ESCORT RULE (check before applying damage):
- If target tile has a destroyer in it, ALL incoming damage goes to destroyers first
- If multiple destroyers on tile, split damage evenly (round up on first destroyer)
- Only after all destroyers are destroyed does damage overflow to other units
```

### Game State Shape (TypeScript)

Tell the AI to use this exact shape for the game state object:

```typescript
type UnitType = 'carrier' | 'destroyer' | 'submarine' | 'amphibious' | 'plane' | 'helicopter' | 'tower';

interface Unit {
  id: string;           // unique: e.g. "p1-carrier-0"
  type: UnitType;
  owner: 1 | 2;
  hp: number;
  maxHp: number;
  row: number;
  col: number;
  cargo: number;        // resources being carried
  hasActed: boolean;    // reset to false at start of each turn
  isAircraft: boolean;
}

interface Island {
  row: number;
  col: number;
  value: number;
  owner: 1 | 2 | null;
  hasDock: boolean;
  hasTower: boolean;
  storedResources: number;
}

interface GameState {
  turn: number;
  activePlayer: 1 | 2;
  phase: 'resource' | 'action' | 'build';
  players: {
    1: { bank: number };
    2: { bank: number };
  };
  units: Unit[];
  islands: Island[];
  grid: number[][];     // 9x9 array, value = 0 (water) or 1 (island)
  log: string[];        // human-readable event log for debugging
  winner: 1 | 2 | null;
}
```

### Movement — Explicit Implementation

```
MOVEMENT VALIDATION (called when player clicks a unit):
1. Get unit's move stat from units.json
2. Run BFS from unit's current tile
3. A tile is reachable if:
   - Manhattan distance from unit <= unit.move (for non-aircraft)
   - Tile is not occupied by an enemy unit (cannot pass through enemies)
   - Tile has fewer than maxUnitsPerTile (3) friendly units
4. Aircraft special rule:
   - Aircraft can move → attack → move (remaining movement)
   - Track remainingMove on aircraft during action phase
5. Return array of valid [row, col] pairs to highlight

DO NOT USE DIAGONAL MOVEMENT. Orthogonal only (up, down, left, right).
```

***

## Phase 2 — Island Capture + Towers

**Goal:** Add island interaction. Players can capture neutral and enemy islands.

**Add to Phase 1:**

### Island Capture — Explicit Steps

```
CAPTURE SEQUENCE (strictly in this order):
1. If island has a tower: tower must be destroyed first via normal combat
   - Tower attacks back each turn it is attacked (using attackDice: 1 from units.json)
   - Tower cannot attack submarines
2. If island has a dock: dock must be destroyed (costs 1 attack action targeting the dock)
3. Amphibious ship must be on an ADJACENT tile (not on the island itself)
4. Player spends 2 resources to build a new dock on the island
5. Island.owner = activePlayer
6. Player gains all storedResources from island (raid on capture)

NEUTRAL ISLAND (no owner, no dock, no tower):
- Any unit can pass through
- Amphibious can build dock directly (step 4 above, skip steps 1-2)

BUILDING ON OWNED ISLAND:
- Dock: 2 resources
- Tower: 3 resources
- These are built in BUILD PHASE, not action phase
```

### Resource Phase — Phase 2 Version (simpler, no BFS yet)

```
STEP 1: player.bank += shipyardIncome (from config.json: 1)
STEP 2: For each island with a dock owned by activePlayer:
  island.storedResources += island.value
STEP 3 (simplified — no supply chain yet):
  For each island with dock owned by activePlayer:
    player.bank += island.storedResources
    island.storedResources = 0
```

Note: The full BFS supply chain (Phase 3) replaces Step 3.

### Dock & Resource Rules Summary

**Island Values** (defined in `rules/map.json`, manually assigned per island — not calculated):
- Central island (4,4): **3** — most valuable, contested territory
- Inner ring (3,3), (3,5), (5,3), (5,5), (2,4), (6,4): **2**
- Near shipyards (4,1), (4,2), (4,6), (4,7): **1**

Design principle: closer to center = higher value, incentivizing contested territory.

**Per-Turn Resource Production:**
| Source | Resources |
|---|---|
| Shipyard base income (`shipyardIncomePerTurn` in config.json) | 1 |
| Each docked, connected island | `island.value` (1–3) |
| Each docked, disconnected island | produces `island.value` but stockpiles locally |

**Supply Chain (BFS):**
- ALL docked islands connected to the shipyard via a chain of orthogonally adjacent docked islands (same owner) automatically transfer `storedResources` to the player's bank
- It's not just the dock next to the shipyard — any reachable dock in the chain counts
- Disconnected islands: resources consolidate onto the island closest to the shipyard (the "stockpile island"), waiting for the chain to be repaired or manual pickup

**Manual Resource Transport:**
- A unit on a disconnected island picks up `island.storedResources` into `unit.cargo`
- Deliver to shipyard: `player.bank += unit.cargo`, `unit.cargo = 0`
- If a cargo-carrying unit is destroyed, resources drop on the tile for any unit to pick up

***

## Phase 3 — Supply Chain + Convoy System

**Goal:** Add the BFS supply chain and convoy movement. These are the two most complex systems.

### Supply Chain BFS — Explicit Implementation

This runs at the START of each resource phase, before adding resources.

```
SUPPLY CHAIN RESOLUTION:

INPUT: All islands with docks owned by activePlayer + shipyard position

STEP 1 — Build adjacency graph:
  - Two docked islands are "connected" if they are orthogonally adjacent (distance 1)
  - Shipyard is treated as a special node connected to any adjacent docked island

STEP 2 — BFS from shipyard:
  - Start node: shipyard tile
  - Traverse only through docked islands owned by activePlayer
  - Mark all reachable islands as "connected"
  - All others are "disconnected"

STEP 3 — Process connected islands:
  - player.bank += island.storedResources for each connected island
  - island.storedResources = 0

STEP 4 — Process disconnected islands:
  - Group disconnected islands into clusters (BFS among disconnected islands only)
  - For each cluster:
    a. Find the island in the cluster with the shortest path to the shipyard
       (shortest path = BFS ignoring connectivity requirement, just counting hops)
    b. Move ALL storedResources from all islands in cluster to that one island
    c. Set all other islands in cluster storedResources = 0
  - This creates a "stockpile island" — resources accumulate here until chain is repaired

MANUAL PICKUP (unit enters island tile):
  unit.cargo += island.storedResources
  island.storedResources = 0

DELIVERY (unit enters shipyard tile):
  player.bank += unit.cargo
  unit.cargo = 0

ON UNIT DESTRUCTION:
  Create a droppedResources value on the tile = unit.cargo
  Any unit entering that tile gains those resources (unit.cargo += droppedResources)
```

### Convoy System — Explicit Implementation

```
CONVOY FORMATION:
  - When a unit moves onto a tile with other friendly units, they form a convoy
  - Max 3 units per tile (enforced in movement validation)
  - Convoy moves as a single action
  - Movement speed = slowest unit in convoy (check move stat of all units)

CONVOY MOVEMENT:
  - Player selects any unit in convoy
  - ALL units in that tile move together
  - Movement range = min(move stat) across all units in convoy

ESCORT RULE (already defined in Phase 1 combat — re-enforce here):
  - If convoy contains destroyer(s), ALL incoming damage hits destroyers first
  - Overflow damage (after destroyer destroyed) carries to next unit in convoy

SPLITTING A CONVOY:
  - Player may move individual unit OUT of a convoy by selecting it specifically
  - The unit moves alone; remaining units stay on tile

DISBANDING:
  - No explicit disband needed — units simply move away individually
```

***

## Phase 4 — Multiplayer (Socket.IO + Database)

**Goal:** Make the game playable between two remote players.

### Architecture

```
SERVER (authoritative):
  - All game state lives on server only
  - Client sends INTENT (e.g., "move unit p1-destroyer-0 to row 3, col 4")
  - Server validates intent against game state
  - Server applies change if valid
  - Server broadcasts new game state to both clients

CLIENT (display only):
  - Receives full game state after every action
  - Renders the state
  - Never modifies game state locally
  - Never trusts its own calculations for outcomes
```

### Socket.IO Events

Tell the AI to implement exactly these events:

**Client → Server:**
```
'join_room'      { roomId: string, username: string }
'move_unit'      { unitId: string, toRow: number, toCol: number }
'attack'         { attackerIds: string[], targetId: string }
'build_unit'     { unitType: string, atRow: number, atCol: number }
'build_structure'{ structureType: 'dock' | 'tower', islandRow: number, islandCol: number }
'end_phase'      {}
'end_turn'       {}
```

**Server → Client:**
```
'game_state'     { state: GameState }        // full state after every change
'game_error'     { message: string }          // invalid action feedback
'room_ready'     { playerNumber: 1 | 2 }     // when both players joined
'player_left'    {}
```

### Database Schema (SQLite via `better-sqlite3`)

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,           -- short random ID e.g. "abc123"
  player1_id INTEGER REFERENCES users(id),
  player2_id INTEGER REFERENCES users(id),
  game_state TEXT NOT NULL,      -- JSON.stringify(GameState)
  status TEXT DEFAULT 'waiting', -- 'waiting' | 'active' | 'finished'
  winner INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
```

**On every server action:**
```
1. Load game state from rooms.game_state
2. Validate the action
3. Apply action to game state in memory
4. Write updated game state back to rooms.game_state
5. Broadcast new state to both sockets
```

**SQLite notes:**
```
- Database file lives at ./data/naval_warfare.db
- No DATABASE_URL is needed
- better-sqlite3 is synchronous, so DB calls do not use async/await
```

### Auth (Simple Username/Password)

```
REGISTRATION:
  POST /register { username, password }
  → hash password with bcrypt (saltRounds: 12)
  → insert into users table
  → return JWT token

LOGIN:
  POST /login { username, password }
  → look up user by username
  → bcrypt.compare(password, hash)
  → return JWT token on success

SOCKET AUTH:
  - Client sends JWT in socket handshake auth: { token }
  - Server middleware verifies JWT on every socket connection
  - Attach userId to socket object
  - Reject connection if token invalid
```

***

## Phase 5 — Polish (Only After Game Logic is Confirmed Fun)

Build these only after Phases 1–4 are working and you've actually playtested:

- Animated ship movement (CSS transitions or Canvas)
- Sound effects on attack/hit/sink
- Game log panel (already tracked in `state.log[]` — just render it)
- Spectator mode (read-only socket subscription to room)
- Rejoin after disconnect (load state from DB on reconnect)
- Mobile layout

***

## AI Coding Instructions (Read This Before Prompting)

When giving these specs to an AI:

1. **Always start from Phase 1.** Do not ask for multiplayer code until Phase 1 is working locally.
2. **One system at a time.** Ask for movement first, then combat, then resource phase. Never ask for everything at once.
3. **Reference the rules files.** Tell the AI: "All unit stats must be read from `rules/units.json`. Do not hardcode any numbers."
4. **Test combat explicitly.** After combat is built, ask the AI to write a unit test that simulates: 2 destroyers escort a carrier, carrier is attacked for 5 damage. Expected result: both destroyers destroyed, carrier untouched.
5. **BFS is hardest.** For the supply chain BFS, give the AI the exact pseudocode from Phase 3 above and say: "Implement this exactly. Write a separate test that creates a broken chain and verifies stockpile island behavior."
6. **Game state is immutable.** Tell the AI: "The applyAction function must take a GameState and return a new GameState. Never mutate state in place."
7. **Log everything.** Tell the AI: "Every game event must append a plain-English description to state.log. Example: 'Player 1 destroyer attacked Player 2 submarine for 2 damage. Counterattack missed.'"

***

## Phasing Summary

| Phase | What You Can Test | Multiplayer? | DB? |
|-------|------------------|-------------|-----|
| 1 | Movement, combat, win condition | No (pass-and-play) | No |
| 2 | Island capture, towers, resource income | No | No |
| 3 | Supply chains, convoys, cargo | No | No |
| 4 | Remote multiplayer, auth, rooms | Yes | Yes |
| 5 | Animations, polish, spectators | Yes | Yes |

**Recommended first prompt to AI:** "Build Phase 1 only. Use the GameState type and rules JSON structure defined in the spec. Render the grid as a 9x9 HTML table with CSS. No server, no database, no networking. Two players share one screen."
