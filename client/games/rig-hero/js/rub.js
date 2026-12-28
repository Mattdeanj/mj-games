// What touches the rock besides the tyres. The physics notes on every body point and axle housing how hard it was pressed, how
// fast it slid and how far (`rubbed` in physics.js); once a drawn frame that is read here and handed on as sound (metal-sound.js),
// as marks on the ground (rock-marks.js) and to the trail score (trail-score.js).
import { DIRT, ROCK, MUD, SNOW, SAND, GRASS, GRAVEL, ASPHALT, ICE, PACKED } from "./surfaces.js";
const HARD = { [ROCK]: 1, [ASPHALT]: 0.9, [GRAVEL]: 0.45, [DIRT]: 0.25, [GRASS]: 0.15, [SAND]: 0.1, [MUD]: 0, [SNOW]: 0, [ICE]: 0.3, [PACKED]: 0.1 };      // how much of the sound is metal on stone
const FELT = 0.03;      // the least push that counts as a touch, as a share of the rig's weight

export class Rubs {
  // marks: where the marks go; paint: the rig's colour; score: who counts the touches (none for the convoy rig)
  constructor(marks, paint, score) { this.marks = marks; this.paint = paint; this.score = score; this.now = { plate: 0, frame: 0, panel: 0, speed: 0, hard: 0, hits: [] }; }
  // Read and clear what the physics wrote down since the last frame.
  step(veh, w) {
    const S = this.now, W = veh.mass * 9.81; S.plate = S.frame = S.panel = S.speed = S.hard = 0; S.hits.length = 0;      // with the sound off, or for the convoy rig, nobody else empties it
    for (const pt of veh.points) this._read(pt, veh, w, W);
    for (const ax of veh.axle) if (ax) this._read(ax, veh, w, W);
    if (veh.bumped) { if (veh.bumped > 0.25 && this.score) this.score.touch("body", veh.bumped, 0); veh.bumped = 0; }      // a tree, a rail, a wall, another rig
    return S;
  }
  _read(o, veh, w, W) {
    if (!o.rubF) { o.mark = null; o.rubV = 0; return; }
    const f = o.rubF / W, sl = o.rubS, v = o.rubV || 0, d = o.rubD, x = o.rubX, z = o.rubZ; o.rubF = o.rubS = o.rubD = o.rubV = 0;
    if (f < FELT) return;
    if (this.score) this.score.touch(o.kind, v, d);
    const S = this.now, surf = w.surface(x, z), hard = HARD[surf] ?? 0.25, part = o.kind === "belly" && veh.skid ? "plate" : o.kind === "belly" || o.kind === "diff" || o.kind === "bumper" ? "frame" : "panel";
    if (sl > 0.08) { const k = Math.min(1, 0.25 + sl * 0.5) * Math.min(1, Math.sqrt(f)); if (k > S[part]) S[part] = k; if (sl > S.speed) S.speed = sl; }
    if (hard > S.hard) S.hard = hard;
    if (v > 0.3) S.hits.push({ part, k: Math.min(1, (v - 0.2) / 2.6), hard });
    if (this.marks && hard >= 0.9) this.marks.add(o, x, z, f, v, this.paint);
  }
}
