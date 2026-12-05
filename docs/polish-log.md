# Polish log

One entry per run of the hourly polish agent, newest first:
date and time, what changed (commit), how it was verified, or why nothing shipped.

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
