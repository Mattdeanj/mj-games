// What can be picked for a demolition derby, as lists: where it is held and how it is won. The demolition menu (js/menus.js) draws
// its Arena and Ways to win sheets from these, so a new one needs only an entry here and the code that plays it (js/derby.js).
// What is picked is kept in save.derby.arena and save.derby.game. No three.js in here.
//
// An arena: { id, name, small: two or three words, note: one sentence }
// A game: the same, and if it needs them: arenas: [ids it can be held in, all when left out], options(D, redraw): nodes for its own choices
export const ARENAS = [
  { id: "pit", name: "The pit", small: "open dirt", note: "One open dirt pit in the stadium, with a wall all round it and nowhere to hide." }
];
export const GAMES = [
  { id: "last", name: "Last rig running", small: "the classic", note: "Everybody hits everybody. The last rig still running wins, or the last team." }
];
export const arenaOf = D => ARENAS.find(a => a.id === D.arena) || ARENAS[0];
export const gameOf = D => GAMES.find(g => g.id === D.game) || GAMES[0];
export const fits = (game, arena) => !game.arenas || game.arenas.includes(arena.id);
// Put a saved choice right, in place: both still there, and the game playable in that arena (the game wins).
export function tidyPicks(D) {
  const g = gameOf(D); let a = arenaOf(D); if (!fits(g, a)) a = ARENAS.find(q => fits(g, q)) || a; D.game = g.id; D.arena = a.id; return D;
}
