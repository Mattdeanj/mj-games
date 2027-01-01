// Who comes along on a heist (owner, 2027-01-01: "What are the different people in a heist team? It could be fun to have to pick a team, hire
// a team in the planet phase", and to the eight jobs, the three kinds of people, the cuts, the arrests and the bail put to them: "Sure, that's also
// fun"). Eight jobs to fill and four seats, so every heist is a choice. What each of them does in the chase is js/heist-core.js, asked for with
// `chase.sk(role)`: 0 when nobody does it (or has lost their nerve), else how good they are. No pictures in here.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pct = x => Math.round(x * 100) + "%";
export const SEATS_N = 4;
// cut: of what you get away with · skill: on the first job · grow: with every job done · nerve: how seldom they panic, 1 never · fee: the bail · look: what the card says
export const TIERS = [
  { id: "rookie", name: "Rookie", cut: 0.04, skill: 0.5, grow: 0.06, most: 0.9, nerve: 0.45, bail: 100000 },
  { id: "pro", name: "Pro", cut: 0.06, skill: 0.75, grow: 0.03, most: 0.95, nerve: 0.9, bail: 250000 },
  { id: "legend", name: "Legend", cut: 0.08, skill: 1, grow: 0, most: 1, nerve: 1, bail: 600000 }
];
export const AWAY_JOBS = 3;      // jobs an arrested one sits out, if nobody pays

// does: what the job is · gives(k): what this one is good for, in numbers · inside: seen at work in the building
export const ROLES = {
  driver: { id: "driver", name: "Driver", does: "Brings a second rig to you once the police have lost sight of you: the one you hid, or their own.", gives: k => (k >= 1 ? "Two swaps, each " : "One swap, ") + "about " + Math.round(12 - 9 * k) + " s after you slip away" },
  blocker: { id: "blocker", name: "Blocker", does: "Drives behind you and rams whoever follows.", gives: (k, p) => "In a " + p.car + ", hits " + (k >= 1 ? "like a wall" : k > 0.7 ? "hard" : "now and then") },
  lookout: { id: "lookout", name: "Lookout", does: "Flies a drone over you and marks the police through buildings.", gives: k => "Sees " + pct(0.6 * k) + " farther, and they give up " + pct(1 - 1 / (1 + 0.35 * k)) + " sooner" },
  hacker: { id: "hacker", name: "Hacker", does: "Slows the alarm, turns the lights green and wipes the garage cameras.", gives: k => "The police are called " + Math.round(14 * k) + " s later" },
  safe: { id: "safe", name: "Safecracker", inside: true, does: "Gets the loot out sooner, and in one piece.", gives: k => pct(0.4 * k) + " less waiting, half the damage" },
  muscle: { id: "muscle", name: "Muscle", inside: true, does: "Carries more, and packs it so that it slows you less.", gives: (k, p, job) => (job === "museum" || job === "prison" ? "It" : more(k) + (more(k) > 1 ? " extra bags" : " extra bag") + ", and it") + " all weighs " + pct(0.5 * k) + " less" },
  inside: { id: "inside", name: "Inside man", inside: true, does: "Works there. Lets you in quietly, before anybody notices.", gives: (k, p, job) => job === "truck" ? "Leaves the doors unbolted: " + pct(0.45 * k) + " open already" : job === "prison" ? "The searchlight turns " + pct(0.45 * k) + " slower" : (job === "tram" ? "Slows the tram, and the" : "The") + " first " + (quiet(k) > 1 && job !== "museum" ? quiet(k) + " are" : "one is") + " silent" },
  mechanic: { id: "mechanic", name: "Mechanic", does: "Pumps up spiked tires on the move, and patches the rig while you hide.", gives: k => "Tires back in " + Math.round(14 * (1 - 0.65 * k)) + " s" }
};
export const more = k => Math.round(1 + k), quiet = k => Math.max(1, Math.round(3 * k));      // extra bags, and bags nobody hears

const P = (id, role, tier, name, line, o) => Object.assign({ id, role, tier, name, line }, o);
// top, legs, skin, hair: colors · head: what is on it · size: how tall, 1 is 1.78 m. rig: what a driver brings, or a blocker drives
export const PEOPLE = Object.fromEntries([
  P("teo", "driver", 0, "Teo Vance", "Passed the driving test on the fourth go. Loves it.", { rig: "suzuki-jimny", car: "Jimny", top: "#3f6f8c", legs: "#3b3f46", skin: "#c98f6b", hair: "#1d1512", head: "cap", size: 0.96 }),
  P("marge", "driver", 1, "Marguerite Bly", "Drove a bakery van for twenty years. Never once late.", { rig: "toyota-trd-pro", car: "4Runner", top: "#8a4b3a", legs: "#2f3b4d", skin: "#e0b699", hair: "#8d8a86", head: "bun", size: 0.95 }),
  P("silk", "driver", 2, "Silk Harrigan", "Can parallel park at ninety. Will not say how.", { rig: "toyota-supra-mk4", car: "Supra", top: "#1d1f26", legs: "#16181c", skin: "#8a5a3e", hair: "#0f0d0c", head: "shades", size: 1.02 }),
  P("boyd", "blocker", 0, "Boyd Pickett", "Once backed into the same post twice. On purpose, allegedly.", { rig: "toyota-older", car: "old Land Cruiser", top: "#a8552e", legs: "#3a5877", skin: "#dba88a", hair: "#6b3d20", head: "cap", size: 1.0 }),
  P("dot", "blocker", 1, "Dot Kowalczyk", "Plows snow all winter. Plows other things all summer.", { rig: "ford-bronco", car: "Bronco", top: "#4d5f3a", legs: "#3b3f46", skin: "#e6bda4", hair: "#c9a24f", head: "beanie", size: 0.98 }),
  P("anselm", "blocker", 2, "Big Anselm", "Nobody has got past yet. Nobody has tried twice.", { rig: "gmc-hummer-ev", car: "Hummer", top: "#2b2d33", legs: "#24262b", skin: "#6d452f", hair: "#0f0d0c", head: "bald", size: 1.09 }),
  P("wren", "lookout", 0, "Wren Abbott", "Very good eyes. One pair of binoculars, slightly bent.", { top: "#6f8f5a", legs: "#4a4338", skin: "#d4a68f", hair: "#7a4a25", head: "beanie", size: 0.93 }),
  P("jonah", "lookout", 1, "Jonah Sparrow", "Races drones on weekends. Has most of the fingers left.", { top: "#35597a", legs: "#3b3f46", skin: "#a8714f", hair: "#15100d", head: "phones", size: 1.0 }),
  P("vesper", "lookout", 2, "Madame Vesper", "Knew you would read this card, and when.", { top: "#4b2f5e", legs: "#1f1a26", skin: "#e0b699", hair: "#b9b6b2", head: "bun", size: 0.97 }),
  P("nib", "hacker", 0, "Nib", "Guessed the school's password. It was the school's name.", { top: "#57924a", legs: "#3a5877", skin: "#dba88a", hair: "#b5562b", head: "glasses", size: 0.91 }),
  P("priya", "hacker", 1, "Priya Locke", "Installs alarms by day. Knows where the off switch is.", { top: "#a23b52", legs: "#23262d", skin: "#9a6544", hair: "#120e0d", head: "glasses", size: 0.95 }),
  P("nought", "hacker", 2, "Nought", "Nobody has a photo. This one is a good guess.", { top: "#15171b", legs: "#15171b", skin: "#cfa184", hair: "#15171b", head: "phones", size: 0.99 }),
  P("ollie", "safe", 0, "Ollie Finch", "Opened a safe on the first try. It was not locked.", { top: "#c08a35", legs: "#4a4338", skin: "#e6bda4", hair: "#3a2b21", head: "glasses", size: 0.97 }),
  P("ines", "safe", 1, "Ines Calloway", "Used to tune pianos. Listens to locks the same way.", { top: "#35514a", legs: "#2b2d33", skin: "#c48d6b", hair: "#2a1a12", head: "bun", size: 0.95 }),
  P("hush", "safe", 2, "Old Mr. Hush", "Eighty-one. The vault doors open out of respect.", { top: "#5b5347", legs: "#3b362f", skin: "#dfb59c", hair: "#d9d6d0", head: "flat", size: 0.94 }),
  P("milo", "muscle", 0, "Little Milo", "Joined the gym last week. Feeling great about it.", { top: "#c2452f", legs: "#3b3f46", skin: "#d4a68f", hair: "#5a3a22", head: "", size: 0.98 }),
  P("roza", "muscle", 1, "Roza Halloran", "Moves pianos. Upstairs. Alone.", { top: "#3b4f6e", legs: "#23262d", skin: "#e0b699", hair: "#9c3d22", head: "band", size: 1.04 }),
  P("atlas", "muscle", 2, "Atlas Grubb", "Carried the last vault out with the door still shut.", { top: "#6a6d73", legs: "#2b2d33", skin: "#7d5038", hair: "#15100d", head: "bald", size: 1.1 }),
  P("kit", "inside", 0, "Kit Larkin", "Started at the front desk on Monday. Already lost the badge.", { top: "#dcd6c8", legs: "#2c3038", skin: "#dba88a", hair: "#c9a24f", head: "", size: 0.97 }),
  P("delphine", "inside", 1, "Delphine Moss", "Employee of the month, four months running.", { top: "#2f4a6b", legs: "#23262d", skin: "#8a5a3e", hair: "#15100d", head: "bun", size: 0.98 }),
  P("quince", "inside", 2, "Ambrose Quince", "Has the keys, the codes and a retirement speech ready.", { top: "#3a2e2a", legs: "#24201e", skin: "#e6bda4", hair: "#a8a39b", head: "shades", size: 1.01 }),
  P("gus", "mechanic", 0, "Gus Pepper", "Has fixed the same scooter eleven times.", { top: "#d08a2c", legs: "#3a5877", skin: "#c98f6b", hair: "#3a2b21", head: "cap", size: 0.96 }),
  P("lottie", "mechanic", 1, "Lottie Brandt", "Ran a pit crew. Shouts a little. It helps.", { top: "#2e6a73", legs: "#2e6a73", skin: "#e0b699", hair: "#c9a24f", head: "band", size: 0.97 }),
  P("nan", "mechanic", 2, "Nan Ferro", "Rebuilt an engine on a moving train. In the rain.", { top: "#7c3a2d", legs: "#33363c", skin: "#a8714f", hair: "#d9d6d0", head: "beanie", size: 0.94 })
].map(p => [p.id, p]));
export const ofRole = r => Object.values(PEOPLE).filter(p => p.role === r);
const PRO = { blocker: "dot", lookout: "jonah" };      // (the two computer helpers of the first version, in a save from then)

// ---------------------------------------------------------------- what is kept of them: H.crew ids who come along, H.people { id: { jobs, out } }, H.spent
export const record = (H, id) => (H.people && H.people[id]) || { jobs: 0, out: 0 };
export const skill = (H, id) => { const t = TIERS[PEOPLE[id].tier]; return clamp(t.skill + t.grow * record(H, id).jobs, 0, t.most); };
export const nerve = (H, id) => clamp(TIERS[PEOPLE[id].tier].nerve + 0.06 * record(H, id).jobs, 0, 1);
export const cutOf = id => TIERS[PEOPLE[id].tier].cut, bailOf = id => TIERS[PEOPLE[id].tier].bail;
export const cash = H => Math.max(0, (H.total || 0) - (H.spent || 0));
export const crewCut = L => L.reduce((s, id) => s + cutOf(id), 0);
export function crewSave(H) {
  if (!H.people || typeof H.people !== "object" || Array.isArray(H.people)) H.people = {}; for (const id of Object.keys(H.people)) { const q = H.people[id]; if (!PEOPLE[id] || !q || typeof q !== "object") delete H.people[id]; else { q.jobs = Math.max(0, q.jobs | 0); q.out = clamp(q.out | 0, 0, AWAY_JOBS); } }
  if (!(H.spent >= 0)) H.spent = 0; if (!Array.isArray(H.crew)) H.crew = []; const have = new Set(), L = [];
  for (let id of H.crew) { id = PRO[id] || id; const p = PEOPLE[id]; if (!p || have.has(p.role) || record(H, id).out || L.length >= SEATS_N) continue; have.add(p.role); L.push(id); } H.crew = L; return H;
}
// Taken on, or sent home. One of a kind, and four in all: "full" when there is no seat left, "out" when they are locked up.
export function hire(H, id) { const p = PEOPLE[id]; if (H.crew.includes(id)) { H.crew = H.crew.filter(q => q !== id); return "off"; } if (record(H, id).out) return "out"; const rest = H.crew.filter(q => PEOPLE[q].role !== p.role); if (rest.length >= SEATS_N) return "full"; H.crew = [...rest, id]; return "on"; }
export function bail(H, id) { const q = record(H, id), c = bailOf(id); if (!q.out || cash(H) < c) return false; H.spent += c; q.out = 0; return true; }
// The crew as the chase wants it: a list of these. A bare name is a role with the usual pro in it (the checks, and a friend's room).
export const member = (H, id) => ({ id, role: PEOPLE[id].role, skill: skill(H, id), nerve: nerve(H, id), cut: cutOf(id) });
export function asMember(q) { if (typeof q !== "string") return q; const p = PEOPLE[q] || ofRole(q)[1]; return p ? member({}, p.id) : null; }
export const standIn = role => ({ ...asMember(role), cut: 0 });      // (nobody you pay)
// After a job. won: they have all learned something. Otherwise the better they are the sooner they slip away; the rest are locked up. What became of whom.
export function settle(H, ids, won, R = Math.random) {
  const o = { up: [], held: [], free: [] }; for (const [id, q] of Object.entries(H.people)) if (q.out && !ids.includes(id) && --q.out === 0) o.free.push(id);
  for (const id of ids) { if (!PEOPLE[id]) continue; const q = H.people[id] || (H.people[id] = { jobs: 0, out: 0 }), was = skill(H, id); if (won) { q.jobs++; if (skill(H, id) > was) o.up.push(id); } else if (R() > 0.35 + 0.5 * was) { q.out = AWAY_JOBS - (H.things && H.things.includes("lawyer") ? 1 : 0); o.held.push(id); } } H.crew = H.crew.filter(id => !record(H, id).out); return o;
}
