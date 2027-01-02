// The cities you can pull a job in, and all the game has to know about each. Another city is another line here: the job board, the planning
// table, the posters, the friends' rooms, Cruise and Race in the Heist menu and which menu the map is in all go by this table. What its map
// must have: docs/rig-hero.md, "A new city for the heists".
//   key     the map's id, data/<id>                      room    the id of its room for friends, same ground (k99 downward; a number of its own)
//   name    what it is called                            dept    what its police cars say (made up)      style  "east": the police livery of Boston
//   short   under its name on a small key                sub     a few words about its streets
//   pay     how much more a job brings there       run     how much of the way to the far end of town the safe houses are, where that is a long way
//   hide    how much longer they look for you (owner, 2027-01-01: "the bigger cities should have the further away hideouts ... you can get more
//           money from those bigger cities with the bigger banks, but you have a much further way to drive with the police on your tail")
//   shape   where a town is not one square: its boxes, [x0, z0, x1, z1] in metres, as `shape` in tools/rig-hero/cities.json (js/edge.js keeps everyone in them)
// Taken: k22 and k95 New York, k23 and k94 Los Angeles, k24 and k93 Paris, k25 and k92 London.
export const CITIES = {
  k20: { name: "Salt Lake City", room: "k97", dept: "WASATCH METRO", short: "room to run", sub: "wide streets, room to run", pay: 1.2 },
  k21: { name: "Boston", room: "k96", dept: "HARBOR DISTRICT", style: "east", short: "tight corners", sub: "narrow streets, tight corners", pay: 1 },
  k22: { name: "New York", room: "k95", dept: "HUDSON METRO", style: "east", short: "crowds and towers", sub: "bigger banks, and a long way out through the avenues", pay: 1.8, run: 0.84, hide: 1.25 },
  k23: { name: "Los Angeles", room: "k94", dept: "PACIFIC DIVISION", short: "long boulevards", sub: "the biggest money, and the longest way to the safe house", pay: 2, run: 0.84, hide: 1.25 },
  k24: { name: "Paris", room: "k93", dept: "SEINE DIVISION", style: "east", short: "boulevards and back streets", sub: "grand avenues, narrow back streets and a river to cross", pay: 2, run: 0.84, hide: 1.25, shape: [[-2304, -384, 0, 1920], [0, -640, 2688, 768], [-128, -1152, 768, -640], [0, 768, 256, 1536]] },
  k25: { name: "London", room: "k92", dept: "THAMES CONSTABULARY", style: "london", short: "drive on the left", sub: "winding streets, bridges over the Thames, and everyone drives on the left", pay: 1.9, run: 0.5, hide: 1.25 }
};
// the rooms: { id of the room: [id of the map, what the room is called] }
export const HEISTS = Object.fromEntries(Object.entries(CITIES).map(([id, c]) => [c.room, [id, "Heist in " + c.name]]));
