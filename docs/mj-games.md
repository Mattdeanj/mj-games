# MJ Games: two games on one site

The site is branded **MJ Games**. It hosts Naval Warfare: Strike Groups and, in progress,
**Mud, Steel, and Glory** (off-road trails, rigs, dice). One server, one repo, one deploy.

## Decided (owner, 2026-12-05)
- Both games offer solo, pass & play, and online multiplayer.
- One MJ Games account (same login) for every game. XP and medals are kept per game.
- Site / home-screen name: "MJ Games".

## What exists (step 1, shipped)
- Game switcher (two tabs) above the title on Naval Warfare's login and lobby screens:
  `client/src/index.html` (`.mj-switch`) and `client/src/styles/12-mj-games.css`.
  Hidden in a game. On landscape phones the lobby keeps only the tabs.
- Mud, Steel, and Glory "coming soon" page: `client/games/mud-steel-glory/index.html`,
  served by the existing static route at `<base>/client/games/mud-steel-glory/`.
  It has the same switcher, and reads the shared sign-in (`localStorage`
  `naval-warfare-auth`, same origin) to greet the player.
- Home-screen app name and manifest: "MJ Games" (`client/assets/app-icon/manifest.webmanifest`).
  The icon is still Naval Warfare's.

## Next steps
1. Game design with the owner: trail and obstacle layout, how rig setup turns into dice,
   scoring, damage and repair, turn structure for 2+ players. Nothing gets built before this.
2. A nicer URL (`<base>/mud`): a server route in `server/index.ts`. Needs the typecheck and
   server tests, so it waits for a session that can install packages.
3. The game's own source tree, kept apart from Naval Warfare's single-closure client:
   `client/games/mud-steel-glory/src/` with its own build step, its own rules file and,
   for online play, its own engine on the server (same pattern as `server/gameEngine.ts`)
   and its own room type on the existing Socket.IO server.
4. Per-game profile storage (XP, medals) under separate keys / tables.
5. MJ Games app icon, and a rename of the auth storage key to a site-wide one (with a
   migration from `naval-warfare-auth`).
