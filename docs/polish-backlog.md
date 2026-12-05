# Polish backlog

The hourly polish agent works from this list. Pick the highest-value item you can
finish and fully verify in one run. Add new items whenever you notice something
(write them as a problem a player would feel, plus where in the code it lives).
Move finished items to "Done" with the date and commit.

Priorities: 1 = players notice it every game, 2 = noticeable, 3 = nice to have.

## Open
- [1] First-run experience: a new player lands in the lobby with no guidance. A short,
  skippable "how to play" walkthrough (move, attack, end phase, build) on the first game.
- [1] Loading and connection states: what the player sees while an online room connects,
  when the socket drops, and when it reconnects. Clear, calm messages; no frozen board.
- [2] Haptics: consistent, light vibration on key moments (hit, sink, phase change) behind
  the existing settings, and none when reduced motion / sounds are off.
- [2] Sound: subtle UI and weapon sounds (off by default or respecting the mute toggle).
- [2] Empty states and copy: every list (rooms, recent battles, medals, log) has a friendly
  empty state; button labels and toasts use one consistent voice.
- [2] Accessibility: buttons and tiles have meaningful `aria-label`s; focus is visible;
  modals trap focus and close on Escape.
- [2] Landscape phone layout: audit for overlaps and cramped controls like the portrait pass.
- [2] iPad / tablet layout: use the extra space (side panel for the guide/log).
- [2] Performance: keep 60 fps with 40+ units and heavy animation; profile long CPU turns.
- [3] Home-screen app polish: splash screen, app icon sizes, status-bar colour, offline badge.
- [3] Micro-interactions: pressed states on every key, smooth sheet drags, toast stacking.
- [3] Settings screen: group options, explain each in one line.
- [3] Build menu follow-up: while expanded on a 393x852 phone it still covers the shipyard
  row on Open Ocean; consider auto-folding it after a purchase, or scrolling the board so
  the player's shipyard sits above it (`06b-build-panel.css`, `17-selection-and-input.js`).
- [3] Turn callout follow-up: the "Now acting" callout is a standalone inline script in
  `client/src/index.html` that scrapes the bank cards. Moving it into the app closure
  (next to the phase banner in `22b-premium-turn.js`) would let it read game state directly.
- [3] End-of-game report: on phones the "Now acting" turn callout can still appear over the
  report when a game ends during a callout; skip the callout once `state.winner` is set
  (inline script at the end of `client/src/index.html`).
- [3] Medal and XP moments: a small celebration when a medal or level is earned.

## Needs the owner's decision (do not build without asking)
- Gameplay ideas from the modern-naval-warfare review: explosive drone boats, limited
  interceptor magazines with a laser point-defence, coastal missile batteries, jamming /
  decoys, at-sea reload ships, partial damage (radar or weapons knocked out).

## Done
- 2026-12-05: Fleet strength chart on the end-of-game report restyled for the dark theme
  (dark instrument panel, dotted grid, mono axis labels, cased lines so Black stays visible).
- 2026-12-05: "Now acting" callout keeps its phase line true (fades early when you end the
  phase) and on phone portrait sits exactly over the phase banner instead of the board.
- 2026-12-05: Build menu folds away on phones so the shipyard stays visible (from branch
  `polish/2026-12-05-0529`, shipped to main in client-only mode).
