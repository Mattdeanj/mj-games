# Polish backlog

The hourly polish agent works from this list. Each run takes a batch: two or three
related items (same screen or area, so the work and checks overlap) or one substantial
item, finished and fully verified in that run. Don't spend a run on a lone priority-3 nit. Add new items whenever you notice something
(write them as a problem a player would feel, plus where in the code it lives).
Move finished items to "Done" with the date and commit.

Priorities: 1 = players notice it every game, 2 = noticeable, 3 = nice to have.

## Open
- [3] Copy voice, last bit: the log's dice lines still read "Gray rolled a 0.93 for a hit." (the
  engine's 0-1 roll shown raw; `formatLogEntries` in `07-session-and-lobby.js`). Maybe "Gray
  rolled 93 (needed 50+): hit", but that needs the hit threshold, so check with the owner how
  rolls should be shown. Player cards keep "Gray (CPU Easy)": "Computer" names wrap to two
  lines at 320 px (measured 2026-12-06), so the lobby's "Computer" and the cards' "CPU" stay.
- [3] Accessibility (part 4; arrow keys, guide and shipyard headings shipped 2026-12-07 17:20): still
  unchecked on a real iPhone with VoiceOver: the shipyard keys (their spoken label now says cost,
  stats and why a key is greyed out) and the unit guide (unit names are headings, each stat reads as
  "Move: 4"). Arrow keys only stop on squares that are keys (units, or squares you can act on);
  empty water is skipped.
- [2] Performance (part 4; tapping ships and plain redraws sped up 2026-12-11 00:25, computer
  turns 2026-12-11 06:05): keep 60 fps
  with 40+ units. Measured on a 393x852 phone with 4x CPU slowdown, 42 units: a redraw after tapping
  a ship ~224 -> ~167 ms, a redraw with nothing selected ~65 -> ~44 ms. What's left: (1) every
  redraw still builds every square off-screen and serialises it to compare (`renderBoard` /
  `patchBoardRows` in `19-board-render.js`, ~8-12 ms); skipping the build for squares whose inputs
  didn't change would cut the rest (looked at 2026-12-11 02:00: each square's click handlers
  close over that redraw's state and selection, so skipping the build first needs handlers that
  look those up when tapped; a big, risky change for ~2-3 ms a redraw on a real phone), and the decorators (`applyEngagementLayers` ~8 ms,
  `applyDangerPreview`, `renderBuildButtons`) still walk everything; (2) the computer's choice of
  action takes up to about 200 ms on a desktop in big battles (`chooseCpuAction`, `evaluateAction`,
  `15a-cpu-tactics.js`): caching per-turn reach/threat lookups could cut it without changing any
  decision (the comparison check exists now: `tests/e2e/cpu-same-scores.mjs`; the firing-position
  check was sped up 2026-12-11 06:05, choice median ~16 -> ~12 ms on a phone profile; targeting
  checks 2026-12-11 08:04, total -3 to -9%, slowest 5% of choices -14%. What's left is spread thin:
  `getCpuTacticalContext` rebuilding every enemy's threat zone once per choice (~7% of choice time;
  caching it across states needs every input of `findReachableTiles`), team / square lookups called
  very often, and the level 4-5 look-ahead); (3) selecting or deselecting
  still toggles `battle-dock` on `<body>`, which restyles the whole page once (unavoidable while
  the dock's CSS hangs off that class). Run `tests/e2e/board-patch.mjs` after any change to the
  board or its decorators. Seen once (2026-12-07): a stale stacked square in a Harbor Town game.
  How to measure: wrap the functions in `__nw.run` and time `handleUnitClick` + `renderGame`
  under `Emulation.setCPUThrottlingRate` 4 (see the 2026-12-11 00:25 log entry).
  (2026-12-13 20:04: a ship left selected no longer keeps the main thread busy: the glow on lit squares
  and the radar scope ran on the main thread, ~780 ms a second at 4x slowdown, now ~2 ms. Tried and
  dropped the same run: remembering the docked and undocked board sizes separately (the memo then hit
  on 19 of 24 taps, but the forced layout just moved into `syncBoardFit`, no measurable gain). What a
  tap still costs: ~75 ms a redraw at 4x on 40 units, plus `#unit-sheet`'s 260 ms `max-height`
  transition laying out the page every frame. Measure with `node tests/e2e/select-perf.mjs`.)
  (2026-12-14 04:04: that transition fed a ResizeObserver that rewrote `--dock-clearance` on `<body>` every
  frame; fixed with the clearance budgeted once and the card no longer sliding on a tap: per tap at 4x,
  main thread ~557 -> ~260 ms, restyles 310 -> ~96 ms. What's left per tap: ~100 ms of redraw
  (`renderGame`) and two whole-page restyles, the `battle-dock` class on `<body>` and the keys' height.)
- [3] Home-screen app polish (launch screens shipped 2026-12-07 18:40; the lobby already has an
  offline notice): check on a real iPhone that the launch screen shows instead of white when the
  home-screen app opens (needs the app re-added to the home screen). Status bar stays "black": the
  page's navy top meets a black strip; "black-translucent" would blend but puts the page under the
  clock, so it needs `viewport-fit=cover` and safe-area padding checked on a device. The maskable
  icon is the full-bleed art (`icon-512.png`); Android may crop its edges.
- [3] Micro-interactions follow-ups (pressed keys, sheet drags and toast stacking shipped
  2026-12-07 18:40): check on a real iPhone that keys now visibly press (the passive touchstart
  listener in `22q-key-press.js` is what lets Safari apply :active) and that the unit guide follows
  the finger smoothly with 40+ units on the board. (Guide contents now stay while it folds,
  2026-12-10 22:00.)
- [3] Their-turn replay follow-ups (order and shooters shipped 2026-12-07): check on a real
  iPhone that reopening the home-screen app into a waiting online turn starts the replay (it
  relies on the board snapshot kept in localStorage). Snapshots stored before 2026-12-07 05:00
  have no log position, so those turns still replay grouped (moves, then arrivals, then hits);
  a shooter that moved twice is drawn from where it ended its first leg only approximately.
- [3] Threat overlay follow-ups (per-ship view shipped 2026-12-07; world map shipped 2026-12-11
  03:00 as a red line round the reach, no fill or counts): the line breaks for a square or two
  where land art or a marker sits over the tile edge (seen near Europe); with nothing selected it
  still rings most of a continent once enemy aircraft are up, so selecting a ship is the useful view.
  (Health badges spread apart on the world map since 2026-12-13 08:04; at 393x660 a strait with two
  armies, a dock and two ships in a 2x2 patch can still overlap a little.)
- [3] Sound and vibration follow-ups (shipped 2026-12-06): check on a real iPhone that the
  silent switch mutes the sounds and that the switch-control tap gives a haptic (`buzz` in
  `22m-feedback.js`; it can't be tested in Chrome); maybe a Quiet / Normal / Loud step. (A Sound
  effects switch on the lobby's New battle card shipped 2026-12-11 02:00.)
- [3] Match history follow-ups (history shipped 2026-12-07; online battles name their map since 2026-12-15 20:17,
  read from the room state's `setupSettings`). Battles finished before 2026-12-07 have no stored report, so their rows
  don't open. (Landscape phones: Close stays in view, 2026-12-11 02:00.)

- [3] Board-on-a-phone follow-ups (zoom keys beside the board on short phones shipped 2026-12-07
  17:20): the island-value pill covers the top left of the island art on 20-26 px squares (looked at
  2026-12-12 on 23 px squares at 2x: a 7 px tag on the sand's corner, the island still reads); check the
  one-row player cards with long online names on a real iPhone (they shorten with "…"; the full
  name is in the title). (Unit guide ship pictures fixed 2026-12-10 22:00.)

- [3] Finished board follow-ups (unit cards shipped 2026-12-07 14:40): at 320 px the report's fleet
  names shorten to a few letters ("CPU E…"); the full name is in the cell's title. At 393x660 the
  board shrinks once (321 -> 277 px) to make room for a tapped unit's card, as it does mid-game.

- [3] Battle camera follow-ups (zoom keys, dice tray, board fit and phase chips fixed 2026-12-12
  02:04): on a 393x852 phone the push-in scales the board up to 2.1x, so for a second it reaches
  under the guide strip and over the turn banner's sides; a camera clipped to the board's own frame
  would keep the screen calmer, but the owner may like the full-screen push-in (ask before changing).
  Other overlays that measure the board mid-shot (`12a-combat-preview.js` 901, `11-board-effects.js`
  442) follow the zoomed picture on purpose.

- [3] Sideways phone follow-ups (rail dock shipped 2026-12-11 12:04; attack card fit and the
  unit card's name room 2026-12-11 14:04): at 667x375 and 640x360 the board now keeps to the left
  so the zoom keys fit beside it (2026-12-12 08:04); only 568x320 (first iPhone SE) still has them on
  the board's corner (moving them off would shrink the board ~12%). (Upright phones: the attack card
  takes the action keys' place since 2026-12-12 04:04; a list of 5+ ships still scrolls inside it.) An attack card with several notes or
  a return-fire line still scrolls a little there (Cancel / Fire stay pinned at its foot).

- [2] Computer levels 4 and 5, follow-ups (shipped 2026-12-10, `15e-cpu-elite.js`): (1) on the
  world map and as the zombie fleet they play as Hard: the look-ahead doesn't model Risk battles
  or infection (the lobby's skill line says so since 2026-12-15 23:17); (2) thinking time: on a phone
  screen with the CPU slowed 4x (2026-12-15 23:17, `tests/e2e/cpu-phone-think.mjs`, turns 6-12, 281 choices)
  level 5 takes a median 46 ms a choice, 91 ms at the 90th percentile, 142 ms at worst, well under the
  200 ms pause between its actions; still worth a look on a real iPhone; (3) open-ocean games between the top levels often
  run out the 40 turns with both fleets holding back: a way to break a stand-off that doesn't lose
  games is still to be found (pressing when ahead lost them); (4) the next step up would be
  planning a massed strike over two turns, which Hard's one-action scoring can't see.

- [3] Game modes on phones, follow-ups (audit 2026-12-11 16:04): at 393x660 the board leaves ~40 px empty under it (budgeted for a tapped unit's
  taller card, by design) and ~30 px over it. (Arctic's "ICE" tags removed 2026-12-12 02:04.)

- [3] Campaign follow-ups (2026-12-11 18:04): online co-op missions still end with a plain Play
  again (the next chapter would need a new room and invite). A resumed saved mission has no Next
  mission key and no coach: fixed 2026-12-11 22:04 (the save keeps the mission's mode and the
  coach's step). The "New battle: ..." toast no longer stacks under a new mission's briefing
  (2026-12-12 20:04); the briefing sits under the player cards since 2026-12-13 00:04. On a
  393x852 phone it now opens folded (title, blurb, More) because the full card under the cards
  would shrink the board ~11%; More shows the whole briefing and Begin mission.

- [3] Game log follow-ups (one card per battle 2026-12-11 20:04; every other kind of battle and
  move-strike-move 22:04): the dice still read "rolled a 0.81" (owner question above). A mine that
  sinks the ship logs no "was destroyed" line (engine text, left alone). Pirate and zombie battles
  checked with real all-computer games and grouped 2026-12-12 00:04. Still loose: a "shot down
  before it could strike" intercept stands alone by design. (A trimmed log's stray opening dice /
  "No return fire." lines are dropped since 2026-12-12 08:04.)

- [3] Profile follow-ups (medal rows, cosmetics grid and new-profile welcome shipped 2026-12-12
  14:04): only Veteran and Centurion show progress on their medal rows; others (Island Hopper, Ace,
  Marathon) are per-battle feats with nothing to count between games. (Cosmetic keys in one row
  share a height: measured 2026-12-12 20:04, the grid stretches them; rows differ, which is fine.)

- [3] Shipyard follow-ups (upgrade keys and the Upgrades jump shipped 2026-12-12 16:04; one key per
  kind of ship and ship pictures lying flat 2026-12-12 20:04): with the menu open at 393x660 the board
  shows only its top ~180 px (Hide folds the menu; by design so far). A key for a group ("F/A-18 Super
  Hornet ×3") loads the first plane in the group; they're interchangeable (same type, HP and kit) so
  this doesn't lose a choice, but ships that differ show their HP on separate keys.

- [3] Online room follow-ups (waiting screen 2026-12-13 12:04): a room still can't be read out
  from the board once a friend has joined (the room label is hidden on phones; the Invite link key
  carries it). The server always sends all four seats; the client now drops the empty ones, but the
  server's `createInitialGameState` (`roomManager.ts`) could leave them out itself (check the engine's
  turn order and the saved-games loader before changing it).

- [3] Arctic Pass follow-ups (frozen fields drawn as pack ice 2026-12-14 06:04; neighbours join into one sheet
  2026-12-15 14:17): on a real iPhone check the opening stack's amber ring reads as "start here" and not as more frame.
  At a glance a lone frozen field and a big iceberg are still close in colour on a phone (the field is the flat,
  cracked one); a stronger grey-blue would separate them if players mix them up.

- [3] Danger counts follow-ups (tip and corner placement 2026-12-14 12:04; press and hold 2026-12-15 14:17): on a real
  iPhone check that holding a red number (380 ms) neither moves the ship nor brings up Safari's magnifier. In team games
  with a human ally, a long press on a red square now shows the threats instead of the team ping menu (right-click or a
  press on any other square still pings).

- [3] Pass & play cover follow-ups (cover shipped 2026-12-15 16:17; the board keeps the last person's view during a
  computer's turn since 2026-12-15 18:17; a saved game reopened in fog or a storm opens behind it since 2026-12-15 20:17,
  clear weather still opens straight in). Check on a real
  iPhone that the Start key is easy to reach with the phone just handed over, and that VoiceOver lands on it.

- [3] Fog follow-ups (log, camera and dice tray keep fog secrets since 2026-12-15 18:17): online, the server still sends
  every unit and the whole log to every player, so the fog is only kept by the client (a determined player could read
  the socket traffic). Hiding it server-side would mean a per-player view of the state in `roomManager.ts` (big; ask the
  owner whether it matters for friendly games). Shots fired at your ships still show where the hidden shooter is (the
  existing rule for shot animations, `canViewerSeeProjectileAnimation`); the log names it too.

- [2] Free-for-all stand-offs between even fleets (audit 2026-12-15 23:17; idle aircraft fixed 2026-12-16 01:20; a fleet
  twice the strongest enemy's worth goes for the kill since 2026-12-16 02:20, `getCpuPressTarget`, `15-cpu-ai.js`):
  three Hard fleets on open ocean still mostly reach turn 60 with no winner, and in those games no fleet is twice
  another's worth (e.g. 1118 / 852 / 692): most units sit still for 5+ turns (about 35 of 45 by turn 60). Measure with
  `tests/e2e/ffa-bench.mjs` (it prints each fleet's worth and the idle count every 10 turns; 24 games take about 5
  minutes). Tried 2026-12-16 and dropped: pressing in one-on-one games (Hard vs Medium 64 of 100 vs 73 before), a
  stronger pull and half the threat penalty at a 3x lead (9 of 24 free-for-alls won vs 13). Next idea: in a 3-fleet
  game, let the two weaker fleets' idle groups pick on whichever fleet is closest instead of all eyeing the same
  carrier (`getCpuBestCarrierTarget` takes the carrier nearest its own shipyard). (2026-12-16 03:17: ships out of
  every enemy's reach now drift toward the middle, `CPU_FFA_DRIFT`: winners 19 of 32 vs 7 of 20, but ~72% of units
  are still idle by turn 60: what holds them is the threat penalty once fleets are in reach of each other.)

- [3] Computer in fog follow-ups (fair view shipped 2026-12-16 03:17, `15f-cpu-fog.js`; carriers remembered where
  last seen since 2026-12-16 04:20): the memory covers carriers only (what the computer steers by). Other ships
  slipping into the fog are still forgotten at once, so a computer may sail into a square where it just saw a
  cruiser; the threat side (`getCpuTacticalContext`) would need remembered units as threats without letting them be
  targets. In the fog bench (Hard v Hard, one side without the memory) the side with it was ahead in 67 of 120
  games vs 52 (wins 53 vs 41), a gain about the size of the noise.

- [2] Rules audit queue (one area per hourly run; done so far: special weapons, pirates/mines/battleship modes,
  targeting and return fire, movement (2026-12-17 09:17, `tests/e2e/movement-parity.mjs`), what happens after a move
  (2026-12-17 10:17, `tests/e2e/postmove-parity.mjs`), win conditions (2026-12-17 11:17,
  `tests/e2e/winner-parity.mjs`), zombie mode (2026-12-17 14:17, `tests/e2e/zombie-parity.mjs`), world map Risk
  battles (2026-12-17 15:17, `tests/e2e/world-parity.mjs`), world map turn economy and end-of-turn rotation
  (2026-12-17 16:17, `tests/e2e/economy-parity.mjs`), fog and icebergs (2026-12-17 17:17, `tests/e2e/fog-parity.mjs`), the shipyard/build phase (2026-12-17 18:17,
  `tests/e2e/shipyard-parity.mjs`), pirates' own turn and carrier repairs (2026-12-17 19:17,
  `tests/e2e/pirate-parity.mjs`, `tests/e2e/repair-parity.mjs`), refits at the yard (2026-12-17 20:17,
  `tests/e2e/refit-parity.mjs`), the computer's own action-phase turn (2026-12-17 21:17, `tests/e2e/cpu-turn-parity.mjs`), the computer in fog
  and storms (2026-12-17 22:17, `tests/e2e/cpu-fog-parity.mjs`), world map computer turns (2026-12-18 18:17,
  `tests/e2e/world-cpu-parity.mjs`), the computer in zombie, King of the Hill, domination and battleship-heavy games
  (2026-12-18 19:17, `tests/e2e/cpu-mode-parity.mjs`), the world map's moves for a person, step by step (2026-12-19
  05:17, `tests/e2e/world-move-parity.mjs`; pirates' movement is in `pirate-parity.mjs`), the computer's turns in
  the Gauntlet and Harbor Town (2026-12-19 06:17, `tests/e2e/cpu-waves-parity.mjs`), Capture the Flag and Smear the
  Engineer played through by the computer (2026-12-19 07:17, `tests/e2e/cpu-ctf-parity.mjs`), King of the Hill and
  Pirate Killer played through by the computer (2026-12-19 08:17, `tests/e2e/cpu-points-parity.mjs`), the world map
  played through by the computer from the lobby (2026-12-19 09:17, `tests/e2e/cpu-world-game-parity.mjs`), fog and
  storm games played through by the computer (2026-12-19 11:17, `tests/e2e/cpu-fog-game-parity.mjs`), pass & play
  and team games with people and computers mixed, fog handed over (2026-12-19 12:17,
  `tests/e2e/mixed-seat-parity.mjs`), the training missions and campaign, solo and co-op, offline and online (2026-12-19
  13:17, `tests/e2e/mission-parity.mjs`), Capture the Flag and Smear the Engineer played by people through the real
  tap path (2026-12-19 14:17, `tests/e2e/flag-people-parity.mjs`), boards from the custom board editor, which boards
  may be played, the opening board and whole games (2026-12-19 15:17, `tests/e2e/custom-board-parity.mjs`), the
  Strait map and the island density setting, opening boards and whole games (2026-12-19 16:17,
  `tests/e2e/strait-density-parity.mjs`), the Three Isles map played through by people and computers (2026-12-19
  17:17, `LAYOUT=three_isles` on `world-move-parity.mjs` and `cpu-world-game-parity.mjs`), the Arctic map's icebergs over
  whole games (2026-12-19 18:17, `tests/e2e/arctic-parity.mjs`), mines over whole games (2026-12-19 19:17,
  `tests/e2e/mine-parity.mjs`), harbor and SEAL raids over whole games, with SEAL Teams tried next to every target
  (2026-12-19 21:17, `tests/e2e/raid-parity.mjs`), aircraft carriers' decks over whole games, with every helicopter's
  Land / Take Off tried (2026-12-19 22:17, `tests/e2e/carrier-parity.mjs`), aircraft over whole games away from their
  decks: strikes and special weapons, escorts, the 2-action limit split between moving and striking, flight length,
  drones and B-2 targets, return fire on stealth aircraft (2026-12-19 23:17, `tests/e2e/aircraft-game-parity.mjs`),
  the Undo key over whole games, people and computers, open ocean to world map (2026-12-20 00:17,
  `tests/e2e/undo-game-parity.mjs`), drones and cruiser radar stripping stealth, probed square by square (2026-12-20
  01:17, `tests/e2e/stealth-strip-parity.mjs`), the attack card's odds against what both engines roll (2026-12-20
  02:17, `tests/e2e/preview-odds-parity.mjs`), ramming probed next to every target, with the Ram card's preview
  (2026-12-20 03:17, `tests/e2e/ram-parity.mjs`), the attack card's battleship fire patterns and Saturation strike
  (2026-12-20 04:17, `tests/e2e/pattern-odds-parity.mjs`, `tests/e2e/saturation-parity.mjs`), the computer's battleship
  fire patterns (2026-12-20 05:17, `tests/e2e/cpu-pattern-parity.mjs`; it never used them before, now levels 2-5 do),
  the computer's focus fire over a whole action phase, escorts included (2026-12-20 06:17,
  `tests/e2e/cpu-focus-parity.mjs`; it fired at escorts instead of the ships they guard, fixed)):
  the computer's torpedoes, Tomahawks and special weapons at escorted ships (2026-12-20 07:17,
  `tests/e2e/cpu-strike-parity.mjs`; rules held, the scoring of torpedoes and Tomahawks ignored escorts, fixed),
  Harbor Town's shared yard over whole games (2026-12-20 08:17, `tests/e2e/harbor-yard-parity.mjs`; rules held, a
  computer fleet whose way to the yard went round its island stayed parked for good, fixed), the Gauntlet's wave
  spawns and round hand-over over whole games (2026-12-20 09:17, `tests/e2e/gauntlet-wave-parity.mjs`; rules held),
  a person's Gauntlet and Harbor Town turns through the real tap path: build keys as drawn, the Next key, taps, the
  round banner (2026-12-20 10:17, `tests/e2e/gauntlet-people-parity.mjs`; rules held; the Next key handed over world
  armies with nothing to do, fixed), the world map's build phase for a person through the real taps: continent
  Marines and the army sheet, Marine buys on gold squares, Raider drops, regroups, the continent bonus count
  (2026-12-20 11:17, `tests/e2e/world-build-people-parity.mjs`; rules held), the world map's action phase for a
  person through the real taps: marches on the army sheet, boarding, landings, storming a shore, Risk battles with
  "Roll once" and "Blitz" on the battle card, "keep attacking" (2026-12-20 12:17,
  `tests/e2e/world-action-people-parity.mjs`; rules held; a tap right after a march sent online could throw, a
  helicopter over land offered a landing that did nothing, the "keep attacking" note named the wrong land or
  stayed silent on a second win, all fixed), aircraft and ships striking armies on the world map through the real
  taps: a plane or ship picked then an enemy territory, the strike card's Fire, "Attack with troops instead" and
  "Fire ships/aircraft instead" (2026-12-20 13:17, `tests/e2e/world-strike-people-parity.mjs`; rules held), Marine
  Raiders and SEAL Teams on the world map through the real taps: best-of-two Risk dice, the loss order, SEAL raids
  from ships, boarding (2026-12-20 14:17, `tests/e2e/world-elite-people-parity.mjs`; a SEAL raid took land enemy
  troops still held, both engines, fixed; the boarding sheet sent SEALs, which swam beside the ship, fixed)):
  King of the Hill and domination on the world map through a person's turns: Hill Points at each turn start, who
  holds the land, the winner, the goal panel (2026-12-20 15:17, `tests/e2e/world-score-people-parity.mjs`; an
  assault ship's harbor took land from under an enemy army, both engines, fixed; a lone Marine sent onto its own
  helicopter's square climbed aboard, fixed)), Capture the Flag and Smear the Engineer on the world map through a
  person's turns (2026-12-20 16:17, `tests/e2e/world-flag-people-parity.mjs`; a troop carrying a flag that fell in a
  land battle took the flag with it, both engines, fixed; online refused an army marching with its flag carrier,
  fixed; a harbor taking the last territory didn't end the game, both engines, fixed), the world map's fog and
  storms through a person's turns (2026-12-20 17:17, `tests/e2e/world-fog-people-parity.mjs`; the board lit Risk
  battles and shore assaults against armies the person couldn't see, and a tap on their land opened the battle
  card, fixed; marches and landings into hidden armies agree offline and online), aircraft and ships striking in fog
  on the world map through a person's taps (2026-12-20 18:17, `tests/e2e/world-fog-strike-people-parity.mjs`; rules
  held: no hidden army lit or armed as a target, picked unit or not; shots at hidden armies refused by both engines):
  the world map's build phase in fog for a person (2026-12-20 19:17, `tests/e2e/world-fog-build-people-parity.mjs`;
  the lit Raider drop squares left dark the squares where hidden enemies stood, fixed; drops, buys and placements
  agree offline and online), Harbor Town and the Gauntlet in fog and storms for a person (2026-12-20 20:17,
  `tests/e2e/gauntlet-fog-people-parity.mjs`; fog held; a SEAL capture of a wave's last ship didn't clear the wave
  offline, fixed), the campaign missions that start in fog or storms (Storm Front, Trident) for a person, solo and
  co-op (2026-12-20 21:17, `tests/e2e/mission-fog-people-parity.mjs`; rules held):
  the First Command tutorial through a person's taps, at four sizes, and its board online (2026-12-20 22:17,
  `tests/e2e/tutorial-coach.mjs`, `MISSIONS=tutorial` on `mission-fog-people-parity.mjs`; rules held; on a phone the
  "Read the threat" step opened the attack card, and the coach stuck there once the frigate was fired at, fixed):
  the Training list's clear-weather campaign missions (Shakedown Cruise, Wolfpack, Hold the Line, Harbor Assault)
  through a person's taps, solo and co-op, offline and online (2026-12-20 23:17, `MISSIONS=c1-shakedown,c2-wolfpack,
  c4-hold-the-line,c5-harbor-assault` on `mission-fog-people-parity.mjs`; rules held; every mission is now covered):
  King of the Hill, domination and Pirate Killer on the ocean maps through a person's taps, offline and online
  (2026-12-21 00:17, `tests/e2e/points-people-parity.mjs`; rules held), zombie mode through a person's taps,
  survivors and the zombie fleet (2026-12-21 01:17, `tests/e2e/zombie-people-parity.mjs`; an aircraft or SWCC that had
  just gone over to the zombies could still strike and fly on that turn, both engines, fixed), computer seats in
  online rooms as devices hide, drop and rejoin: who drives the computer, who may act for it (2026-12-21 02:17,
  `server/tests/cpu-driver-online.test.ts`; rules held), the computer in zombie games from both sides, every seat a
  computer (2026-12-21 03:17, `ALL_CPU=1` on `zombie-people-parity.mjs`; rules held; one open question below, a SEAL
  Team that just went over to the zombies raiding that turn), the build phase in zombie games: builds, Raider drops
  beside a fellow zombie's yard, refits on units that just went over, the shipyard menu's keys and every build and
  refit the computer plans (2026-12-21 04:17, `ZOMBIE=1` on `shipyard-parity.mjs` and `refit-parity.mjs`; the
  shipyard check now also sends every computer build online; rules held), the end-of-turn hand-over in zombie games:
  who plays next, the turn count, units made ready, the next seat's income, dock stores and loose units taken back
  aboard (2026-12-21 05:17, `tests/e2e/handover-parity.mjs`, `PLAIN=1` for carrier, domination and team games; the
  online room's end_turn handler against applyLocalEndTurn; rules held), the world map's build phase in zombie
  games through a person's taps: continent Marines, ship keys, Marine buys, Raider drops, regroups (2026-12-21 06:17,
  `ZOMBIE=1` on `world-build-people-parity.mjs`; rules held), the world map's action phase in zombie games through a
  person's taps: marches, boarding, landings, Risk battles, strikes by ships and aircraft on and by zombie armies
  (2026-12-21 07:17, `ZOMBIE=1` on `world-action-people-parity.mjs` and `world-strike-people-parity.mjs`; rules held),
  the world map's fog and storms in zombie games through a person's taps: hidden zombie and survivor armies, marches
  and landings into them, strikes at them (2026-12-21 08:17, `ZOMBIE=1` on `world-fog-people-parity.mjs` and
  `world-fog-strike-people-parity.mjs`; rules held), saved games reopened after a reload in the settings the first
  resume check left out: the world map, 3-4 fleets in teams, a level per computer fleet, the training missions and
  campaign started from the Training list, the rematch settings and the mission coach (2026-12-21 09:17, `WIDE=1` on
  `tests/e2e/resume-parity.mjs`; rules held):
  the world map played through by computers in zombie games: continent Marines, Risk battles, infections, who wins
  (2026-12-21 10:17, `ZOMBIE=1` on `tests/e2e/cpu-world-game-parity.mjs`; rules held):
  Three Isles played through by computers in zombie games (2026-12-21 11:17, `LAYOUT=three_isles ZOMBIE=1` on the
  same check; rules held):
  a person's moves on Three Isles and the world map in zombie games, step by step, zombie seats on either side
  (2026-12-21 12:17, `ZOMBIE=1` on `tests/e2e/world-move-parity.mjs`, with `LAYOUT=three_isles`; rules held):
  Three Isles in fog and storms through a person's taps, marches, landings, battles and strikes (2026-12-21 13:17,
  `LAYOUT=three_isles` on `world-fog-people-parity.mjs` and `world-fog-strike-people-parity.mjs`; rules held):
  Three Isles' build phase in fog for a person: continent Marines, Marine buys, Raider drops by a hidden army's
  land (2026-12-21 14:17, `LAYOUT=three_isles` on `world-fog-build-people-parity.mjs`; rules held):
  the world map's build phase in fog in zombie games for a person (2026-12-21 15:17, `ZOMBIE=1` on
  `world-fog-build-people-parity.mjs`, also with `LAYOUT=three_isles`; rules held; the check's drop square is now the
  one in the log, as Raiders that claim a territory gather on its army square, its harbor's if it has one):
  the world map's build phase in fog in team games of 4 for a person (2026-12-21 16:17, `TEAMS=1` on
  `world-fog-build-people-parity.mjs`, also with `LAYOUT=three_isles`; rules held):
  the world map's action phase in fog in team games of 4 for a person: marches, landings, battles and strikes beside
  a teammate's armies, every teammate's unit in sight, taps on a teammate's land (2026-12-21 17:17, `TEAMS=1` on
  `world-fog-people-parity.mjs` and `world-fog-strike-people-parity.mjs`, also with `LAYOUT=three_isles`; rules
  held; one question below, a troop's gun shot across a border the map doesn't link):
  the computer's own turns in fog in team games of 4: every seat a computer, levels 1-5, fair view, every
  teammate's unit in sight, no shot at a teammate, every pick replayed online (2026-12-21 18:17, `TEAMS=1` on
  `cpu-fog-game-parity.mjs`; rules held; the check now lets troops gather onto their land's army square, a world-map
  regroup both engines make, not a second move):
  the computer's own turns on the world map and Three Isles in team games of 4: every seat a computer, levels 1-5,
  continent Marines, Risk battles, no attack picked at a teammate, no territory passing between teammates, every
  pick replayed online (2026-12-21 19:17, `TEAMS=1` on `cpu-world-game-parity.mjs`, also with `LAYOUT=three_isles`;
  rules held):
  next, people and computers mixed in team games on the world map (`mixed-seat-parity.mjs` with
  `boardLayoutMode: 'world_map'`). Each wants a parity script like `targeting-parity.mjs`.
- [3] Question for the owner (rule, not changed; found 2026-12-21 17:17 by `world-fog-strike-people-parity.mjs`): on
  the world map, troops fight troops in Risk battles, from their own territory or one the map links to it. But a
  Marine's own gun range (one square) still counts, so where two territories the map doesn't link touch on the grid
  (Congo's top square sits under Egypt's), a Marine in Congo can shoot a Marine in Egypt as a normal attack, outside
  a Risk battle, and the strike card offers it. Both engines allow it. Should troops on land only ever fight troops
  on land in Risk battles (so that shot is refused), or is the one-square shot fine?
- [3] Question for the owner (rule, not changed; found 2026-12-20 16:17 by `world-flag-people-parity.mjs`): a Marine
  moved onto its own transport's square climbs aboard. On the world map, a lone Marine marched into a one-square
  territory (Western Europe) where the fleet's own helicopter hovers therefore boards the helicopter instead of
  holding the land (bigger territories already pick a square where it stays ashore). Should a march onto land never
  board (both engines), or is boarding there right?
- [3] Question for the owner (rule, not changed; found 2026-12-20 15:17 by `world-score-people-parity.mjs`): on world
  maps land changes hands only when troops move in with no enemy left there. When a territory's last defenders are
  struck down from the air or sea, the attacker's troops already standing in it (after a landing, say) don't take it
  until they move again, and the old owner keeps it (and, on the Hill, keeps scoring). Should land pass to the only
  side left standing in it at once, or at the start of that side's turn?
- [3] Question for the owner (rule, not changed; found 2026-12-20 14:17 by `world-elite-people-parity.mjs`): on world
  maps a SEAL raid on enemy land now follows the troops' rule (only when no enemy is left in it; it then takes the
  land with its dock and stored resources, and the SEAL is spent). Before, it took land with enemy troops still
  standing in it. Should a SEAL raid on the world map do something else, such as fight the troops there with its
  best-of-two die, or not take land at all (SEALs only take ships, harbors and towers there)?
- [3] Question for the owner (win condition, not changed; found 2026-12-20 09:17 by `gauntlet-wave-parity.mjs`): on
  Three Isles, holding every territory wins in any mode (as agreed for world-style maps), so a Gauntlet or Harbor Town
  game there can be won in round 2-4 by taking the islands, without facing the later waves (7 of 24 test games).
  Both engines agree. Should the territory win be left out of the wave modes, or should the lobby keep the wave modes
  off Three Isles?
- [3] Measure the computer's battleship patterns over whole games (2026-12-20 05:17 shipped them on per-shot value: on
  400 boards a picked pattern removed ~45-49 more enemy value per shot than the plain one, worse on 1 board in 110).
  A level bench with patterns off for one side needs a switch like `cpuEliteOff` in `15g-cpu-patterns.js`; battleship
  fleets are a small part of most games, so it wants MODE/fleet settings that build battleships.
- [3] Question for the owner (return fire, not changed; found 2026-12-20 01:17 by `stealth-strip-parity.mjs`): when a
  surfaced submarine attacks and the defender's side has a drone over it, a defender that can't attack subs (an
  air-defence cruiser, `canAttackSub: false`) still fires back at it. Both engines do this
  (`canUnitCounterattackAgainst` checks stealth, not `canAttackSub`). Should return fire at a sub need a unit that
  could attack one?
- [3] Question for the owner (SEAL Teams, not changed; found 2026-12-19 21:17): a SEAL Team sent at a square takes the
  first destroyer or amphibious ship there, even one sharing a carrier's or another ship's square (the taken ship is
  moved off toward the new owner's yard). Boarding (Marines) is refused when anything shares the target's square.
  Should a SEAL capture also be kept off a ship with company, or is the SEAL meant to slip past them?
- [2] World map stand-offs (found 2026-12-19 09:17, `cpu-world-game-parity.mjs`; main cause fixed 2026-12-20 13:17, see
  Done: the computer bought Marines at its shipyard every turn, where they stand on the water for good). What's left:
  measure 3-4 fleet world games and the massing of continent Marines with `tests/e2e/world-standoff-bench.mjs`
  (`LAYOUT=world_map FLEETS=3`; world games are slow, ~1 minute each). The original notes:
  in some 3-4 fleet world games
  (e.g. a carrier game, P1+P3 against P2+P4) the computer side holding most of the map keeps massing continent Marines
  (one fleet had 535 by turn 22, 850+ units on the board) instead of hunting the last enemy carrier or taking the last
  territories, so the game drags on and gets heavy on a phone. Where: `15b-cpu-world.js` (what it does with massed
  troops when no border battle looks good), `15-cpu-ai.js` carrier hunting on the world map. Measure with
  `node tests/e2e/world-bench.mjs`.
  Also on Three Isles (2026-12-19 17:17, `LAYOUT=three_isles SEED=4 node tests/e2e/cpu-world-game-parity.mjs`, games
  0, 5 and 6 never end): with 2 fleets each side ends up with a lone carrier, half the Crown Isle and no ships; every
  turn its whole income goes on one Marine dropped there (`build_unit` marine with `worldDrop` scores 95+ while the
  territory's `need` stays positive, since the enemy stack beside it grows as fast), the battle never looks good
  enough, no warship or transport is ever built again and the four empty small islands stay empty. Ideas: stop
  valuing a drop once a stack is many times what it needs, save for a ship (a transport to the empty islands, a
  destroyer to hunt the carrier), or attack an equal stack once neither side has gained for many turns.
  `DUMP=/tmp/x.json` on that script writes the board at the end of each chunk.
## Needs the owner's decision (do not build without asking)
- Carrier repairs at a teammate's yard: today both engines allow a repair only on the fleet's OWN shipyard (also in
  harbor town, where the one yard belongs to whoever last sailed in, so an ally holding it blocks your repair), while
  building is allowed at a teammate's yard. Should repairs follow building (any allied yard)? (2026-12-17 19:17)
- Gameplay ideas from the modern-naval-warfare review: explosive drone boats, limited
  interceptor magazines with a laser point-defence, coastal missile batteries, jamming /
  decoys, at-sea reload ships, partial damage (radar or weapons knocked out).
- Escorts and return fire (found 2026-12-17 04:20, rules audit): the escort rule covers every attack on a carrier or
  other non-destroyer, but a counterattack (return fire) on an attacker still hits the attacker itself even with a
  destroyer on its tile (`resolveAttackOnState` in `14-local-engine.js`, `resolveAttack` in `server/gameEngine.ts`,
  both engines alike). Should return fire also go to the escort first? Unchanged until the owner says.
- Island towers never fire (found 2026-12-17 04:20): `rules/units.json` gives the tower 1 attack die and range 4,
  but neither engine fires them; the server's `processTowerAttacks` is never called (and skips the escort rule). Today
  a tower only shields its harbour. Should towers shoot at enemy ships in range each turn?
- Flags carried aboard (found 2026-12-19 14:17, rules audit): aircraft can't carry a flag, and a ship carrying one
  moves alone, but a Marine Squad holding a flag can go aboard an amphibious ship or a helicopter (both engines allow
  it), so a helicopter can fly an enemy flag home at aircraft speed. The squad still has to step off onto your yard to
  win. Is ferrying a flag aboard meant to be allowed, or should a squad with a flag stay on its own feet?

- Mines on a shipyard square (found 2026-12-19 19:17, rules audit): a mine may be laid on any water square next to
  the laying ship, a yard's square included, and a ship built on a yard with a mine on it appears on top of the mine
  without setting it off (both engines alike; a mine goes off only when a ship moves onto its square). A ship that
  later sails back into that yard sets it off. Should mines be kept off yard squares, or should a ship built there set
  it off? (The computer no longer lays mines on its own side's yards either way.)

- SEAL raids by a unit that just went over to the zombies (found 2026-12-21 03:17, rules audit, `ALL_CPU=1` on
  `zombie-people-parity.mjs`): a ship sunk by a zombie goes over with its SEAL Team aboard, and both are marked spent
  for that turn (no strike or move). But SEAL raids (`deploy_seal_team`) aren't held back by a spent ship or SEAL
  anywhere in the game, so the zombie fleet can raid with that SEAL from the ship in the very turn it turned (seen once
  in 48 computer-only games; both engines alike, online and offline agree). Should a SEAL Team that just went over
  wait for the zombies' next turn like the rest of the unit? Unchanged until the owner says. (Taking a SEAL already on
  the square aboard a ship that just turned is a free step, like a radar switch, and wasn't counted as a problem.)

## Done
- 2026-12-21 19:17: the computer's own turns on the world map and Three Isles in team games of 4 (`TEAMS=1` on
  `tests/e2e/cpu-world-game-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 18:17: the computer's own turns in fog in team games of 4 (`TEAMS=1` on
  `tests/e2e/cpu-fog-game-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 16:17: the world map's build phase in fog in team games of 4 through a person's taps (`TEAMS=1` on
  `tests/e2e/world-fog-build-people-parity.mjs`, also on Three Isles): rules held, nothing to fix.
- 2026-12-21 14:17: Three Isles' build phase in fog and storms through a person's taps (`LAYOUT=three_isles` on
  `tests/e2e/world-fog-build-people-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 13:17: Three Isles in fog and storms through a person's taps (`LAYOUT=three_isles` on
  `tests/e2e/world-fog-people-parity.mjs` and `tests/e2e/world-fog-strike-people-parity.mjs`): rules held, nothing
  to fix.
- 2026-12-21 12:17: a person's moves on Three Isles and the world map in zombie games, step by step (`ZOMBIE=1` on
  `tests/e2e/world-move-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 11:17: Three Isles played through by computers in zombie games (`LAYOUT=three_isles ZOMBIE=1` on
  `tests/e2e/cpu-world-game-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 10:17: the world map played through by computers in zombie games (`ZOMBIE=1` on
  `tests/e2e/cpu-world-game-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 09:17: saved games reopened in world map, team, per-seat level and mission games (`WIDE=1` on
  `tests/e2e/resume-parity.mjs`): rules held, nothing to fix.
- 2026-12-21 08:17: the world map's fog and storms in zombie games (`ZOMBIE=1` on
  `tests/e2e/world-fog-people-parity.mjs` and `tests/e2e/world-fog-strike-people-parity.mjs`): rules held, offline
  and online agree.
- 2026-12-21 06:17: the world map's build phase in zombie games (`ZOMBIE=1` on
  `tests/e2e/world-build-people-parity.mjs`): rules held, offline and online agree.
- 2026-12-21 03:17: the computer in zombie games, every seat a computer (`ALL_CPU=1` on
  `tests/e2e/zombie-people-parity.mjs`): rules held, offline and online agree; one question for the owner (SEAL raids
  by a unit that just went over, above).
- 2026-12-21 01:17: zombie mode through a person's taps (`tests/e2e/zombie-people-parity.mjs`): an aircraft or SWCC
  that had just gone over to the zombies could still strike, then fly on, in the zombies' same turn (infection reset
  the counts those units use for strikes); now spent until the zombies' next turn, both engines (`08-unit-rules.js`,
  `server/gameEngine.ts`).
- 2026-12-21 00:17: rules audit of King of the Hill, domination and Pirate Killer on the ocean maps through a
  person's taps, offline and online (`tests/e2e/points-people-parity.mjs`): 24 games, rules held, nothing to fix.
- 2026-12-20 23:17: rules audit of the clear-weather campaign missions (Shakedown Cruise, Wolfpack, Hold the Line,
  Harbor Assault) through a person's taps, solo and co-op, offline and online: 24 games, rules held, nothing to fix.
- 2026-12-20 22:17: First Command tutorial (`07a-scenarios.js`, `17-selection-and-input.js`): step 3 asks to tap the
  enemy frigate with nothing selected to see its red striped zone, but whenever a ship could reach the frigate (from
  the start) that tap opened the attack card, so on a phone the step could only be skipped; and once the frigate was
  fired at (or sunk) the coach stayed on "Read the threat" for good. During that step the tap now shows the zone, and
  firing first passes the step. Check: `tests/e2e/tutorial-coach.mjs` (every step through real taps at 393x852,
  393x660, landscape, desktop; fails before, passes after); the tutorial's board online agrees
  (`MISSIONS=tutorial node tests/e2e/mission-fog-people-parity.mjs`).
- 2026-12-20 21:17: rules audit, campaign missions in fog and storms (Storm Front, Trident) through a person's taps,
  solo, co-op on one device and co-op online: rules held, nothing to fix. Check:
  `tests/e2e/mission-fog-people-parity.mjs`.
- 2026-12-20 20:17: SEAL Teams offline (`14-local-engine.js`): a SEAL capture didn't run the winner check offline (the
  server's does), so capturing the last ship of a Gauntlet wave, or the island or ship that decides a game, only
  counted after a later move. Now it counts at once, both ways. Check: `tests/e2e/gauntlet-fog-people-parity.mjs`
  (Harbor Town and the Gauntlet in fog and storms; fog held).
- 2026-12-20 19:17: world map fog, build phase (`09-movement-and-attack-rules.js`, `17-selection-and-input.js`): with
  the Marine Raiders key pressed the board lit every drop square except those holding an enemy, seen or not, so in fog
  the dark square showed where a hidden army stood. Drops are now lit as the side sees them; the drop itself still
  checks every unit (a tap on a lit square with a hidden enemy says "Raiders can't drop there."). Check:
  `tests/e2e/world-fog-build-people-parity.mjs`.
- 2026-12-20 18:17: rules audit, aircraft and ships striking armies on the world map in fog and storms through a
  person's taps: rules held, nothing to fix. Check: `tests/e2e/world-fog-strike-people-parity.mjs`.
- 2026-12-20 17:17: world map fog (`12f-risk-armies.js`): in foggy and stormy games the board no longer lights a Risk
  battle or a shore assault against an army the side can't see (its counter wasn't drawn, so the red land showed where
  it hid), and a tap on that land with nothing picked up no longer opens a battle card against it. The computer
  already played from the same view (`15f-cpu-fog.js`). Check: `tests/e2e/world-fog-people-parity.mjs`.
- 2026-12-20 16:17: world map flags (`shared/world-map.js`, `server/roomManager.ts`, `14-local-engine.js`,
  `server/gameEngine.ts`): a troop carrying a flag that fell in a land battle no longer takes the flag with it (it
  drops on its square, both engines); a flag follows its troop when troops gather; online lets a land army march with
  its flag carrier, as offline; a harbor that takes the last territory wins at once, both engines. Check:
  `tests/e2e/world-flag-people-parity.mjs`; text-fit scans the world map's flag goal lines.
- 2026-12-20 15:17: world map harbors and lone Marines (`shared/world-map.js`, `09-movement-and-attack-rules.js`,
  `14-local-engine.js`, `server/gameEngine.ts`, `12f-risk-armies.js`): an assault ship's "Build harbor" took a world
  map territory (the Hill included) with the enemy's army still in it, both engines; now refused while any enemy is
  there, like a march or SEAL raid. A lone Marine marched or landed onto its own helicopter's square went aboard
  instead of holding the land; it now picks a square where it stays ashore. Checks:
  `tests/e2e/world-score-people-parity.mjs`, `server/tests/world-harbor-capture.test.ts`, text-fit's world goal lines.
- 2026-12-20 14:17: world map SEAL raids and boarding (`shared/world-map.js`, `08-unit-rules.js`,
  `14-local-engine.js`, `server/gameEngine.ts`, `12f-risk-armies.js`): a SEAL raid from a ship took a whole enemy
  territory with the enemy's troops still standing in it (both engines), and a territory raid flipped only a dock on
  the territory's first square; now the raid key lists only land no enemy holds, both engines refuse the rest, and a
  raid takes the land as troops do (its docks and stored resources). The army's boarding sheet sent SEAL Teams,
  which swam onto the ship's square without boarding; it now sends Marines and Raiders (SEALs keep their own Board
  key). Checks: `tests/e2e/world-elite-people-parity.mjs`, `server/tests/world-seal-raid.test.ts`, a text-fit view of
  the battle card with Raiders and SEALs.
- 2026-12-20 13:17: computer world-map stand-offs, main cause (`15b-cpu-world.js`, `15c-cpu-brain.js`): with nothing
  else affordable, a computer fleet bought a Marine at its shipyard every turn (and a +240 "spend, the dock can wait"
  pull in the brain layer made it the top pick), where it stands on the yard's water until a ship carries it: one
  fleet had 70 parked there after 40 turns, another 721 on the world map, and nothing else was built. Now, with two
  already waiting, the computer saves the money (a transport or a warship once affordable), and a Marine drop on a
  territory whose army is already 8+ and not outnumbered by more than a quarter is skipped too. Measured with the
  new `tests/e2e/world-standoff-bench.mjs` (Hard, 2 fleets, carrier games to turn 40): Three Isles 48 of 48 games
  end vs 36 of 48 before; world map 8 of 8 vs 6 of 8 (turn 30); one fleet with the change against one without
  (`OFF=alt`, 3 seeds): the one with it won 40 of 62 finished games.
- 2026-12-20 13:17: aircraft and ships striking armies on the world map through the real taps, offline and online
  (`tests/e2e/world-strike-people-parity.mjs`, new): rules held (28 games, 7,477 picks compared, 6,107 wrong-device
  tries). Text-fit now also scans the strike card and the "Fire ships/aircraft instead" battle card.
- 2026-12-20 12:17: a person's world map action phase through the real taps, offline and online
  (`tests/e2e/world-action-people-parity.mjs`, new): marches on the army sheet, boarding, landings, storming a shore,
  battles with Roll once / Blitz on the card, keep attacking. Rules held (20 games, 6,250 picks). Fixed: a tap after a
  march sent online could throw (stale army); a helicopter over land offered a landing that did nothing; the "keep
  attacking" note named the wrong land / stayed silent on a second win. text-fit scans the march sheet and battle card.
- 2026-12-20 11:17: a person's world map build phase through the real taps, offline and online
  (`tests/e2e/world-build-people-parity.mjs`, new): continent Marines placed through the army sheet, Marine buys on
  gold squares (one build message per Marine), Raider drops, regroups, refused taps, the continent bonus count and
  the Place Marines key. Rules held (10 games, 780 picks). `tests/e2e/text-fit.mjs` now scans the world map's build
  sheets too (clean).
- 2026-12-20 10:17: a person's Gauntlet and Harbor Town turns through the real tap path, offline and online
  (`tests/e2e/gauntlet-people-parity.mjs`, new): build keys pressed as the menu draws them, the Next key, taps on lit
  squares, attacks, Marines placed on Three Isles' gold squares; every pick sent from the seat's own device must leave
  the same round, turn, banks and units online, and the other person's device is refused. The round banner drawn by
  the real applyGameState says each round once. Rules held (seeds 1 and 2, 24 games). Fixed: on world-style maps the
  Next key counted and handed over armies with nothing to do (no march, ship or attack); it now asks
  `getArmyTargets`, as the board does (`12b-battle-feel.js`). Layout of the
  build menu, Next key and banner at 320x568 to desktop: nothing out of its box.
- 2026-12-20 09:17: the Gauntlet's wave spawns and round hand-over over whole games (`tests/e2e/gauntlet-wave-parity.mjs`,
  new). Rules held offline and online: same round, round to come, turn, phase, winner and units after every computer
  pick, each wave landing on the same squares with the same aircraft and troops aboard; waves match the list, land on
  open water off the yards, rounds move on one at a time once a wave is gone. Three Isles territory wins in wave modes
  put to the owner. Layout: "END PHASE" spilled out of its key on portrait phones when Attack shared the dock; context
  keys now share the one-row dock (`06-phone.css`), text-fit checks dock keys.
- 2026-12-20 08:17: Harbor Town's shared yard over whole games (`tests/e2e/harbor-yard-parity.mjs`, new). Rules held
  offline and online: same yard holder, capture, round, round still to come and round turn counts after every
  computer pick (units too for moves, builds and phase ends), the yard changes hands only under a ship of the new
  holder, builds land only at a yard of the builder's side, and builds and repairs probed at the central yard for
  every friendly fleet (own, ally's, enemy's) get the same answer. Play: a friendly computer fleet in round 4 whose
  way to the yard started by sailing away from it (the yard behind its island) ended every turn without moving, for
  good (170 turns seen, waves gone, town never taken): the harbor pull measured the straight line. Ships now go by
  sea distance round land (`getCpuHarborSeaDistance`, `15-cpu-ai.js`). The check now fails on such a stall (fails
  before, passes after).
- 2026-12-20 07:17: the computer's torpedoes, Tomahawks and special weapons at escorted ships
  (`tests/e2e/cpu-strike-parity.mjs`, new). Rules held offline and online (escorts soak every strike first; no
  dice-free strike left different HP offline and online). Play: the computer scored a torpedo or Tomahawk at an
  escorted ship as if the escorts weren't there and never credited the escorts a strike sinks on the way; special
  weapons didn't credit them either. Now `getCpuStrikeOdds` (`15a-cpu-tactics.js`) lands each strike as the engines do
  (escorts first, flares spoil a lethal hit) for all three (`15-cpu-ai.js`). Value given up per strike at levels 2-5:
  ~8-13 before, ~3-7 after (600 boards, two seeds).
- 2026-12-20 06:17: the computer's focus fire (`tests/e2e/cpu-focus-parity.mjs`, new). Levels 2-5 fired at an escort
  destroyer instead of the ship it guards on ~37% of the shots where that came up, though under the escort rule the
  shot at the ship hits the escort the same and the rest reaches the ship. The computer now lands hits as the engines'
  escort rule does (`getCpuEscortSpread`, `15a-cpu-tactics.js`), counts escorts sunk on the way, and levels 4-5 look ahead
  from each outcome (`15e-cpu-elite.js`): 5% after. Every action goes through offline and online; no friendly hits.
  Hard with vs without: 125-123 in 400 games (even).
- 2026-12-20 05:17: the computer's battleship fire patterns (`15g-cpu-patterns.js`, new; `tests/e2e/cpu-pattern-parity.mjs`,
  new). The computer only ever fired a battleship's plain three dice. Levels 2-5 now pick vertical, horizontal or convoy
  when that shot is clearly worth more (every way the dice can land counted, escorts, shared destroyer fire and flares as
  the engines do them; fog: only enemies it can see). 400 boards (2 seeds), 400 shots each through both engines: the
  engines agree, no own or teammate's unit is hit, the target is never hit while its escort is afloat, every pick is one
  the card offers and goes through offline and online, level 1 never picks one, picks don't change with hidden units.
- 2026-12-20 05:17: world map, a Marine riding a helicopter: the computer listed a "move" onto its own square; offline it
  stepped off and back on and was marked as moved, online nothing happened. A move that goes nowhere now does nothing
  offline too (`resolveMoveOnState`), and the computer no longer lists it (`15b-cpu-world.js`). `undo-game-parity.mjs`
  checks the moved mark for units on a transport again (seeds 1 and 2 pass).
- 2026-12-20 04:17: battleship fire patterns and Saturation strike audit (`tests/e2e/pattern-odds-parity.mjs`,
  `tests/e2e/saturation-parity.mjs`, new): 500 pattern boards in team games, 1,500 shots each through both engines,
  which agree; no own or teammate's unit hit, nothing outside the pattern hit, escorts always shield the target;
  Saturation's attacks all ones the server takes, never at a teammate. Fixed the card's convoy pattern forecast
  (`12a-combat-preview.js`, display only): the other two dice wear down escorts or land on a destroyer target as an
  escort; the B-2 stick walk now follows the engines' single-die rule exactly.
- 2026-12-20 03:17: ramming audit (`tests/e2e/ram-parity.mjs`, new): 1,000 probe boards (2 fleets and 4 in teams, clear
  and fog), 1,079 rams through both engines: the Ram card and the computer offer exactly the rams the rule allows,
  client and server leave the same board, the escort rule holds (an escort of the target's own fleet sinks in its
  place, 254 times), the card's preview matches, one ram per fleet per turn. Nothing to fix.
- 2026-12-20 02:17: attack card odds audit (`tests/e2e/preview-odds-parity.mjs`, new): 900 random boards, 1,000 volleys
  each through both engines, which agree. Before the fix the card was off on 13 of the first 450 boards; fixed in
  `12a-combat-preview.js`: aircraft facing enemy air defence (cruiser radar, F-22 patrol) now count being shot down
  before the strike (sink odds, HP lost, chance of losing it); a B-2's bomb stick counts the bombs that wear down the
  escorts; special weapons at a destroyer no longer share the hits with the destroyers beside it; escorts that sink
  mid-volley are followed one by one, as the engines do.
- 2026-12-20 01:17: stealth stripping audit (`tests/e2e/stealth-strip-parity.mjs`, new): drones and cruiser radar
  probed square by square, 166,374 cases, both engines agree and the rule held. One return-fire question logged.
- 2026-12-20 00:17: the Undo key over whole games audit (`tests/e2e/undo-game-parity.mjs`, new): offline held. Online
  fix: a computer's move (sent by the host's device) left an undo on the server, so `undo_last_move` could take it
  back; now refused, as offline (`server/roomManager.ts`, test in `server/tests/room-undo.test.ts`).
- 2026-12-19 23:17: aircraft away from their decks audit (`tests/e2e/aircraft-game-parity.mjs`, new): 80 whole games,
  rules held, both engines agree; nothing to fix.
- 2026-12-19 22:17: carrier deck audit (`tests/e2e/carrier-parity.mjs`, new): decks held in whole games; offline, the unit card
  offered Take Off / Land on another fleet's helicopter and it worked; now only the side to play, in the action phase.
- 2026-12-19 21:17: harbor and SEAL raid audit (`tests/e2e/raid-parity.mjs`); online SEAL deploys that can't go through now say so.
- 2026-12-19 19:17: mines rules audit (tests/e2e/mine-parity.mjs, new; server/tests/mine-targets.test.ts): "Mines
  cannot be attacked", but a Tomahawk or a torpedo could be fired at an enemy mine (both engines); now refused. The
  computer laid mines on its own yard square and sailed its own ships onto its own side's mines; it no longer does.
- 2026-12-19 18:17: Arctic icebergs rules audit (tests/e2e/arctic-parity.mjs, new): 120 opening boards and 32 whole
  Arctic games agree offline and online pick for pick, 3,880 drifts; icebergs keep their count, drift one square at a
  turn's start onto open sea only, never under a ship. Nothing to fix.
- 2026-12-19 17:17: Three Isles rules audit (`LAYOUT=three_isles` on world-move-parity.mjs and
  cpu-world-game-parity.mjs): a person's moves (140 boards) and 24 computer games agree offline and online; nothing to
  fix. Computer games there can stall in a Marine arms race (logged under World map stand-offs).
- 2026-12-19 16:17: Strait map and island density rules audit (tests/e2e/strait-density-parity.mjs, new): 180
  opening boards a seed (Strait, random, Arctic; scarce, normal, dense; 2-4 fleets) agree offline and online, and
  16 games each played through. Fixed in both engines: about 1 dense random or Arctic board in 2,000 ringed a
  fleet's yard with islands so it could never sail out; the islands are now dealt again until every yard reaches
  every other by sea (`areShipyardsConnectedBySea`, 05-units.js and roomManager.ts; server/tests/island-walls.test.ts).
- 2026-12-19 15:17: custom board editor rules audit (tests/e2e/custom-board-parity.mjs, new): random boards as the
  editor lets you lay them plus boards it must refuse (an island on any fleet's yard, overlap, too few, off the
  board), 2-4 fleets; the lobby and the server agree on which may be played; opening boards match offline and online
  with the same dice; then whole games replayed online seat by seat. Fixed (client, offline and the lobby of online
  rooms): with 3 or 4 fleets the editor let you put an island on the 3rd or 4th fleet's starting yard (mid top / mid
  bottom edge), which the server refuses; offline that fleet's carrier group then started on land, online the room
  couldn't start. The editor now greys out and marks those yards (`getCustomBoardMapData`, 05-units.js), a saved
  board keeps only islands that may still stand, and the lobby says when an island sits on a yard.
- 2026-12-19 14:17: Capture the Flag and Smear the Engineer played by people rules audit
  (tests/e2e/flag-people-parity.mjs, new): people's moves go through the real tap path (`handleTileClick` on the
  squares the board lights up, stacks as the stack picker offers them), leaning towards loose flags and home yards.
  Fixed in both engines: a Marine Squad holding a flag that went aboard (an amphibious ship or a helicopter picking it
  up) kept the flag, but the flag stayed on the square where it boarded while the ship sailed on, so it was drawn in
  the wrong place and its carrier was elsewhere. The flag now goes with the squad (`syncCarriedFlagToUnit`,
  05-units.js / 14-local-engine.js; `syncTransportedUnitsForCarrier`, gameEngine.ts). Server test
  `server/tests/flag-aboard.test.ts`.
- 2026-12-19 13:17: training missions and campaign rules audit (tests/e2e/mission-parity.mjs, new): every mission solo,
  co-op on one device and co-op online. Fixed in both engines: Wolfpack (chapter 2) gives you submarines and a
  destroyer but no carrier, so the carrier rule counted your fleet out on the first action and the computer won
  before a shot was fired; a mission fleet built without a carrier (`state.carrierlessPlayers`) now stays in while any
  of its ships is afloat (`isStillInCarrierGame`, 10-npc-factions.js / gameEngine.ts). The goal line says so too.
- 2026-12-19 12:17: mixed people and computer games rules audit (tests/e2e/mixed-seat-parity.mjs): 32 games (pass &
  play offline, a room of up to three people online), 10,634 picks (5,028 people's, 5,606 computers') replayed online
  from the seat's own device with the same dice, 11,147 sent from someone else's device (all refused, nothing
  changed), 487 hand-overs between people, 823 fog boards drawn. Rules held; nothing to fix.
- 2026-12-19 11:17: fog and storm games played by the computer rules audit (tests/e2e/cpu-fog-game-parity.mjs): 32
  games, ~99,500 listed actions and 12,301 computer picks replayed online with the same dice; the fair view held.
  Fixed offline: pirates in fog sailed onto a hidden submarine's square (the fog masking for people applied to them).
- 2026-12-19 09:17: the world map played through by the computer rules audit (tests/e2e/cpu-world-game-parity.mjs):
  ~91,000 listed actions and 15,331 computer picks (ends of turn included) replayed online with the same dice (two
  seeds) left the same territories, Marines to place, units and winner; seat 1's Marines placed as the computer does
  online too. Nothing to fix; world map stand-offs added to Open.
- 2026-12-19 08:17: King of the Hill and Pirate Killer played by the computer rules audit
  (tests/e2e/cpu-points-parity.mjs): ~67,000 listed actions and 12,788 computer picks (ends of turn included) replayed
  online with the same dice (two seeds) left the same points, hill holder, units and winner. Nothing to fix.
- 2026-12-19 07:17: flag games played by the computer rules audit (tests/e2e/cpu-ctf-parity.mjs): Capture the Flag and
  Smear the Engineer, 2-4 fleets, teams; ~99,500 listed actions and 7,834 computer moves replayed online with the same
  dice (seed 3) left the same flags, carriers, points and winner. Nothing to fix.
- 2026-12-19 06:17: the computer's turns in the Gauntlet and Harbor Town rules audit (tests/e2e/cpu-waves-parity.mjs):
  ~96,000 listed actions on 1,171 sampled turns, offline and online. Fixed in both engines: an SWCC that used up its
  move in a convoy got a full move back (offline it sailed twice; online the server refused). Fixed: the harbor key
  and the computer offered islands with a tower or an enemy harbor (always refused) and missed the Arctic hill.
- 2026-12-19 05:17: world map moves rules audit (tests/e2e/world-move-parity.mjs): every square offered to a person's
  troops, ships and stacks matched the server on 100 boards (two seeds), and ~16,000 moves made in both engines left the
  same board. Nothing to fix.
- 2026-12-19 04:17: saving and reopening an offline game rules audit (tests/e2e/resume-parity.mjs): 182 reopens after
  a reload, state, moves on offer and computer seats unchanged, computer turns carry on. Nothing to fix.
- 2026-12-19 03:17: Gauntlet and Harbor Town wave rounds rules audit, offline and online (tests/e2e/waves-parity.mjs):
  engines agree. Fixed in both: a Harbor Town round's five-turn countdown waited on every seat, so once a co-op fleet
  was wiped out or one of the two Extreme wave fleets was sunk the next wave never came by turns (the banner stuck
  at "0/5" or "2/5"). It now counts only the fleets still in the game, the ones that take turns.
- 2026-12-19: owner decided (memory): a ship that fired may still deploy its SEAL Team, and moves that hit a mine or
  a hidden ship keep their undo. Both left as they are; removed from "Needs the owner's decision".
- 2026-12-19 02:17: opening board rules audit, offline and online (tests/e2e/setup-parity.mjs). Fixed online: solo
  Extreme Gauntlet wave fleets were enemies of each other; King of the Hill picked the hill by fleets 1-2 only (3-4
  fleet games got a different hill); Strait 3-4 fleet banks kept a water square as their anchor. Offline: islands
  no longer move their anchor when a 3rd/4th yard is added unless the yard took it; a made-up hill is a full island.
- 2026-12-19 01:17: turn start rules audit (King of the Hill and Engineer points, shipyard income, dock goods, Harbor
  Town yard, sailboats, icebergs, loose units boarding), offline and online (tests/e2e/turn-start-parity.mjs): engines
  agree, rules hold. The match log's turn-start boarding lines now read "Black's F-35C Lightning II landed on a
  Ford-class Aircraft Carrier" instead of "Player 1 f35 auto-loaded onto carrier".
- 2026-12-19 00:17: special operations rules audit (mines, SEAL load/deploy, boarding, harbors), offline and online
  (tests/e2e/special-ops-parity.mjs). Fixed: SEALs took a teammate's island (both engines) or ship (online), and
  online assault ships re-captured their own side's islands.
- 2026-12-18 23:17: taking back a move (the Undo key) rules audit, offline and online: after a move both engines
  offer an undo that puts the board back exactly; after a second move the undo goes back to before it; any other
  action (attacks, torpedoes, Tomahawks, special weapons, mines, SEALs, harbors, boarding, radar, dives, helicopter
  landings, Auto Attack, end of phase) takes the undo away in both. Online-only fix: the server still took
  `undo_last_move` once the game had a winner (offline hides the key); now refused (`server/roomManager.ts`).
  `tests/e2e/undo-parity.mjs`. Open question for the owner: undo after setting off a mine or meeting a hidden ship
  (above). Next audit: world map troop steps and pirate movement.
- 2026-12-18 22:17: combat credit and veteran dice rules audit (kills and damage credited after gun attacks with return
  fire, torpedoes, Tomahawks, special weapons, ramming and Auto Attack; offline and online, units one kill short of a
  pennant so the extra die shows up later): Auto Attack credited no kills or damage in either engine, and its
  leftover volley records were paid out at the next gun attack (or swallowed a torpedo/missile kill). Each Auto
  Attack volley now credits its own kills, as a single attack does. 14-local-engine.js, gameEngine.ts;
  `tests/e2e/credit-parity.mjs`, server/tests/auto-attack-credit.test.ts. Next audit: world map troop steps and
  pirate movement.
- 2026-12-18 21:17: battleship fire patterns, submarine dives and radar switches rules audit (what the action panel
  offers but the computer's list doesn't; offline and online, step by step, with the escort rule checked after every
  link): 400 boards, 7,200 links, all matched and the escort rule held. Nothing to fix.
  `tests/e2e/battleship-parity.mjs`. Next audit: world map troop steps and pirate movement.
- 2026-12-18 20:17: aircraft sorties rules audit (take off, fly, strike, special weapons, land; offline and online,
  `tests/e2e/aircraft-parity.mjs`): offline a B-2 stayed "ready" after its one strike with no move left (it was only
  marked spent after 2 actions); now uses the attack limit, as online. 14-local-engine.js, 15e-cpu-elite.js.
- 2026-12-18 18:17: world map computer turns rules audit (troop steps, army marches, landings, Risk battles, Marines
  raised, fortify, ship builds; offline and online): online refused any army march of more than 3 troops with the
  ships' convoy cap, though armies on land have no stacking limit (offline); the computer's big marches stalled its
  turn online. Fixed in the server's move handler (`server/roomManager.ts`). `tests/e2e/world-cpu-parity.mjs`,
  `server/tests/world-army-march-online.test.ts`. Next audit: the computer in zombie and battleship modes.
- 2026-12-18 19:17: the computer in zombie, King of the Hill, domination and battleship-heavy games rules audit: every
  action it lists, and what it picks at levels 1 to 5, went through offline and online (320 boards, ~90,000
  actions), and it never aimed at its own side (teammates, fellow zombie fleets). Nothing to fix.
  `tests/e2e/cpu-mode-parity.mjs`. Next audit: world map troop steps and pirate movement.
- 2026-12-17 19:17: pirates' own turn rules audit: client and server agree dice for dice; rules held.
  `tests/e2e/pirate-parity.mjs`. Carrier repairs: engines agree, but the computer (team games) and the harbor-town
  Repair key offered repairs the rule refuses; both now use the fleet's own yard. `tests/e2e/repair-parity.mjs`.
  Next audit: refits at the yard.
- 2026-12-17 20:17: refits at the yard rules audit: both engines and the shipyard menu agreed; the computer planned
  refits at a teammate's yard in team games (and a Tomahawk for destroyers already carrying theirs), which both
  engines refuse; fixed (`getCpuBuildAnchor`, `15-cpu-ai.js`). `tests/e2e/refit-parity.mjs`. Next audit: CPU turn paths.
- 2026-12-17 21:17: the computer's own turn (action phase) rules audit: every action it lists as legal (moves,
  convoys, attacks, rams, prize crews, harbors, SEAL loads and drops, torpedoes, Tomahawks, specials, mines) went
  through offline and, as the message it sends, online: 270 boards, about 200,000 actions, none refused.
  `tests/e2e/cpu-turn-parity.mjs`. Next audit: the computer in fog games.
- 2026-12-17 22:17: the computer in fog and storms rules audit: fair view held (it never names a hidden unit), but
  its moves weren't resolved against the real board as a person's are, so a path through a hidden ship was refused
  online (and a plane onto a hidden carrier offline too), ending its phase; fixed (`resolveCpuFogMove`,
  `15f-cpu-fog.js`). `tests/e2e/cpu-fog-parity.mjs`. Next audit: world map computer turns online.
- 2026-12-17 17:17: fog, storms and icebergs rules audit: what each fleet sees, shots at hidden targets (guns,
  torpedoes past icebergs, Tomahawks, return fire) and iceberg drift all matched. Bug (both, client side): a move cut
  short in fog (a drone spotting a contact, a hidden stealthy enemy in the way) could stop on a square the mover may
  only pass through (an iceberg or enemy ship under a plane, a square reached only through the hidden enemy), so the
  move failed with "Destination is not a valid move." offline and online. It now stops on the last legal square
  (`getLegalMoveStop`, `16-pathfinding.js`). `tests/e2e/fog-parity.mjs`. Next audit: shipyard/build phase.
- 2026-12-17 18:17: shipyard/build phase rules audit: offline refused Marine Raider drops near a teammate's yard
  (online and the prompt allow them); fixed (`getMarineRaiderDeploymentTiles`). The server no longer builds towers,
  docks or flag bridges as units. `tests/e2e/shipyard-parity.mjs`, `server/tests/build-unit-online.test.ts`. Next
  audit: pirates' own turn.
- 2026-12-17 16:17: world map turn economy and turn order rules audit: economy matched (shared code); online carrier
  games still gave turns to a fleet whose carrier was sunk (offline skips it); fixed (`getNextPlayerInRotation`).
  `tests/e2e/economy-parity.mjs`, `server/tests/turn-rotation.test.ts`. Next audit: fog and icebergs.
- 2026-12-17 15:17: world map Risk battles rules audit: online, the attack handler refused troop battles that offline
  allows (lead troop had already fired this turn; tapped defender a SEAL more than a square away); fixed.
  `tests/e2e/world-parity.mjs`, `server/tests/world-risk-online.test.ts`. Next audit: world map turn economy.
- 2026-12-17 14:17: zombie-mode rules audit (zombie special weapons fired from range and their kills sank instead of
  infecting, fixed in both engines); `tests/e2e/zombie-parity.mjs`. Next audit: world map Risk battles.
- 2026-12-17 11:17: win-conditions rules audit (online team games and points races that could never end, fixed);
  text-fit covers the goal line in points and zombie modes and a team game's end report.
- 2026-12-17 10:17: post-move rules audit (team capture the flag and split-move detours fixed online); flag named on
  the unit card; text-fit covers the shipyard, match log, rules sheet and capture the flag.
- 2026-12-17 09:17: sideways and short phones: the orders panel cut by the keys now fades at its foot and reads
  "More orders" until it's scrolled to the end (it does scroll on touch; checked with a real touch drag). It can't
  simply fit: a battleship's orders run ~65 px over at 852x393 and 393x660. Rules audit: movement parity, client vs
  server; a SEAL Team aboard a submerged sub could leave it offline. Layout: `tests/e2e/text-fit.mjs`.
- 2026-12-17 06:17: online team games no longer hit a teammate (battleship line salvos, B-2 spreads, torpedoes,
  Tomahawks checked allies offline but not on the server). New check `tests/e2e/targeting-parity.mjs` (17,604
  attack cases agree). A pass & play game left for the lobby no longer risks reopening with a computer seat.
- 2026-12-17 04:20: pirate raids follow the escort rule (a destroyer escort soaks the hits one at a time; what it
  can't take reaches the carrier; before, every hit vanished into the escort). New engine parity check
  (`tests/e2e/engine-parity.mjs`). Landscape phones: a toast after the battle sits in the side rail, not on the board.
- 2026-12-16 04:20: in fog the computer remembers where it last saw an enemy carrier and heads there (until it can
  see the square again or the sighting is 4 rounds old), instead of forgetting it the moment it slips out of sight.
- 2026-12-16 03:17: the computer decides from what it can see in fog (all levels); free-for-all ships out of reach drift to the middle.
- 2026-12-16 02:20: Hard fleets far ahead in a free-for-all go for the kill. When a fleet is worth at least twice the
  strongest enemy fleet it can see (only in games with three or more fleets and no allies), it picks the weakest
  fleet's nearest carrier (that fleet's shipyard if fog hides every carrier); spare escorts leave a carrier (each
  keeps one destroyer), other ships close in, and idle aircraft stage forward onto squares where they can land
  (`getCpuPressTarget`, `15-cpu-ai.js`). New `tests/e2e/ffa-bench.mjs` for long free-for-alls.
- 2026-12-16 01:20: (1) the unit card's status line on a 375 px phone ("Ready · radar silent · to…") now takes a
  second line beside the radar scope instead of ending in "…", and the radar words are left to the scope (it reads
  "EMCON" or its reach; the words stay for screen readers, and show on the narrow sideways rail that hides the scope).
  (2) the "×140" shipyard stack was real: Hard kept buying aircraft that had nothing in reach and so never moved
  (seen again: 14 helicopters on a yard, 31 on a destroyer group). Hard (and levels 4-5) now stops buying aircraft
  while three already wait with no enemy within a move and a shot (`getCpuIdleAircraftCount`, `15-cpu-ai.js`).
- 2026-12-15 23:17: Computer skill in the lobby: on the world map (and for the zombie fleet) levels 4 and 5 play as Hard,
  since their look-ahead doesn't plan army battles or infection; the skill line under the keys now says so ("Merciless.
  ... On the world map it plays as Hard."). New `tests/e2e/cpu-phone-think.mjs` times the computer's choices on a phone
  screen with the CPU slowed 4x: level 5 median 46 ms, worst 142 ms.
- 2026-12-15 22:17: Wave modes (The Gauntlet, Harbor Town): the enemy waves' player card showed a bank they never spend
  ("Gray (CPU Hard) · 93 materials" by Harbor Town's turn 7) and a Build light that never comes on; it now counts the
  units the waves still have ("6 units left") and shows only Action. The Gauntlet's goal line was cut off on a 393 px
  phone ("ROUND 1 OF 10 · 2 ENEMIES ..."): the count now sits whole beside the round ("2 left"), as the carrier count
  does. A bank of one read "1 materials"; now "1 material".
- 2026-12-15 20:17: Picking a battle up again: a saved pass & play game reopened in fog or a storm went straight to the
  active fleet's board, so whoever opened it saw that fleet's sight; now it opens behind the cover ("Back to the battle ·
  Turn 1", "Gray's turn", "Start Gray's turn"). Leaving a game for the lobby left its toast ("New battle: Seal Team Six.")
  over the login card, and it came back under "Back to the battle" on resume; a game's toasts now go with it (one raised
  as you leave stays). Online battles in the profile's history name their map.
- 2026-12-15 18:17: Fog kept secrets on the board but not around it: the game log listed every enemy move with its
  squares ("Gray's Destroyer moved from G10 to F7.") and a View key that jumped there; the camera panned to hidden enemy
  ships as they moved; attack arrows and the dice tray showed battles between two other hidden fleets; and in pass & play
  with a computer after the second person, the board went back to the first person's view while the computer played.
  Now in fog and storms the log keeps only cards your side is in (plus captures) and folds the rest of a turn into
  "Hidden by the fog: Gray took 11 actions out of sight." (whole log after the battle); the camera, arrows and dice follow
  what you can see; the board keeps the view of whoever last played on the device.
- 2026-12-15 16:17: Pass & play: the board used to flip straight to the next fleet the moment End Turn was tapped, so the
  player who'd just moved saw the next fleet (in fog, everything it can see) and nothing said whose turn it was until turn 2.
  Now an opaque cover comes up as each person's turn starts: "Pass to Gray", their bank, units and the weather, and a
  "Start Gray's turn" key; a tap beside it or Escape doesn't lift it, and auto-advance and the turn briefing wait for it.
  Always on in fog and storms; Settings > "Pass & play cover" turns it off in clear weather. The lobby's seat rows read
  the same way for every fleet (who plays it beside its starting materials; "Computer", "Online player", "This device").
  The zoom keys above the board no longer end up off the screen after a redraw under an open sheet.
- 2026-12-15 14:17: Picking a ship on a phone: press and hold a red number on a move square to light up the enemies
  that could hit you there and get a toast naming them ("2 enemies could hit you at B2 next turn: Destroyer, MH-60R
  Seahawk."); letting go doesn't move the ship. On short phones a count on a yard square holding a unit sits halfway down,
  clear of "Yard". Arctic Pass: frozen fields side by side join into one sheet of pack ice.
- 2026-12-14 12:04: Picking a ship: the red numbers on its move squares (enemies that could hit it there) get a one-time
  "Red numbers" tip, sit in the top right corner clear of the units' type and health tags (smaller on short phones), and
  the unit card's line leads with the status ("Ready · radar on · 3 dmg dealt") instead of cutting it.
- 2026-12-14 10:04: The start of a battle: the opening stack where the whole fleet waits ("Yard ×3") now glows amber
  on turn 1 until a unit is picked, and a one-time "Your fleet" tip says the fleet starts stacked there (tap it to pick
  a ship or move them together). The lobby's Arctic Pass card draws frozen fields as grey-blue pack-ice slabs like
  the board, not white shapes that looked like the icebergs.
- 2026-12-14 06:04: Arctic Pass's frozen fields were flat white squares (read as blank tiles): now pack-ice slabs
  in the water, distinct from icebergs, and tapping one says it can't be captured or built on. Player cards say
  their number is materials ("2 MATERIALS"; "MAT" with four fleets on narrow phones).
- 2026-12-14 04:04: Tapping a ship on a phone: the unit card's height slide made the page restyle
  itself every frame (a custom property on `<body>` followed the card's height); a tap now costs about
  half the main-thread work (~557 -> ~260 ms at 4x slowdown) and the card takes its new height at once,
  its contents fading in. Performance part 5.
- 2026-12-14 00:04: The end and start of a battle: a battle the player lost is no longer cheered (the
  computer's fleet got fireworks and "HOOYAH!" on every ship over the defeat); a win gets about five
  seconds of fireworks inside the board's frame instead of bursts for as long as the finished board
  stayed open (some landed over the player cards); the winning fleet's card shows a "Winner" chip in
  place of the dead Action / Build lights; the first turn callout no longer fades in over the phase
  banner and the "New battle" toast (three lines of text read through each other for a moment).
- 2026-12-13 20:04: Phones stay cool with a ship selected: the pulsing glow on squares you can move to or
  strike and the radar scope's sweep now run on the compositor (main thread ~780 -> ~2 ms a second at
  4x slowdown, also on the world map); an island the amphibious ship can build a harbor on gets an
  amber ring (it had no mark, only the Build harbor key said so).
- 2026-12-13 16:04: Toasts and a selected ship on phones: tapping a ship no longer hides its card under
  a toast already read ("New battle: ..." blanked the whole card for seconds); a new toast over the
  dock takes only its own height, so the ship's Move / Range / Attack row stays in view.
- 2026-12-13 12:04: Online rooms: a two-fleet game no longer shows Green and Red cards with 0 materials;
  an empty seat reads "Open seat", the banner names the room while it waits for a friend, and the host
  is told "<name> joined as Gray." when the friend sits down.
- 2026-12-13 08:04: World map on phones: ships side by side no longer cover each other's health
  badges ("C 5/" under "A 3/3"); a crowded badge moves to its square's top edge or slides aside, and
  an army counter no longer hides a dock's health (it drops just under the counter).
- 2026-12-13 04:04: With a ship selected, More no longer squeezes seven keys into one row on
  upright phones ("DESELEC", "MAIN M"): Main menu, Rules and End game get their own row, and
  sideways the unit card stays on screen. The custom board editor fits a phone: all 11 columns
  (was 6), text inside the card, Save Board in reach at the card's foot.
- 2026-12-13 00:04: A mission briefing and the guided game's coach no longer cover the player
  cards on upright phones: the card takes the phase banner's slot under them, so whose turn it is
  and each fleet's materials stay in view (`placeTutorialCoachUnderCards`, `07a-scenarios.js`).
  A short or quiet battle's report drops its empty boxes ("too short to chart", MVP "—", biggest
  battle "—") for one line saying what didn't happen; a highlight that did happen keeps its box,
  full width (`renderEndReportCard`, `22d-premium-progress.js`). The fleet table now shows above
  the keys at 393x660.
- 2026-12-12 20:04: Shipyard upgrades one key per kind of ship: four aircraft at the yard meant
  "Flares: F/A-18 Super Hornet 1 / 2 / 3" plus "MH-60R Seahawk 4" (numbered across every aircraft,
  and no way to tell planes apart on a shared square). Alike ships share one key ("F/A-18 Super
  Hornet ×3"; spoken "one of 3"); ships that differ in HP or kit keep their own key with "HP 2/3".
  Torpedo, mine, Tomahawk, reload and Admiral keys group the same way. Ship pictures on these keys
  lie on their side like the unit keys (the upright carrier on Repair carrier was a dark sliver).
  A new campaign mission no longer shows "New battle: <name>" under its briefing card.
- 2026-12-12 16:04: Shipyard upgrades on phones: torpedoes, flares, mines, Tomahawks, reloads,
  carrier repair, the Admiral and island docks / towers / harbors were 160-210 px cards in stencil
  capitals ("LOAD FLARES ON F/A-18 SUPER HORNET 1 / COST: 2 • ONE LETHAL HIT ...") that gave no
  reason when greyed out. They're the unit keys' compact look now (icon with the cost on its corner,
  "Flares", "F/A-18 Super Hornet 2", what it does or "Need 3 more"), 56-96 px, under "Weapons and
  repairs" and "Island works"; repeated kinds say what they do once. The list sat ~800-1600 px below
  the unit keys: an "Upgrades 7" key in the menu's header jumps there and back ("Units").
- 2026-12-12 14:04: Profile Medals and Cosmetics on phones: medals are compact rows (icon, name,
  how to earn, date or XP) under "Earned" and "Still to earn", so 7-8 show on a 660 px screen
  (was 4) and the tab is a third shorter at 320 px; a locked medal names the cosmetic it unlocks,
  and Veteran / Centurion show "7 / 10 battles" with a bar (also on Gunmetal's lock). Cosmetics
  sit three to a row (two at 320 px) with plain-type lock lines. A brand-new profile shows one
  "Your record starts with your first battle" line instead of nine zero stats and an empty history.
- 2026-12-12 12:04: Profile on phones: the Career tab opens with the campaign's progress (chapter
  lights, "2 / 6", what's next) and a Continue / Start training / Replay a mission key that opens
  the mission picker; the nine stats sit three to a row in smaller tiles so the battle history
  starts on a 660 px screen; the dark strip under the Career / Medals / Cosmetics keys is gone.
  The finale's tag reads "Chapter 6 · Finale" (was "Finale · Hard CPU").
- 2026-12-12 10:04: Training & Scenarios picker in the hardware look: 44 px mission keys (amber
  Solo, two co-op keys), locked chapters say which mission unlocks them instead of three faded dead
  keys, each campaign card lists its map, opponent level and weather, the next mission is lit and
  the picker opens on it, chapter lights for progress. The lobby's Training tile shows "Start
  here", chapters done ("2 / 6") or "Won".
- 2026-12-12 08:04: sideways small phones: zoom keys beside the board at 667x375 / 640x360, the
  More row keeps "Main menu" whole on the computer's turn, the report's strength chart fits its
  drawing; a trimmed game log no longer opens with stray dice / "No return fire." cards.
- 2026-12-12 04:04: The attack card on upright phones takes the action keys' place, so its volley
  list shows 3+ ships at 393x852 and 2 at 393x660 (was 1 and 0); tighter odds boxes; a ship's
  "sunk" risk no longer cut off. First-run tips step aside when the phase moves on.
- 2026-12-12 02:04: The battle camera on phones. Its push-in scales the board for a second or two,
  and everything placed around the board measured the zoomed box: the zoom keys jumped onto the
  Gray player card or mid-board and stayed there after the shot, the dice tray sat over the scores,
  the board re-centred wrongly once the shot ended, and the zoomed board painted over the phase
  chips (ACTION / BUILD). A new `getBoardLayoutRect()` (`22-premium-core.js`) undoes the camera's
  scale for those measurements; the player cards and chips stay on top while it plays. Arctic ice
  floes lost their "ICE" tag (a dozen per board, crowding the unit labels on them). New UI smoke
  check (fails on the previous build).
- 2026-12-12 00:04: The game log in pirate and zombie games. Checked with real all-computer games
  at 393x852: every pirate battle was 3-6 loose cards ("Counterattack: defender destroyed." and
  "Attack roll 1: miss (0.10)." as cards of their own) because the grouping only knew fleets 1-4,
  and the pirates' dice read "Gray rolled a 0.30" (whoever attacked last). Pirate battles are now
  one card each, the pirates roll their own dice, a Pirate Point joins the kill that earned it,
  flares and marines lost with their transport join their battle, and a zombie infection is its
  card's headline. The pirates' turn has its own "Pirates" divider instead of opening the next
  fleet's turn, and "Black gained 1 shipyard income." (a card every turn) is "+1 income" on the
  fleet's turn divider. Under All, a log with only a phase line no longer shows "Nothing of that
  kind yet. Show all 1 event".
- 2026-12-11 22:04: The game log, the rest of the battles, and saved missions. (1) Only plain gun
  attacks were one card: torpedoes, Tomahawks, SM-6 / Harpoon / JASSM shots, broadside and convoy
  modes, rams and mines were still 2-5 loose cards each ("SM-6 roll 1: hit (0.77)." alone as a
  card), and world-map battles listed each dice round as its own card. Each is now one card with
  the outcome as headline; air-defence intercepts join the strike they met (or stand alone when
  they shot every attacker down); a mine joins the move that set it off; world-map rounds read
  "Round 1: Black 6-4-2 vs Gray 5-3. Gray lost 2." under "won the battle for ...", and a battle
  that took land also shows under Captures. (2) An aircraft's move, strike and move on is one card
  (both legs in its details). (3) Weapon rolls read "Black rolled a 0.77 for a hit." like gun rolls;
  "Harpoon: automatic hit." reads "The Harpoon hit automatically." (`buildLogDisplayGroups`,
  `22c-premium-info.js`; `formatLogEntries`, `07-session-and-lobby.js`). (4) A saved mission or the
  training game opened again from the lobby lost its coach and its Next mission key; the save now
  keeps both (`getSavedMissionRecord`, `restoreSavedMission`, `07a-scenarios.js`).
- 2026-12-11: The game log on phones. (1) One attack was 4-6 separate cards and, read newest first,
  ran backwards ("Counterattack: none" above the shot it answered, the roll below it). Each attack is
  now one card: the outcome as its headline, then the shot, rolls, missiles shot down, a sinking
  (highlighted) and the return fire in the order they happened (`buildLogDisplayGroups`,
  `22c-premium-info.js`). (2) No sense of whose turn a line belonged to: dividers "Turn 4 · Black"
  (fleet colour, "now" on the current turn) replace the "ended their turn" / "entered build phase"
  cards; turn numbers count back the way the engine counts. (3) The sheet's top spent ~150 px on a
  title, a subtitle and a second "Match log" heading, and the filters wrapped to two rows: the log
  sheet now has one title, the filters fit one row and stay in view while the list scrolls
  (`11-mechanical.css`). The Settings sheet keeps its "Match log" heading.
- 2026-12-11: Campaign missions on phones. (1) A mission's briefing stayed full over the board while
  you played: once a ship was tapped (the board rises for its card) it hid most of the board at
  393x660. It now folds to the coach's strip (title, the mission's one-line goal, More) and the
  board fits below it; Begin mission is the amber key (`fitTutorialCoach`, `07a-scenarios.js`).
  (2) A won mission said "Next up: Wolfpack" only in a toast; the finished board and the report now
  lead with Next mission (same solo / co-op on this device), and a lost one with Retry mission
  (`getFinishedMissionFollowUp`, `syncWinnerMissionKeys`). (3) Play again on the training game
  started a plain rematch without the coach; a mission or the training game now restarts as itself.
- 2026-12-11: How a battle ended, in every mode. (1) The finished board's card and the end report
  say how the battle was won ("First to 5 points on the Hill.", "Sank every enemy aircraft
  carrier.", "Every survivor ship was infected or sunk.", ...; `describeBattleWin`,
  `02-game-settings.js`); it used to say only "Battle over after 4 turns." (2) Points modes (King
  of the Hill, Pirate Killer, Smear the Engineer) show each fleet's score as a coloured dot and
  points beside the goal ("● 3 ● 1 /5"), which never shortens; on a phone the line read "King of the
  Hill (Black 2 • Gray (CPU Me…" with Gray's points cut off. "Sink the carriers" keeps "1 left"
  whole at 320 px. (3) A finished board no longer lights the last mover's player card and phase
  chip, and the zombie winner reads "Zombie Fleet (Gray, CPU Easy)", not brackets in brackets.
- 2026-12-11: Small sideways phones and status messages. (1) At 667x375 the docked attack card
  fits without scrolling: its weapon keys no longer slide under Cancel / Fire and the "No return
  fire" note shows (odds two to a row, tighter weapon keys; the track number and "or tap the target
  again" hint step aside). (2) A narrow unit card (250 px rail) drops the radar scope picture so the
  status reads "Ready · radar on", not "Ready · ra…". (3) Toast lines no longer run past their panel
  in the rail. (4) A toast that the "Now acting" card covers (the new battle's name, ~1.5 s of its
  3 s) gets its reading time after the card leaves.
- 2026-12-11: Phone held sideways with a ship selected. (1) The control rail takes the width the
  board leaves (250-400 px, was 250-280 with ~200 px empty beside the board), and the zoom keys stand
  in the margin beside the board instead of on its top-right squares. (2) While a unit or target is
  worked the rail's player cards and turn banner fold away (as upright) and the orders scroll between
  the unit card and the keys: the unit card had been pushed ~60 px off the top (name and HP hidden)
  over the player cards. Keys share one row where the rail is wide enough. (3) The attack card takes
  the rail down to the keys (it had ~160 px, its Fire row over the odds). (4) Unit card stat values
  never cut off ("RET FI... 1..." at 320 px): the label gives way, "Ret fire" reads "Ret" on narrow cards.
- 2026-12-11: Rules sheet on a phone. (1) All five section tabs in view (Units had been off the
  sheet's right edge, Modes cut); the unit filters fill their rows. (2) The unit guide explains the
  battleship's "3*" (railgun dice spread) and the landing ship's "W / L". (3) Waiting phase chips
  3.8:1 -> 5.3:1 contrast.
- 2026-12-11: Faster targeting checks for computer turns (performance part 4): `canTargetUnit`
  skips the drone-coverage walk unless a sub or stealthy target needs it, and `getAttackableTargets`
  tests range first (same scores for every action; seeded phone runs 3-9% faster in total, slowest
  5% of choices ~14% faster).
- 2026-12-11: Faster computer turns in big battles (performance part 4): the computer's
  firing-position check runs its cheap range test first (same scores for every action, checked by
  the new `tests/e2e/cpu-same-scores.mjs`; choice median ~16 -> ~12 ms on a phone profile), battle
  effects measure each square once a frame, a showing tip no longer re-measures the page mid-render,
  and kill shots no longer miss the board-fit memo.
- 2026-12-11: Zoom keys off the board on short phones, enemy reach on the world map. (1) On an
  upright phone the zoom keys go in a row in the gap above the board, or in a column in the margin
  beside it; with room for neither they sat on the board's top-right squares. Measured over 28
  phone sizes, that was 393x700-780 mid-game, 375x700-740, 430x780, 320x660-700, and 393x660 /
  375x660 once the battle ended (the board grows when the action keys go). The board now gives up
  just enough size for one of the two (`fitBoardForZoomKeys` in `22h-board-fit.js`, called from
  `computeBoardMetrics`), and when the keys need the gap above, the board's slack goes above it
  instead of being split (`syncBoardFit`). Cost: a step smaller board at those sizes (393x780
  376 -> 365 px, 393x740 354 -> 321 px). (2) The enemy reach key now works on the world map: a red
  line round the squares enemies could hit next turn, no fill (any fill split the map into a grid
  of seams and hid who holds the land) and no counts (`22k-threat-overlay.js`,
  `11-mechanical.css`).
- 2026-12-11: Lobby and profile fixes found on a phone. (1) The profile on a landscape phone
  (height <= 480 px) scrolls as one card, so with a long battle history Close scrolled off the top
  and the rows showed through the see-through tabs. The tabs now sit in an opaque bar that sticks
  to the top of the card, and once the header has scrolled away the bar shows its own Close
  (`syncProfileTabbar` in `22d-premium-progress.js`, `.pm-profile-tabbar` in `11-mechanical.css`).
  (2) Sound starts off and its switch was only in the in-game Settings sheet: the lobby's New
  battle card now has a Sound effects switch above the sign-in link, kept in step with Settings
  (`lobbySoundRow` in `22m-feedback.js`). (3) The MJ Games tab still called Mud, Steel & Glory
  "Soon" though it is playable; the chip is gone (`index.html`, `12-mj-games.css`, and the
  offline build no longer strips it).
- 2026-12-11: Faster redraws in big battles (performance part 3). Profiling a 42-unit game on a
  phone (4x CPU slowdown) showed three costs: (1) every tap on a ship moved `--battle-dock-top` on
  `<body>`, a custom property every element inherits, so the page restyled ~1,500 elements (50-90 ms)
  each time; it is now a JS value (`getBattleDockTopPx`, nothing in CSS used it) and the orders
  panel's cap sits on the panel; body variables are written only when they change
  (`setBodyStyleVar`); the board's `showing-range` class is set once per redraw instead of off
  and back on (`applyTacticalOverlays`). (2) The board measured the page before patching itself;
  it now reuses the size `syncBoardFit` measured after the last redraw while nothing around the
  board changed (`getRenderBoardMetrics`, `18-hud.js`). (3) The ready-ship list (Next ready key,
  its count, the phase banner: up to three path searches per ship per redraw) is kept until the
  game state changes (`getReadyUnits`, `12b-battle-feel.js`). Tapping ships ~224 -> ~167 ms,
  idle redraws ~65 -> ~44 ms. No rule changes; board sizes identical before and after.
- 2026-12-10: Ship pictures you can see, and a unit guide that folds cleanly. (1) Hull sprites are
  slim top-down drawings (about 1:4); in the unit guide's and the shipyard's small squares a frigate
  was a sliver ~5 px wide. On cards they now lie on their side, bow to the right, 36-56 px long by
  ship size (`createCardUnitIcon`, `LONG_HULL_TYPES` in `00-core.js`, `13f-card-icons.css`); the
  guide's pictures sit in a 58x42 box like the shipyard keys'. The board keeps them upright.
  (2) The open guide's sticky "Unit guide" bar was see-through, so scrolled cards showed through its
  text: it is opaque now. (3) Folding hid the cards at once and slid an empty panel down; they now
  stay until the 260 ms slide ends (none with reduced motion).
- 2026-12-10: Computer skill levels 1 to 5, set for each computer fleet (the owner's request). Easy,
  Medium and Hard are levels 1 to 3, unchanged; levels 4 (Brutal) and 5 (Merciless) play each
  candidate out and weigh the enemy's best reply. Over 100 to 200 games each: 5 beat 4 by 75 to 51,
  4 beat 3 by 35 to 25, 5 beat 3 by 35 to 23. Lobby: a row of five keys per computer fleet. Works
  in local and online games; older saved games and rooms keep their difficulty.
- 2026-12-07: Keys, toasts and sheets feel right on a phone. (1) On an iPhone keys rarely looked
  pressed: Safari only applies :active while a touch listener exists, and a quick tap lifts before
  the next frame. Touching any key now marks it pressed (styled like :active) for at least 110 ms,
  letting go at once when the finger scrolls away; the MJ Games tabs and the unit guide's peek bar
  (handle lights amber) got pressed looks; board squares are left alone (`22q-key-press.js`).
  (2) Two quick toasts (a hit, then "sunk") used to replace each other, so the first was never read;
  the replaced message now stays a moment as a dimmer one-line note under the new one, and goes if
  it wouldn't fit over the phase banner (`keepEarlierToast` in `06b-connection-status.js`).
  (3) The unit guide jumped open or shut only after the finger lifted; it now follows the finger
  and settles by flick direction or once dragged a fifth of the way (at most 80 px); the board
  doesn't resize while it moves (`settleUnitSheet` in `18a-unit-sheet.js`). The stack picker
  sheet also closes on a quick flick (`17b-picker-sheet.js`). The guide's slide is off under
  reduced motion. (4) Launch screens for the home-screen app on 12 iPhone sizes (dark navy, icon,
  "MJ GAMES") instead of a white screen while it loads (`tools/build_splash.mjs`, ~35 KB each,
  left out of the offline copy). Also fixed (found by the board-patch check): a ship on its last
  hit point that then earned a veteran pennant ordered the pennant after its fire on a kept square.
- 2026-12-07: Board keys and the unit guide. (1) Short upright phones (393x660, 320x568) have no gap
  above the board, so the zoom and threat keys sat on its top-right squares; they now stand in a
  column in the margin right of the narrower board (`getZoomKeysGapBeside`, `pm-zoom-beside` in
  `22a-premium-map.js`), and on any phone they hide while the unit guide is pulled up (they used to
  float on its header; `09-premium.css`). (2) Keyboard: arrow keys move between board keys (units
  and squares you can act on), straight along the row or column first; Home / End jump to the first
  / last; after pressing a key redraws the board, focus comes back to that square instead of
  falling off the page (`22l-board-a11y.js`). (3) The unit guide called submarines and the infantry
  "Surface unit"; it now says Surface ship / Submarine / Infantry / Aircraft. Unit names are
  headings and each stat reads "Move: 4" as one stop for VoiceOver; the shipyard's Infantry /
  Aircraft / Ships labels are headings (`20-log-and-reference.js`, `17-selection-and-input.js`).
  (4) A new local game said "Started SEAL TEAM SIX." (the game's code name in capitals); it now
  says "New battle: Seal Team Six." ("Back to the battle: …" when a saved game is resumed).
- 2026-12-07: The board on a phone. (1) Square labels were 5-6 px ("Black Yard", "I2" in white
  on a see-through pill over sand) on phone-sized boards; island values and yard / flag tags now
  stay 7-8.5 px bold on a dark pill or the owner's colour (the grey pill darkened to about 6:1),
  and small squares say just "Yard" / "Flag" (team name hidden, kept in the title;
  `appendMarkerText` in `19-board-render.js`, `05-board-units.css`, new `board-micro` class under
  26 px). (2) Three or four fleets on an upright phone: the player cards took two rows (~150 px)
  and a 393x660 board shrank to 20 px squares; the cards now share one row (name, the "(CPU Hard)"
  part on a short second line, bank), phase lights left out there (the turn banner shows the
  phase), Log under the first card: 24 px squares (`setBankCardName` and `bank-row-many` in
  `21-render-game-and-boot.js`, `06-phone.css`). (3) The zoom and threat keys sat on the board's
  top-right squares; when the board is centred below a gap (most upright phones), they sit in a
  row in that gap instead (`getZoomKeysGapAbove` in `22a-premium-map.js`). Also fixed: after
  "View board" the finished board sometimes kept its earlier size with its bottom rows under the
  unit guide at 393x660 (it doesn't resize under an open dialog and nothing redrew it after;
  `closeEndReport` now refits it), and a kept square could list a damaged veteran's smoke and
  pennant in the wrong order (`decorateDamagedUnits`; the board-patch check caught it).
- 2026-12-07: The board only redraws the squares that changed. Every redraw (a tap, a move, each
  CPU action) used to throw away and rebuild every square, so the phone re-laid out and repainted
  the whole board each time (about 52 ms a redraw with 41 units at 4x CPU slowdown). Squares are
  still built off-screen, but one whose markup is unchanged keeps its element (and its focus and
  running effects); click handlers move onto the kept element (`patchBoardRows`,
  `bindBoardClick` in `19-board-render.js`). Two decorators that only ever added (damage smoke
  could double up, last-stand fire stayed on a repaired ship) now clean up after themselves, and
  wakes and hit flashes that ended are cleared from kept squares. New `tests/e2e/board-patch.mjs`
  plays 12 games across modes, maps and weather (four with a human seat tapping units and moving)
  and compares the board after every redraw with a full rebuild. World-map boards still rebuild
  whole.
- 2026-12-07: On the finished board, tapping a unit shows its card (team, afloat, move, range,
  attack, its reach on the board); tapping a stack shows each unit in turn, open water puts the
  card away. Before, taps did nothing though the unit guide said "Tap a unit for details"
  (`inspectFinishedBoardUnit` in `17-selection-and-input.js`, `final` kind in `18a-unit-sheet.js`).
- 2026-12-07: The finished board is a proper end screen. "Gray wins the battle" with Play again
  and Main menu used to float over the top of the screen: on a phone it covered the player cards
  (portrait) or the top rows of the board (landscape, with the zoom key on top of it), on a
  desktop it overlapped the unit guide and squeezed "Play again" onto two lines, and a dead
  greyed "End Phase" and "More" stayed at the bottom. Now the result card (with the battle's
  length) replaces the action keys in the dock on every layout, the player cards show the final
  counts, and a new Report key opens the end-of-game report again (`13e-game-over.css`,
  `#winner-box` moved into `.actions-grid`, `body.game-over`; `syncWinnerReportButton` in
  `22d-premium-progress.js`). The report's fleet table no longer wraps "Gray (CPU Easy) 🏆" over
  three lines: the seat name keeps its line with "CPU Easy" small underneath and the trophy beside
  it (`renderEndTableName`).
- 2026-12-07: Selecting a ship on a phone no longer shakes the board. The board used to move
  three times for one tap (shrink, jump to the top when the player cards folded away, then grow
  and re-centre half a second later), and deselecting moved it twice; at 393x660 the orders panel
  and the board fed back on each other (a smaller board gave the panel more room, the panel grew,
  the board shrank again) until the squares hit their smallest size. Now the HUD folds before the
  board is sized (`applyBattleDockMode` in `18d-battle-dock.js`, called from `renderGame`), the
  board budgets for the panel's own content rather than its current height, and for where the
  unit guide strip is heading rather than where it is mid-slide (`getPhoneDockTop`,
  `getBattleDockBarTop` in `22h-board-fit.js`): one move each way, and a bigger board at 393x660
  (255 px, was 244). With a ship selected, the "Now acting" card goes away and toasts sit over the
  unit guide strip instead of on the board (they used to land on its top rows).
- 2026-12-07: The unit list (tap a square with several units) is a sheet on phones held upright:
  it slides in from the bottom, or from the top when the square sits low, and stops short of the
  square, which stays lit with an amber ring while the rest dims; drag the handle toward the edge
  to close it (`17b-picker-sheet.js`, `13d-picker-sheet.css`). Tablets, desktops and landscape
  phones keep the centred dialog. It still scrolls with five or more units.
- 2026-12-07: Shipyard keys you can read: each unit key has a bright icon with its cost on the
  corner, the name in mixed case, and Move / Range / HP from the rules; a greyed-out key says why
  ("Need 2 more", "Yard full"), and the key's spoken label says all of it. On phones held
  sideways the menu (in the narrow rail, now about 330 px tall) shows one key a row: two a row
  broke names mid-word. `17c-build-keys.js`.
- 2026-12-07: Stacks and convoys in plain words. The unit list (tap a square with several units)
  had small icons and long uppercase names wrapping over two or three lines, group keys in jargon
  ("Move as Convoy (3 surface + 0 air)") and, when a group key was greyed out, the reason only in a
  hover title phones never show. Now each row is a 40 px icon, the ship's name in readable mixed
  case, and "Destroyer · HP 2/2 · Ready" under it (enemies add their fleet and an "In reach" chip);
  group keys say what they do and how far ("Move all 3 together · 3 ships: moves 2 squares (the
  Aircraft Carrier's pace)", "Launch all 3 aircraft · From USS Franklin: moves 7 squares"), and a
  blocked one says why on the key ("One of them has already acted this turn"). The subtitle only
  offers "or move them together" when it can. A selected convoy or flight used to get a near-empty
  card ("Convoy · 3 units · 10 HP total"): the card now shows Move, HP, enemies in reach and count,
  and the orders panel lists the pace ("Moves 2 · as far as the slowest, the Aircraft Carrier"),
  what it can hit, and every member as a key (name, type, HP, move, "Slowest") that commands that
  ship alone. `17a-stack-groups.js`, `openStackPicker` in `17-selection-and-input.js`,
  `renderUnitSheet` in `18a-unit-sheet.js`, `renderCommandConsole` in `18b-command-console.js`.
- 2026-12-07: Smoother big battles (performance part 1): hit flashes, wake trails and jet flares
  used to redraw the whole board when they started and again when they ended, about half of all
  board redraws during a computer turn. They're now added and removed in place on just their
  squares (`syncBoardEffectLayers` in `11-board-effects.js`), so a flash that's still playing
  keeps its animation instead of restarting. Measured over 15 s of a 4-player Hard CPU game at
  393x852: 297 board redraws down to about 150. The board's centring offset on portrait phones
  is now its own margin rather than a custom property every square inherited, so the board
  shifting when the turn banner swaps for the "Now acting" card restyles one element, not all of
  them (the forced restyle there went from about 6.5 ms to 1.5 ms on a desktop). A first pulse
  on the turn banner no longer forces a reflow.
- 2026-12-07: Their-turn replay in the order it happened, with the shooter: the steps used to play
  grouped (all moves, then new arrivals, then every hit and loss) and a hit showed only on its
  target. The engine's log lines since your turn ended now set the order (a ship that fired
  before it moved shows the shot first), and each hit or loss names and draws the ship that
  fired: "Gray's Frigate hit your Destroyer at F3: 1 damage", "Your Frigate was sunk by Gray's
  Frigate", with a dotted red tracer line from a small ring on the shooter (where it stood when
  it fired) and a travelling spark (none with reduced motion). Shooters hidden by fog aren't
  drawn or named. `parseTurnReplayLog`, `orderTurnReplaySteps` in `22p-turn-replay.js`.
- 2026-12-07: Enemy reach for the selected ship: with the overlay on and one of your ships (or a
  convoy) selected, only enemies that could hurt that ship count (a cruiser's reach no longer
  paints red around your submarine; stealth and submerged rules as the move-square badges), the
  key's label and toast say so ("for your Submarine"); deselect for every enemy gun. Squares your
  own ships sit on carry a small count of the enemies that reach them (a count on every dark
  square was tried: a wall of digits). `22k-threat-overlay.js`.
- 2026-12-07: Match history: the profile's Career tab lists recent battles newest first with the
  result, mode and map ("Carrier Hunt · Open Ocean"), opponent, length in turns and minutes, and
  date, plus a won/lost tally; six show, "Show all N" opens the rest (up to 40). Each battle is a
  key that opens its end-of-game report again (chart, MVP, biggest battle, by-fleet table, medals,
  XP earned) with the date and map in the header and "‹ History" / Close keys; History (or
  Escape, or a backdrop tap) returns to the list with that row focused. Reports are stored with
  the game on the device (the 20 most recent keep theirs). `renderBattleHistory`,
  `buildEndReportData`, `renderEndReportCard`, `showArchivedEndReport` in `22d-premium-progress.js`.
- 2026-12-07: Profile header stays put: the callsign, Close and the Career / Medals / Cosmetics
  tabs no longer scroll off the top of the card while the history or medals scroll under them
  (phones held upright, tablets, desktops). The Victory hero's small lines (winner, turns, date)
  were white at 85% on bright gold; they get a dark casing now.
- 2026-12-07: Their-turn replay: when your turn comes back, what the other fleets did since your
  last turn plays on the board one step at a time (a dashed route from where each ship was to
  where it is now, hits with the damage, sinkings, captures, new arrivals grouped per square),
  with a bar over the turn banner (never on the board) saying each step ("Gray's Frigate moved
  F8 → F5", "Your Destroyer took 1 damage at F3"), a progress line and Skip; at the end a summary
  ("2 moves · 1 hit · 1 loss") with Again and Done. Online, if the turn happened while the app was
  closed or in the background, it plays by itself before the turn briefing ("While you were
  away"); otherwise the briefing has a "Replay their turn · N events" key, and so does the match
  log. Only what you can see (fog respected). A board snapshot is kept per game on the device so
  reopening the app works. Tapping the board, Escape, a dialog or a new move ends it; reduced
  motion drops the travelling marker and pulses. `22p-turn-replay.js`, `13c-turn-replay.css`.
- 2026-12-07: First-run welcome on the start screen: a brand-new player now meets the welcome card
  (guided game, How to play, I know the ropes) on the sign-in screen, before choosing Play Locally
  or signing in; it only came up in the lobby before. The guided game and the rules open straight
  from there (`maybeShowWelcome` in `22b-premium-turn.js`).
- 2026-12-07: Portrait tablets (and any tablet/desktop window taller than wide) get a band under
  the board: the board shrinks a little (centred, under the player cards and turn banner) and the
  band holds the orders panel and action keys (right, keys two to a row) and the unit guide in
  its own scrolling box, or the shipyard menu, a first-run tip or the guided game's coach card
  (left). At 820x1180 a selected ship's orders used to cover the board's lower right rows, the
  shipyard menu and tips its edges, and the guide ran ~6000 px down the page; now nothing covers
  the board and the page doesn't scroll. The first player's room label and Log key share a row
  and the board clears them. Three or four fleets: the cards are spaced evenly (their phase chips
  overlapped at 768 px) and the turn banner moves under them (it hid players 3 and 4). Narrow
  tablets: the banner's goal line takes its own row (the hint's column had shrunk to ~40 px and
  the banner grew ~220 px tall). `22o-tall-layout.js`, `13b-tall-layout.css`.
- 2026-12-07: Zoomed-in board on tablets and desktops: the turn banner was a 300 px wide, ~250 px
  tall box hanging half off the left edge under the overview map (a sticky flex item beside the
  board, still carrying the centring shift). It now takes its own short line above the board,
  between the overview map and the zoom keys, and stays there as the board scrolls.
- 2026-12-07: Wide screens (tablets held sideways, laptops, desktops) get a side column: the board
  moves left only as far as needed and narrows rather than slide under it; the orders panel and
  action keys, the unit guide (now a scrolling box instead of ~6000 px of page), the shipyard
  menu, first-run tips and the guided game's coach card all sit in the column, never on the
  board (at 1180x820 a selected ship's orders used to cover a third of the board, at every
  desktop size its right columns). Four-player games stack the 3rd and 4th player cards under
  the 2nd (the turn banner used to hide them). The turn banner and "Now acting" callout centre
  on the board. Landscape phones: the board fits the screen height (no scrolling for the
  bottom rows; tiles about the size they are in portrait). `22n-wide-layout.js`,
  `13-wide-layout.css`, `18-hud.js` `computeBoardMetrics`.
- 2026-12-06: Match log in plain words: every engine line is reworded for players. Fleet names
  without the "(CPU Hard)" tag ("Gray's Destroyer", was "Gray (CPU Hard)'s Destroyer" or "Gray
  (CPU Hard) destroyer"), unit names instead of type ids ("from a Northrop B-2 Spirit", was "from
  stealth_bomber"), board squares as the board labels them ("moved from F11 to F10", was "5,10"
  or "(5, 10)"), internal ids gone ("Escort rule: Black's Destroyer absorbed 2 damage", was
  "destroyer p1-destroyer-0"), a counterattack keeps its "Counterattack:" label, a shot that
  did nothing says "fired on …: no damage", pirates read "The Pirate Raider attacked …", and
  mode banners are no longer shouted ("The Gauntlet: Round 4…"). Checked against 308 distinct
  lines from CPU games in all nine modes (`formatLogEntries` in `07-session-and-lobby.js`).
- 2026-12-06: Online game while the connection is down: the board dims (never covered), moves
  are paused (a move made while the browser reports offline used to be accepted locally and
  sent late), the status line says "Moves are paused", and a tap on the board gives the status
  line a small shake (none with reduced motion) and a light buzz instead of doing nothing. All
  back the moment the socket reconnects (`syncLinkDownBoard` in `06b-connection-status.js`).
- 2026-12-06: Sound: the game had none. Short sounds made on the fly with Web Audio (no files):
  a launch per weapon family (gun, missile, torpedo, railgun, small-arms rattle, bomb whistle),
  an impact per shot (hit, heavy hit, splash, intercept), a sinking, moves, builds, phase
  changes, a chime when your turn starts, a victory or defeat phrase, team pings. Off by default
  (Settings, Sound & feel), follows the silent switch, pauses while the app is hidden, thins out
  volley repeats (`22m-feedback.js`).
- 2026-12-06: Vibration: 14 scattered `navigator.vibrate` calls now go through one `buzz()` behind
  a Vibration switch (on by default), never with reduced motion; iPhones (no
  `navigator.vibrate`) get a light tap through Safari's switch control where it exists.
- 2026-12-06: Settings sheet grouped: Game (Main menu and End Game side by side, Profile), Sound &
  feel, Play (was "Preferences"), Match log (was "Report Log"); every switch has a one-line
  explanation, the subtitle says what's there.
- 2026-12-06: First-run tips never sit on the board on phones held upright: the tip takes the
  slot under the board (over the unit guide) when that clears the board, otherwise the top
  (over the score and phase cards; always there while the shipyard menu is up), and a tighter
  version if neither clears it. It re-places itself as the board settles or the page scrolls
  (`placeTipBubble` in `22b-premium-turn.js`). Before, "Changed your mind?" hid the bottom third
  of the board at 393x852 and about half of it at 393x660.
- 2026-12-06: Battle dock key row: with a unit selected after a move (Undo, Deselect, Attack,
  End Phase, More, Next) the six keys shared one row on a 393 px phone, cut to "DESELEC" and
  "END PHAS", 34 px tall. Five or more keys now take two rows (context keys on top), 40 px tall,
  whole labels (`syncBattleDockKeyRows` in `18d-battle-dock.js`, `06-phone.css`); the console
  under the board gives up the room.
- 2026-12-06: Shipyard keys "dimmed for a moment" on entering the build phase: not a stale
  can't-afford state, it is the menu's 160 ms fade-in (already off with reduced motion). The
  full-game test now waits it out before its screenshot and checks a purchase doesn't replay it.
- 2026-12-06: One voice for toasts and leave keys: the rules engine's developer wording ("Attack
  payload is invalid.", "Shipyard not found for your player.", "Destination is not a valid
  move.", "Mine placement ship is invalid." and 16 more) is reworded for players in one place
  (`toPlayerVoice` in `07-session-and-lobby.js`, so server refusals get it too); "The CPU hit an
  error… Press End Phase" reads "The computer got stuck ending its turn. Tap End Phase to carry
  on."; "Room Ready." is "Room ready."; the leave key says "Lobby" (or "Main menu") everywhere,
  instead of "Lobby" / "Return to Lobby" / "Back to Lobby".
- 2026-12-06: Signed-in lobby on first load: a returning signed-in player with any saved or online
  game got "Couldn't load open rooms right now." and no Your Games panel, because the boot draws
  the lobby before the later script files' `MODE_INFO` / mode art exist (a `ReferenceError` even
  through `typeof`). `readLateBinding` in `07-session-and-lobby.js`, and `22f-lobby.js` redraws the
  lists once the art exists. UI smoke checks the signed-in boot.
- 2026-12-06: Lobby light-theme leftovers audit: scanned every visible element of the signed-out
  and signed-in lobby (rooms, Your Games, Join card, all disclosures open) for light backgrounds
  or dark text; only the intended amber keys and badges remain. Nothing to change.
- 2026-12-06: Accessibility part 2: everything behind the top dialog is `inert` (status lines and
  toasts stay live), released on close (`22i-modal-focus.js`). Board: unit keys say square, fleet,
  "(yours)", ship name, HP, status and selected/in range; squares you can act on are keys ("D5:
  move here", Enter/Space press them) with a green inset focus ring (`22l-board-a11y.js`). Icon
  keys elsewhere already had names (audited on login, lobby and in game).
- 2026-12-06: Full-game regression test: `tests/e2e/full-game.mjs` plays a phone game from the
  login screen to the end report and back (welcome card, lobby picks, a hand-played first turn
  with a move and a shipyard buy, tips and briefings, then the easy computer wins), no page
  errors; in CLAUDE.md's verify list. It found and fixed: first-run tips covered the shipyard
  keys on phones (they now sit at the top while the menu is up), a tip stayed on the finished
  board, and the report's exit key said "Lobby" while it led to the main menu.
- 2026-12-06: End-of-game report hero for battles that don't count for you: gunmetal with a
  brass edge instead of the old navy gradient.
- 2026-12-06: Reminders tile: "Not here" / "Blocked" were dimmed keys that did nothing; they
  are tappable now and explain why (browser can't notify / allow notifications in site
  settings). The "Sign in while signed in" state didn't reproduce with a real sign-in (it came
  from a faked signed-in state in an earlier check).
- 2026-12-06: Desktop / tablet: the fixed action-key column (and with More open, End Game)
  covered the right edge of the unit reference under the board, its text and its Special
  Weapons tab, as the page scrolled. The reference now stops 192 px short of the right edge,
  with inner padding (its intro line sat on the panel border). Phones unchanged.
- 2026-12-06: Threat overlay: a crosshair key under the board's zoom keys tints every square a
  visible enemy could hit next turn (its next-turn reach plus gun range, the same rule as the
  move-square danger badges; display only), in three levels with a hatch, darker where more
  enemy units reach. Lit red while on, remembered per device, a toast explains it; hidden on
  the world map and after the game ends. Smoke-tested in `tests/e2e/ui-smoke.mjs`.
- 2026-12-06: Build phase on short phones: the folded "Shipyard · Show" bar overlapped about
  half of the board's bottom row (393x660, 320x568). The board fit now budgets the folded bar
  whenever the build menu shows (open or folded), so folding never covers a row and the board
  keeps its size on Hide/Show.
- 2026-12-06: Build phase on phone portrait: the shipyard menu covered the shipyard row (and in
  the guided game's build step the full coach card pushed the board further down). While the
  menu shows, the board sits at the top of its space instead of centred (steady on Hide/Show),
  the open menu is capped so its top stops just below the shipyard you're building at (never
  under 156 px; its list scrolls), and the coach card folds to its strip. The "Now acting"
  callout is skipped when it would land on the coach card or a briefing (portrait start of the
  tutorial, landscape rail).
- 2026-12-06: Landscape phones, part 1: the guided game's coach card moved off the board into
  the right-hand control rail, over the phase banner (it covered the board's top rows and
  overlapped the player cards); it folds to the one-line strip with More when the full card
  doesn't fit above the unit guide, opens down to the action keys, and an open shipyard menu
  starts below it. Mission briefings show there too. The "Now acting" callout sits over the
  rail's phase banner instead of mid-board. The welcome card clipped its last key ("I know the
  ropes" was unreachable at 852x393); it is now a two-column card (art beside the text, all
  three keys visible). The unit guide's tip no longer wraps into a clipped second line.
- 2026-12-06: End-of-game report keys: Play again / View board / Lobby are 44 px touch keys
  (were 23 px), Play again is the amber primary (full row on phones, View board and Lobby side
  by side under it), and the key row stays pinned to the bottom of the card while the report
  scrolls, so at 320x568 the keys no longer sit below the fold. "1 turns" now reads "1 turn".
  The "By fleet" table no longer runs 25 px past the card at 320 px.
- 2026-12-06: In-game log empty states: a quiet log says what will appear there ("The log is
  quiet · Moves, shots, builds and captures are recorded here…"); an empty filter says what it
  is missing ("No captures yet.") with a "Show all N events" key back to All.
- 2026-12-06: Theme colour checked, no change: the page's top edge is the navy sea glow
  (#0f2439 in game, measured), which `theme-color` #0d2238 already matches; the gunmetal
  #0c1513 is only the html background behind it.
- 2026-12-05: Commander profile and progress: locked cosmetics are readable (the lock line was
  faded twice, about 3.2:1; now about 8.5:1) and say how far off they are ("Reach level 3 · 150
  XP to go"); locked items show a dashed outline and a dimmed swatch, the equipped one says
  "✓ Equipped". Medals tab: a progress meter ("3 of 18 earned · 15 to go"), earned medals first
  with "✓ Earned 5 Dec", locked ones as dashed outlines with "🔒 +60 XP" (earned and locked
  looked alike before). Recent battles has a friendly empty state. The end-of-game report
  celebrates a promotion (a rank plate with the new level, a one-off shine), lists cosmetics the
  battle unlocked, and its XP bar fills from where it stood (no motion with reduced motion).
  The page behind the app is dark, so iOS overscroll can't flash white. Screen-reader labels on
  medals and cosmetics.
- 2026-12-05: First run, phone pass: the guided game's coach card no longer covers the board in
  portrait. It was a 120-175 px card fixed at the top, and once you select a ship the board
  moves up under it (at 393x660 it hid about 70% of the board, including the frigate the step
  points at). Now, when the full card doesn't fit above the board, it folds into a strip (step,
  title, a one-line hint, a More key) and the board is fitted below it; More opens the full
  card until Less or the next step. Ending the action phase before firing now shows the Build
  step for that build phase (it said "Open fire" all through the build phase). "End tutorial"
  says where to replay it. The card only redraws when it changes (no VoiceOver re-reads), is
  opaque, and its keys are 44 px. Welcome card keys were 22 px slivers; now 44 px with the
  guided game as the amber key.
- 2026-12-05: Dialog Close keys are real keys: 44 px tall on phones (were 23 px, browser
  default) in the rules, log / settings, scenarios, stack picker, custom board and commander
  profile dialogs. In the profile, Close no longer hangs off the card's right edge (at 320 px
  only "CL" showed) and the Career / Medals / Cosmetics tabs fit a 320 px screen.
- 2026-12-05: Lobby lists survive a server outage: when Open rooms / Your games can't load, the
  lobby says "Can't reach the game server. Check your connection, then retry." (or "Couldn't
  load open rooms right now.") with a Retry key, instead of a raw "Request failed" / "Failed to
  fetch" / iOS "Load failed". Games saved on this device still list (an outage used to replace
  them with the error). Refresh reads "↻ Loading…" and can't double-fire; a stale reply can't
  overwrite a newer one. Empty-state text is readable (about 6:1, was about 4.4:1).
- 2026-12-05: Login card: the empty gap under its last key is gone (51 px to 19 px). A sign-in
  error now shows right under the password in a readable red-on-dark line (it was dark red
  #8d1e1e on the dark card, about 2:1, under all four keys) and is announced (role="alert");
  it clears as you type. Tapping Login or Register shows "Signing in…" / "Creating account…"
  and can't send twice; empty fields say "Enter a username." / "Enter a password." without a
  server round trip. Inputs get iOS-friendly attributes (no auto-capital on the username,
  password autofill, Next / Go keyboard keys; Enter on the username moves to the password).
  Placeholders everywhere are readable (about 5.9:1, were 2.6:1).
- 2026-12-05: Small phones (320 px): the phase banner fits the screen (it ran 20 px off both
  edges, taking the toast and the "Now acting" callout with it); name and phase steps share one
  row, the goal line ellipsizes. The "Next ready · 7" key read "NEXT READY · " with the count cut
  off; it now says "Next · 7" there. 393 px phones and landscape are unchanged.
- 2026-12-05: Rules are reachable in a game: the More row now reads Main menu (or Lobby when
  signed in) · Rules · End Game, and Rules opens the illustrated rules sheet. The leave key no
  longer says "Return to Login" in a local game (it took you to the start screen, not a sign-in);
  the end-of-game key says "Main menu" too. Labels fit at 320 px and on landscape phones.
- 2026-12-05: The "Now acting" turn callout no longer appears on the board when a game ends
  (it used to say "Now acting · Black fleet" over the board under the win banner), never
  lands on top of an open dialog (it sat above them), and goes away the moment a dialog
  opens. It now lives in the app (`22j-turn-callout.js`) instead of an inline page script.
- 2026-12-05: Dialogs behave like dialogs: opening any of them (rules, log/settings,
  scenarios, stack picker, custom board, welcome, end report, profile) moves focus into it,
  Tab stays inside, Escape closes it like its Close key, and focus returns to the key that
  opened it. A toast no longer covers an open dialog's title and Close key in a game.
- 2026-12-05: Toasts can be tapped away (uncovering the phase banner) and a repeated message
  ("Destination is not a valid move.") no longer flashes and restarts its full timer: it
  shows a small amber "×2", "×3" count and stays up about 2.5 s more. Works on the menu
  pill too.
- 2026-12-05: Lobby keys fit on phones: "How to play" no longer reads "HOW TO PL…" at 393 px;
  on a 320 px phone Training / How to play / Reminders and "Pass & play" were all clipped and
  now fit (tighter tracking, label scales with the screen, two-word labels wrap).
- 2026-12-05: Joining or opening an online room from the lobby shows a dark status card
  ("Joining room HARBOR · Connecting to the game server…" / "Taking your seat…" / "Can't reach
  the game server. Retrying…" / "Still trying…" after 12 s) with Cancel; it scrolls into view;
  a second tap can't open a second room; a refusal ("Room not found") says "Couldn't join
  HARBOR. Room not found." and leaves a clean lobby. Open-room cards and the Refresh key are
  dark (were white with light text).
- 2026-12-05: In-game toasts are visible: feedback like "Not enough resources." or a rejected
  move now shows in the dark panel laid over the phase banner (same slot as the connection
  status), never on the board; reading time scales with length (3-7 s).
- 2026-12-05: Online connection status is visible in a game: "Connection lost · Reconnecting…
  (try N)", "You're offline", a green "Reconnected" that fades, "Opponent disconnected" /
  "Opponent is back", laid over the phase banner (never the board). Raw transport errors like
  "xhr poll error" are replaced with plain language.
- 2026-12-05: Fleet strength chart on the end-of-game report restyled for the dark theme
  (dark instrument panel, dotted grid, mono axis labels, cased lines so Black stays visible).
- 2026-12-05: "Now acting" callout keeps its phase line true (fades early when you end the
  phase) and on phone portrait sits exactly over the phase banner instead of the board.
- 2026-12-05: Build menu folds away on phones so the shipyard stays visible (from branch
  `polish/2026-12-05-0529`, shipped to main in client-only mode).
