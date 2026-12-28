// How good the connection to each friend is, for the bars on their name plate and in the Friends sheet (js/friends.js).
// Two things are measured. How evenly a friend's reports come in: 15 a second, whatever carries them. And each driver's own
// round trip to the room server in ms (Net.ms), which goes out with their reports, so everyone sees whose link is the slow one.
const SPAN = 4, LOST = 3;      // seconds looked back over, and without a word before a friend counts as gone quiet
const GAP = [0.7, 0.3], TRIP = [450, 200];      // over the first is one bar, over the second is two
export const WORDS = ["No signal", "Weak", "Fair", "Good"];
const grade = (x, [bad, fair]) => x > bad ? 1 : x > fair ? 2 : 3;
export const tripLevel = ms => ms > 0 ? grade(ms, TRIP) : 0;

export class LinkMeter {
  constructor() { this.at = 0; this.ms = 0; this.gaps = []; }
  // A report came in at t (seconds), with the round trip its sender measured (0: not known).
  heard(t, ms) { if (this.at) this.gaps.push([t, t - this.at]); while (this.gaps.length && this.gaps[0][0] < t - SPAN) this.gaps.shift(); this.at = t; this.ms = ms > 0 ? ms : 0; }
  // 0 to 3 bars, or null before the first report. slow: the longest this device itself stood still lately (s). What came in
  // meanwhile was only read afterwards, and that is not the friend's connection.
  level(t, slow = 0) {
    if (!this.at) return null; const quiet = t - this.at - slow; if (quiet > LOST) return 0;
    let gap = quiet; for (const [at, g] of this.gaps) if (at >= t - SPAN) gap = Math.max(gap, g - slow);
    return Math.min(grade(gap, GAP), this.ms ? grade(this.ms, TRIP) : 3);
  }
}
