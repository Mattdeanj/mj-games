// What can be picked for a demolition derby, as lists: where it is held and how it is won. The demolition menu (js/menus.js) draws
// its Arena and Ways to win sheets from these, so a new one needs only an entry here and the code that plays it (js/derby.js).
// What is picked is kept in save.derby.arena and save.derby.game. No three.js in here.
// An entry: { id, name, small: two or three words, note: one sentence }
export const ARENAS = [
  { id: "pit", name: "The pit", small: "open dirt", note: "One open dirt pit in the stadium, with a wall all round it and nowhere to hide." }
];
export const GAMES = [
  { id: "last", name: "Last rig running", small: "the classic", note: "Everybody hits everybody. The last rig still running wins, or the last team." }
];
export const arenaOf = id => ARENAS.find(a => a.id === id) || ARENAS[0];
export const gameOf = id => GAMES.find(g => g.id === id) || GAMES[0];
