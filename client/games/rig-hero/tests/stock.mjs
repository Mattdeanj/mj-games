// node tests/stock.mjs : Stock capability. With "stock" among a build's gear ids a rig keeps only the controls the real
// one has (js/stock.js); without it nothing changes.
import { Vehicle } from "../js/physics.js";
import { RIG, RIGS } from "../js/rigs.js";
import { STOCK, FULL_KIT, kitOf, stockSummary } from "../js/stock.js";
import { rigStats } from "../js/stats.js";
import { DIRT } from "../js/surfaces.js";

let bad = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok   " : "FAIL ") + name + (detail ? "  (" + detail + ")" : "")); if (!ok) bad++; };
const flat = { boards: [], waters: [], wl: 0, meta: {}, height: () => 0, normal(x, z, o) { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => DIRT, tread: () => 1, board: () => false, waterDepth: () => 0 };
const IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false };
const mk = (id, gear) => { const v = new Vehicle(RIG[id], gear, flat, {}); v.place(0, 0, 0); return v; };

{
  const stock = mk("chevy-c10", ["stock"]), full = mk("chevy-c10", []);
  const rear = stock.tc === "2H";
  stock.setTC("4H"); stock.setTC("4L");
  check("C10 stock stays in rear-wheel drive", rear && stock.tc === "2H" && !stock.canLock(false));
  full.setTC("4H");
  const four = full.tc === "4H";
  full.setTC("4L");
  check("C10 full kit allows four-wheel drive and low range", four && full.tc === "4L");
}
// 1. the table covers every rig, and each entry is well formed
const missing = RIGS.filter(r => !STOCK[r.id]).map(r => r.id);
check("every rig has a stock entry", !missing.length, missing.join(", ") || RIGS.length + " rigs");
const badRow = Object.keys(STOCK).filter(id => { const s = STOCK[id]; return !Array.isArray(s.ranges) || !s.ranges.length || s.ranges.some(x => ["2H", "4H", "4L"].indexOf(x) < 0) || !s.has || !s.src; });
check("every entry has ranges, a description and a source", !badRow.length, badRow.join(", "));
check("the rig model thread's rigs are in the table for when they land", ["ford-ranger-raptor", "ford-f150-raptor-r", "toyota-supra-mk4", "cherry-bomb"].every(id => STOCK[id]));
{ const a = kitOf(RIG["jeep-wrangler-jl"], ["stock"]), b = kitOf(RIG["jeep-wrangler-jl"], ["stock", "tire-66", "lift-2"]); check("tyre size and lift do not change what a stock rig can switch", JSON.stringify(a) === JSON.stringify(b)); }

// 2. off: the full kit, exactly as before
check("without the switch every rig has the full kit", RIGS.every(r => r.tracks || kitOf(r, ["winch"]) === FULL_KIT && kitOf(r, new Set(["winch"])) === FULL_KIT));
check("an unknown rig keeps the full kit", kitOf({ id: "not-a-rig" }, ["stock"]) === FULL_KIT);
{ const v = mk("aston-db5", []); v.setTC("4L"); v.frontLock = v.rearLock = v.sway = true; v.step(1 / 60, IDLE); check("full kit: a DB5 still gets 4L and both lockers", v.tc === "4L" && v.frontLock && v.rearLock && v.sway); }

// 3. on: only what the real rig has
{ const v = mk("aston-db5", ["stock"]); const t0 = v.tc; v.setTC("4H"); v.setTC("4L"); v.frontLock = v.rearLock = v.sway = v.crawl = v.turnAssist = true; v.mode = "rock"; v.step(1 / 60, IDLE);
  check("stock DB5: rear-wheel drive and nothing else", t0 === "2H" && v.tc === "2H" && !v.frontLock && !v.rearLock && !v.sway && !v.crawl && !v.turnAssist && v.mode === "auto" && !v.canLock(false)); }
{ const v = mk("jeep-wrangler-jl", ["stock"]); v.setTC("2H"); const no2 = v.tc === "4H"; v.setTC("4L"); v.frontLock = v.rearLock = v.sway = v.crawl = true; v.turnAssist = true; v.step(1 / 60, IDLE);
  check("stock Rubicon 392: no 2H, both lockers, sway and trail control, no turn assist", no2 && v.tc === "4L" && v.frontLock && v.rearLock && v.sway && v.crawl && !v.turnAssist); }
{ const v = mk("toyota-trd-pro", ["stock"]); v.setTC("4L"); v.frontLock = v.rearLock = true; v.step(1 / 60, IDLE);
  check("stock 4Runner: rear locker only", v.rearLock && !v.frontLock && v.canLock(false) && !v.canLock(true)); }
{ const v = mk("willys-mb", ["stock"]); v.setTC("4L"); v.frontLock = v.rearLock = v.sway = true; v.step(1 / 60, IDLE);
  check("stock Willys: low range, no lockers, no sway disconnect", v.tc === "4L" && !v.frontLock && !v.rearLock && !v.sway); }
{ const v = mk("rivian-r1t", ["stock"]); v.setTC("4L"); v.setTC("2H"); check("stock Rivian: all-wheel drive, no lever", v.tc === "4H" && v.kit.ranges.length === 1 && !v.kit.crawl); }

{ const v = mk("mercedes-g-class", ["stock"]); v.step(1 / 60, IDLE); const free = v.sway; v.fwdSpeed = 15; v.step(1 / 60, IDLE); const fast = v.sway; v.sway = true; v.fwdSpeed = 15; v.step(1 / 60, IDLE);
  check("stock G 63: the sway bars free themselves at a crawl and reconnect at speed, whatever is pressed", v.kit.swayAuto && free && !fast && !v.sway); }
{ const v = mk("lexus-gx", ["stock"]); v.step(1 / 60, IDLE); const off = !v.sway; v.sway = true; v.step(1 / 60, IDLE); check("stock GX 550: the sway bar disconnect is still the driver's to switch", !v.kit.swayAuto && off && v.sway); }

{ const v = mk("defender-new", ["stock"]); for (let i = 0; i < 240; i++) v.step(1 / 60, IDLE); const rest = v.rearLock; v.rearLock = true; v.step(1 / 60, IDLE); const pressed = v.rearLock;
  v.wheels[2].spin = 2; v.step(1 / 60, IDLE); const slip = v.rearLock; for (let i = 0; i < 200; i++) v.step(1 / 60, IDLE);
  check("stock Defender OCTA: the rear locker works itself (open at rest, locked on wheelspin, open again after)", v.kit.rlAuto && !v.canLock(false) && !rest && !pressed && slip && !v.rearLock); }
{ const v = mk("suzuki-jimny", ["stock", "air-lockers"]); v.setTC("4L"); v.frontLock = v.rearLock = true; v.step(1 / 60, IDLE); const d = mk("aston-db5", ["stock", "air-lockers"]), o = mk("defender-new", ["stock", "air-lockers"]);
  check("Air Lockers card on a stock rig: the Jimny gets both, a rear-drive DB5 the rear only, the OCTA's becomes a key", v.frontLock && v.rearLock && d.kit.rl && !d.kit.fl && o.kit.rl && !o.kit.rlAuto && o.kit.fl); }
{ const v = mk("cybertruck", ["stock"]); v.crawl = true; v.crawlSpeed = 1; const GO = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }; for (let i = 0; i < 600; i++) v.step(1 / 60, GO); const mph = v.fwdSpeed * 2.237;
  const r = mk("rivian-r1t", ["stock"]); r.crawl = true; r.step(1 / 60, GO);
  check("stock Cybertruck: trail control holds its pace in high range; the Rivian has none", v.tc === "4H" && v.crawl && mph > 2 && mph < 4 && !r.crawl, mph.toFixed(1) + " mph on medium"); }

// 4. it changes the drive: a cross-axle climb that the full kit's lockers walk up stops a stock Willys short
{ const twist = (x, z) => -z * 0.16 + (z < -3 && z > -40 ? 0.34 * Math.sin(z * 2 * Math.PI / 5.4) * (x > 0 ? 1 : -1) : 0);
  const w = Object.assign({}, flat, { height: twist, normal(x, z, o, e = 0.35) { const dx = twist(x + e, z) - twist(x - e, z), dz = twist(x, z + e) - twist(x, z - e), l = Math.hypot(dx, 2 * e, dz); o[0] = -dx / l; o[1] = 2 * e / l; o[2] = -dz / l; return o; } });
  const go = gear => { const v = new Vehicle(RIG["willys-mb"], gear, w, {}); v.place(0, 0, 0); v.setTC("4L");
    for (let t = 0; t < 2; t += 1 / 60) v.step(1 / 60, IDLE); const z0 = v.p[2];
    for (let t = 0; t < 14; t += 1 / 60) { v.frontLock = v.rearLock = true; v.step(1 / 60, { drive: 0.7, brake: 0, steer: 0, reverse: false, handbrake: false }); } return z0 - v.p[2]; };
  const full = go([]), stock = go(["stock"]);
  check("cross-axle climb: the stock Willys gets less far than the fully kitted one", stock < full * 0.8, "full " + full.toFixed(1) + " m, stock " + stock.toFixed(1) + " m"); }

// 5. the score and the Garage line
{ const a = rigStats(RIG["aston-db5"], []).score, b = rigStats(RIG["aston-db5"], ["stock"]).score, c = rigStats(RIG["ford-bronco"], []).score, d = rigStats(RIG["ford-bronco"], ["stock"]).score;
  check("Crawl Index: a stock DB5 loses far more than a stock Bronco Raptor", a - b > 80 && c - d <= 5, "DB5 " + a + " to " + b + ", Bronco " + c + " to " + d);
  const s = stockSummary(RIG["toyota-trd-pro"]); check("Garage line: the 4Runner keeps its rear locker and loses the front", s.keeps.indexOf("rear locker") >= 0 && s.loses.indexOf("front locker") >= 0, "no " + s.loses.join(", ")); }

console.log(bad ? bad + " check(s) failed" : "Stock capability check passed.");
process.exit(bad ? 1 : 0);
