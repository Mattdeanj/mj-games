// Stock capability (the owner, 2026-12-24): "if something usually doesn't have a front locker, it doesn't have it ...
// if it's just a rear wheel drive car, then that's all it gets ... if it doesn't have a transfer case, it doesn't have
// it. If it doesn't have trail control or crawl control, then that disappears."
// This is how every rig drives unless the player picks "Full off-road kit" in the Garage (the owner, 2026-12-28: "I'd like
// stock capability to be the default"). It is carried with the gear as the id "stock": a list without that id is the full kit,
// so whoever puts a build together asks isStock().
//
//   ranges  the transfer-case positions it has, in the game's terms:
//             ["2H","4H","4L"]  part-time four-wheel drive with a low range (or one with a 2H position)
//             ["4H","4L"]       full-time four-wheel drive with a low range (no rear-drive position)
//             ["4H"]            all-wheel drive, no low range: no transfer-case lever at all
//             ["2H"]            rear-wheel drive only: no lever at all
//   fl, rl  a front / rear locking differential the driver can switch; "auto" for one that locks by itself when a
//           wheel slips: the key stays, reads AUTO, cannot be pressed and lights while it is locked (the owner, 2026-12-24)
//   sway    a sway bar the driver can free; "auto" for a suspension that frees its roll bars by itself off road: the key
//           stays, reads AUTO, cannot be pressed and lights while the bars are free (the owner, 2026-12-24)
//   turn    a brake-pivot turn assist (Ford's Trail Turn Assist)
//   crawl   an off-road cruise control that needs low range (Trail Control, Crawl Control, Selec-Speed Control ...);
//           "high" for one on a rig with no low range, where it works in high (the Cybertruck's Trail Assist)
//   modes   a terrain-mode selector (G.O.A.T. Modes, Multi-Terrain Select, Terrain Response ...)
//   tcs     brake traction control that pushes drive across an open axle (off: an open diff spins its light wheel)
//   lsd     limited-slip or torque-biasing differentials from the factory ("rear": the rear axle only)
//   tv      a motor for each wheel of an axle (or all four): the torque goes where the grip is, as if locked, with no key
//   has     one line for the Garage: what it really has, in the maker's own names
//   src     where it was read (fetched 2026-12-24)
//   unsure  what could NOT be confirmed from a fetched page and is from memory or a judgement
export const STOCK_NAME = "Stock capability", KIT_NAME = "Full off-road kit";      // the two choices, as the player reads them (names: the owner)
// A build, yours or a computer rig's: stock until somebody picked the full kit for it (`stock` is then false; never picked, it is not there).
export const isStock = b => !b || b.stock !== false;
const PT = ["2H", "4H", "4L"], FT = ["4H", "4L"], AWD = ["4H"], RWD = ["2H"];
export const STOCK = {
  "willys-mb": { ranges: PT, has: "Part-time four-wheel drive, two-speed transfer case. Open differentials, nothing else.",
    src: "cj3apage.com Spicer 18 page (two-speed case, 1.97:1 low)", unsure: "that the differentials are open is from memory" },
  "toyota-fj40": { ranges: PT, has: "Part-time four-wheel drive, two-speed transfer case (2.31:1 low). No locking differentials.",
    src: "uniquecarsandparts.com.au FJ40: \"high and low range\", \"no locking differentials\"" },
  "chevy-c10": { ranges: RWD, has: "Rear-wheel drive with an open rear differential and no transfer case.", src: "Owner’s C10 photos and rear-drive specification", unsure: "Open differential assumed" },
  "chevy-k5": { ranges: PT, has: "Part-time four-wheel drive with the NP205 two-speed case. Open differentials.",
    src: "ck5.com K5 specifications 1969-1979 (NP205 1.96:1 with a manual gearbox, NP203 full-time with an automatic; limited slip was an option)", unsure: "automatics had full-time four-wheel drive; the manual's part-time case is used here" },
  "defender-classic": { ranges: FT, has: "Permanent four-wheel drive, two-speed transfer box with a locking centre differential. Open axle differentials.",
    src: "Wikipedia, Land Rover Defender: \"two-speed transfer gearbox with a lockable centre differential\"; ABS and traction control only on some late trims", unsure: "traction control was an option on the Td5 and is left off" },
  "toyota-older": { ranges: FT, fl: true, rl: true, has: "Full-time four-wheel drive with low range and a locking centre differential; factory front and rear differential locks.",
    src: "4x4australia.com.au 80 Series retrospective: full-time 4x4, lockable centre diff, front and rear locks \"standard on VX Sahara and optional on the GXL\"", unsure: "the axle lockers were an option on most 80s; kept because the 80 is known for them" },
  "humvee": { ranges: FT, lsd: true, has: "Full-time four-wheel drive, two-speed locking transfer case, torque-biasing differentials and geared hubs. No axle lockers.",
    src: "US Army OD1615 lessons (armyordnance.tpub.com): always in four-wheel drive, three ranges and neutral, \"limited slip (torque biasing) differential\", geared hubs" },
  "jeep-wrangler-jl": { ranges: FT, fl: true, rl: true, sway: true, crawl: true, tcs: true, has: "Selec-Trac full-time transfer case (4WD Auto, 4H, 4L: no 2H on the 392), Tru-Lok front and rear lockers, electronic sway bar disconnect, Selec-Speed Control.",
    src: "Stellantis media release 22244 and Hagerty's engineering piece: \"four driver-selectable modes: 4WD Auto, 4WD High, Neutral and 4WD Low\", \"electronic front sway-bar disconnect\", Selec-Speed Control in 4L", unsure: "the release names Tru-Lok lockers on the Dana 44 axles without saying front and rear separately" },
  "ford-bronco": { ranges: PT, fl: true, rl: true, sway: true, turn: true, crawl: true, modes: true, tcs: true, has: "Advanced 4x4 with automatic engagement, front and rear lockers, stabilizer bar disconnect, Trail Turn Assist, Trail Control, seven G.O.A.T. Modes.",
    src: "ford.com Bronco Raptor page (locking front and rear axle, Trail Control, Trail Turn Assist, Trail One-Pedal Drive, G.O.A.T. Modes); cjponyparts.com spec table (Performa-Trak lockers, disconnecting sway bar)", unsure: "one source lists only 4H, 4L and 4A; the 2H position is from memory" },
  "toyota-trd-pro": { ranges: PT, rl: true, sway: true, crawl: true, modes: true, tcs: true, has: "Part-time four-wheel drive with low range, locking rear differential, Stabilizer Disconnect, CRAWL Control, Multi-Terrain Select. No front locker.",
    src: "Toyota 2025 4Runner sales product guide: TRD Pro \"PT 4WD\", locking rear differential, MTS and CRAWL standard, SDM \"standard on Trailhunter and TRD Pro\"" },
  "lexus-gx": { ranges: FT, rl: true, sway: true, crawl: true, modes: true, tcs: true, has: "Full-time four-wheel drive with low range and a locking Torsen centre differential, locking rear differential, E-KDSS, Crawl Control, Multi-Terrain Select. No front locker.",
    src: "Lexus pressroom, 2024 GX: full-time 4WD, Torsen locking centre diff, rear locker and E-KDSS on Overtrail, Crawl Control in L4, MTS", unsure: "E-KDSS works the stabilizer bars by itself on the real one; the owner asked for the key to stay selectable" },
  "suzuki-jimny": { ranges: PT, tcs: true, has: "Part-time four-wheel drive with a low-range transfer gear, brake LSD traction control. No lockers.",
    src: "globalsuzuki.com Jimny: low-range transfer gear, brake LSD traction control, hill descent control, rigid axles", unsure: "the page shows 4L only; 2H and 4H are from memory" },
  "mercedes-g-class": { ranges: FT, fl: true, rl: true, sway: "auto", modes: true, tcs: true, has: "Four-wheel drive with low range and three locking differentials, AMG Active Ride Control, Trail, Sand and Rock programs. No crawl control.",
    src: "Edmunds 2025 AMG G 63 first drive (\"three locking differentials and a low-range four-wheel-drive system\", hydraulic roll stabilization); Mercedes G-Class story page (Trail, Rock and Sand programmes)", unsure: "that the four-wheel drive is permanent is from memory" },
  "defender-new": { ranges: FT, rl: "auto", sway: "auto", crawl: true, modes: true, tcs: true, has: "Permanent all-wheel drive with low range, active locking centre and rear differentials, 6D Dynamics suspension with no anti-roll bars, Terrain Response. No front locker.",
    src: "PistonHeads OCTA review: \"selectable high and low range transfer case\", \"anti-roll bars are gone completely, replaced by the 6D Dynamics system\", Terrain Response modes", unsure: "the active rear locker and All Terrain Progress Control are from memory" },
  "rivian-r1t": { ranges: AWD, tv: true, sway: "auto", modes: true, tcs: true, has: "Four motors, one for each wheel: no transfer case, no low range and no lockers to switch. Drive modes including Rock Crawl.",
    src: "rivian.com drive systems article: Quad drive modes (All-Terrain, Rock Crawl, Rally, Drift, Soft Sand), \"torque control at each wheel\"", unsure: "no lockers, no low range and the hydraulic roll control (in place of anti-roll bars) are from memory" },
  "gmc-hummer-ev": { ranges: AWD, fl: true, rl: true, modes: true, tcs: true, has: "Three motors, no low range. Locking front and rear differentials, 4 Wheel Steer and CrabWalk, Extract Mode, Terrain Mode.",
    src: "gmc.com Hummer EV 2X/3X page: \"electronically locking front- and rear-differentials\", CrabWalk, 4-Wheel Steer, Extract Mode, five drive modes", unsure: "the page is silent on low range (none, from memory); four-wheel steering is not in the game" },
  "cybertruck": { ranges: AWD, fl: true, crawl: "high", tv: true, modes: true, tcs: true, has: "Three motors, no low range. A locking front differential; the two rear motors act as a rear locker by themselves. Overland and Rally modes, Trail Assist (trail control, in high range).",
    src: "Tesla Cybertruck owner's manual, Locking Differentials and Off-Road Driving: tri-motor has \"a mechanical front locking differential, and a virtual rear locking differential\" that \"cannot be manually engaged or disengaged\"" },
  "ineos-grenadier": { ranges: FT, fl: true, rl: true, tcs: true, has: "Permanent four-wheel drive, two-speed transfer case (2.5:1) with a locking centre differential, front and rear differential locks. No sway bar disconnect.",
    src: "Ineos media site, Grenadier Station Wagon: permanent four-wheel drive, centre diff lockable in both ranges, \"front and rear diff locks are standard on Trialmaster models, and optional on all other variants\"", unsure: "the axle lockers are an option below the Trialmaster; kept" },
  "tumbler": { ranges: RWD, has: "Rear-wheel drive through the four rear tyres. No transfer case, nothing else.",
    src: "none fetched", unsure: "everything: the film car's rear-wheel drive is from memory" },
  "aston-db5": { ranges: RWD, has: "Front engine, rear-wheel drive. Nothing else.", src: "Wikipedia, Aston Martin DB5: \"Front-engine, rear-wheel-drive\", live rear axle" },
  "tesla-roadster": { ranges: RWD, tv: true, tcs: true, has: "Two rear motors: rear-wheel drive, with the torque shared between them by itself.",
    src: "this game's own Roadster (two rear motors, see rigs.js)", unsure: "everything: the car is not on sale and its layout here is the game's" },
  "delorean": { ranges: RWD, has: "Rear engine, rear-wheel drive. Nothing else.", src: "Wikipedia, DMC DeLorean: rear-engine, rear-wheel drive" },
  "grave-digger": { ranges: AWD, fl: true, rl: true, has: "Four-wheel drive through a two-speed gearbox, with both axles locked. No low range.",
    src: "HowStuffWorks and MotorBiscuit on Monster Jam trucks (two-speed Powerglide, front and rear steering)", unsure: "permanent four-wheel drive and locked axles are from memory" },
  "unimog": { ranges: PT, fl: true, rl: true, has: "Engageable all-wheel drive, off-road gear group, three differential locks, portal axles, TireControl plus.",
    src: "mercedes-benz-trucks.com Unimog U 4023/U 5023: \"Engageable all-wheel drive\", \"3 individually engageable differential locks\", \"8-speed EPS transmission with off-road gear group\"" },
  "dune-buggy": { ranges: RWD, has: "Rear engine, rear-wheel drive on a Beetle floorpan. Nothing else.", src: "none fetched", unsure: "everything: a Beetle-based buggy being rear-wheel drive is from memory" },
  "audi-quattro-s1": { ranges: AWD, fl: true, rl: true, has: "Permanent four-wheel drive with three locking differentials. No low range.",
    src: "Audi MediaCenter, the quattro competition models: \"a quattro powertrain with three locking differentials\"" },
  "lancia-delta-s4": { ranges: AWD, lsd: true, has: "Four-wheel drive through a Ferguson centre differential with a viscous coupling, limited-slip differentials front and rear. No low range.",
    src: "supercarnostalgia.com Delta S4 Corsa guide: \"central Ferguson differential with viscous coupling\", self-locking differentials on both axles, 30:70 on gravel" },
  "red-bull-rb1": { ranges: RWD, lsd: true, tcs: true, has: "Rear-wheel drive with a limited-slip differential and traction control.",
    src: "none fetched", unsure: "everything: rear-wheel drive, the differential and 2005's traction control are from memory" },
  "porsche-gt3-rs": { ranges: RWD, lsd: true, tcs: true, has: "Rear engine, rear-wheel drive with an electronically controlled differential lock.",
    src: "none fetched (the page found was behind a paywall)", unsure: "everything: rear-wheel drive and the differential are from memory" },
  "corvette-zr1x": { ranges: AWD, lsd: "rear", tcs: true, has: "All-wheel drive: the V8 drives the rear wheels and an electric motor the front. No low range.",
    src: "GM newsroom, 5 facts about the 2026 Corvette ZR1X: \"an e-axle up front and the LT7 V8 driving the rear\"", unsure: "the electronic limited-slip differential is from memory" },
  "ford-ranger-raptor": { ranges: PT, fl: true, rl: true, crawl: true, modes: true, tcs: true, has: "Two-speed transfer case with 4A, front and rear locking differentials, Trail Control, drive modes. No sway bar disconnect.",
    src: "Ford 2024 Ranger Raptor technical specifications: \"2-speed transfer case with 4H, 4L and 4A mode\", \"Electronic locking front and rear differentials\", Trail Control", unsure: "the sheet lists no 2H position (kept, from memory) and does not mention Trail Turn Assist (left off)" },
  "ford-f150-raptor-r": { ranges: PT, rl: true, lsd: true, turn: true, crawl: true, modes: true, tcs: true, has: "Two-speed automatic four-wheel-drive transfer case (2.64:1 low), locking rear differential, Trail Control, Trail Turn Assist, Trail 1-Pedal Drive. No front locker.",
    src: "Ford 2024 Raptor and Raptor R technical specifications: \"electronic locking rear differential with 4.10 axle\", \"Trail Control, Trail 1 Pedal Drive, Trail Turn Assist\"", unsure: "the 2H position and the Torsen front differential are from memory" }
};
// Rigs from the rig model thread (PR 18)
STOCK["toyota-supra-mk4"] = { ranges: RWD, lsd: true, tcs: true, has: "Front engine, rear-wheel drive with a torque-sensing limited-slip differential and traction control.",
  src: "Toyota 1997 Supra New Car Features: \"a worm gear type torque-sensing LSD is used on the model with the 2JZ-GTE engine and manual transmission\"", unsure: "rear-wheel drive and the turbo's traction control (TRAC) are from memory" };
STOCK["hitch"] = { ranges: PT, has: "Part-time four-wheel drive with a two-speed transfer case, as a 1970s one-ton had. Open differentials, no driver aids.",
  src: "estimated vintage tow truck specification", unsure: "all of it is a judgement of what such a truck had" };
STOCK["cherry-bomb"] = { ranges: RWD, lsd: true, has: "Front engine, rear-wheel drive with a locking rear differential, as a stock car has. No driver aids.",
  src: "this game's own car (see rigs.js)", unsure: "everything: the car is invented; a typical stock car's layout is used" };
STOCK["m1-abrams"] = { ranges: AWD, has: "Two tracks, both always driven, and steering that runs one faster than the other. Nothing to lock and no tires.",
  src: "afvdatabase.com, M1 Abrams: Allison X1100-3B, torsion bars, seven road wheels a side, turns on the spot" };
STOCK["ibex-walker"] = { ranges: AWD, has: "Two driven legs. Nothing to lock, no tires, and it turns on the spot.", src: "Star Wars AT-ST, game estimates", unsure: "everything" };
STOCK.coppersmith = { ranges: RWD, lsd: true, has: "Two driven rear axles, as any highway tractor has. Transform stands it up on two legs: no wheels then, and it turns on the spot.", src: "none: this game's own machine", unsure: "everything" };
STOCK["utahraptor"] = { ranges: AWD, has: "Two legs, two big claws. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["hippo"] = { ranges: AWD, has: "Four short legs and two long tusks. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["crocodile"] = { ranges: AWD, has: "Four short legs, sixty-odd teeth and a great deal of tail. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["princess"] = { ranges: AWD, has: "Maximus with four good feet. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is a horse", unsure: "nothing" };
STOCK["cowboy"] = { ranges: AWD, has: "Bullseye with four good feet, a saddle and a rope. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is a horse", unsure: "nothing" };
STOCK["kestrel"] = { ranges: AWD, has: "Two legs, two web-shooters and no wheels. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "none: this game's own hero", unsure: "nothing" };
STOCK["meridian"] = { ranges: AWD, has: "Buzz Lightyear’s boots, folding wings, jetpack and wrist laser. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "none: this game's own hero", unsure: "nothing" };
STOCK["tamarack"] = { ranges: AWD, has: "Two hands, two feet and a mountain on its back. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["caldera"] = { ranges: AWD, has: "Four feet, two wings and a fire in its chest. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["undertow"] = { ranges: AWD, has: "Two legs, webbed hands, a great deal of tail, and breath that boils. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK["t-rex"] = { ranges: AWD, has: "Two legs, sixty teeth and a tail. Nothing to lock, no tires, and nothing to fix with a wrench.", src: "no equipment: it is an animal", unsure: "nothing" };
STOCK.bulldozer = { ranges: AWD, has: "Two tracks, both always driven, and a blade that cuts, carries and spreads earth. Nothing to lock and no tires.", src: "none: this game's own machine", unsure: "everything" };
STOCK.excavator = { ranges: AWD, has: "Two tracks, both always driven, and a house that turns all the way round with a boom, a stick and a bucket. Nothing to lock and no tires.", src: "none: this game's own machine", unsure: "everything" };
STOCK.apache = { ranges: AWD, has: "Two turboshafts and one rotor. Nothing on it drives a wheel.", src: "Wikipedia, AH-64 Apache; army.mil", unsure: "" };
// The Batpod drives its one rear tyre.
STOCK.batpod = { ranges: RWD, has: "One driven rear tyre.", src: "none", unsure: "everything" };

// Every control on every rig.
export const FULL_KIT = Object.freeze({ stock: false, ranges: PT, fl: true, rl: true, sway: true, turn: true, crawl: true, modes: true, tcs: true, lsd: false, tv: false, swayAuto: false, rlAuto: false, crawlHigh: false });
const hasId = (gearIds, id) => !!gearIds && (gearIds.has ? gearIds.has(id) : gearIds.indexOf(id) >= 0);
// What a build can do: the full kit, or with "stock" among its gear ids only what the rig really has. A rig that is
// not in the table yet keeps the full kit, so a new rig never breaks.
// A tank has none of it: no transfer case, no axles to lock, no sway bar and no tires to let down. Both tracks always drive.
const TRACK_KIT = Object.freeze({ stock: true, tracks: true, ranges: AWD, fl: false, rl: false, sway: false, turn: false, crawl: false, modes: false, tcs: false, lsd: false, tv: false, swayAuto: false, rlAuto: false, crawlHigh: false });
export function kitOf(rig, gearIds) {
  if (rig && rig.tracks) return TRACK_KIT;
  const s = hasId(gearIds, "stock") && rig && STOCK[rig.id];
  if (!s) return FULL_KIT;
  // The Air Lockers card is a fitted mod: it gives a stock rig lockers it never had (the owner, 2026-12-24: "if you add
  // air lockers, then you should get lockers on something that doesn't normally have lockers"). The front one needs a
  // driven front axle, and a locker that worked by itself becomes the driver's to switch.
  const air = hasId(gearIds, "air-lockers"), low = s.ranges.indexOf("4L") >= 0, crawlHigh = s.crawl === "high" && !low;
  return { stock: true, ranges: s.ranges, fl: !!s.fl || (air && s.ranges.indexOf("4H") >= 0), rl: !!s.rl || air, rlAuto: s.rl === "auto" && !air, sway: !!s.sway, swayAuto: s.sway === "auto", turn: !!s.turn, crawl: !!s.crawl && (low || crawlHigh), crawlHigh, modes: !!s.modes, tcs: !!s.tcs, lsd: !!s.lsd, tv: !!s.tv };
}
export const DRIVE_NAME = k => k.ranges.length > 1 ? "" : k.ranges[0] === "2H" ? "RWD" : "AWD";
// The Garage's line under the switch: the controls a rig keeps and the ones it loses.
export function stockSummary(rig, gearIds) {
  const s = STOCK[rig.id]; if (!s) return { has: "Not looked up yet: this rig keeps the full kit.", keeps: [], loses: [], unsure: "" };
  const k = kitOf(rig, ["stock"].concat(gearIds || [])), keeps = [], loses = [];
  (k.ranges.length > 1 ? keeps : loses).push(k.ranges.length === 3 ? "2H, 4H and 4L" : k.ranges.length === 2 ? "4H and 4L" : "transfer case");
  if (k.ranges.length === 2) loses.push("2H");
  [["fl", "front locker"], ["rl", k.rlAuto ? "a rear locker that works itself" : "rear locker"], ["sway", k.swayAuto ? "sway bars that free themselves" : "sway bar disconnect"], ["turn", "turn assist"], ["crawl", /^(toyota|lexus)/.test(rig.id) ? "crawl control" : "trail control"], ["modes", "terrain modes"]].forEach(([p, n]) => (k[p] ? keeps : loses).push(n));
  return { has: s.has, keeps, loses, unsure: s.unsure || "", drive: DRIVE_NAME(k) };
}
// Built with rear-wheel drive (whatever the full kit's lever offers): the driving model starts such a rig in 2H.
// What the factory put between a rig's wheels, whatever kit it carries: limited-slip differentials, a motor for each wheel, and
// whether it is a road car (no low range).
export const ownDrive = rig => { const s = rig && STOCK[rig.id]; return { lsd: !!(s && s.lsd), front: !!(s && s.lsd && s.lsd !== "rear"), tv: !!(s && s.tv), road: !!s && s.ranges.indexOf("4L") < 0 }; };
export const rearDrive = rig => !!(rig && STOCK[rig.id] && STOCK[rig.id].ranges.length === 1 && STOCK[rig.id].ranges[0] === "2H");
