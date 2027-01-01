// Two things the pedals, the gearbox and the driving model all need to agree on.
export const BASE_GAS = 0.18;      // the gas pedal's first touch: it asks for a pace (BASE_MS, physics.js), not a push
const one = v => Math.max(0, Math.min(1, v));
// How much of the clutch's grip is left with the pedal this far down: all of it for the first third, none from three quarters, and the bite between.
export function biteOf(t) { const u = one((t - 0.3) / 0.45); return 1 - u * u * (3 - 2 * u); }
