// The sixteen rigs of Mud, Steel, and Glory, with the numbers the driving model needs.
// Same ids, names and paint as client/games/mud-steel-glory/js/data.js + rigs.js.
// After them come rigs that are only in this game (Matt asked for them, 2026-12-23): the Ineos Grenadier and the
// Tumbler from the Dark Knight films. Every rig's picture is art/rigs/<id>.webp, taken by tools/rig-hero/cards.mjs (`art: true` on a row is from before that and does nothing).
//   mass kg · wb wheelbase m · track m · tire diameter in · tq wheel torque in first gear, high range, N·m
//   kw peak power · low low-range ratio · travel suspension travel m · clr ground clearance m · steer max wheel angle deg
//   (mass, kw and clr are overwritten from the published figures in SPEC below)
//   Body shape (metres): fo/ro front and rear overhang, hood height of the bonnet line, belt of the window sills, roof,
//   ws where the windscreen base sits behind the front axle, rake how far its top leans back, tail how far the rear glass leans in.
function R(id, name, trim, o) { return Object.assign({ id, name, trim }, o); }
// Where a thruster rig's fans and cold-gas outlets are, in metres, one side only (each is mirrored across the car): x out
// from the middle, y up from the ground, and for `lift` a distance in from the nose (positive) or from the tail (negative).
// `rear` outlets and the fans are on the tail face. This one table places them in the model (tools/rig-hero/rigs/
// tesla-roadster.mjs), in the gas the game draws (js/gadgets.js, js/scenery.js) and in tests/models.mjs: move one here and
// rebuild the model, and all three follow. CARD_JETS is the same for a rig wearing the Thrusters card: it matches the nozzle
// bar js/gear-looks.js bolts on, so it does not move when the Roadster's does.
export const JETS = { fanX: [0.15, 0.45], fanY: 0.34, rear: [[0.13, 0.56], [0.39, 0.56]], lift: [[0.9, 0.3, 0.35], [0.8, 0.26, -0.067]], roll: [[0.95, 0.45, 0]] };
export const CARD_JETS = { fanX: [0.18, 0.54], fanY: 0.56, rear: [[0.36, 0.32], [0.6, 0.32]], lift: [[0.9, 0.3, 0.35], [0.9, 0.3, -0.3]], roll: [[0.95, 0.45, 0]] };
// The same outlets as points in the car's own space (x, y, z; front is -z), both sides, for a car whose nose and tail are at these z.
export function jetPoints(rig, noseZ, tailZ) {
  const j = rig.jets || CARD_JETS, both = (l, f) => l.flatMap(p => [-1, 1].map(s => f(p, s)));
  return { fanY: j.fanY, fans: both(j.fanX, (x, s) => s * x).sort((a, b) => a - b), rear: both(j.rear, (p, s) => [s * p[0], p[1], tailZ]),
    lift: both(j.lift, (p, s) => [s * p[0], p[1], p[2] >= 0 ? noseZ + p[2] : tailZ + p[2]]), roll: both(j.roll, (p, s) => [s * p[0], p[1], p[2]]) };
}
// (the numbers tools/rig-hero/rigs/hitch.mjs prints; `shape` names his screen and nose in js/alive.js, `moods` what his face does differently)
const FACE_HITCH = { shape:"wrecker",mouth:{y:0.777,nose:{z:-2.5305}},p0:[1.3395,-0.7975],p1:[2.0663,-0.6503],xb:0.845,xt:0.763,eyeY:1.703,tip:[0,2.28,3.0195],cable:0.86,
  greet: { wide: 1.33, open: 1.06, teeth: 0, lid: 1.55 },
  moods: { calm: { smile: 0.095, open: 0.85, wide: 0.584, teeth: 0, lid: 0.39, brow: -0.25 }, happy: { smile: 0.115, open: 1, wide: 0.614, teeth: 0, lid: 0.3, brow: -0.1 },
    flying: { smile: 0.08, open: 0.92, wide: 0.48, teeth: 0, lid: 0.12, squint: 0, brow: -0.45, pupil: 0.8 }, launch: { smile: 0.03, open: 0.4, wide: 0.39, teeth: 2, lid: 0.43, brow: 0.75 }, brake: { wide: 0.36 } } };
export const RIGS = [
  R("willys-mb", "Willys MB", "1941", { mass: 1250, wb: 2.03, track: 1.25, tire: 29, tq: 1900, kw: 45, low: 1.97, travel: 0.17, clr: 0.22, steer: 33,
    type: "open", color: "#84783d", fo: 0.55, ro: 0.72, w: 1.57, hood: 1.02, belt: 1.02, roof: 1.75, ws: 0.72, rake: 0.06, tail: 0, spare: true, round: true, flat: true, ev: false }),
  R("toyota-fj40", "Toyota FJ40 Land Cruiser", "1960s", { mass: 1650, wb: 2.29, track: 1.40, tire: 31, tq: 3900, kw: 93, low: 2.31, travel: 0.19, clr: 0.22, steer: 34,
    type: "suv", color: "#67accb", top: "#eceae3", fo: 0.62, ro: 0.93, w: 1.67, hood: 1.12, belt: 1.18, roof: 1.93, ws: 0.82, rake: 0.10, tail: 0.02, spare: true, round: true, ev: false }),
  R("chevy-k5", "Chevy K5 Blazer", "1970s", { mass: 2100, wb: 2.71, track: 1.68, tire: 33, tq: 5600, kw: 123, low: 2.0, travel: 0.21, clr: 0.23, steer: 34,
    type: "suv", color: "#be3026", top: "#eceae3", stripe: "#eceae3", fo: 0.82, ro: 1.15, w: 2.02, hood: 1.17, belt: 1.25, roof: 1.90, ws: 1.02, rake: 0.30, tail: 0.10, ev: false }),
  R("defender-classic", "Land Rover Defender", "Classic", { mass: 1900, wb: 2.36, track: 1.49, tire: 32, tq: 5400, kw: 91, low: 3.32, travel: 0.25, clr: 0.25, steer: 34,
    type: "suv", color: "#829782", top: "#eceae3", fo: 0.68, ro: 0.96, w: 1.79, hood: 1.20, belt: 1.27, roof: 2.02, ws: 0.84, rake: 0.08, tail: 0.02, snorkelX: 0.85, spare: true, rack: true, flat: true, ev: false }),
  R("toyota-older", "Toyota Land Cruiser 80", "1990s", { mass: 2300, wb: 2.85, track: 1.60, tire: 32, tq: 7600, kw: 158, low: 2.49, travel: 0.24, clr: 0.24, steer: 35,
    type: "suv", color: "#862a38", fo: 0.88, ro: 1.10, w: 1.93, hood: 1.15, belt: 1.24, roof: 1.87, ws: 1.02, rake: 0.36, tail: 0.14, ev: false }),
  R("humvee", "AM General Humvee", "HMMWV", { mass: 2800, wb: 3.30, track: 1.82, tire: 37, tq: 9000, kw: 119, low: 2.72, travel: 0.22, clr: 0.41, steer: 32,
    type: "suv", color: "#c7a56d", fo: 0.62, ro: 0.72, w: 2.18, hood: 1.28, belt: 1.34, roof: 1.83, ws: 1.36, rake: 0.20, tail: 0.24, flat: true, wide: true, ev: false }),
  R("jeep-wrangler-jl", "Jeep Wrangler", "Rubicon 392", { mass: 2350, wb: 3.01, track: 1.64, tire: 35, tq: 13600, kw: 350, low: 2.72, travel: 0.29, clr: 0.29, steer: 36,
    type: "suv", color: "#2f5a3d", top: "#1b1e21", fo: 0.72, ro: 1.05, w: 1.90, hood: 1.24, belt: 1.30, roof: 1.92, ws: 1.02, rake: 0.16, tail: 0.03, spare: true, round: true, flares: true, flat: true, ev: false }),
  R("ford-bronco", "Ford Bronco", "Raptor", { art: true, mass: 2600, wb: 2.95, track: 1.87, tire: 37, tq: 13200, kw: 312, low: 3.06, travel: 0.33, clr: 0.33, steer: 35,
    type: "suv", color: "#e07a2b", top: "#1b1e21", fo: 0.78, ro: 1.08, w: 2.18, hood: 1.28, belt: 1.34, roof: 1.98, ws: 1.0, rake: 0.20, tail: 0.04, spare: true, round: true, flares: true, lightbar: true, ev: false }),
  R("toyota-trd-pro", "Toyota 4Runner", "TRD Pro", { mass: 2350, wb: 2.85, track: 1.65, tire: 33, tq: 12000, kw: 243, low: 2.57, travel: 0.25, clr: 0.26, steer: 35,
    type: "suv", color: "#f4f0df", fo: 0.92, ro: 1.18, w: 1.98, hood: 1.16, belt: 1.24, roof: 1.85, ws: 1.0, rake: 0.52, tail: 0.20, rack: true, flares: true, ev: false }),
  R("lexus-gx", "Lexus GX 550", "Overtrail", { mass: 2550, wb: 2.85, track: 1.69, tire: 33, tq: 11200, kw: 260, low: 2.57, travel: 0.26, clr: 0.27, steer: 35,
    type: "suv", color: "#c3a27e", fo: 0.92, ro: 1.20, w: 2.0, hood: 1.20, belt: 1.28, roof: 1.92, ws: 1.02, rake: 0.36, tail: 0.10, rack: true, ev: false }),
  R("suzuki-jimny", "Suzuki Jimny", "Sierra", { mass: 1150, wb: 2.25, track: 1.40, tire: 27, tq: 2500, kw: 75, low: 2.0, travel: 0.20, clr: 0.21, steer: 37,
    type: "suv", color: "#d0e32e", top: "#1b1e21", fo: 0.62, ro: 0.70, w: 1.65, hood: 1.05, belt: 1.12, roof: 1.72, ws: 0.84, rake: 0.10, tail: 0.02, spare: true, round: true, flares: true, flat: true, ev: false }),
  R("mercedes-g-class", "Mercedes-AMG G 63", "G-Class", { mass: 2600, wb: 2.89, track: 1.65, tire: 32, tq: 15000, kw: 430, low: 2.93, travel: 0.23, clr: 0.24, steer: 34,
    type: "suv", color: "#262a31", fo: 0.80, ro: 0.98, w: 1.98, hood: 1.22, belt: 1.30, roof: 1.97, ws: 1.02, rake: 0.10, tail: 0.02, spare: true, round: true, chrome: true, flat: true, ev: false }),
  R("defender-new", "Land Rover Defender", "110 OCTA", { mass: 2600, wb: 3.02, track: 1.73, tire: 33, tq: 14600, kw: 467, low: 2.93, travel: 0.28, clr: 0.32, steer: 35,
    type: "suv", color: "#bc7953", top: "#1b1e21", fo: 0.85, ro: 1.05, w: 2.06, hood: 1.22, belt: 1.30, roof: 1.97, ws: 1.0, rake: 0.26, tail: 0.04, snorkelX: 0.98, spare: true, rack: true, ev: false }),
  R("rivian-r1t", "Rivian R1T", "Electric", { mass: 3200, wb: 3.45, track: 1.72, tire: 34, tq: 15500, kw: 620, low: 2.0, travel: 0.29, clr: 0.37, steer: 34,
    type: "pickup", color: "#217cc8", fo: 0.90, ro: 1.16, w: 2.08, hood: 1.16, belt: 1.25, roof: 1.86, ws: 0.92, rake: 0.55, tail: 0.18, cab: 2.05, oval: true, ev: true }),
  R("gmc-hummer-ev", "GMC Hummer EV", "Pickup", { mass: 4100, wb: 3.44, track: 1.87, tire: 35, tq: 15600, kw: 745, low: 2.0, travel: 0.31, clr: 0.40, steer: 34,
    type: "pickup", color: "#ecebe1", top: "#1b1e21", fo: 0.95, ro: 1.12, w: 2.20, hood: 1.28, belt: 1.36, roof: 2.0, ws: 1.05, rake: 0.30, tail: 0.10, cab: 2.2, lightbar: true, flares: true, ev: true }),
  R("cybertruck", "Tesla Cybertruck", "Electric", { mass: 3000, wb: 3.63, track: 1.80, tire: 35, tq: 14000, kw: 630, low: 2.0, travel: 0.30, clr: 0.41, steer: 34,
    type: "cyber", color: "#b9bfc5", fo: 0.95, ro: 1.10, w: 2.03, hood: 1.20, belt: 1.25, roof: 1.80, ws: 0.2, rake: 1.5, tail: 2.6, ev: true }),
  // Ineos: 2,922 mm wheelbase, 1,645 mm track, 1,930 mm wide, 2,050 mm tall, 265/70R17 (31.6 in), two-speed case 2.5:1.
  R("ineos-grenadier", "Ineos Grenadier", "Station Wagon", { mass: 2700, wb: 2.92, track: 1.645, tire: 32, tq: 9200, kw: 210, low: 2.5, travel: 0.26, clr: 0.26, steer: 33,
    type: "suv", color: "#27507c", top: "#eceae3", fo: 0.80, ro: 0.98, w: 1.93, hood: 1.24, belt: 1.30, roof: 2.0, ws: 0.92, rake: 0.30, tail: 0.02, spare: true, round: true, flat: true, ev: false, art: true }),
  // Ford's two Raptor pickups (Ford technical specifications, 2024). Ranger Raptor: 128.7 in wheelbase, 67.3 in track,
  // 210.9 x 79.8 x 75.9 in, 33.9 and 48.2 in overhangs, LT285/70R17, 4.714 first and 4.27 axle, 61.59:1 crawl (so 3.06 low).
  // F-150 Raptor R on 37s: 145.4 in wheelbase, 74.3 in track, 232.6 x 87.0 x 80.6 in, 37x12.5R17, 4.69 first, 4.10 axle,
  // 2.64 low, 13.0 and 14.1 in of wheel travel. The Ranger's wheel travel and both trucks' body lines are estimates.
  R("ford-ranger-raptor", "Ford Ranger", "Raptor", { mass: 2500, wb: 3.27, track: 1.71, tire: 33, tq: 11700, kw: 302, low: 3.06, travel: 0.28, clr: 0.27, steer: 34,
    type: "pickup", color: "#1f4a9c", fo: 0.86, ro: 1.225, w: 2.03, hood: 1.24, belt: 1.31, roof: 1.92, ws: 0.97, rake: 0.52, tail: 0.16, cab: 2.02, flares: true, rack: true, ev: false, art: true }),
  R("ford-f150-raptor-r", "Ford F-150", "Raptor R", { mass: 2780, wb: 3.69, track: 1.88, tire: 37, tq: 16700, kw: 537, low: 2.64, travel: 0.34, clr: 0.33, steer: 34,
    type: "pickup", color: "#5c6a5b", fo: 0.965, ro: 1.25, w: 2.21, hood: 1.44, belt: 1.5, roof: 2.045, ws: 1.02, rake: 0.5, tail: 0.14, cab: 2.25, flares: true, rack: true, ev: false, art: true }),
  // Short-bed Stepside from the owner's photos. Wrangler 392 drivetrain, lowered on street tires.
  R("chevy-c10", "Chevy C10", "1968 Stepside", { mass: 1690, wb: 2.92, track: 1.62, tire: 28, tq: 13600, kw: 350, low: 2.72, travel: 0.15, clr: 0.15, steer: 34,
    type: "pickup", color: "#76c7bb", fo: 0.82, ro: 1.27, w: 1.98, hood: 1.02, belt: 1.04, roof: 1.74, ws: 1.02, rake: 0.28, tail: 0.09, cab: 1.19, ev: false, art: true }),
  // Supra A80 targa, using the owner-supplied movie car references.
  R("toyota-supra-mk4", "Toyota Supra", "Mk4 1,000 hp", { mass: 1550, wb: 2.55, track: 1.52, tire: 26, tq: 12950, kw: 239, low: 1, travel: 0.1, clr: 0.12, steer: 33,
    type: "sports", pave: 1.1, aero: 0.4, aeroMax: 0.25, vmax: 105, cg: 0.46, color: "#ff6412", fo: 0.94, ro: 1.02, w: 1.81, hood: 0.8, belt: 0.86, roof: 1.265, ws: 0.9, rake: 0.75, tail: 0.5, ev: false, art: true, wheelScale: [0.97, 1.03], comes: ["nitrous"] }),   // comes: gear cards this rig always carries (owner: "come with nitrous equipped")
  // Lightning McQueen uses the existing stock-car save key. Face anchors in model metres from rigs/cherry-bomb.mjs.
  R("cherry-bomb", "Lightning McQueen", "No. 95 stock car", { mass: 1620, wb: 2.79, track: 1.6, tire: 28, tq: 6700, kw: 500, low: 1, travel: 0.1, clr: 0.1, steer: 30,
    type: "sports", pave: 1.16, aero: 0.5, aeroMax: 0.3, vmax: 89, cg: 0.44, color: "#d3121a", fo: 0.95, ro: 1.15, w: 1.95, hood: 0.84, belt: 0.9, roof: 1.3, ws: 0.8, rake: 0.75, tail: 0.5, ev: false, art: true, alive: true,
    face: { p0: [0.869873, -0.846998], p1: [1.311313, -0.343258], xb: 0.766, xt: 0.572, mouth: { y: 0.402, nose: { z: -2.3171 } } } }),
  // Tow Mater retains the hitch key for saved rigs.
  // estimates for a 1970s one-ton four-wheel-drive wrecker. Face anchors in model metres from rigs/hitch.mjs.
  R("hitch", "Tow Mater", "Radiator Springs", { mass: 3500, wb: 3.45, track: 1.74, tire: 33, tq: 9800, kw: 150, low: 2.0, travel: 0.2, clr: 0.22, steer: 33,
    type: "pickup", color: "#97553c", top: "#743f30", fo: 0.86, ro: 1.3, w: 2.04, hood: 1.2, belt: 1.3, roof: 2.22, ws: 0.92, rake: 0.28, tail: 0.04, cab: 1.34, ev: false, art: true, alive: true, wrecker: true, towZ: 3.09,
    comes: ["winch", "tow-strap"], face: FACE_HITCH }),
  // The film car: 15 ft 2 in long, 9 ft 4 in across the rear tyres, about 5,000 lb, a 5.7 L V8 of about 500 hp, two
  // front wheels on open arms and four 44 in rear tyres. Nothing else was published, so the wheelbase, clearance and
  // angles are read off its proportions. The driving model has one tyre size and four driven wheels: it runs on a 38 in
  // tyre, and `wheelScale` draws the fronts smaller and the rears at 44 in (front, rear). Each rear pair counts as one tyre.
  R("tumbler", "Tumbler", "Dark Knight", { mass: 2350, wb: 3.0, track: 1.95, tire: 38, tq: 13500, kw: 373, low: 2.72, travel: 0.30, clr: 0.33, steer: 30,
    type: "tumbler", pave: 0.86, color: "#17181a", fo: 0.62, ro: 1.0, w: 2.2, hood: 0.98, belt: 1.02, roof: 1.5, ws: 0.75, rake: 0.85, tail: 0.6, ev: false, art: true, wheelScale: [0.87, 1.16], openFront: true, snorkelX: 0.66, jet: true }),
  // James Bond's Aston Martin DB5. A road car: low, on narrow tyres, with no low range (low: 1). `bond` turns on its gadgets (js/bond.js).
  R("aston-db5", "Aston Martin DB5", "007", { mass: 1580, wb: 2.49, track: 1.37, tire: 27, tq: 5200, kw: 210, low: 1, travel: 0.14, clr: 0.13, steer: 33,
    type: "db5", pave: 0.9, color: "#b9bdc0", fo: 0.9, ro: 1.18, w: 1.68, hood: 0.93, belt: 0.86, roof: 1.35, ws: 0.85, rake: 0.55, tail: 0.5, ev: false, art: true, bond: true }),
  // Tesla's second Roadster in its Rocket trim, as shown in October 2026: two rear motors, four suction fans with skirts,
  // and ten cold-gas thrusters fed from carbon-wrapped tanks. `rocket` gives it the SpaceX panel (js/gadgets.js) and the
  // thrusters (physics.js): at full throttle the rear four fire, as the Tumbler's jet does.
  R("tesla-roadster", "Tesla Roadster", "Rocket", { mass: 1700, wb: 2.825, track: 1.66, tire: 28, tq: 11760, kw: 1000, low: 1, travel: 0.11, clr: 0.11, steer: 32,
    type: "roadster", cg: 0.42, pave: 1.12, color: "#eef0f1", fo: 0.86, ro: 0.78, w: 2.0, hood: 0.7, belt: 0.82, roof: 1.14, ws: 0.55, rake: 0.9, tail: 0.9, ev: true, art: true, rocket: true, jets: JETS }),
  // The DeLorean time machine. The car's figures are the DMC DeLorean's (Wikipedia: 2,413 mm wheelbase, 1,233 kg, 2.85 L
  // PRV V6) with the weight of the machinery added and the engine given 175 hp, so 88 mph comes up in the length of a car
  // park as it does on film. `time` gives it the time circuits and `hover` the flying conversion (js/gadgets.js).
  R("delorean", "DeLorean", "Time Machine", { mass: 1360, wb: 2.413, track: 1.59, tire: 25, tq: 3600, kw: 130, low: 1, travel: 0.13, clr: 0.14, steer: 33,
    rearW: 0.52, type: "delorean", pave: 0.95, cg: 0.48, color: "#c9ccce", fo: 0.93, ro: 0.92, w: 1.99, hood: 0.8, belt: 0.8, roof: 1.14, ws: 0.35, rake: 0.85, tail: 0.5, ev: false, art: true, time: true, hover: true, wheelScale: [0.93, 1.04] }),
  // Grave Digger, the Monster Jam truck: a 1950 Chevrolet panel van body on a tube chassis, 66 by 43 inch tyres, a blown
  // 540 cubic inch Merlin V8 on methanol. Weight, power, tyres and gearing are from Edmunds' test of Grave Digger 20;
  // wheelbase, track, clearance and travel are estimates (tools/rig-hero/gravedigger.mjs).
  R("grave-digger", "Grave Digger", "Monster Jam", { mass: 4540, wb: 3.56, track: 2.7, tire: 66, tq: 38000, kw: 1081, low: 1, travel: 0.66, clr: 0.56, steer: 30, rearSteer: 24,
    type: "monster", cg: 1.18, hNose: 1.52, hTail: 1.54, color: "#0c0d0f", fo: 0.62, ro: 0.7, w: 2.0, hood: 2.34, belt: 2.39, roof: 3.19, ws: 1.55, rake: 0.5, tail: 0.2, ev: false, art: true }),
  R("unimog", "Mercedes-Benz Unimog", "U 4023", { mass: 6100, wb: 3.85, track: 1.93, tire: 43, tq: 27000, kw: 170, low: 3.0, travel: 0.30, clr: 0.41, steer: 32,
    type: "unimog", cg: 1.28, hNose: 0.93, hTail: 1.12, color: "#56683f", fo: 0.96, ro: 1.19, w: 2.3, hood: 1.82, belt: 1.9, roof: 2.78, ws: 0.42, rake: 0.16, tail: 0.02, ev: false, art: true }),
  R("dune-buggy", "VW Dune Buggy", "V8 Manx", { mass: 790, wb: 2.04, track: 1.52, tire: 31, tq: 9400, kw: 321, low: 1, travel: 0.30, clr: 0.3, steer: 34,
    rearW: 0.52, type: "buggy", cg: 0.56, sand: 1.45, color: "#f07c12", fo: 0.62, ro: 0.72, w: 1.84, hood: 0.92, belt: 0.92, roof: 1.42, ws: 0.9, rake: 0.5, tail: 0.3, ev: false, art: true, wheelScale: [0.88, 1.0] }),
  // Group B rally cars: gravel tyres and long-travel suspension, so `loose` gives them their grip on dirt and gravel.
  R("audi-quattro-s1", "Audi Sport Quattro", "S1 E2 Group B", { mass: 1090, wb: 2.224, track: 1.48, tire: 25.5, tq: 9400, kw: 403, low: 1, travel: 0.2, clr: 0.17, steer: 34,
    rearW: 0.45, type: "rally", pave: 1.0, loose: 1.18, aero: 0.55, cg: 0.47, color: "#f2f0e8", fo: 0.98, ro: 1.036, w: 1.86, hood: 0.92, belt: 0.95, roof: 1.344, ws: 0.9, rake: 0.6, tail: 0.3, ev: false, art: true, diffR: 0.1 }),
  R("lancia-delta-s4", "Lancia Delta S4", "Group B", { mass: 890, wb: 2.44, track: 1.52, tire: 25.5, tq: 7900, kw: 360, low: 1, travel: 0.2, clr: 0.17, steer: 34,
    rearW: 0.52, type: "rally", pave: 1.0, loose: 1.18, aero: 0.35, cg: 0.45, color: "#f4f2ea", fo: 0.8, ro: 0.75, w: 1.88, hood: 0.9, belt: 0.94, roof: 1.36, ws: 0.8, rake: 0.6, tail: 0.3, ev: false, art: true, diffR: 0.1 }),
  // `rearW`: the share of the weight on the rear axle where the engine's place makes it far from the usual 49% (a 911 or a
  // mid-engined car carries about 60% there, which is why they launch and brake as they do; the Quattro's five-cylinder hangs out in front).
  // Road and track cars. `aero` is downforce (newtons per (m/s) squared) the tyres can use; `vmax` their top speed on a circuit.
  R("red-bull-rb1", "Red Bull RB1", "2005 V10", { mass: 605, wb: 3.1, track: 1.47, tire: 26, tq: 5600, kw: 682, low: 1, travel: 0.07, clr: 0.075, steer: 22,
    rearW: 0.55, type: "f1", diffR: 0.06, pave: 1.5, aero: 2.3, aeroMax: 2.6, vmax: 96, cg: 0.25, color: "#14224a", fo: 0.95, ro: 0.55, w: 1.8, hood: 0.5, belt: 0.5, roof: 0.95, ws: 1.2, rake: 0.8, tail: 0.3, ev: false, art: true }),
  R("porsche-gt3-rs", "Porsche 911 GT3 RS", "992", { mass: 1450, wb: 2.457, track: 1.6, tire: 28, tq: 7400, kw: 386, low: 1, travel: 0.09, clr: 0.1, steer: 33,
    rearW: 0.52, type: "sports", pave: 1.2, aero: 1.35, aeroMax: 0.7, vmax: 82, cg: 0.42, color: "#f3f3f1", fo: 1.04, ro: 1.075, w: 1.9, hood: 0.78, belt: 0.86, roof: 1.322, ws: 0.9, rake: 0.75, tail: 0.5, ev: false, art: true, diffR: 0.1, wheelScale: [0.94, 1.03] }),
  R("corvette-zr1x", "Chevrolet Corvette", "ZR1X", { mass: 1815, wb: 2.722, track: 1.65, tire: 27, tq: 17000, kw: 932, low: 1, travel: 0.09, clr: 0.1, steer: 33,
    rearW: 0.52, type: "sports", pave: 1.18, aero: 0.78, aeroMax: 0.35, vmax: 104, cg: 0.44, color: "#ff580e", fo: 0.98, ro: 1.0, w: 2.025, hood: 0.8, belt: 0.86, roof: 1.234, ws: 1.2, rake: 0.8, tail: 0.5, ev: false, art: true, diffR: 0.1, wheelScale: [0.98, 1.03] }),
  // The tank (the owner, 2026-12-28: "like an American Army tank"). `tracks`: it runs on them (js/tracks.js). n rollers a side, sag how far their springs are
  // wound at rest, w how wide
  // a track is, and at each end the wheel the track goes round: how far beyond the last roller, how high its middle is, its radius with the
  // track on. `wb` is the length of track on the ground, `track` from middle to middle, `tire` a roller with the track round it.
  // `cannon`: js/cannon.js. `armor`: 0 for a car, 1 for this (the derby reads it). Sizes in metres from afvdatabase.com's M1A2 sheet: hull 7.92 x 3.66,
  // 2.845 between the tracks, 0.635 wide, 4.575 on the ground, gun 1.89 above the ground, 120 mm; the ends of the tracks are read off drawings.
  R("m1-abrams", "M1A2 Abrams", "US Army tank", { mass: 63100, wb: 4.575, track: 2.845, tire: 31, tq: 190000, kw: 1119, low: 1, travel: 0.38, clr: 0.43, steer: 46,
    type: "tank", vmax: 18.8, cg: 1.12, cd: 1.0, sharp: 0.7, hNose: 0.62, hTail: 0.75, color: "#b39a6d", fo: 1.62, ro: 1.725, w: 3.66, hood: 1.42, belt: 1.45, roof: 2.4, ws: 1.5, rake: 0.4, tail: 0.3, ev: false, art: true,
    tracks: { n: 7, w: 0.635, sag: 0.13, pitch: 0.1937, front: [0.95, 0.78, 0.39], rear: [1.02, 0.74, 0.40] }, cannon: true, armor: 1 }),
  // Imperial AT-ST. Dimensions and performance are tuned for the game. hip: how high its hips
  // are when it stands, hipX how far out; thigh, shin and ankle: how long each piece of a leg is, m. `track`: from hoof to hoof. `wb` is only the length its legs stand in.
  R("ibex-walker", "AT-ST", "Star Wars · Imperial Scout Walker", { mass: 12550, wb: 1.4, track: 1.9, tire: 24, tq: 52000, kw: 783, low: 1, travel: 0.5, clr: 2.0, steer: 46,
    type: "walker", vmax: 12, cg: 2.75, cd: 1.0, sharp: 0.7, hNose: 2.1, hTail: 2.1, color: "#a4a6a7", fo: 1.0, ro: 0.95, w: 2.8, hood: 4.1, belt: 3.0, roof: 4.2, ws: 0.6, rake: 0.4, tail: 0.3, ev: false, art: true, back: 3.2,
    tracks: { legs: true, hip: 2.32, hipX: 0.86, thigh: 1.3, shin: 1.28, ankle: 0.3 }, armor: 0.95, cannon: true, beams: true }),
  // The semi-truck that turns into a robot (the owner, 2026-12-31: "a semi-truck that transforms into a robot fighter", "Black and copper should be fine"). Our own design. This row is the truck;
  // where every piece of it goes in the robot is js/coppersmith-pose.js.
  R("coppersmith", "Coppersmith", "Semi-truck that turns into a fighter", { mass: 9000, wb: 5.98, track: 2.06, tire: 41, tq: 62000, kw: 450, low: 1, travel: 0.2, clr: 0.3, steer: 40,
    type: "semi", vmax: 45, cg: 1.05, cd: 0.8, color: "#0c0d0f", fo: 1.3, ro: 1.0, w: 2.5, hood: 2.3, belt: 2.05, roof: 3.45, ws: 1.0, rake: 0.3, tail: 0.3, ev: false, art: true, armor: 0.5, morph: true, tab: "heavy" }),
  // The animals (the owner, 2026-12-31: "I would like to add a T-Rex and a raptor, like actual dinosaurs"). `beast`: js/beasts.js has what they can do, js/beast-data.js their
  // skeletons. They walk on js/legs.js as the walker does; `gait` is how (see GAIT there). Sizes after real animals: this one after FMNH PR 2081, 8.8 t, 3 m at the hips.
  // `fo` and `ro` end at the chest and the root of the tail: the neck and the tail pass over what they meet.
  R("t-rex", "T-Rex", "Tyrannosaurus rex · 9 tons", { mass: 8800, wb: 1.4, track: 1.04, tire: 24, tq: 52000, kw: 420, low: 1, travel: 0.5, clr: 1.85, steer: 46,
    type: "walker", vmax: 11.6, cg: 2.72, cd: 1.0, sharp: 0.7, hNose: 2.4, hTail: 2.5, color: "#6d5a3c", fo: 1.9, ro: 0.9, w: 1.9, hood: 3.4, belt: 2.9, roof: 3.7, tab: "hero", ws: 0.6, rake: 0.4, tail: 0.3, ev: false, art: true, back: 4.6, high: 0.13, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 2.9, hipX: 0.42, thigh: 1.29, shin: 1.25, ankle: 0.98, gait: { grip: 0.95, stride: [0.95, 0.34, 3.9], swing: [0.62, 0.22], foot: [[-0.2, 0], [0, -0.2], [0, 0.2], [0.45, 0], [0.75, -0.25], [0.75, 0.25]], pace: 1.3, push: 0.5, hold: 0.85, pivot: 1.0, side: 0.5, bob: [0.04, 0.012, 0.13], sway: 0.05, right: 1.15, rise: 1.3, astern: 0.26, abeam: 0.24, face: 1.25, turn: 1.9, ease: 6.5, swim: { draft: 3.05, lift: 1.5, top: 2.6 } } }, armor: 0.79 }),
  // The raptor (the owner, the same night). Quick as an ostrich, and on rock the claws hold where nothing else does: `holds`.
  R("utahraptor", "Raptor", "Utahraptor · feathers and claws", { mass: 480, wb: 0.7, track: 0.44, tire: 24, tq: 52000, kw: 110, low: 1, travel: 0.4, clr: 0.95, steer: 46,
    type: "walker", vmax: 17.5, cg: 1.4, cd: 0.8, sharp: 0.8, hNose: 1.2, hTail: 1.2, color: "#8a5a30", fo: 0.9, ro: 0.45, w: 0.75, hood: 1.75, belt: 1.5, roof: 1.95, tab: "hero", ws: 0.3, rake: 0.4, tail: 0.3, ev: false, art: true, back: 1.5, high: 0.1, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 1.46, hipX: 0.16, thigh: 0.56, shin: 0.64, ankle: 0.8, gait: { grip: 1.6, holds: 2.3, lie: 0.75, up: 1.35, down: 1.7, stride: [0.5, 0.15, 2.7], swing: [0.34, 0.12], foot: [[-0.08, 0], [0, -0.07], [0, 0.07], [0.18, 0], [0.3, -0.06], [0.3, 0.1]], pace: 1.3, push: 0.95, hold: 1.15, pivot: 2.8, side: 0.85, bob: [0.012, 0.004, 0.06], sway: 0.03, right: 1.6, rise: 0.6, astern: 0.3, abeam: 0.34, face: 4, turn: 5, ease: 26, wheel: 2, swim: { draft: 1.5, lift: 1.5, top: 3.2 } } }, armor: 0.3 }),
  // The hippo and the crocodile (the owner, 2026-12-31). Four legs: `fore` and `aft` (js/paws.js). `swim`: how deep it floats, how hard water lifts it (under 1 it
  // sinks), and how fast it goes in it.
  R("hippo", "Hippo", "Hippopotamus · three tons", { mass: 2600, wb: 1.42, track: 0.84, tire: 24, tq: 52000, kw: 190, low: 1, travel: 0.3, clr: 0.42, steer: 46,
    type: "walker", vmax: 7.4, cg: 0.92, cd: 0.9, sharp: 0.6, hNose: 1.1, hTail: 1.2, color: "#6d5a5b", fo: 1.3, ro: 0.7, w: 1.25, hood: 1.35, belt: 1.05, roof: 1.5, tab: "hero", ws: 0.3, rake: 0.4, tail: 0.3, ev: false, art: true, back: 0.6, high: 0.08, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 0.87, hipX: 0.38, fore: 0.68, aft: 0.74, thigh: 0.42, shin: 0.42, ankle: 0.42, gait: { grip: 1.05, lie: 1, up: 0.6, down: 0.8, trot: [2.2, 4], duty: [0.7, 0.5], stride: [0.75, 0.28, 2.3], swing: [0.5, 0.16], stray: 0.16, high: 0.09, tread: 0.5, foot: [[-0.1, 0], [0, -0.1], [0, 0.1], [0.16, 0]], pace: 0.9, push: 0.5, hold: 0.8, pivot: 1.1, side: 0.55, right: 1.3, rise: 1.2, astern: 0.35, abeam: 0.22, face: 1.5, turn: 2.2, ease: 8, swim: { draft: 1.25, lift: 0.8, top: 4.6 } } }, armor: 0.72 }),
  R("crocodile", "Crocodile", "Nile crocodile · 17 feet", { mass: 720, wb: 1.1, track: 0.7, tire: 24, tq: 52000, kw: 90, low: 1, travel: 0.3, clr: 0.2, steer: 46,
    type: "walker", vmax: 4, cg: 0.42, cd: 0.6, sharp: 0.6, hNose: 0.5, hTail: 0.5, color: "#5f5b38", fo: 1.35, ro: 1.9, w: 0.8, hood: 0.6, belt: 0.5, roof: 0.72, tab: "hero", ws: 0.3, rake: 0.4, tail: 0.3, ev: false, art: true, back: 0.4, high: 0.12, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 0.42, hipX: 0.19, fore: 0.44, aft: 0.66, thigh: 0.25, shin: 0.25, ankle: 0.38, gait: { grip: 1.15, lie: 1, up: 0.48, down: 0.7, trot: [1.2, 2.6], duty: [0.68, 0.5], stride: [0.6, 0.3, 1.7], swing: [0.42, 0.14], stray: 0.14, high: 0.07, tread: 0.25, foot: [[-0.05, 0], [0.1, -0.06], [0.1, 0.06]], pace: 0.8, push: 0.7, hold: 0.9, pivot: 1.7, side: 0.6, right: 1.7, rise: 0.7, astern: 0.35, abeam: 0.25, face: 2.4, turn: 2.9, ease: 13, wheel: 2.4, swim: { draft: 0.56, lift: 1.5, top: 8.2 } } }, armor: 0.3 }),
  // The giants (the owner, 2027-01-01: a giant ape and a giant sea monster). Our own animals: js/beast-data.js. `huge`: trees do not stop them, and what they hit flies further.
  R("tamarack", "Tamarack", "Giant mountain ape · 36 feet tall", { mass: 40000, wb: 3.9, track: 3.5, tire: 24, tq: 52000, kw: 4200, low: 1, travel: 0.5, clr: 2.9, steer: 46,
    type: "walker", vmax: 13, cg: 4.9, cd: 1.2, sharp: 0.6, hNose: 6, hTail: 5, color: "#b9842f", fo: 2.1, ro: 1.1, w: 5.2, hood: 6.6, belt: 5.4, roof: 8.2, tab: "hero", ws: 1, rake: 0.4, tail: 0.3, ev: false, art: true, back: 11, high: 0.06, yard: true, beast: true, huge: true, swims: true,
<<<<<<< HEAD
    tracks: { legs: true, upright: [4.8, 6], hip: 4.9, hipX: 1.4, fore: 2.0, aft: 1.95, thigh: 2.3, shin: 2.5, ankle: 1.25, gait: { grip: 1.2, holds: 1.9, lie: 0.8, up: 3.4, down: 3.4, trot: [5, 9], duty: [0.7, 0.5], stride: [2.4, 0.5, 8.5], swing: [0.85, 0.3], stray: 0.7, high: 0.55, tread: 1.1, foot: [[-0.4, 0], [0, -0.45], [0, 0.45], [0.6, 0]], pace: 1.6, push: 0.6, hold: 0.9, pivot: 1.2, side: 0.55, right: 3.4, rise: 1.4, astern: 0.35, abeam: 0.4, face: 1.6, turn: 1.9, ease: 5, swim: { draft: 5.6, lift: 1.4, top: 4 } } }, armor: 0.92 }),
  // (the owner, 2027-01-02: a dragon the size of the ape, that flies, breathes fire, roars, scratches, bites and climbs. `wings`: js/dragon.js)
  R("caldera", "Caldera", "Giant mountain dragon · flies", { mass: 40000, wb: 4.2, track: 3.4, tire: 24, tq: 52000, kw: 4200, low: 1, travel: 0.5, clr: 2.9, steer: 46,
    type: "walker", vmax: 13, cg: 4.9, cd: 1.2, sharp: 0.6, hNose: 6, hTail: 5, color: "#2f6f6a", fo: 2.1, ro: 1.3, w: 4.6, hood: 6.4, belt: 5.4, roof: 8.2, tab: "hero", ws: 1, rake: 0.4, tail: 0.3, ev: false, art: true, back: 12, high: 0.08, yard: true, beast: true, huge: true, swims: true,
    tracks: { legs: true, wings: true, limbs: [[-2.6, 4.4], [2.6, 4.4], [-2.4, -3.4], [2.4, -3.4]], upright: [0, 0], hip: 4.9, hipX: 1.2, fore: 2.05, aft: 2.2, thigh: 2.35, shin: 2.6, ankle: 1.0, gait: { grip: 1.2, holds: 1.9, lie: 0.85, up: 3.4, down: 3.4, trot: [5, 9], duty: [0.68, 0.48], stride: [2.4, 0.5, 8.5], swing: [0.8, 0.3], stray: 0.7, high: 0.5, tread: 0.9, foot: [[-0.4, 0], [0, -0.45], [0, 0.45], [0.7, 0]], pace: 1.6, push: 0.6, hold: 0.9, pivot: 1.2, side: 0.55, right: 3.4, rise: 1.4, astern: 0.35, abeam: 0.4, face: 1.6, turn: 1.9, ease: 5, swim: { draft: 5.4, lift: 1.5, top: 5 } } }, armor: 0.92 }),
=======
    tracks: { legs: true, upright: [4.8, 6], hip: 4.9, hipX: 1.4, fore: 2.0, aft: 1.95, thigh: 2.3, shin: 2.5, ankle: 1.25, gait: { grip: 1.2, holds: 1.9, lie: 0.8, up: 3.4, down: 3.4, trot: [5, 7.5], gallop: [7.5, 10.5], duty: [0.7, 0.5, 0.42], stride: [2.4, 0.5, 8.5], swing: [0.85, 0.3], stray: 0.7, high: 0.55, tread: 1.1, foot: [[-0.4, 0], [0, -0.45], [0, 0.45], [0.6, 0]], pace: 1.6, push: 0.6, hold: 0.9, pivot: 1.2, side: 0.55, right: 3.4, rise: 1.4, astern: 0.35, abeam: 0.4, face: 1.6, turn: 1.9, ease: 5, swim: { draft: 5.6, lift: 1.4, top: 4 } } }, armor: 0.92 }),
>>>>>>> ee7bfbfc83978ca0a1ea1575ffe528c05e09bda4
  R("undertow", "Undertow", "Giant sea reptile · 37 feet tall", { mass: 90000, wb: 2.6, track: 3.1, tire: 24, tq: 52000, kw: 7000, low: 1, travel: 0.5, clr: 3.1, steer: 46,
    type: "walker", vmax: 9.5, cg: 4.5, cd: 1.3, sharp: 0.5, hNose: 7, hTail: 3.4, color: "#4d3f78", fo: 1.7, ro: 1.8, w: 4.2, hood: 7, belt: 5.6, roof: 8.6, tab: "hero", ws: 1, rake: 0.4, tail: 0.3, ev: false, art: true, back: 20, high: 0.2, yard: true, beast: true, huge: true, swims: true,
    tracks: { legs: true, hip: 4.6, hipX: 0.92, thigh: 2.02, shin: 2.32, ankle: 1.35, gait: { grip: 1.15, holds: 1.9, lie: 0.15, up: 3.0, down: 3.2, stride: [2.0, 0.5, 6.4], swing: [0.95, 0.4], stray: 0.95, high: 0.55, foot: [[-0.7, 0], [0, -0.5], [0, 0.5], [0.7, 0], [1.2, -0.6], [1.2, 0.6]], pace: 1.4, push: 0.5, hold: 1.0, pivot: 0.85, side: 0.5, bob: [0.08, 0.02, 0.24], sway: 0.05, right: 2.6, rise: 1.4, astern: 0.3, abeam: 0.25, face: 1.15, turn: 1.45, ease: 3.6, swim: { draft: 5.4, lift: 1.5, top: 17 } } }, armor: 0.92 }),
  // The two riders (the owner, 2027-01-01: "I want you to build to horseback riders. 1 a princess and 1 a cowboy."): a horse each, with somebody in the saddle
  // (js/rider-data.js, js/rider-pose.js). 15.2 hands. Weights are horse, rider and tack; the speeds are a quarter horse's and a little under it.
  R("princess", "Rapunzel & Maximus", "A burst of stars and a soaring jump", { mass: 580, wb: 1.1, track: 0.31, tire: 24, tq: 52000, kw: 130, low: 1, travel: 0.3, clr: 0.82, steer: 46,
    type: "walker", vmax: 15, cg: 1.22, cd: 0.9, sharp: 0.8, hNose: 1.2, hTail: 1.2, color: "#b862cc", fo: 0.45, ro: 0.4, w: 0.7, hood: 1.5, belt: 1.35, roof: 2.35, tab: "hero", ws: 0.3, rake: 0.4, tail: 0.3, ev: false, art: true, back: 0.7, high: 0.1, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 1.2, hipX: 0.15, fore: 0.55, aft: 0.53, thigh: 0.52, shin: 0.52, ankle: 0.54, gait: { grip: 1.3, holds: 1.9, lie: 0.72, up: 0.85, down: 1.1, trot: [2, 3.6], gallop: [6, 8.5], duty: [0.7, 0.5, 0.25], stride: [1.0, 0.32, 6.2], swing: [0.44, 0.15], stray: 0.15, high: 0.09, tread: 0.12, foot: [[-0.06, 0], [0, -0.06], [0, 0.06], [0.07, 0]], pace: 1.2, push: 0.85, hold: 1.0, pivot: 2.3, side: 0.82, right: 1.6, rise: 0.9, astern: 0.16, abeam: 0.24, face: 3.4, turn: 3.7, ease: 15, wheel: 2.2, swim: { draft: 1.5, lift: 1.5, top: 2.9 } } }, armor: 0.34 }),
  R("cowboy", "Woody & Bullseye", "Sheriff’s lasso and a flying gallop", { mass: 630, wb: 1.1, track: 0.31, tire: 24, tq: 52000, kw: 130, low: 1, travel: 0.3, clr: 0.82, steer: 46,
    type: "walker", vmax: 16, cg: 1.22, cd: 0.9, sharp: 0.8, hNose: 1.2, hTail: 1.2, color: "#6e3d1f", fo: 0.45, ro: 0.4, w: 0.7, hood: 1.5, belt: 1.35, roof: 2.35, tab: "hero", ws: 0.3, rake: 0.4, tail: 0.3, ev: false, art: true, back: 0.7, high: 0.1, yard: true, beast: true, swims: true,
    tracks: { legs: true, hip: 1.2, hipX: 0.15, fore: 0.55, aft: 0.53, thigh: 0.52, shin: 0.52, ankle: 0.54, gait: { grip: 1.3, holds: 1.9, lie: 0.72, up: 0.75, down: 1.1, trot: [2, 3.6], gallop: [6, 8.5], duty: [0.7, 0.5, 0.25], stride: [1.0, 0.32, 6.2], swing: [0.44, 0.15], stray: 0.15, high: 0.09, tread: 0.12, foot: [[-0.06, 0], [0, -0.06], [0, 0.06], [0.07, 0]], pace: 1.2, push: 0.95, hold: 1.0, pivot: 2.1, side: 0.78, right: 1.6, rise: 0.9, astern: 0.16, abeam: 0.24, face: 3.1, turn: 3.5, ease: 15, wheel: 2.2, swim: { draft: 1.5, lift: 1.5, top: 2.9 } } }, armor: 0.37 }),
  // The bulldozer and the excavator (the owner, 2026-12-28: "I'd like a helicopter, an excavator, and a bulldozer ... actually move terrain around"). Both are this
  // game's own machines, sized like the big real ones (50 to 60 tonnes), and much quicker on their tracks than any real one, so that a trail can be driven.
  // `blade`: how wide and high it is, how far ahead of the front roller, how far it lifts, what it holds (m3). `arm`: what the bucket holds, and where the house turns.
  // Both are worked by js/diggers.js. `tracks.top`: the rollers that carry the track back along the top [z, y, radius]. `tracks.hull`: see js/tracks.js. `yard`: too big for the garage.
  R("bulldozer", "Bulldozer", "Armored, moves the ground", { mass: 61000, wb: 3.6, track: 2.42, tire: 27, tq: 210000, kw: 660, low: 1, travel: 0.2, clr: 0.5, steer: 46,
    type: "tank", vmax: 10.3, cg: 1.2, cd: 1.1, sharp: 0.7, hNose: 0.75, hTail: 0.8, color: "#d8951c", fo: 0.95, ro: 1.35, w: 3.1, hood: 2.35, belt: 2.3, roof: 3.62, ws: 2.2, rake: 0.2, tail: 0.3, ev: false, art: true, yard: true,
    tracks: { n: 7, w: 0.62, sag: 0.06, pitch: 0.225, front: [0.66, 0.6, 0.53], rear: [0.7, 0.62, 0.53], top: [[-0.75, 1.1, 0.12], [0.75, 1.1, 0.12]], hull: [1.3, 0.95, 0.1, 1.9] }, high: 0.16, back: 1.5, blade: { w: 4.35, h: 1.75, out: 2.05, up: 1.15, cap: 7.5 }, armor: 0.95 }),
  R("excavator", "Excavator", "Digs, grabs and smashes", { mass: 57000, wb: 4.0, track: 2.75, tire: 25, tq: 190000, kw: 520, low: 1, travel: 0.2, clr: 0.55, steer: 46,
    type: "tank", vmax: 8.5, cg: 1.35, cd: 1.1, sharp: 0.7, hNose: 0.75, hTail: 0.75, color: "#d8951c", fo: 1.0, ro: 1.0, w: 3.4, hood: 2.5, belt: 2.3, roof: 3.5, ws: 2, rake: 0.2, tail: 0.3, ev: false, art: true, yard: true, back: 2.5, high: 0.36,
    tracks: { n: 8, w: 0.65, sag: 0.06, pitch: 0.21, front: [0.6, 0.55, 0.49], rear: [0.62, 0.56, 0.49], top: [[-0.8, 1.0, 0.1], [0.8, 1.0, 0.1]], hull: [1.3, 1.4, -1.2, 2.2] }, arm: { cap: 2.6, z: 0 }, sticks: true, armor: 0.75 }),
  // The helicopter (the owner, 2026-12-28: "Yeah, I think I'd like a helicopter"). `tracks.rotor`: it flies (js/chopper.js), and like the tank and the walker leaves everything about wheels alone.
  // An AH-64D: 15.06 m of fuselage, a 14.63 m rotor whose hub is 3.6 m up, 8,006 kg, two T700s of 1,890 hp, 182 mph flat out (Wikipedia, army.mil). `wb` is only a length to hang the four
  // readings on, with the mast over the middle of it. rotor: radius of the rotor; mast: how high it turns; tail: how far back the tail rotor is. `sticks`: two sticks and no pedals.
  // `yard`: too big for the garage, it stands outside.
  R("kestrel", "SpiderMan", "Web slinger · twin filament launchers", { slinger:true, wb:.48,track:.46,tire:12,tq:420,kw:8,low:1,travel:.12,clr:.12,steer:42,type:"web slinger",vmax:54,cg:.96,cd:.6,sharp:.8,hNose:.6,hTail:.6,color:"#d11025",fo:.12,ro:.12,w:.68,hood:1.2,belt:1,roof:1.89,ws:.3,rake:.3,tail:.2,ev:true,art:true,tracks:{slinger:true},armor:.15,sticks:true }),
  // On foot as Kestrel is (`slinger`), but with wings and a laser and no webs: js/ranger.js. An original, never a film's ranger.
  R("meridian", "Buzz Lightyear", "Space ranger · jetpack wings and a wrist laser", { slinger:true,ranger:true,arms:["wrist"],wb:.48,track:.46,tire:12,tq:420,kw:60,low:1,travel:.12,clr:.12,steer:42,type:"space ranger",vmax:54,cg:.96,cd:.6,sharp:.8,hNose:.6,hTail:.6,color:"#91d534",fo:.12,ro:.12,w:.72,hood:1.2,belt:1,roof:1.93,ws:.3,rake:.3,tail:.2,ev:true,art:true,tracks:{slinger:true},armor:.15,sticks:true }),
  R("apache", "AH-64D Apache", "Attack helicopter", { mass: 8006, wb: 3.0, track: 2.03, tire: 26, tq: 60000, kw: 2818, low: 1, travel: 0.3, clr: 0.85, steer: 46,
    type: "helicopter", vmax: 81, cg: 1.9, cd: 0.5, sharp: 0.8, hNose: 1.05, hTail: 1.5, color: "#4d5140", fo: 4.18, ro: 7.87, w: 2.0, hood: 1.95, belt: 1.95, roof: 3.0, ws: 0.6, rake: 0.6, tail: 0.3, ev: false, art: true, back: 7,
    tracks: { rotor: 7.315, mast: 3.6, tail: 8.95 }, armor: 0.12, cannon: true, sticks: true, yard: true })
];
// Published figures for each rig as it sits in the game (stock, at its tallest ride height where it has air suspension):
//   [ground clearance in, approach°, breakover°, departure°, horsepower, engine or motor torque lb-ft, curb weight lb, source]
// "est" marks a breakover angle no maker published: it is worked out from the wheelbase and the height of the belly.
const SPEC = {
  "willys-mb":        [8.75, 45,   28,   35,   60,   105,  2453, "US Army TM 9-803; breakover est"],
  "toyota-fj40":      [8.3,  42,   25,   29,   125,  209,  3430, "Toyota FJ40 brochure figures; breakover est"],
  "chevy-c10":        [6,    19,   12,   13,   470,  470,  3550, "Estimated lowered Stepside with the game Wrangler 392 drivetrain"],
  "chevy-k5":         [8.0,  33,   21,   22,   165,  255,  4600, "1970s Chevrolet Blazer data book figures; breakover est"],
  "defender-classic": [9.0,  47,   33,   47,   122,  221,  3913, "Land Rover Defender 90 Td5 specification"],
  "toyota-older":     [8.7,  37,   22,   25,   212,  275,  4760, "auto-data.net Land Cruiser J80; breakover est"],
  "humvee":           [16,   54,   31.5, 38,   160,  290,  5900, "AM General HMMWV A2 specifications and performance data"],
  "jeep-wrangler-jl": [12.9, 47.4, 26.7, 40.4, 470,  470,  5103, "Jeep, Xtreme Recon package on 35s"],
  "ford-bronco":      [13.1, 47.2, 30.8, 40.5, 418,  440,  5733, "Ford Bronco Raptor technical specifications"],
  "toyota-trd-pro":   [10.1, 33,   24,   24,   326,  465,  5455, "Toyota 2025 4Runner TRD Pro"],
  "lexus-gx":         [8.9,  26,   24,   21,   349,  479,  5675, "Lexus 2024 GX 550 specification sheet"],
  "suzuki-jimny":     [8.3,  37,   28,   49,   101,  96,   2502, "Suzuki Jimny 3-door specifications"],
  "mercedes-g-class": [9.4,  27,   24,   29,   577,  627,  5842, "Mercedes-AMG G 63 figures"],
  "defender-new":     [12.7, 40.2, 29,   42.8, 626,  553,  5699, "Land Rover Defender OCTA specification, off-road height"],
  "rivian-r1t":       [14.9, 34,   25.7, 29.3, 835,  908,  7148, "Rivian R1T quad motor launch figures, highest ride height"],
  "gmc-hummer-ev":    [15.9, 49.7, 32.2, 38.4, 1000, 1200, 9063, "GMC Hummer EV pickup, Extract mode"],
  "cybertruck":       [16.0, 39.9, 26,   27.6, 845,  864,  6843, "Tesla Cybertruck off-road guide, Extract height"],
  "ineos-grenadier":  [10.4, 36.2, 28.2, 36.1, 281,  331,  5827, "Ineos Grenadier Station Wagon specification (petrol)"],
  "tumbler":          [13,   55,   24,   38,   500,  500,  5000, "film car figures (weight, power); clearance, angles and torque est from its proportions"],
  "aston-db5":        [5,    22,   12,   18,   282,  288,  3311, "Aston Martin DB5 figures from memory (power, torque, weight, size); clearance and angles est"],
  "unimog":           [16.1, 44,   34,   51,   231,  664,  13450, "Mercedes-Benz Trucks, Unimog U 4023 (170 kW, 900 Nm, 3,850 mm wheelbase, 6.0 m long, 1.2 m fording); clearance, angles and kerb weight from memory"],
  "dune-buggy":       [11.8, 62,   38,   48,   430,  425,  1740, "Meyers Manx layout: a Beetle floorpan shortened 14.25 in (Wikipedia), with a 6.2 L LS3 crate V8 (430 hp, 425 lb-ft); weight, clearance and angles est"],
  "audi-quattro-s1":  [6.7,  16,   13,   18,   540,  435,  2403, "ultimatecarpage.com, Audi Sport Quattro S1 (540 bhp, 590 Nm, 1,090 kg, 2,224 mm wheelbase, 4,240 x 1,860 x 1,344 mm); clearance and angles est"],
  "lancia-delta-s4":  [6.7,  18,   13,   22,   483,  361,  1962, "Wikipedia, Lancia Delta S4 (1,759 cc twincharged four, 490 PS, 890 kg, 2,440 mm wheelbase, 3,990 x 1,880 mm); torque, clearance and angles est"],
  "red-bull-rb1":     [3,    4,    4,    12,   915,  280,  1334, "Wikipedia, Red Bull RB1 (Cosworth TJ2005 3.0 L V10, 915 hp at 19,000 rpm); 605 kg was the 2005 minimum with driver; size, torque and downforce est"],
  "porsche-gt3-rs":   [3.9,  8,    7,    14,   518,  342,  3268, "Porsche 911 GT3 RS (992): 518 hp, 342 lb-ft, 184 mph; weight, size, tyres and 860 kg of downforce at 177 mph from memory; angles est"],
  "corvette-zr1x":    [3.9,  8,    7,    14,   1250, 973,  4000, "GM, 2026 Corvette ZR1X (1,250 hp combined: 1,064 hp LT7 and a 186 hp, 145 lb-ft front motor); weight, size and engine torque from memory"],
  "ford-ranger-raptor": [10.7, 33, 24.2, 26.4, 405,  430,  5325, "Ford, 2024 Ranger Raptor technical specifications (3.0 L EcoBoost V6, minimum running clearance)"],
  "ford-f150-raptor-r": [13.1, 33.1, 24.4, 24.9, 720, 640,  5950, "Ford, 2024 F-150 Raptor and Raptor R technical specifications (5.2 L supercharged V8, 37 in tyres); kerb weight about 5,950 lb as reported, not on Ford's sheet"],
  "toyota-supra-mk4": [4.7,  10,   9,    15,   1000, 800,  3417, "Toyota Supra Turbo (A80, US 6-speed) with the built 2JZ-GTE on one big turbo the owner asked for as its own engine: 1,000 hp and 800 lb-ft are this game's round figures for such a build (the factory car made 320 hp and 315 lb-ft); 100.4 in wheelbase from memory; angles est."],
  "cherry-bomb":      [4,    9,    8,    14,   670,  530,  3400, "Stock-car estimates: figures chosen to sit with a typical stock car (5.9 L pushrod V8, 110 in wheelbase)"],
  "delorean":         [5.6,  14,   12,   20,   175,  195,  3000, "DMC DeLorean (Wikipedia: wheelbase, weight, 130 hp PRV V6, tyres); power raised and weight added for the film car; clearance and angles est"],
  "grave-digger":     [22,   70,   70,   70,   1450, 1300, 10000, "Edmunds, Testing the Grave Digger Monster Truck (10,000 lb, about 1,450 hp, 66 x 43 in tyres, 21.8:1 drive); torque, wheelbase, track, clearance and angles est"],
  "hitch":            [8.7,  31,   19,   24,   215,  345,  7600, "Estimates for a 1970s one-ton four-wheel-drive wrecker (big-block V8, about 7,600 lb with its boom and winch); not a real truck's sheet"],
  "m1-abrams":        [17,   60,   60,   55,   1500, 3950, 139000, "afvdatabase.com, M1A2 (139,000 lb, 17 in clearance, 42 mph, 9 ft trench, 42 in step, 48 in ford); 1,500 hp Honeywell AGT1500; torque and angles est"],
  "ibex-walker":      [79,   75,   62,   70,   1050, 2900, 27500, "Star Wars AT-ST, game estimates"],
  "coppersmith":      [12,   30,   16,   40,   1400, 3800, 19800, "none: this game's own truck, a long-nose tractor of ordinary size (about 20,000 lb without a trailer) with a pulling truck's engine"],
  "utahraptor":       [37,   80,   70,   70,   148,  0,    1060,  "Kirkland and others 1993 and later estimates (4.9 to 7 m, 300 to 500 kg, toe claw 22 to 24 cm); speed made up for the game"],
  "hippo":            [16.5, 45,   50,   55,   255,  0,    5730,  "a big bull (3.5 m, 1.5 m at the shoulder, 2.6 t; trot 30 km/h, Hutchinson and Pringle 2024)"],
  "crocodile":        [8,    30,   50,   30,   120,  0,    1590,  "the largest Nile crocodiles (5 to 5.5 m, 700 kg and more); in water quicker than any real one"],
  "princess":         [32,   50,   55,   55,   174,  0,    1280,  "Maximus with Rapunzel and a saddle, game estimates"],
  "cowboy":           [32,   50,   55,   55,   174,  0,    1390,  "Bullseye with Woody and a western saddle, game estimates"],
  "t-rex":            [73,   80,   65,   70,   560,  0,    19400, "FMNH PR 2081 (length 12.3 m, hips 3.7 m with flesh, 8.9 t by volume) scaled a little down; speed from Sellers and others 2017 and Dececchi and others 2020, and made quicker for the game"],
  "tamarack":         [114,  70,   60,   70,   5630, 0,    88200, "none: this game's own animal, a great ape grown nearly five times"],
  "caldera":          [114,  70,   60,   70,   5630, 0,    88200, "none: this game's own animal"],
  "undertow":         [67,   45,   50,   40,   9390, 0,    198400, "none: this game's own animal"],
  "bulldozer":        [20,   75,   60,   50,   885,  4100, 134500, "none: this game's own machine, sized like a large real one and quicker"],
  "excavator":        [22,   75,   75,   50,   700,  3300, 125700, "none: this game's own machine, sized like a large real one and quicker"],
  "kestrel": [5,80,80,80,11,100,22,"SpiderMan with suit, game estimates"],
  "meridian": [5,80,80,80,80,100,40,"Buzz Lightyear in suit and pack, game estimates"],
  "apache":           [33,   60,   30,   20,   3780, 1190, 17650, "Wikipedia and army.mil, AH-64D (17,650 lb gross, two T700-GE-701C of 1,890 shp each, 182 mph); torque worked out at 20,900 rpm through the nose gearbox; clearance and angles est"],
  "tesla-roadster":   [4.3,  9,    9,    15,   1341, 1033, 3748, "Tesla's October 2026 reveal as reported (1 MW, over 1,400 N·m, just under 1,700 kg, 2,825 mm wheelbase, 2 m wide); length, height, clearance and angles est"]
};
for (const r of RIGS) {
  const [gc, app, brk, dep, hp, lbft, lb, src] = SPEC[r.id];
  // tq above is this engine torque through first gear, the axle and (for automatics) the converter; weight is curb weight plus a driver
  Object.assign(r, { gc, app, brk, dep, hp, lbft, lb, src, clr: +(gc * 0.0254).toFixed(3), kw: +(hp * 0.7457).toFixed(0), mass: Math.round(lb * 0.4536 + 80) });
}
// Axles, front then rear: "s" a solid (beam) axle, "i" independent suspension. This is how each rig is really built, and it
// decides how it articulates: a solid axle see-saws, pushing one tyre down as the other comes up; independent wheels each
// work alone, so a tyre lifts sooner on crossed-up ground. (Wrangler, Jimny and the classics: solid both ends. Bronco,
// 4Runner, GX and the current G-Class: independent front, solid rear. Humvee, new Defender and the EVs: independent all round.)
const AXLES = {"willys-mb": "ss", "toyota-fj40": "ss", "chevy-c10": "is", "chevy-k5": "ss", "defender-classic": "ss", "toyota-older": "ss", "humvee": "ii", "jeep-wrangler-jl": "ss", "ford-bronco": "is", "toyota-trd-pro": "is", "lexus-gx": "is", "suzuki-jimny": "ss", "mercedes-g-class": "is", "defender-new": "ii", "rivian-r1t": "ii", "gmc-hummer-ev": "ii", "cybertruck": "ii", "grave-digger": "ss", "delorean": "ii", "unimog": "ss", "coppersmith": "ss", "dune-buggy": "ii", "audi-quattro-s1": "ii", "lancia-delta-s4": "ii", "red-bull-rb1": "ii", "porsche-gt3-rs": "ii", "corvette-zr1x": "ii", "ineos-grenadier": "ss", "cherry-bomb": "is", "hitch": "ss", "toyota-supra-mk4": "ii", "ford-ranger-raptor": "is", "ford-f150-raptor-r": "is", "tumbler": "is", "aston-db5": "is", "tesla-roadster": "ii"};
for (const r of RIGS) r.ax = AXLES[r.id] || "ii";      // (a tank has torsion bars: each roller works alone)
// Engines, as each rig is really powered (from memory of the makers' specifications, not a fetched sheet). They set the
// engine note (js/engine-sound.js) and how the throttle answers (physics.js): cylinders and layout, how it breathes
// ("na", "turbo", "twin"), fuel ("petrol", "carb" for a carburettor, "diesel"), idle and redline rpm.
// hpAt: the rpm the published horsepower is made at, where that is well short of the redline; without it the curve peaks wherever the
// two published figures put it, mostly at the redline. All checked against published spec listings 2026-12-31, but for the Unimog's: its
// sheets give no rpm for the power, so 2,200 is from memory. (Bronco Raptor: 5,750 in one listing, 5,650 in another.)
// lay: "v8" cross-plane (the burble), "v6", "i4", "i5", "i6", "ev".
export const ENGINES = {
  "willys-mb":        { name: "2.2 L flathead four, carburettor", lay: "i4", air: "na", fuel: "carb", idle: 600, red: 3900 },
  "toyota-fj40":      { name: "4.2 L straight six, carburettor", lay: "i6", air: "na", fuel: "carb", idle: 600, red: 4000, hpAt: 3600 },
  "chevy-k5":         { name: "5.7 L small-block V8, carburettor", lay: "v8", air: "na", fuel: "carb", idle: 650, red: 4800, hpAt: 3800 },
  "defender-classic": { name: "2.5 L five-cylinder turbo diesel", lay: "i5", air: "turbo", fuel: "diesel", idle: 750, red: 4300 },
  "toyota-older":     { name: "4.5 L straight six", lay: "i6", air: "na", fuel: "petrol", idle: 650, red: 5200, hpAt: 4600 },
  "humvee":           { name: "6.5 L V8 turbo diesel", lay: "v8", air: "turbo", fuel: "diesel", idle: 650, red: 3600 },
  "jeep-wrangler-jl": { name: "6.4 L HEMI V8", lay: "v8", air: "na", fuel: "petrol", idle: 650, red: 6200, pops: true },
  "ford-bronco":      { name: "3.0 L twin-turbo V6", lay: "v6", air: "twin", fuel: "petrol", idle: 700, red: 6200, hpAt: 5750 },
  "toyota-trd-pro":   { name: "2.4 L turbo four hybrid", lay: "i4", air: "turbo", fuel: "petrol", idle: 750, red: 6000, hpAt: 6000 },
  "lexus-gx":         { name: "3.4 L twin-turbo V6", lay: "v6", air: "twin", fuel: "petrol", idle: 650, red: 6000, hpAt: 4800 },
  "suzuki-jimny":     { name: "1.5 L four", lay: "i4", air: "na", fuel: "petrol", idle: 800, red: 6300 },
  "mercedes-g-class": { name: "4.0 L twin-turbo V8", lay: "v8", air: "twin", fuel: "petrol", idle: 650, red: 6800, hpAt: 6000, pops: true },
  "defender-new":     { name: "4.4 L twin-turbo V8", lay: "v8", air: "twin", fuel: "petrol", idle: 650, red: 6700, hpAt: 6000, pops: true },
  "rivian-r1t":       { name: "four electric motors", lay: "ev" },
  "gmc-hummer-ev":    { name: "three electric motors", lay: "ev" },
  "cybertruck":       { name: "three electric motors", lay: "ev" },
  "ineos-grenadier":  { name: "3.0 L turbo straight six", lay: "i6", air: "turbo", fuel: "petrol", idle: 650, red: 6500, hpAt: 4750 },
  "ford-ranger-raptor": { name: "3.0 L EcoBoost twin-turbo V6", lay: "v6", air: "twin", fuel: "petrol", idle: 700, red: 6500, hpAt: 5750, pops: true },
  "ford-f150-raptor-r": { name: "5.2 L supercharged Predator V8", lay: "v8", air: "na", fuel: "petrol", idle: 700, red: 7000, hpAt: 6650, pops: true, blower: true },
  "toyota-supra-mk4": { name: "3.0 L Toyota 2JZ-GTE straight six, built, one big turbo", lay: "i6", air: "turbo", fuel: "petrol", idle: 950, red: 8200, pops: true },
  "cherry-bomb":      { name: "5.9 L pushrod V8 on open pipes", lay: "v8", air: "na", fuel: "petrol", idle: 900, red: 9000, pops: true },
  "tumbler":          { name: "5.7 L V8", lay: "v8", air: "na", fuel: "petrol", idle: 750, red: 6400, pops: true, jet: true },
  "aston-db5":        { name: "4.0 L straight six, triple carburettors", lay: "i6", air: "na", fuel: "carb", idle: 750, red: 5800, hpAt: 5500 },
  "hitch":            { name: "7.4 L big-block V8, carburettor", lay: "v8", air: "na", fuel: "carb", idle: 600, red: 4400 },
  "unimog":           { name: "5.1 L OM 934 turbodiesel four", lay: "i4", air: "turbo", fuel: "diesel", idle: 650, red: 2600, hpAt: 2200 },
  "dune-buggy":       { name: "6.2 L LS3 V8 on open headers", lay: "v8", air: "na", fuel: "petrol", idle: 850, red: 6600, hpAt: 5900 },
  "audi-quattro-s1":  { name: "2.1 L turbo five", lay: "i5", air: "turbo", fuel: "petrol", idle: 1100, red: 8000 },
  "lancia-delta-s4":  { name: "1.8 L four with a supercharger and a turbo", lay: "i4", air: "turbo", fuel: "petrol", idle: 1100, red: 8400, blower: true },
  "red-bull-rb1":     { name: "3.0 L Cosworth TJ2005 V10", lay: "v10", air: "na", fuel: "petrol", idle: 4000, red: 19000 },
  "porsche-gt3-rs":   { name: "4.0 L flat six", lay: "f6", air: "na", fuel: "petrol", idle: 900, red: 9000, hpAt: 8500 },
  "corvette-zr1x":    { name: "5.5 L twin-turbo flat-plane V8 and a front motor", lay: "v8f", air: "turbo", fuel: "petrol", idle: 800, red: 8000, hpAt: 7000 },
  "delorean":         { name: "2.85 L PRV V6 and a flux capacitor", lay: "v6", air: "na", fuel: "petrol", idle: 800, red: 6500 },
  "grave-digger":     { name: "8.8 L (540 cu in) supercharged Merlin V8 on methanol", lay: "v8", air: "na", fuel: "petrol", idle: 1100, red: 8000, blower: true },
  "m1-abrams":        { name: "Honeywell AGT1500 gas turbine", lay: "turbine", air: "na", fuel: "jet", idle: 900, red: 3000 },
  "coppersmith":      { name: "15 L twin-turbo diesel straight six, 1,400 hp", lay: "i6", air: "turbo", fuel: "diesel", idle: 600, red: 2400 },
  "bulldozer":        { name: "885 hp turbo diesel six", lay: "i6", air: "turbo", fuel: "diesel", idle: 700, red: 1950 },
  "excavator":        { name: "700 hp diesel driving hydraulic pumps", lay: "i6", air: "turbo", fuel: "diesel", idle: 750, red: 1900 },
  "ibex-walker":      { name: "1,050 hp gas turbine, driving hydraulic legs", lay: "turbine", legs: true, air: "na", fuel: "jet", idle: 900, red: 3000 },
  "utahraptor":       { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "meat", idle: 0, red: 9000 },
  "hippo":            { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "grass", idle: 0, red: 9000 },
  "crocodile":        { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "meat", idle: 0, red: 9000 },
  "princess":         { name: "one horse", lay: "ev", legs: true, beast: true, air: "na", fuel: "apples", idle: 0, red: 9000 },
  "cowboy":           { name: "one horse", lay: "ev", legs: true, beast: true, air: "na", fuel: "oats", idle: 0, red: 9000 },
  "t-rex":            { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "meat", idle: 0, red: 9000 },
  "tamarack":         { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "leaves", idle: 0, red: 9000 },
  "caldera":          { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "ore and firewood", idle: 0, red: 9000 },
  "undertow":         { name: "muscle", lay: "ev", legs: true, beast: true, air: "na", fuel: "fish", idle: 0, red: 9000 },
  "kestrel": {name:"Twin filament launchers",lay:"ev",mute:true,air:"na",fuel:"electric",idle:0,red:9000},
  "meridian": {name:"Space Ranger jetpack",lay:"ev",mute:true,air:"na",fuel:"electric",idle:0,red:9000},
  "apache":           { name: "two General Electric T700 turboshafts, 3,780 hp", lay: "turbine", rotor: true, air: "na", fuel: "jet", idle: 1500, red: 3000 },
  "tesla-roadster":   { name: "two rear motors, 1 MW, and ten cold-gas thrusters", lay: "ev", jet: true }
};
ENGINES["chevy-c10"] = { ...ENGINES["jeep-wrangler-jl"], voice: "jeep-wrangler-jl" };
// Engine swaps (the garage's Engine scale, under Tires and Lift). Each is a real engine with its published power and
// torque (from memory of the makers' figures, not a fetched sheet; the 2JZ is a built one, as the owner asked: 1,000 hp).
// The rig takes that engine's power, torque, throttle manners and voice. An electric rig given one of these burns fuel
// from then on (gears, revs, an exhaust); any rig given the Tesla motors drives and sounds electric. `own`: the rig
// that has this engine from the factory, where it is the stock engine and not offered twice. `voice`: whose voice it
// has in js/engine-sound.js (TUNE), when that is a rig's.
// `box`: the gearbox that comes with it (kind, gears, its ratios and the gear that tops out, see js/gearbox.js: NV5600, ZF 8HP,
// AMG Speedshift 9G, a close rally six, Tremec TR-9070, a close F1 seven, Getrag V160): a swap brings its own box, as the owner asked.
export const SWAPS = [
  { id: "cummins", box: ["manual", 6, [5.63, 3.38, 2.04, 1.39, 1, 0.73]], short: "Cummins", name: "5.9 L Cummins turbo diesel straight six", hp: 325, lbft: 610, lay: "i6", air: "turbo", fuel: "diesel", idle: 750, red: 3400, hpAt: 2900 },
  { id: "hemi-392", box: ["auto", 8, [4.714, 3.143, 2.106, 1.667, 1.285, 1, 0.839, 0.667]], short: "392 HEMI", name: "6.4 L 392 HEMI V8", hp: 470, lbft: 470, own: "jeep-wrangler-jl", voice: "jeep-wrangler-jl", lay: "v8", air: "na", fuel: "petrol", idle: 650, red: 6200, pops: true },
  { id: "amg-63", box: ["auto", 9, [5.35, 3.24, 2.25, 1.64, 1.21, 1, 0.87, 0.72, 0.6]], short: "AMG 63", name: "AMG 63: 4.0 L twin-turbo V8 (the M177, as in the G 63)", hp: 577, lbft: 627, own: "mercedes-g-class", voice: "mercedes-g-class", lay: "v8", air: "twin", fuel: "petrol", idle: 650, red: 6800, hpAt: 6000, pops: true },      // (the id is from when this was the 6.2 L M156: saved builds keep it)
  { id: "audi-i5", box: ["manual", 6, [3.5, 2.25, 1.68, 1.32, 1.07, 0.89], 6], short: "Quattro I5", name: "2.1 L Audi Sport Quattro turbo five", hp: 540, lbft: 435, own: "audi-quattro-s1", voice: "audi-quattro-s1", lay: "i5", air: "turbo", fuel: "petrol", idle: 1100, red: 8000 },
  { id: "predator", box: ["dct", 7, [3.25, 2.23, 1.61, 1.24, 1, 0.8, 0.63]], short: "Predator", name: "5.2 L Ford Predator supercharged V8 (Shelby GT500)", hp: 760, lbft: 625, lay: "v8", air: "na", blower: true, fuel: "petrol", idle: 750, red: 7500, hpAt: 7300, pops: true },
  { id: "cosworth-v10", box: ["seq", 7, [2.85, 2.23, 1.83, 1.55, 1.35, 1.2, 1.09], 7], short: "F1 V10", name: "3.0 L Cosworth TJ2005 V10", hp: 915, lbft: 280, own: "red-bull-rb1", voice: "red-bull-rb1", lay: "v10", air: "na", fuel: "petrol", idle: 4000, red: 19000 },
  { id: "2jz", box: ["manual", 6, [3.827, 2.36, 1.685, 1.312, 1, 0.793]], short: "2JZ", name: "3.0 L Toyota 2JZ-GTE straight six, built, one big turbo (Supra)", hp: 1000, lbft: 800, own: "toyota-supra-mk4", voice: "toyota-supra-mk4", lay: "i6", air: "turbo", fuel: "petrol", idle: 950, red: 8200, pops: true },
  { id: "tesla-roadster", short: "Roadster", name: "Tesla Roadster motors (1 MW)", hp: 1341, lbft: 1033, own: "tesla-roadster", voice: "tesla-roadster", lay: "ev" }      // the same figures as the Roadster rig (SPEC)
];
export const SWAP_BY_ID = Object.fromEntries(SWAPS.map(s => [s.id, s]));
SWAP_BY_ID["tesla-tri"] = SWAP_BY_ID["tesla-roadster"];      // what this swap was called for its first hour: builds saved then still find it
// The swap a build carries ("eng-<id>" among its gear ids, see fitIds), or null. A rig keeps its own engine if the swap is that engine.
export function swapOf(rig, gearIds) {
  if (!gearIds || rig.pod) return null;
  for (const g of gearIds.has ? gearIds.keys ? gearIds.keys() : [] : gearIds) if (typeof g === "string" && g.indexOf("eng-") === 0) { const s = SWAP_BY_ID[g.slice(4)]; return s && s.own !== rig.id ? s : null; }
  return null;
}
// The garage's Engine scale for a rig: its stock engine and every swap, in order of horsepower.
export function engineChoices(rig) {
  const st = ENGINES[rig.id] || {};
  return [{ id: "", short: "Stock", name: st.name || "", hp: rig.hp, lbft: rig.lbft, lay: st.lay, stock: true }].concat(SWAPS.filter(s => s.own !== rig.id)).sort((a, b) => a.hp - b.hp);
}
// Engine upgrades, two rows under the engine swaps in the garage (Matt: "several upgrades below the engine swap ... Have
// torque increase and the curve change appropriately as well and each of those changes should have the accompanying
// change in engine and exhaust sound. Electric vehicles and electric swaps will have that section greyed out"; then:
// "have stage 1 through 3 and then below that you can pick naturally aspirated, single turbo, supercharged, and then twin
// turboed. The rig is preselected for what's stock. I want you to decide how much power is added for each, it should
// probably depend on the engine and stage already selected").
// Stages: what is done to the engine itself. `hp` is what the stage adds to the engine as it would be with no boost;
// `tq` is how much of that gain's share the torque gets (a cam makes its power higher up, so torque gains less).
export const TUNES = [
  { n: 0, short: "Stock", name: "As built", hp: 0, tq: 0, note: "No engine upgrades." },
  { n: 1, short: "Stage 1", name: "Intake and exhaust", hp: 50, tq: 0.9, note: "A cold-air intake and a freer exhaust: it breathes easier and sounds a little louder and more open." },
  { n: 2, short: "Stage 2", name: "Headers and a tune", hp: 100, tq: 0.85, note: "Long headers, straight-through pipes and a remap: raspier, louder, and it pops when you lift." },
  { n: 3, short: "Stage 3", name: "Cam and heads", hp: 150, tq: 0.7, note: "A big cam and ported heads: a lumpy idle, less down low, and it pulls hardest near the redline." }
];
// Induction: how the air gets in. `hp` and `tq` are what it multiplies an unboosted engine's power and torque by (my
// figures: typical street boost). It multiplies the engine with its stage, so boost on a built engine adds more than on
// a stock one, and it is worked out from the engine's own starting point: taking the turbo off a turbo engine loses
// what the turbo gave.
export const INDUCTIONS = [
  { id: "na", short: "N/A", name: "Naturally aspirated", hp: 1, tq: 1, note: "No boost: the sharpest throttle and the cleanest exhaust note." },
  { id: "turbo", short: "Turbo", name: "Single turbo", hp: 1.35, tq: 1.45, note: "One turbo: a surge of torque once it spools, a whistle, and a sigh when you lift." },
  { id: "sc", short: "Blower", name: "Supercharged", hp: 1.5, tq: 1.5, note: "A belt-driven blower: torque from idle with no wait, and its whine." },
  { id: "twin", short: "Twin turbo", name: "Twin turbo", hp: 1.7, tq: 1.75, note: "Two turbos: the most power, quick to spool, two whistles." }
];
export const IND_BY_ID = Object.fromEntries(INDUCTIONS.map(x => [x.id, x]));
// what an engine has as built
export const stockInd = e => e.air === "twin" ? "twin" : e.air === "turbo" ? "turbo" : e.blower ? "sc" : "na";
// The stage and the induction a build carries: gear ids "tune-<n>" and "ind-<id>". Older builds: the Supercharger card
// ("v8-swap") is the blower, and "tune-4" (when the blower was the fourth stage) is stage 3 with the blower.
export function tuneOf(gearIds) {
  if (!gearIds) return 0; let n = 0;
  for (const id of gearIds) if (typeof id === "string" && id.startsWith("tune-")) n = Math.max(n, Math.min(3, +id.slice(5) || 0));
  return n;
}
export function indOf(gearIds) {
  if (!gearIds) return ""; let v = "";
  for (const id of gearIds) { if (id === "v8-swap" || id === "tune-4") v = v || "sc"; else if (typeof id === "string" && id.startsWith("ind-") && IND_BY_ID[id.slice(4)]) v = id.slice(4); }
  return v;
}
// The engine a rig has with this gear: its own or a swap, with its upgrade stage and its induction. Electric motors take
// neither.
export function engineOf(rig, gearIds) {
  const in_ = (id) => !!gearIds && (gearIds.has ? gearIds.has(id) : gearIds.indexOf(id) >= 0);
  const stock = ENGINES[rig.id] || ENGINES["jeep-wrangler-jl"], sw = swapOf(rig, gearIds);
  const base = sw ? { name: sw.name, lay: sw.lay, air: sw.air, fuel: sw.fuel, idle: sw.idle, red: sw.red, hpAt: sw.hpAt, pops: sw.pops, blower: sw.blower, voice: sw.voice || sw.id, box: sw.box, jet: stock.jet } : stock;
  const ev = base.lay === "ev", jet = in_("afterburner") && !rig.pod, hp0 = sw ? sw.hp : rig.hp, lb0 = sw ? sw.lbft : rig.lbft;
  const tn = ev ? 0 : tuneOf(gearIds), T = TUNES[tn], s0 = stockInd(base), ind = ev ? s0 : indOf(gearIds) || s0, A = IND_BY_ID[s0], B = IND_BY_ID[ind], mod = tn > 0 || ind !== s0;
  // back to the engine with no boost, add the stage, then the induction picked
  const hpN = hp0 / A.hp, lbN = lb0 / A.tq, hp = mod ? Math.round((hpN + T.hp) * B.hp) : hp0, lbft = mod ? Math.round(lbN * (1 + T.tq * T.hp / hpN) * B.tq) : lb0;
  const add = []; if (tn) add.push(T.short.toLowerCase()); if (ind !== s0) add.push(B.name.toLowerCase());
  return Object.assign({ id: rig.id + (sw ? "+" + sw.id : "") + (tn ? "+t" + tn : "") + (ind !== s0 ? "+i" + ind : "") + (jet ? "+jet" : ""), swap: sw ? sw.id : "", tune: tn, ind, ind0: s0, mod, hp, lbft }, base,
    mod ? { name: base.name + ", " + add.join(", ") } : null, ind !== s0 ? { air: ind === "turbo" || ind === "twin" ? ind : "na", blower: ind === "sc" } : null, tn >= 2 ? { pops: true } : null, tn === 3 && base.hpAt ? { hpAt: Math.min(base.red, Math.round(base.hpAt * 1.06)) } : null, jet ? { jet: true } : null);
}
// The Batpod: not a rig to pick. It is what the Tumbler's driver rides away on after Eject (game.js ejectPod). Its
// figures are estimates: the film bike's size, a motorcycle engine, and the Tumbler's own front tyres.
export const POD = R("batpod", "Batpod", "Dark Knight", { mass: 400, wb: 1.9, track: 0.2, tire: 33, tq: 1500, kw: 90, low: 2.72, travel: 0.14, clr: 0.2, steer: 30,
  type: "pod", color: "#17181a", fo: 0.45, ro: 0.45, w: 0.6, hood: 0.7, belt: 0.75, roof: 1.05, ws: 0.5, rake: 0.5, tail: 0.1, ev: false, pod: true, ax: "ii",
  gc: 8, app: 60, brk: 30, dep: 60, hp: 160, lbft: 120, lb: 700, src: "estimates from the film bike" });
ENGINES.batpod = { name: "water-cooled twin", lay: "i4", air: "na", fuel: "petrol", idle: 1100, red: 9000 };
// Rigs that have had the detailed model rebuild. The rest are greyed out on the rig screen until theirs is done.
export const DETAILED = ["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class", "cybertruck", "ineos-grenadier", "tumbler", "aston-db5", "tesla-roadster", "grave-digger", "delorean", "unimog", "dune-buggy", "audi-quattro-s1", "lancia-delta-s4", "porsche-gt3-rs", "corvette-zr1x", "red-bull-rb1",
  "willys-mb", "toyota-fj40", "chevy-k5", "chevy-c10", "defender-classic", "toyota-older", "humvee", "toyota-trd-pro", "defender-new", "rivian-r1t", "gmc-hummer-ev", "ford-ranger-raptor", "ford-f150-raptor-r", "cherry-bomb", "toyota-supra-mk4", "hitch", "m1-abrams", "ibex-walker", "t-rex", "utahraptor", "hippo", "crocodile", "princess", "cowboy", "tamarack", "caldera", "undertow", "bulldozer", "excavator", "apache", "kestrel", "coppersmith", "meridian"];   // the ten before the Raptors: the shared generator plus its detail pass (tools/rig-hero/models.mjs), unlocked on the owner's word 2026-12-24
for (const r of RIGS) r.off = DETAILED.indexOf(r.id) < 0;
// The garage's five tabs (the owner, 2026-12-31: a better way than off-roaders and "everything else being in more"). `tone` colours
// the tab and the backdrop of its rigs' pictures (tools/rig-hero/cards.mjs). A rig is put in one here, or by `tab: "<id>"` on
// its own row; one that says nothing goes by what it is.
export const TABS = [
  { id: "offroad", name: "Off-road", tone: "#7f9a55" },
  { id: "street", name: "Race and street", tone: "#c0503c" },
  { id: "gadget", name: "Gadget cars", tone: "#4b8fb8" },
  { id: "heavy", name: "Heavy machines", tone: "#c98a2b" },
  { id: "hero", name: "Heroes and beasts", tone: "#8f6bc0" }
];
const IN_TAB = {
  street: ["toyota-supra-mk4", "chevy-c10", "porsche-gt3-rs", "corvette-zr1x", "audi-quattro-s1", "lancia-delta-s4", "red-bull-rb1"],
  gadget: ["tumbler", "aston-db5", "delorean", "tesla-roadster", "cherry-bomb", "hitch"],
  heavy: ["m1-abrams", "apache", "ibex-walker", "bulldozer", "excavator", "grave-digger"],
  hero: ["kestrel", "meridian"]
};
for (const r of RIGS) r.tab = r.tab || Object.keys(IN_TAB).find(t => IN_TAB[t].includes(r.id)) || (r.slinger ? "hero" : r.tracks ? "heavy" : "offroad");
export const RIG = Object.fromEntries(RIGS.map(r => [r.id, r]));
// What the Coppersmith is while it stands up: the same rig, by the same id, on legs (js/coppersmith.js changes one into the other). Never listed and never found by id: whoever asks RIG gets the truck,
// so a garage, a saved drive and a friend's game all begin with the truck. hip and the rest: as the walker's above, from the joints in js/coppersmith-pose.js, with the knees a little bent.
export const BOT = Object.assign({}, RIG.coppersmith, { bot: true, wb: 1.4, track: 1.72, tire: 24, tq: 60000, travel: 0.5, clr: 2.95, body: [1.0, 1.0, 1.5], steer: 46, vmax: 12.5, cg: 3.55, cd: 1.0, sharp: 0.7, hNose: 5, hTail: 5, fo: 0.75, ro: 0.75, w: 3.4, hood: 6.2, belt: 5, roof: 7.25,
  ws: 0.6, back: 5.4, cannon: true, tracks: { legs: true, hip: 3.62, hipX: 0.72, thigh: 1.55, shin: 1.88, ankle: 0.42, gait: { turn: 2.6, ease: 8 } } });
export const inForm = (rig, bot) => bot ? BOT : rig.bot ? RIG[rig.id] : rig;
RIG.batpod = POD;      // found by id (the engine sound check walks ENGINES), but never listed in the garage

// What cannot go on a tank: anything for tires, axles, wheel springs or another engine. It carries the rest.
const NOT_ON_TRACKS = /^(tire|lift|tread|axle|susp|eng|tune|ind)-|^(big-brakes|rear-wing|lightweight-kit|armor-plating|ram-bumper|radiator-guard|run-flats|fake-plates|re-gear-kit|portal-axels|traction-boards|air-lockers|beadlock-wheels|coilovers|limited-slip-differential|spare-tire|40s-with-a-lift|roll-cage|v8-swap|thrusters|nitrous|rooftop-tent)$/;
export const fitsRig = (rig, id) => !rig?.slinger && !rig?.beast && !(rig && rig.tracks && NOT_ON_TRACKS.test(id));
// Gear cards: same ids, names and order as Mud, Steel, and Glory. `drive` says what each does behind the wheel.
export const GEAR = [
  ["re-gear-kit", "Low Range Kit", "Deeper low range: about a third more pulling force and crawl in 4L, with high range left alone."],      // the Re-Gear Kit card of Mud, Steel, and Glory (same id and picture), renamed here so it is not taken for the Garage's Regear row (the owner, 2026-12-25)
  ["portal-axels", "Portal Axles", "Lifts the axles: 10 cm more clearance under the rig, and more torque at the wheels."],
  ["traction-boards", "Traction Boards", "Lay them under the tires when you're stuck, drive out, and they go back on the rig for next time."],
  ["air-lockers", "Air Lockers", "Lock an axle at any speed. Without them you must slow below 20 mph to lock."],
  ["beadlock-wheels", "Beadlock Wheels", "Adds an 8 psi crawl pressure, and a tire can't come off the rim."],
  ["coilovers", "Coilovers", "Longer, better-damped suspension: more wheel travel, calmer over bumps."],
  ["limited-slip-differential", "Limited Slip Differential", "With a locker off, the axle still sends some drive to the wheel with grip. Best in sand."],
  ["snorkel", "Snorkel", "Wade deep water without drowning the engine."],
  ["winch", "Winch", "Tap where to hook it. It pulls with throttle or on its own, and a snatch block doubles the pull. 100 ft of rope, 150 with the extension."],
  ["shovel", "Shovel", "Clears the ground from around buried tires, as often as you need."],
  ["spare-tire", "Spare Tire", "Not in use yet.", 1],
  ["zip-ties", "Zip Ties", "Trail repairs go twice as fast. Needs Damage turned on in Settings: with it off, nothing breaks."],
  ["roll-cage", "Roll Cage", "Roll it and the rig keeps rolling until it is back on its tires."],
  ["skid-plates", "Skid Plates", "The belly slides over rock instead of hanging the rig up."],
  ["spotter", "Spotter", "Stands at each obstacle and signals the line: come ahead, driver left or right, stop."],
  ["gas-cans", "Gas Cans", "Not in use yet.", 1],
  ["drone-survey", "Drone Survey", "Fly the next obstacle from the air before you commit to it."],
  ["rooftop-tent", "Rooftop Tent", "Not in use yet.", 1],
  ["tow-strap", "Tow Strap", "Pulls back to the trail cost no time."],
  ["afterburner", "Afterburner", "A jet strapped to the roof. At full throttle it lights and doubles your power and torque."],
  ["nitrous", "Nitrous", "A bottle on the roof. Hit the key for six seconds of half as much power and torque again, then it takes a minute to recharge."],
  ["thrusters", "Thrusters", "The Tesla Roadster's cold-gas thrusters on any rig. Full throttle fires the rear four; the Thrusters keys hover, jump and flip it."],
  ["trail-lights", "Trail Lights", "A roof light bar, ditch lights and rock lights in one kit. Switch to night and they light far more of the trail than headlights alone."],
  // the other menus' own (owner, 2027-01-01: gear should be "unique to the menu"); what each does is where it is named in js/physics.js, js/derby-core.js and js/heist-core.js
  ["big-brakes", "Big Brakes", "Six-piston calipers and drilled discs. Stops in less road from speed."],
  ["rear-wing", "Rear Wing", "Presses the tires into the road the faster you go: more grip in fast bends, a little less top speed."],
  ["lightweight-kit", "Lightweight Kit", "Carbon hood and a stripped cabin, 8% off the weight. Quicker everywhere, and easier to shove."],
  ["armor-plating", "Armor Plating", "Steel over the doors and flanks. Every hit and every round does less, for 400 lb more to carry."],
  ["ram-bumper", "Ram Bumper", "Solid steel on the nose. Whoever you ram takes a quarter more, and your own front takes a third less."],
  ["radiator-guard", "Radiator Guard", "A mesh cage over the grille. The radiator takes a third of the harm, so the engine keeps its cool."],
  ["run-flats", "Run-Flat Tires", "Stiff walls inside the tire. Harder to burst, and a flat still holds the road and steers."],
  ["police-scanner", "Police Scanner", "Hears every unit. Your radar reaches half as far again, and you hear of roadblocks sooner."],
  ["fake-plates", "Fake Plates", "Flips to a clean set once you are out of sight. The police give up the search a fifth sooner."]
].map((g, at) => ({ id: g[0], name: g[1], drive: g[2], off: !!g[3], at }));   // off: greyed out, waiting for a job that needs no damage. at: where its picture is on the sheets (gearArt)
// Which cards each main menu has (PLACES, js/menu-parts.js), its own first. Each menu also keeps its own picks (App.gearOf). A card
// works wherever a rig carries it: this is only what the garage of that menu offers.
const ANYWHERE = ["nitrous", "afterburner", "thrusters"];
export const GEAR_IN = {
  crawl: ["winch", "traction-boards", "shovel", "air-lockers", "re-gear-kit", "portal-axels", "beadlock-wheels", "coilovers", "limited-slip-differential", "skid-plates", "roll-cage", "snorkel", "spotter", "drone-survey", "tow-strap", "trail-lights", "zip-ties", ...ANYWHERE, "spare-tire", "gas-cans", "rooftop-tent"],
  race: ["big-brakes", "rear-wing", "lightweight-kit", "coilovers", "limited-slip-differential", "roll-cage", "trail-lights", ...ANYWHERE],
  derby: ["armor-plating", "ram-bumper", "radiator-guard", "run-flats", "beadlock-wheels", "roll-cage", "skid-plates", "air-lockers", "limited-slip-differential", ...ANYWHERE],
  heist: ["run-flats", "police-scanner", "fake-plates", "ram-bumper", "big-brakes", "lightweight-kit", "coilovers", "limited-slip-differential", "trail-lights", "zip-ties", ...ANYWHERE]
};
// The gear pictures (tools/rig-hero/gear-cards.mjs): eight to a sheet, four across, in the order of GEAR.
export const gearArt = g => ({ sheet: "art/gear/sheet-" + ((g.at >> 3) + 1) + ".webp", x: g.at % 4 / 3, y: (g.at >> 2) % 2 });
// Tyre size and lift are not cards: each rig has its own pick (the garage's two scales), carried with the gear as the ids
// "tire-<inches>", "lift-<inches>", "eng-<swap id>", "axle-<ratio>" and "susp-<setup>" so everything the gear reaches (physics, the model, friends online) gets them too.
export const TIRE_SIZES = [31, 33, 35, 37, 40, 66], LIFTS = [0, 1, 2, 3];
// Tyre type: what the tread is for. Each row is the grip it has on each ground as a share of an all-terrain's there
// (ids as in surfaces.js: dirt, rock, sand, mud, snow, grass, gravel, creek bed), `pave` its grip on asphalt as a share
// of the asphalt's own figure, `sink` how much of the usual settling into soft ground it does (mud, sand, snow), `rr`
// its rolling drag off pavement, and `ci` what it does to the Crawl Index. The figures are this game's estimates from
// how such tyres are known to behave: paddles dig in sand and skate on rock, slicks are superb on a dry track and
// helpless on anything loose or wet.
export const TREADS = [
  { id: "at",     name: "All-terrain", short: "A/T",    note: "The all-rounder: fair on everything, best at nothing",                       g: [1, 1, 1, 1, 1, 1, 1, 1],                         pave: 0.8,  sink: [1, 1, 1],       rr: 1,    ci: 0 },
  { id: "mt",     name: "Mud-terrain", short: "Mud",    note: "Big lugs that clear themselves: far more grip in mud, a little less on rock and pavement", g: [1, 0.95, 1.05, 1.6, 1.1, 1.05, 1, 1.05],  pave: 0.74, sink: [0.55, 0.95, 0.9], rr: 1.08, ci: 12 },
  { id: "snow",   name: "Studded snow", short: "Snow",  note: "Soft rubber and steel studs: far more grip on snow, less on dry ground",       g: [0.95, 0.9, 0.95, 1, 1.8, 1, 0.95, 1],            pave: 0.72, sink: [1, 1, 0.8],     rr: 1.03, ci: 8 },
  { id: "sand",   name: "Sand paddles", short: "Sand",  note: "Scoops that throw sand and float on it: superb on dunes, poor on rock and pavement", g: [0.9, 0.75, 1.7, 1.15, 1.05, 0.9, 0.85, 0.9], pave: 0.56, sink: [0.9, 0.4, 0.9],   rr: 1.12, ci: 4 },
  { id: "street", name: "Street",      short: "Street", note: "Quiet road tyres: good on pavement, soon out of their depth off it",          g: [0.85, 0.9, 0.75, 0.6, 0.7, 0.8, 0.85, 0.8],      pave: 0.95, sink: [1.15, 1.15, 1.1], rr: 0.9,  ci: -8 },
  { id: "perf",   name: "Performance", short: "Sport",  note: "Sticky summer rubber: strong on pavement, poor on dirt, hopeless in mud and snow", g: [0.72, 0.85, 0.6, 0.45, 0.5, 0.65, 0.72, 0.65], pave: 1.15, sink: [1.25, 1.2, 1.2], rr: 0.92, ci: -14 },
  { id: "slick",  name: "Slicks",      short: "Slicks", note: "No tread at all: the most grip there is on a dry track, next to none off it",  g: [0.55, 0.8, 0.5, 0.35, 0.4, 0.45, 0.55, 0.5],      pave: 1.45, sink: [1.3, 1.25, 1.3], rr: 0.95, ci: -20 }
];
export const TREAD_BY_ID = Object.fromEntries(TREADS.map(t => [t.id, t]));
// What each rig leaves the factory on. Most are all-terrains; the rest are named here.
const STOCK_TREAD = { "chevy-c10": "street", "grave-digger": "mt", "dune-buggy": "sand", "aston-db5": "street", delorean: "street", "audi-quattro-s1": "street", "lancia-delta-s4": "street",
  "tesla-roadster": "perf", "porsche-gt3-rs": "perf", "corvette-zr1x": "perf", "red-bull-rb1": "slick", cybertruck: "at", "cherry-bomb": "slick", "toyota-supra-mk4": "perf" };
export function stockTread(rig) { return STOCK_TREAD[rig.id] || "at"; }
// The tyre type a build carries: "tread-<id>" among its gear ids, else the rig's own. The old Mud Tires and Studded
// Tires cards still read as those types, so an old save or an old room keeps its tyres.
export function treadOf(rig, gearIds) {
  let id = ""; for (const g of gearIds || []) { if (g === "mud-tires") id = id || "mt"; else if (g === "studded-tires") id = id || "snow"; else if (typeof g === "string" && g.slice(0, 6) === "tread-" && TREAD_BY_ID[g.slice(6)]) id = g.slice(6); }
  return TREAD_BY_ID[id] || TREAD_BY_ID[stockTread(rig)];
}
export function tireChoices(rig) { return [...new Set([...TIRE_SIZES, rig.tire])].sort((a, b) => a - b); }
export function fitOf(gearIds) { let tire = 0, lift = 0; for (const g of gearIds || []) { const m = /^(tire|lift)-(\d+(?:\.\d+)?)$/.exec(g); if (m) { if (m[1] === "tire") tire = Math.max(24, Math.min(66, +m[2])); else lift = Math.max(0, Math.min(3, +m[2])); } } return { tire, lift }; }
// (a rig can come with gear already fitted, `comes` on its row: it rides along with every build and takes no slot)
export function fitIds(rig, fit) { const o = []; for (const id of rig.comes || []) o.push(id); if (fit && fit.tire && fit.tire !== rig.tire) o.push("tire-" + fit.tire); if (fit && fit.lift) o.push("lift-" + fit.lift); if (fit && fit.tread && TREAD_BY_ID[fit.tread] && fit.tread !== stockTread(rig)) o.push("tread-" + fit.tread); if (fit && fit.engine && SWAP_BY_ID[fit.engine] && SWAP_BY_ID[fit.engine].own !== rig.id) o.push("eng-" + fit.engine); { const sw = fit && fit.engine && SWAP_BY_ID[fit.engine] && SWAP_BY_ID[fit.engine].own !== rig.id ? SWAP_BY_ID[fit.engine] : null, ev = sw ? sw.lay === "ev" : !!rig.ev; if (fit && !ev) { if (fit.tune > 0) o.push("tune-" + Math.min(3, fit.tune)); const ind = fit.ind || (fit.tune >= 4 ? "sc" : ""); if (IND_BY_ID[ind]) o.push("ind-" + ind); } }
  // the garage's Regear and Suspension rows (js/tuning.js, which checks the pick against what the rig can have)
  if (fit && +fit.axle > 0) o.push("axle-" + +fit.axle); if (fit && (fit.susp === "crawl" || fit.susp === "fast")) o.push("susp-" + fit.susp);
  return o; }
export const GEAR_BY_ID = Object.fromEntries(GEAR.map(g => [g.id, g]));
// The six cards the Garage used to start with. Nothing is preselected now (app.js); the coach test still drives with this kit.
export const DEFAULT_GEAR = ["winch", "traction-boards", "air-lockers", "shovel", "spotter", "drone-survey"];
export const GEAR_SLOTS = 6;
// Tyre pressure steps, as the three-position switch on the rig card (plus a crawl step with beadlocks).
export const PRESSURES = [
  { id: "H", name: "Street", psi: 35, air: 0 },
  { id: "M", name: "Trail", psi: 20, air: 0.55 },
  { id: "L", name: "Aired down", psi: 12, air: 1 },
  { id: "X", name: "Crawl", psi: 8, air: 1.3, beadlock: true }
];
