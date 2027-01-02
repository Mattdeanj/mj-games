// The rules of a demolition derby, with no drawing in them (js/derby.js puts them on screen, js/wreck.js bends the metal;
// tests/derby.mjs runs them bare). Owner, 2026-12-28: "it'll be its own [game] mode. And we will enable damage any body
// parts that can fall off, tires that can pop, systems that can become disabled. And let's enable the vehicles with weapons
// to actually do damage. And some vehicles are more armored than others obviously would do better, like the Batmobile."
// The same day he asked for the same damage "anywhere in the game that is normally off": js/harm.js puts it there.
//
//  - A hit is worth what it does to the rig's own speed: the harder it is thrown, the more it is hurt. So a heavy rig hurts a
//    light one more than it is hurt, with no number made up for it. Whoever drives into the other is braced and takes less.
//  - It lands on a side (front, rear, left, right, top). A side soaks it up until it is beaten flat; what gets through goes
//    to what sits behind it: the engine, the gearbox, the radiator, the steering, the wheels. Backing into people keeps the
//    engine out of it, as in a real derby.
//  - ARMOR, 0 to 1, is how much a rig shrugs off: bullets and blasts as well as bumpers.
//  - A rig is out when its engine dies or nothing drives it any more. Last one running wins.
import { GRABS as LIFTS } from "./diggers.js";
import { touch, bodyOf, HIT } from "./contact.js";
import { Tangles } from "./tangle.js";
import { loaded } from "./mags.js";
import { hidden, smokeAt, cuts } from "./slicks.js";
import { makeGame } from "./derby-games.js";
import { PILLAR } from "./derby-arenas.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// How much a rig shrugs off, 0 an ordinary car, 1 a tank. A rig can carry its own (`rig.armor`); these are for the others.
const ARMOR = { tumbler: 0.7, humvee: 0.3, cybertruck: 0.3, "aston-db5": 0.4, "grave-digger": 0.2, unimog: 0.2, hitch: 0.2, "gmc-hummer-ev": 0.15, "mercedes-g-class": 0.12, "defender-classic": 0.08, "jeep-wrangler-jl": 0.08,
  "dune-buggy": -0.06, "red-bull-rb1": -0.12, "lancia-delta-s4": -0.05, "audi-quattro-s1": -0.03 };
export const armorOf = (rig, has) => clamp((rig.armor != null ? rig.armor : ARMOR[rig.id] || 0) + (has && has("skid-plates") ? 0.04 : 0) + (has && has("roll-cage") ? 0.06 : 0) + (has && has("armor-plating") ? 0.1 : 0), -0.15, 1);
// The Ram Bumper card: what its own front feels of a crash, and what whoever it meets does.
const NOSE = 0.67, RAMS = 1.25;
const SHRUG = 4;            // armor of 1 divides what lands by 1 + this
const BIKE = 0.45;          // and what the Batpod divides it by: more than twice as easily hurt as an ordinary car, and a sixth of its weight
// The helicopter is as easily hurt: the tank's shell brings it down, and a crash that dents a truck may too. In return it is above every bumper for as long as it has something to
// shoot. CEILING: how high it may go in a derby, m under its wheels, low enough that a gun on the ground can look up at it; LOWERED: how high while one of its magazines
// reloads, or its weapons are out or off, low enough to be rammed; FLAT_OUT: its top speed in the pit, m/s. (Mine.)
const ROTOR = 0.9; export const CEILING = 6, LOWERED = 0.3, FLAT_OUT = 15;
export const rotors = v => !!(v.rig.tracks && v.rig.tracks.rotor);
export function ceiling(v, dmg, weapons) { const C = v.tracks; C.low = !weapons || dmg.armsOut || dmg.dead || !loaded(v, "chin") || !loaded(v, "hydra"); if (C.cap > 99) C.cap = CEILING; C.cap += clamp((C.low ? LOWERED : CEILING) - C.cap, -0.07, 0.04); v.topOut = FLAT_OUT; return C.low; }
// Where the engine sits: a hit there kills it soonest.
const REAR_ENGINE = new Set(["porsche-gt3-rs", "delorean", "dune-buggy", "tumbler", "red-bull-rb1", "lancia-delta-s4", "corvette-zr1x", "m1-abrams", "ibex-walker", "excavator", "apache"]);
export const engineAt = rig => rig.beast ? "floor" : rig.ev ? "floor" : REAR_ENGINE.has(rig.id) ? "rear" : "front";
// What a rig can shoot, lay or cut with in a derby. (The Batpod has its lighter gun only: js/batpod.js.)
export const armsOf = rig => rig.id === "tumbler" ? ["cannons", "rocket"] : rig.pod ? ["guns"] : rig.bond ? ["minis", "slash", "oil", "mine"] : rig.arms || (rig.tracks && rig.tracks.rotor ? ["hydra", "chin"] : rig.beams ? ["shell", "rocket", "cannons"] : rig.cannon ? ["shell"] : []);

// Weapons. dmg: what one round, blast or touch lands before armor · tire: what it does to a wheel it meets · wait: seconds
// before the key works again, from the moment it is pressed · reach: metres of the blast · pierce: the share of armor that counts against it.
export const WEAPONS = {
  mini: { name: "Miniguns", dmg: 0.115, tire: 0.5, wait: 0 },
  gun: { name: "Machine guns", dmg: 0.55, tire: 2, wait: 0 },
  cannon: { name: "Cannons", dmg: 4.2, tire: 7.5, wait: 0 },
  rocket: { name: "Rockets", dmg: 34, tire: 40, wait: 7, reach: 7 },
  mine: { name: "Mines", dmg: 32, tire: 70, wait: 6, reach: 6 },
  shell: { name: "Cannon", dmg: 55, tire: 70, wait: 9 },
  slash: { name: "Tire slashers", dmg: 24, tire: 165, wait: 0 },
  fire: { name: "Fire", dmg: 3, tire: 1, wait: 0 },
  // steel, not ammunition: an excavator's bucket (js/diggers.js). It counts with weapons off too, as a bumper does.
  smash: { name: "Bucket", dmg: 30, tire: 30, wait: 0, steel: true },
  crush: { name: "Bucket", dmg: 20, tire: 10, wait: 0, steel: true },
  thrown: { name: "Thrown", dmg: 16, tire: 12, wait: 0, steel: true },
  // Kestrel's hands (js/sling-combat.js). Steel too: a fist, a panel torn off, a rig swung round and let go.
  fist: { name: "Punch", dmg: 66, tire: 30, wait: 0, steel: true },
  rip: { name: "Torn off", dmg: 12, tire: 60, wait: 0, steel: true },
  toss: { name: "Thrown", dmg: 6, tire: 4, wait: 0, steel: true },
  punch: { name: "Fists", dmg: 12, tire: 16, wait: 0, steel: true },
  // the Coppersmith's arsenal (js/coppersmith-weapons.js says what each blow is worth of these). The heavy ones and the hot ones count for more against armor.
  axe: { name: "Thermal axe", dmg: 13, tire: 20, wait: 0, steel: true, pierce: 0.8 },
  blade: { name: "Forearm blades", dmg: 8, tire: 18, wait: 0, steel: true, pierce: 1 },
  broad: { name: "Broadsword", dmg: 17, tire: 22, wait: 0, steel: true, pierce: 0.64 },
  energy: { name: "Energy sword", dmg: 11, tire: 16, wait: 0, steel: true, pierce: 0.95 },
  bash: { name: "Shield", dmg: 9, tire: 8, wait: 0, steel: true },
  hook: { name: "Hooks", dmg: 4, tire: 6, wait: 0, steel: true },
  wave: { name: "Energy wave", dmg: 15, tire: 20, wait: 0, steel: true, pierce: 0.9 },
  quake: { name: "Ground strike", dmg: 18, tire: 30, wait: 0, steel: true, pierce: 0.85 },
  // teeth, tails and feet (js/beasts.js): steel too, as far as the Weapons switch goes
  bite: { name: "Teeth", dmg: 30, tire: 34, wait: 0, steel: true, pierce: 0.55 },
  tail: { name: "Tail", dmg: 17, tire: 14, wait: 0, steel: true, pierce: 0.6 },
  stomp: { name: "Foot", dmg: 26, tire: 50, wait: 0, steel: true, pierce: 0.6 },
  claw: { name: "Claws", dmg: 16, tire: 30, wait: 0, steel: true, pierce: 0.5 },
  roll: { name: "Death roll", dmg: 8, tire: 45, wait: 0, steel: true, pierce: 0.5 },
  tusk: { name: "Tusks", dmg: 24, tire: 12, wait: 0, steel: true, pierce: 0.55 },
  // the riders: a rope round whoever it catches, a burst of stars, two hind feet
  rope: { name: "Rope", dmg: 6, tire: 8, wait: 0, steel: true, pierce: 0.5 },
  star: { name: "Stars", dmg: 10, tire: 6, wait: 0, steel: true, pierce: 0.5 },
  kick: { name: "Hooves", dmg: 20, tire: 22, wait: 0, steel: true, pierce: 0.55 },
  // the giants': a fist as big as a car, and a breath that is counted five times a second
  maul: { name: "Fist", dmg: 42, tire: 40, wait: 0, steel: true, pierce: 0.55 },
  scald: { name: "Breath", dmg: 5.5, tire: 5, wait: 0, steel: true, pierce: 0.35 },
  chin: { name: "Chin gun", dmg: 1.1, tire: 2.6, wait: 0, pierce: 0.4 },
  hydra: { name: "Rockets", dmg: 5, tire: 9, wait: 0, reach: 3.2, pierce: 0.15 },
  wrist: { name: "Wrist laser", dmg: 3.6, tire: 4, wait: 0, pierce: 0.5 }
};
// The key in the weapons panel, and the round it fires.
export const ROUND_OF = { cannons: "cannon", guns: "gun", minis: "mini", rocket: "rocket", mine: "mine", slash: "slash", shell: "shell", oil: "oil", chin: "chin", hydra: "hydra", wrist: "wrist" };
// Guns with a magazine have no wait: they reload when it is empty (js/mags.js). With about 20 seconds of fire in one instead of a burst of three
// to five, each round is worth this share of its damage in a derby, so a good long burst hurts and a whole magazine wrecks. (Mine.)
export const HELD = { mini: 0.5, gun: 0.5, cannon: 0.52, chin: 1, wrist: 1 };
export const WAIT_OF = { cannons: 0, guns: 0, minis: 0, rocket: 7, mine: 6, oil: 12, smoke: 12, seat: 0, slash: 0, stealth: 0, chin: 0, hydra: 0, wrist: 0 };

// The panels that can come off, where each sits on the rig (x to the right, y up, z back, each -1 to 1 of the body's own
// box) and how strongly it is held on.
export const PARTS = [
  { id: "bumperF", name: "Front bumper", at: [0, -0.5, -1], hold: 0.8 }, { id: "bumperR", name: "Rear bumper", at: [0, -0.5, 1], hold: 0.8 },
  { id: "hood", name: "Hood", at: [0, 0.1, -0.65], hold: 1.15 }, { id: "trunk", name: "Tailgate", at: [0, 0.2, 0.9], hold: 1.1 },
  { id: "fenderFL", name: "Front fender", at: [-1, 0, -0.62], hold: 0.95 }, { id: "fenderFR", name: "Front fender", at: [1, 0, -0.62], hold: 0.95 },
  { id: "doorL", name: "Door", at: [-1, 0, 0], hold: 1 }, { id: "doorR", name: "Door", at: [1, 0, 0], hold: 1 },
  { id: "fenderRL", name: "Rear fender", at: [-1, 0, 0.62], hold: 1.05 }, { id: "fenderRR", name: "Rear fender", at: [1, 0, 0.62], hold: 1.05 }
];
const RIM = 0.3;        // what a tire slasher does to the bare rim, for what it does to the tire: the tire goes at once, the wheel takes a while longer
const LOOSE = 48;      // a panel hangs loose below this much of its 100, and is off at nothing
const SIDES = ["front", "rear", "left", "right", "top"];
const SIDE_HP = { front: 100, rear: 115, left: 90, right: 90, top: 100 };
// What a crash is worth: HURT times (metres a second the rig is thrown) to the power HARD; nothing under SOFT.
const HURT = 0.72, HARD = 1.55, SOFT = 1.3, BRACED = 0.55, CAUGHT = 1.25;
const PANEL = 2.6;           // what a hit does to the panels round it, for what it does to the side
const PULL = 0.06;           // how much of the wheel a bent axle, or a front corner on its hub, takes to hold straight (0.14 and 0.18 until the owner found it hard to drive, 2026-12-28)
// The pit's floor and how a rig turns on it: dry clay, packed hard. grip: times ordinary dirt's; lock: times the rig's own steering lock;
// slack: the share of a loose rig's soft, late steering that is left. js/physics.js reads it from the world, so every rig in the pit has it.
// mud, bog: the mud bowl's (js/derby-arenas.js): more grip than a trail's mud and far less digging in, and no ruts kept, or the middle swallows the whole heat. ice: the frozen lake's.
export const CLAY = { grip: 1.2, lock: 1.25, slack: 0.3, mud: 1.6, bog: 0.15, ice: 1.55 };
// A walker in a crash. A bumper meets its legs, which give, and the machinery is up in the cab over them: LOW is the share that shakes its way up there, and the legs
// themselves take LEG times what a wheel would. It does not only lean on what it meets, it puts a hoof into it: KICK times its weight. (Mine: set so that
// heats against the tank go either way, tests/derby-sim.mjs.)
const LOW = 0.3, LEG = 1, KICK = 1.5, heft = v => v.rig.tracks && v.rig.tracks.legs ? v.mass * KICK : v.mass;
const WHEEL_NEAR = 0.75;     // metres from a hub within which a crash reaches the wheel

// How far a crash of d (after armor) folds the metal in, m. The same for what is drawn (js/wreck.js) and for where the end of the body then is: DENT, m at most,
// and never back to the tires.
export const folds = d => Math.min(0.5, 0.022 * Math.pow(d, 0.95));
const DENT = 0.34;
// An animal: the share of a hit it feels, in the body, on the shins (which step over and give), and from a round, teeth or a blast; and how long a leg stays lame, s. (Mine: set by tests/derby-sim.mjs.)
const BODY = 0.34, SHINS = 0.2, WOUND = 0.45, LAME = 7, TOUGH = 0.55;      // (TOUGH: the share of that which a giant feels, but not of a tank shell)
const CLEAR = 1.4;           // seconds
const RIP_OPEN = 55;         // what a panel torn off takes from the side it covered: the next punch there goes deeper
const FLUNG = 2.2;           // seconds for which what a thrown rig does, and what is done to it, is the thrower's doing
const thrower = D => D && D.slung && D.v.time < D.flung ? D.slung : null;
const WORN = ["Engine dead", "Gearbox dead", "No wheels left", "Overheated"];      // what ends a rig, and not its driver's heat, if there is another to ride on with (`spare`)

export class Damage {
  constructor(rig, veh, gear) {
    this._of(rig, veh); this.taken = 0; this.given = 0; this.wrecks = 0; this.best = 0; this.log = []; this.safe = -1; this.spare = false; this.reset();
  }
  _of(rig, veh) {
    this.rig = rig; this.v = veh; this.armor = armorOf(rig, veh.gear && veh.gear.has); this.rotor = !!(rig.tracks && rig.tracks.rotor); this.shrug = rig.pod ? BIKE : this.rotor ? ROTOR : Math.max(0.55, 1 + SHRUG * this.armor); this.eng = engineAt(rig); this.tracks = !!(veh.tracks || rig.tracks); this.legs = !!(rig.tracks && rig.tracks.legs);
    this.armed = armsOf(rig).length > 0; this.tq0 = veh.tq; this.power0 = veh.power; this.brake0 = veh.brakeN; this.pop = rig.pod ? 0.6 : (veh.beadlocks ? 0.7 : 1) * (veh.runflat ? 0.6 : 1);      // how easily a tire is hurt
  }
  // The driver goes on in another rig, a whole one, and keeps what they have dealt out so far (the Tumbler's rides on with the Batpod).
  // Nothing hurts it until it is clear of the old one: `safe`, by the clock its hits are timed with.
  become(rig, veh, t = 0) { this.locks = null; this._of(rig, veh); this.spare = false; this.safe = t + CLEAR; this.reset(); }
  // The Coppersmith in its other form (js/coppersmith.js): the same damage, on other legs. A truck's rear wheels ride on the robot's shins: one of them gone is a leg out, and the
  // leg is as hurt as the wheel. The front wheels ride on its arms, and wait there as they were.
  reform(rig, veh) {
    const was = this.wheels.slice(), v = veh; if (this.locks && !this.tracks) this.locks = null; this._of(rig, v);
    if (rig.bot) { this.rest = was; this.wheels = [was[2], was[3], was[2], was[3]]; } else { const r = this.rest || [100, 100, 100, 100]; this.wheels = [r[0], r[1], Math.min(r[2], was[0], was[2]), Math.min(r[3], was[1], was[3])]; }
    if (this.tracks) { for (let i = 0; i < 2; i++) v.tracks.thrown[i] = this.wheels[i] <= 0; } else { for (let i = 0; i < 4; i++) { v.wheels[i].flat = this.wheels[i] <= 50; v.wheels[i].gone = this.wheels[i] <= 0; } if (this.lost) { this.locks = [v.rearLock, v.frontLock]; v.rearLock = true; } } this.shape(); this._apply();
  }
  // Like new: every number it starts with.
  reset() {
    this.side = { ...SIDE_HP }; this.engine = 100; this.gearbox = 100; this.rad = 100; this.arms = 100; this.steer = 0; this.heat = 0;
    this.wheels = [100, 100, 100, 100]; this.parts = Object.fromEntries(PARTS.map(p => [p.id, 100])); this.bias = 0; this.brake = 1;
    this.nextImpact = -Infinity; this.lives = (this.lives || 0) + 1; this.dent = { front: 0, rear: 0 }; this.shape(); this.lame = [0, 0, 0, 0];
    this.slung = null; this.flung = 0; this.dead = this.bail = ""; this.last = null; this.lastAt = -99; this.cut = 1; this.armsOut = false; const v = this.v, was = this.locks;
    v.tq = this.tq0; v.power = this.power0; v.brakeN = this.brake0; for (const w of v.wheels) w.flat = w.gone = false; if (v.tracks && v.tracks.thrown) v.tracks.thrown.fill(false); if (was) { v.rearLock = was[0]; v.frontLock = was[1]; this.locks = null; }
  }
  // 0 to 100: how close it still is to running as it did.
  get health() { return this.dead ? 0 : Math.max(1, Math.min(this.engine, 30 + 0.7 * this.gearbox)); }
  get flats() { let n = 0; for (const w of this.wheels) if (w <= 50) n++; return n; }
  get lost() { let n = 0; for (const w of this.wheels) if (w <= 0) n++; return n; }
  // An end that has been folded in (a line of the log, here or from another game): the body is that much shorter, in so far as the blow was as wide as the rig.
  fold(e) { if (e.kind !== "ram" && e.kind !== "wall" || e.side !== "front" && e.side !== "rear" || this.tracks || this.rig.pod || this.rig.slinger) return; this.dent[e.side] = Math.min(DENT, this.dent[e.side] + folds(e.d) * Math.min(1, (e.wide || 1) / this.rig.w) * 0.8); this.shape(); }
  shape() { const v = this.v, D = this.dent; if (!D || !D.front && !D.rear || this.tracks) { v.body = null; return; } const S = bodyOf(v), room = (len, axle) => Math.max(0, len - axle - v.r * 0.9); v.body = [S[0] - Math.min(D.front, room(S[0], v.a)), S[1] - Math.min(D.rear, room(S[1], v.b)), S[2]]; }
  // The things that no longer work, in a few words each, worst first.
  get faults() {
    const o = []; if (this.dead) return [this.dead];
    if (this.rig.slinger) return [Math.ceil(this.health) + " HP"];
    if (this.rig.beast) { if (this.lost1()) o.push("Limping"); if (this.engine < 30) o.push("Badly hurt"); else if (this.engine < 60) o.push("Hurt"); return o; }
    if (this.gearbox < 45) o.push("Gearbox slipping"); if (this.rad <= 0) o.push(this.heat > 0.7 ? "Overheating" : "Radiator leaking");
    if (Math.abs(this.bias) > 0.05) o.push("Steering bent"); if (this.engine < 45) o.push("Engine misfiring"); if (this.arms <= 0) o.push("Weapons out");
    if (this.lost) o.push(this.tracks ? this.rotor ? "Tail rotor hit" : this.legs ? "Leg out" : "Track thrown" : this.lost + (this.lost > 1 ? " wheels gone" : " wheel gone")); if (this.flats > this.lost) o.push(this.flats - this.lost + (this.flats - this.lost > 1 ? " flat tires" : " flat tire")); return o;
  }
  // Which side a push comes from, in the rig's own axes: f = the way the push goes.
  sideOf(f, at) {
    if (f[1] < -0.75) return "top"; const x = Math.abs(f[0]), z = Math.abs(f[2]);
    if (Math.max(x, z) < 0.2) return at[2] < 0 ? "front" : "rear"; return z >= x ? (f[2] > 0 ? "front" : "rear") : f[0] > 0 ? "left" : "right";
  }
  // Something lands on it. h: { dmg (before armor), at: [x, y, z] in the rig's axes from its centre, dir: the way it was going, same axes, kind, by: whose doing, tire }
  // Returns what got through the armor.
  take(h, t = 0) {
    const his = thrower(h.by) || ((h.kind === "ram" || h.kind === "wall") && thrower(this)); if (his && his !== h.by) h = { ...h, by: his };
    if (h.kind === "rip" && !this.rig.beast) return this.rip(h, t); if (h.kind === "toss") { this.slung = h.by; this.flung = this.v.time + FLUNG; }
    const v = this.v, shrug = h.pierce && this.shrug > 1 ? 1 + (this.shrug - 1) * h.pierce : this.shrug, d = h.dmg / shrug * (v.ram && (h.kind === "ram" || h.kind === "wall") && this.sideOf(h.dir, h.at) === "front" ? NOSE : 1) * (v.tool ? v.tool.guard(h.at, h.dir, h.kind, h.dmg / shrug) : 1) * (v.form && v.form.open || 1); if (!(d > 0) || this.bail || t < this.safe) return 0; const at = h.at, f = h.dir, crash = h.kind === "ram" || h.kind === "wall", side = this.sideOf(f, at);
    if (this.rig.slinger) {
      // One health pool in the existing network health slot. A bumper and
      // the subsequent wall bounce count as one hit, even from a heavy rig.
      if (this.dead || crash && t < this.nextImpact) return 0;
      const loss = Math.min(this.engine, crash ? Math.min(18, d * .075) : Math.min(22, d * .55));
      if (crash && loss >= 2) this.nextImpact = t + .65;
      this.engine -= loss;
      this.taken += loss;
      if (h.by && h.by !== this) {
        this.last = h.by; this.lastAt = t;
        h.by.given += loss; h.by.best = Math.max(h.by.best, loss);
      }
      if (v.tracks) v.tracks.hurt = Math.min(.36, loss * .03);
      if (this.engine <= 0) this.kill("Knocked out");
      return loss;
    }
    if (h.by && h.by !== this) { this.last = h.by; this.lastAt = t; }
    if (this.rig.beast) return this._flesh(h, d, side, crash);
    this.taken += d;
    // the side it lands on, and what gets past it: more and more as it is beaten flat
    const left = this.side[side], thin = 1 - Math.max(0, left) / SIDE_HP[side]; this.side[side] = Math.max(0, left - d);
    const deep = h.kind === "shell" || h.kind === "hydra", low = crash && this.legs && at[1] < 0 ? LOW : 1, past = low * d * (0.35 + 0.65 * (deep ? Math.max(0.6, thin) : thin)) * (crash ? 1 : deep ? 2 : 1.15);
    const here = this.rotor ? 0.6 : this.eng === "floor" ? 0.42 : side === this.eng ? 0.72 : side === "top" ? 0.4 : side === "left" || side === "right" ? 0.3 : 0.14;
    this.engine -= past * here;
    if (side !== "front") this.gearbox -= past * (side === "rear" ? 0.42 : 0.3);
    if (side === "front") { if (this.eng !== "floor" && !this.rotor && this.rad > 0) { this.rad -= past * (v.guarded ? 0.65 : 1.9); if (this.rad <= 0) this._fail("radiator"); } if (this.armed) this.arms -= past * (this.rotor ? 0.6 : 1.3); }
    if (this.arms <= 0 && !this.armsOut) { this.armsOut = true; this._fail("weapons"); }
    // the wheel it lands beside
    for (let i = 0; i < 4; i++) {
      const wh = v.wheels[i], dx = at[0] - wh.lx, dz = at[2] - wh.lz, r = Math.hypot(dx * 0.8, dz), reach = WHEEL_NEAR + v.r * 0.5; if (r > reach) continue;
      const near = crash ? this.legs ? LEG : 1 : at[1] < v.r * 1.6 - v.cgH ? 1 : 0.25, k = (1 - r / reach) * near;
      this.wheel(i, (h.tire != null ? h.tire / this.shrug : d * 2.3) * k * this.pop * (h.kind === "slash" && this.wheels[i] <= 50 ? RIM : 1), h);
      if (wh.front && crash && d > 5) this.bend(d * k, at[0] < 0 ? -1 : 1);
    }
    // the panels round it
    const L = v.L / 2, W = v.rig.w / 2;
    for (const p of PARTS) {
      const hp = this.parts[p.id]; if (hp <= 0 || this.rig.pod) continue;
      const dx = p.at[0] - at[0] / W, dz = p.at[2] - at[2] / L, r = Math.hypot(dx * 0.65, dz * 1.05); if (r > 0.95) continue;
      const now = this.parts[p.id] = Math.max(0, hp - d * PANEL / p.hold * (1 - r / 0.95) * (p.id === "hood" && !crash ? 0.8 : 1));
      if (now <= 0) this.log.push({ t: "part", id: p.id, s: 2, dir: f, hard: d }); else if (now < LOOSE && hp >= LOOSE) this.log.push({ t: "part", id: p.id, s: 1, dir: f, hard: d });
    }
    { const e = { t: "crush", at: at.slice(), dir: f.slice(), d, kind: h.kind, side, by: h.by && h.by !== this ? h.by : null }; if (crash) e.wide = h.wide || (Math.max(Math.abs(f[0]), Math.abs(f[2])) > 0.97 ? this.rig.w : 1); this.log.push(e); this.fold(e); }
    this._apply();
    if (this.engine <= 0) this.kill("Engine dead"); else if (this.gearbox <= 0) this.kill("Gearbox dead");
    if (h.by && h.by !== this) { h.by.given += d; h.by.best = Math.max(h.by.best, d); }
    return d;
  }
  // Somebody on the roof tears off what is nearest the way they look (h.at, from the middle out): a panel, or behind it a wheel, which takes two pulls.
  rip(h, t = 0) {
    if (this.rig.slinger || this.bail || this.dead || t < this.safe) return 0; const v = this.v, L = v.L / 2, W = v.rig.w / 2, l = Math.hypot(h.at[0], h.at[2]) || 1, x = h.at[0] / l, z = h.at[2] / l; let best = null, top = -9;
    const offer = (at, less, it) => { const k = (at[0] * x + at[1] * z) / (Math.hypot(at[0], at[1]) || 1) - less; if (k > top) { top = k; best = it; } };
    if (!this.rig.pod) for (const p of PARTS) if (this.parts[p.id] > 0) offer([p.at[0], p.at[2]], 0, p);
    for (let i = 0; i < 4; i++) if (this.wheels[i] > 0) offer([Math.sign(v.wheels[i].lx), Math.sign(v.wheels[i].lz)], 0.3, i);
    if (best == null) return 0; const out = [x, 0.4, z], d = WEAPONS.rip.dmg; if (h.by && h.by !== this) { this.last = h.by; this.lastAt = t; h.by.given += d; h.by.best = Math.max(h.by.best, d); } this.taken += d;
    if (typeof best === "number") this.wheel(best, this.tracks ? 34 : h.tire || WEAPONS.rip.tire, { dir: out });
    else { const side = Math.abs(best.at[0]) > 0.5 ? best.at[0] < 0 ? "left" : "right" : best.at[2] < 0 ? "front" : "rear"; this.parts[best.id] = 0; this.side[side] = Math.max(0, this.side[side] - RIP_OPEN); this.log.push({ t: "part", id: best.id, s: 2, dir: out, hard: 20 }, { t: "crush", at: [best.at[0] * W, 0, best.at[2] * L], dir: [-x, 0, -z], d: 2, kind: "rip", side, by: null }); }
    this._apply(); return d;
  }
  // An animal has no engine to lose and no panels: one measure of how much it can take (kept where the engine is, which the room already passes round), and legs that go lame for a while.
  _flesh(h, d, side, crash) {
    if (this.dead) return 0; const at = h.at, v = this.v, low = at[1] < -v.cgH * 0.35, loss = d * (crash ? low ? SHINS : BODY : WOUND) * (this.rig.huge && h.kind !== "shell" ? TOUGH : 1); this.taken += d; this.engine -= loss; this.side[side] = Math.max(0, this.side[side] - d * 0.8);
    if (low || h.kind === "mine" || h.kind === "rocket" || h.kind === "slash") { const L = v.tracks.feet; let k = 0, best = 9; L.forEach((f, i) => { const p = local(v, f.x, f.y, f.z), r = Math.hypot(p[0] - at[0], p[2] - at[2]); if (r < best) { best = r; k = i; } }); const was = this.wheels[k]; this.wheels[k] = Math.max(0, was - Math.min(45, (h.tire != null ? h.tire / this.shrug : d) * 0.9)); if (was > 0 && this.wheels[k] <= 0 && !this.lost1()) { v.tracks.thrown[k] = true; this.lame[k] = LAME; this.log.push({ t: "track", side: k }); } else if (this.wheels[k] <= 0 && !this.lame[k]) this.wheels[k] = 20; if (L.length < 4) this.wheels[k + 2] = this.wheels[k]; }
    this.log.push({ t: "crush", at: at.slice(), dir: h.dir.slice(), d, kind: h.kind, side, by: h.by && h.by !== this ? h.by : null }); if (this.engine <= 0) this.kill("Beaten"); this._apply(); if (h.by && h.by !== this) { h.by.given += d; h.by.best = Math.max(h.by.best, d); } return d;
  }
  lost1() { return this.lame.some(t => t > 0); }      // (one leg at a time)
  wheel(i, d, h) {
    const was = this.wheels[i]; if (was <= 0 || !(d > 0) || this.bail) return; const now = this.wheels[i] = Math.max(0, was - d), v = this.v;
    if (this.tracks) { if (now <= 0) { const k = i % 2; if (v.tracks && v.tracks.thrown) v.tracks.thrown[k] = true; this.wheels[k] = this.wheels[k + 2] = 0; this.log.push({ t: "track", side: k }); if (this.legs && this.lost > 3) this.kill("Legs gone"); } return; }
    if (was > 50 && now <= 50) { v.wheels[i].flat = true; this.log.push({ t: "tire", i }); }
    if (now <= 0) { v.wheels[i].gone = true; if (!this.locks) this.locks = [v.rearLock, v.frontLock]; v.rearLock = true;      // (a welded rear axle, as derby cars have: the wheels that are left still drive. Not the front one: locked, it hardly steers)
       this.log.push({ t: "wheel", i, dir: h && h.dir }); if (this.lost >= 3) this.kill("No wheels left"); }
  }
  // The steering takes it, on one side (-1 left, 1 right).
  bend(d, side) { this.steer += d; if (this.steer > 26 && !this.bias) { this.bias = side * PULL; this._fail("steering"); } }
  _fail(what) { this.log.push({ t: "fail", what }); }
  // credit: whoever hit it last wrecked it (not when it was counted out, or its driver left).
  // spare: there is something to ride on with, so the rig is finished but nobody is out: `bail` says why, until `become`.
  kill(why, credit = true) { if (this.dead || this.bail && WORN.includes(why)) return; if (this.spare && WORN.includes(why)) { this.spare = false; this.bail = why; this.engine = Math.max(1, this.engine); this.gearbox = Math.max(1, this.gearbox); return; } this.dead = why; if (credit && this.last) this.last.wrecks++; this.engine = Math.min(this.engine, 0); this.log.push({ t: "dead", why }); this._apply(); }
  // What is broken, in the numbers the physics drives by.
  _apply() {
    const v = this.v; if (this.dead) { v.tq = this.tq0 * 1e-4; v.power = this.power0 * 1e-4; return; }
    // a hurt engine and a slipping box both take pull; a rig that still runs can always crawl
    const k = clamp((0.5 + 0.5 * clamp(this.engine / 70, 0, 1)) * (this.gearbox < 45 ? 0.6 : 1) * (this.heat > 1 ? 0.7 : 1), 0.2, 1);
    v.tq = this.tq0 * k; v.power = this.power0 * k; v.brakeN = this.brake0 * (1 - 0.18 * this.lost); this.cut = k;
  }
  // Each step: a leaking radiator, an engine that is failing.
  step(dt, gas) {
    if (this.dead || this.bail) return;
    if (this.rig.beast) { this.lame.forEach((q, k) => { if (q > 0 && (this.lame[k] = q - dt) <= 0) { this.lame[k] = 0; this.wheels[k] = 60; const T = this.v.tracks; if (T.feet.length < 4) this.wheels[k + 2] = 60; T.thrown[k] = false; } }); return; }
    if (this.rad <= 0) { const was = this.heat; this.heat = Math.min(1.2, this.heat + dt * (0.008 + 0.022 * Math.abs(gas))); if (this.heat > 1) { this.engine -= dt * 1.1; if (was <= 1) this._fail("heat"); if (this.engine <= 0) { this.kill("Overheated"); } } this._apply(); }
  }
  // What the wreck does to the driver's hands: a bent axle pulls to one side and will not turn all the way.
  drive(inp) {
    if (this.rig.beast && !this.dead) return inp;
    if (this.dead) return { drive: 0, brake: 0.25, steer: inp.steer * 0.4, reverse: false, handbrake: false };
    if (!this.bias && !this.lost) return inp;
    const lim = this.bias ? 0.88 : 1, W = this.wheels; let pull = this.bias; if (!this.tracks) pull += (W[0] <= 0 ? -PULL : 0) + (W[1] <= 0 ? PULL : 0);
    return Object.assign({}, inp, { steer: clamp(inp.steer * lim + pull * Math.min(1, Math.abs(this.v.fwdSpeed) / 4), -1, 1) });
  }
}

// World directions and points in a rig's own axes.
export function local(v, x, y, z, out = []) { const m = v.m, a = x - v.p[0], b = y - v.p[1], c = z - v.p[2]; out[0] = m[0] * a + m[1] * b + m[2] * c; out[1] = m[3] * a + m[4] * b + m[5] * c; out[2] = m[6] * a + m[7] * b + m[8] * c; return out; }
export function turnIn(v, x, y, z, out = []) { const m = v.m; out[0] = m[0] * x + m[1] * y + m[2] * z; out[1] = m[3] * x + m[4] * y + m[5] * z; out[2] = m[6] * x + m[7] * y + m[8] * z; return out; }

// What a crash does to one side of it. vn: how hard they met, m/s; mine, other: the two masses; into: this rig's own share of the closing speed, 0 to 1.
export function crash(vn, mine, other, into) { const thrown = vn * (other === Infinity ? 1 : other / (mine + other)); return thrown < SOFT * 0.5 || vn < SOFT ? 0 : HURT * Math.pow(thrown * 2, HARD) * (CAUGHT + (BRACED - CAUGHT) * into); }

// A heat that drags on: after TIRED seconds bent metal gives way ever sooner, so two rigs too beaten to finish each other still do.
const TIRED = 120; export const tired = t => t < TIRED ? 1 : Math.min(6, 1 + (t - TIRED) / 40);
// Every pair of rigs that touch, once a step: contact.js moves them, this hurts them. cars: [{ veh, dmg }].
// A car that is `far` belongs to another player's game (js/derby-link.js), which works out what a hit does to it: here only
// the other of the two is moved and hurt, and `ram` is called so that game can be told.
// Rigs on the same side (`team` 1 or 2; 0, or none, is every rig for itself) shove each other but never hurt each other.
export const mates = (a, b) => !!(a && b && a !== b && a.team && a.team === b.team);
const FAR_PAIR = 0.6;      // seconds in which two reports of a touch, one from each game, are the same crash
const ECHO = 0.35;          // and in which the first of them has said all there is about who is thrown where
export const pairKey = (i, j) => Math.min(i, j) * 16 + Math.max(i, j);
// only(a, b): which pairs to look at, where something else sees to the rest (a demolition on the spot: js/brawl.js).
export function clash(cars, t, told, ram, only) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    let A = cars[i], B = cars[j]; if (A.far && B.far || A.gone || B.gone || only && !only(A, B)) continue; const apart = !!(A.far || B.far); if (A.far) [A, B] = [B, A]; const a = A.veh, b = B.veh;
    const va = [a.v[0], a.v[2]], vb = [b.v[0], b.v[2]], key = i * 16 + j, C = cars.last || (cars.last = new Map()), e = C.get(key), wy = a.w[1], vn = touch(a, b, apart); if (vn < SOFT) continue;
    if (apart && e && t - e.t < ECHO) { a.v[0] = va[0]; a.v[2] = va[1]; a.w[1] = wy; }      // (the other rig is still shown as it was before this very crash: it does not throw ours again)
    // each pair is one crash at a time: the grinding after it is not twenty more
    if (e && t - e.t < (apart ? FAR_PAIR : 0.25) && vn < e.vn * 1.3) continue; C.set(key, { t, vn });
    const nx = HIT.nx, nz = HIT.nz, ia = Math.max(0, -(va[0] * nx + va[1] * nz)), ib = Math.max(0, vb[0] * nx + vb[1] * nz), sum = ia + ib || 1, y = (Math.max(a.p[1] - a.cgH + 0.65, b.p[1] - b.cgH + 0.65));
    const hit = (X, Y, into, sx) => { const d = crash(vn, X.veh.mass, heft(Y.veh), into) * (cars.calm ? 1 : tired(t)) * (Y.veh.tool ? Y.veh.tool.hits : 1) * (Y.veh.ram && local(Y.veh, HIT.px, y, HIT.pz)[2] < -Y.veh.a * 0.9 ? RAMS : 1) * (Y.wild ? WILD.bite : 1); if (!d || !X.dmg) return 0; if (X.far) return d / X.dmg.shrug; return X.dmg.take({ dmg: d, kind: "ram", wide: HIT.wide, by: Y.dmg, at: local(X.veh, HIT.px, y, HIT.pz), dir: turnIn(X.veh, nx * sx, 0, nz * sx) }, t); };
    const pals = mates(A, B), da = pals ? 0 : hit(A, B, ia / sum, 1), db = pals ? 0 : hit(B, A, ib / sum, -1); if (apart && ram) ram(A, B, { vn, wide: HIT.wide, into: ib / sum, at: local(b, HIT.px, y, HIT.pz), dir: turnIn(b, -nx, 0, -nz) }); if (told && (da || db || pals)) told({ a: A, b: B, vn, da, db, pals, x: HIT.px, y, z: HIT.pz, nx, nz });
  }
}

// Another player's game says its rig met one of ours: hit = { vn, into: ours, at, dir: in our rig's axes }. If our own game has
// already seen that touch it was dealt with then; if not (each sees the other a moment late), ours is thrown and hurt now, and if ours
// saw much less of it (only the glancing start), by the rest.
export function rammed(cars, mine, other, hit, t) {
  const C = cars.last || (cars.last = new Map()), key = pairKey(cars.indexOf(mine), cars.indexOf(other)), e = C.get(key), had = e && t - e.t < FAR_PAIR ? e.vn : 0; if (hit.vn < had * 1.6) return 0;
  C.set(key, { t, vn: hit.vn }); const v = mine.veh, m = v.m, M = other.veh.mass, k = (hit.vn - had) * 1.08 * M / (v.mass + M), d = hit.dir, x = m[0] * d[0] + m[3] * d[1] + m[6] * d[2], z = m[2] * d[0] + m[5] * d[1] + m[8] * d[2];
  v.v[0] += x * k; v.v[2] += z * k; const rx = m[0] * hit.at[0] + m[6] * hit.at[2], rz = m[2] * hit.at[0] + m[8] * hit.at[2]; v.w[1] += Math.max(-2, Math.min(2, (rz * x - rx * z) * 0.6 * k * v.mass / v.Iy));
  if (mates(mine, other)) return 0; const H = heft(other.veh), dmg = (crash(hit.vn, v.mass, H, hit.into) - crash(had, v.mass, H, hit.into)) * (cars.calm ? 1 : tired(t)) * (other.veh.tool ? other.veh.tool.hits : 1) * (other.wild ? WILD.bite : 1); return dmg ? mine.dmg.take({ dmg, kind: "ram", wide: hit.wide, by: other.dmg, at: hit.at, dir: d }, t) : 0;
}

// The pit: a rounded floor with a concrete wall round it that nobody gets over.
export class Pit {
  constructor(a, b, r, y) { this.a = a; this.b = b; this.r = r; this.y0 = y; }
  out(x, z) { const qx = Math.abs(x) - (this.a - this.r), qz = Math.abs(z) - (this.b - this.r); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - this.r; }
  add(x, z) { return this.yard ? this.yard.add(x, z) : 0; }
  surf(x, z) { return this.yard ? this.yard.surf(x, z) : -1; }
  spot(k, n) { return grid(this, k, n); }
}
const WALL_BOUNCE = 0.18, WALL_RUB = 0.3, WALL_HURT = 0.6;
// One rig against the wall: its four corners. Returns how hard it met it, m/s.
export function wall(pit, car, t, told) {
  const v = car.veh, m = v.m, hl = v.L / 2, hw = v.halfTrack + 0.14; if (pit.out(v.p[0], v.p[2]) < -(hl + hw)) return 0;
  let pen = 0, rx = 0, rz = 0; const Y = pit.yard && pit.yard.gaps && !rotors(v) ? pit.yard : null;      // (an arena with open edges: nothing stops anybody there)
  for (let k = 0; k < 4; k++) { const f = k < 2 ? hl : -hl, r = k % 2 ? hw : -hw, ox = -m[6] * f + m[0] * r, oz = -m[8] * f + m[2] * r, d = pit.out(v.p[0] + ox, v.p[2] + oz); if (Y && d > 0 && (d > 1.6 || Y.gap(v.p[0] + ox, v.p[2] + oz))) continue; if (d > pen) { pen = d; rx = ox; rz = oz; } }
  if (!pen) return 0;
  const x = v.p[0] + rx, z = v.p[2] + rz, e = 0.05; let nx = pit.out(x - e, z) - pit.out(x + e, z), nz = pit.out(x, z - e) - pit.out(x, z + e); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  v.p[0] += nx * pen; v.p[2] += nz * pen; const vn = v.bump(rx * 0.7, rz * 0.7, nx, nz, WALL_BOUNCE, WALL_RUB); if (vn < 2.5 || t - (car.wallT ?? -9) < 0.3) return vn; car.wallT = t;
  const d = rotors(v) && v.tracks.clear > 1.5 ? 0 : crash(vn, v.mass, Infinity, 0.5) * WALL_HURT; if (d && car.dmg) { const y = v.p[1] - v.cgH + 0.65, got = car.dmg.take({ dmg: d, kind: "wall", at: local(v, x, y, z), dir: turnIn(v, nx, 0, nz) }, t); if (told && got) told({ a: car, vn, da: got, x, y, z, nx, nz, wall: true }); }
  return vn;
}

// The first rig a line meets. Rigs are boxes: as long and as wide as the body, up to the roof. Returns { car, t, at } or null.
export function ray(cars, not, o, d, far = 70) {
  let best = null;
  for (const c of cars) {
    if (c.veh === not) continue; const v = c.veh, p = local(v, o[0], o[1], o[2]), q = turnIn(v, d[0], d[1], d[2]), lo = [-v.rig.w / 2, -v.cgH + 0.15, -v.L / 2], hi = [v.rig.w / 2, v.rig.roof - v.cgH, v.L / 2];
    let a = 0, b = far, ok = true;
    for (let k = 0; k < 3 && ok; k++) { if (Math.abs(q[k]) < 1e-6) { ok = p[k] > lo[k] && p[k] < hi[k]; continue; } let u = (lo[k] - p[k]) / q[k], w = (hi[k] - p[k]) / q[k]; if (u > w) [u, w] = [w, u]; a = Math.max(a, u); b = Math.min(b, w); ok = a <= b; }
    if (ok && a > 0 && (!best || a < best.t)) best = { car: c, t: a, at: [p[0] + q[0] * a, p[1] + q[1] * a, p[2] + q[2] * a], dir: q };
  }
  return best;
}
// A blast at a point: every rig in reach is told of it, less the farther off. js/gadgets.js has already shoved them.
export function blasted(cars, kind, by, x, y, z, hit) {
  const W = WEAPONS[kind];
  for (const c of cars) { if (c.gone) continue; const v = c.veh, dx = v.p[0] - x, dz = v.p[2] - z, high = rotors(v) ? Math.max(0, v.p[1] - v.cgH - y, y - v.p[1] - v.rig.roof + v.cgH) : 0, off = Math.hypot(Math.max(0, Math.hypot(dx, dz) - v.L * 0.35), high); if (off > W.reach) continue; const l = Math.hypot(dx, dz) || 1, near = off < 0.9, at = local(v, x, y, z); at[0] = clamp(at[0], -v.rig.w / 2, v.rig.w / 2); at[2] = clamp(at[2], -v.L / 2, v.L / 2); hit({ kind, by, veh: v, power: (near ? 1 : 0.62 * (1 - off / W.reach)) * (v === by ? 0.5 : 1), at, dir: [dx / l, 0.1, dz / l] }); }
}
// The cutters in the wheel hubs (the DB5's) against a rig beside them, `dt` seconds of it: each cuts the tire it is next to, or else the metal. Returns where they met.
export function slashed(by, veh, dt, hit) {
  const C = cuts(by, veh); for (const c of C) hit({ kind: "slash", by, veh, power: dt, at: c.at, dir: [by.m[0] * c.s, 0, by.m[2] * c.s] }); return C;
}
// A weapon has met a rig. s is what js/cannon.js and js/gadgets.js report: { kind, by: vehicle, veh: vehicle, power: 0 to 1, at, dir (world) }.
export function strike(cars, s, t) {
  const c = cars.find(q => q.veh === s.veh), w = WEAPONS[s.kind]; if (!c || !w || !c.dmg || c.far) return 0; const by = cars.find(q => q.veh === s.by), k = (s.power == null ? 1 : s.power) * (by && by.wild ? WILD.bite : 1); if (mates(by, c)) return 0;
  const dir = s.dir ? turnIn(c.veh, s.dir[0], s.dir[1], s.dir[2]) : [-Math.sign(s.at[0]), 0, 0];
  return c.dmg.take({ dmg: w.dmg * k, tire: w.tire * k, kind: s.kind, by: by && by.dmg, at: s.at, dir, pierce: w.pierce }, t);
}

// ---------------------------------------------------------------- the computer in a derby
// What differs is the driver, not the rig. gas: the most throttle · aim: how far off (rad) it points · think: seconds between changes of
// mind · pack: how many may be after the player at once · top: the speed it charges at, m/s · shoot: how often it uses a weapon it has, 0 to
// 1 · wait: seconds before it wakes up at the start · shake: seconds before it notices somebody on its roof and tries to throw them off · saw: seconds it holds each lock while it does
// The mistakes of an ordinary driver: see: how old what it acts on is, s · lead: how much of the other rig's own speed it allows for ·
// weak: how often it goes for the engine end and not just the middle · tail: how beaten its nose must be before it turns round and uses its
// tail (0: it never thinks of it) · nerve: how often it lifts off just before the hit · daze: seconds it sits there after one · man: how
// much it would rather have the player than another rig · soft: how much of its charge it puts into the player · walls: how far ahead it sees the wall coming, s · miss: how far off its aimed guns are, metres
export const DERBY_LEVELS = {
  easy: { id: "easy", name: "Easy", gas: 0.85, aim: 0.26, think: 3.2, pack: 1, top: 13, shoot: 0.25, wait: 1.4, see: 0.45, lead: 0, weak: 0, tail: 0, nerve: 0.3, daze: 1.2, man: -3, soft: 0.5, walls: 0.35, miss: 2.6, shake: 2.5, saw: 1.1 },
  medium: { id: "medium", name: "Medium", gas: 0.85, aim: 0.14, think: 1.8, pack: 1, top: 12, shoot: 0.5, wait: 0.6, see: 0.28, lead: 0.5, weak: 0.4, tail: 0.2, nerve: 0.15, daze: 0.7, man: -0.9, soft: 0.9, walls: 0.6, miss: 1.3, shake: 1.2, saw: 0.75 },
  hard: { id: "hard", name: "Hard", gas: 1, aim: 0.04, think: 0.8, pack: 3, top: 16, shoot: 1, wait: 0, see: 0.08, lead: 1, weak: 1, tail: 0.45, nerve: 0, daze: 0, man: 0.6, soft: 1, walls: 0.75, miss: 0.2, shake: 0.4, saw: 0.5 }
};
export class DerbyDriver {
  constructor(level, seed = 1) { this.L = DERBY_LEVELS[level] || DERBY_LEVELS.medium; this.seed = seed * 7919 % 2147483647 || 1; this.t = 0; this.next = 0; this.goal = null; this.back = 0; this.stuck = 0; this.err = 0; this.cool = this.L.wait + this.r() * 0.6; this.trig = 2 + this.r() * 4; this.spot = null; this.sinceHit = 0; }
  r() { return (this.seed = this.seed * 16807 % 2147483647) / 2147483647; }
  // It has just hit something, or been hit: pull out for another run.
  bumped(vn) { if (vn > 2) { this.sinceHit = 0; if (this.L.daze && !(this.dazed > 0) && this.back <= 0) this.dazed = this.L.daze * (0.4 + this.r()); } if (vn > 2.5 && this.back <= 0 && this.r() < 0.75) this.away(0.8 + this.r() * 1.1); }
  away(s, swing = false) { this.back = s; this.swing = swing; }
  _pick(me, all) {
    let best = null, top = -1e9; const hunters = all.filter(c => c !== me && !c.dmg.dead && c.drv && c.drv.goal && (c.drv.goal.you || c.drv.goal.man) && !mates(me, c.drv.goal)).length, men = Math.max(1, all.filter(c => c.man && !c.dmg.dead && !mates(me, c)).length);
    for (const c of all) {
      if (c === me || c.gone || c.dmg.dead || mates(me, c)) continue; const d = Math.hypot(c.veh.p[0] - me.veh.p[0], c.veh.p[2] - me.veh.p[2]);
      let k = -d * 0.05 + this.r() * 1.2 + (100 - c.dmg.health) * 0.008 + (me.dmg.last === c.dmg ? 0.7 : 0) + (this.goal === c ? 0.5 : 0) - c.dmg.armor * 1.6; if (rotors(c.veh)) { const T = c.veh.tracks; k += T.low ? 1.5 : me.arms && me.arms.length && !me.dmg.armsOut ? 0 : -5; }      // (a helicopter: out of reach of a bumper until it has to come down)
      if (c.wild) k -= me.dmg.last === c.dmg ? 2 : 6; if (me.wild) { if (k > top) { top = k; best = c; } continue; }      // (nobody goes looking for what came out of the gate, and it takes whoever is nearest)
      if (c.you || c.man) k += this.L.man; if ((c.you || c.man) && this.goal !== c && hunters >= this.L.pack * men) k -= 3;
      if (k > top) { top = k; best = c; }
    }
    this.goal = best;
  }
  input(dt, me, all, pit) {
    const v = me.veh, L = this.L, D = me.dmg, mx = pit.cx || 0, mz = pit.cz || 0, shun = (x, z) => pit.yard.id === "quarry" && v.rig.swims ? -99 : pit.yard.shun(x, z); this.t += dt; this.sinceHit += dt; const rest = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false };
    if (D.dead) return rest; if (me.coming) return { drive: 1, brake: 0, steer: clamp(wrap(Math.atan2(-v.p[0], v.p[2]) - v.heading()) * 2, -1, 1), reverse: false, handbrake: false }; if ((this.cool -= dt) > 0) return rest;
    if (this.t > this.next || !this.goal || this.goal.gone || this.goal.dmg.dead) { this._pick(me, all); this.next = this.t + L.think * (0.7 + this.r() * 0.6); this.err = (this.r() - 0.5) * 2 * L.aim; this.weak = this.r() < L.weak; this.shy = this.r() < L.nerve * (this.goal && (this.goal.you || this.goal.man) ? 2 : 1); this.off = [(this.r() - 0.5) * 2 * L.miss, (this.r() - 0.5) * 2 * L.miss]; }
    const on = this._rider(me, all); this.rode = on ? (this.rode || 0) + dt : 0; if (this.rode > L.shake && !(pit.yard && !rotors(v) && shun(v.p[0] + v.v[0] * 0.9, v.p[2] + v.v[2] * 0.9) > -2)) return this._shake(dt, me);      // (not into the lava with him)
    let g = this.goal; const J = me.job ? me.job() : null; if (J && J.car && J.car !== g && !J.car.dmg.dead) g = this.goal = J.car;      // (a way to win that is not wrecking everybody: js/derby-games.js says what there is to do)
    const P = J && !J.car ? J : null; if (!g) { if (!P) return rest; g = this.goal = all.find(c => c !== me && !c.gone) || me; }
    if (rotors(v)) return this._fly(dt, me, g, all, pit); if (v.rig.bot) return this._spar(dt, me, g, all, P, pit);
    const hd = v.heading(), fx = Math.sin(hd), fz = -Math.cos(hd), sp = v.fwdSpeed, T = P ? { v: [0, 0, 0], L: 0, heading: () => 0 } : g.veh, fog = smokeAt(v.world, v.p[0], v.p[1], v.p[2], v); this.blind = !P && hidden(v.world, v.p[0], v.p[2], T.p[0], T.p[2], v); const S = P ? [P.x, P.z] : this._saw(g), dx0 = S[0] - v.p[0], dz0 = S[1] - v.p[2], dist = Math.hypot(dx0, dz0);
    // where it will be by the time I get there; the wheels it drives on are worth more than its middle
    const lead = (this.blind ? 0 : L.lead) * clamp(dist / Math.max(6, Math.abs(sp) + 4), 0, 1.4), tf = T.heading(), bias = !this.weak ? 0 : g.dmg.eng === "rear" ? -0.3 : 0.3; let tx = S[0] + T.v[0] * lead + Math.sin(tf) * T.L * bias, tz = S[1] + T.v[2] * lead - Math.cos(tf) * T.L * bias;
    if (v.rig.pod && dist < 11 && this.back <= 0) { const s = this.wing || (this.wing = this.r() < 0.5 ? -1 : 1); tx -= dz0 / (dist || 1) * s * 9; tz += dx0 / (dist || 1) * s * 9; } else this.wing = 0;      // on the Batpod: shoot on the way in, and past them, not into them
    // round what stands in the way
    const turn = pit.yard && this.back <= 0 ? pit.yard.round(v.p[0], v.p[2], tx, tz, Math.max(v.rig.w / 2, v.halfTrack), pit) : null; if (turn) { tx = turn[0]; tz = turn[1]; }
    const Y = pit.yard, bad = (x, z) => Y ? Math.max(pit.out(x, z), shun(x, z)) : pit.out(x, z);      // (what it will not drive into: the wall, and holes, lava, edges, deep water)
    for (let i = 0; i < 8 && bad(tx, tz) > -1.5; i++) { tx = mx + (tx - mx) * 0.94; tz = mz + (tz - mz) * 0.94; }
    // a rig whose nose is beaten in turns round and uses its tail (not where no wall would stop it: it cannot turn at that speed)
    const nose = D.eng === "rear" ? 1 : clamp(D.side.front / 100, 0, 1), tail = clamp(D.side.rear / 115, 0, 1), rear = !pit.open && !P && !turn && D.eng !== "rear" && nose < L.tail && tail > nose + 0.2 && D.lost < 2;
    const bear = Math.atan2(tx - v.p[0], -(tz - v.p[2])), errF = wrap(bear - hd + this.err), errR = wrap(bear - hd - Math.PI + this.err);
    // closer to its side than it can turn: going on would only circle it
    const ex = turn ? tx - v.p[0] : dx0, ez = turn ? tz - v.p[2] : dz0, side = Math.abs(ex * -fz + ez * fx), along = ex * fx + ez * fz, R = (v.tracks ? 0.1 : v.wb * 2.3) * (D.bias || D.lost ? 1.35 : 1), circling = Math.hypot(side - R, along) < R - 1.2;
    this.stuck = Math.abs(sp) < 0.7 ? this.stuck + dt : 0;
    // locked against somebody, both pushing: let go and take another run at it
    this.lean = this.back <= 0 && !P && dist < 6.5 && this.sinceHit > 1.5 ? (this.lean || 0) + dt : 0; if (this.lean > 2.2) { this.lean = 0; this.away(1.2 + this.r() * 1.4); }
    let drive, steer, brake = 0, reverse = false;
    if (this.dazed > 0 && this.back <= 0) { this.dazed -= dt; drive = 0.3 * L.gas; steer = this.err > 0 ? 0.4 : -0.4; }      // still working out what happened
    else if (this.back > 0) {      // pulling out: away from what was hit, turning toward the open floor
      this.back -= dt; const ahead = !rear, c = Math.atan2(mx - v.p[0], v.p[2] - mz), e = wrap((dist > 12 || this.swing ? bear : c) - hd - (ahead ? 0 : Math.PI));
      reverse = ahead; steer = ahead ? -clamp(e * 1.6, -1, 1) : clamp(e * 1.6, -1, 1); drive = ahead ? -Math.min(0.8, L.gas) : Math.min(0.8, L.gas);
      const look = 4 + Math.abs(sp) * 0.6, s = ahead ? -1 : 1; if (bad(v.p[0] + fx * s * look, v.p[2] + fz * s * look) > -0.5 && Math.abs(sp) > 1) this.back = 0;
      if (this.stuck > 1.1) { this.back = 0; this.stuck = 0; }
    } else if (rear) {
      steer = clamp(-errR * 2.2, -1, 1); reverse = true; drive = -L.gas * (Math.abs(errR) > 0.9 ? 0.6 : 1);
      if (circling && Math.abs(errR) > 0.7 && this.stuck < 0.3) this.away(1 + this.r() * 0.7, true); else if (Math.abs(errR) > 1.9 && dist < 12) { reverse = false; steer = clamp(wrap(bear + Math.PI - hd) * 1.8, -1, 1); drive = L.gas * 0.7; }
      if (this.stuck > 1.3) { this.stuck = 0; reverse = false; this.away(0.9 + this.r()); }
    } else {
      steer = clamp(errF * 2.4, -1, 1); const want = fog > 0.5 ? 4.5 : Math.abs(errF) > 1.1 ? 5 : Math.abs(errF) > 0.5 ? 7.5 : P && P.slow && dist < P.r ? 2 : P ? L.top : turn ? Math.min(L.top, 9) : L.top * (g.you || g.man ? L.soft : 1); drive = clamp((want - sp) * 0.5, 0, 1) * L.gas; if (sp > want + 2) brake = 0.4; if (this.shy && !P && dist < 9 && sp > 5) { drive = 0; brake = Math.max(brake, 0.3); }      // loses its nerve just before the hit
      if (!(P && P.slow && dist < P.r) && (circling && Math.abs(errF) > 0.7 && this.stuck < 0.3 || Math.abs(errF) > 1.9 && dist < 13 && sp < 3)) this.away(1 + this.r() * 0.8, true);      // it is behind me and close: back up and swing the nose round
      const look = 3 + Math.max(0, sp) * L.walls * (Y && Y.id === "lake" ? 1.8 : 1), ax = v.p[0] + fx * look, az = v.p[2] + fz * look, off = Y ? shun(ax, az) : -99;
      if (off > -1) { const s = shun(ax - fz * 2, az + fx * 2) > shun(ax + fz * 2, az - fx * 2) ? 1 : -1; steer = -s; if (sp > 3.5) { drive = 0; brake = 0.9; } }      // (a hole, lava, an edge or deep water ahead: off the gas, and to the better side of it)
      else if (pit.out(ax, az) > -1 && dist > look) { const c = wrap(Math.atan2(mx - v.p[0], v.p[2] - mz) - hd); steer = clamp(c * 2, -1, 1); if (sp > 6) { drive = 0; brake = 0.5; } }
      if (Y && shun(v.p[0], v.p[2]) > -0.9) { const c = wrap((Y.id === "quarry" ? Math.atan2(0, v.p[2]) : Math.atan2(mx - v.p[0], v.p[2] - mz)) - hd), b = Math.abs(c) > 1.7; reverse = b; steer = clamp((b ? -wrap(c - Math.PI) : c) * 2, -1, 1); drive = b ? -1 : 1; brake = 0; }      // (in it already: out by the shortest way)
      if (this.stuck > 0.9) { this.stuck = 0; this.away(0.9 + this.r() * 0.9); }
    }
    return { drive, brake, steer, reverse, handbrake: false };
  }
  // Is somebody standing on its roof (Kestrel), and how it throws them off: flat out, full lock one way and then the other, with a stab of the brakes.
  _rider(me, all) { const v = me.veh; return all.some(c => { if (c === me || c.gone || !c.veh || !c.veh.rig.slinger || c.dmg.dead || mates(me, c)) return false; const S = c.veh.tracks; return S.ride === v || S.onRoof && Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]) < 1.2; }); }
  _shake(dt, me) {
    const v = me.veh; if ((this.swayT = (this.swayT || 0) - dt) <= 0) { this.sway = this.sway > 0 ? -1 : 1; this.swayT = this.L.saw * (0.8 + this.r() * 0.4); this.stab = this.r() < 0.3 ? 0.25 : 0; } this.stab -= dt; const s = this.sway;
    if (rotors(v)) { const hd = v.heading(); return { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, fly: { x: Math.cos(hd) * s, z: Math.sin(hd) * s, up: 0, face: hd + s } }; }
    const jam = Math.abs(v.fwdSpeed) < 1 ? this.jam = (this.jam || 0) + dt : this.jam = Math.max(0, (this.jam || 0) - dt * 0.3), back = jam > 0.5; if (jam > 1.5) this.jam = 0;
    if (this.stab > 0 && Math.abs(v.fwdSpeed) > 3) return { drive: 0, brake: 1, steer: s, reverse: false, handbrake: false }; return { drive: back ? -1 : 1, brake: 0, steer: s, reverse: back, handbrake: false };
  }
  // A bulldozer's blade and an excavator's bucket, once a step: the blade is carried where it stops a shell and still meets a body, the bucket takes hold of whoever
  // is in reach and throws them, or comes down on what is too heavy to lift.
  work(dt, me, all) {
    const T = me.veh.tool; if (!T) return;
    if (T.kind === "beast") { T.out = !!me.dmg.dead; if ((this.dip = (this.dip || 0) - dt) > 0 || me.dmg.dead) return; const near = all.filter(c => c !== me && !c.gone && !c.dmg.dead && !mates(me, c)).map(c => c.veh); this.dip = 0.12; if (this.r() > 0.25 + 0.75 * this.L.shoot) { this.dip = 0.5; return; } if (T.think(near, this.goal && !this.goal.dmg.dead ? this.goal.veh : null, this.L.shoot, () => this.r())) this.dip = (1 - this.L.shoot) * 2.2 + this.r() * 0.4; return; }
    if (T.kind === "blade") { T.want = T.up * 0.5; return; } if (me.dmg.dead) { T.drop(); return; } if (T.fists) return this._box(dt, T);
    let g = null, top = 10.6; for (const c of all) { if (c === me || c.gone || c.dmg.dead || mates(me, c)) continue; const d = Math.hypot(c.veh.p[0] - me.veh.p[0], c.veh.p[2] - me.veh.p[2]) - (c === this.goal ? 1.5 : 0); if (d < top) { top = d; g = c; } }
    if (T.mode === "hold") { const o = all.find(c => c !== me && !c.gone && !c.dmg.dead && c.veh !== T.prey && Math.hypot(c.veh.p[0] - me.veh.p[0], c.veh.p[2] - me.veh.p[2]) > 9); T.aim = o ? [...o.veh.p, null] : null; if (T.t > 1.4 + 1.2 * (1 - this.L.shoot)) T.scoop(); return; }
    const a = g || this.goal; T.aim = a ? [a.veh.p[0], a.veh.p[1], a.veh.p[2], a.veh] : null; if ((this.dip = (this.dip || 0) - dt) > 0 || !g || T.busy) return; this.dip = 0.3; if (this.r() > this.L.shoot) return;
    if (g.veh.mass < LIFTS && this.r() < 0.6) T.scoop(); else T.smash(); this.dip = 1.2 + (1 - this.L.shoot) * 3 + this.r() * 1.2;
  }
  // The Coppersmith: which of his weapons, and what to do with it (js/coppersmith-combat.js). From far off the cannon, a wave of the energy sword, or the hooks for somebody
  // light enough to be pulled in; up close the heavy blades for a heavy rig, wide sweeps for a crowd, the quick ones and his bare hands for the rest. An easy one changes seldom,
  // has no eye for a charge and hardly ever guards; a hard one does all of it.
  _box(dt, T) {
    const v = T.v, L = this.L, g = this.goal && !this.goal.dmg.dead && !this.goal.gone ? this.goal.veh : null; if (T.key.a && (this.hold = (this.hold || 0) - dt) <= 0) T.lift("a"); T.lift("b");
    if (T.mode === "hold") { T.key.g = false; if (T.t > 0.9 + 1.4 * (1 - L.shoot)) T.scoop(); return; } this.armT = (this.armT || 0) - dt; this.up = (this.up || 0) - dt; T.key.g = this.up > 0; if ((this.dip = (this.dip || 0) - dt) > 0) return;
    if (!g || v.form && v.form.k !== v.form.to) { this.dip = 0.3; return; } const q = T._gap(g), heavy = g.mass > 9000, near = T._pick(T.weapon === "hooks" ? 4 : T.reach + 0.9, 1.5), dx = v.p[0] - g.p[0], dz = v.p[2] - g.p[2], l = Math.hypot(dx, dz) || 1, comes = (g.v[0] * dx + g.v[2] * dz) / l, aimed = g.gun && !(g.gun.load > 0.4) && -(g.m[6] * dx + g.m[8] * dz) / l > 0.9;
    if (T.mode === "rest" && !(this.up > 0) && T.canGuard && !(T.over > 0) && (comes > 6 && q.d < 11 || aimed && q.d < 30 && q.d > 7 || this.sinceHit < 0.5) && this.r() < 0.05 + 0.3 * L.shoot * L.shoot) { this.up = 0.8 + this.r() * 0.8; this.dip = 0.35; return; }
    if (this.armT <= 0 && T.mode === "rest") { const w = this._arms(T, g, q.d, heavy, T.crowd); this.armT = w !== T.weapon ? 3 + (1 - L.shoot) * 8 + this.r() * 3 : 0.8; if (w !== T.weapon) { T.pick(w); this.dip = 0.4; return; } }
    if (T.weapon === "hooks" && T.mode === "hook") { this.dip = 0.1; if (T.line && T.line.st === "on" && T.line.t > 0.5 && g.mass > 4000 && this.r() < 0.06) T.press("b"); return; }
    if (T.weapon === "hooks" && T.mode === "rest" && q.d > 5 && q.d < 20 && Math.abs(q.a - T._way()) < 0.35) { T.press("a"); this.hold = 0; this.armT = 1.5; this.dip = 0.6; return; }
    if (T.weapon === "energy" && q.d > 6 && q.d < 24 && !(T.cool.wave > 0) && T.mode === "rest" && Math.abs(q.a - T._way()) < 0.25) { T.press("b"); this.dip = 0.8 + (1 - L.shoot) * 2; return; }
    if (!near) { this.dip = 0.12; return; } if (T.mode === "swing") { T.press("a"); this.hold = 0.05; this.dip = 0.18 + (1 - L.shoot) * 0.25; if (this.r() < 0.12 + (1 - L.shoot) * 0.3) this.dip = 0.8; return; } if (T.busy) { this.dip = 0.1; return; }
    const o = near.o, can = T.within && T.within.o.mass < 20000, mad = this.r(); if (can && (T.weapon === "fists" || T.weapon === "hooks" || T.weapon === "shield") && mad < 0.4) T.scoop(); else if (T.weapon === "cannon") T.punch(); else if (T.weapon === "blades" && T.crowd > 2 && mad < 0.6) T.press("b"); else if (T.weapon === "axe" && o.mass > 9000 && mad < 0.35) T.press("b"); else { T.press("a"); this.hold = (T.weapon === "broad" || T.weapon === "energy") && Math.hypot(o.v[0], o.v[2]) < 3 && mad < 0.35 * L.shoot ? 0.7 + this.r() * 1.3 : 0.05; }
    this.dip = 0.2 + (1 - L.shoot) * 1.6 + this.r() * 0.35;
  }
  // The weapon for what there is in front of him. d: how far, heavy: a big one, n: how many are round him.
  _arms(T, g, d, heavy, n) {
    const one = (...w) => w[Math.floor(this.r() * w.length) % w.length], gun = T.v.gun && !(T.v.gun.load > 0.5); if (this.r() > 0.25 + 0.75 * this.L.shoot) return T.weapon;
    if (d > 14) return gun ? "cannon" : T.weapon === "cannon" ? one("energy", "blades", "broad", "axe") : T.weapon; if (d > 7) return !heavy && !(T.cool.hooks > 0) && this.r() < 0.4 ? "hooks" : T.cool.wave > 0 || this.r() < 0.5 ? T.weapon === "cannon" ? one("blades", "broad", "axe", "fists") : T.weapon : "energy";
    if (n > 2) return one("axe", "broad", "blades"); if (heavy) return one("axe", "broad", "energy"); return T.weapon === "cannon" || T.weapon === "hooks" || this.r() < 0.35 ? one("blades", "fists", "axe", "shield", "broad") : T.weapon;
  }
  // On two feet: up to whoever it is after, no closer than an arm, facing them; a little to one side and the other so that it is not an easy thing to drive at.
  // P: somewhere to go instead of somebody (js/derby-games.js). Round what stands in the way, and no step into a hole, lava, deep water or over an edge.
  _spar(dt, me, g, all, P, pit) {
    const v = me.veh, T = g.veh, L = this.L; this.blind = !P && hidden(v.world, v.p[0], v.p[2], T.p[0], T.p[2], v); const S = P ? [P.x, P.z] : this._saw(g), lead = P ? 0 : L.lead * 0.5, Y = pit.yard, tx = S[0] + T.v[0] * lead, tz = S[1] + T.v[2] * lead, turn = Y ? Y.round(v.p[0], v.p[2], tx, tz, v.rig.w / 2, pit) : null, dx = (turn ? turn[0] : tx) - v.p[0], dz = (turn ? turn[1] : tz) - v.p[2], d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, hold = v.tool && v.tool.mode === "hold";
    if (this.t > (this.turnAt || 0)) { this.round = this.r() < 0.5 ? -1 : 1; this.turnAt = this.t + 1.5 + this.r() * 2.5; } const f = turn ? 1 : P ? clamp(d * 0.45, 0, 1) : clamp((d - (hold ? 9 : v.tool && v.tool.arsenal && v.tool.weapon !== "hooks" ? clamp(v.tool.reach * 0.7 + 0.8, 3.3, 5) : 3.3)) * 0.45, -0.5, 1), s = d < 9 && !P && !turn ? this.round * 0.35 : 0, k = Math.min(1, L.gas + 0.1); let x = (ux * f - uz * s) * k, z = (uz * f + ux * s) * k;
    if (Y) { const at = (a, b) => Y.shun(v.p[0] + a, v.p[2] + b), here = at(0, 0), sp = 3 + Math.hypot(v.v[0], v.v[2]) * 0.6, l = Math.hypot(x, z); if (here > -1.5 || l > 0.05 && at(x / l * sp, z / l * sp) > -1) { let low = Infinity; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, c = Math.cos(a), e = Math.sin(a), q = Math.max(at(c * 2, e * 2), at(c * 4, e * 4), pit.out(v.p[0] + c * 4, v.p[2] + e * 4)) * (here > -1.5 ? 1 : 0.3) - (c * ux + e * uz) * 1.2; if (q < low) { low = q; x = c * k; z = e * k; } } } }
    return { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, go: { x, z, face: Math.atan2(dx, -dz) + this.err * 0.5 } };
  }
  // A helicopter: round whoever it is after, at a distance its guns like, nose to them; and when it has to come down, away from everybody.
  _fly(dt, me, g, all, pit) {
    const v = me.veh, L = this.L, T = g.veh, low = v.tracks.low, near = all.filter(c => c !== me && !c.dmg.dead && !c.gone && !mates(me, c)), dx = T.p[0] - v.p[0], dz = T.p[2] - v.p[2], d = Math.hypot(dx, dz) || 1, want = 12, k = L.top / 16; let x = 0, z = 0;
    if (this.t > (this.turnAt || 0)) { this.round = this.r() < 0.5 ? -1 : 1; this.turnAt = this.t + 3 + this.r() * 4; }
    if (low) for (const c of near) { const ex = v.p[0] - c.veh.p[0] - c.veh.v[0] * 0.5, ez = v.p[2] - c.veh.p[2] - c.veh.v[2] * 0.5, q = Math.max(3, Math.hypot(ex, ez)); x += ex / q * 60 / (q * q); z += ez / q * 60 / (q * q); }
    else { const s = this.round * 0.95 * k; x = dx / d * clamp((d - want) * 0.12, -1, 1) - dz / d * s; z = dz / d * clamp((d - want) * 0.12, -1, 1) + dx / d * s; }
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const out = ax * v.v[0] + az * v.v[2], room = -pit.out(v.p[0] + ax * 3, v.p[2] + az * 3) - Math.max(0, out) * 0.7; if (room < 7) { const p = (7 - room) * 0.2; x -= ax * p; z -= az * p; } }      // off the wall
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } const f = low ? 1 : k; return { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, fly: { x: x * f, z: z * f, up: !v.tracks.up || v.tracks.clear < v.tracks.cap - 0.6 ? 0.8 : 0, face: Math.atan2(dx + (T.v[0] - v.v[0]) * 0.25, -dz - (T.v[2] - v.v[2]) * 0.25) + this.err * 0.5 } };
  }
  // Where it takes the other rig to be: where that was a moment ago.
  _saw(g) {
    const T = g.veh, n = Math.round(this.L.see * 60), q = this.seen && this.seenOf === g ? this.seen : (this.seenOf = g, this.seen = []); if (this.blind && q.length) return q;      // (through smoke: where it was last)
    q.push(T.p[0], T.p[2]); if (q.length > n * 2 + 2) q.splice(0, 2); return q;
  }
  // Which weapon to use now, or "". arms: what it has; ready(id): is it.
  trigger(dt, me, arms, ready) {
    this.trig -= dt; if (this.trig > 0 || !this.goal || this.blind || me.dmg.armsOut || me.veh.tool && me.veh.tool.handsFull || me.veh.form && me.veh.form.k !== me.veh.form.to) return ""; const v = me.veh, T = this.goal.veh, dx = T.p[0] - v.p[0], dz = T.p[2] - v.p[2], d = Math.hypot(dx, dz), high = rotors(this.goal.veh) && !this.goal.veh.tracks.low, off = v.rig.beams || v.rig.ranger || rotors(v) ? 0 : Math.abs(wrap(Math.atan2(dx, -dz) - v.heading()));      // (a walker's cab is already on it)
    this.trig = 0.35; const wide = Math.atan2(T.L * 0.35, d);
    for (const id of arms) {
      if (!ready(id)) continue; let go = false;
      if (id === "mine" || id === "oil") go = off > 2.4 && d < 12 && Math.abs(v.fwdSpeed) > 2; else if (id === "slash") go = d < 5; else if (id === "shell") go = d > (T.rig.bot ? 2.5 : 7); else if (id === "chin" || id === "hydra") go = d > (id === "hydra" ? 8 : 0); else if (high) go = off < 0.9 && d < 34 && d > 9; else go = off < wide && d < (id === "rocket" ? 38 : 34) && d > (id === "rocket" ? 7.5 : 0);
      if (go && this.r() < this.L.shoot) { this.trig = 1 + (1 - this.L.shoot) * 4 + this.r() * 1.5; return id; }
    }
    return "";
  }
}

// ---------------------------------------------------------------- a heat
// The rules of the night, whoever drives: rigs meet each other and the wall; one on its roof is set back on its wheels after
// OVER seconds, at a price; one that has touched nobody for IDLE seconds is warned, and counted out WARN seconds later (a real
// derby's rule, so nobody wins by hiding); the last one running wins, and if the last two go together, whoever dealt more.
// In teams it is the last side with a rig running, and everybody on it has won, wrecked or not.
export const OVER = 4, IDLE = 40, WARN = 15;
// Something wild behind the coliseum's gates (`c.wild`, js/derby-picks.js says where): nobody's rig and on nobody's side. It waits out of sight; at `at` seconds one
// gate opens (`c.gate`: -1 or 1, which end) and it comes out after whoever is nearest. It is not one of those who can win, be out or be counted; hitting it counts as a hit.
// gate: how long the gate is opening before it comes, s; shut: how long after, it is closed again; tough: how much of its usual hide it has; bite: how hard it hits, against a player's;
// level: how well it is driven. (Measured: it wrecks one or two of five ordinary rigs, and about half of them have gone for each other by then.)
export const WILD = { at: 45, gate: 2.5, shut: 7, tough: 0.09, bite: 0.2, level: "easy" };
export class Heat {
  // play: another way to win (js/derby-games.js): { game: its id, level }. `game` is that id, or "" for the last one running.
  constructor(pit, cars, told = () => {}, play = null) { this.pit = pit; this.cars = cars; this.told = told; this.t = 0; this.out = []; this.done = false; for (const c of cars) { c.idle = 0; c.over = 0; } this.level = play && play.level; this.rules = play ? makeGame(play.game, this) : null; this.game = this.rules ? this.rules.id : ""; this.hooks = new Tangles(c => c.k || 0, null, cars.reduce((n, c) => n * 31 + Math.round(c.veh.mass), 7) % 99991); this.hooks.told = (e, h) => this.told(e, h);
    const W = this.wild = cars.find(c => c.wild) || null; if (W) { W.gone = W.bench = true; W.dmg.dead = "Waiting"; W.outT = null; W.veh.p[1] = -999; W.veh.v.fill(0); W.dmg.shrug *= WILD.tough; } }
  // The gate is up: here it comes. (In a game that only shows it, because the lead's has said so.)
  release(c = this.wild) {
    if (!c || !c.bench) return; const v = c.veh; c.gone = c.bench = false; c.outT = null; c.dmg.reset(); c.over = c.idle = 0;
    if (!c.far) { const Y = this.pit.yard, s = c.gate || 1; c.coming = true; v.place(s * ((Y ? Y.full[0] : this.pit.a) + 6), 0, Math.atan2(-s, 0)); for (let k = 0; k < 40; k++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); v.events.length = 0; } this.told("wild", { a: c });
  }
  _wild(t) {
    const c = this.wild; if (!c) return; if (!this.warned && t >= WILD.at - WILD.gate) { this.warned = true; if (t < WILD.at + 1) this.told("gate", { a: c }); } if (c.bench) { if (!this.follows && t >= WILD.at) this.release(c); return; }
    if (c.coming && this.pit.out(c.veh.p[0], c.veh.p[2]) < -(c.veh.L / 2 + 1.5)) { c.coming = false; if (c.veh.tool && c.veh.tool.go) c.veh.tool.go("roar"); } if (c.dmg.dead && c.outT == null) { c.outT = t; this.told("beaten", { a: c }); }
  }
  get left() { return this.cars.filter(c => !c.dmg.dead && !c.wild); }
  get teams() { return this.cars.some(c => c.team); }
  // Nobody left to hit.
  get settled() { const l = this.left; return l.length < 2 || !!l[0].team && l.every(c => c.team === l[0].team); }
  won(c) { return c === this.winner || mates(c, this.winner); }
  step(dt) {
    if (this.done) { clash(this.cars, this.t, null, this.ram); this.hooks.step(dt); this._moves(); for (const c of this.cars) if (!c.far && !c.gone) { wall(this.pit, c, this.t); if (this.pit.yard) this.pit.yard.collide(c, this.t); } return; }
    this.t += dt; const t = this.t, C = this.cars;
    clash(C, t, h => { for (const c of [h.a, h.b]) { if (!h.pals) c.idle = 0; if (c.drv) c.drv.bumped(h.vn); } this.told("hit", h); this.hooks.met(h); }, this.ram); this.hooks.step(dt);
    this._moves(); const Y = this.pit.yard; for (const c of C) if (!c.far && !c.gone && !c.coming) { wall(this.pit, c, t, h => this.told("wall", h)); if (Y) { Y.collide(c, t, h => this.told("wall", h)); Y.danger(c, dt, t); } } if (Y && Y.fallen.length) this._crushed(Y, t);
    this._wild(t); for (const c of C) {
      if (c.dmg.dead || c.far) continue; const v = c.veh;
      if (v.upY < 0.25 && v.speed < 4) { if ((c.over += dt) > OVER) { c.over = 0; c.dmg.take({ dmg: 14, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, t); v.place(v.p[0], v.p[2], v.heading()); this.told("up", { a: c }); } } else c.over = 0;
      if (!this.rules && !this.settled && !c.wild && (c.idle += dt) > IDLE + WARN) { c.dmg.kill("Counted out: no hits", false); this.told("idle", { a: c }); }
    }
    const now = C.filter(c => c.dmg.dead && !c.wild && !this.out.includes(c)).sort((a, b) => a.dmg.given - b.dmg.given);
    for (const c of now) { this.out.push(c); c.outT = t; }
    if (this.rules) { for (const c of now) this.told("out", { a: c }); this.rules.step(dt); return; }
    if (this.follows) { for (const c of now) this.told("out", { a: c }); return; }      // (another player's game keeps the result, and says when it is over: finish)
    if (this.settled && C.length > (this.wild ? 2 : 1)) { const up = this.left.sort((a, b) => b.dmg.given - a.dmg.given); if (!up.length) up.push(this.out.pop()); this.winner = up[0]; this.done = true; const all = [...up, ...this.out.slice().reverse()]; this.places = [...all.filter(c => this.won(c)), ...all.filter(c => !this.won(c))]; for (const c of now) this.told("out", { a: c }); this.told("won", { a: this.winner }); }
    else for (const c of now) this.told("out", { a: c });
  }
  // A pillar has come down: whoever is under it.
  _crushed(Y, t) {
    for (const s of Y.fallen) { const d = s.down; if (!d.flat || d.done) continue; d.done = true; this.told("fell", { s }); for (const c of this.cars) if (!c.far && !c.gone && !c.dmg.dead && !rotors(c.veh) && Y._cut(s, c.veh.p[0], c.veh.p[2], c.veh.p[0], c.veh.p[2], c.veh.rig.w / 2) >= 0) { const v = c.veh, da = c.dmg.take({ dmg: PILLAR.hurt, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, t); if (da) this.told("wall", { a: c, vn: 9, da, x: v.p[0], y: v.p[1], z: v.p[2], nx: 0, nz: 1, wall: true, ram: true }); } }
  }
  // What moves in the arena goes by this clock.
  _moves() { const Y = this.pit.yard; if (Y) Y.step(this.t, this.pit); }
  // The end, as the game that keeps the result has it: who came where, the winner first.
  finish(places) { if (this.done) return; this.done = true; this.places = places; this.winner = places[0]; for (const c of places) if (c.outT == null && !this.won(c)) c.outT = this.t; this.told("won", { a: this.winner }); }
}

// ---------------------------------------------------------------- where everyone starts, and how it is scored
// Round the edge, evenly, facing the middle; the first at the west end, as on the freestyle floor.
export function grid(pit, k, n) { if (pit.yard) return pit.yard.spot(k, n, pit); const a = Math.PI + k / n * Math.PI * 2, x = Math.cos(a) * (pit.a - 6), z = Math.sin(a) * (pit.b - 6); let q = [x, z]; for (let i = 0; i < 30 && pit.out(q[0], q[1]) > -4.5; i++) q = [q[0] * 0.97, q[1] * 0.97]; return { x: q[0], z: q[1], hd: Math.atan2(-q[0], q[1]) }; }
export const score = (d, pos, of, won = pos === 1) => Math.round((d.given * 10 + d.wrecks * 250 + (of - pos) * 150 + (won ? 500 : 0)) / 10) * 10;
// In teams the sides start at opposite ends: where in the ring of `grid` each rig stands, for a list of sides in order of rig.
export function seats(teams) { if (!teams.some(t => t)) return teams.map((_, k) => k); const red = teams.filter(t => t === 1).length, at = [0, 0, red]; return teams.map(t => at[t]++ - (red - 1) / 2); }

// ---------------------------------------------------------------- sides
// 1 and 2; what each is called and its colour, on the dark panels.
export const TEAMS = [null, { id: 1, name: "Red", css: "#ff7a66" }, { id: 2, name: "Blue", css: "#7db8ff" }];
// Split n rigs, the first `men` of them people. "even": people shared out first, then the computers, so that neither side has more than one rig over
// the other; "cpu": people against the computers.
export function split(how, men, n) { const o = []; for (let k = 0; k < n; k++) o.push(how === "cpu" ? k < men ? 1 : 2 : k % 2 + 1); return o; }
// A split somebody made can be played: both sides have a rig.
export const fairSplit = t => t.includes(1) && t.includes(2) && !t.includes(0);
