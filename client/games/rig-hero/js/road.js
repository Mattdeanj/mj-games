// Road, track and rally figures the driving model (physics.js) uses above trail pace. Nothing here changes how a rig
// crawls: every effect fades in between AID_FROM and AID_FULL (4 and 10 m/s) with the other road manners, or works
// only on pavement, so obstacles are graded on the same rig they always were.
//
// --- The driver's traction control switch (a key in the gear row): On, Sport, Off. Anti-lock brakes are not on it.
export const AID_MODES = [
  { id: "on", name: "On", tip: "Traction and stability control fully on: power cannot spin the tires at speed and a slide is pulled straight." },
  { id: "sport", name: "Sport", tip: "Traction control lets the tires spin a little and stability control waits for a real slide before it steps in." },
  { id: "off", name: "Off", tip: "No traction control or stability control: wheelspin, powerslides and drifts are yours to catch. Anti-lock brakes and rollover control stay on." }
];
// --- Brakes, each rig's own. `g`: the most the brakes alone could slow the rig at its own weight on its own tyres, in g
// (the tyres usually give up first; a bigger tyre is a longer lever against the same brake, so it stops less well).
// `f`: the front axle's share. Drums all round on the old rigs, discs with boosters on the modern ones, big multi-piston
// or carbon discs on the fast cars. This game's estimates by kind of brake, not measured figures.
const BRAKE_TYPE = { open: [1.05, 0.66], suv: [1.15, 0.66], pickup: [1.1, 0.68], cyber: [1.15, 0.64], sports: [1.6, 0.62], f1: [5.2, 0.57], rally: [1.6, 0.6], pod: [1.1, 0.6], monster: [0.85, 0.55], unimog: [0.85, 0.62], buggy: [0.9, 0.4],
  tumbler: [1.1, 0.5], db5: [0.95, 0.62], roadster: [1.9, 0.6], delorean: [1.0, 0.45] };
const BRAKE = {
  "willys-mb": [0.62, 0.6], "toyota-fj40": [0.72, 0.62], "chevy-k5": [0.8, 0.68], "defender-classic": [0.82, 0.62], "toyota-older": [0.9, 0.64], humvee: [0.8, 0.6],
  "jeep-wrangler-jl": [1.15, 0.66], "ford-bronco": [1.15, 0.66], "suzuki-jimny": [1.0, 0.7], "mercedes-g-class": [1.35, 0.64], "defender-new": [1.3, 0.64], "rivian-r1t": [1.2, 0.62], "gmc-hummer-ev": [1.15, 0.62],
  "ford-f150-raptor-r": [1.2, 0.66], "ford-ranger-raptor": [1.15, 0.66], "toyota-supra-mk4": [1.45, 0.64], "cherry-bomb": [1.6, 0.6], "porsche-gt3-rs": [2.1, 0.6], "corvette-zr1x": [2.1, 0.6],
  "audi-quattro-s1": [1.6, 0.6], "lancia-delta-s4": [1.6, 0.58]
};
// --- Downforce. `rig.aero` (newtons per (m/s) squared, up to `aeroMax` times the weight) presses on the tyres; this is the
// share of it on the front axle. A car with less of it in front than it has weight there pushes wide in a fast bend.
const AERO_FRONT = { f1: 0.44, sports: 0.4, rally: 0.38 }, AERO_F = { "porsche-gt3-rs": 0.4, "corvette-zr1x": 0.4, "audi-quattro-s1": 0.46, "lancia-delta-s4": 0.36 };
// --- All-wheel drive with no transfer case. A transfer case in 4H or 4L locks the two axles together: they turn at one
// speed and each takes what its tyres can hold (as the model always did). These cars instead share the torque by a
// fixed split: `front` is the front axle's share, `lock` how much of what one axle cannot use is handed to the other
// (0 none, 1 all of it, a locked centre); `most` caps the front axle's share of the whole.
const SPLIT = {
  "lancia-delta-s4": { front: 0.3, lock: 0.6 },      // Ferguson centre differential, 30:70 on gravel, with a viscous coupling
  "corvette-zr1x": { front: 0.2, lock: 1, most: 0.32 }      // an electric motor on the front axle, the V8 on the rear: the motor fills in whatever the rear tyres cannot take, up to what a 186 hp motor has
};
// --- What each rig really puts down on pavement in high range: [share, bite]. `share` of its rated power gets it moving: a rating is
// the engine's on a stand, the gearbox, axles, fans and tall tires keep some of it, and old gross ratings promised more than there was.
// `bite` is grip under power, wheel straight, against the grip its tires corner with (a rear-engined car on wide soft tires has more).
// Set so that each rig gets to 60 mph, and through the quarter mile where that is known, as the real one does in the road tests listed in
// docs/rig-hero.md "Real gearing, real acceleration". tests/acceleration.mjs holds them to it. Low range uses neither: obstacles are graded there.
const PULL = {
  "willys-mb": [0.9, 1], "toyota-fj40": [0.79, 1], "chevy-k5": [0.9, 1], "defender-classic": [0.88, 1], "toyota-older": [0.755, 1], humvee: [0.69, 1],
  "jeep-wrangler-jl": [0.94, 1.03], "ford-bronco": [0.88, 1.1], "toyota-trd-pro": [0.77, 1.1], "lexus-gx": [0.82, 0.95], "suzuki-jimny": [0.91, 1],
  "mercedes-g-class": [1.06, 0.97], "defender-new": [1.02, 1.17], "rivian-r1t": [0.93, 1.1], "gmc-hummer-ev": [1, 1.06], cybertruck: [1.02, 1.42],
  "ineos-grenadier": [0.77, 0.95], "ford-ranger-raptor": [0.88, 1.1], "ford-f150-raptor-r": [0.98, 1.03], "aston-db5": [0.69, 0.8], delorean: [0.74, 1],
  "porsche-gt3-rs": [0.99, 1.3], "corvette-zr1x": [0.92, 1], "audi-quattro-s1": [1, 0.93], "lancia-delta-s4": [1, 0.94], "red-bull-rb1": [1, 1.07],
  "grave-digger": [1, 1.08], "toyota-supra-mk4": [1, 1.15], "cherry-bomb": [1, 1.1], hitch: [0.85, 1], unimog: [0.9, 1], "m1-abrams": [0.77, 1], bulldozer: [0.7, 1], excavator: [0.7, 1]
};
// --- How a car built for the track turns. A rig without a row here drives as it always did. Everything here is for pavement and fades in with road
// speed, but `bar` and `yaw`, which are the car itself.
// `bar`: its anti-roll bars against the usual ones, front and rear: a softer front gives the nose more of the grip. `front`: the front tyres' grip against
// the rear's. Both are left out with the aids Off, where nothing else catches the tail. `bite`: how little slip its tyres need to hold (1 a road tyre, less is
// stiffer: they answer sooner). `yaw`: how hard it is to turn, against a car with its weight spread evenly. `nose`: how far past the tyres' best the wheel
// can be turned at speed (1 as the rest: more than these stiff tyres want, so the nose scrubbed wide).
// `tail`: stability control: its slack On and in Sport, rad/s, and how hard it pulls in Sport. `sport`: how much more than the tyres can hold traction
// control lets through in Sport (TC_SPORT for the rest). `lock`: an electronic differential lock, aids On or Sport and Off: the share of the car's weight, as
// push at the tread, the rear axle can always hand to the tyre that has grip, even with the other in the air.
const TURN = {
  "porsche-gt3-rs": { bar: [0.4, 0.6], front: 1.04, bite: 0.8, yaw: 0.92, nose: 0.7, tail: [0.1, 0.2, 0.9], lock: [0.9, 0.6], sport: 0.45 }
};
export function roadOf(rig) {
  const b = BRAKE[rig.id] || BRAKE_TYPE[rig.type] || BRAKE_TYPE.suv;
  return { brake: rig.brake || b[0], bias: rig.bias || b[1], aeroF: rig.aeroF != null ? rig.aeroF : AERO_F[rig.id] || AERO_FRONT[rig.type] || 0.42, split: SPLIT[rig.id] || null, eff: (PULL[rig.id] || [1, 1])[0], bite: (PULL[rig.id] || [1, 1])[1], turn: TURN[rig.id] || null };
}
// The share that applies now. Off the pavement it comes in with speed (m/s, from and over): at a crawl in sand or up a dirt climb a rig has
// all it had before, and by a brisk pace it is no quicker there than on the road. (Not with the aids Off, physics.js: a slide on gravel is held on every bit of the power.)
const LOOSE_EFF = [4, 5], LOOSE_EFF_TRACKS = [9, 3];
export const shareOf = (road, loose, speed, tracks) => { const [a, b] = tracks ? LOOSE_EFF_TRACKS : LOOSE_EFF; return loose ? 1 - (1 - road.eff) * Math.max(0, Math.min(1, (speed - a) / b)) : road.eff; };
// --- Drafting. The hole a rig punches in the air trails behind it: tucked in there, another rig has less air to push
// and less pressing on its wings. `mine`, `theirs`: vehicles. Returns 0 (clear air) to 1 (right on the bumper).
export const DRAFT_FROM = 18, DRAFT_LEN = 45, DRAFT_DRAG = 0.38, DRAFT_AERO = 0.25;
export function draftOf(mine, theirs) {
  const sp = mine.fwdSpeed || 0; if (sp < DRAFT_FROM || !theirs || (theirs.fwdSpeed || 0) < DRAFT_FROM * 0.7) return 0;
  const m = mine.m, dx = theirs.p[0] - mine.p[0], dz = theirs.p[2] - mine.p[2], ahead = -(dx * m[6] + dz * m[8]), side = Math.abs(dx * m[0] + dz * m[2]);
  if (ahead < 1 || ahead > DRAFT_LEN) return 0;
  const wide = 1.1 + ahead * 0.04, big = Math.min(1.3, Math.max(0.6, (theirs.cda || 1) / 1.1));      // the wake widens as it trails, and a bigger rig leaves a bigger one
  return Math.max(0, 1 - side / wide) * Math.pow(1 - ahead / DRAFT_LEN, 1.3) * Math.min(1, (sp - DRAFT_FROM) / 10 + 0.3) * big;
}
