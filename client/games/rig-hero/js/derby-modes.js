// What a demolition can be: the arenas, the ways to win, and the weight classes (the owner, 2026-12-31: "I would like some more options
// for arenas. Not just one open pit ... more ways to win. King of the Hill, capture the flag, waves of rivals", and of classes "those can be
// presets. I want to be able to be whatever class I want ... I want to be able to set the others to be whatever class I want ... It just
// shouldn't restrict me"). Lists only, for the menus and the rules alike: nothing here draws or needs a browser.
//   save.derby.arena  a key of ARENAS      save.derby.way  a key of WAYS      save.derby.who  a class, "mix" or "pick"
// What an arena has in it is js/derby-arenas.js; how each way is won is js/derby-ways.js.
import { armorOf, armsOf } from "./derby-core.js";

// name: on the key · small: under it · note: a sentence about the one that is picked
export const ARENAS = {
  pit: { id: "pit", name: "Open pit", small: "nowhere to hide", note: "One flat floor and a wall round it." },
  jumps: { id: "jumps", name: "Jump yard", small: "ramps and wrecks", note: "Ramps to fly off and old cars to crush. Land on somebody." },
  yard: { id: "yard", name: "Scrapyard", small: "corners and cover", note: "Steel containers to hide behind, and to be pinned against. They stop shells too." },
  mud: { id: "mud", name: "Mud bowl", small: "deep in the middle", note: "Steep dirt banks run down to a mud hole. Heavy rigs and big tires get through it; slow ones are easy to hit." },
  crusher: { id: "crusher", name: "Crushers", small: "watch the walls", note: "Steel rams punch out of the walls. The lights flash before they do." },
  squeeze: { id: "squeeze", name: "Closing walls", small: "it gets tight", note: "After half a minute the walls start to move in, until there is no room left to run." }
};
// teams: it is always two sides · back: a wrecked rig comes back
export const WAYS = {
  last: { id: "last", name: "Last one running", small: "the classic", note: "Wreck everybody else." },
  hill: { id: "hill", name: "King of the hill", small: "hold the middle", note: "Hold the ring in the middle with nobody else in it. First to 45 seconds wins. Wrecked rigs come back.", back: true },
  flag: { id: "flag", name: "Capture the flag", small: "Red v Blue", note: "Take the other side's flag and bring it home while yours is there. First to three wins. Wrecked rigs come back.", back: true, teams: true },
  waves: { id: "waves", name: "Waves of rivals", small: "how long can you last?", note: "You, and any friends, against the computers. Each wave is bigger and better than the last, with a few repairs in between." }
};
// Presets, never a limit: every rig can meet every other. cpu: who of it the computer may bring.
export const CLASSES = {
  small: { id: "small", name: "Small cars", one: "Small car", small: "light and quick", note: "Sports cars, buggies and the little 4x4s." },
  truck: { id: "truck", name: "Trucks", one: "Truck", small: "the everyday ones", note: "Ordinary trucks and 4x4s." },
  armed: { id: "armed", name: "Armed", one: "Armed", small: "guns and armor", note: "Weapons, armor or both. Turn Weapons on." },
  giant: { id: "giant", name: "Giants", one: "Giant", small: "big and heavy", note: "The biggest there are. Bring weight, armor or nerve." }
};
// The class of any rig, worked out from what it is, so a new one needs nothing. `cls` on the rig itself wins.
const AIRBORNE = r => !!(r.tracks && r.tracks.rotor);
export const classOf = r => CLASSES[r.cls] ? r.cls : r.mass >= 4000 && !AIRBORNE(r) ? "giant" : armsOf(r).length || armorOf(r) >= 0.25 || r.slinger ? "armed" : r.mass < 1650 || r.roof < 1.45 ? "small" : "truck";
// Can the computer drive it in a demolition? (`derbyCpu: false` on a rig it cannot.)
export const cpuCan = r => !r.off && !r.pod && !r.slinger && r.derbyCpu !== false;
export const rigsIn = (cls, rigs) => rigs.filter(r => cpuCan(r) && classOf(r) === cls);
