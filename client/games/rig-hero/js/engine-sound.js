import { TorqueVoice } from "./torque-sound.js";
import { Predator } from "./predator-sound.js";
import { electricVoice } from "./electric-sound.js";
import { CompetitionVoice } from "./competition-sound.js";
import { sportsBank, SportsSix } from "./sports-six.js";
import { RaptorV6, isRaptorV6 } from "./raptor-sound.js";
import { Wrangler392, is392 } from "./wrangler-sound.js";
// The engine's voice, built per engine (ENGINES in rigs.js) with no sound files.
// A piston engine is a train of exhaust pulses: one per cylinder every two turns of the crank. Each pulse is a puff of
// pressure that also rings the exhaust like a struck pipe. What makes a V8 a V8 is the order the two banks fire in (left,
// right, right, left, right, left, left, right): each bank's pipe gets an uneven beat, and that is the burble. A straight
// four or six fires evenly into one pipe and hums or howls instead; a five's unequal runners make it warble; a V10 at
// 19,000 rpm fires 1,500 times a second and that is a scream, not a beat.
// So: bake a few engine cycles of those pulses into loops, up to five spread over the rev range (each voiced for its
// revs: the pipe rings shorter and the puff gets harder as the revs rise), play them faster as the revs rise and
// cross-fade from one to the next. Because a loop is never stretched far, the engine keeps its own body at every speed:
// fixed resonances (the pipes, the airbox) sit on top and do not move with the revs.
// On top, as each engine has them: intake noise under load (a carburettor roars and stumbles), an induction howl,
// diesel clatter, a lumpy cam at idle, turbo whistle that builds with boost and a blow-off, wastegate flutter or chirp
// when the throttle shuts, anti-lag bangs, a blower's whine, straight-cut gears, pops on the overrun, a rev limiter,
// and the cut of a gear change. Electric rigs have no pulses at all: drive-unit layers tied to gearbox RPM.
//
// What keeps it pleasant to listen to for an hour (the reasons are acoustics, and they are the same ones music uses):
//  - An exhaust pipe is a tube closed at the engine and open at the tail, so it rings at a note and that note's odd
//    harmonics (3, 5), like a clarinet. The pulse's ring is built from those, not from unrelated tones, so the ring
//    and the firing note never grind against each other.
//  - Evenly firing engines put out a note and its whole-number harmonics: a straight six's are 3, 6 and 9 times the
//    crank speed (a note, its octave, the fifth above), a V10's 5, 7.5 and 10 (again octave and fifth). That is why
//    they sound like a chord. Two tones close together but not equal beat against each other, and between about 20
//    and 150 beats a second that is heard as roughness. So the two banks of an even-firing engine are tuned almost
//    alike (a slow shimmer), and only the cross-plane V8, whose burble is that roughness at idle, gets banks a minor
//    third apart (6:5), which is rough low down and settles into a dark chord as the revs rise.
//  - The ear is most sensitive between 2 and 5 kHz and tires of energy there. Each voice ends in a gentle shelf that
//    takes the top down (a silencer does the same) and lifts the bottom; open pipes keep more of the top.
//  - Whistles and whines are pure tones and pierce: they are kept low, their pitch capped, and any two of them are a
//    fifth or an octave apart or else a hair apart, never a semitone.
//  - Two banks come out of two pipes: they are baked a little apart, left and right.
//  - A gear change is told by its gearbox (gearbox.js): an automatic slurs, a manual lifts off and comes back, a
//    twin-clutch barely breaks, a race box cuts the spark dead and cracks. Coming down the box off the throttle, a
//    manual, twin-clutch or race box blips the engine to meet the lower gear.
//
// Two tables. LAY is what the cylinder layout gives every engine built that way. TUNE is what each rig's own engine
// adds, by rig id, so each car sounds like itself. A rig with no entry in TUNE still gets its layout's voice.
//   bank   which pipe each cylinder fires into, in firing order      f     pipe note at idle (Hz), one per bank
//   ring   how long the pipe rings at idle (s)                       rasp  noise in each pulse
//   bright the pulse's upper partial                                 edge  how hard the puff is (the saw in the note at revs)
//   off    how late the second bank's pulses arrive (share of a firing interval): the lope of a cross-plane V8
//   run    each cylinder's runner length as a delay (share of an interval), amps its strength: a five's warble
//   int    crank degrees between firings when they are not even (an odd-fire V6)
//   lope   a big cam at idle: some cylinders fire weak, now and then one misses
//   fm     fixed resonances [Hz, dB, Q]       open  how far the exhaust opens up with revs and load (1 = a road car)
//   howl   induction howl [Hz, level]         whine straight-cut gears        lim  rev limiter: "hard" or "soft"
//   shift  seconds the drive is cut on an upshift (race boxes are short and total)
//   pops   overrun pops 0..1    als  anti-lag bangs 0..1    tw  turbo whistle    bov  "sigh", "flutter" or "chirp"
//   vol    how loud next to the others                               bal   the second bank's strength next to the first
const LAY = {
  v8:  { bank: [0, 1, 1, 0, 1, 0, 0, 1], f: [82, 97], ring: 0.034, rasp: 0.34, bright: 0.5, edge: 0.6, off: 0.16, fm: [[100, 5, 1.1], [420, 3, 1.2]] },
  v6:  { bank: [0, 1, 0, 1, 0, 1], f: [108, 116], ring: 0.024, rasp: 0.22, bright: 0.6, edge: 0.7, fm: [[240, 3, 1]] },
  i4:  { bank: [0, 0, 0, 0], f: [128, 128], ring: 0.018, rasp: 0.3, bright: 0.8, edge: 0.8, fm: [[480, 3, 1.2]] },
  i5:  { bank: [0, 0, 0, 0, 0], f: [104, 104], ring: 0.022, rasp: 0.2, bright: 0.5, edge: 0.8, run: [0, 0.14, 0.28, 0.1, 0.04], amps: [1, 0.82, 1.08, 0.86, 0.95], fm: [[500, 4, 1.5]] },
  i6:  { bank: [0, 0, 0, 0, 0, 0], f: [112, 112], ring: 0.024, rasp: 0.18, bright: 0.7, edge: 0.8, fm: [[330, 3, 1.2]] },
  f6:  { bank: [0, 1, 0, 1, 0, 1], f: [118, 126], ring: 0.02, rasp: 0.3, bright: 0.85, edge: 1, fm: [[430, 4, 1.2], [1250, 5, 1.6]] },       // a flat six: even, hard-edged, howls at the top
  v8f: { bank: [0, 1, 0, 1, 0, 1, 0, 1], f: [112, 120], ring: 0.02, rasp: 0.3, bright: 0.85, edge: 1, fm: [[300, 4, 1], [1400, 4, 1.5]] },   // a flat-plane V8 fires side to side: no burble
  v10: { bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], bal: 0.98, f: [300, 304], ring: 0.006, rasp: 0.16, bright: 1, edge: 1.3, fm: [[1700, 7, 1.4], [3300, 5, 1.6]] }
};
const TUNE = {
  "willys-mb":        { f: [92, 92], ring: 0.03, rasp: 0.25, bright: 0.3, edge: 0.5, lope: 0.15, fm: [[180, 5, 1.2]], vol: 0.85 },                 // a flathead: soft, low, putters
  "toyota-fj40":      { f: [96, 96], ring: 0.03, bright: 0.4, edge: 0.6, fm: [[220, 4, 1]], vol: 0.9 },
  "chevy-k5":         { f: [74, 86], ring: 0.04, rasp: 0.4, lope: 0.35, off: 0.2, fm: [[95, 6, 1.2], [380, 3, 1]], pops: 0.25 },
  "defender-classic": { f: [96, 96], fm: [[420, 4, 1.4]] },
  "hitch":            { f: [68, 80], ring: 0.045, rasp: 0.45, lope: 0.45, off: 0.22, fm: [[88, 6, 1.2], [340, 3, 1]], pops: 0.3, vol: 1.05 },      // a tired big-block: lower and lumpier than the K5
  "toyota-older":     { f: [108, 108], rasp: 0.14, vol: 0.9 },
  "humvee":           { f: [70, 80], ring: 0.036, off: 0.1, vol: 1.05 },
  "jeep-wrangler-jl": { f: [78, 92], ring: 0.036, rasp: 0.36, off: 0.2, fm: [[100, 6, 1.1], [450, 4, 1.2]], pops: 0.6, vol: 1.1, lim: "soft" },    // the HEMI: deep, hard-edged
  "ford-bronco":      { f: [104, 112], rasp: 0.3, fm: [[260, 4, 1], [900, 2, 1.5]], pops: 0.35, lim: "soft", tw: 0.8 },
  // the Ranger Raptor shares the Bronco Raptor's 3.0 twin-turbo V6; the F-150 Raptor R has the Predator V8 in a truck's
  // longer exhaust, so a little lower and softer than the GT500 swap voice
  "ford-ranger-raptor": { f: [104, 112], rasp: 0.3, fm: [[260, 4, 1], [900, 2, 1.5]], pops: 0.4, lim: "soft", tw: 0.8 },
  "ford-f150-raptor-r": { f: [78, 92], rasp: 0.36, off: 0.18, fm: [[100, 5, 1.1], [430, 4, 1.2]], pops: 0.5, vol: 1.12, lim: "soft", open: 1.15 },
  "toyota-trd-pro":   { f: [124, 124], rasp: 0.2, tw: 0.8, vol: 0.85 },
  "lexus-gx":         { rasp: 0.15, tw: 0.6, vol: 0.85 },
  "suzuki-jimny":     { f: [140, 140], bright: 0.9, fm: [[600, 3, 1.5]], vol: 0.8 },                                                              // a small four working hard: a buzz
  "mercedes-g-class": { f: [76, 90], off: 0.22, fm: [[105, 5, 1.1], [520, 3, 1.2]], pops: 0.8, tw: 0.5, vol: 1.1, lim: "soft" },                  // side pipes
  "defender-new":     { f: [84, 98], rasp: 0.26, pops: 0.4, tw: 0.6 },
  "ineos-grenadier":  { f: [118, 118], rasp: 0.14, tw: 0.7, vol: 0.9 },
  "tumbler":          { f: [70, 82], ring: 0.042, rasp: 0.5, lope: 0.3, off: 0.22, pops: 0.7, vol: 1.2, lim: "hard" },
  "aston-db5":        { f: [122, 122], bright: 0.85, rasp: 0.2, howl: [650, 0.35], fm: [[360, 4, 1.2], [900, 3, 1.5]] },                          // triple carburettors: a creamy howl
  "unimog":           { f: [84, 84], ring: 0.024, fm: [[300, 4, 1.2]], tw: 1.2 },
  "dune-buggy":       { f: [88, 104], ring: 0.026, rasp: 0.6, bright: 0.75, edge: 0.9, lope: 0.3, off: 0.2, fm: [[130, 5, 1], [700, 4, 1.2]], pops: 0.7, vol: 1.2, lim: "hard", open: 1.3 },   // open headers
  "audi-quattro-s1":  { f: [132, 132], ring: 0.02, rasp: 0.32, bright: 0.85, edge: 1, run: [0, 0.16, 0.3, 0.12, 0.05], amps: [1, 0.8, 1.1, 0.85, 0.95], fm: [[520, 6, 1.6], [1500, 5, 1.8]],
                        howl: [1300, 0.3], tw: 1.4, bov: "chirp", als: 0.9, whine: 0.5, lim: "hard", shift: 0.06, pops: 0.8, vol: 1.2, open: 1.5 },   // the five's warble, the wastegate's chirp, bangs off the throttle
  "lancia-delta-s4":  { f: [150, 150], ring: 0.016, rasp: 0.4, bright: 1, edge: 1.1, fm: [[700, 6, 1.5], [2100, 4, 1.6]], tw: 1.1, bov: "flutter", als: 0.45, whine: 0.6, lim: "hard", shift: 0.06,
                        pops: 0.7, vol: 1.15, open: 1.5, blowFade: true },                                                                      // blower whine low down, handing over to the turbo
  "red-bull-rb1":     { howl: [2400, 0.6], whine: 0.35, lim: "hard", shift: 0.035, pops: 0.3, vol: 1.25, open: 3 },
  "porsche-gt3-rs":   { howl: [1150, 0.55], whine: 0.15, lim: "hard", shift: 0.07, pops: 0.35, vol: 1.1, open: 1.6 },
  "corvette-zr1x":    { rasp: 0.34, howl: [1000, 0.25], tw: 0.9, shift: 0.07, pops: 0.5, vol: 1.15, lim: "hard", open: 1.5 },
  "delorean":         { int: [90, 150], f: [100, 112], rasp: 0.25, bright: 0.5, vol: 0.9 },                                                      // the PRV fires unevenly: a lumpy, wheezy six
  "grave-digger":     { f: [80, 96], ring: 0.03, rasp: 0.7, bright: 0.8, edge: 0.9, lope: 0.45, off: 0.2, fm: [[120, 6, 1], [800, 5, 1.2]], pops: 0.9, vol: 1.35, lim: "hard", open: 1.4 },   // methanol and zoomies: a crackle
  "batpod":           { bright: 1, edge: 1, fm: [[800, 4, 1.5]], lim: "hard", shift: 0.06 },
  // engines that only come as swaps (SWAPS in rigs.js)
  "cummins":          { f: [88, 88], ring: 0.028, fm: [[260, 5, 1.2]], tw: 1.5, vol: 1.05 },
  "amg-63":           { f: [80, 95], ring: 0.036, rasp: 0.4, off: 0.2, fm: [[110, 6, 1.1], [480, 4, 1.2]], pops: 0.7, vol: 1.15, lim: "soft", open: 1.2 },   // big, natural, a hard bark
  // a stock car V8 on open side pipes: a hard-edged roar with a cam lope at idle; and the Supra as built, the 2JZ with
  // its two small turbos: the same straight-six note as the built swap, quieter, less whistle, no anti-lag
  "cherry-bomb":      { f: [92, 108], ring: 0.028, rasp: 0.6, bright: 0.8, edge: 0.9, lope: 0.4, off: 0.2, fm: [[125, 5, 1], [640, 4, 1.2]], pops: 0.7, vol: 1.2, lim: "soft", open: 1.35 },
  "toyota-supra-mk4": { f: [120, 120], rasp: 0.25, bright: 0.8, edge: 0.9, fm: [[400, 4, 1.3], [1050, 3, 1.5]], howl: [900, 0.2], tw: 1, pops: 0.35, lim: "soft", open: 1.1 },
  "predator":         { f: [84, 98], rasp: 0.4, off: 0.18, fm: [[105, 5, 1.1], [460, 4, 1.2]], pops: 0.6, vol: 1.15, lim: "soft", open: 1.2 },
  "2jz":              { f: [120, 120], rasp: 0.3, bright: 0.85, edge: 1, fm: [[420, 4, 1.3], [1100, 4, 1.6]], howl: [900, 0.3], tw: 1.6, bov: "flutter", als: 0.3, pops: 0.7, lim: "hard", open: 1.5, vol: 1.15 },   // a big single turbo: whistle, flutter, a hard six
  // electric: [the motor note at rest (Hz), how fast it climbs with road speed (Hz per m/s), the gear-mesh note above
  // it as a musical interval (2 an octave, 3 an octave and a fifth), level, the low-speed hum's root (Hz)]. See the EV
  // notes at EngineVoice below.
  "rivian-r1t":       { ev: [84, 19, 2, 0.9, 196] },
  "gmc-hummer-ev":    { ev: [62, 15, 2, 1, 147] },
  "cybertruck":       { ev: [78, 20, 3, 0.95, 174.6] },
  "tesla-roadster":   { ev: [96, 23, 3, 1.15, 220] }
};
const DEF = { edge: 0.8, off: 0, lope: 0, open: 1, vol: 1, shift: 0.12, tw: 1, whine: 0, als: 0 };
function profile(e) {
  const key = e.voice || String(e.id || "").split("+")[0];      // a swapped engine brings its own voice; otherwise the rig's
  const P = Object.assign({}, DEF, LAY[e.lay] || LAY.i4, TUNE[key]);
  if (P.pops == null) P.pops = e.pops ? 0.6 : 0;
  // Upgrade stages (TUNES in rigs.js), each heard: 1 a freer intake and exhaust (a little louder, more open at revs);
  // 2 headers and straight pipes (raspier, louder, pops on the overrun); 3 a big cam (a lumpy idle, a harder edge).
  const tn = e.tune || 0;
  if (tn) {
    P.open = Math.min(1.6, P.open + [0, 0.08, 0.15, 0.2][tn]); P.vol = P.vol * [1, 1.06, 1.1, 1.14][tn]; P.gain = [1, 1.07, 1.13, 1.18][tn];      // gain: after the drive stage, so it is really louder (+0.6 to +1.4 dB)
    if (tn >= 2) { P.rasp = (P.rasp || 0.3) + (tn >= 3 ? 0.15 : 0.1); P.pops = Math.max(P.pops, tn >= 3 ? 0.7 : 0.55); }
    if (tn >= 3) { P.lope = Math.max(P.lope, 0.45); P.edge = Math.min(1, P.edge + 0.08); }
  }
  // Another induction than the engine was built with (INDUCTIONS in rigs.js). The whistle, the blow-off and the blower's
  // whine come from e.air and e.blower, which engineOf has already set. Here: a turbo sits in the exhaust and takes the
  // edge off it, so a turbo added makes the pipe a little quieter and smoother, and a turbo taken off opens it up; a
  // blower smooths a lumpy idle a little.
  if (e.ind && e.ind !== e.ind0) {
    const was = e.ind0 === "turbo" || e.ind0 === "twin", now = e.ind === "turbo" || e.ind === "twin";
    if (now && !was) { P.open = Math.max(0.8, P.open - 0.12); P.rasp = Math.max(0.1, (P.rasp || 0.3) - 0.06); P.bov = P.bov || (e.ind === "twin" ? "flutter" : "sigh"); }
    if (was && !now) { P.open = Math.min(1.6, P.open + 0.15); P.tw = 0; P.als = 0; P.bov = null; }
    if (e.ind === "sc") P.lope = P.lope * 0.7;
    P.gain = (P.gain || 1) * (e.ind === "na" ? 1 : 1.04);
  }
  if (e.swap === "cummins") { P.pops = P.als = P.lope = 0; }
  // the second pipe against the first: a minor third on a cross-plane V8, a hair sharp on everything else
  P.f = [P.f[0], P.f[0] * (e.lay === "v8" ? 1.2 : P.bank.indexOf(1) >= 0 ? 1.012 : 1)];
  return P;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// Where in the cycle (0..1) each cylinder's pulse reaches the pipe's end.
function firing(P) {
  const n = P.bank.length, at = []; let a = 0, tot = 0;
  if (P.int) for (let k = 0; k < n; k++) tot += P.int[k % P.int.length];
  for (let k = 0; k < n; k++) { at.push((P.int ? a / tot : k / n) + ((P.bank[k] ? P.off : 0) + (P.run ? P.run[k] : 0)) / n); if (P.int) a += P.int[k % P.int.length]; }
  return at;
}
// The revs the loops are baked at: idle to redline in even musical steps, close enough that no loop is stretched far.
function points(e) {
  const lo = e.idle * 0.92, hi = e.red * 0.9, n = Math.max(3, Math.min(5, Math.ceil(Math.log(hi / lo) / Math.log(1.6)) + 1)), out = [];
  for (let i = 0; i < n; i++) out.push(lo * Math.pow(hi / lo, i / (n - 1)));
  return out;
}

// A loop of whole engine cycles at `rpm`. pos 0..1: where in the rev range this loop sits.
function bake(ctx, e, P, rpm, pos, rr) {
  const sr = ctx.sampleRate, bank = P.bank, n = bank.length, at = firing(P);
  const cyc = 120 / rpm, cycles = Math.max(4, Math.ceil(0.42 / cyc)), len = Math.round(cyc * cycles * sr), two = bank.indexOf(1) >= 0, buf = ctx.createBuffer(two ? 2 : 1, len, sr), d = buf.getChannelData(0), d2 = two ? buf.getChannelData(1) : null, R = rnd(n * 7919 + Math.round(rpm));
  const turbo = e.air !== "na", diesel = e.fuel === "diesel", carb = e.fuel === "carb";
  // as the revs rise the pipe's note climbs and it rings shorter; the puff gets harder and takes over from the ring
  const ring = P.ring * Math.pow(rr, -0.7) * (turbo ? 0.85 : 1) * (diesel ? 0.8 : 1), rasp = P.rasp * (0.8 + 0.45 * pos) * (turbo ? 0.6 : 1) * (carb ? 1.3 : 1);
  const bright = P.bright * (0.4 + 0.35 * pos) * (turbo ? 0.65 : 1), puff = P.edge * (0.3 + 1.3 * pos) * (turbo ? 0.8 : 1), tau = cyc / n * 0.14, ringK = 1 - 0.85 * pos, up = Math.min(0.0007, tau * 0.2), bal = P.bal == null ? 0.92 : P.bal;
  const tail = Math.min(len, Math.round(Math.max(ring * 7, tau * 8) * sr)), ntail = Math.min(tail, Math.round(ring * 3 * sr) + 8);
  const tone = [0, 1].map(b => {
    const a = new Float32Array(tail), f1 = P.f[b] * Math.pow(rr, 0.35) * (diesel ? 0.86 : 1);      // a quarter-wave pipe: the note, then 3 and 5 times it
    for (let i = 0; i < tail; i++) {
      const t = i / sr, rise = 1 - Math.exp(-t / up);
      let v = (Math.sin(6.2832 * f1 * t) * Math.exp(-t / ring) + (Math.sin(18.85 * f1 * t) * Math.exp(-t / (ring * 0.5)) + Math.sin(31.416 * f1 * t) * Math.exp(-t / (ring * 0.3)) * 0.45) * bright) * ringK + Math.exp(-t / tau) * puff;
      // diesel knock: the hard crack of the fuel lighting off, loudest at idle
      if (diesel) v += Math.sin(6.2832 * (1900 + b * 500) * t) * Math.exp(-t / 0.0022) * (0.8 - 0.45 * pos);
      a[i] = v * rise;
    }
    return a;
  });
  const nenv = new Float32Array(ntail); for (let i = 0; i < ntail; i++) { const t = i / sr; nenv[i] = Math.exp(-t / (ring * 0.5)) * (1 - Math.exp(-t / up)) * rasp; }
  const lope = P.lope * Math.pow(1 - pos, 3), weak = bank.map(() => R()), nk = 0.3 + 0.25 * pos;
  for (let c = 0; c < cycles; c++) for (let k = 0; k < n; k++) {
    // cylinders never fire alike; a carburettor feeds them unevenly and now and then one fires weak at low revs
    let amp = 1 + (R() - 0.5) * (carb ? 0.5 : diesel ? 0.3 : 0.16); if (carb && pos < 0.3 && R() < 0.07) amp *= 0.35;
    if (lope) { amp *= 1 - lope * weak[k]; if (R() < lope * 0.12) amp *= 0.3; }
    const b = bank[k]; amp *= (P.amps ? P.amps[k] : 1) * (b ? bal : 1);
    const start = Math.round((c + at[k] + (R() - 0.5) * (carb ? 0.05 : 0.015) / n) * cyc * sr), tn = tone[b];
    // each bank mostly out of its own side
    const aL = two ? amp * (b ? 0.55 : 1) : amp, aR = two ? amp * (b ? 1 : 0.55) : 0;
    let j = ((start % len) + len) % len;
    if (two) for (let i = 0; i < tail; i++) { d[j] += tn[i] * aL; d2[j] += tn[i] * aR; if (++j === len) j = 0; }
    else for (let i = 0; i < tail; i++) { d[j] += tn[i] * aL; if (++j === len) j = 0; }
    j = ((start % len) + len) % len; let lpn = 0;
    for (let i = 0; i < ntail; i++) { lpn += ((R() * 2 - 1) - lpn) * nk; const q = lpn * nenv[i]; d[j] += q * aL; if (two) d2[j] += q * aR; if (++j === len) j = 0; }
  }
  // the puffs are all one way: take the standing pressure out, then bring the loop to a set level
  let pk = 0; const chans = two ? [d, d2] : [d];
  for (const ch of chans) { let mean = 0; for (let i = 0; i < len; i++) mean += ch[i]; mean /= len; for (let i = 0; i < len; i++) { ch[i] -= mean; pk = Math.max(pk, Math.abs(ch[i])); } }
  const k = 0.9 / (pk || 1); for (const ch of chans) for (let i = 0; i < len; i++) ch[i] *= k;
  return buf;
}

const BEAT = 19.3;      // the helicopter: blades over the cabin a second
const LINK_M = 0.194, LINK_V = 5;      // the tank's track: metres a link, and the speed (m/s) its loop is made at

export class EngineVoice {
  constructor(ctx, out, noise, e) {
    this.c = ctx; this.e = e; this.noise = noise; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(out); this.nodes = [];
    this.boost = 0; this.lastLoad = 0; this.lastT = ctx.currentTime; this.popT = 0; this.bovT = 0; this.shiftT = 0; this.shiftCut = 1; this.blipT = 0; this.alsT = 0; this.limT = 0; this.gear = null;
    const P = this.P = profile(e), keep = n => { this.nodes.push(n); return n; };
    if (e.lay === "ev") {
      // Electric. What an electric car sounds like, outside and in: mostly tyres and wind (audio.js has those). The
      // drive unit adds a soft rush of gears and bearings that grows with speed, and a whine that is only clearly
      // there when the motor is working hard, pulling or regenerating; cruising, it all but goes. The whine is the
      // motor's magnetic order and the reduction gear's mesh an octave or so above it: a few hundred hertz at town
      // speeds, around a kilohertz on the motorway. Below about 20 mph the car plays a quiet hum for people on foot.
      // (The first version had this wrong in four ways, and was tiring: pure tones with nothing under them; pitched two
      // to three times too high, up where the ear is sharpest, with a third note at 6 kHz and an inverter tone above
      // that; two motors detuned so they beat; and nearly as loud at a cruise as flat out.)
      // So: the whine is two soft notes an exact interval apart through a low-pass, never beating; its level follows the
      // work the motor is doing and is eased down as the pitch climbs into the ear's sharp range; a low hum sits an
      // octave under it; filtered noise is the drive unit's rush; and the walking-pace hum is a root and its fifth.
      this.electric = electricVoice(this);
      const fallback = this.electric?.fallback || this.out;
      this.evlp = ctx.createBiquadFilter(); this.evlp.type = "lowpass"; this.evlp.frequency.value = 1400; this.evlp.Q.value = 0.5; this.evlp.connect(fallback);
      this.m = [0, 1, 2].map(() => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = "sine"; g.gain.value = 0; o.connect(g); g.connect(this.evlp); o.start(); return [o, g]; });
      const nz = (type, f, q) => { const sr = keep(ctx.createBufferSource()), fl = ctx.createBiquadFilter(), g = ctx.createGain(); sr.buffer = noise; sr.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; sr.connect(fl); fl.connect(g); g.connect(fallback); sr.start(0, Math.random()); return [fl, g]; };
      this.evr = nz("lowpass", 300, 0.6); this.evh = nz("bandpass", 2600, 0.8);
      this.avas = [1, 1.5].map(k => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = "sine"; o.frequency.value = (P.ev ? P.ev[4] : 196) * k; g.gain.value = 0; o.connect(g); g.connect(fallback); o.start(); return [o, g]; });
      if (this.electric) this.electric.old = this.nodes.splice(0);
      this.evA = 0;
      return;
    }
    if (e.lay === "turbine") {
      // The tank's gas turbine: no firing beat at all. A whistle from the compressor that climbs as it spools, a softer one from the
      // power turbine under it, and the rush of the exhaust over the back deck. Under those the tracks (a walker has the same turbine and none; its footfalls are js/audio.js step): links slapping down one after
      // another, a loop of eight of them played faster the faster it goes.
      const nz = (type, f, q) => { const sr = keep(ctx.createBufferSource()), fl = ctx.createBiquadFilter(), g = ctx.createGain(); sr.buffer = noise; sr.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; sr.connect(fl); fl.connect(g); g.connect(this.out); sr.start(0, Math.random()); return [fl, g]; };
      this.tw = [1, 1.502, 0.5].map(k => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = k < 1 ? "triangle" : "sine"; g.gain.value = 0; o.connect(g); g.connect(this.out); o.start(); return [o, g, k]; });
      this.tr = nz("lowpass", 500, 0.7); this.th = nz("bandpass", 2400, 0.6);
      const sr = ctx.sampleRate, one = Math.round(sr * LINK_M / LINK_V), b = ctx.createBuffer(1, one * 8, sr), d = b.getChannelData(0), Q = rnd(77);
      for (let k = 0; k < 8; k++) { const amp = 0.55 + Q() * 0.45, f1 = 190 + Q() * 90, f2 = 1150 + Q() * 700, at = Math.round(one * (k + Q() * 0.16)); for (let i = 0; i < sr * 0.11; i++) { const t = i / sr; d[(at + i) % d.length] += amp * (Math.sin(6.2832 * f1 * t) * Math.exp(-t * 55) * 0.7 + Math.sin(6.2832 * f2 * t) * Math.exp(-t * 90) * 0.28 + (Q() * 2 - 1) * Math.exp(-t * 130) * 0.5); } }
      const s = keep(ctx.createBufferSource()), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; lp.type = "lowpass"; lp.frequency.value = 1500; g.gain.value = 0; s.connect(lp); lp.connect(g); g.connect(this.out); s.start(); this.tl = [s, g, lp]; this.spool = 0;
      if (e.rotor) {      // a helicopter: four blades pass over the cabin 19 times a second, each a soft blow of low air with a slap at its front, and a tail rotor buzzes behind them
        const L = Math.round(sr * 4 / BEAT), a = ctx.createBuffer(1, L, sr), q = a.getChannelData(0), N = rnd(31); let lo = 0;
        for (let k = 0; k < 4; k++) { const amp = 0.88 + N() * 0.12, at = Math.round(L * k / 4); for (let i = 0; i < L / 4; i++) { const t = i / sr, w = N() * 2 - 1; lo += (w - lo) * 0.09; q[(at + i) % L] += amp * (Math.sin(6.2832 * 74 * t * (1 - t * 3)) * Math.exp(-t * 60) * 0.75 + lo * Math.exp(-t * 42) * 1.5 + w * Math.exp(-t * 210) * 0.16); } }
        const b = keep(ctx.createBufferSource()), f = ctx.createBiquadFilter(), v = ctx.createGain(); b.buffer = a; b.loop = true; f.type = "lowpass"; f.frequency.value = 900; v.gain.value = 0; b.connect(f); f.connect(v); v.connect(this.out); b.start(); this.chop = [b, v, f];
        const o = keep(ctx.createOscillator()), u = ctx.createGain(); o.type = "triangle"; u.gain.value = 0; o.connect(u); u.connect(this.out); o.start(); this.tail = [o, u];
      }
      return;
    }
    // everything that comes down the exhaust goes through `cut`: the limiter and a gear change silence it together
    this.cut = ctx.createGain(); if (is392(e)) {
      this.original = ctx.createGain(); this.cut.connect(this.original); this.original.connect(this.out);
      this.created = ctx.currentTime; this.hemi = new Wrangler392(this);
    } else if (isRaptorV6(String(e.id).split("+")[0]) && !e.swap && e.lay === "v6") {
      this.original = ctx.createGain(); this.cut.connect(this.original); this.original.connect(this.out);
      this.created = ctx.currentTime; this.raptor = new RaptorV6(this);
    } else if (sportsBank(e)) {
      this.original = ctx.createGain(); this.cut.connect(this.original); this.original.connect(this.out);
      const spec = sportsBank(e);
      this.sports = spec.torque ? new TorqueVoice(this, spec) : spec.predator ? new Predator(this, spec) : spec.race ? new CompetitionVoice(this, spec) : new SportsSix(this, spec);
    } else this.cut.connect(this.out);
    this.pts = points(e); this.n = P.bank.length;
    this.loops = (this.sports?.spec.predator || this.sports?.spec.torque) && this.sports.spec.clips ? [] : this.pts.map((rpm, i) => { const s = keep(ctx.createBufferSource()), g = ctx.createGain(); s.buffer = bake(ctx, e, P, rpm, i / (this.pts.length - 1), rpm / this.pts[0]); s.loop = true; g.gain.value = 0; s.connect(g); s.start(0, Math.random() * s.buffer.duration); return [s, g]; });
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.Q.value = 0.8; for (const l of this.loops) l[1].connect(this.lp);
    // a little drive: loud engines square off, which is where the bark under load comes from
    this.sh2 = ctx.createWaveShaper(); const cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } this.sh2.curve = cv;
    this.lp.connect(this.sh2); let last = this.sh2;
    // the engine's own body: resonances that stay put while the revs move through them
    for (const [f, db, q] of P.fm || []) { const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = f; pk.gain.value = db; pk.Q.value = q; last.connect(pk); last = pk; }
    // the top taken down and the bottom lifted (see the notes at the head of this file); open pipes keep more of the top
    const hs = ctx.createBiquadFilter(); hs.type = "highshelf"; hs.frequency.value = 3200; hs.gain.value = -7 + Math.min(4, (P.open - 1) * 2.5); last.connect(hs);
    const ls = ctx.createBiquadFilter(); ls.type = "lowshelf"; ls.frequency.value = 160; ls.gain.value = 2.5; hs.connect(ls);
    const trim = this.trim = ctx.createGain(); trim.gain.value = 0.78; ls.connect(trim);
    // headroom: the loudest peaks (a big V8 with every upgrade) are rounded off just under full scale instead of
    // clipping. Anything under three quarters of full scale passes untouched.
    { const pre = ctx.createGain(), sh = ctx.createWaveShaper(), post = ctx.createGain(), cv = new Float32Array(1025); pre.gain.value = 0.5; post.gain.value = 2;
      for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.76 ? a : 0.76 + 0.12 * Math.tanh((a - 0.76) / 0.12)); }
      sh.curve = cv; trim.connect(pre); pre.connect(sh); sh.connect(post); post.connect(this.cut); }
    const nz = (type, f, q, to) => { const s = keep(ctx.createBufferSource()), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(to || this.out); s.start(0, Math.random()); return [fl, g]; };
    const osc = (type, to) => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = type; g.gain.value = 0; o.connect(g); g.connect(to); o.start(); return [o, g]; };
    [this.inf, this.ing] = nz("bandpass", 420, 0.9, this.cut);                       // air going in
    // induction howl: the firing note itself, heard through the airbox, when the throttles are wide open
    if (P.howl) { this.hwf = ctx.createBiquadFilter(); this.hwf.type = "bandpass"; this.hwf.frequency.value = P.howl[0]; this.hwf.Q.value = 1.6; this.hwf.connect(this.cut); this.hw = [osc("sawtooth", this.hwf), osc("sawtooth", this.hwf)]; }
    // straight-cut gears: a whine that follows the road speed, a note and the fifth above it
    if (P.whine) this.gw = [osc("triangle", this.out), osc("triangle", this.out)];
    // A belt-driven blower: the rotors' whine (a note and the one above it, a hair apart so it beats) and the rush of air through them.
    if (e.blower && !(this.sports?.spec.predator && this.sports.spec.clips)) { const dest = this.sports?.spec.predator ? this.original : this.out; this.scf = ctx.createBiquadFilter(); this.scf.type = "bandpass"; this.scf.Q.value = 1.4; this.scf.connect(dest); this.sc = [[1, "sawtooth"], [1.006, "sawtooth"], [2, "sine"]].map(([k, type]) => osc(type, this.scf).concat(k)); [this.sf, this.sg] = nz("bandpass", 3000, 1.8, dest); }
    if (e.jet) { [this.jf, this.jg] = nz("lowpass", 420, 0.9); [this.jf2, this.jg2] = nz("bandpass", 2300, 0.5); }      // the jet: a low roar and the tearing hiss over it
    if (e.air !== "na") { this.wh = (e.air === "twin" ? [1, 1.004] : [1]).map(k => osc("sine", this.out).concat(k)); [this.hf, this.hg] = nz("bandpass", 5200, 2.5); }
  }
  // rpm 0..1 of the rev range, load 0..1, sp road speed m/s, gear the gear number and kind the gearbox (gearbox.js), for the change
  update(rpm, load, sp, dead, paused, gear, kind, shiftLen, pedal = 0, boost, veh, brake = 0) {
    const c = this.c, t = c.currentTime, e = this.e, P = this.P, dt = Math.min(0.1, Math.max(0.001, t - this.lastT)); this.lastT = t;
    this.out.gain.setTargetAtTime(dead || paused ? 0 : 1, t, 0.05);
    if (e.lay === "ev") {
      if (this.electric?.drive) return this.electric.drive.update(t, dt, rpm, load, sp, dead || paused, pedal, veh, brake);
      const [f0, fk, mesh, lv] = P.ev || [80, 20, 2, 1], f = f0 + sp * fk, on = dead ? 0 : 1, roll = Math.min(1, sp / 3);
      // how hard the motor is working: the pedal, or regeneration when the foot comes off at speed. It builds and fades
      // over a moment, so nothing starts or stops with a click.
      const work = Math.max(load, load < 0.05 ? 0.3 * Math.min(1, sp / 14) : 0); this.evA += (work - this.evA) * Math.min(1, dt / (work > this.evA ? 0.12 : 0.35));
      const w = this.evA, ear = 1 / Math.sqrt(1 + Math.pow(f / 700, 2)), a = on * lv * (0.004 * roll + 0.075 * Math.pow(w, 1.4)) * ear;
      const set = (i, fq, g) => { this.m[i][0].frequency.setTargetAtTime(fq, t, 0.06); this.m[i][1].gain.setTargetAtTime(g, t, 0.08); };
      set(0, f, a); set(1, f * mesh, a * 0.22); set(2, f * 0.5, a * 0.5 * w);
      this.evlp.frequency.setTargetAtTime(1100 + w * 1300, t, 0.1);
      // the drive unit's rush: low and soft, up with speed, a little more when it is working
      this.evr[0].frequency.setTargetAtTime(220 + sp * 14, t, 0.1); this.evr[1].gain.setTargetAtTime(on * lv * Math.min(1, sp / 30) * (0.012 + 0.02 * w), t, 0.1);
      this.evh[0].frequency.setTargetAtTime(1800 + sp * 30, t, 0.1); this.evh[1].gain.setTargetAtTime(on * lv * Math.min(1, sp / 40) * 0.004 * (0.4 + w), t, 0.1);
      // the hum for people on foot: there from a standstill, gone by about 20 mph
      const hum = on * 0.012 * Math.max(0, 1 - sp / 9) * (0.6 + 0.4 * roll);
      this.avas[0][1].gain.setTargetAtTime(hum, t, 0.15); this.avas[1][1].gain.setTargetAtTime(hum * 0.45, t, 0.15);
      this.avas[0][0].frequency.setTargetAtTime(P.ev ? P.ev[4] * (1 + sp * 0.012) : 196, t, 0.1); this.avas[1][0].frequency.setTargetAtTime((P.ev ? P.ev[4] : 196) * 1.5 * (1 + sp * 0.012), t, 0.1);
      return;
    }
    if (e.lay === "turbine") {
      this.spool += (Math.max(rpm, load * 0.55) - this.spool) * Math.min(1, dt / 0.7); const s = this.spool, on = dead ? 0 : 1, f = 620 + s * 1150;
      this.tw.forEach(([o, g, k], i) => { o.frequency.setTargetAtTime(f * k, t, 0.08); g.gain.setTargetAtTime(on * [0.016 + s * 0.016, 0.004 + s * 0.007, 0.022 + load * 0.03][i], t, 0.1); });
      this.tr[0].frequency.setTargetAtTime(330 + s * 500 + load * 260, t, 0.1); this.tr[1].gain.setTargetAtTime(on * (0.1 + s * 0.16 + load * 0.2), t, 0.1); this.th[0].frequency.setTargetAtTime(1700 + s * 1500, t, 0.1); this.th[1].gain.setTargetAtTime(on * (0.012 + s * 0.026 + load * 0.02), t, 0.1);
      this.tl[0].playbackRate.setTargetAtTime(Math.max(0.12, sp / LINK_V), t, 0.05); this.tl[1].gain.setTargetAtTime(e.legs || e.rotor ? 0 : Math.min(1, sp / 1.2) * (0.13 + Math.min(1, sp / 12) * 0.12), t, 0.06); this.tl[2].frequency.setTargetAtTime(900 + sp * 110, t, 0.1);
      if (this.chop) { const [b, v, f] = this.chop, k = dead ? Math.max(0, rpm) : Math.max(0.35, rpm); b.playbackRate.setTargetAtTime(Math.max(0.2, Math.min(1.1, k * 1.08)), t, 0.15); v.gain.setTargetAtTime((0.1 + 0.34 * load + Math.min(1, sp / 60) * 0.1) * Math.min(1, k * 1.3), t, 0.12); f.frequency.setTargetAtTime(500 + 900 * load + sp * 9, t, 0.15); this.tail[0].frequency.setTargetAtTime(92 * k + 4, t, 0.15); this.tail[1].gain.setTargetAtTime(on * 0.018 * k, t, 0.15); }
      return;
    }
    if (P.gain > 1) this.trim.gain.setTargetAtTime(0.78 * (1 + (P.gain - 1) * Math.min(1, rpm * 2 + load)), t, 0.08);      // an upgraded engine is louder when it is working, not at idle
    const quiet = dead || paused, real = e.idle + rpm * (e.red - e.idle), turbo = e.air !== "na", diesel = e.fuel === "diesel", carb = e.fuel === "carb", pts = this.pts, L = this.loops;
    // which two loops this speed sits between, and how far from one to the other
    let i = 0; while (i < pts.length - 2 && real > pts[i + 1]) i++;
    const x = Math.max(0, Math.min(1, Math.log(real / pts[i]) / Math.log(pts[i + 1] / pts[i]))), calm = lv => (0.11 + lv * 0.6 + rpm * 0.14) * P.vol * (0.5 + 0.5 * Math.min(1, rpm * 3 + lv * 2)), vol = calm(load);      // at idle an engine should sit back
    for (let k = 0; k < L.length; k++) {
      L[k][0].playbackRate.setTargetAtTime(real / pts[k], t, 0.03);
      L[k][1].gain.setTargetAtTime(k === i ? vol * Math.cos(x * 1.5708) : k === i + 1 ? vol * Math.sin(x * 1.5708) : 0, t, 0.05);
    }
    // A gear going in. Up, under power: the drive is cut for as long as that kind of box takes. Down, off the
    // throttle: a box with a clutch blips the engine to meet the lower gear.
    const race = kind === "seq" || (!kind && P.shift < 0.1), quick = race || kind === "dct";
    const detailed = this.sports?.spec.race && this.sports.bus;
    if (gear != null && this.gear != null && gear !== this.gear && !quiet) {
      if (gear > this.gear && (load > 0.25 || detailed && gear > 1 && pedal > .4)) {
        const len = this.sports && shiftLen || (kind === "seq" ? 0.05 : kind === "dct" ? 0.09 : kind === "manual" ? 0.28 : kind === "auto" ? 0.24 : P.shift);
        this.shiftT = t + len; this.shiftCut = kind === "seq" ? 0.04 : kind === "dct" ? 0.3 : kind === "manual" ? 0.14 : kind === "auto" ? 0.62 : race ? 0.04 : 0.5;
        if (this.sports?.bus && kind === "dct") this.shiftCut = .12;
        else if (!detailed && race && load > 0.5) this.pop(0.5 + Math.random() * 0.5, true, len);                          // the spark comes back with a crack
        else if (kind === "dct" && load > 0.5) this.pop(0.5 + Math.random() * 0.3, false, len);            // a twin-clutch's soft thump of unburnt fuel
        else if (kind === "manual") this.thunk(0.5, len);                                                  // the lever going home
      } else if (gear < this.gear && load < 0.3) {
        if (kind !== "auto") this.blipT = t + (this.sports && shiftLen || (quick ? 0.12 : 0.2));
        if (!this.hemi?.bus && !this.raptor?.bus && !this.sports?.bus && P.pops > 0.25 && rpm > 0.3 && Math.random() < P.pops) this.pop(0.3 + Math.random() * 0.4, race, quick ? 0.14 : 0.24);
        if (kind === "manual") this.thunk(0.35, this.sports && shiftLen || 0.2);
      }
    }
    if (gear != null) this.gear = gear;
    const blip = t < this.blipT; if (blip) load = Math.max(load, 0.55);      // from here on the blip is throttle like any other
    const vol2 = blip ? calm(load) : vol;
    if (blip) for (let k = 0; k < L.length; k++) L[k][1].gain.setTargetAtTime(k === i ? vol2 * Math.cos(x * 1.5708) : k === i + 1 ? vol2 * Math.sin(x * 1.5708) : 0, t, 0.025);
    this.lp.frequency.setTargetAtTime(Math.min(18000, (diesel ? 520 : 380) + (rpm * 2600 + load * (turbo ? 1700 : 3200)) * P.open), t, 0.05);
    this.inf.frequency.setTargetAtTime(300 + rpm * 1100, t, 0.06); this.ing.gain.setTargetAtTime(load * load * (carb ? 0.2 : 0.07) * (0.4 + rpm), t, 0.06);
    // the limiter: held flat out against the redline the spark is cut and let back, over and over. Only a race engine
    // is allowed to hammer; a road engine just flutters, because a hard stutter is the most tiring sound a car makes.
    if (rpm > 0.985 && load > 0.5 && P.lim) this.limT += dt; else this.limT = 0;
    let cut = 1;
    if (t < this.shiftT) cut = this.shiftCut;
    else if (this.limT > 0.18) cut = (t * (P.lim === "hard" ? 15 : 9)) % 1 < 0.5 ? (P.lim === "hard" ? 0.3 : 0.75) : 1;
    this.cut.gain.setTargetAtTime(cut, t, quick || this.limT > 0.18 ? 0.006 : 0.03);
    if (this.hw) {
      const ff = real / 120 * this.n, a = P.howl[1] * Math.pow(load, 1.5) * (0.15 + rpm) * 0.1;
      this.hw[0][0].frequency.setTargetAtTime(ff, t, 0.03); this.hw[1][0].frequency.setTargetAtTime(ff * 0.5, t, 0.03);
      this.hw[0][1].gain.setTargetAtTime(a, t, 0.05); this.hw[1][1].gain.setTargetAtTime(a * 0.45, t, 0.05);
      this.hwf.frequency.setTargetAtTime(P.howl[0] * (0.8 + rpm * 0.5), t, 0.08);
    }
    if (this.gw) {
      const f = 240 + sp * 48, a = quiet ? 0 : P.whine * 0.022 * Math.min(1, sp / 6) * (0.35 + load * 0.65);
      this.gw[0][0].frequency.setTargetAtTime(f, t, 0.04); this.gw[1][0].frequency.setTargetAtTime(f * 1.5, t, 0.04); this.gw[0][1].gain.setTargetAtTime(a, t, 0.06); this.gw[1][1].gain.setTargetAtTime(a * 0.5, t, 0.06);
    }
    if (this.sc) {
      // geared to the crank, so the pitch is the revs and nothing else; it is there at idle and screams under load
      const fade = P.blowFade ? 1 - this.boost * 0.7 : 1, f = real * 0.4, a = (0.012 + Math.pow(load, 1.3) * 0.13) * (0.45 + rpm * 0.75) * fade;
      for (const [o, g, k] of this.sc) { o.frequency.setTargetAtTime(f * k, t, 0.03); g.gain.setTargetAtTime(a * (k === 2 ? 0.5 : 0.6), t, 0.05); }
      this.scf.frequency.setTargetAtTime(f * 1.5, t, 0.03); this.sf.frequency.setTargetAtTime(1800 + rpm * 2600, t, 0.05); this.sg.gain.setTargetAtTime(load * (0.3 + rpm) * 0.05 * fade, t, 0.05);
    }
    if (turbo && !(this.sports?.big && this.sports.bus)) {
      // boost builds a moment behind the throttle and falls away fast; the whistle rides it
      const want = load * Math.max(0, Math.min(1, (rpm - 0.12) / 0.3)); this.boost += (want - this.boost) * Math.min(1, dt / (want > this.boost ? (e.air === "twin" ? 0.3 : 0.45) : 0.12));
      const b = this.boost;
      for (const [o, g, k] of this.wh) { o.frequency.setTargetAtTime(Math.min(6200, 1800 + b * 3600 + rpm * 700) * k, t, 0.05); g.gain.setTargetAtTime(Math.pow(b, 1.6) * (diesel ? 0.014 : 0.009) * P.tw, t, 0.05); }
      this.hf.frequency.setTargetAtTime(3000 + b * 2200, t, 0.05); this.hg.gain.setTargetAtTime(b * b * 0.04 * P.tw, t, 0.05);      // mostly the rush of air, with the whistle inside it
      if (this.peak == null || b > this.peak) this.peak = b;
      if (e.swap !== "cummins" && load < 0.12 && this.lastLoad >= 0.12 && this.peak > 0.4 && t > this.bovT && !quiet) {
        this.bovT = t + 0.5; this.blowOff(this.peak, P.bov || (diesel ? "flutter" : "sigh"));
        if (P.als) this.alsT = t + 0.35 + P.als * this.peak * 1.1;       // anti-lag: fuel burning in the manifold to keep the turbo spinning
        this.peak = 0;
      }
      if (load < 0.12) this.peak = Math.max(0, (this.peak || 0) - dt * 2); else this.alsT = 0;
      if (t < this.alsT && rpm > 0.2 && t > this.popT && !quiet) { this.popT = t + 0.035 + Math.random() * 0.07; this.pop(0.5 + Math.random() * 0.5, true, 0); }
    }
    // overrun: unburnt fuel popping in a hot exhaust when the throttle shuts at revs
    if (!this.hemi?.bus && !this.raptor?.bus && !this.sports?.bus && P.pops && load < 0.06 && rpm > 0.42 && t > this.popT && !quiet) { this.popT = t + 0.06 + Math.random() * 0.22; if (Math.random() < P.pops) this.pop(0.4 + Math.random() * 0.6, false, 0); }
    this.sports?.update(t, dt, real, rpm, load, sp, dead, paused, gear, shiftLen || .09, cut, blip, pedal, boost);
    this.raptor?.update(t, dt, real, rpm, load, sp, quiet, gear, shiftLen, cut);
    this.hemi?.update(t, dt, real, rpm, load, sp, quiet, gear, shiftLen, cut);
    this.lastLoad = load;
  }
  // The turbo letting go: a blow-off valve sighs, a wastegate chatters ("stu-tu-tu"), a rally car's chirps and flutters fast.
  blowOff(k, kind) {
    const c = this.c, t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise;
    const flutter = kind === "flutter", chirp = kind === "chirp", step = chirp ? 0.036 : 0.055, beats = chirp ? 5 : 6;
    f.type = "bandpass"; f.Q.value = chirp ? 2.2 : 1.1; f.frequency.setValueAtTime(flutter ? 2400 : chirp ? 6200 : 5200, t); f.frequency.exponentialRampToValueAtTime(flutter ? 900 : chirp ? 2600 : 1700, t + (chirp ? 0.22 : 0.4));
    const a = (this.raptor?.bus ? 0.07 + 0.44 * k : 0.05 + k * 0.1) * (chirp ? 1.3 : 1); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.02);
    if (flutter || chirp) for (let i = 1; i <= beats; i++) { g.gain.exponentialRampToValueAtTime(a * 0.12, t + i * step - 0.02); g.gain.exponentialRampToValueAtTime(a * Math.pow(0.72, i), t + i * step); }
    g.gain.exponentialRampToValueAtTime(0.0005, t + (this.raptor?.bus ? 0.62 : 0.45));
    n.connect(f); f.connect(g); g.connect(this.out); n.start(t, Math.random()); n.stop(t + (this.raptor?.bus ? 0.65 : 0.5));
  }
  // k 0..1 how big; sharp: a crack (anti-lag, a race box) instead of a soft pop; after: seconds from now
  pop(k, sharp, after) {
    const c = this.c, t = c.currentTime + (after || 0), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise;
    f.type = "lowpass"; f.frequency.value = (sharp ? 1400 : 500) + k * (sharp ? 1800 : 900); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setValueAtTime((sharp ? 0.14 : 0.1) + k * (sharp ? 0.2 : 0.16), t); g.gain.exponentialRampToValueAtTime(0.001, t + (sharp ? 0.035 : 0.05) + k * 0.03);
    n.connect(f); f.connect(g); g.connect(this.out); n.start(t, Math.random()); n.stop(t + 0.1);
  }
  // a gear lever going home: a small dull knock from under the floor
  thunk(k, after) {
    const c = this.c, t = c.currentTime + (after || 0), o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.06);
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setValueAtTime(0.05 + k * 0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.1);
  }
  // k 0..1: the jet lit or not
  jet(k) { if (!this.jg) return; const t = this.c.currentTime; this.jg.gain.setTargetAtTime(k * 0.5, t, k ? 0.06 : 0.18); this.jg2.gain.setTargetAtTime(k * 0.16, t, k ? 0.06 : 0.18); this.jf.frequency.setTargetAtTime(k ? 620 : 300, t, 0.2); }
  stop() { this.stopped = true; if (this.electric) this.nodes.push(...this.electric.old); const t = this.c.currentTime; this.sports?.stop?.(t); this.out.gain.setTargetAtTime(0, t, 0.02); for (const n of this.nodes) { try { n.stop(t + 0.15); } catch (e) {} } setTimeout(() => { try { this.out.disconnect(); } catch (e) {} }, 400); }
}
