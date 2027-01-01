// Distances in words, in the units picked in Settings (Speed: mph or km/h). One place for every menu, card and end screen;
// the driving screen's own small ones (js/hud.js) ask the same setting.
let km = false;
export const setUnits = u => { km = u === "km"; };
export const metric = () => km;
// "7.7 mi" or "12.4 km"; long: "7.7 miles". short: under about 480 m in feet or metres.
export const miles = (m, { long = false, short = false, gap = " " } = {}) => short && m <= 480 ? (km ? Math.round(m / 10) * 10 + gap + "m" : Math.round(m * 3.281 / 50) * 50 + gap + "ft")
  : km ? (m / 1000).toFixed(1) + gap + "km" : (m / 1609.34).toFixed(1) + gap + (long ? "miles" : "mi");
// A height or a climb: "2,140 ft" or "652 m"; to: rounded to that many.
export const feet = (m, to = 1) => (Math.round(m * (km ? 1 : 3.281) / to) * to).toLocaleString("en-US") + (km ? " m" : " ft");
