// One moment for each of the crew (owner, 2027-01-01, on "each gets a moment you can call on, like the hacker turning every light green at once":
// "I'm fine with all that"). Once a job, whenever you like; it helps for a few seconds and then it is you and the road again. Better people do it
// for longer. Somebody who has lost their nerve needs a moment first. The rules only; the keys are in js/heist.js.
// word: on the key · does: in the crew's screen · said: as it happens · can(c): why not now, or nothing
const on = c => c.on ? "" : "Save it for when the police are there.", near = (c, r) => { const v = c.me(); return c.cops.filter(q => !q.out && !q.wreck && Math.hypot(q.veh.p[0] - v.p[0], q.veh.p[2] - v.p[2]) < r); };
const near_ = (c, s) => { const v = c.me(); return Math.hypot(s.x - v.p[0], s.z - v.p[2]); };
export const CALLS = {
  driver: { word: "Bring it", does: "Parks your other rig on a street ahead of you, under a purple light. Drive off, and it is brought after you.", said: "On the way with your other rig.", can: c => on(c) || (c.ways.swap && near_(c, c.ways.swap) < 120 ? "Your other rig is close by already, under the purple light." : ""), go(c) { if (!(c.ways.swap && c.ways.swap.brought)) c.rides = Math.max(1, c.rides); c.owed = 1.2; } },
  blocker: { word: "Hit them", does: "Goes for everybody behind you at once.", said: "Hold on to something!", can: c => on(c) || (near(c, 60).length ? "" : "Nobody close enough to hit."), go(c, k) { for (const q of near(c, 60)) { q.stun = Math.max(q.stun, 1.6 + 1.6 * k); q.veh.w[1] += (q.n & 1 ? 1 : -1) * 1.6; } } },
  lookout: { word: "Dazzle", does: "The drone shines in their eyes, and they lose you for a moment.", said: "Lights in their eyes. Go!", can: on, go(c, k) { c.dazzle = 3 + 3 * k; } },
  hacker: { word: "All green", does: "Every light in town goes green at once, and the police are stuck in the mess.", said: "Every light in town is green. What a mess!", can: on, go(c, k) { c.green = 5 + 5 * k; } },
  safe: { word: "Wide open", does: "The next two come out in no time.", said: "Wide open. Take two, quickly.", can: c => c.job.left === 0 || c.job.piles.length && !c.job.piles.some(s => s.left > 0) ? "Nothing left to open." : "", go(c) { c.swift = 2; } },
  muscle: { word: "Lighten up", does: "Packs it again, so that it weighs next to nothing.", said: "There. Light as a feather.", can: c => c.kg > 20 ? "" : "Nothing heavy on board yet.", go(c) { c.lighten(0.75); } },
  inside: { word: "False alarm", does: "Sends the police across town for a moment.", said: "They think you are somewhere else.", can: on, go(c, k) { c.calls = c.calls.map(t => t + 8 + 8 * k); c.fooled = 3 + 3 * k; if (!c.seen) { if (c.state === "chase") c.unseen = Math.max(c.unseen, 9); else c.cool = Math.min(0.95, c.cool + 0.15 + 0.2 * k); } } },
  mechanic: { word: "Patch it", does: "Tires and damage, put right on the move.", said: "Good as new. Nearly.", can: () => "", go(c) { if (c.spiked > 0) c.spiked = 0.01; c.patch = true; } }
};
// -> "" when it is done, or why not
export function callOn(c, role) { const q = CALLS[role], m = c.who(role); if (!q || !m || c.over || c.shadow) return "Not now."; if (c.called.has(role)) return "They have done their bit."; if (c.shy[role] > 0) return "Give them a moment, they have lost their nerve."; const no = q.can(c); if (no) return no; c.called.add(role); q.go(c, m.skill); c.tell("called", m); return ""; }
