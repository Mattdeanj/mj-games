import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
// No browser or build packages required. Exercise the shipped GLBs and the
// actual renderer binding against both stock and modified Vehicle instances.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
// A model may carry its own maps (the Cybertruck's brushed steel). Node has no image decoder: stand one in.
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
import { RIGS, jetPoints } from "../js/rigs.js";
import { Vehicle } from "../js/physics.js";
import { ASPHALT, DIRT, MUD } from "../js/surfaces.js";
import { screenDepth, screenSlope } from "../js/stock-face.js";
import { Alive } from "../js/alive.js";
import { Wrecker } from "../js/wrecker.js";
import * as wreckerFace from "../js/wrecker-face.js";
import { BEASTS } from "../js/beast-data.js";
import { buildRig } from "../js/rig-model.js";
import { muzzle } from "../js/cannon.js";

const close = (x, y, tolerance = 0.0001) => assert.ok(Math.abs(x - y) < tolerance, x + " vs " + y);
const equipped = [
  "tire-40", "lift-2",
  "portal-axels",
  "coilovers",
  "beadlock-wheels",
  "skid-plates",
  "gas-cans",
  "rooftop-tent",
  "traction-boards",
  "snorkel",
  "winch",
  "shovel",
  "roll-cage",
];
const MODELLED = RIGS.filter((r) => !r.slinger);      // (Kestrel is drawn by js/sling-model.js and has no file)
assert.equal(MODELLED.length, 49);
for (const rig of MODELLED) {
  const bytes = await fs.readFile(new URL("../models/" + rig.id + ".glb", import.meta.url));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const stock = new Vehicle(rig, []);
  for (const gear of [[], new Set(equipped)]) {
    const { scene, parser } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
    assert.ok(parser.json.buffers.every((b) => !b.uri));
    const finish = new Map();
    scene.traverse((m) => {
      if (!m.isMesh) return;
      finish.set(m.material.name, m.material);
      m.geometry.computeBoundingSphere();
      assert.ok(Number.isFinite(m.geometry.boundingSphere.radius));
    });
    if (rig.morph) {      // the truck that stands up: every piece the table moves is in the file, and both forms stand on the floor (js/coppersmith-model.js)
      const { PARTS } = await import("../js/coppersmith-pose.js"), { turn } = await import("../js/coppersmith.js"); for (const n in PARTS) assert.ok(scene.getObjectByName(n), rig.id + " has " + n); for (const f of ["Paint", "Copper", "Rubber", "Tail", "Forge"]) assert.ok(finish.has(f), rig.id + " " + f);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < 120000 && bytes.length < 1300000, rig.id + " budget " + total); const flat = { height: () => 0, normal: (x, z, n) => { n[0] = n[2] = 0; n[1] = 1; return n; }, surface: () => 0, waters: [], boards: [], waterDepth: () => 0, tread: () => 1, board: () => false, meta: { biome: "" } };
      const veh = new Vehicle(rig, gear, flat), model = buildRig(rig, veh, gear, scene), size = () => { model.sync({}); model.root.updateMatrixWorld(true); const b = new T.Box3(); model.body.traverse((o) => { if (o.isMesh) b.union(new T.Box3().setFromObject(o, true)); }); return b; }; let draws = 0; model.root.traverse((o) => { if (o.isMesh) draws++; }); assert.ok(draws <= 20, rig.id + " draws " + draws);
      veh.place(0, 0, 0); for (let i = 0; i < 90; i++) veh.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); let box = size(); close(box.min.y, 0, 0.06); close(box.max.x + box.min.x, 0, 0.35); close(box.max.y, 4, 0.5); close(box.max.z - box.min.z, 8.6, 0.4);
      turn(veh, true); veh.form.k = veh.form.to = 1; veh.time = (veh.time || 0) + 1; for (let i = 0; i < 90; i++) { veh.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); model.sync({}); } box = size(); close(box.min.y, 0, 0.12); close(box.max.y, 7.2, 0.5); assert.ok(veh.tracks.feet.every((f) => f.on)); model.dispose(); continue;
    }
    if (rig.beast) {      // an animal: one skin over bones, near and far (js/beast-model.js)
      const B = BEASTS[rig.id], skins = []; scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); }); assert.ok(skins.length >= 2, rig.id + " has a skin"); for (const n of Object.keys(B.joints || {})) assert.ok(scene.getObjectByName(n), rig.id + " has the bone " + n);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < (B.rider ? 80000 : 60000) && bytes.length < 600000, rig.id + " budget " + total);      // (two bodies, tack and all: a horse and a rider, near and far together)
      const veh = new Vehicle(rig, gear); veh.p[1] = veh.cgH; const model = buildRig(rig, veh, gear, scene); model.sync({}); model.root.updateMatrixWorld(true); model.root.traverse((o) => { for (const x of o.matrixWorld.elements) assert.ok(Number.isFinite(x), rig.id + " " + o.name); });
      const b = new T.Box3().setFromObject(model.root, true); assert.ok(b.min.y > -0.12 && b.min.y < 0.1, rig.id + " stands on the floor: " + b.min.y.toFixed(3)); model.dispose(); continue;
    }
    for (const f of rig.blade || rig.arm ? ["Paint", "Pane", "Tail", "Daylight", "Work", "Link"] : ["Paint", "Glass", "Tail", "Daylight", "Rubber", "Rim"]) assert.ok(finish.has(f), rig.id + " " + f);
    if (rig.tracks && rig.tracks.rotor) {      // the helicopter: one blade of the four, a tail rotor, a gun that turns under the nose (js/chopper-model.js)
      for (const n of ["Body", "Rotor", "Blade0", "TailRotor", "Turret", "Gun"]) assert.ok(scene.getObjectByName(n), "apache has " + n);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < 60000 && bytes.length < 600000, "helicopter budget " + total); continue;
    }
    if (rig.tracks && rig.tracks.legs) {      // the walker: two legs, a cab that turns, a weapon on each shoulder (js/walker-model.js)
      for (const name of ["Body", "Cab", "GunL", "GunR", "Thigh", "Shin", "Hoof"]) assert.ok(scene.getObjectByName(name), rig.id + " " + name);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < 60000 && bytes.length < 600000, "walker budget " + total);
      const box = (n) => new T.Box3().setFromObject(scene.getObjectByName(n)), cab = box("Cab"); close(cab.max.y, 5, 0.3);
      const veh = new Vehicle(rig, gear), model = buildRig(rig, veh, gear, scene); veh.p[1] = veh.cgH; model.sync({}); model.root.updateMatrixWorld(true);
      const all = new T.Box3().setFromObject(model.root); assert.ok(Math.abs(all.min.y) < 0.05, "it stands on the floor " + all.min.y); close(all.max.x + all.min.x, 0, 0.35);
      continue;
    }
    if (rig.tracks && (rig.blade || rig.arm)) {      // the bulldozer and the excavator: tracks, and what they work with (js/digger-model.js)
      for (const name of ["Body", "Roller", "Idler", "Sprocket", "Link", ...(rig.blade ? ["Blade", "RamB", "RamR"] : ["House", "Boom", "Stick", "Bucket", "LiftB", "LiftR", "CrowdB", "CrowdR", "CurlB", "CurlR"])]) assert.ok(scene.getObjectByName(name), rig.id + " " + name);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < 60000 && bytes.length < 400000, rig.id + " budget " + total);
      const veh = new Vehicle(rig, gear), model = buildRig(rig, veh, gear, scene), at = (name) => { model.sync({}); model.root.updateMatrixWorld(true); return new T.Box3().setFromObject(model.root.getObjectByName(name)); }; veh.p[1] = veh.cgH; veh._basis();
      if (rig.blade) { veh.tool.at = 0; const down = at("Blade"); close(down.min.y, 0, 0.12); close(down.max.x - down.min.x, rig.blade.w, 0.25); veh.tool.at = rig.blade.up; close(at("Blade").max.y - down.max.y, rig.blade.up, 0.15); }
      else { const tip = () => { const b = at("Bucket"), q = veh.tool.teeth; return b.expandByScalar(0.25).containsPoint(new T.Vector3(...q)); }; for (const [yaw, x, y, curl] of [[0, 6, 3, -1.45], [1.2, 5, 0.5, -2.4], [-2, 8, 4, -3.4]]) { Object.assign(veh.tool, { yaw, x, y, curl }); assert.ok(tip(), "the bucket is drawn where it digs " + [yaw, x, y, curl]); } }
      const links = []; model.root.traverse((o) => { if (o.isInstancedMesh && o.name === "Link") links.push(o); }); const m = new T.Matrix4(), p = new T.Vector3(); let low = 9; for (let i = 0; i < links[0].count; i++) { links[0].getMatrixAt(i, m); p.setFromMatrixPosition(m); low = Math.min(low, p.y + veh.cgH); assert.ok(Number.isFinite(p.x + p.y + p.z)); } assert.ok(low > 0.02 && low < 0.1, "the links lie on the ground " + low);
      model.dispose(); continue;
    }
    if (rig.tracks) {      // the tank: no wheels to bind, its own parts and its own builder (js/tank-model.js)
      for (const name of ["Body", "Turret", "Gun", "Barrel", "Roller", "Idler", "Sprocket", "Link"]) assert.ok(scene.getObjectByName(name), rig.id + " " + name);
      const b = new T.Box3().setFromObject(scene.getObjectByName("Body")); close(b.max.z - b.min.z, rig.wb + rig.fo + rig.ro, 0.45); close(b.max.x - b.min.x, rig.w, 0.12);
      let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.index.count / 3; }); assert.ok(total < 60000 && bytes.length < 600000, "tank budget " + total);
      const veh = new Vehicle(rig, gear), model = buildRig(rig, veh, gear, scene); veh.p[1] = veh.cgH; veh.gun.yaw = 0.5; veh.gun.el = 0.1; veh.tracks.run[0] = 1.3; model.sync({}); model.root.updateMatrixWorld(true);
      const links = []; model.root.traverse((o) => { if (o.isInstancedMesh && o.name === "Link") links.push(o); }); const m = new T.Matrix4(), p = new T.Vector3(); let low = 9, high = -9;
      for (let i = 0; i < links[0].count; i++) { links[0].getMatrixAt(i, m); p.setFromMatrixPosition(m); low = Math.min(low, p.y + veh.cgH); high = Math.max(high, p.y + veh.cgH); assert.ok(Number.isFinite(p.x + p.y + p.z)); }
      assert.ok(low > 0.03 && low < 0.06 && high < 1.25, "the links lie on the ground and under the skirts " + low + " " + high);
      // the shell leaves from where the barrel is drawn
      const o = muzzle(veh), end = model.gun.localToWorld(new T.Vector3(0, 0, -4.79)); for (let i = 0; i < 3; i++) close(o[i], end.getComponent(i), 0.002);
      model.dispose(); continue;
    }
    if (["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class"].includes(rig.id)) {
      for (const surface of ["Leather", "Optic", ["suzuki-jimny", "lexus-gx", "mercedes-g-class"].includes(rig.id) ? "Satin" : "Bronze", "Privacy", "Amber"])
        assert.ok(finish.has(surface));
      assert.ok(finish.get("Glass").transparent);
      assert.ok(finish.get("Privacy").opacity > finish.get("Glass").opacity);
      assert.ok(scene.getObjectByName("Spare"));
      assert.ok(bytes.length < 1200000, rig.id + " download size");
      let total = 0;
      scene.traverse((o) => {
        if (o.isMesh) total += o.geometry.index.count / 3;
      });
      assert.ok(total > 80000 && total < 200000, rig.id + " triangle budget " + total);
    }
    if (rig.type !== "cyber" && rig.type !== "delorean") assert.ok(finish.get("Paint").clearcoat > 0.5);      // those two are bare steel
    if (rig.id === "delorean") {
      let count = 0; scene.traverse(o => { if (o.isMesh) count += o.geometry.index.count / 3; });
      assert.ok(count <= 125000 && bytes.length <= 1200000, "DeLorean mobile budget " + count);
      const steel = finish.get("Paint"); assert.ok(steel.normalMap && steel.roughnessMap && steel.metalness === 1, "the steel's grain");
      scene.getObjectByName("Body").traverse(o => { if (o.material === steel) assert.ok(o.geometry.attributes.uv, "grain needs uv"); });
      assert.ok(finish.has("Coil"), "the flux bands js/gadgets.js lights");
    }
    const axes = ["FL", "FR", "RL", "RR"].map((name) => scene.getObjectByName(name));
    if (rig.id === "toyota-supra-mk4") {
      let count = 0;
      scene.traverse(o => { if (o.isMesh) count += o.geometry.index.count / 3; });
      assert.ok(count <= 120000 && bytes.length <= 1200000, "Supra mobile budget");
      assert.ok(parser.json.extensionsRequired.includes("EXT_meshopt_compression"));
      const vinyl = scene.getObjectByName("Body").children.filter(o => o.material?.name === "Vinyl");
      assert.equal(vinyl.length, 1);
      assert.ok(vinyl[0].geometry.attributes.uv && vinyl[0].material.map);
      assert.ok(parser.json.images.every(i => i.bufferView != null && !i.uri));
      for (const axle of axes) for (const surface of ["Caliper", "Disc", "Rubber", "Rim"])
        assert.ok(axle.children.some(o => o.material?.name === surface), axle.name + " " + surface);
      assert.ok(finish.get("Glass").transparent && finish.has("Harness"));
      console.log("Supra", count, "triangles,", bytes.length, "bytes");
    }
    // (the body is drawn over its axles wherever the centre of gravity is: rig-model.js, cgShift)
    const shift = 0.49 * (stock.a + stock.b) - stock.a;
    for (const [i, axis] of axes.entries()) {
      const w = stock.wheels[i];
      close(axis.position.x, w.lx);
      close(axis.position.y, stock.r);
      close(axis.position.z + shift, w.lz);
      const box = new T.Box3().setFromObject(axis, true);
      close(box.min.y, 0, 0.003);
      close(box.max.y, stock.r * 2, 0.003);
    }
    if (rig.id === "lexus-gx") {
      // The beltline must cover the cabin liner on both doors on each side.
      for (const side of [-1, 1]) for (const z of [0.07, 0.73]) for (const y of [0.985, 1.064, 1.14]) {
        const ray = new T.Raycaster(new T.Vector3(2 * side, y, z), new T.Vector3(-side, 0, 0));
        const [hit] = ray.intersectObject(scene.getObjectByName("Body"));
        assert.equal(hit.object.material.name, "Paint");
        assert.ok(Math.abs(hit.point.x) > 0.92);
      }
      const spare = new T.Box3().setFromObject(scene.getObjectByName("Spare"), true);
      assert.ok(spare.min.y > stock.hBelly && spare.max.y < 0.7 && spare.max.z < stock.tailZ);
    }
    if (rig.id === "mercedes-g-class") {
      for (const sign of [-1, 1]) {
        const ray = new T.Raycaster(new T.Vector3(sign * 2, 0.876, stock.b - 0.12), new T.Vector3(-sign, 0, 0));
        assert.equal(ray.intersectObject(scene.getObjectByName("Body"))[0].object.material.name, "Shadow");
      }
    }
    if (rig.id === "tesla-roadster") {
      const shell = scene.getObjectByName("Body");
      const jets = jetPoints(rig, stock.noseZ, stock.tailZ);
      const rotors = shell.children.filter((o) => o.name.startsWith("Fan") && !o.isMesh);
      assert.equal(rotors.length, 4);
      rotors.sort((a, b) => a.position.x - b.position.x).forEach((fan, i) => {
        close(fan.position.x, jets.fans[i]);
        close(fan.position.y, jets.fanY);
        assert.ok(fan.children.length);
      });
      assert.ok(shell.getObjectByName("Wing"));
      close(new T.Box3().setFromObject(shell.getObjectByName("Skirts"), true).min.y, stock.hBelly + 0.01, 0.002);
      for (const w of axes) assert.ok(w.children.some((m) => m.material?.name === "Rubber"));
      for (const name of ["Trim", "Gunmetal", "Caliper"]) assert.ok(finish.has(name));
      assert.ok(finish.get("Glass").transparent);
      assert.ok(parser.json.extensionsRequired.includes("EXT_meshopt_compression"));
      let triangles = 0;
      scene.traverse((o) => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
      assert.ok(bytes.length <= 1200000 && triangles <= 120000, "Roadster mobile budget");
    }
    if (rig.id === "grave-digger") {
      assert.ok(parser.json.extensionsRequired.includes("EXT_meshopt_compression"));
      assert.ok(parser.json.images.every(i => i.bufferView != null && !i.uri));
      assert.ok(finish.get("Mural").map && finish.get("Bonnet").map);
      assert.ok(finish.get("Glass").transparent && finish.has("Trim") && finish.has("Gunmetal"));
      let draws = 0, tris = 0;
      scene.traverseVisible(o => { if (o.isMesh) { draws++; tris += o.geometry.index.count / 3; } });
      assert.ok(draws <= 36 && tris <= 130000 && bytes.length <= 1500000, "monster truck budget");
      for (const axis of axes) assert.ok(axis.children.some(o => o.material?.name === "Rubber"));
    }
    // Probe the underside of the bumper faces and centre skid from below.
    scene.updateMatrixWorld();
    for (const [z, y] of [
      [stock.noseZ + 0.05, stock.hApp],
      [stock.tailZ - 0.05, stock.hDep],
      [(stock.b - stock.a) / 2, stock.hBelly],
    ]) {
      const ray = new T.Raycaster(new T.Vector3(0.15, 0, z - shift), new T.Vector3(0, 1, 0));
      const [hit] = ray.intersectObject(scene.getObjectByName("Body"));
      close(hit.point.y, y, 0.002);
    }
    if (rig.id === "cherry-bomb") {
      let triangles = 0;
      scene.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
      assert.ok(bytes.length <= 1200000 && triangles <= 120000, "No. 95 mobile budget");
      for (const node of [scene.getObjectByName("Body"), ...axes]) {
        const vinyl = node.children.find(o => o.material?.name === "Vinyl");
        assert.ok(vinyl?.material.map && vinyl.geometry.attributes.uv, node.name + " artwork");
      }
    }
    const veh = new Vehicle(rig, gear),
      model = buildRig(rig, veh, gear, scene);
    if (rig.id === "cherry-bomb") {
      const driver = { steer: 0, fwdSpeed: 0, airborne: 0 };
      const face = new Alive(model, driver, rig);
      assert.ok(face.ok && face.eyes.every(e => e.pupil.material.name === "Pupil"));
      const rest = face.eyes[0].o.position.x;
      driver.steer = 0.5;
      driver.airborne = 0.5;
      face.update(0.1);
      assert.equal(face.mood, "whoa");
      assert.ok(face.eyes[0].o.position.x > rest);
      driver.airborne = 0;
      face.update(0.1);
      assert.equal(face.mood, "ouch");
      for (const strip of face.mouth.root.children)
        assert.ok(strip.geometry.attributes.position.array.every(Number.isFinite));
      // The pupils slide across a curved screen. Test both steering
      // extremes in screen coordinates, including the return to centre.
      const inverse = face.scr.quaternion.clone().invert();
      for (driver.steer of [-0.5, 0.5, 0]) {
        face.update(0.5);
        for (const { o } of face.eyes) {
          const p = o.position.clone().sub(face.scr.position).applyQuaternion(inverse);
          const normal = new T.Vector3(0, 0, 1).applyQuaternion(o.quaternion).applyQuaternion(inverse);
          close(p.z, screenDepth(p.x), 0.0002);
          close(-normal.x / normal.z, screenSlope(p.x));
        }
      }
      // A parked car looks toward the viewer, smiles, glances and blinks.
      // Aim in the rig's local frame so gear offsets cannot skew this test.
      const camera = new T.PerspectiveCamera(50, 1, 0.1, 80);
      const aim = (x, z, away = false) => {
        const world = (x, z) => face.scr.parent.localToWorld(new T.Vector3(x, 1, z));
        camera.position.copy(world(x, z));
        camera.lookAt(world(0, away ? -20 : -1));
      };
      aim(-2, -6);
      const open = [], gaze = [];
      let blinked = false;
      for (let i = 0; i < 170; i++) {
        face.update(1 / 60, camera);
        open.push(face.mouth.bot.geometry.attributes.position.getY(40));
        gaze.push(face.look[0]);
        blinked ||= face.lids[0].up.geometry.attributes.position.getY(1) < 0.01;
      }
      assert.ok(Math.max(...open) - Math.min(...open) > 0.025 && blinked);
      assert.ok(Math.min(...gaze) < -0.05 && Math.max(...gaze) > 0);
      aim(2, -6);
      for (let i = 0; i < 30; i++) face.update(1 / 60, camera);
      assert.ok(face.look[0] > 0.05);
      aim(0, 5);
      face.update(1 / 60, camera);
      assert.equal(face.watchTime, 0, "chase view");
      aim(0, -6, true);
      face.update(1 / 60, camera);
      assert.equal(face.watchTime, 0, "out of frame");
      aim(0, -6);
      driver.fwdSpeed = 12;
      face.update(1 / 60, camera);
      assert.equal(face.watchTime, 0, "driving");
      face.dispose();
    }
    if (rig.id === "hitch") {
      // Mater: his own face on his own screen and nose, and the hook, cable and drum the game moves.
      let triangles = 0;
      model.root.traverse(o => { if (o.isMesh && o.geometry.index) triangles += o.geometry.index.count / 3; });
      assert.ok(bytes.length <= 1200000 && triangles <= 135000, "Mater mobile budget " + triangles);
      let vinyl = null; model.root.traverse(o => { if (o.material?.name === "Vinyl") vinyl = o; });
      assert.ok(vinyl?.material.map && vinyl.geometry.attributes.uv, "Mater's rust and lettering");
      for (const name of ["Cable", "Hook", "Drum", "BuckL", "BuckR", "Lids", "Mouth", "EyeL", "EyeR"]) assert.ok(model.root.getObjectByName(name), "Mater " + name);
      const driver = { steer: 0, fwdSpeed: 0, airborne: 0, v: [0, 0, 0], winch: null, strap: null };
      const face = new Alive(model, driver, rig);
      assert.ok(face.ok && face.shape === wreckerFace && face.moods.calm.teeth === 0);
      assert.equal(face.bucks.length, 2);
      for (const key of ["Patina", "Oxide"]) assert.ok(finish.get(key)?.map, key + " weathering");
      // eyes ride his screen, not the stock car's
      driver.steer = 0.5; face.update(0.5);
      const inverse = face.scr.quaternion.clone().invert();
      for (const { o } of face.eyes) { const p = o.position.clone().sub(face.scr.position).applyQuaternion(inverse); close(p.z, wreckerFace.screenDepth(p.x), 0.0002); }
      // a line pulling hard: he grits his teeth
      const smileY = face.bucks[0].position.y;
      driver.steer = 0; driver.strap = { tension: 4000, end: -1 }; face.update(0.1); assert.equal(face.mood, "launch");
      assert.ok(Math.abs(face.bucks[0].position.y - smileY) > .001, "incisors follow the mouth");
      driver.strap = null; face.update(0.1); assert.equal(face.mood, "calm");
      for (const strip of face.mouth.root.children) assert.ok(strip.geometry.attributes.position.array.every(Number.isFinite));
      // Check all mouth poses, including the narrow airborne expression.
      for (const pose of Object.values(face.moods)) {
        face._mouth(pose, 0.04, 0);
        const [left, right] = face.bucks.map(o => new T.Box3().setFromObject(o, true));
        assert.ok(left.max.x < right.min.x, "incisors stay separated");
        for (const strip of face.mouth.root.children) assert.ok(strip.geometry.attributes.position.array.every(Number.isFinite));
      }
      face.dispose();
      const tow = new Wrecker(model, driver, rig);
      assert.ok(tow.ok && tow.beacon);
      model.root.updateMatrixWorld(true);
      // at rest the hook hangs straight down, a line's length under the boom
      for (let i = 0; i < 120; i++) tow.update(1 / 60);
      close(tow.hook.position.y, tow.tip.y - rig.face.cable, 0.01); close(tow.hook.position.z, tow.tip.z, 0.02);
      // braking hard swings it toward the cab, but never through the tail board
      for (let i = 0; i < 30; i++) { driver.v = [0, 0, 6 - i * 0.2]; tow.update(1 / 60); }      // (forward is -z: he is reversing at 6 m/s and stopping, so the hook is thrown back, away from the cab)
      assert.ok(tow.hook.position.z > tow.tip.z + 0.05, "the hook swings");
      for (let i = 0; i < 60; i++) { driver.v = [0, 0, -i * 0.3]; tow.update(1 / 60); }             // pulling away hard forwards: thrown back too, and held by its limit
      assert.ok(tow.hook.position.z <= tow.tip.z + rig.face.cable * 0.5 + 0.01 && tow.hook.position.z >= tow.tip.z - rig.face.cable * 0.25 - 0.01, "within its limits");
      // a strap on at the back: the cable runs to where the line leaves him, and the beacons flash
      const at = model.root.getObjectByName("Cable").parent.localToWorld(new T.Vector3(0, 0.62, rig.towZ));
      driver.strap = { end: -1, hx: at.x, hy: at.y, hz: at.z, tension: 0 }; tow.update(1 / 60); tow.update(0.2);
      const hook = tow.hook.getWorldPosition(new T.Vector3());
      close(hook.distanceTo(at), 0, 0.01);
      assert.ok(tow.beacon.emissiveIntensity !== tow.glow * 0.3, "beacons on");
      // the drum turns as the winch takes in line
      driver.strap = null; driver.winch = { end: 1, len: 10 }; tow.update(1 / 60); const r0 = tow.drum.rotation.x; driver.winch.len = 9.9; tow.update(1 / 60);
      assert.ok(Math.abs(tow.drum.rotation.x - r0) > 0.5, "the drum turns");
      tow.dispose();
      assert.ok(stock.hook(-1, [])[2] > stock.hook(1, [])[2] && Math.abs(stock._hookZ(-1) - rig.towZ) < 1e-9, "his rear line leaves him under the boom");
    }
    veh.p[1] = veh.cgH;
    for (const [i, w] of veh.wheels.entries())
      Object.assign(w, {
        cx: w.lx,
        cy: veh.r + i * 0.04,
        cz: w.lz,
        steer: i < 2 ? 0.27 : 0,
        roll: 1.2,
        contact: true,
        surf: MUD,
      });
    const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
    model.paint.onBeforeCompile(shader);
    const dirt = shader.uniforms.trailDirt;
    const before = dirt.value;
    veh.time = 4;
    veh.fwdSpeed = 5;
    model.sync({ brake: 1 });
    assert.ok(dirt.value > before);
    if (rig.id === "ford-ranger-raptor") {
      assert.ok(bytes.length < 1200000);
      let triangles = 0;
      for (const n of parser.json.nodes) if (n.mesh !== undefined) {
        for (const p of parser.json.meshes[n.mesh].primitives) triangles += parser.json.accessors[p.indices].count / 3;
      }
      assert.ok(triangles <= 150000);
      assert.ok(parser.json.extensionsRequired.includes("EXT_meshopt_compression"));
      assert.ok(!model.root.getObjectByName("AxleF"));
      for (const name of ["Rim", "Grille", "Skid", "Trim", "Graphite"]) {
        const panel = { uniforms: {}, vertexShader: "", fragmentShader: "" };
        finish.get(name).onBeforeCompile(panel);
        assert.equal(panel.uniforms.trailDirt, dirt, name);
      }
      // In both cross-axle poses the CVs and axle must end at the hubs,
      // and each strut must keep its mounting points on the moving parts.
      const axle = model.root.getObjectByName("AxleR");
      const check = () => {
        model.root.updateMatrixWorld(true);
        const pins = [];
        for (const [j, side] of ["L", "R"].entries()) {
          const arms = model.root.getObjectByName("Arms" + side);
          const coil = model.root.getObjectByName("Coil" + side);
          const x = (j - 0.5) * rig.track;
          for (const [part, dx, w] of [[arms, x - arms.position.x, veh.wheels[j]], [axle, x, veh.wheels[j + 2]]]) {
            const hub = part.localToWorld(new T.Vector3(dx, 0, 0));
            close(hub.distanceTo(new T.Vector3(w.cx, w.cy, w.cz)), 0);
          }
          pins.push(arms.worldToLocal(coil.localToWorld(new T.Vector3(0, 1, 0))));
        }
        for (const link of axle.parent.children.filter(o => o.name.startsWith("LinkR")))
          pins.push(axle.worldToLocal(link.localToWorld(new T.Vector3(0, 1, 0))));
        assert.equal(pins.length, 8);
        return pins;
      };
      const saved = veh.wheels.map(w => w.cy), pins = check();
      for (const sign of [-1, 1]) {
        veh.wheels.forEach((w, i) => { w.cy = veh.r + (i === 0 || i === 3 ? sign : -sign) * veh.travel / 2; });
        model.sync({ brake: 1 });
        check().forEach((p, i) => close(p.distanceTo(pins[i]), 0));
      }
      veh.wheels.forEach((w, i) => { w.cy = saved[i]; });
      model.sync({ brake: 1 });
    }
    if (rig.id === "grave-digger") {
      for (const name of ["Mural", "Bonnet", "Trim"]) {
        const sh = { uniforms: {}, vertexShader: "", fragmentShader: "" };
        finish.get(name).onBeforeCompile(sh);
        assert.equal(sh.uniforms.trailDirt, dirt);
      }
      // Check both hubs and all fourteen moving mounts under opposite articulation.
      const check = () => {
        model.root.updateMatrixWorld(true);
        const out = [];
        for (const [i, end] of ["F", "R"].entries()) {
          const ax = model.root.getObjectByName("Axle" + end);
          for (let j = 0; j < 2; j++) {
            const w = veh.wheels[i * 2 + j];
            const hub = ax.localToWorld(new T.Vector3((j - .5) * rig.track, 0, 0));
            close(hub.distanceTo(new T.Vector3(w.cx, w.cy, w.cz)), 0);
          }
          for (const part of ax.parent.children.filter(m => m.name.startsWith("Link" + end))) {
            out.push(part.position.clone(), ax.worldToLocal(part.localToWorld(new T.Vector3(0, 1, 0))));
          }
        }
        assert.equal(out.length, 28);
        return out;
      };
      const pins = check();
      for (let i = 0; i < 4; i++) veh.wheels[i].cy = veh.r + (i === 0 || i === 3 ? -.33 : .33);
      model.sync({ brake: 1 });
      check().forEach((p, i) => close(p.distanceTo(pins[i]), 0));
    }
    if (["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class"].includes(rig.id)) {
      assert.equal(!!model.root.getObjectByName("Front differential"), ["ford-bronco", "lexus-gx", "mercedes-g-class"].includes(rig.id));
      assert.ok(shader.uniforms.spray.value.x > 0);
      const rubber = axes[0].children.find((m) => m.material.name === "Rubber");
      const tire = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "" };
      rubber.material.onBeforeCompile(tire);
      close(tire.uniforms.flex.value, 0);
      assert.equal(tire.uniforms.roadWheel.value, 1);
      const spare = model.root.getObjectByName("Spare").children.find((m) => m.material.name === "Rubber");
      const spareShader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
      spare.material.onBeforeCompile(spareShader);
      assert.equal(spareShader.uniforms.roadWheel.value, 0);
      const glassShader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
      finish.get("Glass").onBeforeCompile(glassShader);
      assert.equal(glassShader.uniforms.glassFilm.value, shader.uniforms.sprayMap.value);
      const patches = model.root.children.filter((m) => m.name === "Tyre contact");
      assert.equal(patches.length, 4);
      assert.ok(patches.every((m) => m.visible));
      const front = veh.wheels[0];
      Object.assign(front, { nx: 0.6, ny: 0.8, nz: 0, px: 3, py: 2, pz: 1 });
      model.sync({ brake: 1 });
      const tangent = new T.Vector3(0, 1, 0).applyQuaternion(patches[0].quaternion);
      close(tangent.x, 0.6);
      close(tangent.y, 0.8);
      close(patches[0].position.y, 2 + 0.009 * 0.8);
      close(tire.uniforms.patchNormal.value.x, 0.6);
      front.contact = false;
      model.sync({ brake: 1 });
      assert.equal(patches[0].visible, false);
      front.contact = true;
      veh.pressure = 2;
      model.sync({ brake: 1 });
      close(tire.uniforms.flex.value * axes[0].scale.x, 0.018);
      veh.wheels[0].flat = true;
      model.sync({ brake: 1 });
      close(tire.uniforms.flex.value * axes[0].scale.x, 0.14 * veh.r);
      veh.wheels[0].flat = false;
      veh.pressure = 0;
    }
    const bright = finish.get("Tail").emissiveIntensity;
    model.sync({ brake: 0 });
    assert.ok(bright > finish.get("Tail").emissiveIntensity);
    model.root.updateMatrixWorld();
    close(model.root.getObjectByName("Body").matrixWorld.elements[13], veh.hBelly - stock.hBelly);
    close(model.root.getObjectByName("Body").matrixWorld.elements[14], 0.49 * (veh.a + veh.b) - veh.a);
    for (const [i, axis] of axes.entries()) {
      const p = axis.getWorldPosition(new T.Vector3()),
        w = veh.wheels[i];
      // A rig drawn on different tyre sizes front and rear (wheelScale) keeps each tyre's foot where the driving model has it.
      const drawn = rig.wheelScale ? rig.wheelScale[i < 2 ? 0 : 1] : 1;
      close(p.x, w.cx);
      close(p.y, w.cy + (drawn - 1) * veh.r);
      close(p.z, w.cz);
      close(axis.scale.x * stock.r, veh.r * drawn);
      close(axis.parent.rotation.x, -w.roll);
      if (rig.id === "mercedes-g-class") {
        const caliper = axis.children.find((o) => o.material.name === "Caliper");
        const up = new T.Vector3(0, 1, 0).transformDirection(caliper.matrixWorld);
        close(up.y, 1);
      }
      close(axis.parent.parent.rotation.y, -w.steer);
    }
    if (shader.uniforms.sprayMap) {
      const map = shader.uniforms.sprayMap.value;
      assert.equal(map.image.width, 256);
      let disposed = false;
      map.addEventListener("dispose", () => {
        disposed = true;
      });
      veh.time += 10;
      veh.wheels.forEach((w) => (w.water = 0.4));
      model.sync();
      assert.ok(dirt.value < before);
      if (shader.uniforms.spray) {
        assert.equal(shader.uniforms.wet.value, 1);
        close(shader.uniforms.spray.value.x, 0);
        assert.equal(
          model.root.children.some((m) => m.name === "Tyre contact" && m.visible),
          false,
        );
      }
      model.dispose();
      assert.ok(disposed);
    } else model.dispose();
  }
  console.log("ok", rig.id, bytes.length);
}

// Exercise the actual async distance switch without a GPU. Low quality
// suppresses cube capture. The first high-quality frame uses a stub renderer.
for (const rig of RIGS.filter((r) => ["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class"].includes(r.id))) {
  const read = async (suffix) => fs.readFile(new URL("../models/" + rig.id + suffix + ".glb", import.meta.url));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(await read("")).buffer, "");
  const veh = new Vehicle(rig, []),
    model = buildRig(rig, veh, [], scene);
  const originalFetch = globalThis.fetch;
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem,
    getRenderTarget: () => null,
    setRenderTarget() {},
    shadowMap: { autoUpdate: true },
    render() {
      assert.equal(model.root.visible, false);
    },
  };
  const camera = new T.PerspectiveCamera();
  const count = () => {
    let n = 0;
    for (const name of ["Body", "FL", "FR", "RL", "RR"])
      model.root.getObjectByName(name).traverseVisible((o) => {
        if (o.isMesh) n += o.geometry.index.count / 3;
      });
    return n;
  };
  const requests = [];
  globalThis.fetch = async (url) => {
    assert.ok(url.pathname.includes("/models/" + rig.id + "-"));
    requests.push(url);
    return new Response(await fs.readFile(url));
  };
  try {
    for (const [level, d, min, max, q] of [
      ["drive", 3, 150000, 200000, "medium"],
      ["far", 3, 40000, 80000, "low"],      // Low graphics: the lighter model at any distance
      ["close", 3, 500000, 800000, "high"],
      ["far", 19, 40000, 80000, "low"],
      ["distant", 46, 10000, 20000, "low"],
      ["drive", 9, 150000, 200000, "medium"],
      ["close", 4, 500000, 800000, "high"],
    ]) {
      camera.position.copy(model.body.position);
      camera.position.z += d;
      model.view(renderer, scene, camera, q);
      for (let i = 0; i < 200 && model.root.userData.level !== level; i++) await new Promise((resolve) => setTimeout(resolve, 10));
      assert.equal(model.root.userData.level, level);
      assert.equal(model.root.visible, true);
      assert.equal(renderer.shadowMap.autoUpdate, true);
      const n = count();
      assert.ok(n > min && n < max, level + " " + n);
      // A close-only material without a slot in the driving rig silently
      // disappears when geometry is swapped. Verify the complete mesh.
      if (["ford-bronco", "lexus-gx", "mercedes-g-class"].includes(rig.id) && level === "close") {
        const bytes = await read("-close");
        const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
        let expected = 0;
        for (const node of gltf.nodes)
          if (node.mesh != null)
            for (const primitive of gltf.meshes[node.mesh].primitives)
              expected += gltf.accessors[primitive.indices].count / 3;
        assert.equal(n, expected, rig.id + " detail switch dropped geometry");
      }
      assert.ok(model.root.getObjectByName("Body").children.find((o) => o.material?.name === "Paint").geometry.attributes.color);
      console.log(rig.id, level, n);
    }
    assert.equal(requests.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    model.dispose();
  }
}

// The ejected bike uses the Tumbler's two front tyres. Count every instance,
// including the duplicated rear wheels, rather than just unique GLB meshes.
{
  const load = async (id) => {
    const data = await fs.readFile(new URL("../models/" + id + ".glb", import.meta.url));
    assert.ok(data.length <= 2000000, id + " exceeds 2 MB");
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
    let triangles = 0;
    scene.traverse((o) => {
      if (o.isMesh) triangles += o.geometry.index.count / 3;
    });
    assert.ok(triangles <= 120000, id + " exceeds triangle budget");
    console.log(id, data.length, "bytes", triangles, "triangles");
    return scene;
  };
  const car = await load("tumbler"), bike = await load("batpod");
  const body = car.getObjectByName("Body");
  const burner = body.children.filter((o) => o.material.name === "Afterburner");
  assert.equal(burner.length, 1);
  burner[0].geometry.computeBoundingBox();
  const nozzle = burner[0].geometry.boundingBox.getCenter(new T.Vector3());
  close(nozzle.x, 0);
  close(nozzle.y, 0.86);
  assert.ok(nozzle.z > 2.5);
  assert.ok(bike.getObjectByName("Body").children.some((o) => o.material.name === "Cape"));
  const rubber = (node) => node.children.find((o) => o.material.name === "Rubber").geometry;
  const rig = RIGS.find((r) => r.id === "tumbler");
  const front = rubber(car.getObjectByName("FR"));
  const [factor] = rig.wheelScale;
  for (const name of ["FR", "RR"]) {
    const node = bike.getObjectByName(name);
    const wheel = rubber(node);
    wheel.computeBoundingBox();
    close(wheel.boundingBox.getCenter(new T.Vector3()).x + node.position.x, 0);
    const a = front.attributes.position, b = wheel.attributes.position;
    assert.equal(a.count, b.count);
    for (let i = 0; i < a.count; i++) {
      close((a.getX(i) - a.getX(0)) * factor, b.getX(i) - b.getX(0));
      close(a.getY(i) * 33 / rig.tire, b.getY(i));
      close(a.getZ(i) * 33 / rig.tire, b.getZ(i));
    }
  }
}

// Every tyre shows a sidewall, front and rear, outside and in: a look straight at it from the side, part way between rim
// and tread, meets rubber near the outside and not the far wall through an inside-out carcass (the Tumbler's rears once).
for (const rig of RIGS) {
  if (rig.tracks || rig.morph) continue;
  const bytes = await fs.readFile(new URL("../models/" + rig.id + ".glb", import.meta.url));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  scene.updateMatrixWorld(true);
  for (const name of ["FL", "FR", "RL", "RR"]) {
    const node = scene.getObjectByName(name), tyres = [], box = new T.Box3();
    node.traverse((o) => { if (o.isMesh && o.material.name === "Rubber") tyres.push(o), box.expandByObject(o); });
    const c = node.getWorldPosition(new T.Vector3()), R = (box.max.y - box.min.y) / 2, W = box.max.x - box.min.x;
    for (const side of [-1, 1]) for (const q of [0.82, 0.86]) for (let i = 0; i < 8; i++) {
      const a = 0.1 + (i * Math.PI) / 4, x = side > 0 ? box.max.x : box.min.x;
      const from = new T.Vector3(x + side * 0.1, c.y + Math.cos(a) * R * q, c.z + Math.sin(a) * R * q);
      const hit = new T.Raycaster(from, new T.Vector3(-side, 0, 0)).intersectObjects(tyres, false)[0];
      assert.ok(hit && Math.abs(hit.point.x - x) < 0.3 * W, rig.id + " " + name + " has no sidewall");
    }
  }
}

// A paved track is drawn a little above the ground (track.js, trackLift) and each wheel is stood on it (World.shown).
// All of it takes its height at once, then the body eases as wheels cross the edge, at any speed: whole wheels at a time
// used to be 1.75 cm steps. The wheels themselves are up within a few frames.
{
  const bytes = await fs.readFile(new URL("../models/jeep-wrangler-jl.glb", import.meta.url));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  const veh = new Vehicle(RIGS.find((r) => r.id === "jeep-wrangler-jl"), []);
  veh.world = { shown: (x, z, surf) => (surf === ASPHALT ? 0.07 : 0) };
  const on = (n) => veh.wheels.forEach((w, i) => (w.surf = i < n ? ASPHALT : DIRT));
  on(0);
  const low = buildRig(veh.rig, veh, new Set(), scene.clone());
  low.sync({});
  const base = low.body.position.y;
  on(4);
  const model = buildRig(veh.rig, veh, new Set(), scene);
  model.sync({});
  close(model.body.position.y - base, 0.07);
  veh.fwdSpeed = 27;
  let worst = 0;
  for (let i = 0; i < 180; i++) {
    if (i < 60) on(i % 6 < 3 ? 4 : 2); // two wheels in and out over the edge, ten times a second
    else on(0);
    const was = model.body.position.y;
    veh.time += 1 / 60;
    model.sync({});
    worst = Math.max(worst, Math.abs(model.body.position.y - was));
  }
  assert.ok(worst < 0.01, "the car steps " + worst + " m in a frame at the edge of a paved road");
  close(model.body.position.y - base, 0, 0.001);
}
