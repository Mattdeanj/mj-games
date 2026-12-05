# Polish log

One entry per run of the hourly polish agent, newest first:
date and time, what changed (commit), how it was verified, or why nothing shipped.

## 2026-12-05 08:30 UTC: fleet strength chart joins the dark theme
- Change: the end-of-game "Fleet strength" / "Territories held" chart was a white card. It is
  now a dark instrument panel with a dotted grid and light mono labels
  (`client/src/styles/11-mechanical.css`). Each line is drawn over a casing (light for dark
  seat colours like Black, dark for the rest) so every fleet reads on the dark panel; Gray
  keeps its dashes (`renderStrengthChart` + `isDarkSeatColor` in
  `client/src/app/22d-premium-progress.js`). Legend text is light.
- Verified (client-only mode: `npm ci` crashed without network, so typecheck and server tests
  were skipped; they don't cover client/ or docs/). Ran: build, client syntax check, UI smoke
  ("All UI checks passed."). Before/after screenshots of a scripted 4-fleet report at 393x852
  and 393x660 (isMobile, `?premium=1`): chart no longer white, all four lines distinct, Black
  clearly visible. No page or console errors.
- Noticed: if a game ends while the turn callout is showing, it sits over the report (backlog).

## 2026-12-05 07:30 UTC: "Now acting" callout stays truthful and off the board
- Change: the turn callout (inline script at the end of `client/src/index.html`) now watches
  the phase chips. If the phase changes while it is up (e.g. End Phase within its 1.5 s), it
  switches to the new phase and fades out early; before, it kept saying "Action phase" during
  build. On phone portrait it is laid exactly over the phase banner (measured from its layout
  box, so the banner's own entrance animation doesn't skew it), with a compact, opaque style
  (`.over-banner` in `client/src/styles/06-phone.css`); before, it covered the turn card on
  393x660 and the top of the board on 393x852. Landscape and desktop placement unchanged.
- Verified (client-only mode: `npm ci` left node_modules without TypeScript/ts-node, so
  typecheck and server tests were skipped; they don't cover client/ or docs/). Ran: build,
  client syntax check, UI smoke ("All UI checks passed."). Scripted hot-seat game at
  393x852 and 393x660 (isMobile), plus 852x393 and 1440x1000: after End Phase at 150 ms the
  callout reads "Build phase" and is hidden; on phones its box matches the banner
  (91-174 vs 91-174) and the board position is unchanged. Before/after screenshots compared.
  No page errors; only the expected socket.io 404 from the static test server.
- Housekeeping: `polish/2026-12-05-0529` is fully merged into main, but deleting it from
  this session was refused; the owner can delete it on GitHub.

## 2026-12-05 06:30 UTC: shipped the build-menu fold to main
- Change: merged the client-only work from `polish/2026-12-05-0529` (entry below) unchanged;
  it was already based on main. The branch is deleted after the push.
- Verified (client-only mode): `npm ci` failed (no network for installs), so typecheck and
  server tests were skipped; they don't cover client/ or docs/, which is all this touches.
  Ran: build (output already up to date), client syntax check, UI smoke ("All UI checks
  passed."). Before/after build-phase screenshots at 393x852 and 393x660 (isMobile): the open
  menu is 324px tall vs 392px before at 852, 251px vs 304px at 660; folded it is a 54px bar
  and both shipyards are visible. Hide/Show label and aria-expanded flip. No page errors; only
  the expected socket.io 404 from the static test server.
- Noticed: the "Now acting" banner says "Action phase" during build and overlaps the turn
  card on short phones (added to the backlog).

## 2026-12-05 05:29 UTC: build menu folds away on phones (branch only at the time)
- Change: the build menu has a header ("Shipyard · N to spend") with a Hide/Show key
  (aria-expanded). Folded, it is one slim bar; it reopens at the start of each build phase.
  On phone portrait it is capped at min(38vh, 330px) (was 46vh) and its list scrolls under
  the header. In landscape, folded, it drops to sit above the keys. The list fades in
  only when reduced motion is off. Files: `client/src/index.html`,
  `client/src/app/17-selection-and-input.js`, new `client/src/styles/06b-build-panel.css`.
- Verified: build, client syntax check, UI smoke ("All UI checks passed."). Screenshots
  before/after at 393x852 and 393x660 (isMobile), plus 852x393 landscape and 1440x1000
  desktop: Hide/Show works, it stays folded across re-renders, and it reopens next build
  phase. No page errors (only the expected socket.io 404 from the static test server).
- Why not on main: node_modules is missing and this session can't install packages, so
  `tsc --noEmit` and the server tests couldn't run (the only global TypeScript, 7.0.2, rejects
  `moduleResolution=node10`). Pushed to `polish/2026-12-05-0529` instead. No server
  code changed; run the full check list and merge.
