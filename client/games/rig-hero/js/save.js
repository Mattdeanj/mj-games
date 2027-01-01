// What is read from the device, put right before the game looks at it. A save can be older than this copy, come from a copy with other rigs and
// trails, or be damaged; any of them used to be able to keep the game from opening. Everything that still makes sense is kept, the rest goes, and
// what goes starts again as on a first visit. New things in the save that are lists by name (records, picks) are added to BOOKS. No three.js in here.
const isObj = o => !!o && typeof o === "object" && !Array.isArray(o), num = n => typeof n === "number" && isFinite(n);
// by trail, rig or name: what one entry must hold to be worth keeping
const any = () => true, BOOKS = {
  best: b => num(b.time) || b.time === undefined, log: any, fit: any, raceBest: b => num(b.pos) && ["easy", "medium", "hard"].includes(b.level), rivals: any, jobs: b => num(b.score), freestyle: b => num(b.score),
  drag: b => num(b.et), rally: b => num(b.time), mud: any, playBest: any, townLap: null, playLap: null, playDone: null, townDone: null, dunesDone: null, habDone: null, kingDone: null, vol: null, race: null, derby: null, heist: null, hunted: null, convoyBuild: null, settings: null,
};
const LISTS = ["gear", "recent", "habNests", "kingStars"], WORDS = ["rig", "last", "convoy"];
// the choices a setting has: one this copy does not know goes back to where it starts
const CHOICES = { units: ["mi", "km"], time: ["trail", "morning", "noon", "golden", "dusk"], weather: ["clear", "overcast", "rain", "snow"], coDriver: ["voice", "notes", "off"], touchSteer: ["calm", "normal", "quick"], music: ["on", "quiet", "off"], ambience: ["on", "quiet", "off"], kidSteer: ["sides", "tilt"] };
export function mend(s) {
  if (!isObj(s)) return {};
  for (const k in BOOKS) { if (!(k in s)) continue; const ok = BOOKS[k]; if (!isObj(s[k])) { delete s[k]; continue; }
    if (!ok) continue; for (const id in s[k]) { if (k === "best" && num(s[k][id])) s[k][id] = { time: s[k][id] }; if (!isObj(s[k][id]) || !ok(s[k][id])) delete s[k][id]; } }
  for (const id in s.log) { const l = s.log[id]; if (!Array.isArray(l.names)) l.names = []; if (!isObj(l.clean)) l.clean = {}; if (!isObj(l.rigs)) l.rigs = {}; if (!num(l.runs)) l.runs = 0; for (const n in l.clean) if (!isObj(l.clean[n])) delete l.clean[n]; }
  if ("sect" in s) { if (!isObj(s.sect)) delete s.sect; else for (const id in s.sect) if (!Array.isArray(s.sect[id]) || !s.sect[id].every(num)) delete s.sect[id]; }
  if ("kits" in s) { if (!isObj(s.kits)) delete s.kits; else for (const k in s.kits) if (!Array.isArray(s.kits[k])) delete s.kits[k]; else s.kits[k] = s.kits[k].filter(id => typeof id === "string"); }      // the gear picks of the other menus
  for (const k of LISTS) if (k in s && !Array.isArray(s[k])) delete s[k];
  for (const k of WORDS) if (k in s && typeof s[k] !== "string") delete s[k];
  if (s.race && !["short", "medium", "full"].includes(s.race.end)) delete s.race.end;
  if (s.hunted && isObj(s.hunted.best)) for (const k in s.hunted.best) { const b = s.hunted.best[k]; if (!isObj(b) || !num(b.health) || !num(b.time)) delete s.hunted.best[k]; }
  if (s.settings) for (const k in CHOICES) if (k in s.settings && !CHOICES[k].includes(s.settings[k])) delete s.settings[k];
  return s;
}
