# Hourly improvement plan

The owner asked (2026-12-06) for a plan of new improvements, with a big chunk built every hour,
sized so that about 80% of his 5-hour usage allowance gets used every 5 hours. One scheduled
task ("MJ Games hourly build") does this. It alternates between the two games.

## Run size (the owner tunes this)
Current setting: **large**

| Setting  | Work per run                                     |
|----------|--------------------------------------------------|
| moderate | ~15-20 min: one chunk / one backlog item         |
| large    | ~25-40 min: 2-3 chunks or backlog items          |
| maximum  | keep building chunk after chunk until ~50 min    |

The task can't read the usage meter. If runs hit the usage limit before the 5 hours are up,
step the size down; if lots of allowance is left over, step it up. Other sessions (for example
a live Mud, Steel, and Glory build) draw on the same allowance.

## Rotation
- Even UTC hour: **Naval Warfare** (work list: `docs/polish-backlog.md`, log: `docs/polish-log.md`,
  verify: CLAUDE.md "Build and verify").
- Odd UTC hour: **Mud, Steel, and Glory** (work list: the next unchecked chunks in
  `docs/mud-steel-glory-progress.md`, verify: its "Verify every chunk" list).
- **Busy check**: a game is busy if a commit touching its files in the last 90 minutes does
  NOT carry the `Hourly-Plan: run` trailer (another session is working on it). Do the other game
  instead; if both are busy, do nothing.
  - Naval Warfare paths: `client/src server shared rules docs/polish-backlog.md docs/polish-log.md`
  - Mud, Steel, and Glory paths: `client/games/mud-steel-glory docs/mud-steel-glory-progress.md`
- When a game's list runs out, add the next batch of ideas (as problems a player would feel) and
  start on it; nothing gameplay-related without the owner.

## New work added with this plan
- Mud, Steel, and Glory: Batch 8 (chunks 42-50) in the progress doc: guided first game, sound
  pass, trail run scene, settings sheet, online polish, home-screen app, performance, full-game
  regression test, end-of-game replay. Batch 7 (streamline play on phones) still comes first.
- Naval Warfare: threat overlay, opponent turn replay, full-game regression test, match history
  (in the backlog alongside the existing open items).

## Rules for every run
- Read CLAUDE.md. No gameplay or balance changes: questions go in the game's doc.
- Names in the game data (trails, states, rigs, gear, units) are the owner's and final, even ones that look like placeholders (e.g. "Trail #26"). Don't rename them or ask about them (owner, 2026-12-06).
- Everything verified before pushing to `main` (it auto-deploys). A failed check that can't be
  fixed in the run: drop that item, ship the rest.
- Commit messages end with the `Hourly-Plan: run` trailer, then the session's attribution lines.
- Tick finished items and add a log line in the game's doc.
