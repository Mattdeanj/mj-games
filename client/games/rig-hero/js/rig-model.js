import { steady } from "./steady.js";
import { buildKestrel } from "./sling-model.js";
import { buildRanger } from "./ranger-model.js";
import { detailedRig } from "./wrangler.js";
// Bind one self-contained glTF to the simulation. Ground-space Body and four
// axle-centred wheel nodes use metres, right/up/back, just like Vehicle.
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MUD, SAND, DIRT, GRAVEL } from "./surfaces.js";
import { gearLooks } from "./gear-looks.js";
import { tyreSquash } from "./tyre-squash.js";
import { Driver, loadDriver, slideSeat } from "./driver.js";
import { buildTank } from "./tank-model.js";
import { buildWalker } from "./walker-model.js";
import { buildCoppersmith } from "./coppersmith-model.js";
import { buildBeast } from "./beast-model.js";
import { buildChopper } from "./chopper-model.js";
import { lighten } from "./lighter.js";

const detailedIds = new Set(["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class"]);
// Rigs rebuilt on tools/rig-hero/detail.mjs: compressed like the five above and lit by the same studio probe.
const kitIds = new Set(["coppersmith", "m1-abrams", "ibex-walker", "t-rex", "utahraptor", "hippo", "crocodile", "princess", "cowboy", "tamarack", "caldera", "undertow", "bulldozer", "excavator", "apache", "cybertruck", "ineos-grenadier", "aston-db5", "tesla-roadster", "grave-digger", "delorean", "unimog", "dune-buggy", "audi-quattro-s1", "lancia-delta-s4", "red-bull-rb1", "porsche-gt3-rs", "corvette-zr1x", "willys-mb", "toyota-fj40", "chevy-k5", "chevy-c10", "defender-classic", "toyota-older", "humvee", "toyota-trd-pro", "defender-new", "rivian-r1t", "gmc-hummer-ev", "ford-ranger-raptor", "ford-f150-raptor-r", "cherry-bomb", "toyota-supra-mk4", "hitch"]);

// A model's file is kept after its first download (the last few rigs; the studio probe for good), and the menu asks for
// the chosen rig's ahead of time (`warmRig`), so picking a trail does not wait for 1 to 3 MB that never change.
const files = new Map();
function file(url, keep = 8) {
  url = String(url); let p = files.get(url);
  if (p) { files.delete(url); files.set(url, p); return p; }
  p = steady(url);
  p.catch(() => files.delete(url));
  files.set(url, p);
  if (keep) for (const k of files.keys()) { if (files.size <= keep + 1) break; if (!k.endsWith(".hdr")) files.delete(k); }
  return p;
}
const isHero = (rig) => detailedIds.has(rig.id) || kitIds.has(rig.id);
const rigUrl = (rig) => new URL("../models/" + rig.id + ".glb", import.meta.url);
export function warmRig(rig) {
  if (!rig || rig.slinger) return Promise.resolve();
  const got = file(rigUrl(rig)).catch(() => {});
  if (isHero(rig)) { import("../vendor/meshopt_decoder.module.js").catch(() => {}); import("../vendor/RGBELoader.js").catch(() => {}); file(new URL("../models/gamrig.hdr", import.meta.url)).catch(() => {}); }
  return got;
}

// low: for Low graphics, with fewer triangles (js/lighter.js).
// `empty`: nobody at the wheel, for a rig that is parked and looked at.
// `kit`: what the rigs of one drive share (`shareKit`). Each used to bring its own copy of the same studio probe, 14 MB of a
// phone's memory a rig, and six armed rigs in the pit is six of them.
export const shareKit = () => ({ probe: null, dispose() { if (this.probe) this.probe.then((t) => t && t.dispose()); this.probe = null; } });
// `menu`: the light model of a car that keeps yours company in a menu (js/co-stars.js), lit by the place it stands in.
export async function loadRig(rig, { empty = false, showroom = false, low = false, kit = null, menu = false } = {}) {
  if (rig.slinger) return {low};
  const hero = menu || isHero(rig);
  // the model, its decoder and the probe are asked for together
  // The parked garage has no distance switch. On High, load the Bronco's
  // close mesh directly and retain the normal file as a network fallback.
  const modelFile = menu ? file(new URL("../models/" + rig.id + "-menu.glb", import.meta.url)) : showroom && empty && rig.id === "ford-bronco"
    ? file(new URL("../models/ford-bronco-close.glb", import.meta.url)).catch(() => file(rigUrl(rig)))
    : file(rigUrl(rig));
  const dataP = modelFile.catch((e) => { if (e.lost) throw e; throw new Error("Could not load " + rig.name + " (" + e.message + ")"); });
  const probeP = !hero || menu ? null : kit ? (kit.probe ||= loadProbe(rig.id).catch(() => (kit.probe = null))) : loadProbe(rig.id).catch(() => null);
  const driverP = empty || rig.morph ? null : loadDriver(rig);
  const loader = new GLTFLoader();
  if (hero) {
    const { MeshoptDecoder } = await import("../vendor/meshopt_decoder.module.js");
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  const [sceneData, probe] = await Promise.all([
    dataP.then((data) => loader.parseAsync(data, "")),
    probeP,
  ]);
  const { scene } = sceneData;
  scene.userData.driver = await driverP; slideSeat(rig.id, scene.getObjectByName("Body"));
  if (rig.beast) scene.userData.low = low; else if (low && !menu && !detailedIds.has(rig.id)) await lighten(scene).catch((e) => console.warn("Rig not thinned", e));
  if (probe) {
    if (!kit) scene.userData.probe = probe;      // (a shared one goes with the drive, not with this rig)
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const mat = mesh.material;
      mat.envMap = probe;
      mat.envMapIntensity = rig.tracks ? 0.7 : mat.name === "Paint" ? 1.44 : 0.98;
      if (mat.name === "Paint" && PANELS[rig.id]) mat.envMapIntensity = PANELS[rig.id];
      if (rig.id === "ford-ranger-raptor") {
        if (mat.name === "Paint") mat.envMapIntensity = 0.23;
        if (mat.name === "Rubber") mat.envMapIntensity = 0.69;
      }
      if (rig.id === "grave-digger") {
        if (mat.clearcoat > 0) mat.envMapIntensity = 0.45;
        if (mat.name === "Rubber") mat.envMapIntensity = 0.67;
        if (mat.map) mat.map.anisotropy = 4;
      }
    });
  }
  return scene;
}

// Rigs drawn from separate panels (tools/rig-hero/panels.mjs), and how strongly each one's paint mirrors the sky: solid colours on big
// flat panels bleach with more than this. A rig without a row has 1.44.
const PANELS = { "porsche-gt3-rs": 0.93, "defender-classic": 0.85, "defender-new": 0.85, "willys-mb": 0.85, "toyota-fj40": 0.85, "chevy-k5": 0.85, "chevy-c10": 0.85, "toyota-older": 0.85, "humvee": 0.85, "ineos-grenadier": 0.85, "unimog": 0.7, "dune-buggy": 1, "aston-db5": 1,
  "ford-f150-raptor-r": 0.85, "toyota-trd-pro": 0.85, "rivian-r1t": 0.85, "gmc-hummer-ev": 0.85 };
// Per-vehicle reflection probe. The game's sky remains the fallback.
async function loadProbe(id) {
  const { RGBELoader } = await import("../vendor/RGBELoader.js");
  const image = new RGBELoader().parse(await file(new URL("../models/gamrig.hdr", import.meta.url)));
  // A few solar texels in gamrig reach 57,000. Limit those before PMREM
  // spreads them across a hood or a flat roof: a black Bronco's went white
  // heading east-southeast. Each parse owns its pixels.
  if (image.type === THREE.HalfFloatType) {
    const ceiling = THREE.DataUtils.toHalfFloat(32), pixels = image.data;
    // Positive half floats sort in the same order as their unsigned bits.
    for (let i = 0; i < pixels.length; i += 4) {
      const peak = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (peak <= ceiling) continue;
      const scale = 32 / THREE.DataUtils.fromHalfFloat(peak);
      for (let c = i; c < i + 3; c++) pixels[c] = THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(pixels[c]) * scale);
    }
  }
  const texture = new THREE.DataTexture(image.data, image.width, image.height, THREE.RGBAFormat, image.type);
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.flipY = true;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

// Seamless channels for fine mineral grain, dried spray and broad mud patches.
// Generated once per active vehicle, with mipmaps for distant chase views.
function trailTexture() {
  const n = 256,
    data = new Uint8Array(4 * n * n);
  let seed = 9631;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = 255 * random();
    data[i * 4 + 3] = 255;
  }
  for (let i = 0; i < 942; i++) {
    const cx = random() * n,
      cy = random() * n;
    const radius = 0.69 + Math.pow(random(), 7) * 8;
    const streak = random() * 1.8 + 1;
    const strength = 105 + random() * 150;
    const span = Math.ceil(streak * radius);
    for (let y = -span; y <= span; y++)
      for (let x = -span; x <= span; x++) {
        const d = Math.hypot((x - 0.52 * y) / streak, y);
        const pos = 4 * ((Math.floor(cx + x) & 255) + 256 * (Math.floor(cy + y) & 255)) + 1;
        data[pos] = Math.max(data[pos], strength * Math.min(1, Math.max(0, (radius - d) * 1.9)));
      }
  }
  for (let step = 32; step >= 2; step /= 2) {
    const k = n / step,
      field = Float32Array.from({ length: k * k }, random);
    const get = (x, y) => field[(x % k) + k * (y % k)];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = Math.floor(x / step),
          b = Math.floor(y / step);
        const u = x / step - a,
          v = y / step - b;
        data[4 * (x + y * n) + 2] += Math.floor(
          51 * ((1 - v) * ((1 - u) * get(a, b) + u * get(a + 1, b)) + v * ((1 - u) * get(a, b + 1) + u * get(a + 1, b + 1))),
        );
      }
  }
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
function finish(material, dirt, texture, rig, veh) {
  const compact = rig.id === "suzuki-jimny";
  const ranger = rig.id === "ford-ranger-raptor";
  const tyre = material.name === "Rubber" || (ranger && material.name === "Rim");
  const monster = rig.id === "grave-digger";
  const tall = monster && !tyre;
  material.customProgramCacheKey = () => "trail-" + material.name + (monster ? "-monster" : ranger ? "-ranger" : "");
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trailDirt = dirt;
    shader.uniforms.sprayMap = { value: texture };
    shader.vertexShader =
      "varying vec3 panelPos;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n panelPos = position;");
    shader.fragmentShader =
      `
      varying vec3 panelPos;
      uniform float trailDirt;
      uniform sampler2D sprayMap;
    ` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      ${tall ? "vec3 sprayPos = vec3(panelPos.x, (panelPos.y - 1.5) * .68, panelPos.z);" : "vec3 sprayPos = panelPos;"}
      vec2 uvD=panelPos.zy+panelPos.x*vec2(.69,.05);
      vec3 mask=texture2D(sprayMap,uvD*.92).rgb;
      vec3 micro=texture2D(sprayMap,uvD*3.8).rgb;
      float loadD = ${ranger ? "max(0.,trailDirt-.09)" : monster ? "max(0.,trailDirt-.08)" : "trailDirt"};
      float arc=exp(-3.5*pow(abs(sprayPos.z-.89*sprayPos.y+${compact ? veh.a.toFixed(4) : "1.41"}),2.));
      float band=1.-smoothstep(${compact ? ".355,1.01" : ".46,1.19"},sprayPos.y-.23*arc+.38*(mask.b-.5));
      float heightFade=1.-smoothstep(${compact ? ".84,1.32" : "1.04,1.56"},sprayPos.y);
      float deposit=heightFade*clamp(loadD*(.37+band*.94+arc*.37),0.,1.);
      float soil=${tyre ? "loadD*(.34+.38*mask.b+.26*micro.g)" : "deposit*(.34*band+mask.g+.65*micro.g+band*max(0.,mask.b-.42))"};
      soil=min(.94,soil);
      vec3 sediment=mix(vec3(.075,.034,.012),vec3(.36,.218,.107),clamp(mask.b*1.48-.29+micro.r*.23,0.,1.));
      diffuseColor.rgb*=.955+.09*micro.r;
      diffuseColor.rgb=mix(diffuseColor.rgb,sediment,soil);
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor+.047*(micro.r-.5),.94,soil);
    `,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `
      #include <metalnessmap_fragment>
      metalnessFactor *= 1.-soil;
    `,
        )
        .replace(
          "#include <lights_physical_fragment>",
          `
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1.-soil;
      #endif
    `,
        );
  };
}

// Use local coordinates so flecks stay attached as the truck moves.
// The same mask dulls the clear coat instead of tinting the reflections.
function weather(material, dirt) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trailDirt = dirt;
    shader.vertexShader =
      "varying vec3 panelPos;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n panelPos = position;");
    shader.fragmentShader =
      `
      varying vec3 panelPos;
      uniform float trailDirt;
      float fleck(vec3 p) {
        p = fract(floor(p) * vec3(.1031,.1030,.0973));
        p += dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
    ` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      float band = 1.0 - smoothstep(.43, 1.27, panelPos.y);
      float grain = fleck(panelPos * 137.);
      float spots = fleck(panelPos * 44.) * .48 + grain * .52;
      float soil = trailDirt * (band * .44 + smoothstep(.92,1.,spots + .28*band) * .79);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21,.116,.054)*(.52+grain), min(.97,soil));
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,.95,min(soil,1.));
    `,
        )
        .replace(
          "#include <lights_physical_fragment>",
          `
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1. - min(1.,soil);
      #endif
    `,
        );
  };
}

function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}
// Link nodes are unit struts along local Y. Read both pins from the authored
// rest transform once. Work in Body space so pitch, roll and lift cancel out.
function liveAxles(shell, wheels, track, independentFront = false) {
  const inverse = new THREE.Matrix4(), left = new THREE.Vector3(), right = new THREE.Vector3();
  const dir = new THREE.Vector3(), swing = new THREE.Quaternion();
  const pairs = (independentFront ? ["R"] : ["F", "R"]).map(end => {
    const i = end === "R" ? 1 : 0;
    const axle = shell.getObjectByName("Axle" + end);
    const links = shell.children.filter(o => o.name.startsWith("Link" + end)).map(o => {
      const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
      const pin = o.position.clone().addScaledVector(axis, o.scale.y).sub(axle.position);
      return { o, pin, axis, rest: o.quaternion.clone() };
    });
    return { axle, links, l: wheels[i * 2].g.position, r: wheels[i * 2 + 1].g.position };
  });
  // Ranger only. Shear the two parallel wishbones in the vertical plane,
  // keeping their inner hinge lines fixed. The coil follows its lower arm.
  const front = independentFront && ["L", "R"].map((side, i) => {
    const arms = shell.getObjectByName("Arms" + side);
    const coil = shell.getObjectByName("Coil" + side);
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(coil.quaternion);
    const pin = coil.position.clone().addScaledVector(axis, coil.scale.y);
    const span = (i ? 1 : -1) * track / 2 - arms.position.x;
    arms.updateMatrix();
    arms.matrixAutoUpdate = false;
    return { arms, coil, pin, axis, span, rest: coil.quaternion.clone(), hub: wheels[i].g.position };
  });
  return () => {
    shell.updateWorldMatrix(true, false);
    inverse.copy(shell.matrixWorld).invert();
    if (front) for (const { arms, coil, pin, axis, span, rest, hub } of front) {
      const slope = (left.copy(hub).applyMatrix4(inverse).y - arms.position.y) / span;
      arms.matrix.elements[1] = slope;
      arms.matrixWorldNeedsUpdate = true;
      dir.copy(pin).sub(coil.position);
      dir.y += slope * (pin.x - arms.position.x);
      coil.scale.y = dir.length();
      coil.quaternion.multiplyQuaternions(swing.setFromUnitVectors(axis, dir.normalize()), rest);
    }
    for (const { axle, links, l, r } of pairs) {
      left.copy(l).applyMatrix4(inverse);
      right.copy(r).applyMatrix4(inverse);
      axle.position.lerpVectors(left, right, .5);
      dir.subVectors(right, left);
      axle.scale.x = dir.length() / track;
      axle.quaternion.setFromUnitVectors(_x, dir.normalize());
      for (const { o, pin, axis, rest } of links) {
        dir.copy(pin).multiply(axle.scale).applyQuaternion(axle.quaternion).add(axle.position).sub(o.position);
        o.scale.y = dir.length();
        o.quaternion.multiplyQuaternions(swing.setFromUnitVectors(axis, dir.normalize()), rest);
      }
    }
  };
}

const LIFT_RATE = 8; // how quickly (per second) a wheel settles between the drawn road or pavement and the ground beside it
const LIFT_RUN = 0.12; // and over how many metres of travel it does so when the rig is moving
export function buildRig(rig, veh, gear, scene) {
  if (rig.ranger) return buildRanger(veh, scene?.low);
  if (rig.slinger) return buildKestrel(veh, scene?.low);
  if (rig.morph) return buildCoppersmith(rig, veh, scene);
  if (rig.tracks) return rig.beast ? buildBeast(rig, veh, scene) : rig.tracks.legs ? buildWalker(rig, veh, scene) : rig.tracks.rotor ? buildChopper(rig, veh, scene) : buildTank(rig, veh, scene);
  const has = (id) => (gear.has ? gear.has(id) : gear.includes(id));
  const r = veh.r,
    a = veh.a,
    b = veh.b,
    cg = veh.cgH,
    lift = veh.clr - rig.clr + r - rig.tire * 0.0127;
  const Y = (y) => y + lift - cg; // height above the ground -> rig axes
  const fX = a + rig.fo,
    rX = -(b + rig.ro),
    w = rig.w;
  const sill = rig.clr + 0.07,
    belt = rig.belt,
    hood = rig.hood,
    roof = rig.roof,
    wsX = a - rig.ws;
  const root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  const shell = scene.getObjectByName("Body");
  const finishes = new Map(),
    dirt = { value: 0.09 };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    finishes.set(o.material.name, o.material);
  });
  const paint = finishes.get("Paint"),
    black = finishes.get("Trim"),
    steel = finishes.get("Gunmetal");
  const tail = finishes.get("Tail"),
    rim = finishes.get("Rim");
  const rsFlap = rig.id === "porsche-gt3-rs" && shell.getObjectByName("RSFlap");
  if (rsFlap || rig.id === "corvette-zr1x") {
    // Local diagonal twill, filtered out once the threads are smaller than a pixel.
    const carbon = finishes.get("Carbon");
    carbon.customProgramCacheKey = () => "rs-weave";
    carbon.onBeforeCompile = (shader) => {
      const varying = "varying vec2 rsFibre;\n";
      shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        rsFibre = vec2(position.x + position.z, position.y + .65 * (position.z - position.x)) * 230.;
      `);
      shader.fragmentShader = varying + shader.fragmentShader.replace("#include <color_fragment>", `
        #include <color_fragment>
        vec2 cell = floor(rsFibre);
        float warp = step(2., mod(cell.x + cell.y, 4.));
        float grain = mix(fract(rsFibre.x), fract(rsFibre.y), warp);
        float fade = 1. - smoothstep(.22, .85, length(fwidth(rsFibre)));
        diffuseColor.rgb *= 1. + fade * (.45 * warp - .225 - .2 * cos(6.283 * grain));
      `);
    };
  }
  const ranger = rig.id === "ford-ranger-raptor" && !!shell.getObjectByName("ArmsL");
  const articulated = shell.getObjectByName("AxleF") && shell.getObjectByName("AxleR");
  const coating = finishes.has("Optic") || articulated ? trailTexture() : null;
  if (coating) {
    for (const key of ["Paint", "Rubber", "Trim"]) finish(finishes.get(key), dirt, coating, rig, veh);
    if (rig.id === "ford-ranger-raptor") {
      for (const name of ["Rim", "Grille", "Skid", "Graphite"]) {
        if (finishes.has(name)) finish(finishes.get(name), dirt, coating, rig, veh);
      }
    }
    if (articulated) for (const name of ["Mural", "Bonnet"]) finish(finishes.get(name), dirt, coating, rig, veh);
  } else weather(paint, dirt);
  finishes.get("Glass").envMapIntensity = rig.id === "ford-ranger-raptor" ? 0.78 : 1.65;
  if (has("beadlock-wheels")) rim.color.set("#ab904c");
  shell.position.y = Y(0);
  body.add(shell);
  const wheels = ["FL", "FR", "RL", "RR"].map((name) => {
    const g = new THREE.Group(),
      spin = new THREE.Group(),
      mesh = scene.getObjectByName(name);
    mesh.position.setScalar(0);
    mesh.scale.setScalar(r / (rig.tire * 0.0127));
    // A rig drawn with a different tyre size front and rear (rigs.js wheelScale) keeps each tyre on the ground.
    const drawn = rig.wheelScale ? rig.wheelScale[name[0] === "F" ? 0 : 1] : 1;
    mesh.scale.multiplyScalar(drawn);
    spin.position.y = (drawn - 1) * r;
    spin.add(mesh);
    g.add(spin);
    root.add(g);
    // The left wheel is mirrored by a half turn about Y. Undo the roll
    // in wheel space so both calipers follow steering and suspension only.
    const fixed = mesh.children.filter((part) => part.material?.name.startsWith("Caliper"));
    return { g, spin, fixed, rollSign: Math.abs(mesh.quaternion.y) > 0.9 ? -1 : 1 };
  });

  // Removable equipment, separate from the stock model.
  const add = (geo, mat, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };
  if (has("rooftop-tent") || has("traction-boards") || has("gas-cans")) {
    const start = -wsX + rig.rake;
    const end = rig.cab ? -wsX + rig.cab - rig.tail : rig.wide ? b - 0.25 : -rX - rig.tail - 0.096;
    const rl = Math.min(1.84, end - start - 0.12),
      rz = (start + end) / 2,
      ry = Y(roof + 0.1);
    if (rig.type !== "open" && rig.type !== "cyber" && rig.type !== "tumbler" && rig.type !== "pod" && rig.type !== "db5" && rig.type !== "roadster") {
      // The stock Ranger has a bare roof. Mount the optional rack forward
      // of the aerial, with feet reaching down to the curved roof rails.
      if (ranger) {
        for (const dz of [-0.3, 0.3]) {
          add(box(1.46, 0.064, 0.056, 0, ry, rz + dz), black);
          for (const sx of [-1, 1]) add(box(0.072, 0.17, 0.089, sx * 0.59, ry - 0.09, rz + dz), black);
        }
      }
      if (!rig.rack) for (const sx of [-1, 1]) add(box(0.035, 0.035, rl, sx * w * 0.4, ry, rz), black);
      if (!rig.rack) for (let i = 0; i < 5; i++) add(box(w * 0.8, 0.03, 0.035, 0, ry, rz - rl / 2 + (i * rl) / 4), black);
      if (has("rooftop-tent"))
        add(
          box(w * 0.72, 0.26, Math.min(1.3, rl * 0.7), 0, ry + 0.16, ranger ? rz : rz + rl * 0.12),
          new THREE.MeshStandardMaterial({ color: "#5d5a4e", roughness: 0.95 }),
        );
      if (has("traction-boards"))
        for (let i = 0; i < 2; i++)
          add(
            box(0.05, 0.3, 1.1, -w * 0.44 - 0.03 * i, ry + 0.17, rz),
            new THREE.MeshStandardMaterial({ color: "#d1621e", roughness: 0.8 }),
          );
    }
  }
  if (has("gas-cans"))
    for (const sx of [-1, 1])
      add(
        box(0.16, 0.42, 0.32, sx * w * 0.3, Y(belt + 0.02), -(rX - 0.1)),
        new THREE.MeshStandardMaterial({ color: "#a3261d", roughness: 0.6 }),
      );
  if (has("snorkel")) {
    const sx = rig.snorkelX || w / 2 + 0.03; // where the body side is at the screen pillar
    if (ranger) {
      add(box(0.2, 0.115, 0.109, sx - 0.061, Y(hood + 0.03), -(wsX + 0.05)), black);
      add(box(0.19, 0.037, 0.044, sx - 0.091, Y(hood + 0.111), -(wsX + 0.05)), black);
    }
    add(box(0.09, roof - hood + 0.1, 0.09, sx, Y((roof + hood) / 2 + 0.05), -(wsX + 0.05)), black);
    add(box(0.13, 0.16, 0.13, sx, Y(roof + 0.12), -(wsX + 0.03)), black);
  }
  if (has("winch") && !rig.alive) {      // not across the living car's face
    add(box(0.5, 0.16, 0.2, 0, Y(sill + 0.4), -(fX + 0.07)), steel);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10).rotateZ(Math.PI / 2).translate(0, Y(sill + 0.4), -(fX + 0.13)), black);
  }
  if (has("roll-cage") && rig.type === "open") {
    for (const sx of [-1, 1]) add(box(0.05, 0.75, 0.05, sx * w * 0.42, Y(belt + 0.36), -(wsX - 1.1)), black);
    add(box(w * 0.84, 0.05, 0.05, 0, Y(belt + 0.73), -(wsX - 1.1)), black);
  }
  if (has("shovel"))
    add(box(0.05, 0.05, 1.0, w / 2 + 0.03, Y(belt - 0.12), -(rX + 1.0)), new THREE.MeshStandardMaterial({ color: "#8a6a3c" }));
  if (has("skid-plates")) add(box(w * 0.6, 0.02, a + b - 0.3, 0, veh.hBelly - cg + 0.01, (b - a) / 2), steel);
  const axMat = steel;
  const axles = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 8).rotateZ(Math.PI / 2), axMat);
    const d = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.06, Math.min(r - veh.clr, rig.diffR || 9)), 12, 8), axMat);
    m.add(d);
    m.castShadow = true;
    root.add(m);
    return m;
  });
  if (rig.openFront) axles[0].visible = false;
  if (rig.pod) axles[0].visible = axles[1].visible = false; // front wheels on open arms: no axle between them
  const shocks = [0, 1, 2, 3].map(() => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1, 6),
      new THREE.MeshStandardMaterial({
        color: has("coilovers") ? "#c9372c" : rig.id === "ford-bronco" ? "#446e90" : rig.id === "delorean" ? "#26282b" : "#c8a53a",
        roughness: 0.5,
        metalness: 0.4,
      }),
    );
    root.add(m);
    return m;
  });
  if (rig.openFront) shocks[0].visible = shocks[1].visible = false;
  if (rig.pod) for (const s of shocks) s.visible = false; // its own dampers are part of the model

  const q = new THREE.Quaternion(),
    qs = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    v1 = new THREE.Vector3(),
    v2 = new THREE.Vector3(),
    mm = new THREE.Matrix4();
  const yAxis = new THREE.Vector3(0, 1, 0), xAxis = new THREE.Vector3(1, 0, 0), zAxis = new THREE.Vector3(0, 0, 1);
  const detail =
    detailedIds.has(rig.id) && finishes.has("Crystal")
      ? detailedRig(rig.id, root, shell, wheels, shocks, axles, steel, veh, finishes, coating)
      : null;
  // Gear the stock models do not show (portals, tyres, diff covers, scoop, cage).
  const looks = gearLooks({ rig, veh, has, root, body, shell, wheels, axles, finishes, Y });
  const articulate = (articulated || ranger) ? liveAxles(shell, wheels, rig.track, ranger) : null;
  if (articulate) {
    // Keep the generic axle transforms for gear mounts, hide just their stock meshes.
    for (const axle of axles) { axle.layers.disableAll(); axle.children[0].layers.disableAll(); }
    for (const shock of shocks) shock.visible = false;
  }
  const squash = tyreSquash({ veh, wheels });
  if (detail)
    root.traverse((o) => {
      if (o.isMesh) o.receiveShadow = !o.material.transparent;
    });
  const driver = scene.userData.driver ? new Driver(rig, scene.userData.driver) : null;
  if (driver) shell.add(driver.group);
  let previous = veh.time, placed = false;
  const stand = [0, 0, 0, 0];      // how far each wheel is drawn above where the rig has it, m
  const ride = [0, 0, 0, 0];      // the same for the corner of the body over it, which follows as on a spring
  function sync(input) {
    tail.emissiveIntensity = input?.brake > 0.05 || input?.handbrake ? 4 : 0.62;
    const dt = Math.max(0, veh.time - previous);
    if (rsFlap) {
      // Pivot on the flap's leading edge. Pose only, never fed back to Vehicle.
      const braking = veh.fwdSpeed > 12 && input?.brake > 0.65;
      const drs = veh.fwdSpeed > 28 && input?.drive > 0.7 && !input.handbrake &&
        !(input.brake > 0.05) && Math.abs(veh.steer) < 0.08;
      const angle = braking ? -0.56 : drs ? 0.22 : 0;
      rsFlap.rotation.x += (angle - rsFlap.rotation.x) * (1 - Math.exp(-dt * (braking ? 12 : 7)));
    }
    const distance = dt * Math.abs(veh.fwdSpeed);
    previous = veh.time;
    let rate = 0;
    for (const wh of veh.wheels) {
      if (!wh.contact) continue;
      const s = wh.surf;
      rate += wh.water > 0.14 ? -0.006 : s === MUD ? 0.005 : s === DIRT || s === SAND || s === GRAVEL ? 0.00038 : 0.00003;
    }
    // Where the surface is drawn above the ground the rig drives on (a track's asphalt, a city's pavement), each wheel
    // is stood on what is drawn under it, and the body is carried on the four of them: raised by their mean and leant
    // by their differences. A wheel comes up over about a third of a metre of travel, as a tyre climbs a kerb, and
    // the body only in time, or it would tick at every edge taken at speed; on the first frame all is in place at once.
    const world = veh.world;
    let sx = 0, sz = 0, sxx = 0, szz = 0, sy = 0, sxy = 0, szy = 0;
    for (let i = 0; i < 4; i++) {
      const wh = veh.wheels[i], want = world && world.shown ? world.shown(wh.cx, wh.cz, wh.surf) : 0;
      stand[i] = placed ? stand[i] + (want - stand[i]) * (1 - Math.exp(-LIFT_RATE * dt - distance / LIFT_RUN)) : want;
      ride[i] = placed ? ride[i] + (want - ride[i]) * (1 - Math.exp(-LIFT_RATE * dt)) : want;
      sx += wh.lx; sz += wh.lz; sy += ride[i];
    }
    sx /= 4; sz /= 4; sy /= 4;
    for (let i = 0; i < 4; i++) { const wh = veh.wheels[i], dx = wh.lx - sx, dz = wh.lz - sz; sxx += dx * dx; szz += dz * dz; sxy += dx * (ride[i] - sy); szy += dz * (ride[i] - sy); }
    const leanX = sxx > 0 ? sxy / sxx : 0, leanZ = szz > 0 ? szy / szz : 0;      // rise per metre to the rig's right, and along it
    placed = true;
    dirt.value = THREE.MathUtils.clamp(dirt.value + (rate * distance) / 4, 0.04, 1);
    const m = veh.m,
      p = veh.p;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1);
    q.setFromRotationMatrix(mm);
    // The bodies are modelled with the centre of gravity 49% back. Where the engine or the gear moves it, the wheels are
    // measured from the new place, so the body goes with them (up to 20 cm on the F1 car) and stays over its axles.
    const cgShift = 0.49 * (veh.a + veh.b) - veh.a;
    body.position.set(p[0] + m[6] * cgShift, p[1] + m[7] * cgShift + sy - leanX * sx + leanZ * (cgShift - sz), p[2] + m[8] * cgShift);
    body.quaternion.copy(q);
    if (leanX || leanZ) body.quaternion.multiply(qs.setFromAxisAngle(zAxis, leanX)).multiply(qs.setFromAxisAngle(xAxis, -leanZ));
    for (let i = 0; i < 4; i++) {
      const wh = veh.wheels[i],
        W = wheels[i];
      W.g.position.set(wh.cx, wh.cy + stand[i], wh.cz);
      qs.setFromAxisAngle(yAxis, -wh.steer);
      W.g.quaternion.copy(q).multiply(qs);
      W.spin.rotation.x = -wh.roll;
      for (const part of W.fixed) part.rotation.x = W.rollSign * wh.roll;
      // strut from the body to the wheel
      veh.toWorld(wh.lx * 0.78, Y(rig.clr + 0.55), wh.lz, _t);
      v1.set(_t[0], _t[1], _t[2]);
      v2.set(wh.cx - m[0] * wh.lx * 0.2, wh.cy - m[1] * wh.lx * 0.2, wh.cz - m[2] * wh.lx * 0.2);
      const s = shocks[i];
      s.position.copy(v1).add(v2).multiplyScalar(0.5);
      s.scale.set(1, v1.distanceTo(v2), 1);
      s.quaternion.setFromUnitVectors(up, v1.sub(v2).normalize());
    }
    for (let k = 0; k < 2; k++) {
      const L = veh.wheels[k * 2],
        R = veh.wheels[k * 2 + 1],
        ax = axles[k];
      v1.set(L.cx, L.cy, L.cz);
      v2.set(R.cx, R.cy, R.cz);
      ax.position.copy(v1).add(v2).multiplyScalar(0.5);
      ax.scale.set(v1.distanceTo(v2), 1, 1);
      ax.children[0].scale.set(1 / v1.distanceTo(v2), 1, 1);
      ax.quaternion.setFromUnitVectors(_x, v2.sub(v1).normalize());
    }
    articulate?.();
    looks.sync();
    squash.update();
    detail?.sync(distance, dt);
    driver?.sync(veh, dt);
  }
  function dispose() {
    detail?.dispose();
    driver?.dispose();
    coating?.dispose();
    scene.userData.probe?.dispose();
    if (articulated) finishes.get("Mural")?.map?.dispose();
    const materials = new Set();
    root.traverse((o) => {
      if (o.material) materials.add(o.material);
    });
    materials.forEach((m) => m.dispose());
  }
  return { root, body, wheels, sync, paint, dispose, view: detail?.view };
}
const _t = [0, 0, 0],
  _x = new THREE.Vector3(1, 0, 0);

