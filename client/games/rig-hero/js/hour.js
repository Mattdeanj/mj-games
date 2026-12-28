// The light outside, from the clock alone: the camp on the home screen (js/camp.js) stands in it.
const PI = Math.PI;
// How high the sun stands now, degrees, from the clock and the date alone: a place at 39 north, the middle of the trails.
export function sunNow(d = new Date()) {
  const year = d.getFullYear(), day = (d - new Date(year, 0, 1)) / 864e5, std = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset()), noon = 12 + (std - d.getTimezoneOffset()) / 60;
  const tilt = -23.44 * Math.cos(2 * PI * (day + 10) / 365) * PI / 180, turn = (d.getHours() + d.getMinutes() / 60 - noon) * 15 * PI / 180, lat = 39 * PI / 180;
  return Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn)) * 180 / PI;
}
export function lightNow(d = new Date()) { const h = sunNow(d), early = d.getHours() < 12; return h < -5 ? "night" : h < 5 ? early ? "morning" : "dusk" : h < 13 ? early ? "morning" : "golden" : "trail"; }
