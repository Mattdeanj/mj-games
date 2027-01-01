// What the money is for (owner, 2027-01-01: "all getaway cards should be unlocked, but I'm okay with the other spending money stuff"). Things for the
// hideout: four that help a little on every job, and four to look at. No rig, gear card, job or city is ever behind a price, and a bought thing is kept.
// The rules only: the shop is in js/heist-menu.js, how it looks in js/hideout-things.js, what it does where it is used (`perks`).
import { cash } from "./heist-crew.js";
export const THINGS = {
  radio: { id: "radio", name: "Radio room", price: 1500000, helps: true, note: "You listen in on them. The radar reaches a quarter further on every job." },
  paint: { id: "paint", name: "A favor owed", price: 2000000, helps: true, note: "The paint shops know you now. New paint costs nothing." },
  lawyer: { id: "lawyer", name: "A very good lawyer", price: 3000000, helps: true, note: "Crew who get arrested are out a job sooner." },
  bolt: { id: "bolt", name: "The bolt hole", price: 5000000, helps: true, note: "One more safe house in every city, about halfway out. Nobody pays extra there. Not with friends." },
  neon: { id: "neon", name: "Neon sign", price: 750000, note: "Says nothing useful. Says it in pink." },
  pool: { id: "pool", name: "Pool table", price: 1250000, note: "Slightly crooked, like everybody who plays on it." },
  arcade: { id: "arcade", name: "Arcade corner", price: 2500000, note: "Three cabinets. The crew has a high score to settle." },
  statue: { id: "statue", name: "The golden rig", price: 15000000, note: "Solid gold, half size, no engine. Worth it." }
};
export const owned = H => (H.things = Array.isArray(H.things) ? [...new Set(H.things)].filter(id => THINGS[id]) : []);
export const has = (H, id) => owned(H).includes(id);
// -> "" when it is yours now, or why not
export function buy(H, id) { const t = THINGS[id]; if (!t) return "no"; if (has(H, id)) return "yours"; if (cash(H) < t.price) return "short"; H.spent += t.price; H.things.push(id); return ""; }
export const perks = H => owned(H).filter(id => THINGS[id].helps);
