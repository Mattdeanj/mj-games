/* Mud, Steel, and Glory: game data (trails, gear, rigs, states).
   UMD: `MSGData` in the browser, module.exports in Node (server + tests).
   Rules come from docs/mud-steel-glory-rules.md (the owner's prototype). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MSGData = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Terrain codes: R rock, S sand, W water, N snow, M mud. Every trail stage has one (owner, 2026-12-05);
  // P (plain) is kept only so old saves still render.
  var TERRAIN = {
    P: { id: "P", name: "Plain", icon: "·" },
    R: { id: "R", name: "Rock", icon: "⛰" },
    S: { id: "S", name: "Sand", icon: "∴" },
    W: { id: "W", name: "Water", icon: "≈" },
    N: { id: "N", name: "Snow", icon: "❄" },
    M: { id: "M", name: "Mud", icon: "◍" }
  };

  // A trail print that shows each terrain, for obstacles (which have no art of their own).
  var TERRAIN_ART = { R: "t36", W: "t23", S: "t17", N: "t9", M: "t28", P: "t5" };

  // Terrain-response modes on the rig card. Slippery covers snow and water.
  var MODES = [
    { id: "auto", name: "Auto", matches: [] },
    { id: "slippery", name: "Slippery", matches: ["N", "W"] },
    { id: "mud", name: "Mud", matches: ["M"] },
    { id: "sand", name: "Sand", matches: ["S"] },
    { id: "rock", name: "Rock", matches: ["R"] }
  ];

  // 48 contiguous states. Neighbours share a border (corner touches don't count).
  var STATES = {
    AL: ["Alabama", "FL GA MS TN"], AZ: ["Arizona", "CA NV UT NM"], AR: ["Arkansas", "LA MS MO OK TN TX"],
    CA: ["California", "AZ NV OR"], CO: ["Colorado", "KS NE NM OK UT WY"], CT: ["Connecticut", "MA NY RI"],
    DE: ["Delaware", "MD NJ PA"], FL: ["Florida", "AL GA"], GA: ["Georgia", "AL FL NC SC TN"],
    ID: ["Idaho", "MT NV OR UT WA WY"], IL: ["Illinois", "IN IA KY MO WI"], IN: ["Indiana", "IL KY MI OH"],
    IA: ["Iowa", "IL MN MO NE SD WI"], KS: ["Kansas", "CO MO NE OK"], KY: ["Kentucky", "IL IN MO OH TN VA WV"],
    LA: ["Louisiana", "AR MS TX"], ME: ["Maine", "NH"], MD: ["Maryland", "DE PA VA WV"],
    MA: ["Massachusetts", "CT NH NY RI VT"], MI: ["Michigan", "IN OH WI"], MN: ["Minnesota", "IA ND SD WI"],
    MS: ["Mississippi", "AL AR LA TN"], MO: ["Missouri", "AR IL IA KS KY NE OK TN"], MT: ["Montana", "ID ND SD WY"],
    NE: ["Nebraska", "CO IA KS MO SD WY"], NV: ["Nevada", "AZ CA ID OR UT"], NH: ["New Hampshire", "ME MA VT"],
    NJ: ["New Jersey", "DE NY PA"], NM: ["New Mexico", "AZ CO OK TX"], NY: ["New York", "CT MA NJ PA VT"],
    NC: ["North Carolina", "GA SC TN VA"], ND: ["North Dakota", "MN MT SD"], OH: ["Ohio", "IN KY MI PA WV"],
    OK: ["Oklahoma", "AR CO KS MO NM TX"], OR: ["Oregon", "CA ID NV WA"], PA: ["Pennsylvania", "DE MD NJ NY OH WV"],
    RI: ["Rhode Island", "CT MA"], SC: ["South Carolina", "GA NC"], SD: ["South Dakota", "IA MN MT NE ND WY"],
    TN: ["Tennessee", "AL AR GA KY MS MO NC VA"], TX: ["Texas", "AR LA NM OK"], UT: ["Utah", "AZ CO ID NV WY"],
    VT: ["Vermont", "MA NH NY"], VA: ["Virginia", "KY MD NC TN WV"], WA: ["Washington", "ID OR"],
    WV: ["West Virginia", "KY MD OH PA VA"], WI: ["Wisconsin", "IL IA MI MN"], WY: ["Wyoming", "CO ID MT NE SD UT"]
  };
  var states = {};
  Object.keys(STATES).forEach(function (k) {
    states[k] = { id: k, name: STATES[k][0], adj: STATES[k][1].split(" ") };
  });

  // Trails: [state, name, difficulty, "stage list"] — stage = target + terrain letter.
  // Rock vs plain still to be confirmed per trail (see the rules doc).
  var TRAILS = [
    ["AL", "Switchback to “Who's Your Daddy”", 6, "31R 32M 29R"],
    ["AL", "Uphill Both Ways", 6, "30M 31R 32R"],
    ["AZ", "Backway to Crown King", 7, "39S 38S 41R 41R"],
    ["AR", "Fun Run", 5, "30M 31R 29W"],
    ["CA", "Dusy Ershim", 9, "47R 49S 51R 50S 52R"],
    ["CA", "Gold Mountain", 6, "27S 30R 32S"],
    ["CA", "Holcomb Creek", 8, "40R 38S 41W 43R"],
    ["CA", "The Rubicon Trail", 10, "53R 48W 50R 49S 51N"],
    ["CO", "Black Bear Pass", 6, "30N 32N 30R"],
    ["CO", "Holy Cross", 10, "50N 52R 48N 51N 53R"],
    ["FL", "Tread Lightly 4WD Way", 3, "20M 21S"],
    ["GA", "Beasley Knob", 4, "21R 22M"],
    ["IN", "Badlands Adventure Trail", 5, "29M 31R 30W"],
    ["KS", "Rattlesnake Alley", 4, "22R 19M"],
    ["KY", "Turkey Bay", 5, "31S 29M 30R"],
    ["MD", "Wolf Den Run", 2, "17R"],
    ["MI", "Holly Oaks ORV Park", 2, "18S"],
    ["MN", "Mesabi Mountain ORV Trail", 5, "30R 28S 29S"],
    ["MO", "Guard Rail", 6, "32R 31S 28M"],
    ["MO", "Pee Wee's Crossing", 5, "27W 30M 28R"],
    ["MT", "Black Tail Wild Bill Trail", 8, "40R 38N 41N 40M"],
    ["NV", "Rocky Gap", 6, "30R 28S 32R"],
    ["NH", "Jericho Mountain 4x4 Trail", 7, "37W 40R 38M 42N"],
    ["NC", "Dickey Bell Trail", 6, "29M 30R 31M"],
    ["OR", "Firebreak", 7, "39W 39N 41R 40M"],
    ["PA", "Crawl Daddy", 5, "30R 32R 30M"],
    ["PA", "Barney Rubble", 7, "42W 40S 38R 40S"],
    ["SC", "Gulches Off-road Vehicle Park", 4, "23M 24M"],
    ["TN", "Panther Rock Trail", 4, "22R 22M"],
    ["TN", "Trail #26", 5, "31M 30R 29M"],
    ["TX", "Black Gap 4x4 Trail", 6, "33S 27R 31S"],
    ["TX", "Hidden Falls Adventure Park", 7, "41R 39W 39R 41W"],
    ["UT", "Fins and Things", 6, "33S 30R 32R"],
    ["UT", "Hell's Revenge", 9, "50R 52R 48S 53R 49S"],
    ["UT", "Poison Spider", 8, "41R 42S 39S 40R"],
    ["UT", "Pritchett Canyon", 10, "53R 50S 53R 52S 51R"],
    ["UT", "Top of the World", 8, "38R 39R 40S 41R"],
    ["VA", "Peters Mill Run", 3, "22M 23R"],
    ["WV", "Bearwallow", 2, "18R"],
    ["WI", "Rock Crawler", 6, "32R 33R 32R"]
  ];
  var trails = TRAILS.map(function (t, i) {
    return {
      id: "t" + (i + 1),
      art: "assets/trails/t" + (i + 1) + ".webp",
      state: t[0],
      name: t[1],
      difficulty: t[2],
      stages: t[3].split(" ").map(function (s) {
        var m = /^(\d+)([A-Z]?)$/.exec(s);
        return { target: Number(m[1]), terrain: m[2] || "P" };
      })
    };
  });
  trails.forEach(function (t) {
    states[t.state].trails = (states[t.state].trails || []).concat(t.id);
  });
  Object.keys(states).forEach(function (k) {
    states[k].trails = states[k].trails || [];
    states[k].kind = states[k].trails.length ? "trail" : "obstacle";
  });

  // Gear cards. `when`: "attempt" = during a roll, "any" = any time on your turn,
  // "fail" = offered at the moment you would fail.
  var GEAR = [
    ["re-gear-kit", "Re-Gear Kit", "Two extra selective rerolls per obstacle or stage this turn, on top of what 4H or 4L gives.", "attempt"],
    ["portal-axels", "Portal Axles", "This turn, all dice d8 or under become d10s.", "attempt"],
    ["traction-boards", "Traction Boards", "Roll an additional d10 in any terrain this turn.", "attempt"],
    ["air-lockers", "Air Lockers", "Roll an additional d20 in any terrain this turn.", "attempt"],
    ["beadlock-wheels", "Beadlock Wheels", "Roll 4 additional d4 for your attempt, and for damage if you fail.", "attempt"],
    ["coilovers", "Coilovers", "+4 on every roll this turn.", "attempt"],
    ["mud-tires", "Mud Tires", "Roll a d20 in mud this turn.", "attempt"],
    ["limited-slip-differential", "Limited Slip Differential", "Roll a d20 in sand this turn.", "attempt"],
    ["40s-with-a-lift", "40s With a Lift", "Roll a d20 on rock this turn.", "attempt"],
    ["snorkel", "Snorkel", "Roll a d20 in water this turn.", "attempt"],
    ["studded-tires", "Studded Tires", "Roll a d20 in snow this turn.", "attempt"],
    ["winch", "Winch", "Instead of failing, you get past the obstacle or stage.", "fail"],
    ["shovel", "Shovel", "Instead of failing, reattempt the obstacle or stage.", "fail"],
    ["spare-tire", "Spare Tire", "Remove 10 damage from your rig.", "any"],
    ["zip-ties", "Zip Ties", "Your damage doesn't count against your rolls this turn.", "any"],
    ["roll-cage", "Roll Cage", "Take only half the rolled damage this turn (odd counts round up to even first).", "any"],
    ["skid-plates", "Skid Plates", "You take at most 3 damage this turn.", "any"],
    ["spotter", "Spotter", "No close-call or bump damage this turn. Failed attempts still roll damage.", "any"],
    ["v8-swap", "V8 Swap", "Take two additional actions this turn.", "any"],
    ["gas-cans", "Gas Cans", "Up to three moves are free this turn.", "any"],
    ["drone-survey", "Drone Survey", "Peek at 3 hidden obstacles anywhere on the map. Only you see them.", "any"],
    ["rooftop-tent", "Rooftop Tent", "Trade this card for an opponent's gear card of your choice. They draw a new one.", "any"],
    ["tow-strap", "Tow Strap", "Tether an opponent in your state until your next turn: when either of you moves, the other is dragged along.", "any"]
  ];
  var TERRAIN_GEAR = { "mud-tires": "M", "limited-slip-differential": "S", "40s-with-a-lift": "R", "snorkel": "W", "studded-tires": "N" };
  var GEAR_GROUP = {
    "re-gear-kit": "dice", "portal-axels": "dice", "traction-boards": "dice", "air-lockers": "dice", "beadlock-wheels": "dice", "coilovers": "dice",
    "mud-tires": "terrain", "limited-slip-differential": "terrain", "40s-with-a-lift": "terrain", "snorkel": "terrain", "studded-tires": "terrain",
    "winch": "save", "shovel": "save",
    "spare-tire": "damage", "zip-ties": "damage", "roll-cage": "damage", "skid-plates": "damage", "spotter": "damage",
    "v8-swap": "move", "gas-cans": "move", "drone-survey": "move",
    "rooftop-tent": "rival", "tow-strap": "rival"
  };
  var gear = {};
  GEAR.forEach(function (g) {
    gear[g[0]] = { id: g[0], name: g[1], text: g[2], when: g[3], terrain: TERRAIN_GEAR[g[0]] || null, group: GEAR_GROUP[g[0]], art: "assets/gear/prints/" + g[0] + ".webp" };
  });

  var RIGS = [
    ["willys-mb", "Willys MB", "1941"], ["toyota-fj40", "Toyota FJ40 Land Cruiser", "1960s"],
    ["chevy-k5", "Chevy K5 Blazer", "1970s"], ["defender-classic", "Land Rover Defender", "Classic"],
    ["toyota-older", "Toyota Land Cruiser 80", "1990s"], ["humvee", "AM General Humvee", "HMMWV"],
    ["jeep-wrangler-jl", "Jeep Wrangler", "Rubicon 392", "wrangler-392"],
    ["ford-bronco", "Ford Bronco", "Raptor", "bronco-raptor"],
    ["toyota-trd-pro", "Toyota 4Runner", "TRD Pro"], ["lexus-gx", "Lexus GX 550", "Overtrail"],
    ["suzuki-jimny", "Suzuki Jimny", "Sierra"], ["mercedes-g-class", "Mercedes-AMG G 63", "G-Class"],
    ["defender-new", "Land Rover Defender", "110 OCTA"], ["rivian-r1t", "Rivian R1T", "Electric"],
    ["gmc-hummer-ev", "GMC Hummer EV", "Pickup"], ["cybertruck", "Tesla Cybertruck", "Electric"]
  ];
  // Print filenames are independent of the saved/online player IDs.
  var rigs = RIGS.map(function (r) {
    return { id: r[0], name: r[1], trim: r[2], illustrated: true, art: "assets/rigs/" + (r[3] || r[0] + "-print") + ".webp" };
  });

  return {
    TERRAIN: TERRAIN, TERRAIN_ART: TERRAIN_ART, MODES: MODES, states: states, trails: trails, gear: gear, gearIds: GEAR.map(function (g) { return g[0]; }), rigs: rigs,
    COLORS: ["#e0a33a", "#4fa3c7", "#c75a4f", "#7fb069"],
    TC: { "2H": { actions: 6, rerolls: 0 }, "4H": { actions: 4, rerolls: 1 }, "4L": { actions: 2, rerolls: 2 } },
    TIRE_D4: { H: 1, M: 2, L: 3 },
    REPAIR: 4,
    // owner, 2026-12-06: start anywhere east of the Mississippi (was New England only), then work west
    START_STATES: ["AL", "CT", "DE", "FL", "GA", "IL", "IN", "KY", "ME", "MD", "MA", "MI", "MS", "NH", "NJ", "NY", "NC", "OH", "PA", "RI", "SC", "TN", "VT", "VA", "WV", "WI"]
  };
});
