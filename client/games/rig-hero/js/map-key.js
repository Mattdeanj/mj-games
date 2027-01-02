// The key that opens the map from above (js/city-map.js, js/play-map.js, js/road-map.js). It is Q, but Q is already the left web of the
// web slinger and the way down of whatever flies with E and Q: for those it is M, which is the terrain mode of things on wheels.
export const mapLetter = rig => rig.slinger || rig.tracks && rig.tracks.rotor && !rig.tracks.wings ? "M" : "Q";

// The Map button's key cap, and the listener. Returns the listener, which the map takes off again when it goes.
export function mapKey(game, map, button) {
  const letter = game.mapKey = mapLetter(game.rig), cap = document.createElement("kbd"); cap.textContent = letter; button.append(cap);
  const down = e => {
    if (e.code === "Key" + letter && !e.repeat && !game.done) { if (letter === "M") e.stopPropagation(); map.toggle(); }
    else if (e.code === "Escape" && map.open) { e.stopPropagation(); map.toggle(); }
  };
  addEventListener("keydown", down, true); return down;
}
