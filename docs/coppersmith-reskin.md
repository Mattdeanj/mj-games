# Giving the Coppersmith a new body

For the artist or modeller who redesigns him. It says what may change freely, what has to keep its name and place, and how to look at the result. You should not need to open the combat code.

The short version:

1. Draw the new pieces in `tools/rig-hero/rigs/coppersmith.mjs` (or in any 3D program), with the same piece names, each drawn where it sits **in the truck**.
2. If joints or pieces move, change their numbers in `client/games/rig-hero/js/coppersmith-pose.js`.
3. If hands or forearms change shape, move the mounts in `client/games/rig-hero/js/coppersmith-attachments.js`.
4. Colours, metals and glow of the weapons: `LOOK` in `client/games/rig-hero/js/coppersmith-weapons.js`. Their shapes: `client/games/rig-hero/js/coppersmith-weapon-models.js`.
5. Look at it with `tools/rig-hero/coppersmith-studio.mjs`, then run the checks at the end of this page.

Do not rename the rig's id, `coppersmith`. Saves, garages, online games and the robot's own row (`BOT` in `js/rigs.js`) all go by it. He must stay an original design: no film or toy robot's shapes, name, face, markings or colours.

## Which file holds what

All under `client/games/rig-hero/js/` unless it says otherwise.

| File | What is in it | Yours to change? |
| --- | --- | --- |
| `tools/rig-hero/rigs/coppersmith.mjs` | Draws every solid and saves `models/coppersmith.glb` | Yes |
| `coppersmith-pose.js` | Joints (`BONES`), where each piece goes and when (`PARTS`), the cannon arm (`SHOOT`) | Yes, with care |
| `coppersmith-attachments.js` | `ATTACH`: the named mounts for weapons, effects and sounds | Yes |
| `coppersmith-weapons.js` | `LOOK` and `FIT` (looks), `SHAPE` (length and width, shared with the blows), `MOVES`, `SHIELD`, `HOOK` and the rest (the fight) | `LOOK` and `FIT` freely. `SHAPE` changes reach. Leave the rest |
| `coppersmith-weapon-models.js` | The weapons' geometry, how each one unfolds, their two materials | Yes |
| `coppersmith-weapon-fx.js` | Trails, waves, rings, sparks, cables, the glow on the ground | Yes |
| `coppersmith-weapon-audio.js` | Sounds, made in code | Yes |
| `coppersmith-moves.js` | Stances and attack poses (`STANCE`, `CLIPS`, `DRAWS`), and the two-bone arm solver | Poses yes. A pose is also what hits: the blow follows the weapon |
| `coppersmith-model.js` | Joins the pieces into one mesh per finish, legs, calls the rest | Seldom |
| `coppersmith-combat.js`, `coppersmith-wheel.js`, `coppersmith-body.js`, `coppersmith.js` | The fight, the controls, the legs, the change | No |
| `derby-core.js` (`WEAPONS`) | What a hit does | No |

Nothing in the last two rows knows a colour, a mesh or a material. Nothing in the drawing files knows a damage number.

## Coordinates

- Metres, kilograms, seconds. Angles in degrees in every table.
- Y is up. The nose, and the robot's front, look toward **-Z**. His right is **+X**.
- Truck: the ground is Y = 0 under the tires; the origin is midway between the axles' ends on the centre line.
- Robot: the ground is Y = 0 under his feet. He stands about 7.3 m tall, arms hanging straight down. This is the **rest pose**, and every number in `BONES`, `PARTS[..].q` and `ATTACH` is given in it.
- The left side is a mirror image in X. Only right-hand pieces are drawn.

## Joints

Fifteen in all. `js/coppersmith-pose.js`, `BONES`, positions of the right side in the rest pose:

| Bone | Hangs from | Where it turns (x, y, z) |
| --- | --- | --- |
| `pelvis` | the ground | 0, 3.95, 0 |
| `chest` | `pelvis` | 0, 4.45, 0 |
| `head` | `chest` | 0, 6.30, -0.10 |
| `uarm`, `uarmL` | `chest` | 1.72, 5.85, 0 |
| `farm`, `farmL` | `uarm` | 1.86, 4.60, 0 |
| `hand`, `handL` | `farm` | 1.86, 3.05, 0 |
| `thigh`, `thighL` | `pelvis` | 0.72, 3.85, 0 |
| `shin`, `shinL` | `thigh` | 0.72, 2.30, 0 |
| `foot`, `footL` | `shin` | 0.72, 0.42, 0.05 |

A name ending in `L` is the left one. All of them must exist. The bones' own axes in the rest pose are the robot's axes. Turns are applied in the order Y, X, Z.

- **Elbows and knees are hinges.** Every piece is stiff; nothing bends or stretches. Leave room round a joint for about 140 degrees at the elbow and 110 at the knee.
- The arms are solved from where the hand has to be. Upper arm 1.26 m, forearm 1.55 m: `coppersmith-moves.js` reads both from `BONES`. Much shorter arms will not reach the far end of a two-handed swing; the sword is then held closer in, and the left hand still stays on it.
- The legs' lengths are written in three places that must agree: `BONES`, `HIP` `KNEE` `ANKLE` at the top of `coppersmith-model.js`, and `tracks` in `BOT` in `js/rigs.js` (`hip`, `hipX`, `thigh`, `shin`, `ankle`). That last one is physics: change it only if the legs really change length, and run `tests/coppersmith.mjs`.

## Pieces of the model

`models/coppersmith.glb` must have a node for each of these, under any parent, found by exact name:

- One of each: `Core` `Pelvis` `SleeperLow` `SleeperTop` `Cab` `Nose` `Belt` `Head` `Barrel`
- Right-hand ones, mirrored by the game (`two: true`): `Door` `Mirror` `Shoulder` `UpperArm` `Forearm` `WheelF` `Hood` `Hand` `Knuckle` `Canister` `Stack` `Thigh` `Shin` `WheelM` `WheelR` `Foot` `ToeOut` `ToeIn`

A missing one stops the model with "The Coppersmith has no ...". To add a piece, draw a node and give it a row in `PARTS`. To drop one, delete its row. What is not in `PARTS` is not drawn.

**Each piece is drawn where it sits in the truck**, at its true place, not at its own origin. Parts of the truck that touch may not overlap, or the surfaces flicker. Children's meshes may be split by material in any way: everything under the node moves together.

`Hand` is a closed fist. `Hand`'s hole for a handle runs along the robot's X axis in the rest pose, at the `grip` mount below. `Knuckle` is the plate over it.

## Materials

The game joins all pieces that share a material **name** into one draw, so few names is fast. There are 18 now:

`Frame` `Slate` `Copper` `Shadow` `Chrome` `Plate` `Aged` `Paint` `Rubber` `Trim` `Tail` `Pane` `Daylight` `Lens` `Marker` `Leather` `Cabin` `Forge`

Three are spoken to by name, and need to exist:

- `Paint`: what the garage's paint colours change.
- `Tail`: glows when he brakes.
- `Forge`: the hot parts (visor, cannon). Its glow rises while he changes and while the cannon loads.

`Shadow` is the soft baked shade. Vertex colours are kept, and multiply the material. Textures are not used: the joined meshes carry no texture coordinates. If the new design needs them, `merge` in `coppersmith-model.js` has to copy `uv` as well.

## The change from truck to robot

`PARTS` in `coppersmith-pose.js`, one row a piece:

```
Forearm: { two: true, p: [0.72, 1.3, -2.3], q: [1.9, 4.6, 0], r: [-90, 0, 0], bone: "farm", t: [0.05, 0.7], via: [0.9, 0.2, -0.7] }
```

- `p` the piece's **pivot in the truck**, `q` where that same point lands in the standing robot's rest pose.
- `r` how it is turned on the way, x then y then z. `[90, 0, 0]` is the truck reared up on its tail: nose to the sky, belly to the front.
- `bone` what it rides on once it is there.
- `t` when it moves, as shares of the change: 0 the truck, 1 the robot. The change takes 2.1 s.
- `via` how far out it swings at the middle of its way, so that pieces do not pass through each other.
- `ride` until its own time comes it goes along with that piece (the fists come out of the forearms).

Pieces never change size. Weapons are put away before he folds up, and he cannot draw one until he stands.

## Mounts

`ATTACH` in `coppersmith-attachments.js`. Everything that is fixed to him asks for its mount by name: what is drawn, what hits, the trail, the sparks and the sound. Move a mount and all of them move.

| Mount | Bone | For |
| --- | --- | --- |
| `shoulderRight`, `shoulderLeft` | `chest` | the joints |
| `elbowRight`, `elbowLeft` | `farm`, `farmL` | the joints |
| `forearmRight`, `forearmLeft` | `farm`, `farmL` | free, for forearm armour or effects |
| `wristRight`, `wristLeft` | `hand`, `handL` | the joints |
| `handRight`, `handLeft` | `hand`, `handL` | bare fists and the spikes |
| `gripRight`, `gripLeft` | `hand`, `handL` | the middle of a closed fist: swords, and blades held in the hands |
| `bladeRight`, `bladeLeft` | `hand`, `handL` | blades over the fists (the usual way) |
| `bladeArmRight`, `bladeArmLeft` | `farm`, `farmL` | blades along the forearms |
| `hookRight`, `hookLeft` | `farm`, `farmL` | the grappling hooks' launchers |
| `axeEmitter` | `hand` | the thermal axe |
| `shieldMount` | `handL` | the shield |
| `cannonMuzzle` | `farm` | the cannon's mouth |
| `swordStorage` | `pelvis` | the energy sword's hilt, at his left hip |
| `backStorage` | `chest` | the broadsword, across his back |
| `chestCore` | `chest` | the glow in his chest |

Each row is `{ bone, p, r, s, face }`:

- `p` metres, in the rest pose. Left and right are both written out, so they may differ.
- `r` extra turn in degrees, `s` extra size. Leave them out for none.
- `face` how a weapon's own axes lie there. A weapon's **+Y is its tip and +X its cutting edge**.
  - `"grip"`: a handle through the fist, its tip on the thumb's side, its edge down the arm.
  - `"wrist"`: it goes on from the forearm, its tip down the arm, its edge to the back, so that it leads in a chop.
  - `"plain"`: the robot's own axes.

To shift one weapon without moving a mount, use `FIT` in `coppersmith-weapons.js`: `p`, `r` and `s` for each. The blow goes by the mount and by `SHAPE`, and does **not** see `FIT`. So use `FIT` for small corrections, and the mount for real moves.

The cannon is the one exception: the shell leaves from `SHOOT` in `coppersmith-pose.js`, because its arm is aimed by the physics. If the barrel moves, change `SHOOT` and `cannonMuzzle` together.

## The weapons

Every weapon is an entry of `WEAPONS` in `coppersmith-weapon-models.js`:

```
axe: {
  pieces: ["ring", "iris", ...],     // stiff pieces, each one a bone
  build(S, G) { ... },               // draw them once: S takes metal, G takes light
  pose(put, T, o) { ... },           // every frame: where each piece is, o from 0 (put away) to 1 (out)
}
```

All of a weapon's metal is one draw and all of its light another, however many pieces it has. Solids: `S.plate`, `S.rod`, `S.slab`, `S.blade`, and `S.add(piece, metal, geometry, matrix)`, which takes **any** three.js geometry, so a mesh from a file can go in there. Light: `G.lens`, `G.strip`, `G.sheet`.

- `SHAPE` is the one definition of reach. `blade`, `tall`, `long` and so on are read by the drawing; `hit: [from, to, radius]` is the part that hurts, along +Y from the mount. Draw a longer blade by changing `SHAPE`, and change `hit` with it. If only the look changes, leave `SHAPE` alone.
- `LOOK` has the metals (colour, metalness, roughness) and, for each weapon, `hot` (core), `glow` (body), `edge` (rim) and `shine` (brightness).
- Blades of light are three skins in one shader (`fireMat`). The shield's barrier is the same shader.

## What the fight needs from the body

Collisions do **not** read the model. The robot's own body for hits is in `BOT` in `js/rigs.js` (`body`, `wb`, `track`, `roof`, `cg`); how he stands is `tracks` beside it; the truck's are in `RIG.coppersmith`. So a new skin of about the same size needs no change there. Please stay within half a metre of:

- height 7.3 m, shoulders 4.9 m across, closed fists at about 2.7 m when the arms hang
- truck: its present length, width and wheelbase. The tires must meet the ground at Y = 0 where `WHEELS` in `coppersmith-model.js` has them

Weapons are swept: each step the game takes the line from `hit[0]` to `hit[1]`, where the drawn weapon is now and where it was, and looks for what lies between. It works that out from the bones, without the picture, so it is the same for a computer's robot that is out of sight.

## Building the model

Once, from the top of the repository (these tools are not committed):

```
npm install --prefix tools/rig-hero --no-save --package-lock=false three@0.160.0 three-mesh-bvh@0.7.8 gltfpack@0.22.0
```

Then:

```
DRAFT=1 node tools/rig-hero/rigs/coppersmith.mjs      # quick, without the baked shade
COUNT=1 node tools/rig-hero/rigs/coppersmith.mjs      # with a count of triangles
```

It writes `client/games/rig-hero/models/coppersmith.glb` (1.15 MB), through `studio`, `bakeTree` and `pack` in `tools/rig-hero/detail.mjs`. `bakeTree` puts soft shade in the vertex colours, and `pack` compresses with gltfpack (meshopt).

From Blender or another program: export GLB with the names above, +Y up, transforms applied, materials named as above, no skin and no animation. Then compress it, keeping node and material names:

```
npx gltfpack -i new.glb -o client/games/rig-hero/models/coppersmith.glb -cc -kn -km -vpf -vp 16 -vn 12
```

Keep it near the present size. He is drawn on phones, several at a time in a derby. Aim for no more than 18 materials.

## Looking at it

`tools/rig-hero/coppersmith-studio.mjs` uses the game's own model, bones, weapons and physics. Run it with no arguments for every option. All of these work as written:

```
S=tools/rig-hero/coppersmith-studio.mjs

# the change, at 0, 25, 50, 75 and 100 %
node $S /tmp/change.png k=0 k=0.25 k=0.5 k=0.75 k=1

# standing, walking, running, aiming
node $S /tmp/stand.png weapon=cannon walk=3 walk=11 weapon=cannon,aim=30,el=12

# a weapon half out and out, from behind and close
node $S /tmp/draw.png weapon=broad,out=0.5 weapon=broad,view=back weapon=broad,look=hands

# one blow at its beginning, middle and end
node $S /tmp/chop.png weapon=axe,move=chopR,at=start weapon=axe,move=chopR,at=mid weapon=axe,move=chopR,at=end

# the shield up, and struck; a full charge; the three ways to wear the blades
node $S /tmp/shield.png weapon=shield,guard=1 weapon=shield,guard=1,hit=1 weapon=energy,charge=1
node $S /tmp/blades.png weapon=blades,fit=0 weapon=blades,fit=1 weapon=blades,fit=2

# a rig over his head, and thrown
node $S /tmp/hold.png foe=jeep-wrangler-jl@4,hold=1,dist=26,up=4.5 foe=jeep-wrangler-jl@4,hold=2,dist=26,up=4.5

# joints (pink) and mounts (blue), and what a sweep passes through
node $S /tmp/bones.png --bones weapon=energy weapon=shield,guard=1,view=right
node $S /tmp/sweep.png --sweep weapon=broad,move=sweepL,at=end,view=top

# the game's light; no background; large
node $S /tmp/game.png --light=game weapon=energy
node $S /tmp/clear.png --clear weapon=broad k=0
node $S /tmp/big.png --w=1600 --h=1600 --scale=2 weapon=energy

# a film (needs ffmpeg)
node $S /tmp/broad.mp4 --secs=4 weapon=broad,do=a+a+a
```

The blows' names are the keys of `MOVES`: `jab cross hookL upper straight`, `chopR chopL axesweep smash`, `slashR slashL stab crossed spin`, `sweepL sweepR fell cleave thrust`, `cutR cutL cutD wave quake`, `bash`.

## Checks

From the top of the repository:

```
node client/games/rig-hero/tests/coppersmith.mjs             # legs, the change, cannon, grab
node client/games/rig-hero/tests/coppersmith-weapons.mjs     # mounts, both hands on the sword, every blow, shield, hooks
node client/games/rig-hero/tests/coppersmith-ui.mjs          # in the game, on a phone, and online
node client/games/rig-hero/tests/models.mjs                  # the model file
```

`coppersmith-weapons.mjs` is the one that notices a mount left behind: it fails if the left hand leaves the sword's grip, or if what hits is not where the weapon is.

## Order of work

1. New pieces with the old names and joints. Look at `k=0` to `k=1` until nothing passes through anything else.
2. `--bones`: the pink joints sit inside the new elbows, knees and wrists; the blue `grip` mounts sit in the middle of the closed fists.
3. Each weapon out, close up (`look=hands`), then move mounts.
4. Each blow at its start, middle and end, for armour that cuts through a weapon or an arm.
5. Colours in `LOOK`.
6. The checks.
