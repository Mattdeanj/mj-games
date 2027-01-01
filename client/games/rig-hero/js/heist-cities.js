// The cities you can pull a job in, and all the game has to know about each. Another city is another line here: the job board, the planning
// table, the posters, the friends' rooms, Cruise and Race in the Heist menu and which menu the map is in all go by this table. What its map
// must have: docs/rig-hero.md, "A new city for the heists".
//   key     the map's id, data/<id>                      room    the id of its room for friends, same ground (k99 downward; a number of its own)
//   name    what it is called                            dept    what its police cars say (made up)      style  "east": the police livery of Boston
//   short   under its name on a small key                sub     a few words about its streets
// Taken: k22 and k95 for New York.
export const CITIES = {
  k20: { name: "Salt Lake City", room: "k97", dept: "WASATCH METRO", short: "room to run", sub: "wide streets, room to run" },
  k21: { name: "Boston", room: "k96", dept: "HARBOR DISTRICT", style: "east", short: "tight corners", sub: "narrow streets, tight corners" },
  k22: { name: "New York", room: "k95", dept: "HUDSON METRO", style: "east", short: "crowds and towers", sub: "long avenues, one-way side streets, a park to cut through" },
  k23: { name: "Los Angeles", room: "k94", dept: "PACIFIC DIVISION", short: "long boulevards", sub: "long boulevards, a pier, a river bed" }
};
// the rooms: { id of the room: [id of the map, what the room is called] }
export const HEISTS = Object.fromEntries(Object.entries(CITIES).map(([id, c]) => [c.room, [id, "Heist in " + c.name]]));
