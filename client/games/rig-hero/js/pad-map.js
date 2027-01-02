// What each controller button does on the rig being driven (the owner, 2027-01-01: "If a rig under stock capability doesn't have lockers and all
// that other stuff, then those buttons should be remapped to what makes most sense. Like the ATST, those triggers should both be weapons, and
// probably the bumper should be the third weapon").
//
// A button's own job comes first: lockers, sway bar, terrain mode, turn assist, 4 Low, tire pressure, the winch. A button whose job this rig does
// not have is vacant, and is given the next thing the rig does have: a gadget, traction control on a track, Repair, a gear card, the horn.
// - Weapons. With pedals: the heavier on the right bumper, the lighter on the left. On two sticks, with no pedals (the walker, the robot, the
//   animals): right trigger, left trigger, right bumper, left bumper, in the order of the rig's own list. The helicopter's triggers are up and down.
// - It follows from what is fitted, never from what is going on at the moment, so a button keeps its job from start to finish (shifting by hand,
//   ejecting the Batpod and transforming do change it: the keys on the screen wear the buttons' names).
// - A new rig gets a layout by itself: its weapons from its Crosshair, its keys from its gadget panel. Anything else it can do goes in
//   `game.padJobs`, a list of { id, name, run, key: its key on the screen, at: [the buttons it would like best] }.
// Buttons go by the name of what they do on a full off-road rig (ACTIONS, gamepad.js), which the player can move to other buttons.
const PAD = ["front", "terrain", "sway", "rear"];      // the D-pad: up, right, left, down
const SPARE = ["winch", "sway", "turn", "front", "rear", "terrain"];      // (for a weapon the bumpers have no room for: a face button first)
const FLIGHT = { fly: ["down"], jump: ["winch"], kick: ["sway"], spin: ["terrain"], back: ["rear"] };      // a thruster rig's tricks: where the hand would look for them
const TWIN = ["gas", "brake", "up", "down"];
const legs = g => !!(g.sticks || g.veh.tracks || g.sling);      // nothing about it goes round on tires
// The bumpers change gear: shifting by hand, and not with a steering wheel's own lever (rim-drive.js), which leaves the paddles their other jobs.
const byHand = g => !!(g.hud.shifter && g.hud.shifter.on && !(g.input && g.input.pads && g.input.pads.lever));
const text = b => ((b.firstChild && b.firstChild.textContent) || b.textContent || "").trim();

// Which weapon is on which button: { button: its number in the rig's list }.
export function gunSlots(g, free = null) {
  const S = g.sight, out = {}; if (!S) return out; if (g.rig.ranger) return { gas: 0, up: 0 }; const n = S.list.length, hand = byHand(g);
  if (g.sticks && !g.flies) {
    if (g.rig.arm) { out.gas = 0; if (n > 1) out.up = 1; return out; }      // the excavator: one trigger digs, the other lets go (below), the bumper smashes
    for (let i = 0; i < n && i < TWIN.length; i++) out[TWIN[i]] = i;
    const leap = S.list.findIndex(w => w.id === "leap"); if (leap >= 0) out.handbrake = leap; const run = S.list.findIndex(w => w.id === "sprint"); if (run >= 0) out.turn = run;      // the button that jumps, in every game there is
    return out;
  }
  if (!hand) { out.up = 0; if (n > 1) out.down = 1; }
  const open = free || vacant(g), give = (i, list) => { const a = list.find(q => open.has(q) && !(q in out)); if (a) out[a] = i; };
  if (hand) { give(0, ["special", ...SPARE]); if (n > 1) give(1, SPARE); } for (let i = 2; i < n; i++) give(i, SPARE); return out;
}
// The buttons whose own job this rig does not have. What works by itself (an AUTO key) leaves its button free too.
function vacant(g) {
  const K = g.veh.kit, out = new Set(["special", "winch", "front", "rear", "sway", "terrain", "turn"]);
  if (g.rig.morph) out.delete("special"); if (g.gear.has("winch")) out.delete("winch"); if (K.fl) out.delete("front"); if (K.rl && !K.rlAuto) out.delete("rear"); if (K.sway && !K.swayAuto) out.delete("sway"); if (K.modes) out.delete("terrain"); if (K.turn) out.delete("turn"); return out;
}

// Kestrel has a layout of his own, read straight from the buttons (controls, js/sling-play.js).
const SLING = { gas: "Swing from the right hand", brake: "Swing from the left hand", handbrake: "Jump; held in the air, dive", special: "Flip; on a car, rip a piece off", winch: "Punch, or hold to brace", camera: "Zip strike", down: "Snare", up: "Web burst", turn: "Sprint", lookback: "View behind him" };

// The space ranger: on foot and in the air (js/ranger-play.js reads these).
const RANGER = { brake: "Boost", handbrake: "Jump; again in the air, fly; held, climb", special: "Down, and land", turn: "Sprint", lookback: "View behind him" };

// { button: { id, name, gun: a weapon's number, run(), held: worked for as long as it is down, key(): the key on the screen it is the button for } }
export function layout(g) {
  const H = g.hud, act = H.act || {}, hand = byHand(g), now = [g.rig, g.sight, hand, g.veh.kit, g.gadgets && g.gadgets.keys, g.harm && g.harm.key, !!g.convoy, act, act.rearSteer, g.padJobs, g.pod, g.gear.size, g.heat, g.cannon && g.cannon.arms, g.kid, !!(g.brawl && g.brawl.on), g.drag, !!(g.input && g.input.pads && g.input.pads.lever)], was = g._pads;
  if (was && now.every((q, i) => q === was.now[i])) return was.out;
  let moved = null; const out = {}; g._pads = { now, out }; if (g.kid) return out;      // (Kid controls have their own: js/gamepad.js)
  const K = g.veh.kit, open = vacant(g), put = (slot, job) => { out[slot] = job; open.delete(slot); }, el = id => () => act[id];
  // the first of the places it would like that is vacant, else any vacant one (never the stick's click, which is pressed by accident)
  const add = (job, at = [], only = false) => { const s = at.find(q => open.has(q)) || (only ? null : ["down", "winch", ...PAD, "special"].find(q => open.has(q))); if (s) put(s, job); return !!s; };
  if (g.rig.ranger) {
    const S = g.sight, fire = S && { id: S.list[0].id, name: S.list[0].name, gun: 0, run: () => S.press(0), key: () => S.list[0].key, mag: S.list[0].mag }; for (const a in RANGER) put(a, { id: "sling", name: RANGER[a] }); if (fire) { put("gas", fire); put("up", fire); } open.add("down");
  } else if (g.sling) {
    for (const a in SLING) put(a, { id: "sling", name: SLING[a] }); for (const q of PAD) open.add(q);
  } else {
    const guns = gunSlots(g, open); for (const a in guns) { const i = guns[a], w = g.sight.list[i]; put(a, { id: w.id, name: w.name, gun: i, run: () => g.sight.press(i), key: () => w.key, mag: w.mag }); }
    if (g.rig.arm && g.sticks) put("brake", { id: "drop", name: "Dump, or let go", run: () => { const T = g.veh.tool; if (T) T.drop(); } });
    if (K.fl) put("front", { id: "front", name: "Front locker", own: true, run: () => g.toggleLock("front"), key: () => H.root.querySelector('.d-hero[aria-label="Front locker"]') });
    if (K.rl && !K.rlAuto) put("rear", { id: "rear", name: "Rear locker", own: true, run: () => g.toggleLock("rear"), key: () => H.root.querySelector('.d-hero[aria-label="Rear locker"]') });
    if (K.sway && !K.swayAuto) put("sway", { id: "sway", name: "Sway bar", own: true, run: () => g.toggleSway(), key: () => H.root.querySelector('.d-hero[aria-label="Sway bar disconnect"]') });
    if (K.modes) put("terrain", { id: "terrain", name: "Terrain mode: next", own: true, run: () => g.cycleMode(), key: () => H.root.querySelector('.d-mode[aria-checked="true"]') });
    if (K.turn) put("turn", { id: "turn", name: "Turn assist", own: true, run: () => g.toggleTurnAssist(), key: () => H.root.querySelector('.d-hero[aria-label="Trail turn assist"]') });
    if (g.gear.has("winch")) put("winch", { id: "winch", name: "Winch", own: true, run: () => g.useGear("winch") });
    if (g.rig.morph) put("special", { id: "form", name: "Transform: truck or robot", own: true, run: () => g.forms.press(), key: el("form") });
    // the two bumpers of a rig with pedals: a gear each way by hand, else 4 Low and tire pressure where there is no weapon on them
    const low = { id: "low", name: "4 Low on and off", key: () => H.root.querySelector(".d-tc") }, psi = { id: "psi", name: "Tire pressure", run: () => g.cyclePressure(), key: () => H.root.querySelector(".d-psi") }, walks = legs(g), has4 = K.ranges.indexOf("4L") >= 0;
    if (!g.sticks) { if (hand) { put("down", { id: "gear", name: "Gear down", own: true, run: () => H.shifter.by(-1) }); put("up", { id: "gear", name: "Gear up", own: true, run: () => H.shifter.by(1) }); }
      else { if (!out.down) { if (has4) put("down", { ...low, own: true }); else open.add("down"); } if (!out.up) { if (!walks) put("up", { ...psi, own: true }); else open.add("up"); } } } else for (const q of ["down", "up"]) if (!out[q]) open.add(q);
    if (g.gear.has("nitrous") && !g.rig.bot) add({ id: "nos", name: "Nitrous", run: () => g.useGear("nitrous"), key: () => H.nos }, ["special", ...SPARE], true);
    if (g.cannon && g.cannon.arms) add({ id: "grab", name: "Grab, and throw", run: () => g.cannon.arms.grab() }, ["winch", "handbrake", ...PAD]);      // (the Coppersmith's: js/coppersmith-wheel.js)
    for (const j of g.padJobs || []) add({ ...j, key: typeof j.key === "function" ? j.key : () => j.key }, j.at);
    // the rig's own gadgets, in the order of their panel
    const armed = g.sight ? g.sight.list.map(w => w.id) : [], G = g.gadgets && g.gadgets.keys || {};
    for (const id in G) if (!armed.includes(id) && !(id === "fly" && g.heat)) add({ id, name: text(G[id]), run: () => G[id].click(), key: () => G[id] }, FLIGHT[id] || ["special", "down", "winch", ...PAD]);
    if (act.rearSteer) add({ id: "rearSteer", name: "Rear steering on and off", run: () => g.toggleRearSteer(), key: el("rearSteer") }, ["down", ...PAD]);
    // those two again, where a weapon has the bumper; by hand last of all, so that no other button changes its job for it (else they are on the rig wheel)
    moved = () => { const has = id => Object.values(out).some(j => j.id === id); if (walks) return; if (has4 && !has("low")) add(low, ["rear", "sway", "winch", "terrain", "front"], true); if (!has("psi")) add(psi, ["front", "sway", "winch", "terrain", "rear"], true); }; if (!hand) moved();
  }
  if (!legs(g)) add({ id: "horn", name: "Horn", held: on => g.sound.horn(on) }, ["turn", "special"], true);
  if (g.drag && g.drag.go) add({ id: "drag", name: "Line up, then start", run: () => { if (!g.drag.go.disabled && !g.drag.racing()) g.drag.press(); }, key: () => g.drag.go }, ["winch", "special"]);
  if (g.harm && g.harm.key && !g.rig.beast && !g.sling && !g.derby) add({ id: "repair", name: "Repair: stop first", run: () => g.harm.hold(!g.harm.held.auto, true), key: () => g.harm.key }, ["winch", ...PAD]);
  // (on a track it is a key on the screen; anywhere else it is in the pause menu, and a road car, with no 4 Low, has the left bumper to spare)
  if (!legs(g) && (act.aids || open.has("down"))) add({ id: "aids", name: "Traction control", run: () => g.cycleAids(), key: el("aids") }, ["down", "terrain"]);
  if (act.launch) add({ id: "launch", name: "Launch control", run: () => g.toggleLaunch(), key: el("launch") }, ["sway", "terrain"]);
  if (g.world.obstacles.length && !g.jobs && !g.derby && !g.arena && !g.drag) add({ id: "retry", name: "Retry the obstacle you are at", run: () => g.retryOb() ? g.retry() : H.say("No obstacle here to start again.", 2), key: el("retry") }, ["rear", "front", "sway", "terrain"], true);
  for (const id of ["traction-boards", "shovel", "rooftop-tent", "drone-survey"]) if (act[id]) add({ id, name: text(act[id]), run: () => act[id].click(), key: el(id) }, ["winch", "rear", "front"]);
  if (act.eject && !g.derby) add({ id: "eject", name: g.pod ? "Reset Tumbler" : "Eject Batpod", run: () => (g.pod ? act.untumble : act.eject).click(), key: el(g.pod ? "untumble" : "eject") }, PAD, true);
  if (!g.drag && g.convoy) { if (act.strap && !g.sticks) add({ id: "strap", name: "Tow strap", run: () => g.toggleStrap(), key: el("strap") }, ["rear", "sway"]);
    if (act.convoy) add({ id: "convoy", name: "Convoy rig: ahead or behind", run: () => g.toggleConvoy(), key: el("convoy") }, ["down", "front"]); }
  if (act.manual && !(g.input && g.input.pads && g.input.pads.lever) && !g.rig.bot && !g.sticks && !g.sling) add({ id: "manual", name: "Shift by hand: on and off", run: () => H.shifter.toggle(), key: el("manual") }, PAD, true);
  if (hand && moved) moved();
  return out;
}
// The button that fires a weapon (its number in the rig's list), for a hint: "RT", or "" when it is on the rig wheel.
export function gunLabel(g, pads, i) { const B = gunSlots(g); for (const a in B) if (B[a] === i) return pads.label(a); return ""; }
// What this rig has put on buttons that do something else on a full off-road rig, for the hint at the start: [[button, name]], `most` of them.
export function extras(g, pads, most = 3) { const L = layout(g); return Object.keys(L).filter(a => L[a].gun === undefined && !L[a].own && !["psi", "low", "horn", "sling", "convoy", "strap", "manual", "drop"].includes(L[a].id)).slice(0, most).map(a => [pads.label(a), L[a].name.split(":")[0]]); }
