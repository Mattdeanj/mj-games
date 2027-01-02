import { held } from "./webbed.js";
import { Slinger } from "./sling.js";
import { BASE_GAS } from "./bite.js";
import { Ranger } from "./ranger.js";
// Rig Hero driving model. Plain numbers only (no three.js), so it also runs in Node for the tests.
//
// One rigid body on four sprung wheels over a height field.
//  - Each wheel is a circle swept along its suspension strut and pressed against the ground at five points round
//    its lower half, so a ledge pushes back on the tyre before the axle is over it.
//  - Drive is shared out by how much each tyre can hold: an open axle can only pull as hard as its weaker
//    tyre lets it, a locked axle uses both, and with the transfer case locked the axles share the same way.
//    That is what makes a lifted wheel stop an unlocked rig and lets a locker carry it through.
//  - Sideways grip is a brush model (the tread winds up like a spring, and unwinds as the wheel rolls), so a
//    parked rig holds on a side slope and a moving one corners on a slip angle.
//  - Soft ground lets a spinning tyre dig in; airing down spreads the load, adds grip and cuts the drag.
// Frame: x east, y up, z south. The rig's own axes: +x right, +y up, -z forward.
// trail control speeds: low, medium, high (1.5, 3 and 5 mph)
export const CRAWL_MS = [0.67, 1.34, 2.24];
// the sway bar reconnects by itself above 45 mph; trail turn assist works below 12 mph
// Soft ground needs momentum. Below SOFT_SLOW m/s a tyre settles SOFT_SETTLE m deeper (times the ground's softness);
// by SOFT_FAST m/s it is riding on top.
export const SOFT_SLOW = 1.5, SOFT_FAST = 5.5, SOFT_SETTLE = 0.15;
export const LOCK_STEER = [0.7, 0.86];  // share of full steering lock a locked axle leaves: front, rear (both locked: the two multiplied)
const SCRUB_HELD = 0.9;                 // how much of that gives way once the wheel is held hard over on even ground: the inside tyres have broken loose and go on scrubbing
const SCRUB_TILT = [0.985, 0.995];      // and only near level (nothing past 10 degrees of lean or climb, all of it below 6): on a climb a locked rig holds its line
export const LOCK_SCRUB = [3.6, 1.1];   // how hard a locked axle fights a turn: front, rear (share of its tyre grip times half the track)
export { BASE_GAS };
export const BASE_MS = [2.24, 4.47];      // the pedal's first touch, and the pace it holds in low and high range (5 and 10 mph)
export const SWAY_AUTO_MS = 20.1, TURN_ASSIST_MS = 5.4;
const SWAY_FREE_MS = 8.9, SWAY_BACK_MS = 11.2;      // 20 and 25 mph
import { SURFACES, MODES, DIRT, GRAVEL, GRASS, ROCK, SAND, MUD, SNOW, BED, ASPHALT, ICE, PACKED } from "./surfaces.js";
import { engineOf, fitOf, treadOf, stockTread, TREAD_BY_ID, fitsRig } from "./rigs.js";
import { Gearbox } from "./gearbox.js";
const REV_MS = 16, REV_G = 0.45, REV_FREE = 2.5, REV_LEAST = 0.02;      // backwards: the one reverse gear runs out of revs at 36 mph in high range (m/s; low range is that slow already); see step() for the steering
const OVER_REV_G = 0.5;      // how hard an over-revved engine holds the rig back, in g
import { curveOf } from "./powertrain.js";
import { PRESSURES } from "./rigs.js";
import { kitOf, rearDrive, ownDrive } from "./stock.js";
import { gearingOf, redlineSpeed, setupOf } from "./tuning.js";
import { Tracks } from "./tracks.js";
import { Beast } from "./beasts.js";
import { toolOf } from "./diggers.js";
import { Chopper } from "./chopper.js";
import { Paws } from "./paws.js";
import { Ape } from "./ape.js";
import { Wyrm } from "./dragon.js";
import { Legs } from "./legs.js";
import { BotLegs, Fists } from "./coppersmith-body.js";
import { OIL, oilGrip } from "./slicks.js";
import { roadOf, shareOf, DRAFT_DRAG, DRAFT_AERO } from "./road.js";

const G = 9.81;
const SAMPLE_ANG = [-0.95, -0.5, 0, 0.5, 0.95];
const SAMPLE_SIN = SAMPLE_ANG.map(Math.sin), SAMPLE_COS = SAMPLE_ANG.map(Math.cos);
const TMPN = [0, 1, 0];

// Where a maker's speed limiter holds a truck, m/s (`limit`, js/rigs.js): a stronger engine lifts it with the cube root of its power.
export const limiter = (rig, power) => rig.limit * Math.cbrt(Math.max(0.5, power / (rig.kw * 850)));

export class Vehicle {
  constructor(rig, gear, world, opts = {}) {
    this.rig = rig; this.world = world;
    if (rig.tracks) gear = new Set([...(gear || [])].filter(id => fitsRig(rig, id)));
    const has = id => gear.has ? gear.has(id) : gear.includes(id);
    this.gear = { has };
    // The engine decides how the throttle answers: an electric motor gives its torque at once, a petrol engine a beat
    // later, a carburettor or a diesel later still, and a turbo has to build boost before the last of its shove arrives.
    this.eng = engineOf(rig, gear); this.resp = 0; this.boost = 0;
    this.ev = this.eng.lay === "ev"; this.curve = curveOf(this.eng); this.box = new Gearbox(rig, this.eng, this.curve); this._pull = [1, 1, 1];      // electric by what drives it now, whatever the rig left the factory with
    { const e = this.eng; this.respT = e.lay === "ev" ? 0 : e.fuel === "carb" ? 0.2 : e.fuel === "diesel" ? 0.18 : e.air === "na" ? 0 : 0.09; this.boostT = e.air === "twin" ? 0.32 : e.air === "turbo" ? 0.5 : 0; }
    this.rockMu = opts.rockMu || 1;        // slickrock grips better than loose rock
    // --- what the gear changes
    let tireIn = rig.tire, clr = rig.clr, travel = rig.travel, tq = rig.tq, kw = rig.kw, low = rig.low, mass = rig.mass;
    // the card says 40s: every rig gets 40-inch tyres and the lift to clear them, however small it started
    if (has("40s-with-a-lift")) { const big = Math.max(rig.tire, 40); clr += (big - tireIn) * 0.0127 + 0.05; tireIn = big; mass += 60; }
    // The garage's two scales. Tyres: the axle rides higher or lower by the change in radius, and a bigger tyre weighs more.
    // Lift: the body goes up on its springs by that much (and its weight with it: cgH below follows clr), the tyres do not.
    const fit = fitOf(gear);
    if (fit.tire && !has("40s-with-a-lift")) { clr += (fit.tire - tireIn) * 0.0127; mass += fit.tire > 50 && tireIn < 50 ? 4 * (tyreMass(fit.tire) - tyreMass(tireIn)) : (fit.tire - tireIn) * TIRE_KG; tireIn = fit.tire; }
    if (fit.lift) { clr += fit.lift * 0.0254; mass += fit.lift * 8; }
    this.liftIn = fit.lift;
    if (has("portal-axels")) { clr += 0.10; tq *= 1.15; }
    if (has("coilovers")) travel *= 1.3;
    // An engine swap: that engine's power, and its torque through the same gearing.
    let engTq = 1;
    if (this.eng.swap || this.eng.mod) {      // (or an upgrade stage or another induction: engineOf has the engine's figures with it)
      engTq = this.eng.lbft / rig.lbft; kw = rig.kw * this.eng.hp / rig.hp;
      // rig.tq is torque through the rig's own first gear. An electric rig has one tall gear and a petrol one a short
      // first, so the swap takes its kind of gearing with it: about twice the reduction for an engine, half for motors.
      if (this.eng.swap && !!rig.ev !== this.ev) engTq *= this.ev ? 0.5 : 2;
    }
    tq *= engTq; this.engTq = engTq;
    // Monster tyres come with axles geared for them (Grave Digger runs 21.8:1): the rig pushes as hard as it would on 40s.
    if (tireIn > 50 && rig.tire < 50) tq *= tireIn / Math.max(40, rig.tire);
    if (has("re-gear-kit")) low *= 1.35;
    // The garage's Regear row (js/tuning.js): another ring and pinion multiplies the push in every gear, and with the
    // tyre size sets how fast the engine turns at a road speed (`gearing`: over 1 is geared deeper than the factory build).
    { const gk = gearingOf(rig, [...gear]); tq *= gk.axle; this.axleRatio = gk.ratio; this.gearing = this.ev ? 1 : gk.gearing; this.redV = this.ev || rig.tracks ? 0 : redlineSpeed(rig, [...gear]); }      // redV: the road speed at the redline in the reference gear, high range (0: not known)
    // The garage's suspension setup (js/tuning.js): Crawl, All-round or Fast.
    const sus = setupOf(rig, [...gear]); this.setup = sus;
    // What is bolted on has weight, and the weight is somewhere: a cage and a roof load sit high and make the rig lean
    // and tip sooner, skid plates sit low and steady it, a winch hangs off the nose and loads the front tyres.
    // `stockM` is the rig as it left the factory; `adds` is every extra: [kg, height above the ground (m), metres behind the front axle].
    const stockM = rig.mass, adds = [], r0m = rig.tire * 0.0127, rNew = tireIn * 0.0127, bodyUp = clr - rig.clr - (rNew - r0m) - (has("portal-axels") ? 0.10 : 0);
    if (mass > stockM) adds.push([mass - stockM - (fit.lift ? fit.lift * 8 : 0), rNew, rig.wb / 2]);      // bigger tyres: their weight is at the axles
    if (fit.lift) adds.push([fit.lift * 8, rNew + 0.25, rig.wb / 2]);                                         // lift kit: springs and spacers
    for (const id in GEAR_LOAD) if (has(id)) { const g = GEAR_LOAD[id], kg = g[0], y = g[1] === "roof" ? rig.roof + (clr - rig.clr) + 0.08 : g[1] === "cage" ? rig.roof + (clr - rig.clr) - 0.3 : g[1] === "belly" ? clr + 0.04 : g[1] === "nose" ? clr + 0.35 : clr + 0.5;
      adds.push([kg, y, g[1] === "nose" ? -rig.fo * 0.75 : g[1] === "tail" ? rig.wb + rig.ro * 0.6 : rig.wb * 0.52]); mass += kg; }
    if (has("lightweight-kit")) { const kg = -0.08 * rig.mass; adds.push([kg, rig.roof * 0.6, rig.wb * 0.48]); mass += kg; }      // out of the cabin and off the hood
    this.adds = adds;
    this.road = roadOf(rig);
    this.brakeN = this.road.brake * rig.mass * G * (rig.tire / tireIn) * (has("big-brakes") ? BIG_BRAKES[0] : 1);      // what the brakes can hold at the tread, N: the rig's own brakes, through whatever tyre is on it now
    this.pedalP = Math.max(0.35, Math.min(3, Math.log(0.48 / this.road.brake) / Math.log(0.4)));      // the brake pedal's curve: a plain press (0.4 of its travel) is 0.48 g in any rig
    this.mass = mass; this.r = tireIn * 0.0254 / 2; this.clr = clr; this.travel = travel; this.tq = tq; this.power = kw * 1000 * 0.85; this.low = low;
    // a light rig is sprung and damped for its weight, but its tyres and axles are not that much lighter: it skips and
    // hops over rough ground where a heavy one stays planted
    this.zeta = sus.z * (has("coilovers") ? 0.46 : 0.36) * Math.max(0.82, Math.min(1.14, Math.pow(mass / 2300, 0.22)));
    // Solid axles roll about their springs, which sit well inboard of the tyres: the axle tilts easily (ROLL_SOLID of an
    // independent axle's stiffness side to side) and reaches a tyre down past full droop as the other side comes up.
    const ax = rig.ax || "ss"; this.solidF = ax[0] === "s"; this.solidR = ax[1] === "s";
    // what the driver can switch: the full kit, or with Stock capability only what the real rig has (js/stock.js)
    this.kit = kitOf(rig, gear);
    this.lsd = has("limited-slip-differential") || this.kit.lsd; this.own = ownDrive(rig);      // own: what the factory put between its wheels, whatever kit it carries
    // Road and track (js/road.js). aidMode: the driver's traction control switch, 0 on, 1 sport, 2 off. launchOn: launch
    // control. launch: 0 nothing, 1 held on the brake with the revs up, 2 away. burn: a burnout (brake and gas, launch control off).
    // draft: how deep in another rig's wake it is (0 to 1; the game sets it). absOn: the anti-lock brakes are working.
    this.aidMode = 0; this.launchOn = true; this.launch = 0; this.launchT = 0; this.burn = false; this.draft = 0; this.absOn = false; this.absT = 0;
    // tyre type (rigs.js TREADS): the rig's own or the garage's pick. `paveK` is what the chassis adds on asphalt over
    // its factory tyres (aero, geometry), so a rig on its stock tyres grips the track exactly as its sheet says.
    { const list = gear ? [...gear] : []; this.tread = treadOf(rig, list); this.mudTires = this.tread.id === "mt"; this.studs = this.tread.id === "snow"; }
    this.airLockers = has("air-lockers"); this.beadlocks = has("beadlock-wheels");
    // How the steering feels, 0 loose to 1 sharp, from what the rig is: a solid front axle on tall tyres with a ton of
    // weight on it wanders and answers late; light, low, independent and on low-profile tyres answers at once.
    this.sharp = rig.sharp != null ? rig.sharp : Math.max(0.08, Math.min(1, 0.55 + ((rig.ax || "ss")[0] === "i" ? 0.1 : -0.12) - (tireIn - 30) * 0.018 - (mass - 2000) / 12000 + (rig.cg && rig.cg < 0.6 ? 0.25 : 0)));
    if (sus.sharp) this.sharp = Math.max(0.05, Math.min(1, this.sharp + sus.sharp));
    this.steerIn = 0;
    this.afterburner = has("afterburner") && !rig.pod; this.rocket = !!rig.rocket || has("thrusters") && !rig.pod;      // the Roadster's cold-gas thrusters, its own or the gear card's
    // how much of the body keeps water out: an open tub floods, a closed cab holds it off for a while, a sealed battery pack longer
    this.tight = rig.tight != null ? rig.tight : rig.type === "open" || rig.type === "buggy" || rig.type === "monster" || rig.type === "f1" || rig.pod ? 0.15 : rig.ev ? 0.55 : 0.45;
    this.nitro = 0; this.skid = has("skid-plates"); this.cage = has("roll-cage"); this.snorkel = has("snorkel");
    this.discs = has("big-brakes"); this.ram = has("ram-bumper"); this.guarded = has("radiator-guard"); this.runflat = has("run-flats");      // what they do in a crash: js/derby-core.js, js/heist-core.js
    // downforce (rigs.js `aero`): the rig's own wings, and the Rear Wing card's
    { const w = has("rear-wing"); this.aero = (rig.aero || 0) + (w ? WING[0] : 0); this.aeroMax = (rig.aeroMax || 0.5) + (w && rig.aero ? WING[1] : 0); }
    // --- geometry
    const wb = rig.wb;
    { let mz = stockM * wb * (rig.rearW || 0.49), m = stockM; for (const g of adds) { mz += g[0] * g[2]; m += g[0]; } this.a = Math.max(wb * 0.4, Math.min(wb * (rig.rearW ? 0.64 : 0.58), mz / m)); }      // the centre of gravity, fore and aft: 49% back on a bare rig
    this.b = wb - this.a; this.halfTrack = rig.track / 2;
    // Monster truck tyres (the 66s on the garage's tyre scale) on a rig that was not built round them: the axles go out
    // until the tyres stand clear of the body, as on a monster truck. The model draws its wheels where these are.
    this.monster = this.r > MONSTER_R && rig.tire < 50;
    if (this.monster) this.halfTrack = Math.max(this.halfTrack, (rig.w || 1.9) / 2 + this.r * 2 * MONSTER_W / 2 + 0.05);
    // How high the weight sits. The rig's own: taller tyres and portals raise all of it, a suspension lift raises what is
    // on the springs (about 85% of the rig). Then every extra pulls it toward where that extra is bolted.
    { const own = (rig.cg ? rig.cg : rig.clr + 0.40 + (rig.type === "open" ? -0.04 : 0)) + (clr - rig.clr - bodyUp) + bodyUp * 0.85;
      let my = stockM * own, m = stockM; for (const g of adds) { my += g[0] * g[1]; m += g[0]; } this.cgH = my / m; }
    // Air drag, each rig's own: how blunt it is (Cd) times the size of the hole it punches (frontal area). A lift and
    // taller tyres make the hole bigger; a roof load and a flat windscreen make it blunter.
    { const up = clr - rig.clr; let cd = rig.cd || CD[rig.id] || CD_TYPE[rig.type] || 0.48; cd += Math.max(0, up) * 0.25; for (const id in GEAR_LOAD) if (has(id) && GEAR_LOAD[id][2]) cd += GEAR_LOAD[id][2];
      this.cd = cd; this.area = 0.85 * (rig.w || 1.9) * (rig.roof + up - 0.45 * clr); this.cda = cd * this.area; }
    // grip on pavement, as a share of the asphalt's own: an all-terrain tyre gives about 0.8 g there, a road tyre more
    this.pave = this.tread.pave * (rig.pave ? rig.pave / TREAD_BY_ID[stockTread(rig)].pave : 1);
    // Stickier tires than the rig came on do not lower it: past the grip it can use standing up (HOLD_UP of what would tip it), more
    // only puts it on two wheels, where rollover control takes the grip away again and the rig runs wide. With the aids at work on
    // pavement that is the most a tire holds sideways, and what the steering and stability control reckon with. Never less than its own tires gave.
    { const own = rig.pave || TREAD_BY_ID[stockTread(rig)].pave; this.upright = this.pave > own * 1.02 ? Math.max(1.06 * own, HOLD_UP * this.halfTrack / this.cgH) : Infinity; }
    // spring compression at rest: 46% of the travel on the rig's own springs. A softer set is wound further at the
    // same ride height (more droop, less bump travel), a firmer set less.
    this.arbK = sus.arb / sus.k;      // the bars are set against the rig's own spring rate, not the setup's
    this.cs = travel * Math.max(0.3, Math.min(0.64, 0.46 / sus.k));
    if (rig.tracks && rig.tracks.sag) this.cs = rig.tracks.sag;      // (torsion bars are stiff: far more travel up than down)
    const L = wb + rig.fo + rig.ro, w = rig.w, h = rig.roof - clr;
    this.L = L; this.inv = 1 / mass;
    this.Ix = mass / 12 * (h * h + L * L) * 0.9;   // pitch
    this.Iy = mass / 12 * (w * w + L * L) * 0.9 * (this.road.turn ? this.road.turn.yaw : 1);   // yaw
    this.Iz = mass / 12 * (w * w + h * h) * 1.1;   // roll
    // Monster tyres are half as heavy as the rig between them, and they hang out at its corners: they, not the body, are
    // most of what has to be set turning before it can roll or pitch over.
    if (this.monster) { const m4 = 4 * tyreMass(tireIn), t = this.halfTrack, dy = this.cgH - this.r, l2 = (this.a * this.a + this.b * this.b) / 2; this.Ix += m4 * (l2 + dy * dy); this.Iy += m4 * (l2 + t * t); this.Iz += m4 * (t * t + dy * dy); }
    this.wheels = [];
    // tyre and wheel: 43 kg for a 35 on an alloy, by the cube of the size (a 66 in monster tyre and wheel is near 290)
    const tyreKg = tyreMass(tireIn), d0 = TYRE_SAG * this.r / 0.4445;
    this.tw = rig.tw || 2 * this.r * (rig.type === "sports" || rig.type === "f1" ? 0.42 : this.r > MONSTER_R ? MONSTER_W : 0.34);      // tread width: a 35 x 12.5 is 0.36 of its height
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0;
      const share = (front ? this.b : this.a) / wb / 2;
      const um = tyreKg + ((front ? this.solidF : this.solidR) ? 0.02 : 0.008) * mass;
      const k = mass * G * share / this.cs;
      this.wheels.push({
        front, left, lx: left ? -this.halfTrack : this.halfTrack, lz: front ? -this.a : this.b,
        rf: (front ? this.solidF : this.solidR) ? Math.min(1, ROLL_SOLID * sus.roll) : 1, ext: (front ? this.solidF : this.solidR) ? travel * 0.45 * sus.reach : 0,
        k, damp: 2 * this.zeta * Math.sqrt(k * mass * share), nStatic: mass * G * share,
        c: this.cs, cPrev: this.cs, cf: this.cs, ce: this.cs, cePrev: this.cs, N: 0, Na: 0, contact: false, mu: 0.7, surf: 0, spin: 0, sink: 0, dLat: 0, dLong: 0,
        wet: 0, clog: 0, Nc: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, vl: 0, vs: 0, fx: 0, fy: 0, cap: 0, roll: 0, steer: 0, water: 0, board: false, flat: false,
        cx: 0, cy: 0, cz: 0, slip: 0,
        // The wheel is a thing of its own (it was a point with no weight). `um`: what hangs below the spring at this corner,
        // the tyre and wheel plus half a beam axle or an independent corner's hub and arms. It rides on the tyre, which is
        // a spring too (`kt`, with `ct` of damping; `d0` is how far it is squashed at rest), so it can hop, and be thrown
        // up by a ledge and come down again. `J` is the wheel as a flywheel. zd: how fast the hub is moving on its strut.
        sinkG: 0, rut: 0, rutDir: 1, um, J: 0.75 * tyreKg * this.r * this.r, kt: mass * G * share / d0, ct: 2 * TYRE_ZETA * Math.sqrt(mass * G * share / d0 * um), zd: 0, zs: 0, hop: Math.sqrt((mass * G * share / d0 + k) / um), lift: 0, Fh: 0, Ft: 0, Nu: 0, spinDir: 1, patch: 1, side: 0, subT: 0, wl: -1e9
      });
    }
    // the engine as a flywheel (kg m2), and how much of it the wheels feel: a torque converter lets it run free of them
    { const e = this.eng, hp = e.hp || rig.hp || 300; this.Ie = this.ev ? 0.06 : Math.min(0.5, (0.1 + 0.00045 * hp) * (e.fuel === "diesel" ? 1.5 : 1)); this.couple = this.box.kind === "auto" ? 0.3 : this.ev ? 1 : 0.8; }
    // How thin air costs this engine: one that breathes on its own loses power with the air (about 3% for every
    // 1,000 ft); a turbo makes up most of it by spinning harder; a belt-driven blower a little; a carburettor cannot
    // lean itself out and loses more; an electric motor loses nothing.
    { const e = this.eng, ind = e.ind || (e.air === "twin" ? "twin" : e.air === "turbo" ? "turbo" : e.blower ? "sc" : "na");
      this.thin = this.ev ? 0 : ind === "turbo" || ind === "twin" ? 0.3 : ind === "sc" ? 0.9 : e.fuel === "carb" ? 1.1 : 1; }
    this.sigma = 1; this.altK = 1; this.lug = 0;
    // A beam axle carries its own differential, and the body does not: the housing hangs a fixed height under the
    // hubs, whatever the springs are doing, and only taller tyres (or portals) raise it. `axDrop`: hub line to the bottom of it.
    this.axDrop = this.r - (rig.clr + (this.r - rig.tire * 0.0127) + (has("portal-axels") ? 0.10 : 0));
    this.axle = [this.solidF ? { touching: false, pen: 0, kind: "diff" } : null, this.solidR ? { touching: false, pen: 0, kind: "diff" } : null];
    // body points that can touch the ground: [x, y, z, kind]. y is relative to the centre of mass.
    // Heights above level ground at rest, from the rig's published angles: the lowest point of each bumper sits on the
    // approach / departure line off the tyre, and the belly on the breakover lines between the axles.
    const rad = Math.PI / 180, r0 = rig.tire * 0.0127, lift = clr - rig.clr + (this.r - r0);
    const off = (d, ang) => Math.max(0.12, (d - r0 * Math.tan(ang * rad / 2)) * Math.tan(ang * rad));
    this.hApp = off(rig.fo, rig.app) + lift; this.hDep = off(rig.ro, rig.dep) + lift;
    // a body that ends inside its own tyres (a monster truck) has no approach line to sit on: it gives the heights
    if (rig.hNose != null) this.hApp = rig.hNose + lift; if (rig.hTail != null) this.hDep = rig.hTail + lift;
    this.hBelly = Math.max(rig.clr, (wb / 2 - r0 * Math.tan(rig.brk * rad / 4)) * Math.tan(rig.brk * rad / 2)) + lift;
    const yd = clr - this.cgH, yb = this.hBelly - this.cgH, yr = rig.roof - this.cgH - 0.02, hw = w / 2 - 0.08, zf = -(this.a + rig.fo), zr = this.b + rig.ro;
    const ybump = this.hApp - this.cgH, ytail = this.hDep - this.cgH, yhood = rig.hood - this.cgH, zm = (this.b - this.a) / 2;
    // the belly rises from the middle towards each axle along the breakover lines
    const slope = Math.tan(rig.brk * rad / 2), yq = yb + wb * 0.22 * slope * 0.5;
    this.points = [
      [-hw * 0.55, yq, -this.a * 0.45, "belly"], [hw * 0.55, yq, -this.a * 0.45, "belly"], [0, yb, zm, "belly"], [-hw * 0.6, yb + 0.02, zm, "belly"], [hw * 0.6, yb + 0.02, zm, "belly"],
      [-hw * 0.55, yq, this.b * 0.45, "belly"], [hw * 0.55, yq, this.b * 0.45, "belly"],
      [-hw, yb + 0.06, -this.a * 0.1, "rocker"], [hw, yb + 0.06, -this.a * 0.1, "rocker"], [-hw, yb + 0.06, this.b * 0.4, "rocker"], [hw, yb + 0.06, this.b * 0.4, "rocker"],
      ...(this.solidF ? [] : [[0, yd, -this.a, "diff"]]), ...(this.solidR ? [] : [[0, yd, this.b, "diff"]]),      // (a beam axle's own differential is on the axle: section 5b)
      [-hw * 0.8, ybump, zf, "bumper"], [hw * 0.8, ybump, zf, "bumper"], [0, ybump, zf, "bumper"], [-hw * 0.8, ytail, zr, "bumper"], [hw * 0.8, ytail, zr, "bumper"], [0, ytail, zr, "bumper"],
      [-hw, yhood, zf + 0.15, "body"], [hw, yhood, zf + 0.15, "body"], [-hw, yhood, zr - 0.1, "body"], [hw, yhood, zr - 0.1, "body"],
      [-hw * 0.85, yr, -this.a + rig.ws + 0.4, "roof"], [hw * 0.85, yr, -this.a + rig.ws + 0.4, "roof"], [-hw * 0.85, yr, zr - 0.5, "roof"], [hw * 0.85, yr, zr - 0.5, "roof"]
    ].map(p => ({ x: p[0], y: p[1], z: p[2], kind: p[3], touching: false }));
    this.bumperY = ybump + 0.12; this.noseZ = zf; this.tailZ = zr;
    // --- state
    this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.m = new Float64Array(9);                // rotation matrix, columns right / up / back
    // --- the rig card
    this.tc = this.kit.ranges.indexOf("4H") >= 0 && !rearDrive(rig) ? "4H" : this.kit.ranges.indexOf("2H") >= 0 ? "2H" : this.kit.ranges[0];      // a rig built with rear-wheel drive starts in 2H (the lever, where it has one, still gives it 4H and 4L)
     this.frontLock = false; this.rearLock = false; this.sway = false; this.mode = "auto"; this.pressure = 0;
    this.crawl = false; this.crawlSpeed = 0; this.crawlI = 0; this.turnAssist = false; this.pivotK = 0; this.pivotT = 0; this.heldT = 0; this.heldS = 0; this.held = 0; this.wideT = 0; this.wideS = 0; this.wideK = 0; this.wideB = 0; this.wideV = 0; this.wideE = 0; this.wideOwn = false;      // trail control: on/off, speed step (0 low, 1 medium, 2 high), its integrator
    // --- the rest
    this.damage = 0; this.events = [];
    this.winch = null;                           // { ax, ay, az, len, pull: bool, tension }
    this.strap = null;                           // tow strap to another rig: { ax, ay, az, len, end, vr }, the far end moved by the game
    this.strap2 = null;                          // and a second one: on a stuck rig with two drivers pulling at it (split screen), or another rig's winch line on this one (tie.js)
    this.mire = null;                            // a stuck rig waiting for a recovery (js/recovery-jobs.js): { x, z, r, k, sink }; the ground holds it with k of its weight, fading to nothing r metres out
    this.push = null;
    this.steer = 0; this.rearSteer = 0; this.rearOn = !!this.rig.rearSteer; this.speed = 0; this.fwdSpeed = 0; this.rpm = 0.1; this.gearNo = 1; this.drive = 0;
    this.pitch = 0; this.roll = 0; this.upY = 1; this.engineWater = 0; this.stalled = 0; this.zip = 0;
    this.load = 0; this.spinMax = 0; this.time = 0; this.bodyAt = -1; this.airborne = 0; this.landT = 0; this.wade = 0;
    this._basis();
    this.tool = rig.beast ? new Beast(this) : rig.bot ? new Fists(this) : rig.blade || rig.arm ? toolOf(this) : null;      // a bulldozer's blade, an excavator's arm: js/diggers.js
    if (rig.tracks) this.tracks = rig.ranger ? new Ranger(this) : rig.slinger ? new Slinger(this) : rig.bot ? new BotLegs(this, rubbed) : rig.tracks.legs ? new (rig.tracks.wings ? Wyrm : rig.tracks.upright ? Ape : rig.tracks.fore ? Paws : Legs)(this, rubbed) : rig.tracks.rotor ? new Chopper(this, rubbed) : new Tracks(this, rubbed);      // a tank, a walker or a helicopter: a driving model of its own, js/tracks.js, js/legs.js and js/chopper.js
  }

  get air() { return PRESSURES[this.pressure].air; }
  // How far an aired-down tyre sits lower, in metres: the sidewall (44% of the radius) gives 11% of its height at 12 psi.
  // A 33 in tyre drops 0.45 in at 20 psi, 0.8 in at 12 and just over an inch at 8, and the whole rig comes down with it.
  get squash() { return this.r * 0.44 * 0.11 * this.air; }

  place(x, z, heading) {
    if (this.box) this.box.home();      // manual mode: set down in first gear
    for (const wh of this.wheels) wh.oil = 0;
    const h = heading / 2;
    this.q = [0, -Math.sin(h), 0, Math.cos(h)];      // heading 0 = north (-z), turning right is positive
    this._basis();
    const y = this.world.height(x, z);
    this.world.normal(x, z, TMPN, 1.2);
    // tilt to the ground: rotate "up" onto the ground normal
    const ux = this.m[3], uy = this.m[4], uz = this.m[5];
    let ax = uy * TMPN[2] - uz * TMPN[1], ay = uz * TMPN[0] - ux * TMPN[2], az = ux * TMPN[1] - uy * TMPN[0];
    const s = Math.hypot(ax, ay, az), c = ux * TMPN[0] + uy * TMPN[1] + uz * TMPN[2];
    if (s > 1e-5) {
      const ang = Math.atan2(s, c), k = Math.sin(ang / 2) / s, q = [ax * k, ay * k, az * k, Math.cos(ang / 2)];
      this.q = qmul(q, this.q);
    }
    this.p = [x, y + this.cgH + 0.06, z];
    this.v = [0, 0, 0]; this.w = [0, 0, 0];
    for (const wh of this.wheels) { wh.c = wh.cPrev = wh.cf = wh.ce = wh.cePrev = this.cs; wh.zd = wh.zs = 0; wh.lift = 0; wh.bPrev = undefined; wh.spin = 0; wh.sink = 0; wh.sinkG = 0; wh.dLat = 0; wh.dLong = 0; wh.wet = 0; wh.clog = 0; }
    if (this.tracks) this.tracks.reset(); if (this.tool) this.tool.reset();
    this._basis();
  }

  _basis() {
    const [x, y, z, w] = this.q, m = this.m;
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w); m[2] = 2 * (x * z - y * w);
    m[3] = 2 * (x * y - z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z + x * w);
    m[6] = 2 * (x * z + y * w); m[7] = 2 * (y * z - x * w); m[8] = 1 - 2 * (x * x + y * y);
  }

  // The rear locker works in any range, 2H included. The front one needs the front axle driven: 4H or 4L.
  canLock(front) { return (front ? this.kit.fl : this.kit.rl && !this.kit.rlAuto) && (!front || this.tc !== "2H"); }
  // Where a line hooks on: the front (end 1) or rear (end -1) recovery point, in the world.
  // (a wrecker's rear point is under the tip of its boom: `towZ` on its row)
  _hookZ(end) { return end < 0 && this.rig.towZ ? this.rig.towZ : this.noseZ * end; }
  hook(end, out) {
    const m = this.m, p = this.p, z = this._hookZ(end);
    out[0] = p[0] + m[3] * this.bumperY + m[6] * z; out[1] = p[1] + m[4] * this.bumperY + m[7] * z; out[2] = p[2] + m[5] * this.bumperY + m[8] * z; return out;
  }
  // Trail control needs low range, except on a rig with none whose own works in high (kit.crawlHigh)
  crawlOK() { return this.tc === "4L" || this.kit.crawlHigh; }
  setTC(tc) {
    if (this.kit.ranges.indexOf(tc) < 0) return;      // a position this rig does not have
    this.tc = tc;
    if (tc === "2H") { this.frontLock = false; this.sway = false; }
    if (!this.crawlOK()) this.crawl = false;
    if (tc === "2H") this.turnAssist = false;
  }

  // How far the rear wheels turn with the wheel hard over at sp m/s (rad): 0 for a rig that steers with its fronts only.
  rearLockAt(sp) { return this.rig.rearSteer && this.rearOn ? Math.max(0, Math.min(1, (REAR_STEER_OUT - sp) / (REAR_STEER_OUT - REAR_STEER_FULL))) * this.rig.rearSteer * Math.PI / 180 : 0; }
  // How much of full lock the steering can reach: a locked axle binds it up, the front far more than the rear.
  steerLimit() { return (this.frontLock ? LOCK_STEER[0] : 1) * (this.rearLock ? LOCK_STEER[1] : 1); }
  // What the engine is making at this moment: out[0] horsepower, out[1] pound-feet, at the crank, as the garage rates it.
  // An engine: its own curve at the revs on the tachometer, times the share of it in use (engF, from the last step). Motors
  // twist at full strength up to the speed where that is all their power, and then ease off as they spin faster.
  output(out) {
    const e = this.eng, hp = e.hp || this.rig.hp, tq = e.lbft || this.rig.lbft, k = this.stalled > 0 ? 0 : this.engF || 0;
    if (this.ev || this.curve.ev) { const q = this.tq * (this.engLow || 1) / this.r * (this.engV || 0) / this.power; out[0] = hp * k * Math.min(1, q); out[1] = tq * k / Math.max(1, q); }
    else { out[0] = hp * k * this.curve.pn(this.box.x); out[1] = tq * k * this.curve.tn(this.box.x); }
    return out;
  }
  step(dt, input) {
    if (this.webbed > 0) input = held(this, input, dt);      // (tied up by Kestrel: js/webbed.js)
    if (this.harm) input = this.harm.drive(input, dt);      // (a damaged rig does not do all it is asked: js/harm.js)
    // Stock capability: whatever set them (a key, the convoy driver, a friend's rig over the wire), nothing the rig lacks stays on
    if (this.kit.stock) { const k = this.kit; if (!k.fl) this.frontLock = false; if (!k.rl) this.rearLock = false; if (!k.sway) this.sway = false; if (!k.turn) this.turnAssist = false; if (!k.crawl) this.crawl = false; if (!k.modes) this.mode = "auto"; if (k.ranges.indexOf(this.tc) < 0) this.tc = k.ranges[0];
      // roll bars that free themselves: off the pavement below SWAY_FREE_MS, and held until SWAY_BACK_MS so they do not chatter
      // a rear differential that locks itself: when a rear tyre spins or hangs in the air below 25 mph, and for two seconds after
      if (k.rlAuto) { const W = this.wheels, sp = Math.abs(this.fwdSpeed || 0), slip = !W[2].contact || !W[3].contact || W[2].spin > 0.6 || W[3].spin > 0.6;
        this._rlT = slip && sp < 11.2 ? 2 : Math.max(0, (this._rlT || 0) - dt); this.rearLock = this._rlT > 0 && sp < 13; }
      if (k.swayAuto) { const sp = Math.abs(this.fwdSpeed || 0), road = this.wheels.every(w => w.surf === ASPHALT); this.sway = !road && sp < (this.sway ? SWAY_BACK_MS : SWAY_FREE_MS); } }
    const n = Math.max(1, Math.round(dt * 240)), h = dt / n;
    // The air up here. On surveyed ground the rig's height is its real elevation: the air thins by a third at
    // 11,000 ft, which takes drag off every rig and power off every engine that has to breathe it.
    { const mt = this.world.meta, alt = mt && mt.elevMin != null && !this.seaLevel ? this.p[1] : 0; this.sigma = Math.exp(-Math.max(0, alt) / AIR_H); this.altK = 1 - this.thin * (1 - this.sigma);
      if (this.altK < 0.9 && !this._thinSaid) { this._thinSaid = true; this.events.push({ type: "thin-air", loss: 1 - this.altK, ft: alt * 3.281 }); } }
    // steering eases toward the input, slower at speed
    // (the demolition derby's pit is packed clay, and its rigs turn tighter: world.clay, set by js/derby.js and there only)
    const clay = this.world.clay || null;
    let maxSteer = this.rig.steer * (clay ? clay.lock : 1) * Math.PI / 180 / (1 + Math.abs(this.fwdSpeed) * 0.045);
    // At speed the wheel only turns as far as the tyres can use (the angle for about 1.2 g, plus the slip a tyre works
    // at), so a thumb's worth of steering is a lane change and not a spin. A slide gives the angle back for catching it.
    { const sp = Math.abs(this.fwdSpeed);
      if (sp > 6) { const hd = this.heading(); let beta = Math.atan2(this.v[0], -this.v[2]) - hd; while (beta > Math.PI) beta -= 2 * Math.PI; while (beta < -Math.PI) beta += 2 * Math.PI;
        if (this.fwdSpeed < 0) beta = 0;
        // Steering against a slide gets the slide's angle back, for catching it. Steering further into one gets less
        // lock the further the tail is out: holding the wheel over through a lift or a bump must not wind the rig into a spin.
        // (the cornering the lock is sized for is what the front tyres have right now, so the whole of the thumb's travel is
        // usable: half the pad is about half the grip, on pavement or on ice, in a Jeep or a race car)
        const muF = ((this.wheels[0].muNow || 1) + (this.wheels[1].muNow || 1)) / 2, hardF = this.wheels[0].surf === ASPHALT;
        const base = Math.atan((this.a + this.b) * Math.min(STEER_G * Math.max(1, muF / STEER_G_MU), muF * G * STEER_MU) / (sp * sp)) + (hardF ? STEER_SLIP_HARD * (this.road.turn ? this.road.turn.nose : 1) : STEER_SLIP[0] + (STEER_SLIP[1] - STEER_SLIP[0]) * Math.max(0, Math.min(1, (sp - FAST[0]) / (FAST[1] - FAST[0])))), ab = Math.abs(beta), counter = input.steer * beta > 0;
        maxSteer = Math.min(maxSteer, counter ? base + Math.min(0.5, ab) : Math.max(base * 0.3, base - Math.max(0, ab - SLIDE_FREE) * SLIDE_BACK)); } }
    // Backwards the wheels that steer are at the tail, and turned as far as they will go they swing the nose right round. The lock
    // is what a turn at REV_G of the grip takes, from a jogging pace up; slower, all of it is there for parking and backing round (and in low
    // range, which the obstacles were graded in, nothing changes).
    const backing = this.box.backing = !!input.reverse && this.tc !== "4L" && this.fwdSpeed < -REV_FREE;
    if (backing) { const sp = -this.fwdSpeed, mu = ((this.wheels[0].muNow || 1) + (this.wheels[1].muNow || 1)) / 2; maxSteer = Math.min(maxSteer, Math.max(REV_LEAST, Math.atan((this.a + this.b) * REV_G * mu * G / (sp * sp)))); }
    { const k = this.rig.steer * (clay ? clay.lock : 1) * Math.PI / 180 / Math.max(0.005, maxSteer); this.lockK = this.lockK ? this.lockK + (k - this.lockK) * Math.min(1, dt * 6) : k; }      // all of its lock over what it has at this speed, for a steering wheel (rim.js)
    // a locked front axle loads the steering up: the wheel is slower to come round
    // Per rig (this.sharp): a loose rig's steering has a soft centre and answers a beat late, more so the faster it goes
    // (nothing is held back at a crawl, where the tyre must go exactly where it is pointed); a sharp one is direct.
    const loose = this.direct ? 0 : (1 - this.sharp) * (clay ? clay.slack : 1), spK = Math.max(0, Math.min(1, (Math.abs(this.fwdSpeed) - 5) / 9));
    const ask = Math.sign(input.steer) * Math.pow(Math.abs(input.steer), 1 + STEER_SOFT * loose * spK), tau = (STEER_LAG0 + STEER_LAG * loose) * spK;
    this.steerIn += (ask - this.steerIn) * (tau > 0 ? Math.min(1, dt / tau) : 1);
    const lim = this.steerLimit(), target = Math.max(-lim, Math.min(lim, this.steerIn)) * maxSteer, rate = Math.min(this.frontLock ? 0.9 : 1.6, Math.max(0.35 * (1 - spK), maxSteer / (STEER_T0 + STEER_T * loose * spK))) * dt;      // centre to full lock: STEER_T0 s in anything at a crawl, up to STEER_T more in a loose rig at speed
    this.steer += Math.max(-rate, Math.min(rate, target - this.steer));
    // Held hard over, not just corrected with: a driver who wants the rig round. 0 to 1 over HELD, from the wheel reaching its stop.
    { const over = Math.abs(this.steer) > 0.85 * lim * maxSteer ? Math.sign(this.steer) : 0;
      this.heldT = over && over === this.heldS ? Math.min(HELD[1], this.heldT + dt) : 0; this.heldS = over;
      // (and only with all four tyres carrying their share: up on rocks everything is as the obstacles were graded with)
      const even = this.wheels.every(wh => wh.N > 0.6 * wh.nStatic && wh.N < 1.5 * wh.nStatic); this.evenT = even ? Math.min(0.5, (this.evenT || 0) + dt) : 0;
      this.held = this.evenT / 0.5 * Math.max(0, (this.heldT - HELD[0]) / (HELD[1] - HELD[0])); }
    // Rear steering (a monster truck's second steering axle): the rear wheels turn against the fronts, all of their lock
    // at a crawl and none by REAR_STEER_OUT, so the truck pivots in its own length in the arena and is itself at speed.
    if (this.rig.rearSteer) {
      const want = -Math.max(-1, Math.min(1, input.steer)) * this.rearLockAt(Math.abs(this.fwdSpeed));
      this.rearSteer += Math.max(-1.6 * dt, Math.min(1.6 * dt, want - this.rearSteer));
    }
    if (this.tool) this.tool.step(dt);
    for (let i = 0; i < n; i++) this._sub(h, input);
    this.time += dt;
    if (this.zip > 0) this.zip -= dt;
    // readouts
    const m = this.m;
    this.speed = Math.hypot(this.v[0], this.v[1], this.v[2]);
    this.fwdSpeed = -(this.v[0] * m[6] + this.v[1] * m[7] + this.v[2] * m[8]);
    this.pitch = Math.asin(Math.max(-1, Math.min(1, -m[7])));
    this.roll = Math.atan2(m[1], m[4]);
    this.upY = m[4];
    let air = true; for (const wh of this.wheels) if (wh.contact) air = false;
    if (air && this.rig.tracks && (this.rig.tracks.rotor || this.tracks.fly)) air = false;      // (a helicopter in the air is where it belongs: no landing to brace for)
    if (!air) this.landT = this.airborne > LAND_AFTER && this.speed > AIR_FROM && !this.world.arena ? LAND_FOR : Math.max(0, this.landT - dt);
    this.airborne = air ? this.airborne + dt : 0;
    // sway bar reconnects itself at speed, as the real ones do
    if (this.sway && Math.abs(this.fwdSpeed) > SWAY_AUTO_MS) { this.sway = false; this.events.push({ type: "sway-auto" }); }
  }

  _sub(h, input) {
    if (this.tracks) return this.tracks.sub(h, input);
    const spent = Math.min(1, this.landT / 0.3);      // just landed from a jump (LAND_*)
    const m = this.m, p = this.p, v = this.v, w = this.w, W = this.wheels, world = this.world, r = this.r;
    const rx = m[0], ry = m[1], rz = m[2], ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8];
    const fx0 = -bx, fy0 = -by, fz0 = -bz;
    let Fx = 0, Fy = -this.mass * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0;
    const air = this.air, airN = Math.min(air, 1);
    const tcLow = this.tc === "4L", crawlOk = tcLow || this.kit.crawlHigh;
    const modeDef = MODES.find(o => o.id === this.mode) || MODES[0];
    const yw0 = r - this.cgH - this.cs;
    const uyS = Math.max(uy, 0.35);
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    let wade = 0; const wet = world.waters.length > 0 || world.sea != null;
    // road speed: 0 up to ROAD[0], 1 from ROAD[1]. Everything the track and rally side adds is scaled by it. (It starts
    // above the other road manners: the test driver takes runs at obstacles at up to 15 mph, and a brake or a tyre that
    // behaved differently there moved three obstacle grades out of 140.)
    const fastK = Math.max(0, Math.min(1, (Math.abs(this.fwdSpeed) - ROAD[0]) / (ROAD[1] - ROAD[0])));
    // Downforce: it presses the tyres on the road without adding weight to carry round the bend. It grows with the
    // square of the speed along the car (sideways, a wing is a barn door), thins with the air, and is shared between the
    // axles by where the wings are. In another rig's wake there is less of it.
    const down = this.aero ? Math.min(this.aeroMax * this.mass * G, this.aero * this.fwdSpeed * this.fwdSpeed * (this.sigma || 1)) * (1 - DRAFT_AERO * this.draft) : 0;

    // ---- 1. where each wheel meets the ground
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      const st = wh.front ? 1 : 0;
      // with turn assist working, the dragged inside rear lets the tail step out: the rear tyres track as if turned a little the other way
      const rs = st ? 0 : (this.pivotK > 0 ? -this.steer * PIVOT_TAIL * this.pivotK : 0) + this.rearSteer, wc = st ? cs : rs ? Math.cos(rs) : 1, wsn = st ? sn : rs ? Math.sin(rs) : 0;
      const fwx = fx0 * wc + rx * wsn, fwy = fy0 * wc + ry * wsn, fwz = fz0 * wc + rz * wsn;
      wh.fwx = fwx; wh.fwy = fwy; wh.fwz = fwz; wh.steer = st ? this.steer : this.rearSteer;
      const cx = p[0] + rx * wh.lx + ux * yw0 + bx * wh.lz, cy = p[1] + ry * wh.lx + uy * yw0 + by * wh.lz, cz = p[2] + rz * wh.lx + uz * yw0 + bz * wh.lz;
      // The tyre has width. The middle of the tread is tried at five points round its lower half and each shoulder at
      // three, so a tyre half on a rock rides on that half, with less rubber down and its footing off to that side, and one
      // run along a wall or a rut is pushed by it. The carcass gives a little (more aired down), so it settles over an
      // edge instead of balancing on it, and more of the tread reaches the ground.
      // (The shoulders are tried level with the ground the tyre last stood on, not square to the rig: a tyre leans with
      // the rig and still sits flat, its sidewalls taking up to TYRE_LEAN of tilt. Only a step or an edge under it shows.)
      let swx = rx * wc - fx0 * wsn, swy = ry * wc - fy0 * wsn, swz = rz * wc - fz0 * wsn; const hwd = this.tw * 0.4;
      if (wh.contact) { const nu = wh.nx * ux + wh.ny * uy + wh.nz * uz, k = Math.max(-TYRE_LEAN, Math.min(TYRE_LEAN, (wh.nx * swx + wh.ny * swy + wh.nz * swz) / Math.max(0.4, nu))); swx -= ux * k; swy -= uy * k; swz -= uz * k; }
      const rr = wh.gone ? r * 0.5 : wh.flat ? r * (this.runflat ? 0.94 : 0.86) : r - this.squash, rsh = rr, sunk = wh.sinkG;
      let b0 = -1e9, b0x = 0, b0y = 0, b0z = 0, bL = -1e9, bLx = 0, bLy = 0, bLz = 0, bR = -1e9, bRx = 0, bRy = 0, bRz = 0;
      for (let k = 0; k < 5; k++) {
        const s = SAMPLE_SIN[k] * rr, c = SAMPLE_COS[k] * rr;
        const qx = cx + fwx * s - ux * c, qy = cy + fwy * s - uy * c, qz = cz + fwz * s - uz * c;
        const need = (world.height(qx, qz) - sunk - qy) / uyS;
        if (need > b0) { b0 = need; b0x = qx; b0y = qy; b0z = qz; }
      }
      for (let k = 1; k < 4; k++) {
        const s = SAMPLE_SIN[k] * rsh, c = SAMPLE_COS[k] * rsh, mx = cx + fwx * s - ux * c, my = cy + fwy * s - uy * c, mz = cz + fwz * s - uz * c;
        let qx = mx - swx * hwd, qy = my - swy * hwd, qz = mz - swz * hwd, need = (world.height(qx, qz) - sunk - qy) / uyS;
        if (need > bL) { bL = need; bLx = qx; bLy = qy; bLz = qz; }
        qx = mx + swx * hwd; qy = my + swy * hwd; qz = mz + swz * hwd; need = (world.height(qx, qz) - sunk - qy) / uyS;
        if (need > bR) { bR = need; bRx = qx; bRy = qy; bRz = qz; }
      }
      const top = Math.max(b0, bL, bR), give = TYRE_WRAP0 + this.squash * TYRE_WRAP_AIR;
      const wL = Math.max(0, 1 - (top - bL) / give), w0 = Math.max(0, 1 - (top - b0) / give), wR = Math.max(0, 1 - (top - bR) / give), ws = wL + w0 + wR;
      wh.patch = ws / 3; wh.side = (wR - wL) / ws;      // how much of the tread is down (a third: one shoulder), and which way its footing is off centre
      const best = top - TYRE_WRAP * (top - (Math.max(bL, top - give) + Math.max(b0, top - give) + Math.max(bR, top - give)) / 3);
      const bpx = (bLx * wL + b0x * w0 + bRx * wR) / ws, bpy = (bLy * wL + b0y * w0 + bRy * wR) / ws, bpz = (bLz * wL + b0z * w0 + bRz * wR) / ws;
      wh.cPrev = wh.c;
      // the hub is where it is (it has weight now, and is moved by forces in section 2): the tyre is squashed by what is left
      const cc = wh.c, kt = wh.kt * (1 - TYRE_SOFT * airN), defl = best - cc + wh.nStatic / kt;
      wh.cx = cx + ux * cc; wh.cy = cy + uy * cc; wh.cz = cz + uz * cc;
      // water round this corner, whether or not the tyre is on the bottom: how far under the tyre's lowest point is, and the surface
      if (wet) { wh.subT = world.waterDepth(wh.cx, wh.cz, wh.cy - r); wh.wl = wh.subT > 0 ? world.wl : -1e9; if (wh.subT > wade) wade = wh.subT; } else wh.subT = 0;
      if (defl <= 0) { wh.contact = false; wh.N = 0; wh.Ft = 0; wh.Nu = 0; wh.cap = 0; wh.water = 0; wh.bPrev = undefined; continue; }
      wh.contact = true;
      { const dd = wh.bPrev === undefined ? 0 : Math.max(-4, Math.min(4, (best - wh.bPrev) / h - wh.zd)); wh.bPrev = best;
        // A tyre can only push so hard: past TYRE_MAX times its resting load it folds (a square edge or a wall met at
        // speed goes into it rather than throwing the rig), and the bump stop takes what is left, as it always did.
        const cap = wh.nStatic * TYRE_MAX, soft = kt * defl + wh.ct * dd;
        // a folded tyre is no spring: coming back out it returns only TYRE_BACK of what went in (a hard landing is spent, not bounced)
        wh.Ft = soft <= cap ? Math.max(0, soft) * (dd < 0 ? 1 - LAND_TYRE * spent * Math.min(1, -dd / TYRE_BACK_AT) : 1) : cap * (dd < 0 ? 1 - (1 - TYRE_BACK * (1 - LAND_TYRE * spent)) * Math.min(1, -dd / TYRE_BACK_AT) : 1); }
      const cg = Math.min(best, this.travel + 0.2);
      wh.px = bpx + ux * cg; wh.py = bpy + uy * cg; wh.pz = bpz + uz * cg;
      // the faster the rig goes the wider the patch of ground the tyre answers to: at speed it rides over the small
      // stuff, which pushes it up but does not shove it sideways or off its line
      world.normal(wh.px, wh.pz, TMPN, 0.3 + Math.min(NORMAL_WIDE, this.speed * 0.07));
      wh.nx = TMPN[0]; wh.ny = TMPN[1]; wh.nz = TMPN[2];
      // surface under the tyre
      const bd = world.boards.length ? world.board(wh.px, wh.pz) : null;
      wh.board = !!bd;
      wh.surf = world.surface(wh.px, wh.pz);
      wh.water = wh.subT > 0 ? Math.max(0, wh.wl - wh.py) : 0;
      if (wh.water > wade) wade = wh.water;
    }
    this.wade = wade;

    // ---- 2. springs, dampers, anti-roll bars -> load on each tyre
    // the front anti-roll (sway) bar: disconnected it is gone. A solid axle's bar is the lighter one, as fitted for real
    const trn = this.road.turn, eager = this.aidMode === 2 ? 0 : 1, arbF = this.sway ? 0 : W[0].k * (this.solidF ? ARB_SOLID : 0.9) * this.arbK * (trn ? 1 + (trn.bar[0] - 1) * eager : 1), arbR = W[2].k * 0.28 * this.arbK * (trn ? 1 + (trn.bar[1] - 1) * eager : 1);
    const aidS = AIDS * Math.max(0, Math.min(1, (this.speed - AID_FROM) / (AID_FULL - AID_FROM)));
    // At speed the tyre soaks up the small, quick stuff (washboard, stones): what the springs and dampers see is the
    // wheel's travel less up to TYRE_SOAK either side of where it was a moment (TYRE_TAU) ago. Slow moves and big hits
    // pass whole, and crawling it is off. The moment's delay would cost damping, so `soakD` gives that much back.
    // (What the tyre soaks up, the shock never sees: `hopS` is the shock's hold on the hub itself, and it has to be there wherever the soak is. It used to wake
    // at HOP_FROM, 3 m/s after the soak: between 9 and 18 mph nothing held the hubs of a short, stiff suspension, and on a flat road in a steady bend every low
    // car's tyres drummed on the pavement, their load going from nothing to double many times a second. A rig with a low range still wakes at HOP_FROM: obstacles are graded with one, taken at a run in high range too, and its long soft suspension never drummed.)
    const soak = TYRE_SOAK * aidS, hopS = Math.max(0, Math.min(1, tcLow || !this.own.road ? (this.speed - HOP_FROM) / 4 : (this.speed - HOP_HIGH) / 1.5));
    for (const wh of W) {
      const dev = wh.c - wh.cf; wh.cePrev = wh.ce;
      wh.ce = wh.c - Math.max(-soak, Math.min(soak, dev)); wh.cf += dev * Math.min(1, h / TYRE_TAU);
    }
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      const other = W[i ^ 1];
      const oc = other.ce, cdot = Math.max(-6, Math.min(6, (wh.ce - wh.cePrev) / h));
      // spring: an independent wheel works alone. A solid axle shares: the pair's average travel carries the load and
      // their difference is resisted only ROLL_SOLID as much, so the low tyre keeps weight on it far longer
      const g = Math.min(wh.ce, this.travel); let Fs = wh.k * g;
      if (wh.rf < 1) { const lim = -g * (1 - wh.rf) / (1 + wh.rf); let go = Math.min(oc, this.travel); if (go < lim) go = lim; Fs = wh.k * ((g + go) * 0.5 + wh.rf * (g - go) * 0.5); }
      // dampers are digressive, as real off-road shocks are: firm for body movement, then they blow off, so a sharp hit
      // at speed moves the wheel instead of throwing the rig (past the knee the force climbs a quarter as fast)
      const knee = cdot < 0 ? DAMP_KNEE_REB : DAMP_KNEE, av = Math.abs(cdot), dv = av <= knee ? av : knee + (av - knee) * DAMP_BLOW;
      let F = Fs + (wh.damp + wh.k * TYRE_TAU * aidS) * dv * (cdot < 0 ? -1.5 : 1);
      F += (wh.front ? arbF : arbR) * (Math.min(wh.ce, this.travel) - Math.min(oc, this.travel)) * 0.5;
      // Downforce presses on the body (section 6) and is carried at each corner by what a winged car has for it (packers,
      // bump rubbers, a third spring): at its ride height that carries the corner's share exactly, and it is stiff, so
      // the car neither sinks onto its belly at speed nor leans on its wings.
      if (wh.Na > 0) F += Math.max(0, wh.Na * (1 + (wh.ce - this.cs) / AERO_GIVE) + 2 * AERO_ZETA * Math.sqrt(wh.Na / AERO_GIVE * wh.nStatic / G) * cdot);
      if (wh.ce > this.travel) {
        const over = wh.ce - this.travel;
        // the tyre's own sidewall gives first (softly, for TYRE_GIVE of its radius), then the bump stop takes the hit
        const give = r * TYRE_GIVE * aidS;      // (crawling, the stop is as hard as it was)
        // the stop is rubber and foam, not a spring: coming off it fast it gives back only STOP_BACK of what it took, so a bottomed rig is not fired back up
        F += wh.k * (over < give ? TYRE_RATE * over : TYRE_RATE * give + BUMP_STOP * (over - give)) * (cdot < 0 ? 1 - (1 - STOP_BACK * (1 - LAND_STOP * spent)) * aidS * Math.min(1, -cdot / STOP_BACK_AT) : 1) + wh.damp * 2.5 * (cdot > 0 ? dv : 0);
        if (cdot > 2.2 && !wh.bottomed) { wh.bottomed = true; this._hit((cdot - 2.2) * 2.2, "landing"); if (this.harm) this.harm.land(this.wheels.indexOf(wh), cdot); }
      } else wh.bottomed = false;
      // The strut pushes the body up and the hub down with this much. (A shock in rebound can pull: it holds a wheel
      // that is dropping away, and the body comes down after it a little.)
      if (F < -0.4 * wh.nStatic) F = -0.4 * wh.nStatic;
      wh.Fh = F;
      // at speed a sharp hit is swallowed, not passed on: what one corner sends into the body past HIT_G times its
      // resting load is cut by HIT_SOFT, so a bump under one side lifts the rig rather than throwing it onto its door
      wh.Nc = 0;
      if (aidS > 0 && wh.contact) { const lim = (wh.nStatic + wh.Na) * HIT_G; if (F > lim) { wh.Nc = (F - lim) * HIT_SOFT * aidS; F -= wh.Nc; } }
      // The ground pushes on the tyre (wh.Ft, from how far it is squashed), not on the body. What of that runs up the
      // strut goes to the hub, which the spring then answers; the rest (a ledge's shove backwards, a side slope's
      // sideways) reaches the body through the links. At rest the two are the same and nothing has changed.
      const nd = wh.contact ? wh.nx * ux + wh.ny * uy + wh.nz * uz : 1;
      wh.N = wh.contact ? wh.Ft / Math.max(0.5, Math.min(1, nd)) : 0; wh.Nu = wh.N * nd;
      { const E = F - wh.Nu, ox = wh.cx - p[0], oy = wh.cy - p[1], oz = wh.cz - p[2], eX = ux * E, eY = uy * E, eZ = uz * E;
        Fx += eX; Fy += eY; Fz += eZ; Tx += oy * eZ - oz * eY; Ty += oz * eX - ox * eZ; Tz += ox * eY - oy * eX; }
      if (!wh.contact) continue;
      // grip here
      const sd = wh.board ? BOARD : SURFACES[wh.surf];
      let mu = sd.mu * (1 + sd.air * air);
      if (this.world.clay) { if (wh.surf === DIRT) mu *= this.world.clay.grip; else if (wh.surf === MUD) mu *= this.world.clay.mud; else if (wh.surf === ICE) mu *= this.world.clay.ice; }
      if (wh.surf === ROCK && !wh.board) mu *= this.rockMu;
      if (wh.surf < 8 && !wh.board) mu *= this.tread.g[wh.surf];      // the tyre type on this ground
      else if ((wh.surf === ICE || wh.surf === PACKED) && !wh.board) mu *= 0.6 + 0.4 * this.tread.g[SNOW];      // bare ice and packed snow: a tyre made for snow helps, less than it does in the soft
      if (sd.terrain && modeDef.matches.indexOf(sd.terrain) >= 0) mu *= 1.06;
      if (wh.water > 0.02 && wh.surf !== BED) mu *= 0.82;
      // What the tyre carries with it. Out of a creek the tread is wet for a few seconds: slick on rock, a little on dirt.
      // Mud packs the tread until wheelspin flings it out; a packed tyre is a slick, in the mud and on whatever comes after it.
      const roll = Math.abs(wh.vl);
      if (wh.water > 0.03) { wh.wet = 1; wh.clog = Math.max(0, wh.clog - 0.8 * h); }
      else wh.wet = Math.max(this.rain ? 0.7 : 0, wh.wet - h * (0.1 + roll * 0.035 + wh.spin * 0.05));
      if (wh.surf === MUD && !wh.board) wh.clog = Math.min(1, wh.clog + h * (this.mudTires ? 0.08 : 0.2) * (0.25 + Math.min(1, roll)));
      else wh.clog = Math.max(0, wh.clog - h * (0.02 + roll * 0.035));
      wh.clog = Math.max(0, wh.clog - h * wh.spin * (this.mudTires ? 0.5 : 0.2));
      if (!wh.board) {
        if (wh.surf === MUD) mu *= 1.1 - 0.28 * wh.clog;
        else { mu *= 1 - wh.clog * (wh.surf === ROCK ? 0.28 : 0.18); if (wh.water <= 0.02) mu *= 1 - wh.wet * (wh.surf === ROCK ? 0.2 : wh.surf === ASPHALT ? WET_ROAD[0] + (WET_ROAD[1] - WET_ROAD[0]) * Math.max(0, Math.min(1, (this.tread.pave - 0.8) / 0.65)) + WET_PLANE * Math.max(0, Math.min(1, (roll - 22) / 30)) : sd.soft < 0.2 ? 0.1 : 0); }
      }
      // (deep water takes weight off the tyres by floating the rig: section 6)
      // a tyre standing on one shoulder has less rubber down
      if (!wh.board) mu *= PATCH_MIN + (1 - PATCH_MIN) * Math.min(1, (wh.patch - 1 / 3) * 1.5);
      const drop = wh.board ? 0.1 : wh.surf === MUD && this.mudTires ? -0.08 : sd.drop;
      mu *= 1 - drop * Math.min(1, wh.spin / 4);
      if (this.discs && input.brake > 0) mu *= 1 + BIG_BRAKES[1] * input.brake * fastK;      // (finer anti-lock: they hold the tyre nearer to its best)
      if (wh.flat) mu *= wh.gone ? 0.35 : this.runflat ? 0.86 : 0.55;      // (gone: a derby can take the whole wheel off, and the corner rides on its hub)
      // an oil slick on the ground (js/slicks.js): a good deal less grip for any tyre on it, least at speed, and not much for a moment after.
      // The first tyre to meet it at any speed lets go before the others, and the rig starts to come round: a little if it is rolling straight
      // through, a lot if its tyres were busy turning, braking or pulling. From there the grip that is left decides how far it goes.
      if (wh.oil > 0 || world.slicks && world.slicks.length || world.spill && world.spill.length) {
        const was = wh.oil || 0; mu *= oilGrip(world, wh, h, roll);
        if (wh.oil > 0.5 && was < 0.3 && roll > 6 && !(this.time - this.slid < 1.5)) { this.slid = this.time; const busy = Math.min(1, Math.abs(input.steer) * 2 + Math.max(input.brake, 0) * 0.6 + Math.abs(input.drive) * 0.3); this.w[1] += (Math.abs(this.w[1]) > 0.05 ? Math.sign(this.w[1]) : wh.lx < 0 ? 1 : -1) * Math.min(OIL.turn, roll * 0.085) * (0.5 + 0.5 * busy) * wh.oil; }
      }
      if (wh.surf === ASPHALT && !wh.board) mu *= this.pave * (trn && wh.front ? 1 + (trn.front - 1) * fastK * eager : 1);
      else if (wh.surf === SAND && this.rig.sand && this.tread.id === "sand") mu *= this.rig.sand / 1.7;      // the buggy's paddles are bigger than the catalogue's
      else if (this.rig.loose && (wh.surf === DIRT || wh.surf === GRAVEL)) mu *= this.rig.loose;      // gravel rally tyres
      if (this.suck) mu *= FAN_MU;      // the Roadster's fans (FAN_G, below)
      // wings (`down`, above): this corner's share of the downforce (wh.Na). It reaches the tyre through the strut (section 2).
      wh.Na = down * (wh.front ? this.road.aeroF : 1 - this.road.aeroF) * 0.5;
      // A tyre grips a little less for each pound the harder it is pressed, so the weight a bend, the brakes or the
      // throttle moves onto two tyres costs more grip than the other two gain. That is what makes roll stiffness, a low
      // centre of gravity and a wide track matter, and the end of the rig carrying more of the roll slide first.
      // (LOAD_EVEN gives back what a rig cornering on its own springs loses, so the published grip figures hold.)
      if (fastK > 0) mu *= 1 + fastK * (LOAD_EVEN - LOAD_SENS * Math.max(-0.7, Math.min(1.6, wh.N / (wh.nStatic + LOAD_AERO * wh.Na) - 1)));
      wh.muNow = (wh.surf === ASPHALT ? Math.min(mu, this.upright) : mu) * (1 + wh.Na / wh.nStatic);      // what the tyre can do per pound of the rig's own weight on it (steering and stability control size themselves on this)
      wh.mu = mu; wh.cap = mu * wh.N * r;
    }

    // the hubs move: the tyre (and a rock under the axle, section 5b) pushes each one up, its spring and shock push it down
    for (const wh of W) {
      wh.zd = Math.max(-12, Math.min(12, wh.zd + (wh.Nu + wh.lift - wh.Fh) / wh.um * h));
      // what the tyre soaks up the spring and shock never see (section 2), so nothing would stop the hub shaking on its tyre: the quick part of its movement is damped here
      wh.zs += (wh.zd - wh.zs) * Math.min(1, h / TYRE_TAU); if (hopS > 0) wh.zd -= (wh.zd - wh.zs) * Math.min(0.5, 2 * HOP_ZETA * wh.hop * h * hopS); wh.c += wh.zd * h; wh.lift0 = wh.lift; wh.lift = 0;
      const lo = -wh.ext, hi = this.travel + HUB_OVER;      // full droop (a beam axle reaches a tyre down further as the other comes up), and as far into the bump stop as it can be driven
      if (wh.c < lo) { wh.c = lo; if (wh.zd < 0) wh.zd = 0; } else if (wh.c > hi) { wh.c = hi; if (wh.zd > 0) wh.zd = 0; const up = wh.Nu + wh.lift0; if (up > wh.Fh) wh.Fh = up; }      // metal to metal: what the tyre takes goes straight into the body
    }

    // ---- 3. drive: how much each tyre is asked to push
    const fwd = v[0] * fx0 + v[1] * fy0 + v[2] * fz0;
    const drive = this.stalled > 0 ? 0 : input.drive;       // -1..1, signed along the rig
    const brake = Math.max(input.brake, 0);
    // Brake and gas together at a standstill, on the level, in high range (in low range, on a climb or with trail control
    // working, two feet are for holding the rig on an obstacle, as ever). With launch control on the rig is held with its
    // revs up and its boost built (launch 1), and when the brake comes off it leaves with exactly the torque its tyres
    // can take (launch 2), whatever the traction control switch says. With it off the front brakes hold the rig and the
    // rear tyres are free to spin: a burnout, and no help when the brake is let go.
    { const firm = q => !q.contact || q.surf === ASPHALT || q.surf === DIRT || q.surf === GRAVEL || q.surf === GRASS;      // (on rock, sand, mud and snow two feet stay what they were: spinning a tyre against the brake)
      const both = brake > 0.5 && drive > 0.5 && !input.reverse && !this.crawl && this.tc !== "4L" && !this.winch && !this.box.neutral && firm(W[0]) && firm(W[1]) && firm(W[2]) && firm(W[3]);
      const stage = both && Math.abs(fwd) < (this.burn ? 3 : 1.5) && Math.abs(fy0) < 0.14;
      if (this.launch === 1) { if (drive <= 0.5 || !this.launchOn) this.launch = 0; else if (brake < 0.2) { this.launch = 2; this.launchT = 0; this.events.push({ type: "launch", go: true }); } }
      else if (this.launch === 2) { this.launchT += h; if (drive < 0.4 || brake > 0.2 || Math.abs(fwd) > LC_END || this.launchT > 8 || (this.launchT > 1.5 && fwd < 1)) this.launch = 0; }
      else if (stage && this.launchOn) { this.launch = 1; this.events.push({ type: "launch", go: false }); }
      this.burn = stage && !this.launchOn && this.launch === 0; }
    // grip under power on pavement, wheel straight, high range (road.js PULL): wide tires at drag pressures, or a tall tread that squirms
    { const k = tcLow || Math.abs(drive) <= 0.02 || brake > 0.05 || input.handbrake ? 0 : 1 - Math.min(1, Math.abs(input.steer) / 0.15); for (const wh of W) { wh.bite = wh.surf === ASPHALT ? 1 + (this.road.bite - 1) * k : 1; wh.cap *= wh.bite; } }
    const rwd = this.tc === "2H" || this.burn, go = this.launch === 2, aidMode = this.aidMode;
    let vd = 0, nd_ = 0;
    for (let i = this.tc === "2H" ? 2 : 0; i < 4; i++) { vd += Math.abs(W[i].vl) + W[i].spin; nd_++; }
    vd /= nd_;
    const dmg = this.zip > 0 ? 0 : this.damage;
    const hurt = dmg > 66 ? 0.72 : dmg > 33 ? 0.88 : 1;
    const ratio = tcLow ? this.low : 1, gk = this.gearing;
    const paved = world.meta && (world.meta.paved || world.meta.free), vlim0 = tcLow ? 15 * 2.72 / this.low * (this.ev ? 1.3 : 1) / gk : paved ? (this.rig.vmax ? this.rig.vmax * Math.cbrt(Math.max(0.5, this.power / (this.rig.kw * 850))) : 0) || Math.max(62, 20 + Math.sqrt(this.power / 1000) * 2.65) : 62;
    // The most the engine can push with right now: its torque and its power at the revs this gear puts it at (the curve in
    // powertrain.js, the gear in gearbox.js), through the range. Power builds toward the redline and falls back at a change.
    // (Regear and tyre size, `gk`: every gear tops out that much sooner or later. Geared deep enough that top gear runs
    // out of revs before the rig's own top speed, the redline in top gear is the new top speed.)
    // (`limit`: a truck's speed limiter, on any ground. It is not its top gear: the gears stay spread for the speed the power would reach.)
    const boxTop = tcLow ? vlim0 : this.redV || Math.max(50, paved ? vlim0 : 0) / gk, vfree = tcLow || gk === 1 && !this.redV || !this.box.K ? vlim0 : Math.min(vlim0, this.box.vr(this.box.gears, boxTop)), vlim = this.rig.limit ? Math.min(vfree, limiter(this.rig, this.power)) : vfree, vmost = this.box.backing ? Math.min(vlim, REV_MS / gk) : vlim, pl = (this.box.rev = !!input.reverse, this.box.lc = this.launch > 0, this.box.pull(this.curve, Math.abs(vd), boxTop, this._pull, tcLow));
    const Fall = Math.min(this.tq * ratio / r * pl[0], this.power * pl[1] / Math.max(vd, 0.6));
    // (Part of what `shareOf` holds back is what spins up the engine, shafts and wheels as the rig gains speed. Leaning on a hill nothing is being
    // spun up, so the more of the push the climb takes, the more of that comes back: CLIMB_EFF.)
    { const k = tcLow || this.box.loose && this.aidMode === 2 ? 1 : shareOf(this.road, this.box.loose, Math.abs(fwd)), up = drive > 0 ? this.mass * G * Math.max(0, -this.m[7] - CLIMB_EFF[1]) : 0;
      this.share = k >= 1 ? k : k + (1 - k) * CLIMB_EFF[0] * Math.min(1, up / Math.max(1, Fall)); }
    const Fraw = Fall * this.share;
    let Fmax = Fraw * pl[2] * hurt * this.altK;
    this._cap = this.power * this.share * hurt * this.altK;
    // The Tumbler's jet: with the pedal on the stop it lights, and doubles the power and the torque.
    this.jetOn = (!!this.rig.jet || this.rocket || this.afterburner) && drive > 0.96 && this.stalled <= 0 && this.launch !== 1 && !this.burn;
    if (this.jetOn) Fmax *= 2;
    if (this.suck) Fmax *= 1 + (FAN_F - 1) * Math.max(0, Math.min(1, (1 - this.upY) / 0.4));
    // Nitrous: while the shot lasts, half as much force again, on the pedal or off the line.
    if (this.nitro > 0) Fmax *= NITRO_GAIN;
    // On a paved circuit a rig runs to the top speed its power would give it (the trails hold everything to 62 m/s).
    Fmax *= Math.max(0, Math.min(1, (vmost - vd) / 2));
    // throttle feel by terrain mode
    let expo = this.mode === "rock" ? 1.7 : this.mode === "slippery" ? 1.5 : this.mode === "sand" ? 0.8 : 1.15;
    // Up to speed on pavement in high range the pedal answers as a road car's does: most of the engine by three quarters of the way down. On the trail, and in a bend or a slide, it stays as fine as it was.
    if (!tcLow && !this.box.loose && this.mode === "auto" && !this.fine) expo += (ROAD_PEDAL[0] - expo) * Math.max(0, Math.min(1, (Math.abs(fwd) - ROAD_PEDAL[1]) / ROAD_PEDAL[2])) * (1 - Math.min(1, Math.abs(input.steer) / 0.3));
    const thr = Math.pow(Math.abs(drive), expo), dir = drive < 0 ? -1 : 1;
    // The pedal's first touch (BASE_GAS) asks for a pace, not a push: about 5 mph in low range and 10 mph in high.
    // The engine gives what that pace needs, up hill or on the flat. Travel past the first touch adds real throttle
    // on top; easing back to the first touch lets the rig coast down to the base pace again.
    const dAbs = Math.abs(drive), over = Math.max(0, (dAbs - BASE_GAS) / (1 - BASE_GAS));
    let Fd = 0;
    if (dAbs > 0.02) {
      const vB = BASE_MS[tcLow ? 0 : 1] * Math.min(1, dAbs / BASE_GAS);
      const err = vB - fwd * dir, top = Math.min(Fmax, this.mass * G * (tcLow ? 0.62 : 0.34));
      this.baseI = over > 0 ? 0 : Math.max(0, Math.min(top * 0.6, (this.baseI || 0) + err * this.mass * 2 * h));
      // down a hill the engine holds that pace against the slope too (the same engine braking as with the feet off)
      const ebD = Math.max(0, -fy0 * dir) * (tcLow ? EB_LOW : EB_HIGH) * Math.max(0, 1 - over * 4);
      const gov = Math.max(-this.mass * G * (0.07 * Math.max(0, 1 - over * 4) + ebD), Math.min(top, err * this.mass * 6 + this.baseI - this.mass * G * ebD));
      this.resp = this.respT ? this.resp + (over - this.resp) * Math.min(1, h / this.respT) : over;
      if (this.boostT) this.boost += (this.resp - this.boost) * Math.min(1, h / (this.resp > this.boost ? this.boostT : 0.2));
      const push = Math.min(over, this.resp) * (this.boostT ? 0.62 + 0.38 * Math.min(1, this.boost / Math.max(0.05, this.resp)) : 1);
      Fd = Math.min(Fmax, gov + Math.pow(push, expo) * Fmax) * dir;
    } else { this.baseI = 0; this.resp = 0; if (this.boostT) this.boost *= Math.max(0, 1 - h / 0.2); }
    // idle creep and engine braking: with your feet off, the rig settles to a walking pace
    // on a friend's winch line with your feet off (tie.js), the driver has it out of gear while the line pulls: held back by its engine, it would drag the rig that is winching it instead
    const led = this.strap2 && this.strap2.max !== undefined && this.strap2.tension > 300 && Math.abs(input.drive) < 0.02;
    if (this.stalled <= 0 && brake < 0.05 && !this.box.neutral && !led) {      // (in neutral nothing creeps and nothing holds back: the rig rolls free)
      const gearDir = input.reverse ? -1 : 1;
      const vIdle = (tcLow ? 0.8 : 1.7) * gearDir;
      const along = fwd;
      // Down a hill the engine holds the rig back against the slope itself: nearly all of it in low range (a walking
      // pace down anything the tyres can hold), some of it in high range (the rig gathers speed, slowly).
      const down = Math.max(0, -fy0 * gearDir), ff = down * (tcLow ? EB_LOW : EB_HIGH);
      // On the level, high range: what the engine itself holds back with the feet off. Its drag grows with its revs and is
      // multiplied by the gear, so it is strong in a low gear near the redline and faint in top (drop a gear, in the
      // manual mode, to slow for a bend or hold a descent). A diesel holds more; electric motors regenerate at one rate.
      const bx = this.box, eb = this.ev ? EB_EV : Math.min(EB_MAX, EB_MIN + (this.eng.fuel === "diesel" ? 1.3 : 1) * EB_REV * bx.x * bx.x / Math.max(4, Math.abs(fwd)));
      this.eb = eb;
      const most = this.mass * G * Math.min(0.92, (tcLow ? 0.5 : eb) + ff), creep = this.mass * G * (tcLow ? 0.22 : 0.07);
      let Fi = (vIdle - along) * this.mass * (tcLow ? 1.6 + EB_GAIN * Math.min(1, down * 4) : 1.6) - gearDir * this.mass * G * ff;
      // Held in a turn, it leaves the tyres some grip to turn with. In low range the engine alone could use all of it: down a
      // steep hairpin, with the pedal dabbed, the front tyres slid straight on at full lock.
      let lim = 0, least = Infinity; for (const wh of W) { if (wh.contact) lim += wh.mu * wh.N; least = Math.min(least, wh.contact ? wh.N : 0); }
      // From a jog that goes for any turn of the wheel, at once: let off the gas at 8 mph in low range down a hill and the engine
      // took every bit of grip the tyres had, so for a second and a half the rig went straight on, whatever the wheel did.
      // Only down a hill and with all four wheels pressed down: with one light, on an obstacle, the engine keeps its whole hold.
      const turn = Math.max(0, Math.min(1, (Math.abs(this.steerIn) - EB_WHEEL[0]) / EB_WHEEL[1])) * Math.max(0, Math.min(1, (Math.abs(fwd) - EB_JOG[0]) / EB_JOG[1])) * Math.max(0, Math.min(1, (down - EB_DOWN[0]) / EB_DOWN[1]))
        * Math.max(0, Math.min(1, (least * 4 / (this.mass * G) - EB_FIRM[0]) / EB_FIRM[1]));
      const hold = most + (Math.min(most, Math.max(this.mass * G * ff * 1.1, lim * (1 - EB_TURN))) - most) * Math.max(this.held, turn);
      if (gearDir > 0) Fi = Math.max(-hold, Math.min(creep, Fi)); else Fi = Math.max(-creep, Math.min(hold, Fi));
      if (thr < 0.02) Fd = Fi; else if (Fi * dir > Math.abs(Fd)) Fd = Fi;
    }
    // a change down that put the engine past its redline (manual mode, gearbox.js): it holds the rig back hard until the
    // speed is down to the top of that gear
    if (this.box.over > 0 && Math.abs(fwd) > 0.5) Fd = -Math.sign(fwd) * this.mass * G * OVER_REV_G * this.box.over;
    if (this.box.e < 1) Fd *= this.box.e;      // the clutch pedal: as much as it grips, either way
    if (this.launch === 1) Fd = 0;      // held for a launch: the engine is on its launch revs and nothing reaches the wheels yet
    // trail control (Crawl Control on a Toyota): low range only. It holds a walking pace up hill and down with no
    // pedal, and brakes each wheel that starts to slip so the drive goes to the tyres that still have grip.
    // The gas pedal can ask for more; the brake pedal takes over while it is held.
    let crawling = false;
    if (this.crawl && crawlOk && this.stalled <= 0 && brake < 0.05) {
      const gearDir = input.reverse ? -1 : 1, vT = CRAWL_MS[this.crawlSpeed] * gearDir, err = vT - fwd;
      const lim = this.mass * G * 0.75;
      this.crawlI = Math.max(-lim, Math.min(lim, this.crawlI + err * this.mass * 2.2 * h));
      let Fc = Math.max(-lim, Math.min(Math.min(Fmax, lim * 1.2), err * this.mass * 5 + this.crawlI));
      if (gearDir < 0) Fc = Math.max(-Math.min(Fmax, lim * 1.2), Math.min(lim, err * this.mass * 5 + this.crawlI));
      if (!(thr > 0.02 && dir === gearDir && Fd * dir > Fc * gearDir)) { Fd = Fc; crawling = true; }
    } else this.crawlI = 0;
    this.crawling = crawling;
    // trail turn assist: near full lock at low speed the inside rear brake drags, and the rig pivots round that wheel.
    // Needs four-wheel drive and both lockers open (a locked axle would fight it).
    const lockFrac = Math.abs(this.steer) / (this.rig.steer * Math.PI / 180);
    const pivot = this.turnAssist && this.tc !== "2H" && !this.frontLock && !this.rearLock && Math.abs(fwd) < TURN_ASSIST_MS && lockFrac > 0.55
      ? Math.min(1, (lockFrac - 0.55) / 0.25) : 0;
    if (thr > 0.02 || crawling) this.pivotT = PIVOT_HOLD; else if (this.pivotT > 0) this.pivotT -= h;      // (between dabs of the pedal it holds on: let go each time, the turn opened up again)
    this.pivoting = pivot > 0 && this.pivotT > 0 && brake < 0.05;
    // the brake's drag, and the engine pushing that much harder against it so the rig keeps its pace
    const pivotF = this.pivoting ? 0.3 * this.mass * G * pivot * (thr > 0.02 || crawling ? 1 : 0) : 0;
    this.pivotK = this.pivoting ? pivot : 0;
    if (pivotF) Fd += (Fd < 0 ? -1 : 1) * pivotF * 0.85;
    this.drive = Fd;
    let T = Math.abs(Fd) * r; const sgn = Fd < 0 ? -1 : 1;
    // Road manners: above a jog every rig drives as a car with traction and stability control does. `aid` fades them in
    // (none while crawling, so wheelspin, lifted wheels and slides off a ledge are as they were).
    const aid = AIDS * Math.max(0, Math.min(1, (Math.abs(fwd) - AID_FROM) / (AID_FULL - AID_FROM)));
    this.aid = aid;
    // The driver's switch (aidMode): Sport lets the driven tyres turn about TC_SPORT[1] m/s faster than the road before it
    // holds the engine back; Off does nothing at all. A launch (go) uses it at any speed and in any mode.
    // On loose ground a rig that drives its rear wheels alone, or a road car with a centre differential, spins round on its own power long before `aid`
    // is awake (a light buggy with a V8 at 11 mph), so with the switch On theirs wakes at a jog (TC_LOOSE). On pavement only a rear-drive rig that is turning, so launches and burnouts stay as they are. Not on sand, where the spin is the drive. A trail rig in four-wheel drive keeps its wheelspin: it needs it to climb.
    const dirt = [W[2], W[3]].every(wh => wh.surf !== ASPHALT && SURFACES[wh.surf].terrain !== "S"), road = !dirt && rwd && W[2].surf === ASPHALT && W[3].surf === ASPHALT;
    // Unless it has been built up to far more power than it weighs for (TC_WILD): that spins round in four-wheel drive as well.
    const wild = this.tc === "4H" ? Math.max(0, Math.min(1, (this.power / this.mass - TC_WILD[0]) / (TC_WILD[1] - TC_WILD[0]))) : 0;
    const loose = aidMode === 0 && (dirt && (rwd || this.road.split && this.tc === "4H" || wild > 0) || road) ? Math.max(0, Math.min(1, (this.speed - TC_LOOSE[0]) / (TC_LOOSE[1] - TC_LOOSE[0]))) * (dirt ? rwd || this.road.split ? 1 : wild : Math.max(0, Math.min(1, Math.max((Math.abs(input.steer) - 0.1) / 0.3, (Math.abs(w[1]) - 0.1) / 0.3)))) : 0;
    // Pulling away on pavement in high range, with the switch On: the real systems are at work from the first turn of the wheels. Ours woke at 9 mph,
    // by when the tyres had been spun up 20 mph past the road and the engine had been through first gear without the rig going anywhere.
    const off = !(this.fine && Math.abs(input.steer) > 0.3) && (go ? !rwd : aidMode === 0) && !tcLow && W[2].surf === ASPHALT && W[3].surf === ASPHALT && (rwd || W[0].surf === ASPHALT && W[1].surf === ASPHALT) ? 1 : 0;
    // (Sport on pavement is awake from a standstill too, with the slip Sport allows: it used to wake with the other aids between 9 and 22 mph, so below that Sport was Off,
    // and 1,000 hp out of a hairpin at 14 mph spun both tyres to three times road speed)
    const tcA = go ? 1 : aidMode === 2 || this.burn ? 0 : Math.max(aid, loose, off, aidMode === 1 && !tcLow && W[2].surf === ASPHALT && W[3].surf === ASPHALT ? 1 : 0);
    const hardR = W[2].surf === ASPHALT && W[3].surf === ASPHALT, slack = trn && hardR ? trn.sport : TC_SPORT[0];
    if (tcA > 0) {
      // traction control: the engine is held to what the driven tyres have left after cornering, so power cannot spin the rig
      let cap = 0;
      for (let i = rwd ? 2 : 0; i < 4; i++) { const wh = W[i]; if (!wh.contact) continue; const lim = wh.mu * wh.N * wh.bite, fy = Math.min(Math.abs(wh.fyWant || 0), 0.92 * lim); cap += Math.sqrt(lim * lim - fy * fy) * r; }
      const full = cap;
      // (a tyre that is already spinning does not stop when the torque is only brought down to what it can hold:
      // it has to be given less than that until it catches, as a real system does)
      // (on pavement the harder the tyres are spinning the more it takes away: with a big engine's flywheel behind them in a low gear, a tenth under was letting them spin for seconds)
      if (!go) cap *= 1 - (W[2].surf === ASPHALT && W[3].surf === ASPHALT ? Math.min(TC_BITE_MOST, TC_BITE_ROAD * (1 + (aidMode === 0 ? 0.6 * (this.spinMax || 0) : 0))) : TC_BITE) * Math.min(1, (this.spinMax || 0) / 2);
      if (off) cap += (full * (1 + TC_AWAY[0] * Math.max(-1, Math.min(1, 1 - (this.spinMax || 0) / TC_AWAY[1]))) - cap) * Math.max(go ? 1 : 1 - aid, 1 - Math.min(1, Math.abs(input.steer) / 0.15));
      if (go && !off) cap *= LC_GRIP; else if (aidMode === 1 && !go) cap *= 1 + slack * Math.max(-1, Math.min(1, 1 - (this.spinMax || 0) / TC_SPORT[1]));
      if (T > cap) { T += (cap - T) * tcA; this.tcCut = true; } else this.tcCut = false;
    } else this.tcCut = false;
    // Running wide: the wheel held at its stop and the foot in, the front tyres have nothing more to turn with, and every bit of
    // speed the engine adds opens the circle. Stability control takes the speed the rig had when the wheel got there, lets it
    // gain nothing on that, and from WIDE_T on brings it down by WIDE_DEC, with the engine first and then a little brake (`wideB`).
    // Only above the pace obstacles are taken at (WIDE_MS, 11 to 15 mph: at 18 mph on dirt the gas leaves the front tyres so little that a rig goes straight on; on pavement WIDE_MS_ROAD), only with the gas down, not for a flick, and not while the tail is out: that is the driver's slide.
    // Aids On only. Not with wings doing the holding (there speed is what turns the car), nor on loose ground with rear wheels that steer more the slower it goes (the Grave Digger); on pavement that rig gets it above the speed those wheels let go at (WIDE_MS_REAR).
    { const st = input.steer, side = Math.sign(st); this.wideK = 0; this.wideB = 0; this.wideE = Math.max(0, this.wideE - h / WIDE_BACK); let hardN = 0; for (const wh of W) if (wh.contact && wh.surf === ASPHALT) hardN++;
      const hard = hardN >= 2 ? 1 : 0, ms = !hard ? WIDE_MS : this.rearOn ? WIDE_MS_REAR : WIDE_MS_ROAD;
      // on loose ground tyres that are pulling have that much less to steer with, so the same foot gives less as the wheel goes over (LOOSE_GAS)
      if (hardN < 2 && aidMode === 0 && !go && !this.burn && !this.rig.pod && !this.wideOwn) T *= 1 - LOOSE_GAS[0] * Math.max(0, Math.min(1, (fwd - ms[0]) / (ms[1] - ms[0]))) * Math.max(0, Math.min(1, (Math.abs(st) - LOOSE_GAS[1]) / LOOSE_GAS[2]));
      if (Math.abs(st) < WIDE_AT || side !== this.wideS || input.handbrake || brake > 0.05 || fwd < ms[0]) { this.wideT = 0; this.wideS = side; this.wideV = fwd; }
      else { this.wideT += h; this.wideV = Math.min(this.wideV, Math.max(fwd, this.wideV - 1)) - (this.wideT > WIDE_T[hard] ? WIDE_DEC[hard] * h * Math.max(0, Math.min(1, (WIDE_LOW[0] - Math.abs(W[0].lx - W[1].lx) / 2 / this.cgH) / WIDE_LOW[1])) : 0);      // (brought down only as far as the rig is tall for its width: a Wrangler's stability control brakes it out of a bend it would tip in, a Supra's or a 911's holds the engine back and leaves the speed it is cornering at alone)
        if (aidMode === 0 && !this.wideOwn && !go && !this.burn && !this.rig.pod && (hard || !this.rearOn) && thr > 0.05) {
          const tail = Math.abs(Math.atan2(v[0] * rx + v[1] * ry + v[2] * rz, fwd)), over = fwd - this.wideV,
            k = Math.max(0, Math.min(1, (this.wideT - 0.15) / 0.2)) * Math.min(1, (fwd - ms[0]) / (ms[1] - ms[0])) * Math.max(0, Math.min(1, 2 - tail / WIDE_TAIL)) * Math.max(0, Math.min(1, (WIDE_AERO[1] - Math.max(W[0].muNow || 1, W[1].muNow || 1)) / (WIDE_AERO[1] - WIDE_AERO[0])));
          this.wideK = k * Math.max(0, Math.min(1, over / 0.4)); this.wideB = k * WIDE_BRAKE[hard] * Math.max(0, Math.min(1, (over - 0.4) / 0.8));
          this.wideE = Math.max(this.wideE, this.wideK); T *= 1 - this.wideK; if (this.wideK > 0.3) this.esc = Math.max(this.esc, 0.1); } } if (this.rearOn) T *= 1 - Math.max(0, this.wideE - this.wideK);      // (1,450 hp come back over WIDE_BACK when the wheel is let go: at once, they swung the truck the other way)
    }
    // What share of the engine's full figures at these revs is reaching the wheels, for the horsepower and torque readout
    // (output(), below): the foot, a turbo still building, thin air, damage, a gear change, traction control and
    // Nitrous are all in it. Holding the rig back is not making power. Jets, thrusters and the Roadster's fans push by
    // themselves, so theirs is not the engine's.
    this.engF = Fd * (input.reverse ? -1 : 1) > 0 ? Math.min(T / r, Fmax) / Math.max(1, Fraw) / (this.jetOn ? 2 : 1) / (this.suck ? 1 + (FAN_F - 1) * Math.max(0, Math.min(1, (1 - this.upY) / 0.4)) : 1) : 0;
    if (this.launch === 1 && this.box.kind === "auto") this.engF = this.load * hurt * this.altK;      // held on the brake, a converter's engine is working against it; a clutch is in
    this.engV = vd; this.engLow = ratio; this._push = T / r;
    // roll mitigation: as the inside tyres go light the outside ones give up some side grip, so on its own tyres a rig
    // slides wide before it trips over them (a slope, a ledge or a rut can still put it on its side)
    let guard = 1;
    // (the second part, a rig already up on two wheels, reaches down to a jog: TIP_SLOW. Below the speed where the other
    // aids wake, a narrow rig turned hard across rough rock at 12 to 20 mph was still tipping onto its side.)
    // Only with the wheel turned: driven straight up a cross-axle climb a rig rocks from side to side on two wheels
    // too, and there the side grip is what holds its line (with the real gear ratios 4 low passed 2.5 m/s on the
    // test climb and the locked rig slid off it at 3 m).
    const aidTip = Math.max(aid, AIDS * Math.max(0, Math.min(1, (Math.abs(fwd) - TIP_SLOW[0]) / (TIP_SLOW[1] - TIP_SLOW[0]))) * Math.max(0, Math.min(1, (Math.abs(this.steerIn) - TIP_TURN[0]) / (TIP_TURN[1] - TIP_TURN[0]))));
    if (aidTip > 0) { const nl = W[0].N + W[2].N, nr = W[1].N + W[3].N, ltr = Math.abs(nl - nr) / (nl + nr + 1), k = Math.max(0, Math.min(1, (ltr - ROLL_FROM) / (ROLL_FULL - ROLL_FROM))); guard = 1 - ROLL_CUT * aid * k * k * (3 - 2 * k);      // (rollover control is not on the driver's switch: like the anti-lock brakes it stays on in Sport and Off)
      // and once it is up on two wheels and still going over, they give up most of the rest: it slides and drops back
      const m = this.m, rollNow = Math.atan2(m[1], m[4]), rate = (rollNow - (this.rollSub === undefined ? rollNow : this.rollSub)) / h, tip = Math.abs(rollNow) + TIP_LEAD * Math.max(0, rate * (rollNow < 0 ? -1 : 1));
      this.rollSub = rollNow;
      if (ltr > 0.5 && tip > TIP_FROM) { const q = Math.min(1, (tip - TIP_FROM) / (TIP_FULL - TIP_FROM)); guard = Math.min(guard, 1 - TIP_CUT * aidTip * q * q * (3 - 2 * q)); } }
    else this.rollSub = undefined;
    // the grip is taken away at once and given back slowly (GUARD_BACK s): given back as fast as it was taken, the rig
    // rocked on its outside tyres at the limit, grip coming and going about once a second, and weaved through a long bend
    { const gp = this.guardF === undefined ? 1 : this.guardF; guard = this.guardF = guard < gp ? guard : gp + (guard - gp) * Math.min(1, h / GUARD_BACK); }
    // traction-control strength: the rig brakes a spinning wheel to push drive across an open axle
    const matched = W.some(wh => wh.contact && SURFACES[wh.surf].terrain && modeDef.matches.indexOf(SURFACES[wh.surf].terrain) >= 0);
    let tbr = this.mode === "auto" ? 1.7 : matched ? 2.6 : 1.35;
    // The right mode for soft ground also holds the throttle, as Mud, Sand and Snow modes do in a real rig: the tyres may
    // turn a little faster than the ground, enough to clear the tread, and no more. Free to spin they dig their own hole.
    const hold = matched && this.kit.tcs && this.mode !== "rock" ? MODE_SPIN : Infinity;
    if (!this.kit.tcs && !this.spool) tbr = 1;      // no traction control: an open axle pulls only as hard as its lighter tyre
    if (this.lsd) tbr = Math.max(tbr, 2.8);
    if (this.kit.tv) tbr = Math.max(tbr, 4.5);      // a motor for each wheel sends the torque to the tyre with grip
    if (this.crawl && crawlOk) tbr = Math.max(tbr, 4.5);
    // One side on snow, mud or grass and the other on the road: there the differentials and the wheel motors a rig left the factory with
    // do their work with the full kit too, and a road car's traction control brakes the rear wheel that spins (EDIFF). Drive on one side
    // pulls the nose round to the other, so that lets go as the car starts to turn further that way than the wheel asks (over EDIFF_YAW).
    // Where both sides have the same grip nothing changes: the slides and the launches were tuned there.
    const own = this.own, swing = -this.w[1] - fwd * Math.tan(this.steer) / (this.a + this.b);      // to the right, rad/s
    const share = (a, L, R) => {
      const most = own.tv ? EDIFF : a && own.road && this.kit.tcs && aidMode === 0 ? EDIFF : (a ? own.lsd : own.front) ? 2.8 : 0; if (most <= tbr || !L.contact || !R.contact) return tbr;
      const lo = Math.min(L.mu, R.mu), split = Math.max(0, Math.min(1, (Math.max(L.mu, R.mu) / Math.max(0.05, lo) - SPLIT_MU[0]) / (SPLIT_MU[1] - SPLIT_MU[0]))); if (!split) return tbr;
      const least = own.lsd && a || own.front ? Math.max(tbr, 2.8) : tbr, hold = Math.max(0, Math.min(1, 1 - swing * (R.cap < L.cap ? 1 : -1) / EDIFF_YAW));
      return tbr + (least + (most - least) * hold - tbr) * split;
    };
    const A = [0, 0], tied = [false, false]; { let n = 0; for (const q of W) if (q.N > 0.05 * q.nStatic) n++; this.downT = n >= 3 ? (this.downT || 0) + h : 0; } const set3 = Math.max(0, Math.min(1, (this.downT - TC_DOWN[0]) / TC_DOWN[1]));
    const lock = [this.frontLock, this.rearLock];
    for (let a = 0; a < 2; a++) {
      const L = W[a * 2], R = W[a * 2 + 1];
      A[a] = lock[a] ? L.cap + R.cap : Math.min(L.cap + R.cap, Math.min(L.cap, R.cap) * (1 + share(a, L, R)));
      // On the road, in high range, what is really between the wheels does its work whatever the two tyres stand on. (It used to wake only with one side on
      // grass or snow. But a bend takes the load off the inside tyre just as surely: out of a hairpin an axle could pass on no more than 2.7 times what that
      // light tyre held, a thousand horsepower went into spinning it, and the car crawled.) A limited-slip differential hands the gripping tyre ROAD_DIFF[0] times
      // the other's drive, and its preload something even with that one in the air; a motor for each wheel, or traction control's brake on the spinning wheel
      // (aids On; less of it in Sport, none Off), more. All of it on pavement, and above trail pace on anything else.
      if (!lock[a] && !tcLow && !this.burn) { const k = L.surf === ASPHALT && R.surf === ASPHALT ? 1 : fastK, lsd = a ? own.lsd || this.lsd : own.front, brk = this.kit.tcs && !this.burn ? aidMode === 0 ? 1 : aidMode === 1 ? ROAD_DIFF[3] : 0 : 0;
        if (k > 0) { const sum = L.cap + R.cap, bias = Math.max(own.tv ? EDIFF : 0, lsd ? ROAD_DIFF[0] : 0, brk * EDIFF), pre = (Math.max(lsd ? ROAD_DIFF[1] : 0, own.tv ? ROAD_DIFF[2] : 0, brk * ROAD_DIFF[2])) * (L.nStatic + R.nStatic) * r;
          const can = Math.min(sum, Math.min(L.cap, R.cap) * (1 + bias) + pre); if (can > A[a]) A[a] += (can - A[a]) * k; tied[a] = k >= 1 && (lsd || own.tv) && can >= sum - 1; } }
    }
    if (rwd) A[0] = 0;
    const tot = A[0] + A[1];
    // An all-wheel-drive car with no transfer case (road.js SPLIT), in 4H: its torque is shared by a fixed split, and only
    // `lock` of what one axle cannot use reaches the other. The rest spins the axle that ran out of grip.
    const cs4 = this.road.split && this.tc === "4H" && !rwd ? this.road.split : null;
    let Tsp = null, exA = null;
    if (go && !off) T = Math.min(T, LC_GRIP * (cs4 && cs4.lock < 1 ? Math.min(tot, Math.max(A[1] / (1 - cs4.front), A[0] / cs4.front * (cs4.lock > 0 ? 1 : 0))) : tot));      // a launch asks each axle for no more than it can put down
    // Traction control holds the engine to what the differentials can pass on, not to what the tyres could hold between them: what the axle cannot pass only spins its light tyre. (Only as far as a differential is what limits it: with both tyres of each axle loaded alike nothing changes, and the launches timed against road tests are as they were.)
    // (And only with the rig settled on at least three tyres, `set3`. Off a crest, or bounced about on a wall the Roadster's fans hold it to, two tyres are in the air one moment and the other two the next: there is no differential to judge, and holding the engine to it cut the motor each time the car came down, so the Roadster no longer got up a wall through a tight curve. A hairpin that lifts the inside rear tyre leaves three down.)
    if (tcA > 0 && !go && !tcLow && !this.burn) { const all = (rwd ? 0 : W[0].cap + W[1].cap) + W[2].cap + W[3].cap, k = (hardR ? 1 : fastK) * Math.max(0, Math.min(1, (1 - tot / (all + 1)) / 0.08)) * set3, most = tot * (aidMode === 1 ? 1 + slack * Math.max(-1, Math.min(1, 1 - (this.spinMax || 0) / TC_SPORT[1])) : LC_GRIP); if (k > 0 && T > most) { T += (most - T) * tcA * k; this.tcCut = true; } }
    let use = Math.min(T, tot), excess = T - use;
    if (cs4) { let tf = T * cs4.front, tr = T - tf;
      if (tf > A[0]) { tr = Math.min(A[1], tr + (tf - A[0]) * cs4.lock); tf = A[0]; } else if (tr > A[1]) { tf = Math.min(A[0], tf + (tr - A[1]) * cs4.lock); tr = A[1]; }
      if (cs4.most && tf > T * cs4.most) tf = T * cs4.most;      // (what drives the front axle has only so much to give)
      use = tf + tr; excess = T - use; Tsp = [tf, tr];
      const fs = tf >= A[0] - 1e-6, rs = tr >= A[1] - 1e-6; exA = fs && rs ? [excess * cs4.front, excess * (1 - cs4.front)] : fs ? [excess, 0] : [0, excess]; }
    let spinMax = 0;
    // the engine's flywheel as each driven wheel feels it, through the gear it is in and the range, and what a shut throttle drags with
    const nDrv = rwd ? 2 : 4, Rg = this.box.red * 0.10472 * r / Math.max(0.5, this.box.vr(Math.max(1, this.box.g), boxTop)),
      Jd = Math.min(J_MAX, this.Ie * Rg * Rg * this.couple) / nDrv, dragT = SPIN_EB * this.tq * ratio / nDrv;
    for (let a = 0; a < 2; a++) {
      const L = W[a * 2], R = W[a * 2 + 1];
      const Ta = Tsp ? Tsp[a] : tot > 0 ? use * A[a] / tot : 0;
      let tl, tr_;
      if (lock[a]) { const s = L.cap + R.cap; tl = s > 0 ? Ta * L.cap / s : 0; tr_ = Ta - tl; }
      else {
        const lo = Math.min(L.cap, R.cap, Ta / 2);
        if (L.cap <= R.cap) { tl = lo; tr_ = Math.min(R.cap, Ta - lo); } else { tr_ = lo; tl = Math.min(L.cap, Ta - lo); }
      }
      L.fx = sgn * tl / r; R.fx = sgn * tr_ / r;
      // wheelspin: whatever the ground can't take spins the tyres that have run out of grip
      const driven = !(rwd && a === 0);
      const axleEx = exA ? exA[a] : driven ? (rwd ? excess : excess * 0.5) : 0;
      // an open axle with one tyre light spins that tyre even when the other axle is carrying the rig
      const openLoss = driven && !lock[a] ? Math.max(0, Math.min(T * (rwd ? 1 : cs4 ? (a ? 1 - cs4.front : cs4.front) : 0.5), 4000) - Ta) : 0;
      const cap = Math.min(hold, crawling ? 0.35 : thr * (tcLow ? 7 : 20) * (matched && this.mode !== "sand" && this.mode !== "mud" ? 0.55 : 1));
      for (const wh of [L, R]) {
        let ex = 0, idle = 0;
        if (lock[a] || tied[a]) ex = axleEx * 0.5;      // (tied: on the road its differential has both tyres at all they hold, so what is left over spins the pair and not one of them)
        else if (wh.cap <= W[(a * 2) + (wh === L ? 1 : 0)].cap) { ex = axleEx; idle = openLoss / 385; }      // (idle: the speed the light tyre of an open axle turns at while the other axle carries the rig)
        // A wheel is a flywheel, and so is the engine behind it (far more of one in a low gear, where it turns many
        // times for each turn of the wheel). Torque the ground will not take spins the wheel up at the rate that much
        // flywheel allows. Once it is spinning it keeps spinning: only the ground's drag on the tread, and the engine
        // when the throttle is shut, slow it, and until it has stopped it pushes with all the grip there is under it.
        // So a tyre that is spinning when it lands, or when it rolls onto something it can bite, shoves the rig.
        const J = wh.J + (driven ? Jd : 0), grip = wh.contact ? wh.cap : 0, tw = (wh === L ? tl : tr_), was = wh.spin;
        if (was < 0.05) wh.spinDir = sgn;
        let acc;
        if (ex > 0 && wh.spinDir === sgn) acc = ex / J * r;
        else if (idle > was && wh.spinDir === sgn) acc = Math.min(openLoss / J * r, (idle - was) / h);
        else acc = -(Math.max(0, grip - (wh.spinDir === sgn ? tw : 0)) + (wh.spinDir === sgn ? 0 : ex) + (thr < 0.02 && !crawling && driven ? dragT : 0) + SPIN_LOSS * was) / J * r;
        if (crawling && was > cap) acc -= 30;      // trail control's brake on a spinning wheel
        // and traction control's, on the road: a tyre turning faster than the road by more than it allows is braked back to it, when it is turning faster than the tyre across the axle too: a pair spinning together is the engine's to ease (it used to be left to spin down by itself, for seconds, with the engine's flywheel behind it)
        if (tcA > 0 && !go && !tcLow && !this.burn && this.kit.tcs && set3 > 0) { const k = (wh.surf === ASPHALT ? 1 : fastK) * set3, free = (aidMode === 1 ? TC_SPORT[1] + TC_BRAKE[1] : TC_BRAKE[1]) + Math.abs(W[a * 2 + (wh === L ? 1 : 0)].spin || 0); if (k > 0 && was > free) acc -= TC_BRAKE[0] * (was - free) * tcA * k; }
        let sp = was + acc * h; if (acc > 0) sp = Math.min(sp, Math.max(cap, was));
        wh.spin = sp > 0 ? sp : 0;
        if (wh.spin > 0.05 && wh.contact && acc < 0 && was > idle + 0.05) wh.fx = wh.spinDir * grip / r;
        if (wh.spin > spinMax) spinMax = wh.spin;
      }
    }
    this.spinMax = spinMax;
    this.load = this.launch === 1 ? 0.6 : Fmax > 1 ? Math.min(1, Math.abs(Fd) / Fmax) : 0;
    // A clutch and a lever: held to a standstill (or pushed back) with everything the engine has and the tyres holding, it stalls.
    // Only pulling: holding a rig back down a hill is not lugging (it counted as that, so the engine cut out half a second down a steep one and the rig ran away).
    // (A torque converter slips instead, and an electric motor just pushes.) A second or two and it is running again.
    if (!this.ev && this.box.K && (this.box.kind === "manual" || (this.box.manual && this.box.gate)) && this.stalled <= 0 && thr > 0.02 && Fd * dir > 0 && this.load > 0.9 && fwd * sgn < 0.3 && excess < 1 && !crawling && !this.box.neutral) {      // (stopped or being pushed back, and the tyres are holding all of it)
      this.lug += h; if (this.lug > STALL_T) { this.lug = 0; this.stalled = 2.2; this.events.push({ type: "stall", why: "lug" }); }
    } else this.lug = Math.max(0, this.lug - 2 * h);
    // A real clutch (a steering wheel's pedal, rim-drive.js): let out in gear with the road turning slower than the engine can, it stalls, and it stays
    // stalled until the pedal is down or the lever is in neutral. First and reverse pull away on some gas, as a slipped clutch does; a taller gear takes more.
    // (let out gently, `bite` seconds of slipping, it only has to be moving.)
    { const bx = this.box; this.bite = bx.e < 0.02 ? 0 : (this.bite || 0) + (bx.e < 0.8 ? h : 0); if (bx.real && bx.g && bx.e > 0.8 && !crawling && !this.winch && !this.strap && !this.strap2 && (this.stalled > 0 || Math.abs(vd) / bx.vr(bx.g, boxTop) < bx.idle / bx.red * (this.bite > 0.3 ? 0.08 : 0.3) && thr < (bx.g > (tcLow ? 1 : bx.lo) ? 0.7 : 0.12))) {
        if (this.stalled > 0) { if (this.clutchOut) this.stalled = Math.max(this.stalled, 0.3); } else if ((this.slow = (this.slow || 0) + h) > 0.3) { this.slow = 0; this.stalled = 0.6; this.clutchOut = true; this.events.push({ type: "stall", why: "clutch" }); }
      } else { this.slow = 0; if (!(this.stalled > 0) || bx.e <= 0.8 || !bx.g) this.clutchOut = false; } }

    // ---- 4. tyre forces
    const autoHold = brake < 0.05 && thr < 0.02 && Math.abs(fwd) < 0.25 && this.stalled > 0;
    const sigma = 0.42, tanA = 0.15 * (1 + 0.5 * airN);
    const mvl = [(W[0].vl + W[1].vl) / 2, (W[2].vl + W[3].vl) / 2];
    let absHit = false;
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      if (!wh.contact || wh.N <= 0) { wh.dLat = 0; wh.dLong = 0; wh.vl = fwd; wh.slip = 0; wh.fyWant = 0; wh.roll += (fwd / r + wh.spin / r * wh.spinDir) * h; continue; }
      const nx = wh.nx, ny = wh.ny, nz = wh.nz, N = wh.N;
      // tyre axes on the ground
      let d = wh.fwx * nx + wh.fwy * ny + wh.fwz * nz;
      let tx = wh.fwx - nx * d, ty = wh.fwy - ny * d, tz = wh.fwz - nz * d;
      let l = 1 / (Math.hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l;
      const sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx;      // right
      const ox = wh.px - p[0], oy = wh.py - p[1], oz = wh.pz - p[2];
      const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox;
      const vl = vx * tx + vy * ty + vz * tz, vs = vx * sx + vy * sy + vz * sz;
      wh.vl = vl; wh.vs = vs;
      const sd = wh.board ? BOARD : SURFACES[wh.surf];
      const limit = wh.mu * N, bermS = wh.board || this.rig.pod ? 0 : sd.berm || 0, berm = bermS * fastK;      // (the Batpod's two tyres in line pile nothing up)
      let fxw = wh.fx;
      // brakes (and the handbrake on the rear axle): hold like a spring, slide at the limit
      const bcmd = this.burn && !wh.front ? 0 : Math.max(brake, this.wideB, autoHold ? 1 : 0, (!wh.front && input.handbrake) ? 1 : 0);      // (a burnout: the rear brakes are let off)
      wh.hbLock = !!input.handbrake && !wh.front;      // for the rubber it lays down (scenery.js tyreBurn)
      // the dragging inside rear brake takes about half of what the engine is pushing with, so the rig keeps moving
      const inner = pivotF > 0 && i === (this.steer > 0 ? 3 : 2);
      if (inner) fxw -= sgn * Math.min(limit * 0.9, pivotF);
      if (bcmd > 0.01) {
        wh.dLong += vl * h;
        const kb = 160000, cb = 9000;
        let fb = -(kb * wh.dLong + cb * vl);
        // What the brakes themselves can hold. At a crawl every rig has the same strong brakes it always had here (a drum
        // holds a parked rig as well as a disc does). At speed they are the rig's own (road.js): how hard they bite, and
        // how much of it is on the front axle. The pedal is shaped so a plain press is the same firm stop in anything
        // and the last of its travel is whatever more this rig's brakes have.
        const can = this.mass * G * 0.3 * (wh.front ? 1.25 : 0.75) * bcmd * (1 - fastK) + this.brakeN * 0.5 * (wh.front ? this.road.bias : 1 - this.road.bias) * Math.pow(bcmd, this.pedalP) * fastK;
        let maxB = Math.min(limit, can);
        // the handbrake locks the rear tyres: they slide, with a little less grip than a rolling tyre has (HB_MU); on
        // loose ground a locked tyre piles up a wedge of it and holds more
        if (input.handbrake && !wh.front) maxB = limit * (HB_MU + berm);
        // braking in a bend leaves the tyre what it needs to keep turning (not the handbrake: that is for sliding the tail)
        // (anti-lock: it works from a walking pace up, so a braked rig on a steep side slope still steers and does not slew round)
        const abs = Math.max(aid, Math.min(1, Math.abs(vl) / ABS_FROM));
        if (abs > 0 && !(input.handbrake && !wh.front)) { const fy = Math.min(Math.abs(wh.fyWant || 0), 0.92 * limit) * (1 - ABS_SHARE * fastK); maxB = Math.min(maxB, limit + (Math.sqrt(limit * limit - fy * fy) - limit) * abs); }      // (at speed the brakes take a little of the cornering share: braked hard in a bend the rig runs wider, and the tail, lighter now, is the first to move)
        if (fb > maxB || fb < -maxB) { if (can > maxB + 1 && Math.abs(vl) > 1.5 && !(input.handbrake && !wh.front)) absHit = true; }      // the tyre, not the brake, is what gave out: the anti-lock is working
        if (fb > maxB) { fb = maxB; wh.dLong = -fb / kb; } else if (fb < -maxB) { fb = -maxB; wh.dLong = -fb / kb; }
        fxw += fb;
      } else wh.dLong = 0;
      // rolling drag: soft ground, sunk tyres, deep water
      // ground pressure: the load on this tyre against its footprint (which grows with the tyre). A light rig on big
      // tyres floats over sand, mud and snow; a heavy one on small tyres cuts in. 1 is a 5,100 lb rig on 35s.
      const gp = Math.max(0.55, Math.min(1.9, wh.N / (r * r) * GP_REF));
      const soft = wh.board ? 0 : sd.soft * (wh.surf === MUD && this.world.clay ? this.world.clay.bog : 1) * (1 - 0.6 * airN) * (sd.soft > 0.4 ? gp : 1);
      // sand carries a tyre that keeps moving and swallows one that crawls; mud and snow drag harder the faster you push through
      const av = Math.abs(vl), surfDrag = wh.board ? 0 : wh.surf === SAND ? -sd.rr * 0.3 * Math.min(1, av / 7) : wh.surf === MUD ? 0.011 * Math.min(av, 8) : wh.surf === SNOW ? 0.005 * Math.min(av, 10) : 0;
      let rr = surfDrag + sd.rr * (1 - sd.float * airN) * (sd.soft > 0.4 && !wh.board ? 0.35 + 0.65 * gp : 1) + (sd.soft < 0.2 ? 0.012 * air : 0) + Math.min(0.5, 1.0 * wh.sink / r) + (wh.flat ? wh.gone ? 0.3 : this.runflat ? 0.03 : 0.12 : 0); if (wh.surf !== ASPHALT) rr *= this.tread.rr;
      const roll = N * rr * vl / (Math.abs(vl) + 0.25), wade = wh.water > 0.05 ? vl * Math.abs(vl) * 260 * Math.min(wh.water, 1.0) + vl * 120 * wh.water : 0;
      fxw -= roll + wade;
      // What the tyre has to push out of its way (snow, sand, mud, water) presses on its face, not on its tread: it slows
      // the rig but takes nothing from the grip that steers it. Counted as grip, it left a coasting rig in snow no steering.
      const plough = (sd.soft > 0.4 && !wh.board ? roll : 0) + wade;
      // a locked axle drags its tyres round a corner
      const a = i >> 1;
      if (lock[a]) { const k = Math.max(-0.45 * limit, Math.min(0.45 * limit, -3500 * (vl - mvl[a]))); fxw += k; }
      { const most = limit * (wh.bite || 1); if (fxw > most) fxw = most; else if (fxw < -most) fxw = -most; }
      // A tyre spinning under power at speed: its grip points against the way its tread is sliding over the road, part
      // along the rig and part across it. The more it spins the less it holds sideways, and once the rig is sliding the
      // same spinning tyre pushes less and holds more: a powerslide can be held on the throttle. (At a crawl a spinning
      // tyre is as it was.)
      let spinQ = 0;
      if (fastK > 0 && wh.spin > SPIN_SLIDE[0]) { spinQ = fastK * Math.min(1, (wh.spin - SPIN_SLIDE[0]) / SPIN_SLIDE[1]); const along = limit * wh.spin / Math.hypot(wh.spin, vs); if (Math.abs(fxw) > along) fxw += (Math.sign(fxw) * along - fxw) * spinQ; }
      // sideways: brush model
      // on pavement the tread is stiff: it builds its grip in less slip and less distance than on dirt
      const hard = wh.surf === ASPHALT && !wh.board, stiff = hard ? 0.62 * (trn ? 1 + (trn.bite - 1) * fastK : 1) : 1, sg = sigma * stiff, tA = tanA * stiff;
      const kLat = limit / (sg * tA) + 1;
      const vroll = Math.abs(vl) + wh.spin * 0.5;
      wh.dLat = (wh.dLat + vs * h) / (1 + vroll * h / sg);
      let fyw = -(kLat * wh.dLat + 1400 * vs);
      wh.fyWant = fyw;
      // a tyre's side grip stops growing with load well before its forward grip does: landing in a bend does not trip the rig
      const latCap = (wh.nStatic + wh.Na) * LAT_LOAD, limL = aid > 0 && N > latCap ? limit * (1 - aid * (1 - latCap / N)) : limit;
      const tread = Math.min(Math.abs(fxw), Math.abs(fxw + plough));      // (never more than before: what the engine and brakes ask is already held to the limit)
      let room = Math.sqrt(Math.max(0, limL * limL - tread * tread)) * (wh.spin > 1 ? 0.75 + 0.25 * spinQ : 1) * (wh.board ? 1 : sd.lat) * guard;
      if (hard && aid > 0 && this.upright < 9) room = Math.min(room, limit * (1 - aid) + aid * this.upright * N);
      if (pivotF > 0 && !wh.front) room *= inner ? 0.25 : 0.6;
      // a locked tyre's grip all points against the way it is sliding: sliding forward, it holds almost nothing sideways,
      // so the tail comes round with the steering (a handbrake turn) and catches again as the rig goes sideways
      if (input.handbrake && !wh.front && Math.hypot(vl, vs) > 1) room = Math.min(room, limit * HB_MU * Math.abs(vs) / (Math.hypot(vl, vs) + 0.3));      // the dragged tyre and its partner let the tail come round
      // At the limit the grip does not arrive all at once. Above trail pace (5 m/s, by the rig's own speed: on an obstacle
      // the tyre must bite at once, and softening it there cost the computer driver Hell's Gate) the last of it builds over LIMIT_SOFT times the
      // slip (the tread letting go from the back of the patch forward), and a tyre sliding sideways fast holds a little
      // less than one at its peak: a slide starts gently, says so, and comes back when the driver eases off.
      { const P = 1 + (LIMIT_SOFT - 1) * Math.max(0, Math.min(1, (Math.abs(this.fwdSpeed) - 5) / 7)), slide = Math.max(0, Math.min(1, (Math.abs(vs) - SLIDE_FADE[0]) / (SLIDE_FADE[1] - SLIDE_FADE[0])));
        const top = room * (1 - (hard ? SLIDE_FADE[2] : SLIDE_FADE[3] - bermS) * slide * (P - 1) / (LIMIT_SOFT - 1)), x = Math.abs(fyw) / (top + 1e-6);
        if (x >= P) { fyw = Math.sign(fyw) * top; wh.dLat = -fyw * P / kLat; }
        else if (P > 1.001) fyw = Math.sign(fyw) * top * (1 - Math.pow(1 - x / P, P)); }
      wh.slip = Math.min(1, Math.hypot(fxw, fyw) / (limit + 1));
      wh.fy = fyw;
      // add up: load along the ground normal, grip along the ground
      const fX = nx * N + tx * fxw + sx * fyw, fY = ny * N + ty * fxw + sy * fyw, fZ = nz * N + tz * fxw + sz * fyw;
      Fx += fX; Fy += fY; Fz += fZ;
      Tx += oy * fZ - oz * fY; Ty += oz * fX - ox * fZ; Tz += ox * fY - oy * fX;
      // A loose rock under the tyre may not stay where it is. The tyre bears on it along the line from the hub to where
      // they touch (so one met on its flank is pushed ahead), and what the tread drives the rig with pushes it back.
      if (world.nLoose && wh.surf === ROCK && !wh.board) { const k = fY / Math.max(0.12, wh.cy - wh.py); world.shove(wh.px, wh.pz, (wh.px - wh.cx) * k - tx * fxw, fY, (wh.pz - wh.cz) * k - tz * fxw, h, Math.abs(vl) + wh.spin); }
      // the swallowed part of a hit (HIT_G) still lifts the rig, but from the middle of the axle and nearer the middle of the rig: no tipping moment, less of a buck
      if (wh.Nc > 0) { const l = ox * rx + oy * ry + oz * rz, lb = (ox * bx + oy * by + oz * bz) * HIT_PITCH, qx = ox - rx * l - bx * lb, qy = oy - ry * l - by * lb, qz = oz - rz * l - bz * lb, cX = ux * wh.Nc, cY = uy * wh.Nc, cZ = uz * wh.Nc;
        Fx += cX; Fy += cY; Fz += cZ; Tx += qy * cZ - qz * cY; Ty += qz * cX - qx * cZ; Tz += qx * cY - qy * cX; }
      // digging in and climbing out
      if (soft > 0) {
        // momentum: a tyre that keeps moving rides up on sand, mud and snow; one that crawls settles in until the drag
        // of its own rut stops the rig. Airing down, a light rig on big tyres and mud tyres in mud all settle less.
        const mo = Math.max(0, Math.min(1, (av - SOFT_SLOW) / (SOFT_FAST - SOFT_SLOW))), slow = sd.soft > 0.4 ? 1 - mo * mo * (3 - 2 * mo) : 0;
        // What tyres leave stays in the ground (world.press): a rut where one has rolled, a hole where one has spun.
        // `rut` is what was here before this tyre came, read a little ahead of it, clear of its own print. The ground is
        // that much lower (the tyre, the belly and the next rig all find it), so this tyre has only the rest of the way
        // to settle and that much less to plough: the rear tyres run easier in the fronts' ruts. A tyre on fresh ground
        // sinks and drags exactly as it did before the ground kept anything.
        const keeps = sd.soft > 0.4 && !wh.board && !world.clay && world.press; if (Math.abs(vl) > 0.05) wh.rutDir = vl < 0 ? -1 : 1;
        const here = keeps ? world.rutAt(wh.px, wh.pz) : 0, rut = wh.rut = keeps ? Math.min(here, world.rutAt(wh.px + tx * 0.62 * wh.rutDir, wh.pz + tz * 0.62 * wh.rutDir)) : 0;
        const rest = Math.max(0, soft * (0.05 + SOFT_SETTLE * slow * (wh.surf === MUD ? this.tread.sink[0] : wh.surf === SAND ? this.tread.sink[1] : wh.surf === SNOW ? 1.7 * this.tread.sink[2] : 1)) * Math.sqrt(N / wh.nStatic) - rut);
        wh.sink += soft * wh.spin * 0.011 * h;
        const k = Math.min(1, Math.abs(vl) * h / 1.3);
        wh.sink += (rest - wh.sink) * k;
        if (this.crawling) wh.sink -= Math.min(wh.sink, 0.035 * h);      // pulsing the brakes walks a dug-in tyre back up
        const maxS = Math.max(0.02, 0.3 * soft + 0.02 - rut); if (wh.sink > maxS) wh.sink = maxS;
        if (keeps && wh.sink > 0.005) world.press(wh.px, wh.pz, Math.min(RUT_MAX * sd.soft, RUT_KEEP * (rut + wh.sink)), this.tw);
        wh.sinkG = Math.max(0, wh.sink - Math.max(0, here - rut));      // (its own fresh print is already in the ground it stands on)
      } else { wh.sink *= 1 - Math.min(1, 6 * h); wh.rut = 0; wh.sinkG = wh.sink; }
      if (this.mire && this.mire.f > 0 && wh.sink < this.mire.sink * this.mire.f) wh.sinkG = wh.sink = this.mire.sink * this.mire.f;      // a mired rig sits down in its hole
      wh.roll += (vl / r + wh.spinDir * wh.spin / r) * h;
      // a tyre at crawl pressure can roll off the rim in a hard, fast corner
      if (air >= 1 && !this.beadlocks && !wh.flat && Math.abs(fyw) > 0.9 * limit && Math.abs(vl) > 11) {
        wh.debead = (wh.debead || 0) + h;
        if (false && wh.debead > 0.5) { wh.flat = true; this.events.push({ type: "debead", wheel: i }); this._hit(3, "tire"); }
      } else wh.debead = 0;
    }

    // ---- 5. the body on the ground
    const kc = this.mass * 170, ccn = Math.sqrt(kc * this.mass / 3) * 1.1;
    for (const pt of this.points) {
      const ox = rx * pt.x + ux * pt.y + bx * pt.z, oy = ry * pt.x + uy * pt.y + by * pt.z, oz = rz * pt.x + uz * pt.y + bz * pt.z;
      const qx = p[0] + ox, qy = p[1] + oy, qz = p[2] + oz;
      const pen = world.height(qx, qz) - qy;
      if (pen <= 0) { pt.touching = false; continue; }
      world.normal(qx, qz, TMPN, 0.4);
      const nx = TMPN[0], ny = TMPN[1], nz = TMPN[2];
      const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox;
      const vn = vx * nx + vy * ny + vz * nz;
      if (!pt.touching) {
        pt.touching = true; if (-vn > (pt.rubV || 0)) pt.rubV = -vn;
        if (vn < -1.3) {
          let hit = (-vn - 1.3) * (pt.kind === "roof" ? 7 : pt.kind === "body" ? 5 : pt.kind === "bumper" ? 2.5 : 2.4);
          if ((pt.kind === "belly" || pt.kind === "rocker" || pt.kind === "diff") && this.skid) hit /= 3;
          if (pt.kind === "roof" && this.cage) hit /= 2;
          this._hit(hit, pt.kind); if (this.harm) this.harm.ground(pt.kind, -vn, pt.x, pt.y, pt.z, nx, ny, nz);
        }
      }
      let Fn = kc * Math.min(pen, 0.35) * (vn > 0 ? 1 - LAND_BODY * spent * Math.min(1, vn / TYRE_BACK_AT) : 1) - ccn * vn; if (Fn < 0) Fn = 0;
      if (Fn > 0) this.bodyAt = this.time;      // when the body last touched the ground (the arena reads it: a rig on its roof is not in the air)
      const tvx = vx - nx * vn, tvy = vy - ny * vn, tvz = vz - nz * vn, tv = Math.hypot(tvx, tvy, tvz);
      // what touched, how hard and how far it dragged: for the sounds, the marks and the clean clears (rub.js reads it and clears it)
      if (Fn > 0) rubbed(pt, Fn, tv, h, qx, qz);
      const muC = ((pt.kind === "belly" || pt.kind === "diff" || pt.kind === "rocker") ? (this.skid ? 0.3 : 0.55) : 0.6) * (this.suck ? FAN_SLIP : 1);
      const Ft = tv > 1e-4 ? -Math.min(muC * Fn, tv * this.mass * 12) / tv : 0;
      const fX = nx * Fn + tvx * Ft, fY = ny * Fn + tvy * Ft, fZ = nz * Fn + tvz * Ft;
      Fx += fX; Fy += fY; Fz += fZ;
      Tx += oy * fZ - oz * fY; Ty += oz * fX - ox * fZ; Tz += ox * fY - oy * fX;
      if (world.nLoose && Fn > 0 && pt.kind !== "roof" && pt.kind !== "body") world.shove(qx, qz, tv > 0.05 ? tvx / tv * Fn : -fX, fY, tv > 0.05 ? tvz / tv * Fn : -fZ, h, tv);      // (metal meets a rock head on: it is pushed the way the rig is going)
    }

    // ---- 5b. a beam axle's differential on the ground
    // It hangs from the hubs, not from the body. A rock under it holds the axle up: the tyres at that end go light
    // (the rig is hung up on its diff) until one of them climbs something and lifts the housing clear. The push goes
    // into the hubs, and through the springs to the body; only the drag along the ground reaches the body directly.
    for (let a = 0; a < 2; a++) {
      const ax = this.axle[a]; if (!ax) continue;
      const L = W[a * 2], R = W[a * 2 + 1];
      let ex = R.cx - L.cx, ey = R.cy - L.cy, ez = R.cz - L.cz; const el = 1 / (Math.hypot(ex, ey, ez) || 1); ex *= el; ey *= el; ez *= el;
      const dd = ux * ex + uy * ey + uz * ez; let dx = ux - ex * dd, dy = uy - ey * dd, dz = uz - ez * dd; const dl = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= dl; dy *= dl; dz *= dl;
      const mx = (L.cx + R.cx) / 2 - dx * this.axDrop, my = (L.cy + R.cy) / 2 - dy * this.axDrop, mz = (L.cz + R.cz) / 2 - dz * this.axDrop;
      let pen = 0, qx = mx, qy = my, qz = mz;
      for (let k = -1; k <= 1; k++) { const tx = mx + ex * k * DIFF_HALF, ty = my + ey * k * DIFF_HALF, tz = mz + ez * k * DIFF_HALF, pn = world.height(tx, tz) - ty; if (pn > pen) { pen = pn; qx = tx; qy = ty; qz = tz; } }
      ax.pen = pen;
      if (pen <= 0) { ax.touching = false; continue; }
      world.normal(qx, qz, TMPN, 0.4);
      const nx = TMPN[0], ny = TMPN[1], nz = TMPN[2], zd = (L.zd + R.zd) / 2;
      const ox = qx - p[0], oy = qy - p[1], oz = qz - p[2];
      const vx = v[0] + w[1] * oz - w[2] * oy + ux * zd, vy = v[1] + w[2] * ox - w[0] * oz + uy * zd, vz = v[2] + w[0] * oy - w[1] * ox + uz * zd;
      const vn = vx * nx + vy * ny + vz * nz;
      if (!ax.touching) { ax.touching = true; if (-vn > (ax.rubV || 0)) ax.rubV = -vn; if (vn < -1.3) { this._hit((-vn - 1.3) * 2.4 / (this.skid ? 3 : 1), "diff"); if (this.harm) this.harm.ground("diff", -vn, 0, 0, L.lz, nx, ny, nz); } }
      let Fn = kc * Math.min(pen, 0.35) * (vn > 0 ? 1 - LAND_BODY * spent * Math.min(1, vn / TYRE_BACK_AT) : 1) - Math.min(ccn, 2 * Math.sqrt(kc * (L.um + R.um))) * vn; if (Fn < 0) Fn = 0;
      const tvx = vx - nx * vn, tvy = vy - ny * vn, tvz = vz - nz * vn, tv = Math.hypot(tvx, tvy, tvz);
      if (Fn > 0) rubbed(ax, Fn, tv, h, qx, qz);
      const Ft = tv > 1e-4 ? -Math.min((this.skid ? 0.3 : 0.55) * Fn, tv * this.mass * 12) / tv : 0;
      const nu = nx * ux + ny * uy + nz * uz, up = Fn * nu;
      L.lift += up / 2; R.lift += up / 2;
      const fX = (nx - ux * nu) * Fn + tvx * Ft, fY = (ny - uy * nu) * Fn + tvy * Ft, fZ = (nz - uz * nu) * Fn + tvz * Ft;
      Fx += fX; Fy += fY; Fz += fZ;
      Tx += oy * fZ - oz * fY; Ty += oz * fX - ox * fZ; Tz += ox * fY - oy * fX;
      if (world.nLoose && Fn > 0) world.shove(qx, qz, tv > 0.05 ? tvx / tv * Fn : -fX, up, tv > 0.05 ? tvz / tv * Fn : -fZ, h, tv);
    }

    // ---- 6. air, water, winch
    const sp = Math.hypot(v[0], v[1], v[2]);
    { const k = 0.5 * RHO0 * this.sigma * this.cda * (1 - DRAFT_DRAG * this.draft); Fx -= k * sp * v[0]; Fy -= k * sp * v[1]; Fz -= k * sp * v[2]; }
    if (down > 0) { const lzA = this.b * (1 - this.road.aeroF) - this.a * this.road.aeroF, ox = bx * lzA, oy = by * lzA, oz = bz * lzA, aX = -ux * down, aY = -uy * down, aZ = -uz * down;      // downforce, at the point between the axles that shares it as the wings do
      Fx += aX; Fy += aY; Fz += aZ; Tx += oy * aZ - oz * aY; Ty += oz * aX - ox * aZ; Tz += ox * aY - oy * aX; }
    if (wade > 0.25) { const k = 900 * (wade - 0.25); Fx -= k * v[0]; Fz -= k * v[2]; }
    // Water holds the rig up by what it pushes aside: the tyres (rings of air, a tenth of a tonne each on 35s) and,
    // once it is over the sills, the body. That weight comes off the tyres, so they grip less; deep enough, a light
    // rig floats off the bottom. And a creek that is running pushes on the side the rig shows it.
    let wetVol = 0;
    if (wade > 0) {
      const fy = this.hBelly - this.cgH + FLOOR_UP, deep = this.rig.roof - this.hBelly, areaQ = this.L * (this.rig.w || 1.9) * 0.25 * this.tight;
      for (const wh of W) {
        if (wh.subT <= 0) continue;
        const ft = Math.min(1, wh.subT / (2 * r)), vt = Math.PI * r * r * this.tw * 0.72 * ft * ft * (3 - 2 * ft);      // (a tyre is a ring: 0.72 of the drum it fills)
        let ox = wh.cx - p[0], oz = wh.cz - p[2], F = 1000 * G * vt;
        Fy += F; Tx -= oz * F; Tz += ox * F;
        ox = rx * wh.lx * 0.7 + ux * fy + bx * wh.lz * 0.85; oz = rz * wh.lx * 0.7 + uz * fy + bz * wh.lz * 0.85;
        const sb = Math.max(0, Math.min(deep, wh.wl - (p[1] + ry * wh.lx * 0.7 + uy * fy + by * wh.lz * 0.85))), vb = areaQ * sb;
        F = 1000 * G * vb; Fy += F; Tx -= oz * F; Tz += ox * F;
        wetVol += vt + vb;
      }
      Fy -= 2600 * wetVol * v[1];
      const fl = world.flowAt ? world.flowAt(p[0], p[2]) : null;
      if (fl && wade > 0.08) {
        const fs = Math.hypot(fl[0], fl[1]) || 1, hl = Math.hypot(fx0, fz0) || 1, along = Math.abs(fl[0] * fx0 + fl[1] * fz0) / (fs * hl);
        const A = Math.min(wade, 1.3) * 0.8 * (this.L * Math.sqrt(Math.max(0, 1 - along * along)) + (this.rig.w || 1.9) * along);
        const qx = fl[0] - v[0], qz = fl[1] - v[2], qs = Math.hypot(qx, qz), cX = CURRENT_K * A * qs * qx, cZ = CURRENT_K * A * qs * qz, oy = -(this.cgH - Math.min(wade, 1.3) * 0.5);
        Fx += cX; Fz += cZ; Tx += oy * cZ; Tz -= oy * cX;
        this.current = qs;
      } else this.current = 0;
    } else this.current = 0;
    this.wetVol = wetVol; this.afloat = wetVol * 1000 / this.mass;      // the share of its weight the water is carrying
    // water in the intake: slow and shallow is safe, fast and deep is not
    const intake = (this.snorkel ? 1.9 : this.rig.hood - 0.18) - (this.r + this.cs);     // height above the axle line
    const bow = wade + Math.min(0.35, sp * sp * 0.012);
    if (wade > 0.2 && bow > intake + r && this.stalled <= 0 && !this.rig.beast) {
      this.engineWater += h;
      if (this.engineWater > 1.2) { this.stalled = 6; this.engineWater = 0; this._hit(18, "water"); if (this.harm) this.harm.water(); this.events.push({ type: "stall" }); }
    } else this.engineWater = Math.max(0, this.engineWater - h * 0.5);
    if (this.stalled > 0) this.stalled -= h;
    if (this.nitro > 0) this.nitro -= h;
    // the winch line (to a fixed point) and the tow strap (to the other rig): each pulls only when taut
    for (let k = 0; k < 3; k++) {
      const wn = k === 2 ? this.strap2 : k ? this.strap : this.winch; if (!wn) continue;
      const hz = this._hookZ(wn.end), ox = ux * this.bumperY + bx * hz, oy = uy * this.bumperY + by * hz, oz = uz * this.bumperY + bz * hz;
      const dx = wn.ax - (p[0] + ox), dy = wn.ay - (p[1] + oy), dz = wn.az - (p[2] + oz), dist = Math.hypot(dx, dy, dz);
      wn.hx = p[0] + ox; wn.hy = p[1] + oy; wn.hz = p[2] + oz; wn.dist = dist;
      const maxPull = wn.max !== undefined ? wn.max : this.mass * G * (k ? 1.6 : wn.double ? 2.3 : 1.15);
      let Tn = 0;
      if (wn.give !== undefined) Tn = wn.give;      // the far rig's end of a line whose pull is worked out at the other end (recovery jobs)
      else if (dist > wn.len) {
        const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox;
        const vr = -(vx * dx + vy * dy + vz * dz) / dist - (wn.vr || 0);                 // closing speed (positive = moving in)
        Tn = Math.max(0, Math.min(maxPull, (dist - wn.len) * (wn.stiff || (k ? 60000 : 120000)) + (wn.stiff ? (vr + 2 * (wn.vr || 0)) : -vr) * 9000));      // (a line between two rigs, tie.js, eases as either end comes in; the older lines pull harder as this end does, and the trails and jobs are graded with that)
      }
      wn.tension = Tn; wn.imp = (wn.imp || 0) + Tn * h;
      // the winch motor: with `auto` it reels in on its own; otherwise it only takes up line while you feed in throttle
      if (!k && wn.pull && Tn < maxPull * 0.98 && (wn.auto || Math.abs(input.drive) > 0.02)) wn.len = Math.max(1.5, wn.len - (wn.auto ? 0.75 : 0.55) * (wn.double ? 0.5 : 1) * (wn.fast || 1) * h);
      if (Tn > 0) {
        const fX = dx / dist * Tn, fY = dy / dist * Tn, fZ = dz / dist * Tn;
        Fx += fX; Fy += fY; Fz += fZ;
        Tx += oy * fZ - oz * fY; Ty += oz * fX - ox * fZ; Tz += ox * fY - oy * fX;
      }
    }
    if (this.push) { Fx += this.push[0]; Fz += this.push[1]; }      // another rig shouldering this one aside
    // Mired (a recovery job): the ground holds the rig with a share of its weight and lets go as it is dragged clear.
    // It is a grip on the spot (hx, hz) with a limit: a pull that is too weak leaves the rig where it is, a stronger one
    // drags the spot along behind it.
    if (this.mire) {
      const M = this.mire, u = Math.hypot(p[0] - M.x, p[2] - M.z) / M.r, f = M.f = Math.max(0, 1 - u * u);
      if (M.hx === undefined) { M.hx = p[0]; M.hz = p[2]; }
      if (f > 0) {
        const max = M.k * f * this.mass * G, st = this.mass * 60, dx = p[0] - M.hx, dz = p[2] - M.hz, d = Math.hypot(dx, dz), far = max / st;
        const F = Math.min(max, st * d) / (d || 1); Fx -= dx * F + v[0] * this.mass * 4 * f; Fz -= dz * F + v[2] * this.mass * 4 * f;
        if (d > far) { M.hx = p[0] - dx / d * far; M.hz = p[2] - dz / d * far; }
      }
    }

    // The Roadster. Its rear thrusters push on the car itself, not through the tyres. Its fans pull it down onto the
    // ground. And `man`, set by the SpaceX keys (js/gadgets.js), is a flight on the thrusters: a hover, or a jump with a
    // whole turn about one of its axes, levelled and set down gently at the end.
    const mn = this.man;
    if (this.rocket || this.rig.hover) {
      if (this.rocket && this.jetOn && !mn) { const k = this.mass * G * 2.2 * (drive < 0 ? -1 : 1) * Math.max(0, Math.min(1, (70 - Math.abs(fwd)) / 8)); Fx += fx0 * k; Fy += fy0 * k; Fz += fz0 * k; }
      let on = 0; for (const wh of W) if (wh.contact) on++;
      if (this.suck && on > 0) { const k = this.mass * G * FAN_G; Fx -= ux * k; Fy -= uy * k; Fz -= uz * k; }
      if (mn) {
        mn.t += h; const alt = p[1] - this.cgH - world.ground(p[0], p[2]);
        if (mn.hover) {
          // steering up or down (input.climb, 1 to -1) moves the height the thrusters hold, between FLY_ALT's floor and ceiling
          // All the way down (FLY_CUT) cuts the thrusters: a free fall, for as long as it is held (the owner, 2026-12-26).
          // Let up and they light again where the car now is, stop the fall and hold it there. If it reaches the ground
          // first, that is the landing, as hard as it comes.
          const cl = Math.max(-1, Math.min(1, input.climb || 0)), cut = mn.cut = cl <= -FLY_CUT;
          if (cut) { mn.alt = Math.max(FLY_ALT[0], alt); if (on && mn.t > 0.45) this.man = null; }
          else {
            if (cl) mn.alt = Math.max(FLY_ALT[0], Math.min(FLY_ALT[1], mn.alt + (cl > 0 ? cl * FLY_RATE[0] : cl / FLY_CUT * FLY_RATE[1]) * h));
            Fy += this.mass * Math.max(0, Math.min(3 * G, G + (mn.alt - alt) * 14 - v[1] * 6));
          }
          // Gas flies it forward. With the pedal on the stop the rear thrusters fire (mn.boost) and take it to FLY_TOP,
          // 100 mph, in a few seconds (the owner, 2026-12-26: it was slow to gather speed and topped out near 50).
          // Short of the stop it is the gentle push it was. (The time machine too: its 88 is inside that.)
          const boost = mn.boost = !cut && (input.drive || 0) > 0.96, dr = 0.3, sp = Math.hypot(v[0], v[2]), acc = boost ? Math.max(0, Math.min(FLY_BOOST, (FLY_TOP + 0.4 - sp) * 3 + dr * sp)) : (input.drive || 0) * 7;      // (flat out: full push until it nears the top speed, then just what holds it there against the air)
          const hl = Math.hypot(fx0, fz0) || 1, d = cut ? 0 : acc * this.mass / hl;
          Fx += fx0 * d - v[0] * this.mass * dr; Fz += fz0 * d - v[2] * this.mass * dr;
        } else {
          if (v[1] < -2.2 && alt < 1.8 && mn.t > 0.3) Fy += this.mass * Math.min(5 * G, G + (-v[1] - 2.2) * 14);      // the thrusters catch it before the ground does
          // setting down from a height: it may fall only as fast as the thrusters can still stop by the time it is low
          else if (mn.land && alt >= 1.8) { const vmax = 2.2 + Math.sqrt(2 * G * (alt - 1.8)); if (v[1] < -vmax) Fy += this.mass * Math.min(5 * G, G + (-v[1] - vmax) * 14); }
          if ((on && mn.t > 0.45) || (!mn.land && mn.t > 8)) this.man = null;      // a set-down from a height takes as long as it takes
        }
      }
    }

    // ---- 7. integrate
    v[0] += Fx * this.inv * h; v[1] += Fy * this.inv * h; v[2] += Fz * this.inv * h;
    // torque into the rig's own axes, where the inertia is diagonal
    const lx = Tx * rx + Ty * ry + Tz * rz, ly = Tx * ux + Ty * uy + Tz * uz, lz = Tx * bx + Ty * by + Tz * bz;
    let wx = w[0] * rx + w[1] * ry + w[2] * rz, wy = w[0] * ux + w[1] * uy + w[2] * uz, wz = w[0] * bx + w[1] * by + w[2] * bz;
    // roll cage: on its side or roof the rig keeps rolling, the way it was already going, until it is back on its tyres
    // A locked axle turns both wheels at one speed, so in a turn the tyres have to scrub: it fights the rig's yaw and
    // widens the turn. The front costs most, since those are the wheels being steered. Loose ground lets the tyres slip
    // and takes most of the fight away.
    if ((this.frontLock || this.rearLock) && Math.abs(this.fwdSpeed) > 0.15) {
      let cap = 0; const ease = 1 - SCRUB_HELD * this.held * Math.max(0, Math.min(1, (this.upY - SCRUB_TILT[0]) / (SCRUB_TILT[1] - SCRUB_TILT[0])));
      for (let a = 0; a < 2; a++) { const L = W[a * 2], R = W[a * 2 + 1]; if ((a ? this.rearLock : this.frontLock) && L.contact && R.contact) cap += Math.min(L.mu * L.N, R.mu * R.N) * this.halfTrack * (a ? LOCK_SCRUB[1] : LOCK_SCRUB[0]) * ease; }
      wy -= Math.max(-cap, Math.min(cap, wy * cap / 0.12)) / this.Iy * h;
    }
    // Stability control (with the other road manners, above a jog): when the rig turns faster than the steering asks,
    // or keeps turning with the wheel straight, one front brake pulls it back in line. It can use part of one tyre's
    // grip, so a rig thrown hard enough still slides, and what it takes scrubs a little speed.
    if (this.aid > 0 && !this.pivoting && !input.handbrake) {      // the handbrake is the driver asking for the slide
      let on = 0, mu = 0, N = 0; for (const wh of W) if (wh.contact) { on++; mu += wh.muNow || wh.mu; N += wh.N; }
      const fw = this.fwdSpeed;
      if (on >= 2 && fw > 4) {
        mu /= on; const lim = mu * G / fw, want = Math.max(-lim, Math.min(lim, -fw * (Math.tan(this.steer) - Math.tan(this.rearSteer)) / (this.a + this.b)));
        // more yaw than asked, in either direction
        const e = wy - want, over = want === 0 ? e : (Math.sign(e) === Math.sign(want) || Math.abs(want) < Math.abs(e) ? e : 0);
        // (the driver's switch: Sport waits for a real slide and pulls less hard; Off leaves the rig to the driver)
        const hardT = W[2].surf === ASPHALT ? trn : null, ex = Math.abs(over) - (hardT ? hardT.tail[this.aidMode === 1 ? 1 : 0] : this.aidMode === 1 ? ESC_SPORT[0] : ESC_DEAD), escK = this.aidMode === 2 ? 0 : this.aidMode === 1 ? hardT ? hardT.tail[2] : ESC_SPORT[1] : 1;
        if (ex > 0 && escK > 0) { const cap = ESC_MU * mu * N * 0.5 * this.halfTrack / this.Iy * h, d = Math.min(ex * ESC_GAIN * h, cap, ex) * this.aid * escK;
          wy -= Math.sign(over) * d; this.esc = 0.25;
          const k = 1 - Math.min(0.02, d * this.Iy / this.halfTrack / (this.mass * Math.max(4, fw)) ); v[0] *= k; v[2] *= k; }
        // And it damps the weave: the rig should turn as fast as its path is bending. Turning faster or slower than that is
        // the tail swinging out or back, and left alone a tall rig at speed swings about once a second through a long bend.
        { const pv = this.vEsc || (this.vEsc = [v[0], v[2]]), ax = (v[0] - pv[0]) / h, az = (v[2] - pv[1]) / h, s2 = v[0] * v[0] + v[2] * v[2]; pv[0] = v[0]; pv[1] = v[2];
          const path = this.pathRate = (this.pathRate || 0) + ((v[2] * ax - v[0] * az) / s2 - (this.pathRate || 0)) * Math.min(1, h / 0.08);
          const sw = wy - path, capW = ESC_MU * mu * N * 0.5 * this.halfTrack / this.Iy * h;
          // (the wheel turned back while the path still bends: the nose is coming straight because the driver asked, and
          // damping that would hold the turn on. It lets go by how much less turn the wheel asks for than the path has.)
          const back = wy * path > 0 && Math.abs(wy) < Math.abs(path) && Math.abs(want) < Math.abs(path) ? 1 - (want * path > 0 ? want / path : 0) : 0;
          const dW = Math.max(-capW, Math.min(capW, sw * WEAVE_GAIN * h)) * this.aid * (this.aidMode === 2 ? 0 : this.aidMode === 1 ? ESC_SPORT[2] : 1) * (1 - WEAVE_BACK * back * Math.max(0, Math.min(1, (fw - FAST[0]) / (FAST[1] - FAST[0]))));
          // The driver holding the wheel hard over is asking for the nose to come round: while it swings into the turn the
          // damping lets go, and it comes back as the tail gets out to TURN_TAIL (more of it on loose ground). Without
          // this the aid took a fifth to a third of the first second of every turn-in. (Above trail pace only, ROAD: the
          // obstacles are run at up to 20 mph with this damping as it was.)
          const tail = Math.abs(Math.atan2(v[0] * rx + v[1] * ry + v[2] * rz, fw)), most = W[2].surf === ASPHALT || W[2].surf === ROCK ? TURN_TAIL[0] : TURN_TAIL[1];
          const into = sw * want > 0 ? Math.max(0, Math.min(1, (fw - ROAD[0]) / (ROAD[1] - ROAD[0]))) * Math.max(0, Math.min(1, (Math.abs(input.steer) - 0.6) / 0.3)) * Math.max(0, Math.min(1, 1 - tail / most)) : 0;
          this.swing = sw; wy -= dW * (1 - into); }
        // Braking with the wheel straight, the brakes are shared side to side to hold the heading the rig had when the
        // pedal went down: a camber or a rough patch no longer pulls a braking rig off its line. Any steering ends it.
        const hold = Math.min(1, brake / 0.3) * Math.max(0, 1 - Math.abs(input.steer) / 0.12);
        if (hold > 0) { this.yawI = (this.yawI || 0) + wy * h; const cap = ESC_MU * mu * N * 0.5 * this.halfTrack / this.Iy * h;
          wy -= Math.max(-cap, Math.min(cap, (this.yawI * BRAKE_HOLD[0] + wy * BRAKE_HOLD[1]) * h)) * hold * this.aid; } else this.yawI = 0;
      } else this.yawI = 0;
    } else this.yawI = 0;
    // The brake's heading hold again, below the speed where the road manners wake: stopping hard on a steep fin with a
    // camber, the rig slewed 20 degrees in its last three metres. Wheel straight, pedal down, from a crawl (HOLD_SLOW).
    { const lowK = (1 - this.aid) * Math.max(0, Math.min(1, (Math.abs(this.fwdSpeed) - HOLD_SLOW[0]) / (HOLD_SLOW[1] - HOLD_SLOW[0]))),
        hold = Math.min(1, brake / 0.3) * Math.max(0, 1 - Math.abs(input.steer) / 0.12);
      let on = 0, mu = 0, N = 0; if (lowK > 0 && hold > 0 && !this.pivoting && !input.handbrake) for (const wh of W) if (wh.contact) { on++; mu += wh.mu; N += wh.N; }
      if (on >= 2) { this.yawL = (this.yawL || 0) + wy * h; const cap = ESC_MU * mu * N * 0.5 * this.halfTrack / this.Iy * h;
        wy -= Math.max(-cap, Math.min(cap, (this.yawL * BRAKE_HOLD[0] + wy * BRAKE_HOLD[1]) * h)) * hold * lowK; } else this.yawL = 0; }
    if (this.esc > 0) this.esc -= h;
    this.absT = absHit ? 0.15 : Math.max(0, this.absT - h); this.absOn = this.absT > 0;
    let lzc = 0;
    if (this.cage && uy < 0.8) { this.rollDir = this.rollDir || (Math.abs(wz) > 0.25 ? Math.sign(wz) : ry > 0 ? -1 : 1); lzc = this.rollDir * this.mass * G * 1.7; if (Math.abs(wz) > 2.2) lzc = 0; }
    else this.rollDir = 0;
    // The Batpod never goes over: where it would fall, its tyres roll round the long axis under it and it stays upright.
    if (this.rig.pod) {
      const a = this.podRoll || 0, over = Math.abs(ry) - 0.1;
      // They also flip half a turn sideways, as in the film, whenever it is thrown about: a sideways slide, full lock
      // at speed, or the handbrake in a turn. One flip each time, and the next once it has straightened up.
      const lat = v[0] * m[0] + v[1] * m[1] + v[2] * m[2], st = input ? input.steer || 0 : 0, sp = Math.abs(this.fwdSpeed);
      const trig = Math.abs(lat) > 0.9 ? Math.sign(lat) : Math.abs(st) > 0.7 && sp > 4 ? Math.sign(st) : input && input.handbrake && Math.abs(st) > 0.25 && sp > 1.5 ? Math.sign(st) : 0;
      if (over > 0) { this.podRoll = a + Math.sign(ry) * Math.min(14, 5 + over * 60) * h; this.podTo = null; }
      else {
        if (trig && !this.podTrig) this.podTo = (Math.round(a / Math.PI) + trig) * Math.PI;
        const to = this.podTo != null ? this.podTo : Math.round(a / Math.PI) * Math.PI, rate = (this.podTo != null ? 13 : 6) * h;
        this.podRoll = a + Math.max(-rate, Math.min(rate, to - a)); if (this.podTo != null && Math.abs(to - this.podRoll) < 1e-3) this.podTo = null;
      }
      this.podTrig = !!trig;
    }
    wx += lx / this.Ix * h; wy += ly / this.Iy * h; wz += (lz + lzc) / this.Iz * h;
    if (this.rig.pod) wz = -ry * 14;      // whatever pushed it, the frame swings back to level
    const dampA = 1 - (0.25 + Math.min(3, (this.wetVol || 0) * 1.5)) * h; wx *= dampA; wy *= dampA; wz *= dampA;
    if (this.airborne > AIR_AFTER && !mn && !world.arena && !this.rig.pod && uy > 0.5 && this.speed > AIR_FROM) {
      // Off a jump at speed the driver trims the nose: gas holds it up, the brake drops it (a wheel spun up or stopped turns
      // the rig the other way), and it comes round toward the lie of the ground it is about to land on. It used to keep the
      // angle of the ramp, land on its tail and be thrown over its nose.
      const dir = 1 / Math.max(1, Math.hypot(v[0], v[2])), ax = p[0] + v[0] * 0.6, az = p[2] + v[2] * 0.6;
      const lie = Math.atan((world.height(ax + v[0] * dir * 4, az + v[2] * dir * 4) - world.height(ax, az)) / 4) * (this.fwdSpeed < 0 ? -1 : 1);
      const to = Math.max(-0.45, Math.min(0.45, lie)) + 0.05 + AIR_GAS * drive - AIR_BRAKE * brake, want = Math.max(-AIR_RATE, Math.min(AIR_RATE, (to - Math.asin(Math.max(-1, Math.min(1, -m[7])))) * 1.8));
      wx += Math.max(-AIR_TRIM, Math.min(AIR_TRIM, (want - wx) * 4)) * h;
    }
    w[0] = rx * wx + ux * wy + bx * wz; w[1] = ry * wx + uy * wy + by * wz; w[2] = rz * wx + uz * wy + bz * wz;
    if (mn) {
      // in flight the thrusters hold the car where the manoeuvre wants it: turning about one of its own axes, or level
      // A flight that begins with a roll (the take-off roll, js/gadgets.js) starts turning once the car is clear of the
      // ground, and goes on as a plain hover when it has come round.
      if (mn.hover && mn.axis != null && mn.t0 == null && p[1] - this.cgH - world.ground(p[0], p[2]) > FLY_ROLL_AT) mn.t0 = mn.t;
      const spin = mn.axis != null && mn.ang < mn.total && (!mn.hover || mn.t0 != null);
      if (spin) {
        const ts = Math.min(mn.t - (mn.t0 || 0), mn.T), rate = Math.max(1.6, Math.PI / 2 * mn.total / mn.T * Math.sin(Math.PI * ts / mn.T)), a = mn.axis * 3, k = rate * mn.dir;
        mn.ang += rate * h; w[0] = m[a] * k; w[1] = m[a + 1] * k; w[2] = m[a + 2] * k;
      } else {
        let lx2 = -uz, lz2 = ux; const l = Math.hypot(lx2, lz2);
        if (uy < 0) { const s = l > 1e-3 ? 1 / l : 0; lx2 = s ? lx2 * s : 1; lz2 *= s; }      // past half way over: keep coming round at full rate
        w[0] = lx2 * 7; w[2] = lz2 * 7; w[1] = mn.hover ? -(input.steer || 0) * 1.5 : w[1] * (1 - 4 * h);
      }
    }
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    const q = this.q, hx = w[0] * h * 0.5, hy = w[1] * h * 0.5, hz = w[2] * h * 0.5;
    const qx = q[0] + hx * q[3] + hy * q[2] - hz * q[1], qy = q[1] + hy * q[3] + hz * q[0] - hx * q[2], qz = q[2] + hz * q[3] + hx * q[1] - hy * q[0], qw = q[3] - hx * q[0] - hy * q[1] - hz * q[2];
    const ql = 1 / Math.hypot(qx, qy, qz, qw);
    q[0] = qx * ql; q[1] = qy * ql; q[2] = qz * ql; q[3] = qw * ql;
    this._basis();
    // engine note: the gearbox in gearbox.js, only for the tachometer and the sound
    this.box.plain = this.aidMode === 2;
    { let on = 0, off = 0; for (const wh of W) if (wh.contact) { if (wh.surf === ASPHALT) on++; else off++; } if (on + off) this.box.loose = off > on; this.box.split = on > 0 && off > 0; this.box.road = Math.abs(fwd); this.box.soft = this.mode === "sand" || this.mode === "mud" || this.mode === "slippery"; }      // (in the air it keeps what it last stood on)
    // What holding this speed takes, for the gearbox: the push less what goes into gaining speed, as a share of the engine's peak power
    // (not while tires spin: the push is not reaching the ground then).
    { const a = (fwd - (this._fwdWas === undefined ? fwd : this._fwdWas)) / h; this._fwdWas = fwd; this._hold = (this._hold || 0) + (this._push - this.mass * Math.max(-15, Math.min(15, a)) - (this._hold || 0)) * Math.min(1, h / HOLD_T);
      this.box.need = spinMax > 0.8 || input.reverse || fwd < 1 ? 0 : Math.max(0, this._hold) * fwd / Math.max(1, this._cap); }
    this.rpm = this.box.step(Math.abs(vd), boxTop, thr, input.brake || 0, spinMax, h, this.load, tcLow);
    this.gearNo = this.box.g; this.shiftN = this.box.n; this.shiftDir = this.box.dir; this.boxKind = this.box.feel;
  }

  // Against something solid that stands still (a rail, a wall, a tree, a parked car). (rx, rz): where it touches, from the middle
  // of the rig; (nx, nz): the way out. Takes out the speed into it and `bounce` more, turns the rig by where it was hit (a touch on the
  // nose swings the nose away), and scrapes `rub` of the push off the speed along it. Returns the speed it went in with, m/s.
  bump(rx, rz, nx, nz, bounce, rub) {
    const v = this.v, w = this.w, vn = (v[0] + w[1] * rz) * nx + (v[2] - w[1] * rx) * nz; if (vn >= 0) return 0;
    if (-vn > (this.bumped || 0)) this.bumped = -vn;      // (for rub.js, which clears it)
    if (this.harm) this.harm.solid(-vn, rx, rz, nx, nz);
    const arm = rz * nx - rx * nz, j = -(1 + bounce) * vn / (this.inv + arm * arm / this.Iy);
    v[0] += nx * j * this.inv; v[2] += nz * j * this.inv; w[1] += j * arm / this.Iy;
    const ux = -nz, uz = nx, vt = v[0] * ux + v[2] * uz, cut = Math.min(Math.abs(vt), rub * j * this.inv) * Math.sign(vt);
    v[0] -= ux * cut; v[2] -= uz * cut;
    return -vn;
  }
  _hit(amount, kind) {
    if (amount <= 0.2) return;
    // heard and felt; what is broken by it is worked out by `harm`, when the Damage switch is on (js/harm.js)
    this.events.push({ type: "hit", amount, kind });
  }

  heading() { return Math.atan2(-this.m[6], this.m[8]); }
  forward(out) { out[0] = -this.m[6]; out[1] = -this.m[7]; out[2] = -this.m[8]; return out; }
  // World position of a point given in the rig's axes.
  toWorld(x, y, z, out) {
    const m = this.m, p = this.p;
    out[0] = p[0] + m[0] * x + m[3] * y + m[6] * z; out[1] = p[1] + m[1] * x + m[4] * y + m[7] * z; out[2] = p[2] + m[2] * x + m[5] * y + m[8] * z;
    return out;
  }
  // Is the rig going nowhere while trying? (for the hints)
  stuck(input) { return Math.abs(input.drive) > 0.4 && Math.abs(this.fwdSpeed) < 0.25; }
}

// Note on a body point (or an axle's housing) that it is on the ground: the hardest it was pressed, the fastest it slid, how
// far it has dragged and where it is. Only written down here, never read by the physics.
function rubbed(o, F, tv, h, x, z) { if (F > (o.rubF || 0)) o.rubF = F; if (tv > (o.rubS || 0)) o.rubS = tv; o.rubD = (o.rubD || 0) + tv * h; o.rubX = x; o.rubZ = z; }

// Road manners (the owner, 2026-12-24: "You roll too easy in this game, like unrealistically easy", "pavement does not
// handle like pavement", "going straight should not be as hard as it is").
const AIR_AFTER = 0.1, AIR_FROM = 8, AIR_GAS = 0.07, AIR_BRAKE = 0.2, AIR_RATE = 0.6, AIR_TRIM = 1.2;   // in the air: after how long (s) and from what speed (m/s) the nose is trimmed, what the pedals ask of it (rad), how fast it turns (rad/s) and how hard that is asked for (rad/s²)
// Landings: a rig that was in the air this long (s), and is moving faster than AIR_FROM, is "spent" for LAND_FOR (s): what pushes it back up on the way out is cut by
// these shares, at the bump stops, the tyres and the frame, so a jump ends in one thump and not a string of bounces. (LAND_AFTER was 0.45: a dip in a bend
// is over in 0.1 s, and low cars pattered across the road after one. Under 0.06 a rig skipping on gravel counts, and the Corvette is slow to straighten.)
const LAND_AFTER = 0.06, LAND_FOR = 1.2, LAND_STOP = 1, LAND_TYRE = 0.7, LAND_BODY = 0.8;
const DAMP_KNEE = 0.55, DAMP_KNEE_REB = 0.9, DAMP_BLOW = 0.25;   // damper: the wheel speed (m/s) where it blows off in bump and in rebound, and the slope beyond
const TYRE_GIVE = 0.14, TYRE_RATE = 1.6;   // the sidewall: how far it squashes past full travel (share of the tyre's radius) and how stiff it is (times the spring)
const HIT_G = 2.3, HIT_SOFT = 0.8, HIT_PITCH = 0.6;      // road manners: load at one corner past HIT_G times its resting load is cut by HIT_SOFT at speed
const TYRE_SOAK = 0.025, TYRE_TAU = 0.04;   // the carcass at speed: how much quick wheel movement (m either way) it swallows, and how quick is quick (s)
const STOP_BACK = 0.4, STOP_BACK_AT = 0.6;   // share of its force the bump stop gives back on the way out, at speed and once the wheel is leaving it this fast (m/s); crawling it gives it all back
const EB_MIN = 0.03, EB_REV = 4.2, EB_MAX = 0.2, EB_EV = 0.16;   // feet-off engine braking in high range, in g: the least, what the revs add (times revs squared over speed), the most, and an electric rig's regeneration
const EB_TURN = 0.5;                      // share of the tyres' grip engine braking leaves free at full steering lock
const EB_WHEEL = [0.1, 0.4], EB_JOG = [1.6, 0.6], EB_DOWN = [0.1, 0.08], EB_FIRM = [0.4, 0.2];   // ... and what it takes to count before the turn is held, each from, over how much more: the wheel's angle, the speed (m/s), the slope, the lightest wheel's load (share of an even one)
const EB_LOW = 0.9, EB_HIGH = 0.55, EB_GAIN = 2.4;   // engine braking down a hill: the share of the slope's pull it cancels in low and in high range, and the extra hold on speed in low range
const ABS_FROM = 1.2;                   // anti-lock brakes are fully in by this wheel speed, m/s
const HOLD_SLOW = [0.4, 1.2];            // the brake's heading hold fades in between these speeds (m/s) below the other aids
const BRAKE_HOLD = [30, 8];              // braking straight: how hard the heading is held (1/s2 on the angle lost, 1/s on the yaw)
const BUMP_STOP = 5;                     // past full travel the tyre and the bump stop carry the hit: this many times the spring rate (9 threw a light rig over)
const NORMAL_WIDE = 0.9;                 // how much wider (m) the ground slope is read under a tyre at speed
// --- road, track and rally (all of it scaled by road speed, ROAD)
const LOAD_SENS = 0.16, LOAD_EVEN = 0.05, LOAD_AERO = 0.75;   // grip lost per doubling of a tyre's load, what is given back all round, and how much of a wing's load the tyre was built for
const AERO_GIVE = 0.012, AERO_ZETA = 1;                // how far a corner moves (m) before what carries its downforce lets go of it
const STEER_G_MU = 1.1;                 // tyres with more grip than this get the lock to use it
const TC_SPORT = [0.6, 2.2], ESC_SPORT = [0.22, 0.6, 0.35];   // Sport: extra torque allowed and the wheelspin (m/s) it settles at; stability control's slack (rad/s), its strength and its weave damping
const LC_GRIP = 0.985, LC_END = 30;      // launch control: share of the tyres' grip it asks for, and the speed (m/s) it hands back at
const SPIN_SLIDE = [0.3, 1.2];          // wheelspin (m/s) from which a tyre's grip follows its slide, and over how much more it does so fully
const ABS_SHARE = 0.25;                 // share of a tyre's cornering grip hard braking takes at speed
const WET_ROAD = [0.22, 0.42], WET_PLANE = 0.15;   // grip a soaked road takes from a treaded tyre and from a slick, and what standing water adds by 115 mph
const ROAD = [8, 14];                    // m/s: where the road, track and rally physics fades in (18 to 31 mph)
const AIDS = 1;                          // 0 turns traction control, the braking share and roll mitigation off
const MODE_SPIN = 1.5;                    // the most wheelspin (m/s of tread) a terrain mode allows on the soft ground it is made for
const WIDE_AT = 0.85, WIDE_T = [0.8, 0.4], WIDE_DEC = [2.2, 3], WIDE_MS = [5, 6.5], WIDE_MS_ROAD = [6, 8], WIDE_MS_REAR = [10, 12], WIDE_BACK = 0.6;   // running wide: how far over the wheel is, seconds before the speed is brought down and how fast (m/s²; loose ground, pavement), and the speeds (m/s) it fades in between
const LOOSE_GAS = [0.35, 0.2, 0.4];      // off pavement above trail pace: the most of the engine's pull taken off for steering, the share of the wheel it starts at, and how much more of the wheel until it is all in
const WIDE_LOW = [1.6, 0.2];            // running wide: half the track over the height of the mass below which the speed is brought down, in full this much lower (a Supra is 1.65, a C10 1.47, a Wrangler 1.13)
const WIDE_BRAKE = [0.15, 0.3], WIDE_TAIL = 0.14, WIDE_AERO = [1.5, 1.9];     // the most brake it uses (loose ground, pavement), the tail angle (rad) that lets go of it, and the grip from wings that needs none of it
const HELD = [0.4, 1];                // seconds at the stop before a turn counts as held, and until it counts in full
const PIVOT_HOLD = 0.6, PIVOT_TAIL = 0.55;      // turn assist: seconds it works on after the pedal is let go, and how far the tail steps out (share of the front wheels' angle)
const AID_FROM = 4, AID_FULL = 10;       // they fade in between these speeds, m/s
const GUARD_BACK = 0.6;
const HOLD_UP = 0.7;                     // the most side grip stickier tires than its own give a rig, as a share of what would tip it
const ROLL_FROM = 0.62, ROLL_FULL = 0.95, ROLL_CUT = 0.55;   // side grip given up as the inside tyres unload (share of load moved across)
const NITRO_GAIN = 1.5;
const HB_MU = 0.85;          // a locked, sliding tyre against a rolling one
const tyreMass = d => 43 * Math.pow(d / 35, 3);      // one tyre on its wheel, kg, by its height in inches
const MONSTER_R = 0.7, MONSTER_W = 0.36;   // tyres past this radius (m) push the track out; their width as a share of their height
const TIRE_KG = 9;          // what an inch of tyre diameter adds over the set of four, kg (33s to 40s: about 60)
const LIMIT_SOFT = 2;                    // the slip at which side grip peaks, in times the slip a stiff tyre would need (1 at a crawl)
const SLIDE_FADE = [1.5, 6, 0.08, 0.04]; // sliding sideways between these speeds (m/s) a tyre gives up to this share of its peak, on pavement and off
const LAT_LOAD = 2;                      // side grip stops growing past this many times the tyre's resting load (at speed)
const TIP_TURN = [0.25, 0.6];           // and only as the wheel is turned this far (share of full lock)
const TIP_SLOW = [2.5, 5];                // the two-wheel guard fades in between these speeds (m/s), well below the other aids
const TIP_FROM = 0.3, TIP_FULL = 0.6, TIP_LEAD = 0.3, TIP_CUT = 0.9;   // up on two wheels: lean (rad, plus this many seconds of its roll rate) where the loaded tyres let go, and how much
const SLIDE_FREE = 0.06, SLIDE_BACK = 1.2;   // steering into a slide: free up to this angle (rad), then lock is taken back at this rate
const WEAVE_GAIN = 8, WEAVE_BACK = 0.8;   // how hard the weave is damped (1/s), and how much of that lets go when the driver straightens the wheel
const ESC_DEAD = 0.05, ESC_GAIN = 7, ESC_MU = 0.55;   // stability control: slack (rad/s), how hard it pulls the yaw back (1/s), share of one tyre's grip it may use
const REAR_STEER_FULL = 3, REAR_STEER_OUT = 10;      // rear steering: all of it below the first speed, none above the second (m/s)
const TURN_TAIL = [0.175, 0.24];      // turn-in: the anti-weave damping is back in full with the tail this far out, rad (pavement and rock, loose ground)
const STEER_MU = 1.12, STEER_SLIP_HARD = 0.0825;      // the lock at speed: this much over the grip the fronts have, and this much slip on pavement (rad)
const STEER_SOFT = 0.35, STEER_LAG0 = 0.03, STEER_LAG = 0.2, STEER_T0 = 0.14, STEER_T = 0.5;      // per-rig steering feel (this.sharp)
const STEER_G = 11.8, STEER_SLIP = [0.15, 0.08], FAST = [10, 15]; // steering at speed: the lock for this much cornering (m/s²) plus this much slip (rad), on loose ground less of it from 22 to 34 mph (FAST, m/s): past the slip the tyres can use the thumb only winds the wheel up
const PAVE_OFFROAD = 0.8;                // an off-road tyre's grip on asphalt, as a share of a road tyre's
const ARB_SOLID = 0.7;                   // a solid front axle's sway bar, as a share of the spring rate (0.9 on an independent front)
const ROLL_SOLID = 0.5;                  // a solid axle's side-to-side stiffness, as a share of an independent one's
const GP_REF = 0.4445 * 0.4445 / 5980;   // 1 / (load per tyre over radius squared) for the reference rig
// What each piece of gear weighs and where it is carried: [kg, where, what it adds to the drag coefficient].
// roof: on the roof; cage: up in the cabin's corners; belly: under the floor; nose: on the front bumper; cabin: inside.
// Figures are typical catalogue weights (a 10,000 lb winch with rope and plate, a steel skid set, a six-point cage).
const BIG_BRAKES = [1.3, 0.13], WING = [0.9, 0.2];      // what the Big Brakes card does to what the brakes can hold, and how much more of a tyre's grip they use at speed; the Rear Wing card's downforce (newtons per (m/s) squared) and how much higher the most of it is, in g
export const GEAR_LOAD = { "big-brakes": [14, "belly", 0], "rear-wing": [16, "tail", 0.035], "armor-plating": [180, "belly", 0.01], "ram-bumper": [75, "nose", 0.01], "radiator-guard": [18, "nose", 0], "run-flats": [22, "belly", 0], "police-scanner": [2, "cabin", 0], "fake-plates": [1, "tail", 0],
   "roll-cage": [40, "cage", 0], "skid-plates": [50, "belly", 0], "winch": [38, "nose", 0], "traction-boards": [8, "roof", 0.01], "snorkel": [4, "cage", 0.005],
  "shovel": [3, "cabin", 0], "spare-tire": [35, "tail", 0], "gas-cans": [38, "tail", 0], "rooftop-tent": [62, "roof", 0.06], "tow-strap": [4, "cabin", 0], "afterburner": [85, "roof", 0.05],
  "nitrous": [14, "roof", 0.01], "thrusters": [45, "cabin", 0], "trail-lights": [12, "roof", 0.03], "coilovers": [10, "belly", 0], "portal-axels": [36, "belly", 0] };
// Drag coefficients. Makers' published figures where I know one (from memory, not a fetched sheet), an estimate for the
// kind of body otherwise. The old model gave every rig the Wrangler's drag.
const CD = { "jeep-wrangler-jl": 0.454, "ford-bronco": 0.55, "suzuki-jimny": 0.54, "mercedes-g-class": 0.48, "defender-new": 0.40, "rivian-r1t": 0.30, "gmc-hummer-ev": 0.50, "cybertruck": 0.335,
  "toyota-trd-pro": 0.37, "lexus-gx": 0.37, "toyota-older": 0.42, "toyota-fj40": 0.58, "chevy-k5": 0.55, "defender-classic": 0.59, "willys-mb": 0.65, "humvee": 0.65, "ineos-grenadier": 0.52,
  "ford-ranger-raptor": 0.44, "ford-f150-raptor-r": 0.50, "toyota-supra-mk4": 0.32, "aston-db5": 0.38, "porsche-gt3-rs": 0.39, "corvette-zr1x": 0.34, "delorean": 0.34, "tesla-roadster": 0.26,
  "audi-quattro-s1": 0.48, "lancia-delta-s4": 0.44, "red-bull-rb1": 0.92, "cherry-bomb": 0.36, "hitch": 0.6, "unimog": 0.72, "grave-digger": 0.8, "dune-buggy": 0.6, "tumbler": 0.62 };
const CD_TYPE = { open: 0.62, suv: 0.48, pickup: 0.46, cyber: 0.34, sports: 0.34, f1: 0.92, rally: 0.46, pod: 0.6 };
const RHO0 = 1.225, AIR_H = 8400;         // air at sea level (kg/m3) and the height (m) over which it thins by 1/e
// The wheel as a thing with weight, width and spin, and the ground it marks (2026-12-25).
const TYRE_SAG = 0.022, TYRE_ZETA = 0.08, TYRE_SOFT = 0.45, TYRE_MAX = 5, TYRE_BACK = 0.3, TYRE_BACK_AT = 0.8;   // a 35's squash under its resting load (m), the carcass's damping, how much softer it is at crawl pressure, the most it can push (times its resting load)
// A trunk, a post or a parked car is hit with a bumper that gives: only this share of the lever turns the rig, or its tail swings into the same tree.
export const ROUND = 0.15;
const TYRE_LEAN = 0.16;                    // the lean (rise over run across the tread) a tyre takes up in its sidewalls: about 9 degrees
const TYRE_WRAP0 = 0.012, TYRE_WRAP_AIR = 0.9, TYRE_WRAP = 0.6;   // how far the tread gives over an edge (m), what airing down adds (times the squash), and how far the tyre settles into what it wraps
const PATCH_MIN = 0.85;                   // grip left with only one shoulder of the tread down
// The Roadster's fans (the owner, 2026-12-26: "make sure it's doing its job. I feel like I can't climb up walls"). They
// press the car onto whatever its wheels are on with FAN_G of its weight (it was half that, and only with two wheels
// down), the tyres grip FAN_MU times as hard, the skirts let the body slide where it touches (FAN_SLIP of the usual
// drag: a nose meeting a wall used to stop the car dead), and on steep ground the motors may push up to FAN_F times
// as hard as on the flat, since a car held on by fans is not limited by its weight on the tyres. Measured by
// tests/fans.mjs: with the fans it climbs 75 degrees at part throttle; without them it stops below 45.
const FAN_G = 1, FAN_MU = 2.2, FAN_SLIP = 0.3, FAN_F = 2;
export const FLY_TOP = 44.7, FLY_BOOST = 18;   // flying flat out: the speed it reaches (m/s: 100 mph) and how hard the rear thrusters push to get there (m/s2)
export const FLY_CUT = 0.95;   // the steering this far down (of 1) cuts the thrusters; short of it is a held descent
export const FLY_ROLL_AT = 1.7;   // how far off the ground (m) the car must be before a take-off roll begins, so a corner does not catch
export const FLY_ALT = [1.2, Infinity, 2.2], FLY_RATE = [7, 6];   // flying: the lowest the thrusters hold the car over the ground, the highest (none: the owner wants no ceiling) and where a flight starts (m); climb and descent at full stick (m/s)
const J_MAX = 900, SPIN_EB = 0.1, SPIN_LOSS = 20;   // most engine flywheel the wheels can feel (kg m2), a shut throttle's drag on a spinning wheel (share of first-gear torque), and the tyre's own churning loss (N m per m/s)
const HOLD_T = 0.5;                       // s over which it judges what the climb takes
const CLIMB_EFF = [0.5, 0.05];            // how much of `share` a climb gives back (road.js PULL), and the slope (sine) it starts from
const ROAD_PEDAL = [0.75, 7, 6];          // the pedal's curve at speed, and where it comes in: from this speed, fully this much faster (m/s)
const TC_AWAY = [0.12, 0.8];               // pulling away on pavement: it asks for this much more or less than the tyres' grip as they turn slower or faster than this past the road (m/s)
const TC_BITE_ROAD = 0.1, TC_BITE_MOST = 0.4;                 // the same on asphalt, where a tyre catches again at once
const EDIFF = 4.5, EDIFF_YAW = 0.12, SPLIT_MU = [1.25, 1.5];      // how many times the slipping wheel's drive the gripping one gets; the swing at which it has let go of it (rad/s); how many times the grip one side must have of the other for that to start, and to work in full
const TC_LOOSE = [2, 4];                 // m/s: where traction control fades in for rigs that spin round on their own power
const TC_WILD = [180, 260];              // watts per kilogram: from here to here that also counts for a trail rig in 4H. The strongest as built is under 180 (Cybertruck, 168)
const ROAD_DIFF = [2.8, 0.1, 0.3, 1], TC_BRAKE = [14, 0.8];   // on the road: a limited-slip differential's bias and its preload (share of the axle's resting load, as push at the tread); what a motor for each wheel or traction control's brake can hold a tyre in the air with; how much of that brake Sport keeps. Its brake on a spinning tyre: how hard (1/s) and the spin (m/s) it leaves alone
const TC_DOWN = [0.1, 0.2];                // seconds at least three tyres must have been on the ground before traction control judges a differential, and until it does in full
const TC_BITE = 0.3;                      // how far under the tyres' grip traction control goes while one is still spinning
const STALL_T = 1.2;                      // seconds a clutch box can be leant on at a standstill before the engine stalls
const RUT_KEEP = 0.6, RUT_MAX = 0.22;     // share of a tyre's sinking that stays in the ground, and the deepest a rut gets (m, times the ground's softness)
const HOP_ZETA = 0.35, HOP_FROM = 7, HOP_HIGH = 2.5;     // how well the shock holds a hub still on its tyre at speed (1 is dead at once), and the speed it starts from, m/s: above anything done on an obstacle
const HUB_OVER = 1.2;                    // the bump stop is a spring that keeps getting firmer (as it always was here): past this much of it the hub is solid with the body, m
const DIFF_HALF = 0.13;                   // half the width of a differential housing, m
const FLOOR_UP = 0.18;                     // the cabin floor above the lowest point of the belly, m (the frame below it holds no water out)
const CURRENT_K = 550;                    // water's push on a square metre at 1 m/s, N
const BOARD = { mu: 1.05, rr: 0.02, soft: 0, air: 0, float: 0, lat: 1, drop: 0.1, terrain: null };

function qmul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
