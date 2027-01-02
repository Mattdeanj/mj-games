// The big score (owner, 2027-01-01, on "three or four smaller jobs that earn what you need for a finale, like a casino vault in LA or a diamond
// exchange in New York": "I'm fine with all that"). Each city has one. Every other job in that city brings something for it, any three are enough,
// and each one you have helps a little when it is done. Money never comes into it. It is the bank's job with more in it, in a room of its own look.
export const PREP = {
  truck: { name: "the guards' keys", gives: "The first two bags are silent." },
  museum: { name: "the floor plans", gives: "The police are called 8 seconds later." },
  tram: { name: "heavy tools", gives: "Loading goes a fifth quicker." },
  prison: { name: "the vault man", gives: "There are two more bags." }
};
export const NEED = 3, PAY = 2.5;
// name, sign: over the vault · wall, trim: its colors · floor: two tones of marble · loot: what lies on the shelves · rope
export const BIG = {
  k20: { name: "The silver mint", sign: "GREAT BASIN MINT", bag: ["crate of silver", "crates of silver"], wall: ["#56636b", "#8fa0a8", "#74858d"], trim: "#2b3a42", floor: ["#2b3a42", "#b9c6cc"], loot: "#dfe6ea", rope: "#2f5f7c", note: "Silver bars by the crate, in the vault under the old mint." },
  k21: { name: "The auction house", sign: "HARBOR AUCTION ROOMS", bag: ["lot", "lots"], wall: ["#3d2a3a", "#7a566f", "#5f4156"], trim: "#2a1a22", floor: ["#33242c", "#cdb9a4"], loot: "#e6a84a", rope: "#7c2f52", note: "Tonight's whole sale is in one strongroom, and it is worth more than the building." },
  k22: { name: "The diamond exchange", sign: "DIAMOND EXCHANGE", bag: ["case of diamonds", "cases of diamonds"], wall: ["#3c4a5e", "#8296b4", "#61748f"], trim: "#1d2735", floor: ["#1f2732", "#dfe7f2"], loot: "#bfeaff", rope: "#27406e", note: "Every stone on the street goes back into this vault at closing time." },
  k23: { name: "The casino vault", sign: "THE GILDED PALM", bag: ["case of cash", "cases of cash"], wall: ["#5e1f26", "#a8383f", "#7f2a31"], trim: "#2c0f14", floor: ["#3a1218", "#d9b45a"], loot: "#f0bd3c", rope: "#d9b45a", note: "A whole weekend's takings, counted, stacked and waiting." },
  k24: { name: "The crown jewels", sign: "MAISON AURELLE", bag: ["case of jewels", "cases of jewels"], wall: ["#22402f", "#5d8a6c", "#3f6b50"], trim: "#14261c", floor: ["#1c3326", "#e6dcc4"], loot: "#ffd98a", rope: "#8c2336", note: "Necklaces made for queens, back in the jeweler's own vault for one night." },
  k25: { name: "The jewel house", sign: "THE JEWEL HOUSE", bag: ["case of jewels", "cases of jewels"], wall: ["#3a1420", "#7d2b40", "#5a1d2f"], trim: "#1c0b12", floor: ["#241418", "#c9b68a"], loot: "#ffd76a", rope: "#7a1128", note: "Crowns, orbs and a great deal of velvet, behind one very old door." }
};
export const bigOf = city => BIG[city] || BIG.k20;
export function prepOf(H, city = H.city) { const P = H.prep && typeof H.prep === "object" && !Array.isArray(H.prep) ? H.prep : H.prep = {}; if (!P[city] || typeof P[city] !== "object") P[city] = {}; return P[city]; }
export const have = (H, city) => Object.keys(PREP).filter(k => prepOf(H, city)[k]), ready = (H, city) => have(H, city).length >= NEED, missing = (H, city) => Object.keys(PREP).filter(k => !prepOf(H, city)[k]);
// what the chase is told, or null
export const bigSetup = H => H.big && H.job === "bank" && ready(H) ? { city: H.city, have: have(H) } : null;
// after a job in that city that was won. Gives back what it brought: { got, left (how many more), done }
export function prepared(H, city, job, big) { const P = prepOf(H, city); if (big) { H.prep[city] = {}; H.bigs = (H.bigs || 0) + 1; H.big = false; return { done: true }; } if (!PREP[job] || P[job]) return null; P[job] = 1; return { got: job, left: Math.max(0, NEED - have(H, city).length) }; }
