// How far each rig's body reaches from its centre of mass, on its own tires and springs: ahead, behind, and to the side, in m.
// Measured off the models themselves (js/rig-model.js) between bumper and door height, spare wheel and flares too, mirrors not.
// js/contact.js stops rigs where these end, so that metal meets metal. `node tests/bodies.mjs` measures them again and says
// which row is out; a rig without a row goes by its catalogue length and width.
export const BODY = {
  "willys-mb": [1.54, 1.85, 0.77],
  "toyota-fj40": [1.75, 2.28, 0.82],
  "chevy-k5": [2.17, 2.54, 1],
  "chevy-c10": [2.26, 2.77, 1],
  "defender-classic": [1.85, 2.22, 0.89],
  "toyota-older": [2.28, 2.55, 0.96],
  "humvee": [2.26, 2.43, 1.05],
  "jeep-wrangler-jl": [2.25, 2.83, 0.96],
  "ford-bronco": [2.34, 2.84, 1.09],
  "toyota-trd-pro": [2.34, 2.64, 1.03],
  "lexus-gx": [2.34, 2.67, 1],
  "suzuki-jimny": [1.8, 2.03, 0.82],
  "mercedes-g-class": [2.27, 2.62, 1.01],
  "defender-new": [2.32, 2.79, 1.02],
  "rivian-r1t": [2.55, 2.92, 1.02],
  "gmc-hummer-ev": [2.63, 2.87, 1.1],
  "cybertruck": [2.79, 3.02, 1.04],
  "ineos-grenadier": [2.27, 2.71, 0.96],
  "ford-ranger-raptor": [2.47, 2.91, 1.04],
  "ford-f150-raptor-r": [2.82, 3.16, 1.11],
  "toyota-supra-mk4": [2.15, 2.32, 1],
  "cherry-bomb": [2.33, 2.57, 1.04],
  "hitch": [2.62, 3.06, 1.03],
  "tumbler": [2.09, 2.76, 1.27],
  "aston-db5": [2.38, 2.48, 0.85],
  "tesla-roadster": [2.24, 2.22, 1],
  "delorean": [2.18, 2.07, 1.03],
  "grave-digger": [2.44, 2.56, 0.94],
  "unimog": [2.92, 3.03, 1.16],
  "dune-buggy": [1.69, 1.69, 0.96],
  "audi-quattro-s1": [2.03, 2.28, 0.96],
  "lancia-delta-s4": [2.09, 1.93, 0.94],
  "red-bull-rb1": [2.65, 1.94, 0.71],
  "porsche-gt3-rs": [2.31, 2.26, 1.03],
  "corvette-zr1x": [2.39, 2.31, 1.08],
  "m1-abrams": [4.02, 4.27, 1.84],
  "bulldozer": [4.26, 3.29, 2.2],      // (with its blade carried low)
  "excavator": [2.64, 2.22, 1.79],      // (its tracks and house: the arm is over the top of this)
  "apache": [5.55, 9.35, 0.75],      // (by hand: fuselage and tail. The wings and the rotor pass over things)
  "coppersmith": [4.36, 4.24, 1.26],      // the truck; the robot has its own (`body` of its row, js/rigs.js)
  "ibex-walker": [1.15, 1.0, 1.2],      // (by hand: its legs, which move, under a cab that reaches a little further)
  "utahraptor": [1.3, 0.9, 0.38],
  "princess": [1.3, 0.95, 0.35],      // (chest to quarters: the neck and the head pass over what they meet)
  "cowboy": [1.3, 0.95, 0.35],
  "hippo": [1.95, 1.4, 0.62],
  "crocodile": [1.7, 1.9, 0.36],
  "tamarack": [4.1, 3.1, 2.6],      // (by hand, as the T-Rex: shoulders and hips; the arms swing outside it)
  "caldera": [3.6, 2.8, 2.9],       // (the same way: chest and hips, the wings folded over them)
  "undertow": [3, 3.1, 2.1],      // (by hand: chest to the root of the tail; its neck and the rest of its tail pass over)
  "t-rex": [2.6, 1.9, 0.9],      // (by hand: the chest and the hips; its neck and its tail pass over whoever is there)
};
