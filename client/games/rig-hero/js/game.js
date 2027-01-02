import { steady, steadyJson } from "./steady.js";
import { Ties } from "./sling-fx.js";
import { TIED } from "./webbed.js";
import { Ruin } from "./ruin.js";
import { RuinLink } from "./ruin-link.js";
import { sportsBank, warmSports } from "./sports-six.js";
import { SlingPlay } from "./sling-play.js";
import { RangerPlay } from "./ranger-play.js";
// One run of one trail: loads the ground, puts the rig at the trailhead, runs the physics and the rules.
import { BrakeHelp } from "./brake-line.js";
import { AID_MODES, draftOf } from "./road.js";
import * as THREE from "../vendor/three.module.min.js";
import { World } from "./world.js";
import { photo } from "./work.js";
import { Vehicle, TURN_ASSIST_MS } from "./physics.js";
import { trunks } from "./contact.js";
import { Rubs } from "./rub.js";
import { Ambience } from "./ambience.js";
import { TrailScore, lineFor, added } from "./trail-score.js";
import { RockMarks } from "./rock-marks.js";
import { is392, warm392 } from "./wrangler-sound.js";
import { warmV6, isRaptorV6 } from "./raptor-sound.js";
import { RIG, PRESSURES, engineOf } from "./rigs.js";
import { MODES, MUD, ASPHALT } from "./surfaces.js";
import { TerrainView, PALETTES } from "./terrain-view.js";
import { buildRig, loadRig, shareKit } from "./rig-model.js";
import { plainDrivers } from "./driver.js";
import { mend, swing } from "./mechanic.js";
import { Cannon, SWING } from "./cannon.js";
import { Swipe } from "./crosshair.js";
import { Digs } from "./digger-ui.js";
import { Forms } from "./coppersmith.js";
import { Hunt } from "./beast-ui.js";
import { nose } from "./nose.js";
import { footfalls } from "./walker.js";
import { POD } from "./rigs.js";
import { Coach, crawlName, hairpins, beforeBend } from "./coach.js";
import { Convoy, STRAP_REACH } from "./convoy.js";
import { Jobs } from "./recovery-jobs.js";
import { laid } from "./qbranch.js";
import { Heist } from "./heist.js";
import { Hunted, seedOf } from "./hunted.js";
import { Race, RESET_HOLD, SPOT_HOLD } from "./race.js";
import { RemoteRig, pack, SEND_HZ } from "./remote.js";
import { PIT, HUNT, groundOf } from "./net.js";
import { CITIES, HEISTS } from "./heist-cities.js";
import { RoomHeist } from "./heist-net.js";
import { tripLevel } from "./link.js";
import { Pace } from "./pace.js";
import { Feel } from "./feel.js";
import { setDown } from "./set-down.js";
import { leanHud } from "./hud-lean.js";
import { Grime } from "./grime.js";
import { Gadgets } from "./gadgets.js";
import { Alive } from "./alive.js";
import { Wrecker } from "./wrecker.js";
import { NATURAL } from "./natural.js";
import { SunCascade } from "./sun-cascade.js";
import { Post } from "./post.js";
import { Night } from "./night.js";
const CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;   // no rebound in the body nod
const AIR_DOWN = 0.8, AIR_UP = 1.4;        // seconds to change tyre pressure, on the move
const NOD_BASE = 0.25, NOD_LOOSE = 1.7, NOD_HZ = 1.5, NOD_DAMP = 0.4;   // extra body pitch: degrees per g (plus this much for the loosest rig), the hinge's rate (Hz) and damping
const NITRO_SECS = 6, NITRO_COOL = 60;
const RAIL_BOUNCE = 0.15, RAIL_RUB = 0.35;      // a guard rail: how much of the hit comes back, and how hard it scrapes
const ZOOM_MIN = 0.5, ZOOM_MAX = 2.6;      // pinch: half to about two and a half times the usual camera distance
import { Track } from "./track.js";
import { RaceDay } from "./raceday.js";
import { Antarctica } from "./antarctica.js";
import { City } from "./city.js";
import { Drag } from "./drag.js";
import { Arena, rearSteerKey } from "./arena.js";
import { gunLabel, extras } from "./pad-map.js";
import { Derby } from "./derby.js";
import { ceiling } from "./derby-core.js";
import { Brawl, CALL } from "./brawl.js";
import { Husk, leave, pod, remake, Stock } from "./batpod.js";
import { Harm } from "./harm.js";
import { Playground } from "./playground.js";
import { Habitat } from "./habitat.js";
import { Town } from "./town.js";
import { HillShade } from "./hill-shade.js";
import { Reflection } from "./reflect.js";
import { copyState, copyGround, still } from "./same-spot.js";
import { buildSky, SKIES, SNOWFALL, Forest, Grass, Rocks, buildWater, TrackMap, Weather, Markers, Particles, wheelSpray, Recovery, Spotter, Drone, rubberOn } from "./scenery.js";
import { LooseStones } from "./loose-stones.js";
import { Between } from "./between.js";
import { highWater } from "./water-high.js";
import { HighParticles } from "./dust-high.js";
import { Clouds } from "./clouds-high.js";
import { SHINE, Surround } from "./shine.js";
import { roadLook } from "./ground-high.js";
import { Hud, fmtTime } from "./hud.js";
import { miles } from "./units.js";
import { Rally } from "./rally.js";
import { RallyDay } from "./rally-day.js";
import { FarWoods } from "./far-woods.js";
import { onRelease } from "./touch.js";
import { rigOn, allIn } from "./tie.js";
import { Aim, WINCH_REACH, WINCH_NEAR, endOf, canDouble, needsExtension } from "./aim.js";
import { Dunes } from "./dunes.js";
import { RoadMap } from "./road-map.js";
import { Walls } from "./walls.js";
import { Jungle } from "./jungle.js";
import { rigStats } from "./stats.js";
import { INDEX } from "./indexes.js";
import { menuOf } from "./menu-parts.js";
import { Kid } from "./kid-ui.js";
import { RimDrive } from "./rim-drive.js";
const DRY_LIGHT = ["slickrock", "desert"];      // pale rock and sand (and a city's concrete) throw the light back: the brighter sun of High would bleach them
import { Regroup, ReadyCheck } from "./together.js";
import { POCKET } from "./quality.js";
import { afoot } from "./character.js";

const DATA = new URL("../data/", import.meta.url).href;
// (in half a split screen the other half wants the same file: it is fetched once, and each takes a copy)
let shareFiles = null;
const bytes = async url => shareFiles ? new Uint8Array(await shareFiles(url, () => fetchBytes(url))) : fetchBytes(url);
const fetchBytes = async url => new Uint8Array(await steady(url));
// The phone copy bundles a trail's files a few to a file (tools/rig-hero/artifact.mjs): meta.bundles maps a file name to
// [bundle, offset, length]. Without that map every file is fetched under its own name.
// `read.ahead(files)` starts fetching files that are about to be asked for, all at once: the trail's far ground, its mid
// sheets, the ground round the start, its picture and its city come down side by side, not one after the other as each
// step of the load gets to them (on a phone's connection each step waited a round trip or more for its file).
export function reader(dir, meta) {
  const map = meta.bundles, got = {}, early = new Map();
  const get = async f => { const e = map && map[f]; if (!e) return bytes(dir + f); const b = await (got[e[0]] || (got[e[0]] = bytes(dir + e[0]))); return b.slice(e[1], e[1] + e[2]); };
  const read = f => { const p = early.get(f); if (p) { early.delete(f); return p; } return get(f); };
  read.ahead = files => { for (const f of files) if (f && !early.has(f)) { const p = get(f); p.catch(() => {}); early.set(f, p); } };
  return read;
}
// What a trail needs before it can be driven: its far ground, its picture and the ground round the start.
const firstFiles = meta => [meta.far.file, ...meta.mid.packs.map(p => p.h), meta.color && meta.color.file, meta.city && meta.city.file, ...meta.near.packs.filter(p => p.s0 < 700).flatMap(p => [p.h, p.s])];
// The trail on the Drive button, brought down while the start screen stands (js/home.js): into the browser's cache, not kept in memory.
export async function trailAhead(id) { const dir = DATA + groundOf(id) + "/", meta = await steadyJson(dir + "meta.json"), read = reader(dir, meta), files = firstFiles(meta).filter(Boolean); for (const f of files) await read(f); }
export const picture = (data, type = "image/jpeg") => photo(data, type);

// The views the Camera key steps through, in this order. `orbit` views circle the rig: a finger on the view (or the right
// stick) turns and tilts them, and they stay where they are put until the view is changed or the view is tapped twice.
// The numbers are kept from when there were four (0 to 3), so the order is its own list.
// yaw and pitch: where the view starts, from behind the rig; dist: metres back, before the rig's length is added.
export const VIEWS = [
  { name: "Chase", orbit: true, yaw: 0, pitch: 0.24, dist: 7.2 },
  { name: "Far chase", orbit: true, yaw: 0, pitch: 0.42, dist: 12.5 },
  { name: "Over the hood", look: true },
  { name: "Front wheel" },
  { name: "Bird's eye", orbit: true, yaw: 0, pitch: 1.36, dist: 12.5 },
  { name: "Front bumper", look: true },
  { name: "Side", orbit: true, yaw: Math.PI / 2, pitch: 0.1, dist: 6.2 },
  { name: "Rear axle" },
];
const VIEW_ORDER = [0, 1, 4, 6, 5, 2, 3, 7];
const PITCH_LO = -0.2, PITCH_HI = 0.9;     // how far a view tilts from where it starts
const FACING = 1, FOLLOW = 0.7;      // the walker: how far off the view it still faces (its cab turns the rest), rad; how fast the view comes round after it, rad/s
const DRONE_UP = 1.6;   // seconds of lift-off before the view cuts to the drone's camera
const NO_BOARDS = { boards: [] };
// High graphics, by the dial in js/pace.js: how far out trees wear their full shape (of 85 m), and how far grass grows (m)
const RICH_TREES = [1, 1.25, 1.75, 2.4], RICH_GRASS = [46, 46, 66, 90];
const BACK_M = 40;     // metres driven back down the trail that count as going that way
export class Game {
  constructor(app, trailId, rigId, gearIds, convoyId, net) {
    this.app = app; this.trailId = trailId; this.rig = RIG[rigId]; this.net = net || null; this.remotes = new Map(); this.netT = 0; this.pickT = 0;
    const mode = app.seat ? app.seat.play : net ? "" : app.mode, pit = trailId === PIT;      // (split screen: what the two picked on the join screen)
    this.cruise = !!app.cruise && !net && !app.seat && !mode;      // free drive (js/events.js): no clock, no rivals, no finish
    this.jobsMode = mode === "jobs";      // recovery jobs (js/recovery-jobs.js): the stuck rig takes the convoy rig's place
    this.raceSetup = mode === "race" && app.raceSetup ? app.main.raceSetup(!!app.seat) : null;      // racing (js/race.js): the rivals take the convoy rig's place
    this.heistSetup = mode === "chase" && CITIES[trailId] && !net && !app.seat && app.heistSetup ? app.heistSetup() : net && HEISTS[trailId] && app.heistSetup ? { ...app.heistSetup(), seed: seedOf(net.code || "", net.leg | 0), back: null } : null;      // the police chase (js/heist.js), in a city
    this.huntSetup = trailId === HUNT ? { level: "medium", ...(app.huntSetup ? app.huntSetup() : {}), seed: net ? seedOf(net.code || "", net.leg | 0) : 1 + Math.floor(Math.random() * 9999) } : null;      // Hunted (js/hunted.js): night on the mud road, with a T-Rex after you
    this.derbySetup = pit ? { cars: [], level: "medium", weapons: true, seed: 1 } : mode === "derby" && trailId === "k4" && !net && app.derbySetup ? app.derbySetup() : null;      // the demolition derby (js/derby.js), in a pit on the arena's ground
    this.convoyGear = app.convoyGear && RIG[convoyId] && app.convoyGear() ? new Set([...app.convoyGear(), ...(RIG[convoyId].comes || [])]) : null;                                  // the convoy rig's own gear and mods, when it has been given any
    this.convoyRig = net || this.cruise || this.jobsMode || this.raceSetup || this.derbySetup || this.heistSetup || this.huntSetup ? null : RIG[convoyId] || null; this.convoy = null; this.aim = false; this.gear = new Set([...gearIds, ...(this.rig.comes || [])]);      // and what the rig comes with
    this.settings = app.settings; shareFiles = app.seat ? (url, get) => app.seat.split.file(url, get) : null;
    this.input = app.input; this.sound = app.sound; this.feel = new Feel(app.settings); this.rim = new RimDrive(this);
    this.running = false; this.paused = false; this.done = false;
    this.clock = 0; this.penalty = 0; this.points = 0; this.resets = 0; this.started = false;
    this.card = new TrailScore(0);      // the trail score (trail-score.js): kept whether or not it is shown
    this.obNext = 0; this.obState = []; this.obTold = -1; this.obHelp = false; this.obIn = 0; this.obLane = 0;
    this.s = 0; this.backM = 0; this.pi = 0; this.stage = -1; this.checkS = 0; this.cam = 0; this.camYaw = 0; this.camPitch = 0; this.drag = null; this.orbit = 0;
    this.uses = { "traction-boards": 3, shovel: 3, "spare-tire": 1, "zip-ties": 1, "rooftop-tent": 1, "tow-strap": this.gear.has("tow-strap") ? 1 : 0 };
    this.coach = new Coach(); this.mateFor = null; this.pullS = null; this._ha = [0, 0, 0]; this._hb = [0, 0, 0]; this.bends = null; this.bendN = 0; this.bendTold = 0; this.hintCool = 0; this.busy = 0; this.busyWhat = ""; this.drone = 0; this.acc = 0; this.offT = 0; this.stageResets = 0; this.stageLog = [];
    this._frame = this._frame.bind(this); this.kit = shareKit();      // what every rig in this drive has in common (js/rig-model.js)
  }

  async load(progress) {
    const dir = DATA + groundOf(this.trailId) + "/";
    progress(0.05, "Reading the map");
    this.drawn = this.settings.quality; const kept = this.kept, at = kept && kept.at;      // kept: a drive to put back as it was, in another Graphics setting (js/same-spot.js)
    plainDrivers(this.settings.quality === "low");
    // the rigs do not wait for the map: their models come down while it is read
    const rigP = loadRig(this.rig, { low: this.settings.quality === "low", kit: this.kit }), rig2P = this.convoyRig ? loadRig(this.convoyRig, { low: this.settings.quality === "low", kit: this.kit }).catch(e => (console.error(e), null)) : null; rigP.catch(() => {});
    const meta = await steadyJson(dir + "meta.json"); if (this.trailId === PIT) { meta.place = PIT; meta.name = "Demolition derby"; } if (this.huntSetup) { meta.place = HUNT; meta.name = "Hunted"; } if (HEISTS[this.trailId]) { meta.place = this.trailId; meta.name = HEISTS[this.trailId][1]; } if (this.derbySetup) meta.clay = true;
    const placeP = meta.play && meta.play.kingdom ? import("./kingdom.js") : null; if (placeP) placeP.catch(() => {});      // (a place with a file of its own: nobody else waits for it)
    const read = reader(dir, meta), world = this.world = new World(meta, read);
    read.ahead(firstFiles(meta)); if (this.app.logStart && !this.derbySetup && !this.huntSetup && !kept) this.app.logStart(this.trailId, (meta.obstacles || []).map(o => o.name));
    await world.init(); if (at) copyGround(at.world, world); if (this.huntSetup) { world.obstacles = []; this.hunted = new Hunted(this, this.huntSetup); }
    if (meta.drag || meta.free || meta.paved || this.huntSetup) this.jobsMode = false;      // jobs are for trails
    const canRace = !(meta.drag || meta.free || meta.arena || meta.paved && meta.paved.rally || world.cross && world.cross.ferry); if (!canRace) this.raceSetup = null;      // a race needs a line from a start to a finish (and nobody races for a ferry)
    if (meta.drag && !this.net && !this.convoyRig) this.convoyRig = this.rig;      // the drag strip always has a rig in the other lane
    progress(0.3, "Laying out the trail");
    const total = Math.max(1, meta.near.packs.filter(p => p.s0 < 700).length); let got = 0;
    const jobs = this.hunted ? [this.hunted.ground(f => progress(0.3 + 0.45 * f, "Opening up the jungle"))] : meta.near.packs.map((p, i) => p.s0 < 700 ? world.loadPack(i).then(() => progress(0.3 + 0.45 * (++got / total), "Laying out the trail")) : null);
    const [asset, img, asset2] = await Promise.all([rigP, meta.color ? picture(read(meta.color.file)).catch(() => null) : null, rig2P || (this.convoyRig ? loadRig(this.convoyRig, { low: this.settings.quality === "low", kit: this.kit }).catch(e => (console.error(e), null)) : null), ...jobs, this.hunted ? null : world.want(0)]);
    if (placeP) this.Place = (await placeP).Kingdom; if (at) await (meta.roam ? world.wantAt(at.veh.p[0], at.veh.p[2]) : world.want(at.s));
    progress(0.8, "Building the scene");
    const lite = this.settings.quality === "lite", q = this.q = this.settings.quality === "low" ? 0.6 : lite ? 1 : 1.25;      // lite: a phone's Medium (js/quality.js)
    const canvas = this.app.canvas;
    const r = this.renderer = this.app.renderer;
    r.shadowMap.enabled = this.settings.quality !== "low"; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 90000);
    // the arena is a night show under its lights unless a time of day has been chosen in Settings
    const [tod, weather] = this._hour();
    this.sky = buildSky(scene, r, meta.sky || meta.biome, tod, weather, this.settings.quality === "low");
    if (this.settings.quality === "high") this.between = new Between();
    if (this.settings.quality === "high") this.clouds = new Clouds(r, this.sky, meta.sky || meta.biome, CALM, +this.app.params.get("clouds") || (POCKET ? 1024 : 2048));
    this._fall();
    if (this.settings.quality === "low") this.sky.sun.castShadow = false; else { this.sky.sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); { const sc = this.sky.sun.shadow.camera, w = lite ? 44 : 56; sc.left = sc.bottom = -w; sc.right = sc.top = w; sc.updateProjectionMatrix(); } }
    if (lite || this.settings.quality === "medium") { const size = lite ? 2048 : 4096, near = { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, m = this.sky.sun.shadow.map = new THREE.WebGLRenderTarget(size, size, Object.assign(near, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedShortType) })); m.texture.name = "Sun.shadowMap"; }      // as three makes it, but sorted by a 16-bit depth (steps of 5 mm) and holding the same 16 bits (js/sun-cascade.js): 64 MB, not 128, and the shadows it draws are the same
    NATURAL.value = this.settings.quality === "high" ? 1 : 0; r.toneMappingExposure = this.settings.quality === "high" ? 1.0 : 0.82;
    if (this.settings.quality === "high") { this.cascade = new SunCascade(scene, this.sky); this._bright(); }      // more sun and less sky than the other settings: the shade under things is drawn here, so it need not be faked
    this.view = new TerrainView(scene, world, img, this.settings.quality !== "low" && this.app.params.get("photo") !== "0", this.settings.quality === "low", this.settings.quality === "high");
    if (this.settings.quality !== "low" && this.app.params.get("post") !== "0") this.post = new Post(r, this.settings.quality, this.sky.sunDir, ...this._airLight());
    this.pace = new Pace(this.app, this.settings.quality);      // holds the frame rate by drawing fewer pixels when it must
    this._groundLight();
    const wild = this.derbySetup ? this.wild = new THREE.Group() : scene; if (this.wild) scene.add(wild);      // (what grows and lies about, so that an arena in the open can put it away: js/derby-yard.js)
    this.forest = new Forest(wild, world, lite ? 1.25 : q, this.settings.quality === "low", this.settings.quality === "high", lite);
    if (this.settings.quality !== "low" && this.app.params.get("reflect") !== "0") this.reflect = new Reflection(r);      // true reflections on water and wet ground: not on Low
    SHINE.on = this.settings.quality === "high" && this.app.params.get("reflect") !== "0"; if (SHINE.on) this.surround = new Surround(r);
    if (this.settings.quality !== "low") this.grass = new Grass(wild, world, this.forest, this.view);      // thick grass and undergrowth round the rig: not on Low
    this.rocks = new Rocks(wild, world, this.view.detail, this.view); if (this.settings.quality === "high" && this.view.trailDetail) this.stones = new LooseStones(wild, world, this.view);
    if (this.wild) this.forest._sun = this.sky.sun;
    this.view.onActive = (tile, on) => { if (on) { this.forest.add(tile); this.rocks.add(tile); if (this.jungle) this.jungle.near(tile); } else { this.forest.remove(tile); this.rocks.remove(tile); } if (this.farWoods) this.farWoods.active(tile, on); };
    this.water = buildWater(scene, world, this.view.bump); if (this.settings.quality === "high") highWater(this.water.mat, { dir: this.sky.sunDir, color: this.sky.sun.color }); this.tracks = new TrackMap(); this.tracks.world = world; this.view.track.tex.value = this.tracks.uniform.tex.value; this.view.track.o = this.tracks.uniform.o; this.view.track.bind();
    this.markers = new Markers(scene, world);
    this.marks = new RockMarks(scene, world, this.view.pal.cls[1]);      // what the rig's metal leaves on the rock
    if (meta.city) this.city = new City(scene, world, await City.read(read, meta), this.settings.quality, this.sky);      // a city draws its own streets
    else if (meta.paved) this.track = new Track(scene, world, this.view);
    if (this.city && this.city.rim.pools.length) this.view.sink(this.city.rim.pools.filter(p => p.open), this.city.data.water.y);      // the harbor runs on past the edge
    if (meta.paved && meta.paved.raceday) this.raceday = new (meta.paved.rally ? RallyDay : RaceDay)(scene, world, this.settings.quality);      // a hill climb on race day: the start arch, pits, crowd, hay bales, the finish
    if (meta.polar) this.polar = new Antarctica(this);      // the two stations, the flagged route, shelters and wildlife
    if (meta.paved && meta.paved.rally && this.settings.quality !== "low") this.farWoods = new FarWoods(scene, world, (x, z) => this.view._sat(x, z) ? this.view._tint : null, this.settings.quality);      // Finland's hills are woods to the horizon
    if (this.view.full && this.track && this.track.mats && this.track.mats[0]) roadLook(this.track.mats[0]);
    if (this.track && this.track.mats && this.track.mats[0]) rubberOn(this.track.mats[0], this.tracks);      // skid marks show on the circuit's own road surface
    if (meta.jungle) this.jungle = new Jungle(this);      // the ferry, the log bridges, the river, the village and the forest beyond
    if (meta.drag) this.drag = new Drag(this);
    if (meta.arena) this.arena = this.derbySetup ? new Derby(this) : new Arena(this);      // the freestyle arena: its ramps and cars are in the world before the rig is set down
    this.parts = this.settings.quality === "high" ? new HighParticles(scene, world, this.sky.sunDir) : new Particles(scene, this.settings.quality === "low" ? 200 : 800, this.settings.quality === "low");
    this._dustLight();
    this.recovery = new Recovery(scene);
    if (this.gear.has("spotter")) this.spotter = new Spotter(scene, world);
    if (this.gear.has("drone-survey")) this.droneModel = new Drone(scene);
    // the rig
    if (this.app.settings.sound) {
      const engine = engineOf(this.rig, this.gear);
      if (is392(engine)) warm392();
      else if (!engine.swap && isRaptorV6(this.rig.id)) warmV6();
      else warmSports(sportsBank(engine));
    }
    const veh = this.veh = new Vehicle(this.rig, this.gear, world, { rockMu: meta.biome === "slickrock" ? 1.16 : 1 });
    veh.rain = this.rain; this._aids(veh);
    this.model = buildRig(this.rig, veh, this.gear, asset); scene.add(this.model.root);
    { const P = this.view.pal.cls, lin = c => [c[0] * 0.55, c[1] * 0.5, c[2] * 0.45], pale = c => [c[0] * 1.5 + 0.05, c[1] * 1.45 + 0.05, c[2] * 1.4 + 0.045]; this.grime = new Grime(this.model, veh, lin(P[3]), pale(P[0])); this._grimeCols = [lin(P[3]), pale(P[0])]; }
    if (asset2) this.convoy = new Convoy(this, this.convoyRig, asset2);
    if (this.convoy) this.convoy.veh.rain = this.rain;
    this.card.n = world.obstacles.length;
    this.rubs = new Rubs(this.marks, new THREE.Color(this.rig.color), this.card); this.convoyRubs = this.convoy ? new Rubs(this.marks, new THREE.Color(this.convoy.rig.color)) : null;
    if (this.convoy) this.convoy.grime = new Grime(this.convoy.model, this.convoy.veh, this._grimeCols[0], this._grimeCols[1]);
    if (this.derby) await this.derby.load();
    if (!this.derby && (this.settings.damage || this.net)) this.harm = new Harm(this, this.settings.damage);      // the Damage switch (js/harm.js); with friends, theirs is shown whether or not yours is on
    if (this.jobsMode) this.jobs = new Jobs(this);
    if (this.heistSetup && this.city) { this.heist = new (this.net ? RoomHeist : Heist)(this, this.heistSetup); await this.heist.load(); } if (this.hunted) await this.hunted.load();
    if (this.raceSetup) { this.race = new Race(this, this.raceSetup); await this.race.load(); }
    else if (this.net && canRace && !this.jobs && !this.heistSetup) this.race = new Race(this, null);      // in a room anyone can call a race
    { const at = world.startS ? world.startS - 4 : 0, k = this.net && (this.net.pair || this.inLine) ? this.net.slot : 0;      // split screen: player 2 a rig's length clear of player 1, and friends on another computer clear of both
      this._spawn(at >= 11 ? at - 10.5 * k : at + 11 * k); if (kept) this._stand(kept); if (this.heist) this.heist.place(); if (this.hunted) this.hunted.place(); }      // a hill climb is set down on its start line, the pits behind it
    this.sky.sunFull = this.sky.sun.intensity; this.hill = new HillShade(world, this.sky.sunDir);
    this.amb = this.sound.amb = new Ambience(this);      // birds, wind, a town: what is heard when the engine idles
    this.night = new Night(this);                          // night is the driver's choice (Night in the menu, or 0): js/night.js
    this.hud = new Hud(this.app.hudEl, this); leanHud(this.hud);
    if(this.rig.slinger)this.sling=this.rig.ranger?new RangerPlay(this):new SlingPlay(this);
    if ((meta.paved && (meta.paved.road || meta.paved.speedway)) || meta.places) this.map = new RoadMap(this);      // a road has the fast-travel map (the Map key), like the cities and the Playground
    if (this.world.meta.paved && this.world.meta.paved.rally && !this.cruise) { this.rally = new Rally(this); this.rally.ui(); }      // a rally stage is its own event: a counted start, pace notes, splits (js/rally.js)
    if (this.drag) this.drag.ui();
    if (this.arena) this.arena.ui();
    if (this.race) this.race.ui(); if (this.heist) this.heist.ui(); if (this.hunted) this.hunted.ui();
    if (this.rig.rearSteer) rearSteerKey(this);
    if (!meta.city && !meta.paved && !meta.drag && !meta.arena && !meta.free) this.bends = hairpins(world);
    if (meta.free) { this.play = meta.dunes ? new Dunes(this) : meta.play.town ? new Town(this) : this.Place ? new this.Place(this) : meta.play.habitat ? new Habitat(this) : new Playground(this); if (this.view.full) for (const m of [this.play.road, this.play.road2]) if (m) roadLook(m); if (this.play.road) rubberOn(this.play.road, this.tracks); if (this.play.road2) rubberOn(this.play.road2, this.tracks); }      // a place to roam: no trail end, its own keys (js/playground.js)
    if (this.rig.bond || this.rig.jet || this.rig.rocket || this.rig.time || this.gear.has("thrusters")) this.gadgets = new Gadgets(this);
    if (this.rig.cannon || this.rig.morph || this.convoyRig && this.convoyRig.cannon) this.guns();      // the tank's gun (js/cannon.js)
    this.ruin = new Ruin(this); if (this.net && this.net.pit && !world.meta.arena) this.ruin.link = new RuinLink(this, this.ruin);      // what weapons break: trees, parked cars, buildings (js/ruin.js)
    this.digs = new Digs(this); this.hunt = new Hunt(this);      // the bulldozer's blade and the excavator's bucket, this rig's and everyone's (js/digger-ui.js)
    this.forms = new Forms(this);      // the Coppersmith's two forms, this driver's and everyone's (js/coppersmith.js)
    if (this.rig.alive) this.alive = new Alive(this.model, veh, this.rig);        // the living race car's eyes and mouth
    if (this.rig.wrecker) this.wrecker = new Wrecker(this.model, veh, this.rig);  // the tow truck's hook, winch drum and beacons
    if (this.harm) this.harm.ui();
    if (this.net) this._online();
    if (this.brawl) this.brawl.ui();
    this.par = meta.length / Math.max(1.6, 4.4 - 0.24 * meta.difficulty);
    if (kept) this._stand(kept);      // (again: what was built since may have moved a switch)
    this._ask();      // (the browser can be building these while the ground is laid)
    // bring the ground in round the trailhead before the first frame
    for (let i = 0; i < 40; i++) if (!this.view.update(veh.p[0], veh.p[2], 6, q)) break;
    if (this.raceday) this.raceday.settle(veh.p[0], veh.p[2]);
    this.aimer = new Aim(this);      // the view and the ring while the winch line is being placed
    if (this.polar) this.polar.settle(veh.p[0], veh.p[2]);
    if (this.farWoods) this.farWoods.update(veh.p[0], veh.p[2], true);
    this._camera(1, true);
    await this._shaders();
    progress(1, "Ready");
    // One finger on the view drags the camera round; two fingers pinch it nearer or farther (the mouse wheel does the same).
    // Both stay where they are set (the owner, 2026-12-26: "once I move the camera, it stays where I place it"): the zoom
    // through camera changes too, the angle until the view is changed. Two quick taps on the view put the angle back.
    // Every finger is counted by its own id, and one that lifts leaves the others at what they were doing. On an armed rig the
    // drag aims (Swipe, js/crosshair.js). Two fingers are a pinch once both have moved: a palm or a thumb resting on the glass is not one.
    this.zoom = 1; this.pts = new Map(); const swipe = this.swipe = new Swipe(this), armed = () => !!(this.sight && this.sight.armed);
    const spread = () => { const [a, b] = [...this.pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const drop = () => { this.orbitDrag = null; if (swipe.id !== null) swipe.up(); };
    const take = e => { drop(); this.orbitDrag = { x: e.clientX, y: e.clientY, id: e.pointerId }; if (armed()) swipe.down(e); };
    canvas.addEventListener("pointerdown", this._pd = e => {
      if (e.target !== canvas) return;
      if (e.isPrimary && this.pts.size) { this.pts.clear(); this.pinch = 0; drop(); }      // the first finger on the glass: any still counted was never reported as lifted
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: e.timeStamp }); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      if (this.aim) { drop(); this._tap = null; this.pinch = 0; return this.aimer.down(e, this.pts); }
      if (this.pts.size === 1) take(e); else { this._tap = null; this.pinch = 0; for (const p of this.pts.values()) { p.x0 = p.x; p.y0 = p.y; } }
    });
    canvas.addEventListener("pointermove", this._pm = e => {
      let pt = this.pts.get(e.pointerId); if (!pt && !this.aim && e.pointerType === "touch" && canvas.hasPointerCapture(e.pointerId)) { this.pts.set(e.pointerId, pt = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: -1e9 }); if (this.pts.size === 1) take(e); }      // (a finger still down after everything was let go of takes up again)
      if (!pt) return; pt.x = e.clientX; pt.y = e.clientY;
      if (this.aim) return this.aimer.move(e, this.pts);
      if (this.pts.size === 2) {
        if (!this.pinch && [...this.pts.values()].every(p => Math.hypot(p.x - p.x0, p.y - p.y0) > 6)) { drop(); this.pinch = Math.max(8, spread()); }
        if (this.pinch) { const d = spread(); if (d > 8) { this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.zoom * this.pinch / d)); this.pinch = d; } return; }
        if ((!this.orbitDrag || this.orbitDrag.id !== e.pointerId) && Math.hypot(pt.x - pt.x0, pt.y - pt.y0) > 6) { const o = this.orbitDrag && this.pts.get(this.orbitDrag.id); if (!o || Math.hypot(o.x - o.x0, o.y - o.y0) <= 6) take(e); }      // the one that moves is the one that turns the view
      }
      if (!this.orbitDrag || this.orbitDrag.id !== e.pointerId) return;
      if (armed()) { if (swipe.id !== e.pointerId) swipe.down(e); else swipe.move(e); } else { if (swipe.id !== null) swipe.up(); this._look_by(-(e.clientX - this.orbitDrag.x) * 0.006, (e.clientY - this.orbitDrag.y) * 0.004); }
      this.orbitDrag.x = e.clientX; this.orbitDrag.y = e.clientY;
    });
    canvas.addEventListener("pointerup", this._pu = e => {
      const p = this.pts.get(e.pointerId); if (!p) return; this.pts.delete(e.pointerId); this.pinch = 0;
      if (this.aim) { drop(); if (this.aimer.up(e, this.pts)) this._aimAt(e); return; }
      const mine = this.orbitDrag && this.orbitDrag.id === e.pointerId; if (mine) drop();
      if (this.pts.size === 1 && !this.orbitDrag) { const [id, q] = [...this.pts][0]; take({ pointerId: id, clientX: q.x, clientY: q.y, timeStamp: e.timeStamp }); }      // the finger that stays goes on
      else if (this.pts.size > 1) for (const q of this.pts.values()) { q.x0 = q.x; q.y0 = q.y; }
      // Two real taps, quick and still, put the angle back. Short drags, one after the other, are not: they are somebody aiming.
      const t = this._tap, still = e.type === "pointerup" && !this.pts.size && e.timeStamp - p.at < 220 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 8; this._tap = still ? { x: p.x0, y: p.y0, at: p.at } : null;
      if (still && t && p.at - t.at < 350 && Math.hypot(p.x0 - t.x, p.y0 - t.y) < 30) { this._tap = null; this.centreCamera(); }
    });
    canvas.addEventListener("wheel", this._wh = e => { if (e.target !== canvas) return; e.preventDefault(); if (this.aim) return this.aimer.wheel(e); this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.zoom * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
    canvas.addEventListener("pointercancel", this._pu);
    canvas.addEventListener("lostpointercapture", this._pu);
    this._relOff = onRelease(() => { this.pts.clear(); this.pinch = 0; drop(); this._tap = null; });      // no finger left counted on the view, or the next drag would be read as half a pinch
    return this;
  }

  // Left to itself the first picture asks for its shaders one at a time and waits for each, which held a phone still as the
  // loading screen went. Asked for together, the browser builds them side by side. They have to be asked for as they will be
  // drawn: into the finishing pass's picture, where there is one (js/post.js), or every one of them is built twice.
  _ask(what = this.scene) {
    const r = this.renderer, scene = this.scene, was = r.getRenderTarget();
    // a town has hundreds of things in a few dozen materials: each material is asked for once for each way a thing can wear it
    const seen = new Set(), one = f => o => { const m = o.material, g = o.geometry; if (!m || !g) return; const A = g.attributes, k = [].concat(m).map(x => x.uuid).join() + !!o.isInstancedMesh + !!o.instanceColor + !!o.isSkinnedMesh + !!o.receiveShadow + !!A.tangent + !!A.normal + (A.color ? A.color.itemSize : 0) + Object.keys(A).filter(n => n.startsWith("uv")) + Object.keys(g.morphAttributes) + !!o.isPoints; if (seen.has(k)) return; seen.add(k); f(o); };
    try {
      // the dirt on a rig is part of its paint's shader (js/grime.js)
      if (what === scene) for (const c of [this, this.convoy, ...(this.race ? this.race.cars : []), ...(this.derby ? this.derby.cars : [])]) if (c && c.grime && c.model && c.model.root) { c.model.root.updateMatrixWorld(true); c.grime._scan(); }
      r.setRenderTarget(this.post ? this.post.rt : null); r.compile({ traverse: f => what === scene ? scene.traverseVisible(one(f)) : what.traverse(one(f)), traverseVisible() {} }, this.camera, scene);      // (what is hidden can wait; the lights are the scene's own)
      if (this.post && what === scene) this.post.ask();
    } catch (e) { /* each is built when it is drawn, then */ } finally { r.setRenderTarget(was); }
  }
  async _shaders() {
    const r = this.renderer, t0 = performance.now(); this.app.fit(); this.scene.onBeforeRender(r, this.scene, this.camera, null); this._ask();
    while (performance.now() - t0 < 6000 && !r.info.programs.every(p => p.isReady())) await new Promise(f => setTimeout(f, 8));
  }

  // ---------------------------------------------------------------- time of day and weather
  // What Settings (or a link) asks for. The arena is a night show under its lights unless a time of day has been chosen.
  _hour() { const P = this.app.params, tod = P.get("time") || this.settings.time; this.stadiumNight = !!this.world.meta.arena && (!tod || tod === "trail"); return [this.stadiumNight ? "stadium" : tod, P.get("weather") || this.settings.weather]; }
  _fall() { const W = this.sky.weather; if (this.fall) { this.fall.dispose(); this.fall = null; } this.rain = !!W.rain; if (W.rain || W.snow) this.fall = new Weather(this.scene, W.snow ? "snow" : "rain", this.settings.quality === "low" ? 400 : 900); }
  _bright() { const m = this.world.meta, h = this.scene.children.find(o => o.isHemisphereLight), pale = DRY_LIGHT.includes(m.biome) || m.city || (m.paved && m.paved.street); this.sky.sun.intensity *= pale ? 1.2 : 1.5; if (h) { h.intensity *= m.city ? 1.3 : pale ? 0.9 : 1.1; if (m.city) h.color.lerp(new THREE.Color(0xfff0dc), 0.35); } }      // (between a city's walls the shade is lit by what stands across the street)
  _airLight() { const S = this.sky.S; return [new THREE.Color(S.sun).multiplyScalar(Math.min(1, this.sky.sunK)), new THREE.Color(S.horizon)]; }
  _groundLight() { const S = this.sky.S, L = this.view.light; L.rain.value = this.rain ? 1 : 0; L.snow.value = SNOWFALL.value = this.sky.weather.snow ? 1 : 0; L.sun.value.copy(this.sky.sunDir); L.sunCol.value.set(S.sun).multiplyScalar(Math.min(1, this.sky.sunK)); L.sky.value.set(S.zenith).lerp(new THREE.Color(S.horizon), 0.5); }
  // dust is seen by the day's light: dim and warm at dusk, grey under cloud
  _dustLight() { const S = this.sky.S, k = Math.min(1, this.sky.sunK), t = this.parts.mat.uniforms.uTint.value; t.set(S.sun).multiplyScalar(0.62 * k * Math.min(1, 0.35 + Math.sin(S.sunEl * Math.PI / 180) * 1.6)).add(new THREE.Color(S.zenith).lerp(new THREE.Color(S.horizon), 0.6).multiplyScalar(0.42 * Math.min(1.4, S.amb))); }
  // Another time of day or weather, picked in the pause menu: at once, with nothing loaded again.
  setHour() {
    const wet = this.rain, white = !!this.sky.weather.snow, sky = this.sky;
    this.night.over(() => {
      sky.set(...this._hour()); this._fall(); if (this.cascade) { this._bright(); this.cascade.turn(sky.sunDir); } sky.sunFull = sky.sun.intensity;
      if (this.clouds) this.clouds.again(sky); if (this.post) this.post.hour(sky.sunDir, ...this._airLight());
      this._groundLight(); this._dustLight(); this.hill.dispose(); this.hill = new HillShade(this.world, sky.sunDir);
      if (this.city) this.city.hour(sky); if (this.arena) this.arena.hour(this.stadiumNight);
    });
    for (const v of [...this._rigs(), ...(this.jobs && this.jobs.c ? [this.jobs.c.veh] : [])]) v.rain = this.rain;
    const signs = this.markers.signs; if (signs && (wet !== this.rain || white !== !!sky.weather.snow)) { signs.configure(this); signs.dirty = true; }
  }
  // ---------------------------------------------------------------- another Graphics setting, on the same spot (js/same-spot.js; App.redraw)
  // Not in the middle of something that cannot stop and be put back: a race, a derby, a rally stage, a run at the strip or in the arena.
  get canRedraw() { const A = this.arena; return !(this.app.seat || this.done || this.busy > 0 || this.derby || this.rally || this.pod || this._ejecting || this.heist || this.hunted || this.race && (this.race.setup || this.race.on) || this.brawl && this.brawl.on || this.drag && this.drag.racing() || A && (A.state === "ready" || A.state === "run" || A.state === "over") || this.world.cross && this.world.cross.holding); }
  _stand(k) {
    const o = k.at; if (!o) return; const c = this.convoy, q = o.convoy;
    copyState(o.veh, this.veh); this._aids(this.veh); this.pi = o.pi; this.s = o.s;
    if (c && q && !c.remote && !c.isJob) { copyState(q.veh, c.veh); c.i = q.i; c.s = q.s; c.mode = q.mode; c._fresh(); }
    Object.assign(this.grime, o.grime); Object.assign(this, o.view);
  }

  // Where the rules of a demolition count: the derby's pit, or a demolition on the spot (js/brawl.js). Weapons have a wait and nothing flies.
  get heat() { return this.derby || (this.brawl && this.brawl.on ? this.brawl : null); }

  // way: which way along the trail it may move the spot if a rig cannot stand on it (set-down.js)
  _spawn(s, keepConvoy, way = 0, back = false) {
    if (this.brawl && this.brawl.holds()) return;      // nobody is set down elsewhere in the middle of a demolition
    this.feel.reset(); if (this.harm) this.harm.back();      // (what is broken stays broken: only a repair mends it)
    if (this.world.cross) s = this.world.cross.safe(s, this.convoy && !this.convoy.remote ? 22 : 8);      // never in the river
    if (this.drag) return this.drag.stage();            // the strip lines its rigs up side by side on the start line
    if (this.arena) return this.arena.stage();
    const w = this.world, o = {}, c = this.convoy;
    // with a convoy rig the two start a few lengths apart, the leader in front
    if (c && !c.remote && !c.isJob && c.mode !== "lead" && !keepConvoy) s = back ? Math.min(s, w.length - 16) : Math.max(s, 12);
    if (this.jobs && this.net) this.jobs.unhook(); this.veh.winch = null; this.veh.strap = this.veh.strap2 = null; this.veh.push = null; this.aim = false; w.boards.length = 0; this.railIn = undefined;
    this.bendN = 0;
    if (this.race && this.race.state === "grid") return this.race.grid();      // a race starts from its grid
    if (!back) this.backM = 0; s = setDown(w, this.veh, s, way, back); w.pathAt(s, o);      // tried out, and settled on its springs
    if (w.cross) w.cross.meet(o.x, o.z);      // the ferry is on this side
    if (c && !c.remote && !keepConvoy) c.mode === "lead" ? c.place(s + 13, 1) : back ? c.place(s + 11, 1, true) : c.place(s - 11, -1);
    this.pi = w.pass(w.nearestOnPath(o.x, o.z), s); this.s = w.ns; this.camYaw = this.veh.heading();
    this.veh.events.length = 0; this.veh.damage = this._keepDamage || 0;
    if (this.kid) this.kid.help.moved(this.s);
  }

  // quiet: a drive carried on (App.redraw), with nothing to announce
  start(quiet) {
    this.running = true; this.last = performance.now();
    const m = this.world.meta; this.setKid(!!this.settings.kid); if (quiet) return void requestAnimationFrame(this._frame);
    if (this.race && this.race.setup) { this.race.begin(); this.hud.flash("Race · " + m.name, "Lights, then go. " + (this.race.road ? this.race.laps + " laps, first over the line." : "First to the finish " + (this.race.fin >= (this.world.finishS || this.world.length) - 9 ? (m.paved && m.paved.loop ? "at the end of the lap" : m.paved ? "at the end of the road" : "at the end of the trail") : "gate, " + miles(this.race.fin - (this.world.startS || 0), { long: true }) + " on"))); }
    else if (this.heist) this.heist.begin(); else if (this.hunted) this.hunted.begin();
    else if (this.jobs) this.hud.flash(this.net ? "Recovery jobs together" : "Recovery jobs", m.name + " · " + this.jobs.list.length + (this.jobs.list.length > 1 ? " rigs to pull out" : " rig to pull out"));
    else if (this.derby) { if (!this.net) this.hud.flash("Demolition derby", this.derby.slogan); }
    else this.hud.flash(m.name, m.arena ? "Ramps, crush cars and a freestyle clock" : (m.state === "TRK" ? "" : this.app.stateName(m.state) + " · ") + miles(m.length, { long: true }));
    const P = (this.app.seat || document.body.classList.contains("pad")) && this.input.pads; this.hud.tip(this.rig.ranger ? this.input.pads?.connected ? (q => "Left stick runs. " + q("handbrake") + " jumps, press it again in the air to fly, hold it to climb. " + q("special") + " comes down. " + q("brake") + " boosts, " + q("gas") + " or " + q("up") + " fires the laser.")(a => this.input.pads.label(a)) : this.hud.fingers ? "Full stick sprints. Tap Jump, then tap it again in the air to fly. Hold Up and Down for height, tap Boost to go fast. Hold Laser to shoot, and slide on it to aim." : "WASD runs, Shift sprints. Space jumps, press it again in the air to fly. Space or E up, Q down, Shift to boost. F or the mouse button fires. Drag the view to aim." : this.sling ? this.input.pads?.connected ? (q => "Take turns with " + q("brake") + " and " + q("gas") + " to swing, look up to climb. Hold both and release to launch. " + q("handbrake") + " jumps, held in the air it dives. Let go of the stick by a ledge to perch. " + q("winch") + " punches.")(a => this.input.pads.label(a)) : this.hud.fingers ? "Take turns with L and R to swing, swipe to look up and climb. Jump mid-swing to leap, hold it to dive. Let go of the stick by a ledge to perch. Hold both, then release to launch." : "WASD · Q/E in turn to swing, look up to climb · Hold both and release to launch · Space jump, hold it in the air to dive · Let go of the keys by a ledge to perch · X punch" : this.rig.beast ? this.hunt.tip(P && P.connected ? P : null, !matchMedia("(pointer: coarse)").matches) : this.veh.tool && !this.rig.morph ? this.digs.tip(P && P.connected ? P : null, !matchMedia("(pointer: coarse)").matches) : P && P.connected ? this.flies ? this._flyTip(P) : this.walks ? this._walkTip(P) : P.label("gas") + " is gas, " + P.label("brake") + " brakes and reverses. " + extras(this, P).map(([b, n]) => b + " " + n + ". ").join("") + "Hold " + P.label("rig") + " for the rest of the rig's controls." : matchMedia("(pointer: coarse)").matches ? this.flies ? this._flyTip() : this.walks ? this._walkTip() : this.rig.cannon ? "Steer left, pedals right. Hold the brake to reverse. Drag the view to aim, then tap Cannon or Guns." : "Steer left, pedals right. Slide a pedal up for more; brake to the top is the e-brake. Hold the brake to reverse." : this.flies ? this._flyTip(null, true) : this.walks ? this._walkTip(null, true) : "W A S D or the arrow keys to drive. Hold S to reverse. " + (this.rig.cannon ? "Drag the view to aim, F to fire." : "The rig's controls are bottom left."), 8);
    if (this.rally) this.rally.greet();
    requestAnimationFrame(this._frame);
  }

  // A picture that fails is tried again at the next; a second's worth in a row, and the player is asked (App.stuck).
  _frame(now) {
    if (!this.running) return;
    requestAnimationFrame(this._frame); if (this.stopped) { this.last = now; return; }      // (stopped: the chip has let go of the picture)
    this.bad = (this.bad || 0) + 1; if (this.bad > 60) { this.bad = 0; return this.app.stuck(); }
    this._one(now); this.bad = 0;
  }
  _one(now) {
    let dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000)); this.last = now;      // (a frame can carry a time from before start() ran: the rig then stood dead until it was made up)
    if (this.app.hooks && this.app.hooks.dt) dt = this.app.hooks.dt;
    if (this.replay && this.replay.on && this._again(dt, now)) return;      // the last knockout once more: everything else stands still
    if (this.impact && !(this.app.hooks && this.app.hooks.dt)) dt *= this.impact.rate;      // a huge hit: time runs slow for a moment (js/impact.js)
    if (!this.paused || this.derby && this.derby.link || this.net && this.brawl && this.brawl.on) this.tick(dt);      // (a derby with other people does not wait for whoever opened the menu)
    if (this.net) this._net(dt);          // paused or not, the room still hears where this rig is
    if (this.between && !this.paused) { this.between.show(this._rigs(), Math.min(1, this.acc * 60)); try { this.render(); } finally { this.between.back(); } } else this.render();
    this.pace.frame(now, this.paused, Math.hypot(this.veh.v[0], this.veh.v[1], this.veh.v[2]));
    // the same allowance brings the ground's fine detail and the trees' full shapes out farther (eased, so nothing jumps)
    { const k = this.app.resExtra || 0, L = this.view.light.fine; L.value += (k - L.value) * Math.min(1, dt * 0.8); if (this.forest) this.forest.boost = (this.cascade ? RICH_TREES[this.pace.rich] : 1) + 0.4 * L.value; if (this.cascade && this.grass) this.grass.far = RICH_GRASS[this.pace.rich]; }
  }

  _again(dt, now) {
    const R = this.replay; R.tick(dt); if (!R.on) return false; if (this.derby && this.derby.link) this.derby.link.tick(dt); if (!this.derby && this.harm && this.harm.link) this.harm.link.tick(dt); if (this.net) this._net(dt); if (!this.replay || !R.on) return true;      // (the host may have started the next one)
    R.show(); try { this.render(); } finally { R.back(); } this.pace.frame(now, this.paused, 0); return true;
  }
  // every rig that is driven a step at a time
  // Is that somebody on your own side, in a derby or a demolition with teams?
  pal(veh) { const H = this.derby || this.brawl && this.brawl.on && this.brawl; return !!H && !!veh && H.pal(veh); }
  _rigs() { const l = [this.veh]; for (const c of [...this.rigs(), ...(this.race ? this.race.cars : []), ...(this.derby ? this.derby.cars : [])]) if (c.veh && !c.gone) l.push(c.veh); if (this.heist) l.push(...this.heist.vehs); if (this.brawl) l.push(...this.brawl.vehs); return [...new Set(l)]; }

  // Advance the world by dt seconds (also called directly by the tests).
  tick(dt) {
    const v = this.veh, w = this.world;
    if (!this.paused) for (const code of this.input.take()) if(!this.sling || !/^(Space|Key[QEBXYFGC]|Arrow.*)$/.test(code)) this._key(code);
    const G = this.gadgets; this.input.canFly = !!(G && G.canFly); this.input.flying = !!(G && G.flying); this.input.paved = !!(this.arena || this.drag) || v.wheels.some(k => k.contact && k.surf === ASPHALT); this.input.bends = v.aidMode === 0 && !this.arena && !this.drag; this.input.sticks = this.sticks; this.input.rotor = this.flies || this.walks && !!this.rig.tracks.wings && "wings";
    this.rim.step(dt); this.input.lockK = v.lockK || 1;      // a steering wheel, if one is plugged in (js/rim-drive.js)
    let inp = this.input.read(dt, v.fwdSpeed, this.kid || v.crawl || v.man || v.winch || v.strap || v.strap2 || v.airborne > 0.1 || v.upY < 0.5); const own = inp;
    if (inp.way) { if (this.flies) this._pilot(dt, inp); else if (this.roams) { this._walk(dt, inp); if (this.rig.arm) this.digs.drive(inp, this.way.to, this.way.m); } this.hud.aimBy(dt); } this.digs.before(dt); this.hunt.before(dt);
    if (this.app.hooks && this.app.hooks.input) inp = this.app.hooks.input(this, dt) || inp;
    const sail = !!w.cross && w.cross.holding;      // on the ferry: the rig is held until it is across
    if (sail) inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; else if (this.kid) inp = this.kid.step(dt, inp);      // Kid controls (kid-ui.js): the rig drives itself along and is kept on the trail
    if(this.sling) this.sling.read(dt,inp); else this._pad(dt, inp);
    const brawl = this.brawl && this.brawl.on ? this.brawl : null;
    if (this.drag && !brawl) inp = this.drag.hold(inp);
    if (this.race) inp = this.race.hold(inp);
    if (this.derby) inp = this.derby.hold(inp);
    if (this.hunted) inp = this.hunted.holds(inp); if (brawl) inp = brawl.hold(inp);
    if (this.harm) inp = this.harm.input(inp);
    if (this.rally && !brawl) inp = this.rally.hold(inp);
    inp = this.forms.input(inp);
    if (this.air && (this.air.t -= dt) <= 0) { v.pressure = this.air.i; this.air = null; for (const wh of v.wheels) wh.flat = wh.flat; this.hud.sync(); }
    if (this.busy > 0 || this.done) { inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this._busyDone(); } }
    this.inp = inp;
    if (G && inp === own) G.steerFly(inp.climb || 0, dt);      // steering up takes a flying rig off, steering down at the bottom lands it (not while the game holds the rig: a start line, a reset)
    // brake help (Settings, off unless asked for): on a paved road it lifts and brakes for a bend the rig is too fast for (brake-line.js)
    if (!this.sling && this.settings.brakeHelp && !inp.go && w.meta.paved && !this.drag && !this.done && !(this.busy > 0) && !v.winch && !v.strap && !v.strap2 && !(G && G.flying) && !(this.race && this.race.holding) && !(this.rally && this.rally.holding)) {
      const b = this.brakeHelp || (this.brakeHelp = new BrakeHelp(w)); this.inp = inp = b.step(dt, inp, v, this.s, this.offRoad || 0, w.halfAt(Math.max(0, Math.min(w.px.length - 1, this.pi | 0)))); }
    if(this.sling && inp.sling && (inp.way?.x || inp.way?.y || inp.sling.left || inp.sling.right || inp.sling.jump || inp.sling.dodge || this.sling.firing))this.started=true;
    if (!this.started && (Math.abs(inp.drive) > 0.05)) { this.started = true; this.sound.start(this.engineNow()); }
    if (this.started && !this.done && !brawl && !this.cruise) this.clock += dt;
    this.acc += dt; let steps = 0;
    while (this.acc >= 1 / 60 && steps < 4) {
      if (this.between) this.between.step(this._rigs());
      if (this.net) v.push = null;
      if (w.cross) w.cross.update(1 / 60, this._riders());
      v.step(1 / 60, inp);
      this.sling?.combat.step(1/60,inp.sling?.hands||inp.sling,this.derby,this.heist?this.heist.sling:this.hunted||this);
      if (this.net) { for (const r of this.rigs()) { const note = r.step(1 / 60); if (note) { this.hud.say(note, 3); this.hud.sync(); } } }
      else if (this.convoy) { const note = this.convoy.step(1 / 60); if (note) { if (/strap/.test(note)) this.hud.say(note, 3); else this.hud.news(note, 3); this.hud.sync(); } }
      this.digs.step(1 / 60); this.hunt.step();
      if (this.derby) this.derby.step(1 / 60);
      if (brawl) brawl.step(1 / 60);
      if (this.heist) this.heist.step(1 / 60); if (this.hunted) this.hunted.step(1 / 60);
      if (this.race) { const note = this.race.step(1 / 60); if (note) this.hud.news(note, 3); }
      // What stands still is looked at every step, not once a drawn frame: at 20 frames a second a rig at 80 mph moves 1.8 m between frames, and went through a tree.
      this._trees(); if (this.city) this.city.solid(this); if (this.polar) this.polar.solid(this.veh, this.rig.w * 0.55);
      this.acc -= 1 / 60; steps++;
    }
    if (steps === 4) this.acc = 0;
    this._draft(dt);
    if (!isFinite(v.p[0] + v.p[1] + v.p[2])) { this._keepDamage = v.damage; this._spawn(this.s); }
    if (this.track) this._rails();
    if (this.city) this.city.step(this, dt);
    // where we are on the trail
    this.pi = w.stayOnPath(v.p[0], v.p[2], this.play ? -1 : this.pi, 90); let off = this.offRoad = w.nd;
    if (w.cut) { this.obCut = true; this.skipped = true; }      // it drove on past a loop of the route: what stands in the loop was not driven
    if (off < 30 || this.play) this.s = w.ns;
    if (this.cruise && w.meta.paved && w.meta.paved.loop && off < 30) { const o = w.pathAt(this.s, this._co || (this._co = {})), on = Math.sin(v.heading()) * o.hx - Math.cos(v.heading()) * o.hz; const L = w.lapL || w.length, to = s => this.along(s); if (this.s > w.length - 5 && on > 0) { to(this.s - L); this.secNext = 0; } else if (this.s < 3 && on < 0 && v.fwdSpeed > 0.5) to(this.s + L); }      // free drive: round and round, either way
    if (this.race && this.race.road) this.race.around();
    // turned round and driving the trail back: how far, up to BACK_M (Back to trail then sets the rig down facing that way)
    if (off < 8 && !this.play && v.fwdSpeed > 0.5) { const o = w.pathAt(this.s, this._bo || (this._bo = {})), h = v.heading(), on = Math.sin(h) * o.hx - Math.cos(h) * o.hz; if (Math.abs(on) > 0.5) this.backM = Math.max(0, Math.min(BACK_M, this.backM - Math.sign(on) * v.fwdSpeed * dt)); }
    if (w.pit) { const o = this._pitS(); if (o >= 0) { this.s = o; this.pi = Math.min(w.px.length - 1, Math.round(o / w.meta.pathStep)); off = 0; } }
    w.nap(); if (w.meta.roam) w.roam(this.convoy ? [[this.veh.p[0], this.veh.p[2]], [this.convoy.veh.p[0], this.convoy.veh.p[2]]] : [[this.veh.p[0], this.veh.p[2]]]); else w.want(this.s);
    // a circuit: name each part of the lap as the rig comes into it
    if (w.sections && !this.heist && !this.done && !brawl) { const i = this.secNext || 0, q = w.sections[i]; if (q && this.s >= q.s0 - 5) { this.secNext = i + 1; if (this.cruise) this.hud.flash(q.name, ""); else if (i && !this.rally) { const sp = this._split(i - 1); this.hud.flash(q.name, sp.indexOf("vs best") > 0 ? sp.slice(3) : "Part " + (i + 1) + " of " + w.sections.length + sp); } } }
    // the body on the rock: for the sound, the marks and how cleanly an obstacle was driven (rub.js)
    { const o = w.obstacles[this.obNext]; if (o && !this.done) this.card.watch(dt, this.obNext, this.s > o.s0 - 4, v, w.boards.length > 0, !!(this.convoy && this.convoy.strap && this.convoy.pulling || v.strap2)); }
    v.rub = this.rubs.step(v, w); if (this.convoyRubs && this.convoy) this.convoyRubs.step(this.convoy.veh, w); this.marks.flush();
    // named obstacles: announce the next one as it comes up, tick it off once the rig is past it
    const ob = w.obstacles[this.obNext];
    if (ob && !this.done && !brawl && !this.heist) {
      if (this.obTold !== this.obNext && this.s > ob.s0 - 45 && this.s < ob.s1) {
        this.obTold = this.obNext; this.obHelp = false; this.obIn = 0; this.obLane = 0;
        const note = this._obNote(ob);
        this.hud.flash(ob.name, "Obstacle " + (this.obNext + 1) + " of " + w.obstacles.length + (ob.rating ? " · difficulty " + ob.rating + " of 5" : ""));
        this.hud.tip(note + (ob.bypass ? " There is an easier line round it on the " + (ob.bypass > 0 ? "right" : "left") + "." : ""), 8);
      }
      // which line the rig takes through it: the obstacle itself, or the easier line down its side
      if (ob.bypass && this.s > ob.s0 + 1 && this.s < ob.s1 - 1) {
        const o = this._po || (this._po = {}); w.pathAt(this.s, o);
        const lat = (v.p[0] - o.x) * -o.hz + (v.p[2] - o.z) * o.hx;
        this.obIn++; if (lat * ob.bypass > 2.9) this.obLane++;
      }
      if (this.s > ob.s1 + 6) {
        const told = this.obTold === this.obNext, round = told && (this.obCut || ob.bypass && this.obIn > 0 && this.obLane > this.obIn * 0.5);
        const clean = told && !this.obHelp && !round;
        { const was = this.obState[this.obNext], now = clean ? "done" : round && !this.obHelp ? "byp" : "skip"; this.obState[this.obNext] = was === "done" || (was === "byp" && now === "skip") ? was : now; }      // driven again after going back: the better result stands
        const card = told && !this.jobs && this.card.close(this.obNext, ob, v, added(this.rig, this.gear), round);
        if (card && this.scoring()) {      // a score and a line about how it went; under them, in plain words, what cost points
          const heard = this.app.save.heard || (this.app.save.heard = {});
          this.hud.call(card.score + "/10" + (card.bonus ? " +" + card.bonus : ""), round ? "By the easier line." : lineFor(card.level, heard, { kinds: card.kinds, skid: v.skid, kind: ob.kind }), 4.2, true);
          this.hud.say(ob.name + ": " + card.why + "." + (card.extra ? " Bonus: " + card.extra + "." : ""), 4.2, true); this.app.persist();
        } else if (told) this.hud.news(clean ? "Conquered: " + ob.name + "." : round && !this.obHelp ? ob.name + ": taken by the easier line." : ob.name + ": passed with a lift back to the trail.", 4);
        if (clean) { this.sound.click(); if (this.app.conquer && !this.kid) this.app.conquer(this.trailId, ob.name, this.rig.id, this.ci || (this.ci = rigStats(this.rig, [...this.gear]).score)); if (this.net) this.net.event("conquer", { text: ob.name }); }
        this.obNext++; this.obHelp = this.obCut = false; this.retries = 0;
      }
    }
    if (this.jobs) this.jobs.update(dt);
    if (this.race) this.race.update(dt);
    if (this.heist) this.heist.update(dt); if (this.hunted) this.hunted.update(dt);
    if (this.brawl) this.brawl.update(dt);
    if (this.rally && !brawl) this.rally.update(dt);
    if (this.drag) { if (!brawl) this.drag.update(dt); }
    else if (this.arena) this.arena.update(dt);
    else if (!this.done && !brawl && !this.play && !this.heist && !this.hunted && !this.cruise && (this.race && this.race.road ? this.race.at >= this.race.fin - 1e-6 : this.s >= (this.race && this.race.finish || w.finishS))) this._finish();
    // the ground under the hands (feel.js): a controller if there is one in use, else a phone that can vibrate
    this.feel.quiet = !!(this.input.pads && this.input.pads.connected) || !!this.done;
    this.feel.step(v, dt, !v.ev && v.rpm > 0.985 && Math.abs(inp.drive) > 0.5);
    // events from the physics
    for (const e of v.events) {
      if(this.sling && e.type==="hit")v.tracks.hurt=.36;
      if (e.type === "hit") { this.sound.thump(e.amount); if (this.input.pads) this.input.pads.pulse(Math.min(1, 0.15 + e.amount / 4), 90 + Math.min(200, e.amount * 35)); if (e.amount > 1) this.feel.tap(0.2 + e.amount / 5, true); if (e.amount > 2.5 && !(this.heist && (e.kind === "rig" || e.kind === "car"))) this.hud[e.kind === "water" ? "say" : "news"](this.rig.beast ? "That hurt." : e.kind === "roof" ? "The roof took that one." : e.kind === "landing" ? "Hard landing." : e.kind === "rig" ? "You two hit each other." : e.kind === "car" ? "You hit a car." : e.kind === "water" ? "Water in the engine. It'll restart in a few seconds." : "That hit the " + (e.kind === "belly" || e.kind === "diff" || e.kind === "rocker" ? "underside" : this.flies && e.kind === "bumper" ? "nose" : this.flies && e.kind === "roof" ? "rotor" : this.flies && e.kind === "landing" ? "landing gear" : e.kind) + ".", 2.5); }
            else if (e.type === "launch") this.hud.say(e.go ? "Launch!" : this.race && this.race.holding || this.rally && this.rally.holding ? "Launch control ready. Keep the gas down: it goes on the green." : "Launch control ready. Let go of the brake.", e.go ? 1.2 : 3);
            else if (e.type === "sway-auto") { this.hud.say("Sway bar reconnected at speed.", 3); this.hud.sync(); }
            // a clutch box leant on at a standstill; and, once a drive, how much the height is costing this engine
            else if (e.type === "stall" && e.why === "clutch") this.hud.say("Stalled. Clutch in to start it again.", 3);
            else if (e.type === "stall" && e.why === "lug") this.hud.say("Stalled it. Less load or more revs: back off and take a run, or use a lower gear.", 3.5);
            else if (e.type === "thin-air") this.hud.tip("Thin air at " + (this.settings.units === "km" ? (Math.round(e.ft / 328.1) * 100).toLocaleString("en-US") + " m" : (Math.round(e.ft / 100) * 100).toLocaleString("en-US") + " ft") + ": the engine is down " + Math.round(e.loss * 100) + "%.", 4);
    }
    v.events.length = 0;
    if (this.aim && v.speed > 3) { this.aim = false; this.hud.sync(); this.hud.say("Winch put away: stop to place the line.", 2.5); }      // the view goes back to the rig
    // boards come back once you've driven off them
    if (w.boards.length) { let near = false; for (const b of w.boards) if (Math.hypot(b.x - v.p[0], b.z - v.p[2]) < 6) near = true; if (!near) { w.boards.length = 0; this.hud.say("Boards back on the rack.", 2.5); } }
    const held = v.winch && v.winch.tie ? allIn(v.winch, inp) : null; if (held) { this.hud.say(held, 5); this.hud.sync(); }      // a line to another rig holds once it is in
    if (v.winch && held === null && (v.winch.tie || v.winch.dist < 3.2 || v.winch.len <= 1.6)) { const rig = v.winch.rig; v.winch = null; this.hud.say(rig ? "The line is all the way in. Make some room and hook up again." : "Winch line in.", 2.5); this.hud.sync(); }
    this._coach(dt, inp, off); this.digs.after(dt); this.hunt.after(dt); this.forms.tick(dt);
    this.parts.update(dt, this.app.canvas.height);
    wheelSpray(this.parts, v, this.view.pal, dt, this.clouds ? this.q * 2 : this.q); footfalls(this, v, dt); for (const r of this.rigs()) if (r.veh.tracks) footfalls(this, r.veh, dt, Math.hypot(r.veh.p[0] - v.p[0], r.veh.p[2] - v.p[2])); if (this.race) for (const r of this.race.cars) if (r.veh.tracks) footfalls(this, r.veh, dt, Math.hypot(r.veh.p[0] - v.p[0], r.veh.p[2] - v.p[2]));
    if (w.moved && w.moved.length) this.rocks.sync();
    this.forest.update(dt, v.p[0], v.p[2]); if (this.grass) this.grass.update(v.p[0], v.p[2]); if (this.stones) this.stones.update(v.p[0], v.p[2]); this.water.update(dt); if (this.jungle) this.jungle.update(dt); if (this.track) this.track.update(dt, v.p[0], v.p[2]); if (this.farWoods) this.farWoods.update(v.p[0], v.p[2]); if (this.raceday) this.raceday.update(dt, v.p[0], v.p[2]); if (this.polar) this.polar.update(dt, v.p[0], v.p[2]);
    this.tracks.update(v, true); if (this.net) { for (const r of this.rigs()) if (r.seen || r.isJob) this.tracks.update(r.veh, false); } else if (this.convoy) this.tracks.update(this.convoy.veh, false); this.tracks.flush();
    if (this.gadgets) this.gadgets.update(dt); if (this.laid || this.net || this.rigs().some(r => r.rig && r.rig.bond)) laid(this).update(dt); if (this.cannon) this.cannon.update(dt); this.ruin.update(dt);
    if (this.harm) this.harm.tick(dt);
    if (this.alive) this.alive.update(dt, this.camera, CALM);
    this.hud.frame(dt);
    if (this.play) this.play.update(dt);
    this.sound.update(v, false, Math.abs(inp.drive || 0), inp.brake || 0);
  }

  // How far round the lap a rig in the pit lane counts as being (-1: it is not in the lane). The lane passes the start
  // line, so a rig that came in by the entry finishes its lap there; one that backed in by the exit stays at the start.
  _pitS() {
    const v = this.veh, w = this.world, q = w.pit, k = w.pitAt(v.p[0], v.p[2]), end = w.meta.paved.finish || w.length;
    if (k < 0 || w.onLap(v.p[0], v.p[2])) { this.pitIn = null; return -1; }
    if (this.pitIn == null) this.pitIn = this.s > w.length / 2;
    if (this.pitIn) return k < q.line ? q.s0 + (end - q.s0) * k / q.line : end;
    return Math.max(0, w.startS + (q.s1 - w.startS) * (k - q.line) / (q.n - 1 - q.line));
  }
  // Tree trunks: the rig bounces off them.
  // A circuit's guard rails hold a rig that hits them: it scrapes along and is turned back onto the road. A rig whose
  // tyres are above the rail (a jump, the Roadster flying) goes over, and the rail then holds it from the other side.
  _rails() {
    const v = this.veh, w = this.world, P = w.meta.paved, n = w.px.length, TOP = 0.84;
    if (P.speedway) { if (!this.walls) this.walls = new Walls(w, P.speedway.walls); return this.walls.hold(v, (...a) => this._bump(...a)); }      // barriers that stand where the real ones do
    const i = w.nearestOnPath(v.p[0], v.p[2], this.pi, 90), hw = w.halfAt(i), R = hw + (P.rail ?? 3.3), a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = w.px[b] - w.px[a], tz = w.pz[b] - w.pz[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const lat = (x, z) => (x - w.px[i]) * -tz + (z - w.pz[i]) * tx, lc = lat(v.p[0], v.p[2]);
    let bottom = Infinity; for (const wh of v.wheels) bottom = Math.min(bottom, wh.cy - v.r);
    // the pit lane: where it leaves the lap and comes back there is no barrier between the two
    const pk = w.pit ? w.pitAt(v.p[0], v.p[2]) : -1, lane = pk >= 0 && !w.onLap(v.p[0], v.p[2]);
    if (lane && bottom < w.pit.y[pk] + 0.95) this._pitWalls();
    if (lane) { this.railIn = false; return; } if (pk >= 0) this.railIn = true;
    if (Math.abs(lc) > R + 25) { this.railIn = false; return; }                 // far from this part of the lap: nothing to hit
    if (P.rails && !((P.rails.charCodeAt(i) - 48) & (lc < 0 ? 1 : 2))) { this.railIn = Math.abs(lc) < R; return; }      // a mountain road: no barrier on this side here
    const low = bottom < P.y[i] / 100 + TOP - 0.12 + (w.bank ? Math.abs(w.bank.slope[i]) * (hw + 0.9) : 0);      // a banked road stands above the foot of its rail
    if (this.railIn === undefined) this.railIn = Math.abs(lc) < R;
    if (!low) { if (Math.abs(lc) > R + 0.3) this.railIn = false; else if (Math.abs(lc) < R - 0.3) this.railIn = true; return; }
    // the four corners of the body against the rail on the rig's side of the road
    const m = v.m, hl = v.L / 2, hwd = v.halfTrack + 0.16, sd = lc < 0 ? -1 : 1, inn = this.railIn;
    let pen = 0, rx = 0, rz = 0;
    for (let k = 0; k < 4; k++) {
      const f = k < 2 ? hl : -hl, r = k % 2 ? hwd : -hwd, ox = -m[6] * f + m[0] * r, oz = -m[8] * f + m[2] * r;
      if (w.pit && w.pitAt(v.p[0] + ox, v.p[2] + oz, 0.6) >= 0) continue;
      const d = (lat(v.p[0] + ox, v.p[2] + oz) * sd - R) * (inn ? 1 : -1);      // how far this corner is through the rail
      if (d > pen) { pen = d; rx = ox; rz = oz; }
    }
    // the push back: away from the rail, toward the side the rig is on
    if (pen > 0) { const k = inn ? -sd : sd; this._bump(pen, rx, rz, -tz * k, tx * k); }
  }
  // Inside the pit lane its own walls hold the rig, except where the lane is still part of the lap's road.
  _pitWalls() {
    const v = this.veh, w = this.world, m = v.m, hl = v.L / 2, hwd = v.halfTrack + 0.16; let pen = 0, rx = 0, rz = 0, nx = 0, nz = 0;
    for (let k = 0; k < 4; k++) {
      const f = k < 2 ? hl : -hl, r = k % 2 ? hwd : -hwd, ox = -m[6] * f + m[0] * r, oz = -m[8] * f + m[2] * r, x = v.p[0] + ox, z = v.p[2] + oz;
      if (w.onLap(x, z) || w.pitAt(x, z, 4) < 0) continue;
      const d = Math.abs(w.pl) - w.pit.half; if (d > pen) { const s = w.pl > 0 ? -1 : 1; pen = d; rx = ox; rz = oz; nx = -w.ptz * s; nz = w.ptx * s; }
    }
    if (pen > 0) this._bump(pen, rx, rz, nx, nz);
  }
  // Push a rig `pen` metres out of a barrier along its normal, take out the speed into it and scrub it along the steel.
  _bump(pen, rx, rz, nx, nz) {
    const v = this.veh;
    v.p[0] += nx * pen; v.p[2] += nz * pen;
    if (v.bump(rx, rz, nx, nz, RAIL_BOUNCE, RAIL_RUB) > 2 && !(this._railT > this.clock)) { this._railT = this.clock + 0.4; this.sound.click(); if (this.parts && this.parts.burst) this.parts.burst(v.p[0] + rx, v.p[1], v.p[2] + rz, 6); }
  }
  _trees() { const v = this.veh, hit = trunks(v, this.world); if (hit > 1.5) v._hit((hit - 1.5) * 4, "tree"); }

  // Short pointers when the rig isn't getting anywhere, in the order a spotter would call them.
  _coach(dt, inp, off) {
    const v = this.veh, h = this.hud;
    this.hintCool -= dt;
    if (this.heat || this.heist || this.hunted) return;      // trail advice (lockers, low range, boards) is no use in the pit, and a locked axle there only steers worse
    this.coach.watch(dt, v, inp.drive, this.busy > 0 || !!(v.tracks && v.tracks.climb && (v.tracks.on || v.tracks.climb.high)), this.arena || this.play ? undefined : this.s);
    if (off > 45 && !this.arena && !this.play && !this.city) { this.offT += dt; if (this.offT > 3 && this.hintCool <= 0) { h.tip("You're off the " + this.wayWord + ". Back to " + this.wayWord + " (⌫) puts you on it again.", 5); this.hintCool = 12; } } else this.offT = 0;
    if (this.hintCool > 0 || this.done || this.rally && this.rally.holding) return;
    const mate = this._mate(), pulled = this.convoy && this.convoy.strap && this.convoy.pulling;
    const touch = this.hud.fingers, K = k => touch ? "" : " (" + k + ")";
    let msg = "";
    if (v.upY < 0.25 && v.speed < 1 && !v.man) msg = "The rig is on its side. " + (this.arena ? "Flip upright" : this.heist ? "Back to street" : this.hunted ? "Back to track" : "Back to trail") + K("⌫") + " sets it upright.";
    else if (this.mateFor !== null && mate && mate.ready && v.speed < 1.5) { msg = mate.name + " is in place. Hook the tow strap" + K("U") + "."; this.mateFor = null; }
    else if (pulled && this.pullS !== null && this.s > this.pullS + 12) { msg = "You're through. Take the strap off" + K("U") + "."; this.pullS = null; }
    else if (pulled && this.coach.stuck < 10) return;      // on the strap: it is being dealt with
    else if (this.coach.stuck > 1.2 || this.coach.creeping) {
      const a = this.coach.next(v, { drive: inp.drive, has: id => this.gear.has(id) && (this.uses[id] === undefined || this.uses[id] > 0), boards: this.world.boards.length, past: this._canPast() ? (this.uses["tow-strap"] > 0 ? "Tow to trail" : "Back to trail") : "", mate: pulled ? null : mate });
      if (a && a.do === "mate") this.mateFor = this.s;
      if (a) msg = a.text.replace("%", a.key ? K(a.key) : "");
    } else if (this.bends && off < 5 && v.fwdSpeed > 0.5) {
      while (this.bendN < this.bends.length && this.bends[this.bendN].s < this.s + 3) this.bendN++;
      const b = this.bends[this.bendN];
      if (b && b.s - this.s < 16 + v.fwdSpeed * 3) {
        const a = beforeBend(v, b); this.bendN++;      // once a bend; the tips for a tight one only a few times a drive
        if (a && (/^unlock/.test(a.do) || this.bendTold++ < 4)) msg = a.text.replace("%", a.key ? K(a.key) : "");
      }
    }
    if (!msg && v.wade > 0.45 && v.speed > 3.5 && !v.snorkel && !v.rig.beast) msg = "Slow down in deep water or the engine will swallow it.";
    if (msg) { h.tip(msg, 5); this.hintCool = 6; }
  }

  // The convoy rig as help for a stuck player, or null: not a friend's rig, a job's, one that is down itself, or in a race.
  _mate() {
    const c = this.convoy, v = this.veh; if (!c || c.remote || c.isJob || c.drag || this.arena || this.play || this.race && this.race.on || c.veh.upY < 0.5) return null;
    if (this.mateFor !== null && (c.mode !== "lead" && Math.abs(this.s - this.mateFor) > 8 || Math.abs(this.s - this.mateFor) > 15)) this.mateFor = null;      // you got going without it
    const a = v.hook(1, this._ha), b = c.veh.hook(-1, this._hb);
    return { name: c.rig.name, ready: c.ahead() && c.veh.speed < 0.5 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < STRAP_REACH };
  }

  // ---------------------------------------------------------------- the rig card
  _click() { this.sound.click(); this.hud.sync(); }
  // Stock capability: a key for something this rig never had (the dashboard hides them; this is for the keyboard)
  _noKit(what) { this.hud.say((this.veh.tracks ? "The " : "Stock capability: the ") + this.rig.name + " has no " + what + ".", 2.5); }
  setTC(tc) {
    const v = this.veh; if (v.tc === tc) return;
    if (v.kit.ranges.indexOf(tc) < 0) { this._noKit(tc === "2H" ? "rear-wheel-drive position" : tc === "4L" ? "low range" : "four-wheel drive"); return; }
    if ((tc === "4L" || v.tc === "4L") && Math.abs(v.fwdSpeed) > 1.5) { this.hud.say("Slow to a crawl to shift in or out of low range."); return; }
    if (tc !== "4L" && Math.abs(v.fwdSpeed) > 22 && tc === "4H") { this.hud.say("Too fast to shift into four-wheel drive."); return; }
    const had = v.frontLock;
    const crawled = v.crawl;
    v.setTC(tc);
    if (crawled && !v.crawl) had || this.hud.say(this.crawlName() + " off.", 2);
    this.hud.say(tc === "2H" ? "2H: rear-wheel drive." + (had ? " Front locker off." : "") : tc === "4H" ? "4H: four-wheel drive, high range." : "4L: low range. Slow, with far more pulling force.", 2.5);
    this.sound.clunk(); this._thud(0.4); this.hud.sync();
  }
  // a locker or the transfer case going home, felt as well as heard
  _thud(k) { if (this.input.pads) this.input.pads.pulse(k, 90); this.feel.tap(k, true); }
  setPressure(i) {
    const v = this.veh; if (i === v.pressure) return;
    if (PRESSURES[i].beadlock && !v.beadlocks) return;
    // on the move, and quick: an on-board air system (Matt: "a lot quicker ... I don't want to have to stop for it")
    const up = i < v.pressure; this.air = { i, t: up ? AIR_UP : AIR_DOWN };
    this.hud.say((up ? "Airing up to " : "Airing down to ") + PRESSURES[i].psi + " psi", 1.6); this._click();
  }
  cyclePressure() { const v = this.veh; if (v.tracks) return; const n = v.beadlocks ? 4 : 3; this.setPressure((v.pressure + 1) % n); }
  toggleLock(which) {
    const v = this.veh, prop = which === "front" ? "frontLock" : "rearLock";
    if (!(which === "front" ? v.kit.fl : v.kit.rl)) { this._noKit(which + " locker"); return; }
    if (which === "rear" && v.kit.rlAuto) { this.hud.say("The " + this.rig.name + " locks its rear differential by itself when a wheel slips.", 3); return; }
    if (!v[prop] && !v.canLock(which === "front")) { this.hud.say("The front locker needs four-wheel drive. Shift to 4H or 4L."); return; }
    if (!v[prop] && !v.airLockers && Math.abs(v.fwdSpeed) > 9) { this.hud.say("Slow below 20 mph to lock an axle."); return; }
    v[prop] = !v[prop];
    const ta = v[prop] && v.turnAssist; if (ta) v.turnAssist = false;
    this.hud.say((which === "front" ? "Front" : "Rear") + " locker " + (v[prop] ? "on." : "off.") + (ta ? " Turn assist off." : ""), 2);
    this.sound.lock(v[prop]); this._thud(v[prop] ? 0.5 : 0.25); this.hud.sync();
  }
  toggleSway() {
    const v = this.veh; if (!v.kit.sway) { this._noKit("sway bar disconnect"); return; }
    if (v.kit.swayAuto) { this.hud.say("The " + this.rig.name + " frees its sway bars by itself off road, below 20 mph.", 3); return; }
    if (!v.sway && v.tc === "2H") { this.hud.say("The sway bar disconnect needs 4H or 4L."); return; }
    if (!v.sway && Math.abs(v.fwdSpeed) > 20) { this.hud.say("Slow down to disconnect the sway bar."); return; }
    v.sway = !v.sway; this.hud.say(v.sway ? "Sway bar disconnected: the front axle can flex." : "Sway bar connected.", 2.5); this._click();
  }
  // Trail control, which Toyota and Lexus call Crawl Control: low range only, three speeds.
  crawlName() { return crawlName(this.rig); }
  toggleCrawl(on) {
    const v = this.veh; if (on === undefined) on = !v.crawl;
    if (!v.kit.crawl) { if (on) this._noKit(this.crawlName().toLowerCase()); return; }
    if (on && !v.crawlOK()) { this.hud.say(this.crawlName() + " needs low range (4L)."); return; }
    if (on === v.crawl) return;
    v.crawl = on;
    this.hud.say(on ? this.crawlName() + " on, " + ["low", "medium", "high"][v.crawlSpeed] + ": feet off the pedals. It holds the pace and brakes any wheel that slips." : this.crawlName() + " off.", on ? 4 : 2);
    this._click();
  }
  setCrawlSpeed(i) {
    const v = this.veh; i = Math.max(0, Math.min(2, i)); if (i === v.crawlSpeed || !v.kit.crawl) return;
    v.crawlSpeed = i; if (v.crawl) this.hud.say(this.crawlName() + ": " + ["low, 1.5 mph", "medium, 3 mph", "high, 5 mph"][i] + ".", 2);
    this._click();
  }
  // Trail turn assist: drags the inside rear brake near full lock so the rig pivots round that wheel.
  toggleTurnAssist() {
    const v = this.veh; if (!v.kit.turn) { this._noKit("turn assist"); return; }
    if (!v.turnAssist && v.tc === "2H") { this.hud.say("Turn assist needs 4H or 4L."); return; }
    if (!v.turnAssist && (v.frontLock || v.rearLock)) { this.hud.say("Turn assist needs both lockers off."); return; }
    v.turnAssist = !v.turnAssist;
    this.hud.say(v.turnAssist ? "Turn assist on: under 12 mph, full lock brakes the inside rear wheel and the rig pivots round it." : "Turn assist off.", v.turnAssist ? 4 : 2); this._click();
  }
  setMode(id) { if (!this.veh.kit.modes) return; this.veh.mode = id; this._click(); }
  cycleMode() { if (!this.veh.kit.modes) { this._noKit("terrain modes"); return; } const i = MODES.findIndex(m => m.id === this.veh.mode); this.setMode(MODES[(i + 1) % MODES.length].id); this.hud.say("Terrain: " + MODES.find(m => m.id === this.veh.mode).name, 1.5); }

  _busy(secs, what, then) { this.busy = secs; this.busyWhat = what; this._then = then; this.hud.say(what + "…", secs); }
  _busyDone() { const f = this._then; this._then = null; if (f) f(); }

  // ---------------------------------------------------------------- gear
  useGear(id) {
    const v = this.veh, w = this.world, u = this.uses;
    if (!this.gear.has(id.startsWith("winch-") ? "winch" : id) || this.done || this.busy > 0 || id !== "nitrous" && this._fight()) return;
    if (id === "nitrous") {
      if (this.rig.bot) return this.hud.say("The nitrous is for the truck.", 2);
      if (v.nitro > 0 || this.nosCool > 0) return;
      v.nitro = NITRO_SECS; this.nosCool = NITRO_SECS + NITRO_COOL; this.sound.nitro && this.sound.nitro(NITRO_SECS); this.hud.say("Nitrous!", 1.5); return;
    }
    if (id === "winch") {
      if (v.winch) { v.winch = null; this.hud.say("Winch line in.", 2); return this._click(); }
      if (this.aim) { this.aim = false; this.hud.say("Winch put away.", 2); return this._click(); }
      if (v.speed > 2) { this.hud.say("Stop before you run the winch line out."); return; }
      // the next tap on the ground picks the anchor
      this.aim = true;
      this.hud.say((matchMedia("(pointer: coarse)").matches ? "Tap" : "Click") + " a spot" + (this.rigs().some(c => !c.isJob && c.seen !== false) ? " or a rig" : "") + " inside the ring to hook the winch to, up to " + this._len(WINCH_REACH) + ". Drag and " + (matchMedia("(pointer: coarse)").matches ? "pinch" : "scroll") + " to look around" + (document.body.classList.contains("keys") ? ", or press Space to hook it straight ahead, or to the middle once you have moved the view" : "") + ". Winch again to cancel.", 8);
      return this._click();
    }
    if (id === "winch-pull") {
      if (!v.winch) return;
      v.winch.auto = !v.winch.auto;
      this.hud.say(v.winch.auto ? "Winch pulling in. Stay off the brake and steer." : "Winch holding. It takes up line while you give it throttle.", 4);
      return this._click();
    }
    if (id === "traction-boards") {
      if (u[id] <= 0 || w.boards.length) return;
      if (v.speed > 1) { this.hud.say("Stop to lay the boards."); return; }
      const dir = this.inp && this.inp.reverse ? -1 : 1, fx = -v.m[6] * dir, fz = -v.m[8] * dir, l = Math.hypot(fx, fz) || 1;
      this._busy(3, "Laying the traction boards", () => {
        for (const wh of v.wheels) w.boards.push({ x: wh.cx + fx / l * 0.45, z: wh.cz + fz / l * 0.45, ax: fx / l, az: fz / l, hl: 0.62, hw: 0.2 });
        for (const wh of v.wheels) { wh.sink *= 0.4; if (w.fill) w.fill(wh.px, wh.pz, 0.8, 0.5); }      // the boards bridge the holes the tyres have dug
        this.hud.sync(); this.hud.say("Boards down. Ease onto them.", 3);
      });
      return;
    }
    if (id === "shovel") {
      if (u[id] <= 0) return; if (v.speed > 1) { this.hud.say("Stop to dig."); return; }
      this._busy(5, "Digging the tyres out", () => { for (const wh of v.wheels) { wh.sink = 0; if (w.fill) w.fill(wh.px, wh.pz, 1.1, 0.15); } this.hud.sync(); this.hud.say("Tyres are clear. Go easy on the throttle.", 3); });      // the holes are filled in too
      return;
    }
    if (id === "rooftop-tent") {
      if (u[id] <= 0) return; if (v.speed > 1) { this.hud.say("Stop to make camp."); return; }
      this._busy(4, "Making camp", () => { this.checkS = this.s; this.hud.sync(); this.hud.say("Camp made: checkpoint set here.", 4); });
      return;
    }
    if (id === "winch-double") {
      if (!v.winch) return;
      if (!v.winch.double && !canDouble(v.winch.dist)) { this.hud.say("Too far to double: out and back, the rope reaches " + this._len(WINCH_REACH / 2) + ". Winch in closer first."); return; }
      v.winch.double = !v.winch.double; v.winch.ext = needsExtension(v.winch.dist, v.winch.double);
      this.hud.say(v.winch.double ? "Snatch block on" + (v.winch.ext ? ", with the extension rope" : "") + ": twice the pull, half the speed." : "Snatch block off: single line.", 4);
      this.hud.sync(); return this._click();
    }
    if (id === "drone-survey") {
      if (this.drone > 0) { this.drone = 0; this.droneModel.hide(); return; }
      if (v.speed > 1) { this.hud.say("Stop to fly the drone."); return; }
      // fly the next obstacle end to end; with none close, the next stretch of trail
      const ob = w.obstacles[this.obNext], near = ob && ob.s0 - this.s < 400;
      this.droneA = near ? Math.max(this.s + 6, ob.s0 - 10) : this.s + 30; this.droneB = near ? ob.s1 + 10 : this.s + 130;
      this.droneT = 0; this.droneLen = DRONE_UP + Math.max(6, Math.min(14, (this.droneB - this.droneA) / 5)); this.drone = this.droneLen;
      this.hud.say(near ? "Drone up: " + ob.name + (ob.rating ? ", difficulty " + ob.rating + " of 5" : "") + ". " + this._obNote(ob) + (ob.bypass ? " Easier line on the " + (ob.bypass > 0 ? "right" : "left") + "." : "") : "Drone up: nothing big in the next quarter mile.", this.droneLen);
      return this._click();
    }
  }
  // In the middle of a demolition: these keys wait until it is over.
  _fight() { if (!this.brawl || !this.brawl.on) return false; this.hud.say("Not until the demolition is over.", 2.5); return true; }
  // Where the coach may offer to be set down past a spot. Not in a race: there it takes three calls, as for the computer's rigs.
  _canPast() { return !this.arena && !this.play && !(this.race && this.race.on); }
  reset(toCheckpoint) {
    if (this.brawl && this.brawl.on) return this.brawl.upright();
    if (this.play) { if (this.harm) this.harm.back(); return this.play.reset(); }
    if (this.heist) return this.heist.upright(); if (this.hunted) return this.hunted.upright();
    if (this.done || this.busy > 0) return;
    if (this.jobs) this.jobs.onReset();
    if (this.arena) return this.arena.upright();      // no trail to go back to: the rig is set on its wheels where it lies, at no cost
    const racing = !!(this.race && this.race.on), free = !racing && this.uses["tow-strap"] > 0 && !toCheckpoint;
    if (!free && !racing) { this.penalty += 30; this.clock += 30; }
    this.resets++;
    { const ob = this.world.obstacles[this.obNext]; if (ob && this.s > ob.s0 - 12) this.obHelp = true; }
    // a third call at the same spot, or the first once the coach has run out of things to try there, sets the rig down just past it, so nothing on the real ground can end a run
    this._resetN = Math.abs(this.s - (this._resetS ?? -99)) < 15 ? (this._resetN || 0) + 1 : 0; this._resetS = this.s;
    const past = !toCheckpoint && (this._resetN >= 2 || this._canPast() && this.coach.beaten); this.card.lifts++; if (past) { this.card.past = true; this._resetN = 0; this.coach.said.length = 0; this.coach.at = null; }
    const back = !toCheckpoint && !racing && this.backM > BACK_M * 0.6;
    if (back) this._spawn(past ? Math.max(0, this.s - 10) : Math.min(this.world.length - 10, this.s + 6), false, past ? -1 : 0, true);
    else this._spawn(toCheckpoint ? this.checkS : past ? Math.min(this.world.length - 10, this.s + 10) : Math.max(0, this.s - 6), false, past ? 1 : 0);
    this.hud.sync();
    // in a race the cost is real seconds standing still, the same as the computer's rigs pay
    if (racing && (past || RESET_HOLD > 0)) return this._busy(past ? SPOT_HOLD : RESET_HOLD, past ? "Spotted through: held " + SPOT_HOLD + " seconds" : "Back on the " + this.wayWord + ": held " + RESET_HOLD + " seconds");
    if (racing) return this.hud.say("Back on the " + this.wayWord + ".", 2);
    this.hud.say(past ? "Spotted through: set down just past it." : free ? "Towed back to the " + this.wayWord + "." : "Back on the " + this.wayWord + ". 30 seconds added.", 3);
  }
  // The trail score is shown: switched on in Settings, and this is a trail with obstacles driven for itself.
  scoring() { return !!(this.settings.score && this.card.n && !this.jobs && !this.play && !(this.race && this.race.on)); }
  // Another go at the obstacle you are in: back to its start, no time added, and it still counts as conquered if this one is clean.
  // Which obstacle Retry would take you to: the one you are in, or the last one if you came out of it without conquering it.
  // That offer stands until the next obstacle is behind you, when it passes to that one or goes away.
  retryOb() {
    if (this.jobs || this.heist || this.hunted) return null;      // recovery jobs: the trail's obstacles are just ground on the way
    const now = this.obNow(); if (now) return now;
    const i = this.obNext - 1, st = this.obState[i];
    return i >= 0 && st && st !== "done" ? this.world.obstacles[i] : null;
  }
  retry() {
    const ob = this.retryOb(); if (!ob || this.brawl && this.brawl.on || this.done || this.busy > 0) return;
    if (ob !== this.world.obstacles[this.obNext]) { this.obNext--; this.obState[this.obNext] = undefined; this.retries = 0; if (this.convoy && this.convoy.strap) this.convoy.unstrap(); }
    this.card.again(this.obNext); this.retries = (this.retries || 0) + 1; this.obHelp = false; this.obIn = 0; this.obLane = 0;
    this._spawn(Math.max(0, ob.s0 - 9), false, -1); this.hud.sync(); this.hud.say("Back at the start of " + ob.name + ". Attempt " + (this.retries + 1) + ".", 3); this._click();
  }
  // Skip: set down at the start of the next obstacle. From the plain driving that is the one ahead; at or in an obstacle
  // it is the one after, and the one left behind is marked skipped (not conquered). No time added, but the run is not a time.
  skipAhead() {
    if (this._fight()) return;
    if (this.play) return this.play.list(this.play.panel.hidden);      // nothing to skip to: the key opens the Go to list
    if (this.done) return;
    if (this.busy > 0) { this.hud.say(this.busyWhat + ". Skip works again in " + Math.ceil(this.busy) + " s."); return; }      // never a dead key
    if (this.jobs) return this.jobs.skipTo();      // recovery jobs: the next rig that needs pulling out
    const obs = this.world.obstacles, ob = obs[this.obNext];
    if (this.hunted) return; if (!ob) { this.hud.say("No obstacles left. The trail end is ahead."); return; }
    this.skipTo(this.s > ob.s0 - 14 ? this.obNext + 1 : this.obNext);
  }
  // Set down at the start of obstacle i, wherever the rig is: the keys on the progress bar. Obstacles jumped over are marked
  // skipped. Going back to one keeps what was conquered and offers the rest again. i past the last one: just beyond it.
  skipTo(i) {
    const obs = this.world.obstacles; if (this.heist || this.hunted || this.play || this.jobs || this.world.sections || !obs.length || this.done || this.busy > 0 || this._fight()) return;
    i = Math.max(0, Math.min(obs.length, i | 0));
    const ob = obs[i], last = obs[obs.length - 1], at = ob ? Math.max(0, ob.s0 - 10) : Math.min(this.world.length - 10, last.s1 + 8);
    if (ob && Math.abs(this.s - at) < 4 && this.obNext === i) { this.hud.say(ob.name + " is right here."); return; }
    if (this.convoy && this.convoy.strap) this.convoy.unstrap();
    for (let k = this.obNext; k < i; k++) if (this.obState[k] !== "done" && this.obState[k] !== "byp") this.obState[k] = "skip";
    for (let k = i; k < obs.length; k++) if (this.obState[k] === "skip") this.obState[k] = undefined;      // gone back: these are ahead again
    const fwd = at > this.s; if (fwd) this.skipped = true;
    this.card.again(i); this.obNext = i; this.obTold = -1; this.obHelp = false; this.obIn = 0; this.obLane = 0; this.retries = 0;
    this._spawn(at, false, ob ? -1 : 1); this.hud.sync(); this._click();
    this.hud.say(!ob ? "Skipped past " + last.name + ". This run will not count as a time." : fwd ? "Set down at " + ob.name + ". This run will not count as a time." : "Back at " + ob.name + ".", 3.5);
  }
  // Catch up with the convoy rig wherever it has got to: set down right behind it.
  // The Tumbler's jet flame: a pale core inside an orange plume, at the nozzle, lit while the jet is.
  // Nitrous: blue flame from under the tail while the shot lasts (gear-looks.js marks where), and the minute's wait after.
  // Weight transfer you can see. The suspension already dives, squats and leans by the real amount (a Wrangler dives
  // 2.4 degrees in a hard stop), which is hard to read from behind. The body shell alone is tipped a little further,
  // on a sprung, underdamped hinge: it settles into a stop, squats as it pulls away and nods back when the rig halts.
  // Looks only: the wheels, the physics and the camera are untouched. Soft, loose rigs get more than sports cars.
  _nod(dt) {
    // Kestrel leans at the spine. His body group persists across frames, so
    // adding suspension pitch here would accumulate through jumps and landings.
    if (this.veh.rig.slinger) return;
    const v = this.veh, body = this.model && this.model.body; if (!body || !(dt > 0)) return;
    const n = this.nod || (this.nod = { a: 0, w: 0, f: v.fwdSpeed, acc: 0 });
    let on = 0; for (const wh of v.wheels) if (wh.contact) on++;
    const raw = Math.max(-13, Math.min(13, (v.fwdSpeed - n.f) / dt)); n.f = v.fwdSpeed;
    n.acc += ((on >= 3 ? raw : 0) - n.acc) * Math.min(1, dt / 0.07);
    const want = n.acc / 9.81 * (NOD_BASE + NOD_LOOSE * (1 - (v.sharp == null ? 0.5 : v.sharp))) * Math.PI / 180;
    const om = 2 * Math.PI * NOD_HZ, zeta = CALM ? 1 : NOD_DAMP, h = Math.min(dt, 1 / 30);
    n.w += (om * om * (want - n.a) - 2 * zeta * om * n.w) * h; n.a += n.w * h;
    if (!(Math.abs(n.a) < 0.2)) { n.a = 0; n.w = 0; }
    if (Math.abs(n.a) > 1e-4) body.rotateX(n.a);
  }

  _nos(dt) {
    if (this.nosCool > 0) this.nosCool -= dt;
    if (!this.gear.has("nitrous")) return;
    if (!this.nosF) { this.nosF = [];
      this.model.root.traverse(o => { if (o.name === "NosFlame") this.nosF.push(o); });
      for (const o of this.nosF) { const cone = (r, l, col, op) => o.add(new THREE.Mesh(new THREE.ConeGeometry(r, l, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
        cone(0.075, 0.95, 0x1f5cff, 0.55); cone(0.05, 0.62, 0x53b4ff, 0.8); cone(0.026, 0.36, 0xe6f4ff, 0.95); o.visible = false; } }
    const on = this.veh.nitro > 0, k = this.nosK = (this.nosK || 0) + ((on ? 1 : 0) - (this.nosK || 0)) * Math.min(1, dt * (on ? 14 : 6));
    for (const o of this.nosF) { o.visible = k > 0.03; if (o.visible) o.scale.set(k * (0.85 + Math.random() * 0.3), k * (0.85 + Math.random() * 0.3), k * (0.75 + Math.random() * 0.5)); }
  }
  _jet(dt) {
    if (!(this.rig.jet || this.veh.afterburner) || this.pod) return;
    if (!this.flame) {
      const g = this.flame = new THREE.Group(), cone = (r, l, col, op) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, l, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); g.add(m); return m; };
      cone(0.2, 1.7, 0xff5a12, 0.55); cone(0.13, 1.15, 0xffb040, 0.8); cone(0.07, 0.7, 0xdfe8ff, 0.95);
      g.visible = false; let noz = null; this.model.root.traverse(o => { if (o.isMesh && o.material && o.material.name === "Afterburner") noz = o; });
      if (noz) { this.burn = noz.material; noz.geometry.computeBoundingBox(); noz.geometry.boundingBox.getCenter(g.position); g.position.z += 0.12; noz.add(g); }
    }
    const on = this.veh.jetOn, k = this.jetK = (this.jetK || 0) + ((on ? 1 : 0) - (this.jetK || 0)) * Math.min(1, dt * (on ? 9 : 5));
    this.flame.visible = k > 0.03;
    if (this.flame.visible) { const f = 0.85 + Math.random() * 0.3; this.flame.scale.set(k * (0.9 + Math.random() * 0.2), k * (0.9 + Math.random() * 0.2), k * f);
      if (on && this.parts) { const v = this.veh, m = v.m, bx = m[6], by = m[7], bz = m[8], ux = m[3], uy = m[4], uz = m[5], z = 1.1 + Math.random(), R = Math.random, o = this.flame.getWorldPosition(this._fw || (this._fw = new THREE.Vector3()));
        this.parts.emit(o.x + bx * z, o.y + by * z, o.z + bz * z, v.v[0] + bx * 6 + (R() - 0.5), v.v[1] + 0.6 + R(), v.v[2] + bz * 6 + (R() - 0.5), 1, 0.45 + R() * 0.3, 0.12, 0.7, 0.12 + R() * 0.12, 0.35, -1, 1.2); } }
    if (this.burn) this.burn.emissiveIntensity = 0.9 + k * 7;
  }
  // Eject: the Tumbler is finished and its driver rides on with the two front wheels, as the Batpod (js/batpod.js).
  async ejectPod() {
    if (this.pod || !this.rig.jet || this.done || this._ejecting) return; if (this.derby) return void this.derby.launch(); if (this.brawl && this.brawl.on) return void this.brawl.launch(); this._ejecting = true;
    let asset; try { asset = this.stock.has(POD) ? this.stock.take(POD) : await loadRig(POD, { low: this.settings.quality === "low", kit: this.kit }); } catch (e) { console.error(e); this._ejecting = false; this.hud.say("The Batpod would not release.", 3); return; }
    this._ejecting = false; if (this.heat || this.gone || this.pod) return; this.podOut(asset, leave(this.veh)); this.hud.say("Batpod away. The Tumbler is gone.", 4);
  }
  // Models a Tumbler may need at any moment, for as many of them as there are here (js/batpod.js).
  get stock() { return this._stock || (this._stock = new Stock(this.settings.quality === "low", this.kit)); }
  // go: what sets it on its way (leave, js/batpod.js), worked out while it was still the Tumbler.
  podOut(asset, go) {
    const v = this.veh, at = v.p.slice(); if (this.convoy && this.convoy.strap) this.convoy.unstrap(); v.winch = null; this.recovery && this.recovery.clear && this.recovery.clear();
    // The Tumbler stays where it stopped, burnt out, without the wheels that left.
    if (this.flame) this.flame.visible = false; this.wreck = new Husk(this, this.model.root, at, this.heat ? 7 : 0); this.sound.thud && this.sound.thud(1);
    pod(v, this.world, nv => this._aids(nv)); go(); this.pod = true;
    this.model = buildRig(POD, v, new Set(), asset); this.scene.add(this.model.root);
    this.grime = new Grime(this.model, v, this._grimeCols[0], this._grimeCols[1]);
    this.podWheels = ["FL", "FR", "RL", "RR"].map(n => this.model.root.getObjectByName(n)).map(w => w && w.parent && w.parent.parent).filter(Boolean);
    this.sound.start(engineOf(POD, []));
    this.hud.rebuild && this.hud.rebuild(); this._podKeys(); if (this.gadgets) this.gadgets.podded();
  }
  // Which of the two keys is there: Eject Batpod, or Reset Tumbler (not in a demolition: it is what is left of you).
  _podKeys() { const A = this.hud.act; if (!A || !A.eject) return; A.eject.hidden = !!this.pod; A.untumble.hidden = !this.pod || !!this.heat; }
  // Reset Tumbler: the Batpod is traded back for a whole Tumbler, where the Batpod stands.
  async resetTumbler(own) {
    if (!this.pod || this.done && !own || this._ejecting || this.heat && !own) return; this._ejecting = true;
    let asset; try { asset = this.stock.has(this.rig) ? this.stock.take(this.rig) : await loadRig(this.rig, { low: this.settings.quality === "low", kit: this.kit }); } catch (e) { console.error(e); this._ejecting = false; this.hud.say("The Tumbler would not come back.", 3); return; }
    const v = this.veh, m = v.m, fx = -m[6], fz = -m[8], heading = Math.atan2(fx, -fz), at = [v.p[0], v.p[2]];
    this.scene.remove(this.model.root); if (this.wreck) { this.wreck.clear(); this.wreck = null; }
    v.winch = null;
    remake(v, this.rig, this.gear, this.world, nv => this._aids(nv)); v.place(at[0], at[1], heading);
    this.pod = false; this.podWheels = null; this.flame = null; this.burn = null; this.jetK = 0;
    this.model = buildRig(this.rig, v, this.gear, asset); this.scene.add(this.model.root);
    this.grime = new Grime(this.model, v, this._grimeCols[0], this._grimeCols[1]);
    this.sound.start(engineOf(this.rig, this.gear));
    this.hud.rebuild && this.hud.rebuild(); this._podKeys(); if (this.gadgets) this.gadgets.podded();
    if (!own) this.hud.say("The Tumbler is back.", 3); this._ejecting = false;
  }
  _wreck(dt) {
    if (this.husks) for (const h of this.husks.slice()) h.update(dt);
    if (this.pod && this.podWheels) for (const g of this.podWheels) g.rotateZ(this.veh.podRoll || 0);
  }
  // Who the ferry carries: your rig, and the convoy rig when the computer drives it.
  _riders() { const r = this._rd || (this._rd = []), c = this.convoy; r.length = 0; r.push(this.veh); if (c && !c.remote && !c.isJob && c.veh) r.push(c.veh); return r; }
  // The map has set the rig down further on, or back: what it passed counts as skipped, what lies ahead is open again.
  mapped() {
    const obs = this.world.obstacles; if (!obs.length) return; let k = 0; while (k < obs.length && obs[k].s0 < this.s - 4) k++;
    for (let i = this.obNext; i < k; i++) if (this.obState[i] !== "done" && this.obState[i] !== "byp") this.obState[i] = "skip";
    for (let i = k; i < obs.length; i++) if (this.obState[i] === "skip") this.obState[i] = undefined;
    this.card.again(k); this.obNext = k; this.obTold = -1; this.obHelp = false; this.obIn = 0; this.obLane = 0; this.retries = 0;
  }
  jumpToConvoy() {
    if (this.hunted || this.heist && this.heist.online) return;      // (no jumping about in a hunt, or to whoever has the loot)
    const c = this.jumpT || this.convoy; if (!c || c.isJob || this.done || this.busy > 0 || this._fight()) return;
    const who = c.remote ? c.name : c.rig.name;
    if (c.remote && !c.seen) return;
    if (this.play) { if (Math.hypot(c.veh.p[0] - this.veh.p[0], c.veh.p[2] - this.veh.p[2]) < 25) this.hud.say(who + " is right here."); else this.play.jumpTo(c); return; }
    if (Math.abs(c.s - this.s) < 25) { this.hud.say(who + " is right here."); return; }
    if (c.strap) c.unstrap(true);
    if (c.s > this.s) this.skipped = true;      // jumping forward is a skip: the run is not a time
    // obstacles jumped over are not conquered
    for (let ob; (ob = this.world.obstacles[this.obNext]) && ob.s1 < c.s - 10;) { this.obState[this.obNext++] = "skip"; this.obHelp = false; this.retries = 0; }
    { const ob = this.world.obstacles[this.obNext]; if (ob && c.s - 10 > ob.s0 - 4) this.obHelp = true; }
    this._spawn(Math.max(0, c.s - 10), true); this.hud.sync(); this.hud.say("Caught up with " + who + ".", 3); this._click();
  }
  // the obstacle the rig is at or in, if any
  obNow() { const ob = this.world.obstacles[this.obNext]; return ob && this.s > ob.s0 - 4 && this.s < ob.s1 + 6 ? ob : null; }
  // what you drive on, in words: the lap, the town and the pass are a road
  get wayWord() { return this.world.meta.paved ? "road" : "trail"; }
  _len(m) { return this.settings.units === "km" ? Math.round(m) + " m" : Math.round(m * 3.281 / 5) * 5 + " ft"; }
  // Winch aiming: where the tap's line of sight meets the ground becomes the anchor, if the line can reach it.
  _aimAt(e) {
    const v = this.veh, w = this.world, r = this.app.canvas.getBoundingClientRect();
    const ray = (this._ray || (this._ray = new THREE.Raycaster()));
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const o = ray.ray.origin, d = ray.ray.direction; let hit = null;
    if (this.jobs && this.jobs.aim(ray.ray)) return this.hud.sync();      // a tap on the stuck rig: the line goes to it
    { const c = rigOn(ray.ray, this.rigs()); if (c) return this._hookRig(c); }
    for (let t = 0.5; t < 160; t += 0.35) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= w.height(x, z)) { hit = [x, w.height(x, z) + 0.25, z]; break; } }
    if (!hit) { this.hud.say("Tap the ground, not the sky."); return; }
    this._hookTo(hit);
  }
  // The controller's way: the middle of the view once it has been moved, else 12 m ahead of the bumper.
  _hookAhead() {
    const v = this.veh, A = this.aimer, x = v.p[0] + (A.moved ? A.x : -v.m[6] * 12), z = v.p[2] + (A.moved ? A.z : -v.m[8] * 12), y = this.world.height(x, z) + 0.25;
    const o = this.camera.position; if (this.jobs && this.jobs.aim(new THREE.Ray(o.clone(), new THREE.Vector3(x, y, z).sub(o).normalize()))) return this.hud.sync();
    // a rig there gets the line: near the spot, or, with the view not moved, anywhere straight ahead in reach
    let c = null, near = 1e9; for (const r of this.rigs()) { if (r.isJob || r.remote && !r.seen) continue; const p = r.veh.p, dx = p[0] - v.p[0], dz = p[2] - v.p[2], f = dx * -v.m[6] + dz * -v.m[8], d = Math.hypot(dx, dz);
      if ((Math.hypot(p[0] - x, p[2] - z) < 3.5 || !A.moved && f > d * 0.966 && d < WINCH_REACH) && d < near) { near = d; c = r; } }
    if (c) return this._hookRig(c);
    this._hookTo([x, y, z]);
  }
  // The line on another rig: the convoy rig, or another driver's (js/tie.js).
  _hookRig(c) {
    const who = c.remote ? c.name : c.rig.name, no = c.winchOn(); if (no) { this.hud.say(no); return; }
    this.aim = false; this.mateFor = null;
    this.hud.say("Winch hooked to " + (c.remote ? who : "the " + who) + (this.veh.winch.ext ? ", with the extension rope on" : "") + ". Hold your brake and Pull in brings them to you." + (c.remote ? " If they hold theirs, you go to them." : " Off the brake, you go to it."), 6);
    this.hud.sync(); this._click();
  }
  // The driver whose winch line is on our rig, if any.
  tied() { for (const r of this.remotes.values()) if (r && r.tie) return r; return null; }
  _hookTo(hit) {
    const v = this.veh, end = endOf(v, hit[0], hit[2]), h = v.hook(end, []);
    const dist = Math.hypot(hit[0] - h[0], hit[1] - h[1], hit[2] - h[2]);
    if (dist > WINCH_REACH) { this.hud.say("Too far: that is " + this._len(Math.max(dist, WINCH_REACH + 1.6)) + " and the line reaches " + this._len(WINCH_REACH) + "."); return; }
    if (dist < WINCH_NEAR) { this.hud.say("Too close to pull from. Tap further out."); return; }
    v.winch = { ax: hit[0], ay: hit[1], az: hit[2], len: Math.max(1.5, dist - 0.15), pull: true, auto: false, end, tension: 0, dist, ext: needsExtension(dist) };
    this.aim = false;
    this.hud.say("Winch hooked " + this._len(dist) + (end > 0 ? " ahead" : " behind") + (v.winch.ext ? ", with the extension rope on" : "") + ". Give it throttle to winch, or use Pull in to let the winch do the work.", 6);
    this._click();
  }
  // Convoy: send the other rig ahead or call it back behind, and the tow strap between the two.
  toggleConvoy() {
    const c = this.convoy; if (!c || c.remote || c.isJob || this.done) return;
    if (c.strap || c.line) { this.hud.say("Take the " + (c.strap ? "strap" : "winch line") + " off first."); return; }
    c.mode = c.mode === "lead" ? "follow" : "lead";
    this.hud.say(c.mode === "lead" ? c.rig.name + " is coming past to lead. Hold still or keep right." : c.rig.name + " will drop in behind you. Drive on past.", 4);
    this._click();
  }
  toggleStrap() {
    if (this._fight()) return;
    { const r = this.done ? null : this.tied(); if (r) { r.untie(true); this.hud.say(r.name + "'s winch line is off.", 2); this.hud.sync(); return this._click(); } }      // the same key lets go of a friend's line
    const c = this.convoy, v = this.veh; if (!c || this.done) return;
    if (c.isJob && c.free && !c.strap) { this.hud.say("The " + c.rig.name + " is already out."); return; }
    const who = c.remote ? c.name : c.rig.name;
    if (c.strap) { c.unstrap(true); this.hud.say("Strap off.", 2); this.hud.sync(); return this._click(); }
    if (v.speed > 1.5 || c.veh.speed > 1.5) { this.hud.say("Both rigs need to be stopped to hook the strap."); return; }
    const d = c.strapOn(true);
    if (d) { this.hud.say("Too far apart for the strap (" + this._len(d) + "). Get within " + this._len(STRAP_REACH) + "."); return; }
    { const ob = this.world.obstacles[this.obNext]; if (ob && this.s > ob.s0 - 12 && c.pulling) this.obHelp = true; }
    this.coach.easy(); this.mateFor = null; this.pullS = c.pulling && !c.remote && !c.isJob ? this.s : null;
    this.hud.say(c.isJob ? "Strap on the " + who + ". Take up the slack gently, then pull it clear." : c.remote ? (c.pulling ? "Strap on: " + who + " is in front and can pull you." : "Strap on: you are in front of " + who + ". Take up the slack gently.") : c.pulling ? "Strap on: " + who + " will pull you. Help with a little throttle." : "Strap on: you are pulling " + who + ". Take up the slack gently.", 5); this.hud.sync();
    this._click();
  }
  // ---------------------------------------------------------------- online convoy
  // Other drivers in the room. Each is a RemoteRig; `this.convoy` is the one nearest, which the Strap and Jump keys act on.
  _online() {
    const n = this.net;
    n.onJoined = d => { this._driver(d); if (!d.near) this.hud.news(d.name + (this.derby ? " is on the way to the pit." : " joined the convoy."), 4); };
    n.onLeft = id => { const r = this.remotes.get(id); this._drop(id); if (!r || r.near) return; this.hud.news(r.name + (this.derby ? " left." : " left the convoy."), 4); };
    n.onState = (id, a) => { const r = this.remotes.get(id); if (r) r.take(a, performance.now() / 1000); };
    n.onRoster = list => { if (this.ruin.link) this.ruin.link.again(); if (this.derby && this.derby.link) this.derby.link.reseated(); if (this.brawl) this.brawl.reseated(); for (const id of [...this.remotes.keys()]) this._drop(id); list.forEach(d => this._driver(d)); };
    n.onLink = (up, why) => { this.hud.say(up ? "Back online." : why || "Connection lost. Trying to get back to the room…", up ? 3 : 6); this.hud.sync(); };
    n.onEvent = e => {
      const r = this.remotes.get(e.from); if (!r) return;
      if (this.check && this.check.event(e, r)) return;
      if (e.kind === "regroup") { if (this.regroup) this.regroup.event(e, r); return; }
      if (this.drag && this.drag.event(e, r)) return;
      if (this.race && this.race.event(e, r)) return;
      if (e.kind === "strap" && e.n && e.n.length >= 4) {      // their winch line, on us (js/tie.js). One at a time: a second one, or one we cannot take, is sent back
        const was = this.tied();
        if (!r.seen || this.done || was && was !== r) this.net.event("unstrap", { to: r.id, n: [1] });
        else { r.tieOn(e.n); this.hud.say(r.name + " hooked their winch to you. Brake off: they pull you. Hold it: they come to you.", 5); }
      } else if (e.kind === "unstrap" && e.n && e.n[0] === 1) { if (r.line || r.tie) { r.unwinch(false); r.untie(false); this.hud.say(r.name + " took the winch line off.", 3); } }
      else if (e.kind === "strap" && e.n && r.seen && !this.done) {
        if (this.convoy && this.convoy !== r && this.convoy.strap) this.convoy.unstrap(true);
        this.convoy = r; r.strapOn(false, Math.max(3, Math.min(20, e.n[0])), !!e.n[1]);
        { const ob = this.world.obstacles[this.obNext]; if (ob && this.s > ob.s0 - 12 && r.pulling) this.obHelp = true; }
        this.hud.say(r.name + " hooked a strap to you" + (r.pulling ? " and can pull you." : ". You are in front."), 5);
      } else if (e.kind === "unstrap") { if (r.strap) { r.unstrap(false); this.hud.say(r.name + " took the strap off.", 3); } }
      else if (e.kind === "conquer" && e.text) this.hud.news(r.name + " conquered " + e.text + ".", 3);
      else if (e.kind === "finish" && e.n) { r.over = Math.max(1, r.s); this.hud.news(r.name + " finished" + (this.wayWord === "road" ? "" : " the trail") + (e.n[1] ? "." : " in " + fmtTime(e.n[0]) + "."), 5); }
      this.hud.sync();
    };
    if (!this.drag && !this.arena && !this.jobs && !this.raceSetup && !this.hunted && !this.heistSetup) this.regroup = new Regroup(this);
    const R = this.raceSetup ? null : this.race, D = this.drag;      // who can be asked to be ready: for a race on a trail, for a run down the strip
    if (this.harm && this.harm.link && !this.derby && !this.jobs && !this.raceSetup && !this.hunted && !this.heistSetup) this.brawl = new Brawl(this);      // a demolition, called on the spot
    const B = this.brawl, for_ = d => d === CALL ? B : R || D && { what: i => D.what(i), go: (i, ids) => D.begin(i, ids) };
    if (B || R || D) this.check = new ReadyCheck(this, { what: d => (for_(d) || { what: () => "a race" }).what(d), more: m => B ? B.more(m) : "", go: (d, ids, more) => for_(d).go(d, ids, more), busy: () => !!(B && B.on || R && R.on || D && D.racing()) });
    (n.drivers || []).forEach(d => this._driver(d));
  }
  async _driver(d) {
    const rig = RIG[d.rig] || this.rig; if (this.remotes.has(d.id) || !this.net) return;
    this.remotes.set(d.id, null);                       // the seat is taken while the model loads
    let asset = null; try { asset = await loadRig(rig, { low: this.settings.quality === "low", kit: this.kit }); } catch (e) { console.error(e); }
    if (this.gone || !this.remotes.has(d.id) || this.remotes.get(d.id)) return;
    if (!asset) { this.remotes.delete(d.id); return; }
    if (rig.jet) this.stock.fill(POD, [...this.remotes.values()].filter(q => q && q.rig.jet).length + 1 + (this.rig.jet ? 1 : 0));      // (before it is wanted: a Tumbler can turn into the Batpod at any moment)
    if (rig.cannon || rig.jet || rig.bond || rig.morph) this.guns(); const r = new RemoteRig(this, d, rig, asset); r.veh.rain = this.rain; r.grime = new Grime(r.model, r.veh, this._grimeCols[0], this._grimeCols[1]);
    this.remotes.set(d.id, r); if (this.derby) r.tag.visible = false; this.hud.sync(); if (this.drag && this.running) this.drag.crowd();
  }
  _drop(id) { if (this.derby && this.derby.link) this.derby.link.left(id); const r = this.remotes.get(id); this.remotes.delete(id); if (r) { if (this.convoy === r) this.convoy = null; if (this.jumpT === r) this.jumpT = null; r.dispose(); } this.hud.sync(); }
  // Voice chat (voice.js): the first press turns it on, the next ones mute and unmute. Off again is in the pause menu.
  pressVoice() { const V = this.app.voice; if (!V || this.net.local || !V.can) return; if (V.state === "off") this.app.setVoice(true); else V.press(); }
  // The other rigs drawn here: the other drivers', or the convoy rig, and with two drivers on recovery jobs the stuck one too.
  rigs() { if (!this.net) return this.convoy ? [this.convoy] : []; const o = []; for (const r of this.remotes.values()) if (r) o.push(r); if (this.jobs && this.jobs.c) o.push(this.jobs.c); return o; }
  // Once a frame: say where we are, move the others to where they were a moment ago, and pick the nearest.
  _net(dt) {
    const now = performance.now() / 1000, dark = Math.min(2, now - (this._netAt || now)); this._netAt = now; this.stood = Math.max(dark, (this.stood || 0) - dark * 0.25);      // stood: how long this device itself stood still lately (js/link.js)
    for (const r of this.remotes.values()) if (r) { r.advance(dt, now); r.talk(!this.net.local && !!this.app.voice && this.app.voice.talking(r.id)); }
    this.netT += dt;
    if (this.net.pair) { if (this.veh) this.net.state(pack(this.veh, this.s, this.inp, now, this.net.ms)); }
    else if (this.netT >= 1 / SEND_HZ && this.veh) { this.netT = Math.min(this.netT - 1 / SEND_HZ, 1 / SEND_HZ); this.net.state(pack(this.veh, this.s, this.inp, now, this.net.ms)); }
    this.pickT -= dt; if (this.derby) { if (this.pickT <= 0) { this.pickT = 0.5; if (!this.net.local) this._signals(now); } return; }      // (no strap, no jumping about, nobody to line up behind)
    if (this.pickT <= 0) {
      this.pickT = 0.5; const was = this.convoy; if (!this.net.local) this._signals(now); if (this.check && this.check.open) this.check.beat(); if (this.regroup) this.regroup.show();
      const J = this.jobs && this.jobs.c, job = J && !J.free && this.jobs.reach ? J : null;      // (the stuck rig comes first while it is in reach)
      if (J && (J.strap || J.winched)) this.convoy = J;
      else if (!(was && was.strap && this.remotes.get(was.id) === was)) {
        let best = job, bd = job ? -1 : 1e9;
        for (const r of this.remotes.values()) { if (!r || !r.seen) continue; const d = Math.hypot(r.veh.p[0] - this.veh.p[0], r.veh.p[2] - this.veh.p[2]); if (d < bd) { bd = d; best = r; } }
        this.convoy = best;
      }
      // with someone right beside you, the Jump key goes to the nearest of the others
      { const from = r => r.isJob ? 0 : Math.hypot(r.veh.p[0] - this.veh.p[0], r.veh.p[2] - this.veh.p[2]), c = this.convoy, old = this.jumpT; this.jumpT = null;
        if (c && from(c) < 25) for (const r of this.remotes.values()) if (r && r.seen && r !== c && from(r) >= 25 && !(this.jumpT && from(this.jumpT) <= from(r))) this.jumpT = r;
        if (old !== this.jumpT) this.hud.sync(); }
      // a driver who joins a run in progress is set down behind whoever is there, once
      if (this.joinAt && this.convoy) this._joinIn();
      if (was !== this.convoy) this.hud.sync(); else if (this.net.local) this.hud.gap();
    }
  }
  // Each friend's bars, and the name of whoever has a bad connection for the room line.
  _signals(now) {
    let weak = this.net.ms && tripLevel(this.net.ms) < 2 ? "your connection is slow" : "";
    for (const r of this.remotes.values()) { if (!r || r.near) continue; const n = r.link.level(now, this.stood); r.signal(n); if (!weak && n != null && n < 2) weak = r.name + (n ? " is lagging" : " has no signal"); }
    if (weak !== this.weak) { this.weak = weak; this.hud.sync(); }
  }
  // The guns in this game (js/cannon.js), made the first time a rig with one is in it.
  guns() { return this.cannon || (this.cannon = new Cannon(this)); }
  _joinIn() {
    const net = this.net, all = [...this.remotes.values()].filter(r => r && r.seen), far = all.filter(r => !r.near), room = net.pair && !net.local;
    // two on one computer, in a room: it is the friends they line up with, once those are in sight. With no friend in the room
    // there is nobody to make way for: one who comes later finds their own place (or this rig, which was here first, would be moved)
    if (room && !far.length) { if (!net.far.size) this.joinAt = false; return; }
    if (this.play && !all.every(r => this.world.groundIn(r.veh.p[0], r.veh.p[2], 30))) return;      // the ground round them first
    this.joinAt = false; if (this.started || this.raceSetup || this.drag) return;      // (a race against the computer has its own grid, the drag strip a lane for each: put back on the line now, its lights would stop)
    const c = room ? far.reduce((a, b) => b.s > a.s ? b : a) : this.convoy, head = this.world.startS ? this.world.startS - 4 : 0;
    if (this.play) { const d = r => Math.hypot(r.veh.p[0] - this.veh.p[0], r.veh.p[2] - this.veh.p[2]); return d(c) < 60 && all.every(r => d(r) > 7) ? undefined : this.play.jumpTo(c, room && !net.first ? 20 : 9); }      // no trail to line up along: beside them, wherever they have got to
    if (c.s - head > 30 && !net.local) return this._joinBehind(c, room && !net.first ? 21 : 10);
    const o = {}, clear = s => { this.world.pathAt(s, o); return all.every(r => Math.hypot(r.veh.p[0] - o.x, r.veh.p[2] - o.z) > 9); };
    let s = c.s >= 11 ? c.s - 10 : c.s + 11;      // at the trailhead: a rig's length clear of them
    if (room ? all.every(r => Math.hypot(r.veh.p[0] - this.veh.p[0], r.veh.p[2] - this.veh.p[2]) > 7) : Math.abs(c.s - this.s) >= 10) return;
    if (!net.local && !clear(s)) for (let k = 0, skip = room && !net.first ? 1 : 0; k < 9; k++) if (clear(head + 11 * k) && !skip--) { s = head + 11 * k; break; }
    this._spawn(s, true);
  }
  _joinBehind(c, back = 10) {
    for (let ob; (ob = this.world.obstacles[this.obNext]) && ob.s1 < c.s - back;) this.obState[this.obNext++] = "skip";
    { const ob = this.world.obstacles[this.obNext]; if (ob && c.s - back > ob.s0 - 4) this.obHelp = true; }
    this.skipped = true; this._spawn(Math.max(0, c.s - back), true); this.hud.sync();
    this.hud.say("You are with " + c.name + ", part way down the " + this.wayWord + ". This run will not count as a time.", 5);
  }
  // A rig on legs, in its own driver's hands: one stick for the way it goes, and one that aims.
  _walkTip(P, keys) { return P ? "Left stick walks any way you push it, right stick aims. " + gunLabel(this, P, 0) + " heavy laser, " + gunLabel(this, P, 1) + " green lasers, " + gunLabel(this, P, 2) + " grenades." : keys ? "W A S D walks, any direction. The arrow keys or a drag aim. F heavy laser, R green lasers, B grenades." : "Left stick walks any way you push it. The right one aims, or drag the screen."; }
  engineNow() { return engineOf(this.rig, this.gear); }
  get walks() { return !!(this.rig.tracks && this.rig.tracks.legs) && !this.kid; }
  // The view stays where its driver points it, and the rig goes its own way under it: the walker, the excavator, the helicopter.
  get roams() { return this.walks || this.flies || !!this.rig.arm && !this.kid; }
  // Which way the view looks, on the map
  sightLine() { const V = VIEWS[this.cam]; return (V.orbit ? this.camYaw + V.yaw : this.veh.heading()) + this.orbit; }
  // A helicopter in its own driver's hands (js/chopper.js): one stick for the way it goes over the ground, one that turns it and aims, and up and down.
  _flyTip(P, keys) { return P ? "Left stick flies any way, right stick turns and aims. " + P.label("gas") + " up, " + P.label("brake") + " down. " + P.label("down") + " chin gun, " + P.label("up") + " rockets." : keys ? "E goes up, Q down. W A S D flies any way, the arrow keys or a drag turn and aim. F rockets, R chin gun." : "Left stick flies any way you push it, the right one turns and aims. Hold Up or Down for height. Let go and it hovers."; }
  get flies() { return !!(this.rig.tracks && this.rig.tracks.rotor) && !this.kid; }
  // The stick as the view has it -> a way over the ground, and the nose where the view looks: turn the view and the helicopter comes round after it.
  _pilot(dt, inp) {
    { const C = this.veh.tracks, B = this.brawl && this.brawl.on; if (B && this.harm && this.harm.me) ceiling(this.veh, this.harm.me.dmg, true); else if (!this.derby && C.cap < 99) { C.cap = Infinity; this.veh.topOut = 0; } }      // (a demolition on the spot has the derby's ceiling)
    const v = this.veh, V = VIEWS[this.cam], { x, y } = inp.way, m = Math.hypot(x, y), hd = v.heading(), W = this.way || (this.way = { rel: 0, m: 0, up: 0 }), K = this.input.keys, on = c => K.has(c) ? 1 : 0;
    const kx = on("ArrowRight") - on("ArrowLeft"), ky = on("ArrowDown") - on("ArrowUp"); W.k = kx || ky ? Math.min(1, (W.k || 0.25) + dt * 1.8) : 0; if (W.k && !this.paused) this._look_by(kx * 2 * W.k * dt, ky * 0.9 * W.k * dt);
    if (V.orbit && !V.yaw) { this.camYaw += this.orbit; this.orbit = 0; }
    const sight = V.orbit ? this.camYaw + this.orbit : hd + this.orbit * 0.6, way = sight + (V.orbit ? V.yaw : 0) + (W.rel = m > 0.02 ? Math.atan2(x, y) : 0), up = inp.climb || 0, k = Math.pow(m, 1.6); W.m = m; W.up = (W.up || 0) + Math.max(-dt * 3, Math.min(dt * 3, up - (W.up || 0))); if (!up) W.up = 0;
    inp.fly = { x: Math.sin(way) * k, z: -Math.cos(way) * k, up: W.up, face: V.yaw ? undefined : sight }; inp.drive = Math.max(m, Math.abs(up)) * (Math.cos(way - hd) < -0.2 ? -1 : 1);
  }
  // Two sticks and no pedals: the walker, and any rig with `sticks: true` in its row, which gets the stick as `way` on its input and does with it what it likes.
  get sticks() { return this.walks || !!this.rig.sticks && !this.kid; }
  // The stick as the view has it -> a way on the map, and a way to face: where it is going, as far as its weapons still reach what the view is on, or backwards
  // when that is behind it. Standing, it turns on the spot once the view has gone further round than the cab does.
  _walk(dt, inp) {
    const v = this.veh, V = VIEWS[this.cam], { x, y } = inp.way, m = Math.hypot(x, y), hd = v.heading(), W = this.way || (this.way = { rel: 0, m: 0, astern: false, turning: false }), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), K = this.input.keys, on = c => K.has(c) ? 1 : 0;
    const kx = on("ArrowRight") - on("ArrowLeft"), ky = on("ArrowDown") - on("ArrowUp"); W.k = kx || ky ? Math.min(1, (W.k || 0.25) + dt * 1.8) : 0; if (W.k && !this.paused) this._look_by(kx * 2 * W.k * dt, ky * 0.9 * W.k * dt);
    if (V.orbit && !V.yaw) { this.camYaw += this.orbit; this.orbit = 0; }      // (its view belongs to the world and not to its nose: set down anew, both start together again)
    const sight = V.orbit ? this.camYaw + this.orbit : hd, eye = sight + (V.orbit ? V.yaw : 0); let face; W.m = m;
    if (W.nose = this._nosed(dt)) {      // (an animal goes nose first: js/nose.js)
      if (m > 0.02) { W.rel = Math.atan2(x, y); W.to = eye + W.rel; } W.astern = W.turning = false; const T = v.tool, sq = T.square ? T.square() : undefined; Object.assign(inp, nose(v, W.to, m, W, v.winch ? undefined : sq)); if (v.tracks.climb || v.tracks.wings) inp.stick = { m, to: W.to || 0, rel: W.rel || 0 }; return;
    }
    if (m > 0.02) {
      const rel = W.rel = Math.atan2(x, y); W.astern = Math.abs(rel) > (W.astern ? 1.65 : 2.05); W.turning = false; const way = W.to = eye + rel, a = W.astern ? way + Math.PI : way, off = wrap(a - sight);
      face = V.orbit && !V.yaw ? sight + Math.max(-FACING, Math.min(FACING, off)) : a; inp.go = { x: Math.sin(way) * m, z: -Math.cos(way) * m, face }; inp.drive = m * (Math.cos(way - hd) < -0.2 ? -1 : 1);
    } else { const off = Math.abs(wrap(sight - hd)); if (off > FACING + 0.15) W.turning = true; else if (off < 0.25) W.turning = false; W.astern = false; inp.go = { x: 0, z: 0, face: W.turning && !v.winch ? sight : undefined }; }
  }
  // Does it go nose first now? Everything alive does, and the robot while its hands and its cannon are at rest.
  _nosed(dt) { const v = this.veh, T = v.tool; if (this.rig.beast) return true; if (!this.rig.bot || !T) return false; const S = this.sight, at = T.busy || S && S.list.some(q => q.down); this.fought = at ? 0.9 : Math.max(0, (this.fought || 0) - dt); return !(this.fought > 0); }
  // On a wall (js/facade.js) the view comes round to face it, unless its driver has just looked elsewhere.
  _wallward(dt) { if (this.veh.time - (this._looked || -9) < 2.5) return 0; const o = this.veh.tracks.climb.facing - this.camYaw, a = Math.atan2(Math.sin(o), Math.cos(o)); return Math.abs(a) < 0.35 ? 0 : Math.max(-1.4, Math.min(1.4, a * 1.6)) * dt; }
  // How far the view of a walker turns by itself in dt: pushed up and to one side it walks a curve, the view coming round after it. Straight to the side, back, or while its driver aims, it stays put.
  _follow(dt) { const W = this.way, S = this.sight; if (!W || W.m < 0.05 || S && (S.aiming || S.swipes && S.swipes.size || S.list.some(q => q.down)) || this.input.keys.size && W.k) return 0; return Math.sin(W.rel) * Math.max(W.nose ? 0.45 : 0, Math.cos(W.rel)) * (W.nose ? 1.25 : 1) * FOLLOW * Math.min(1, W.m * 1.4) * dt; }
  // A controller in the hand (gamepad.js): the right stick looks around, one button looks behind, and the rumble
  // carries what the rig is doing: the ground (feel.js), the engine under load, tyres spinning or sliding, the limiter,
  // a gear going in.
  _pad(dt, inp) {
    const P = this.input.pads; if (!P || !P.connected) { this.lookBack = false; if (this.sight) this.sight.stick = false; return; }
    const v = this.veh; P.low = v.tc === "4L";
    // turn assist switched on and the stick hard over, but too fast for it: say so, or it looks broken
    const wait = v.turnAssist && Math.abs(P.steer) > 0.9 && Math.abs(v.fwdSpeed) > TURN_ASSIST_MS && Math.abs(v.fwdSpeed) < 2.5 * TURN_ASSIST_MS;
    this._taWait = wait ? (this._taWait || 0) + dt : 0;
    if (this._taWait > 0.5 && !(this.clock < this._taNext)) { this._taNext = this.clock + 30; this.hud.say("Turn assist is waiting: slow to under 12 mph.", 2.5); }
    // on an armed rig the stick is the aim: finer near its middle, slower on a rig, as full as ever at the end of its travel
    const S = this.sight && this.sight.armed && !this.aim ? this.sight : null, fine = S ? (0.35 + 0.65 * Math.min(1, P.lookX * P.lookX + P.lookY * P.lookY)) * (S.locked ? 0.6 : 1) : 1; if (S) S.stick = !!(P.lookX || P.lookY);
    if (P.lookX || P.lookY) { if (S && !this.canTurn) this.setCamera(0); this._look_by(P.lookX * 2.6 * fine * dt, P.lookY * 1.3 * fine * dt); }
    this.lookBack = !!P.held.lookback;
    if (this.paused || this.done || this.busy > 0) return P.quiet();
    let spin = 0, on = 0; for (const w of v.wheels) if (w.contact) { on++; spin = Math.max(spin, Math.min(1, (w.spin || 0) / 3)); }
    const sp = Math.abs(v.fwdSpeed), thr = Math.abs(inp.drive);
    const eng = this.started && !v.ev && !(v.stalled > 0) ? 0.03 + 0.1 * v.rpm * (0.35 + 0.65 * thr) : 0, lim = !v.ev && v.rpm > 0.985 && thr > 0.5 ? 0.22 : 0;
    const F = this.feel, slide = on && inp.handbrake && sp > 2 ? 0.35 : 0, hard = on && inp.brake > 0.85 && sp > 4 ? 0.25 : 0;
    P.rumble(eng + lim + spin * 0.45 + (on ? F.weak : 0), (on ? F.strong : 0) + spin * 0.25 + slide + hard * 0.6, spin * 0.6, Math.max(slide, hard));
    if (v.gearNo !== this._padGear) { if (this._padGear !== undefined && !v.ev) P.pulse(0.22, 70); this._padGear = v.gearNo; }
  }
  // Night and day, whenever the driver likes. The Playground has lamps of its own to switch with it.
  setNight(on) { if (this.hunted) return; if (this.play) this.play.night(on); else { this.night.set(on); this.hud.sync(); } }
  toggleNight() { if (this.hunted) return this.hunted.press(); if (this.heist && this.heist.press()) return; if (!this.arena) this.setNight(!this.night.on); }
  // The traction control switch (On, Sport, Off) and launch control: the driver's choice, kept between runs and rigs.
  _aids(veh) { veh.aidMode = Math.max(0, Math.min(2, this.settings.aids | 0)); veh.launchOn = !this.settings.launchOff; }
  // The drag strip or a lap circuit: traction and launch control have keys of their own on the driving screen there (hud.js).
  get onTrack() { const m = this.world.meta; return !!(m.drag || (m.paved && m.paved.loop)); }
  // From the menu's rows, with nothing said. Kid controls keep the aids on, whatever is picked for afterwards.
  useAids() { if (!this.kid) this._aids(this.veh); this.hud.sync(); }
  cycleAids() { if (this.veh.tracks) return; const m = (this.veh.aidMode + 1) % 3; this.settings.aids = m; this._aids(this.veh); if (this.app && this.app.persist) this.app.persist(); this.hud.say("Traction control " + AID_MODES[m].name.toLowerCase() + ". " + AID_MODES[m].tip, 3.5); this.hud.sync(); }
  toggleLaunch() { if (this.veh.tracks) return; const on = !this.veh.launchOn; this.settings.launchOff = !on; this._aids(this.veh); if (this.app && this.app.persist) this.app.persist(); this.hud.say(on ? "Launch control on. Hold the brake and the gas, then let go of the brake." : "Launch control off. The brake and the gas together is a burnout.", 3.5); this.hud.sync(); }
  // Drafting (js/road.js): how deep each rig driven on this screen is in the wake of another.
  _draft(dt) {
    const all = [this.veh], mine = [this.veh];
    if (this.race && this.race.cars) for (const r of this.race.cars) { if (r.veh) { all.push(r.veh); if (!r.view) mine.push(r.veh); } }
    if (this.convoy && this.convoy.veh) { all.push(this.convoy.veh); if (!this.convoy.remote) mine.push(this.convoy.veh); }
    if (this.remotes) for (const r of this.remotes.values()) if (r && r.veh) all.push(r.veh);
    for (const a of mine) { let d = 0; if (all.length > 1) for (const b of all) if (b !== a) d = Math.max(d, draftOf(a, b)); a.draft += (d - a.draft) * Math.min(1, dt * 4); }
    if (this.veh.draft > 0.45 && !this._draftSaid) { this._draftSaid = true; this.hud.tip("In the draft: less air to push, and less on the wings.", 3); }
  }
  nextCamera() { if (this.heist && this.heist.visit && this.heist.visit.next()) return; this.setCamera(VIEW_ORDER[(VIEW_ORDER.indexOf(this.cam) + 1) % VIEW_ORDER.length]); }
  setCamera(n) { if (this.mechanic) this.mechanic.mine = true; this.cam = n; this.orbit = 0; this.camPitch = 0; this.hud.say(VIEWS[n].name + " view", 2); }
  centreCamera() { if (this.mechanic && this.mechanic.recentre()) return; if (this.roams) this.camYaw = this.veh.heading(); else if (!this.orbit && !this.camPitch) return; this.orbit = 0; this.camPitch = 0; this.hud.say("View centred", 2); }
  get canTurn() { const V = VIEWS[this.cam]; return !!(V.orbit || V.look); }
  // How far down a view that circles the rig looks: more for a rig whose own body would hide what it is working on (`high` on its row).
  _tilt(V) { return V.pitch + (V.pitch < 0.6 ? this.rig.high || 0 : 0); }
  // Turn and tilt the view: yaw + to the right, pitch + down. A view that circles the rig cannot tilt below the ground line or past straight down.
  _look_by(yaw, pitch) {
    if (this.mechanic && this.mechanic.look_by(yaw, pitch)) return;      // (round the repair, while that is what is being watched)
    if (this.aim) return this.aimer.stick(yaw, pitch); if (this.sling && this.sling.look) return this.sling.look(yaw, pitch);
    const V = VIEWS[this.cam]; if (!V.orbit && !V.look) return;
    if (yaw) this._looked = this.veh.time; const was = this.camPitch; this._swung = (this._swung || 0) + yaw;
    this.orbit += yaw; while (this.orbit > Math.PI) this.orbit -= 2 * Math.PI; while (this.orbit < -Math.PI) this.orbit += 2 * Math.PI;
    const base = V.orbit ? this._tilt(V) : 0; this.camPitch = Math.max(Math.max(PITCH_LO, -0.04 - base), Math.min(Math.min(PITCH_HI, 1.42 - base), this.camPitch + pitch));
    this._tipped = (this._tipped || 0) + this.camPitch - was;
  }

  _key(code) {
    if (this.kid) { if (code === "Escape") this.togglePause(); else if (code === "KeyH" && !this.paused) this.kid.toot(); return; }      // small hands on a keyboard: only the arrows, H for the horn, and Esc
    if (code === "Escape" || code === "KeyP") return this.togglePause();
    if (this.paused) return;
    if (this.sight && this.sight.code(code)) return;      // a weapon's key (js/crosshair.js)
    const m = { Digit1: () => this.setTC("2H"), Digit2: () => this.setTC("4H"), Digit3: () => this.setTC("4L"), KeyT: () => this.cyclePressure(), KeyF: () => this.toggleLock("front"), KeyR: () => this.toggleLock("rear"),
      KeyQ: () => !this.play && this.toggleRearSteer && this.toggleRearSteer(), KeyE: () => this.rig.morph ? this.forms.press() : this.ejectPod(), Digit0: () => this.toggleNight(), Digit9: () => this.heist && this.heist.askCrew(true), Digit8: () => this.heist && this.heist.chase && this.heist.chase.quill.talk(), Digit4: () => this.cycleAids(), Digit5: () => this.toggleLaunch(), KeyG: () => this.gear.has("nitrous") ? this.useGear("nitrous") : this.hud.showDash(), Digit7: () => this.hud.showDash(), KeyL: () => this.heist ? this.heist.dropPlan() : this.jumpToConvoy(), Digit6: () => this.regroup && this.regroup.press(), Enter: () => { if (document.activeElement && document.activeElement.tagName === "BUTTON") return; if (this.check && this.check.open) this.check.answer(1); else if (this.drag && !this.kid && !this.drag.racing()) this.drag.press(); }, KeyO: () => this.skipAhead(), KeyB: () => this.toggleSway(), KeyN: () => this.toggleTurnAssist(), KeyK: () => this.toggleCrawl(), BracketLeft: () => this.setCrawlSpeed(this.veh.crawlSpeed - 1), BracketRight: () => this.setCrawlSpeed(this.veh.crawlSpeed + 1), KeyM: () => this.cycleMode(), KeyC: () => this.nextCamera(), KeyX: () => this.useGear("winch"), KeyZ: () => this.useGear("winch-pull"), KeyJ: () => this.net ? this.pressVoice() : this.toggleConvoy(), KeyU: () => this.toggleStrap(), KeyV: () => this.useGear("traction-boards"), KeyH: () => this.useGear("shovel"), Backspace: () => this.reset(), KeyY: () => this.retry(), KeyI: () => this.hud.shifter.toggle(), Period: () => this.hud.shifter.by(1), Comma: () => this.hud.shifter.by(-1) };
    if (m[code]) m[code]();
  }

  // ---------------------------------------------------------------- rules
  // Split times on a circuit: each named part of the lap is timed as the rig leaves it. The note that goes under the
  // next part's name says what the part took and where the lap stands against the best lap on record here (a best lap
  // keeps its own splits). A lap with a skip or a change of rig in it is not timed. Returns "" when there is nothing to say.
  _split(j) {
    const sp = this.splits || (this.splits = []), t0 = this.splitT || 0;
    const on = this.clock - (this.lap0 || 0); sp[j] = this.clock - t0; this.splitT = this.clock;
    if (this.skipped || this.drag) return "";
    const sv = this.app.save || {}, ref = sv.best && sv.best[this.trailId] && sv.best[this.trailId].splits, gold = sv.sect && sv.sect[this.trailId];
    let note = " · " + sp[j].toFixed(1) + " s";
    if (gold && gold[j] > 0 && sp[j] < gold[j]) note += " (fastest)";
    if (ref && ref.length > j) { let was = 0, ok = true; for (let k = 0; k <= j; k++) { if (!(ref[k] > 0) || sp[k] === undefined) ok = false; was += ref[k]; }
      if (ok) { const d = on - was; note += " · " + (d < 0 ? "−" : "+") + Math.abs(d).toFixed(1) + " vs best lap"; } }
    return note;
  }
  // The lap is over: what each part of it took, or null if one of them was not driven.
  lapSplits() {
    if (!this.world.sections || this.drag || this.rally) return null;
    const n = this.world.sections.length; this._split(n - 1); const sp = this.splits; if (sp.length !== n) return null; for (let k = 0; k < n; k++) if (!(sp[k] >= 0)) return null; return sp.map(x => Math.round(x * 10) / 10);
  }
  // Another place on the line for a rig that has not moved: where a track's end meets its beginning.
  along(s) { const w = this.world; this.s = Math.max(0, Math.min(w.length, s)); this.pi = 0; while (this.pi < w.ps.length - 1 && w.ps[this.pi] < this.s) this.pi++; }
  _finish() {
    this.done = true;
    if (this.race && this.race.on) this.race.crossed();
    const splits = this.race && this.race.road ? null : this.lapSplits();      // (laps: each was kept as it ended)
    this.result = { road: !!this.world.meta.paved, lap: !!(this.world.meta.paved && this.world.meta.paved.loop), heist: this.heist ? this.heist.result() : null, hunted: this.hunted ? this.hunted.result() : null, jobs: this.jobs ? this.jobs.result() : null, race: this.race && this.race.state === "over" ? this.race.result() : null, trail: this.trailId, rig: this.rig.id, ci: this.heist ? INDEX.heist.stats(this.rig, [...this.gear]).score : ["race", "heist"].includes(menuOf(this.trailId)) ? INDEX.race.stats(this.rig, [...this.gear]).score : this.ci || (this.ci = rigStats(this.rig, [...this.gear]).score), skipped: !!this.skipped, kid: !!this.kidRun, time: this.clock, resets: this.resets, length: this.world.startS ? this.world.finishS - this.world.startS : this.world.length, obstacles: this.world.obstacles.length, score: this.scoring() ? this.card.total() : null, conquered: this.obState.filter(x => x === "done").length, bypassed: this.obState.filter(x => x === "byp").length, splits, rally: this.rally ? this.rally.result() : null };
    if (this.net && !this.jobs && !this.raceSetup) this.net.event("finish", { n: [Math.round(this.clock), this.skipped ? 1 : 0] });
    const r = this.result; setTimeout(() => { if (this.done && this.result === r && !this.gone) this.app.finished(r); }, 1600);      // (not when a new race or the next trail has begun by then)
  }
  // Changing rig or gear mid-trail: what the run has done so far, and where the new rig is set down (the start of the
  // obstacle you are in or just failed, else right where you are).
  // here: to be put back exactly as it is (js/same-spot.js), not at the start of the obstacle it is in. The strip and the arena line their rigs up themselves.
  snapshot(here) {
    if (here) { const c = this.convoy, G = this.grime, line = this.drag || this.arena, view = {}; for (const k of ["cam", "zoom", "camYaw", "camPitch", "orbit", "backM", "bendN", "secNext", "splits", "splitT", "stage", "stageLog", "stageResets", "obTold", "retries"]) if (this[k] !== undefined) view[k] = this[k];
      return Object.assign(this.snapshot(), { s: line ? 0 : this.s, back: false, again: false, at: line ? null : { world: this.world, veh: still(this.veh), s: this.s, pi: this.pi, view, grime: { mud: G.mud, dust: G.dust, wet: G.wet }, convoy: c && !c.remote && !c.isJob ? { veh: still(c.veh), i: c.i, s: c.s, mode: c.mode } : null } }); }
    const ob = this.retryOb(), inOb = ob && ob === this.obNow();
    return { s: this.drag ? 0 : ob ? Math.max(0, ob.s0 - 9) : this.s, back: ob && !inOb, clock: this.clock, penalty: this.penalty, points: this.points, resets: this.resets, started: this.started,
      again: !!ob, jobs: this.jobs ? this.jobs.snapshot() : null, obNext: this.obNext, obState: this.obState.slice(), card: this.card.save(), checkS: this.checkS, uses: Object.assign({}, this.uses), gear: [...this.gear], rig: this.rig.id, skipped: !!this.skipped, kidRun: !!this.kidRun, night: this.night.on, harm: this.harm ? this.harm.keep() : null };
  }
  resume(k) {
    if (k.night !== undefined && k.night !== this.night.on) { if (this.play) this.play.night(k.night, true); else this.night.set(k.night, true); }      // a change of rig or gear keeps the hour
    this.clock = k.clock; this.penalty = k.penalty; this.points = k.points; this.resets = k.resets; this.started = k.started; this.checkS = k.checkS;
    this.obNext = k.obNext; this.obState = k.obState; this.obHelp = false; this.obIn = 0; this.obLane = 0; this.retries = 0;
    this.card.load(k.card); this.card.fresh();
    if (k.back && this.obNext > 0) { this.obNext--; this.obState[this.obNext] = undefined; }      // back for another go at the one just failed
    if (k.again) this.card.tries[this.obNext] = (this.card.tries[this.obNext] || 0) + 1;      // a change of rig inside an obstacle is another go at it
    for (const id in this.uses) if (k.uses[id] !== undefined && (id !== "tow-strap" || k.gear.includes(id))) this.uses[id] = Math.min(this.uses[id], k.uses[id]);
    this.kidRun = this.kidRun || !!k.kidRun; this.skipped = this.kidRun || k.skipped || k.rig !== this.rig.id || k.gear.join() !== [...this.gear].join();      // two builds in one run: not a time for either
    if (this.jobs) this.jobs.resume(k.jobs);
    if (k.at) this._stand(k); else if (!this.drag) this._spawn(k.s);
    if (this.harm) this.harm.give(k.harm);
    this._camera(1, true); this.hud.sync();
  }
  // Kid controls on or off, also in the middle of a drive. A run with any of it in is not a time and wins nothing in the logbook.
  // The Damage switch, in the middle of a drive.
  // A demolition against computers, alone (the menu's Demolition here): what it needs is made the first time.
  get canSpot() { return !this.net && !this.heist && !this.hunted && !this.derby && !this.jobs && !this.raceSetup && !this.kid && !this.done && !(this.race && this.race.on) && !(this.brawl && this.brawl.on) && !(this.busy > 0); }
  spot() { if (!this.harm) { this.harm = new Harm(this, false); this.harm.ui(); } if (!this.brawl) { this.brawl = new Brawl(this); this.brawl.ui(); } return this.brawl; }
  // Does this game move that rig?
  owns(veh) { return veh === this.veh || !this.net || !!(this.brawl && this.brawl.on && this.brawl.owns(veh)); }
  setDamage(on) { if (this.derby || this.brawl && this.brawl.keepDamage(on)) return; if (this.harm) this.harm.turn(on); else if (on) { this.harm = new Harm(this, true); this.harm.ui(); } this.hud.sync(); }
  setKid(on) {
    if (this.heist) { this.heist.chase.safe = !!on; if (on) this.hud.say("Kid controls sit this one out, and nobody gets arrested.", 4); return; }      // (the police chase is not for driving itself along a trail)
    if (this.hunted) { if (on) { this.hunted.gentle = this.hunted.core.gentle = true; this.hud.say("Kid controls sit this one out. The T-Rex only plays.", 4); } return; }
    if (on && !this.kid) { this.kidRun = this.skipped = true; this.kid = new Kid(this); if (this.harm) this.harm.fresh(); }      // (nothing is broken under them)
    else if (!on && this.kid) { const k = this.kid; this.kid = null; k.dispose(); this.hud.fit(true); }
  }
  togglePause() { if (this.replay && this.replay.on) { this.replay.skip = true; return; } if (this.done || this.app._swap || this.app._picking) return; this.paused = !this.paused; if(this.paused)this.sling?.cancelTouches(); this.app.paused(this.paused); this.sound.update(this.veh, this.paused); this.last = performance.now(); }

  // ---------------------------------------------------------------- camera and drawing
  _obNote(ob) { const note = afoot(this.rig, ob.note); return this.settings.units === "km" ? note : note.replace(/(\d+) cm/g, (m, n) => Math.round(n / 2.54) + " in").replace(/(\d+) m\b/g, (m, n) => Math.round(n * 3.281) + " ft"); }
  // Whoever is tied up by Kestrel's webs, as this screen sees them (js/webbed.js), and a word to the driver if it is this rig.
  _ties(dt) {
    const v = this.veh, all = [...new Set([...this._rigs(), ...(this.sling && this.sling.s.targets || [])])].filter(c => c.webbed > 0), W = this.world; if (!this.ties) { if (!all.length) return; this.ties = new Ties(this.scene); }
    this.ties.draw(dt, all, (x, z) => W.height(x, z)); for (const c of all) if (!(c.webbed > 0)) TIED.delete(c);
    if (v.webbed > 0 && !this.tiedUp) this.hud.say("You are webbed to the ground! It tears loose in a few seconds.", 3); this.tiedUp = v.webbed > 0;
  }
  _camera(dt, snap) {
    const v = this.veh, w = this.world, cam = this.camera, p = v.p, canvas = this.app.canvas;
    const aspect = canvas.width / Math.max(1, canvas.height), portrait = aspect < 0.9;
    if (this.replay && this.replay.on) { cam.aspect = aspect; cam.fov = portrait ? 72 : 56; cam.updateProjectionMatrix(); return this.replay.camera(); }
    if(this.sling)return this.sling.camera(dt,snap,aspect);
    // a steady camera: no shake, no speed zoom, no lean into turns (the owner asked for all of that to go)
    const z = this.zoom || 1;
    const aiming = this.aimer.live(), G = this._goal || (this._goal = {}); let hard = false;
    cam.aspect = aspect; const V = VIEWS[aiming ? 0 : this.cam]; cam.fov = (portrait ? 72 : 60) * (V.orbit ? 1 : Math.max(0.6, Math.min(1.25, z))); cam.updateProjectionMatrix();
    const hd = v.heading();
    let dy = hd - this.camYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (this.arena && v.airborne > 0.12 && !snap) dy = 0;      // in the arena the camera holds its line through a flip instead of swinging round with the nose
    dy = this.roams && !snap && V.orbit && !V.yaw && !aiming ? v.tracks && v.tracks.on ? this._wallward(dt) : this._follow(dt) : dy * (snap ? 1 : Math.min(1, dt * 3.2)); this.camYaw += dy;
    // While the driver is aiming, the aim stays where it is put as the rig turns under it: a turret's all the way round, a car's
    // as far as its weapons turn (past that the view comes along with the nose again).
    const S = this.sight, hold = S && S.aiming && !snap && !aiming;
    if (hold) { const o = this.orbit - dy, reach = v.gun ? Infinity : SWING; if (Math.abs(o) < reach || Math.abs(o) < Math.abs(this.orbit)) this.orbit = Math.atan2(Math.sin(o), Math.cos(o)); }
    const swung = this._swung || 0, tipped = this._tipped || 0; this._swung = this._tipped = 0;
    const yaw = this.camYaw + this.orbit + (V.orbit ? (this.drag && this.drag.lane() > 0 ? -V.yaw : V.yaw) : 0) + (this.lookBack ? Math.PI : 0);
    // (on the drag strip the side view stands on the outside, not in the other lane's rig)
    // a view from the rig itself (hood, bumper) can be turned to look around: the same turn and tilt, about its own spot
    const turn = () => { const o = this.orbit + (this.lookBack ? Math.PI : 0), dx = lx - tx, dz = lz - tz, c = Math.cos(o), s = Math.sin(o); lx = tx + dx * c - dz * s; lz = tz + dz * c + dx * s; ly -= this.camPitch * 12; };
    let tx, ty, tz, lx, ly, lz;
    if (this.drone > 0 && this.droneT < DRONE_UP) {
      // lift-off: watch the drone climb away from the roof before the view cuts to its camera
      this.drone -= dt; this.droneT += dt; const k = this.droneT / DRONE_UP, t = [0, 0, 0]; v.toWorld(0, this.rig.roof - v.cgH + 0.3 + k * k * 7, -k * k * 5, t);
      this.droneModel.place(t[0], t[1], t[2], hd, this.droneT);
    }
    if (this.drone > 0 && this.droneT >= DRONE_UP) {
      this.drone -= dt; this.droneT += dt; this.droneModel.hide();
      const k = Math.min(1, (this.droneT - DRONE_UP) / (this.droneLen - DRONE_UP - 0.5)), o = {}; w.pathAt(this.droneA + (this.droneB - this.droneA) * k, o);
      const side = 5 * Math.sin(k * Math.PI);
      tx = o.x - o.hx * 11 - o.hz * side; tz = o.z - o.hz * 11 + o.hx * side; ty = Math.max(w.height(o.x, o.z), w.height(tx, tz)) + 7.5; lx = o.x + o.hx * 5; lz = o.z + o.hz * 5; ly = w.height(lx, lz);
    } else if (aiming) {                    // placing the winch line: the view is on the ground, not the rig (js/aim.js)
      hard = this.aimer.camera(dt, portrait, G); tx = G.tx; ty = G.ty; tz = G.tz; lx = G.lx; ly = G.ly; lz = G.lz;
    } else if (this.cam === 2) {            // over the bonnet, from just ahead of the windscreen (from the seat, the detailed rigs' roof and mirror filled a phone's screen)
      const t = [0, 0, 0]; v.toWorld(0, (this.rig.hood + this.rig.roof) / 2 - v.cgH, -v.a + this.rig.ws - 0.2, t); tx = t[0]; ty = t[1]; tz = t[2];
      v.toWorld(0, this.rig.hood - v.cgH - 0.3, -v.a - 12, t); lx = t[0]; ly = t[1]; lz = t[2]; turn();
    } else if (this.cam === 5) {            // on the front bumper, looking at the ground the front wheels are about to meet
      const t = [0, 0, 0], h = Math.max(0.45, this.rig.hood * 0.6); v.toWorld(0, h - v.cgH, -v.a - this.rig.fo - 0.15, t); tx = t[0]; ty = Math.max(t[1], w.height(t[0], t[2]) + 0.25); tz = t[2];
      v.toWorld(0, h - v.cgH - 2.6, -v.a - this.rig.fo - 12, t); lx = t[0]; ly = t[1]; lz = t[2]; turn();
    } else if (this.cam === 7) {            // low behind the rear axle, looking forward under the rig: the diffs, and what the rear wheels are on
      const t = [0, 0, 0]; v.toWorld(0, 0.35 - v.cgH, v.b + this.rig.ro + 3.4, t); tx = t[0]; tz = t[2]; ty = w.height(tx, tz) + 0.4;
      v.toWorld(0, 0.45 - v.cgH - (portrait ? 1 : 0), -v.a, t); lx = t[0]; ly = t[1]; lz = t[2];
    } else if (this.cam === 3) {            // by the front wheel, the spotter's view
      const t = [0, 0, 0]; v.toWorld(-this.rig.w * 1.35, 0.25, -v.a - 2.6, t); tx = t[0]; ty = Math.max(t[1], w.height(t[0], t[2]) + 0.5); tz = t[2];
      v.toWorld(0, -0.1, -v.a * 0.3, t); lx = t[0]; ly = t[1]; lz = t[2];
    } else {
      // a recovery job: with the stuck rig hooked on behind, the view eases back and up until both rigs are in it
      const want = this.jobs && this.jobs.behind() ? 1 : 0, tow = this.tow = snap ? want : (this.tow || 0) + (want - (this.tow || 0)) * Math.min(1, dt * 2);
      const far = this.cam !== 0, dist = (V.dist + v.L * 0.35 + (this.rig.back || 0) + (portrait ? 1.8 : 0) + (this.derby && this.flies ? 2.5 : 0) + 5 * (this.aloft = snap ? 0 : (this.aloft || 0) + ((v.tracks && v.tracks.fly ? 1 : 0) - (this.aloft || 0)) * Math.min(1, dt * 1.5))) * z + tow * (far ? 4 : 8), pitch = this._tilt(V) + (far ? 0 : tow * 0.2) + (this.derby && this.flies && this.cam < 2 ? 0.2 : 0) + this.camPitch;      // (over a pit a helicopter looks down)
      tx = p[0] - Math.sin(yaw) * dist * Math.cos(pitch); tz = p[2] + Math.cos(yaw) * dist * Math.cos(pitch); ty = p[1] + 0.9 + dist * Math.sin(pitch);
      // in the derby's small pit the camera stays inside the wall: it comes in and keeps its height, never into the seats. (Before the ground is
      // looked at: that goes up past the wall, and with a rig backed up to it the view was thrown 10 m up, looking down at the bonnet.)
      const wx = tx, wy = ty, wz = tz, tight = S && S.armed; let near = 1;
      if (this.derby) { const gate = this.derby.yard && this.derby.yard.id === "coliseum";      // (its two gates stand out from the wall, and a low view of a horse was inside the stone over one)
        let u = 1; while (u > 0.25 && this.derby.out(p[0] + (tx - p[0]) * u, p[2] + (tz - p[2]) * u) > ((this.flies || v.tracks && v.tracks.fly) && v.tracks.clear > 2 ? 4 : gate && Math.abs(p[2] + (tz - p[2]) * u) < 6.5 ? -1.35 : -0.4)) u -= 0.02;      // (from up there it may stand over the wall)
        if (u < 1) { near = u; ty += (1 - u) * dist * 0.2; tx = p[0] + (tx - p[0]) * u; tz = p[2] + (tz - p[2]) * u; } }
      // keep the ground from getting between the camera and the rig
      let lift = 0;
      for (let k = 1; k <= 6; k++) { const u = k / 6, x = p[0] + (tx - p[0]) * u, z = p[2] + (tz - p[2]) * u, y = p[1] + 0.9 + (ty - p[1] - 0.9) * u; lift = Math.max(lift, (w.height(x, z) + 0.7 - y) / u); }
      ty += Math.min(lift, 14);
      // in a city, keep walls from getting between them too: the camera comes in to the near side of the wall
      const built = this.city || this.play && this.play.sight && this.play; if (built) { const u = built.sight(p[0], p[2], tx, tz, ty); if (u < 1) { near *= u; tx = p[0] + (tx - p[0]) * u; tz = p[2] + (tz - p[2]) * u; ty = p[1] + 0.9 + (ty - p[1] - 0.9) * Math.max(u, 0.6); } if (built.over) ty = Math.min(ty, built.over(tx, tz)); }
      // it looks a little ahead of the rig; from high overhead that would slide the rig down the screen (and on a phone under
      // the controls), so there it looks at the rig, or behind it
      // Aiming: what the finger or the stick did this frame goes straight into the view and is not eased, or the aim trails behind it and runs on
      if (hold && this._look && (swung || tipped)) {
        const at = (y, q) => { const h = dist * Math.cos(q), f = 2.5 - (portrait ? 5 : 2) * Math.max(0, (Math.sin(q) - 0.6) / 0.4); return [-Math.sin(y) * h, dist * Math.sin(q), Math.cos(y) * h, Math.sin(y) * f, 0, -Math.cos(y) * f]; }, a = at(yaw - swung, pitch - tipped), b = at(yaw, pitch), c = cam.position, l = this._look, d = i => (b[i] - a[i]) * near, e = i => d(i) + (b[i + 3] - a[i + 3]) - (b[i] - a[i]);
        c.x += d(0); c.y += d(1); c.z += d(2); l.x += e(0); l.y += e(1); l.z += e(2);
      }
      const ahead = 2.5 - (portrait ? 5 : 2) * Math.max(0, (Math.sin(pitch) - 0.6) / 0.4);
      lx = p[0] + Math.sin(yaw) * ahead; lz = p[2] - Math.cos(yaw) * ahead; ly = p[1] + (portrait ? -0.9 : 0.7); if (this.flies && V.orbit && this.cam !== 4) { ty += 2.4; ly += this.derby ? 1.8 : 3.6; }      // (over the rotor, and the helicopter low in the picture: it flies toward the middle of the view and shoots at it)
      // Weapons go where the view points, so with a wall behind them it goes on pointing where it did: the camera comes in over the roof, and looks the same way
      if (tight && near < 1) { ty = Math.max(ty, p[1] + this.rig.roof - v.cgH + Math.min(1.1, (1 - near) * 4)); lx += tx - wx; ly += ty - wy; lz += tz - wz; }
    }
    const flying = this.drone > 0 && this.droneT >= DRONE_UP;
    // Easing toward a moving rig leaves the camera behind by its speed over the easing rate: 9 m at 140 mph, and the point
    // it looks at ended up behind the car. So as speed builds, both are carried along with the rig and only the rest is
    // eased. Sideways and forwards only (bumps stay soft), and not at a crawl, where the easing hides the rocking.
    const was = this._camP || (this._camP = [p[0], p[2]]), mx = p[0] - was[0], mz = p[2] - was[1]; was[0] = p[0]; was[1] = p[2]; if ((this.flies || v.tracks && v.tracks.fly) && !snap && !flying && this._look && V.orbit) { const my = v.v[1] * dt * 0.8; cam.position.y += my; this._look.y += my; }
    if (!snap && !flying && this._look) {
      const u = Math.min(1, Math.max(0, (Math.hypot(v.v[0], v.v[2]) - 4) / 10)), c = u * u * (3 - 2 * u);
      if (V.orbit) { cam.position.x += mx * c; cam.position.z += mz * c; }
      this._look.x += mx * c; this._look.z += mz * c;
    }
    // While the driver is out mending the rig the view goes round to see the work, then back to where it was put (js/mechanic.js).
    const M = this.mechanic && !snap && !aiming && !flying ? this.mechanic.watch(portrait, this.zoom || 1) : null; if (M) { [tx, ty, tz, lx, ly, lz] = M; this._after = 1.6; } else if (this._after > 0) this._after = v.speed > 2.5 && V.orbit || snap ? 0 : this._after - dt;
    if (M || this._after > 0) { swing(cam.position, p, tx, ty, tz, 1 - Math.exp(-dt * (M ? 2.6 : 3.4))); if (this._look) { const e = 1 - Math.exp(-dt * 4); this._look.x += (lx - this._look.x) * e; this._look.y += (ly - this._look.y) * e; this._look.z += (lz - this._look.z) * e; cam.lookAt(this._look); return; } }
    else if (snap || hard || !V.orbit && !flying) cam.position.set(tx, ty, tz);
    else { const k = Math.min(1, dt * (flying ? 2.5 : 6)); cam.position.x += (tx - cam.position.x) * k; cam.position.y += (ty - cam.position.y) * k; cam.position.z += (tz - cam.position.z) * k; }
    this._look = this._look || new THREE.Vector3(lx, ly, lz);
    const k = snap || hard ? 1 : Math.min(1, dt * (hold && V.look ? 25 : 10)); this._look.x += (lx - this._look.x) * k; this._look.y += (ly - this._look.y) * k; this._look.z += (lz - this._look.z) * k;
    cam.lookAt(this._look);
  }
  render() {
    const dt = Math.min(0.1, (performance.now() - (this._lr || performance.now())) / 1000 || 0.016); this._lr = performance.now();
    const v = this.veh;
    this.app.fit();
    this.model.sync(this.inp); if (this.wrecker) this.wrecker.update(dt, CALM); this._nod(dt); this._jet(dt); this._nos(dt); this._wreck(dt); if (this.gadgets && this.gadgets.post) this.gadgets.post(dt);
    mend(this, dt);
    for (const c of this.rigs()) { c.sync(); if (c.grime) c.grime.update(dt, this.rain); }
    this.grime.update(dt, this.rain); if (this.race) this.race.sync(dt); if (this.heist) this.heist.sync(dt); if (this.hunted) this.hunted.sync(dt); if (this.derby) this.derby.sync(dt); if (this.harm) this.harm.draw(dt); if (this.brawl) this.brawl.draw(dt);
    if (this.heist && this.heist.visit && this.heist.visit.draw()) return;      // inside with the crew: that room is the whole picture (js/heist-visit.js)
    this._camera(this.app.hooks && this.app.hooks.dt || dt); if (this.cannon) this.cannon.draw(); if (TIED.size || this.ties) this._ties(this.paused ? 0 : this.app.hooks && this.app.hooks.dt || dt); this.digs.draw(); this.hunt.draw(); if (this.gadgets && this.gadgets.draw) this.gadgets.draw();
    const c = this.camera.position;
    this.view.update(v.p[0], v.p[2], 1, this.q);
    this.view.light.time.value = performance.now() / 1000;
    { const L = this.view.light, fx = v.m[6], fz = v.m[8], fl = Math.hypot(fx, fz) || 1; L.rig.value.set(v.p[0], v.p[1], v.p[2], 0); L.rigBox.value.set(fz / fl, -fx / fl, v.halfTrack + 0.45, v.L * 0.5 + 0.95); }      // the shade the ground wears under the rig
    this.sky.follow(v.p, c); if (this.clouds) this.clouds.update(dt); if (this.cascade) this.cascade.update(v.p); if (this.fall) this.fall.update(dt, c); this.night.update();
    { const s = this.hill.update(dt, v.p[0], v.p[2], this.night.on); if (!this.night.on) this.sky.sun.intensity = this.sky.sunFull * (0.38 + 0.62 * s); }      // the rig in the shade of a hill: the sun lamp dims, so it and everything near it are in that shade      // (in a hill's shade the sky still lights from the sun's side: a little of it stays, so the ground is not flat and black)
    const flyby = this.drone > 0;
    this.markers.update(flyby ? this.droneA - 3 : this.s, !this.heist && !this.hunted && !(this.brawl && this.brawl.on), flyby || this.gadgets && this.gadgets.flying ? null : v, this.settings.brakeLine !== false);   // the orange line down the trail shows for everyone, with or without a spotter
    if (this.spotter) this.spotter.update(dt, v, this.s, this.world.obstacles[this.obNext] || this.world.obstacles[this.world.obstacles.length - 1]);
    this.recovery.update(v, this.world); this.aimer.update();
    { const c = this.convoy, W = c && !c.remote && !c.isJob && c.veh.winch; if (W && !this.line2) this.line2 = new Recovery(this.scene); if (this.line2) this.line2.update({ winch: W || null }, NO_BOARDS); }      // the convoy rig's own winch line
    { const r = this.net && this.tied(), st = r && v.strap2; if (st && !this.line3) this.line3 = new Recovery(this.scene); if (this.line3) this.line3.update({ winch: st && st.hx !== undefined ? st : null }, NO_BOARDS); }      // a friend's winch line on this rig
    this.model.view?.(this.renderer,this.scene,this.camera,this.settings.quality); for (const c of this.rigs()) c.model.view?.(this.renderer,this.scene,this.camera,this.settings.quality);
    if (this.post) {
      if (this.post.air) {      // High: what the air has to go by (js/air-high.js). Thicker with a low sun, in rain and at night
        const L = this.post.light || (this.post.light = { suns: this.cascade.lights, dir: this.sky.sunDir, col: new THREE.Color(), lamps: [] }), n = this.night, W = this.sky.weather, el = this.sky.sunDir.y;
        L.night = n.on; L.lamps = n.on && n.lights ? [n.lights.head, n.lights.bar] : L.lamps.length ? [] : L.lamps; L.floor = v.p[1] - 2; L.thick = n.on ? 1 : (W && (W.rain || W.snow) ? 1.5 : 1) * (0.6 + 1.2 * Math.max(0, Math.min(1, (0.62 - el) / 0.45)));
        L.col.copy(this.sky.sun.color).multiplyScalar(n.on ? 0.03 : Math.min(1.2, this.sky.sun.intensity / 3)); this.post.air.on = this.pace.rich > 0 ? 1 : 0;
      }
      // the air: mist in the valleys when the sun is low or the weather is in (none on flat country), shafts of light
      // from a low sun, and the edges of the picture streaking past 55 mph (not for someone who asked for less motion)
      const fx = this.post.fx, h = this.hill, el = this.sky.sunDir.y, W = this.sky.weather, sp = Math.hypot(v.v[0], v.v[1], v.v[2]);
      const lie = h.done ? Math.max(0, Math.min(1, (h.relief - 50) / 150)) : 0;
      fx.floor = h.floor || 0; fx.mist = lie * (W && (W.rain || W.snow) ? 1 : this.night.on ? 0.5 : 0.3 + 0.7 * Math.max(0, Math.min(1, (0.62 - el) / 0.35)));
      fx.shafts = this.night.on || (W && W.cloud >= 1) ? 0 : 0.25 + 0.5 * Math.max(0, Math.min(1, (0.7 - el) / 0.4));
      if (this.polar) { if (!(W && (W.rain || W.snow))) fx.mist = 0; fx.shafts *= 0.3; }      // the driest, clearest air there is
      const want = CALM ? 0 : Math.max(0, Math.min(1, (sp - 25) / 35)); fx.speed += (want - fx.speed) * Math.min(1, dt * 3);
    }
    if (this.reflect) {
      // true reflections (not on Low): mirrored in the nearest pool, or in the ground under the rig when it is puddles and wet road
      // that shine; not drawn at all on a dry stretch
      const W = this.sky.weather, x = v.p[0], z = v.p[2]; let lvl = null, best = 140;
      // only a pool that is on screen, and near enough for its size to show a reflection (a 5 m puddle 100 m off is a few pixels)
      const fr = this._reflFr || (this._reflFr = { f: new THREE.Frustum(), m: new THREE.Matrix4(), s: new THREE.Sphere() });
      fr.f.setFromProjectionMatrix(fr.m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
      for (const p of this.world.waters) {
        const R = Math.max(p.rx, p.rz), d = Math.hypot(p.x - x, p.z - z) - R;
        if (d >= best || d > Math.max(40, Math.min(140, 25 + 6 * R))) continue;
        fr.s.center.set(p.x, p.level, p.z); fr.s.radius = R;
        if (fr.f.intersectsSphere(fr.s)) { best = d; lvl = p.level; }
      }
      if (lvl === null && this.settings.quality !== "lite" && ((W && W.rain) || this.world.surface(x, z) === MUD)) lvl = this.world.ground(x, z);
      if (lvl === null) this.reflect.off(); else this.reflect.render(this.scene, this.camera, lvl, this.water.meshes);
    }
    if (this.surround) { this.surround.under(v, this.model.root); this.surround.update(this.scene, v.p, [this.model.root, this.parts.points || this.parts.mesh, this.markers.group || this.markers.line, ...this.grass.kinds.map(k => k.im)].filter(o => o && o.isObject3D), this.forest); }
    if (this.post) this.post.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    if (this.brawl) { this.brawl.dispose(); this.brawl = null; } if (this.husks) for (const h of this.husks.slice()) h.clear();
    if (this.harm) this.harm.dispose();
    if (this.pace) this.pace.dispose(); if (this.aimer) this.aimer.dispose();
    if (this.map) this.map.dispose();
    if (this.raceday) this.raceday.dispose(); if (this.polar) this.polar.dispose();
    if (this.farWoods) this.farWoods.dispose();
    if (this.rally) this.rally.dispose();
    this.running = false; if (this.kid) { this.gone = true; this.kid.dispose(); this.kid = null; } if (this.gadgets) this.gadgets.dispose(); if (this.cannon) this.cannon.dispose(); if (this.digs) this.digs.dispose(); if (this.hunt) this.hunt.dispose(); if (this.forms) this.forms.dispose(); if (this.alive) this.alive.dispose(); if (this.wrecker) this.wrecker.dispose();
    this.sling?.dispose(); this.ties?.dispose(); TIED.clear(); this.ruin.dispose();
    const c = this.app.canvas; c.removeEventListener("pointerdown", this._pd); c.removeEventListener("pointermove", this._pm); c.removeEventListener("pointerup", this._pu); c.removeEventListener("pointercancel", this._pu); c.removeEventListener("lostpointercapture", this._pu); if (this._relOff) this._relOff(); c.removeEventListener("wheel", this._wh);
    this.gone = true; for (const r of this.remotes.values()) if (r) r.dispose(); this.remotes.clear(); if (this.net) { this.net.onJoined = this.net.onLeft = this.net.onState = this.net.onEvent = this.net.onLink = this.net.onRoster = null; this.convoy = null; }
    for (const k of ["cascade", "check", "regroup", "jungle", "night", "hill", "reflect", "clouds", "surround", "post", "jobs", "race", "heist", "hunted", "convoy", "mechanic", "model", "view", "grass", "stones", "forest", "rocks", "water", "tracks", "marks", "fall", "markers", "track", "city", "drag", "arena", "play", "spotter", "droneModel", "laid", "parts", "recovery", "line2", "line3", "sky", "hud"]) if (this[k]) this[k].dispose();
    if (this.scene) this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.kit.dispose();
    if (this.amb) { this.amb.dispose(); if (this.sound.amb === this.amb) this.sound.amb = null; }
    this.sound.update({ rpm: 0, load: 0, stalled: 1, wheels: [], fwdSpeed: 0 }, true);
  }
}
