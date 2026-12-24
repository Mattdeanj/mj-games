// The test driver from tests/harness.mjs, for use inside the page.
export function makeAutopilot(g) {
  let i = 0;
  return dt => {
    const w = g.world, v = g.veh;
    i = w.nearestOnPath(v.p[0], v.p[2], i, 60); const s = w.ns;
    const o = {}; w.pathAt(s + 4 + Math.abs(v.fwdSpeed) * 0.9, o);
    let err = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const a = {}, b = {}; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
    const grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    const target = 5 / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5);
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + Math.max(0, grade) * 1.2)), brake = 0;
    if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    return { drive, brake, steer: Math.max(-1, Math.min(1, err * 2.2)), reverse: false, handbrake: false };
  };
}
