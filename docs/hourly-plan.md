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

## Offline copy (claude.ai artifact): republish after shipping
The owner can't always reach the live server, so both games are also published as one
claude.ai artifact, **MJ Games (offline copy)**: https://claude.ai/artifact/ECNXJnbpNA8mNahmqneVvU
(slug `6add3f6e-7820-4ec9-9170-7e8532c3cfa5`, asked 2026-12-11). Naval Warfare opens in its local
lobby; the MJ Games tabs switch to Mud, Steel, and Glory. Vs computer and pass & play only: no
sign-in, online rooms, server-saved games, turn reminders or service worker.

The copy is many small files, so a run only sends (and so only has to read in full) the few
files it changed: Naval Warfare's page `index.html` is markup only (~50 KB); its styles are
`nw/css/<name>.css` and its code `nw/js/<name>.js`, one file per `client/src` source, minified
(whitespace and local names only). A loader in `index.html` fetches the `nw/js` parts and runs
them as one module, as in `client/index.html`. Mud, Steel, and Glory's js/css are minified the
same way. A typical run changes 1 to 5 files, each well under 100 KB. Needs `npm ci` (esbuild).

At the end of a run that pushed to `main`:
1. Skip if `published` in `docs/offline-copy-manifest.json` is under 2 hours ago (each new
   version reloads the page for anyone playing it; on 2026-12-06 that kicked the owner out
   mid-game). The next run picks the changes up.
2. `node tools/artifact-build.mjs` builds `../mj-artifact` (beside the repo; publish_files won't
   attach files under /tmp) and writes `../mj-artifact-files.json`: only the files that changed
   since the last publish, ready to pass as `files`. It also prints any removed files.
3. Read every listed file in full (Read with offset/limit for the bigger ones; publish_files
   requires it), then `get_artifact` for the live version, then `publish_files` with `slug`,
   `base_version`, that `files` list (and `remove` if any) and a short `label`. Leave `title` and
   `icon` out. If the list is unusually long (over ~400 KB, e.g. after a big refactor), send it in
   a few calls, `nw/` and other new files first and `index.html` last, so each version still works.
   Shortcut for a one-line change to a big file (MSG's ui.js is ~160 KB): build the old source too
   (check its sha256 against `list_files`), and if each change sits on one line of the old minified
   file, apply it with `edit_version` (`path` = the file, old/new minified text) instead of reading
   and sending the whole file (done 2026-12-18 19:17). The next full publish of that file evens out
   the byte differences.
4. `node tools/artifact-build.mjs --record` and commit `docs/offline-copy-manifest.json` with
   the run's log entry.
If the build throws ("couldn't find ..."), a page change moved a string the build swaps: fix
`tools/artifact-build.mjs` (it never touches the live site) or skip publishing and log why.
