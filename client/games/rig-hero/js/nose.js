// How an animal goes where its driver pushes the stick (the owner, 2027-01-01: "I think the dinosaur and a couple other of these new characters can have their
// controls ... feel a little bit more natural"). The walker keeps its guns on the view and steps sideways and backwards under them (`Game._walk`). Nothing alive
// gets about like that: an animal turns to where it is going and runs there nose first, and the further round it has to come, the more it slows to do it.
// Pushed straight back it wheels about, always the one way round. The Coppersmith goes this way too, whenever it is not at work with its cannon or its fists.
//
// Out comes what js/legs.js walks by, `input.go`, marked `nose`: a way on the map that is always the way it faces, and the way to turn to. How fast it comes
// round is its gait's (`turn`, rad/s, and `ease`, how long a heavy one takes to start and stop turning), and no faster at a run than its feet hold.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CREEP = 0.14, BACK = 2.5;      // the share of the stick it still goes ahead with while it turns right about; past this far round, rad, it keeps to the side it began on

// v: the animal. way: where the stick points, on the map, rad. m: how far it is pushed, 0 to 1. W: kept from frame to frame. face: where to turn to instead (at what it is about to bite), or undefined
export function nose(v, way, m, W, face) {
  const hd = v.heading(), g = v.tracks.g, to = face !== undefined ? face : m > 0.02 ? way : undefined; let off = to === undefined ? 0 : wrap(to - hd);
  if (Math.abs(off) > BACK) { if (!W.round) W.round = off < 0 ? -1 : 1; off = W.round * Math.abs(off); } else W.round = 0;
  const k = m > 0.02 ? m * Math.max(CREEP, Math.pow(Math.cos(Math.min(Math.PI, Math.abs(wrap(way - hd))) / 2), g.wheel || 3)) : 0;
  return { go: { x: Math.sin(hd) * k, z: -Math.cos(hd) * k, face: to === undefined ? undefined : hd + off, nose: true }, drive: k };
}
