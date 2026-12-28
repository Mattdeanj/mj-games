// The trail score (Settings, off unless asked for; the owner, 2026-12-27: "Score out of 10 ... after clearing an obstacle. At the end ...
// a total score out of the amount of obstacles times 10"). Every named obstacle starts at 10 and loses points for what touched besides the
// tyres, for rolling, for help and for another go. One skipped is 0. A line is said to match: 10 is clean, 7 to 9 a close call, less was rough.
// On top of the 10, up to 3 bonus points for doing it with less: no locker used where the obstacle is graded for them, tyres smaller than it is
// graded for, and nothing added to the rig. The rig's own controls and whatever it left the factory with are free to have; the winch, the
// boards and a pull on the strap cost their points whoever fitted them (the owner, 2026-12-27).
export const COST = { scratch: 1, scrape: 2, long: 3, hit: 3, big: 4, roll: 5, winch: 2, boards: 2, strap: 2, lift: 2, retry: 1 };
export const MORE = 0.25;                       // the worst touch costs its full points, every other one this share of its own (a long rock garden is a dozen small ones: at full price nearly everything scored 1)
export const ARMOR = 0.5;                       // skid plates and the sliders that come with them: this share of the points, it is their job
export const ROUND = 5, LEAST = 1;              // the most the easier line can earn, and the least for getting through at all
const SCRAPE_D = 0.5, LONG_D = 2.5, HIT_V = 1.2, BIG_V = 2.2, AGAIN = 0.8;      // m dragged that make a scrape and a long one; m/s that make a hit and a big one; s clear of the ground before the next touch is a new one
const ARMORED = { belly: 1, rocker: 1 };

export class TrailScore {
  constructor(n) { this.n = n; this.scores = []; this.bonus = []; this.tries = []; this.i = -1; this.fresh(); }
  // Start the obstacle over: nothing has touched yet.
  fresh() { this.in = false; this.touches = []; this.now = null; this.idle = 9; this.ticks = 0; this.ground = 0; this.rolled = false; this.help = {}; this.lifts = 0; this.past = false; this.locked = false; }
  // Another go at obstacle i costs a point if it had been driven into.
  again(i) { if (this.scores[i] !== undefined || (this.i === i && this.in)) this.tries[i] = (this.tries[i] || 0) + 1; this.fresh(); }
  touch(kind, v, d) {
    if (!this.in) return;
    if (!this.now) this.touches.push(this.now = { v: 0, d: 0, kinds: new Set() });
    const t = this.now; this.idle = 0; t.kinds.add(kind); t.d += d; if (v > t.v) t.v = v;
  }
  // Every frame, before the touches are read: i, the obstacle ahead or underneath; near: the rig's nose has reached it;
  // boards: some are laid out; pulled: another rig has it on a strap.
  watch(dt, i, near, veh, boards, pulled) {
    if (i !== this.i) { this.i = i; this.fresh(); }
    if (!this.in) { if (!near) { this.lifts = 0; this.past = false; return; } this.in = true; }      // a lift on the way there is not the obstacle's
    if ((this.idle += dt) > AGAIN) this.now = null;
    this.ticks++; if (veh.wheels.some(w => w.contact)) this.ground++;
    if (veh.upY < 0.2) this.rolled = true; if (veh.rearLock || veh.frontLock) this.locked = true;
    if (veh.winch) this.help.winch = 1; if (pulled) this.help.strap = 1; if (boards) this.help.boards = 1;
  }
  // Through it. ob: the obstacle; veh: the rig; added: how many mods and cards it carries beyond what it came with; round: by the easier line.
  // Returns the score, the bonus, both explained in plain words, and what touched; null if it was flown over.
  close(i, ob, veh, added, round) {
    if (this.past || this.ground < this.ticks * 0.6) return null;
    const n = {}, kinds = new Set(); let cost = 0, sum = 0, worst = 0;
    const add = (k, c = COST[k]) => { n[k] = (n[k] || 0) + 1; cost += c; };
    for (const t of this.touches) {
      const k = t.v >= BIG_V ? "big" : t.v >= HIT_V ? "hit" : t.d >= LONG_D ? "long" : t.d >= SCRAPE_D ? "scrape" : "scratch", c = COST[k] * (veh.skid && [...t.kinds].every(q => ARMORED[q]) ? ARMOR : 1);
      add(k, 0); sum += c; worst = Math.max(worst, c); for (const q of t.kinds) kinds.add(q);
    }
    cost += worst + (sum - worst) * MORE;
    if (this.rolled) add("roll"); for (const k in this.help) add(k); for (let k = 0; k < this.lifts; k++) add("lift"); for (let k = 0; k < (this.tries[i] || 0); k++) add("retry");
    const score = Math.max(LEAST, Math.min(round ? ROUND : 10, Math.floor(10 - cost))), extra = round ? [] : less(ob, veh, added, this.locked);
    if (!(this.scores[i] + this.bonus[i] >= score + extra.length)) { this.scores[i] = score; this.bonus[i] = extra.length; }      // gone back for another go: the better one stands
    return { score, bonus: extra.length, why: why(n), extra: extra.join(", "), kinds, level: score === 10 || !kinds.size && !this.rolled ? "clean" : score >= 7 ? "close" : "rough" };
  }
  total() { let got = 0, plus = 0; for (let i = 0; i < this.n; i++) { got += this.scores[i] || 0; plus += this.bonus[i] || 0; } return { got, plus, of: this.n * 10 }; }
  save() { return { scores: this.scores.slice(), bonus: this.bonus.slice(), tries: this.tries.slice() }; }
  load(k) { if (k) { this.scores = k.scores; this.bonus = k.bonus; this.tries = k.tries; } }
}
// What the obstacle is graded for (docs/rig-hero.md, "Obstacle grades that are tested"): 3 and 4 for lockers and 35s, 5 for 37s, or 40s where its note says so.
const tyreFor = ob => !(ob.rating >= 3) ? 0 : ob.rating < 5 ? 35 : /40s/.test(ob.needs || "") ? 40 : 37;
function less(ob, veh, added, locked) {
  const l = [], want = tyreFor(ob), inches = veh.r * 2 / 0.0254;
  if (ob.rating >= 3 && !locked) l.push("lockers off"); if (want && inches < want - 0.75) l.push("small tires"); if (!added) l.push("nothing added"); return l;
}
// Mods and cards beyond what the rig comes with. ("stock" is the Garage's Stock capability switch: it takes away, it adds nothing.)
export const added = (rig, gear) => [...gear].filter(g => g !== "stock" && !(rig.comes || []).includes(g)).length;
// (The two that cost most, worst first, then "and more": it is read on a phone while driving.)
const SAY = { roll: ["a rollover"], winch: ["the winch"], boards: ["the boards"], strap: ["a strap pull"], lift: ["a lift back", "lifts back"], retry: ["a retry", "retries"], big: ["a big hit", "big hits"], hit: ["a hard hit", "hard hits"], long: ["a long scrape", "long scrapes"], scrape: ["a scrape", "scrapes"], scratch: ["a scratch", "scratches"], };
function why(n) {
  let l = Object.keys(SAY).filter(k => n[k]).map(k => n[k] > 1 && SAY[k][1] ? n[k] + " " + SAY[k][1] : SAY[k][0]);
  if (l.length > 3) l = l.slice(0, 2).concat("more");
  return !l.length ? "nothing but tires" : l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0];
}

// ---------------------------------------------------------------- what is said about it
// [line, needs]: rock: only where there is rock to talk about; skid: only with skid plates on; otherwise only when that part touched.
export const LINES = {
  clean: [["Clean line. Nothing but rubber."], ["Not a scratch on her."], ["Skid plates stayed bored.", "skid"], ["Paint's still perfect."], ["Threaded the needle."], ["The rock never knew you were there.", "rock"],
    ["Textbook."], ["Like it was paved."], ["Your spotter has nothing to add."], ["Smooth. Do that again so we can film it."], ["Belly's clean, bumpers clean, ego growing."], ["That's how the locals do it."]],
  close: [["Just a kiss."], ["The rock got a little friendly.", "rock"], ["Trail stripe. Wear it proud."], ["Tickled the diff.", "diff"], ["Heard that one. Didn't hurt."], ["You left a little something behind.", "rock"]],
  rough: [["That'll buff out."], ["The sliders earned their keep.", "rocker"], ["You made it. The rock won on points.", "rock"], ["Well, that's one way to do it."], ["Nobody look underneath.", "under"], ["That's what the armor is for.", "skid"],
    ["It ain't pretty, but it counts."], ["Somewhere, a body shop just smiled.", "body"], ["New ground clearance: whatever's left.", "under"], ["Your insurance agent felt that."]]
};
const SOFT = { creek: 1, wash: 1, bog: 1, drift: 1 };
// A line for a level. `heard` (kept in the save) holds the ones already said: none comes round again until every line that fits has been used.
export function lineFor(level, heard, { kinds, skid, kind }, rnd = Math.random) {
  const has = { rock: !SOFT[kind], skid, rocker: kinds.has("rocker"), diff: kinds.has("diff"), under: kinds.has("belly") || kinds.has("diff"), body: ["body", "bumper", "rocker", "roof"].some(k => kinds.has(k)) };
  const fit = LINES[level].filter(l => !l[1] || has[l[1]]).map(l => l[0]); let said = heard[level] || [], left = fit.filter(l => !said.includes(l));
  if (!left.length) { const last = said[said.length - 1]; said = said.filter(l => !fit.includes(l)); left = fit.filter(l => l !== last); }
  const line = left[Math.min(left.length - 1, Math.floor(rnd() * left.length))]; heard[level] = said.concat(line); return line;
}
