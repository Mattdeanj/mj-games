// What can be picked for a demolition derby, as lists: where it is held, how it is won, and the weight classes (the owner, 2026-12-31: "I
// would like some more options for arenas. Not just one open pit ... more ways to win. King of the Hill, capture the flag, waves of rivals",
// and of classes: "those can be presets. I want to be able to be whatever class I want ... I want to be able to set the others to be whatever
// class I want ... It just shouldn't restrict me"). The demolition menu (js/menus.js) draws its Arena and Ways to win sheets from these.
// What is picked is kept in save.derby.arena and save.derby.game. No three.js in here.
//
// An arena: { id, name, small: two or three words, note: one sentence }. What stands in it: js/derby-arenas.js.
// A game: the same, and if it needs them: arenas: [ids it can be held in, all when left out], options(D, redraw): nodes for its own
// choices, teams: "always" two sides, or "never" a choice of sides. How it is played: js/derby-games.js.
// New ones go at the end: a room's messages name them by their place in the list (js/derby-link.js).
import { armorOf, armsOf } from "./derby-core.js";

export const ARENAS = [
  { id: "pit", name: "The pit", small: "open dirt", note: "One open dirt pit in the stadium, with a wall all round it and nowhere to hide." },
  { id: "jumps", name: "Jump yard", small: "ramps and wrecks", note: "A hill in the middle, and ramps over two rows of old cars. Land on somebody." },
  { id: "yard", name: "Scrapyard", small: "corners and cover", note: "Steel containers and stacked cars to hide behind, or to be pinned against. They stop shells too." },
  { id: "mud", name: "Mud bowl", small: "deep in the middle", note: "Dirt banks run down to a mud hole. Everybody slides in, and not everybody gets out quickly." },
  { id: "crusher", name: "Crushers", small: "watch the walls", note: "Steel rams punch out of the long walls. Their lights flash before they do." },
  { id: "squeeze", name: "Closing walls", small: "it gets tight", note: "After half a minute the walls start moving in, until there is no room left to run." },
  { id: "lake", name: "Frozen lake", small: "the ice gives way", note: "Glare ice, and it breaks up as the fight goes on. It cracks for a few seconds before it opens." },
  { id: "roof", name: "Rooftop", small: "mind the edge", note: "The top of a parking garage in downtown Salt Lake City. Parts of the edge have no wall, and it is a long way down." },
  { id: "carrier", name: "Aircraft carrier", small: "ocean all round", note: "A flight deck with parked jets and nothing along the sides but the sea." },
  { id: "volcano", name: "Volcano", small: "lava creeps in", note: "An island of black rock. The lava comes in from the shore, and the ground that is left gets smaller." },
  { id: "coliseum", name: "Ancient coliseum", small: "pillars that topple", note: "Sand, stone walls and eight pillars that come down on whoever is under them. Something hungry is behind the gates." },
  { id: "quarry", name: "Flooded quarry", small: "two deep pools", note: "A shallow causeway between two deep pools. Shove them in: an engine under water does not run." }
];
export const GAMES = [
  { id: "last", name: "Last rig running", small: "the classic", note: "Everybody hits everybody. The last rig still running wins, or the last team." },
  { id: "hill", name: "King of the hill", small: "hold the middle", note: "Have the most rigs in the ring in the middle. First to 30 seconds wins. Wrecked rigs come back." },
  { id: "flag", name: "Capture the flag", small: "Red against Blue", note: "Take the other side's flag and bring it to your base while yours is there. First to three wins. Wrecked rigs come back.", teams: "always" },
  { id: "waves", name: "Waves of rivals", small: "how long will you last?", note: "You, and any friends, against the computers. Each wave is tougher than the last, and you get some repairs in between.", teams: "never" }
];
export const arenaOf = D => ARENAS.find(a => a.id === D.arena) || ARENAS[0];
// The one that comes out of this arena's gates in the middle of a heat, or "": only where the last one running wins (js/derby-core.js, WILD).
export const wildOf = D => arenaOf(D).id === "coliseum" && gameOf(D).id === "last" ? "t-rex" : "";
export const gameOf = D => GAMES.find(g => g.id === D.game) || GAMES[0];
export const fits = (game, arena) => !game.arenas || game.arenas.includes(arena.id);
// Put a saved choice right, in place: both still there, and the game playable in that arena (the game wins).
export function tidyPicks(D) {
  const g = gameOf(D); let a = arenaOf(D); if (!fits(g, a)) a = ARENAS.find(q => fits(g, q)) || a; D.game = g.id; D.arena = a.id; return D;
}

// ---------------------------------------------------------------- classes: presets, never a limit
export const CLASSES = [
  { id: "small", name: "Small cars", one: "small car", small: "light and quick", note: "Sports cars, buggies and the little 4x4s." },
  { id: "truck", name: "Trucks", one: "truck", small: "everyday rigs", note: "Ordinary trucks and 4x4s." },
  { id: "armed", name: "Armed", one: "armed rig", small: "guns and armor", note: "Rigs with weapons, armor or teeth. Turn Weapons on." },
  { id: "giant", name: "Giants", one: "giant", small: "big and heavy", note: "The biggest and heaviest there are." }
];
const IDS = CLASSES.map(c => c.id), flies = r => !!(r.tracks && r.tracks.rotor);
// The class of any rig (an entry of RIG), worked out from what it is, so a new one needs nothing; `cls` on the rig wins.
export const classOf = r => IDS.includes(r.cls) ? r.cls : r.mass >= 4000 && !flies(r) ? "giant" : armsOf(r).length || armorOf(r) >= 0.25 || r.slinger || r.beast ? "armed" : r.mass < 1650 || r.roof < 1.45 ? "small" : "truck";
// Can the computer drive it in a demolition? (`cpu: false` on a rig that needs a person.)
export const cpuCan = r => !r.off && !r.pod && (!r.slinger || r.ranger) && r.cpu !== false;
export const rigsIn = (cls, rigs) => rigs.filter(r => cpuCan(r) && classOf(r) === cls);
// How much of a handful a rig is: what the waves are put in order by.
export const threat = r => r.mass * 0.4 + 9000 * Math.max(0, armorOf(r)) + 3000 * armsOf(r).length + (r.beast ? r.mass * 0.6 : 0);
